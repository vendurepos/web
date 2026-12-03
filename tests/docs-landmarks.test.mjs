import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('a built docs page has exactly one <main> landmark', () => {
  const html = readFileSync('.next/server/app/docs/quick-start.html', 'utf8');
  assert.equal(html.match(/<main\b/g)?.length, 1, 'docs quick-start <main> count');
});

test('the home and 404 pages have exactly one <main> landmark', () => {
  for (const file of ['index.html', '_not-found.html']) {
    const html = readFileSync(`.next/server/app/${file}`, 'utf8');
    assert.equal(html.match(/<main\b/g)?.length, 1, file);
  }
});
