import fs from "fs/promises";

import { projectScanner } from "./scanner/projectScanner.js";
import { CUSTOMIZATION_SUGGESTION_PROMPT } from "./prompts/suggestion.prompt.js";
import { generateSuggestionsLLM } from "./llm.service.js";

const MAX_FILE_CHARS = 6000;

export async function generateSuggestions({
    projectPath,
    originalPrompt,
    analyzerOutput
}) {

    // Scan generated project
    const project = await projectScanner(projectPath);

    // Read important project files
    const projectFiles = await readImportantFiles(project);

    // Build user prompt
    const userPrompt = buildUserPrompt({
        originalPrompt,
        analyzerOutput,
        project,
        projectFiles
    });

    // Generate suggestions
    return await generateSuggestionsLLM({
        systemPrompt: CUSTOMIZATION_SUGGESTION_PROMPT,
        userPrompt
    });

}

async function readImportantFiles(project) {

    const files = [];

    const targets = [
        ...project.pages,
        ...project.components,
        ...project.layouts
    ];

    for (const file of targets) {

        try {

            const content = await fs.readFile(
                file.absolutePath,
                "utf8"
            );

            files.push({
                path: file.relativePath,
                content: content.substring(0, MAX_FILE_CHARS)
            });

        } catch (error) {

            console.warn(
                `Unable to read ${file.relativePath}`,
                error.message
            );

        }

    }

    return files;

}

function buildUserPrompt({
    originalPrompt,
    analyzerOutput,
    project,
    projectFiles
}) {

    return `

# ORIGINAL USER PROMPT

${originalPrompt}

--------------------------------------------------

# ANALYZER OUTPUT

${JSON.stringify(analyzerOutput, null, 2)}

--------------------------------------------------

# GENERATED PROJECT

Framework:
${project.framework}

Pages:
${project.pages.map(page => "- " + page.relativePath).join("\n")}

Components:
${project.components.map(component => "- " + component.relativePath).join("\n")}

Layouts:
${project.layouts.map(layout => "- " + layout.relativePath).join("\n")}

Packages:
${project.packageNames.join(", ")}

--------------------------------------------------

# GENERATED SOURCE CODE

${projectFiles.map(file => `

### ${file.path}

\`\`\`tsx
${file.content}
\`\`\`

`).join("\n")}

`;

}