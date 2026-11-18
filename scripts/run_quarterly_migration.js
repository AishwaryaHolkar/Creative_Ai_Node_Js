import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import db from "../config/db.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigration() {
  console.log("Starting Quarterly Pricing & Credits Migration...");
  const sqlFilePath = path.join(__dirname, "migration_quarterly_pricing_and_credits.sql");
  const sqlContent = fs.readFileSync(sqlFilePath, "utf8");

  // Remove full line comments and block comments first
  const noComments = sqlContent
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  // Split by semicolon
  const statements = noComments
    .split(";")
    .map((stmt) => stmt.trim())
    .filter((stmt) => stmt.length > 0);

  console.log(`Found ${statements.length} SQL statements to execute.`);

  for (let i = 0; i < statements.length; i++) {
    const cleanedSql = statements[i];
    if (!cleanedSql) continue;

    try {
      console.log(`\nExecuting Step ${i + 1}...`);
      await db.query(cleanedSql);
      console.log(`Step ${i + 1} completed.`);
    } catch (err) {
      console.error(`Step ${i + 1} failed:`, err.message);
      if (!err.message.includes("Duplicate") && !err.message.includes("already exists")) {
        console.warn("Continuing with remaining steps...");
      }
    }
  }

  console.log("\n==============================================");
  console.log("Migration completed! Verifying Database State:");
  console.log("==============================================");

  const activeSubs = await db.query(
    "SELECT id, plan_key, plan_name, amount, billing_interval, is_active FROM subscription_plans WHERE is_active = 1"
  );
  console.log("\nActive Subscription Plans:", JSON.stringify(activeSubs, null, 2));

  const activeCreditPlans = await db.query(
    "SELECT id, credit_plan_key, plan_name, plan_source_type, credit_points, amount_inr, is_active FROM credit_plans WHERE is_active = 1"
  );
  console.log("\nActive Credit Plans & Top-ups:", JSON.stringify(activeCreditPlans, null, 2));

  const actionCosts = await db.query(
    "SELECT action_key, credits_required FROM credit_action_costs WHERE action_key IN ('NEW_PROJECT_GENERATION', 'PROJECT_CUSTOMIZATION', 'DEPLOYMENT_SETUP', 'DOWNLOAD_PROJECT')"
  );
  console.log("\nAction Costs:", JSON.stringify(actionCosts, null, 2));

  process.exit(0);
}

runMigration().catch((err) => {
  console.error("Migration execution failed:", err);
  process.exit(1);
});
