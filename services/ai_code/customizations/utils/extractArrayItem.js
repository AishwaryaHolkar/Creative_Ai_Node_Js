import fs from "fs";
import path from "path";
import * as parser from "@babel/parser";
import traverseModule from "@babel/traverse";
import * as t from "@babel/types";

const traverse =
    traverseModule.default || traverseModule;


/*
 * ---------------------------------------------------------
 * NORMALIZE PATH
 * ---------------------------------------------------------
 */

function normalizePath(value) {
    if (!value) return null;

    return String(value)
        .replace(/\\/g, "/")
        .replace(/^\.?\//, "")
        .toLowerCase();
}


/*
 * ---------------------------------------------------------
 * PARSE SOURCE
 * ---------------------------------------------------------
 */

function parseSource(source, filePath) {
    return parser.parse(source, {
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

        sourceFilename: filePath,
    });
}


/*
 * ---------------------------------------------------------
 * FIND ARRAY DECLARATION
 * ---------------------------------------------------------
 *
 * Finds:
 *
 * const categories = [...]
 *
 * export const categories = [...]
 *
 * const products = [...]
 *
 * export default [...]
 *
 * ---------------------------------------------------------
 */

function findArrayNode(ast, arrayName) {
    if (!arrayName) return null;

    let result = null;

    traverse(ast, {
        VariableDeclarator(nodePath) {
            if (
                t.isIdentifier(nodePath.node.id) &&
                nodePath.node.id.name === arrayName &&
                t.isArrayExpression(nodePath.node.init)
            ) {
                result = nodePath.node.init;
                nodePath.stop();
            }
        },

        ExportDefaultDeclaration(nodePath) {
            if (
                !result &&
                t.isArrayExpression(
                    nodePath.node.declaration
                )
            ) {
                result = nodePath.node.declaration;
            }
        },
    });

    return result;
}


/*
 * ---------------------------------------------------------
 * AST NODE → JS VALUE
 * ---------------------------------------------------------
 *
 * Converts Babel AST into normal JSON-compatible
 * JavaScript data.
 *
 * Example:
 *
 * {
 *   id: "sound",
 *   name: "Sound",
 *   description: "..."
 * }
 *
 * ---------------------------------------------------------
 */

function astNodeToValue(node) {
    if (!node) return undefined;

    if (t.isStringLiteral(node)) {
        return node.value;
    }

    if (t.isNumericLiteral(node)) {
        return node.value;
    }

    if (t.isBooleanLiteral(node)) {
        return node.value;
    }

    if (t.isNullLiteral(node)) {
        return null;
    }

    if (t.isTemplateLiteral(node)) {
        if (node.expressions.length === 0) {
            return node.quasis
                .map((q) => q.value.cooked || "")
                .join("");
        }

        return null;
    }

    if (t.isArrayExpression(node)) {
        return node.elements.map((element) =>
            astNodeToValue(element)
        );
    }

    if (t.isObjectExpression(node)) {
        const object = {};

        for (const property of node.properties) {
            if (
                !t.isObjectProperty(property)
            ) {
                continue;
            }

            let key;

            if (
                t.isIdentifier(property.key)
            ) {
                key = property.key.name;
            } else if (
                t.isStringLiteral(property.key) ||
                t.isNumericLiteral(property.key)
            ) {
                key = String(property.key.value);
            } else {
                continue;
            }

            object[key] =
                astNodeToValue(property.value);
        }

        return object;
    }

    /*
     * -------------------------------------------------------
     * Unsupported dynamic expression
     * -------------------------------------------------------
     *
     * Example:
     *
     * image: getImage(...)
     *
     * We don't execute project code.
     *
     * -------------------------------------------------------
     */

    return null;
}


/*
 * ---------------------------------------------------------
 * FIND ITEM
 * ---------------------------------------------------------
 */

function findArrayItem(
    arrayNode,
    {
        itemKey,
        itemIndex,
    } = {}
) {
    if (
        !arrayNode ||
        !t.isArrayExpression(arrayNode)
    ) {
        return null;
    }

    const elements =
        arrayNode.elements || [];


    /*
     * -------------------------------------------------------
     * Prefer stable key
     * -------------------------------------------------------
     */

    if (
        itemKey !== null &&
        itemKey !== undefined
    ) {
        const wantedKey =
            String(itemKey);

        for (
            let index = 0;
            index < elements.length;
            index++
        ) {
            const element =
                elements[index];

            if (
                !t.isObjectExpression(element)
            ) {
                continue;
            }

            const value =
                astNodeToValue(element);

            if (!value || typeof value !== "object") {
                continue;
            }

            /*
             * Match id
             */

            if (
                value.id !== undefined &&
                String(value.id) === wantedKey
            ) {
                return {
                    index,
                    node: element,
                    value,
                    matchType: "id",
                };
            }

            /*
             * Match slug
             */

            if (
                value.slug !== undefined &&
                String(value.slug) === wantedKey
            ) {
                return {
                    index,
                    node: element,
                    value,
                    matchType: "slug",
                };
            }
        }
    }


    /*
     * -------------------------------------------------------
     * Fallback to array index
     * -------------------------------------------------------
     */

    if (
        itemIndex !== null &&
        itemIndex !== undefined
    ) {
        const index =
            Number(itemIndex);

        if (
            Number.isInteger(index) &&
            index >= 0 &&
            index < elements.length
        ) {
            const element =
                elements[index];

            if (element) {
                return {
                    index,
                    node: element,
                    value:
                        astNodeToValue(element),
                    matchType: "index",
                };
            }
        }
    }


    return null;
}


/*
 * ---------------------------------------------------------
 * EXTRACT ARRAY ITEM
 * ---------------------------------------------------------
 *
 * Main function.
 *
 * Input:
 *
 * {
 *   sourceFile:
 *     "src/data/products.js",
 *
 *   array:
 *     "categories",
 *
 *   itemKey:
 *     "sound",
 *
 *   itemIndex:
 *     0,
 *
 *   projectRoot:
 *     ".../tmp/react-gen/project"
 * }
 *
 * ---------------------------------------------------------
 */

export async function extractArrayItem({
    sourceFile,
    array,
    itemKey = null,
    itemIndex = null,
    projectRoot,
    nestedProperty = null,      // NEW
    nestedItemKey = null,       // NEW — key for the inner item, if known
    nestedItemIndex = null,
    pathIndices = null
}) {
    if (!sourceFile) {
        throw new Error("sourceFile is required");
    }

    if (!array) {
        throw new Error("array is required");
    }

    if (!projectRoot) {
        throw new Error("projectRoot is required");
    }

    const normalized =
        String(sourceFile).replace(/\\/g, "/");

    const absolutePath =
        path.isAbsolute(sourceFile)
            ? sourceFile
            : path.resolve(projectRoot, normalized.replace(/^\/+/, ""));

    if (!fs.existsSync(absolutePath)) {
        throw new Error(`Source file not found: ${absolutePath}`);
    }

    const source = fs.readFileSync(absolutePath, "utf8");
    const ast = parseSource(source, absolutePath);

    const arrayNode = findArrayNode(ast, array);

    if (!arrayNode) {
        throw new Error(`Array "${array}" not found in ${sourceFile}`);
    }

    const resolvedPathIndices =
        Array.isArray(pathIndices)
            ? pathIndices.map(Number)
            : pathIndices != null
                ? String(pathIndices)
                    .split(",")
                    .map((value) => Number(value.trim()))
                : [];

    if (
        resolvedPathIndices.some(
            (index) =>
                !Number.isInteger(index) ||
                index < 0
        )
    ) {
        throw new Error(
            `Invalid array path indices: ${JSON.stringify(pathIndices)}`
        );
    }

    const resolvedOuterIndex =
        resolvedPathIndices.length > 0
            ? resolvedPathIndices[0]
            : itemIndex;

    const outerItem =
        findArrayItem(
            arrayNode,
            {
                itemKey,
                itemIndex: resolvedOuterIndex,
            }
        );

    if (!outerItem) {
        throw new Error(
            `Array item not found: array="${array}", key="${itemKey}", index="${resolvedOuterIndex}"`
        );
    }

    /*
     * -------------------------------------------------------
     * NESTED PROPERTY TRAVERSAL
     *
     * If nestedProperty is set (e.g. "items"), the actually
     * selected element lives INSIDE the outer item's own
     * array field, not at the outer item itself.
     *
     * category.items.map((item) => ...)
     *   outerItem  = the category object
     *   nested     = outerItem.value.items  (an array)
     *   innerItem  = the specific item selected
     * -------------------------------------------------------
     */

    if (nestedProperty) {
        const nestedArrayValue =
            outerItem.value?.[nestedProperty];

        if (!Array.isArray(nestedArrayValue)) {
            throw new Error(
                `Nested property "${nestedProperty}" is not an array on outer item (array="${array}", key="${itemKey}", index="${itemIndex}")`
            );
        }

        /*
         * We don't have a reliable AST node to point start/end
         * at for the nested item unless findArrayItem is given
         * the actual AST array-literal node for the nested
         * property, not just the plain JS value. If the AST
         * node for the outer item's properties is available on
         * outerItem.node, resolve the nested array literal node
         * from there so we can still support in-place patching.
         */
        const nestedArrayNode =
            findNestedArrayPropertyNode(outerItem.node, nestedProperty);

        let innerItem = null;

        if (nestedArrayNode) {
            const resolvedNestedIndex =
                resolvedPathIndices.length > 1
                    ? resolvedPathIndices[1]
                    : nestedItemIndex;

            innerItem = findArrayItem(
                nestedArrayNode,
                {
                    itemKey: nestedItemKey,
                    itemIndex: resolvedNestedIndex,
                }
            );
        }

        if (!innerItem) {
            throw new Error(
                `Nested array item could not be resolved safely: nestedProperty="${nestedProperty}", nestedKey="${nestedItemKey}", nestedIndex="${nestedItemIndex}"`
            );
        }

        return {
            sourceFile: normalized,
            array,
            index: outerItem.index,
            key: itemKey !== null && itemKey !== undefined ? String(itemKey) : null,
            matchType: outerItem.matchType,
            object: outerItem.value,

            nestedProperty,
            nestedIndex: innerItem.index,
            nestedKey: innerItem.key,
            nestedMatchType: innerItem.matchType,
            nestedObject: innerItem.value,

            start: innerItem.node?.start ?? outerItem.node.start,
            end: innerItem.node?.end ?? outerItem.node.end,
        };
    }

    return {
        sourceFile: normalized,
        array,
        index: outerItem.index,
        key: itemKey !== null && itemKey !== undefined ? String(itemKey) : null,
        matchType: outerItem.matchType,
        object: outerItem.value,
        start: outerItem.node.start,
        end: outerItem.node.end,
    };
}



function findNestedArrayPropertyNode(objectNode, propertyName) {
    if (
        !objectNode ||
        !t.isObjectExpression(objectNode) ||
        !propertyName
    ) {
        return null;
    }

    for (const prop of objectNode.properties) {
        if (!t.isObjectProperty(prop)) {
            continue;
        }

        const keyName =
            t.isIdentifier(prop.key)
                ? prop.key.name
                : t.isStringLiteral(prop.key)
                    ? prop.key.value
                    : null;

        if (
            keyName === propertyName &&
            t.isArrayExpression(prop.value)
        ) {
            return prop.value;
        }
    }

    return null;
}