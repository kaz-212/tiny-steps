/** The tag of the element the tool's on-page UI is drawn inside. */
export const OVERLAY_TAG = 'tiny-steps-overlay';

/** True if the event came from the tool's own on-page UI (the panel, the badge), which sits in a shadow DOM. */
export function isFromOverlay(event: Event): boolean {
  // composedPath() sees through shadow DOM, where `event.target` is retargeted to the host.
  return event.composedPath().some((node) => node instanceof Element && node.localName === OVERLAY_TAG);
}

/** True if a key was typed into the tool's own UI or a text field on the page, where it belongs to that field. */
export function isTypingTarget(event: Event): boolean {
  // Keys pressed in our own panel (typing a name, or Space/Enter on a focused button) belong to it.
  if (isFromOverlay(event)) return true;
  const target = event.composedPath()[0];
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.matches('input, textarea, select');
}
