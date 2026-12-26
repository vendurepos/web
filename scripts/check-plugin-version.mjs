// Marketing backlog item 112: check the site's plugin version against npm's latest release.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const PACKAGE = '@vendurepos/plugin';

// Deliberate pins: each excuses the site for being behind exactly one release on npm, through `until` (UTC, inclusive).
// After that date, or once npm has anything newer, the check fails again.
export const PINS = [
  { npm: '0.19.0', reason: 'site copy for 0.16.0 to 0.19.0 not written yet', until: '2027-01-09' },
];

export function checkPluginVersion({ site, latest, pins, today }) {
  for (const [name, version] of Object.entries({ site, latest })) {
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
      return { ok: false, message: `Invalid ${name} version ${JSON.stringify(version)}` };
    }
  }

  const siteParts = site.split('.').map(BigInt);
  const latestParts = latest.split('.').map(BigInt);
  const index = siteParts.findIndex((part, i) => part !== latestParts[i]);
  if (index === -1) {
    return { ok: true, message: `The site matches npm's latest ${PACKAGE} version ${latest}.` };
  }
  if (siteParts[index] > latestParts[index]) {
    return { ok: true, message: `The site (${site}) is ahead of npm's latest ${PACKAGE} version ${latest}.` };
  }

  const pin = pins?.find((entry) => entry.npm === latest);
  if (!pin) {
    return {
      ok: false,
      message: `npm's latest ${PACKAGE} version ${latest} is newer than the site's ${site}. ` +
        'Update PLUGIN_VERSION in lib/site.ts and the docs that repeat it, or add a dated entry to PINS in scripts/check-plugin-version.mjs.',
    };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(pin.until) && today <= pin.until) {
    return { ok: true, message: `Pin for ${PACKAGE} ${latest} applies through ${pin.until} because ${pin.reason}.` };
  }
  return { ok: false, message: `The pin for ${PACKAGE} ${latest} expired on ${pin.until} (${pin.reason}).` };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const site = readFileSync('lib/site.ts', 'utf8').match(/export const PLUGIN_VERSION = '(\d+\.\d+\.\d+)';/)?.[1];
  const latest = execFileSync('npm', ['view', PACKAGE, 'version'], { encoding: 'utf8', timeout: 60_000 }).trim();
  const today = new Date().toISOString().slice(0, 10);
  const { ok, message } = checkPluginVersion({ site, latest, pins: PINS, today });
  if (ok) {
    console.log(message);
  } else {
    console.log(`::error::${message}`);
    process.exitCode = 1;
  }
}
