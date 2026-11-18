import fs from "fs";
import path from "path";

import {
  sectionCompositionCall,
} from "../services/ai_code/core/modelGateway.js";

import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Common filter for Normal Analyzer and Full-Stack Analyzer.
 * Keeps only the context needed by Section Composition Planner.
 */
function buildCompositionInput(analysis) {
  return {
    project_title: analysis.project_title,
    project_description: analysis.project_description,
    project_archetype: analysis.project_archetype,
    domain: analysis.domain,
    target_audience: analysis.target_audience,

    // Visual/layout context
    layout: analysis.layout,
    global_requirements: analysis.global_requirements || [],

    // Preserve the existing page and section structure
    pages: analysis.pages || [],

    // Keep shared components in their original format
    shared_components: analysis.shared_components || [],
  };
}

/**
 * Merge section composition into the original analysis.
 *
 * The original analysis remains the source of truth for:
 * pages, sections, routes, purposes, features and business logic.
 *
 * Composition fields are added to their matching sections.
 */
function buildProjectSpec(analysis, composition) {
  const compositionPages = Array.isArray(composition.pages)
    ? composition.pages
    : [];

  const compositionPageMap = new Map(
    compositionPages.map((page) => [page.name, page])
  );

  const pages = (analysis.pages || []).map((page) => {
    const compositionPage = compositionPageMap.get(page.name);

    if (!compositionPage) {
      return page;
    }

    const compositionSections = Array.isArray(compositionPage.sections)
      ? compositionPage.sections
      : [];

    const compositionSectionMap = new Map(
      compositionSections.map((section) => [section.name, section])
    );

    return {
      ...page,
      sections: (page.sections || []).map((section) => {
        const compositionSection = compositionSectionMap.get(section.name);

        if (!compositionSection) {
          return section;
        }

        // Add composition fields without replacing original section fields.
        const {
          name,
          purpose,
          ...compositionFields
        } = compositionSection;

        return {
          ...section,
          composition: compositionFields,
        };
      }),
    };
  });

  return {
    ...analysis,
    pages,
  };
}

async function run() {
  try {
    const outputDir = path.join(__dirname, "output");

    const analysisPath = path.join(
      outputDir,
      "full-stack-analysis.json"
    );

    const designThemePath = path.join(
      outputDir,
      "design-theme.json"
    );

    const compositionPath = path.join(
      outputDir,
      "section-composition.json"
    );

    const projectSpecPath = path.join(
      outputDir,
      "project-spec.json"
    );

    const analysis = JSON.parse(
      fs.readFileSync(analysisPath, "utf8")
    );

    const designTheme = JSON.parse(
      fs.readFileSync(designThemePath, "utf8")
    );

    // Step 1: Prepare input for Section Composition Planner.
    const compositionInput = buildCompositionInput(analysis);

    // Step 2: Generate section composition.
    const composition = await sectionCompositionCall(
      compositionInput,
      designTheme
    );

    // Step 3: Save the original composition output.
    fs.writeFileSync(
      compositionPath,
      JSON.stringify(composition, null, 2),
      "utf8"
    );

    // Step 4: Merge analysis and composition into one project spec.
    const projectSpec = buildProjectSpec(
      analysis,
      composition
    );

    // Step 5: Save the combined project specification.
    fs.writeFileSync(
      projectSpecPath,
      JSON.stringify(projectSpec, null, 2),
      "utf8"
    );

    console.log("✅ Section composition generated successfully");
    console.log("✅ Project spec generated successfully");
    console.log(`📄 Project spec: ${projectSpecPath}`);
  } catch (err) {
    console.error("❌ Section composition generation failed:", err);
    process.exitCode = 1;
  }
}

run();