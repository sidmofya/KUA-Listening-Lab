#!/usr/bin/env node
// Seeds a LOCAL test catalog through the local API (npx netlify dev --offline), for previewing X-ray.
// Never point this at the live site.
//
//   node scripts/seed-local.mjs [--base http://localhost:8888] [--collection xray-test]
//        [--xray ../Listening-Studio-Xray/friend-zone-origin.mp3 --song "Friend Zone"]
//        [--note "…"] [--description "…"]
//
// Creates a fixture collection with two songs, "Friend Zone" and "Halfway Is No Way", each with
// synthesised A and B versions (a minute of tones, so no artist audio is needed), and, with --xray,
// publishes that clip as the X-ray of the fixture song named by --song. Reads STUDIO_PASSWORD from
// the environment or .env.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
    return acc;
}, []));

const BASE = (args.base || 'http://localhost:8888').replace(/\/$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
    console.error(`Refusing to seed ${BASE}: this script is for a local dev server only.`);
    process.exit(1);
}
const COLLECTION = args.collection || 'xray-test';
const SONGS = ['Friend Zone', 'Halfway Is No Way'];

const DEFAULT_NOTE = 'I sang the bass line into my phone. Listen for the two little punches just before the groove comes back around.';
const DEFAULT_DESCRIPTION = 'A voice sings a bouncing bass line, marking the beat with short “chik” sounds. Two clipped notes punctuate the phrase. Plucked notes take up the tune. Two strong accents bring in the full rhythm section. A voice sings “I like the way you talk, you take the long way round.”';

function password() {
    if (process.env.STUDIO_PASSWORD) return process.env.STUDIO_PASSWORD;
    try {
        const env = fs.readFileSync(path.join(process.cwd(), '.env'), 'utf8');
        return env.match(/^STUDIO_PASSWORD=(.*)$/m)?.[1]?.trim();
    } catch (e) {
        return undefined;
    }
}

let cookie = '';
async function call(route, { method = 'GET', body, raw, form } = {}) {
    const res = await fetch(BASE + route, {
        method,
        headers: { cookie, ...(raw ? { 'content-type': 'application/octet-stream' } : body ? { 'content-type': 'application/json' } : {}) },
        body: form || raw || (body ? JSON.stringify(body) : undefined)
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${data.error || ''}`);
    return data;
}

// A 16-bit mono WAV of a few tones; the two versions differ in pitch.
function toneWav(seconds, base) {
    const rate = 8000, n = rate * seconds;
    const buf = Buffer.alloc(44 + n * 2);
    buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
    buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
    buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) {
        const t = i / rate, f = base * [1, 1.25, 1.5, 2][Math.floor(t) % 4];
        const env = 0.5 - 0.5 * Math.cos(2 * Math.PI * (t % 1));
        buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * f * t) * env * 9000), 44 + i * 2);
    }
    return buf;
}

// The Studio reads the clip's length in the browser; here ffprobe does it (or pass --duration).
function probeDuration(file) {
    try {
        const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
        const n = Number(out.trim());
        if (n > 0) return Math.round(n * 100) / 100;
    } catch (e) {
        // no ffprobe
    }
    throw new Error('Could not read the clip length: install ffprobe or pass --duration <seconds>');
}

async function upload(songId, version, bytes) {
    const rev = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const q = new URLSearchParams({ collection: COLLECTION, song: songId, version, rev, part: '0', parts: '1', size: String(bytes.length), type: 'audio/wav', name: `${songId}_${version}.wav` });
    await call(`/api/upload?${q}`, { method: 'POST', raw: bytes });
}

async function main() {
    const pw = password();
    if (!pw) throw new Error('Set STUDIO_PASSWORD (or put it in .env)');
    await call('/api/admin/login', { method: 'POST', body: { password: pw } });
    await call('/api/admin/collection', { method: 'POST', body: { id: COLLECTION, name: 'X-ray test', theme: 'Pencil sketches on tape-coloured paper', artist: 'KŮA' } });

    const ids = {};
    for (const [i, title] of SONGS.entries()) {
        const { song } = await call('/api/admin/song', { method: 'POST', body: { collectionId: COLLECTION, title } });
        ids[title] = song.id;
        if (!song.v1) await upload(song.id, 'v1', toneWav(60, 220 + i * 30));
        if (!song.v2) await upload(song.id, 'v2', toneWav(60, 247 + i * 30));
        console.log(`song ready: ${title} (${song.id})`);
    }

    if (args.xray) {
        const title = typeof args.song === 'string' ? args.song : SONGS[0];
        const songId = ids[title];
        if (!songId) throw new Error(`--song must be one of the fixture songs: ${SONGS.join(', ')}`);
        const file = fs.readFileSync(args.xray);
        const durationSec = Number(args.duration) || probeDuration(args.xray);
        const { collections } = await call('/api/admin/catalog');
        const current = collections.find((c) => c.id === COLLECTION).songs[songId].xray;
        const form = new FormData();
        form.set('collectionId', COLLECTION);
        form.set('songId', songId);
        form.set('baseRev', current?.rev || '');
        form.set('baseUpdatedAt', current?.updatedAt || '');
        form.set('durationSec', String(durationSec));
        form.set('description', typeof args.description === 'string' ? args.description : DEFAULT_DESCRIPTION);
        form.set('note', typeof args.note === 'string' ? args.note : DEFAULT_NOTE);
        form.set('file', new Blob([file], { type: 'audio/mpeg' }), path.basename(args.xray));
        const { xray } = await call('/api/xray', { method: 'POST', form });
        console.log(`X-ray published on ${title}: /api/audio/${xray.key} (${xray.durationSec}s)`);
    }
    console.log(`Open ${BASE}/${COLLECTION}`);
}

main().catch((e) => {
    console.error(e.message);
    process.exit(1);
});
