// X-ray tests. Run with `npm test`.
// The API section runs only against a LOCAL dev server with isolated Blobs:
//   npx netlify dev --offline   (with test STUDIO_PASSWORD / SESSION_SECRET in .env)
//   XRAY_BASE_URL=http://localhost:8888 npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHUNK, publicCatalog } from '../netlify/lib/common.mjs';
import { XRAY, cleanText, publicXray, sniffMp3, validDuration } from '../netlify/lib/xray.mjs';

const xray = (extra = {}) => ({
    key: 'c-song/xray/abc123', rev: 'abc123', size: 1000, type: 'audio/mpeg', durationSec: 41.92,
    note: 'A note.', description: 'What can be heard.', uploadedAt: '2026-12-17T00:00:00Z', updatedAt: '2026-12-17T00:00:00Z', name: 'secret-memo.mp3', ...extra
});

const song = (id, extra = {}) => ({ id, title: id, lyrics: '', v1: { key: `${id}/v1/r1`, rev: 'r1' }, v2: { key: `${id}/v2/r2`, rev: 'r2' }, ...extra });

// ---------------------------------------------------------------
// Projection
// ---------------------------------------------------------------

test('publicXray projects only the allowlisted fields', () => {
    assert.deepEqual(publicXray(xray()), {
        src: '/api/audio/c-song/xray/abc123', durationSec: 41.92, note: 'A note.', description: 'What can be heard.'
    });
});

test('publicXray rejects anything incomplete or malformed', () => {
    for (const bad of [
        null, undefined, 'x', 7, [],
        xray({ key: undefined }), xray({ rev: undefined }), xray({ rev: 'other' }),
        xray({ key: 'c-song/v1/abc123' }), xray({ key: '../x/xray/abc123' }), xray({ key: 'https://evil/xray/abc123' }),
        xray({ durationSec: 0 }), xray({ durationSec: -3 }), xray({ durationSec: 'abc' }), xray({ durationSec: Infinity }), xray({ durationSec: 9999 }),
        xray({ description: '' }), xray({ description: '   ' }), xray({ description: 5 })
    ]) {
        assert.equal(publicXray(bad), null, JSON.stringify(bad));
    }
    assert.equal(publicXray(xray({ note: undefined })).note, '');
});

test('publicCatalog: a mixed collection changes only the song with an X-ray', () => {
    const catalog = {
        updatedAt: 't',
        collections: [
            { id: 'c', name: 'C', order: ['c-a', 'c-b', 'c-c', 'c-d'], songs: {
                'c-a': song('c-a', { xray: xray({ key: 'c-a/xray/abc123' }) }),
                'c-b': song('c-b'),
                'c-c': song('c-c', { xray: { key: 'c-c/xray/zz', rev: 'zz' } }), // incomplete: no X-ray at all
                'c-d': song('c-d', { v2: null, xray: xray({ key: 'c-d/xray/abc123' }) }) // not live: hidden as before
            } },
            { id: 'd', name: 'D', order: ['d-a'], songs: { 'd-a': song('d-a') } }
        ]
    };
    const before = publicCatalog(structuredClone({ ...catalog, collections: catalog.collections.map((c) => ({ ...c, songs: Object.fromEntries(Object.entries(c.songs).map(([k, s]) => [k, { ...s, xray: undefined }])) })) }));
    const after = publicCatalog(catalog);
    const [a, b, c] = after.collections[0].songs;
    assert.deepEqual(Object.keys(a.xray), ['src', 'durationSec', 'note', 'description']);
    assert.equal(a.xray.src, '/api/audio/c-a/xray/abc123');
    assert.ok(!('xray' in b));
    assert.ok(!('xray' in c));
    assert.equal(after.collections[0].songs.length, 3);
    // Everything except the one projected field is byte-identical to the catalog without X-rays.
    delete a.xray;
    assert.deepEqual(after, before);
    // Internal fields never leak.
    const text = JSON.stringify(publicCatalog(catalog));
    for (const secret of ['secret-memo', 'audio/mpeg', '"size"', 'uploadedAt', '"rev"', '"key"']) assert.ok(!text.includes(secret), secret);
});

// ---------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------

test('limits match the single stored audio part', () => {
    assert.equal(XRAY.maxBytes, CHUNK);
});

test('cleanText trims, strips control characters, enforces length', () => {
    assert.equal(cleanText('  hi\u0000 there\r\nnext  ', 50), 'hi there\nnext');
    assert.equal(cleanText(undefined, 5), '');
    assert.equal(cleanText('x'.repeat(6), 5), null);
    assert.equal(cleanText('<b>x</b>', 20), '<b>x</b>'); // stored as plain text; the room renders it with textContent
});

test('sniffMp3 accepts ID3 or a frame sync, rejects other formats', () => {
    assert.ok(sniffMp3(new Uint8Array([0x49, 0x44, 0x33, 4])));
    assert.ok(sniffMp3(new Uint8Array([0xff, 0xfb, 0x90, 0])));
    assert.ok(!sniffMp3(new TextEncoder().encode('RIFF....WAVE')));
    assert.ok(!sniffMp3(new TextEncoder().encode('<html>')));
    assert.ok(!sniffMp3(new Uint8Array([0xff])));
});

test('validDuration', () => {
    assert.equal(validDuration('41.951'), 41.95);
    assert.equal(validDuration(600), 600);
    for (const bad of ['', 'x', 0, -1, 601, NaN, Infinity, null]) assert.equal(validDuration(bad), null, String(bad));
});

// ---------------------------------------------------------------
// API (local dev server only)
// ---------------------------------------------------------------

const BASE = process.env.XRAY_BASE_URL;
const local = BASE && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE);
const CLIP = process.env.XRAY_CLIP || '../Listening-Studio-Xray/friend-zone-origin.mp3';

test('API: publish, replace, edit, remove and delete (local server)', { skip: !local && 'set XRAY_BASE_URL=http://localhost:8888 to run' }, async (t) => {
    const env = fs.readFileSync('.env', 'utf8');
    const password = process.env.STUDIO_PASSWORD || env.match(/^STUDIO_PASSWORD=(.*)$/m)?.[1]?.trim();
    let cookie = '';
    const call = async (route, { method = 'GET', body, form, raw, auth = true } = {}) => {
        const res = await fetch(BASE + route, {
            method,
            headers: { ...(auth && cookie ? { cookie } : {}), ...(body ? { 'content-type': 'application/json' } : raw ? { 'content-type': 'application/octet-stream' } : {}) },
            body: form || raw || (body ? JSON.stringify(body) : undefined)
        });
        const set = res.headers.get('set-cookie');
        if (set) cookie = set.split(';')[0];
        return { status: res.status, data: await res.json().catch(() => ({})), res };
    };
    const mp3 = fs.existsSync(CLIP) ? fs.readFileSync(CLIP) : Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]), Buffer.alloc(2000, 0xff)]);
    const C = `xray-api-${Date.now().toString(36)}`;
    const form = (fields, file = mp3, type = 'audio/mpeg') => {
        const f = new FormData();
        for (const [k, v] of Object.entries(fields)) f.set(k, String(v));
        if (file) f.set('file', new Blob([file], { type }), 'clip.mp3');
        return f;
    };
    const catalogSong = async (id) => (await call('/api/admin/catalog')).data.collections.find((c) => c.id === C)?.songs[id];
    const publicSong = async (id) => (await call('/api/catalog', { auth: false })).data.collections.find((c) => c.id === C)?.songs.find((s) => s.id === id);

    assert.equal((await call('/api/admin/login', { method: 'POST', body: { password } })).status, 200);
    await call('/api/admin/collection', { method: 'POST', body: { id: C, name: 'API test', theme: 'test' } });
    const ids = [];
    for (const title of ['One', 'Two']) {
        const { data } = await call('/api/admin/song', { method: 'POST', body: { collectionId: C, title } });
        ids.push(data.song.id);
        for (const v of ['v1', 'v2']) {
            const wav = Buffer.alloc(4000, 1);
            const q = new URLSearchParams({ collection: C, song: data.song.id, version: v, rev: `r${v}x`, part: '0', parts: '1', size: '4000', type: 'audio/wav' });
            assert.equal((await call(`/api/upload?${q}`, { method: 'POST', raw: wav })).status, 200);
        }
    }
    const [one, two] = ids;
    const base = { collectionId: C, songId: one, baseRev: '', baseUpdatedAt: '', durationSec: 41.95, description: 'Desc.', note: 'Note.' };

    await t.test('unauthenticated writes are refused', async () => {
        for (const method of ['POST', 'PATCH', 'DELETE']) {
            const r = await call('/api/xray', { method, auth: false, ...(method === 'POST' ? { form: form(base) } : { body: base }) });
            assert.equal(r.status, 401, method);
        }
    });

    await t.test('bad input is rejected with a specific reason', async () => {
        const cases = [
            [form(base, mp3, 'audio/wav'), 415],
            [form(base, Buffer.from('<html>not audio</html>')), 415],
            [form(base, Buffer.alloc(0)), 400],
            [form({ ...base, durationSec: 0 }), 400],
            [form({ ...base, durationSec: 'NaN' }), 400],
            [form({ ...base, description: '  ' }), 400],
            [form({ ...base, description: 'x'.repeat(1501) }), 400],
            [form({ ...base, note: 'x'.repeat(281) }), 400],
            [form({ ...base, songId: 'nope' }), 404],
            [form({ ...base, collectionId: 'nope' }), 404],
            [form(base, null), 400]
        ];
        for (const [f, status] of cases) {
            const r = await call('/api/xray', { method: 'POST', form: f });
            assert.equal(r.status, status, JSON.stringify(r.data));
            assert.ok(r.data.error);
        }
        const big = await call('/api/xray', { method: 'POST', form: form(base, Buffer.concat([Buffer.from('ID3'), Buffer.alloc(CHUNK)])) });
        assert.equal(big.status, 413);
        assert.equal(await catalogSong(one).then((s) => s.xray), undefined, 'nothing stored after rejections');
    });

    let first;
    await t.test('publish, then the public catalog and range reads', async () => {
        const r = await call('/api/xray', { method: 'POST', form: form(base) });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        first = r.data.xray;
        assert.match(first.key, new RegExp(`^${one}/xray/[a-z0-9]+$`));
        const pub = await publicSong(one);
        assert.deepEqual(pub.xray, { src: `/api/audio/${first.key}`, durationSec: 41.95, note: 'Note.', description: 'Desc.' });
        assert.ok(!('xray' in (await publicSong(two))), 'the other song is unchanged');
        const ranged = await fetch(`${BASE}${pub.xray.src}`, { headers: { range: 'bytes=100-199' } });
        assert.equal(ranged.status, 206);
        assert.equal((await ranged.arrayBuffer()).byteLength, 100);
        assert.equal(ranged.headers.get('content-range'), `bytes 100-199/${mp3.length}`);
    });

    await t.test('stale revisions are refused', async () => {
        assert.equal((await call('/api/xray', { method: 'POST', form: form(base) })).status, 409);
        assert.equal((await call('/api/xray', { method: 'PATCH', body: { ...base, baseRev: first.rev, baseUpdatedAt: 'old' } })).status, 409);
        assert.equal((await call('/api/xray', { method: 'DELETE', body: { ...base, baseRev: 'old' } })).status, 409);
    });

    await t.test('a failed replacement leaves the previous clip playable', async () => {
        const r = await call('/api/xray', { method: 'POST', form: form({ ...base, baseRev: first.rev, baseUpdatedAt: first.updatedAt }, Buffer.from('nope')) });
        assert.equal(r.status, 415);
        assert.equal((await catalogSong(one)).xray.key, first.key);
        assert.equal((await fetch(`${BASE}/api/audio/${first.key}`, { headers: { range: 'bytes=0-9' } })).status, 206);
    });

    let second;
    await t.test('replacement gets a fresh URL and removes the old file', async () => {
        const r = await call('/api/xray', { method: 'POST', form: form({ ...base, baseRev: first.rev, baseUpdatedAt: first.updatedAt, description: 'New desc.' }) });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        second = r.data.xray;
        assert.notEqual(second.key, first.key);
        assert.equal((await fetch(`${BASE}/api/audio/${first.key}`)).status, 404);
        assert.equal((await publicSong(one)).xray.description, 'New desc.');
    });

    await t.test('text-only edit keeps the clip and leaves A/B records alone', async () => {
        const before = await catalogSong(one);
        const r = await call('/api/xray', { method: 'PATCH', body: { ...base, baseRev: second.rev, baseUpdatedAt: second.updatedAt, description: 'Edited.', note: '' } });
        assert.equal(r.status, 200, JSON.stringify(r.data));
        const after = await catalogSong(one);
        assert.equal(after.xray.key, second.key);
        assert.equal(after.xray.description, 'Edited.');
        assert.equal(after.xray.note, '');
        assert.deepEqual([after.v1, after.v2], [before.v1, before.v2]);
        second = after.xray;
    });

    await t.test('remove takes the X-ray down and nothing else', async () => {
        const before = await catalogSong(one);
        const r = await call('/api/xray', { method: 'DELETE', body: { collectionId: C, songId: one, baseRev: second.rev } });
        assert.equal(r.status, 200);
        const after = await catalogSong(one);
        assert.equal(after.xray, undefined);
        assert.deepEqual([after.v1, after.v2, after.title], [before.v1, before.v2, before.title]);
        assert.ok(!('xray' in (await publicSong(one))));
        assert.equal((await fetch(`${BASE}/api/audio/${second.key}`)).status, 404);
        assert.equal((await fetch(`${BASE}/api/audio/${before.v1.key}`, { headers: { range: 'bytes=0-9' } })).status, 206);
    });

    await t.test('republish, then deleting the song and the collection clears X-ray audio', async () => {
        const r = await call('/api/xray', { method: 'POST', form: form(base) });
        assert.equal(r.status, 200);
        const r2 = await call('/api/xray', { method: 'POST', form: form({ ...base, songId: two }) });
        assert.equal(r2.status, 200);
        assert.equal((await call('/api/admin/song', { method: 'DELETE', body: { collectionId: C, songId: one } })).status, 200);
        assert.equal((await fetch(`${BASE}/api/audio/${r.data.xray.key}`)).status, 404);
        assert.equal((await call('/api/admin/collection', { method: 'DELETE', body: { id: C } })).status, 200);
        assert.equal((await fetch(`${BASE}/api/audio/${r2.data.xray.key}`)).status, 404);
    });
});
