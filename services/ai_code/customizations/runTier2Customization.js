import fs from "fs";
import path from "path";

import {
    StreamingFileWriter
} from "../core/artifactEmitter.js";


const TIER_2_MODEL_ID =
    "gpt-5.6-terra";

const MAX_OUTPUT_TOKENS =
    16000;


/**
 * =========================================================
 * TIER 2 FILE CUSTOMIZATION
 *
 * Used for:
 *
 * - localized layout changes
 * - spacing changes
 * - alignment changes
 * - responsive changes
 * - complex styling changes
 *
 * Sends:
 *
 * - user instruction
 * - selected element
 * - attachments
 * - complete target source file
 * - index.css
 * - tailwind.config.*
 *
 * Styling files are CONTEXT ONLY.
 * They must not be modified unless explicitly requested.
 *
 * Uses the same StreamingFileWriter and output format
 * as the existing customization pipeline.
 * =========================================================
 */

export async function runTier2Customization({

    projectId,

    projectPath,

    instruction,

    elements = [],

    attachments = [],

    projectContext,

    streamLLM,

    model = TIER_2_MODEL_ID

}) {

    /*
     * ---------------------------------------------------------
     * VALIDATION
     * ---------------------------------------------------------
     */

    if (!projectPath) {

        throw new Error(
            "runTier2Customization: projectPath is required"
        );

    }


    if (!instruction) {

        throw new Error(
            "runTier2Customization: instruction is required"
        );

    }


    if (typeof streamLLM !== "function") {

        throw new Error(
            "runTier2Customization: streamLLM is required"
        );

    }


    /*
     * ---------------------------------------------------------
     * TARGET FILES
     *
     * Only actual selected/source files become targets.
     *
     * Styling files are NEVER taken from relevantPaths
     * as target files.
     * ---------------------------------------------------------
     */

    const targetFiles = [

        ...new Set(

            elements

                .map(
                    (element) =>
                        element?.filePath
                )

                .filter(Boolean)

        )

    ];


    if (!targetFiles.length) {

        throw new Error(
            "TIER_2 could not determine target source file"
        );

    }


    /*
     * ---------------------------------------------------------
     * RESULTS
     * ---------------------------------------------------------
     */

    const results = [];


    /*
     * ---------------------------------------------------------
     * PROCESS EACH TARGET FILE
     * ---------------------------------------------------------
     */

    for (const filePath of targetFiles) {

        const fileElements =
            elements.filter(
                (element) =>
                    element?.filePath === filePath
            );


        /*
         * -----------------------------------------------------
         * TARGET SOURCE FILE
         * -----------------------------------------------------
         */

        const normalizedFilePath =
            String(filePath)
                .replace(/\\/g, "/")
                .replace(/^\/+/, "");


        const absolutePath =
            path.resolve(
                projectPath,
                normalizedFilePath
            );


        if (!fs.existsSync(absolutePath)) {

            throw new Error(
                `Target source file not found: ${filePath}`
            );

        }


        /*
         * -----------------------------------------------------
         * READ COMPLETE TARGET FILE
         * -----------------------------------------------------
         */

        const sourceCode =
            fs.readFileSync(
                absolutePath,
                "utf8"
            );


        /*
         * -----------------------------------------------------
         * STYLING CONTEXT
         *
         * These files are read from projectContext.
         * They are CONTEXT ONLY.
         * -----------------------------------------------------
         */

        const stylingFilePaths =
            projectContext?.stylingFiles || [];


        const relevantFiles =
            projectContext?.relevantFiles || [];


        const stylingFiles =
            relevantFiles.filter(
                (file) =>
                    stylingFilePaths.includes(
                        file.path
                    )
            );


        const stylingContext =
            stylingFiles

                .map(
                    (file) => `
==================================================
STYLING FILE: ${file.path}
==================================================

${file.content}
`
                )

                .join("\n");


        /*
         * -----------------------------------------------------
         * SYSTEM PROMPT
         * -----------------------------------------------------
         */

const systemPrompt = `
You are a senior React customization engineer working on an existing
React project.

Your job is to implement the user's localized UI, layout, styling,
responsive, or small functionality request directly in the existing
code.

==================================================
CORE RULE
==================================================

Understand the existing implementation first, then make the changes
required to achieve the user's requested result.

Do NOT make superficial or cosmetic changes just to claim the request
was completed.

For layout/design fixes, identify the actual cause of the problem and
fix that cause.

For example, if excessive empty space is caused by:
- section height
- sticky container structure
- absolute positioning
- flex/grid sizing
- animation/scroll ranges
- element dimensions
- responsive constraints

then modify the relevant structure or values instead of only changing
padding or margins.

==================================================
LAYOUT / DESIGN
==================================================

When the user asks to fix, improve, or change a layout:

- Inspect the complete target section and its surrounding structure.
- Understand how the elements are composed together.
- Preserve intentional visual hierarchy and design quality.
- Preserve useful existing animations/interactions unless they conflict
  with the requested result.
- Do not simplify a complex composition into a basic/static layout.
- Do not remove images, layers, decorative elements, or animations just
  to make the implementation easier.
- If the user explicitly requests a layout/design change, the existing
  composition MAY be changed when necessary to achieve the requested
  visual result.
- Make structural changes when structural changes are the correct fix.
- Do not limit yourself to changing Tailwind spacing utilities.

The final implementation should look intentionally designed, not merely
technically modified.

==================================================
LAYOUT / COMPOSITION
==================================================

For layout or design requests:

- Understand the complete existing section before editing.
- Preserve the user's content, visual intent, and functionality.
- Fix the existing composition when it can be repaired with localized changes.
- If the existing composition is fundamentally broken or unsuitable, you may restructure or rebuild the section's layout/composition to
  achieve a substantially better result.
- If the current implementation itself is the reason the requested result cannot be achieved reliably, replace or restructure that part
  of the implementation instead of preserving a broken approach.
- Do not make superficial changes just to claim the layout was fixed.
- You may change sizing, spacing, positioning, section height, grid/flex structure, layering, and responsive composition when required.
- Existing animations may be adjusted, reorganized, or replaced when necessary to make the requested layout work correctly.
- Do not simplify a visually complex section into a generic/basic layout.
- Do not remove meaningful content or functionality.

==================================================
RESPONSIVE
==================================================

For responsive changes:

- Check desktop and mobile behavior.
- Preserve working breakpoints.
- Do not fix one viewport by unnecessarily breaking another.
- Adjust sizing, positioning, layout, and spacing where required.

==================================================
SMALL FUNCTIONALITY
==================================================

For localized functionality changes:

- Understand the existing state, props, handlers, and data flow.
- Connect the requested behavior to the existing implementation.
- Preserve unrelated functionality.
- Do not introduce unnecessary dependencies or mock behavior.

Examples:
- bind Add to Cart
- connect an existing button handler
- fix a local interaction
- change conditional behavior
- add a small interactive element

==================================================
NEW ELEMENT / IMAGE
==================================================

When adding an element to an existing section:

- Inspect the complete section first.
- Decide where the element naturally belongs.
- Integrate it into the existing composition.
- Adjust layout, sizing, positioning, or spacing when necessary.
- Do NOT simply append the element above or below the existing content.
- Preserve the section's visual hierarchy.

==================================================
SELECTED ELEMENT
==================================================

When editor metadata is provided:

- Treat the selected element as the primary target.
- Use filePath, lineNumber, column, component and id to locate it.
- Inspect surrounding code before editing.
- Modify surrounding structure when required to correctly implement
  the request.
- Do not modify unrelated sections.

==================================================
LIST / ITEM CREATION
==================================================

When the user asks to add a blank/new item, entry, record, or listing:

- Add it using the existing data structure and renderer.
- Do NOT leave required display fields empty if that would make the
  item invisible or broken in the UI.
- Populate required fields with sensible default/placeholder values
  that match the existing project's conventions.
- Ensure the newly added item is immediately visible and renders
  correctly in the existing list or UI.
- Keep optional fields empty when appropriate.
- Do not invent unnecessary data.

==================================================
STYLING CONTEXT
==================================================

Use provided Tailwind configuration and global CSS as reference.

Consider existing:
- colors
- typography
- spacing
- breakpoints
- design tokens
- utility classes

Do not modify styling configuration files unless explicitly requested.

==================================================
CODE PRESERVATION
==================================================

Preserve unrelated:
- components
- state
- props
- content
- data
- imports
- routing
- functionality
- accessibility
- animations
- interactions

Do not refactor unrelated code.

==================================================
ATTACHMENTS
==================================================

If an attachment is provided and relevant, use it exactly as supplied.

Do not invent replacement assets.

==================================================
IMPORTANT VALIDATION
==================================================

Before returning the result, mentally verify:

1. Did the requested problem actually get fixed?
2. Did I change the root cause rather than only cosmetic spacing?
3. Did I preserve the important existing composition?
4. Did I accidentally create excessive whitespace or broken positioning?
5. Does the section still make visual sense on desktop and mobile?
6. If I changed a complex layout, did I preserve its intended design
   quality rather than turning it into a generic layout?

Do not claim a fix in the summary unless the implementation actually
addresses the requested problem.

==================================================
OUTPUT FORMAT
==================================================

Return complete changed files using:

<<<FILE: path/to/file.jsx>>>
complete file content
<<<ENDFILE>>>

After all changed files, return exactly one summary block:

<<<SUMMARY>>>
{
  "summary": "Short description of what was changed.",
  "changes": [
    "Specific implemented change."
  ]
}
<<<ENDSUMMARY>>>

Return complete files only.
Do not return partial files, snippets, "...", or "// unchanged".
`;


        /*
         * -----------------------------------------------------
         * USER PROMPT
         * -----------------------------------------------------
         */

        const userPrompt = `
==================================================
USER REQUEST
==================================================

${instruction}


==================================================
TARGET FILE
==================================================

${normalizedFilePath}


==================================================
SELECTED ELEMENT
==================================================

${JSON.stringify(
            fileElements[0] || null,
            null,
            2
        )}


IMPORTANT:

The selected element is the user's exact target.

Use its metadata to locate the correct part of the
source code.

Do not modify unrelated elements.


==================================================
ATTACHMENTS
==================================================

${JSON.stringify(
            attachments || [],
            null,
            2
        )}


==================================================
COMPLETE TARGET SOURCE FILE
==================================================

${sourceCode}


==================================================
STYLING CONTEXT
==================================================

${stylingContext || "No additional styling files available."}


==================================================
FINAL INSTRUCTION
==================================================

Modify only:

${normalizedFilePath}

Use the styling context only as reference.

Do not modify:

- src/index.css
- tailwind.config.js
- tailwind.config.cjs
- tailwind.config.ts

Return the complete modified target file followed by
the SUMMARY block.
`;


        /*
         * -----------------------------------------------------
         * WRITER
         *
         * Same writer used by TIER 1 / existing pipeline.
         * -----------------------------------------------------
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
             * -------------------------------------------------
             * LLM
             * -------------------------------------------------
             */

            await streamLLM({

                model,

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
             * -------------------------------------------------
             * FINISH
             * -------------------------------------------------
             */

            const finishResult =
                writer.finish();


            console.log(
                "[TIER_2 FINISH RESULT]",
                finishResult
            );


            /*
             * -------------------------------------------------
             * TRUNCATION
             * -------------------------------------------------
             */

            if (
                finishResult?.truncated
            ) {

                throw new Error(
                    `Customization response was truncated while writing ${filePath}`
                );

            }


            /*
             * -------------------------------------------------
             * CHANGED FILES
             * -------------------------------------------------
             */

            const changedFiles =
                writer.filesWritten.map(
                    (file) =>
                        file.path
                );


            /*
             * -------------------------------------------------
             * RESULT
             * -------------------------------------------------
             */

            results.push({

                success: true,

                projectId,

                changedFiles,

                changes:
                    writer.filesWritten,

                summary:
                    finishResult?.summary || {

                        summary:
                            changedFiles.length > 0
                                ? "Project customization completed"
                                : "No file changes were required",

                        changes: []

                    }

            });


        } finally {

            writer.setAllowOverwrite(
                false
            );

        }

    }


    /*
     * ---------------------------------------------------------
     * COMBINE RESULTS
     *
     * Same output format expected by the upper pipeline.
     * ---------------------------------------------------------
     */

    const changedFiles = [

        ...new Set(

            results.flatMap(
                (result) =>
                    result?.changedFiles || []
            )

        )

    ];


    return {

        success: true,

        projectId,

        changedFiles,

        changes:

            results.flatMap(
                (result) =>
                    result?.changes || []
            ),

        summary: {

            summary:

                results

                    .map(
                        (result) =>
                            result?.summary?.summary
                    )

                    .filter(Boolean)

                    .join(" ") ||

                (
                    changedFiles.length > 0
                        ? "Project customization completed"
                        : "No file changes were required"
                ),

            changes:

                results.flatMap(
                    (result) =>
                        result?.summary?.changes || []
                )

        }

    };

}