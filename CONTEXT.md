# Tiny Steps

A practice tool for transcribing music from online videos: it slows a video down, loops it, and returns to chosen moments so a musician can hear a phrase as many times as needed.

## Language

**Video**:
One playable piece of online media being studied, such as a single Instagram Reel or a single YouTube video.
_Avoid_: Clip, reel, post, track

**Library**:
The list of every Video the musician has added a Marker or Loop to, with those Markers and Loops. It holds links back to the Videos, not copies of them. A Video leaves it when its last Marker and Loop are deleted, or when the musician removes it.
_Avoid_: Bank, repository, collection, saved (that is Instagram's own "Saved" list)

**Marker**:
A named single moment in a Video that the musician can jump back to instantly.
_Avoid_: Point, bookmark, cue, timestamp

**Loop**:
A named section of a Video, from a start moment to an end moment, that repeats until stopped.
_Avoid_: Region, segment, A-B, range

**Active Loop**:
The one Loop currently repeating; a Video has at most one at a time.
_Avoid_: Current loop, selected loop

**Gap**:
A silent pause inserted each time the Active Loop finishes, before it repeats, so the musician can play the phrase back.
_Avoid_: Delay, rest, wait

**Pre-roll**:
A small fixed amount by which a new Loop's start is moved earlier than the moment it was marked, to make up for reaction time.
_Avoid_: Lead-in, offset, count-in (count-in means audible clicks)

**Speed**:
The playback rate of a Video relative to normal (1.0x), with the pitch kept unchanged.
_Avoid_: Tempo (reserved for the music's own BPM), rate

**Nudge**:
A small, fixed-size jump backward or forward from the current moment.
_Avoid_: Skip, seek, scrub

**Practice Bar**:
The tool's own bar along the bottom of a Video, showing the playhead, Markers and Loops. Clicking or dragging on it (scrubbing) moves to that moment.
_Avoid_: Progress bar, seek bar, timeline (those are the site's own)

**Legend**:
The card listing every key the tool responds to, shown and hidden with `?`.
_Avoid_: Help, cheat sheet, shortcuts
