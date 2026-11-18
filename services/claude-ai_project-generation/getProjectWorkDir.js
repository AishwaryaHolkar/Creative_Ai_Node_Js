import fs from "fs/promises";
import path from "path";

export async function getProjectWorkDir(project_uuid) {
  const workDir = path.join(process.cwd(), "tmp/react-gen", String(project_uuid));
  await fs.access(workDir);
  return workDir;
}
