// File: services/project.service.js

import fs from "fs";
import path from "path";
import archiver from "archiver";

const REACT_GEN_PATH = "/home/ubuntu/creative_ai/tmp/react-gen";

export function isGeneratedProjectAvailable(uuid) {
  const normalized = String(uuid || "").trim();
  if (!normalized) return false;

  const projectPath = path.join(REACT_GEN_PATH, normalized);
  return fs.existsSync(projectPath);
}


export async function downloadProjectService(uuid, res) {
  try {
    // Project folder path
    const projectPath = path.join(REACT_GEN_PATH, uuid);

    // Check exists
    if (!fs.existsSync(projectPath)) {
      return res.status(404).json({
        success: false,
        message: "Project not found",
      });
    }

    // Zip file name
    const zipFileName = `${uuid}.zip`;

    // Response headers
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=${zipFileName}`
    );

    res.setHeader("Content-Type", "application/zip");

    // Create archive
    const archive = archiver("zip", {
      zlib: { level: 9 },
    });

    // Handle archive error
    archive.on("error", function (err) {
      console.error("Archive Error:", err);

      if (!res.headersSent) {
        return res.status(500).json({
          success: false,
          message: "ZIP creation failed",
        });
      }
    });

    // Pipe zip stream
    archive.pipe(res);

    // Add files
    archive.glob("**/*", {
      cwd: projectPath,
      ignore: [
        "node_modules/**",
        "dist/**",
        ".git/**",
        "*.zip",
      ],
    });

    // Finalize
    await archive.finalize();

    console.log(`Project Downloaded: ${uuid}`);
  } catch (error) {
    console.error("downloadProjectService Error:", error);

    if (!res.headersSent) {
      return res.status(500).json({
        success: false,
        message: "Something went wrong",
      });
    }
  }
}
