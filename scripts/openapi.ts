/** Writes docs/openapi.json and docs/API.md from the endpoints the server really registers. */
import { mkdirSync, writeFileSync } from "node:fs";
import { z } from "zod";
import "../src/server/api";
import { endpoints } from "../src/server/endpoint";
const perm = (a: unknown) => a === "public" ? "Anyone" : a === "guest" ? "Signed-in guest" : a === "staff" ? "Any staff login" : [a].flat().map((x) => `\`${x}\``).join(" or ");
const paths: Record<string, Record<string, unknown>> = {}, tags = new Map<string, string[]>();
for (const e of endpoints) {
  const path = e.path.replace(/:(\w+)/g, "{$1}"), params = [...e.path.matchAll(/:(\w+)/g)].map((m) => ({ name: m[1], in: "path", required: true, schema: { type: "string" } }));
  const schema = e.body && z.toJSONSchema(e.body, { io: "input", unrepresentable: "any", target: "openapi-3.0" });
  (paths[path] ??= {})[e.method.toLowerCase()] = { tags: [e.tag], summary: e.summary, description: `Access: ${perm(e.auth)}.${e.rate ? ` Limit: ${e.rate[0]} calls per ${e.rate[1]} seconds per address.` : ""}`, parameters: params, ...(schema && { requestBody: { required: true, content: { "application/json": { schema } } } }), responses: { 200: { description: "Done" }, ...(e.auth !== "public" && { 401: { description: "Not signed in" }, 403: { description: "Not allowed for this role" } }), ...(schema && { 422: { description: "A field is not valid. See fields" } }) }, ...(e.auth !== "public" && { security: [{ session: [] }] }) };
  const props = (schema as any)?.properties ?? {}, req = new Set((schema as any)?.required ?? []);
  tags.set(e.tag, [...(tags.get(e.tag) ?? []), `| \`${e.method} ${path}\` | ${e.summary.replace(/\|/g, "/")} | ${perm(e.auth)} | ${Object.keys(props).map((k) => k + (req.has(k) ? "*" : "")).join(", ") || "none"} |`]);
}
mkdirSync("docs", { recursive: true });
writeFileSync("docs/openapi.json", JSON.stringify({ openapi: "3.0.3", info: { title: "Amin International Hotel API", version: "1.0.0" }, servers: [{ url: "/api/v1" }], components: { securitySchemes: { session: { type: "apiKey", in: "cookie", name: "aih_session" } } }, paths }, null, 1));
writeFileSync("docs/API.md", `# API\n\nMade from the code by \`npm run docs:api\`. Do not edit by hand. The full field rules are in [openapi.json](openapi.json).\n\n- Every address starts with \`/api/v1\`. Bodies and answers are JSON.\n- Sign-in is a secure cookie set by \`POST /auth/login\`. There are no API keys.\n- Anything that changes data must come from the hotel's own website. Only payment webhooks are exempt, and those must be signed.\n- Errors look like \`{ "error": "code", "message": "text for people", "fields": { "email": "why" } }\`. The codes used are 400, 401, 403, 404, 405, 409 (someone got there first), 422 (a field is wrong), 429 (too many) and 500.\n- Money is text with two decimals, such as \`"2530.00"\`. Dates are \`YYYY-MM-DD\` in Ethiopian time.\n- An asterisk marks a required field.\n\n${endpoints.length} endpoints.\n\n${[...tags].map(([t, r]) => `## ${t}\n\n| Endpoint | What it does | Who | Fields |\n|---|---|---|---|\n${r.join("\n")}`).join("\n\n")}\n`);
console.log(`${endpoints.length} endpoints written to docs/API.md and docs/openapi.json`);
process.exit(0);
