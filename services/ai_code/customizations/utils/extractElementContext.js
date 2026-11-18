// utils/extractElementContext.js

import fs from "fs/promises";
import path from "path";

import Parser from "tree-sitter";
import JavaScript from "tree-sitter-javascript";


const parser =
    new Parser();

parser.setLanguage(
    JavaScript
);


/**
 * Extract only the relevant code around
 * a selected editor element.
 *
 * Example:
 *
 * element:
 * {
 *   filePath: "pages/home.jsx",
 *   lineNumber: "134",
 *   column: "12",
 *   component: "h1"
 * }
 *
 * Returns a small source region instead
 * of the complete file.
 */
export async function extractElementContext({
    projectRoot,
    element,
    contextLines = 4
}) {

    if (!projectRoot) {
        throw new Error(
            "projectRoot is required"
        );
    }

    if (!element?.filePath) {
        return null;
    }

    const relativePath =
        normalizeFilePath(
            element.filePath
        );


    const normalizedRoot =
        path.resolve(projectRoot) +
        path.sep;


    /*
     * Editor may send:
     *
     * pages/home.jsx
     *
     * while the actual project file is:
     *
     * src/pages/home.jsx
     *
     * Try both forms.
     */
    const candidatePaths = [
        relativePath,
        `src/${relativePath}`,
    ];


    let filePath = null;
    let resolvedRelativePath = null;


    for (const candidate of candidatePaths) {

        const candidatePath =
            path.resolve(
                projectRoot,
                candidate
            );


        /*
         * Security check
         */
        if (
            !candidatePath.startsWith(
                normalizedRoot
            )
        ) {
            continue;
        }


        try {

            await fs.access(
                candidatePath
            );

            filePath =
                candidatePath;

            resolvedRelativePath =
                candidate;

            break;

        } catch {
            // Try next candidate
        }
    }


    if (!filePath) {

        throw new Error(
            `Element source file not found: ${element.filePath}`
        );

    }


    const source =
        await fs.readFile(
            filePath,
            "utf8"
        );


    const lines =
        source.split(/\r?\n/);


    const targetLine =
        Math.max(
            1,
            Number(element.lineNumber) || 1
        );


    const targetColumn =
        Math.max(
            0,
            Number(element.column) || 0
        );


    /*
     * Parse the complete source with
     * Tree-sitter.
     *
     * We do NOT send the complete source
     * to the LLM.
     */
    const tree =
        parser.parse(source);


    /*
     * Convert editor position to
     * Tree-sitter zero-based position.
     */
    const point = {
        row:
            targetLine - 1,

        column:
            targetColumn
    };


    let node =
        tree.rootNode.descendantForPosition(
            point
        );


    if (!node) {
        return buildLineFallback({
            lines,
            relativePath: resolvedRelativePath,
            targetLine,
            contextLines
        });
    }


    /*
     * Find the JSX element / useful
     * enclosing node.
     *
     * The editor may point to:
     *
     * h1
     * JSXText
     * attribute
     * identifier
     * etc.
     *
     * We want the actual JSX element.
     */
    const targetNode =
        findUsefulJSXNode(
            node,
            element
        );


    if (!targetNode) {
        return buildLineFallback({
            lines,
            relativePath,
            targetLine,
            contextLines
        });
    }


    /*
     * Exact AST range.
     */
    const startLine =
        targetNode.startPosition.row + 1;

    const endLine =
        targetNode.endPosition.row + 1;


    /*
     * Add a very small amount of
     * surrounding context.
     *
     * This helps the model understand
     * nesting without giving it the
     * whole file.
     */
    const sliceStart =
        Math.max(
            0,
            startLine - 1 - contextLines
        );

    const sliceEnd =
        Math.min(
            lines.length,
            endLine + contextLines
        );


    const code =
        lines
            .slice(
                sliceStart,
                sliceEnd
            )
            .join("\n");


    return {

        filePath:
            resolvedRelativePath,

        component:
            element.component ||
            null,

        selectedLine:
            targetLine,

        selectedColumn:
            targetColumn,

        startLine,

        endLine,

        contextStartLine:
            sliceStart + 1,

        contextEndLine:
            sliceEnd,

        code
    };
}


/**
 * Walk upward until we find the
 * JSX element corresponding to the
 * selected editor element.
 */
function findUsefulJSXNode(
    node,
    element
) {

    let current =
        node;


    while (current) {

        if (
            isMatchingJSXElement(
                current,
                element
            )
        ) {
            return current;
        }


        current =
            current.parent;
    }


    return null;
}


/**
 * Check whether a Tree-sitter node
 * represents the selected JSX component.
 */
function isMatchingJSXElement(
    node,
    element
) {

    /*
     * tree-sitter-javascript uses:
     *
     * jsx_element
     * jsx_self_closing_element
     */
    if (
        node.type !== "jsx_element" &&
        node.type !== "jsx_self_closing_element"
    ) {
        return false;
    }


    const componentName =
        getJSXElementName(
            node
        );


    if (!element?.component) {
        return true;
    }


    return (
        componentName ===
        String(
            element.component
        ).trim()
    );
}


/**
 * Get JSX tag name.
 */
function getJSXElementName(
    node
) {

    if (
        node.type ===
        "jsx_self_closing_element"
    ) {

        const opening =
            node.childForFieldName(
                "name"
            );

        return opening?.text || null;
    }


    if (
        node.type ===
        "jsx_element"
    ) {

        const opening =
            node.childForFieldName(
                "open_tag"
            );

        if (!opening) {
            return null;
        }


        const name =
            opening.childForFieldName(
                "name"
            );

        return name?.text || null;
    }


    return null;
}


/**
 * Fallback when Tree-sitter cannot
 * resolve the selected node.
 */
function buildLineFallback({
    lines,
    relativePath,
    targetLine,
    contextLines
}) {

    const start =
        Math.max(
            0,
            targetLine - 1 - contextLines
        );

    const end =
        Math.min(
            lines.length,
            targetLine + contextLines
        );


    return {

        filePath:
            relativePath,

        component:
            null,

        selectedLine:
            targetLine,

        selectedColumn:
            0,

        startLine:
            start + 1,

        endLine:
            end,

        contextStartLine:
            start + 1,

        contextEndLine:
            end,

        code:
            lines
                .slice(start, end)
                .join("\n")
    };
}


/**
 * Normalize editor file paths.
 */
function normalizeFilePath(filePath) {

    return String(
        filePath || ""
    )
        .replace(/\\/g, "/")
        .replace(/^\/+/, "");
}


