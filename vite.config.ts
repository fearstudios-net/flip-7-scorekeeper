import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    // iPhones back to iOS 15.4 and Android phones from the same time.
    target: ['safari15.4', 'chrome100', 'firefox100'],
    cssTarget: ['safari15.4', 'chrome100', 'firefox100'],
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
});
