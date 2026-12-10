// Puts the FHEM bundle on the website: the files of `nx run app:build:fhem` (apps/app/.output-fhem/public) go to
// <site>/fhem/www/fhemnative/, the relay module and its crypto (fhem/FHEM/*.pm) to <site>/fhem/FHEM/, and <site>/fhem/controls_fhemnative.txt lists them the way FHEM's own update file does
// (https://fhem.de/fhemupdate/controls_fhem.txt): `UPD <date> <bytes> ./<path>`, paths relative to the controls file,
// which FHEM mirrors into its installation (www/fhemnative/ is served at /fhem/fhemnative/). So
//   update all https://fhemnative.de/fhem/controls_fhemnative.txt
// installs and updates FhemNative. FHEM fetches a file when its date is newer than the installed one; every file
// carries the date of the commit, so a release replaces the whole bundle.
//   node tools/fhem-bundle.mjs apps/website/dist
// shortcut: files a release no longer has stay in FHEM's www/fhemnative/ (old hashed assets, unused); a DEL line per
// removed file would clean them up if that ever matters.
import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const site = process.argv[2];
if (!site || !existsSync(site)) throw new Error('usage: node tools/fhem-bundle.mjs <built website dir>');
const bundle = 'apps/app/.output-fhem/public';
if (!existsSync(join(bundle, 'index.html'))) throw new Error(`no FHEM bundle in ${bundle}: run pnpm nx run app:build:fhem first`);

const target = join(site, 'fhem/www/fhemnative');
rmSync(join(site, 'fhem'), { recursive: true, force: true });
mkdirSync(target, { recursive: true });
cpSync(bundle, target, { recursive: true });
mkdirSync(join(site, 'fhem/FHEM'));
for (const name of readdirSync('fhem/FHEM').filter((n) => n.endsWith('.pm'))) cpSync(join('fhem/FHEM', name), join(site, 'fhem/FHEM', name));

// the commit's date in FHEM's format, 2026-12-09_17:45:11 (UTC)
const committed = new Date(Number(execSync('git log -1 --format=%ct').toString().trim()) * 1000);
const date = committed.toISOString().slice(0, 19).replace('T', '_');

const files = [];
(function walk(dir) {
	for (const name of readdirSync(dir).sort()) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) walk(path);
		else files.push(path);
	}
})(join(site, 'fhem'));
const lines = files.map((path) => `UPD ${date} ${statSync(path).size} ./${relative(join(site, 'fhem'), path)}`);
writeFileSync(join(site, 'fhem/controls_fhemnative.txt'), `${lines.join('\n')}\n`);

// FHEM's update also reads CHANGED next to the controls file, from every update source, and prints its lines up to the
// first empty one as what's new: the release notes of this version
const { version } = JSON.parse(readFileSync('apps/app/package.json', 'utf8'));
const notes = readFileSync(`apps/app/release-notes/${version}.de.md`, 'utf8').split('\n').filter((l) => l.startsWith('- '));
writeFileSync(join(site, 'fhem/CHANGED'), `# FhemNative, https://fhemnative.de\nFhemNative ${version} (${date.slice(0, 10)})\n${notes.join('\n')}\n\n`);
console.log(`FHEM bundle: ${files.length} files, controls_fhemnative.txt dated ${date}`);
