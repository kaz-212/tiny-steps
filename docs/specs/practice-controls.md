# Spec: Tiny Steps, keyboard-first practice controls (Markers, Loops, Speed) for YouTube and Instagram

## Problem Statement

I'm a musician who learns by transcribing other players (mostly guitar, sometimes percussion and other instruments) from short videos. I've saved a lot of Instagram Reels and YouTube videos for this. On my laptop, though, I can only watch them straight through at normal speed. I can't slow a phrase down, loop a two-second lick, or jump back to the same moment again and again without fiddling with the timeline. Transcribing is much slower and more frustrating than it should be.

The existing tools don't fit. The best-known extension charges for the feature I need most: saving named loops per video. The free open-source options only do speed, or speed plus one unnamed marker. I'm also wary of installing a third-party extension that can read everything on pages where I'm logged in.

## Solution

**Tiny Steps** is a small personal Chrome extension. It controls the Video already playing on YouTube or Instagram, on the live page, without downloading anything (see ADR 0001).

- **On only when I ask.** It is off by default. Pressing `` ` `` switches it on for that tab. It stays on as I move from Video to Video in the tab, until I press `` ` `` again or reload (Opening a Video from the Library reloads the page, but the tool stays on, and the panel stays open, across that one load.)
- **While it's on, I work from the keyboard:**
  - change **Speed** without changing pitch;
  - **Nudge** backward and forward in small steps;
  - drop **Markers** and jump back to them;
  - make **Loops** with `[` and `]`. They get **Pre-roll** automatically, I can adjust their edges in 0.1s steps, and an optional **Gap** pauses before each repeat so I can play the phrase back.
- **What I see:**
  - a small badge on the Video shows the current moment, Speed, Active Loop and Gap;
  - short pop-ups confirm each action;
  - `P` opens a panel on the page. It lists the current Video's Markers and Loops (rename, delete, jump, activate) and the **Library** of every Video I've practised, with links back to each one.
- **What it remembers:** Markers and Loops are saved on my machine for each Video, so they're there when I come back. Everything can be exported to a file as a backup.

## User Stories

### Switching the tool on and off

1. As a musician, I want the tool to be off when I open a Video, so that YouTube's and Instagram's own keys keep working when I'm just browsing.
2. As a musician, I want to press `` ` `` to switch the tool on for the current tab, so that I can start practising the moment I decide to.
3. As a musician, I want to press `` ` `` again to switch it off, so that the site's own keys come back.
4. As a musician, I want the tool to stay on when I scroll to the next Reel or open the next YouTube Video in the same tab, so that working through my saved Reels doesn't need a key press on each one.
5. As a musician, I want reloading the page to switch the tool off, so that "on" never lingers somewhere I didn't expect.
6. As a musician, I want a clear on-screen sign that the tool is on, so that I know my key presses go to the tool and not to the site.
7. As a musician, I want my keys to be ignored while I'm typing in a text box on the page (a comment box or search field), so that typing "m" doesn't drop a Marker.

### Playback and Speed

8. As a musician, I want `Space` to play and pause, so that I can stop the moment I hear something I want to work on.
9. As a musician, I want `-` and `=` to lower and raise Speed in 5% steps, so that I can find a tempo I can follow.
10. As a musician, I want Speed to stay between 25% and 150%, so that I can't push it to a useless extreme by holding a key down.
11. As a musician, I want pitch to stay the same when Speed changes, so that the notes I hear are the notes being played.
12. As a musician, I want Speed to return to 100% when a different Video starts playing, so that each new Video starts at its real tempo.
13. As a musician, I want Speed to return to 100% when I switch the tool off, so that I'm not left watching at an odd speed by accident.

### Nudging

14. As a musician, I want `A` and `S` to Nudge back and forward 0.1s, so that I can land exactly on the start of a note.
15. As a musician, I want `Z` and `X` to Nudge back and forward 1s, so that I can re-hear the last beat.
16. As a musician, I want `Shift+Z` and `Shift+X` to Nudge 5s, so that I can move between phrases quickly.
17. As a musician, I want Nudges to stop at the start and end of the Video, so that nothing strange happens at the edges.

### Markers

18. As a musician, I want `M` to add a Marker at the current moment, so that I can mark a spot without taking my eyes off the Video.
19. As a musician, I want new Markers named automatically ("Marker 1", "Marker 2", …), so that adding one never interrupts my playing.
20. As a musician, I want to rename a Marker in the panel (e.g. "bar 9 fill"), so that I remember what each one is for.
21. As a musician, I want `1`–`9` to jump to the first nine Markers in time order, so that the number keys match the order of the music.
22. As a musician, I want to delete a Marker in the panel, so that the list stays tidy.
23. As a musician, I want to jump to a Marker by clicking it in the panel, so that I can reach Markers beyond the ninth.
24. As a musician, I want a pop-up confirming each Marker I add or jump to, so that I know the key press worked.

### Loops

25. As a musician, I want to press `[` at the start of a phrase and `]` at its end to make a Loop, so that I can loop a lick while it plays.
26. As a musician, I want a new Loop's start moved 0.05s earlier (Pre-roll), so that my reaction time doesn't cut off the first note.
27. As a musician, I want Pre-roll never to move a Loop's start before 0:00, so that Loops near the beginning still work.
28. As a musician, I want `]` without a prior `[`, or with an end before the start, to be refused with a pop-up, so that I never get a broken Loop.
29. As a musician, I want a newly made Loop to become the Active Loop and start from its beginning, so that I hear the result immediately.
30. As a musician, I want playback to jump back to the Active Loop's start whenever it reaches the end, so that the phrase repeats until I stop it.
31. As a musician, I want `,` and `.` to move the Active Loop's start 0.1s earlier or later, so that I can trim the start exactly.
32. As a musician, I want `<` and `>` to move the Active Loop's end 0.1s earlier or later, so that I can trim the end exactly.
33. As a musician, I want Loop edges to stay within the Video and keep the start before the end, so that adjusting can't break a Loop.
34. As a musician, I want `L` to switch the Active Loop off, and to switch the most recent Loop back on when none is active, so that I can switch between free play and looping.
35. As a musician, I want `R` to go back to the start of the Active Loop, so that I can restart a repeat as soon as I fumble.
36. As a musician, I want new Loops named automatically ("Loop 1", …) and renamable in the panel, so that I can label them "intro riff" later.
37. As a musician, I want to pick any Loop in the panel and make it the Active Loop, so that I can switch between phrases I've already set up.
38. As a musician, I want to delete a Loop in the panel, so that old attempts don't clutter the list.
39. As a musician, I want a Video to have at most one Active Loop, so that it's always clear what's repeating.
40. As a musician, I want jumping or Nudging past the Active Loop's end to switch the Loop off, with a pop-up saying so, so that it doesn't immediately pull me back to the start.

### Gap

41. As a musician, I want `G` to cycle the Gap through 0, 1, 2 and 3 seconds, so that I get time to play the phrase back between repeats.
42. As a musician, I want the Video paused for the length of the Gap each time the Active Loop finishes, and then to restart from the Loop's start, so that I hear "phrase, silence, phrase".
43. As a musician, I want pressing `Space` during a Gap to cancel it and leave the Video paused, so that I can stop between repeats.
44. As a musician, I want the badge to show when a Gap is running, so that I know the silence is deliberate.

### Badge, pop-ups and panel

45. As a musician, I want a small badge on the Video showing the current moment, Speed, Active Loop and Gap, so that I can see where I am without opening anything.
46. As a musician, I want short pop-ups for each action ("Marker 3 added at 0:12.4", "Speed 75%"), so that I get feedback without looking away for long.
47. As a musician, I want `P` to open and close a panel on the page, so that I see the full lists only when I need them.
48. As a musician, I want the panel to list the current Video's Markers and Loops with their times, so that I can see everything I've set up.
49. As a musician, I want the panel to stay out of the way of the Video on both sites, so that I can keep watching with it open.

### Remembering and the Library

50. As a musician, I want each Video's Markers and Loops saved automatically on my machine, so that they're still there next week.
51. As a musician, I want the same Reel to show the same Markers whether I open it from my Instagram Saved grid, a profile or the Reels tab, so that one Video means one set of Markers.
52. As a musician, I want the same YouTube Video to show the same Markers whether I open a full link, a short youtu.be link, or a link with a start time, so that links don't split my work.
53. As a musician, I want my Markers and Loops to reappear as soon as I switch the tool on for a Video I've practised before, so that I can pick up where I left off.
54. As a musician, I want the panel to show my Library (every Video with at least one Marker or Loop, its title, platform, number of Markers and Loops, and when I last opened it), so that I have a practice list without downloading anything.
55. As a musician, I want to click a Library entry to open that Video, so that I can get back to a piece in one click.
56. As a musician, I want a Video removed from the Library once its last Marker and Loop are deleted, so that the Library only holds Videos I'm actually working on.
57. As a musician, I want to export my whole Library, Markers and Loops included, to a file, so that I have a backup if I remove the extension or switch laptops.

### Site specifics

58. As a musician, I want the tool to control whichever Video is currently playing, so that it follows me when Instagram swaps the Reel as I scroll.
59. As a musician, I want a pop-up saying no Video was found when I switch the tool on and there's nothing to control, so that I'm not left confused.
60. As a musician, I want the tool's keys to override the site's own shortcuts while it's on (e.g. YouTube's `M` to mute and `1`–`9` to jump), so that each key does exactly one thing.

## Implementation Decisions

- **Form:** a Chrome extension (Manifest V3) written in TypeScript and built with WXT. It is loaded unpacked into my own Chrome and never published to the Chrome Web Store.
- **Approach:** control the Video on the live page; never download (ADR 0001).
- **Build order:** YouTube first, because its page is more stable; Instagram next, once the Practice Controller is done.
- **Recognising Videos.** Each Video's identity is its platform plus the site's own ID.
  - YouTube: `watch?v=<id>`, `youtu.be/<id>`, `shorts/<id>` and `embed/<id>` all map to the same Video. Extra parameters such as `t=` or `list=` are ignored.
  - Instagram: `/reel/<code>/`, `/reels/<code>/` and `/p/<code>/` all map to the same Video.
  - An address that matches none of these means "no Video".
- **Modules:**
  - **Practice Controller** (the core, and the only automated test seam). A plain TypeScript module with no DOM or Chrome APIs. Its inputs are:
    - a key press (key and Shift state),
    - "the Video changed" (address plus a Player handle, or none),
    - a panel command (rename, delete, jump to Marker *n*, activate Loop *n*, open a Library entry, export),
    - a time tick.

    It holds all the rules: on/off, keymap, Markers (sorted by time, auto-naming with the next unused number), Loops (Pre-roll, edge clamping, at most one Active Loop, switching off when the playhead moves past the end), Gap timing, Speed limits and resets, Nudge clamping, and Video recognition. It talks to the outside through three ports:
    - **Player**: current moment, length, paused, Speed, play, pause, jump to a moment.
    - **Store**: load and save a Video's record, list and export the Library.
    - **Clock**: current time. A Gap needs it because the Player's own time doesn't move while paused.

    It exposes a **view state** (the badge contents, the current pop-up, the panel lists, the Library) that the UI renders without any logic of its own. It also tells the key listener whether a key was handled, so the listener knows whether to block it from reaching the site.
  - **Video Player adapter:** wraps the page's `<video>` element and keeps the browser's pitch preservation switched on.
  - **Active Video finder** (one version per site): finds the `<video>` that is currently playing or most visible, watches for in-page navigation and element swaps (Instagram replaces elements as you scroll), and reports "the Video changed" to the controller.
  - **Key listener:** listens for key presses before the page does. When the tool is off it only reacts to `` ` ``. When the tool is on, it stops any key the controller handled from reaching the site. It ignores key presses while focus is in an input, textarea or editable field.
  - **Store adapter:** saves to `chrome.storage.local`. There is one record per Video:
    - Video ID, last address, title (read from the page as a best effort), when it was last opened;
    - its Markers (ID, name, moment);
    - its Loops (ID, name, start, end).

    The Library is every record with at least one Marker or Loop. Export writes all records to a JSON file.
  - **On-page UI:** the badge, pop-ups and the `P` panel, drawn inside a shadow DOM so the site's styles can't interfere. It only renders the view state and sends panel commands back to the controller.
- **Keymap (only active while the tool is on, except `` ` ``):**

  | Key | Action |
  |---|---|
  | `` ` `` | turn tool on / off |
  | `P` | open / close panel |
  | `Space` | play / pause (also cancels a running Gap) |
  | `M` | add Marker here |
  | `1`–`9` | jump to Marker 1–9 (in time order) |
  | `[` / `]` | set Loop start / end (start gets 0.05s Pre-roll) |
  | `L` | Active Loop off, or the most recent Loop back on |
  | `R` | back to start of Active Loop |
  | `,` / `.` | move the Active Loop's start −0.1s / +0.1s |
  | `<` / `>` | move the Active Loop's end −0.1s / +0.1s |
  | `A` / `S` | Nudge −0.1s / +0.1s |
  | `Z` / `X` | Nudge −1s / +1s (`Shift`: 5s) |
  | `-` / `=` | Speed −5% / +5% (range 25%–150%) |
  | `G` | Gap: 0 → 1 → 2 → 3s → 0 |

- **What's saved and what isn't:** Markers and Loops are saved per Video. Speed, Gap and the tool's on/off state are not saved. Gap carries across Videos while the tool is on in a tab; Speed resets to 100% for each new Video.
- **Layout:** keyboard-only by default, with the badge and pop-ups. The full panel is our own panel drawn on the page, opened with `P`, not Chrome's built-in side panel. Chrome's built-in side panel needs a modifier shortcut and can't easily be closed by the extension.

## Testing Decisions

- **One seam: the Practice Controller.** Tests feed it key presses, "the Video changed" events, panel commands and Clock/Player time, through in-memory fakes for Player, Store and Clock. They check only what can be observed from outside:
  - the fake Player's moment, Speed and paused state;
  - what the fake Store holds;
  - the view state (badge, pop-up, panel lists).

  Tests must never reach into the controller's internals. A good test reads like a practice session. For example: "turn on, play to 4.35s, press `[`, play to 6.0s, press `]` → the Active Loop runs 4.3–6.0, and when the Player reaches 6.0 it jumps back to 4.3."
- **Behaviours the tests must cover:**
  - keys do nothing while the tool is off;
  - the tool stays on across Video changes;
  - Pre-roll near 0:00;
  - refusing an invalid `]`;
  - edge-adjust limits;
  - one Active Loop;
  - moving past the end switches the Loop off;
  - Gap pausing, resuming on the Clock, and being cancelled by `Space`;
  - Speed limits, and the resets on Video change and switch-off;
  - Nudge limits at the start and end of the Video;
  - Markers ordered by time and mapped to `1`–`9`;
  - auto-names after a delete;
  - recognising the same Video across every supported address form, and that a Video with Markers in the Store reappears on revisit;
  - Library entry and removal;
  - export contents.
- **Test runner:** Vitest. There's no earlier test code to follow; this is a new repo, so these tests set the pattern.
- **Checked by hand, not tested automatically:** the Active Video finder on both sites, the Player adapter, the key listener's capture and blocking against the real sites, the storage adapter, the shadow-DOM UI, and the WXT setup. A short manual checklist per site goes in the repo: switch on, Marker, Loop with Gap, Speed, panel, scrolling to the next Reel, revisiting a Video.

## Out of Scope

- Downloading Videos, offline playback, or any local video library (ADR 0001).
- Pitch shifting, formant control, or any custom audio processing; Chrome's built-in pitch preservation is used as is.
- Count-in clicks and a speed trainer (Speed rising on each repeat).
- Stepping one frame at a time, waveforms, notation and tab entry.
- Importing an exported file. Export is JSON so that import can be added later.
- Syncing across devices, accounts, or any server.
- Browsers other than Chrome; publishing to the Chrome Web Store.
- Sites other than YouTube and Instagram, even though other sites using a plain `<video>` element might happen to work.
- Mobile.

## Further Notes

- **Instagram identity (check first):** Video recognition on Instagram assumes the address bar changes to the Video's code when a Reel opens from the Saved grid (pop-up window), on a profile, and while scrolling the Reels tab. Confirm this on the live site before building the Instagram finder.
- **Instagram element swaps:** Instagram renames page elements without notice and replaces the `<video>` element as you scroll. Keep the Active Video finder small and separate from the controller, so that a breaking change on the site touches only the finder.
- **YouTube ads** play in the same `<video>` element. Blocking Markers and Loops during an ad is a possible later improvement; for now, pop-ups make it obvious what happened.
- **Slow playback quality:** Chrome's pitch-preserving slowdown starts to sound "watery" below about 50% Speed. If that becomes a problem, it's the main reason to revisit ADR 0001.
- **Defaults chosen while writing this spec,** not discussed explicitly:
  - Speed resets to 100% on Video change and on switch-off;
  - moving past the end switches the Active Loop off;
  - a Video leaves the Library when it's emptied;
  - Shorts, embed and `/reels/` addresses count as the same Video.
- **Layout prototype:** a throwaway layout prototype (three variants: overlay, side panel, keyboard-only) exists locally and isn't committed yet. It settled the "keyboard-only + `P` panel" decision.
- **Vocabulary:** see `CONTEXT.md` (Video, Library, Marker, Loop, Active Loop, Gap, Pre-roll, Speed, Nudge).
