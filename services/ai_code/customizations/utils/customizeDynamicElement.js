// customizeDynamicElement.js

import OpenAI from "openai";

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY
});


export async function customizeDynamicElement({
    instruction,
    element,
    elementCode,
    dependencyResult,
    attachments = [],
    model = "gpt-5"
}) {

    if (!instruction) {
        throw new Error(
            "Dynamic customization instruction is required"
        );
    }

    if (!element) {
        throw new Error(
            "Dynamic customization element is required"
        );
    }

    if (!elementCode) {
        throw new Error(
            "Dynamic customization elementCode is required"
        );
    }

    /*
     * -------------------------------------------------------
     * BUILD ONLY RELEVANT CONTEXT
     * -------------------------------------------------------
     */

    const attachmentUrls =
        attachments
            .filter((a) => a?.type === "image" && a?.url)
            .map((a) => a.url);

    const scope =
        dependencyResult?.scope || {};

    const arrayItem =
        dependencyResult?.arrayItem || null;

    const target =
        dependencyResult?.target || {};

    const context = {
        target: {
            filePath:
                element.filePath ||
                target.filePath ||
                null,

            component:
                element.component ||
                target.component ||
                null,

            property:
                element.arrayProperty ||
                element.property ||
                target.property ||
                null,

            line:
                element.lineNumber ||
                element.selectedLine ||
                null
        },

        elementCode,

        scope: {
            array: scope.array || null,
            itemParam: scope.itemParam || null,
            itemKey: scope.itemKey ?? null,
            itemIndex: scope.itemIndex ?? null,
            arrayPathIndices: scope.arrayPathIndices ?? null,
            nestedProperty: scope.nestedProperty ?? null
        },

        source: {
            filePath:
                arrayItem?.sourceFile ||
                dependencyResult?.dataSource?.filePath ||
                element.filePath ||
                null,

            array:
                arrayItem?.array ||
                scope.array ||
                null,

            selectedItem:
                arrayItem?.nestedObject ??
                arrayItem?.object ??
                null,

            nestedProperty:
                arrayItem?.nestedProperty ??
                scope.nestedProperty ??
                null,

            selectedIndex:
                arrayItem?.nestedIndex ??
                arrayItem?.index ??
                null,

            selectedKey:
                arrayItem?.nestedKey ??
                arrayItem?.key ??
                null
        }
    };


    /*
     * -------------------------------------------------------
     * LLM PROMPT
     * -------------------------------------------------------
     */

    const systemPrompt = `
You are a code customization engine.

Your job is to determine the smallest safe source-code change
required to satisfy the user's resolved instruction.

You are given:

1. The selected JSX element.
2. Its actual JSX code.
3. The relevant data/dependency context.
4. The selected source object when available.
5. The already-resolved user instruction.

IMPORTANT:

- Do NOT invent files.
- Do NOT invent variables.
- Do NOT modify unrelated code.
- Do NOT return explanations.
- Do NOT return markdown.
- Do NOT return JSX unless the operation is "replace-jsx".
- Prefer updating the underlying data object when the selected
  JSX value comes from an array/object.
- The target must refer to the actual selected item.
- Nested arrays such as category.items are allowed.
- Do not require special x-* instrumentation attributes.
- The existing source code is authoritative.

- Treat metadata as guidance, not truth.
- If metadata conflicts with the instruction or source code,
  resolve the actual target from the user's instruction and source code.
- The selected element/property may be incorrect; infer the intended
  target from the user's instruction and actual source code.
- Always modify the property that best matches the user's requested change.

-If an uploaded image is provided, its exact attachment URL must be used as newValue.

Return ONLY valid JSON.

Allowed operations:

1. "update-data"
   Use when the selected value comes from a source data object.

2. "replace-jsx"
   Use when the selected value is directly represented by JSX
   and changing the JSX is the correct operation.

JSON format:

{
  "operation": "update-data" | "replace-jsx",

  "filePath": "src/...",
  
   "target": {
     "array": "...",
    "itemKey": "...",
    "itemIndex": 0,
    "arrayPathIndices": [0, 3],
    "nestedArray": "...",
    "nestedItemIndex": 3,
    "property": "..."
},

  "newValue": "...",

  "replacement": "..."
}

For "update-data":
- newValue is required.
- replacement must be null.

For "replace-jsx":
- replacement is required.
- newValue must be null.

For nested array selections, always preserve arrayPathIndices.

Example:
arrayPathIndices [0,3] means:
menuCategories[0].items[3]
`;


    const userPrompt = `
RESOLVED INSTRUCTION:

${instruction}

UPLOADED ATTACHMENTS:

${JSON.stringify(
  attachmentUrls,
  null,
  2
)}


SELECTED ELEMENT:

${JSON.stringify(
        context.target,
        null,
        2
    )}


ELEMENT CODE:

${elementCode}


RELEVANT DEPENDENCY CONTEXT:

${JSON.stringify(
        context,
        null,
        2
    )}


Determine the exact minimal change required.

IMPORTANT:
If the instruction asks to replace the selected image
with an uploaded/attached image:

- Use the exact URL from UPLOADED ATTACHMENTS.
- Do NOT invent a URL.
- Do NOT use a placeholder URL.
`;


    /*
     * -------------------------------------------------------
     * CALL LLM
     * -------------------------------------------------------
     */

    console.log(
        "[DYNAMIC LLM] Request started",
        {
            model,
            instruction,
            filePath: context.target.filePath
        }
    );


    const response = await openai.responses.create({
        model,
        input: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
        ],
        text: {
            format: { type: "json_object" }
        }
    });

    const content = response.output_text;

    if (!content) {
        throw new Error("Dynamic customization LLM returned empty response");
    }

    let result;

    try {
        result = JSON.parse(content);
    } catch {
        throw new Error("Dynamic customization LLM returned invalid JSON");
    }


    /*
     * -------------------------------------------------------
     * VALIDATE RESULT
     * -------------------------------------------------------
     */

    if (
        result.operation !== "update-data" &&
        result.operation !== "replace-jsx"
    ) {
        throw new Error(
            `Invalid dynamic customization operation: ${result.operation}`
        );
    }


    if (!result.filePath) {
        result.filePath =
            element.filePath ||
            dependencyResult?.arrayItem?.sourceFile;
    }


    if (!result.filePath) {
        throw new Error(
            "Dynamic customization LLM did not provide filePath"
        );
    }


    if (result.operation === "update-data") {

        if (
            result.newValue === undefined ||
            result.newValue === null
        ) {
            throw new Error(
                "Dynamic customization LLM did not provide newValue"
            );
        }

        if (!result.target) {
            throw new Error(
                "Dynamic customization LLM did not provide target"
            );
        }

        result.replacement = null;
    }


    if (result.operation === "replace-jsx") {

        if (
            typeof result.replacement !== "string"
        ) {
            throw new Error(
                "Dynamic customization LLM did not provide replacement"
            );
        }

        result.newValue = null;
    }


    return {
        ...result,

        context
    };
}