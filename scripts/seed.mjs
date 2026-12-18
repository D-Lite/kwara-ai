import { execFileSync } from "node:child_process";

if (process.env.SEED_DEMO_DATA !== "true") {
  console.log("Demo data skipped. Set SEED_DEMO_DATA=true to populate the local database.");
} else {
  execFileSync(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "d1", "execute", "DB",
    "--local", "--file=scripts/demo.sql",
  ], { stdio: "inherit" });
}
