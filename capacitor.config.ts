import type { CapacitorConfig } from '@capacitor/cli';

/**
 * The Android app (APK): the built site (dist/) inside an Android WebView. `npm run android:apk`
 * builds it; see README → "Android (APK)".
 */
const config: CapacitorConfig = {
  appId: 'io.github.unknown566.unktilz',
  appName: 'unktilz',
  webDir: 'dist',
  // The app's page lives at https://localhost: a secure origin, so workers, IndexedDB and WASM behave
  // as on PC. (Capacitor's default, written out so it never changes under the saved data.)
  server: { androidScheme: 'https' },
};

export default config;
