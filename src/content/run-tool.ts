import type { ActiveVideo, WatchVideo } from '../adapters/active-video';
import { createChromeStore } from '../adapters/chrome-store';
import { createFullscreen } from '../adapters/fullscreen';
import { listenForKeys } from '../adapters/key-listener';
import { createChromePanelPositionStore } from '../adapters/panel-position-store';
import { markResume, takeResume } from '../adapters/resume-flag';
import { createPracticeController, type ViewState } from '../controller/practice-controller';
import { createOverlay, downloadFile, FULLSCREEN_PANEL_ROOM, type OverlayLayout } from '../ui/overlay';

// Often enough that a Loop turns back close to its end, even at full Speed.
const TICK_MS = 25;

/** Wires the tool up on a site's page: its Active Video finder, the keys, the controller and the on-page UI. */
export function runTool(watchVideo: WatchVideo, layout: OverlayLayout) {
  const controller = createPracticeController({
    store: createChromeStore(),
    clock: { now: () => Date.now() },
    // Opening a Video from the Library reloads the page; carry the tool and the panel across that one load.
    resumeFromLibrary: takeResume(),
  });
  let active: ActiveVideo | null = null;
  let overlay: ReturnType<typeof createOverlay> | null = null;

  // The browser leaving full-screen (Esc), or refusing it, is reported to the controller so its flag matches.
  const fullscreen = createFullscreen(FULLSCREEN_PANEL_ROOM, () => {
    controller.fullscreenEnded();
    render();
  });

  function syncFullscreen(view: ViewState) {
    fullscreen.sync({ want: view.fullscreen, video: active?.element ?? null, panelOpen: view.panel !== null });
  }

  function render() {
    const view = controller.view();
    syncFullscreen(view);
    overlay?.render(view, active?.element ?? null);
  }

  // While the tool is off nothing runs but the key listener: the tick and the Active Video finder
  // start on switch-on and stop on switch-off, so the tool stays out of the site's way.
  let ticking: ReturnType<typeof setInterval> | null = null;
  let stopWatching: (() => void) | null = null;

  /** Brings the tick and the finder in line with the tool being on or off. Cheap to call often. */
  function syncRunning() {
    const on = controller.view().on;
    if (on && !ticking) {
      ticking = setInterval(() => {
        controller.tick();
        render();
      }, TICK_MS);
      // The finder reports the current Video straight away, so the badge and `Space` work at once.
      stopWatching = watchVideo((video) => {
        active = video;
        void controller.videoChanged(video);
        render();
      });
    } else if (!on && ticking) {
      clearInterval(ticking);
      ticking = null;
      stopWatching?.();
      stopWatching = null;
      // The controller forgets the Video on switch-off; so does the page's view of it.
      active = null;
    }
  }

  // The key listener goes in first, at document_start, so it sees keys before the site does.
  listenForKeys((press) => {
    const result = controller.keyPress(press);
    syncRunning();
    // Browsers only allow full-screen during a user action, so it is asked for while handling the key.
    syncFullscreen(controller.view());
    return result;
  }, render);

  // On from the start when resuming after opening a Video from the Library.
  syncRunning();

  // `document.documentElement` exists at document_start, but wait for the body so the overlay
  // isn't wiped when the page finishes building.
  const start = () => {
    overlay = createOverlay(
      (command) => {
        controller.panelCommand(command);
        render();
      },
      (moment) => {
        controller.scrubTo(moment);
        render();
      },
      () => {
        controller.toggleLegend();
        render();
      },
      () => void controller.exportLibrary(downloadFile).then(render),
      markResume,
      layout,
      createChromePanelPositionStore(layout.site),
    );
    render();
  };
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
}
