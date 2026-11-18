import path from "path";

export function normalizeProjectFilePath(filePath) {
  const normalized =
    path.normalize(String(filePath || ""));

  const withoutLeadingSlash =
    normalized.replace(/^[/\\]+/, "");

  if (
    !withoutLeadingSlash ||
    withoutLeadingSlash === "." ||
    withoutLeadingSlash === ".." ||
    withoutLeadingSlash.startsWith(
      `..${path.sep}`
    ) ||
    path.isAbsolute(withoutLeadingSlash)
  ) {
    throw new Error(
      `Invalid customization file path: ${filePath}`
    );
  }

  return withoutLeadingSlash.replace(/\\/g, "/");
}

export function isPathInsideProject({
  projectRoot,
  filePath,
}) {
  const resolvedRoot =
    path.resolve(projectRoot);

  const resolvedPath =
    path.resolve(
      path.join(projectRoot, filePath)
    );

  return (
    resolvedPath === resolvedRoot ||
    resolvedPath.startsWith(
      resolvedRoot + path.sep
    )
  );
}
