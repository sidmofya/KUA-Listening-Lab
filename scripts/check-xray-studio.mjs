#!/usr/bin/env node
// End-to-end check of the Studio's X-ray editor, in Chromium, against a LOCAL dev server only:
//   npx netlify dev --offline
//   node scripts/check-xray-studio.mjs [--base http://localhost:8888] [--clip ../Listening-Studio-Xray/friend-zone-origin.mp3]
// Seeds a throwaway collection (xray-studio), runs the editor's whole lifecycle on it, then deletes it.
// Needs Playwright with Chromium installed (not a dependency of this repo).

import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
let chromium;
try {
    ({ chromium } = require('playwright'));
} catch (e) {
    console.error('This check needs Playwright with Chromium.');
    process.exit(2);
}
const arg = (name, fallback) => {
    const i = process.argv.indexOf(`--${name}`);
    return i === -1 ? fallback : process.argv[i + 1];
};
const BASE = String(arg('base', 'http://localhost:8888')).replace(/\/$/, '');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE)) {
    console.error('Local dev server only.');
    process.exit(1);
}
const CLIP = path.resolve(arg('clip', '../Listening-Studio-Xray/friend-zone-origin.mp3'));
const C = 'xray-studio', SONG = 'xray-studio-halfway-is-no-way';
execFileSync('node', ['scripts/seed-local.mjs', '--base', BASE, '--collection', C], { stdio: 'pipe' });

// Bad files for the picker
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'xray-'));
const bad = {
    empty: path.join(tmp, 'empty.mp3'),
    fake: path.join(tmp, 'notes.mp3'),
    big: path.join(tmp, 'long-mix.mp3'),
    wav: path.join(tmp, 'memo.txt')
};
fs.writeFileSync(bad.empty, '');
fs.writeFileSync(bad.fake, 'these are not audio bytes');
fs.writeFileSync(bad.big, Buffer.alloc(4 * 1024 * 1024 + 10, 0xff));
fs.writeFileSync(bad.wav, 'plain text');

const results = [];
async function check(name, fn) {
    try {
        await fn();
        results.push(true);
        console.log(`PASS  ${name}`);
    } catch (e) {
        results.push(false);
        console.log(`FAIL  ${name}\n      ${e.message.split('\n')[0]}`);
    }
}
const expect = (cond, msg) => {
    if (!cond) throw new Error(msg);
};

const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('dialog', (d) => d.accept());
const posts = [];
page.on('request', (r) => r.url().endsWith('/api/xray') && posts.push(r.method()));

const env = fs.readFileSync('.env', 'utf8');
const password = process.env.STUDIO_PASSWORD || env.match(/^STUDIO_PASSWORD=(.*)$/m)?.[1]?.trim();
await page.goto(`${BASE}/studio`);
await page.fill('#password', password);
await page.click('#login button[type=submit]');
await page.waitForSelector(`.song[data-s="${SONG}"]`);

const row = () => page.locator(`.song[data-s="${SONG}"]`);
const summary = () => row().locator('[data-xray] > summary').textContent();
const publicXray = async () => {
    const res = await fetch(`${BASE}/api/catalog`);
    return (await res.json()).collections.find((c) => c.id === C)?.songs.find((s) => s.id === SONG)?.xray;
};
const errorText = () => row().locator('[data-xray-body] .note.bad').textContent().catch(() => '');
const choose = async (file) => {
    await row().locator('[data-xray-file]').setInputFiles(file);
    await page.waitForTimeout(400);
};

await check('Collapsed by default: "Add X-ray"; the limit shows before choosing a file; Publish needs a file', async () => {
    expect((await summary()) === 'Add X-ray', await summary());
    await row().locator('[data-xray] > summary').click();
    await row().locator('[data-xray-file]').waitFor();
    expect((await row().locator('[data-xray-body]').textContent()).includes('MP3 only, up to 4 MiB'), 'limit not shown');
    expect(await row().locator('[data-xray-act="publish"]').isDisabled(), 'Publish should wait for a file');
    expect((await row().locator('[data-xray-body]').textContent()).includes('Published clips can be downloaded by anyone'), 'public notice missing');
});

await check('Specific messages for empty, unreadable, oversized and non-MP3 files', async () => {
    await choose(bad.empty);
    expect((await errorText()).includes('is empty'), await errorText());
    await choose(bad.fake);
    expect((await errorText()).includes("Couldn't read"), await errorText());
    await choose(bad.big);
    expect((await errorText()).includes('limit is 4 MiB'), await errorText());
    await choose(bad.wav);
    expect((await errorText()).includes("isn't an MP3"), await errorText());
    expect(!(await publicXray()), 'something reached listeners');
});

await check('Choosing a file previews it locally with its real length; Cancel changes nothing and revokes the preview', async () => {
    await page.evaluate(() => {
        window.__revoked = [];
        const orig = URL.revokeObjectURL;
        URL.revokeObjectURL = (u) => { window.__revoked.push(u); orig(u); };
    });
    await choose(CLIP);
    const body = await row().locator('[data-xray-body]').textContent();
    expect(body.includes('Selected:') && /· 0:4[12] –/.test(body), body.slice(0, 200));
    const src = await row().locator('audio[data-keep]').getAttribute('src');
    expect(src.startsWith('blob:'), `preview src ${src}`);
    await row().locator('audio[data-keep]').evaluate((a) => a.play());
    await page.waitForTimeout(600);
    expect(await row().locator('audio[data-keep]').evaluate((a) => !a.paused && a.currentTime > 0), 'local preview did not play');
    await row().locator('[data-xray-act="cancel"]').click();
    expect(await page.evaluate((u) => window.__revoked.includes(u), src), 'object URL not revoked');
    expect(!(await publicXray()) && !posts.length, 'cancel made a change');
});

await check('Publish needs a description, keeps input on error, and sends one request however fast it is clicked', async () => {
    await choose(CLIP);
    await row().locator('[data-xray-note]').fill('One sentence pointing the ear.');
    await row().locator('[data-xray-act="publish"]').click();
    expect((await errorText()).includes('Add an audio description'), await errorText());
    expect(!posts.length, 'published without a description');
    // A Studio refresh (e.g. after saving something else) keeps unsaved input.
    await row().locator('[data-xray-desc]').fill('A voice sings a bouncing bass line.');
    await page.evaluate(() => refresh());
    await page.waitForTimeout(500);
    expect((await row().locator('[data-xray-desc]').inputValue()) === 'A voice sings a bouncing bass line.', 'description lost on refresh');
    expect((await row().locator('[data-xray-note]').inputValue()) === 'One sentence pointing the ear.', 'note lost on refresh');
    await row().locator('[data-xray-act="publish"]').evaluate((b) => { b.click(); b.click(); b.click(); });
    await page.waitForFunction((id) => document.querySelector(`.song[data-s="${id}"] [data-xray] > summary`)?.textContent.startsWith('X-ray · Published'), SONG);
    expect(posts.filter((m) => m === 'POST').length === 1, `POSTs: ${posts.join(',')}`);
    const x = await publicXray();
    expect(x && x.description === 'A voice sings a bouncing bass line.' && x.note === 'One sentence pointing the ear.', JSON.stringify(x));
    expect(/^X-ray · Published · 0:4[12]$/.test(await summary()), await summary());
});

await check('Text-only edit', async () => {
    const before = await publicXray();
    await row().locator('[data-xray-desc]').fill('Edited description.');
    await row().locator('[data-xray-act="save"]').click();
    await page.waitForTimeout(800);
    const after = await publicXray();
    expect(after.description === 'Edited description.' && after.src === before.src, JSON.stringify(after));
});

await check('A failed replacement keeps the published clip and the input; a successful one gets a fresh URL', async () => {
    const before = await publicXray();
    await page.route('**/api/xray', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 500, json: { error: 'Simulated storage failure' } }) : r.continue()));
    await choose(CLIP);
    await row().locator('[data-xray-act="publish"]').click();
    await page.waitForFunction((id) => document.querySelector(`.song[data-s="${id}"] .note.bad`), SONG);
    expect((await errorText()).includes('Simulated storage failure'), await errorText());
    expect((await row().locator('[data-xray-body]').textContent()).includes('Selected:'), 'selected file lost');
    expect((await publicXray()).src === before.src, 'published clip changed');
    expect((await fetch(BASE + before.src, { headers: { range: 'bytes=0-9' } })).status === 206, 'old clip not playable');
    await page.unroute('**/api/xray');
    await row().locator('[data-xray-act="publish"]').click();
    await page.waitForFunction(async ([base, src]) => {
        const r = await fetch(`${base}/api/catalog`);
        const j = await r.json();
        const x = j.collections.flatMap((c) => c.songs).find((s) => s.id === 'xray-studio-halfway-is-no-way')?.xray;
        return x && x.src !== src;
    }, [BASE, before.src]);
    expect((await fetch(BASE + before.src)).status === 404, 'superseded file not cleaned up');
});

await check('Remove takes it down (song stays live); republish works', async () => {
    const x = await publicXray();
    await row().locator('[data-xray-act="remove"]').click();
    await page.waitForFunction((id) => document.querySelector(`.song[data-s="${id}"] [data-xray] > summary`)?.textContent === 'Add X-ray', SONG);
    expect(!(await publicXray()), 'still public');
    const pub = (await (await fetch(`${BASE}/api/catalog`)).json()).collections.find((c) => c.id === C).songs.find((s) => s.id === SONG);
    expect(pub && pub.v1 && pub.v2, 'song no longer live');
    expect((await fetch(BASE + x.src)).status === 404, 'removed clip still served');
    await row().locator('[data-xray] > summary').click().catch(() => {});
    if (!(await row().locator('[data-xray]').evaluate((d) => d.open))) await row().locator('[data-xray] > summary').click();
    await choose(CLIP);
    await row().locator('[data-xray-desc]').fill('Back again.');
    await row().locator('[data-xray-act="publish"]').click();
    await page.waitForFunction((id) => document.querySelector(`.song[data-s="${id}"] [data-xray] > summary`)?.textContent.startsWith('X-ray · Published'), SONG);
});

await check('Deleting the song, then the collection, clears X-ray audio', async () => {
    const x = await publicXray();
    await row().locator('[data-act="delete-song"]').click();
    await page.waitForFunction((id) => !document.querySelector(`.song[data-s="${id}"]`), SONG);
    expect((await fetch(BASE + x.src)).status === 404, 'song delete left the clip');
    await page.locator(`[data-c="${C}"] [data-act="delete-collection"]`).click();
    await page.waitForFunction((c) => !document.querySelector(`[data-c="${c}"]`), C);
    expect(!errors.length, errors.join('; '));
});

await browser.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${results.filter(Boolean).length}/${results.length} checks passed`);
process.exit(results.every(Boolean) ? 0 : 1);
