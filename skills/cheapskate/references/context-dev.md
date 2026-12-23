# How Context.dev is used

Two endpoints, both plain `POST` requests to `https://api.context.dev/v1`:

| Step | Endpoint | Per run |
|---|---|---|
| Find comparison pages and repositories | `/search` | 3, or 4 with `--job` |
| Read the paid tool, comparison pages, and each candidate's site and pricing page as Markdown | `/web/scrape` | about 12 to 18 |

Repository facts (licence, stars, last push) come from GitHub's public API.

## Without a key

The default. Requests share a daily allowance (200 when this was written) and a short-term rate limit. The script paces itself and waits when asked. Nothing is billed.

## With a key

More runs a day and fewer pauses. The user creates a free key at <https://www.context.dev/dashboard/api-keys>. They can paste it to the agent, which saves it to `~/.cheapskate/.env`, or set it themselves. The environment variable wins if both exist:

```bash
export CONTEXT_DEV_API_KEY="..."      # macOS, Linux, Git Bash
$env:CONTEXT_DEV_API_KEY = "..."      # PowerShell
```

A run costs about 20 credits: one per search and one per page read. Current plans: <https://www.context.dev/pricing>.

Never print the key, put it on a command line, or write it into a file that could be committed.
