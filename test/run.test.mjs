import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient, findKey } from '../skills/cheapskate/scripts/lib/context.mjs';
import { judgeRepo } from '../skills/cheapskate/scripts/lib/github.mjs';
import { checkOne, hunt, mergeTwins, parseArgs, render, sameRepo } from '../skills/cheapskate/scripts/cheapskate.mjs';

const reply = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers });
const page = (md) => reply({ markdown: { success: true, data: md }, metadata: {} }, 200, { 'x-credits-used': '1' });
const repo = (over = {}) => ({ full_name: 'a/b', license: { spdx_id: 'MIT' }, stargazers_count: 900, pushed_at: '2026-12-01T00:00:00Z', homepage: '', created_at: '2024-01-01T00:00:00Z', ...over });
const now = Date.parse('2026-12-23');

test('options', () => {
  assert.equal(parseArgs(['x.com', '--limit', '3']).limit, 3);
  assert.equal(parseArgs(['check', 'x.com']).command, 'check');
  for (const bad of [['--limit', '99'], ['--nope'], ['--name']]) assert.throws(() => parseArgs(bad));
});

test('no key means no auth header; a key is sent as a bearer token', async () => {
  const seen = [];
  const fetchImpl = async (_, init) => { seen.push(init.headers.authorization); return page('hi'); };
  await createClient({ key: '', fetchImpl }).scrape('https://a.com');
  await createClient({ key: 'k', fetchImpl }).scrape('https://a.com');
  assert.deepEqual(seen, [undefined, 'Bearer k']);
});

test('finds a key in the environment first, then in the saved file', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'cheapskate-')), '.env');
  assert.equal(findKey({}, file), '');
  writeFileSync(file, '# mine\nCONTEXT_DEV_API_KEY="saved"\r\n');
  assert.equal(findKey({}, file), 'saved');
  assert.equal(findKey({ CONTEXT_DEV_API_KEY: ' env ' }, file), 'env');
});

test('retries when told to slow down, stops when the allowance is spent', async () => {
  let n = 0;
  const waits = [];
  const wait = async (ms) => waits.push(ms);
  const slow = createClient({ key: '', wait, fetchImpl: async () => (n++ ? page('ok') : reply({ error_code: 'RATE_LIMITED' }, 429, { 'retry-after': '2' })) });
  assert.equal((await slow.scrape('https://a.com')).markdown, 'ok');
  assert.equal(waits.length, 1);
  assert.ok(waits[0] > 1900 && waits[0] <= 2000);
  assert.equal(slow.usage.requests, 1);

  let calls = 0;
  const spent = createClient({ key: '', wait, fetchImpl: async () => { calls++; return reply({ error_code: 'KEYLESS_LIMIT_REACHED', message: 'done' }, 429); } });
  await assert.rejects(checkOne(spent, { kind: 'site', url: 'https://a.com' }), { code: 'KEYLESS_LIMIT_REACHED' });
  assert.equal(calls, 1);
});

test('a page that times out is skipped, not retried', async () => {
  let calls = 0;
  const client = createClient({ key: '', fetchImpl: async () => { calls++; throw new DOMException('slow', 'TimeoutError'); } });
  assert.equal((await checkOne(client, { kind: 'site', url: 'https://a.com' })).verdict, 'UNREADABLE');
  assert.equal(calls, 1);
});

test('repos: licence, archive and age decide the verdict', () => {
  assert.equal(judgeRepo(repo(), now).verdict, 'OPEN SOURCE');
  assert.equal(judgeRepo(repo({ archived: true }), now).verdict, 'ABANDONED');
  assert.equal(judgeRepo(repo({ pushed_at: '2024-01-01T00:00:00Z' }), now).verdict, 'ABANDONED');
  assert.equal(judgeRepo(repo({ license: null }), now).verdict, 'CHECK LICENCE');
  assert.equal(judgeRepo(repo({ license: { spdx_id: 'NOASSERTION' } }), now).verdict, 'CHECK LICENCE');
});

test('new and barely used repos carry a warning', () => {
  const { flags } = judgeRepo(repo({ created_at: '2026-10-20T00:00:00Z', stargazers_count: 3 }), now);
  assert.deepEqual(flags, ['new project: 2 months old', 'very few users so far']);
});

test('one unreadable site does not sink the run', async () => {
  const client = createClient({ key: '', fetchImpl: async () => reply({ error_code: 'WEBSITE_BLOCKED', message: 'blocked' }, 400) });
  assert.equal((await checkOne(client, { kind: 'site', url: 'https://a.com' })).verdict, 'UNREADABLE');
});

test('a repo and its website become one entry', () => {
  const merged = mergeTwins([
    { kind: 'repo', key: 'a/b', name: 'b', homepage: 'https://www.b.com', verdict: 'OPEN SOURCE', sources: ['search'], votes: 1 },
    { kind: 'site', key: 'b.com', name: 'B', url: 'https://b.com/', verdict: 'FREE', quote: 'Free', sources: ['one.com'], votes: 1 },
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].hosted.verdict, 'FREE');
  assert.equal(merged[0].votes, 2);
});

test('a renamed repo is listed once', () => {
  const got = sameRepo([{ repo: 'a/new', sources: ['search'], votes: 1 }, { repo: 'a/new', sources: ['one.com'], votes: 1 }]);
  assert.deepEqual(got.map((c) => c.votes), [2]);
});

test('link in, checked alternatives out', async () => {
  const site = {
    'https://paid.com/': 'Paid tool [Pricing](https://paid.com/pricing)',
    'https://paid.com/pricing': '### Pro\n\n$20/month',
    'https://list.com/alternatives': '[Good](https://good.com) [Sneaky](https://sneaky.com) [Repo](https://github.com/a/b)',
    'https://good.com/': '### Free\n\n$0\n\n- Up to 3 projects',
    'https://sneaky.com/': 'Start your 7-day free trial',
  };
  const fetchImpl = async (url, init) => {
    const body = JSON.parse(init.body);
    return url.endsWith('/search')
      ? reply({ results: [{ url: 'https://list.com/alternatives', title: 'Free alternatives to Paid' }] })
      : page(site[body.url]);
  };
  const report = await hunt(createClient({ key: '', fetchImpl }), parseArgs(['paid.com']), { getRepo: async () => judgeRepo(repo(), now) });
  assert.deepEqual(Object.fromEntries(report.candidates.map((c) => [c.name, c.verdict])), { b: 'OPEN SOURCE', Good: 'FREE', Sneaky: 'TRIAL ONLY' });
  const text = render(report);
  assert.match(text, /Prices seen: \$20\/month/);
  assert.match(text, /Up to 3 projects/);
});
