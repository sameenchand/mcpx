# MCP registry census — 2026-12-15

Every remote server in the [official MCP registry](https://registry.modelcontextprotocol.io) was contacted once and checked with the same rules as `mcpx lint`. Only public metadata was read. No tools were called and no credentials were sent.

## Coverage

|  | Servers |
| --- | ---: |
| Active servers in the registry | 91,284 |
| With a remote endpoint | 64,896 (71%) |
| Contacted in this run | 64,896 |

## What happened when we connected

| Outcome | Servers | Share |
| --- | ---: | ---: |
| Answered and could be graded | 33,016 | 51% |
| Requires sign-in or an API key | 17,894 | 28% |
| Needs configuration before connecting | 5,860 | 9.0% |
| Could not be reached | 5,458 | 8.4% |
| Refused the request with a rate limit | 1,722 | 2.7% |
| Reachable, but the MCP handshake or listing failed | 770 | 1.2% |
| No answer within the time limit | 176 | 0.3% |

## Grades (33,016 servers that answered)

| Grade | Servers | Share |
| --- | ---: | ---: |
| A | 23,804 | 72% |
| B | 6,191 | 19% |
| C | 2,244 | 6.8% |
| D | 585 | 1.8% |
| F | 192 | 0.6% |

## Context cost

Estimated tokens an agent spends just loading a server's tool definitions.

|  | Tokens | Tools |
| --- | ---: | ---: |
| Median | 1,666 | 7 |
| 90th percentile | 9,441 | 31 |
| 99th percentile | 34,045 | 95 |
| Largest | 1,807,800 | 2,072 |

2,227 servers (6.7%) cost more than 10,000 tokens. 23 (<0.1%) expose no tools at all.

## Most common problems

| Rule | Servers affected | Share |
| --- | ---: | ---: |
| `tool-no-required` | 23,702 | 72% |
| `tool-long-description` | 15,502 | 47% |
| `prop-no-description` | 13,095 | 40% |
| `server-high-context-cost` | 2,227 | 6.7% |
| `resource-no-description` | 1,131 | 3.4% |
| `prop-no-type` | 506 | 1.5% |
| `tool-empty-schema` | 443 | 1.3% |
| `prompt-arg-no-description` | 303 | 0.9% |
| `tool-name-convention` | 249 | 0.8% |
| `server-no-version` | 207 | 0.6% |
| `sec-sensitive-path` | 140 | 0.4% |
| `server-grade-f` | 108 | 0.3% |
| `resource-no-mimetype` | 86 | 0.3% |
| `sec-prompt-injection` | 50 | 0.2% |
| `server-duplicate-tools` | 29 | <0.1% |

## Security findings

208 servers (0.6%) triggered at least one security rule. These are pattern matches on tool metadata and need a human look before calling any server malicious.

| Rule | Servers | Share |
| --- | ---: | ---: |
| `sec-sensitive-path` | 140 | 0.4% |
| `sec-prompt-injection` | 50 | 0.2% |
| `sec-hidden-characters` | 14 | <0.1% |
| `sec-tool-shadowing` | 10 | <0.1% |
| `sec-hidden-padding` | 9 | <0.1% |

## Transport

| Transport | Servers | Share |
| --- | ---: | ---: |
| streamable-http | 32,970 | 100% |
| sse | 46 | 0.1% |

## Who publishes the servers

The ten largest host groups account for 12,407 of the 64,896 remote servers (19%). Some are hosting platforms shared by many authors; others are a single publisher listing many servers.

| Host group | Servers | Share |
| --- | ---: | ---: |
| `nolimit-observatory.workers.dev` | 2,365 | 3.6% |
| `pipeworx.io` | 2,223 | 3.4% |
| `apify.com` | 2,171 | 3.3% |
| `usefulapi.io` | 2,052 | 3.2% |
| `mcp.ai` | 1,122 | 1.7% |
| `vercel.app` | 565 | 0.9% |
| `lipmichal.workers.dev` | 508 | 0.8% |
| `apify.actor` | 492 | 0.8% |
| `cotlet.dev` | 492 | 0.8% |
| `onrender.com` | 417 | 0.6% |

## Method and limits

- One connection attempt per server from a single location; a server that was down at that moment counts as unreachable.
- The run contacts many servers on the same host in a short time, so some rate limits are caused by the census itself.
- Failed connections are sorted into outcomes from their error text, which is approximate.
- Only the first remote endpoint of each server's latest active version was tried.
- Servers that need sign-in could not be graded, so the grades describe open servers only.
- Servers distributed only as packages (npm, PyPI, Docker) are not in this run.
- Token counts are estimates (characters / 3.5).
- Reproduce with `pnpm census` in the [mcpx](https://github.com/sameenchand/mcpx) repository. Per-server rows are in `census/data/latest.json.gz`.
