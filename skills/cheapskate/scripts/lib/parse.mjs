// Pure text functions: no network, all covered by tests.

const TWO_PART_TLD = /\.(co|com|org|net|gov|ac)\.[a-z]{2}$/;

export function toUrl(input) {
  const raw = String(input).trim();
  const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  if (!url.hostname.includes('.')) throw new Error(`Not a public link: ${input}`);
  return url;
}

export function rootDomain(host) {
  const parts = host.toLowerCase().replace(/^www\./, '').split('.');
  return parts.slice(TWO_PART_TLD.test(host) ? -3 : -2).join('.');
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function toolName(url, title = '') {
  const label = rootDomain(url.hostname).split('.')[0];
  const deep = url.pathname.replace(/\/(index\.html?|pricing|plans|home|[a-z]{2}(-[a-z]{2})?)?\/?$/i, '').length > 1;
  // A deep link (adobe.com/products/photoshop.html) names the product in its title.
  if (deep && title) {
    const head = title.split(/\s+[|–—·-]\s+|:\s/)[0].replace(/^(official|the official|buy|get|download)\s+/i, '').trim();
    if (head && head.length <= 40) return head;
  }
  // No title to go on (the page blocked us): the last part of the link is the next best clue.
  const slug = deep && url.pathname.split('/').filter(Boolean).pop().replace(/\.\w+$/, '');
  if (slug && /^[a-z][a-z0-9-]{2,30}$/i.test(slug)) return capital(slug.replace(/-/g, ' '));
  return capital(label);
}

export function links(markdown) {
  const out = [];
  for (const m of markdown.matchAll(/\[((?:[^\[\]]|\[[^\]]*\])*)\]\((https?:\/\/[^\s)]+)[^)]*\)/g)) {
    out.push({ text: m[1].replace(/!?\[[^\]]*\]|[*_`\\]/g, '').replace(/\s+/g, ' ').trim(), url: m[2] });
  }
  return out;
}

const stripLinks = (line) => line
  .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\\([*_$#[\]-])/g, '$1')
  .replace(/\*\*|__|`/g, '')
  .replace(/\s+/g, ' ')
  .trim();

export const cleanLines = (markdown) => markdown.split('\n').map(stripLinks).filter(Boolean);

const NO_FREE = /\b(no|not|without|isn't|doesn't|does not|don't|never|removed|discontinued)\b[^.]{0,30}\bfree\b(?!\s+trial)/i;
const TRIAL = /free trial|trial period|\d+[- ]days?\b[^.]{0,20}\b(trial|free)|free for \d+ (days?|weeks?|months?)|first (month|\d+ days) free|due today/i;
const FREE = [
  /\b(free forever|forever free|always free|free for ever)\b/i,
  /\bfree (plan|tier|version|edition|account)\b/i,
  /(^|[^\d.,])[$€£]\s?0(\.00)?(?![\d.,]*\d)/,
  /\b(100%|completely|totally|entirely) free\b/i,
  /\bfree (and|&) open[- ]source\b/i,
  /\bfree (for|to use for) (personal|individual|everyone|individuals|commercial)/i,
  /^#*\s*free$/i,
  /\b(is|are) (an? )?(\w+ )?(free|open[- ]source)\b(?! (of|from|to (call|contact)|trial))/i,
];
// Mentions "free" without promising it: FAQ questions, and paid plans described as "all free features plus".
const NOT_A_PROMISE = /\?\W*$|\b(all|everything|includes?|plus)\b.{0,20}\bfree\b.{0,20}\b(features?|plan|tier)\b|\bfree plan features\b/i;
const CATCH = /watermark|credit card (is )?required|non-?commercial|personal use only|limited to|up to \d|\bmax(imum)?\.? \d|\b\d[\d,]* (users?|seats?|projects?|members?|boards?|files?|events?|pages?|responses?|(GB|MB|minutes?|hours?|credits?)\b)|\bper (day|month)\b|\bonly\b/i;
const PRICE = /[$€£]\s?\d|\d\s?(USD|EUR|GBP)\b|\bper (user|seat|month|year)\b|\/\s?(mo|month|yr|year|user|seat)\b/i;

export function evidence(markdown) {
  const lines = cleanLines(markdown);
  const hits = [];
  const trials = [];
  lines.forEach((line, i) => {
    if (line.length > 400) return;
    if (TRIAL.test(line)) { trials.push({ line, i }); return; }
    if (NO_FREE.test(line) || NOT_A_PROMISE.test(line)) return;
    const rank = FREE.findIndex((re) => re.test(line));
    if (rank !== -1) hits.push({ line, i, rank });
  });

  // The best quote sits in the free plan's own card, so limits and feature bullets close by count
  // for more than prices, which usually belong to the next plan along.
  const nearby = (i) => lines.slice(i + 1, i + 13);
  const worth = (l) => (l.length > 120 ? 0 : PRICE.test(l) ? 0.5 : CATCH.test(l) || /\bunlimited\b/i.test(l) ? 2 : /^- /.test(l) ? 1 : 0);
  const best = hits
    .map((h) => ({ ...h, score: nearby(h.i).reduce((sum, l) => sum + worth(l), 0) - h.rank * 0.1 }))
    .sort((a, b) => b.score - a.score)[0];

  const denied = lines.find((l) => l.length < 400 && /\b(no|not|doesn't|does not) (offer |have |include )?(a |any )?free (plan|tier|version)\b/i.test(l));
  return {
    quote: best ? clip(best.line) : null,
    context: best ? nearby(best.i).filter((l) => l.length < 200).slice(0, 10).map((l) => clip(l, 120)) : [],
    trial: trials[0] ? clip(trials[0].line) : null,
    denied: denied ? clip(denied) : null,
    prices: [...new Set(lines.filter((l) => l.length < 160 && /[$€£]\s?[1-9][\d.,]*(?![\d.,]*\s?[MBk]\b)/.test(l)).map((l) => clip(l, 120)))].slice(0, 6),
  };
}

export function verdict(ev) {
  if (ev.quote && ev.denied) return 'CONFLICTING';
  if (ev.quote) return 'FREE';
  if (ev.trial) return 'TRIAL ONLY';
  return 'NO PROOF';
}

export const clip = (s, n = 220) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function pricingLink(markdown, base) {
  const home = rootDomain(new URL(base).hostname);
  const own = links(markdown).filter((l) => rootDomain(new URL(l.url).hostname) === home);
  const hit = own.find((l) => /\/(pricing|plans?|plans-pricing|prices)\/?([?#].*)?$/i.test(l.url))
    ?? own.find((l) => /^(pricing|plans|plans (&|and) pricing|see pricing)$/i.test(l.text));
  return hit ? hit.url.split('#')[0] : null;
}

// Sites that are never themselves the alternative.
const NOISE = new Set(`google.com youtube.com youtu.be x.com twitter.com t.co facebook.com fb.com instagram.com linkedin.com
reddit.com pinterest.com tiktok.com medium.com substack.com discord.com discord.gg discord.com slack.com telegram.org t.me whatsapp.com wa.me
wikipedia.org w3.org schema.org gravatar.com cloudflare.com amazon.com apple.com microsoft.com gstatic.com
producthunt.com alternativeto.net g2.com capterra.com trustpilot.com getapp.com softwareadvice.com sourceforge.net slant.co
opensourcealternative.to opensourcealternatives.to openalternative.co ycombinator.com trustradius.com saashub.com
npmjs.com pypi.org docker.com stackoverflow.com news.ycombinator.com bsky.app mastodon.social threads.net threads.com
shields.io creativecommons.org opensource.org gnu.org archive.org cookiebot.com onetrust.com zapier.com hubspot.com
vercel.app netlify.app appsumo.com chatgpt.com openai.com claude.ai anthropic.com perplexity.ai gemini.google.com grok.com`.split(/\s+/));

const GH_RESERVED = new Set(`about features pricing topics orgs sponsors marketplace login join signup collections trending explore
settings apps security enterprise customer-stories readme site contact search users resources solutions team events`.split(/\s+/));

export function repoOf(link) {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+)/i.exec(link);
  if (!m || GH_RESERVED.has(m[1].toLowerCase())) return null;
  const name = m[2].replace(/\.git$/, '');
  return /^awesome([-_.]|$)/i.test(name) ? null : `${m[1]}/${name}`;
}

const GENERIC_PATH = /^(pricing|plans?|blog|features?|about|signup|sign-up|login|register|home|index|free|download|en|us|compare|alternatives?|ref|go|try)$/i;

// zoho.com/bookings and zoho.com/invoice are different tools, so keep a product path when there is one.
function productUrl(url) {
  const first = url.pathname.split('/').filter(Boolean)[0];
  const keep = first && /^[a-z][a-z0-9-]{2,30}$/i.test(first) && !GENERIC_PATH.test(first);
  return `https://${url.hostname}/${keep ? `${first}/` : ''}`;
}

// Votes: how many separate pages point at the same tool.
export function collectCandidates({ results = [], lists = [], target }) {
  const found = new Map();
  const vote = (key, seed, source) => {
    if (!found.has(key)) found.set(key, { key, ...seed, sources: new Set(), urls: new Map() });
    const c = found.get(key);
    c.sources.add(source);
    c.urls.set(seed.url, (c.urls.get(seed.url) || 0) + 1);
  };
  const consider = (link, text, source) => {
    let url;
    try { url = new URL(link); } catch { return; }
    const repo = repoOf(link);
    if (repo) return vote(repo.toLowerCase(), { kind: 'repo', repo, name: repo.split('/')[1], url: `https://github.com/${repo}` }, source);
    if (!url.hostname.includes('.')) return;
    const domain = rootDomain(url.hostname);
    if (NOISE.has(domain) || domain === 'github.com' || domain === target || domain === source) return;
    if (/\.(png|jpe?g|svg|webp|gif|pdf|css|js)$/i.test(url.pathname)) return;
    const name = domain.split('.')[0];
    vote(domain, { kind: 'site', name: capital(name), url: productUrl(url) }, source);
  };
  for (const r of results) if (repoOf(r.url)) consider(r.url, r.title, 'search');
  for (const page of lists) {
    const source = rootDomain(new URL(page.url).hostname);
    for (const l of links(page.markdown)) consider(l.url, l.text, source);
  }
  return [...found.values()]
    .map(({ urls, ...c }) => ({
      ...c,
      url: [...urls].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0],
      sources: [...c.sources],
      votes: c.sources.size,
    }))
    .sort((a, b) => b.votes - a.votes || (a.kind === 'repo' ? -1 : 0) - (b.kind === 'repo' ? -1 : 0));
}

export const isListPage = (r, target) => {
  const host = rootDomain(new URL(r.url).hostname);
  if (host === target || host === 'github.com' || /reddit|youtube|quora|facebook|x\.com/.test(host)) return false;
  return /alternativ|vs\b|free|open.?source|best/i.test(`${r.title} ${r.url}`);
};
