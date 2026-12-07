# MCP registry census — 2026-12-07

Every remote server in the [official MCP registry](https://registry.modelcontextprotocol.io) was contacted once and checked with the same rules as `mcpx lint`. Only public metadata was read. No tools were called and no credentials were sent.

## Coverage

|  | Servers |
| --- | ---: |
| Active servers in the registry | 83,853 |
| With a remote endpoint | 58,613 (70%) |
| Contacted in this run | 58,613 |

## What happened when we connected

| Outcome | Servers | Share |
| --- | ---: | ---: |
| Answered and could be graded | 30,369 | 52% |
| Requires sign-in or an API key | 15,887 | 27% |
| Needs configuration before connecting | 5,420 | 9.2% |
| Could not be reached | 4,660 | 8.0% |
| Refused the request with a rate limit | 1,385 | 2.4% |
| Reachable, but the MCP handshake or listing failed | 753 | 1.3% |
| No answer within the time limit | 139 | 0.2% |

## Grades (30,369 servers that answered)

| Grade | Servers | Share |
| --- | ---: | ---: |
| A | 21,741 | 72% |
| B | 5,759 | 19% |
| C | 2,110 | 6.9% |
| D | 574 | 1.9% |
| F | 185 | 0.6% |

## Context cost

Estimated tokens an agent spends just loading a server's tool definitions.

|  | Tokens | Tools |
| --- | ---: | ---: |
| Median | 1,698 | 7 |
| 90th percentile | 9,441 | 31 |
| 99th percentile | 33,850 | 96 |
| Largest | 1,479,366 | 4,700 |

2,039 servers (6.7%) cost more than 10,000 tokens. 39 (0.1%) expose no tools at all.

## Most common problems

| Rule | Servers affected | Share |
| --- | ---: | ---: |
| `tool-no-required` | 21,603 | 71% |
| `tool-long-description` | 14,190 | 47% |
| `prop-no-description` | 12,068 | 40% |
| `server-high-context-cost` | 2,039 | 6.7% |
| `resource-no-description` | 875 | 2.9% |
| `prop-no-type` | 462 | 1.5% |
| `tool-empty-schema` | 408 | 1.3% |
| `prompt-arg-no-description` | 266 | 0.9% |
| `tool-name-convention` | 207 | 0.7% |
| `server-no-version` | 194 | 0.6% |
| `sec-sensitive-path` | 113 | 0.4% |
| `server-grade-f` | 95 | 0.3% |
| `resource-no-mimetype` | 89 | 0.3% |
| `sec-prompt-injection` | 51 | 0.2% |
| `server-duplicate-tools` | 34 | 0.1% |

## Security findings

176 servers (0.6%) triggered at least one security rule. These are pattern matches on tool metadata and need a human look before calling any server malicious.

| Rule | Servers | Share |
| --- | ---: | ---: |
| `sec-sensitive-path` | 113 | 0.4% |
| `sec-prompt-injection` | 51 | 0.2% |
| `sec-hidden-characters` | 10 | <0.1% |
| `sec-tool-shadowing` | 10 | <0.1% |
| `sec-hidden-padding` | 7 | <0.1% |

## Transport

| Transport | Servers | Share |
| --- | ---: | ---: |
| streamable-http | 30,324 | 100% |
| sse | 45 | 0.1% |

## Who publishes the servers

The ten largest host groups account for 11,732 of the 58,613 remote servers (20%). Some are hosting platforms shared by many authors; others are a single publisher listing many servers.

| Host group | Servers | Share |
| --- | ---: | ---: |
| `nolimit-observatory.workers.dev` | 2,365 | 4.0% |
| `pipeworx.io` | 2,144 | 3.7% |
| `usefulapi.io` | 1,902 | 3.2% |
| `apify.com` | 1,880 | 3.2% |
| `mcp.ai` | 1,122 | 1.9% |
| `vercel.app` | 522 | 0.9% |
| `lipmichal.workers.dev` | 508 | 0.9% |
| `cotlet.dev` | 491 | 0.8% |
| `apify.actor` | 413 | 0.7% |
| `onrender.com` | 385 | 0.7% |

## Method and limits

- One connection attempt per server from a single location; a server that was down at that moment counts as unreachable.
- The run contacts many servers on the same host in a short time, so some rate limits are caused by the census itself.
- Failed connections are sorted into outcomes from their error text, which is approximate.
- Only the first remote endpoint of each server's latest active version was tried.
- Servers that need sign-in could not be graded, so the grades describe open servers only.
- Servers distributed only as packages (npm, PyPI, Docker) are not in this run.
- Token counts are estimates (characters / 3.5).
- Reproduce with `pnpm census` in the [mcpx](https://github.com/sameenchand/mcpx) repository. Per-server rows are in `census/data/latest.json.gz`.
