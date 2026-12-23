<div align="center">

# Cheapskate

**Paste a link to a paid tool. Get a free one, with proof.**

An agent skill that reads the live pricing page of every alternative before it calls anything free.

[![License: MIT](https://img.shields.io/badge/license-MIT-111?style=flat-square)](LICENSE)
[![Agent Skill](https://img.shields.io/badge/agent-skill-e4002b?style=flat-square)](skills/cheapskate/SKILL.md)
[![Reads the web with Context.dev](https://img.shields.io/badge/reads%20the%20web%20with-Context.dev-1d4ed8?style=flat-square)](https://www.context.dev)
[![No key needed](https://img.shields.io/badge/API%20key-not%20needed-ffd400?style=flat-square)](#api-key)

</div>

## Try it

```bash
npx skills add rockerroblox/cheapskate
```

Then tell your agent:

```text
Find me a free alternative to https://calendly.com
```

You get one pick instead of a list of forty:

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

You don't need one. Context.dev allows a daily number of searches and page reads without an account, enough for roughly ten runs. A run takes 30 to 90 seconds.

For more runs and fewer pauses, create a [free key](https://www.context.dev/dashboard/api-keys) and set `CONTEXT_DEV_API_KEY`. A run uses about 20 credits.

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
