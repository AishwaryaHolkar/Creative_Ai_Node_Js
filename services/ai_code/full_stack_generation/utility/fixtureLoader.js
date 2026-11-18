import fs from "fs/promises";
import path from "path";

const OUTPUT_DIR = path.resolve(
  process.cwd(),
  "scripts",
  "output"
);

const FIXTURE_FILES = {
  analyzer: "full-stack-analysis.json",
  designTheme: "design-theme.json",
  sectionComposition: "section-composition.json",
  backendPlanner: "backend-planner.json",
  projectSpec: "project-spec.json",
};

export async function loadFixture(stageName) {
  const filename = FIXTURE_FILES[stageName];

  if (!filename) {
    throw new Error(`Unknown fixture stage: ${stageName}`);
  }

  const filePath = path.join(OUTPUT_DIR, filename);

  try {
    const content = await fs.readFile(filePath, "utf8");
    const data = JSON.parse(content);

    console.log(`[Fixture] Loaded ${stageName}: ${filename}`);

    return data;
  } catch (error) {
    throw new Error(
      `Failed to load fixture ${filename}: ${error.message}`
    );
  }
}