import { DB, pool } from "./client.js";
import { bootstrapSuperAdmin } from "./super-admin.js";

// The server makes the super admin when it starts; this does the same without starting it.

try {
  const outcome = await bootstrapSuperAdmin(DB, process.env);
  if (outcome === "exists") console.log("The super admin already exists");
  if (outcome === "missing_config" || outcome === "user_name_taken") process.exitCode = 1;
} finally {
  await pool.end();
}
