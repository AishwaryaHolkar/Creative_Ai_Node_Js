import fs from "fs";

export function patchUrl(
  filePath,
  oldUrl,
  newUrl
) {
  try {
    let content = fs.readFileSync(
      filePath,
      "utf8"
    );

    if (!content.includes(oldUrl)) {
      console.warn(
        `[IMAGE PATCHER] URL not found in file: ${filePath}`
      );

      return false;
    }

    content = content.replaceAll(
      oldUrl,
      newUrl
    );

    fs.writeFileSync(
      filePath,
      content,
      "utf8"
    );

    return true;
  } catch (err) {
    console.error(
      `[IMAGE PATCHER] Failed: ${filePath}`,
      err.message
    );

    return false;
  }
}