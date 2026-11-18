import fs from "fs/promises";
import path from "path";

import db from "../../config/db.js";
import { getProjectWorkDir } from "./getProjectWorkDir.js";

const EXCLUDED_DIRS = new Set([
  "node_modules",
  ".git",
  "dist",
  "build",
  ".cache",
  "coverage",
  "tmp",
  "temp",
  ".next",
  ".turbo",
]);

const SOURCE_EXTENSIONS = new Set([
  ".js",
  ".jsx",
  ".ts",
  ".tsx",
  ".mjs",
  ".cjs",
  ".css",
  ".scss",
  ".sass",
  ".less",
  ".json",
  ".md",
]);

const ASSET_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".mp4",
  ".mov",
  ".mp3",
  ".wav",
  ".ttf",
  ".otf",
  ".woff",
  ".woff2",
]);

const JSON_LIMIT = 25;
const FILE_LIMIT = 220;
const MAX_DEPTH = 4;

function normalizePath(filePath) {
  return String(filePath || "").replace(/\\/g, "/");
}

async function readJsonSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, "utf-8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function detectPackageManager(workDir) {
  const candidates = [
    ["pnpm", "pnpm-lock.yaml"],
    ["yarn", "yarn.lock"],
    ["bun", "bun.lockb"],
    ["npm", "package-lock.json"],
  ];

  for (const [name, lockFile] of candidates) {
    if (await pathExists(path.join(workDir, lockFile))) {
      return name;
    }
  }

  return "unknown";
}

async function walkProjectFiles(rootDir, { maxDepth = MAX_DEPTH, maxFiles = FILE_LIMIT } = {}) {
  const files = [];

  async function visit(currentDir, depth) {
    if (files.length >= maxFiles || depth > maxDepth) {
      return;
    }

    let entries = [];
    try {
      entries = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (files.length >= maxFiles) {
        return;
      }

      if (!entry?.name || EXCLUDED_DIRS.has(entry.name)) {
        continue;
      }

      const entryPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        await visit(entryPath, depth + 1);
        continue;
      }

      if (!SOURCE_EXTENSIONS.has(path.extname(entry.name).toLowerCase()) && !ASSET_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        continue;
      }

      files.push(entryPath);
    }
  }

  await visit(rootDir, 0);
  return files.map(normalizePath);
}

function uniqueLimited(items, limit = JSON_LIMIT) {
  const result = [];
  const seen = new Set();

  for (const item of items || []) {
    const value = String(item || "").trim();
    if (!value || seen.has(value)) {
      continue;
    }

    seen.add(value);
    result.push(value);

    if (result.length >= limit) {
      break;
    }
  }

  return result;
}

function isInsideAnyPath(relPath, needles = []) {
  const normalized = normalizePath(relPath).toLowerCase();
  return needles.some((needle) => normalized.includes(String(needle || "").toLowerCase()));
}

function detectFramework(packageJson = {}) {
  const dependencies = {
    ...(packageJson.dependencies || {}),
    ...(packageJson.devDependencies || {}),
  };

  const hasDep = (name) => Boolean(dependencies[name]);

  if (hasDep("next")) return "next";
  if (hasDep("remix")) return "remix";
  if (hasDep("astro")) return "astro";
  if (hasDep("gatsby")) return "gatsby";
  if (hasDep("vite")) return "vite";
  if (hasDep("react-scripts")) return "create-react-app";
  if (hasDep("nuxt")) return "nuxt";
  if (hasDep("sveltekit")) return "sveltekit";

  if (hasDep("react") || hasDep("react-dom")) {
    return "react";
  }

  return "unknown";
}

function collectFileBuckets(files = []) {
  const buckets = {
    routes: [],
    pages: [],
    components: [],
    services: [],
    hooks: [],
    assets: [],
    apiFiles: [],
    stylingFiles: [],
  };

  for (const filePath of files) {
    const relPath = normalizePath(filePath);
    const lowerPath = relPath.toLowerCase();
    const ext = path.extname(lowerPath);

    if (ASSET_EXTENSIONS.has(ext)) {
      buckets.assets.push(relPath);
    }

    if (isInsideAnyPath(relPath, ["routes", "router"]) || /(^|\/)(route|routes|router)[^/]*\.(js|jsx|ts|tsx)$/i.test(relPath)) {
      buckets.routes.push(relPath);
    }

    if (isInsideAnyPath(relPath, ["pages", "/page.", "/pages/"]) || /(^|\/)[^/]*page\.(js|jsx|ts|tsx)$/i.test(relPath)) {
      buckets.pages.push(relPath);
    }

    if (isInsideAnyPath(relPath, ["components", "/component", "ui"]) || /(^|\/)[^/]*(component|widget|card|modal|dialog)\.(js|jsx|ts|tsx)$/i.test(relPath)) {
      buckets.components.push(relPath);
    }

    if (isInsideAnyPath(relPath, ["services", "api", "clients", "lib", "utils"]) || /(^|\/)(api|service|client)\.(js|jsx|ts|tsx)$/i.test(relPath)) {
      buckets.services.push(relPath);
      if (isInsideAnyPath(relPath, ["api", "client"]) || /(^|\/)api[._-]/i.test(relPath)) {
        buckets.apiFiles.push(relPath);
      }
    }

    if (isInsideAnyPath(relPath, ["hooks"]) || /(^|\/)use[A-Z0-9_].*\.(js|jsx|ts|tsx)$/i.test(relPath)) {
      buckets.hooks.push(relPath);
    }

    if (ext === ".css" || ext === ".scss" || ext === ".sass" || ext === ".less") {
      buckets.stylingFiles.push(relPath);
    }
  }

  return {
    routes: uniqueLimited(buckets.routes),
    pages: uniqueLimited(buckets.pages),
    components: uniqueLimited(buckets.components),
    services: uniqueLimited(buckets.services),
    hooks: uniqueLimited(buckets.hooks),
    assets: uniqueLimited(buckets.assets),
    apiFiles: uniqueLimited(buckets.apiFiles),
    stylingFiles: uniqueLimited(buckets.stylingFiles),
  };
}

function detectStylingSystem({ packageJson = {}, files = [], stylingFiles = [] }) {
  const dependencies = {
    ...(packageJson.dependencies || {}),
    ...(packageJson.devDependencies || {}),
  };

  const detected = [];
  const signals = [];

  const add = (name, signal) => {
    if (!detected.includes(name)) {
      detected.push(name);
    }
    if (signal && !signals.includes(signal)) {
      signals.push(signal);
    }
  };

  if (dependencies.tailwindcss || files.some((file) => /tailwind\.config\./i.test(file))) {
    add("tailwind", dependencies.tailwindcss ? "tailwindcss dependency" : "tailwind config");
  }

  if (dependencies.bootstrap || files.some((file) => /bootstrap/i.test(file))) {
    add("bootstrap", dependencies.bootstrap ? "bootstrap dependency" : "bootstrap source reference");
  }

  if (dependencies["styled-components"] || files.some((file) => /styled-components/i.test(file))) {
    add("styled-components", dependencies["styled-components"] ? "styled-components dependency" : "styled-components source reference");
  }

  if (dependencies["@emotion/react"] || dependencies["@emotion/styled"]) {
    add("emotion", dependencies["@emotion/react"] ? "@emotion/react dependency" : "@emotion/styled dependency");
  }

  if (stylingFiles.some((file) => /\.module\.(css|scss|sass)$/i.test(file))) {
    add("css-modules", "module stylesheet files");
  }

  if (stylingFiles.some((file) => /\.css$/i.test(file))) {
    add("css", "css stylesheet files");
  }

  if (stylingFiles.some((file) => /\.(scss|sass)$/i.test(file))) {
    add("scss", "scss/sass stylesheet files");
  }

  return {
    detected,
    files: uniqueLimited(stylingFiles),
    signals,
  };
}

function detectIntegrations({ packageJson = {}, files = [], apiFiles = [] }) {
  const dependencies = {
    ...(packageJson.dependencies || {}),
    ...(packageJson.devDependencies || {}),
  };

  const authSignals = [];
  const paymentSignals = [];
  const apiSignals = uniqueLimited(apiFiles);

  const pushSignal = (bucket, signal) => {
    if (signal && !bucket.includes(signal)) {
      bucket.push(signal);
    }
  };

  const hasAnyDep = (...names) => names.some((name) => Boolean(dependencies[name]));

  if (hasAnyDep("next-auth", "@auth0/auth0-react", "@auth0/nextjs-auth0", "firebase", "firebase-admin", "clerk", "supabase", "passport", "jsonwebtoken", "bcryptjs", "bcrypt")) {
    pushSignal(authSignals, "authentication-related dependency");
  }

  if (files.some((file) => /auth|login|signup|session|token|oauth/i.test(file))) {
    pushSignal(authSignals, "authentication-related source file");
  }

  if (hasAnyDep("stripe", "@stripe/stripe-js", "paypal", "paypal-rest-sdk", "razorpay", "square")) {
    pushSignal(paymentSignals, "payment-related dependency");
  }

  if (files.some((file) => /stripe|paypal|razorpay|checkout|billing|payment/i.test(file))) {
    pushSignal(paymentSignals, "payment-related source file");
  }

  return {
    authentication: {
      detected: authSignals.length > 0,
      signals: authSignals,
    },
    payments: {
      detected: paymentSignals.length > 0,
      signals: paymentSignals,
    },
    apis: apiSignals,
  };
}

async function loadBuildState(templatePublicId) {
  if (!templatePublicId) {
    return {
      lastBuildStatus: null,
      lastBuildErrors: [],
    };
  }

  try {
    const templateRows = await db.query(
      `SELECT build_status, react_build_url, preview_id
       FROM user_templates_no
       WHERE public_template_id = ?
       ORDER BY id DESC
       LIMIT 1`,
      [templatePublicId],
    );

    const errorRows = await db.query(
      `SELECT attempt, error_messages, created_at
       FROM build_error_report
       WHERE template_public_id = ?
       ORDER BY id DESC
       LIMIT 3`,
      [templatePublicId],
    );

    return {
      lastBuildStatus: templateRows?.[0]?.build_status ?? null,
      previewUrl: templateRows?.[0]?.react_build_url || null,
      previewId: templateRows?.[0]?.preview_id || null,
      lastBuildErrors: (errorRows || []).map((row) => ({
        attempt: row.attempt ?? null,
        error: row.error_messages || "",
        createdAt: row.created_at || null,
      })),
    };
  } catch (error) {
    console.warn("[Project Snapshot] build state lookup failed:", error?.message || error);
    return {
      lastBuildStatus: null,
      lastBuildErrors: [],
    };
  }
}

export async function generateProjectSnapshot({
  templatePublicId,
  projectUuid,
  inquiryId = null,
  userId = null,
} = {}) {
  const projectKey = String(templatePublicId || projectUuid || "").trim();
  const workDir = await getProjectWorkDir(projectKey);

  const packageJsonPath = path.join(workDir, "package.json");
  const packageJson = (await readJsonSafe(packageJsonPath)) || {};
  const packageManager = await detectPackageManager(workDir);
  const framework = detectFramework(packageJson);
  const files = await walkProjectFiles(workDir);
  const buckets = collectFileBuckets(files);
  const stylingSystem = detectStylingSystem({
    packageJson,
    files,
    stylingFiles: buckets.stylingFiles,
  });
  const integrations = detectIntegrations({
    packageJson,
    files,
    apiFiles: buckets.apiFiles,
  });
  const buildState = await loadBuildState(projectKey);

  return {
    projectMeta: {
      projectPath: workDir,
      framework,
      packageManager,
      inquiryId,
      userId,
    },
    packageJson: {
      dependencies: packageJson.dependencies || {},
      devDependencies: packageJson.devDependencies || {},
      scripts: packageJson.scripts || {},
    },
    routes: buckets.routes,
    pages: buckets.pages,
    components: buckets.components,
    services: buckets.services,
    hooks: buckets.hooks,
    assets: buckets.assets,
    stylingSystem,
    integrations,
    buildState,
    scannedFiles: files.slice(0, FILE_LIMIT),
  };
}

export function compactProjectSnapshot(snapshot, limit = JSON_LIMIT) {
  if (!snapshot || typeof snapshot !== "object") {
    return snapshot;
  }

  return {
    projectMeta: snapshot.projectMeta || {},
    packageJson: snapshot.packageJson || {},
    routes: uniqueLimited(snapshot.routes, limit),
    pages: uniqueLimited(snapshot.pages, limit),
    components: uniqueLimited(snapshot.components, limit),
    services: uniqueLimited(snapshot.services, limit),
    hooks: uniqueLimited(snapshot.hooks, limit),
    assets: uniqueLimited(snapshot.assets, limit),
    stylingSystem: snapshot.stylingSystem || {},
    integrations: snapshot.integrations || {},
    buildState: snapshot.buildState || {},
  };
}
