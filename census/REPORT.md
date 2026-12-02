# MCP registry census — 2026-12-02

Every remote server in the [official MCP registry](https://registry.modelcontextprotocol.io) was contacted once and checked with the same rules as `mcpx lint`. Only public metadata was read. No tools were called and no credentials were sent.

## Coverage

|  | Servers |
| --- | ---: |
| Active servers in the registry | 78,670 |
| With a remote endpoint | 54,139 (69%) |
| Contacted in this run | 54,139 |

## What happened when we connected

| Outcome | Servers | Share |
| --- | ---: | ---: |
| Answered and could be graded | 27,435 | 51% |
| Requires sign-in or an API key | 14,277 | 26% |
| Needs configuration before connecting | 5,085 | 9.4% |
| Could not be reached | 3,934 | 7.3% |
| Refused the request with a rate limit | 2,496 | 4.6% |
| Reachable, but the MCP handshake or listing failed | 741 | 1.4% |
| No answer within the time limit | 171 | 0.3% |

## Grades (27,435 servers that answered)

| Grade | Servers | Share |
| --- | ---: | ---: |
| A | 19,326 | 70% |
| B | 5,377 | 20% |
| C | 2,019 | 7.4% |
| D | 544 | 2.0% |
| F | 169 | 0.6% |

## Context cost

Estimated tokens an agent spends just loading a server's tool definitions.

|  | Tokens | Tools |
| --- | ---: | ---: |
| Median | 1,679 | 7 |
| 90th percentile | 9,441 | 31 |
| 99th percentile | 34,763 | 96 |
| Largest | 1,234,750 | 2,031 |

1,854 servers (6.8%) cost more than 10,000 tokens. 38 (0.1%) expose no tools at all.

## Most common problems

| Rule | Servers affected | Share |
| --- | ---: | ---: |
| `tool-no-required` | 19,491 | 71% |
| `tool-long-description` | 13,037 | 48% |
| `prop-no-description` | 11,070 | 40% |
| `server-high-context-cost` | 1,854 | 6.8% |
| `resource-no-description` | 806 | 2.9% |
| `prop-no-type` | 434 | 1.6% |
| `tool-empty-schema` | 384 | 1.4% |
| `prompt-arg-no-description` | 258 | 0.9% |
| `server-no-version` | 189 | 0.7% |
| `tool-name-convention` | 169 | 0.6% |
| `sec-sensitive-path` | 102 | 0.4% |
| `resource-no-mimetype` | 91 | 0.3% |
| `server-grade-f` | 87 | 0.3% |
| `sec-prompt-injection` | 44 | 0.2% |
| `server-duplicate-tools` | 31 | 0.1% |

## Security findings

157 servers (0.6%) triggered at least one security rule. These are pattern matches on tool metadata and need a human look before calling any server malicious.

| Rule | Servers | Share |
| --- | ---: | ---: |
| `sec-sensitive-path` | 102 | 0.4% |
| `sec-prompt-injection` | 44 | 0.2% |
| `sec-hidden-characters` | 10 | <0.1% |
| `sec-tool-shadowing` | 10 | <0.1% |
| `sec-hidden-padding` | 6 | <0.1% |

## Transport

| Transport | Servers | Share |
| --- | ---: | ---: |
| streamable-http | 27,388 | 100% |
| sse | 47 | 0.2% |

## Who publishes the servers

The ten largest host groups account for 10,907 of the 54,139 remote servers (20%). Some are hosting platforms shared by many authors; others are a single publisher listing many servers.

| Host group | Servers | Share |
| --- | ---: | ---: |
| `nolimit-observatory.workers.dev` | 2,365 | 4.4% |
| `pipeworx.io` | 1,936 | 3.6% |
| `usefulapi.io` | 1,743 | 3.2% |
| `apify.com` | 1,712 | 3.2% |
| `mcp.ai` | 1,122 | 2.1% |
| `vercel.app` | 508 | 0.9% |
| `cotlet.dev` | 493 | 0.9% |
| `onrender.com` | 369 | 0.7% |
| `apify.actor` | 332 | 0.6% |
| `up.railway.app` | 327 | 0.6% |

## Method and limits

- One connection attempt per server from a single location; a server that was down at that moment counts as unreachable.
- The run contacts many servers on the same host in a short time, so some rate limits are caused by the census itself.
- Failed connections are sorted into outcomes from their error text, which is approximate.
- Only the first remote endpoint of each server's latest active version was tried.
- Servers that need sign-in could not be graded, so the grades describe open servers only.
- Servers distributed only as packages (npm, PyPI, Docker) are not in this run.
- Token counts are estimates (characters / 3.5).
- Reproduce with `pnpm census` in the [mcpx](https://github.com/sameenchand/mcpx) repository. Per-server rows are in `census/data/latest.json.gz`.
