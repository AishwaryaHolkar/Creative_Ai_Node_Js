// utils/extractElementCode.js

import fs from "fs";
import path from "path";
import * as parser from "@babel/parser";
import traverseModule from "@babel/traverse";

const traverse =
    traverseModule.default || traverseModule;


/*
 * ---------------------------------------------------------
 * RESOLVE PROJECT FILE
 * ---------------------------------------------------------
 */

function resolveProjectFile(
    filePath,
    projectRoot
) {
    if (!filePath || !projectRoot) {
        return null;
    }

    const normalized =
        String(filePath)
            .replace(/\\/g, "/")
            .replace(/^\/+/, "");

    const candidates = [
        // projectRoot/src/pages/HomePage.jsx
        path.resolve(
            projectRoot,
            "src",
            normalized
        ),

        // projectRoot/pages/HomePage.jsx
        path.resolve(
            projectRoot,
            normalized
        ),
    ];

    for (const candidate of candidates) {
        if (
            fs.existsSync(candidate) &&
            fs.statSync(candidate).isFile()
        ) {
            return candidate;
        }
    }

    return null;
}


/*
 * ---------------------------------------------------------
 * EXTRACT SELECTED JSX ELEMENT
 * ---------------------------------------------------------
 *
 * Priority:
 *
 * 1. x-id
 * 2. line + column
 *
 * This is intentionally AST based.
 *
 * We resolve the selected JSX element first,
 * then use its immediate JSX parent as the patch boundary.
 *
 * This gives the AI the complete parent block so it has
 * enough surrounding structure even when the clicked element
 * is a nested child or visual overlay target.
 * ---------------------------------------------------------
 */

function extractElementFromSource({
    source,
    lineNumber,
    column,
    id,
}) {
    if (!source) {
        return "";
    }

    let ast;

    try {
        ast = parser.parse(
            source,
            {
                sourceType: "module",

                plugins: [
                    "jsx",
                    "typescript",
                    "classProperties",
                    "objectRestSpread",
                    "optionalChaining",
                    "nullishCoalescingOperator",
                    "dynamicImport",
                    "topLevelAwait",
                ],
            }
        );
    } catch (error) {
        throw new Error(
            `Unable to parse JSX source: ${error.message}`
        );
    }

    let selectedNode = null;
    let selectedPath = null;

    const targetLine =
        Number(lineNumber);

    const targetColumn =
        Number(column);


    /*
     * -------------------------------------------------------
     * FIRST: MATCH x-id
     * -------------------------------------------------------
     */

    if (id) {
        traverse(
            ast,
            {
                JSXOpeningElement(nodePath) {
                    if (selectedNode) {
                        return;
                    }

                    const attributes =
                        nodePath.node.attributes || [];

                    const idAttribute =
                        attributes.find(
                            (attribute) =>
                                attribute.type ===
                                "JSXAttribute" &&
                                attribute.name?.name ===
                                "x-id"
                        );

                    if (!idAttribute) {
                        return;
                    }

                    const value =
                        idAttribute.value;

                    if (
                        value?.type ===
                        "StringLiteral" &&
                        value.value === id
                    ) {
                        selectedNode =
                            nodePath.parentPath.node;

                        selectedPath =
                            nodePath.parentPath;
                    }
                },
            }
        );
    }


    /*
     * -------------------------------------------------------
     * SECOND: LINE + COLUMN FALLBACK
     * -------------------------------------------------------
     */

    if (!selectedNode) {
        traverse(
            ast,
            {
                JSXOpeningElement(nodePath) {
                    if (selectedNode) {
                        return;
                    }

                    const node =
                        nodePath.node;

                    if (!node.loc) {
                        return;
                    }

                    const startLine =
                        node.loc.start.line;

                    const startColumn =
                        node.loc.start.column;

                    if (
                        startLine === targetLine &&
                        startColumn === targetColumn
                    ) {
                        selectedNode =
                            nodePath.parentPath.node;

                        selectedPath =
                            nodePath.parentPath;
                    }
                },
            }
        );
    }


    if (!selectedNode) {
        return null;
    }


    /*
     * -------------------------------------------------------
     * RETURN EXACT SOURCE
     * -------------------------------------------------------
     */

    if (
        selectedNode.start == null ||
        selectedNode.end == null
    ) {
        return null;
    }

    const parentNode =
        findParentJSXElement(
            selectedPath
        );

    const patchNode =
        parentNode || selectedNode;

    if (
        patchNode.start == null ||
        patchNode.end == null
    ) {
        return null;
    }

    return {
        code: source.slice(
            patchNode.start,
            patchNode.end
        ),

        // Exact element selected by the user
        selectedElementCode: source.slice(
            selectedNode.start,
            selectedNode.end
        ),

        start: patchNode.start,
        end: patchNode.end,
    };
}

function findParentJSXElement(path) {
    let currentPath = path.parentPath;

    while (currentPath) {
        if (
            currentPath.isJSXElement()
        ) {
            return currentPath.node;
        }

        currentPath =
            currentPath.parentPath;
    }

    return null;
}


/*
 * ---------------------------------------------------------
 * PUBLIC API
 * ---------------------------------------------------------
 */

export async function extractSelectedElementCode({
    projectRoot,
    filePath,
    lineNumber,
    column,
    id,
}) {
    if (!projectRoot) {
        throw new Error(
            "projectRoot is required"
        );
    }

    if (!filePath) {
        throw new Error(
            "filePath is required"
        );
    }

    const absolutePath =
        resolveProjectFile(
            filePath,
            projectRoot
        );

    if (!absolutePath) {
        throw new Error(
            `Could not resolve element file: ${filePath}`
        );
    }

    const source =
        fs.readFileSync(
            absolutePath,
            "utf8"
        );

    return extractElementFromSource({
        source,
        lineNumber,
        column,
        id,
    });
}