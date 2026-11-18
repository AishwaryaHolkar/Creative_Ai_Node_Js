export function extractFileStructure(tree, source) {
  const result = {
    imports: [],
    exports: [],
    components: [],
    functions: [],
    jsxElements: [],
    arrays: [],
    maps: [],
    variables: [],
    componentPropertyUsages: [],
  };

  walkNode(tree.rootNode, (node) => {
    switch (node.type) {
      case "import_statement": {
        const value =
          extractImport(node, source);

        if (value) {
          result.imports.push(value);
        }

        break;
      }

      case "export_statement": {
        const value =
          extractExport(node, source);

        if (value) {
          result.exports.push(value);
        }

        break;
      }

      case "function_declaration": {
        const value = extractFunction(node, source);
        if (value) {
          result.functions.push(value);
        }

        const propUsage = extractComponentPropertyUsages(node, source);
        if (propUsage) {
          result.componentPropertyUsages.push(propUsage);
        }

        break;
      }

      case "arrow_function": {
        const value = extractArrowFunction(node, source);
        if (value) {
          result.functions.push(value);
        }

        const propUsage = extractComponentPropertyUsages(node, source);
        if (propUsage) {
          result.componentPropertyUsages.push(propUsage);
        }

        break;
      }

      case "jsx_element":
      case "jsx_self_closing_element": {
        const value =
          extractJsxElement(node, source);

        if (value) {
          result.jsxElements.push(value);
        }

        break;
      }

      case "variable_declarator": {
        const array =
          extractArray(node, source);

        if (array) {
          result.arrays.push(array);
        }

        const variable =
          extractVariable(node, source);

        if (variable) {
          result.variables.push(variable);
        }

        break;
      }

      case "call_expression": {
        const map =
          extractMapCall(node, source);

        if (map) {
          result.maps.push(map);
        }

        break;
      }
    }
  });

  result.components =
    result.functions.filter(
      (item) =>
        item.name &&
        /^[A-Z]/.test(item.name)
    );

  return result;
}


/*
 * ---------------------------------------------------------
 * WALK AST
 * ---------------------------------------------------------
 */

function walkNode(node, callback) {
  callback(node);

  for (const child of node.namedChildren) {
    walkNode(child, callback);
  }
}


/*
 * ---------------------------------------------------------
 * IMPORTS
 * ---------------------------------------------------------
 */

function extractImport(node, source) {
  const sourceNode = node.childForFieldName("source");
  if (!sourceNode) {
    return null;
  }

  const specifier = source
    .slice(sourceNode.startIndex, sourceNode.endIndex)
    .replace(/^["']|["']$/g, "");

  const bindings = [];
  const clause = node.namedChildren.find((c) => c.type === "import_clause");

  if (clause) {
    for (const child of clause.namedChildren) {
      if (child.type === "identifier") {
        // import products from "..."
        bindings.push({
          localName: source.slice(child.startIndex, child.endIndex),
          importedName: "default",
          kind: "default",
        });
      }

      if (child.type === "namespace_import") {
        const idNode = child.namedChildren[0];
        bindings.push({
          localName: source.slice(idNode.startIndex, idNode.endIndex),
          importedName: "*",
          kind: "namespace",
        });
      }

      if (child.type === "named_imports") {
        for (const spec of child.namedChildren) {
          if (spec.type !== "import_specifier") continue;

          const nameNode = spec.childForFieldName("name");
          const aliasNode = spec.childForFieldName("alias");
          if (!nameNode) continue;

          const importedName = source.slice(nameNode.startIndex, nameNode.endIndex);
          const localName = aliasNode
            ? source.slice(aliasNode.startIndex, aliasNode.endIndex)
            : importedName;

          bindings.push({ localName, importedName, kind: "named" });
        }
      }
    }
  }

  return {
    specifier,
    bindings,
    line: node.startPosition.row + 1,
  };
}


/*
 * ---------------------------------------------------------
 * EXPORTS
 * ---------------------------------------------------------
 */

function extractExport(node, source) {
  const declaration = node.namedChildren?.[0];
  if (!declaration) {
    return null;
  }

  let name = null;

  if (
    declaration.type === "variable_declaration" ||
    declaration.type === "lexical_declaration"
  ) {
    const declarator = declaration.namedChildren?.find(
      (c) => c.type === "variable_declarator"
    );
    const nameNode = declarator?.childForFieldName("name");
    if (nameNode) {
      name = source.slice(nameNode.startIndex, nameNode.endIndex);
    }
  } else if (
    declaration.type === "function_declaration" ||
    declaration.type === "class_declaration"
  ) {
    const nameNode = declaration.childForFieldName("name");
    if (nameNode) {
      name = source.slice(nameNode.startIndex, nameNode.endIndex);
    }
  }

  return {
    type: declaration.type,
    name,
    line: node.startPosition.row + 1,
    endLine: node.endPosition.row + 1,
  };
}


/*
 * ---------------------------------------------------------
 * FUNCTIONS
 * ---------------------------------------------------------
 */

function extractFunction(node, source) {
  const nameNode =
    node.childForFieldName("name");

  if (!nameNode) {
    return null;
  }

  return {
    type: "function",

    name:
      source.slice(
        nameNode.startIndex,
        nameNode.endIndex
      ),

    line:
      node.startPosition.row + 1,

    endLine:
      node.endPosition.row + 1,
  };
}


function extractArrowFunction(node, source) {
  const parent =
    node.parent;

  if (
    parent?.type !==
    "variable_declarator"
  ) {
    return null;
  }

  const nameNode =
    parent.childForFieldName("name");

  if (!nameNode) {
    return null;
  }

  return {
    type: "arrow_function",

    name:
      source.slice(
        nameNode.startIndex,
        nameNode.endIndex
      ),

    line:
      node.startPosition.row + 1,

    endLine:
      node.endPosition.row + 1,
  };
}


function extractComponentPropertyUsages(node, source) {
  let nameNode = null;

  if (node.type === "function_declaration") {
    nameNode = node.childForFieldName("name");
  } else if (node.type === "arrow_function") {
    const parent = node.parent;
    if (parent?.type === "variable_declarator") {
      nameNode = parent.childForFieldName("name");
    }
  }

  if (!nameNode) {
    return null;
  }

  const name = source.slice(nameNode.startIndex, nameNode.endIndex);

  /*
   * Same component heuristic as result.components filter.
   */
  if (!/^[A-Z]/.test(name)) {
    return null;
  }

  const parametersNode = node.childForFieldName("parameters");
  if (!parametersNode) {
    return null;
  }

  const firstParam = parametersNode.namedChildren?.[0];
  if (!firstParam) {
    return null;
  }

  /*
   * localName -> propName
   *
   * function CatalogProduct({ product }) { ... }
   *   product -> product
   *
   * function CatalogProduct({ product: p }) { ... }
   *   p -> product
   *
   * function CatalogProduct(props) { ... }
   *   props -> null   (whole props object, can't attribute
   *                     past one member-access hop here)
   */
  const trackedNames = new Map();

  if (firstParam.type === "identifier") {
    const localName = source.slice(
      firstParam.startIndex,
      firstParam.endIndex
    );
    trackedNames.set(localName, null);
  }

  if (firstParam.type === "object_pattern") {
    for (const child of firstParam.namedChildren) {
      if (child.type === "shorthand_property_identifier_pattern") {
        const localName = source.slice(child.startIndex, child.endIndex);
        trackedNames.set(localName, localName);
      }

      if (child.type === "pair_pattern") {
        const keyNode = child.childForFieldName("key");
        const valueNode = child.childForFieldName("value");

        if (keyNode && valueNode && valueNode.type === "identifier") {
          const propName = source.slice(keyNode.startIndex, keyNode.endIndex);
          const localName = source.slice(
            valueNode.startIndex,
            valueNode.endIndex
          );
          trackedNames.set(localName, propName);
        }
      }
      /*
       * Nested destructuring, rest_pattern, defaults:
       * intentionally not handled. Flag and move on if seen —
       * not chasing multi-level patterns here.
       */
    }
  }

  if (trackedNames.size === 0) {
    return null;
  }

  const bodyNode = node.childForFieldName("body");
  if (!bodyNode) {
    return null;
  }

  const usages = [];

  walkNode(bodyNode, (child) => {
    if (child.type !== "member_expression") {
      return;
    }

    // Skip nested/partial chains.
    // For product.image.url:
    // - product.image     -> skip
    // - product.image.url -> process
    const parent = child.parent;

    if (parent && parent.type === "member_expression") {
      return;
    }

    const pathInfo = extractMemberExpressionPath(child, source);

    if (!pathInfo || pathInfo.root == null) {
      return;
    }

    const objectName = pathInfo.root;

    if (!trackedNames.has(objectName)) {
      return;
    }

    usages.push({
      onParam: objectName,
      propName: trackedNames.get(objectName),
      property: pathInfo.property,
    });
  });

  if (usages.length === 0) {
    return null;
  }

  return {
    component: name,
    usages,
    line: node.startPosition.row + 1,
    endLine: node.endPosition.row + 1,
  };
}

/*
 * ---------------------------------------------------------
 * VARIABLES
 * ---------------------------------------------------------
 *
 * Examples:
 *
 * const featured = state.products
 *
 * const items = products
 *
 * const data = state.products.filter(...)
 *
 * ---------------------------------------------------------
 */

function extractVariable(node, source) {
  const nameNode =
    node.childForFieldName("name");

  const valueNode =
    node.childForFieldName("value");

  if (
    !nameNode ||
    !valueNode
  ) {
    return null;
  }

  /*
   * Arrays are handled separately.
   */
  if (
    valueNode.type === "array"
  ) {
    return null;
  }

  /*
   * Direct functions are handled separately.
   *
   * IMPORTANT:
   * Do NOT reject call expressions such as:
   * const visibleProducts = useMemo(...)
   */
  if (
    valueNode.type === "arrow_function" ||
    valueNode.type === "function"
  ) {
    return null;
  }

  const name =
    source.slice(
      nameNode.startIndex,
      nameNode.endIndex
    );

  const sourceInfo =
    extractVariableSource(
      valueNode,
      source
    );

  if (!sourceInfo) {
    return null;
  }

  return {
    name,

    source:
      sourceInfo.source,

    sourceRoot:
      sourceInfo.sourceRoot,

    sourceProperty:
      sourceInfo.sourceProperty,

    line:
      node.startPosition.row + 1,

    endLine:
      node.endPosition.row + 1,
  };
}


/*
 * ---------------------------------------------------------
 * VARIABLE SOURCE
 * ---------------------------------------------------------
 */

function extractVariableSource(node, source) {

  /*
   * ---------------------------------------------
   * Direct identifier
   *
   * const featured = products
   * ---------------------------------------------
   */
  if (
    node.type === "identifier"
  ) {
    const value =
      source.slice(
        node.startIndex,
        node.endIndex
      );

    return {
      source: value,
      sourceRoot: value,
      sourceProperty: null,
    };
  }


  /*
   * ---------------------------------------------
   * Member expression
   *
   * state.products
   * props.products
   * products.filter(...)
   *
   * Also handles chained expressions:
   *
   * state.cart.map(...).filter(...)
   * products.filter(...).map(...)
   * ---------------------------------------------
   */
  if (
    node.type === "member_expression"
  ) {
    const objectNode =
      node.childForFieldName("object");

    const propertyNode =
      node.childForFieldName("property");

    if (
      !objectNode ||
      !propertyNode
    ) {
      return null;
    }

    const sourceProperty =
      source.slice(
        propertyNode.startIndex,
        propertyNode.endIndex
      );


    /*
     * -----------------------------------------
     * Base case
     *
     * products.filter
     *      ^^^^^^^
     *
     * object = products
     * -----------------------------------------
     */
    if (
      objectNode.type === "identifier"
    ) {
      const sourceRoot =
        source.slice(
          objectNode.startIndex,
          objectNode.endIndex
        );

      return {
        source:
          `${sourceRoot}.${sourceProperty}`,

        sourceRoot,

        sourceProperty,
      };
    }


    /*
     * -----------------------------------------
     * Recursive case
     *
     * state.cart.map(...).filter
     *
     * objectNode =
     *
     * state.cart.map(...)
     *
     * Resolve that first.
     * -----------------------------------------
     */
    const nested =
      extractVariableSource(
        objectNode,
        source
      );

    if (
      nested?.sourceRoot
    ) {
      return {
        source:
          `${nested.source}.${sourceProperty}`,

        sourceRoot:
          nested.sourceRoot,

        sourceProperty,
      };
    }


    /*
     * -----------------------------------------
     * Fallback
     *
     * Preserve old behavior if we cannot
     * resolve the nested expression.
     * -----------------------------------------
     */
    const sourceRoot =
      source.slice(
        objectNode.startIndex,
        objectNode.endIndex
      );

    return {
      source:
        `${sourceRoot}.${sourceProperty}`,

      sourceRoot,

      sourceProperty,
    };
  }


  /*
   * ---------------------------------------------
   * Method call
   *
   * products.filter(...)
   * products.map(...)
   * products.slice(...)
   * ---------------------------------------------
   */
  if (
    node.type === "call_expression"
  ) {
    const functionNode =
      node.childForFieldName(
        "function"
      );


    /*
     * -----------------------------------------
     * products.filter(...)
     *
     * functionNode =
     * member_expression
     * -----------------------------------------
     */
    if (
      functionNode?.type ===
      "member_expression"
    ) {
      return extractVariableSource(
        functionNode,
        source
      );
    }


    /*
     * -----------------------------------------
     * useMemo(...)
     * useCallback(...)
     *
     * const visibleProducts = useMemo(...)
     * -----------------------------------------
     */
    if (
      functionNode?.type ===
      "identifier"
    ) {
      const functionName =
        source.slice(
          functionNode.startIndex,
          functionNode.endIndex
        );

      if (
        functionName === "useMemo" ||
        functionName === "useCallback"
      ) {
        return extractHookArraySource(
          node,
          source
        );
      }
    }
  }


  return null;
}


/*
 * ---------------------------------------------------------
 * JSX
 * ---------------------------------------------------------
 */

function extractJsxElement(node, source) {

  const opening =
    node.type === "jsx_self_closing_element"
      ? node
      : node.childForFieldName("open");

  if (!opening) {
    return null;
  }

  const tagName = extractJsxTagName(opening, source);
  if (!tagName) {
    return null;
  }

  const attributes = extractImportantAttributes(opening, source);
  const attributeDetails = extractImportantAttributeDetails(opening, source);
  const expressions = extractJsxExpressions(node, source);
  const hasExpression = containsJsxExpression(node);
  const isCustomComponent = /^[A-Z]/.test(tagName);

  const isInteractive = new Set([
    "a", "button", "input", "select", "textarea", "form", "label", "option",
  ]).has(tagName.toLowerCase());

  if (!isCustomComponent && !isInteractive && !hasExpression && attributes.length === 0) {
    return null;
  }

  const props = isCustomComponent
    ? extractComponentProps(opening, source)
    : [];

  return {
    tagName,
    line: node.startPosition.row + 1,
    endLine: node.endPosition.row + 1,
    ...(attributes.length ? { attributes } : {}),
    ...(hasExpression ? { hasExpression: true } : {}),
    ...(props.length ? { props } : {}),
    ...(attributeDetails.length ? { attributeDetails } : {}),
    ...(expressions.length ? { expressions } : {}),
  };
}

function extractComponentProps(node, source) {
  const props = [];

  for (const child of node.namedChildren || []) {
    if (child.type !== "jsx_attribute") {
      continue;
    }

    // PRIMARY: field-based lookup (reliable jab grammar ise support kare)
    let nameNode = child.childForFieldName("name");
    let valueNode = child.childForFieldName("value");

    // FALLBACK: agar field-lookup fail ho, tab hi positional-fallback karo,
    // lekin STRICT type-check ke saath — sirf valid name-node-types accept karo
    if (!nameNode) {
      nameNode = child.namedChildren?.find(
        (c) => c.type === "property_identifier" || c.type === "jsx_attribute_name"
      ) || child.namedChildren?.[0] || null;
    }

    if (!nameNode) {
      continue;
    }

    const name = source.slice(nameNode.startIndex, nameNode.endIndex);

    if (name.startsWith("x-") || name === "data-testid") {
      continue;
    }

    let value = null;
    let valueType = "boolean";

    if (!valueNode) {
      // Sirf tab positional-fallback karo, aur explicitly
      // nameNode-jaisa node reject karo (same start/end wala duplicate).
      valueNode = child.namedChildren?.find(
        (c) =>
          c !== nameNode &&
          !(c.startIndex === nameNode.startIndex && c.endIndex === nameNode.endIndex)
      ) || null;
    }

    if (valueNode) {
      if (valueNode.type === "string") {
        value = source
          .slice(valueNode.startIndex, valueNode.endIndex)
          .replace(/^["']|["']$/g, "");
        valueType = "string";
      } else if (
        valueNode.type === "jsx_expression" ||
        valueNode.type === "jsx_expression_container"
      ) {
        const inner = valueNode.namedChildren?.[0];
        if (inner) {
          value = source.slice(inner.startIndex, inner.endIndex);
          valueType = inner.type === "identifier" ? "identifier" : "expression";
        }
      } else {
        value = source.slice(valueNode.startIndex, valueNode.endIndex);
        valueType = "expression";
      }
    }

    props.push({ name, value, valueType });
  }

  return props;
}

function extractImportantAttributeDetails(node, source) {
  const important = new Set([
    "src",
    "href",
    "to",
    "alt",
    "value",
    "name",
    "id",
    "type",
    "onClick",
    "onChange",
    "action",
  ]);

  return (node.namedChildren || [])
    .filter(child => child.type === "jsx_attribute")
    .map(attribute => {
      const nameNode = attribute.childForFieldName("name");

      if (!nameNode) {
        return null;
      }

      const name = source.slice(
        nameNode.startIndex,
        nameNode.endIndex
      );

      if (!important.has(name)) {
        return null;
      }

      // Ignore instrumentation attributes if CodeIndex
      // happens to run after instrumentation.
      if (name.startsWith("x-") || name === "data-testid") {
        return null;
      }

      const valueNode = attribute.childForFieldName("value");

      if (!valueNode) {
        return {
          name,
          value: null,
          valueType: "boolean",
        };
      }

      if (valueNode.type === "string") {
        return {
          name,
          value: source.slice(
            valueNode.startIndex + 1,
            valueNode.endIndex - 1
          ),
          valueType: "string",
        };
      }

      if (valueNode.type === "jsx_expression") {
        const expression = valueNode.namedChildren?.[0];

        if (!expression) {
          return {
            name,
            value: null,
            valueType: "expression",
          };
        }

        return {
          name,
          value: source.slice(
            expression.startIndex,
            expression.endIndex
          ),
          valueType:
            expression.type === "identifier"
              ? "identifier"
              : "expression",
        };
      }

      return {
        name,
        value: source.slice(
          valueNode.startIndex,
          valueNode.endIndex
        ),
        valueType: "expression",
      };
    })
    .filter(Boolean);
}

function extractJsxExpressions(node, source) {
  const expressions = [];

  walkNode(node, (child) => {
    if (child.type !== "jsx_expression") {
      return;
    }

    const expression = child.namedChildren?.[0];

    if (!expression) {
      return;
    }

    // Only process the outer/full expression.
    // Nested MemberExpressions are handled by this one traversal.
    if (expression.type === "member_expression") {
      const value = extractMemberExpressionPath(expression, source);

      if (value) {
        expressions.push(value);
      }

      return;
    }

    if (expression.type === "identifier") {

      const name = source.slice(
        expression.startIndex,
        expression.endIndex
      );

      if (name.startsWith("__x_") || name.startsWith("x-")) {
        return;
      }

      expressions.push({
        source: source.slice(
          expression.startIndex,
          expression.endIndex
        ),
        root: source.slice(
          expression.startIndex,
          expression.endIndex
        ),
        property: null,
      });
    }
  });

  return expressions;
}


function extractMemberExpressionPath(node, source) {
  if (!node || node.type !== "member_expression") {
    return null;
  }

  const parts = [];

  let current = node;

  while (current) {
    if (current.type !== "member_expression") {
      break;
    }

    const property = current.childForFieldName("property");

    if (property) {
      parts.unshift(
        source.slice(property.startIndex, property.endIndex)
      );
    }

    current = current.childForFieldName("object");
  }

  if (!current) {
    return null;
  }

  const root = source.slice(
    current.startIndex,
    current.endIndex
  );

  if (!root) {
    return null;
  }

  return {
    source: source.slice(node.startIndex, node.endIndex),
    root,
    property: parts.length ? parts.join(".") : null,
  };
}

function extractHookArraySource(
  callNode,
  source
) {
  const argumentsNode =
    callNode.childForFieldName(
      "arguments"
    );

  if (!argumentsNode) {
    return null;
  }

  /*
   * First argument of useMemo/useCallback
   * should be the callback.
   */
  const callback =
    argumentsNode.namedChildren?.[0];

  if (
    !callback ||
    (
      callback.type !== "arrow_function" &&
      callback.type !== "function"
    )
  ) {
    return null;
  }


  /*
   * -----------------------------------------
   * Search callback for array-producing
   * variable declarations.
   *
   * Example:
   *
   * const filtered =
   *   products.filter(...)
   *
   * We want:
   *
   * sourceRoot = products
   * -----------------------------------------
   */

  let result = null;

  walkNode(
    callback,
    (child) => {

      if (result) {
        return;
      }

      if (
        child.type !==
        "variable_declarator"
      ) {
        return;
      }

      const valueNode =
        child.childForFieldName(
          "value"
        );

      if (!valueNode) {
        return;
      }

      /*
       * filtered = products.filter(...)
       */
      const sourceInfo =
        extractVariableSource(
          valueNode,
          source
        );

      if (
        sourceInfo?.sourceRoot
      ) {
        result = sourceInfo;
      }
    }
  );


  /*
   * If callback contains:
   *
   * const filtered = products.filter(...)
   *
   * return products directly,
   *
   * this gives us:
   *
   * {
   *   source: "products.filter(...)",
   *   sourceRoot: "products"
   * }
   */

  if (result) {
    return result;
  }


  /*
   * -----------------------------------------
   * Fallback:
   *
   * return products
   * -----------------------------------------
   */

  let returnResult = null;

  walkNode(
    callback,
    (child) => {

      if (returnResult) {
        return;
      }

      if (
        child.type !==
        "return_statement"
      ) {
        return;
      }

      const returnNode =
        child.namedChildren?.[0];

      if (!returnNode) {
        return;
      }

      const sourceInfo =
        extractVariableSource(
          returnNode,
          source
        );

      if (
        sourceInfo?.sourceRoot
      ) {
        returnResult =
          sourceInfo;
      }
    }
  );

  return returnResult;
}


function extractJsxTagName(node, source) {
  const nameNode =
    node.childForFieldName("name");

  if (!nameNode) {
    return null;
  }

  return source.slice(
    nameNode.startIndex,
    nameNode.endIndex
  );
}


/*
 * ---------------------------------------------------------
 * JSX EXPRESSIONS
 * ---------------------------------------------------------
 */

function containsJsxExpression(node) {
  let found = false;

  walkNode(
    node,
    (child) => {
      if (
        child.type ===
        "jsx_expression" ||
        child.type ===
        "jsx_expression_container"
      ) {
        found = true;
      }
    }
  );

  return found;
}


/*
 * ---------------------------------------------------------
 * JSX ATTRIBUTES
 * ---------------------------------------------------------
 */

function extractImportantAttributes(node, source) {
  const important = new Set([
    "src", "href", "to", "alt", "value", "name", "id", "type",
    "onClick", "onChange", "action",
  ]);

  return node.namedChildren
    .filter((child) => {
      if (child.type !== "jsx_attribute") {
        return false;
      }
      const nameNode = child.childForFieldName("name");
      if (!nameNode) {
        return false;
      }
      const name = source.slice(nameNode.startIndex, nameNode.endIndex);
      return important.has(name);
    })
    .map((child) => {
      const nameNode = child.childForFieldName("name");
      return source.slice(nameNode.startIndex, nameNode.endIndex);
    });
}


/*
 * ---------------------------------------------------------
 * ARRAY VARIABLES
 * ---------------------------------------------------------
 */

function extractArray(node, source) {
  const valueNode =
    node.childForFieldName("value");

  if (
    !valueNode ||
    valueNode.type !== "array"
  ) {
    return null;
  }

  const nameNode =
    node.childForFieldName("name");

  if (!nameNode) {
    return null;
  }

  const {
    keyField,
    items
  } =
    extractArrayElements(
      valueNode,
      source
    );

  return {
    name:
      source.slice(
        nameNode.startIndex,
        nameNode.endIndex
      ),

    elementKeyField:
      keyField,

    elements:
      items,

    line:
      node.startPosition.row + 1,

    endLine:
      node.endPosition.row + 1,
  };
}


/*
 * ---------------------------------------------------------
 * ARRAY ELEMENTS
 * ---------------------------------------------------------
 */

function extractArrayElements(
  arrayNode,
  source
) {
  const KEY_CANDIDATES = [
    "id",
    "key",
    "slug"
  ];

  const objectElements =
    arrayNode.namedChildren.filter(
      (node) =>
        node.type === "object"
    );

  /*
   * -------------------------------------------------------
   * 1. Find key field FIRST
   * -------------------------------------------------------
   */

  let keyField = null;

  for (
    const el of objectElements
  ) {
    for (
      const prop of el.namedChildren
    ) {
      if (
        prop.type !== "pair"
      ) {
        continue;
      }

      const keyNode =
        prop.childForFieldName(
          "key"
        );

      if (!keyNode) {
        continue;
      }

      const propName =
        source
          .slice(
            keyNode.startIndex,
            keyNode.endIndex
          )
          .replace(
            /^["']|["']$/g,
            ""
          );

      if (
        KEY_CANDIDATES.includes(
          propName
        )
      ) {
        keyField =
          propName;

        break;
      }
    }

    if (keyField) {
      break;
    }
  }

  /*
   * -------------------------------------------------------
   * 2. Extract every element
   * -------------------------------------------------------
   */

  const items = [];

  for (
    const el of objectElements
  ) {
    const properties = [];
    const propValues = {};

    for (
      const prop of el.namedChildren
    ) {
      if (
        prop.type !== "pair"
      ) {
        continue;
      }

      const keyNode =
        prop.childForFieldName(
          "key"
        );

      const valNode =
        prop.childForFieldName(
          "value"
        );

      if (!keyNode) {
        continue;
      }

      const propName =
        source
          .slice(
            keyNode.startIndex,
            keyNode.endIndex
          )
          .replace(
            /^["']|["']$/g,
            ""
          );

      properties.push(
        propName
      );

      if (valNode) {
        propValues[propName] =
          source
            .slice(
              valNode.startIndex,
              valNode.endIndex
            )
            .replace(
              /^["']|["']$/g,
              ""
            );
      }
    }

    items.push({
      key:
        keyField
          ? propValues[keyField] ?? null
          : null,

      properties
    });
  }

  return {
    keyField:
      keyField || null,

    items
  };
}


/*
 * ---------------------------------------------------------
 * ARRAY .MAP()
 * ---------------------------------------------------------
 */

function extractMapCall(node, source) {
  const functionNode =
    node.childForFieldName("function");

  if (
    !functionNode ||
    functionNode.type !==
    "member_expression"
  ) {
    return null;
  }

  const propertyNode =
    functionNode.childForFieldName(
      "property"
    );

  if (!propertyNode) {
    return null;
  }

  const propertyName =
    source.slice(
      propertyNode.startIndex,
      propertyNode.endIndex
    );

  if (
    propertyName !== "map"
  ) {
    return null;
  }

  const objectNode =
    functionNode.childForFieldName(
      "object"
    );

  const argumentsNode =
    node.childForFieldName(
      "arguments"
    );

  const callback =
    argumentsNode?.namedChildren?.[0];

  if (
    !objectNode ||
    !callback
  ) {
    return null;
  }

  const arrayVar =
    source.slice(
      objectNode.startIndex,
      objectNode.endIndex
    );

  const callbackInfo =
    extractMapCallback(
      callback,
      source
    );

  const usedProperties =
    extractCallbackProperties(
      callback,
      callbackInfo.itemParam,
      source
    );

  return {
    arrayVar,

    itemParam:
      callbackInfo.itemParam,

    indexParam:
      callbackInfo.indexParam,

    usedProperties,

    line:
      node.startPosition.row + 1,

    endLine:
      node.endPosition.row + 1,
  };
}


/*
 * ---------------------------------------------------------
 * MAP CALLBACK PROPERTIES
 * ---------------------------------------------------------
 */

function extractCallbackProperties(
  node,
  itemParam,
  source
) {
  if (!itemParam) {
    return [];
  }

  const properties = new Set();

  walkNode(node, (child) => {
    if (child.type !== "member_expression") {
      return;
    }

    // Skip nested/partial member chains.
    // Example:
    // route.image.url
    // route.image      -> skip
    // route.image.url  -> process
    const parent = child.parent;

    if (
      parent &&
      parent.type === "member_expression"
    ) {
      return;
    }

    const pathInfo =
      extractMemberExpressionPath(
        child,
        source
      );

    if (
      !pathInfo ||
      pathInfo.root == null
    ) {
      return;
    }

    if (
      pathInfo.root !== itemParam
    ) {
      return;
    }

    if (pathInfo.property) {
      properties.add(
        pathInfo.property
      );
    }
  });

  return [
    ...properties
  ];
}


/*
 * ---------------------------------------------------------
 * MAP CALLBACK
 * ---------------------------------------------------------
 */

function extractMapCallback(
  node,
  source
) {
  if (
    node.type !==
    "arrow_function" &&
    node.type !==
    "function"
  ) {
    return {
      itemParam: null,
      indexParam: null,
    };
  }

  const parameters =
    node.childForFieldName(
      "parameters"
    );

  if (!parameters) {
    return {
      itemParam: null,
      indexParam: null,
    };
  }

  const params =
    parameters.namedChildren || [];

  return {
    itemParam:
      params[0]
        ? source.slice(
          params[0].startIndex,
          params[0].endIndex
        )
        : null,

    indexParam:
      params[1]
        ? source.slice(
          params[1].startIndex,
          params[1].endIndex
        )
        : null,
  };
}