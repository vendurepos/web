import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkPluginVersion, PINS } from '../scripts/check-plugin-version.mjs';

const versions = { site: '0.15.0', latest: '0.19.0', pins: [], today: '2027-01-08' };
const pin = { npm: '0.19.0', reason: 'docs in progress', until: '2027-01-09' };

test('equal versions pass', () => {
  assert.equal(checkPluginVersion({ ...versions, latest: versions.site }).ok, true);
});

test('a newer npm release without a pin fails with instructions', () => {
  const result = checkPluginVersion(versions);
  assert.equal(result.ok, false);
  assert.match(result.message, /@vendurepos\/plugin/);
  assert.ok(result.message.includes(versions.site));
  assert.ok(result.message.includes(versions.latest));
  assert.match(result.message, /Update PLUGIN_VERSION in lib\/site\.ts/);
  assert.match(result.message, /PINS in scripts\/check-plugin-version\.mjs/);
});

test('npm 0.10.0 is newer than site 0.9.0', () => {
  const result = checkPluginVersion({ ...versions, site: '0.9.0', latest: '0.10.0' });
  assert.equal(result.ok, false);
  assert.match(result.message, /Update PLUGIN_VERSION/);
});

test('site 0.10.0 is ahead of npm 0.9.0', () => {
  const result = checkPluginVersion({ ...versions, site: '0.10.0', latest: '0.9.0' });
  assert.equal(result.ok, true);
  assert.match(result.message, /ahead of npm's latest/);
});

test('a pin applies before and on its until date', () => {
  for (const today of ['2027-01-08', '2027-01-09']) {
    const result = checkPluginVersion({ ...versions, pins: [pin], today });
    assert.equal(result.ok, true);
    assert.ok(result.message.includes(pin.reason));
    assert.ok(result.message.includes(pin.until));
  }
});

test('a pin expires the day after its until date', () => {
  const result = checkPluginVersion({ ...versions, pins: [pin], today: '2027-01-10' });
  assert.equal(result.ok, false);
  assert.match(result.message, /expired/);
  assert.ok(result.message.includes(pin.reason));
  assert.ok(result.message.includes(pin.until));
});

test('a newer release fails even while the previous pin is in date', () => {
  const result = checkPluginVersion({ ...versions, latest: '0.19.1', pins: [pin] });
  assert.equal(result.ok, false);
  assert.match(result.message, /Update PLUGIN_VERSION/);
});

test('a missing or malformed until date counts as expired', () => {
  for (const until of [undefined, '2027-1-9']) {
    const result = checkPluginVersion({ ...versions, pins: [{ ...pin, until }] });
    assert.equal(result.ok, false);
    assert.match(result.message, /expired/);
  }
});

for (const latest of [undefined, '', 'latest', '1.0.0-beta.1', '0.19']) {
  test(`rejects latest version ${JSON.stringify(latest)}`, () => {
    const result = checkPluginVersion({ ...versions, latest });
    assert.equal(result.ok, false);
    assert.ok(result.message.includes(`Invalid latest version ${JSON.stringify(latest)}`));
  });
}

test('a missing site version fails', () => {
  const result = checkPluginVersion({ ...versions, site: undefined });
  assert.equal(result.ok, false);
  assert.match(result.message, /Invalid site version undefined/);
});

test('each configured pin has a version, reason and until date', () => {
  for (const entry of PINS) {
    assert.match(entry.npm, /^\d+\.\d+\.\d+$/);
    assert.match(entry.reason, /\S/);
    assert.match(entry.until, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('CLI checks the site against npm and fails on empty output or npm errors', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'check-plugin-version-'));
  t.after(() => rmSync(directory, { recursive: true }));
  const site = readFileSync('lib/site.ts', 'utf8').match(/export const PLUGIN_VERSION = '(\d+\.\d+\.\d+)';/)[1];
  const options = { encoding: 'utf8', env: { ...process.env, PATH: `${directory}:${process.env.PATH}` } };
  for (const [command, status] of [[`echo ${site}`, 0], ['echo 999.0.0', 1], ['exit 0', 1], ['exit 1', 1]]) {
    writeFileSync(join(directory, 'npm'), `#!/bin/sh\n${command}\n`, { mode: 0o755 });
    const result = spawnSync(process.execPath, ['scripts/check-plugin-version.mjs'], options);
    assert.equal(result.status, status, command);
    if (command === 'echo 999.0.0') assert.match(result.stdout, /::error::/);
  }
});

test('the workflow runs on a schedule or manually and keeps builds offline', () => {
  const workflow = readFileSync('.github/workflows/plugin-version.yml', 'utf8');
  assert.match(workflow, /^ +schedule:/m);
  assert.match(workflow, /^ +workflow_dispatch:/m);
  assert.doesNotMatch(workflow, /^ +(pull_request|push):/m);
});
