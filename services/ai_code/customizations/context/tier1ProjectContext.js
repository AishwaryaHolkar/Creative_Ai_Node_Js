// services/ai_code/customizations/context/tier1ProjectContext.js

import path from "path";

import {
    collectSourceFiles,
} from "../utils/projectFiles.js";

import {
    buildProjectContext,
} from "./projectContext.js";

import { readCompleteFiles } from "../utils/projectFiles.js";


/**
 * =========================================================
 * TIER 1 PROJECT CONTEXT
 * =========================================================
 *
 * Tier 1 flow:
 *
 * buildProjectContext()
 *
 *     ↓
 *
 * Full CodeGraph
 *     ↓
 *
 * Candidate files
 *     ↓
 *
 * Graph projection
 *     ↓
 *
 * Relation Resolver
 *     ↓
 *
 * Target Resolver
 *     ↓
 *
 * Final Tier 1 context
 *
 *
 * IMPORTANT:
 *
 * This file does NOT:
 *
 * - call a file-selection LLM
 * - resolve relationships itself
 * - resolve targets itself
 * - parse CodeGraph itself
 *
 * All of that belongs to buildProjectContext().
 * =========================================================
 */

export async function buildTier1ProjectContext({
    projectId,
    projectPath,
    prompt = "",
    elements = [],
    assets = [],
    analyzerOutput = null,
}) {

    if (!projectId) {
        throw new Error("projectId is required");
    }

    if (!projectPath) {
        throw new Error("projectPath is required");
    }

    if (
        !prompt &&
        (!Array.isArray(elements) || elements.length === 0)
    ) {
        throw new Error(
            "prompt or elements are required"
        );
    }

    const projectRoot =
        path.resolve(projectPath);

    /*
     * ---------------------------------------------------------
     * BUILD SHARED PROJECT CONTEXT
     * ---------------------------------------------------------
     *
     * Handles:
     *
     * CodeGraph
     * Candidate files
     * Graph projection
     * Relation Resolver
     * Target Resolver
     *
     */

    const projectContext =
        await buildProjectContext({
            projectId,
            projectPath: projectRoot,
            instruction: prompt,
            elements,
            analyzerOutput,
        });

    if (!projectContext) {
        throw new Error(
            "Unable to build project context"
        );
    }

    /*
     * ---------------------------------------------------------
     * TARGET FILES
     * ---------------------------------------------------------
     *
     * Only files identified by Target Resolver
     * are passed to customization.
     */

    const targetPaths =
        normalizeFilePaths(
            (
                projectContext?.targetResult?.targets || []
            ).map(
                target =>
                    target?.filePath
            )
        );

    if (!targetPaths.length) {
        throw new Error(
            "TIER_1 could not determine target source files"
        );
    }

    return {

        projectRoot,

        projectId,

        targetPaths,

        elements,

        assets,

        prompt,

        codeGraph:
            projectContext.codeGraph || [],

        candidateFiles:
            projectContext.candidateFiles || [],

        projectedGraph:
            projectContext.projectedGraph || [],

        relationResult:
            projectContext.relationResult || {
                relatedFiles: [],
                relationships: [],
                confidence: null,
            },

        targetResult:
            projectContext.targetResult || {
                targets: [],
                issue: null,
                reasoning: null,
            },
    };
}


/**
 * =========================================================
 * NORMALIZE FILE PATHS
 * =========================================================
 */

function normalizeFilePaths(
    paths = []
) {

    if (!Array.isArray(paths)) {
        return [];
    }


    return [
        ...new Set(
            paths
                .filter(Boolean)
                .map(
                    normalizeProjectPath
                )
                .filter(Boolean)
        )
    ];
}


/**
 * =========================================================
 * NORMALIZE PROJECT PATH
 * =========================================================
 */

function normalizeProjectPath(
    filePath
) {

    return String(
        filePath || ""
    )
        .replaceAll(
            "\\",
            "/"
        )
        .replace(
            /^\.\/+/,
            ""
        )
        .replace(
            /^\/+/,
            ""
        )
        .replace(
            /\/+$/,
            ""
        );
}