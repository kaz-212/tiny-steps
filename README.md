# Tiny Steps

A browser extension for transcribing music from YouTube videos and Instagram Reels. It adds keyboard controls to the video already playing on the page, so you can:

- change the Speed without changing the pitch;
- loop a section, trim its edges and add a pause between repeats;
- mark moments and jump back to them;
- keep your Markers and Loops for each Video, so they're there when you come back.

Nothing is downloaded. It works in Chrome and other Chromium-based browsers (Brave, Edge, Arc and so on).

<img src="docs/images/overview.png" alt="Tiny Steps on a YouTube video: the badge at the top left shows the time, 80% Speed, an active Loop and a 1s Gap; the Practice Bar along the bottom shows three numbered Markers and the Loop; the panel on the right lists the Markers, Loops and Library." width="900">

## Features

| | |
|---|---|
| **Speed** | 25% to 150% in 5% steps, with the pitch kept the same. |
| **Loops** | Press `[` at the start of a phrase and `]` at its end. The start is moved 0.05s earlier (**Pre-roll**) so your reaction time doesn't clip the first note. Trim either edge in 0.1s steps. |
| **Gap** | An optional 1, 2 or 3 second pause before each repeat of the Loop, to play the phrase back yourself. |
| **Markers** | Mark a moment with `M`, then jump to it with `1`–`9`. Markers are numbered in time order. |
| **Nudge** | Step back or forward 0.1s, 1s or 5s. |
| **Practice Bar** | A bar along the bottom of the Video showing your Markers and Loops. Click or drag on it to move through the Video (useful on Instagram, which has no bar of its own). |
| **Panel** | Rename, delete or jump to Markers and Loops. Browse your **Library** of every Video you've practised, with a link back to each one. |
| **Full-screen** | The Video alone, as large as the screen allows, with likes, captions and site controls hidden. |
| **Remembers** | Markers and Loops are saved on your computer for each Video. Export everything to a JSON file as a backup. |

## Install

Tiny Steps isn't on the Chrome Web Store. You build it from source and load it into your browser yourself.

**You need:**

- Chrome or another Chromium-based browser (Brave, Edge, Arc …) on a desktop or laptop;
- [Node.js](https://nodejs.org/) 22.12 or newer (22 or 24 LTS);
- [Git](https://git-scm.com/).

**Steps:**

1. Get the code and build it:

   ```sh
   git clone https://github.com/kaz-212/tiny-steps.git
   cd tiny-steps
   npm install
   npm run build
   ```

   The built extension is now in `.output/chrome-mv3`.

2. Open your browser's extensions page: `chrome://extensions` (in Brave it's `brave://extensions`, in Edge `edge://extensions`).
3. Switch on **Developer mode** (top right).
4. Click **Load unpacked** and choose the `.output/chrome-mv3` folder.
5. **Reload any YouTube or Instagram tab you already had open.** The extension only reaches pages loaded after it was installed.

### Updating

```sh
git pull
npm install
npm run build
```

Then on the extensions page, click the reload icon on Tiny Steps, and reload your YouTube and Instagram tabs. Your Markers and Loops are kept.

## Quick start

**Tiny Steps is off until you switch it on.** Installing it changes nothing you can see. YouTube and Instagram keep their own keyboard shortcuts until you press `` ` ``.

1. Open a YouTube video or an Instagram Reel.
2. Press `` ` `` (backtick, usually under `Esc`). A small badge appears on the Video: you're on.
3. Press `-` a few times to slow it down.
4. As a phrase starts, press `[`. As it ends, press `]`. It now repeats.
5. Press `G` to add a 1s Gap between repeats. Press it again for 2s or 3s, and a fourth time to turn it off.
6. Press `?` to see every key, and `P` to open the panel.
7. Press `` ` `` again to switch off and give the keys back to the site.

The tool stays on as you move to the next Video in the same tab (scrolling through Reels, clicking a YouTube suggestion). Reloading the page switches it off.

## Keys

These keys work only while the tool is on, except `` ` ``, which switches it on and off. While it's on, they override the site's own shortcuts. They're ignored while you're typing in a text box, such as a comment or search field.

**Playback**

| Key | What it does |
|---|---|
| `` ` `` | Switch the tool on / off |
| `Space` | Play / pause (also cancels a running Gap) |
| `A` / `S` | Nudge back / forward 0.1s |
| `Z` / `X` | Nudge back / forward 1s (with `Shift`: 5s) |
| `-` / `=` | Speed down / up 5% |

**Markers**

| Key | What it does |
|---|---|
| `M` | Add a Marker at the current moment |
| `1`–`9` | Jump to Marker 1–9 (in time order) |

**Loops**

| Key | What it does |
|---|---|
| `[` / `]` | Set the Loop's start / end. The new Loop starts repeating at once. |
| `L` | Switch the Active Loop off, or switch the latest Loop back on |
| `R` | Go back to the start of the Active Loop |
| `,` / `.` | Move the Active Loop's start 0.1s earlier / later |
| `<` / `>` | Move the Active Loop's end 0.1s earlier / later (`Shift+,` / `Shift+.` on most keyboards) |
| `G` | Gap: none → 1s → 2s → 3s → none |

**View**

| Key | What it does |
|---|---|
| `P` | Show / hide the panel |
| `?` | Show / hide the list of keys (the **Legend**). The badge's `?` button does the same. |
| `F` | Full-screen on / off (`Esc` also leaves) |

Only one Loop repeats at a time: the **Active Loop**. Jumping or Nudging past its end switches it off, so it doesn't pull you straight back. `L` brings it back.

## The panel and your Library

Press `P` to open the panel. It shows:

- **Markers** for this Video, in time order. Click a time to jump there, click a name to rename it ("bar 9 fill"), or click `×` to delete it.
- **Loops** for this Video. Click one to make it the Active Loop. Rename and delete work the same way as for Markers.
- **Library**: every Video you've added a Marker or Loop to, with its title, site, counts and when you last opened it. Click an entry to go to that Video. The tool and the panel stay on across that jump. `×` removes a Video and all its Markers and Loops. A Video also leaves the Library when you delete its last Marker and Loop.
- **Export**: downloads `tiny-steps-library-<date>.json` with every Video, Marker and Loop.

Drag the panel by its header to put it wherever suits you. It remembers the spot on each site. Double-click the header to put it back where it goes on its own.

## Your data and privacy

- **Everything stays on your computer.** Markers, Loops and the Library are kept in the browser's local extension storage. Nothing is sent anywhere: the extension makes no network requests and has no server or account.
- **Permissions.** The only permission it asks for is `storage`, and it runs only on `youtube.com` and `instagram.com`. It can't see any other site.
- **The Library holds links, not videos.** If a creator deletes a Video, it's gone for Tiny Steps too.
- **Removing the extension deletes your Library.** Export first if you want to keep it.
- **Export is a backup, not yet a restore.** There's no import yet. The file is plain JSON, so nothing is lost, but you can't load it back into the tool today.

## Settings

There's no settings page. You change things as you use them:

- **Speed and Gap** come from the keys. Neither is saved: Speed goes back to 100% on each new Video, and Gap goes back to none when you switch the tool off.
- **Panel position:** drag it, and double-click its header to reset it.

The fixed amounts are constants in the source. To change one, edit it, run `npm run build`, then reload the extension and your tabs.

| What | Where |
|---|---|
| Nudge sizes, Pre-roll, Loop trim step, Gap lengths, Speed step and range | `NUDGES`, `PRE_ROLL`, `LOOP_TRIM`, `GAP_SECONDS`, `SPEED_STEP_PERCENT`, `MIN_SPEED_PERCENT`, `MAX_SPEED_PERCENT` in [`src/controller/practice-controller.ts`](src/controller/practice-controller.ts) |
| Where the badge and Practice Bar sit on each site | `YOUTUBE_LAYOUT` and `INSTAGRAM_LAYOUT` in [`src/ui/overlay.ts`](src/ui/overlay.ts) |

## Limitations

- **Chromium-based browsers on desktop only.** Firefox and Safari aren't supported, and it doesn't work on phones.
- **YouTube and Instagram only.**
- **Instagram changes its page without warning.** If finding the Reel stops working, the fix is usually in [`src/adapters/instagram-finder.ts`](src/adapters/instagram-finder.ts). Instagram works best when you're logged in.
- **Slowdown quality.** The browser's pitch-preserving slowdown starts to sound "watery" below about 50% Speed.
- **YouTube ads** play in the same video player. A Marker or Loop made during an ad is saved at the ad's moment, not the Video's.

## Troubleshooting

| Problem | Try |
|---|---|
| Nothing happens when I press keys | The tool is off by default. Press `` ` `` first and look for the badge. |
| `` ` `` does nothing | Reload the tab. Tabs opened before you installed or rebuilt the extension don't have it. Also check Tiny Steps is switched on in your browser's extensions page. |
| "No Video found" | You're on a page without a Video (a home page or profile). Open a Video or Reel; the tool picks it up while it's on. |
| A key types instead of acting | You're in a text box. Click the Video first. |
| The panel is off somewhere odd | Double-click its header. |
| My keys don't reach the site | That's the tool being on. Press `` ` `` to give them back. |

## Development

```sh
npm install
npm run dev       # WXT dev build in a fresh Chrome profile (you'll be logged out of Instagram there)
npm run build     # production build in .output/chrome-mv3
npm run compile   # typecheck
npm test          # Vitest
```

Project docs:

- [`docs/specs/practice-controls.md`](docs/specs/practice-controls.md): the full spec, including every user story and the design decisions.
- [`CONTEXT.md`](CONTEXT.md): the vocabulary (Video, Marker, Loop, Gap, Pre-roll …), used throughout the code and docs.
- [`docs/adr/`](docs/adr/): architecture decisions, such as why Tiny Steps controls the live page instead of downloading.
- [`docs/manual-checklist.md`](docs/manual-checklist.md): the hand checks for each site, for anything the automated tests can't reach.

## License

MIT, see [LICENSE](LICENSE).
