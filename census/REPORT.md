# MCP registry census — 2026-12-21

Every remote server in the [official MCP registry](https://registry.modelcontextprotocol.io) was contacted once and checked with the same rules as `mcpx lint`. Only public metadata was read. No tools were called and no credentials were sent.

## Coverage

|  | Servers |
| --- | ---: |
| Active servers in the registry | 99,494 |
| With a remote endpoint | 71,772 (72%) |
| Contacted in this run | 71,772 |

## What happened when we connected

| Outcome | Servers | Share |
| --- | ---: | ---: |
| Answered and could be graded | 37,418 | 52% |
| Requires sign-in or an API key | 19,174 | 27% |
| Needs configuration before connecting | 6,433 | 9.0% |
| Could not be reached | 6,035 | 8.4% |
| Refused the request with a rate limit | 1,645 | 2.3% |
| Reachable, but the MCP handshake or listing failed | 829 | 1.2% |
| No answer within the time limit | 238 | 0.3% |

## Grades (37,418 servers that answered)

| Grade | Servers | Share |
| --- | ---: | ---: |
| A | 26,989 | 72% |
| B | 6,773 | 18% |
| C | 2,550 | 6.8% |
| D | 659 | 1.8% |
| F | 447 | 1.2% |

## Context cost

Estimated tokens an agent spends just loading a server's tool definitions.

|  | Tokens | Tools |
| --- | ---: | ---: |
| Median | 1,556 | 7 |
| 90th percentile | 9,441 | 31 |
| 99th percentile | 58,979 | 150 |
| Largest | 5,361,283 | 17,206 |

2,613 servers (7.0%) cost more than 10,000 tokens. 21 (<0.1%) expose no tools at all.

## Most common problems

| Rule | Servers affected | Share |
| --- | ---: | ---: |
| `tool-no-required` | 26,665 | 71% |
| `tool-long-description` | 16,832 | 45% |
| `prop-no-description` | 14,929 | 40% |
| `server-high-context-cost` | 2,613 | 7.0% |
| `resource-no-description` | 1,269 | 3.4% |
| `prop-no-type` | 758 | 2.0% |
| `tool-empty-schema` | 469 | 1.3% |
| `prompt-arg-no-description` | 326 | 0.9% |
| `sec-prompt-injection` | 267 | 0.7% |
| `tool-name-convention` | 257 | 0.7% |
| `server-no-version` | 227 | 0.6% |
| `sec-hidden-padding` | 220 | 0.6% |
| `sec-sensitive-path` | 156 | 0.4% |
| `server-grade-f` | 123 | 0.3% |
| `resource-no-mimetype` | 92 | 0.2% |

## Security findings

443 servers (1.2%) triggered at least one security rule. These are pattern matches on tool metadata and need a human look before calling any server malicious.

| Rule | Servers | Share |
| --- | ---: | ---: |
| `sec-prompt-injection` | 267 | 0.7% |
| `sec-hidden-padding` | 220 | 0.6% |
| `sec-sensitive-path` | 156 | 0.4% |
| `sec-hidden-characters` | 19 | <0.1% |
| `sec-tool-shadowing` | 10 | <0.1% |

## Transport

| Transport | Servers | Share |
| --- | ---: | ---: |
| streamable-http | 37,373 | 100% |
| sse | 45 | 0.1% |

## Who publishes the servers

The ten largest host groups account for 13,128 of the 71,772 remote servers (18%). Some are hosting platforms shared by many authors; others are a single publisher listing many servers.

| Host group | Servers | Share |
| --- | ---: | ---: |
| `apify.com` | 2,367 | 3.3% |
| `nolimit-observatory.workers.dev` | 2,365 | 3.3% |
| `pipeworx.io` | 2,223 | 3.1% |
| `usefulapi.io` | 2,069 | 2.9% |
| `mcp.ai` | 1,131 | 1.6% |
| `lipmichal.workers.dev` | 733 | 1.0% |
| `apick.app` | 625 | 0.9% |
| `vercel.app` | 596 | 0.8% |
| `apify.actor` | 527 | 0.7% |
| `cotlet.dev` | 492 | 0.7% |

## Method and limits

- One connection attempt per server from a single location; a server that was down at that moment counts as unreachable.
- The run contacts many servers on the same host in a short time, so some rate limits are caused by the census itself.
- Failed connections are sorted into outcomes from their error text, which is approximate.
- Only the first remote endpoint of each server's latest active version was tried.
- Servers that need sign-in could not be graded, so the grades describe open servers only.
- Servers distributed only as packages (npm, PyPI, Docker) are not in this run.
- Token counts are estimates (characters / 3.5).
- Reproduce with `pnpm census` in the [mcpx](https://github.com/sameenchand/mcpx) repository. Per-server rows are in `census/data/latest.json.gz`.
