
import fs from "fs/promises";
import path from "path";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

async function runPm2(args) {
  return execFileAsync("pm2", args, {
    timeout: 60000,
    maxBuffer: 10 * 1024 * 1024,
  });
}

// Get the release actually running in PM2.
// This is more reliable than relying only on the current symlink.
async function getRunningRelease(appName, releasesDir) {
  try {
    const { stdout } = await runPm2(["jlist"]);
    const processes = JSON.parse(stdout);

    const processInfo = processes.find(
      (process) => process.name === appName,
    );

    const cwd = processInfo?.pm2_env?.pm_cwd;

    if (!cwd) return null;

    const releasePath = path.resolve(cwd);
    const relativePath = path.relative(releasesDir, releasePath);

    // Only accept paths inside this app's releases directory.
    if (
      !relativePath ||
      relativePath.startsWith("..") ||
      path.isAbsolute(relativePath)
    ) {
      return null;
    }

    await fs.access(path.join(releasePath, "ecosystem.config.cjs"));

    return releasePath;
  } catch (error) {
    return null;
  }
}

async function getCurrentRelease(currentDir, appDir) {
  try {
    let release = await fs.readlink(currentDir);

    if (!path.isAbsolute(release)) {
      release = path.resolve(appDir, release);
    }

    return release;
  } catch (error) {
    return null;
  }
}

async function updateCurrentSymlink(releaseDir, currentDir) {
  const tempLink = `${currentDir}.tmp`;

  await fs.rm(tempLink, { recursive: true, force: true });

  await fs.symlink(releaseDir, tempLink, "dir");

  // Atomically replace the current symlink.
  await fs.rename(tempLink, currentDir);
}

// Strict health check: only the expected JSON response counts as healthy.
async function waitForHealthCheck(port, projectId, attempts = 20) {
  const healthUrl =
    `http://127.0.0.1:${port}/projects/${projectId}/api/health`;

  for (let i = 0; i < attempts; i++) {
    try {
      const response = await fetch(healthUrl, {
        method: "GET",
        redirect: "manual",
        headers: {
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(3000),
      });

      if (response.status === 200) {
        const contentType = response.headers.get("content-type") || "";

        if (contentType.includes("application/json")) {
          const data = await response.json();

          if (
            data?.success === true &&
            data?.service === "creative-ai-health"
          ) {
            return true;
          }
        }
      }
    } catch (error) {
      // Application may still be starting.
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  return false;
}

// Basic HTTP check used only when restoring the previous release.
async function waitForServer(port, attempts = 15) {
  const healthUrl = `http://127.0.0.1:${port}`;

  for (let i = 0; i < attempts; i++) {
    try {
      const response = await fetch(healthUrl, {
        redirect: "manual",
        signal: AbortSignal.timeout(3000),
      });

      if (response.status < 500) {
        return true;
      }
    } catch (error) {
      // Previous application may still be starting.
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
  }

  return false;
}

export async function deployTanstackProject({
  projectRoot,
  projectId,
  port,
}) {
  const safeId = String(projectId).replace(/[^a-zA-Z0-9_-]/g, "");

  if (!safeId || safeId !== String(projectId)) {
    throw new Error("Invalid projectId");
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid deployment port");
  }

  const appName = `creative-${safeId}`;

  const appDir = path.join("/var/www/creative-ai/apps", safeId);
  const releasesDir = path.join(appDir, "releases");
  const currentDir = path.join(appDir, "current");

  const releaseId = Date.now().toString();
  const releaseDir = path.join(releasesDir, releaseId);

  const outputDir = path.join(projectRoot, ".output");
  const serverEntry = path.join(outputDir, "server", "index.mjs");

  let previousRelease = null;
  let rollbackSucceeded = false;

  try {
    // 1. Verify production build.
    await fs.access(serverEntry);

    // 2. Identify actual running release first.
    previousRelease = await getRunningRelease(
      appName,
      releasesDir,
    );

    // If PM2 has no running release, fall back to current symlink.
    if (!previousRelease) {
      previousRelease = await getCurrentRelease(
        currentDir,
        appDir,
      );
    }

    // 3. Create new release.
    await fs.mkdir(releaseDir, { recursive: true });

    // 4. Copy environment.
    await fs.copyFile(
      path.join(projectRoot, ".env"),
      path.join(releaseDir, ".env"),
    );

    await fs.chmod(path.join(releaseDir, ".env"), 0o600);

    // 5. Copy production output.
    await fs.cp(outputDir, path.join(releaseDir, ".output"), {
      recursive: true,
    });

    // 6. Create PM2 ecosystem config.
    const ecosystemConfig = {
      apps: [
        {
          name: appName,
          script: path.join(
            releaseDir,
            ".output",
            "server",
            "index.mjs",
          ),
          cwd: releaseDir,
          interpreter: "node",
          node_args: "--env-file=.env",
          exec_mode: "fork",
          instances: 1,
          autorestart: true,
          watch: false,
          out_file: `/home/ubuntu/.pm2/logs/${appName}-out.log`,
          error_file: `/home/ubuntu/.pm2/logs/${appName}-error.log`,
          merge_logs: true,
          max_memory_restart: "500M",
          kill_timeout: 5000,
          env: {
            NODE_ENV: "production",
            HOST: "127.0.0.1",
            PORT: String(port),
            NITRO_HOST: "127.0.0.1",
            NITRO_PORT: String(port),
          },
        },
      ],
    };

    const ecosystemPath = path.join(
      releaseDir,
      "ecosystem.config.cjs",
    );

    await fs.writeFile(
      ecosystemPath,
      `module.exports = ${JSON.stringify(
        ecosystemConfig,
        null,
        2,
      )};`,
    );

    // 7. Explicitly replace old PM2 process with the new release.
    await runPm2(["delete", appName]).catch(() => {});

    await runPm2([
      "start",
      ecosystemPath,
      "--update-env",
    ]);

    // 8. Verify the NEW application, not just any HTTP response.
    const isHealthy = await waitForHealthCheck(
      port,
      safeId,
    );

    if (!isHealthy) {
      throw new Error(
        `TanStack health check failed for ${safeId} on port ${port}`,
      );
    }

    // 9. Switch current only after successful health check.
    await updateCurrentSymlink(releaseDir, currentDir);

    // 10. Save PM2 process list.
    await runPm2(["save"]);

    return {
      success: true,
      projectId: safeId,
      appName,
      port,
      releaseDir,
      currentDir,
      localUrl: `http://127.0.0.1:${port}`,
    };
  } catch (error) {
    console.error(
      `[TanStack Deployment Failed] ${safeId}:`,
      error,
    );

    // 11. Roll back to the actual previous release.
    try {
      await runPm2(["delete", appName]).catch(() => {});

      if (previousRelease) {
        const previousConfig = path.join(
          previousRelease,
          "ecosystem.config.cjs",
        );

        await fs.access(previousConfig);

        await runPm2([
          "start",
          previousConfig,
          "--update-env",
        ]);

        const restored = await waitForServer(port);

        if (!restored) {
          throw new Error(
            "Previous TanStack release could not be restored",
          );
        }

        await updateCurrentSymlink(
          previousRelease,
          currentDir,
        );

        await runPm2(["save"]);

        rollbackSucceeded = true;
      } else {
        // No previous release: ensure failed process is removed.
        await runPm2(["delete", appName]).catch(() => {});

        rollbackSucceeded = true;
      }
    } catch (rollbackError) {
      console.error(
        "[TanStack Rollback Failed]:",
        rollbackError,
      );
    }

    // Remove failed release only after successful rollback.
    // Keep it if rollback fails, for diagnosis and safety.
    if (rollbackSucceeded) {
      await fs.rm(releaseDir, {
        recursive: true,
        force: true,
      }).catch(() => {});
    }

    throw new Error(
      `TanStack deployment failed: ${error.message}`,
    );
  }
}
