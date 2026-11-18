import fs from "fs-extra";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CAPABILITIES_DIR = path.join(
  __dirname,
  "capabilities"
);

let cachedCapabilities = null;

export async function loadCapabilityRegistry({
  refresh = false
} = {}) {
  if (cachedCapabilities && !refresh) {
    return cachedCapabilities;
  }

  await fs.ensureDir(CAPABILITIES_DIR);

  const categories = await fs.readdir(
    CAPABILITIES_DIR,
    { withFileTypes: true }
  );

  const capabilities = [];

  for (const category of categories) {
    if (!category.isDirectory()) continue;

    const categoryPath = path.join(
      CAPABILITIES_DIR,
      category.name
    );

    const files = await fs.readdir(categoryPath);

    for (const filename of files) {
      if (filename !== "capability.json") continue;

      const filePath = path.join(
        categoryPath,
        filename
      );

      try {
        const capability = await fs.readJson(filePath);

        if (!capability.id || !capability.name) {
          console.warn(
            `[Capability Registry] Invalid capability: ${filePath}`
          );
          continue;
        }

        capabilities.push({
          ...capability,
          registry_category: category.name,
          registry_path: filePath
        });
      } catch (error) {
        console.error(
          `[Capability Registry] Failed to load ${filePath}:`,
          error.message
        );
      }
    }
  }

  cachedCapabilities = capabilities;

  return capabilities;
}

export async function searchRegistryCapabilities(query) {
  const capabilities = await loadCapabilityRegistry();

  const normalizedQuery = String(query || "")
    .toLowerCase()
    .trim();

  if (!normalizedQuery) return capabilities;

  return capabilities.filter((capability) => {
    const searchableText = [
      capability.id,
      capability.name,
      capability.description,
      capability.category,
      ...(capability.keywords || []),
      ...(capability.implementations || []).map(
        (item) => [
          item.id,
          item.provider,
          item.description,
          item.type
        ].join(" ")
      )
    ]
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedQuery);
  });
}

export async function getRegistryCapability(id) {
  const capabilities = await loadCapabilityRegistry();

  return capabilities.find(
    (item) => item.id === id
  ) || null;
}