import { json, mailReady, siteUrl, store } from '../lib/common.mjs';
import { LISTS, confirmEmail, linkToken, normaliseEmail, normalisePhone, readLinkToken, sendEmail, subscriberKey } from '../lib/mail.mjs';

// Listener updates.
//   POST /api/subscribe              { channel: 'email'|'sms', email?, phone?, consent?, lists, listenerId?, source?, website }
//   GET  /api/subscribe/confirm?t=   confirms an email sign-up (link from the confirmation email)
//   GET  /api/subscribe/manage?t=    choose lists or unsubscribe; POST saves (&u=1 leads with unsubscribe)
//   POST /api/subscribe/unsubscribe?t=   one-click unsubscribe (the List-Unsubscribe header)
//
// Record: { channel, contact, lists, status: pending|active|waiting|unsubscribed, ... }
// 'waiting' is a text sign-up: kept with its consent until an SMS service sends a confirmation text.

const CONFIRM_RESEND_MS = 10 * 60 * 1000;
const SMS_CONSENT = 'I agree to receive texts from KŮA at this number. Message and data rates may apply; reply STOP to stop. Texts start soon, and the first one will ask you to confirm.';

export default async (req) => {
    const url = new URL(req.url);
    const route = url.pathname.replace(/^\/api\/subscribe\/?/, '');
    const subs = store('subscribers');

    if (route === '' && req.method === 'POST') return signUp(req, subs);

    const key = readLinkToken(url.searchParams.get('t'));
    if (['confirm', 'manage', 'unsubscribe'].includes(route) && !key) {
        return page('Link not recognised', `<h1>That link doesn’t work.</h1><p>It may have been cut short. Open the newest email from us and try its link again.</p>${back()}`, 400);
    }
    const sub = key && await subs.get(key, { type: 'json' });

    if (route === 'confirm' && req.method === 'GET') {
        if (!sub) return gone();
        // An old confirmation link never undoes an unsubscribe; coming back takes the manage page or a new sign-up.
        if (sub.status === 'unsubscribed') {
            return page('Unsubscribed', `<div class="kicker">KŮA updates</div><h1>You’re unsubscribed.</h1>
                <p>${esc(sub.contact)} is off the list. Changed your mind?</p><a class="cta" href="${manageHref(key)}">Choose what you get</a>`);
        }
        if (sub.status === 'pending') {
            Object.assign(sub, { status: 'active', confirmedAt: new Date().toISOString() });
            await subs.setJSON(key, sub);
        }
        return page('You’re in', `<div class="kicker">KŮA updates</div><h1>You’re in.</h1>
            <p>You’ll get ${listPhrase(sub.lists)} at ${esc(sub.contact)}.</p>${back('Go to the listening room')}
            <p class="small"><a href="${manageHref(key)}">Change what you get</a></p>`);
    }

    // One-click unsubscribe from a mail client: answer plainly, no page.
    if (route === 'unsubscribe' && req.method === 'POST') {
        if (sub) await unsubscribe(subs, key, sub);
        return new Response('Unsubscribed', { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }

    if (route === 'manage') {
        if (!sub) return gone();
        if (req.method === 'POST') {
            const form = await req.formData().catch(() => new FormData());
            const lists = Object.keys(LISTS).filter((l) => form.get(l));
            if (form.get('action') === 'unsubscribe' || !lists.length) {
                await unsubscribe(subs, key, sub);
                return page('Unsubscribed', `<div class="kicker">KŮA updates</div><h1>You’re off the list.</h1>
                    <p>We won’t send anything more to ${esc(sub.contact)}.</p>${back()}`);
            }
            sub.lists = lists;
            if (sub.status === 'unsubscribed') {
                // Coming back. The signed link came by email, so it proves the address; a phone waits for the SMS service as before.
                sub.status = sub.channel === 'email' ? 'active' : 'waiting';
                delete sub.unsubscribedAt;
            }
            sub.updatedAt = new Date().toISOString();
            await subs.setJSON(key, sub);
            return page('Saved', `<div class="kicker">KŮA updates</div><h1>Saved.</h1><p>You’ll get ${listPhrase(lists)}.</p>${back()}`);
        }
        return managePage(key, sub, url.searchParams.has('u'));
    }

    return json({ error: 'Not found' }, 404);
};

async function signUp(req, subs) {
    const b = await req.json().catch(() => null);
    if (!b) return json({ error: 'Bad request' }, 400);
    // Bots fill every field, people never see this one: pretend it worked.
    if (b.website) return json({ ok: true });

    const lists = Object.keys(LISTS).filter((l) => Array.isArray(b.lists) && b.lists.includes(l));
    if (!lists.length) return json({ error: 'Choose at least one: Freshly baked or Monthly.' }, 400);

    const channel = b.channel === 'sms' ? 'sms' : 'email';
    const contact = channel === 'email' ? normaliseEmail(b.email) : normalisePhone(b.phone);
    if (!contact) {
        return json({ error: channel === 'email' ? 'That email address doesn’t look right.' : 'Enter your mobile number with its country code, e.g. +260 97 123 4567.' }, 400);
    }
    if (channel === 'sms' && b.consent !== true) return json({ error: 'Tick the box to agree to receive texts.' }, 400);
    if (channel === 'email' && !mailReady()) return json({ error: 'Email updates aren’t switched on yet.' }, 503);

    const key = subscriberKey(channel, contact);
    const now = new Date().toISOString();
    const prior = await subs.get(key, { type: 'json' });
    const sub = prior || { channel, contact, lists: [], createdAt: now };
    sub.listenerId = /^[a-z0-9]{8,64}$/.test(b.listenerId || '') ? b.listenerId : sub.listenerId;
    sub.source = String(b.source || sub.source || '').slice(0, 20);
    sub.updatedAt = now;

    if (channel === 'sms') {
        // Adding lists only: removing them takes the manage link.
        sub.lists = sub.status === 'unsubscribed' ? lists : [...new Set([...sub.lists, ...lists])];
        sub.status = 'waiting';
        sub.consent = { text: SMS_CONSENT, at: now };
        delete sub.unsubscribedAt;
        await subs.setJSON(key, sub);
        return json({ ok: true, channel });
    }

    if (sub.status === 'active') {
        sub.lists = [...new Set([...sub.lists, ...lists])];
        await subs.setJSON(key, sub);
        return json({ ok: true, channel });
    }

    // New, still pending, or coming back after unsubscribing: confirm by email first.
    sub.lists = sub.status === 'pending' ? [...new Set([...sub.lists, ...lists])] : lists;
    sub.status = 'pending';
    delete sub.unsubscribedAt;
    const due = !sub.confirmSentAt || Date.now() - Date.parse(sub.confirmSentAt) > CONFIRM_RESEND_MS;
    if (due) sub.confirmSentAt = now;
    await subs.setJSON(key, sub);
    if (due) {
        try {
            await sendEmail(confirmEmail({ key, to: contact, lists: sub.lists }));
        } catch (e) {
            console.error('confirm email failed', e);
            delete sub.confirmSentAt;
            await subs.setJSON(key, sub);
            return json({ error: 'We couldn’t send the confirmation email. Try again in a minute.' }, 502);
        }
    }
    return json({ ok: true, channel });
}

async function unsubscribe(subs, key, sub) {
    if (sub.status === 'unsubscribed') return;
    Object.assign(sub, { status: 'unsubscribed', unsubscribedAt: new Date().toISOString() });
    await subs.setJSON(key, sub);
}

// ---------------------------------------------------------------
// Pages, styled like the listening room's cards
// ---------------------------------------------------------------

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const manageHref = (key) => `/api/subscribe/manage?t=${linkToken(key)}`;
const back = (label = 'Back to the listening room') => `<a class="cta" href="${esc(siteUrl())}/">${label}</a>`;
const gone = () => page('Not found', `<h1>We can’t find that sign-up.</h1><p>It may have been removed. You can sign up again from the listening room.</p>${back()}`, 404);

function listPhrase(lists) {
    const names = lists.filter((l) => LISTS[l]).map((l) => LISTS[l].name);
    return names.length === 2 ? `${names[0]} and ${names[1]}` : names[0] || 'nothing';
}

function managePage(key, sub, leadWithUnsubscribe) {
    const where = sub.channel === 'email' ? esc(sub.contact) : `${esc(sub.contact)} (texts)`;
    const status = sub.status === 'unsubscribed' ? '<p>You’re unsubscribed at the moment. Tick a list and save to come back.</p>'
        : sub.status === 'pending' ? '<p>This address still needs confirming: use the link in the confirmation email.</p>'
        : sub.status === 'waiting' ? '<p>Texts haven’t started yet. The first one will ask you to confirm.</p>' : '';
    const boxes = Object.entries(LISTS).map(([id, l]) => `<label class="check"><input type="checkbox" name="${id}" value="1"${sub.status !== 'unsubscribed' && sub.lists.includes(id) ? ' checked' : ''}>
        <span><b>${esc(l.name)}</b><small>${esc(l.blurb.charAt(0).toUpperCase() + l.blurb.slice(1))}.</small></span></label>`).join('');
    const unsub = `<button class="cta${leadWithUnsubscribe ? '' : ' ghost'}" name="action" value="unsubscribe" type="submit">Unsubscribe from everything</button>`;
    const save = `<button class="cta${leadWithUnsubscribe ? ' ghost' : ''}" name="action" value="save" type="submit">Save</button>`;
    return page('Your KŮA updates', `<div class="kicker">KŮA updates · ${where}</div>
        <h1>${leadWithUnsubscribe ? 'Unsubscribe?' : 'What you get.'}</h1>${status}
        <form method="post">${boxes}${leadWithUnsubscribe ? unsub + save : save + unsub}</form>`);
}

function page(title, body, status = 200) {
    return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${esc(title)} · AB/noCD</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@700&family=IBM+Plex+Mono:wght@500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{min-height:100vh;display:grid;place-items:center;padding:56px 16px 24px;font-family:Inter,system-ui,sans-serif;color:#fff;-webkit-font-smoothing:antialiased;
  background:radial-gradient(ellipse at 20% 0%,#3a3633 0%,transparent 55%),radial-gradient(ellipse at 90% 10%,#3b1714 0%,transparent 45%),#1b1a18}
nav{position:fixed;top:0;left:0;right:0;height:40px;display:flex;align-items:center;padding:0 12px;background:#fff;color:#000;font:700 19px 'Archivo Narrow','Arial Narrow',sans-serif}
nav a{color:inherit;text-decoration:none}
main{width:min(440px,100%);padding:26px 24px 24px;background:rgba(22,20,18,.92);border:1px solid rgba(255,255,255,.78)}
h1{margin-top:8px;font:700 44px/1 'Archivo Narrow','Arial Narrow',sans-serif;letter-spacing:-.02em}
p{margin-top:12px;font-size:14px;line-height:1.6;color:rgba(255,255,255,.82)}
p.small{font-size:12px}
a{color:#d4a574}
.kicker{font:500 11px 'IBM Plex Mono',Menlo,monospace;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.6);overflow-wrap:anywhere}
.check{display:flex;gap:12px;align-items:flex-start;margin-top:14px;padding:12px;border:1px solid rgba(255,255,255,.16);cursor:pointer}
.check input{margin-top:3px;width:16px;height:16px;accent-color:#d4a574}
.check b{display:block;font-size:14px;font-weight:600}
.check small{display:block;margin-top:2px;font-size:12.5px;line-height:1.5;color:rgba(255,255,255,.65)}
.cta{display:block;width:100%;margin-top:18px;padding:13px;border:0;background:#fff;color:#000;font:600 14px Inter,system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;text-align:center;text-decoration:none;cursor:pointer}
.cta:hover{background:#d4a574}
.cta.ghost{margin-top:10px;background:transparent;color:#fff;border:1px solid rgba(255,255,255,.16)}
.cta.ghost:hover{border-color:#d4a574;background:transparent}
:focus-visible{outline:2px solid #d4a574;outline-offset:2px}
</style></head><body><nav><a href="${esc(siteUrl())}/">AB/noCD<sup style="font-size:9px">®</sup></a></nav><main>${body}</main></body></html>`,
    { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
}

export const config = { path: ['/api/subscribe', '/api/subscribe/*'] };
