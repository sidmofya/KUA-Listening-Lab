import { findCollection, isLive, json, readCatalog, store } from '../lib/common.mjs';

// POST /api/play – one record per play: a version counts once it has played
// 30 seconds since its song was loaded (the listening room decides that).
// Each play is its own blob, keyed song/version/listener/time-mode, so the
// Studio can count plays and listeners from the key list alone and
// simultaneous listeners never overwrite each other.
export default async (req) => {
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
    const p = await req.json().catch(() => null);
    if (!p || !/^[a-z0-9]{8,64}$/.test(p.listenerId || '') || !['v1', 'v2'].includes(p.version) || !['vote', 'listen'].includes(p.mode)) {
        return json({ error: 'Bad play' }, 400);
    }

    const catalog = await readCatalog();
    const collection = findCollection(catalog, p.collection);
    const song = collection?.songs[p.songId];
    if (!song || !isLive(song, collection) || !song[p.version]) return json({ error: 'Unknown song' }, 404);

    const now = new Date();
    const stamp = `${now.getTime()}.${Math.random().toString(36).slice(2, 7)}`; // unique even within one millisecond
    const key = `${song.id}/${p.version}/${p.listenerId}/${stamp}-${p.mode === 'listen' ? 'l' : 'v'}`;
    await store('plays').set(key, now.toISOString());
    return json({ ok: true });
};

export const config = { path: '/api/play' };
