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
- [ ] Press `m`. YouTube still mutes (the tool doesn't use `m` yet, so it is left for the site).
- [ ] Press `` ` `` again. The badge disappears and YouTube's own keys work again.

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
