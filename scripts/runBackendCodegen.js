import fs from "fs-extra";
import path from "path";
import { fileURLToPath } from "url";

import { StreamingFileWriter } from "../services/ai_code/core/artifactEmitter.js";
import { generateBackendCode } from "../services/ai_code/core/modelGateway.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const scriptsDir = __dirname;
const projectRoot = path.join(__dirname, "..");

const starterDir = path.join(
  projectRoot,
  "tmp",
  "tanstack-domain-starter"
);

const outputDir = path.join(scriptsDir, "output");
const plannerFile = path.join(outputDir, "backend-planner.json");
const generatedAppDir = path.join(outputDir, "generated-app");

const generationConfig = {
  maxTokens: 65000,
  provider: "anthropic",
  modelId: "claude-sonnet-5-5",
};

const MAX_FILE_BYTES = 40 * 1024;
const MAX_CONTEXT_BYTES = 350 * 1024;

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  ".tanstack",
  ".output",
  "dist",
  "build",
  "coverage",
]);

const EXCLUDED_FILES = new Set([
  ".env",
  ".env.local",
  ".env.production",
  ".env.development",
  "id_rsa",
  "id_ed25519",
]);

const RAZORPAY_FILES = [
  "src/server/services/razorpay.server.ts",
  "src/server/services/RAZORPAY.md",
];

// Only files relevant to backend generation.
const BASE_CONTEXT_FILES = [
  "package.json",
  "prisma/schema.prisma",
  "src/server/auth.server.ts",
  "src/server/guards.server.ts",
  "src/server/auth.functions.ts",
  "src/server/services/db.server.ts",
  "src/lib/auth-client.ts",
  "src/lib/app-config.ts",
  "src/lib/auth-schema.ts",
  "src/routes/api/auth/$.ts",
  "tsconfig.json",
  "vite.config.ts",
];

async function runBackendCodegen() {
  try {
    console.log("\nStarting Backend CodeGen...\n");

    // 1. Validate starter.
    if (!(await fs.pathExists(starterDir))) {
      throw new Error(`TanStack starter not found: ${starterDir}`);
    }

    // 2. Validate Planner contract.
    if (!(await fs.pathExists(plannerFile))) {
      throw new Error(`Backend Planner JSON not found: ${plannerFile}`);
    }

    // 3. Read contract.
    const contract = await fs.readJson(plannerFile);

    if (
      !contract ||
      typeof contract !== "object" ||
      Array.isArray(contract)
    ) {
      throw new Error(
        "backend-planner.json must contain a valid JSON object."
      );
    }

    if (
      !contract.data_model ||
      !Array.isArray(contract.data_model.entities) ||
      !Array.isArray(contract.server_functions)
    ) {
      throw new Error(
        "Invalid backend contract: data_model.entities or server_functions is missing."
      );
    }

    console.log("Backend Planner JSON loaded.");
    console.log(`Entities: ${contract.data_model.entities.length}`);
    console.log(`Server functions: ${contract.server_functions.length}`);

    // 4. Prepare generated application directory.
    // Do not remove outputDir because it contains backend-planner.json.
    await fs.remove(generatedAppDir);
    await fs.ensureDir(generatedAppDir);

    // 5. Copy starter.
    await fs.copy(starterDir, generatedAppDir, {
      overwrite: true,
      errorOnExist: false,

      filter: (src) => {
        const relative = path.relative(starterDir, src);

        if (!relative) {
          return true;
        }

        const parts = relative.split(path.sep);

        return !parts.some((part) => EXCLUDED_DIRS.has(part));
      },
    });

    console.log("TanStack starter copied.");
    console.log(`Target: ${generatedAppDir}`);

    // 6. Build minimal, relevant boilerplate context.
    const boilerplateContext = await buildBoilerplateContext(
      generatedAppDir,
      contract
    );

    console.log("\nBackend CodeGen context:");
    console.log("Payment gateway required:", boilerplateContext.metadata.paymentGatewayRequired);
    console.log("Included files:", Object.keys(boilerplateContext.files));

    const writer = new StreamingFileWriter(generatedAppDir);

    // 7. Generate backend.
    await generateBackendCode({
      contract,

      projectContext: {
        framework: "TanStack Start",
        language: "TypeScript",
        orm: "Prisma",
        database: "MySQL",
        auth: "Better Auth",
        validation: "Zod",
        projectRoot: ".",
      },

      config: generationConfig,
      boilerplateContext,
      previousErrors: [],

      onChunk: (chunk) => {
        writer.feed(chunk);
        return !writer.duplicateDetected;
      },
    });

    // 8. Finalize streamed output.
    const finishResult = writer.finish();

    console.log("\n[CodeGen] Backend generation complete", {
      totalFiles: writer.filesWritten.length,
      files: writer.filesWritten.map((file) => file.path),
      truncated: finishResult.truncated,
    });

    if (finishResult.truncated) {
      throw new Error(
        "Backend CodeGen output was truncated. " +
          "Inspect the incomplete file markers and model output."
      );
    }

    if (
      !writer.filesWritten ||
      writer.filesWritten.length === 0
    ) {
      throw new Error(
        "Backend CodeGen did not generate any files. " +
          "Check the raw model response and file markers."
      );
    }

    console.log("\nBackend CodeGen completed successfully.");
    console.log("\nGenerated files:");

    writer.filesWritten.forEach((file) => {
      if (typeof file === "string") {
        console.log(`- ${file}`);
      } else {
        console.log(
          `- ${file.path || file.filePath || JSON.stringify(file)}`
        );
      }
    });

    console.log("\nOutput locations:");
    console.log(`Planner JSON: ${plannerFile}`);
    console.log(`Generated app: ${generatedAppDir}`);
  } catch (error) {
    console.error("\nBackend CodeGen failed:");
    console.error(error.stack || error.message);
    process.exitCode = 1;
  }
}

function isExcludedPath(relativePath) {
  const normalized = relativePath.split(path.sep).join("/");
  const parts = normalized.split("/");

  if (parts.some((part) => EXCLUDED_DIRS.has(part))) {
    return true;
  }

  const basename = parts[parts.length - 1];

  if (EXCLUDED_FILES.has(basename)) {
    return true;
  }

  // Exclude environment files and private keys.
  if (
    /^\.env(?:\.|$)/i.test(basename) ||
    /\.(pem|key|p12|pfx)$/i.test(basename)
  ) {
    return true;
  }

  return false;
}

function isPaymentGatewayRequired(contract) {
  return (
    Array.isArray(contract.integrations) &&
    contract.integrations.some(function (integration) {
      return (
        integration &&
        integration.name === "payment_gateway" &&
        integration.required === true
      );
    })
  );
}

async function buildBoilerplateContext(rootDir, contract) {
  const paymentGatewayRequired = isPaymentGatewayRequired(contract);

  const selectedFiles = [
    ...BASE_CONTEXT_FILES,
    ...(paymentGatewayRequired ? RAZORPAY_FILES : []),
  ];

  const files = {};
  let totalBytes = 0;

  // If payment is required, missing Razorpay files are a configuration error.
  if (paymentGatewayRequired) {
    for (const relativePath of RAZORPAY_FILES) {
      const absolutePath = path.join(rootDir, relativePath);

      if (!(await fs.pathExists(absolutePath))) {
        throw new Error(
          `Required Razorpay boilerplate file not found: ${relativePath}`
        );
      }
    }
  }

  for (const relativePath of selectedFiles) {
    const normalizedPath = relativePath.split(path.sep).join("/");

    if (isExcludedPath(normalizedPath)) {
      continue;
    }

    const absolutePath = path.resolve(rootDir, relativePath);

    // Prevent paths from escaping the boilerplate root.
    const relativeCheck = path.relative(rootDir, absolutePath);

    if (
      relativeCheck.startsWith("..") ||
      path.isAbsolute(relativeCheck)
    ) {
      continue;
    }

    if (!(await fs.pathExists(absolutePath))) {
      console.warn(`Optional context file not found: ${normalizedPath}`);
      continue;
    }

    const stat = await fs.stat(absolutePath);

    if (!stat.isFile()) {
      continue;
    }

    if (stat.size > MAX_FILE_BYTES) {
      console.warn(`Context file too large; skipped: ${normalizedPath}`);
      continue;
    }

    const content = await fs.readFile(absolutePath, "utf8");
    const contentBytes = Buffer.byteLength(content, "utf8");

    if (totalBytes + contentBytes > MAX_CONTEXT_BYTES) {
      console.warn(
        `Context size limit reached; skipped: ${normalizedPath}`
      );
      continue;
    }

    files[normalizedPath] = content;
    totalBytes += contentBytes;
  }

  const fileTree = Object.keys(files);

  return {
    root: ".",
    fileTree,
    files,

    metadata: {
      framework: "TanStack Start",
      orm: "Prisma",
      database: "MySQL",
      authentication: "Better Auth",
      validation: "Zod",
      paymentGatewayRequired,
      includedFileCount: Object.keys(files).length,
      contextBytes: totalBytes,
    },

    rules: {
      preserveExistingAuth: true,
      preserveExistingDependencies: true,
      preserveFrontendFiles: true,
      preserveEnvironmentFiles: true,
      authModelsOwnedByTemplate: true,
      useActualFileContents: true,
      includeRazorpayOnlyWhenRequired: true,
    },
  };
}

runBackendCodegen();