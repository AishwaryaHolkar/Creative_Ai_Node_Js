import dotenv from "dotenv";
dotenv.config();
import fs from "fs";

import {
  PROJECT_GENERATOR_PROMPT,
  REPAIR_SYSTEM_PROMPT,
  CODE_REPAIR_SYSTEM_PROMPT,
  IMAGE_CLASSIFIER_PROMPT,
  ANALYSIS_POLISHER_SYSTEM_PROMPT,
} from "../promptRegistry.js";

import { DESIGN_DIRECTION_PROMPT } from "../prompts/designTheme.js";

import { COMMON_GENERATE_PROMPT } from "../prompts/codegen/common_prompt.js";
import { COMMON_TANSTACK_START_GENERATE_PROMPT } from "../prompts/tanstack_prompts/frontend_codegen.js";
import { STANDARD_APPENDIX_PROMPT } from "../prompts/codegen/marketing_appendix.js";
import { WORKSPACE_APPENDIX_PROMPT } from "../prompts/codegen/workspace_appendix.js";

import { PROJECT_PLANNER_PROMPT } from "../prompts/project_planner.js";
import { SECTION_COMPOSITION_PLANNER_PROMPT } from "../prompts/section_compostion_planner.js";
import { COMPOSITION_RESOLVER_PROMPT } from "../prompts/composition_resolver.js";
import { FULL_STACK_ANALYZER_PROMPT } from "../prompts/tanstack_prompts/full_stack_planner.js";
import { BACKEND_PLANNER_PROMPT } from "../prompts/tanstack_prompts/backend_planner.js";
import { BACKEND_CODEGEN_PROMPT } from "../prompts/tanstack_prompts/backend_codegen.js";
import { BACKEND_REPAIR_PROMPT } from "../prompts/tanstack_prompts/backend_repair.js";

import { extractJson } from "../utils/extractJson.js";
import { streamLLM, generateLLM } from "./llmEntryPoints.js";
export { streamLLM, generateLLM };

function interpolatePrompt(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const value = values[key];
    return value === undefined || value === null ? "" : String(value);
  });
}

function getImplementationAppendix(layout) {
  switch (layout) {
    case "workspace":
      return WORKSPACE_APPENDIX_PROMPT;

    case "minimal":
    case "standard":
    default:
      return STANDARD_APPENDIX_PROMPT;
  }
}

function formatJsonBlock(value) {
  return JSON.stringify(value ?? {}, null, 2);
}

function formatBoilerplateContext(ctx) {
  if (!ctx) return "(none)";

  // files alag, baaki (fileTree, metadata, rules) JSON mein
  const { files = {}, ...rest } = ctx;

  const filesText = Object.entries(files)
    .map(
      ([filePath, content]) =>
        `=== ${filePath} ===\n${content}\n=== END ${filePath} ===`,
    )
    .join("\n\n");

  return `${formatJsonBlock(rest)}

EXISTING FILES (full contents)
==============================
${filesText}`;
}

export async function plannerRequirements({ userPrompt, config }) {
  console.log("Planning requirements...");

  const systemPrompt = PROJECT_PLANNER_PROMPT;

  const fullText = await streamLLM({
    systemPrompt,
    userPrompt,
    model: "claude-sonnet-5-5",
    provider: "anthropic",
    maxOutputTokens: 15000,
  });
  console.log("Planner raw response received");

  const jsonText = extractJson(fullText);
  const analysis = JSON.parse(jsonText);

  return analysis;
}

export async function generateCode({
  applicationPlan,
  designTheme,
  config,
  onChunk,
}) {
  console.log("Generating full project...");

  const systemPrompt = COMMON_GENERATE_PROMPT.replace(
    "{{IMPLEMENTATION_APPENDIX}}",
    getImplementationAppendix(applicationPlan.layout),
  );

  const userPrompt = `
Generate the complete React project.

The Application Plan is authoritative and should be implemented faithfully. Treat every resolved planning decision as intentional unless explicitly marked optional.

Implement every page, shared component, section, requirement, navigation behavior, composition, and application behavior exactly according to the Application Plan.

Do not invent additional pages, features, workflows, compositions, or design direction beyond what is defined below.

APPLICATION PLAN
================

${formatJsonBlock(applicationPlan)}

DESIGN THEME
============

${formatJsonBlock(designTheme)}
`;

  /**
   * GENERATE
   */
  // await streamLLM({
  //   systemPrompt,
  //   userPrompt,
  //   onChunk,
  //   model: config.modelId,
  //   maxOutputTokens:
  //     config.maxTokens,
  // });

  await streamLLM({
    systemPrompt,
    userPrompt,
    onChunk,
    model: "gpt-6.1-sol",
    maxOutputTokens: config.maxTokens,
    provider: "openai",
  });

  console.log("Generation complete");
}

export async function generateTanStackCode({
  applicationPlan,
  designTheme,
  backendContext,
  existingProjectContext,
  generationMode = "frontend_only_existing_backend",
  config,
  onChunk,
}) {
  console.log("Generating TanStack Start frontend...");

  if (!applicationPlan) {
    throw new Error("Application Plan is required.");
  }

  if (!designTheme) {
    throw new Error("Design Theme is required.");
  }

  if (!backendContext) {
    throw new Error("Backend context is required.");
  }

  if (!existingProjectContext) {
    throw new Error("Existing project context is required.");
  }

  const systemPrompt = COMMON_TANSTACK_START_GENERATE_PROMPT.replace(
    "{{IMPLEMENTATION_APPENDIX}}",
    getImplementationAppendix(applicationPlan.layout),
  );

  const userPrompt = `
Generate the frontend for an EXISTING TanStack Start project.

GENERATION MODE
===============

${generationMode}

CRITICAL RULES
==============

- The backend has already been generated.
- Generate frontend code only.
- Do not regenerate, overwrite, or modify backend files.
- Reuse existing server functions and their actual exports.
- Follow the existing authentication system, router, dependencies, and styling setup.
- Do not invent server functions, API endpoints, database schemas, or data fields.
- Follow the Application Plan and Design Theme faithfully.
- Use the Backend Context to determine relevant operations and their contracts.
- Use Existing Project Context as the source of truth for actual imports and implementation details.
- If a planned operation is missing from the actual project context, do not invent it.
- Preserve the existing project structure and protected files.
- Follow the output file format defined in the system prompt.

APPLICATION PLAN
================

${formatJsonBlock(applicationPlan)}

DESIGN THEME
============

${formatJsonBlock(designTheme)}

BACKEND CONTEXT
===============

${formatJsonBlock(backendContext)}

EXISTING PROJECT CONTEXT
========================

${formatJsonBlock(existingProjectContext)}

IMPLEMENTATION REQUIREMENTS
===========================

1. Implement all required pages, sections, and user interactions.
2. Connect pages to the appropriate existing backend functions.
3. Follow actual function inputs, outputs, and validation requirements.
4. Respect authentication and role restrictions.
5. Handle loading, empty, success, and error states.
6. Use real backend data for business entities.
7. Do not create mock backend services or fabricated business records.
8. Keep client-side state only where appropriate and required.
9. Reuse existing styling utilities and shared components where appropriate.
10. Do not modify backend, authentication, database, or protected configuration files.
`;

  await streamLLM({
    systemPrompt,
    userPrompt,
    onChunk,
    model: config.modelId,
    maxOutputTokens: config.maxTokens,
    provider: config.provider || "openai",
  });

  console.log("TanStack Start frontend generation complete.");
}

export async function sectionCompositionCall(analysis, designTheme, config={}) {
  if (!analysis || !designTheme) {
    throw new Error(
      "Both analysis and designTheme are required for section composition.",
    );
  }
  let raw = "";

  try {
    const userMergePrompt = `
ENRICH THE FOLLOWING APPLICATION PLAN

${JSON.stringify(analysis, null, 2)}

Design Theme (Reference Only):
${JSON.stringify(designTheme, null, 2)}

Use the Design Theme only as composition context. Its guiding principles, signature system, anti-patterns, and material/surface philosophy should influence hierarchy, emphasis, whitespace, imagery, rhythm, and communication.

Treat the Design Theme as expression vocabulary, not as a limit on emotional intensity. Resolve each section's emotional emphasis from its purpose first, then express it within the Design Theme.

Ignore rendering details such as colors, typography, spacing, radius, and motion values. Those are CodeGen responsibilities.

Do NOT modify, regenerate, reinterpret, reproduce, or include the Design Theme in the output.

Return the original application plan with composition metadata added to every section only.

Return ONLY valid JSON.
`;

    const response = await generateLLM({
      provider: config.provider || "openai",
      model: config.modelId || "gpt-6.1-terra",
      systemPrompt: SECTION_COMPOSITION_PLANNER_PROMPT,
      userPrompt: userMergePrompt,
      maxOutputTokens: 20000,
    });

    raw = extractJson(response);

    const enrichedAnalysis = JSON.parse(raw);

    if (
      !enrichedAnalysis ||
      typeof enrichedAnalysis !== "object" ||
      !Array.isArray(enrichedAnalysis.pages)
    ) {
      throw new Error(
        "Invalid section composition structure returned by model",
      );
    }

    return enrichedAnalysis;
  } catch (error) {
    console.error("Section composition generation failed:");
    console.error(error);

    if (raw) {
      fs.writeFileSync("planner_raw.json", raw);

      const match = error.message.match(/position (\d+)/);

      if (match) {
        const pos = Number(match[1]);

        console.log("\n===== JSON ERROR CONTEXT =====\n");
        console.log(
          raw.substring(
            Math.max(0, pos - 300),
            Math.min(raw.length, pos + 300),
          ),
        );
        console.log("\n==============================\n");
      }
    }

    throw error;
  }
}

export async function sectionResolutionCall(projectPlan, designTheme) {
  if (!projectPlan || !designTheme) {
    throw new Error(
      "Both projectPlan and designTheme are required for composition resolution.",
    );
  }

  if (!Array.isArray(projectPlan.pages)) {
    throw new Error("Invalid projectPlan: pages array is required.");
  }

  let raw = "";

  try {
    const userMergePrompt = `
Resolve the existing section compositions in the following Complete Project Plan using the provided Design Theme.

COMPLETE PROJECT PLAN JSON:
${JSON.stringify(projectPlan, null, 2)}

DESIGN THEME JSON:
${JSON.stringify(designTheme, null, 2)}

Return the complete updated Project Plan JSON, replacing only
pages[].sections[].composition with the resolved composition.

Return ONLY valid JSON.
`;

    const response = await generateLLM({
      provider: "anthropic",
      model: "claude-sonnet-5-5",
      systemPrompt: COMPOSITION_RESOLVER_PROMPT,
      userPrompt: userMergePrompt,
      maxOutputTokens: 20000,
    });

    raw = extractJson(response);

    const resolvedProjectPlan = JSON.parse(raw);

    if (
      !resolvedProjectPlan ||
      typeof resolvedProjectPlan !== "object" ||
      !Array.isArray(resolvedProjectPlan.pages)
    ) {
      throw new Error(
        "Invalid Composition Resolver output: pages array is required.",
      );
    }

    // Validate section composition schema.
    for (const page of resolvedProjectPlan.pages) {
      if (!Array.isArray(page.sections)) {
        throw new Error(
          "Invalid Composition Resolver output: page sections array is required.",
        );
      }

      for (const section of page.sections) {
        const composition = section.composition;

        if (
          !composition ||
          typeof composition !== "object" ||
          Array.isArray(composition)
        ) {
          throw new Error(
            `Missing composition object in section: ${section.name || "unknown"}`,
          );
        }

        const expectedFields = ["layout", "hierarchy", "imagery", "behavior"];

        const actualFields = Object.keys(composition);

        if (
          actualFields.length !== expectedFields.length ||
          !expectedFields.every((field) => actualFields.includes(field))
        ) {
          throw new Error(
            `Invalid composition fields in section: ${section.name || "unknown"}`,
          );
        }

        for (const field of expectedFields) {
          if (typeof composition[field] !== "string") {
            throw new Error(
              `Composition field "${field}" must be a string in section: ${
                section.name || "unknown"
              }`,
            );
          }
        }
      }
    }

    return resolvedProjectPlan;
  } catch (error) {
    console.error("Composition Resolver failed:");
    console.error(error);

    if (raw) {
      fs.writeFileSync("resolver_raw.json", raw, "utf8");

      const match = error.message.match(/position (\d+)/);

      if (match) {
        const pos = Number(match[1]);

        console.log("\\n===== JSON ERROR CONTEXT =====\\n");
        console.log(
          raw.substring(
            Math.max(0, pos - 300),
            Math.min(raw.length, pos + 300),
          ),
        );
        console.log("\\n==============================\\n");
      }
    }

    throw error;
  }
}

export async function designThemeCall(analysis, config) {
  try {
    const userMergePrompt = `
APPLICATION PLAN

${JSON.stringify(analysis, null, 2)}

Return ONLY valid JSON.
`;

    const response = await generateLLM({
      model: config.modelId || "gpt-6-luna",
      systemPrompt: DESIGN_DIRECTION_PROMPT,
      userPrompt: userMergePrompt,
      maxOutputTokens: 10000,
      provider: config.provider || "openai",
    });

    const designTheme = JSON.parse(extractJson(response));

    if (
      !designTheme ||
      typeof designTheme !== "object" ||
      Array.isArray(designTheme)
    ) {
      throw new Error("Model did not return a valid JSON object.");
    }

    return designTheme;
  } catch (error) {
    console.error("Design theme generation failed:", error);

    return {
      palette: {
        background: "#ffffff",
        surface: "#f8fafc",
        surface_alt: "#f1f5f9",
        border: "#e2e8f0",
        primary: "#0f172a",
        primary_hover: "#1e293b",
        text_primary: "#0f172a",
        text_secondary: "#475569",
        text_muted: "#64748b",
      },
      typography: {
        heading_font: "DM Sans",
        body_font: "DM Sans",
        mono_font: null,
        heading_weight: "700",
        heading_style: "normal",
        body_style: "normal",
      },
      shape: {
        border_radius: "8px",
        card_style: "outlined",
        input_style: "outlined",
      },
      surface_rhythm: [
        "light surface",
        "image-led section",
        "surface_alt",
        "light surface",
      ],
      motion: {
        intensity: "subtle",
        style: "fade and translate",
      },
      signature_elements: [],
      do_not: [],
    };
  }
}

export async function heroComposeCall(analysis, designTheme) {
  if (!analysis || !designTheme) {
    throw new Error(
      "Both analysis and designTheme are required for hero composition.",
    );
  }

  let raw = "";

  try {
    const userMergePrompt = `
ANALYSIS PLAN:

${JSON.stringify(analysis, null, 2)}

DESIGN THEME:

${JSON.stringify(designTheme, null, 2)}
`;

    const response = await generateLLM({
      provider: "openai",
      model: "gpt-5.6-terra",
      systemPrompt: HERO_COMPOSITION_PROMPT,
      userPrompt: userMergePrompt,
      maxOutputTokens: 5000,
    });

    raw = extractJson(response);

    console.log("Hero Composition Response Length:", raw.length);
    console.log("Last 1000 chars:\n", raw.slice(-1000));

    const heroComposition = JSON.parse(raw);

    if (
      !heroComposition ||
      typeof heroComposition !== "object" ||
      !heroComposition.hero_composition ||
      typeof heroComposition.hero_composition !== "object"
    ) {
      throw new Error("Invalid hero composition structure returned by model.");
    }

    console.log(
      "Hero composition generated:",
      JSON.stringify(heroComposition, null, 2),
    );

    return heroComposition;
  } catch (error) {
    console.error("Hero composition generation failed:");
    console.error(error);

    if (raw) {
      fs.writeFileSync("heroComposition.json", raw);

      const match = error.message.match(/position (\d+)/);

      if (match) {
        const pos = Number(match[1]);

        console.log("\n===== JSON ERROR CONTEXT =====\n");
        console.log(
          raw.substring(
            Math.max(0, pos - 300),
            Math.min(raw.length, pos + 300),
          ),
        );
        console.log("\n==============================\n");
      }
    }

    throw error;
  }
}

export async function fullStackPlannerRequirements({ userPrompt, config }) {
  console.log("Planning requirements...");

  const systemPrompt = FULL_STACK_ANALYZER_PROMPT;

  const fullText = await streamLLM({
    systemPrompt,
    userPrompt,
    model: config.modelId || "claude-sonnet-5-5",
    provider: config.provider || "anthropic",
    maxOutputTokens: 20000,
  });
  console.log("Planner raw response received");

  const jsonText = extractJson(fullText);
  const analysis = JSON.parse(jsonText);

  return analysis;
}
export async function backendPlannerRequirements({
  fullStackAnalysis,
  config,
}) {
  console.log("Backend Planning requirements...");

  const systemPrompt = BACKEND_PLANNER_PROMPT;

  const userPrompt = `
APPLICATION PLAN

${JSON.stringify(fullStackAnalysis, null, 2)}

Return ONLY valid JSON.
`;

  const fullText = await streamLLM({
    systemPrompt,
    userPrompt,
    model: config.modelId || "gpt-6.1-terra",
    provider: config.provider || "openai",
    maxOutputTokens: 30000,
  });
  console.log("Planner raw response received");

  const jsonText = extractJson(fullText);
  const analysis = JSON.parse(jsonText);

  return analysis;
}

export async function generateBackendCode({
  contract,
  projectContext,
  boilerplateContext,
  previousErrors,
  config,
  onChunk,
}) {
  console.log("Generating backend...");

  if (!contract || !contract.data_model) {
    throw new Error("Invalid backend contract: data_model is missing.");
  }

  const systemPrompt = `
${BACKEND_CODEGEN_PROMPT}

CRITICAL OUTPUT REQUIREMENTS:

- Your response MUST contain actual file blocks.
- The first output must begin with a <<<FILE: ...>>> marker.
- Never respond with a summary, explanation, or confirmation instead of files.
- Every file must use this exact structure:

<<<FILE: relative/path/from/project/root>>>
Complete file content
<<<ENDFILE>>>

- Use paths relative to the existing project root.
- Do not use absolute paths or paths containing "..".
- Do not wrap files in Markdown code fences.
- Close every file block with <<<ENDFILE>>>.
- Generate implementation files, not just a plan.
- Follow the supplied contract and project context.
`;

  const userPrompt = `
Implement the backend for the existing TanStack Start project.

Use the provided contract as the source of truth for required
backend behavior. Use the boilerplate context to understand the
existing implementation and determine which files need changes.

IMPLEMENTATION RULES
====================
- Reuse the existing Prisma client and Better Auth configuration.
- Preserve existing Better Auth models; never duplicate them.
- Follow the existing authentication and authorization helpers.
- Synchronize signup-role configuration with the contract when
  required by the authentication rules.
- Derive resource ownership from the authenticated session.
  Never trust client-supplied owner IDs for authorization.
- Preserve existing frontend files and unrelated configuration.
- Do not overwrite environment files or invent secret values.
- Do not add dependencies unless genuinely required and justified.
- Do not generate frontend UI or unrelated features.
- Do not invent additional business capabilities.
- Implement only what the contract requires.
- If required context is missing, do not invent the existing
  architecture. Make only safe, contract-supported changes.

CONTRACT
========
${formatJsonBlock(contract)}

PROJECT CONTEXT
===============
${formatJsonBlock(projectContext || {})}

BOILERPLATE CONTEXT
===================
${formatBoilerplateContext(boilerplateContext)}

PREVIOUS ERRORS
===============
${formatJsonBlock(previousErrors || [])}

REQUIRED OUTPUT
===============
Return complete implementation files using the exact file-block
format specified in the system instructions.

Begin immediately with the first <<<FILE: ...>>> marker.
`;

  console.log("System prompt length:", systemPrompt.length);
  console.log("User prompt length:", userPrompt.length);

  let debugBuffer = "";

  await streamLLM({
    systemPrompt,
    userPrompt,

    onChunk: (chunk) => {
      debugBuffer += chunk;

      // Log each file marker exactly once
      const fileRegex = /<<<FILE:\s*(.*?)>>>/g;
      let match;
      let consumedUpTo = 0;

      while ((match = fileRegex.exec(debugBuffer)) !== null) {
        console.log(`📄 CodeGen writing file: ${match[1].trim()}`);
        consumedUpTo = fileRegex.lastIndex;
      }

      // Drop everything already logged
      if (consumedUpTo > 0) {
        debugBuffer = debugBuffer.slice(consumedUpTo);
      }

      // Keep only a possible half-received marker for the next chunk
      const open = debugBuffer.lastIndexOf("<<<");
      debugBuffer =
        open === -1 ? debugBuffer.slice(-2) : debugBuffer.slice(open);

      // Safety cap
      if (debugBuffer.length > 500) {
        debugBuffer = debugBuffer.slice(-200);
      }

      return onChunk(chunk);
    },

    model: config.modelId || "gpt-6-luna",
    maxOutputTokens: config.maxTokens || 60000,
    provider: config.provider || "anthropic",
  });

  console.log("Backend generation complete");
}

/**
 * PHASE 3: REPAIR MISSING FILES
 */
export async function repairMissingFiles({
  missingFiles,
  contextFiles,
  onChunk,
}) {
  console.log("Repairing missing files...");

  const missingText = missingFiles
    .map(
      (m, index) =>
        `${index + 1}. ${m.missing_path}\n   Imported by: ${m.imported_by.join(", ")}`,
    )
    .join("\n");

  let contextBlock = "";
  for (const [name, content] of Object.entries(contextFiles)) {
    contextBlock += `\n\n### ${name}\n\`\`\`\n${content}\n\`\`\``;
  }

  const userPrompt = `
Missing files:

${missingText}

Context (existing files):
${contextBlock}

Generate ONLY the missing files.
`;

  await streamLLM({
    systemPrompt: REPAIR_SYSTEM_PROMPT,
    userPrompt,
    onChunk,
  });

  console.log("Repair complete");
}

export async function repairCodeErrors({
  errors,
  files,
  onChunk,
  errorType = "build",
}) {
  let fileBlock = "";

  for (const file of files) {
    fileBlock += `

### FILE: ${file.filePath}

\`\`\`
${file.content}
\`\`\`
`;
  }

  const userPrompt = `
The generated project contains ${errorType} errors.

Reported Errors:

${errors}

Repair only the affected files below.

Affected Files:

${fileBlock}

Your goal is to resolve the reported errors while preserving the existing functionality and UI.

Return only repaired FILE blocks.
`;

  await streamLLM({
    systemPrompt: CODE_REPAIR_SYSTEM_PROMPT,
    userPrompt,
    onChunk,
  });
}

export async function repairBackendCode({
  contract,
  boilerplateContext,
  repairContext,
  validationErrors,
  previousAttempts = [],
  config,
  onChunk,
}) {
  console.log("Repairing backend...", config);

  if (!contract || !contract.data_model) {
    throw new Error("Invalid backend contract: data_model is missing.");
  }

  if (!Array.isArray(validationErrors) || validationErrors.length === 0) {
    throw new Error("Backend Repair requires validation errors.");
  }

  if (
    !repairContext ||
    !repairContext.files ||
    Object.keys(repairContext.files).length === 0
  ) {
    throw new Error("Backend Repair requires relevant source files.");
  }

  const systemPrompt = `
${BACKEND_REPAIR_PROMPT}

CRITICAL OUTPUT REQUIREMENTS:

- Your response MUST contain actual corrected file blocks.
- Generate only files that require modification.
- The first output must begin with a <<<FILE: ...>>> marker.
- Never respond with explanations, summaries, or confirmation.
- Every file must use this exact structure:

<<<FILE: relative/path/from/project/root>>>
Complete corrected file content
<<<ENDFILE>>>

- Use paths relative to the existing project root.
- Do not use absolute paths or paths containing "..".
- Do not use Markdown code fences.
- Every modified file must contain its complete corrected content.
- Never emit partial files or placeholders.
`;

  const userPrompt = `
Repair the existing backend implementation using the supplied
validation errors.

Your task is to FIX the reported implementation errors while
preserving the existing backend architecture and functionality.

REPAIR RULES
============
- Fix the actual root cause of each reported error.
- Do not suppress errors using any, @ts-ignore, unsafe type
  assertions, or non-null assertions.
- Preserve the Backend Planner contract exactly.
- Preserve existing business logic, permissions, ownership,
  authentication, and validation requirements.
- Reuse the actual boilerplate APIs and existing implementations.
- Do not invent API signatures or dependency behavior.
- Do not rewrite unrelated files.
- Do not remove required functionality to make validation pass.
- Do not modify frontend files.
- Modify only files necessary to resolve the reported errors.
- Return complete contents for every modified file.
- If an error cannot be safely fixed with the supplied context,
  do not invent a workaround. Report the unresolved blocker.

BACKEND CONTRACT
================
${formatJsonBlock(contract)}

BOILERPLATE CONTEXT
===================
${formatBoilerplateContext(boilerplateContext)}

VALIDATION ERRORS
=================
${formatJsonBlock(validationErrors)}

PREVIOUS REPAIR ATTEMPTS
========================
${formatJsonBlock(previousAttempts)}

RELEVANT GENERATED SOURCE FILES
===============================
${formatJsonBlock(repairContext.files)}

REQUIRED OUTPUT
===============
Return only complete corrected file blocks using the exact
file-block format specified in the system instructions.

Begin immediately with the first <<<FILE: ...>>> marker.
`;

  console.log("Repair system prompt length:", systemPrompt.length);
  console.log("Repair user prompt length:", userPrompt.length);

  let debugBuffer = "";

  await streamLLM({
    systemPrompt,
    userPrompt,

    onChunk: (chunk) => {
      debugBuffer += chunk;

      const fileRegex = /<<<FILE:\s*(.*?)>>>/g;
      let match;
      let consumedUpTo = 0;

      while ((match = fileRegex.exec(debugBuffer)) !== null) {
        console.log(`🔧 Repairing file: ${match[1].trim()}`);
        consumedUpTo = fileRegex.lastIndex;
      }

      if (consumedUpTo > 0) {
        debugBuffer = debugBuffer.slice(consumedUpTo);
      }

      const open = debugBuffer.lastIndexOf("<<<");

      debugBuffer =
        open === -1 ? debugBuffer.slice(-2) : debugBuffer.slice(open);

      if (debugBuffer.length > 500) {
        debugBuffer = debugBuffer.slice(-200);
      }

      return onChunk?.(chunk);
    },

    model: config.modelId || "claude-sonnet-5-5",
    maxOutputTokens: config.maxTokens || 30000,
    provider: config.provider || "anthropic",
  });

  console.log("Backend repair generation complete");
}

export async function repairFrontendCode({
  analysis,
  backendPlanner,
  repairContext,
  validationErrors,
  previousAttempts = [],
  config,
  onChunk,
}) {
  if (!analysis || !backendPlanner) {
    throw new Error("Frontend repair requires analysis and backendPlanner.");
  }

  if (!repairContext || !Array.isArray(repairContext.files)) {
    throw new Error("Frontend repair context is invalid.");
  }

  const systemPrompt = `
You are an expert React and TanStack Start frontend repair engineer.

Your task is to repair an existing generated frontend application.

STRICT RULES:

1. Fix the actual root cause of the validation errors.
2. Do not hide errors or disable validation.
3. Preserve existing application behavior and design.
4. Use the existing backend APIs and backend contract.
5. Do not create or modify backend files.
6. Do not modify environment files, secrets, or configuration files
   unless they are explicitly included in the allowed file list.
7. Only generate files included in the allowed file list.
8. Do not generate unrelated files.
9. Return complete file contents, not partial snippets.
10. Do not replace the entire application unnecessarily.
11. Keep TanStack Router conventions and existing project structure.
12. Do not invent APIs, database fields, or backend functionality.

You will receive:
- Analyzer output
- Backend Planner output
- Existing frontend source files
- Frontend validation errors
- Previous repair attempts

Use these sources to identify and fix the issue.
`;

  const userPrompt = `
REPAIR THE FRONTEND APPLICATION.

ANALYSIS:
${formatJsonBlock(analysis)}

BACKEND PLANNER:
${formatJsonBlock(backendPlanner)}

ALLOWED FILES:
${repairContext.allowedFiles.join("\n")}

EXISTING FRONTEND FILES:
${repairContext.files
  .map(
    (file) => `
FILE: ${file.path}
\`\`\`
${file.content}
\`\`\`
`,
  )
  .join("\n")}

FRONTEND VALIDATION ERRORS:
${formatJsonBlock(validationErrors)}

PREVIOUS REPAIR ATTEMPTS:
${formatJsonBlock(previousAttempts)}

IMPORTANT:
- Only repair the frontend.
- Do not modify backend implementation.
- Only output files from the allowed file list.
- Return complete file contents for each changed file.
`;

  await streamLLM({
    systemPrompt,
    userPrompt,

    onChunk: (chunk) => {
      return onChunk ? onChunk(chunk) : true;
    },

    model: config.modelId || "gpt-6-luna",
    maxOutputTokens: config.maxTokens || 30000,
    provider: config.provider || "openai",
  });
}
