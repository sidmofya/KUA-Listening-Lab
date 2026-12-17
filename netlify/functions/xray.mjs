import { deleteAudio, findCollection, isAdmin, json, readCatalog, store, writeCatalog } from '../lib/common.mjs';
import { XRAY, cleanText, newRev, sniffMp3, validDuration } from '../lib/xray.mjs';

// X-ray ("How this song began"): one optional audio extra per song, Studio only.
//
// POST   /api/xray  multipart: collectionId, songId, baseRev, baseUpdatedAt, durationSec, description, note?, file
//                   Publishes a clip, or replaces the published one. Nothing changes until it all succeeds.
// PATCH  /api/xray  JSON { collectionId, songId, baseRev, baseUpdatedAt, description, note? }  – text only
// DELETE /api/xray  JSON { collectionId, songId, baseRev }  – takes the X-ray down (song, versions, votes, plays stay)
//
// baseRev / baseUpdatedAt are what the Studio last saw ('' for none); a mismatch means the X-ray changed
// elsewhere, and the request is refused rather than overwriting it. Storage keys are always made here.
// The audio sits in the shared audio store as <songId>/xray/<rev>/{0,meta}, served by /api/audio.

const MAX_BODY = XRAY.maxBytes + 64 * 1024; // the file plus its form fields

export default async (req) => {
    if (!isAdmin(req)) return json({ error: 'Not signed in' }, 401);
    try {
        if (req.method === 'POST') return await publish(req);
        if (req.method === 'PATCH') return await editText(await req.json().catch(() => ({})));
        if (req.method === 'DELETE') return await remove(await req.json().catch(() => ({})));
    } catch (e) {
        console.error('xray', e);
        return json({ error: 'Something went wrong on the server – nothing was changed. Try again.' }, 500);
    }
    return json({ error: 'Not found' }, 404);
};

function findSong(catalog, collectionId, songId) {
    const c = findCollection(catalog, String(collectionId || ''));
    const song = c && typeof songId === 'string' && Object.hasOwn(c.songs, songId) ? c.songs[songId] : null;
    return song;
}

// The X-ray the Studio last saw must still be the current one.
function stale(song, baseRev, baseUpdatedAt, { checkText = true } = {}) {
    const x = song.xray;
    if (String(baseRev || '') !== (x?.rev || '')) return true;
    return checkText && !!x && String(baseUpdatedAt || '') !== (x.updatedAt || '');
}

const STALE = { error: 'This X-ray was changed in another tab or window. Reload the Studio and try again.' };

function readText(fields) {
    const description = cleanText(fields.description, XRAY.descMax);
    if (description === null) return { error: `The audio description can be up to ${XRAY.descMax} characters.` };
    if (!description) return { error: 'Add an audio description: what can be heard, including any sung words.' };
    const note = cleanText(fields.note, XRAY.noteMax);
    if (note === null) return { error: `The artist note can be up to ${XRAY.noteMax} characters.` };
    return { description, note };
}

async function publish(req) {
    const length = Number(req.headers.get('content-length'));
    if (length > MAX_BODY) return json({ error: `The clip must be an MP3 of at most ${XRAY.maxBytes / 1048576} MiB.` }, 413);
    if (!/^multipart\/form-data/i.test(req.headers.get('content-type') || '')) return json({ error: 'Send the clip as a form upload' }, 400);

    let form;
    try {
        form = await req.formData();
    } catch (e) {
        return json({ error: 'The upload was incomplete – try again.' }, 400);
    }
    const field = (k) => (typeof form.get(k) === 'string' ? form.get(k) : '');
    const file = form.get('file');
    if (!file || typeof file === 'string') return json({ error: 'Choose an MP3 clip first.' }, 400);
    if (!file.size) return json({ error: 'That file is empty.' }, 400);
    if (file.size > XRAY.maxBytes) return json({ error: `The clip must be an MP3 of at most ${XRAY.maxBytes / 1048576} MiB.` }, 413);
    if (!XRAY.types.includes((file.type || '').toLowerCase())) return json({ error: 'The clip must be an MP3 (audio/mpeg).' }, 415);
    const bytes = await file.arrayBuffer();
    if (!sniffMp3(bytes.slice(0, 4))) return json({ error: "That file doesn't look like an MP3." }, 415);

    const durationSec = validDuration(field('durationSec'));
    if (!durationSec) return json({ error: `The clip's length must be between 0 and ${XRAY.maxSec / 60} minutes.` }, 400);
    const text = readText({ description: field('description'), note: field('note') });
    if (text.error) return json({ error: text.error }, 400);

    const collectionId = field('collectionId'), songId = field('songId');
    const first = findSong(await readCatalog(), collectionId, songId);
    if (!first) return json({ error: 'Unknown song' }, 404);
    if (stale(first, field('baseRev'), field('baseUpdatedAt'))) return json(STALE, 409);

    // Store the clip under a fresh key, check it landed, then point the song at it.
    const rev = newRev();
    const key = `${songId}/xray/${rev}`;
    const audio = store('audio');
    let committed = false;
    try {
        await audio.set(`${key}/0`, bytes);
        await audio.setJSON(`${key}/meta`, { size: bytes.byteLength, type: 'audio/mpeg', parts: 1 });
        const [part, meta] = await Promise.all([audio.getMetadata(`${key}/0`), audio.getMetadata(`${key}/meta`)]);
        if (!part || !meta) return json({ error: 'The clip did not save – try again. The previous X-ray is unchanged.' }, 500);

        // Re-read just before writing so edits made meanwhile (About text, captions, order) are kept.
        const catalog = await readCatalog();
        const song = findSong(catalog, collectionId, songId);
        if (!song) return json({ error: 'Unknown song' }, 404);
        if (stale(song, field('baseRev'), field('baseUpdatedAt'))) return json(STALE, 409);
        const previous = song.xray;
        const now = new Date().toISOString();
        song.xray = { key, rev, size: bytes.byteLength, type: 'audio/mpeg', durationSec, note: text.note, description: text.description, uploadedAt: now, updatedAt: now };
        await writeCatalog(catalog);
        committed = true;
        if (previous?.key && previous.key !== key) await deleteAudio(previous.key).catch((e) => console.error('xray cleanup', e));
        return json({ ok: true, xray: song.xray });
    } finally {
        if (!committed) await deleteAudio(key).catch(() => {});
    }
}

async function editText(body) {
    const text = readText(body);
    if (text.error) return json({ error: text.error }, 400);
    const catalog = await readCatalog();
    const song = findSong(catalog, body.collectionId, body.songId);
    if (!song) return json({ error: 'Unknown song' }, 404);
    if (!song.xray) return json({ error: 'This song has no X-ray to edit.' }, 409);
    if (stale(song, body.baseRev, body.baseUpdatedAt)) return json(STALE, 409);
    Object.assign(song.xray, text, { updatedAt: new Date().toISOString() });
    await writeCatalog(catalog);
    return json({ ok: true, xray: song.xray });
}

async function remove(body) {
    const catalog = await readCatalog();
    const song = findSong(catalog, body.collectionId, body.songId);
    if (!song) return json({ error: 'Unknown song' }, 404);
    if (!song.xray) return json({ ok: true });
    if (stale(song, body.baseRev, '', { checkText: false })) return json(STALE, 409);
    const { key } = song.xray;
    delete song.xray;
    await writeCatalog(catalog);
    await deleteAudio(key).catch((e) => console.error('xray cleanup', e));
    return json({ ok: true });
}

export const config = { path: '/api/xray' };
