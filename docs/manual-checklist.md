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

### Idle while off
- [ ] With the tool off, open DevTools on a Video page (Performance → record a few seconds, or Console `monitorEvents`): the content script runs no timers and the overlay is never re-rendered. Navigate to another Video (click a recommendation): nothing of ours reacts, and the `<video>` gets no wrapper.
- [ ] Press `` ` `` on a playing Video: the badge shows its current moment straight away (not after a wait), and `Space` works at once.
- [ ] Press `` ` `` again: the timers stop and the badge goes. Press it a third time: everything comes back immediately, now on whatever Video is showing (try after moving to another Video while off), with its own Markers.
- [ ] On a page with no Video (YouTube home), press `` ` ``: "No Video found" shows, and opening a Video from there with the tool on is picked up.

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
- [ ] With the tool on, press `p`. A panel opens beside the Video (if you haven't moved it: see "Moving the panel"; at normal window width, over the suggestions column, not over the Video), listing "Markers" in time order (each with the number key that jumps to it) and "Loops" with their start–end. YouTube's own `p` doesn't also fire. Press `p` again: it closes. Holding `p` toggles only once.
- [ ] With the tool off, `p` goes back to YouTube. Switch the tool off with the panel open: it closes.
- [ ] In theater mode (video fills the width), the panel opens below the Video if there is room, so it doesn't cover it. In a window with no room anywhere, it sits over the Video's right edge below the badge (in the tool's own full-screen it sits beside the Video: see "Full-screen"); it never runs off the bottom of the window (the list scrolls). The badge stays visible.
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

### Moving the panel
- [ ] Open the panel (`p`). A slim header strip at its top reads "Tiny Steps" with a grip, and the pointer becomes a hand over it. Drag the header: the panel follows the mouse and stays where you let go. Dragging never pauses the Video or reaches YouTube.
- [ ] After dragging, click a Marker's name, a button, a Library entry and "Export": they all still work, and the panel's list still scrolls under the header.
- [ ] Click the header without moving: nothing moves and nothing is saved.
- [ ] Move to another Video (click a suggestion) and open the panel: it is where you left it. Reload the tab, switch on and press `p`: still there. In extension storage there is a `panelPosition:youtube` entry, and no Video's record changed.
- [ ] Shrink the window (narrower and shorter) with the panel dragged to the bottom right: the panel stays fully inside the window, including its bottom edge (the list scrolls). Grow the window back: the panel returns to where you put it.
- [ ] Drag the panel hard against each edge of the window and let go: it stops fully inside the window, and dragging back the other way follows the mouse at once (no hidden extra distance).
- [ ] Double-click the header: the panel goes back to automatic placement (beside the Video, below it, or over its edge). Reload: still automatic. `panelPosition:youtube` is gone from extension storage. Double-clicking doesn't select the text "Tiny Steps".
- [ ] Drag the panel, then enter full-screen (`f`) with the panel open: it sits in its automatic place beside the Video, and dragging the header does nothing. Leave full-screen: it is back at your position.
- [ ] After dragging, `Space`, `m` and `a` still work without clicking the Video first.

### Library and export
- [ ] With the tool on, click a Video in the Library's list: the page loads that Video with the badge already showing and the panel still open, with its Markers and Loops listed (no need to press `` ` `` or `p` again). Then reload the tab: the tool is off and the panel is closed.
- [ ] Ctrl/Cmd-click (or middle-click) a Library entry: it opens in a new tab with the tool off, and the original tab stays on.
- [ ] Open the panel (`p`) after adding a Marker to a Video: a "Library" section lists it with its title, "YouTube", "1 Marker, 0 Loops" and "just now". The Video you are on is highlighted.
- [ ] Add a Marker or Loop while the panel is open: the counts update straight away.
- [ ] Practise a second Video, then open the panel there: both Videos are listed, the most recently opened first, each with its own counts and a sensible "N min ago".
- [ ] Click an entry for another Video: the browser goes to that Video.
- [ ] With the tool off, click an entry, then switch the tool on there: its Markers and Loops are there.
- [ ] Delete a Video's last Marker (with no Loops): it leaves the Library at once. With a Loop left, it stays; delete that too and it leaves. In extension storage, its `video:` record is gone. Add a Marker again: it is back.
- [ ] Each Library entry has a "×" at its right. Click it on an entry for another Video: it turns red and reads "Remove?", and nothing is removed yet. Click anywhere else in the panel (or close the panel): it goes back to "×". Click "×" then "Remove?": the entry leaves the Library at once and its `video:` record is gone from extension storage. Other entries are untouched.
- [ ] Clicking "×" or "Remove?" does not open the Video, and does not pause or otherwise affect the one on the page. Ctrl/Cmd-click and middle-click on the entry's title still open it in a new tab.
- [ ] Remove the entry of the Video you are on: the Markers and Loops lists empty, the Practice Bar's ticks and Loop go, and an Active Loop stops repeating. Press `m`: "Marker 1" is added and the Video is back in the Library with 1 Marker. Reload and switch on: only that Marker is there.
- [ ] Remove a Video you have just given a Marker, then reload that page and switch on: it has no Markers or Loops.
- [ ] With nothing in the Library the section reads "Videos you add a Marker or Loop to appear here" and still has an Export button. With the Store empty (fresh install, or clear extension storage), clicking it shows "Nothing to export yet" and nothing downloads.
- [ ] Click "Export": a file `tiny-steps-library-<today>.json` downloads, and only then a pop-up says "Exported N Videos". It is JSON with `format`, `version`, `exportedAt` and a `videos` list holding every record in the Store (address, title, last-opened time, Markers and Loops).
- [ ] Press `m` and click "Export" straight away: the file holds the new Marker.
- [ ] Switch the tool off with the panel open: it closes, and nothing about the Library stays on screen.

### Practice Bar
- [ ] With the tool on and the mouse away from the Video, a 3px strip shows at the Video's bottom edge: playhead, the Active Loop in amber, short Marker ticks, no numbers. With no Loops or Markers it is just the track and playhead.
- [ ] Move the mouse over the Video: the strip grows into the full bar, sitting just above YouTube's own controls (their play, volume and settings buttons are not covered and still work). Move the mouse off the Video: it shrinks back.
- [ ] Repeat the previous check in theater mode and in YouTube's own full-screen button: its controls are taller there. If the bar overlaps them, raise `barOffset` in `YOUTUBE_LAYOUT` (`src/ui/overlay.ts`). (In the tool's own full-screen with `f` the bar sits at the bottom edge: see "Full-screen".)
- [ ] Each Marker is a thin tick with its small number (1–9) above it, matching keys `1`–`9` (time order). The tenth and later Markers have a tick but no number. Add and delete Markers (`m`, panel `×`): the ticks follow.
- [ ] Every Loop is a shaded range and the Active Loop is outlined in amber. `L` moves the outline off and on; making a second Loop moves it. Trim with `,` `.` `<` `>`: the Active Loop's edges visibly move.
- [ ] With the mouse over the bar, a small readout above it shows the moment under the mouse (and follows it).
- [ ] Click the bar: the Video moves there, playing or paused (and stays so). Drag along it: the Video follows. Dragging past the left or right end stops at 0:00 and the end of the Video, and the bar stays full until you let go, even with the mouse off the Video.
- [ ] Click a few pixels either side of a Marker's tick: the Video lands exactly on that Marker's moment (check the badge). A click farther away lands where you clicked.
- [ ] With a Loop active, click past its end: the Loop switches off with a pop-up ("… switched off (moved past its end)"). Clicking inside it, before it, or at its end leaves it on.
- [ ] Clicking or dragging the bar never pauses, mutes or otherwise reaches YouTube (no play/pause toggle, no controls popping up or seek preview from the click).
- [ ] Switch the tool off: the bar disappears. On the YouTube home page (no Video) there is no bar.

### Legend
- [ ] Switch on: a pop-up reads "Press ? for keys, P for the panel". With the tool on, the badge ends with a small round `?` button.
- [ ] Press `?`: a Legend card appears over the middle of the Video, with Playback, Markers, Loops and View groups, listing every key (including `?` itself, "Show / hide this list"). The Video keeps playing. Press `?` again: it goes. YouTube's own `?` (its shortcuts dialog) doesn't also open.
- [ ] Click the badge's `?` button: the Legend opens and closes the same way, and the Video doesn't pause or change. After clicking it, `Space`, `m` and `?` still work without clicking the Video first.
- [ ] With the Legend open, use the tool as normal (`m`, `Space`, `a`): the Legend stays and doesn't block clicks on the Video. Switch the tool off: it goes, and doesn't come back when switched on again.
- [ ] The Legend fits inside the Video, clear of the badge, with every row showing: one column in a tall narrow player, two in a wide short one, and shrunk if the player is small (try a small Instagram viewer and YouTube's miniplayer-sized window). Resize the window with it open: it refits.
- [ ] The Legend's rows match the keys: try a few and check they do what the row says.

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

### Full-screen
- [ ] With the tool on, press `f`. The Video goes full-screen, as large as the screen allows and letterboxed on black, with nothing else on screen: no YouTube controls, title, suggestions or comments. The badge, Practice Bar (grown when the mouse moves, at the very bottom edge) and pop-ups are still there. YouTube's own `f` doesn't also fire.
- [ ] Press `f` again: full-screen ends and the page looks exactly as it did before (player, controls and layout back, nothing left hidden or resized).
- [ ] Enter full-screen, then press `Esc`: full-screen ends. Press `f` again: it enters again (the tool's state followed the `Esc`, no need to press twice).
- [ ] Hold `f` down: full-screen toggles once.
- [ ] In full-screen press `?`: the Legend shows over the Video and fits; `Space`, `m`, `a`, `[` / `]`, Loops and Gap all work as usual. Click the Practice Bar: the Video moves and doesn't pause.
- [ ] Press `p` in full-screen: the panel opens at the right edge, beside the Video (never over it), and the Video shrinks to leave room for it, still letterboxed and centred in its space. Press `p` again: the Video fills the screen. The panel's list scrolls with the mouse wheel and doesn't scroll anything else.
- [ ] Drag the panel on the page first, then enter full-screen with it open: the panel ignores your position and sits beside the Video; leaving full-screen puts it back where you dragged it.
- [ ] In full-screen press `` ` ``: full-screen ends and the tool switches off. With full-screen on, open a different Video (e.g. `Shift+N` for the next one in a playlist, or a link in a Short): full-screen ends.
- [ ] Press `f` on a page with no Video (YouTube's home page, tool on): nothing happens and YouTube gets the key.
- [ ] Put YouTube in its own full-screen (its button), switch the tool on and press `f`: it goes full-screen with only the Video; pressing `f` again goes back to YouTube's own full-screen, which still has its controls.
- [ ] Mouse wheel and `ArrowUp`, `ArrowDown`, `PageUp`, `PageDown`, `Home`, `End` don't scroll the page behind in full-screen (on a Short, they don't move to the next one). After leaving full-screen they work again.
- [ ] In the panel's name field in full-screen, the arrow keys, `Home` and `End` still move the cursor.

## Instagram

Needs a logged-in Instagram session. Instagram changes its page without notice: if something here
stops working, the fix belongs in `src/adapters/instagram-finder.ts` (finding the Video) or the
Instagram layout in `src/ui/overlay.ts` (where the badge, panel and Practice Bar sit).

### Off by default
- [ ] Open a Reel (`instagram.com/reel/<code>/`). No badge appears, and Instagram's own keys work (`m` mutes, `Space` plays/pauses).
- [ ] Reload the extension and the tab after a rebuild: Instagram pages still load normally.

### Switching on and off
- [ ] Press `` ` ``. A badge appears at the top centre of the Reel (clear of Instagram's "Reels" title) showing "Tiny Steps" and the current moment, which keeps up as the Reel plays.
- [ ] Press `Space`: the Reel pauses; again and it plays. Instagram's own play/pause doesn't also fire. Press `` ` `` again: the badge goes and Instagram's keys come back.
- [ ] On the Instagram home page or a profile (no Video), press `` ` ``: a "No Video found" pop-up shows, then the badge reads "no Video". Open a Reel from there with the tool on: the badge follows it.
- [ ] With the tool off on a Reel, nothing of ours is running (no timers, no overlay re-renders). Press `` ` ``: the badge shows the Reel's current moment at once; scroll to the next Reel while on and it follows; press `` ` `` to switch off, scroll again, and switch on: it controls the Reel now showing.

### Marker
- [ ] Press `m` mid-Reel: a pop-up says "Marker 1 added at …" and Instagram doesn't also mute. Add two more, press `1`, `2`, `3`: the Reel jumps between them in time order.
- [ ] Reload, press `` ` ``, press `1`: the Reel jumps to the first Marker.
- [ ] The same Reel opened three ways shows the same Markers: from your Saved grid (the pop-up window, address `/p/<code>/`), from the profile (`/reel/<code>/`) and from the Reels tab (`/reel/<code>/`).
- [ ] Pasting `instagram.com/reels/<code>/` (with `reels`) or a link with `?igsh=…` on the end shows the same Markers too.

### Loop with Gap
- [ ] Press `[` then `]` over a phrase: a "Loop 1 made" pop-up, the badge shows the Loop, and the phrase repeats. Instagram's own end-of-Reel replay doesn't interfere.
- [ ] Press `g` until "Gap 2s": the Loop plays, pauses in silence with the badge counting down, then restarts by itself. `Space` during the Gap stops it.
- [ ] Trim with `,` `.` `<` `>`; `L` switches the Loop off and on; `R` restarts it.

### Speed
- [ ] `-` / `=` change Speed in 5% steps and the pitch stays the same at 50%. Instagram doesn't put the speed back on its own while the Reel plays.
- [ ] Set Speed below 100%, then scroll to the next Reel: it plays at 100% (badge `100%`). Scroll back: still 100%.

### Panel and Library
- [ ] Press `p` (with the panel not moved): the panel opens beside the Reel, not over it, and clear of Instagram's like/comment/share buttons (at normal window width). In a narrow window it opens below the Reel or, failing that, over the Video's right edge; it never runs off the bottom of the window.
- [ ] Markers and Loops show in the panel and update as you add them; rename, jump, activate and delete work. Typing a name doesn't trigger Instagram's keys.
- [ ] The Library lists the Reel with "Instagram", its Marker and Loop counts and "just now". Add a Marker to a second Reel: both are listed, most recent first, and the one you are on is highlighted.
- [ ] Click the other Reel's entry: the page loads it with the badge showing and the panel still open (no `` ` `` or `p` needed). Reload: the tool is off.
- [ ] Open a YouTube entry from the Library on Instagram (or the reverse): the page loads that Video with the tool off and the panel closed. Only a Library entry on the same site keeps the tool on, because the note that carries it across the load is kept per site.
- [ ] Click "Export": the file downloads and includes the Reels (`instagram:<code>` IDs and addresses).
- [ ] Extension storage: the Reel's record has an `instagram:<code>` ID, the address it was last opened at, a title (or none) and its Markers and Loops.

### Practice Bar
- [ ] With the tool on and the mouse away from the Reel, a 3px strip shows along the Reel's bottom edge with the playhead, the Active Loop in amber and short Marker ticks (no numbers). Instagram has no bar of its own, so this is how far through the Reel you are.
- [ ] Move the mouse over the Reel: it grows into the full bar at the bottom edge, with Marker numbers (1–9), Loops shaded, the Active Loop outlined in amber and a readout of the moment under the mouse. Move off: it shrinks back.
- [ ] The bar stops short of the Reel's right edge, leaving Instagram's mute/unmute button in the bottom right corner clear: click it while the mouse is over the Reel and it still toggles sound. The badge's Loop label has no coloured block behind it.
- [ ] Click and drag along it: the Reel moves there, playing or paused (and stays so). A click close to a Marker's tick lands exactly on that Marker.
- [ ] Clicking or dragging the bar never pauses, mutes or likes the Reel, and doesn't open anything.
- [ ] With a Loop active, click past its end: the Loop switches off with a pop-up.
- [ ] Add a Marker late in a Reel without waiting for it to play there: click the bar to the later moment, then `m`.
- [ ] Scroll to the next Reel: the bar follows the Reel on screen, with that Reel's own Markers and Loops.

### Legend
- [ ] The badge ends with a `?` button; clicking it opens and closes the Legend over the middle of the Reel, and the Reel doesn't pause, mute or like.
- [ ] Press `?`: same as the button. Switch on: the "Press ? for keys, P for the panel" pop-up shows.
- [ ] In the small Reel viewer (a Reel opened from the Saved grid), all four groups show and nothing is cut off or under the badge.
- [ ] Scroll to the next Reel with the Legend open: it stays, centred on the Reel on screen.

### Moving the panel
- [ ] Open the panel (`p`) and drag its header: the panel follows the mouse and stays where you let go. The Reel doesn't pause, mute or like, and nothing opens.
- [ ] Names, buttons and Library entries in the dragged panel still work.
- [ ] Scroll to the next Reel, and reload the tab: the panel is where you left it. Extension storage has a `panelPosition:instagram` entry, separate from `panelPosition:youtube`: moving the panel on YouTube doesn't move it here, and the reverse.
- [ ] Shrink the window: the panel stays fully inside it.
- [ ] Double-click the header: automatic placement is back (beside the Reel, clear of the like/comment/share buttons).
- [ ] In the tool's full-screen (`f`), the panel is placed automatically beside the Reel and can't be dragged.

### Scrolling to the next Reel
- [ ] On the Reels tab, switch the tool on, then scroll down through several Reels without pressing `` ` ``. The tool stays on, the badge follows the Reel on screen, and `Space` pauses that Reel, not the one scrolled past.
- [ ] Add a Marker on a Reel, scroll on, then scroll back: the first Reel's Marker is still there (`1` jumps to it); the Reel in between says "No Marker 1".
- [ ] Set Speed below 100% and scroll just far enough that the same Reel stays on screen: Speed stays put. (If Instagram swaps the Reel's element, the tool puts the Speed back.)
- [ ] While scrolling, the badge never sticks to a Reel that has scrolled away, and the Markers of one Reel are never applied to another.
- [ ] Open a Reel from your Saved grid, close the pop-up, open another: the badge follows each one.
- [ ] Pause a Reel with `Space`, then use `a` / `z`: it nudges that Reel (the paused one is still found).
- [ ] Revisit a Reel you practised earlier (from the Saved grid): its Markers and Loops are back as soon as the tool is on.

### Full-screen
- [ ] Press `f` on a Reel: it goes full-screen, as large as the screen allows and letterboxed on black, with only the Reel and the tool's own badge, pop-ups and Practice Bar over it: no likes, captions, titles, comments or Instagram controls. Instagram's own `f` doesn't also fire.
- [ ] The Practice Bar's full form sits at the very bottom edge, and reaches the right edge (Instagram's mute button is hidden). Click and drag along it: the Reel moves there and doesn't pause or mute.
- [ ] Turn the mouse wheel and use the trackpad scroll, and press `ArrowUp`, `ArrowDown`, `PageUp`, `PageDown`: Instagram does not move to another Reel. After leaving full-screen, scrolling works again.
- [ ] Press `p`: the panel sits at the right edge beside the Reel and the Reel shrinks to leave room for it (letterboxed in the remaining space); `p` again and the Reel fills the screen. With a dragged panel position saved, full-screen still places it beside the Reel.
- [ ] `f`, `Esc` and `` ` `` each end full-screen, and the page looks as it did before (Instagram's layout, buttons and scroll position back). After `Esc`, `f` enters again at once.
- [ ] Open a Reel from your Saved grid (pop-up viewer), press `f`: same result, and leaving it returns to the pop-up viewer.
- [ ] In full-screen, switching tabs or windows and coming back leaves it as it was; the Legend (`?`), Markers and Loops all still work.
