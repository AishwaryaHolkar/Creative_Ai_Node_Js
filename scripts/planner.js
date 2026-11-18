import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

import { plannerRequirements } from "../services/ai_code/core/modelGateway.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function run() {
  try {
    const outputDir = path.join(__dirname, "output");

    await fs.mkdir(outputDir, { recursive: true });

    // 👇 Yahan apna prompt paste kar dena
    const userPrompt = `
Build a graphic design portfolio website using all seven uploaded images as both portfolio projects and visual assets throughout the site.

User-provided assets:
- id: e8523dd6-5cf1-4c27-a518-6cc7d0694f1f
  type: image
  purpose: Use as a portfolio project and site visual.
  url: https://api.creativethoughts.ai/assets/chat/T4u41H_V0fh5IlxlAAMi/Orange_20261005_115214_0000-1791526260962-186849834.png
- id: 687d2cdc-b4a8-42c9-a813-688cf1970376
  type: image
  purpose: Use as a portfolio project and site visual.
  url: https://api.creativethoughts.ai/assets/chat/T4u41H_V0fh5IlxlAAMi/Branding_design_20261002_182907_0000-1791526276702-379799705.png
- id: 097ce360-c57f-482f-a1be-dc912e82aee9
  type: image
  purpose: Use as a portfolio project and site visual.
  url: https://api.creativethoughts.ai/assets/chat/T4u41H_V0fh5IlxlAAMi/IMG-20260925-WA0023-1791526316416-957104103.jpg
- id: f8a15f33-6097-42e4-ac6f-81ed20e90e68
  type: image
  purpose: Use as a portfolio project and site visual.
  url: https://api.creativethoughts.ai/assets/chat/T4u41H_V0fh5IlxlAAMi/IMG-20260925-WA0012-1791526317276-166341588.jpg
- id: 88c9d67b-caa6-4123-b283-e2ffeaf4bef4
  type: image
  purpose: Use as a portfolio project and site visual.
  url: https://api.creativethoughts.ai/assets/chat/T4u41H_V0fh5IlxlAAMi/1790767225555-1791526325452-630496048.png
- id: eced0326-f61e-44ce-a1d3-8e5c21c312f2
  type: image
  purpose: Use as a portfolio project and site visual.
  url: https://api.creativethoughts.ai/assets/chat/T4u41H_V0fh5IlxlAAMi/1790690345840-1791526344671-948980111.png
- id: 9b95f21a-e66a-4fe2-b8d9-1391e36b4ab4
  type: image
  purpose: Use as a portfolio project and site visual.
  url: https://api.creativethoughts.ai/assets/chat/T4u41H_V0fh5IlxlAAMi/1791043932828-1791526368512-931654532.png
    `;

    const analysis = await plannerRequirements({
      userPrompt,
      config: {
        modelId: "claude-sonnet-5-5",
        provider: "anthropic",
      },
    });

    const outputFile = path.join(
      outputDir,
      "analysis.json"
    );

    await fs.writeFile(
      outputFile,
      JSON.stringify(analysis, null, 2),
      "utf8"
    );

    console.log("================================");
    console.log("Planner Complete");
    console.log("================================");
    console.log("Output:", outputFile);
  } catch (err) {
    console.error("Planner failed");
    console.error(err);
    process.exit(1);
  }
}

run();