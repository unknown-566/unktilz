import { isApp } from '../lib/platform';
import { t, tn } from '../lib/i18n';

/** How to get the new version: the app is updated by Variadex, a copy of the site by update.bat. */
export function UpdateHow() {
  if (isApp) return <>{t('To update, close unktilz and update it in Variadex. Your saved things stay.')}</>;
  return <>{tn('To update, close the site’s window and open {file} in the unktilz folder. Your saved things stay.', { file: <span className="mono">{'update.bat' /* i18n-ignore */}</span> })}</>;
}
