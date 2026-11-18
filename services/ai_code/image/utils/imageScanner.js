import fs from "fs";
import path from "path";

const SCAN_DIRECTORIES = [
  "src",
  "prisma"
];

const SUPPORTED_EXTENSIONS = [
  ".js",
  ".jsx",
  ".ts",
  ".tsx"
];

const ALT_WINDOW = 250;

function getFilesRecursive(
  dir,
  results = []
) {
  if (!fs.existsSync(dir)) {
    return results;
  }

  const entries =
    fs.readdirSync(dir);

  entries.forEach((entry) => {

    const fullPath =
      path.join(dir, entry);

    const stat =
      fs.statSync(fullPath);

    if (stat.isDirectory()) {

      getFilesRecursive(
        fullPath,
        results
      );

      return;
    }

    const ext =
      path.extname(fullPath);

    if (
      SUPPORTED_EXTENSIONS.includes(
        ext
      )
    ) {
      results.push(fullPath);
    }

  });

  return results;
}

function findNearestAlt(
  content,
  urlIndex
) {
  const start =
    Math.max(
      0,
      urlIndex - ALT_WINDOW
    );

  const end =
    Math.min(
      content.length,
      urlIndex + ALT_WINDOW
    );

  const nearbyText =
    content.substring(
      start,
      end
    );

  const altRegex =
  /(?:alt|\w*Alt)\s*[:=]\s*["'`]([^"'`]+)["'`]/gi;

  let match;

  let nearestAlt = null;

  let nearestDistance =
    Number.MAX_SAFE_INTEGER;

  while (
    (match =
      altRegex.exec(
        nearbyText
      ))
  ) {

    const alt =
      match[1].trim();

    const altPosition =
      start + match.index;

    const distance =
      Math.abs(
        altPosition -
        urlIndex
      );

    if (
      distance <
      nearestDistance
    ) {

      nearestDistance =
        distance;

      nearestAlt =
        alt;

    }

  }

  return nearestAlt;
}

function extractCandidates(
  filePath,
  content
) {
  const candidates = [];

  const picsumRegex =
    /https:\/\/picsum\.photos\/[^"'`\s)]+/g;

  let match;

  while (
    (match =
      picsumRegex.exec(
        content
      ))
  ) {

    const oldUrl =
      match[0];

    const alt =
      findNearestAlt(
        content,
        match.index
      );

    candidates.push({
      filePath,
      oldUrl,
      alt
    });

  }

  return candidates;
}

export function scanProject(
  projectRoot
) {

  console.log(
    "\n[IMAGE SCANNER] Starting scan..."
  );

  const allFiles = [];

  SCAN_DIRECTORIES.forEach(
    (dir) => {

      const fullDir =
        path.join(
          projectRoot,
          dir
        );

      getFilesRecursive(
        fullDir,
        allFiles
      );

    }
  );

  console.log(
    `[IMAGE SCANNER] Files found: ${allFiles.length}`
  );

  const candidates = [];

  allFiles.forEach(
    (filePath) => {

      try {

        const content =
          fs.readFileSync(
            filePath,
            "utf8"
          );

        if (
          !content.includes(
            "picsum.photos"
          )
        ) {
          return;
        }

        const found =
          extractCandidates(
            filePath,
            content
          );

        if (
          found.length
        ) {

          console.log(
            `[IMAGE SCANNER] ${path.relative(
              projectRoot,
              filePath
            )} -> ${found.length} image(s)`
          );

        }

        candidates.push(
          ...found
        );

      } catch (err) {

        console.error(
          `[IMAGE SCANNER] Failed: ${filePath}`,
          err.message
        );

      }

    }
  );

  console.log(
    `[IMAGE SCANNER] Total images found: ${candidates.length}`
  );

  return candidates;
}