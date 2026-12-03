import type { KeyPress, KeyResult } from '../controller/practice-controller';

/**
 * Listens for key presses before the page does, and keeps any key the controller handled from
 * reaching the site. Ignores keys typed into text fields and keys held with Ctrl/Cmd/Alt.
 */
export function listenForKeys(
  handle: (press: KeyPress) => KeyResult,
  onHandled: () => void,
): () => void {
  // Sites also act on keyup (YouTube toggles play/pause on Space's keyup), so a key the tool
  // handled on the way down must be kept from the site on the way up too.
  const handledCodes = new Set<string>();

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (isTypingTarget(event)) return;

    const { handled } = handle({ key: keyOf(event), shift: event.shiftKey, repeat: event.repeat });
    if (!handled) return;

    handledCodes.add(event.code);
    event.preventDefault();
    event.stopImmediatePropagation();
    onHandled();
  }

  function onKeyUp(event: KeyboardEvent) {
    if (!handledCodes.delete(event.code)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }

  window.addEventListener('keydown', onKeyDown, { capture: true });
  window.addEventListener('keyup', onKeyUp, { capture: true });
  return () => {
    window.removeEventListener('keydown', onKeyDown, { capture: true });
    window.removeEventListener('keyup', onKeyUp, { capture: true });
  };
}

function isTypingTarget(event: KeyboardEvent): boolean {
  // composedPath()[0] sees through shadow DOM, where `event.target` is retargeted to the host.
  const path = event.composedPath();
  // Keys pressed in our own panel (typing a name, or Space/Enter on a focused button) belong to it.
  if (path.some((node) => node instanceof Element && node.localName === 'tiny-steps-overlay')) return true;
  const target = path[0];
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches('input, textarea, select');
}

/** Backtick is a dead key on some layouts (event.key === 'Dead'), so go by the physical key. */
function keyOf(event: KeyboardEvent): string {
  return event.code === 'Backquote' && !event.shiftKey ? '`' : event.key;
}
