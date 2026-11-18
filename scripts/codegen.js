import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import crypto from "crypto";
import { generateCode } from "../services/ai_code/core/modelGateway.js";
import {
  StreamingFileWriter,
  createProjectStructure,
} from "../services/ai_code/core/artifactEmitter.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function run() {
  try {
    const outputDir = path.join(__dirname, "output");

    const applicationPlan = JSON.parse(
      await fs.readFile(
        path.join(outputDir, "section-composition.json"),
        "utf8"
      )
    );

    const designTheme = JSON.parse(
      await fs.readFile(
        path.join(outputDir, "design-theme.json"),
        "utf8"
      )
    );

    const projectId = crypto.randomUUID();

    const projectRoot = path.join(
      outputDir,
      `generated-project-${projectId}`
    );

    console.log("Creating project structure...",projectId);

    createProjectStructure(projectRoot);

    const writer = new StreamingFileWriter(projectRoot);

    await generateCode({
      applicationPlan,
      designTheme,
      config: {
        modelId: "gpt-5.6-terra",
        provider: "openai",
        maxTokens: 50000,
      },
      onChunk(chunk) {
        writer.feed(chunk);
      },
    });

    const result = writer.finish();

    console.log("\n=========================");
    console.log("Generation Complete");
    console.log("=========================");
    console.log(
      "Files Written:",
      writer.filesWritten.length
    );
    console.log(
      "Duplicate Detected:",
      writer.duplicateDetected
    );
    console.log("Truncated:", result.truncated);

    if (result.truncated) {
      console.warn(
        `Incomplete file: ${result.filePath}`
      );
    }
  } catch (err) {
    console.error("Generation failed");
    console.error(err);
    process.exit(1);
  }
}

run();