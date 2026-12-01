// Builds the Android app (npm run android:apk) or opens it in Android Studio (npm run android:open).
//   apk   build the site, copy it into android/ and build a debug APK
//   sync  build the site and copy it into android/ only
//   open  sync, then open the project in Android Studio
//   release  apk, then publish it as the GitHub release v<version> (the app updates itself from
//            there: src/lib/appUpdate.ts). Needs the GitHub CLI (gh), signed in once.
// Gradle needs a Java it supports and the Android SDK. Both come with Android Studio, so when
// JAVA_HOME / ANDROID_HOME aren't set, they're looked up in its usual install folders.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const android = join(root, 'android');
const win = process.platform === 'win32';
const mode = process.argv[2] ?? 'apk';

const signing = join(process.env.LOCALAPPDATA ?? process.env.HOME ?? '', 'unktilz-android', 'signing.properties');

const fail = (msg) => {
  console.error(`\n  ${msg}\n`);
  process.exit(1);
};

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', shell: win, ...opts });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const first = (paths) => paths.find((p) => p && existsSync(p));

function findJava() {
  if (process.env.JAVA_HOME && existsSync(process.env.JAVA_HOME)) return process.env.JAVA_HOME;
  const pf = process.env.ProgramFiles ?? 'C:\\Program Files';
  return first([
    join(pf, 'Android', 'Android Studio', 'jbr'),
    join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Android Studio', 'jbr'),
    // A portable JDK 21 for building without Android Studio (README → "Android app (APK)").
    join(process.env.LOCALAPPDATA ?? '', 'unktilz-android', 'jdk'),
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
    '/opt/android-studio/jbr',
  ]);
}

function findSdk() {
  const env = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (env && existsSync(env)) return env;
  return first([
    join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk'),
    join(process.env.HOME ?? '', 'Library', 'Android', 'sdk'),
    join(process.env.HOME ?? '', 'Android', 'Sdk'),
  ]);
}

run('npm', ['run', 'build'], { cwd: root });
run('npx', ['cap', 'sync', 'android'], { cwd: root });

if (mode === 'release' && !existsSync(signing)) {
  // An APK signed with another key can't install over the app: releases need the app's own key.
  fail(`No signing key (${signing}). See README → "Android app (APK)".`);
}
if (mode === 'release' && spawnSync('gh', ['auth', 'status'], { shell: win, stdio: 'ignore' }).status !== 0) {
  fail('The GitHub CLI (gh) is missing or not signed in. Install it (winget install GitHub.cli) and run "gh auth login".');
}

if (mode === 'sync') process.exit(0);
if (mode === 'open') {
  run('npx', ['cap', 'open', 'android'], { cwd: root });
  process.exit(0);
}

const java = findJava();
const sdk = findSdk();
if (!java || !sdk) {
  fail(
    `${!java ? 'Java' : 'The Android SDK'} wasn't found. Install Android Studio (developer.android.com/studio), ` +
      'open it once so it downloads the SDK, then run this again.',
  );
}
// Gradle reads the SDK's folder from local.properties (kept out of git: it's this computer's path).
writeFileSync(join(android, 'local.properties'), `sdk.dir=${sdk.replaceAll('\\', '\\\\').replaceAll(':', '\\:')}\n`);

// Spelled with .\ : cmd may not look for programs in the current folder.
run(win ? '.\\gradlew.bat' : './gradlew', ['assembleDebug'], {
  cwd: android,
  env: { ...process.env, JAVA_HOME: java, ANDROID_HOME: sdk },
});

const built = join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const outDir = join(root, 'release');
mkdirSync(outDir, { recursive: true });
const out = join(outDir, 'unktilz.apk');
copyFileSync(built, out);
if (mode !== 'release') {
  console.log(`\n  Done: ${out}\n  Copy it to your phone and open it there to install (allow "Install unknown apps").\n`);
  process.exit(0);
}

// The release: tag v<version>, the APK attached, the version's changelog entry as its text.
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const changelog = readFileSync(join(root, 'CHANGELOG.md'), 'utf8');
const entry = changelog.split(/^## /m).find((part) => part.startsWith(`[${version}]`)) ?? '';
const notes = join(outDir, 'release-notes.md');
writeFileSync(notes, entry.slice(entry.indexOf('\n') + 1).trim() || `unktilz ${version}`);
// Quoted by hand: with shell: true (Windows) the arguments are joined as they are.
run('gh', ['release', 'create', `v${version}`, `"${out}"`, '--repo', 'unknown-566/unktilz', '--title', `"unktilz ${version}"`, '--notes-file', `"${notes}"`], { cwd: root });
console.log(`\n  Released v${version}: installed apps offer it within 30 minutes (or Settings → Check for updates).\n`);
