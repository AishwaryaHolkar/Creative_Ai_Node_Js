import fs from "fs/promises";
import path from "path";

export async function deployReactBuild(workDir, previewId) {
  const distDir = path.join(workDir, "build");
  const previewDir = path.join(process.cwd(), "public/projects", String(previewId));

  await fs.rm(previewDir, { recursive: true, force: true });
  await fs.mkdir(previewDir, { recursive: true });
  await fs.cp(distDir, previewDir, { recursive: true });

  await fs.writeFile(
    path.join(previewDir, ".htaccess"),
    `RewriteEngine On
RewriteBase /
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . index.html [L]`
  );

  return `/project/${previewId}`;
}
