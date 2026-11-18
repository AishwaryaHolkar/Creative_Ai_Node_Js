import { execSync } from "child_process";

export function runBuildValidation(
  projectRoot
) {
  console.log(
    "\n🏗 Running production build validation..."
  );

  try {
    const output = execSync(
      "npm run build",
      {
        cwd: projectRoot,
        encoding: "utf-8",
        stdio: "pipe",
        maxBuffer: 1024 * 1024 * 20,
      }
    );

    console.log(
      "✅ Build validation passed"
    );

    return {
      success: true,
      output,
      errors: null,
    };
  } catch (err) {
    console.error(
      "❌ Build validation failed"
    );

    const stderr =
      err.stderr?.toString() || "";

    const stdout =
      err.stdout?.toString() || "";

    console.error(stderr);

    return {
      success: false,
      output: stdout,
      errors: [stderr, stdout]
        .filter(Boolean)
        .join("\n"),
    };
  }
}
