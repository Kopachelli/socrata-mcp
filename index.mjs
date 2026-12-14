#!/usr/bin/env node
// socrata-mcp — free MCP server for Socrata open-data portals.
//
// Covers 88 Socrata domains (city/county/state .gov portals: 311 requests,
// crime, budgets, permits, business licenses) plus the cross-portal catalog
// API. All upstream APIs are free and keyless — no accounts, no payments.
//
// Tools:
//   socrata_list_portals    — the 88 covered domains
//   socrata_catalog_search  — search datasets across portals (api.us.socrata.com)
//   socrata_list_datasets   — datasets published by one portal
//   socrata_dataset         — metadata + columns for one dataset
//   socrata_query           — run a SoQL query against a dataset

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const PORTALS = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "portals.json"), "utf8")
);
const PORTAL_NAMES = Object.keys(PORTALS);
const CATALOG_URL = "https://api.us.socrata.com/api/catalog/v1";

const UA = { "User-Agent": "socrata-mcp/0.1.0 (+https://github.com/Kopachelli)" };

function errText(e) {
  return `Error: ${e?.message ?? String(e)}`;
}

function jsonResult(obj) {
  return { content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] };
}

function textResult(text) {
  return { content: [{ type: "text", text }] };
}

async function getJson(url) {
  const res = await fetch(url, { headers: UA });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${new URL(url).host}: ${text.slice(0, 500)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

// Resolve a portal name or domain to its Socrata domain.
function resolveDomain(input) {
  const key = String(input).trim().toLowerCase();
  if (PORTALS[key]) return PORTALS[key].d;
  if (/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(key)) return key; // already a domain
  const hit = PORTAL_NAMES.find((n) => n.includes(key));
  if (hit) return PORTALS[hit].d;
  throw new Error(
    `Unknown portal "${input}". Use socrata_list_portals for valid names, or pass a domain like data.cityofchicago.org.`
  );
}

const server = new McpServer({
  name: "socrata-mcp",
  version: "0.1.0",
});

server.registerTool(
  "socrata_list_portals",
  {
    description:
      "List the 88 Socrata open-data portals covered by this server (city, county, state .gov domains publishing 311, crime, budgets, permits, licenses and more).",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {},
  },
  async () => {
    const rows = PORTAL_NAMES.map((n) => ({ portal: n, domain: PORTALS[n].d }));
    return jsonResult({ count: rows.length, portals: rows });
  }
);

server.registerTool(
  "socrata_catalog_search",
  {
    description:
      "Search Socrata datasets by keyword across one or more portals, or across all of Socrata. Returns dataset ids, names, descriptions and portal domains — use the results with socrata_query.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      q: z.string().describe("Search keywords, e.g. '311 requests', 'building permits', 'crime'"),
      domains: z
        .string()
        .optional()
        .describe("Comma-separated Socrata domains to restrict to, e.g. data.cityofchicago.org,data.ny.gov. Omit to search all Socrata."),
      limit: z.number().int().min(1).max(100).optional().describe("Max results (default 10)"),
    },
  },
  async ({ q, domains, limit }) => {
    try {
      const params = new URLSearchParams({ q, limit: String(limit ?? 10) });
      if (domains) params.set("domains", domains);
      const data = await getJson(`${CATALOG_URL}?${params}`);
      const results = (data.results ?? []).map((r) => ({
        id: r.resource?.id,
        name: r.resource?.name,
        description: (r.resource?.description ?? "").slice(0, 300),
        domain: r.metadata?.domain,
        type: r.resource?.type,
        updated: r.resource?.updatedAt,
      }));
      return jsonResult({ count: results.length, results });
    } catch (e) {
      return textResult(errText(e));
    }
  }
);

server.registerTool(
  "socrata_list_datasets",
  {
    description:
      "List datasets published by one Socrata portal (paginated). Use to discover what data a city/county publishes before querying it.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      portal: z.string().describe("Portal name (e.g. 'chicago') or domain (e.g. data.cityofchicago.org)"),
      limit: z.number().int().min(1).max(1000).optional().describe("Max results (default 100)"),
      offset: z.number().int().min(0).optional().describe("Result offset for pagination"),
      q: z.string().optional().describe("Optional keyword filter on dataset name/description"),
    },
  },
  async ({ portal, limit, offset, q }) => {
    try {
      const domain = resolveDomain(portal);
      const params = new URLSearchParams({
        limit: String(limit ?? 100),
        offset: String(offset ?? 0),
      });
      if (q) params.set("q", q);
      const data = await getJson(`https://${domain}/api/views.json?${params}`);
      const rows = (Array.isArray(data) ? data : []).map((v) => ({
        id: v.id,
        name: v.name,
        columns: v.columns?.length ?? 0,
        rowsUpdatedAt: v.rowsUpdatedAt,
        description: (v.description ?? "").slice(0, 200),
      }));
      return jsonResult({ domain, count: rows.length, datasets: rows });
    } catch (e) {
      return textResult(errText(e));
    }
  }
);

server.registerTool(
  "socrata_dataset",
  {
    description:
      "Get metadata for one Socrata dataset: column names/types/descriptions, row counts and update frequency. Call this before socrata_query to learn the schema.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      portal: z.string().describe("Portal name or domain"),
      dataset: z.string().describe("Dataset id (e.g. 'ijzp-q8t2' for Chicago crimes)"),
    },
  },
  async ({ portal, dataset }) => {
    try {
      const domain = resolveDomain(portal);
      const data = await getJson(`https://${domain}/api/views/${dataset}.json`);
      return jsonResult({
        domain,
        id: data.id,
        name: data.name,
        description: data.description,
        columns: (data.columns ?? []).map((c) => ({
          fieldName: c.fieldName,
          name: c.name,
          dataTypeName: c.dataTypeName,
          description: c.description,
        })),
        rowsUpdatedAt: data.rowsUpdatedAt,
        viewLastModified: data.viewLastModified,
        pageViews: { lastWeek: data.pageViews?.lastWeek, lastMonth: data.pageViews?.lastMonth },
      });
    } catch (e) {
      return textResult(errText(e));
    }
  }
);

server.registerTool(
  "socrata_query",
  {
    description:
      "Run a SoQL query against a Socrata dataset. Returns JSON rows. Supports $select, $where, $order, $limit, $offset, $q (full-text). Always set a $limit — unbounded queries on large datasets will be truncated or time out.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
    inputSchema: {
      portal: z.string().describe("Portal name or domain"),
      dataset: z.string().describe("Dataset id (e.g. 'ijzp-q8t2')"),
      select: z.string().optional().describe("Columns to return, e.g. 'primary_type,latitude,longitude'"),
      where: z.string().optional().describe("SoQL filter, e.g. \"primary_type='THEFT' AND date > '2024-01-01T00:00:00'\""),
      order: z.string().optional().describe("Sort, e.g. 'date DESC'"),
      limit: z.number().int().min(1).max(50000).optional().describe("Max rows (default 100, max 50000)"),
      offset: z.number().int().min(0).optional().describe("Row offset for pagination"),
      q: z.string().optional().describe("Full-text search across the dataset"),
    },
  },
  async ({ portal, dataset, select, where, order, limit, offset, q }) => {
    try {
      const domain = resolveDomain(portal);
      const params = new URLSearchParams();
      if (select) params.set("$select", select);
      if (where) params.set("$where", where);
      if (order) params.set("$order", order);
      params.set("$limit", String(limit ?? 100));
      if (offset) params.set("$offset", String(offset));
      if (q) params.set("$q", q);
      const url = `https://${domain}/resource/${dataset}.json?${params}`;
      const data = await getJson(url);
      const rows = Array.isArray(data) ? data : [];
      return jsonResult({
        domain,
        dataset,
        count: rows.length,
        truncated: rows.length >= (limit ?? 100),
        rows,
      });
    } catch (e) {
      return textResult(errText(e));
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
