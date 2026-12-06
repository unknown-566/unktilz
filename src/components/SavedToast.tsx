import { useEffect, useState } from 'react';
import { t } from '../lib/i18n-core';
import { FOLDER, onSaveNotice, shareFile, type SaveNotice } from '../lib/nativeSave';

/**
 * Android app only (mounted in App): the bubble at the bottom after a result is saved, with where
 * it went and a Share button, or why saving failed.
 */
export function SavedToast() {
  const [notice, setNotice] = useState<SaveNotice | null>(null);

  useEffect(() => {
    let timer = 0;
    const off = onSaveNotice((n) => {
      clearTimeout(timer);
      setNotice(n);
      timer = window.setTimeout(() => setNotice(null), 'error' in n ? 8000 : 6000);
    });
    return () => {
      clearTimeout(timer);
      off();
    };
  }, []);

  if (!notice) return null;
  if ('error' in notice) {
    return (
      <div key={notice.id} className="saved-toast is-error" role="alert">
        <span className="saved-toast-text">{t('Couldn’t save the file: {why}', { why: notice.error })}</span>
        <button type="button" className="saved-toast-btn" onClick={() => setNotice(null)}>
          {t('OK')}
        </button>
      </div>
    );
  }
  return (
    <div key={notice.id} className="saved-toast" role="status">
      <span className="saved-toast-text">
        {t('Saved to Documents/{folder}', { folder: FOLDER })}
        <small>{notice.name}</small>
      </span>
      <button type="button" className="saved-toast-btn" onClick={() => void shareFile(notice.uris)}>
        {t('Share')}
      </button>
    </div>
  );
}
