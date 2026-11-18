import {
    customizeStaticElement
} from "./customizeStaticElement.js";

import {
    customizeDynamicElement
} from "./utils/customizeDynamicElement.js";

import * as parser from "@babel/parser";
import traverseModule from "@babel/traverse";
import generateModule from "@babel/generator";

const traverse = traverseModule.default || traverseModule;
const generate = generateModule.default || generateModule;




import {
    applyDataPatch
} from "./utils/applyDataPatch.js";

function hasExpressionBinding(elementCode) {
    if (!elementCode) return false;

    try {
        const ast = parser.parse(`<>${elementCode}</>`, {
            sourceType: "module",
            plugins: ["jsx"],
        });

        let found = false;

        traverse(ast, {
            JSXExpressionContainer(path) {
                // Ignore expressions used inside JSX attributes
                // Example:
                // style={{ color: "red" }}
                // className={someClass}
                // onClick={handleClick}
                if (path.parentPath.isJSXAttribute()) {
                    return;
                }

                // This is an actual expression in JSX content
                // Example:
                // <div>{name}</div>
                // <span>{price}</span>
                found = true;
                path.stop();
            },
        });

        return found;
    } catch (error) {
        console.warn(
            "[EXPRESSION CHECK FAILED]",
            error.message
        );

        // Parse failure → treat as dynamic for safety
        return true;
    }
}
export async function runTier0OptimizedCustomization({

    projectId,
    projectPath,
    instruction,
    elements = [],
    attachments = [],
    projectContext,
    writer,
    model = "gpt-5.6-luna"

}) {

    if (!projectPath) {
        throw new Error(
            "runTier0OptimizedCustomization: projectPath is required"
        );
    }

    if (!projectContext) {
        throw new Error(
            "runTier0OptimizedCustomization: projectContext is required"
        );
    }

    if (!writer) {
        throw new Error(
            "runTier0OptimizedCustomization: writer is required"
        );
    }

    console.log("projectContext.elementContexts", projectContext.elementContexts);
    const staticElements =
        projectContext.elementContexts.filter(

            (element) =>
                !element.arrayVar &&
                !element.arrayItemKey &&
                !element.arrayItemIndex &&
                !hasExpressionBinding(
                    element.selectedElementCode
                )
        );

    console.log(
        "[STATIC CHECK]",
        projectContext.elementContexts.map(element => ({
            id: element.id,
            dynamic: element.dynamic,
            hasExpression:
                hasExpressionBinding(
                    element.selectedElementCode
                )
        }))
    );


    if (staticElements.length > 0) {

        console.log(
            "STATIC FLOW STARTED",
            staticElements
        );

        const results = [];


        for (const element of staticElements) {

            const result =
                await customizeStaticElement({

                    instruction:
                        element.instruction ||
                        instruction,

                    element,

                    elementCode:
                        element.elementCode,

                    attachments,

                    model
                });


            console.log(
                "[STATIC PATCH]",
                {
                    filePath:
                        element.filePath,

                    start:
                        element.elementStart,

                    end:
                        element.elementEnd,

                    replacement:
                        result.replacement
                }
            );


            const patchResult =
                writer.patchFile({

                    relativePath:
                        element.filePath,

                    start:
                        element.elementStart,

                    end:
                        element.elementEnd,

                    replacement:
                        result.replacement
                });


            results.push({

                ...result,

                patch:
                    patchResult
            });
        }


        return {
            success: true,

            projectId,

            changedFiles:
                results
                    .map((result) => result?.patch?.path || result?.filePath)
                    .filter(Boolean),

            changes: results,

            summary: {
                summary:
                    "Project customization completed",

                changes: []
            }
        };
    }


    const dynamicElements =
        projectContext.elementContexts.filter(
            (element) =>
                !!element.arrayVar &&
                (
                    element.arrayItemKey != null ||
                    element.arrayItemIndex != null
                )
        );


    if (dynamicElements.length > 0) {

        const dependencyResults =
            projectContext.dependencyResults || [];

        const results = [];


        for (const element of dynamicElements) {

            console.log(
                "===== DEPENDENCY MATCH DEBUG ====="
            );


            console.log(
                "ELEMENT:",
                {
                    id:
                        element.id,

                    arrayVar:
                        element.arrayVar,

                    arrayItemIndex:
                        element.arrayItemIndex,

                    arrayItemKey:
                        element.arrayItemKey,

                    arrayPathIndices:
                        element.arrayPathIndices,

                    nestedProperty:
                        element.nestedProperty
                }
            );


            console.log(
                "DEPENDENCY RESULTS:",
                dependencyResults.map(
                    (result) => ({

                        array:
                            result?.scope?.array,

                        itemKey:
                            result?.scope?.itemKey,

                        itemIndex:
                            result?.scope?.itemIndex,

                        arrayPathIndices:
                            result?.scope?.arrayPathIndices,

                        nestedProperty:
                            result?.scope?.nestedProperty

                    })
                )
            );


            const dependencyResult =
                dependencyResults.find(
                    (result) => {

                        const elementPath =
                            Array.isArray(
                                element.arrayPathIndices
                            )
                                ? element.arrayPathIndices.map(Number)
                                : element.arrayPathIndices != null
                                    ? String(
                                        element.arrayPathIndices
                                    )
                                        .split(",")
                                        .map(
                                            (value) =>
                                                Number(value.trim())
                                        )
                                    : [];

                        const resultPath =
                            Array.isArray(
                                result?.arrayPathIndices
                            )
                                ? result.arrayPathIndices.map(Number)
                                : result?.arrayPathIndices != null
                                    ? String(
                                        result.arrayPathIndices
                                    )
                                        .split(",")
                                        .map(
                                            (value) =>
                                                Number(value.trim())
                                        )
                                    : [];

                        if (
                            elementPath.length > 0 &&
                            resultPath.length > 0
                        ) {

                            return (
                                elementPath.length ===
                                resultPath.length &&
                                elementPath.every(
                                    (value, index) =>
                                        Number.isInteger(value) &&
                                        value ===
                                        resultPath[index]
                                )
                            );
                        }


                        const sameArray =
                            result?.scope?.array === element.arrayVar ||
                            result?.dataSource?.array === element.arrayVar ||
                            result?.scope?.array === element.arrayRoot ||
                            result?.dataSource?.array === element.arrayRoot;

                        if (!sameArray) {
                            return false;
                        }

                        return (
                            String(result?.scope?.itemKey ?? "") ===
                            String(element.arrayItemKey ?? "") ||
                            String(result?.scope?.itemIndex ?? "") ===
                            String(element.arrayItemIndex ?? "")
                        );
                    }
                );

            if (!dependencyResult) {
                throw new Error(
                    `Dynamic dependency result not found for ${element.id}`
                );
            }


            /*
             * IMPORTANT:
             * Error bubbles to caller.
             * Caller will execute lightweight fallback.
             */

            if (!dependencyResult) {

                throw new Error(
                    `Dynamic dependency result not found for ${element.id}`
                );
            }


            const llmResult =
                await customizeDynamicElement({

                    instruction:
                        element.instruction ||
                        instruction,

                    element,

                    elementCode:
                        element.elementCode,

                    dependencyResult,

                    attachments,

                    model
                });


            console.log(
                "[DYNAMIC LLM RESULT]",
                llmResult
            );


            let result;


            if (
                llmResult.operation ===
                "update-data"
            ) {

                result =
                    applyDataPatch({

                        projectRoot:
                            projectPath,

                        result:
                            llmResult,

                        writer
                    });

            }


            else if (
                llmResult.operation ===
                "replace-jsx"
            ) {

                result = {

                    ...llmResult,

                    patch:
                        writer.patchFile({

                            relativePath:
                                element.filePath,

                            start:
                                element.elementStart,

                            end:
                                element.elementEnd,

                            replacement:
                                llmResult.replacement
                        })
                };

            }


            else {

                throw new Error(
                    `Unsupported LLM operation: ${llmResult.operation}`
                );
            }


            console.log(
                "[DYNAMIC PATCH RESULT]",
                result
            );


            results.push(result);
        }


        return {
            success: true,

            projectId,

            changedFiles:
                results
                    .map((result) => result?.patch?.path || result?.filePath)
                    .filter(Boolean),

            changes: results,

            summary: {
                summary:
                    "Project customization completed",

                changes: []
            }
        };
    }

    const escalatedElements =
        projectContext.elementContexts.filter(
            (element) =>
                !staticElements.includes(element) &&
                !dynamicElements.includes(element)
        );

    if (escalatedElements.length > 0) {
        return {
            success: false,
            escalate: true,
            projectId,
            escalatedElements,
            reason: "unresolved-expression-binding",
            summary: {
                summary: "Elements require Tier-1 relation/target resolution",
                changes: []
            }
        };
    }


    throw new Error(
        "No Tier 0 static or dynamic elements found"
    );
}

