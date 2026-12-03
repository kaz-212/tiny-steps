import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  manifest: {
    name: 'Tiny Steps',
    description: 'Keyboard-first practice controls for transcribing music from YouTube and Instagram videos.',
    permissions: ['storage'],
  },
});
