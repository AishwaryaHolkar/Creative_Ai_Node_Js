import fs from "fs/promises";
import path from "path";
import crypto from "crypto";

import { getSecureData, updateSecureData } from "../../../../models/common.js";

function generateDatabaseName(projectTitle, previewId) {
  if (!previewId) {
    throw new Error("previewId is required.");
  }

  const suffix = String(previewId)
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();

  if (!suffix) {
    throw new Error("Invalid previewId.");
  }

  const slug =
    String(projectTitle || "creative_ai")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "creative_ai";

  const base = slug.slice(0, 63 - suffix.length).replace(/_+$/g, "");

  if (!base) {
    throw new Error("Could not generate a valid database name.");
  }

  return `${base}_${suffix}`;
}

function parseEnv(content) {
  const result = {};

  for (const line of content.split(/\r?\n/)) {
    const match = line.match(
      /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/,
    );

    if (!match) continue;

    let value = match[2];

    const isQuoted =
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"));

    if (isQuoted) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, "").trim();
    }

    result[match[1]] = value;
  }

  return result;
}

function serializeEnv(values) {
  return (
    Object.entries(values)
      .map(([key, value]) => {
        const safeValue = String(value == null ? "" : value)
          .replace(/\\/g, "\\\\")
          .replace(/"/g, '\\"')
          .replace(/\r?\n/g, "");

        return `${key}="${safeValue}"`;
      })
      .join("\n") + "\n"
  );
}

function generateSecret() {
  return crypto.randomBytes(32).toString("base64url");
}

async function setupProjectEnvironment({
  projectRoot,
  projectTitle,
  previewId,
  port,
  appUrl,
}) {
  const examplePath = path.join(projectRoot, ".env.example");
  const envPath = path.join(projectRoot, ".env");

  // Read LLM-generated .env.example
  let exampleContent;

  try {
    exampleContent = await fs.readFile(examplePath, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      throw new Error("Backend CodeGen did not generate .env.example.");
    }

    throw error;
  }

  // Preserve existing .env values
  let existingEnv = {};

  try {
    const existingContent = await fs.readFile(envPath, "utf8");
    existingEnv = parseEnv(existingContent);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }

  const example = parseEnv(exampleContent);

  const databaseName = generateDatabaseName(projectTitle, previewId);

  // Resolve DATABASE_URL
  const configuredDatabaseUrl =
    existingEnv.DATABASE_URL || example.DATABASE_URL;

  if (!configuredDatabaseUrl) {
    throw new Error("DATABASE_URL is missing.");
  }

  let parsedDatabaseUrl;

  try {
    parsedDatabaseUrl = new URL(configuredDatabaseUrl);
  } catch {
    throw new Error("DATABASE_URL is invalid.");
  }

  if (parsedDatabaseUrl.protocol !== "mysql:") {
    throw new Error("DATABASE_URL must use the MySQL protocol.");
  }

  parsedDatabaseUrl.pathname = `/${databaseName}`;
  parsedDatabaseUrl.searchParams.delete("schema");

  const PLACEHOLDER = /^(your-|change-me|$)/i;

  // Normalize application URL
  if (!appUrl) {
    throw new Error("appUrl is required.");
  }

  const parsedAppUrl = new URL(appUrl);

  const appBasePath = parsedAppUrl.pathname
    .replace(/\/api\/auth\/?$/i, "")
    .replace(/\/+$/, "");

  parsedAppUrl.pathname = appBasePath || "/";
  parsedAppUrl.search = "";
  parsedAppUrl.hash = "";

  const normalizedAppUrl = parsedAppUrl.toString().replace(/\/+$/, "");

  // Generate Better Auth URL
  const betterAuthUrl = new URL(normalizedAppUrl);
  betterAuthUrl.pathname = `${appBasePath}/api/auth` || "/api/auth";

  // System-managed environment variables
  const dynamicValues = {
    DATABASE_URL: parsedDatabaseUrl.toString(),
    BETTER_AUTH_SECRET: PLACEHOLDER.test(existingEnv.BETTER_AUTH_SECRET || "")
      ? generateSecret()
      : existingEnv.BETTER_AUTH_SECRET || generateSecret(),
    APP_URL: normalizedAppUrl,
    BETTER_AUTH_URL: betterAuthUrl.toString().replace(/\/+$/, ""),
    APP_BASE_PATH: appBasePath,
    SOCKET_CORS_ORIGIN: parsedAppUrl.origin,
    HOST: "127.0.0.1",
    PORT: String(port)
  };

  // Preserve LLM-generated and existing values
  const finalValues = {
    ...example,
    ...existingEnv,
    ...dynamicValues,
  };

  // Write actual .env
  await fs.writeFile(envPath, serializeEnv(finalValues), {
    encoding: "utf8",
    mode: 0o600,
  });

  const seedCredentials = {};

  for (const [key, value] of Object.entries(finalValues)) {
    const m = key.match(/^SEED_(.+)_(NAME|EMAIL|PASSWORD)$/);

    if (!m) continue;

    const role = m[1].toLowerCase();

    if (!seedCredentials[role]) {
      seedCredentials[role] = {};
    }

    seedCredentials[role][m[2].toLowerCase()] = value;
  }

  return {
    success: true,
    databaseName,
    assignedPort: port,
    envCreated: true,
    seedCredentials,
    message: "Project environment configured successfully.",
  };
}

export async function getOrAssignProjectPort(previewId) {
  // 1. Check existing project
  const [project] = await getSecureData(
    "user_templates_no",
    "WHERE preview_id = ?",
    [previewId],
  );

  if (!project) {
    throw new Error(`Project not found: ${previewId}`);
  }

  // 2. Reuse existing port
  if (project.assigned_port) {
    return project.assigned_port;
  }

  // 3. Allocate an available port
  for (let attempt = 0; attempt < 10; attempt++) {
    const [latest] = await getSecureData(
      "user_templates_no",
      "WHERE assigned_port IS NOT NULL ORDER BY assigned_port DESC LIMIT 1",
    );

    const port = Math.max(latest?.assigned_port || 3100, 3100) + 1;

    if (port > 3999) {
      throw new Error("No deployment ports available");
    }

    try {
      await updateSecureData(
        "user_templates_no",
        { assigned_port: port },
        "WHERE preview_id = ? AND assigned_port IS NULL",
        [previewId],
      );

      // 4. Verify allocation
      const [updated] = await getSecureData(
        "user_templates_no",
        "WHERE preview_id = ?",
        [previewId],
      );

      if (updated?.assigned_port) {
        return updated.assigned_port;
      }
    } catch (error) {
      // Another project may have acquired this unique port.
      if (error.code === "ER_DUP_ENTRY") {
        continue;
      }

      throw error;
    }
  }

  throw new Error("Unable to allocate a deployment port");
}

export { generateDatabaseName, setupProjectEnvironment };
