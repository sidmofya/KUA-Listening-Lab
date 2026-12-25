# AB/noCD – KŮA Listening Lab — Project Context

This file adds project-specific context on top of the global Boris Whisperer
configuration in `~/.claude/CLAUDE.md`. Claude reads both at the start of every session.

## What This Is

A listening room for KŮA's album (listen.sidmofya.com). Each song exists in two versions;
listeners hear both on a two-deck hi-fi in an AI-rendered room and vote for the one they like
better. Votes tell KŮA what kind of music to make more of (they don't decide what gets released,
and listener-facing copy shouldn't say so). Sid uploads songs and manages
collections in the Studio (`/studio`). Each collection can be heard in its own room skin,
named after a region of KwaZuri. The main page opens on an album menu (one sleeve per collection); shared links skip it.
Collections marked Nostalgic (`listenOnly` in the catalog, set in the Studio) have one version per song and no voting;
the main copy stays about A/B voting, and these are always clearly tagged.
Listeners choose Compare & vote (default) or Just listen (one version per song, straight through, no voting). Listeners can also switch to a listener style (Sketchbook,
Graffiti, Cubist, Sona, Hieroglyph, White Room, Signal Room, Soft Room) from the Change room menu in the top left; the KwaZuri rooms stay
the Studio's choice. Listeners can sign up for updates (Get updates in the top bar, and after a vote): **Freshly baked** (one email per
new song) and **Monthly** (news plus the month's new music), by email or text. Email confirms by link and goes out through Resend; text
sign-ups are kept with their consent until an SMS service is chosen (MoltSets only looks numbers up, it can't send). Sid sends both from
the Studio's Listener updates card.

## What Success Looks Like

- Listeners finish whole collections and vote on every song (votes show what kind of music to make more of).
- Shared song and collection links bring new listeners in.
- Plays (30 seconds of a version, counted in the Studio's Results) show which songs people come back to.
- Subscribers grow, and Freshly baked emails bring them back to each new song.
- (Sid to refine: the outcomes a great month would show.)

## Tech Stack

- Static HTML, no framework or build step: `public/index.html` (listening room) and
  `public/studio.html` (Studio). All CSS and JS are inline in those files.
- Netlify Functions (`netlify/functions/`) and Netlify Blobs for audio, covers, catalog, votes and plays.
- AI covers: OpenAI `gpt-image-2` (or Gemini) via `netlify/lib/cover.mjs`.
- Hosting: Netlify, linked to this GitHub repo. Merging to `main` deploys to the live site; pull requests get
  deploy previews. (Before 2026-11-27 the site wasn't linked and was deployed by hand.)

## Key Files

| File | What it does |
|------|-------------|
| `public/index.html` | The listening room: scene, live hardware overlays, drum, decks, voting. `CONFIG` holds the camera views and overlay positions. |
| `public/studio.html` | The Studio: upload, collections (name, art theme, room), results. |
| `public/skins.json` | The room skins (KwaZuri regions, plus special rooms such as Sketchbook): image, accent colours, drum colours, `audience: "listener"` for rooms listeners can pick from the Change room menu, optional `style: "sketch"` with `ink`/`paper` for hand-drawn overlays, `controls: "ink"` for light floors, optional calibration nudges. Read by the room, the Studio and the Studio API. |
| `public/assets/scene-wide.jpg` | The default room render. Skins live in `public/assets/skins/<id>.jpg`. |
| `docs/scene-prompt.md`, `docs/skin-prompts.md` | Prompts for the default room and each skin. |
| `scripts/draft_skins.py` | Drafts skin renders with OpenAI from `docs/skin-prompts.md`. |
| `netlify/lib/common.mjs` | Catalog storage and the public catalog shape. |
| `netlify/functions/admin.mjs` | Studio API (sign-in, collections, songs, order, votes, play tallies). |
| `netlify/functions/vote.mjs`, `play.mjs` | Listener votes, and play records (one blob per play in the `plays` store). |
| `netlify/functions/subscribe.mjs` | Listener sign-ups, plus the confirm, manage and one-click unsubscribe pages. One blob per contact in the `subscribers` store, keyed by a hash of the address. |
| `netlify/lib/mail.mjs` | Email templates (confirm, Freshly baked, Monthly), signed subscriber links, and sending through Resend's HTTP API. The Studio API's `send` routes keep each send in the `sends` store and send 100 at a time. |

## Common Tasks

- **Adding or replacing a room skin**: render it from `docs/skin-prompts.md`, save as
  `public/assets/skins/<id>.jpg`, add or update its entry in `public/skins.json`, then check
  `/?calibrate&skin=<id>` and paste any moved overlay positions into that entry's `overlays`.
- **Local preview without the API**: serve `public/` and open `/?demo` (Vol. 02 uses a skin, Vol. 03 is Nostalgic);
  `?skin=<id>` previews any room.
- **Full local stack**: `npm install`, put `STUDIO_PASSWORD` and `SESSION_SECRET` in `.env`,
  `npx netlify dev`. Add `MAIL_DRY_RUN=1` to test listener updates: emails land in the `outbox` store instead of going out.
- **Listener updates env vars** (Netlify): `RESEND_API_KEY`, `UPDATES_FROM` (e.g. `KŮA <updates@sidmofya.com>`, on a domain verified
  in Resend), optional `UPDATES_REPLY_TO`, `UPDATES_TEST_TO` (default address for Studio test sends) and `MAIL_POSTAL_ADDRESS` (email
  footer). `SESSION_SECRET` also signs the subscriber links, so changing it breaks the links in emails already sent. Get updates stays
  hidden until `RESEND_API_KEY` and `UPDATES_FROM` are set.
- **Adding SMS later**: pick a sender (e.g. Twilio), add a `sendTexts` beside `sendEmails` in `netlify/lib/mail.mjs`, text each
  `waiting` subscriber a confirmation first (reply YES), and handle STOP replies.

## Decision Checklist

- Merging to `main` (it deploys)
- Changing the voting flow or what a vote records
- Changing the default room render or the furniture layout (overlays are calibrated to it)
- Removing a skin that collections may be using
- Sending to subscribers, or changing what the sign-up form promises

## Off-Limits Without Asking

- Deleting collections, songs, votes or subscribers in production Blobs
- Texting or emailing anyone who didn't sign up (no importing contacts from MoltSets or elsewhere)
- Committing `.env` or any API key
