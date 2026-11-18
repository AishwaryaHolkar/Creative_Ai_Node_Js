import fs from "fs/promises";

const PREVIEW_LIMITS = {
  pages: 1800,
  components: 1000,
  layouts: 1000,
  routing: 500,
  hooks: 250,
  services: 250
};

export async function buildProjectSummary(scanResult) {
  const lines = [];

  lines.push("# PROJECT SUMMARY");
  lines.push("");

  lines.push(`Framework: ${scanResult.framework}`);
  lines.push("");

  const packages = getPackages(scanResult.packageJson);

  if (packages.length) {
    lines.push("Packages:");
    packages.forEach(pkg => lines.push(`- ${pkg}`));
    lines.push("");
  }

  for (const file of scanResult.files) {

    const limit = getPreviewLimit(file.relativePath);

    if (!limit) {
      continue;
    }

    try {

      const content = await fs.readFile(file.absolutePath, "utf8");

      lines.push(`## ${file.relativePath}`);
      lines.push(buildFilePreview(content, limit));
      lines.push("");

    } catch {

      lines.push(`## ${file.relativePath}`);
      lines.push("[Unable to read file]");
      lines.push("");

    }

  }

  return lines.join("\n");
}

function buildFilePreview(content, limit) {

  const imports = compressImports(content);

  const component = extractComponentPreview(content, limit);

  const output = [];

  if (imports.length) {

    output.push("Imports:");
    imports.forEach(item => output.push(`- ${item}`));
    output.push("");

  }

  output.push("Component:");
  output.push(component);

  return output.join("\n");
}

function compressImports(content) {

  const results = [];

  const regex = /^import\s+(.+?)\s+from\s+['"](.+?)['"]/gm;

  let match;

  while ((match = regex.exec(content))) {

    const source = match[2];

    if (source.startsWith(".")) {

      const name = source.split("/").pop();

      results.push(name);

    } else {

      results.push(source.split("/")[0]);

    }

  }

  return [...new Set(results)];
}

function extractComponentPreview(content, limit) {

  let index = content.indexOf("export default");

  if (index === -1) {
    index = content.indexOf("function ");
  }

  if (index === -1) {
    index = content.indexOf("const ");
  }

  if (index === -1) {
    return content.substring(0, limit);
  }

  let preview = content.substring(index, index + limit);

  preview = preview.replace(/import .*$/gm, "");
  preview = preview.replace(/\/\/.*$/gm, "");
  preview = preview.replace(/\/\*[\s\S]*?\*\//g, "");

  return preview.trim();
}

function getPackages(packageJson) {

  if (!packageJson) {
    return [];
  }

  return Object.keys({
    ...(packageJson.dependencies || {}),
    ...(packageJson.devDependencies || {})
  }).sort();

}

function getPreviewLimit(relativePath) {

  const file = relativePath.replace(/\\/g, "/").toLowerCase();

  if (file.includes("/pages/")) return PREVIEW_LIMITS.pages;

  if (file.includes("/components/")) return PREVIEW_LIMITS.components;

  if (file.includes("/layouts/")) return PREVIEW_LIMITS.layouts;

  if (file.includes("/routing/")) return PREVIEW_LIMITS.routing;

  if (file.includes("/hooks/")) return PREVIEW_LIMITS.hooks;

  if (file.includes("/services/")) return PREVIEW_LIMITS.services;

  return 0;

}