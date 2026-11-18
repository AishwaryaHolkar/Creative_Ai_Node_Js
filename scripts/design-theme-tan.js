
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

import { designThemeCall } from "../services/ai_code/core/modelGateway.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function buildDesignThemeInput(analysis) {
  return {
    project_title: analysis.project_title,
    project_description: analysis.project_description,
    project_archetype: analysis.project_archetype,
    domain: analysis.domain,
    target_audience: analysis.target_audience,

    core_outcome:
      analysis.mvp_scope?.core_outcome,

    global_requirements:
      analysis.global_requirements || [],

    supporting_information: {
      business_focus:
        analysis.supporting_information?.business_focus,

      product_scope:
        analysis.supporting_information?.product_scope
    }
  };
}

async function run() {
  try {
    const outputDir = path.join(__dirname, "output");

    const inputFile = path.join(
      outputDir,
      "full-stack-analysis.json"
    );

    const outputFile = path.join(
      outputDir,
      "design-theme.json"
    );

    console.log("Reading full-stack analysis...");

    const analysis = JSON.parse(
      await fs.readFile(inputFile, "utf8")
    );

    console.log("Preparing design-specific input...");

    const designInput = buildDesignThemeInput(analysis);

    console.log(
      "Generating design theme with filtered project context..."
    );

    const config = {
      modelId: "gpt-6-luna",
      provider: "openai",
    };

    const designTheme = await designThemeCall(designInput,config)

    await fs.writeFile(
      outputFile,
      JSON.stringify(designTheme, null, 2),
      "utf8"
    );

    console.log(
      `Design theme saved to ${outputFile}`
    );
  } catch (error) {
    console.error("Design theme generation failed");
    console.error(error);
    process.exit(1);
  }
}

run();
