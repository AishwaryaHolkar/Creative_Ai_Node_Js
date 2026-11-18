import fs from "fs";
import path from "path";

import { heroComposeCall } from "../services/ai_code/core/modelGateway.js";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function run() {
  try {
    const analysis = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "output", "analysis.json"),
        "utf8"
      )
    );

    const designTheme = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "output", "design-theme.json"),
        "utf8"
      )
    );

    const heroComposition = await heroComposeCall(
      analysis,
      designTheme
    );

    fs.writeFileSync(
      path.join(__dirname, "output", "hero-composition.json"),
      JSON.stringify(heroComposition, null, 2)
    );

    console.log("✅ Hero composition generated successfully.");
  } catch (err) {
    console.error("❌ Hero composition generation failed.");
    console.error(err);
    process.exit(1);
  }
}

run();