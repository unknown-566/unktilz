import { useState } from 'react';
import { downloadAndInstall, installDownloaded, isNewer, useAppRelease, type AppRelease } from '../lib/appUpdate';
import { APP_VERSION, dismissedVersion, dismissUpdate } from '../lib/updates';
import { fmtNum, t } from '../lib/i18n-core';

type Step = { s: 'idle' } | { s: 'loading'; p: number } | { s: 'permission' } | { s: 'installing' } | { s: 'error'; why: string };

/** Update | allow-then-install | install again, with the download's progress. Used by the card and Settings. */
export function AppUpdateButton({ rel }: { rel: AppRelease }) {
  const [step, setStep] = useState<Step>({ s: 'idle' });
  const run = async () => {
    try {
      const done = step.s === 'permission' || step.s === 'installing' ? await installDownloaded() : await downloadAndInstall(rel, (p) => setStep({ s: 'loading', p }));
      setStep({ s: done });
    } catch (e) {
      setStep({ s: 'error', why: e instanceof Error ? e.message : String(e) });
    }
  };

  if (step.s === 'loading') {
    return (
      <div className="app-update-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(step.p * 100)}>
        <div className="app-update-bar" style={{ width: `${step.p * 100}%` }} />
        <span className="mono">{t('downloading… {pct} %', { pct: fmtNum(Math.round(step.p * 100)) })}</span>
      </div>
    );
  }
  return (
    <>
      {step.s === 'permission' && <p className="update-notice-text">{t('Allow unktilz to install apps in the settings that opened, come back and tap Install.')}</p>}
      {step.s === 'installing' && <p className="update-notice-text">{t('Confirm the installation. Your saved things stay.')}</p>}
      {step.s === 'error' && <p className="update-notice-text app-update-error">{t('The update failed: {why}', { why: step.why })}</p>}
      <button type="button" className="btn btn-primary" onClick={() => void run()}>
        {step.s === 'permission' || step.s === 'installing' ? t('Install') : step.s === 'error' ? t('Try again') : t('Update')}
      </button>
    </>
  );
}

/** Android app only (in NativeHost): a card when GitHub has a newer release of the app. */
export function AppUpdateNotice() {
  const rel = useAppRelease();
  const [closed, setClosed] = useState(dismissedVersion);
  if (!rel || !isNewer(rel) || closed === rel.version) return null;

  const later = () => {
    dismissUpdate(rel.version);
    setClosed(rel.version);
  };
  return (
    <aside className="update-notice app-update-notice" role="status" aria-live="polite">
      <p className="update-notice-title">
        <span className="update-dot" aria-hidden="true" />
        {t('Version {v} is out.', { v: rel.version })} <span className="muted mono">{t('(you have {v})', { v: APP_VERSION })}</span>
      </p>
      <p className="update-notice-text">{t('The update downloads ({size}) and installs over this one.', { size: `${fmtNum(Math.round(rel.size / 1024 / 1024))} MB` })}</p>
      <div className="update-notice-actions">
        <AppUpdateButton rel={rel} />
        <button type="button" className="btn" onClick={later}>
          {t('update|Later')}
        </button>
      </div>
    </aside>
  );
}
