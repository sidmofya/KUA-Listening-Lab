# X-ray: "How this song began"

An X-ray is an optional short clip on a song: the idea the recording grew from. Listeners are offered it only after they vote on that song, as **▶ How this song began · 0:42** on the thank-you card. They can also find it later in the song picker, below the mode switch. A song without an X-ray looks exactly as it always has.

Adding one takes no code change and no deploy: everything happens in the Studio.

## Publish an X-ray

1. Open `/studio`, find the song and expand **Add X-ray** (or **X-ray · Published · 0:42** to change one).
2. **Choose File:** one finished MP3, up to 4 MiB. The Studio reads its length and lets you preview it. Nothing is public yet.
3. **Audio description (required, up to 1,500 characters):** what can be heard, in order, including any sung words. Listeners who can't hear the clip read this.
4. **Artist note (optional, up to 280 characters):** one sentence pointing the ear.
5. **Publish.** The clip goes live at once for anyone who has voted on the song, including people who voted before you added it.
6. Check it on a fresh browser (no invitation until you vote) and on one that has already voted (the clip shows in the song picker).

Later:
- **Save text** changes the note or description and keeps the clip.
- Choosing a new file and pressing **Publish replacement** swaps the clip. If the upload fails, the old clip keeps playing.
- **Remove X-ray** takes the clip down. The song, both versions, captions, votes and plays stay.

Published clips can be downloaded by anyone who has the link. The room only *offers* the clip after a vote, so the listener's first impression stays blind. That is presentation, not access control.

## The pilot: Friend Zone (Tape & Pencil)

Use `friend-zone-origin.mp3` and the copy in `Friend-Zone.md` from the X-ray brief. Paste only the note and the description:

- **Artist note:** I sang the bass line into my phone. Listen for the two little punches just before the groove comes back around.
- **Audio description:** A voice sings a bouncing bass line, marking the beat with short "chik" sounds. Two clipped notes punctuate the phrase. Plucked notes take up the tune. Two strong accents bring in the full rhythm section. A voice sings "I like the way you talk, you take the long way round."

Next candidates, in any order, as material turns up: **Halfway Is No Way**, **Slow Down**, **Happy Bach**.

## Making the next clip

Pick one detail people can hear in both the original idea and the finished recording. Let them hear the sketch first. Cut to the same musical gesture in the arrangement and stay for the payoff. Write one sentence that directs the ear. A melody, a guitar figure, a rhythmic mistake that stuck or two drafts of a lyric all work. Leave a song alone until it has a story worth hearing.

Keep source labels (file A, file B) and production notes out of the note and description: listeners' A/B assignments differ, and the clip must never reveal which is which.

## How it works

- A song's `xray` lives in the catalog: `{ key, rev, size, type, durationSec, note, description, uploadedAt, updatedAt }`. The public catalog sends only `{ src, durationSec, note, description }`.
- The audio sits in the `audio` store as `<songId>/xray/<rev>`. `/api/audio` serves it with range support. Every replacement gets a new `rev`, so URLs never go stale.
- `netlify/functions/xray.mjs` (`/api/xray`) handles publish (POST, multipart), text edits (PATCH) and removal (DELETE). Every call needs the Studio session. Deleting a song or collection also deletes its X-ray audio.
- In the room the clip plays on its own audio element. While it is open both decks pause, and nothing counts towards heard time, plays, switches or votes. Back returns to the thank-you card or the picker and resumes only the deck that was playing.

## Local preview and checks

```
npm install
# .env with test-only STUDIO_PASSWORD and SESSION_SECRET
npx netlify dev --offline                     # local, isolated Blobs
node scripts/seed-local.mjs --xray ../Listening-Studio-Xray/friend-zone-origin.mp3 --song "Friend Zone"
open http://localhost:8888/xray-test          # Friend Zone has the clip, Halfway Is No Way doesn't

npm test                                      # projection and validation
XRAY_BASE_URL=http://localhost:8888 npm test  # plus the API lifecycle
node scripts/check-xray-room.mjs              # listener checks in Chromium (--quick skips the 42 s real-time play)
node scripts/check-xray-studio.mjs            # Studio editor lifecycle
```

The two `check-*` scripts need Playwright with Chromium. They refuse to run against anything but localhost.
