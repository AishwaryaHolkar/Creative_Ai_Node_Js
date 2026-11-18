#!/usr/bin/env node

/**
 * scan-errors.js
 * Walks your src/ directory and parses every JS/JSX/TS/TSX file with @babel/parser.
 * Collects ALL syntax errors in one pass — no stopping at first failure.
 *
 * Usage:
 *   node scan-errors.js                  # scans ./src by default
 *   node scan-errors.js ./my-app/src     # custom path
 *   node scan-errors.js --json           # output as JSON (for piping to repair agent)
 *
 * Install deps first (one-time):
 *   npm install --save-dev @babel/parser glob
 */

import fs from "fs";
import path from "path";
import { parse } from "@babel/parser";
import { globSync } from "glob";

// ── CLI args ──────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const jsonMode = args.includes("--json");
const targetDir = args.find((a) => !a.startsWith("--")) || "./src";

// ── Babel parser options — covers JS, JSX, TS, TSX ───────────────────────────
const BABEL_OPTIONS = {
  sourceType: "module",
  strictMode: false,
  allowImportExportEverywhere: true,
  allowReturnOutsideFunction: true,
  allowSuperOutsideMethod: true,
  plugins: [
    "jsx",
    "typescript",
    "decorators-legacy",
    "classProperties",
    "classPrivateProperties",
    "classPrivateMethods",
    "optionalChaining",
    "nullishCoalescingOperator",
    "dynamicImport",
    "importMeta",
    "exportDefaultFrom",
    "exportNamespaceFrom",
    "asyncGenerators",
    "objectRestSpread",
    "logicalAssignment",
    "numericSeparator",
  ],
};

// ── Walk files ────────────────────────────────────────────────────────────────
const pattern = path.join(targetDir, "**/*.{js,jsx,ts,tsx}").replace(/\\/g, "/");
const files = globSync(pattern, { ignore: ["**/node_modules/**", "**/dist/**", "**/build/**"] });

if (files.length === 0) {
  console.error(`No files found under: ${targetDir}`);
  process.exit(1);
}

// ── Parse each file ───────────────────────────────────────────────────────────
const results = [];
let errorCount = 0;

for (const filePath of files) {
  const code = fs.readFileSync(filePath, "utf8");
  try {
    parse(code, { ...BABEL_OPTIONS, plugins: [...BABEL_OPTIONS.plugins] });
    // No error — file is clean
  } catch (err) {
    errorCount++;
    results.push({
      file: filePath,
      line: err.loc?.line ?? null,
      column: err.loc?.column ?? null,
      message: err.message?.split("\n")[0] ?? String(err), // first line only, no code frame noise
    });
  }
}

// ── Output ────────────────────────────────────────────────────────────────────
if (jsonMode) {
  // Machine-readable — pipe directly into your repair agent
  console.log(
    JSON.stringify(
      {
        scanned: files.length,
        errorCount,
        errors: results,
      },
      null,
      2
    )
  );
} else {
  // Human-readable
  console.log(`\n📂 Scanned ${files.length} files in "${targetDir}"\n`);

  if (results.length === 0) {
    console.log("✅  No syntax errors found.");
  } else {
    console.log(`❌  ${errorCount} file(s) with errors:\n`);
    for (const r of results) {
      const loc = r.line ? ` (line ${r.line}, col ${r.column})` : "";
      console.log(`  ${r.file}${loc}`);
      console.log(`    → ${r.message}\n`);
    }
  }
}
