// Thin Context.dev client. No dependencies, works without an API key.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const BASE = 'https://api.context.dev/v1';
// One slow site must not hold up the whole run, so a page gets one 25-second chance.
const PAGE_MS = 25_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class ContextError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export const KEY_FILE = join(homedir(), '.cheapskate', '.env');

// The environment wins. The file is where an agent saves a key the user gave it in chat.
export function findKey(env = process.env, file = KEY_FILE) {
  if (env.CONTEXT_DEV_API_KEY?.trim()) return env.CONTEXT_DEV_API_KEY.trim();
  try {
    const line = /^\s*(?:export\s+)?CONTEXT_DEV_API_KEY\s*=\s*(.+?)\s*$/m.exec(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return line ? line[1].replace(/^(['"])(.*)\1$/, '$2') : '';
  } catch {
    return '';
  }
}

export function createClient({ key = findKey(), fetchImpl = fetch, wait = sleep, log = () => {} } = {}) {
  const usage = { requests: 0, credits: 0, keyless: !key, remaining: null };
  const pages = new Map();

  // Keyless mode allows a few requests a second. Pacing is quicker than being told to slow down,
  // and when the server does say so, every pending request waits together.
  const gap = key ? 0 : 400;
  let nextSlot = 0;
  let pausedUntil = 0;
  let told = false;
  async function turn() {
    const now = Date.now();
    const start = Math.max(now, nextSlot, pausedUntil);
    nextSlot = start + gap;
    if (start > now) await wait(start - now);
    if (pausedUntil > Date.now() && wait === sleep) await turn();
  }

  async function post(path, body, attempt = 0) {
    await turn();
    let res;
    try {
      res = await fetchImpl(BASE + path, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(key ? { authorization: `Bearer ${key}` } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(PAGE_MS + 5_000),
      });
    } catch (err) {
      if (err.name === 'TimeoutError') throw new ContextError('Page took too long', 'TIMEOUT', 0);
      if (attempt < 1) return post(path, body, attempt + 1);
      throw new ContextError(`Could not reach Context.dev: ${err.message}`, 'NETWORK', 0);
    }
    if (res.status !== 429) usage.requests += 1;
    usage.credits += Number(res.headers.get('x-credits-used')) || 0;
    const left = res.headers.get('x-ratelimit-remaining');
    if (left !== null && res.ok) usage.remaining = Number(left);
    const json = await res.json().catch(() => ({}));
    if (res.ok) return json;

    const code = json.error_code || `HTTP_${res.status}`;
    const spent = ['KEYLESS_LIMIT_REACHED', 'USAGE_EXCEEDED'].includes(code);
    if (res.status === 429 && !spent && attempt < 5) {
      const seconds = Math.min(Number(res.headers.get('retry-after')) || 2 ** attempt, 60);
      if (seconds > 5 && !told) {
        told = true;
        log(`Context.dev asked for a ${seconds}s pause${key ? '' : ' (a free API key raises the limit)'}`);
      }
      pausedUntil = Math.max(pausedUntil, Date.now() + seconds * 1000);
      return post(path, body, attempt + 1);
    }
    if (res.status >= 500 && attempt < 1) return post(path, body, attempt + 1);
    const message = typeof json.message === 'string' ? json.message : JSON.stringify(json.message ?? code);
    throw new ContextError(message, code, res.status);
  }

  return {
    usage,
    async search(query, { includeDomains } = {}) {
      const index = { id: 'web', ...(includeDomains ? { includeDomains } : {}) };
      const json = await post('/search', { query: query.slice(0, 500), limit: 10, index });
      return json.results ?? [];
    },
    // Same URL twice in one run costs one request.
    scrape(url) {
      if (!pages.has(url)) {
        pages.set(url, post('/web/scrape', {
          url,
          formats: { markdown: true },
          timeoutOpts: { milliseconds: PAGE_MS, behavior: 'fail' },
        }).then((json) => {
          if (!json.markdown?.success) {
            throw new ContextError(json.markdown?.message || 'Page came back empty', json.markdown?.error_code || 'EMPTY', 200);
          }
          return { url: json.url || url, markdown: json.markdown.data || '', metadata: json.metadata || {} };
        }));
      }
      return pages.get(url);
    },
  };
}

// Errors that mean every later request will fail too.
export const isFatal = (err) =>
  ['UNAUTHORIZED', 'KEYLESS_LIMIT_REACHED', 'USAGE_EXCEEDED', 'KEYLESS_UNAVAILABLE'].includes(err?.code) || err?.status === 401;

export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}
