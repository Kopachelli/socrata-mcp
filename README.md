# socrata-mcp

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-kopachelli-socrata-mcp-fd2c4a58/badge.svg)](https://www.tensorblock.co/mcp/servers/github-kopachelli-socrata-mcp-fd2c4a58)

[![socrata MCP server](https://mcprush.com/badge/kopachelli-socrata-mcp/card.svg)](https://mcprush.com/to/kopachelli-socrata-mcp?ref=badge)
[![npm](https://img.shields.io/npm/v/socrata-mcp)](https://www.npmjs.com/package/socrata-mcp)
[![Glama](https://glama.ai/mcp/servers/Kopachelli/socrata-mcp/badges/score.svg)](https://glama.ai/mcp/servers/Kopachelli/socrata-mcp)
[![M8ven Score](https://m8ven.ai/badge/mcp/kopachelli-socrata-mcp-2x7p66?v=ba42a9d1d81d083b996ed31e5f018319)](https://m8ven.ai/mcp/kopachelli-socrata-mcp-2x7p66?s=readme)

Free MCP server for **Socrata open-data portals** — the `.gov` data platforms that publish 311 service requests, crime statistics, city budgets, building permits, business licenses, and thousands more datasets.

88 portals covered, including Chicago, New York, Austin, Calgary, CDC, and many more. All upstream APIs are free and keyless — **no accounts, no API keys, no payments**.

## Tools

| Tool | What it does |
|---|---|
| `socrata_list_portals` | List all 88 covered portal domains |
| `socrata_catalog_search` | Search datasets by keyword across one or all Socrata portals |
| `socrata_list_datasets` | List datasets published by one portal (paginated, keyword filter) |
| `socrata_dataset` | Dataset metadata: columns, types, descriptions, row counts |
| `socrata_query` | Run a SoQL query (`$select`, `$where`, `$order`, `$limit`, `$offset`, `$q`) |

## Install

```sh
npm install -g socrata-mcp
```

## Configure your agent

**Claude Desktop / Cursor / any MCP client (stdio):**

```json
{
  "mcpServers": {
    "socrata": {
      "command": "npx",
      "args": ["-y", "socrata-mcp"]
    }
  }
}
```

## Example workflow

1. `socrata_catalog_search({ q: "311 requests", domains: "data.cityofchicago.org" })` → find dataset id `v6vf-nfxy`
2. `socrata_dataset({ portal: "chicago", dataset: "v6vf-nfxy" })` → inspect columns
3. `socrata_query({ portal: "chicago", dataset: "v6vf-nfxy", where: "sr_type='POTHOLE'", limit: 50 })` → rows

Portal names are forgiving — `"chicago"`, `"Chicago"`, or the full domain `data.cityofchicago.org` all resolve.

## Notes

- Always pass a `limit` on `socrata_query` — Socrata truncates large result sets and unbounded queries can time out.
- Dataset ids look like `ijzp-q8t2` — get them from `socrata_catalog_search` or `socrata_list_datasets`, not by guessing.
- This server talks to the public SODA API directly. A paid curated fleet with x402 payments exists separately (see `x402-mcp`) for callers who want hosted, cached endpoints.

## Also on the marketplaces

- **mcprush**: [socrata-mcp](https://mcprush.com/kopachelli/socrata-mcp) — hosted and reviewed listing
- Companion skills: **SODA Query Cheatsheet** (free) and **ArcGIS Open Data Portals API** on [Agensi](https://agensi.io) — search "Kopachelli"
