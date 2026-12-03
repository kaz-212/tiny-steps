# Control Videos on the live page; don't download them

Tiny Steps is a Chrome extension that controls the video element already playing on Instagram and YouTube. It does not download Videos into a local library. Downloading Instagram Saved posts (via tools like gallery-dl or yt-dlp with session cookies) risks rate limits and account flags, and it breaks whenever the sites change. It would also mean building and maintaining a library app. Working in the page covers both sites with one piece of code and ships in an evening. We accept that a Video disappears if its creator deletes it, and that Chrome's built-in pitch-preserving slowdown sounds worse than a dedicated time-stretch engine below about 0.5x.

## Considered Options

- **Standalone app with a downloaded video library:** works offline, keeps Videos permanently, and could use better slowdown and pitch shifting. Rejected for the first version because of account risk and fragility. Revisit if pitch shifting or offline use becomes essential.
- **mpv (open-source player) with YouTube/Instagram links:** good fallback for awkward Videos, but has no saved named Markers or Loops.
