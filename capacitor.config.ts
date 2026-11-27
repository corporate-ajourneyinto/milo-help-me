import type { CapacitorConfig } from '@capacitor/cli';

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: 'milohelpme.apk',
  appName: 'Milo Help.me',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#F8F7F4',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    backgroundColor: '#F8F7F4',
    contentInset: 'automatic',
    limitsNavigationsToAppBoundDomains: false,
  },
  server: serverUrl
    ? {
        url: serverUrl,
        cleartext: false,
      }
    : {
        androidScheme: 'https',
        cleartext: false,
      },
};

export default config;
