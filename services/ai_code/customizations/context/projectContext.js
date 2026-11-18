import {
    getProjectCodeGraph
} from "../../../../models/user.model.js";


import {
    generate
} from "../../core/providers/openai.js";

import {
    buildRelationResolverSystemPrompt,
    buildRelationResolverUserPrompt,
    buildTargetResolverSystemPrompt,
    buildTargetResolverUserPrompt
} from "../prompts/projectContextPrompts.js";


/*
 * =========================================================
 * MAIN PROJECT CONTEXT
 * =========================================================
 *
 * Flow:
 *
 * DB
 *  ↓
 * Full CodeGraph
 *  ↓
 * Candidate File Filter
 *  ↓
 * Light Graph Projection
 *  ↓
 * Relation Resolver LLM
 *  ↓
 * Target Resolver LLM
 *  ↓
 * return
 *
 * Patcher is NOT called here.
 * =========================================================
 */

export async function buildProjectContext({
    projectId,
    projectPath = null,
    instruction = "",
    elements = [],
    analyzerOutput = null
}) {

    if (!projectId) {
        throw new Error("projectId is required");
    }

    if (!instruction && (!Array.isArray(elements) || elements.length === 0)) {
        throw new Error(
            "instruction or elements are required"
        );
    }


    /*
     * ---------------------------------------------------------
     * 1. LOAD FULL CODE GRAPH
     * ---------------------------------------------------------
     */

    const rawCodeGraph =
        await getProjectCodeGraph(projectId);

    
    if (!Array.isArray(rawCodeGraph)) {
        throw new Error(
            "CodeGraph must be an array"
        );
    }

    const codeGraph =
        rawCodeGraph.flatMap(item => {
            if (!item || !item.code_graph_json) {
                return [];
            }

            try {
                const parsed =
                    JSON.parse(item.code_graph_json);

                return Array.isArray(parsed)
                    ? parsed
                    : [];
            } catch (error) {
                console.warn(
                    "Invalid code_graph_json:",
                    error.message
                );

                return [];
            }
        });

    if (!Array.isArray(codeGraph)) {
        throw new Error(
            "Parsed CodeGraph must be an array"
        );
    }


    /*
     * ---------------------------------------------------------
     * 2. SEED FILES
     * ---------------------------------------------------------
     *
     * Selected editor elements give us the strongest
     * deterministic starting point.
     *
     * If elements are absent, we don't invent seed files.
     */

    const seedFiles =
        collectSeedFiles(elements);


    /*
     * ---------------------------------------------------------
     * 3. DETERMINISTIC CANDIDATE FILTER
     * ---------------------------------------------------------
     *
     * Important:
     *
     * This does NOT try to understand the user request.
     *
     * It only follows known CodeGraph relationships.
     */

    const candidateFiles =
        collectCandidateFiles({
            codeGraph,
            seedFiles
        });


    /*
     * ---------------------------------------------------------
     * 4. LIGHT GRAPH PROJECTION
     * ---------------------------------------------------------
     *
     * We keep almost all useful relationship information.
     *
     * We only remove obvious noise such as:
     *
     * - raw JSX node
     * - instrumentation metadata
     */

    const projectedGraph =
        projectGraphForRelationResolver({
            codeGraph,
            candidateFiles
        });




    /*
     * ---------------------------------------------------------
     * 5. RELATION RESOLVER
     * ---------------------------------------------------------
     *
     * ONLY determines related files / relationships.
     *
     * It must NOT determine the exact edit.
     */

    

    const relationResult =
        await resolveRelatedFiles({
            instruction,
            elements,
            codeGraph: projectedGraph,
            analyzerOutput
        });

    console.log("relationResult", relationResult);


    /*
     * ---------------------------------------------------------
     * 6. TARGET RESOLVER
     * ---------------------------------------------------------
     *
     * Now we give actual source code of the related files.
     *
     * ONLY determines:
     *
     * - exact file
     * - component
     * - target
     * - property
     * - relevant code area
     * - issue
     *
     * Still does NOT patch.
     */

    const targetResult =
        await resolveEditTargets({
            instruction,
            elements,
            relationResult,
            codeGraph,
            projectPath
        });


    console.log('target', targetResult);


    /*
     * ---------------------------------------------------------
     * 7. RETURN
     * ---------------------------------------------------------
     */

    return {
        projectId,

        instruction,

        elements,

        analyzerOutput,

        codeGraph,

        seedFiles,

        candidateFiles,

        projectedGraph,

        relationResult,

        targetResult
    };
}


/* =========================================================
 * LOAD CODE GRAPH FROM DB
 * ========================================================= */

async function loadCodeGraphFromDb({
    projectId
}) {

    /*
     * IMPORTANT:
     *
     * Replace this section with your existing DB query.
     *
     * Example:
     *
     * const record = await db.codeGraph.findFirst({
     *     where: { projectId }
     * });
     *
     * return record?.graph || [];
     */

    throw new Error(
        "loadCodeGraphFromDb() is not connected to your DB yet"
    );
}


/* =========================================================
 * SEED FILES
 * ========================================================= */

function collectSeedFiles(elements = []) {

    const files = new Set();

    for (const element of elements || []) {

        const filePath =
            element?.filePath ||
            element?.editorFilePath ||
            element?.sourceFileAbs;

        if (!filePath) {
            continue;
        }

        files.add(
            normalizePath(filePath)
        );
    }

    return [...files];
}


/* =========================================================
 * CANDIDATE FILE FILTER
 * ========================================================= */

function collectCandidateFiles({
    codeGraph,
    seedFiles = []
}) {

    const graphByPath =
        new Map();

    for (const file of codeGraph || []) {

        if (!file?.filePath) {
            continue;
        }

        graphByPath.set(
            normalizePath(file.filePath),
            file
        );
    }


    /*
     * If we have selected elements,
     * start from those files.
     */

    const candidates =
        new Set(
            seedFiles
                .map(normalizePath)
                .filter(Boolean)
        );


    /*
     * If there are no seed files,
     * we don't arbitrarily select files.
     *
     * Relation Resolver can work with
     * the complete graph projection later
     * if required.
     */

    if (candidates.size === 0) {

        return [...graphByPath.keys()];
    }


    /*
     * Traverse relationships.
     *
     * We intentionally don't use a tiny fixed hop limit.
     *
     * Continue until no new related file is found.
     */

    let frontier =
        [...candidates];


    while (frontier.length > 0) {

        const nextFrontier = [];


        for (const filePath of frontier) {

            const file =
                graphByPath.get(
                    normalizePath(filePath)
                );

            if (!file) {
                continue;
            }


            const relatedPaths =
                collectRelatedFilePaths(file);


            for (const relatedPath of relatedPaths) {

                const normalized =
                    normalizePath(relatedPath);

                if (!normalized) {
                    continue;
                }

                if (!graphByPath.has(normalized)) {
                    continue;
                }

                if (candidates.has(normalized)) {
                    continue;
                }

                candidates.add(normalized);

                nextFrontier.push(normalized);
            }
        }


        frontier =
            nextFrontier;
    }


    return [...candidates];
}


/* =========================================================
 * COLLECT RELATIONSHIP FILE PATHS
 * ========================================================= */

function collectRelatedFilePaths(file) {

    const paths =
        new Set();


    /*
     * -------------------------------------------------------
     * IMPORTS
     * -------------------------------------------------------
     */

    for (const item of file.imports || []) {

        if (
            item?.filePath
        ) {
            paths.add(
                item.filePath
            );
        }
    }


    /*
     * -------------------------------------------------------
     * COMPONENT USAGE
     * -------------------------------------------------------
     */

    for (const usage of file.componentUsage || []) {

        if (
            usage?.filePath
        ) {
            paths.add(
                usage.filePath
            );
        }
    }


    /*
     * -------------------------------------------------------
     * PROP FLOWS
     * -------------------------------------------------------
     */

    for (const flow of file.propFlows || []) {

        if (
            flow?.componentFile
        ) {
            paths.add(
                flow.componentFile
            );
        }
    }


    /*
     * -------------------------------------------------------
     * DATA FLOWS
     * -------------------------------------------------------
     */

    for (const flow of file.dataFlows || []) {

        for (const component of flow.components || []) {

            if (
                component?.filePath
            ) {
                paths.add(
                    component.filePath
                );
            }
        }
    }


    /*
     * -------------------------------------------------------
     * VARIABLE DEPENDENCIES
     * -------------------------------------------------------
     */

    for (
        const dependency
        of file.variableDependencies || []
    ) {

        for (
            const item
            of dependency.dependsOn || []
        ) {

            if (
                item?.filePath
            ) {
                paths.add(
                    item.filePath
                );
            }
        }
    }


    return [...paths];
}


/* =========================================================
 * GRAPH PROJECTION
 * ========================================================= */

function projectGraphForRelationResolver({
    codeGraph,
    candidateFiles
}) {

    const candidateSet =
        new Set(
            candidateFiles.map(
                normalizePath
            )
        );


    return (codeGraph || [])
        .filter(file =>
            candidateSet.has(
                normalizePath(
                    file.filePath
                )
            )
        )
        .map(file => {

            return {

                /*
                 * Keep file identity.
                 */
                filePath:
                    file.filePath,


                /*
                 * Keep ALL imports.
                 *
                 * Only remove raw JSX later.
                 */
                imports:
                    projectImports(
                        file.imports
                    ),


                /*
                 * Component definitions.
                 *
                 * Don't send implementation/body.
                 */
                components:
                    projectComponents(
                        file.components
                    ),


                /*
                 * Component relationships.
                 */
                componentUsage:
                    projectComponentUsage(
                        file.componentUsage
                    ),


                /*
                 * Prop relationships.
                 */
                propFlows:
                    projectPropFlows(
                        file.propFlows
                    ),


                /*
                 * Map/data relationships.
                 */
                dataFlows:
                    projectDataFlows(
                        file.dataFlows
                    ),


                maps:
                    file.maps || [],


                /*
                 * Arrays are useful for identifying
                 * data sources.
                 */
                arrays:
                    file.arrays || [],


                /*
                 * Variables.
                 */
                variables:
                    projectVariables(
                        file.variables
                    ),


                /*
                 * Variable dependency chain.
                 */
                variableDependencies:
                    projectVariableDependencies(
                        file.variableDependencies
                    ),


                /*
                 * Property usages.
                 */
                propertyUsages:
                    projectPropertyUsages(
                        file.propertyUsages
                    ),


                /*
                 * JSX expression relationships.
                 */
                expressionUsages:
                    projectExpressionUsages(
                        file.expressionUsages
                    )
            };
        });
}


/* =========================================================
 * IMPORT PROJECTION
 * ========================================================= */

function projectImports(
    imports = []
) {

    return imports.map(item => {

        if (!item) {
            return null;
        }

        return {
            source:
                item.source ?? null,

            type:
                item.type ?? null,

            filePath:
                item.filePath ?? null,

            bindings:
                item.bindings || []
        };

    }).filter(Boolean);
}


/* =========================================================
 * COMPONENT PROJECTION
 * ========================================================= */

function projectComponents(
    components = []
) {

    return components.map(component => {

        if (!component) {
            return null;
        }

        return {
            name:
                component.name ?? null,

            line:
                component.line ?? null,

            endLine:
                component.endLine ?? null
        };

    }).filter(Boolean);
}


/* =========================================================
 * COMPONENT USAGE PROJECTION
 * ========================================================= */

function projectComponentUsage(
    usages = []
) {

    return usages.map(usage => {

        if (!usage) {
            return null;
        }

        return {
            component:
                usage.component ?? null,

            filePath:
                usage.filePath ?? null,

            scope:
                usage.scope ?? null,

            props:
                projectProps(
                    usage.props
                ),

            line:
                usage.line ?? null,

            endLine:
                usage.endLine ?? null
        };

    }).filter(Boolean);
}


/* =========================================================
 * PROPS
 * ========================================================= */

function projectProps(
    props = []
) {

    return props
        .filter(Boolean)
        .map(prop => {

            return {
                name:
                    prop.name ??
                    prop.propName ??
                    null,

                value:
                    prop.value ??
                    prop.expression ??
                    prop.jsxValue ??
                    null,

                valueType:
                    prop.valueType ??
                    null
            };
        });
}


/* =========================================================
 * PROP FLOWS
 * ========================================================= */

function projectPropFlows(
    flows = []
) {

    return flows.map(flow => {

        if (!flow) {
            return null;
        }

        return {
            component:
                flow.component ?? null,

            componentFile:
                flow.componentFile ?? null,

            prop:
                flow.prop ?? null,

            value:
                flow.value ?? null,

            valueType:
                flow.valueType ?? null,

            line:
                flow.line ?? null,

            endLine:
                flow.endLine ?? null
        };

    }).filter(Boolean);
}


/* =========================================================
 * DATA FLOWS
 * ========================================================= */

function projectDataFlows(
    flows = []
) {

    return flows.map(flow => {

        if (!flow) {
            return null;
        }

        return {
            arrayVar:
                flow.arrayVar ?? null,

            itemParam:
                flow.itemParam ?? null,

            indexParam:
                flow.indexParam ?? null,

            usedProperties:
                flow.usedProperties || [],

            components:
                (flow.components || [])
                    .map(component => {

                        return {
                            name:
                                component.name ?? null,

                            filePath:
                                component.filePath ?? null,

                            line:
                                component.line ?? null,

                            props:
                                projectProps(
                                    component.props
                                )
                        };

                    }),

            line:
                flow.line ?? null,

            endLine:
                flow.endLine ?? null
        };

    }).filter(Boolean);
}


/* =========================================================
 * VARIABLES
 * ========================================================= */

function projectVariables(
    variables = []
) {

    return variables.map(variable => {

        if (!variable) {
            return null;
        }

        return {
            name:
                variable.name ?? null,

            source:
                variable.source ?? null,

            sourceRoot:
                variable.sourceRoot ?? null,

            sourceProperty:
                variable.sourceProperty ?? null,

            line:
                variable.line ?? null,

            endLine:
                variable.endLine ?? null
        };

    }).filter(Boolean);
}


/* =========================================================
 * VARIABLE DEPENDENCIES
 * ========================================================= */

function projectVariableDependencies(
    dependencies = []
) {

    return dependencies.map(dependency => {

        if (!dependency) {
            return null;
        }

        return {

            variable:
                dependency.variable ?? null,

            source:
                dependency.source ?? null,

            sourceRoot:
                dependency.sourceRoot ?? null,

            sourceProperty:
                dependency.sourceProperty ?? null,

            dependsOn:
                (dependency.dependsOn || [])
                    .map(item => {

                        return {
                            name:
                                item.name ?? null,

                            type:
                                item.type ?? null,

                            filePath:
                                item.filePath ?? null
                        };

                    }),

            line:
                dependency.line ?? null,

            endLine:
                dependency.endLine ?? null
        };

    }).filter(Boolean);
}


/* =========================================================
 * PROPERTY USAGES
 * ========================================================= */

function projectPropertyUsages(
    usages = []
) {

    return usages.map(usage => {

        if (!usage) {
            return null;
        }

        return {

            variable:
                usage.variable ?? null,

            property:
                usage.property ?? null,

            propName:
                usage.propName ?? null,

            component:
                usage.component ?? null,

            line:
                usage.line ?? null,

            endLine:
                usage.endLine ?? null
        };

    }).filter(Boolean);
}


/* =========================================================
 * EXPRESSION USAGES
 * ========================================================= */

function projectExpressionUsages(
    usages = []
) {

    return usages.map(usage => {

        if (!usage) {
            return null;
        }

        return {

            root:
                usage.root ?? null,

            property:
                usage.property ?? null,

            source:
                usage.source ?? null,

            /*
             * IMPORTANT:
             *
             * Never remove unresolved.
             */
            unresolved:
                usage.unresolved === true,

            tagName:
                usage.tagName ?? null,

            line:
                usage.line ?? null,

            endLine:
                usage.endLine ?? null
        };

    }).filter(Boolean);
}


/* =========================================================
 * RELATION RESOLVER LLM
 * ========================================================= */

async function resolveRelatedFiles({
    instruction,
    elements = [],
    codeGraph,
    analyzerOutput = null
}) {
    const systemPrompt =
        buildRelationResolverSystemPrompt();

    const userPrompt =
        buildRelationResolverUserPrompt({
            instruction,
            elements,
            codeGraph,
            analyzerOutput
        });

    const response =
        await generate({
            model: "gpt-5.6-luna",
            systemPrompt,
            userPrompt
        });

    const content = response;

    console.log("Conect of resolver", content);

    const parsed =
        parseJSONResponse(
            content,
            "Relation Resolver"
        );

    return normalizeRelationResult(
        parsed
    );
}

/* =========================================================
 * TARGET RESOLVER
 * ========================================================= */

async function resolveEditTargets({
    instruction,
    elements = [],
    relationResult,
    codeGraph,
    projectPath
}) {
    /*
     * Read only files selected by relation resolver.
     */

    const relatedFiles =
        relationResult?.relatedFiles || [];

    const sourceFiles =
        await loadRelatedSourceFiles({
            projectPath,
            relatedFiles
        });

    const systemPrompt =
        buildTargetResolverSystemPrompt();

    const userPrompt =
        buildTargetResolverUserPrompt({
            instruction,
            elements,
            relationResult,
            sourceFiles,
            codeGraph
        });

    const response =
        await generate({
            model: "gpt-5.6-luna",
            systemPrompt,
            userPrompt
        });

    const content = response;

    const parsed =
        parseJSONResponse(
            content,
            "Target Resolver"
        );

    return normalizeTargetResult(
        parsed
    );
}


/* =========================================================
 * SOURCE FILE LOADER
 * ========================================================= */

async function loadRelatedSourceFiles({
    projectPath,
    relatedFiles = []
}) {
    if (!projectPath) {
        return [];
    }

    const {
        readCompleteFiles
    } = await import(
        "../utils/projectFiles.js"
    );

    return readCompleteFiles({
        projectRoot: projectPath,
        selectedPaths: relatedFiles,
        allowedPaths: relatedFiles
    });
}


/* =========================================================
 * LLM CONTENT
 * ========================================================= */

function extractLLMContent(
    response
) {

    const content =
        response?.choices?.[0]?.message?.content ??
        response?.output_text ??
        null;


    if (!content) {

        throw new Error(
            "LLM returned empty response"
        );
    }


    return content;
}


/* =========================================================
 * JSON PARSER
 * ========================================================= */

function parseJSONResponse(
    content,
    name
) {

    try {

        return JSON.parse(
            content
        );

    } catch (error) {

        console.error(
            `[${name}] Invalid JSON:`,
            content
        );

        throw new Error(
            `${name} returned invalid JSON`
        );
    }
}


/* =========================================================
 * RELATION RESULT NORMALIZER
 * ========================================================= */

function normalizeRelationResult(
    result
) {

    return {

        relatedFiles:
            Array.isArray(
                result?.relatedFiles
            )
                ? [
                    ...new Set(
                        result.relatedFiles
                            .map(normalizePath)
                            .filter(Boolean)
                    )
                ]
                : [],

        relationships:
            Array.isArray(
                result?.relationships
            )
                ? result.relationships
                : [],

        confidence:
            result?.confidence ??
            null
    };
}


/* =========================================================
 * TARGET RESULT NORMALIZER
 * ========================================================= */

function normalizeTargetResult(
    result
) {

    return {

        targets:
            Array.isArray(
                result?.targets
            )
                ? result.targets
                : [],

        issue:
            result?.issue ??
            null,

        reasoning:
            result?.reasoning ??
            null
    };
}


/* =========================================================
 * PATH NORMALIZER
 * ========================================================= */

function normalizePath(
    value
) {

    return String(
        value || ""
    )
        .replaceAll(
            "\\",
            "/"
        )
        .replace(
            /^\.\/+/,
            ""
        );
}