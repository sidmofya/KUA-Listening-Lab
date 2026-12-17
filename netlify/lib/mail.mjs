import crypto from 'node:crypto';
import { secret, siteUrl, store } from './common.mjs';

// ---------------------------------------------------------------
// Listener updates: subscriber keys, signed links, Resend, email templates
//
// Lists: 'fresh' (Freshly baked: each new song) and 'monthly' (news + new music).
// Subscribers live in the `subscribers` store, one blob per contact, keyed by a hash
// of the address so the same person signs up once per channel.
// ---------------------------------------------------------------

export const LISTS = {
    fresh: { name: 'Freshly baked', blurb: 'each new song as it comes out of the oven, about one a week' },
    monthly: { name: 'Monthly', blurb: 'news and the month’s new music, once a month' }
};

export const BATCH = 100; // Resend's batch limit

export function subscriberKey(channel, contact) {
    return `${channel}/${crypto.createHash('sha256').update(contact).digest('hex').slice(0, 32)}`;
}

export function normaliseEmail(s) {
    const e = String(s || '').trim().toLowerCase();
    return e.length <= 254 && /^[^\s@"<>,;]+@[^\s@"<>,;]+\.[a-z]{2,}$/.test(e) ? e : null;
}

// E.164: a plus, then 8 to 15 digits with no leading zero.
export function normalisePhone(s) {
    const raw = String(s || '').trim();
    const digits = raw.replace(/\D/g, '');
    return raw.startsWith('+') && /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
}

// ---------------------------------------------------------------
// Signed links: one token per subscriber opens confirm, manage and unsubscribe.
// ---------------------------------------------------------------

function sign(key) {
    const s = secret();
    if (!s) throw new Error('SESSION_SECRET is not set on the server');
    return crypto.createHmac('sha256', s).update(`updates.${key}`).digest('base64url').slice(0, 24);
}

export function linkToken(key) {
    return `${Buffer.from(key).toString('base64url')}.${sign(key)}`;
}

export function readLinkToken(token) {
    const [k, sig] = String(token || '').split('.');
    if (!k || !sig) return null;
    const key = Buffer.from(k, 'base64url').toString();
    if (!/^(email|sms)\/[0-9a-f]{32}$/.test(key)) return null;
    const expected = sign(key);
    return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? key : null;
}

export const links = (key) => {
    const t = linkToken(key);
    return {
        confirm: `${siteUrl()}/api/subscribe/confirm?t=${t}`,
        manage: `${siteUrl()}/api/subscribe/manage?t=${t}`,
        unsubscribe: `${siteUrl()}/api/subscribe/manage?t=${t}&u=1`,
        oneClick: `${siteUrl()}/api/subscribe/unsubscribe?t=${t}`
    };
};

// ---------------------------------------------------------------
// Sending, through Resend's HTTP API (no SDK). MAIL_DRY_RUN=1 writes each
// message to the `outbox` store instead, for local testing.
// ---------------------------------------------------------------

function fromAddress() {
    return process.env.UPDATES_FROM || 'KŮA <updates@example.com>';
}

function envelope(m) {
    return {
        from: fromAddress(),
        to: [m.to],
        subject: m.subject,
        html: m.html,
        text: m.text,
        ...(process.env.UPDATES_REPLY_TO ? { reply_to: process.env.UPDATES_REPLY_TO } : {}),
        ...(m.headers ? { headers: m.headers } : {})
    };
}

async function dryRun(messages) {
    const outbox = store('outbox');
    const stamp = `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`; // unique even within one millisecond
    await Promise.all(messages.map((m, i) => outbox.setJSON(`${stamp}-${String(i).padStart(3, '0')}`, envelope(m))));
}

async function resend(path, body, idempotencyKey) {
    const res = await fetch(`https://api.resend.com${path}`, {
        method: 'POST',
        headers: {
            authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'content-type': 'application/json',
            ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {})
        },
        signal: AbortSignal.timeout(9000),
        body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Resend: ${data.message || data.error || `HTTP ${res.status}`}`);
    return data;
}

export async function sendEmail(message) {
    if (process.env.MAIL_DRY_RUN) return dryRun([message]);
    if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set on the server');
    return resend('/emails', envelope(message));
}

// Up to BATCH messages in one call. The idempotency key stops a retried batch going out twice.
export async function sendEmails(messages, idempotencyKey) {
    if (!messages.length) return;
    if (process.env.MAIL_DRY_RUN) return dryRun(messages);
    if (!process.env.RESEND_API_KEY) throw new Error('RESEND_API_KEY is not set on the server');
    return resend('/emails/batch', messages.map(envelope), idempotencyKey);
}

// Gmail and Yahoo ask bulk senders for a one-click unsubscribe header.
function listHeaders(key) {
    const l = links(key);
    return { 'List-Unsubscribe': `<${l.oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}

// ---------------------------------------------------------------
// Templates. Tables and inline styles, since email clients ignore most CSS.
// ---------------------------------------------------------------

const C = {
    bg: '#1b1a18', card: '#24221f', ink: '#ffffff', muted: '#a8a29b', line: '#3a3632', copper: '#d4a574',
    cond: "'Archivo Narrow','Arial Narrow',Arial,sans-serif",
    ui: "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif",
    mono: "'IBM Plex Mono',Menlo,Consolas,monospace"
};

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function songLink(collection, song) {
    const slug = song.id.startsWith(`${collection.id}-`) ? song.id.slice(collection.id.length + 1) : song.id;
    return `${siteUrl()}/${encodeURIComponent(collection.id)}/${encodeURIComponent(slug)}`;
}

// SVG covers (the generative fallback) don't show in Gmail or Outlook, so those songs get a copper tile instead.
function coverUrl(song) {
    return song.cover && song.cover.source !== 'generative' ? `${siteUrl()}/api/cover/${song.cover.key}` : null;
}

function coverTag(song, size) {
    const url = coverUrl(song);
    return url
        ? `<img src="${esc(url)}" width="${size}" height="${size}" alt="" style="display:block;width:${size}px;height:${size}px;border:0;object-fit:cover">`
        : `<div style="width:${size}px;height:${size}px;background-color:#8a4f26;background-image:linear-gradient(135deg,#b87333,#3b1714)"></div>`;
}

function button(href, label) {
    return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 4px"><tr><td style="background:${C.ink}">
        <a href="${esc(href)}" style="display:inline-block;padding:13px 22px;font-family:${C.ui};font-size:13px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#000;text-decoration:none">${esc(label)}</a>
    </td></tr></table>`;
}

const kicker = (t) => `<div style="font-family:${C.mono};font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${C.muted}">${esc(t)}</div>`;
const heading = (t, size = 40) => `<h1 style="margin:10px 0 0;font-family:${C.cond};font-weight:700;font-size:${size}px;line-height:1.05;letter-spacing:-.01em;color:${C.ink}">${t}</h1>`;
const para = (html) => `<p style="margin:14px 0 0;font-family:${C.ui};font-size:15px;line-height:1.6;color:#e8e4df">${html}</p>`;

// Plain text → paragraphs: blank lines split them, single line breaks stay, bare links become links.
function prose(text) {
    return String(text || '').trim().split(/\n\s*\n/).filter(Boolean).map((p) => para(
        esc(p.trim()).replace(/\n/g, '<br>').replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, (u) => `<a href="${u}" style="color:${C.copper}">${u}</a>`)
    )).join('');
}

function layout({ preheader, body, footer }) {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light">
<link href="https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@700&family=IBM+Plex+Mono:wght@500&family=Inter:wght@400;600&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${C.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="background:#fff;padding:8px 14px;font-family:${C.cond};font-weight:700;font-size:19px;color:#000">AB/noCD<sup style="font-size:9px">®</sup> <span style="font-family:${C.mono};font-weight:500;font-size:10px;letter-spacing:.08em;color:#555">KŮA LISTENING LAB</span></td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.line};border-top:0;padding:28px 26px 30px">${body}</td></tr>
<tr><td style="padding:18px 4px 0;font-family:${C.ui};font-size:12px;line-height:1.6;color:${C.muted}">${footer}</td></tr>
</table></td></tr></table></body></html>`;
}

function footerFor(key, why) {
    const l = links(key);
    const address = process.env.MAIL_POSTAL_ADDRESS ? `<br>${esc(process.env.MAIL_POSTAL_ADDRESS)}` : '';
    return {
        html: `${esc(why)}<br><a href="${esc(l.manage)}" style="color:${C.muted}">Choose what you get</a> · <a href="${esc(l.unsubscribe)}" style="color:${C.muted}">Unsubscribe</a>${address}`,
        text: `${why}\nChoose what you get: ${l.manage}\nUnsubscribe: ${l.unsubscribe}${process.env.MAIL_POSTAL_ADDRESS ? `\n${process.env.MAIL_POSTAL_ADDRESS}` : ''}`
    };
}

const siteName = () => siteUrl().replace(/^https?:\/\//, '');

export function confirmEmail({ key, to, lists }) {
    const l = links(key);
    const chosen = lists.filter((x) => LISTS[x]).map((x) => `${LISTS[x].name}: ${LISTS[x].blurb}`);
    const html = layout({
        preheader: 'One tap and you’re on the list.',
        body: `${kicker('KŮA updates')}${heading('Confirm your sign-up.')}
            ${para('Tap below and you’ll get:')}
            <ul style="margin:10px 0 0;padding-left:20px;font-family:${C.ui};font-size:15px;line-height:1.6;color:#e8e4df">${chosen.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
            ${button(l.confirm, 'Confirm')}
            ${para(`<span style="color:${C.muted};font-size:13px">Didn’t ask for this? Ignore this email and you won’t hear from us.</span>`)}`,
        footer: `Sent because someone entered this address at ${esc(siteName())}.`
    });
    const text = `Confirm your KŮA updates.\n\nOpen this link and you'll get:\n${chosen.map((c) => `- ${c}`).join('\n')}\n\n${l.confirm}\n\nDidn't ask for this? Ignore this email and you won't hear from us.`;
    return { to, subject: 'Confirm your KŮA updates', html, text };
}

export function freshEmail({ key, to, collection, song }) {
    const link = songLink(collection, song);
    const foot = footerFor(key, `You’re getting Freshly baked because you signed up at ${siteName()}.`);
    const blurb = 'A new song just came out of the oven, in two versions. Hear both blind and vote for the one you like better. Your vote tells KŮA what kind of music to make more of.';
    const html = layout({
        preheader: `${song.title}: a new KŮA song, in two versions.`,
        body: `${kicker(`Freshly baked · ${collection.name}`)}
            <a href="${esc(link)}" style="display:block;margin-top:18px">${coverTag(song, 240)}</a>
            ${heading(esc(song.title))}
            ${para(esc(blurb))}
            ${button(link, 'Listen and vote')}`,
        footer: foot.html
    });
    const text = `Freshly baked · ${collection.name}\n\n${song.title}\n\n${blurb}\n\nListen and vote: ${link}\n\n--\n${foot.text}`;
    return { to, subject: `Freshly baked: ${song.title}`, html, text, headers: listHeaders(key) };
}

// songs: [{ collection, song }]
export function monthlyEmail({ key, to, subject, news, songs, month }) {
    const foot = footerFor(key, `You’re getting the KŮA monthly because you signed up at ${siteName()}.`);
    const rows = songs.map(({ collection, song }) => {
        const link = songLink(collection, song);
        return `<tr>
            <td width="72" style="padding:10px 14px 10px 0;vertical-align:middle"><a href="${esc(link)}">${coverTag(song, 64)}</a></td>
            <td style="padding:10px 0;vertical-align:middle;font-family:${C.ui}">
                <a href="${esc(link)}" style="font-family:${C.cond};font-weight:700;font-size:20px;color:${C.ink};text-decoration:none">${esc(song.title)}</a><br>
                <span style="font-family:${C.mono};font-size:11px;letter-spacing:.06em;color:${C.muted}">${esc(collection.name.toUpperCase())}</span>
            </td>
            <td align="right" style="padding:10px 0;vertical-align:middle"><a href="${esc(link)}" style="font-family:${C.ui};font-size:12px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:${C.copper};text-decoration:none">Listen →</a></td>
        </tr>`;
    }).join('');
    const music = songs.length
        ? `<div style="margin-top:28px;border-top:1px solid ${C.line};padding-top:16px">${kicker('New this month')}
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px">${rows}</table></div>`
        : '';
    const html = layout({
        preheader: String(news || '').trim().split('\n')[0].slice(0, 120) || `New music from KŮA, ${month}.`,
        body: `${kicker(`Monthly · ${month}`)}${heading(esc(subject), 36)}${prose(news)}${music}${button(siteUrl(), 'Enter the listening room')}`,
        footer: foot.html
    });
    const textSongs = songs.length ? `\n\nNew this month:\n${songs.map(({ collection, song }) => `- ${song.title} (${collection.name}): ${songLink(collection, song)}`).join('\n')}` : '';
    const text = `Monthly · ${month}\n\n${subject}\n\n${String(news || '').trim()}${textSongs}\n\nEnter the listening room: ${siteUrl()}\n\n--\n${foot.text}`;
    return { to, subject, html, text, headers: listHeaders(key) };
}

export function monthName(d = new Date()) {
    return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}
