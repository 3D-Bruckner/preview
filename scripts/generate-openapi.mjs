// npm run generate: writes openapi.json, the REST table's OpenAPI document (next-app-kit/openapi). With --check (CI) it writes nothing and
// fails when the committed file differs; backend/rest.test.ts checks the same.
import { fileURLToPath } from "node:url";
import { openApiFile } from "next-app-kit/openapi";

const check = process.argv.includes("--check");
const current = await openApiFile({ root: fileURLToPath(new URL("..", import.meta.url)), check });
if (current) console.log(check ? "openapi.json is current" : "wrote openapi.json");
else {
  console.error("openapi.json differs from the REST table: run npm run generate and commit it");
  process.exitCode = 1;
}
