import { createChromeStore } from '../adapters/chrome-store';
import { listenForKeys } from '../adapters/key-listener';
import { markResume, takeResume } from '../adapters/resume-flag';
import { watchYouTubeVideo, type ActiveVideo } from '../adapters/youtube-finder';
import { createPracticeController } from '../controller/practice-controller';
import { createOverlay, downloadFile } from '../ui/overlay';

// Often enough that a Loop turns back close to its end, even at full Speed.
const TICK_MS = 25;

export default defineContentScript({
  matches: ['*://*.youtube.com/*'],
  runAt: 'document_start',
  main() {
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

    // The key listener goes in first, at document_start, so it sees keys before YouTube does.
    listenForKeys((press) => controller.keyPress(press), render);

    watchYouTubeVideo((video) => {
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
        () => void controller.exportLibrary(downloadFile).then(render),
        markResume,
      );
      setInterval(() => {
        controller.tick();
        render();
      }, TICK_MS);
    };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  },
});
