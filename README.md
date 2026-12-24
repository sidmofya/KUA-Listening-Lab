# AB/noCD – KŮA Listening Lab

Listeners hear two versions of each song on a two-deck hi-fi and vote for the one they prefer.

- **Welcome card:** on the main page the button reads **Enter the room** and opens the album menu. From a shared song or collection link it reads **Enter & play “{song}”**, naming the song that will start (the linked one, or the collection's first without a vote): one tap or Enter opens the room and starts A in the full view, with both records in reach.
- **Album menu:** every collection as a record sleeve, a 2×2 mosaic of its first four song covers with a record sliding out on hover. Tapping a sleeve opens that collection's room and starts its music in the same tap. The **Collections** button at the right of the top bar reopens the menu; Escape or **Back to the room** closes it.
- **Two ways to listen**, switched on the album menu or at the top of the song picker's list, and remembered by the browser:
  - **Compare & vote** (default): everything below – A and B side by side, then a vote.
  - **Just listen:** the collection plays straight through, one version per song. The vote button, vote marks and counts are hidden, the camera stays in the full view, and each song plays on deck A unless the listener taps record B (or moves the slider), after which songs play on B. It starts at song 1, and the last song reopens the album menu. The blind A/B order is the same as in Compare & vote.
- **Nostalgic (listen-only) collections:** collections with one version per song and no voting, set in the Studio. They follow the others in the album menu under their own **Nostalgic collections** heading, with a **NOSTALGIC** tag on each sleeve; the song picker shows **NOSTALGIC · LISTEN ONLY**, and a shared link says so on the welcome card. Inside one, record B, the A/B slider, the vote button and the Compare / Just listen switch are hidden, the camera stays in the full view, and the songs play straight through on the left deck. The listener's own Compare / Just listen choice is kept for the other collections. Shares go out as “I made this song. Have a listen.”
- **Records:** tapping either turntable plays that version (it resumes where the listener left it). In the full view the camera stays put; from the other deck's close-up it follows the music.
- **Play / Pause** (bottom left) plays or pauses the version the slider is on, with its progress and time. The first press starts A and moves to its deck. Space does the same.
- **Vote A or B** (hanging just beneath the song picker, top right; it moves down with the picker when its song list opens) pulls back to the wide shot and opens the vote (A or B, plus an optional note). It unlocks after 15 seconds of each version.
- **Song picker** (top right) lists the collection's songs and shows which version is on ("Playing A", "Paused on B"). Skipping to another song while music plays starts it straight away on the same slider position; while paused, it waits. Listeners don't see the songs' About texts (lyrics, story, notes); those only feed the cover art.
- **Slider:** switches versions and moves the camera. It stays in one place, centred just above the Play button, while the camera travels, so it never slides out from under a finger. Just above it a small tag says which version is on (“A playing”, “B paused”). Three positions – A, the full view (middle, labelled FULL VIEW, which lights up when you're there) and B. A and B play that version and move the camera to its deck (each version resumes where the listener left it); the middle pulls back to the wide room view while the music keeps playing, so the wall drum is in reach on phones. ←/→ step between positions when the slider has focus.
- **Continuous listening** (Compare & vote): if a version plays to the end, the other version follows, then the next song, until the listener pauses, votes or picks something; the collection's last song stops (with the thank-you card if everything is voted).
- **Background listening:** music keeps playing with the phone locked or the browser in the background, including continuous play into the next song; the lock screen / Control Centre shows the song, cover and play/pause/next/previous. On iPhone the music plays directly from the audio element (iOS suspends Web Audio when locked), so the VU needles are simulated and the vote-card volume dip isn't available there.
- **Drum along:** tapping the oxblood disc on the wall plays a synthesised djembe hit – deep bass at the centre, rising through tone to a bright slap at the rim – with a copper ripple where it was struck. A one-time hint mentions it after about 20 seconds of listening. The disc's position lives in `CONFIG.overlays.drum` (adjust with `?calibrate`).
- **Song art on the drum:** each song's cover is pressed into the wall drum as a subtle relief – light and shadow from the cover's shapes plus a hint of its colours, blended into whichever room is showing – and crossfades when the song changes. Songs without a cover leave the disc bare. It's drawn once per song in the browser from the cover the song picker already loads; strength per room is tuned in `skins.json` (`drum.art`).
- **Lyrics (captions):** while music plays, the line being sung shows on the room's empty wall, with the next line fainter beneath: between the drum and the amp in the full view, just above the turntable in A or B, justified against the speaker beside it (left-justified in A, right-justified in B; narrower and wrapped where the screen is tight). It glides with the camera, and its anchors come from each room's calibrated drum, decks and speaker edges (`speakers: { l, r }`, the cabinets' inner edges in scene x; every current room has them at 300 and 1300). Each version has its own timing (they're different arrangements). Captions hide when paused, during instrumental gaps, and for songs or versions without them. Made and edited in the Studio (see Captions below).
- Listeners enter without signing in; the first vote of each browser session asks for a first name, which later votes reuse.
- **Top nav:** the wordmark and the **Collections** button, which opens the album menu (the only way to switch collections once in the room). Each collection can have its own **room** (see Room skins below); switching collections crossfades into that room.
- A/B order is randomised per listener and song; the vote records the real version (`v1` = file A, `v2` = file B).
- **Links:** `/vol03` opens a collection and `/vol03/copper-light` opens a song (after the name screen); the address bar always shows the current song. **Share** buttons sit in the song picker (song and collection), on the thank-you card after each vote, and on the collection-complete card. A song goes out with KŮA's invitation (“I made two versions of this song. Which one would you keep?”) and its link, once; the link carries no A/B order, so every recipient gets their own blind assignment. Phones get the native share sheet; elsewhere the invitation and link are copied together. The Studio has a **Copy link** button for every live song and collection.

## Adding songs (Studio)

1. Open `/studio`, sign in, and drop song files or a folder (or use Choose files / Choose folder). **Any file names work.** Audio can be mp3, m4a, aac, wav, flac, ogg or aiff, at any size; `.txt`/`.md` files are taken as lyrics.
2. **Sort your files:** each audio file gets a row where you pick its **collection** (an existing one, or **New collection…**), its **song title** (suggestions list the collection's songs, so a B file can join an existing song) and its **version** (A or B). **Put all in** sets the collection for every row at once. The Studio pre-fills what it can:
   - from the name: `02 - Copper Light (B).wav`, `copper-light_b.mp3` or `Copper Light version B.flac` → "Copper Light", version B (track numbers and A/B/v1/v2 markers are recognised); two files with the same name and no marker become A and B;
   - from the folder: a folder named like a collection goes there, a new folder name proposes a new collection; otherwise the collection you used last;
   - files already named `[collection]_[track name]_[A|B].[ext]` (e.g. `vol03_Copper Light_A.wav`, with `…_lyrics.txt` beside them) fill in exactly.
   Lyrics files attach to the song whose title matches their name (or pick the song for them). Problems – no collection, no title, two files as the same version of a song – are highlighted and hold the upload until fixed.
3. Below the sorter, each song shows what will happen (new, replaces a version, goes live once the other version arrives) and an **About** box for pasting lyrics (or a story or notes). Lyrics are what captions use; About texts aren't shown to listeners otherwise, and they shape each song's cover.
4. Click **Upload**. The first time a collection appears, the Studio asks for its display name and **art theme**; every cover in that collection is generated from the theme plus each song's title and About text (version notes are left out). Files are stored under the standard name `[collection]_[title]_[A|B].[ext]` whatever they were called.
5. A song goes live as soon as both A and B are uploaded, and gets a cover at that point. Upload B later and it goes live then. In a Nostalgic collection, version A is enough.

### Nostalgic (listen-only) collections

Studio → the collection → **Listening** → **Nostalgic (listen-only)**, then **Save** (or choose it when the Studio asks for a new collection's art theme). Every song with an A file goes live at once; songs without a cover get one, and the Studio offers to make missing captions.

To open voting later, upload the B files whenever they're ready: they are stored, listeners keep hearing A, and the card counts how many songs have a B. Then set **Listening** back to **Compare & vote**. Songs still without a B leave the room until theirs arrives; the Studio warns you first. Votes from before a switch are kept.

### Captions (timed lyrics)

Studio → a live song → **Lyrics captions**. Choose **Version A** or **B** (your `_A` and `_B` files), then either:

- **Generate** (or **Generate both**): OpenAI Whisper (`whisper-1`, about $0.006 per minute of audio, so a few cents per song) listens to the version and times every word it hears. Your browser loads the version, converts it to compact mono audio and sends it in ~30-second pieces cut at quiet moments (server functions stop after ~10 s). Needs `OPENAI_API_KEY`; change the model with `OPENAI_TRANSCRIBE_MODEL` (it must return timings).
  - **With a lyrics file** (an About text of type Lyrics, e.g. `vol03_Copper Light_lyrics.txt`): the captions use your lyrics, line for line; the AI only supplies the timing. Each line is matched in order to the words it heard (mishearings are tolerated), a chorus written once but sung again is captioned each time, and section labels like `[Chorus]` or `(x2)` are skipped. Lines it couldn't find get a time between their neighbours, shown in amber to check. The editor reports how many lines were timed; if the AI couldn't follow the lyrics (common for non-English songs), use Tap to time.
  - **Without lyrics**: the AI writes the words too, from what it hears. Sung vocals come out imperfect, so check them.
- **Tap to time**: paste the lyrics (one caption per line; prefilled from the About lyrics), press Start, and tap the Tap button or Space as each line begins. Undo steps back a line. Best for songs Whisper struggles with.

**Captioning everything automatically:** each collection has a **Caption all songs** button. It runs Generate for every live song version that has no captions (or whose audio was replaced since) and publishes them as it goes, leaving existing captions and unsaved edits alone. It runs in your browser, so keep the Studio tab open (about a minute per version); at the end it lists anything worth a look (many estimated lines, AI that couldn't follow the lyrics, or AI-written words where there's no lyrics file). New uploads are captioned the same way as soon as a song goes live, or when a version is replaced.

Then fix anything in the line list: edit words or times (`m:ss.s`), ▶ plays from a line, ⏱ sets a line to the player's current position, × deletes, **+ Add line**, and **All −/+0.5 s** shifts everything. Nothing reaches listeners until you press **Save**; **Remove** takes a version's captions down. If you replace a version's audio later, the editor warns that its timings may be off.

In the Studio you can also reorder songs (drag, or ↑ ↓), rename them, edit About texts, regenerate covers (AI or generative), replace a version (upload the same filename again) and delete songs or collections. A collection holds up to 10 songs.

**Covers:** with `OPENAI_API_KEY` set, covers come from OpenAI's `gpt-image-2` (change with `OPENAI_IMAGE_MODEL`), run in OpenAI's background mode because an image can take longer than a Netlify function may run; the Studio shows a spinner and collects the image when it's ready (usually 10–40 seconds). Without an OpenAI key but with `GEMINI_API_KEY`, covers come from Gemini's image models (these need billing enabled; the free tier allows no images). With no key, no credits, an unverified OpenAI organization, or a timeout, the Studio falls back to generative art drawn from the theme's colours and mood, and labels it so you can retry with AI later. Tune OpenAI with `OPENAI_IMAGE_QUALITY` (`low`, `medium`, `high`) and `OPENAI_TEXT_MODEL`; tune Gemini with `COVER_MODELS` and `COVER_TIMEOUT_MS`.

## Room skins (KwaZuri)

A collection can be heard in one of six rooms: the original **KŮA Room** or one of KwaZuri's five regions, **Harmonic Plains**, **Rhythmic Ridge**, **Melodic Forests**, **Silent Sands** and **Vibrato Valleys**. Each is the same room (same camera and furniture) restyled after its region: walls, floor, light, speaker fabric, the wall drum and the accent colour. The drum sounds the same in every room.

- **Choosing:** Studio → the collection → **Room**, then **Save**. Listeners see it next time they open or switch to that collection (with a short crossfade, or instantly with reduced motion). Collections without a room use the KŮA Room.
- **The list** lives in `public/skins.json`: each room's image, accent colours, drum ripple/glow colours, optional song-art tuning (`drum.art`: `strength`, `relief`, `tone`, `color`, `blend`) and optional calibration nudges. The listening room, the Studio and the Studio API all read it.
- **Renders:** `docs/skin-prompts.md` has the prompt for each region. `python scripts/draft_skins.py` drafts all five with OpenAI image editing from today's render (needs Pillow and `OPENAI_API_KEY` in `.env`); final renders replace the drafts under the same filenames in `public/assets/skins/`.
- **Image size:** keep the full renders (3200 px JPEG) in the repo. The listening room asks Netlify's image service for them, which sends WebP or AVIF at about half the size and the same sharpness (full width, because the A/B views zoom in, most of all on phones); listeners on Data Saver or 2G get a half-width version, and the Studio shows small thumbnails. On a plain local server the original files are used.
- **Listener styles:** eight rooms outside the KwaZuri map that any listener can switch to from the **Change room** menu in the top left (on phones the label shows only “Change room”): **Sketchbook**, **Graffiti**, **Cubist**, **Sona**, **Hieroglyph**, **White Room**, **Signal Room** and **Soft Room**. The last three are photoreal, so they keep the realistic records and meters. The wall drum carries a quiet **TAP** on its lower rim. They carry `"audience": "listener"` in `skins.json`; the KwaZuri regions stay the Studio's choice. A listener's pick follows them across collections (stored in their browser) until they choose "The collection's room" again. The Studio can also assign a listener style to a collection; its Room dropdown groups the two kinds. Their prompts sit under "Special rooms" and "Listener styles" in `docs/skin-prompts.md` and stand alone, without the shared photoreal opening (White, Signal and Soft Room were rendered by Sid; they're described there instead).
- **Sketch rooms:** `"style": "sketch"` in a room's entry redraws the live records, VU needles, power LED and drum ripples as wobbly ink strokes, coloured by the room's `ink` (lines), `paper` (record grooves, pivots) and accents. Rooms without it keep the realistic overlays. `"controls": "ink"` turns the Play/Vote bars, hint and lyrics dark for rooms with a light floor; `labelInk` sets the colour of the drum's TAP (default: `ink` in sketch rooms, else white); `recordFill` draws the records as outlines over that fill (for line-drawn rooms such as Sona); `needleInk` sets the needles apart from pale meter faces.
- **Previewing and calibrating:** `/?skin=<id>` shows any room; `/?calibrate&skin=<id>` lets you drag the overlay handles onto that render and prints the positions to paste into the room's `"overlays"` in `skins.json`. If a room's image fails to load, listeners simply stay in the room they're in.

## Hosting (Netlify)

- **Deploys:** the Netlify site is linked to this GitHub repo. Merging to `main` publishes to listen.sidmofya.com within a minute or two; each pull request gets its own deploy-preview link (shown on the PR) to try before merging. To undo a release, publish an earlier deploy from Netlify → Deploys.
- `public/` is the site: `index.html` (listening room) and `studio.html` (Studio).
- `netlify/functions/` is the API; audio, covers and the catalog live in Netlify Blobs.
- Audio is uploaded and served in 4 MB parts with HTTP range support, to stay under Netlify's function size limits while keeping seeking instant.

Environment variables (Site configuration → Environment variables):

| Variable | Purpose |
| --- | --- |
| `STUDIO_PASSWORD` | Studio sign-in password |
| `SESSION_SECRET` | Any long random string; signs Studio sessions |
| `OPENAI_API_KEY` | OpenAI key for AI covers (needs credits and a verified organization) and caption Generate (optional) |
| `GEMINI_API_KEY` | Google AI Studio key for AI covers, used when there is no OpenAI key (optional; needs billing) |

Local development: `npm install`, put the variables in a `.env` file, then `npm run dev` (Netlify Dev emulates the functions and Blobs at http://localhost:8888). Without the API, e.g. on a plain static server, the listening room falls back to three demo collections (Vol. 03 is Nostalgic) whose audio is synthesised in the browser; `?demo` forces them.

## Votes

Votes are stored on the site itself (Netlify Blobs), one per listener per song; voting again replaces the listener's earlier vote. The Studio's **Results** section shows the A/B split for every live song, with listeners' notes, and **Download CSV** exports every vote. A and B always mean your `_A` and `_B` files, whichever deck a listener heard them on. Votes that fail to send queue in the listener's browser and retry on the next vote or visit. Demo collections never send votes, and deleting a song deletes its votes and captions.

## Plays

A version counts as one play once it has played 30 seconds (or 90% of a shorter track) since its song was loaded; a song counts again each time it's loaded and played. Plays go to `/api/play` and are stored in Netlify Blobs, one small record per play (`plays` store, keyed song/version/listener/time), so simultaneous listeners never overwrite each other. Each record notes whether it came from Just listen. The Studio's **Results** show, per song, plays of A and B (your `_A` and `_B` files), distinct listeners and plays via Just listen; **Download plays CSV** exports them per song and version. Plays that fail to send queue in the browser and retry; demo collections never send them, and deleting a song deletes its plays.

## The wide-shot render

The listening room uses a placeholder scene drawn in code until the AI render exists. To swap it in:

1. Generate one 16:9 image with the prompt in `docs/scene-prompt.md` (≥3200 px wide; the A/B views zoom about 2×). It needs **empty platters and needle-free VU meters**, because the live records and needles are drawn on top.
2. Save it as `public/assets/scene-wide.jpg` and set `CONFIG.sceneImage = 'assets/scene-wide.jpg'` in `public/index.html`.
3. Open `/?calibrate`, drag the copper handles onto the platters, meter pivots and power LED, and paste the printed JSON into `CONFIG.overlays`.
4. Adjust `CONFIG.views` if the A/B close-ups need a different focal point or zoom.
