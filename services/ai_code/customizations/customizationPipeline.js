import fs from "fs";
import path from "path";

import {
    StreamingFileWriter
} from "../core/artifactEmitter.js";

import {
    stream as streamOpenAI
} from "../core/providers/openai.js";

import {
    buildProjectContext
} from "./context/fullProjectContext.js";

import {
    buildTier0ProjectContext
} from "./context/tier0ProjectContext.js";

import {
    buildTier1ProjectContext
} from "./context/tier1ProjectContext.js";

import {
    buildTier2ProjectContext
} from "./context/tier2ProjectContext.js";

import {
    runTier0OptimizedCustomization
} from "./runTier0OptimizedCustomization.js";

import {
    runLightweightFileCustomization
} from "./runLightweightFileCustomization.js";
import {
    runTier2Customization
} from "./runTier2Customization.js";

import {
    customizeProject
} from "./customizeProject.js";

import {
    runBuildValidation
} from "../core/qualityGate.js";

import {
    runBuildRepairLoop
} from "../core/projectRecovery.js";

import {
    deployClaudeReactBuild
} from "../../claude-ai_project-generation/deployClaudeReactBuild.js";

import {
    instrumentReactProject
} from "../utils/instrumentReactProject.js";


export async function customizationPipeline({

    projectId,

    projectPath,

    customizationRequest,

    analyzerOutput = null,

    previewId,

    userId = null,

    onProgress = async () => { }

}) {

    const startedAt =
        Date.now();


    if (!projectId) {
        throw new Error(
            "projectId is required"
        );
    }


    if (!projectPath) {
        throw new Error(
            "projectPath is required"
        );
    }


    if (
        !customizationRequest ||
        typeof customizationRequest !== "object"
    ) {

        throw new Error(
            "customizationRequest is required"
        );
    }


    const {

        requestId = null,

        resolvedInstruction = "",

        customizationTier = null,

        elements = [],

        attachments = []

    } = customizationRequest;


    if (
        !resolvedInstruction &&
        elements.length === 0 &&
        attachments.length === 0
    ) {

        throw new Error(
            "Customization request is empty"
        );
    }


    /*
     * ---------------------------------------------------------
     * COMMON WRITER
     * ---------------------------------------------------------
     */

    const writer =
        new StreamingFileWriter(
            projectPath
        );


    const context = {

        project: {

            projectId,

            projectPath,

            userId

        },


        request: {

            requestId,

            instruction:
                resolvedInstruction,

            customizationTier,

            elements,

            attachments

        },


        analyzer:
            analyzerOutput,


        projectContext:
            null,


        customizationResult:
            null,


        metadata: {

            startedAt:
                new Date().toISOString()

        }

    };


    try {

        /*
         * =======================================================
         * TIER 0
         * =======================================================
         *
         * Optimized resolver only.
         *
         * IMPORTANT:
         * DO NOT call full buildProjectContext here.
         *
         * If anything fails, fallback to lightweight LLM.
         */

        if (customizationTier === "TIER_0") {

            try {

                context.projectContext =
                    await buildTier0ProjectContext({
                        projectPath,
                        prompt: resolvedInstruction,
                        elements,
                        assets: attachments
                    });

                if (!context.projectContext) {
                    throw new Error(
                        "Unable to build TIER_0 project context"
                    );
                }

                context.customizationResult =
                    await runTier0OptimizedCustomization({
                        projectId,
                        projectPath,
                        instruction: resolvedInstruction,
                        elements,
                        attachments,
                        projectContext: context.projectContext,
                        writer,
                        streamLLM: streamOpenAI
                    });

            } catch (tier0Error) {

                console.warn(
                    "[TIER_0 ERROR → TIER_1]",
                    tier0Error.message
                );

                await runTier1({
                    context,
                    projectId,
                    projectPath,
                    resolvedInstruction,
                    elements,
                    attachments,
                    streamOpenAI
                });

            }


            // ---------------------------------------------
            // TIER_0 → TIER_1 ESCALATION
            // ---------------------------------------------

            if (context.customizationResult?.escalate) {

                console.log(
                    "[TIER_0 → TIER_1 ESCALATION]"
                );

                await runTier1({
                    context,
                    projectId,
                    projectPath,
                    resolvedInstruction,
                    elements,
                    attachments,
                    streamOpenAI
                });

                
            }
        } else if (customizationTier === "TIER_1") {

            context.projectContext =
                await buildTier1ProjectContext({
                    projectId,
                    projectPath,
                    prompt:
                        resolvedInstruction,
                    elements,
                    assets: attachments
                });

            if (!context.projectContext) {
                throw new Error(
                    "Unable to build TIER_1 project context"
                );
            }

            const targetFiles =
                context.projectContext?.targetPaths || [];

            if (!targetFiles.length) {
                throw new Error(
                    "TIER_1 could not determine target source files"
                );
            }

            console.log("targetResult TEIR 1 Call,", context.projectContext?.targetResult);
            

            context.customizationResult =
                await runLightweightFileCustomization({

                    projectId,
                    projectPath,
                    // Only exact target files
                    filePaths:
                        targetFiles,
                    instruction:
                        resolvedInstruction,
                    elements,
                    attachments,
                    // WHAT + WHERE from Target Resolver
                    targetResult:
                        context.projectContext?.targetResult || null,
                    streamLLM:
                        streamOpenAI,
                    model:
                        "gpt-5.6-luna"
                });

            /*
             * =======================================================
             * TIER 2 / TIER 3
             * =======================================================
             *
             * OLD / HEAVY FLOW.
             *
             * Do not change this behavior.
             */

        } else if (customizationTier === "TIER_2") {

            context.projectContext =
                await buildTier2ProjectContext({
                    projectPath,
                    prompt: resolvedInstruction,
                    elements,
                    assets: attachments
                });

            if (!context.projectContext) {
                throw new Error(
                    "Unable to build TIER_2 project context"
                );
            }
            context.customizationResult =
                await runTier2Customization({
                    projectId,
                    projectPath,
                    instruction:
                        resolvedInstruction,
                    elements,
                    attachments,
                    projectContext:
                        context.projectContext,
                    streamLLM:
                        streamOpenAI,
                    model:
                        "gpt-5.6-terra"
                });

        } else {

            context.projectContext =
                await buildProjectContext({

                    projectPath,

                    prompt:
                        resolvedInstruction,

                    assets:
                        attachments,

                    analyzerOutput

                });


            if (!context.projectContext) {

                throw new Error(
                    "Unable to build project context"
                );
            }

            context.customizationResult =
                await customizeProject({

                    projectId,
                    projectPath,
                    userRequest:
                        resolvedInstruction,
                    customizationTier,
                    elements,
                    attachments,
                    analyzerContext:
                        analyzerOutput,
                    projectContext:
                        context.projectContext,
                    writer,
                    streamLLM:
                        streamOpenAI

                });


            if (
                !context.customizationResult
            ) {

                throw new Error(
                    "Customization AI returned no result"
                );
            }

        }


        /*
         * =======================================================
         * COMMON QUALITY GATE
         * =======================================================
         *
         * All tiers come here after customization.
         */

        await instrumentReactProject(
            projectPath
        );


        const buildResult =
            runBuildValidation(
                projectPath
            );


        if (!buildResult.success) {

            const repaired =
                await runBuildRepairLoop({

                    projectRoot: projectPath,
                    writer,
                    maxIterations: 3

                });


            if (!repaired) {

                throw new Error(
                    "Customization build validation failed"
                );
            }


            const finalBuild =
                runBuildValidation(
                    projectPath
                );


            if (!finalBuild.success) {

                throw new Error(
                    "Customization build failed after repair"
                );
            }

        }


        /*
         * =======================================================
         * DEPLOY
         * =======================================================
         */

        const previewUrl =
            await deployClaudeReactBuild(
                projectPath,
                previewId
            );

        context.metadata.completedAt = new Date().toISOString();


        context.metadata.durationMs = Date.now() - startedAt;

        return {

            success:
                true,

            projectId,

            previewId,

            previewUrl,

            requestId,

            customization:
                context.customizationResult,

            assets:
                attachments,

            metadata:
                context.metadata

        };


    } catch (error) {

        context.metadata.completedAt =
            new Date().toISOString();


        context.metadata.durationMs =
            Date.now() - startedAt;


        await onProgress({

            stage:
                "failed",

            status:
                "failed",

            message:
                error.message ||
                "Customization failed"

        });


        throw error;

    }

}


/*
 * ===========================================================
 * TIER 0 FALLBACK
 * ===========================================================
 *
 * Reuses the same lightweight LLM engine.
 *
 * One call per target file.
 */

async function runTier0Fallback({
    projectPath,
    projectId,
    instruction,
    elements = [],
    attachments = [],
    streamLLM,
    model
}) {
    // -----------------------------------------
    // Build project context using the same
    // Tier 1 selection-LLM flow
    // -----------------------------------------


    const projectContext =
        await buildTier1ProjectContext({
            projectId,
            projectPath,
            prompt: instruction,
            elements,
            assets: attachments
        });

    // -----------------------------------------
    // Final target files selected by
    // Tier 1 selection LLM
    // -----------------------------------------

    const targetFiles = [
        ...new Set(
            projectContext?.relevantPaths || []
        )
    ];


    if (!targetFiles.length) {
        throw new Error(
            "TIER_0 fallback could not determine target source files"
        );
    }


    // -----------------------------------------
    // ONE lightweight customization call
    // -----------------------------------------

    const result =
        await runLightweightFileCustomization({
            projectPath,
            projectId,

            filePaths: targetFiles,

            instruction,

            elements,

            attachments,

            streamLLM,

            model
        });


    // -----------------------------------------
    // Return same result structure
    // -----------------------------------------

    return {
        success: true,

        projectId,

        changedFiles:
            result?.changedFiles || [],

        changes:
            result?.changes || [],

        summary: {
            summary:
                result?.summary?.summary ||
                (
                    (result?.changedFiles || []).length > 0
                        ? "Project customization completed"
                        : "No file changes were required"
                ),

            changes:
                result?.summary?.changes || []
        }
    };
}


/*
 * ===========================================================
 * TIER 1
 * ===========================================================
 *
 * The same lightweight engine is reused.
 *
 * If selected elements exist:
 *   use their filePath.
 *
 * If elements don't exist:
 *   use relevant files resolved by Tier 1 context.
 */

async function runTier1Customization({
    projectId,
    projectPath,
    instruction,
    elements = [],
    attachments = [],
    projectContext,
    streamLLM,
    model
}) {

    const targetFiles = [
        ...new Set(
            projectContext?.relevantPaths || []
        )
    ];

    if (!targetFiles.length) {
        throw new Error(
            "TIER_1 could not determine target source files"
        );
    }

    const result =
        await runLightweightFileCustomization({
            projectPath,
            projectId,
            filePaths: targetFiles,
            instruction,
            elements,
            attachments,
            streamLLM,
            model
        });

    return result;
}


async function runTier1({
    context,
    projectId,
    projectPath,
    resolvedInstruction,
    elements,
    attachments,
    streamOpenAI
}) {
    context.projectContext =
        await buildTier1ProjectContext({
            projectId,
            projectPath,
            prompt: resolvedInstruction,
            elements,
            assets: attachments
        });

    if (!context.projectContext) {
        throw new Error("Unable to build TIER_1 project context");
    }

    const targetFiles =
        context.projectContext?.targetPaths || [];

    if (!targetFiles.length) {
        throw new Error(
            "TIER_1 could not determine target source files"
        );
    }

    context.customizationResult =
        await runLightweightFileCustomization({
            projectId,
            projectPath,
            filePaths: targetFiles,
            instruction: resolvedInstruction,
            elements,
            attachments,
            targetResult:
                context.projectContext?.targetResult || null,
            streamLLM: streamOpenAI,
            model: "gpt-5.6-luna"
        });

    return context.customizationResult;
}