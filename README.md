<div align="center">

# Cheapskate

<img src="docs/cheapskate.gif" alt="A copper line cuts $22.99, $16 and $10 in half and the name Cheapskate opens from the last cut" width="760">

**Paste a link to a paid tool. Get a free one, with proof.**

An agent skill that reads the live pricing page of every alternative before it calls anything free.

[![Tests](https://img.shields.io/github/actions/workflow/status/rockerroblox/cheapskate/test.yml?branch=main&style=flat-square&label=tests)](https://github.com/rockerroblox/cheapskate/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/github/license/rockerroblox/cheapskate?style=flat-square&color=0b4a43)](LICENSE)
[![Stars](https://img.shields.io/github/stars/rockerroblox/cheapskate?style=flat-square&color=ee6b3b)](https://github.com/rockerroblox/cheapskate/stargazers)
[![Forks](https://img.shields.io/github/forks/rockerroblox/cheapskate?style=flat-square&color=ee6b3b)](https://github.com/rockerroblox/cheapskate/forks)
[![Issues](https://img.shields.io/github/issues/rockerroblox/cheapskate?style=flat-square&color=0b4a43)](https://github.com/rockerroblox/cheapskate/issues)
[![Last commit](https://img.shields.io/github/last-commit/rockerroblox/cheapskate?style=flat-square&color=0b4a43)](https://github.com/rockerroblox/cheapskate/commits/main)

[![Node.js 20+](https://img.shields.io/badge/node-20%2B-0b4a43?style=flat-square&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![No dependencies](https://img.shields.io/badge/dependencies-none-0b4a43?style=flat-square)](package.json)
[![Agent Skill](https://img.shields.io/badge/agent-skill-0b4a43?style=flat-square)](skills/cheapskate/SKILL.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-0b4a43?style=flat-square)](#contributing)
[![Reads the web with Context.dev](https://img.shields.io/badge/reads%20the%20web%20with-Context.dev-ee6b3b?style=flat-square)](https://www.context.dev)

</div>

## Set it up

**1. Install the skill**

```bash
npx skills add rockerroblox/cheapskate
```

**2. Get a free API key**

Sign up at [context.dev](https://www.context.dev) and create a key on the [API keys page](https://www.context.dev/dashboard/api-keys). The free plan needs no card.

**3. Tell your agent**

```text
Here is my Context.dev API key for Cheapskate: <paste your key>
```

Your agent saves it to `~/.cheapskate/.env`, outside your projects, so you only do this once. Rather not paste a key into chat? [Set it yourself](#api-key).

**4. Give it a link**

```text
Find me a free alternative to https://calendly.com
```

## What you get

One pick, instead of a list of forty:

> **Use [Cal.com](https://cal.com) instead of Calendly.** Its free plan has no limit on event links or calendars.
>
> - **Proof:** "Free forever" ([pricing page](https://cal.com/pricing), checked 2026-12-23)
> - **The catch:** one user. Teams start at $12 per user a month.
> - **You save:** Calendly's paid plans start at $10.
> - **To switch:** Cal.com lists a one-click import for Calendly events.
>
> **Before you switch:** Calendly has an "Always free" plan too, with one event type and one calendar. If that is all you use, just downgrade.

Based on a real run. Prices change, which is why it checks every time.

## Why not just ask your agent?

"Free alternative" lists are often written by a company selling one of the alternatives, and models repeat them from memory. So "free" turns out to be a 14-day trial.

Cheapskate goes to the source:

- **A quote or it doesn't count.** Every "free" comes with the exact words and the page they are on.
- **Trials are caught.** "Start free trial" and "$0 due today" are not free plans.
- **The catch comes with it.** Seat limits, caps and watermarks, copied from beside the price.
- **Hosted tools and open source.** Repositories are checked for licence, last commit and age.
- **It may tell you not to switch,** if the tool you pay for already has a free plan that covers you.

It won't help with cracks, shared accounts or trial resets.

## How it works

```mermaid
flowchart LR
    A[Your link] --> B[Read the page<br/>and its prices]
    B --> C[Search for<br/>alternatives]
    C --> D[Read comparison pages,<br/>count who gets named]
    D --> E[Open each candidate's<br/>pricing page or repo]
    E --> F[Pull the quote<br/>and the limits]
    F --> G[Agent picks one<br/>and says the catch]
```

[Context.dev](https://www.context.dev) does the searching and page reading. GitHub's public API supplies licence, stars and last commit. The script gathers evidence and your agent makes the call.

## API key

To set the key without going through your agent, either put this line in `~/.cheapskate/.env`:

```text
CONTEXT_DEV_API_KEY=your-key
```

or set an environment variable, which wins if you have both:

```bash
export CONTEXT_DEV_API_KEY="your-key"      # macOS, Linux
$env:CONTEXT_DEV_API_KEY = "your-key"      # Windows PowerShell
```

A run uses about 20 credits and takes 30 to 90 seconds. See Context.dev's [pricing](https://www.context.dev/pricing) for what the free plan includes.

**No key yet?** It still works. Context.dev allows a limited number of searches and page reads a day without an account, enough for roughly ten runs, with a few more pauses.

## Without an agent

Node.js 20 or newer, no dependencies:

```bash
git clone https://github.com/rockerroblox/cheapskate && cd cheapskate
node skills/cheapskate/scripts/cheapskate.mjs https://www.typeform.com --job "form builder"
node skills/cheapskate/scripts/cheapskate.mjs check https://cal.com https://github.com/heyform/heyform
```

This prints the raw evidence. `--json` gives you the same as data, `--help` lists the options.

## Manual install

Copy `skills/cheapskate` into your agent's skills folder: `~/.claude/skills/` for Claude Code, `~/.codex/skills/` for Codex, `~/.factory/skills/` for Factory Droid.

## What it gets wrong

- It reads wording, so a page that phrases "free" unusually shows up as `NO PROOF`. Your agent can check that page directly.
- Some sites block automated reading. Those are marked `UNREADABLE`, not guessed at.
- New or niche tools that nobody has written about can be missed. `--job` helps.

## Contributing

`npm test` runs offline in about a second. Found a page it misreads? Add the wording to `test/parse.test.mjs` and open a pull request.

## Credits

Inspired by [REA-Web](https://github.com/Atharvsinh-codez/REA-Web) by Atharvsinh-codez, which turns a link into working code through Context.dev. MIT licensed.
