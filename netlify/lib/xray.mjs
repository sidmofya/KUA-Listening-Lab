import crypto from 'node:crypto';

// X-ray: an optional, artist-curated audio extra per song ("How this song began" in the room).
// A stored song may carry one `xray` object; absence means off. Only a fully published entry
// is ever stored:
//   { key: "<songId>/xray/<rev>", rev, size, type, durationSec, note, description, uploadedAt, updatedAt }
// Listeners see the allowlisted projection from publicXray() and nothing else.

export const XRAY = {
    // One stored part, the same size as the audio CHUNK in common.mjs, so the clip is a single request.
    maxBytes: 4 * 1024 * 1024,
    maxSec: 600,
    descMax: 1500,
    noteMax: 280,
    types: ['audio/mpeg', 'audio/mp3']
};

// Plain text: control characters out (newlines kept), whitespace trimmed. Returns null when too long.
export function cleanText(value, max) {
    const s = String(value ?? '')
        .replace(/\r\n?/g, '\n')
        .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '')
        .trim();
    return s.length > max ? null : s;
}

// An MP3 starts with an ID3 tag or an MPEG audio frame sync (11 set bits).
export function sniffMp3(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (b.length < 4) return false;
    if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true; // "ID3"
    return b[0] === 0xff && (b[1] & 0xe0) === 0xe0;
}

export function validDuration(value) {
    const n = typeof value === 'string' ? Number(value.trim()) : value;
    return typeof n === 'number' && Number.isFinite(n) && n > 0 && n <= XRAY.maxSec ? Math.round(n * 100) / 100 : null;
}

export function newRev() {
    return Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
}

export const XRAY_KEY = /^[^/]+\/xray\/[a-z0-9]+$/;

// The listener-facing descriptor, or null for anything incomplete or malformed.
export function publicXray(x) {
    if (!x || typeof x !== 'object') return null;
    if (typeof x.key !== 'string' || !XRAY_KEY.test(x.key) || typeof x.rev !== 'string' || !x.key.endsWith(`/xray/${x.rev}`)) return null;
    const durationSec = validDuration(x.durationSec);
    if (!durationSec) return null;
    if (typeof x.description !== 'string' || !x.description.trim()) return null;
    return {
        src: `/api/audio/${x.key.split('/').map(encodeURIComponent).join('/')}`,
        durationSec,
        note: typeof x.note === 'string' ? x.note : '',
        description: x.description
    };
}
