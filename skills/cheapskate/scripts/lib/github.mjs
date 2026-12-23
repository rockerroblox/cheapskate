// Repository facts from GitHub's public API. Anonymous access allows 60 calls an hour.
const OPEN = /^(MIT|Apache-2\.0|A?GPL-|LGPL-|BSD-|MPL-|ISC|Unlicense|0BSD|EUPL|EPL|Zlib|BSL-1\.0|PostgreSQL|CC0)/i;

export function judgeRepo(repo, now = Date.now()) {
  const licence = repo.license?.spdx_id && repo.license.spdx_id !== 'NOASSERTION' ? repo.license.spdx_id : null;
  const months = Math.floor((now - Date.parse(repo.pushed_at)) / 2_629_800_000);
  const flags = [];
  if (repo.archived) flags.push('archived: no more fixes');
  if (months >= 12) flags.push(`no commits for ${months} months`);
  const age = Math.floor((now - Date.parse(repo.created_at)) / 2_629_800_000);
  if (age < 6) flags.push(`new project: ${age < 1 ? 'under a month' : `${age} month${age === 1 ? '' : 's'}`} old`);
  if (!licence) flags.push(repo.license ? 'custom licence: read it before business use' : 'no licence file: not legally open source');
  if (repo.stargazers_count < 50) flags.push('very few users so far');
  const verdict = repo.archived || months >= 24 ? 'ABANDONED' : licence && OPEN.test(licence) ? 'OPEN SOURCE' : 'CHECK LICENCE';
  return {
    verdict, licence, flags,
    repo: repo.full_name,
    stars: repo.stargazers_count,
    lastPush: repo.pushed_at?.slice(0, 10),
    about: repo.description,
    homepage: /^https?:\/\//.test(repo.homepage || '') ? repo.homepage : null,
  };
}

export async function fetchRepo(slug, fetchImpl = fetch) {
  const token = process.env.GITHUB_TOKEN;
  const res = await fetchImpl(`https://api.github.com/repos/${slug}`, {
    headers: { accept: 'application/vnd.github+json', 'user-agent': 'cheapskate-skill', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(res.status === 404 ? 'repository not found' : res.status === 403 || res.status === 429 ? 'GitHub hourly limit reached' : `GitHub answered ${res.status}`);
  return judgeRepo(await res.json());
}
