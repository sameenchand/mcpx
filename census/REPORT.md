# MCP registry census — 2026-12-25

Every remote server in the [official MCP registry](https://registry.modelcontextprotocol.io) was contacted once and checked with the same rules as `mcpx lint`. Only public metadata was read. No tools were called and no credentials were sent.

## Coverage

|  | Servers |
| --- | ---: |
| Active servers in the registry | 103,830 |
| With a remote endpoint | 75,450 (73%) |
| Contacted in this run | 75,450 |

## What happened when we connected

| Outcome | Servers | Share |
| --- | ---: | ---: |
| Answered and could be graded | 39,642 | 53% |
| Requires sign-in or an API key | 20,209 | 27% |
| Needs configuration before connecting | 6,719 | 8.9% |
| Could not be reached | 6,028 | 8.0% |
| Refused the request with a rate limit | 1,625 | 2.2% |
| Reachable, but the MCP handshake or listing failed | 958 | 1.3% |
| No answer within the time limit | 269 | 0.4% |

## Grades (39,642 servers that answered)

| Grade | Servers | Share |
| --- | ---: | ---: |
| A | 28,606 | 72% |
| B | 7,262 | 18% |
| C | 2,627 | 6.6% |
| D | 684 | 1.7% |
| F | 463 | 1.2% |

## Context cost

Estimated tokens an agent spends just loading a server's tool definitions.

|  | Tokens | Tools |
| --- | ---: | ---: |
| Median | 1,551 | 7 |
| 90th percentile | 9,440 | 31 |
| 99th percentile | 57,558 | 145 |
| Largest | 5,362,836 | 17,208 |

2,805 servers (7.1%) cost more than 10,000 tokens. 22 (<0.1%) expose no tools at all.

## Most common problems

| Rule | Servers affected | Share |
| --- | ---: | ---: |
| `tool-no-required` | 28,417 | 72% |
| `tool-long-description` | 17,717 | 45% |
| `prop-no-description` | 15,836 | 40% |
| `server-high-context-cost` | 2,805 | 7.1% |
| `resource-no-description` | 1,407 | 3.5% |
| `prop-no-type` | 798 | 2.0% |
| `tool-empty-schema` | 468 | 1.2% |
| `prompt-arg-no-description` | 345 | 0.9% |
| `sec-prompt-injection` | 269 | 0.7% |
| `tool-name-convention` | 260 | 0.7% |
| `sec-hidden-padding` | 218 | 0.5% |
| `server-no-version` | 214 | 0.5% |
| `sec-sensitive-path` | 162 | 0.4% |
| `server-grade-f` | 125 | 0.3% |
| `resource-no-mimetype` | 97 | 0.2% |

## Security findings

445 servers (1.1%) triggered at least one security rule. These are pattern matches on tool metadata and need a human look before calling any server malicious.

| Rule | Servers | Share |
| --- | ---: | ---: |
| `sec-prompt-injection` | 269 | 0.7% |
| `sec-hidden-padding` | 218 | 0.5% |
| `sec-sensitive-path` | 162 | 0.4% |
| `sec-hidden-characters` | 16 | <0.1% |
| `sec-tool-shadowing` | 10 | <0.1% |

## Transport

| Transport | Servers | Share |
| --- | ---: | ---: |
| streamable-http | 39,600 | 100% |
| sse | 42 | 0.1% |

## Who publishes the servers

The ten largest host groups account for 13,416 of the 75,450 remote servers (18%). Some are hosting platforms shared by many authors; others are a single publisher listing many servers.

| Host group | Servers | Share |
| --- | ---: | ---: |
| `apify.com` | 2,479 | 3.3% |
| `nolimit-observatory.workers.dev` | 2,365 | 3.1% |
| `pipeworx.io` | 2,274 | 3.0% |
| `usefulapi.io` | 2,082 | 2.8% |
| `mcp.ai` | 1,131 | 1.5% |
| `lipmichal.workers.dev` | 777 | 1.0% |
| `apick.app` | 636 | 0.8% |
| `vercel.app` | 626 | 0.8% |
| `apify.actor` | 554 | 0.7% |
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
