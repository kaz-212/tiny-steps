import { watchInstagramVideo } from '../adapters/instagram-finder';
import { runTool } from '../content/run-tool';
import { INSTAGRAM_LAYOUT } from '../ui/overlay';

export default defineContentScript({
  matches: ['*://*.instagram.com/*'],
  runAt: 'document_start',
  main: () => runTool(watchInstagramVideo, INSTAGRAM_LAYOUT),
});
