import { spawn } from "child_process";
import path from "path";
import fs from "fs-extra";

export async function runProjectCommand({
  projectRoot,
  command,
  args = [],
  timeout = 180000,
  env = {},
  onOutput,
}) {
  return new Promise((resolve) => {
    const startedAt = Date.now();

    const cwd = path.resolve(projectRoot);

    if (!fs.existsSync(cwd)) {
      return resolve({
        success: false,
        command,
        args,
        exitCode: null,
        stdout: "",
        stderr: `Project directory does not exist: ${cwd}`,
        durationMs: Date.now() - startedAt,
        timedOut: false,
      });
    }

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const isWindows = process.platform === "win32";

    const executable = isWindows && command === "npm"
      ? "npm.cmd"
      : isWindows && command === "npx"
        ? "npx.cmd"
        : command;

    const child = spawn(executable, args, {
      cwd,
      shell: isWindows,
      windowsHide: true,
      env: {
        ...process.env,
        ...env,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    const finish = (result) => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);

      resolve({
        command,
        args,
        ...result,
        durationMs: Date.now() - startedAt,
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;

      child.kill("SIGTERM");

      // Force termination if graceful termination does not finish.
      setTimeout(() => {
        if (!settled) {
          child.kill("SIGKILL");
        }
      }, 5000).unref();
    }, timeout);

    child.stdout.on("data", (data) => {
      const output = data.toString();

      stdout += output;

      if (onOutput) {
        onOutput({
          type: "stdout",
          data: output,
        });
      }
    });

    child.stderr.on("data", (data) => {
      const output = data.toString();

      stderr += output;

      if (onOutput) {
        onOutput({
          type: "stderr",
          data: output,
        });
      }
    });

    child.on("error", (error) => {
      finish({
        success: false,
        exitCode: null,
        stdout,
        stderr: `${stderr}\n${error.message}`,
        timedOut,
      });
    });

    child.on("close", (exitCode, signal) => {
      finish({
        success: exitCode === 0 && !timedOut,
        exitCode,
        signal,
        stdout,
        stderr,
        timedOut,
      });
    });
  });
}


export async function validateAndSetupBackend(projectRoot) {
  const commands = [
    {
      name: "npm_install",
      command: "npm",
      args: ["install", "--include=dev"],
      timeout: 300000,
    },
    {
      name: "prisma_generate",
      command: "npm",
      args: ["run", "db:generate"],
    },
    {
      name: "build",
      command: "npm",
      args: ["run", "build"],
      timeout: 300000,
    },
    {
      name: "typecheck",
      command: "npm",
      args: ["run", "typecheck"],
    },
    {
      name: "database_push",
      command: "npm",
      args: ["run", "db:push"],
    },
    {
      name: "database_seed",
      command: "npm",
      args: ["run", "db:seed"],
    },
  ];

  const steps = [];

  for (const step of commands) {
    console.log(`[Backend Setup] Running ${step.name}`);

    const result = await runProjectCommand({
      projectRoot,
      command: step.command,
      args: step.args,
      timeout: step.timeout || 180000,
    });

    steps.push({
      name: step.name,
      ...result,
    });

    if (!result.success) {
      return {
        success: false,
        failedStep: step.name,
        steps,
        errors: steps.filter((item) => !item.success),
      };
    }

    console.log(`[Backend Setup] ${step.name} completed.`);
  }

  return {
    success: true,
    steps,
    errors: [],
  };
}


export async function validateFrontend(projectRoot) {
  console.log("[Frontend Validation] Starting...");

  const steps = [];

  try {
    if (!projectRoot || !(await fs.pathExists(projectRoot))) {
      throw new Error("Project directory does not exist.");
    }

    const packageJsonPath = path.join(
      projectRoot,
      "package.json"
    );

    if (!(await fs.pathExists(packageJsonPath))) {
      throw new Error("package.json not found.");
    }

    const packageJson = await fs.readJson(packageJsonPath);

    if (!packageJson.scripts || !packageJson.scripts.build) {
      throw new Error("Build script is missing in package.json.");
    }

    steps.push({
      name: "Frontend Build Configuration",
      success: true,
      message: "Build script found.",
    });

    const buildResult = await runBuild(projectRoot);

    steps.push({
      name: "Frontend Production Build",
      success: buildResult.success,
      message: buildResult.success
        ? "Frontend build completed successfully."
        : buildResult.error || "Frontend build failed.",
      stdout: buildResult.stdout,
      stderr: buildResult.stderr,
      exitCode: buildResult.exitCode,
      timedOut: buildResult.timedOut,
    });

    const success = steps.every(step => step.success);

    console.log(
      `[Frontend Validation] ${success ? "PASSED" : "FAILED"}`
    );

    return {
      success,
      stage: "frontend",
      projectRoot,
      steps,
      errors: steps.filter(step => !step.success),
    };
  } catch (error) {
    steps.push({
      name: "Frontend Validation",
      success: false,
      message: error.message,
      stderr: error.stack || error.message,
    });

    return {
      success: false,
      stage: "frontend",
      projectRoot,
      steps,
      errors: steps.filter(step => !step.success),
    };
  }
}


function runBuild(projectRoot, timeout = 180000) {
  return new Promise(resolve => {
    const isWindows = process.platform === "win32";

    const command = isWindows ? "npm.cmd" : "npm";

    const child = spawn(
      command,
      ["run", "build"],
      {
        cwd: projectRoot,
        shell: isWindows,
        windowsHide: true,
        env: {
          ...process.env,
          CI: "true",
        },
      }
    );

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeout);

    function finish(result) {
      if (settled) return;

      settled = true;
      clearTimeout(timer);
      resolve(result);
    }

    child.stdout.on("data", chunk => {
      stdout += chunk.toString();

      // Prevent unlimited memory usage.
      if (stdout.length > 50000) {
        stdout = stdout.slice(-50000);
      }
    });

    child.stderr.on("data", chunk => {
      stderr += chunk.toString();

      if (stderr.length > 50000) {
        stderr = stderr.slice(-50000);
      }
    });

    child.on("error", error => {
      finish({
        success: false,
        stdout,
        stderr,
        error: error.message,
        timedOut: false,
      });
    });

    child.on("close", code => {
      finish({
        success: code === 0 && !timedOut,
        exitCode: code,
        stdout,
        stderr,
        error: timedOut
          ? "Frontend build timed out."
          : code !== 0
            ? "Frontend build failed."
            : null,
        timedOut,
      });
    });
  });
}
