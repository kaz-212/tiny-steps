import type { ActiveVideo, WatchVideo } from '../adapters/active-video';
import { createChromeStore } from '../adapters/chrome-store';
import { listenForKeys } from '../adapters/key-listener';
import { createChromePanelPositionStore } from '../adapters/panel-position-store';
import { markResume, takeResume } from '../adapters/resume-flag';
import { createPracticeController } from '../controller/practice-controller';
import { createOverlay, downloadFile, type OverlayLayout } from '../ui/overlay';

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

  function render() {
    overlay?.render(controller.view(), active?.element ?? null);
  }

  // The key listener goes in first, at document_start, so it sees keys before the site does.
  listenForKeys((press) => controller.keyPress(press), render);

  watchVideo((video) => {
    active = video;
    void controller.videoChanged(video);
    render();
  });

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
    setInterval(() => {
      controller.tick();
      render();
    }, TICK_MS);
  };
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
}
