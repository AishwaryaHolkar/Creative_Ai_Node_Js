import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

import { designThemeCall } from "../services/ai_code/core/modelGateway.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function run() {
  try {
    const outputDir = path.join(__dirname, "output");

    const inputFile = path.join(
      outputDir,
      "analysis.json"
    );

    const outputFile = path.join(
      outputDir,
      "design-theme.json"
    );

    console.log("Reading analysis composition...");

    const implementationPlan = JSON.parse(
      await fs.readFile(inputFile, "utf8")
    );

    console.log("Generating design theme...");

    const designTheme =
      await designThemeCall(implementationPlan ,{
        modelId: "gpt-6-luna",
        provider: "openai",
      });

    await fs.writeFile(
      outputFile,
      JSON.stringify(designTheme, null, 2),
      "utf8"
    );

    console.log(
      `✅ Design theme saved to ${outputFile}`
    );
  } catch (error) {
    console.error(
      "❌ Design theme generation failed"
    );
    console.error(error);
    process.exit(1);
  }
}

run();