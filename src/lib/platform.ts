import { Capacitor } from '@capacitor/core';

/**
 * Whether the site runs inside the Android app (the APK built with Capacitor) instead of a browser.
 * There's no local server there (start.bat), so tools that need one are left out, files are saved
 * by the app, and updates come as a new APK.
 */
export const isNative = Capacitor.isNativePlatform();

/** Whether the site runs in its own Windows window (unktilz.exe, desktop/Program.cs), which shows it with WebView2. */
export const isApp = typeof window !== 'undefined' && !!(window as { chrome?: { webview?: unknown } }).chrome?.webview;
