// Builds the Android app with the Android SDK's own tools (no Gradle, no downloads). Needs Java 17+ and the SDK
// (build-tools and one platform). Run from the project folder:
//   node android/build.mjs            signed with android/signing/release.jks → android/out/mezaneyti.apk
//   node android/build.mjs --new-key  the same, creating that key first (only once ever)
//   node android/build.mjs --test     debuggable, throwaway key → android/out/mezaneyti-test.apk
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const test = process.argv.includes('--test');
const win = process.platform === 'win32';
const sdk = process.env.ANDROID_HOME || (win ? join(process.env.LOCALAPPDATA, 'Android/Sdk') : join(process.env.HOME, 'Android/Sdk'));
const newest = d => join(sdk, d, readdirSync(join(sdk, d)).filter(x => /\d+(\.\d+)*$/.test(x) && !/ext|rc/.test(x)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop());
const tools = newest('build-tools'), platform = join(newest('platforms'), 'android.jar');
const jdk = n => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', n) : n);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] });
const tool = n => join(tools, win ? `${n}.exe` : n);

const main = resolve('android/app/src/main'), out = resolve('android/out'), tmp = join(out, 'tmp');
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const code = String(execFileSync('git', ['rev-list', '--count', 'HEAD'])).trim(); // must grow with every release

let key = resolve('android/signing/release.jks'), pass = resolve('android/signing/password.txt');
if (test) { mkdirSync(out, { recursive: true }); key = join(out, 'test.jks'); pass = join(out, 'test-password.txt'); }
if (!existsSync(key)) {
  if (!test && !process.argv.includes('--new-key')) throw new Error('No signing key. Restore android/signing from your copy: phones refuse updates signed with another key.');
  mkdirSync(join(key, '..'), { recursive: true });
  writeFileSync(pass, randomBytes(24).toString('hex'), { mode: 0o600 });
  run(jdk('keytool'), ['-genkeypair', '-keystore', key, '-storepass:file', pass, '-keypass:file', pass, '-alias', 'mezaneyti', '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10950', '-dname', 'CN=Mezaneyti']);
}

rmSync(tmp, { recursive: true, force: true });
for (const d of ['gen', 'classes', 'add']) mkdirSync(join(tmp, d), { recursive: true });
cpSync('dist', join(tmp, 'add/assets/web'), { recursive: true });

run(tool('aapt2'), ['compile', '--dir', join(main, 'res'), '-o', join(tmp, 'res.zip')]);
run(tool('aapt2'), ['link', join(tmp, 'res.zip'), '-I', platform, '--manifest', join(main, 'AndroidManifest.xml'), '--java', join(tmp, 'gen'),
  '--min-sdk-version', '26', '--target-sdk-version', '34', '--version-code', code, '--version-name', version, ...(test ? ['--debug-mode'] : []), '-o', join(tmp, 'base.apk')]);

const files = (d, ext) => readdirSync(d, { recursive: true }).filter(f => f.endsWith(ext)).map(f => join(d, f));
run(jdk('javac'), ['-nowarn', '-Xlint:-options', '-source', '8', '-target', '8', '-encoding', 'UTF-8', '-bootclasspath', platform, '-classpath', join(tools, 'core-lambda-stubs.jar'),
  '-d', join(tmp, 'classes'), ...files(join(main, 'java'), '.java'), ...files(join(tmp, 'gen'), '.java')]);
run(jdk('java'), ['-cp', join(tools, 'lib/d8.jar'), 'com.android.tools.r8.D8', '--release', '--min-api', '26', '--lib', platform, '--output', join(tmp, 'add'), ...files(join(tmp, 'classes'), '.class')]);
// Added with jar, not aapt2: on Windows aapt2 writes asset paths with backslashes, which Android can't open.
run(jdk('jar'), ['uf', join(tmp, 'base.apk'), '-C', join(tmp, 'add'), 'assets', '-C', join(tmp, 'add'), 'classes.dex']);
const inside = String(execFileSync(jdk('jar'), ['tf', join(tmp, 'base.apk')]));
for (const f of files('dist', '')) {
  if (statSync(f).isFile() && !inside.includes(`assets/web/${relative('dist', f).replaceAll('\\', '/')}`)) throw new Error(`Missing from the APK: ${f}`);
}

const apk = join(out, test ? 'mezaneyti-test.apk' : 'mezaneyti.apk');
run(tool('zipalign'), ['-f', '-p', '4', join(tmp, 'base.apk'), join(tmp, 'aligned.apk')]);
run(jdk('java'), ['-jar', join(tools, 'lib/apksigner.jar'), 'sign', '--ks', key, '--ks-pass', `file:${pass}`, '--out', apk, join(tmp, 'aligned.apk')]);
rmSync(tmp, { recursive: true, force: true });
console.log(`${apk}  ${(statSync(apk).size / 1048576).toFixed(1)} MB  version ${version} (${code})`);
