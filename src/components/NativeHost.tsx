import { useEffect } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { SavedToast } from './SavedToast';
import { AppUpdateNotice } from './AppUpdateNotice';
import { closeTopOverlay } from '../lib/overlays';

/**
 * What only the Android app needs, mounted once in App (and loaded only there): the phone's Back
 * button closes what's open on top (search, the queue, the preview sheet…), else goes back a page
 * (on the first page it closes the app), the "saved" bubble, and the card
 * that offers a newer version of the app.
 */
export default function NativeHost() {
  useEffect(() => {
    const sub = NativeApp.addListener('backButton', ({ canGoBack }) => {
      if (closeTopOverlay()) return;
      if (canGoBack) window.history.back();
      else void NativeApp.exitApp();
    });
    return () => void sub.then((s) => s.remove());
  }, []);

  return (
    <>
      <SavedToast />
      <AppUpdateNotice />
    </>
  );
}
