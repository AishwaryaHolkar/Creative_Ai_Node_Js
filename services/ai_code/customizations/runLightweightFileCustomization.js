import fs from "fs";
import path from "path";

import {
    StreamingFileWriter
} from "../core/artifactEmitter.js";


const LIGHTWEIGHT_MODEL_ID =
    "gpt-5.6-luna";

const MAX_OUTPUT_TOKENS =
    25000;


/**
 * =========================================================
 * LIGHTWEIGHT FILE CUSTOMIZATION
 *
 * Used by:
 *
 * TIER_1
 * TIER_0 fallback
 *
 * Sends ONLY:
 *
 * - user instruction
 * - selected element
 * - attachments
 * - complete target source file
 *
 * No projectContext.
 * No analyzerContext.
 * No other source files.
 *
 * Uses the same StreamingFileWriter
 * and output format as the existing customization flow.
 * =========================================================
 */

export async function runLightweightFileCustomization({

    projectId,
    projectPath,
    filePaths = [],
    instruction,
    elements = [],
    attachments = [],
    targetResult = null,
    streamLLM,
    model = LIGHTWEIGHT_MODEL_ID
}) {

    /*
     * ---------------------------------------------------------
     * VALIDATION
     * ---------------------------------------------------------
     */

    if (!projectPath) {
        throw new Error(
            "runLightweightFileCustomization: projectPath is required"
        );
    }


    if (!Array.isArray(filePaths) || !filePaths.length) {
        throw new Error(
            "runLightweightFileCustomization: filePaths are required"
        );
    }


    if (!instruction) {
        throw new Error(
            "runLightweightFileCustomization: instruction is required"
        );
    }


    if (typeof streamLLM !== "function") {
        throw new Error(
            "runLightweightFileCustomization: streamLLM is required"
        );
    }


    const normalizedFilePaths = [
        ...new Set(
            filePaths.map((filePath) =>
                String(filePath)
                    .replace(/\\/g, "/")
                    .replace(/^\/+/, "")
            )
        )
    ];

    const sourceFiles = normalizedFilePaths.map((filePath) => {
        const absolutePath = path.resolve(
            projectPath,
            filePath
        );

        if (!fs.existsSync(absolutePath)) {
            throw new Error(
                `Target source file not found: ${filePath}`
            );
        }

        return {
            filePath,
            sourceCode: fs.readFileSync(
                absolutePath,
                "utf8"
            )
        };
    });


    /*
     * ---------------------------------------------------------
     * SYSTEM PROMPT
     * ---------------------------------------------------------
     */

    const systemPrompt = `
Make the requested changes directly.

==================================================
SOURCE FILE
==================================================

You are given the complete contents of the selected source files.

Use these files together to implement the requested change.

The Target Resolver result provided in the user prompt identifies
WHAT needs to be changed and WHERE it needs to be changed.

Use the Target Resolver result as the primary targeting authority.

Modify ONLY the files that are actually required for the request.

Do not modify unrelated files.

Prefer changing the minimum number of files necessary.

Preserve existing:

- component structure
- styling
- className values
- layout
- positioning
- behavior
- imports

unless the user explicitly asks to change them.

==================================================
TARGET RESOLVER
==================================================

The Target Resolver has already analyzed the request and identified
the exact target and requested change.

Use its result to determine:

- target file
- target type
- target component
- target variable
- target property
- target location
- requested issue/change

Do NOT perform a new target-selection process.

Do NOT change a different element, property, variable, or file
because another occurrence appears similar.

Implement the change described by the Target Resolver.

The original user instruction is still the final source of intent.
If implementation details are necessary, use the source code and
Target Resolver result together.

==================================================
SELECTED ELEMENT TARGETING
==================================================

Selected element metadata is provided in the user prompt.

Use it as supporting context for locating and implementing the
Target Resolver's target.

When array metadata is present:

- arrayVar identifies the array.
- arrayItemIndex identifies the selected item index.
- arrayItemKey identifies the selected item key when available.
- arrayPathIndices identifies the exact nested array path.
- nestedProperty identifies a nested property when available.
- arrayProperty identifies the property being edited when available.

If the target is rendered from an array/map, modify the appropriate
source data or JSX expression so that the requested target changes
without unintentionally changing unrelated instances.

Do not apply the requested change to all matching elements.

==================================================
ATTACHMENTS
==================================================

Attachments belong to the current customization request.

If an attachment is relevant:

- Use the provided attachment.
- Use its provided URL exactly as supplied.
- Do not replace it with another asset.
- Do not invent another asset.

==================================================
AI-SELECTED / AI-GENERATED IMAGES / AUTO-GENERATED IMAGES
==================================================

- Use Picsum URLs only:
  https://picsum.photos/seed/<2-6-descriptive-keywords>/1200/800

- Do NOT create local image assets such as SVG, PNG, JPG, JPEG, or WebP.
- Do NOT use Unsplash, Pexels, Pixabay, or other image providers.
- Update the existing image element directly.
- ALWAYS include a meaningful \`alt\` attribute. Never omit it.
- Seed keywords should describe the requested image subject/content.
- Preserve the existing image element's layout, sizing, classes, and
  positioning unless the user explicitly asks to change them.

Example:

<img
  src="https://picsum.photos/seed/friendly-tutoring-learning/1200/800"
  alt="Friendly tutoring and learning scene"
/>

==================================================
OUTPUT FORMAT
==================================================

Return the complete changed files first using:

<<<FILE: path/to/file.jsx>>>
complete file content
<<<ENDFILE>>>

After all changed files, return exactly one summary block:

<<<SUMMARY>>>
{
  "summary": "Short description of what was changed.",
  "changes": [
    "Specific change that was made.",
    "Another relevant change that was made."
  ]
}
<<<ENDSUMMARY>>>

SUMMARY RULES
-------------

- Describe only changes that were actually implemented.
- Do not claim changes that were not made.
- Keep the summary concise and user-friendly.
- Mention important preserved behavior or styling when relevant.
- Do not include source code in the summary.
- Do not include unrelated project information.

FILE RULES
----------

- Return only complete changed files.
- Do not return partial files.
- Do not use:
  - // unchanged
  - // rest of file
  - ...
  - snippets
- Return complete contents of every changed file.

IMPORTANT:

- Only modify the provided source files.
- Return the complete file even if the requested change is very small.
- Do not explain changes outside the SUMMARY block.
`;

    const userPrompt = `

USER REQUEST


${instruction}

=================================================
TARGET RESOLVER RESULT
==================================================

The Target Resolver has already identified the target
and the requested change.

Target metadata:

${JSON.stringify(
        targetResult || {
            targets: [],
            issue: null,
            reasoning: null
        },
        null,
        2
    )}

IMPORTANT:

Use the Target Resolver result as the primary guide for
identifying what must be changed.

The Target Resolver identifies:

- which file is involved
- what is being targeted
- the target type
- the relevant component, variable, property, or element
- the relevant location
- the requested operation

Do NOT modify unrelated code.

==================================================
SELECTED ELEMENTS
==================================================

The user selected these exact elements in the source files.

Element metadata:

${JSON.stringify(
        elements || [],
        null,
        2
    )}

IMPORTANT:

Use the selected element metadata as additional context
when locating the requested target.

The metadata may contain:

- component
- lineNumber
- column
- arrayVar
- arrayRoot
- arrayItemParam
- arrayItemIndex
- arrayItemKey
- arrayPathIndices
- nestedProperty
- arrayProperty
- sourceType
- sourceFileAbs
- arrayLine

If a selected element belongs to an array or mapped
collection, use the array metadata and index/path information
to identify the correct item.

Do NOT blindly change every occurrence of the same text.
Change only the specific target indicated by the
Target Resolver and selected element metadata.

==================================================
ATTACHMENTS
==================================================

${JSON.stringify(
        attachments || [],
        null,
        2
    )}

If an attachment is relevant, use its provided URL exactly.

==================================================
TARGET SOURCE FILES
==================================================

${sourceFiles
            .map(
                ({ filePath, sourceCode }) => `
<<<SOURCE: ${filePath}>>>
${sourceCode}
<<<ENDSOURCE>>>
`
            )
            .join("\n")}
`;


    /*
     * ---------------------------------------------------------
     * WRITER
     *
     * Same writer used by the existing
     * customization pipeline.
     * ---------------------------------------------------------
     */

    const writer =
        new StreamingFileWriter(
            projectPath
        );


    writer.setAllowOverwrite(
        true
    );


    try {

        /*
         * -------------------------------------------------------
         * LLM
         * -------------------------------------------------------
         */

        await streamLLM({

            model:
                LIGHTWEIGHT_MODEL_ID,

            systemPrompt,

            userPrompt,

            maxOutputTokens:
                MAX_OUTPUT_TOKENS,

            onChunk:
                (chunk) => {

                    writer.feed(
                        chunk
                    );

                    /*
                     * Stop if duplicate file
                     * blocks are detected.
                     */

                    return !writer.duplicateDetected;
                }
        });


        /*
         * -------------------------------------------------------
         * FINISH
         * -------------------------------------------------------
         */

        const finishResult =
            writer.finish();

        console.log(
            "[TIER_1 FINISH RESULT]",
            finishResult
        );
        /*
         * -------------------------------------------------------
         * TRUNCATION
         * -------------------------------------------------------
         */

        if (
            finishResult?.truncated
        ) {

            throw new Error(
                `Customization response was truncated while writing ${filePath}`
            );
        }


        /*
         * -------------------------------------------------------
         * CHANGED FILES
         * -------------------------------------------------------
         */

        const changedFiles =
            writer.filesWritten.map(
                (file) =>
                    file.path
            );


        /*
         * -------------------------------------------------------
         * RESULT
         * -------------------------------------------------------
         */

        return {
            success: true,

            projectId,

            changedFiles,

            changes:
                writer.filesWritten,

            summary:
                finishResult.summary || {
                    summary:
                        changedFiles.length > 0
                            ? "Project customization completed"
                            : "No file changes were required",

                    changes: []
                }
        };

    } finally {

        writer.setAllowOverwrite(
            false
        );
    }
}