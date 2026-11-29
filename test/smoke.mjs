// Smoke test: spawn the server over stdio and exercise each tool once.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: "node",
  args: [new URL("../index.mjs", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")],
});
const client = new Client({ name: "smoke", version: "0.0.1" });
await client.connect(transport);

const tools = await client.listTools();
console.log("tools:", tools.tools.map((t) => t.name).join(", "));

const call = async (name, args) => {
  const r = await client.callTool({ name, arguments: args });
  const text = r.content?.[0]?.text ?? "";
  console.log(`\n=== ${name} ===`);
  console.log(text.slice(0, 600));
  return text;
};

await call("socrata_list_portals", {});
await call("socrata_catalog_search", { q: "311", domains: "data.cityofchicago.org", limit: 2 });
await call("socrata_list_datasets", { portal: "chicago", q: "crime", limit: 3 });
await call("socrata_dataset", { portal: "chicago", dataset: "ijzp-q8t2" });
await call("socrata_query", {
  portal: "chicago",
  dataset: "ijzp-q8t2",
  select: "primary_type,latitude,longitude",
  limit: 2,
});

await client.close();
console.log("\nsmoke OK");
