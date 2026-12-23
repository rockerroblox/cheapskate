import test from 'node:test';
import assert from 'node:assert/strict';
import { collectCandidates, evidence, links, pricingLink, repoOf, rootDomain, toUrl, toolName, verdict } from '../skills/cheapskate/scripts/lib/parse.mjs';

const judge = (md) => verdict(evidence(md));

test('links are normalised and rejected when not public', () => {
  assert.equal(toUrl('calendly.com').href, 'https://calendly.com/');
  assert.throws(() => toUrl('localhost'));
  assert.equal(rootDomain('www.app.example.co.uk'), 'example.co.uk');
});

test('names the product, not just the company', () => {
  assert.equal(toolName(toUrl('https://calendly.com/pricing')), 'Calendly');
  assert.equal(toolName(toUrl('https://www.adobe.com/products/photoshop.html'), 'Official Adobe Photoshop - Photo editor'), 'Adobe Photoshop');
  assert.equal(toolName(toUrl('https://www.adobe.com/products/photoshop.html')), 'Photoshop');
});

test('a free plan needs affirmative wording', () => {
  for (const s of ['Free forever', '### Free', '$0', '$0 per month', 'Start on our free plan', '$0.00', 'Always free', 'Paint.NET is free image editing software']) assert.equal(judge(s), 'FREE', s);
});

test('trials, credits and small prices are not free', () => {
  for (const s of ['Start your 14-day free trial', 'Free for 30 days', '$0 due today', 'First month free']) assert.equal(judge(s), 'TRIAL ONLY', s);
  for (const s of ['$0.10 per email', '€0,50 each', 'Feel free to contact us', 'Try for free', 'There is no free plan', 'Is there a free version?', 'All free plan features and...', 'Free plan features, plus:', 'Our food is free of nuts']) assert.equal(judge(s), 'NO PROOF', s);
});

test('a page that says both is flagged', () => {
  assert.equal(judge('Start with the free plan\n\nWe do not offer a free plan.'), 'CONFLICTING');
});

test('the quote comes from the plan card and carries its limits', () => {
  const ev = evidence('Join the free plan today\n\nTrusted by teams\n\n### Free\n\n$0\n\n- 1 user\n- Up to 3 projects\n\n### Pro\n\n$12/month');
  assert.match(ev.context.join(' '), /1 user .*Up to 3 projects/);
  assert.deepEqual(ev.prices, ['$12/month']);
});

test('prefers the plan card over a price table', () => {
  const ev = evidence('### Free\n\n- 1 user\n- Unlimited links\n\n## Compare\n\nFree forever\n\n$12 per month\n\n$28 per month\n\n$40 per month\n\n$90 per month');
  assert.equal(ev.quote, '### Free');
  assert.match(ev.context.join(' '), /1 user/);
});

test('finds the pricing page on the same site only', () => {
  const md = '[Pricing](https://other.com/pricing) [Pricing](https://acme.com/pricing#faq)';
  assert.equal(pricingLink(md, 'https://acme.com'), 'https://acme.com/pricing');
  assert.equal(pricingLink('[Home](https://acme.com/)', 'https://acme.com'), null);
});

test('reads markdown links and repo slugs', () => {
  assert.deepEqual(links("[Go](https://a.com/x 'title')"), [{ text: 'Go', url: 'https://a.com/x' }]);
  assert.equal(repoOf('https://github.com/calcom/cal.diy/issues'), 'calcom/cal.diy');
  assert.equal(repoOf('https://github.com/features/actions'), null);
  assert.equal(repoOf('https://github.com/x/awesome-selfhosted'), null);
});

test('candidates are ranked by independent pages, without noise or self-votes', () => {
  const page = (host, md) => ({ url: `https://${host}/list`, markdown: md });
  const got = collectCandidates({
    target: 'paid.com',
    results: [{ url: 'https://github.com/acme/tool', title: 'tool' }],
    lists: [
      page('one.com', '[A](https://good.com/?ref=1) [A](https://good.com/pricing) [P](https://paid.com) [X](https://x.com/a) [me](https://one.com/b)'),
      page('two.com', '[A](https://www.good.com/) [Z](https://zoho.com/bookings/) [bad](https://nodot)'),
    ],
  });
  assert.deepEqual(got.map((c) => [c.key, c.votes]), [['good.com', 2], ['acme/tool', 1], ['zoho.com', 1]]);
  assert.equal(got[2].url, 'https://zoho.com/bookings/');
});
