import { execSync } from "child_process";

export function runNpmInstall(projectRoot) {
  try {
    console.log("📦 Installing dependencies...");

    const output = execSync(
      "npm install --include=dev",
      {
        cwd: projectRoot,
        encoding: "utf8",
        stdio: "pipe",
        maxBuffer: 1024 * 1024 * 20
      }
    );

    console.log(
      "\nNPM INSTALL OUTPUT\n"
    );

    console.log(output);

    return {
      success: true,
      output,
      errors: ""
    };
  } catch (error) {
    return {
      success: false,
      output: error.stdout || "",
      errors: error.stderr || error.message
    };
  }
}
