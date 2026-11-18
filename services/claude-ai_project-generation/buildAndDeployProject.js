import fs from "fs/promises";
import path from "path";
import { execFile } from "child_process";
import { fileURLToPath } from "url";
import { promisify } from "util";
import { runReactBuild } from "../build/runReactBuild.js";
import { updateSecureData, getSecureData } from "../../models/common.js";
import { getProjectWorkDir } from "./getProjectWorkDir.js";
import { installProjectDependencies } from "./installProjectDependencies.js";
import { deployClaudeReactBuild } from "./deployClaudeReactBuild.js";
import { callRepairBuildApi } from "./callRepairBuildApi.js";
import { insertBuildErrorReport } from ".././../models/buildErrorReport.model.js";

const execFileAsync = promisify(execFile);
const SYNTAX_SCAN_MAX_BUFFER = 10 * 1024 * 1024;
const currentDir = path.dirname(fileURLToPath(import.meta.url));
const syntaxScannerPath = path.resolve(
  currentDir,
  "scanError.js",
);

const viteConfigFiles = [
  "vite.config.js",
  "vite.config.mjs",
  "vite.config.ts",
  "vite.config.mts"
];

const sourceExtensions = new Set([".js", ".jsx", ".ts", ".tsx"]);

function buildPreviewUrl(previewPath) {
  const baseUrl = String(process.env.BASE_URL || "").trim().replace(/\/+$/, "");
  const normalizedPreviewPath = `/${String(previewPath || "")
    .trim()
    .replace(/^\/+/, "")}`;

  if (!baseUrl) {
    return normalizedPreviewPath;
  }

  return `${baseUrl}${normalizedPreviewPath}`;
}

function normalizePreviewId(previewId) {
  return String(previewId || "").trim();
}

function parseSyntaxScanOutput(stdout = "") {
  const rawOutput = String(stdout || "").trim();

  if (!rawOutput) {
    throw new Error("Syntax scanner returned empty output");
  }

  try {
    return JSON.parse(rawOutput);
  } catch (error) {
    const parseError = new Error("Syntax scanner returned invalid JSON");
    parseError.cause = error;
    parseError.stdout = rawOutput;
    throw parseError;
  }
}

async function runSyntaxScan(workDir, { project_uuid, templateId, previewId }) {
  const srcDir = path.join(workDir, "src");

  console.log("buildAndDeployProject: running syntax scan");

  let stdout = "";
  let stderr = "";

  try {
    const result = await execFileAsync(
      process.execPath,
      [syntaxScannerPath, srcDir, "--json"],
      {
        cwd: workDir,
        maxBuffer: SYNTAX_SCAN_MAX_BUFFER,
      },
    );

    stdout = result.stdout;
    stderr = result.stderr;
  } catch (error) {
    console.error("buildAndDeployProject: syntax scan failed", {
      project_uuid,
      templateId,
      previewId,
      stdout: String(error?.stdout || ""),
      stderr: String(error?.stderr || ""),
      stdout: String(error?.stdout || ""),
      stderr: String(error?.stderr || ""),
      message: error?.message,
    });

    return {
      skipped: true,
      reason: "execution_failed",
      stdout: String(error?.stdout || ""),
      stderr: String(error?.stderr || ""),
    };
    return {
      skipped: true,
      reason: "execution_failed",
      stdout: String(error?.stdout || ""),
      stderr: String(error?.stderr || ""),
    };
  }

  let scanResult;

  try {
    scanResult = parseSyntaxScanOutput(stdout);
  } catch (error) {
    console.error("buildAndDeployProject: syntax scan failed", {
      project_uuid,
      templateId,
      previewId,
      stdout: String(error?.stdout || stdout || ""),
      stderr: String(stderr || ""),
      message: error.message,
      stdout: String(error?.stdout || stdout || ""),
      stderr: String(stderr || ""),
      message: error.message,
    });

    return {
      skipped: true,
      reason: "invalid_output",
      stdout: String(error?.stdout || stdout || ""),
      stderr: String(stderr || ""),
    };
    return {
      skipped: true,
      reason: "invalid_output",
      stdout: String(error?.stdout || stdout || ""),
      stderr: String(stderr || ""),
    };
  }

  if (Number(scanResult?.errorCount || 0) > 0) {
    const scanErrors = Array.isArray(scanResult?.errors) ? scanResult.errors : [];
    const syntaxError = new Error("Build failed");
    syntaxError.statusCode = 422;
    syntaxError.canRepairBuild = true;
    syntaxError.buildStage = "syntax_scan";
    syntaxError.errorsMessage = scanErrors;
    syntaxError.project_uuid = project_uuid;
    syntaxError.templatePublicId = project_uuid;
    syntaxError.templateId = templateId;
    syntaxError.previewId = previewId;
    syntaxError.stdout = String(stdout || "");
    syntaxError.stderr = String(stderr || "");

    console.error("buildAndDeployProject: syntax scan failed", {
      project_uuid,
      templateId,
      previewId,
      errorCount: scanResult.errorCount,
      scanErrors,
    });

    throw syntaxError;
  }

  console.log("buildAndDeployProject: syntax scan passed");

  return scanResult;
}

async function patchViteBase(workDir, previewId) {
  const basePath = `/project/${previewId}/`;

  for (const fileName of viteConfigFiles) {
    const configPath = path.join(workDir, fileName);

    try {
      let config = await fs.readFile(configPath, "utf-8");

      if (/base\s*:/.test(config)) {
        config = config.replace(
          /base\s*:\s*(['"`])[^'"`]*\1/,
          `base: "${basePath}"`
        );
      } else if (/defineConfig\s*\(\s*\{/.test(config)) {
        config = config.replace(
          /defineConfig\s*\(\s*\{/,
          `defineConfig({\n  base: "${basePath}",`
        );
      } else if (/export\s+default\s+\{/.test(config)) {
        config = config.replace(
          /export\s+default\s+\{/,
          `export default {\n  base: "${basePath}",`
        );
      } else {
        config = `${config.trimEnd()}\n\nexport default {\n  base: "${basePath}",\n};\n`;
      }

      await fs.writeFile(configPath, config);
      return { success: true, configPath, basePath };
    } catch (error) {
      if (error?.code !== "ENOENT") {
        throw error;
      }
    }
  }

  const configPath = path.join(workDir, "vite.config.js");
  await fs.writeFile(
    configPath,
    `import { defineConfig } from "vite";\n\nexport default defineConfig({\n  base: "${basePath}",\n});\n`
  );

  return { success: true, configPath, basePath };
}

async function getSourceFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const entryPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      files.push(...await getSourceFiles(entryPath));
      continue;
    }

    if (sourceExtensions.has(path.extname(entry.name))) {
      files.push(entryPath);
    }
  }

  return files;
}

function patchRouterTag(source, tagName, basename) {
  const pattern = new RegExp(`<${tagName}\\b([^>]*)>`, "g");

  return source.replace(pattern, (tag, attrs = "") => {
    const nextAttrs = attrs
      .replace(/\s+basename=(?:"[^"]*"|'[^']*'|\{[^}]*\})/g, "")
      .trim();
    const suffix = nextAttrs ? ` ${nextAttrs}` : "";

    return `<${tagName} basename="${basename}"${suffix}>`;
  });
}

function patchRootRelativeAttributes(source) {
  return source.replace(/\b(href|src)=(["'])\/(?!\/)([^"']*)\2/g, (match, attr, quote, value) => {
    if (!value) {
      return `${attr}={import.meta.env.BASE_URL}`;
    }

    return `${attr}={\`\${import.meta.env.BASE_URL}${value}\`}`;
  });
}

async function patchReactRouterBase(workDir, previewId) {
  const srcDir = path.join(workDir, "src");
  const basename = `/project/${previewId}`;

  try {
    const files = await getSourceFiles(srcDir);

    for (const filePath of files) {
      const original = await fs.readFile(filePath, "utf-8");
      let next = patchRouterTag(original, "BrowserRouter", basename);

      if (next === original) {
        next = patchRouterTag(original, "Router", basename);
      }

      next = patchRootRelativeAttributes(next);

      if (next !== original) {
        await fs.writeFile(filePath, next);
      }
    }
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw error;
    }
  }

  return { success: true, basename };
}

export async function buildAndDeployProject({
  project_uuid,
  templateId,
  previewId,
  inquiryPublicId,
  userId,
}) {
  console.log("buildAndDeployProject: starting");
  const workDir = await getProjectWorkDir(project_uuid);
  const safePreviewId = normalizePreviewId(previewId);

  console.log("buildAndDeployProject: installing dependencies");
  const installResult = await installProjectDependencies(workDir);
  if (!installResult.success) {
    await updateSecureData(
      "user_templates_no",
      { build_status: 0 },
      `where id = ?`,
      [templateId],
    );

    const installError = new Error(
      installResult.combined || "npm install failed",
    );
    installError.statusCode = 422;
    installError.canRepairBuild = true;
    installError.buildStage = "npm_install";
    installError.templatePublicId = project_uuid;
    installError.templateId = templateId;
    installError.previewId = safePreviewId;
    throw installError;
  }

  await patchViteBase(workDir, safePreviewId);
  await patchReactRouterBase(workDir, safePreviewId);

  const checkPreRepiarCall = await getSecureData("user_templates_no", `where id = ?`, [templateId]);

  if (checkPreRepiarCall[0].pre_repair_call == 0) {
    const updatePreRepiarCall = await updateSecureData("user_templates_no", { pre_repair_call: 1, }, `where id = ?`, [templateId]);

    try {
      await runSyntaxScan(workDir, {
        project_uuid,
        templateId,
        previewId: safePreviewId,
      });
    } catch (error) {
      if (error?.statusCode === 422 && error?.buildStage === "syntax_scan") {
        await updateSecureData(
          "user_templates_no",
          { build_status: 0 },
          `where id = ?`,
          [templateId],
        );
      }

      throw error;
    }
  } else {
    console.log("buildAndDeployProject: skipping syntax scan");
  }


  console.log("buildAndDeployProject: running build");
  const buildResult = await runReactBuild(workDir);
  if (!buildResult.success) {
    await updateSecureData(
      "user_templates_no",
      { build_status: 0 },
      `where id = ?`,
      [templateId],
    );

    const buildErrorMessage =
      buildResult.combined || "Build failed please try again later";

    console.error("buildAndDeployProject build failed:", {
      project_uuid,
      templateId,
      previewId: safePreviewId,
      message: buildErrorMessage,
    });

    const buildError = new Error("Build failed");
    buildError.statusCode = 422;
    buildError.canRepairBuild = true;
    buildError.buildStage = "npm_build";
    buildError.errorsMessage = buildErrorMessage;
    buildError.templatePublicId = project_uuid;
    buildError.templateId = templateId;
    buildError.previewId = safePreviewId;
    throw buildError;
  }

  console.log("buildAndDeployProject: deploying build");
  const preview = await deployClaudeReactBuild(workDir, safePreviewId);
  const previewUrl = buildPreviewUrl(preview);

  await updateSecureData(
    "tbl_clientlnqueries",
    { build_status: 1 },
    `where public_id = ? and userId = ?`,
    [inquiryPublicId, userId],
  );
  await updateSecureData("user_templates_no", { build_status: 1, react_build_url: previewUrl, preview_id: safePreviewId }, `where id = ?`, [templateId],);

  return {
    workDir,
    preview,
    previewUrl,
    installResult,
    buildResult,
  };
}


export async function buildWithAutoRepair({
  maxAttempts = 10,
  buildPayload
}) {
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      console.log(`Build attempt ${attempt}/${maxAttempts}`);

      return await buildAndDeployProject(buildPayload);

    } catch (err) {
      try {
        await insertBuildErrorReport(
          buildPayload.project_uuid,
          err.errorsMessage || err.message
        );
      } catch (logErr) {
        console.error("Failed to log build error:", logErr);
      }


      if (!err?.canRepairBuild) {
        throw err;
      }

      lastError = err;

      console.log(`Repair attempt ${attempt}/${maxAttempts}`, {
        stage: err.buildStage,
      });

      try {
        await callRepairBuildApi({
          project_path: buildPayload.project_uuid,
          templatePublicId: buildPayload.project_uuid,
          inquiryPublicId: buildPayload.inquiryPublicId,
          errorsMessage: err.errorsMessage || err.message,
          buildStage: err.buildStage,
          isPreBuild: err.buildStage === "syntax_scan",
        });
      } catch (repairErr) {

        await insertBuildErrorReport(
          buildPayload.project_uuid,
          repairErr.message
        );

        throw repairErr; // yahin process end
      }
    }
  }

  if (lastError) {
    delete lastError.canRepairBuild;
    throw lastError;
  }

  throw new Error("Build failed after maximum repair attempts.");
}




