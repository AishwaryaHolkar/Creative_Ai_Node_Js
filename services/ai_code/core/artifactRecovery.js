import { scanProjectImports, collectRepairContext } from "./dependencyInspector.js";
import { repairMissingFiles } from "./modelGateway.js";

/**
 * Self-healing repair loop
 */
export async function runMissingFileRepairLoop({
  projectRoot,
  writer,
  maxIterations = 3,
}) {
  console.log("🔍 Starting import audit...");

  let iteration = 0;

  while (iteration < maxIterations) {
    iteration++;

    console.log(`\n🔁 Repair iteration ${iteration}`);

    // 1. Scan for missing files
    const missingFiles = scanProjectImports(projectRoot);

    if (!missingFiles.length) {
      console.log("🎉 No missing files. Project is clean!");
      return true;
    }

    // 2. Collect context
    const context = collectRepairContext(projectRoot);

    // 3. Call LLM to repair
    try {
      writer.setAllowedPaths(
        missingFiles.map((file) => file.missing_path)
      );

      await repairMissingFiles({
        missingFiles,
        contextFiles: context,
        onChunk: (chunk) => writer.feed(chunk),
      });

      writer.finish();
    } finally {
      writer.setAllowedPaths(null);
    }

    // small delay (optional)
    await new Promise((res) => setTimeout(res, 500));
  }

  console.warn(
    "⚠️ Max repair iterations reached. Some issues may remain."
  );
  return scanProjectImports(projectRoot).length === 0;
}
