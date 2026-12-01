import { useState } from 'react';
import { checkAppUpdate, isNewer, type AppRelease } from '../lib/appUpdate';
import { APP_VERSION } from '../lib/updates';
import { t } from '../lib/i18n-core';
import { AppUpdateButton } from './AppUpdateNotice';

type Check = { state: 'idle' | 'checking' | 'error' } | { state: 'done'; rel: AppRelease | null };

/** Settings in the Android app: "Check for updates", and Update right there when there's one. */
export default function AppUpdateCheck() {
  const [check, setCheck] = useState<Check>({ state: 'idle' });
  const run = async () => {
    setCheck({ state: 'checking' });
    try {
      setCheck({ state: 'done', rel: await checkAppUpdate() });
    } catch {
      setCheck({ state: 'error' });
    }
  };
  const newer = check.state === 'done' && isNewer(check.rel) ? check.rel : null;

  return (
    <>
      <div className="opt-row">
        <h2 className="panel-title">{t('// updates')}</h2>
        <button type="button" className="btn btn-primary" onClick={() => void run()} disabled={check.state === 'checking'}>
          {check.state === 'checking' ? t('Checking…') : t('Check for updates')}
        </button>
      </div>
      {check.state === 'idle' && <p className="note">{t('The app checks for a new version by itself when it opens. Needs the internet.')}</p>}
      {check.state === 'error' && (
        <p className="error-text" role="alert">
          {t('Couldn’t reach GitHub. Check your internet connection and try again.')}
        </p>
      )}
      {check.state === 'done' && !newer && (
        <p className="note" role="status" style={{ color: 'var(--fg)' }}>
          {t('You’re up to date ({v} is the newest).', { v: APP_VERSION })}
        </p>
      )}
      {newer && (
        <div role="status" className="update-box app-update-box">
          <p>
            <b>{t('Version {v} is out.', { v: newer.version })}</b>
          </p>
          <div className="update-notice-actions">
            <AppUpdateButton rel={newer} />
          </div>
        </div>
      )}
    </>
  );
}
