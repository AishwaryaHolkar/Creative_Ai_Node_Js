import fs from "fs-extra";
import path from "path";

import { StreamingFileWriter } from "../../core/artifactEmitter.js";

import { generateBackendCode } from "../../core/modelGateway.js";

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

const NATIVE_INTEGRATION_FILES = {
  authentication: ["src/server/auth.server.ts", "src/server/auth.functions.ts"],

  file_upload: ["src/server/services/storage.server.ts"],

  payment_gateway: [
    "src/server/services/razorpay.server.ts",
    "src/server/services/RAZORPAY.md",
  ],
};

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

function validateContract(contract) {
  if (!contract || typeof contract !== "object" || Array.isArray(contract)) {
    throw new Error("Backend Planner must provide a valid contract object.");
  }

  if (
    !contract.data_model ||
    !Array.isArray(contract.data_model.entities) ||
    !Array.isArray(contract.server_functions)
  ) {
    throw new Error(
      "Invalid backend contract: data_model.entities or server_functions is missing.",
    );
  }
}

function isExcludedPath(relativePath) {
  const normalized = relativePath.split(path.sep).join("/");
  const parts = normalized.split("/");
  const basename = parts[parts.length - 1];

  if (parts.some((part) => EXCLUDED_DIRS.has(part))) {
    return true;
  }

  if (EXCLUDED_FILES.has(basename)) {
    return true;
  }

  if (
    /^\.env(?:\.|$)/i.test(basename) ||
    /\.(pem|key|p12|pfx)$/i.test(basename)
  ) {
    return true;
  }

  return false;
}

function isNativeIntegrationRequired(contract, name) {
  return (
    Array.isArray(contract.native_integrations) &&
    contract.native_integrations.some(
      (integration) =>
        integration &&
        integration.name === name &&
        integration.required === true,
    )
  );
}

/**
 * Read actual existing project files for LLM context.
 */
export async function buildBoilerplateContext(rootDir, contract) {
  const requiredNativeIntegrations = (
    contract.native_integrations || []
  ).filter((integration) => integration && integration.required === true);

  const requiredExternalIntegrations = (
    contract.external_integrations || []
  ).filter((integration) => integration && integration.required === true);

  // Collect reusable starter files for required native integrations.
  const selectedNativeFiles = [
    ...new Set(
      requiredNativeIntegrations.flatMap(
        (integration) => NATIVE_INTEGRATION_FILES[integration.name] || [],
      ),
    ),
  ];

  const selectedFiles = [...BASE_CONTEXT_FILES, ...selectedNativeFiles];

  const files = {};
  let totalBytes = 0;

  // Required native starter files must exist.
  for (const relativePath of selectedNativeFiles) {
    const absolutePath = path.join(rootDir, relativePath);

    if (!(await fs.pathExists(absolutePath))) {
      throw new Error(
        `Required native integration boilerplate file not found: ${relativePath}`,
      );
    }
  }

  for (const relativePath of selectedFiles) {
    const normalizedPath = relativePath.split(path.sep).join("/");

    if (isExcludedPath(normalizedPath)) {
      continue;
    }

    const absolutePath = path.resolve(rootDir, relativePath);

    const relativeCheck = path.relative(rootDir, absolutePath);

    if (
      relativeCheck === ".." ||
      relativeCheck.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativeCheck)
    ) {
      continue;
    }

    if (!(await fs.pathExists(absolutePath))) {
      console.warn(
        `[Backend CodeGen] Optional context file missing: ${normalizedPath}`,
      );

      continue;
    }

    const stat = await fs.stat(absolutePath);

    if (!stat.isFile()) {
      continue;
    }

    if (stat.size > MAX_FILE_BYTES) {
      console.warn(
        `[Backend CodeGen] Context file too large; skipped: ${normalizedPath}`,
      );

      continue;
    }

    const content = await fs.readFile(absolutePath, "utf8");

    const contentBytes = Buffer.byteLength(content, "utf8");

    if (totalBytes + contentBytes > MAX_CONTEXT_BYTES) {
      console.warn(
        `[Backend CodeGen] Context limit reached; skipped: ${normalizedPath}`,
      );

      continue;
    }

    files[normalizedPath] = content;
    totalBytes += contentBytes;
  }

  return {
    root: ".",

    fileTree: Object.keys(files),

    files,

    metadata: {
      framework: "TanStack Start",
      orm: "Prisma",
      database: "MySQL",
      authentication: "Better Auth",

      requiredNativeIntegrations: requiredNativeIntegrations.map(
        (integration) => integration.name,
      ),

      requiredExternalIntegrations: requiredExternalIntegrations.map(
        (integration) => ({
          name: integration.name,
          provider: integration.provider,
          mode: integration.mode,
        }),
      ),

      paymentGatewayRequired: isNativeIntegrationRequired(
        contract,
        "payment_gateway",
      ),

      fileUploadRequired: isNativeIntegrationRequired(contract, "file_upload"),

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

      includeNativeIntegrationFilesOnlyWhenRequired: true,
      generateExternalIntegrationsFromContract: true,
    },
  };
}

/**
 * Backend CodeGen pipeline stage.
 *
 * IMPORTANT:
 * - Never deletes generatedAppDir.
 * - Copies starter only when explicitly requested and the directory is absent.
 * - Existing project files remain available to subsequent LLM stages.
 *
 * Input:
 * {
 *   contract,
 *   starterDir,
 *   generatedAppDir,
 *   initializeProject: false
 * }
 */
export async function backendCodegenStage({
  contract,
  starterDir,
  generatedAppDir,
  initializeProject = false,
}) {
  validateContract(contract);

  if (!generatedAppDir) {
    throw new Error("Backend CodeGen requires generatedAppDir.");
  }

  const projectRoot = path.resolve(generatedAppDir);

  if (starterDir) {
    const resolvedStarterDir = path.resolve(starterDir);

    if (projectRoot === resolvedStarterDir) {
      throw new Error(
        "Starter directory and generated project directory must be different.",
      );
    }
  }

  // Initialize the project only when explicitly requested.
  if (initializeProject) {
    if (!starterDir) {
      throw new Error("starterDir is required when initializeProject is true.");
    }

    const resolvedStarterDir = path.resolve(starterDir);

    if (!(await fs.pathExists(resolvedStarterDir))) {
      throw new Error(`TanStack starter not found: ${resolvedStarterDir}`);
    }

    // Never overwrite an existing project during initialization.
    if (await fs.pathExists(projectRoot)) {
      throw new Error(
        `Project directory already exists; refusing to overwrite it: ${projectRoot}`,
      );
    }

    await fs.ensureDir(path.dirname(projectRoot));

    await fs.copy(resolvedStarterDir, projectRoot, {
      overwrite: false,
      errorOnExist: false,

      filter: (src) => {
        const relative = path.relative(resolvedStarterDir, src);

        if (!relative) {
          return true;
        }

        return !relative
          .split(path.sep)
          .some((part) => EXCLUDED_DIRS.has(part));
      },
    });
  }

  // On normal CodeGen calls, use the existing project directory.
  if (!(await fs.pathExists(projectRoot))) {
    throw new Error(
      `Generated project directory not found: ${projectRoot}. Initialize the project before running CodeGen.`,
    );
  }

  console.log("[Pipeline] Starting Backend CodeGen...");
  console.log("[Pipeline] Project directory:", projectRoot);
  console.log("[Pipeline] Entities:", contract.data_model.entities.length);
  console.log("[Pipeline] Server functions:", contract.server_functions.length);

  const boilerplateContext = await buildBoilerplateContext(
    projectRoot,
    contract,
  );

  

  console.log(
    "[Pipeline] Required native integrations:",
    boilerplateContext.metadata.requiredNativeIntegrations,
  );

  console.log(
    "[Pipeline] Required external integrations:",
    boilerplateContext.metadata.requiredExternalIntegrations,
  );

  
  const writer = new StreamingFileWriter(projectRoot);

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

  const finishResult = writer.finish();

  if (finishResult.truncated) {
    throw new Error(
      "Backend CodeGen output was truncated. Inspect model output and incomplete files.",
    );
  }

  if (!writer.filesWritten || writer.filesWritten.length === 0) {
    throw new Error("Backend CodeGen did not generate any files.");
  }

  console.log("[Pipeline] Backend CodeGen completed.", {
    totalFiles: writer.filesWritten.length,
    files: writer.filesWritten.map((file) =>
      typeof file === "string" ? file : file.path || file.filePath || "unknown",
    ),
  });

  return {
    generatedAppDir: projectRoot,
    filesWritten: writer.filesWritten,
    boilerplateContext,
  };
}
