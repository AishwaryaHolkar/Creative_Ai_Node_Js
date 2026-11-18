import path from "path";

/*
 * ---------------------------------------------------------
 * BUILD DEPENDENCY GRAPH
 * ---------------------------------------------------------
 */

export function buildDependencyGraph(index, projectRoot = "") {
    const filesByPath = new Map();

    for (const file of index) {
        filesByPath.set(
            normalizePath(file.filePath),
            file
        );
    }

    const graph = [];

    for (const file of index) {
        const imports = resolveImports(
            file,
            filesByPath,
            projectRoot
        );

        const componentUsage = resolveComponentUsage(
            file,
            imports
        );

        const dataFlows = resolveMapFlows(
            file,
            componentUsage
        );

        const variableDependencies =
            resolveVariableDependencies(
                file,
                filesByPath
            );

        /*
         * NEW
         *
         * Capture JSX prop relationships.
         *
         * Example:
         *
         * <ProductCard product={product} />
         *
         * becomes:
         *
         * ProductCard
         *   product <- product
         */
        const propFlows = resolvePropFlows(
            file,
            componentUsage
        );

        /*
         * NEW
         *
         * Capture property usage inside JSX.
         *
         * Example:
         *
         * product.price
         *
         * becomes:
         *
         * variable: product
         * property: price
         */
        const propertyUsages =
            resolvePropertyUsages(file);

        /*
 * NEW
 *
 * Capture root+property dependencies from JSX
 * expressions directly on elements — independent
 * of whether they're inside a component definition
 * or a component-invocation prop. Covers render-site
 * usages like:
 *
 * <img src={product.image.url} />
 *
 * which componentUsage/propFlows/propertyUsages
 * don't capture, since those are scoped to
 * component-boundary props and internal-usage only.
 */
        const expressionUsages =
            resolveExpressionUsages(file);

        graph.push({
            filePath: file.filePath,

            imports,

            components:
                file.components || [],

            variables:
                file.variables || [],

            variableDependencies,

            componentUsage,

            dataFlows,

            maps:
                file.maps || [],

            arrays:
                file.arrays || [],

            /*
             * NEW
             */
            propFlows,

            propertyUsages,

            /*
         * NEW
         */
            expressionUsages
        });
    }

    return graph;
}


/*
 * ---------------------------------------------------------
 * IMPORT RESOLUTION
 * ---------------------------------------------------------
 */

function resolveImports(file, filesByPath, projectRoot) {
    const imports = file.imports || [];
    const resolved = [];

    for (const importItem of imports) {
        const importSource =
            typeof importItem === "string"
                ? importItem
                : importItem.specifier;   // ← fixed

        if (!importSource) {
            continue;
        }

        if (!importSource.startsWith(".")) {
            resolved.push({
                source: importSource,
                type: "package",
                bindings:
                    typeof importItem === "object"
                        ? importItem.bindings || []
                        : []
            });

            continue;
        }

        const currentDir = path.posix.dirname(
            normalizePath(file.filePath)
        );

        const basePath = normalizePath(
            path.posix.join(currentDir, importSource)
        );

        const target = findLocalFile(basePath, filesByPath);

        resolved.push({
            source: importSource,
            type: target ? "local" : "unresolved",
            filePath: target || null,
            bindings:
                typeof importItem === "object"
                    ? importItem.bindings || []
                    : []
        });
    }

    return resolved;
}


/*
 * ---------------------------------------------------------
 * FIND LOCAL FILE
 * ---------------------------------------------------------
 */

function findLocalFile(
    basePath,
    filesByPath
) {
    const candidates = [
        basePath,

        `${basePath}.js`,
        `${basePath}.jsx`,
        `${basePath}.ts`,
        `${basePath}.tsx`,

        `${basePath}/index.js`,
        `${basePath}/index.jsx`,
        `${basePath}/index.ts`,
        `${basePath}/index.tsx`
    ];

    for (const candidate of candidates) {
        const normalized =
            normalizePath(candidate);

        if (filesByPath.has(normalized)) {
            return normalized;
        }
    }

    return null;
}


/*
 * ---------------------------------------------------------
 * COMPONENT USAGE
 * ---------------------------------------------------------
 */

function resolveComponentUsage(file, imports) {
    const jsxElements = file.jsxElements || [];
    const localImports = imports.filter((item) => item.type === "local");
    const localComponents = file.components || [];

    const result = [];

    for (const element of jsxElements) {

        const tagName = element.tagName;

        if (!tagName) {
            continue;
        }

        const matchedImport = localImports.find(
            (item) => getImportedName(item.source) === tagName
        );

        if (matchedImport) {
            result.push({
                component: tagName,
                filePath: matchedImport.filePath,
                scope: "imported",
                line: element.line,
                endLine: element.endLine,
                props: element.props || [],
                raw: element
            });
            continue;
        }

        /*
         * Not imported — check if it's declared in this same file.
         * Covers components defined and consumed in one file
         * (very common: CatalogProduct in MarketplacePage.jsx).
         */
        const matchedLocal = localComponents.find(
            (c) => c.name === tagName
        );

        if (matchedLocal) {
            result.push({
                component: tagName,
                filePath: file.filePath,
                scope: "same-file",
                line: element.line,
                endLine: element.endLine,
                props: element.props || [],
                raw: element
            });
        }
    }

    return result;
}


/*
 * ---------------------------------------------------------
 * MAP DATA FLOW
 * ---------------------------------------------------------
 */

function resolveMapFlows(
    file,
    componentUsage
) {
    const maps =
        file.maps || [];

    const result = [];

    for (const map of maps) {
        const components =
            componentUsage.filter(
                (component) =>
                    component.line >= map.line &&
                    component.line <= map.endLine
            );

        result.push({
            arrayVar:
                map.arrayVar,

            itemParam:
                map.itemParam,

            indexParam:
                map.indexParam,

            usedProperties:
                map.usedProperties || [],

            components:
                components.map(
                    (component) => ({
                        name:
                            component.component,

                        filePath:
                            component.filePath,

                        line:
                            component.line,

                        props:
                            component.props || []
                    })
                ),

            line:
                map.line,

            endLine:
                map.endLine
        });
    }

    return result;
}


/*
 * ---------------------------------------------------------
 * PROP FLOWS
 * ---------------------------------------------------------
 *
 * Detect:
 *
 * <ProductCard product={product} />
 *
 * Result:
 *
 * {
 *   component: "ProductCard",
 *   prop: "product",
 *   value: "product"
 * }
 *
 * Also supports:
 *
 * <ProductCard product={filteredProducts[index]} />
 */

function resolvePropFlows(
    file,
    componentUsage
) {
    const result = [];

    for (const component of componentUsage) {
        const props =
            component.props || [];

        for (const prop of props) {
            if (!prop) {
                continue;
            }

            const name =
                prop.name ||
                prop.propName;

            if (!name) {
                continue;
            }

            let value =
                prop.value ??
                prop.expression ??
                prop.jsxValue ??
                null;

            /*
             * IMPORTANT:
             *
             * typeof null === "object" in JavaScript.
             *
             * Without the null-check, a value-less
             * boolean JSX prop (e.g. <ProductLink anchor />)
             * resolves to `value = null`, and the old code
             * would then try to read `null.expression`,
             * crashing the entire graph generation.
             */

            if (
                value !== null &&
                typeof value === "object"
            ) {
                value =
                    value.expression ||
                    value.value ||
                    value.name ||
                    null;
            }

            result.push({
                component:
                    component.component,

                componentFile:
                    component.filePath,

                prop:
                    name,

                value:
                    value,

                line:
                    component.line,

                endLine:
                    component.endLine
            });
        }
    }

    return result;
}


/*
 * ---------------------------------------------------------
 * PROPERTY USAGES
 * ---------------------------------------------------------
 *
 * Code Index already resolves component property usages.
 * Reuse that information instead of parsing old JSX fields.
 */

function resolvePropertyUsages(file) {
    const usages = file.componentPropertyUsages || [];

    const result = [];

    for (const componentUsage of usages) {
        const component =
            componentUsage.component || null;

        const componentUsages =
            componentUsage.usages || [];

        for (const usage of componentUsages) {
            if (!usage.property) {
                continue;
            }

            result.push({
                variable:
                    usage.onParam || null,

                property:
                    usage.property,

                propName:
                    usage.propName || null,

                line:
                    componentUsage.line,

                endLine:
                    componentUsage.endLine,

                component
            });
        }
    }

    return result;
}


/*
 * ---------------------------------------------------------
 * EXPRESSION USAGES
 * ---------------------------------------------------------
 *
 * Captures root+property dependencies from JSX expressions
 * directly on elements (host tags or components), independent
 * of whether they're inside a component definition.
 *
 * Example:
 *   <img src={product.image.url} />
 *   → { root: "product", property: "image.url" }
 */

function resolveExpressionUsages(file) {
    const result = [];

    for (const element of file.jsxElements || []) {
        const expressions = element.expressions || [];

        for (const expr of expressions) {
            if (!expr || expr.root == null) {
                continue;
            }

            result.push({
                root: expr.root,
                property: expr.property,
                source: expr.source,
                unresolved: expr.unresolved || false,
                tagName: element.tagName,
                line: element.line,
                endLine: element.endLine
            });
        }
    }

    return result;
}
/*
 * ---------------------------------------------------------
 * IMPORT NAME
 * ---------------------------------------------------------
 */

function getImportedName(source) {
    if (!source) {
        return null;
    }

    const normalized =
        normalizePath(source);

    const parts =
        normalized.split("/");

    let name =
        parts[parts.length - 1] || null;

    if (!name) {
        return null;
    }

    return name
        .replace(/\.(jsx?|tsx?)$/, "");
}


/*
 * ---------------------------------------------------------
 * NORMALIZE PATH
 * ---------------------------------------------------------
 */

function normalizePath(value) {
    return String(value || "")
        .replaceAll("\\", "/")
        .replace(/^\.\/+/, "")
        .replace(/^\/+/, "")
        .replace(/\/+$/, "");
}


/*
 * ---------------------------------------------------------
 * VARIABLE DEPENDENCIES
 * ---------------------------------------------------------
 */

function resolveVariableDependencies(
    file,
    filesByPath
) {
    const variables =
        file.variables || [];

    const result = [];

    for (const variable of variables) {
        if (!variable.name) {
            continue;
        }

        const dependencyNames =
            variable.sourceRoot
                ? [variable.sourceRoot]
                : extractVariableReferences(
                    variable.source
                );

        if (dependencyNames.length === 0) {
            continue;
        }

        const resolvedDependencies = [];

        for (const dependency of dependencyNames) {
            const chain =
                resolveDependencyChain(
                    dependency,
                    variables,
                    file,
                    filesByPath,
                    new Set()
                );

            resolvedDependencies.push(
                ...chain
            );
        }

        result.push({
            variable:
                variable.name,

            source:
                variable.source,

            sourceRoot:
                variable.sourceRoot || null,

            sourceProperty:
                variable.sourceProperty || null,

            dependsOn:
                resolvedDependencies,

            line:
                variable.line,

            endLine:
                variable.endLine
        });
    }

    return result;
}

function resolveDependencyChain(
    dependency,
    variables,
    file,
    filesByPath,
    visited
) {
    if (!dependency) {
        return [];
    }

    if (visited.has(dependency)) {
        return [];
    }

    visited.add(dependency);

    const localVariable =
        variables.find(
            (item) =>
                item.name === dependency
        );

    if (localVariable) {
        const result = [
            {
                name:
                    dependency,

                type:
                    "local-variable",

                filePath:
                    file.filePath
            }
        ];

        if (localVariable.sourceRoot) {
            const nested =
                resolveDependencyChain(
                    localVariable.sourceRoot,
                    variables,
                    file,
                    filesByPath,
                    new Set(visited)
                );

            result.push(...nested);
        }

        return result;
    }

    const importedFile =
        resolveImportedDependency(
            file,
            dependency,
            filesByPath
        );

    if (importedFile) {
        return [
            {
                name:
                    dependency,

                type:
                    "imported",

                filePath:
                    importedFile
            }
        ];
    }

    return [
        {
            name:
                dependency,

            type:
                "external-or-context",

            filePath:
                null
        }
    ];
}
/*
 * ---------------------------------------------------------
 * RESOLVE IMPORTED DEPENDENCY
 * ---------------------------------------------------------
 */



function resolveImportedDependency(file, variableName, filesByPath) {
    const imports = file.imports || [];

    for (const importItem of imports) {
        if (typeof importItem !== "object" || !importItem.specifier) {
            continue;
        }

        const bindings = importItem.bindings || [];
        const isBound = bindings.some(
            (b) => b.localName === variableName
        );

        if (!isBound) {
            continue;
        }

        const resolved = resolveSpecifierToFilePath(
            importItem.specifier,
            file.filePath,
            filesByPath
        );

        if (resolved) {
            return resolved;
        }
    }

    return null;
}

function resolveSpecifierToFilePath(specifier, fromFilePath, filesByPath) {
    // Bare package specifier (react, lucide-react, ...) — not a local file.
    if (!specifier.startsWith(".")) {
        return null;
    }

    const fromDir = fromFilePath.includes("/")
        ? fromFilePath.slice(0, fromFilePath.lastIndexOf("/"))
        : "";

    const joined = joinAndCollapsePath(fromDir, specifier);

    const candidates = [
        joined,
        `${joined}.js`,
        `${joined}.jsx`,
        `${joined}.ts`,
        `${joined}.tsx`,
        `${joined}/index.js`,
        `${joined}/index.jsx`,
        `${joined}/index.ts`,
        `${joined}/index.tsx`,
    ];

    for (const candidate of candidates) {
        const normalized = normalizePath(candidate);
        if (filesByPath.has(normalized)) {
            return normalized;
        }
    }

    return null;
}

function joinAndCollapsePath(fromDir, specifier) {
    const fromParts = fromDir ? fromDir.split("/").filter(Boolean) : [];
    const specParts = specifier.split("/").filter(Boolean);

    const parts = [...fromParts];

    for (const part of specParts) {
        if (part === ".") continue;
        if (part === "..") {
            parts.pop();
        } else {
            parts.push(part);
        }
    }

    return parts.join("/");
}

/*
 * ---------------------------------------------------------
 * VARIABLE REFERENCES
 * ---------------------------------------------------------
 */

function extractVariableReferences(expression) {
    if (!expression) {
        return [];
    }

    const references =
        new Set();

    const matches =
        expression.match(
            /\b[A-Za-z_$][A-Za-z0-9_$]*\b/g
        ) || [];

    const ignored =
        new Set([
            "true",
            "false",
            "null",
            "undefined",

            "Array",
            "Object",
            "JSON",
            "Math",
            "String",
            "Number",
            "Boolean",
            "Date",

            "filter",
            "map",
            "slice",
            "find",
            "findIndex",
            "some",
            "every",
            "reduce",
            "sort",
            "reverse",
            "includes",
            "join",
            "length",
            "toLowerCase",
            "toUpperCase",
            "trim",
            "from"
        ]);

    for (const name of matches) {
        if (ignored.has(name)) {
            continue;
        }

        const propertyPattern =
            new RegExp(
                `\\.\\s*${escapeRegExp(name)}\\b`
            );

        if (
            propertyPattern.test(
                expression
            )
        ) {
            continue;
        }

        const callbackPattern =
            new RegExp(
                `\\(\\s*${escapeRegExp(name)}(?:\\s*,[^)]*)?\\s*\\)\\s*=>`
            );

        if (
            callbackPattern.test(
                expression
            )
        ) {
            continue;
        }

        const singleCallbackPattern =
            new RegExp(
                `\\b${escapeRegExp(name)}\\b\\s*=>`
            );

        if (
            singleCallbackPattern.test(
                expression
            )
        ) {
            continue;
        }

        references.add(name);
    }

    return [
        ...references
    ];
}


function escapeRegExp(value) {
    return value.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&"
    );
}