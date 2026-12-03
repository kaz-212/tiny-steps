import type { KeyPress, KeyResult } from '../controller/practice-controller';

/**
 * Listens for key presses before the page does, and keeps any key the controller handled from
 * reaching the site. Ignores keys typed into text fields and keys held with Ctrl/Cmd/Alt.
 */
export function listenForKeys(
  handle: (press: KeyPress) => KeyResult,
  onHandled: () => void,
): () => void {
  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (isTypingTarget(event)) return;

    const { handled } = handle({ key: keyOf(event), shift: event.shiftKey, repeat: event.repeat });
    if (!handled) return;

    event.preventDefault();
    event.stopImmediatePropagation();
    onHandled();
  }

  window.addEventListener('keydown', onKeyDown, { capture: true });
  return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
}

function isTypingTarget(event: KeyboardEvent): boolean {
  // composedPath()[0] sees through shadow DOM, where `event.target` is retargeted to the host.
  const target = event.composedPath()[0];
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches('input, textarea, select');
}

/** Backtick is a dead key on some layouts (event.key === 'Dead'), so go by the physical key. */
function keyOf(event: KeyboardEvent): string {
  return event.code === 'Backquote' && !event.shiftKey ? '`' : event.key;
}
