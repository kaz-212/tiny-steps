# Tiny Steps

A Chrome extension for transcribing music from online videos: slow a Video down, loop a phrase, and jump back to chosen moments, all from the keyboard. See `docs/specs/practice-controls.md` for the spec and `CONTEXT.md` for the vocabulary.

## Development

```sh
npm install
npm run dev       # WXT dev build in a fresh Chrome profile
npm run build     # production build in .output/chrome-mv3, load unpacked in chrome://extensions
npm run compile   # typecheck
npm test          # Vitest
```

Checks that need the real sites are in `docs/manual-checklist.md`.
