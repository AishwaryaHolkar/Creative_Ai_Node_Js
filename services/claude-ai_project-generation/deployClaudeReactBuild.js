import path from "path";
import fs from "fs/promises";

export async function deployClaudeReactBuild(workDir, previewId) {
  const distDir = path.join(workDir, "dist");
  const previewDir = path.join(process.cwd(), "public/projects", String(previewId));

  
  await fs.rm(previewDir, { recursive: true, force: true });

  
  await fs.mkdir(previewDir, { recursive: true });

 
  await fs.cp(distDir, previewDir, { recursive: true });

 
  const indexPath = path.join(previewDir, "index.html");

  try {
    let html = await fs.readFile(indexPath, "utf-8");
    const baseHref = `/project/${previewId}/`;

    if (/<base\b[^>]*>/i.test(html)) {
      html = html.replace(/<base\b[^>]*>/i, `<base href="${baseHref}">`);
    } else {
      html = html.replace(
        "<head>",
        `<head>\n    <base href="${baseHref}">`
      );
    }

    await fs.writeFile(indexPath, html);
  } catch (err) {
    console.error("❌ index.html patch failed:", err);
  }

  await fs.writeFile(
    path.join(previewDir, ".htaccess"),
    `RewriteEngine On
RewriteBase /project/${previewId}/
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule . index.html [L]`
  );

  return `/project/${previewId}`;
}





