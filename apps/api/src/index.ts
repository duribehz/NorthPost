import { app } from "./app";
import { DB } from "./infrastructure/database/client.js";
import { bootstrapSuperAdmin } from "./infrastructure/database/super-admin.js";

const port = Number(process.env.PORT ?? 3000);

await bootstrapSuperAdmin(DB, process.env);

Bun.serve({
  port,
  fetch: app.fetch,
});

console.log(`NorthPost API listening on http://localhost:${port}`);
