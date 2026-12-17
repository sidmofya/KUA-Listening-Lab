#!/usr/bin/env node
// End-to-end check of the X-ray ("How this song began") in the listening room, in Chromium.
// Runs against a LOCAL dev server only, with isolated Blobs:
//   npx netlify dev --offline
//   node scripts/check-xray-room.mjs [--base http://localhost:8888] [--clip ../Listening-Studio-Xray/friend-zone-origin.mp3] [--quick] [--shots dir]
// It seeds two fixture collections with scripts/seed-local.mjs, then plays through the brief's
// acceptance checks and prints PASS/FAIL per check. --quick skips the real-time 42-second play.
// Needs Playwright with Chromium installed (not a dependency of this repo).

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const require = createRequire(import.meta.url);
let chromium;
try {
    ({ chromium } = require('playwright'));
} catch (e) {
    console.error('This check needs Playwright with Chromium (npm i -g playwright && npx playwright install chromium).');
    process.exit(2);
}

const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i === -1 ? fallback : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true;
};
const BASE = String(arg('base', 'http://localhost:8888')).replace(/\/$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
    console.error('Local dev server only.');
    process.exit(1);
}
const CLIP = arg('clip', '../Listening-Studio-Xray/friend-zone-origin.mp3');
const QUICK = !!arg('quick', false);
const SHOTS = arg('shots', null);
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

// Fixtures: in xray-test the first song has the clip; in xray-wrap the second one does.
const seed = (...a) => execFileSync('node', ['scripts/seed-local.mjs', '--base', BASE, ...a], { stdio: 'pipe', encoding: 'utf8' });
seed('--collection', 'xray-test', '--xray', CLIP, '--song', 'Friend Zone');
seed('--collection', 'xray-wrap', '--xray', CLIP, '--song', 'Halfway Is No Way');
const FZ = 'xray-test-friend-zone', HW = 'xray-test-halfway-is-no-way';

const results = [];
async function check(name, fn) {
    try {
        await fn();
        results.push([true, name]);
        console.log(`PASS  ${name}`);
    } catch (e) {
        results.push([false, name, e.message]);
        console.log(`FAIL  ${name}\n      ${e.message.split('\n')[0]}`);
    }
}
const expect = (cond, msg) => {
    if (!cond) throw new Error(msg);
};
const same = (a, b, msg) => expect(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });

// A fresh listener: own browser storage, request log and page errors.
async function listener({ path = '/xray-test/friend-zone', storage = null, viewport = { width: 1280, height: 800 } } = {}) {
    const context = await browser.newContext({ viewport, permissions: ['clipboard-read', 'clipboard-write'] });
    if (storage) await context.addInitScript((s) => localStorage.setItem('abnocd:v1', JSON.stringify(s)), storage);
    const page = await context.newPage();
    const log = { xray: [], vote: [], play: [], errors: [] };
    page.on('request', (r) => {
        const u = r.url();
        if (u.includes('/xray/')) log.xray.push(u);
        if (u.endsWith('/api/vote')) log.vote.push(u);
        if (u.endsWith('/api/play')) log.play.push(u);
    });
    page.on('pageerror', (e) => log.errors.push(e.message));
    await page.goto(BASE + path);
    await page.click('#enterPlay');
    await page.waitForFunction(() => song && !loading && decks.A.el);
    return { context, page, log };
}

const state = (page) => page.evaluate(() => ({
    song: song?.id, active: xr.active, live, A: !!decks.A.el && !decks.A.el.paused, B: !!decks.B.el && !decks.B.el.paused,
    clipSrc: xrayEl?.getAttribute('src') || null, clipPaused: xrayEl ? xrayEl.paused : null,
    voteOpen: $('vote').classList.contains('open'), thanks: !$('voteThanks').hidden, row: !$('thanksXray').hidden,
    card: !$('xrayCard').hidden, overlay: $('xrayOverlay').classList.contains('open'), focus: document.activeElement?.id || document.activeElement?.tagName,
    label: $('xrayPlayLabel').textContent, thanksNext: $('thanksNext').textContent, outbox: store.outbox.length
}));

const setHeard = (page, a, b) => page.evaluate(([a, b]) => {
    const h = store.heard[song.id] || (store.heard[song.id] = {});
    h[decks.A.version] = a;
    h[decks.B.version] = b;
}, [a, b]);

async function vote(page, choice = 'A') {
    await setHeard(page, 16, 16);
    await page.evaluate(() => openVote());
    await page.click(`.choice[data-choice="${choice}"]`);
    if (await page.isVisible('#voteName')) await page.fill('#voteName', 'Tester');
    await page.click('#voteSubmit');
    await page.waitForFunction(() => !$('voteThanks').hidden);
}

const accounting = (page) => page.evaluate(() => JSON.stringify({ heard: store.heard, pos: store.pos, switches: store.switches, playOutbox: store.playOutbox, outbox: store.outbox, votes: store.votes, playedNow }));

async function studioSession() {
    const ctx = await browser.newContext();
    const env = fs.readFileSync('.env', 'utf8');
    const password = process.env.STUDIO_PASSWORD || env.match(/^STUDIO_PASSWORD=(.*)$/m)?.[1]?.trim();
    await ctx.request.post(`${BASE}/api/admin/login`, { data: { password } });
    return ctx;
}
const studio = await studioSession();
const tallies = async () => (await (await studio.request.get(`${BASE}/api/admin/plays`)).json());
const serverVotes = async () => (await (await studio.request.get(`${BASE}/api/admin/votes`)).json()).votes.length;

// ---------------------------------------------------------------

await check('Blind session: no invitation, picker entry or clip request before a vote, either deck assignment, below and above 15 s', async () => {
    for (const flip of [false, true]) {
        const { context, page, log } = await listener({ storage: { flips: { [FZ]: flip }, mode: 'vote' } });
        expect(await page.evaluate((f) => (decks.A.version === 'v2') === f, flip), 'flip fixture not applied');
        for (const [a, b] of [[14.5, 14.5], [15.5, 14.5], [15.5, 15.5]]) {
            await setHeard(page, a, b);
            await page.click('#pickerToggle');
            expect(!(await page.locator('#pickerList [data-xray]').count()), `picker entry shown before a vote (${a}/${b})`);
            await page.click('#pickerToggle');
        }
        await page.evaluate(() => openVote());
        const s = await state(page);
        expect(s.voteOpen && !s.row, 'vote form should open with no invitation');
        expect(!(await page.innerText('#vote')).includes('How this song began'), 'clip text visible in the vote form');
        expect(!(await page.textContent('#xrayNote')) && !(await page.textContent('#xrayDescText')), 'clip note or description in the page before a vote');
        await page.click('.choice[data-choice="B"]');
        if (await page.isVisible('#voteName')) await page.fill('#voteName', 'Tester');
        await page.click('#voteSubmit');
        await page.waitForFunction(() => !$('voteThanks').hidden);
        const after = await state(page);
        expect(after.row, 'invitation should show after the vote');
        expect(after.focus === 'thanksShare', `initial focus should stay on Share, was ${after.focus}`);
        expect(!log.xray.length, 'clip requested before the tap');
        await page.click('#thanksXray');
        await page.waitForFunction(() => xrayEl.currentTime > 0.3);
        expect(log.xray.length > 0, 'clip not requested after the tap');
        expect(!log.errors.length, log.errors.join('; '));
        await context.close();
    }
});

await check('Mixed collection: song without a clip shows nothing; malformed descriptors are ignored', async () => {
    const { context, page, log } = await listener({ path: '/xray-test/halfway-is-no-way' });
    await vote(page);
    expect(!(await state(page)).row, 'invitation shown for a song without a clip');
    await page.click('#thanksNext');
    await page.click('#pickerToggle');
    await page.evaluate(() => goToSong(1)); // back to Halfway in the picker
    expect(!(await page.locator('#pickerList [data-xray]').count()), 'picker entry for a song without a clip');
    await context.close();

    // Malformed data from the API never breaks the room.
    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage();
    const errors = [];
    p2.on('pageerror', (e) => errors.push(e.message));
    await p2.route('**/api/catalog', async (route) => {
        const res = await route.fetch();
        const data = await res.json();
        const songs = data.collections.find((c) => c.id === 'xray-test').songs;
        songs[0].xray = { src: 'javascript:alert(1)', durationSec: 'x', description: 7 };
        songs[1].xray = 'nonsense';
        await route.fulfill({ response: res, json: data });
    });
    await p2.goto(`${BASE}/xray-test/friend-zone`);
    await p2.click('#enterPlay');
    await p2.waitForFunction(() => song && !loading);
    await p2.evaluate(() => { store.votes[song.id] = { choice: 'A', version: 'v1', note: '', at: '' }; updateUI(); });
    await p2.click('#pickerToggle');
    expect(!(await p2.locator('#pickerList [data-xray]').count()), 'malformed descriptor produced an entry');
    expect(!errors.length, errors.join('; '));
    await ctx2.close();
    expect(!log.errors.length, log.errors.join('; '));
});

await check('Accounting: opening, seeking, replaying and closing the clip adds no heard time, plays, switches or votes', async () => {
    const { context, page, log } = await listener();
    await vote(page);
    await page.waitForFunction(() => store.outbox.length === 0); // the vote itself has reached the server
    const votesBefore = await serverVotes();
    const playsBefore = (await tallies()).total;
    const reqs = { vote: log.vote.length, play: log.play.length };
    const atOpen = await page.evaluate(() => {
        // Opening pauses the deck and saves its real position at that moment; from then on nothing may move.
        $('thanksXray').click();
        return JSON.stringify({ heard: store.heard, pos: store.pos, switches: store.switches, playOutbox: store.playOutbox, outbox: store.outbox, votes: store.votes, playedNow });
    });
    await page.waitForFunction(() => xrayEl.currentTime > 1);
    if (!QUICK) {
        await page.waitForFunction(() => xr.ended, null, { timeout: 60000 }); // the full clip, in real time
    } else {
        await page.locator('#xraySeek').fill('39');
        await page.waitForFunction(() => xr.ended, null, { timeout: 10000 });
    }
    expect((await state(page)).label === 'Replay', 'end state should offer Replay');
    expect(await page.isVisible('#xrayNote'), 'note should stay visible at the end');
    await page.click('#xrayPlay'); // Replay
    await page.waitForFunction(() => !xrayEl.paused && xrayEl.currentTime > 0.5);
    await page.locator('#xraySeek').fill('20');
    await page.waitForTimeout(1500);
    // 30 s "in the background" with the clip open: decks stay paused, nothing is counted.
    await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
    });
    const atClose = await page.evaluate(() => {
        const snap = JSON.stringify({ heard: store.heard, pos: store.pos, switches: store.switches, playOutbox: store.playOutbox, outbox: store.outbox, votes: store.votes, playedNow });
        $('xrayBack').click();
        return snap;
    });
    same(JSON.parse(atClose), JSON.parse(atOpen), 'listener state changed while the clip was open');
    same({ vote: log.vote.length, play: log.play.length }, reqs, 'requests sent while the clip was open');
    await page.waitForTimeout(500);
    expect(await serverVotes() === votesBefore, 'server vote count changed');
    expect((await tallies()).total === playsBefore, 'server play tally changed');
    expect(!log.errors.length, log.errors.join('; '));
    await context.close();
});

await check('First, changed and queued votes all offer the clip; the clip never sends a vote; offline is recoverable', async () => {
    const { context, page, log } = await listener();
    await page.route('**/api/vote', (r) => r.abort('internetdisconnected'));
    await vote(page, 'A');
    let s = await state(page);
    expect(s.row && s.outbox === 1, `queued vote: row ${s.row}, outbox ${s.outbox}`);
    const sent = log.vote.length;
    await page.click('#thanksXray');
    await page.waitForFunction(() => xrayEl.currentTime > 0.2);
    await page.click('#xrayBack');
    s = await state(page);
    expect(s.outbox === 1 && log.vote.length === sent, 'the clip touched the vote queue');
    await page.click('#thanksNext');
    await page.evaluate(() => goToSong(0));
    await page.waitForFunction(() => song && !loading);
    await page.unroute('**/api/vote');
    await vote(page, 'B'); // changed vote, and the queued one is flushed
    s = await state(page);
    expect(s.row && (await page.textContent('#thanksTitle')).startsWith('Changed to'), 'changed vote should offer the clip');
    expect(s.thanksNext === 'Back to the room', `changed vote destination: ${s.thanksNext}`);
    await page.waitForFunction(() => store.outbox.length === 0, null, { timeout: 5000 });
    await context.close();
});

await check('Continuation: next song, first Escape closes only the clip, Share sends the ordinary blind link', async () => {
    const { context, page } = await listener();
    await vote(page);
    const next = (await state(page)).thanksNext;
    expect(next.startsWith('Next song: Halfway Is No Way'), `destination: ${next}`);
    await page.click('#thanksXray');
    await page.waitForFunction(() => xrayEl.currentTime > 0.2);
    await page.keyboard.press('Escape');
    let s = await state(page);
    expect(!s.active && s.voteOpen && s.thanks && s.focus === 'thanksXray', `after first Escape: ${JSON.stringify(s)}`);
    expect(s.thanksNext === next, 'destination changed');
    await page.click('#thanksShare');
    const shared = await page.evaluate(() => navigator.clipboard.readText());
    expect(shared === `I made two versions of this song. Which one would you keep?\n${BASE}/xray-test/friend-zone`, `shared: ${shared}`);
    await page.keyboard.press('Escape'); // now the thank-you card's own Escape: on to the next song
    await page.waitForFunction(() => song.id === 'xray-test-halfway-is-no-way');
    expect(!(await state(page)).voteOpen, 'vote card should close');
    await context.close();
});

await check('Continuation: wrap to an earlier song, and the last vote leading to Finish', async () => {
    const { context, page } = await listener({ path: '/xray-wrap/halfway-is-no-way' });
    await vote(page); // Halfway (with the clip) first: next unvoted wraps to song 1
    let s = await state(page);
    expect(s.row && s.thanksNext.startsWith('Next song: Friend Zone'), `wrap: ${s.thanksNext}`);
    await page.click('#thanksXray');
    await page.click('#xrayBack');
    expect((await state(page)).thanksNext === s.thanksNext, 'wrap destination kept');
    await page.click('#thanksNext');
    await page.waitForFunction(() => song.id === 'xray-wrap-friend-zone' && !loading);
    await context.close();

    const l2 = await listener({ path: '/xray-test/halfway-is-no-way' });
    await vote(l2.page); // Halfway first, then Friend Zone is the last vote
    await l2.page.click('#thanksNext');
    await l2.page.waitForFunction(() => song.id === 'xray-test-friend-zone' && !loading);
    await vote(l2.page);
    s = await state(l2.page);
    expect(s.row && s.thanksNext === 'Finish', `last vote: ${s.thanksNext}`);
    await l2.page.click('#thanksXray');
    await l2.page.keyboard.press('Escape');
    await l2.page.click('#thanksNext');
    expect(await l2.page.evaluate(() => $('done').classList.contains('open')), 'Finish should open the done card');
    await l2.context.close();
});

await check('Return visit: reload after a vote (and a vote made before the clip existed) offers the clip in the picker; Just listen is uninterrupted', async () => {
    const early = { mode: 'vote', votes: { [FZ]: { choice: 'A', version: 'v1', note: '', at: '2026-01-01T00:00:00Z' } } };
    const { context, page, log } = await listener({ storage: early });
    expect(!(await state(page)).voteOpen, 'no vote form on arrival');
    await page.click('#pickerToggle');
    const entry = page.locator('#pickerList [data-xray]');
    expect((await entry.count()) === 1, 'picker entry missing for an earlier vote');
    expect((await page.locator('#pickerList > *').nth(1).getAttribute('data-xray')) !== null, 'entry should sit right below the mode selector');
    await entry.click();
    await page.waitForFunction(() => xrayEl.currentTime > 0.2);
    let s = await state(page);
    expect(s.overlay && s.card, 'detail should open in its own overlay');
    await page.click('#xrayBack');
    s = await state(page);
    expect(!s.active && s.focus === 'BUTTON' && await page.evaluate(() => document.activeElement.hasAttribute('data-xray')), `focus after Back: ${s.focus}`);
    expect(await page.evaluate(() => $('pickerPanel').classList.contains('open')), 'picker should be open again');

    await page.reload();
    await page.click('#enterPlay');
    await page.waitForFunction(() => song && !loading);
    expect(!(await state(page)).active && !log.errors.length, 'reload stranded a player');
    expect(new URL(page.url()).pathname === '/xray-test/friend-zone', `URL changed: ${page.url()}`);

    // Just listen: no prompts; the same quiet entry with the existing vote.
    await page.evaluate(() => setMode('listen'));
    await page.evaluate(() => pressDeck('A'));
    await page.waitForTimeout(500);
    expect(!(await state(page)).voteOpen && !(await page.isVisible('#barSelect')), 'Just listen shows a vote prompt');
    await page.click('#pickerToggle');
    expect((await page.locator('#pickerList [data-xray]').count()) === 1, 'Just listen entry missing');
    await context.close();

    const fresh = await listener({ storage: { mode: 'listen' } });
    await fresh.page.click('#pickerToggle');
    expect(!(await fresh.page.locator('#pickerList [data-xray]').count()), 'Just listen without a vote should show nothing');
    expect(!fresh.log.xray.length, 'clip requested in Just listen without a vote');
    await fresh.context.close();
});

await check('Transport: resume only the deck that was playing, from A, B, paused and mid-switch; no overlap', async () => {
    const { context, page } = await listener();
    await vote(page);
    await page.click('#thanksNext');
    await page.evaluate(() => goToSong(0));
    await page.waitForFunction(() => song.id === 'xray-test-friend-zone' && !loading);
    await page.click('#pickerToggle');

    const cases = {
        'A playing': () => { pressDeck('A'); },
        'B playing': () => { pressDeck('B'); },
        paused: () => { if (live && isPlaying(decks[live])) fadeOut(decks[live]); },
        'mid-switch': () => { pressDeck('A'); }
    };
    for (const [name, setup] of Object.entries(cases)) {
        await page.evaluate(setup);
        await page.waitForTimeout(700);
        if (name === 'mid-switch') await page.evaluate(() => pressDeck('B')); // A fading out, B starting
        const opened = await page.evaluate(() => {
            if (!$('pickerPanel').classList.contains('open')) $('pickerToggle').click();
            const before = { live, A: !decks.A.el.paused && !decks.A.pauseWhenSilent, B: !decks.B.el.paused && !decks.B.pauseWhenSilent, posA: decks.A.el.currentTime, posB: decks.B.el.currentTime };
            $('pickerList').querySelector('[data-xray]').click();
            return { ...before, afterA: !decks.A.el.paused, afterB: !decks.B.el.paused };
        });
        expect(!opened.afterA && !opened.afterB, `${name}: a deck kept playing under the clip`);
        await page.waitForTimeout(1200);
        const during = await page.evaluate(() => ({ posA: decks.A.el.currentTime, posB: decks.B.el.currentTime }));
        expect(Math.abs(during.posA - opened.posA) < 0.3 && Math.abs(during.posB - opened.posB) < 0.3, `${name}: deck positions moved`);
        await page.click('#xrayBack');
        await page.waitForTimeout(400);
        const s = await state(page);
        const want = name === 'paused' ? { A: false, B: false } : name === 'A playing' ? { A: true, B: false } : { A: false, B: true };
        same({ A: s.A, B: s.B }, want, `${name}: after Back`);
        expect(s.clipSrc === null, `${name}: clip not released`);
    }
    await context.close();
});

await check('Transport: rapid taps, blocked play, failed load with Retry, song change and Collections while open', async () => {
    const { context, page, log } = await listener();
    await vote(page);
    // Rapid taps
    await page.evaluate(() => {
        for (let i = 0; i < 5; i++) {
            $('thanksXray').click();
            $('xrayPlay').click();
            $('xrayBack').click();
        }
        $('thanksXray').click();
    });
    await page.waitForTimeout(600);
    let s = await state(page);
    expect(s.active && !s.A && !s.B, `rapid taps: ${JSON.stringify(s)}`);
    await page.click('#xrayBack');

    // Blocked play: the Play button works by hand afterwards.
    await page.evaluate(() => { xrayPlayer().play = () => Promise.reject(new DOMException('blocked', 'NotAllowedError')); });
    await page.click('#thanksXray');
    await page.waitForTimeout(300);
    s = await state(page);
    expect(s.active && s.clipPaused && s.label === 'Play', `blocked: ${JSON.stringify(s)}`);
    await page.evaluate(() => { delete xrayEl.play; });
    await page.click('#xrayPlay');
    await page.waitForFunction(() => !xrayEl.paused);
    await page.click('#xrayBack');

    // Network failure, then Retry
    await page.route('**/xray/**', (r) => r.abort('failed'));
    await page.click('#thanksXray');
    await page.waitForSelector('#xrayError [data-xray-retry]');
    expect((await page.textContent('#xrayError')).includes('Couldn’t load this clip.'), 'error text');
    expect(await page.evaluate(() => !!store.votes[song.id]), 'vote should stand');
    await page.unroute('**/xray/**');
    await page.click('#xrayError [data-xray-retry]');
    await page.waitForFunction(() => !xrayEl.paused && xrayEl.currentTime > 0.2);
    await page.click('#xrayBack');
    expect((await state(page)).thanks, 'Back after an error returns to the thank-you card');

    // Song change while open: the clip is torn down and the old deck never revives.
    await page.click('#thanksXray');
    await page.waitForFunction(() => xrayEl.currentTime > 0.2);
    await page.evaluate(() => selectSong(1));
    await page.waitForFunction(() => song.id === 'xray-test-halfway-is-no-way' && !loading);
    await page.waitForTimeout(500);
    s = await state(page);
    expect(!s.active && s.clipSrc === null && !s.A && !s.B, `song change: ${JSON.stringify(s)}`);
    await context.close();

    const l2 = await listener();
    await vote(l2.page);
    await l2.page.click('#thanksXray');
    await l2.page.click('#navAlbums');
    s = await state(l2.page);
    expect(!s.active && s.clipSrc === null && !s.A && !s.B && await l2.page.evaluate(() => $('albums').classList.contains('open')), `Collections: ${JSON.stringify(s)}`);
    expect(!log.errors.length && !l2.log.errors.length, [...log.errors, ...l2.log.errors].join('; '));
    await l2.context.close();
});

await check('Lock screen: Media Session shows the clip while open, the song afterwards', async () => {
    const { context, page } = await listener();
    await vote(page);
    await page.click('#thanksXray');
    await page.waitForFunction(() => !xrayEl.paused);
    const during = await page.evaluate(() => navigator.mediaSession.metadata?.title);
    await page.click('#xrayBack');
    const after = await page.evaluate(() => navigator.mediaSession.metadata?.title);
    expect(during === 'How this song began · Friend Zone' && after === 'Friend Zone', `${during} / ${after}`);
    await context.close();
});

await check('Keyboard: Enter opens, Space pauses, arrows seek, Escape returns focus; room shortcuts stay off', async () => {
    const { context, page } = await listener();
    await vote(page);
    await page.focus('#thanksXray');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => !xrayEl.paused);
    expect((await state(page)).focus === 'xrayPlay', 'focus should move to the play control');
    await page.keyboard.press(' ');
    await page.waitForFunction(() => xrayEl.paused);
    await page.keyboard.press('s'); // the room's vote shortcut
    expect((await state(page)).active, 's closed the clip');
    await page.focus('#xraySeek');
    const t0 = await page.evaluate(() => xrayEl.currentTime);
    for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
    expect(await page.evaluate((t) => xrayEl.currentTime > t + 1, t0), 'arrows should seek');
    await page.focus('#xrayDesc summary');
    await page.keyboard.press('Enter');
    expect(await page.evaluate(() => $('xrayDesc').open), 'description should expand');
    await page.keyboard.press('Escape');
    const s = await state(page);
    expect(!s.active && s.thanks && s.focus === 'thanksXray', `after Escape: ${JSON.stringify(s)}`);
    await context.close();
});

for (const [label, viewport, path] of [
    ['320 px wide', { width: 320, height: 568 }, '/xray-test/friend-zone'],
    ['phone landscape', { width: 640, height: 320 }, '/xray-test/friend-zone'],
    ['light room (White Room)', { width: 1280, height: 800 }, '/xray-test/friend-zone?skin=white-room'],
    ['sketch room', { width: 390, height: 844 }, '/xray-test/friend-zone?skin=sketchbook']
]) {
    await check(`Layout: ${label} – card readable, Back reachable`, async () => {
        const { context, page } = await listener({ path, viewport });
        await vote(page);
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${label.replace(/\W+/g, '-')}-thanks.png` });
        await page.click('#thanksXray');
        await page.click('#xrayDesc summary');
        if (SHOTS) await page.screenshot({ path: `${SHOTS}/${label.replace(/\W+/g, '-')}-xray.png` });
        const box = await page.evaluate(() => {
            const r = $('xrayCard').getBoundingClientRect();
            return { left: r.left, right: r.right, width: innerWidth, scroll: $('xrayCard').scrollHeight > $('xrayCard').clientHeight };
        });
        expect(box.left >= 0 && box.right <= box.width + 0.5, `card overflows: ${JSON.stringify(box)}`);
        await page.click('#xrayBack'); // scrolls into view if needed
        expect(!(await state(page)).active, 'Back unreachable');
        await context.close();
    });
}

await studio.close();
await browser.close();
const failed = results.filter((r) => !r[0]);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
