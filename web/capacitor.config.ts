import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.promillepilot.app',
  appName: 'Promille-Pilot',
  // Output of the native channel only (see build.mjs).
  webDir: 'dist-native',
  backgroundColor: '#071D49',
};

export default config;
