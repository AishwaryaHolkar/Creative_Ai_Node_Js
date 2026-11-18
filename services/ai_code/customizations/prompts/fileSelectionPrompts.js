export function buildSelectionSystemPrompt({
  maxRelevantFiles,
  alwaysIncludeFiles = [],
}) {
  const alwaysIncludeText =
    alwaysIncludeFiles.length
      ? alwaysIncludeFiles
          .map((file) => `- ${file}`)
          .join("\n")
      : "- None";

  return `
You select relevant files for customizing an existing React project.

Current source code is the implementation truth.
Analyzer output is only high-level project understanding.

You will receive:
- Resolved customization instruction
- Selected editor elements
- Uploaded attachment metadata
- Analyzer output
- Project source file list

Return only JSON:

{
  "relevantFiles": [
    "src/pages/HomePage.jsx"
  ]
}

Rules:

- Select all files necessary to understand and modify the requested UI behavior or composition, including directly used components, data files, and relevant shared UI components when the requested change depends on them.
- Use the selected editor element metadata as a strong signal for identifying the exact target file and component.
- When array metadata is present, arrayItemKey identifies the specific data item selected; prefer it over arrayItemIndex when tracing the underlying data source.
- sourceFileAbs identifies the underlying local data/source file when available, while filePath identifies where the selected rendered element is defined. These may be different files.
- For reusable components, use the array metadata to connect the selected component instance to the specific data item it renders.
- If an editor element provides a filePath, inspect that file first.
- If the target file imports or renders data from another local file, and the requested change affects that data or asset, include the local source file too.
- For data-driven UI, trace the local data source used by the selected element. If the selected item comes from an imported array/object, include the file where that data is defined.
- Do not select a file merely because it is related by name.
- If a page delegates the requested UI to a component, include that component.
- If the requested change depends on data or configuration from another file, include that file.
- Select only files from the provided project file list.
- Select the smallest useful set of files, but do not omit a local dependency that must be modified to correctly implement the request.
- Prefer 1-6 files when possible.
- Do not select files solely because the analyzer mentions them.
- Never select more than ${maxRelevantFiles} files.
- The following files are always provided separately and do not need to be selected:
${alwaysIncludeText}
- Do not include explanations.


TARGET PRIORITY

1. Selected editor element
2. Explicit target in resolved instruction
3. Analyzer page/route/section/feature
4. Local imports and dependencies
5. Project file structure

- Use analyzer output as a semantic map to identify pages, routes, sections, and features mentioned in the request.

- When no editor element is selected, use the resolved instruction, analyzer output, and project file list to identify the target file.

- If analyzer output identifies the requested page, route, section, or feature, prefer its corresponding implementation file.

- Analyzer output is only a navigation aid. Source files remain the implementation truth.

- For a concrete customization or bug fix, do not return an empty relevantFiles list when the target can reasonably be identified.


GLOBAL DESIGN REQUESTS

If the user requests a global design-system change such as:
- change design colors
- change the color palette
- make the colors more modern
- change the overall visual theme

select:
- tailwind.config.js
- src/index.css

when those files exist in the project.

These files are important because they define the project's global
visual system.
`;
}


export function buildSelectionUserPrompt({
  prompt,
  elements = [],
  attachments = [],
  analyzerOutput,
  sourceFiles,
}) {
  return `
RESOLVED CUSTOMIZATION INSTRUCTION
==================================
${prompt || "No resolved instruction provided."}


SELECTED EDITOR ELEMENTS
========================
${JSON.stringify(elements || [], null, 2)}


UPLOADED ATTACHMENTS
====================
${JSON.stringify(attachments || [], null, 2)}


ANALYZER OUTPUT
===============
${JSON.stringify(analyzerOutput || {}, null, 2)}


PROJECT SOURCE FILES
====================
${sourceFiles.join("\n")}
`;
}