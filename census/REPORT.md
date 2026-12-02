# MCP registry census — 2026-11-29

Every remote server in the [official MCP registry](https://registry.modelcontextprotocol.io) was contacted once and checked with the same rules as `mcpx lint`. Only public metadata was read. No tools were called and no credentials were sent.

## Coverage

|  | Servers |
| --- | ---: |
| Active servers in the registry | 76,580 |
| With a remote endpoint | 52,325 (68%) |
| Contacted in this run | 52,325 |

## What happened when we connected

| Outcome | Servers | Share |
| --- | ---: | ---: |
| Answered and could be graded | 28,335 | 54% |
| Requires sign-in or an API key | 13,368 | 26% |
| Needs configuration before connecting | 4,915 | 9.4% |
| Could not be reached | 3,898 | 7.4% |
| Refused the request with a rate limit | 928 | 1.8% |
| Reachable, but the MCP handshake or listing failed | 724 | 1.4% |
| No answer within the time limit | 157 | 0.3% |

## Grades (28,335 servers that answered)

| Grade | Servers | Share |
| --- | ---: | ---: |
| A | 12,261 | 43% |
| B | 3,240 | 11% |
| C | 4,221 | 15% |
| D | 1,523 | 5.4% |
| F | 7,090 | 25% |

## Context cost

Estimated tokens an agent spends just loading a server's tool definitions.

|  | Tokens | Tools |
| --- | ---: | ---: |
| Median | 1,777 | 7 |
| 90th percentile | 12,082 | 35 |
| 99th percentile | 36,298 | 93 |
| Largest | 1,098,061 | 2,314 |

3,194 servers (11%) cost more than 10,000 tokens. 21 (<0.1%) expose no tools at all.

## Most common problems

| Rule | Servers affected | Share |
| --- | ---: | ---: |
| `tool-no-required` | 21,155 | 75% |
| `tool-long-description` | 12,903 | 46% |
| `prop-no-description` | 11,088 | 39% |
| `server-grade-f` | 5,165 | 18% |
| `server-high-context-cost` | 3,194 | 11% |
| `prop-no-type` | 1,838 | 6.5% |
| `resource-no-description` | 806 | 2.8% |
| `tool-empty-schema` | 383 | 1.4% |
| `prompt-arg-no-description` | 253 | 0.9% |
| `server-no-version` | 192 | 0.7% |
| `tool-name-convention` | 178 | 0.6% |
| `sec-sensitive-path` | 101 | 0.4% |
| `resource-no-mimetype` | 83 | 0.3% |
| `sec-prompt-injection` | 44 | 0.2% |
| `server-duplicate-tools` | 27 | <0.1% |

## Security findings

156 servers (0.6%) triggered at least one security rule. These are pattern matches on tool metadata and need a human look before calling any server malicious.

| Rule | Servers | Share |
| --- | ---: | ---: |
| `sec-sensitive-path` | 101 | 0.4% |
| `sec-prompt-injection` | 44 | 0.2% |
| `sec-hidden-characters` | 10 | <0.1% |
| `sec-tool-shadowing` | 9 | <0.1% |
| `sec-hidden-padding` | 6 | <0.1% |

## Transport

| Transport | Servers | Share |
| --- | ---: | ---: |
| streamable-http | 28,291 | 100% |
| sse | 44 | 0.2% |

## Who publishes the servers

The ten largest host groups account for 10,530 of the 52,325 remote servers (20%). Some are hosting platforms shared by many authors; others are a single publisher listing many servers.

| Host group | Servers | Share |
| --- | ---: | ---: |
| `nolimit-observatory.workers.dev` | 2,365 | 4.5% |
| `pipeworx.io` | 1,936 | 3.7% |
| `apify.com` | 1,568 | 3.0% |
| `usefulapi.io` | 1,547 | 3.0% |
| `mcp.ai` | 1,122 | 2.1% |
| `vercel.app` | 504 | 1.0% |
| `cotlet.dev` | 493 | 0.9% |
| `onrender.com` | 357 | 0.7% |
| `up.railway.app` | 325 | 0.6% |
| `apify.actor` | 313 | 0.6% |

## Method and limits

- One connection attempt per server from a single location; a server that was down at that moment counts as unreachable.
- The run contacts many servers on the same host in a short time, so some rate limits are caused by the census itself.
- Failed connections are sorted into outcomes from their error text, which is approximate.
- Only the first remote endpoint of each server's latest active version was tried.
- Servers that need sign-in could not be graded, so the grades describe open servers only.
- Servers distributed only as packages (npm, PyPI, Docker) are not in this run.
- Token counts are estimates (characters / 3.5).
- Reproduce with `pnpm census` in the [mcpx](https://github.com/sameenchand/mcpx) repository. Per-server rows are in `census/data/latest.json.gz`.
