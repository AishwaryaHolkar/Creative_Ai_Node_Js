import fs from "fs";
import { rm } from "fs/promises";
import path from "path";
import { exec } from "child_process";
import util from "util";

const execPromise = util.promisify(exec);

const ensureBuildDependencyExists = (workDir) => {
  const viteBinary = path.join(workDir, "node_modules", ".bin", "vite");
  const vitePackage = path.join(workDir, "node_modules", "vite");

  if (!fs.existsSync(viteBinary) && !fs.existsSync(vitePackage)) {
    return {
      success: false,
      command: "post-install validation",
      stdout: "",
      stderr: "",
      combined:
        "Dependencies installed but vite is missing. Check npm devDependency install behavior on the server.",
    };
  }

  return null;
};

const normalizeInstallError = (error, command) => {
  const stdout = String(error?.stdout || "").trim();
  const stderr = String(error?.stderr || "").trim();

  return {
    success: false,
    command,
    stdout,
    stderr,
    combined: [stderr, stdout]
      .filter(Boolean)
      .join("\n\n")
      .trim() || String(error?.message || "npm install failed"),
  };
};

const runInstallCommand = async (workDir, command) => {
  try {
    const { stdout, stderr } = await execPromise(command, {
      cwd: workDir,
    });

    return {
      success: true,
      command,
      stdout: String(stdout || "").trim(),
      stderr: String(stderr || "").trim(),
    };
  } catch (error) {
    return normalizeInstallError(error, command);
  }
};

export async function installProjectDependencies(workDir) {
  await rm(path.join(workDir, "node_modules"), {
    recursive: true,
    force: true,
  });

  await rm(path.join(workDir, "package-lock.json"), {
    force: true,
  });

  const installResult = await runInstallCommand(
    workDir,
    "npm install --force --include=dev",
  );

  if (!installResult.success) {
    return installResult;
  }

  const validationError = ensureBuildDependencyExists(workDir);
  if (validationError) {
    return validationError;
  }

  return installResult;
}
