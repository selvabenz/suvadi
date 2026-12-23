// Build the Android app (see android/README.md):
//   node tools/android.mjs web      the web part  -> dist-android/
//   node tools/android.mjs sync     web + copy it into android/
//   node tools/android.mjs apk      sync + a debug APK to try on a phone
//   node tools/android.mjs bundle   sync + the signed release bundle (.aab) for Google Play
// JAVA_HOME (JDK 21) and ANDROID_HOME are used when set; otherwise the usual
// places are tried (~/.jdks/jdk-21*, the Android Studio SDK folder).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const win = process.platform === 'win32';
const step = process.argv[2];
const STEPS = ['web', 'sync', 'apk', 'bundle'];
if (!STEPS.includes(step)) {
  console.error(`usage: node tools/android.mjs ${STEPS.join('|')}`);
  process.exit(2);
}

const env = {
  ...process.env,
  APP_TARGET: 'android',
  // Explain: the BT Servant worker (worker/). Public URL, not a secret.
  VITE_AI_ENDPOINT: process.env.VITE_AI_ENDPOINT ?? 'https://suvadi-explain.suvadi.workers.dev/',
  // the website, for the TV links made inside the app
  VITE_PUBLIC_URL: process.env.VITE_PUBLIC_URL ?? pkg.homepage,
};

function findJdk() {
  const dir = join(homedir(), '.jdks');
  if (!existsSync(dir)) return undefined;
  const found = readdirSync(dir).filter((n) => /^(jdk|temurin|corretto|openjdk|ms)-?21/.test(n)).sort().pop();
  return found && join(dir, found);
}
function findSdk() {
  const places = [
    process.env.ANDROID_SDK_ROOT,
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Android', 'Sdk'),
    join(homedir(), 'Library', 'Android', 'sdk'),
    join(homedir(), 'Android', 'Sdk'),
  ];
  return places.find((p) => p && existsSync(p));
}

function run(command, cwd = root) {
  console.log(`\n> ${command}`);
  // through a shell: npx and gradlew are .cmd / .bat files on Windows
  const r = spawnSync(command, { cwd, env, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

run('npx vite build');
if (step === 'web') process.exit(0);

run('npx cap sync android');
if (step === 'sync') process.exit(0);

env.JAVA_HOME ??= findJdk();
env.ANDROID_HOME ??= findSdk();
if (!env.JAVA_HOME || !env.ANDROID_HOME) {
  console.error(`\nNeeds JDK 21 and the Android SDK: set JAVA_HOME and ANDROID_HOME (found: JAVA_HOME=${env.JAVA_HOME ?? 'none'}, ANDROID_HOME=${env.ANDROID_HOME ?? 'none'}).`);
  process.exit(1);
}
const android = join(root, 'android');
// the full path, quoted: a shell does not look for a command in the folder it runs in
const gradlew = `"${join(android, win ? 'gradlew.bat' : 'gradlew')}"`;
if (step === 'apk') {
  run(`${gradlew} assembleDebug`, android);
  console.log(`\nDebug APK: ${join(android, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')}`);
} else {
  run(`${gradlew} bundleRelease`, android);
  console.log(`\nRelease bundle: ${join(android, 'app', 'build', 'outputs', 'bundle', 'release', 'app-release.aab')}`);
}
