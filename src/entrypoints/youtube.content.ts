import { watchYouTubeVideo } from '../adapters/youtube-finder';
import { runTool } from '../content/run-tool';
import { YOUTUBE_LAYOUT } from '../ui/overlay';

export default defineContentScript({
  matches: ['*://*.youtube.com/*'],
  runAt: 'document_start',
  main: () => runTool(watchYouTubeVideo, YOUTUBE_LAYOUT),
});
