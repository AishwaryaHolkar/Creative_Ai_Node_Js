import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

import { fullStackPlannerRequirements } from "../services/ai_code/core/modelGateway.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function run() {
  try {
    const outputDir = path.join(__dirname, "output");

    await fs.mkdir(outputDir, { recursive: true });

    // Yahan apna project prompt paste karna
    const userPrompt = `
Build Zomato, a premium full-stack food delivery platform focused on a fast and delightful ordering experience. Include restaurant discovery, curated menus, smart search, personalized recommendations, a seamless cart, secure checkout with online payments and cash on delivery, real-time order tracking, favorites, user profiles, notifications, and order history. Use the Berry Atelier color theme and prioritize a modern, intuitive interface, a polished user experience, excellent performance, and scalable architecture. Provide a real backend, database, APIs, and functional server-side features.
    `;

    const analysis = await fullStackPlannerRequirements({
      userPrompt,
      config: {
        modelId: "claude-sonnet-5-5",
        provider: "anthropic",
      },
    });

    const outputFile = path.join(
      outputDir,
      "full-stack-analysis.json"
    );

    await fs.writeFile(
      outputFile,
      JSON.stringify(analysis, null, 2),
      "utf8"
    );

    console.log("================================");
    console.log("Full Stack Analyzer Complete");
    console.log("================================");
    console.log("Output:", outputFile);
  } catch (err) {
    console.error("Full Stack Analyzer failed");
    console.error(err);
    process.exit(1);
  }
}

run();