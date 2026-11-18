
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

import { backendPlannerRequirements } from "../services/ai_code/core/modelGateway.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function run() {
  try {
    const outputDir = path.join(__dirname, "output");
    const inputFile = path.join(
      outputDir,
      "full-stack-analysis.json"
    );
    const outputFile = path.join(
      outputDir,
      "backend-planner.json"
    );

    // Ensure the output directory exists
    fs.mkdirSync(outputDir, { recursive: true });

    // Read full-stack analysis
    const fullStackAnalysis = JSON.parse(
      fs.readFileSync(inputFile, "utf8")
    );

    console.log("Starting Backend Planner...");

    // Generate backend contract
    const backendPlanner = await backendPlannerRequirements({
      fullStackAnalysis,
      config: {
        modelId: "gpt-6-luna",
        provider: "openai",
      },
    });

    // Save planner output
    fs.writeFileSync(
      outputFile,
      JSON.stringify(backendPlanner, null, 2),
      "utf8"
    );

    console.log("================================");
    console.log("Backend Planner Complete");
    console.log("================================");
    console.log("Output:", outputFile);
  } catch (err) {
    console.error("Backend Planner failed");
    console.error(err);
    process.exit(1);
  }
}

run();
