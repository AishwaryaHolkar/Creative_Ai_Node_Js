
import fs from "node:fs/promises";
import path from "node:path";

// Known packages that need native/server-side handling.
// This registry can be extended when new packages are introduced.
const NATIVE_PACKAGE_RULES = {
  "@napi-rs/canvas": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "sharp": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "canvas": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "better-sqlite3": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "sqlite3": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "bcrypt": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "argon2": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "isolated-vm": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "ffi-napi": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "ref-napi": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "onnxruntime-node": {
    optimizeDeps: true,
    ssrExternal: true,
  },

  "@tensorflow/tfjs-node": {
    optimizeDeps: true,
    ssrExternal: true,
  },
};

export async function updateViteNativePackages(
  projectRoot,
  externalIntegrations = []
) {
  const viteConfigPath = path.join(projectRoot, "vite.config.ts");

  const packageNames = externalIntegrations
    .filter(item => item.mode === "npm_package")
    .flatMap(item => item.package_requirements ?? [])
    .map(pkg => pkg.name)
    .filter(Boolean);

  const detectedPackages = [
    ...new Set(packageNames),
  ].filter(name => NATIVE_PACKAGE_RULES[name]);

  if (!detectedPackages.length) {
    return {
      updated: false,
      detected: [],
    };
  }

  const optimizeDeps = detectedPackages.filter(
    name => NATIVE_PACKAGE_RULES[name].optimizeDeps
  );

  const ssrExternal = detectedPackages.filter(
    name => NATIVE_PACKAGE_RULES[name].ssrExternal
  );

  let config = await fs.readFile(viteConfigPath, "utf8");

  const optimizeMarker = "/* __NATIVE_OPTIMIZE_DEPS__ */";
  const ssrMarker = "/* __NATIVE_SSR_EXTERNAL__ */";

  if (!config.includes(optimizeMarker) || !config.includes(ssrMarker)) {
    throw new Error(
      "Vite config native package markers are missing. Check starter template."
    );
  }

  const optimizeEntries = optimizeDeps
    .map(name => JSON.stringify(name))
    .join(", ");

  const ssrEntries = ssrExternal
    .map(name => JSON.stringify(name))
    .join(", ");

  config = config
    .replace(optimizeMarker, optimizeEntries)
    .replace(ssrMarker, ssrEntries);

  await fs.writeFile(viteConfigPath, config, "utf8");

  return {
    updated: true,
    detected: detectedPackages,
    optimizeDeps,
    ssrExternal,
  };
}
