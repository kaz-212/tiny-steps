# Manual checklist

The Practice Controller is covered by automated tests (`npm test`). Everything that touches the real
sites (the Active Video finder, Player adapter, key listener, storage adapter and on-page UI) is
checked by hand with this list. Each site gets a section; later tickets add to them.

Setup: `npm run build`, open `chrome://extensions`, switch on Developer mode, choose "Load unpacked"
and pick `.output/chrome-mv3`. After a rebuild, press reload on the extension and reload the tab.

## YouTube

### Off by default
- [ ] Open a Video (`youtube.com/watch?v=…`). No badge appears.
- [ ] YouTube's own keys work: `Space` plays/pauses, `m` mutes, `1`–`9` jump.

### Switching on and off
- [ ] Press `` ` ``. A badge appears on the Video showing "Tiny Steps" and the current moment, and the moment keeps up as the Video plays.
- [ ] Press `Space`. The Video pauses; press again and it plays. YouTube's own play/pause doesn't also fire (no double toggle, including when you release the key).
- [ ] Hold `Space` down. The Video pauses once and stays paused (no flicker, no 2x-speed from YouTube).
- [ ] Press `` ` `` again. The badge disappears and YouTube's own keys work again.

### Speed
- [ ] With the tool on, the badge shows `100%`. Press `-`: Speed drops 5% (badge `95%`, pop-up "Speed 95%"). Press `=`: it rises 5%.
- [ ] Hold `-` down. Speed stops at 25%. Hold `=` down: it stops at 150%. YouTube's own speed keys don't also fire.
- [ ] At 50% Speed the pitch of the notes is the same as at 100% (only slower).
- [ ] Set Speed to something other than 100%, then click another Video. Speed is back at 100% on the new Video.
- [ ] Set Speed to something other than 100%, then press `` ` `` to switch off. The Video is back at normal speed.

### Nudge
- [ ] Press `a` / `s`: the Video moves back / forward 0.1s (badge moment changes by a tenth). Works playing and paused.
- [ ] Press `z` / `x`: back / forward 1s. With `Shift`: 5s.
- [ ] Near the start (e.g. 0:03), `Shift+Z` stops at 0:00. Near the end, `Shift+X` stops at the end of the Video.
- [ ] YouTube's own keys for these (`s`, `x`, etc.) don't also fire while the tool is on.

### Markers
- [ ] Press `m` at some moment. A pop-up says "Marker 1 added at 0:12.4" (the moment you were at). YouTube doesn't also mute.
- [ ] Add more Markers out of order (e.g. at 0:30, then 0:10, then 0:20): they're named "Marker 2", "Marker 3", and so on.
- [ ] Press `1`, `2`, `3`: the Video jumps to the earliest, middle and latest Marker (time order, not the order added), with a "Jumped to …" pop-up. YouTube's own `1`–`9` jumps don't also fire.
- [ ] Press a number with no Marker (e.g. `7`): a "No Marker 7" pop-up shows and the Video stays where it is.
- [ ] Hold `m` down: only one Marker is added.
- [ ] Reload the tab, press `` ` ``, press `1`: the Video jumps to the first Marker.
- [ ] Open the same Video as `youtu.be/<id>?t=42` (or `/shorts/<id>`) and switch on: the same Markers are there.
- [ ] Open a different Video, press `1`: "No Marker 1". Go back to the first Video: its Markers are back.
- [ ] Switch the tool off: `m` and `1`–`9` go back to YouTube (mute, jump to 10%…).
- [ ] In `chrome://extensions`, open the extension's service worker/DevTools Application → Storage → Extension storage (or `chrome.storage.local.get()` in the console): the Video's record has its ID, address, title, last-opened time and Markers.

### Loops
- [ ] Play, press `[` at a phrase start, then `]` at its end. A pop-up says "Loop 1 made: …", the badge shows "Loop 1" with its start and end, and the Video jumps to the start (a hair before where you pressed `[`, because of the 0.05s Pre-roll; it should feel on the beat) and repeats the phrase. YouTube's own `[`/`]` and `,`/`.` (frame step) don't also fire.
- [ ] At full Speed the Loop turns back right at its end: no extra note is audible after the last one.
- [ ] Press `[` within 0.05s of the start of the Video: the Loop starts at 0:00.0.
- [ ] Press `]` with no `[` first, or before the moment you pressed `[`: a pop-up refuses it and no Loop is made. Pressing `]` again later still works with the same `[`.
- [ ] Trim: `,` / `.` move the start earlier / later by 0.1s, `<` / `>` (with `Shift`) move the end. The badge and pop-up show the new edges, and holding a key keeps trimming. The start can't pass 0:00, the end can't pass the end of the Video, and the start never reaches the end.
- [ ] `L` switches the Loop off (the badge's Loop goes away and the Video plays on past the end); `L` again switches it back on. Holding `L` doesn't flicker it.
- [ ] `R` jumps back to the start of the Loop, playing or paused.
- [ ] Make a second Loop: it becomes the only Active Loop ("Loop 2"). Switch it off, then `L`: Loop 2 comes back.
- [ ] While a Loop is active, `Shift+X` past its end, or a Marker jump to a later moment, switches the Loop off with a pop-up saying so. A Nudge or jump that stays inside it, or goes before it, leaves it on.
- [ ] A Loop that ends at the very end of the Video keeps repeating (the Video restarts instead of stopping at the end).
- [ ] Reload the tab, press `` ` ``: the badge shows no Loop, and `L` brings the most recent Loop back with its trimmed edges.
- [ ] Open another Video: no Loops ("No Loops yet" on `L`). Go back: its Loops are back.
- [ ] Switch the tool off with a Loop active: playback no longer loops, and `[`, `]`, `,`, `.`, `L`, `R` go back to YouTube.
- [ ] Extension storage: the Video's record has a `loops` list with each Loop's ID, name, start and end.

### Gap
- [ ] With a Loop active, press `g`: a pop-up says "Gap 1s" and the badge shows "Gap 1s". Keep pressing: 2s, 3s, then "Gap off" and the badge's Gap goes away. Holding `g` cycles only once. YouTube's own `g` doesn't also fire.
- [ ] Set a 2s Gap. The Loop plays to its end, the Video pauses in silence (the badge counts down "Gap 2s: 1.8s left…"), then it restarts from the Loop's start by itself, and this repeats every time.
- [ ] During a Gap, press `Space`: the countdown stops, the Video stays paused (back at the Loop's start), and it doesn't restart by itself. `Space` again plays the Loop from its start.
- [ ] During a Gap, press `L` (Loop off), `R`, or a Nudge: the Gap is cancelled and the Video stays paused where it is.
- [ ] During a Gap, click the Video's play button (YouTube's own): the Gap ends early and the Loop restarts from its start.
- [ ] A Loop that ends at the very end of the Video also waits out the Gap, then restarts.
- [ ] Set a Gap, then click another Video: the badge still shows the Gap. Switch the tool off and on: the Gap is back to none. Reload the tab: no Gap.

### Panel
- [ ] With the tool on, press `p`. A panel opens beside the Video (at normal window width, over the suggestions column, not over the Video), listing "Markers" in time order (each with the number key that jumps to it) and "Loops" with their start–end. YouTube's own `p` doesn't also fire. Press `p` again: it closes. Holding `p` toggles only once.
- [ ] With the tool off, `p` goes back to YouTube. Switch the tool off with the panel open: it closes.
- [ ] In theater mode (video fills the width), the panel opens below the Video if there is room, so it doesn't cover it. In fullscreen, or in a window with no room anywhere, it sits over the Video's right edge below the badge; it never runs off the bottom of the window (the list scrolls). The badge stays visible.
- [ ] Add a Marker with `m` and make a Loop with `[` `]` while the panel is open: they appear in it straight away. Trim the Loop with `,` / `.`: its times change. `L`: the Active Loop's highlight goes away and comes back.
- [ ] Click a Marker's time: the Video jumps there, with a "Jumped to …" pop-up. Make 10 Markers: the tenth has no number, and clicking it still jumps. Clicking a Marker past the Active Loop's end switches the Loop off (pop-up says so).
- [ ] Click a Marker's name, type "bar 9 fill" and press `Enter`: the name changes. Type in the field and press `Escape`: the old name stays. Clear the name and press `Enter`: the old name stays. Click away from the field instead of pressing `Enter`: the new name is kept.
- [ ] While typing in a name field, letters, `Space` and `` ` `` are typed as text: the tool and YouTube's own keys (`m`, `k`, `f`, `Space`) don't react.
- [ ] Press `Tab` until a panel button is focused, then `Space` or `Enter`: it presses the button, and the Video's play/pause doesn't also toggle.
- [ ] After clicking any panel button (jump, activate, ×), the tool's keys (`Space`, `m`, `a`) still work without clicking the Video first.
- [ ] Click a Loop's times: it becomes the Active Loop (highlighted, shown on the badge), the Video goes to its start and repeats it. Click another Loop: it replaces the first (only one is highlighted).
- [ ] Rename a Loop: the badge shows the new name.
- [ ] Click `×` on a Marker: it disappears and the number keys follow the new order. Click `×` on the Active Loop: looping stops. Add a Marker after deleting the highest-numbered one: it gets the next unused number.
- [ ] Reload the tab, press `` ` `` then `p`: the renames and deletes are still there.
- [ ] Extension storage: the Video's record shows the new names and no deleted Markers or Loops.

### Library and export
- [ ] With the tool on, click a Video in the Library's list: the page loads that Video with the badge already showing and the panel still open, with its Markers and Loops listed (no need to press `` ` `` or `p` again). Then reload the tab: the tool is off and the panel is closed.
- [ ] Ctrl/Cmd-click (or middle-click) a Library entry: it opens in a new tab with the tool off, and the original tab stays on.
- [ ] Open the panel (`p`) after adding a Marker to a Video: a "Library" section lists it with its title, "YouTube", "1 Marker, 0 Loops" and "just now". The Video you are on is highlighted.
- [ ] Add a Marker or Loop while the panel is open: the counts update straight away.
- [ ] Practise a second Video, then open the panel there: both Videos are listed, the most recently opened first, each with its own counts and a sensible "N min ago".
- [ ] Click an entry for another Video: the browser goes to that Video.
- [ ] With the tool off, click an entry, then switch the tool on there: its Markers and Loops are there.
- [ ] Delete a Video's last Marker (with no Loops): it leaves the Library at once. With a Loop left, it stays; delete that too and it leaves. In extension storage, its `video:` record is gone. Add a Marker again: it is back.
- [ ] With nothing in the Library the section reads "Videos you add a Marker or Loop to appear here" and still has an Export button. With the Store empty (fresh install, or clear extension storage), clicking it shows "Nothing to export yet" and nothing downloads.
- [ ] Click "Export": a file `tiny-steps-library-<today>.json` downloads, and only then a pop-up says "Exported N Videos". It is JSON with `format`, `version`, `exportedAt` and a `videos` list holding every record in the Store (address, title, last-opened time, Markers and Loops).
- [ ] Press `m` and click "Export" straight away: the file holds the new Marker.
- [ ] Switch the tool off with the panel open: it closes, and nothing about the Library stays on screen.

### Typing in text fields
- [ ] Switch on, click the search box (or a comment box) and type `` ` `` and spaces. They are typed as normal and the tool doesn't react.

### Moving to the next Video
- [ ] Switch on, then click a suggested Video. The tool stays on, the badge follows the new Video, and `Space` controls it.
- [ ] Open a `youtu.be/<id>` link and a `/shorts/<id>` link in the same tab. Same: the tool stays on.
- [ ] Open a Short and scroll to the next one. The badge follows and `Space` controls the Short on screen.
- [ ] Go to the YouTube home page with the tool on. The badge shows "no Video".

### Reloading and no Video
- [ ] With the tool on, reload the tab. The tool is off.
- [ ] On the YouTube home page, press `` ` ``. A "No Video found" pop-up shows for a couple of seconds.

### Fullscreen
- [ ] With the tool on, enter fullscreen (`f`). The badge is still visible.
