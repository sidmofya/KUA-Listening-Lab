import { coverProvider } from '../lib/cover.mjs';
import { BATCH, freshEmail, monthName, monthlyEmail, normaliseEmail, sendEmail, sendEmails } from '../lib/mail.mjs';
import skinList from '../../public/skins.json' with { type: 'json' };
import {
    ABOUT_KINDS, SONGS_PER_COLLECTION, checkPassword, clearCookie, deleteAudio, findCollection, isAdmin,
    isLive, json, mailReady, readCatalog, sessionCookie, slug, store, writeCatalog
} from '../lib/common.mjs';

// Studio API. Every route except login requires the session cookie.
export default async (req) => {
    const route = new URL(req.url).pathname.replace(/^\/api\/admin\/?/, '');
    const method = req.method;
    const body = method === 'GET' ? {} : await req.json().catch(() => ({}));

    if (route === 'login' && method === 'POST') {
        if (!process.env.STUDIO_PASSWORD) return json({ error: 'STUDIO_PASSWORD is not set on the server' }, 500);
        if (!checkPassword(body.password)) return json({ error: 'Wrong password' }, 401);
        return json({ ok: true }, 200, { 'set-cookie': sessionCookie() });
    }
    if (route === 'logout') return json({ ok: true }, 200, { 'set-cookie': clearCookie });
    if (!isAdmin(req)) return json({ error: 'Not signed in' }, 401);

    const catalog = await readCatalog();

    if (route === 'catalog' && method === 'GET') {
        return json({
            ...catalog, coverAI: coverProvider(), songsPerCollection: SONGS_PER_COLLECTION,
            mail: { ready: mailReady(), dryRun: !!process.env.MAIL_DRY_RUN, testTo: process.env.UPDATES_TEST_TO || '' }
        });
    }

    // Every vote, for the Results view and CSV export.
    if (route === 'votes' && method === 'GET') {
        const votes = store('votes');
        const { blobs } = await votes.list();
        const all = await Promise.all(blobs.map((b) => votes.get(b.key, { type: 'json' })));
        return json({ votes: all.filter(Boolean) });
    }

    // Play counts per song and version, worked out from the play keys:
    // { plays: { [songId]: { v1: { plays, listen, listeners }, v2: {…}, listeners } }, total }
    if (route === 'plays' && method === 'GET') {
        const { blobs } = await store('plays').list();
        return json(tallyPlays(blobs.map((b) => b.key)));
    }

    // Create or update a collection: { id, name?, theme?, artist?, skin?, listenOnly? }
    // skin is a room id from public/skins.json; 'default' clears it.
    // listenOnly: true makes it a Nostalgic collection: version A only, no voting.
    if (route === 'collection' && method === 'POST') {
        const id = slug(body.id);
        if (!id) return json({ error: 'Collection id required' }, 400);
        let c = findCollection(catalog, id);
        if (!c) {
            c = { id, name: id, theme: '', artist: 'KŮA', order: [], songs: {}, createdAt: new Date().toISOString() };
            catalog.collections.push(c);
        }
        for (const field of ['name', 'theme', 'artist']) {
            if (typeof body[field] === 'string' && body[field].trim()) c[field] = body[field].trim();
        }
        if (body.skin !== undefined) {
            if (!SKIN_IDS.has(body.skin)) return json({ error: 'Unknown room skin' }, 400);
            if (body.skin === 'default') delete c.skin;
            else c.skin = body.skin;
        }
        if (body.listenOnly === true) c.listenOnly = true;
        else if (body.listenOnly === false) delete c.listenOnly;
        await writeCatalog(catalog);
        return json({ collection: c });
    }

    if (route === 'collection' && method === 'DELETE') {
        const c = findCollection(catalog, body.id);
        if (!c) return json({ error: 'Unknown collection' }, 404);
        await Promise.all(Object.values(c.songs).map(removeSongFiles));
        catalog.collections = catalog.collections.filter((x) => x !== c);
        await writeCatalog(catalog);
        return json({ ok: true });
    }

    // Create a song if new, or update its About text: { collectionId, title, lyrics?, aboutKind? }
    if (route === 'song' && method === 'POST') {
        const c = findCollection(catalog, body.collectionId);
        if (!c) return json({ error: 'Unknown collection' }, 404);
        if (!c.theme) return json({ error: 'Give this collection an art theme first' }, 409);
        const title = String(body.title || '').trim();
        const id = `${c.id}-${slug(title)}`;
        if (!slug(title)) return json({ error: 'Track name required' }, 400);
        let song = c.songs[id];
        if (!song) {
            if (c.order.length >= SONGS_PER_COLLECTION) return json({ error: `${c.name} already has ${SONGS_PER_COLLECTION} songs` }, 409);
            song = { id, title, lyrics: '', createdAt: new Date().toISOString() };
            c.songs[id] = song;
            c.order.push(id);
        }
        if (typeof body.lyrics === 'string' && body.lyrics.trim()) {
            song.lyrics = body.lyrics.trim();
            if (ABOUT_KINDS.includes(body.aboutKind)) song.aboutKind = body.aboutKind;
        }
        await writeCatalog(catalog);
        return json({ song });
    }

    // Edit a song: { collectionId, songId, title?, lyrics?, aboutKind? }
    if (route === 'song' && method === 'PATCH') {
        const song = findCollection(catalog, body.collectionId)?.songs[body.songId];
        if (!song) return json({ error: 'Unknown song' }, 404);
        if (typeof body.title === 'string' && body.title.trim()) song.title = body.title.trim();
        if (typeof body.lyrics === 'string') song.lyrics = body.lyrics.trim();
        if (ABOUT_KINDS.includes(body.aboutKind)) song.aboutKind = body.aboutKind;
        await writeCatalog(catalog);
        return json({ song });
    }

    if (route === 'song' && method === 'DELETE') {
        const c = findCollection(catalog, body.collectionId);
        const song = c?.songs[body.songId];
        if (!song) return json({ error: 'Unknown song' }, 404);
        await removeSongFiles(song);
        delete c.songs[song.id];
        c.order = c.order.filter((id) => id !== song.id);
        await writeCatalog(catalog);
        return json({ ok: true });
    }

    // Reorder: { collectionId, order: [songId…] }
    if (route === 'order' && method === 'POST') {
        const c = findCollection(catalog, body.collectionId);
        if (!c || !Array.isArray(body.order)) return json({ error: 'Unknown collection' }, 404);
        const known = new Set(c.order);
        const next = body.order.filter((id) => known.has(id));
        if (next.length !== c.order.length) return json({ error: 'Order must list every song once' }, 400);
        c.order = next;
        await writeCatalog(catalog);
        return json({ ok: true });
    }

    // ---------------------------------------------------------------
    // Listener updates (see netlify/lib/mail.mjs)
    // ---------------------------------------------------------------

    // Everyone who signed up, for the counts and the CSV.
    if (route === 'subscribers' && method === 'GET') {
        return json({ subscribers: await loadSubscribers() });
    }

    // Every send so far, newest first, without the recipient lists.
    if (route === 'sends' && method === 'GET') {
        const sends = store('sends');
        const { blobs } = await sends.list();
        const jobs = (await Promise.all(blobs.map((b) => sends.get(b.key, { type: 'json' })))).filter(Boolean);
        return json({ sends: jobs.map(summary).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
    }

    // Songs that were out before updates existed: { songIds: [...] } leave the Freshly baked queue.
    if (route === 'announce/skip' && method === 'POST') {
        const ids = new Set(Array.isArray(body.songIds) ? body.songIds : []);
        for (const c of catalog.collections) {
            for (const s of Object.values(c.songs)) if (ids.has(s.id) && !s.announcedAt) s.announceSkipped = true;
        }
        await writeCatalog(catalog);
        return json({ ok: true });
    }

    // The email as subscribers will see it: { kind: 'fresh', songId } or { kind: 'monthly', subject, news, songIds }
    if (route === 'send/preview' && method === 'POST') {
        const spec = sendSpec(catalog, body);
        if (spec.error) return json({ error: spec.error }, 400);
        const m = render(catalog, spec, 'email/preview', 'you@example.com');
        return json({ subject: m.subject, html: m.html, text: m.text });
    }

    // One copy to Sid: same body plus { to }
    if (route === 'send/test' && method === 'POST') {
        const spec = sendSpec(catalog, body);
        if (spec.error) return json({ error: spec.error }, 400);
        const to = normaliseEmail(body.to || process.env.UPDATES_TEST_TO);
        if (!to) return json({ error: 'Enter the address to send the test to' }, 400);
        if (!mailReady()) return json({ error: 'Email isn’t set up: add RESEND_API_KEY and UPDATES_FROM in Netlify' }, 503);
        const m = render(catalog, spec, 'email/test', to);
        await sendEmail({ ...m, subject: `[Test] ${m.subject}` });
        return json({ ok: true, to });
    }

    // Start a send to every active email subscriber on the list. Returns { send } to drive with send/next.
    if (route === 'send' && method === 'POST') {
        if (!mailReady()) return json({ error: 'Email isn’t set up: add RESEND_API_KEY and UPDATES_FROM in Netlify' }, 503);
        const sends = store('sends');
        // { resume: id } carries on a send that stopped part-way, with what it started with.
        if (body.resume) {
            const job = await sends.get(String(body.resume), { type: 'json' });
            return job ? json({ send: summary(job) }) : json({ error: 'Unknown send' }, 404);
        }
        const spec = sendSpec(catalog, body);
        if (spec.error) return json({ error: spec.error }, 400);
        if (spec.kind === 'fresh') {
            const song = findSong(catalog, spec.songId);
            if (song.announcedAt) return json({ error: `${song.title} already went out` }, 409);
            // A send for this song that stopped part-way carries on rather than starting again.
            const { blobs } = await sends.list({ prefix: 'fresh-' });
            const jobs = await Promise.all(blobs.map((b) => sends.get(b.key, { type: 'json' })));
            const open = jobs.find((j) => j && j.songId === spec.songId && !j.finishedAt);
            if (open) return json({ send: summary(open) });
        }
        const recipients = (await loadSubscribers())
            .filter((s) => s.channel === 'email' && s.status === 'active' && s.lists.includes(spec.kind))
            .map((s) => [s.key, s.contact]);
        const createdAt = new Date().toISOString();
        const job = { id: `${spec.kind}-${Date.now().toString(36)}`, ...spec, month: spec.month || monthName(), recipients, batchesSent: 0, createdAt };
        await sends.setJSON(job.id, job);
        return json({ send: summary(job) });
    }

    // Send the next batch of a send: { id }. The Studio calls this until done, so no call runs long.
    if (route === 'send/next' && method === 'POST') {
        const sends = store('sends');
        const job = await sends.get(String(body.id || ''), { type: 'json' });
        if (!job) return json({ error: 'Unknown send' }, 404);
        if (!job.finishedAt) {
            const start = job.batchesSent * BATCH;
            const batch = job.recipients.slice(start, start + BATCH);
            if (batch.length) {
                const messages = batch.map(([key, to]) => render(catalog, job, key, to));
                await sendEmails(messages, `${job.id}-${job.batchesSent}`);
                job.batchesSent++;
            }
            if (job.batchesSent * BATCH >= job.recipients.length) {
                job.finishedAt = new Date().toISOString();
                if (job.kind === 'fresh') {
                    const song = findSong(catalog, job.songId);
                    if (song) {
                        song.announcedAt = job.finishedAt;
                        await writeCatalog(catalog);
                    }
                }
            }
            await sends.setJSON(job.id, job);
        }
        return json({ send: summary(job) });
    }

    return json({ error: 'Not found' }, 404);
};

// ---------------------------------------------------------------
// Listener updates helpers
// ---------------------------------------------------------------

async function loadSubscribers() {
    const subs = store('subscribers');
    const { blobs } = await subs.list();
    const out = [];
    // In groups, so a long list doesn't open hundreds of requests at once.
    for (let i = 0; i < blobs.length; i += 50) {
        const group = await Promise.all(blobs.slice(i, i + 50).map(async (b) => {
            const s = await subs.get(b.key, { type: 'json' });
            return s && { key: b.key, ...s };
        }));
        out.push(...group.filter(Boolean));
    }
    return out;
}

function findSong(catalog, songId) {
    for (const c of catalog.collections) if (c.songs[songId]) return c.songs[songId];
    return null;
}

function collectionOf(catalog, songId) {
    return catalog.collections.find((c) => c.songs[songId]);
}

// Checks a send request and keeps only what the email needs.
function sendSpec(catalog, b) {
    if (b.kind === 'fresh') {
        const song = findSong(catalog, b.songId);
        if (!song || !isLive(song)) return { error: 'Pick a live song' };
        return { kind: 'fresh', songId: song.id };
    }
    if (b.kind === 'monthly') {
        const subject = String(b.subject || '').trim().slice(0, 140);
        const news = String(b.news || '').trim().slice(0, 20000);
        const songIds = (Array.isArray(b.songIds) ? b.songIds : []).filter((id) => {
            const s = findSong(catalog, id);
            return s && isLive(s);
        });
        if (!subject) return { error: 'Give the monthly update a subject' };
        if (!news && !songIds.length) return { error: 'Write some news or pick at least one song' };
        return { kind: 'monthly', subject, news, songIds, month: monthName() };
    }
    return { error: 'Unknown kind of update' };
}

function render(catalog, spec, key, to) {
    if (spec.kind === 'fresh') {
        return freshEmail({ key, to, collection: collectionOf(catalog, spec.songId), song: findSong(catalog, spec.songId) });
    }
    // Songs removed since the send started drop out of later batches.
    const songs = spec.songIds.map((id) => ({ collection: collectionOf(catalog, id), song: findSong(catalog, id) })).filter((x) => x.song);
    return monthlyEmail({ key, to, subject: spec.subject, news: spec.news, songs, month: spec.month || monthName() });
}

function summary(job) {
    const total = job.recipients.length;
    return {
        id: job.id, kind: job.kind, songId: job.songId, subject: job.subject, songIds: job.songIds,
        total, sent: Math.min(total, job.batchesSent * BATCH), createdAt: job.createdAt, finishedAt: job.finishedAt || null
    };
}

const SKIN_IDS = new Set(skinList.skins.map((s) => s.id));

// Keys look like <songId>/<v1|v2>/<listenerId>/<ms.random>-<v|l>; l marks a Just listen play.
function tallyPlays(keys) {
    const plays = {};
    for (const key of keys) {
        const [songId, version, listenerId, stamp] = key.split('/');
        if (!stamp || !['v1', 'v2'].includes(version)) continue;
        const s = plays[songId] || (plays[songId] = { v1: { plays: 0, listen: 0, ids: new Set() }, v2: { plays: 0, listen: 0, ids: new Set() }, ids: new Set() });
        s[version].plays++;
        if (stamp.endsWith('-l')) s[version].listen++;
        s[version].ids.add(listenerId);
        s.ids.add(listenerId);
    }
    for (const s of Object.values(plays)) {
        for (const v of ['v1', 'v2']) {
            s[v].listeners = s[v].ids.size;
            delete s[v].ids;
        }
        s.listeners = s.ids.size;
        delete s.ids;
    }
    return { plays, total: keys.length };
}

async function removeSongFiles(song) {
    const jobs = [song.v1, song.v2].filter(Boolean).map((v) => deleteAudio(v.key));
    if (song.cover) jobs.push(store('covers').delete(song.cover.key));
    const votes = store('votes');
    const { blobs } = await votes.list({ prefix: `${song.id}/` });
    jobs.push(...blobs.map((b) => votes.delete(b.key)));
    const plays = store('plays');
    const played = await plays.list({ prefix: `${song.id}/` });
    jobs.push(...played.blobs.map((b) => plays.delete(b.key)));
    const captions = store('captions');
    jobs.push(...['v1', 'v2'].map((v) => captions.delete(`${song.id}/${v}`)));
    await Promise.all(jobs);
}

export const config = { path: ['/api/admin', '/api/admin/*'] };
