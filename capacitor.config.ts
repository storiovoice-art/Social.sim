import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'de.taschenwelt.socialsim',
  appName: 'social sim',
  webDir: 'dist',
  backgroundColor: '#10131a',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
