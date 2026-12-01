import { Capacitor } from '@capacitor/core';

/**
 * Whether the site runs inside the Android app (the APK built with Capacitor) instead of a browser.
 * There's no local server there (start.bat), so tools that need one are left out, files are saved
 * by the app, and updates come as a new APK.
 */
export const isNative = Capacitor.isNativePlatform();
