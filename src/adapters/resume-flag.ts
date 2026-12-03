const KEY = 'tiny-steps-resume';
/** Long enough for the next page to start loading; short enough that a later reload isn't mistaken for it. */
const RESUME_WINDOW_MS = 15_000;

/**
 * A one-shot note, kept for this tab only, that the tool was on, with the panel open, when the
 * musician opened a Video from the Library, so the page that loads next can restore both. A reload on its own leaves
 * no note, so it still switches the tool off.
 */
export function markResume(now = Date.now()) {
  try {
    sessionStorage.setItem(KEY, String(now));
  } catch {
    // Storage blocked: the tool just starts off on the next page, as it did before.
  }
}

/** True if a recent note was left; the note is used up either way. */
export function takeResume(now = Date.now()): boolean {
  try {
    const marked = Number(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    return marked > 0 && now - marked <= RESUME_WINDOW_MS;
  } catch {
    return false;
  }
}
