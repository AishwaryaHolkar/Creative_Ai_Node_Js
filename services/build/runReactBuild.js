import { exec } from "child_process";
import util from "util";

const execPromise = util.promisify(exec);

function buildCombinedMessage(stdout = "", stderr = "", fallbackMessage = "Build failed") {
  const parts = [];

  if (String(stderr || "").trim()) {
    parts.push(`Build stderr:\n${String(stderr || "").trim()}`);
  }

  if (String(stdout || "").trim()) {
    parts.push(`Build stdout:\n${String(stdout || "").trim()}`);
  }

  return parts.join("\n\n").trim() || fallbackMessage;
}

function normalizeBuildOutput(error) {
  const stdout = String(error?.stdout || "").trim();
  const stderr = String(error?.stderr || "").trim();
  const combined = buildCombinedMessage(
    stdout,
    stderr,
    String(error?.message || "Build failed")
  );

  return {
    stdout,
    stderr,
    combined: combined || String(error?.message || "Build failed")
  };
}

export async function runReactBuild(workDir) {
  try {
    const { stdout, stderr } = await execPromise("npm run build", { cwd: workDir });

    return {
      success: true,
      command: "npm run build",
      stdout: String(stdout || "").trim(),
      stderr: String(stderr || "").trim(),
      combined: buildCombinedMessage(stdout, stderr, "Build completed")
    };
  } catch (error) {
    const output = normalizeBuildOutput(error);

    return {
      success: false,
      command: "npm run build",
      ...output
    };
  }
}
