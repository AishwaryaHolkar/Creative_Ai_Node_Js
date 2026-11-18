import fs from "fs";
import path from "path";

import * as parser from "@babel/parser";
import traverse from "@babel/traverse";
import generate from "@babel/generator";
import * as t from "@babel/types";

/*
 * ---------------------------------------------------------
 * INSTRUMENT REACT PROJECT
 * ---------------------------------------------------------
 */

async function instrumentReactProject(projectPath) {
  if (!projectPath) {
    throw new Error("projectPath is required");
  }
  const projectRoot = path.resolve(projectPath);
  const srcPath = path.join(projectPath, "src");

  if (!fs.existsSync(srcPath)) {
    throw new Error(`src directory not found: ${srcPath}`);
  }

  const supportedExtensions = new Set([
    ".js",
    ".jsx",
    ".ts",
    ".tsx",
  ]);

  const excludedFiles = new Set([
    "main.jsx",
    "App.jsx",
  ]);

  const files = [];


  /*
   * -------------------------------------------------------
   * COLLECT SOURCE FILES
   * -------------------------------------------------------
   */

  function collectFiles(directory) {
    const entries = fs.readdirSync(directory, {
      withFileTypes: true,
    });

    for (const entry of entries) {
      const fullPath =
        path.join(
          directory,
          entry.name
        );

      if (entry.isDirectory()) {
        if (
          entry.name === "node_modules" ||
          entry.name === ".git" ||
          entry.name === "dist"
        ) {
          continue;
        }

        collectFiles(fullPath);
        continue;
      }

      const ext =
        path.extname(
          entry.name
        ).toLowerCase();

      if (
        supportedExtensions.has(ext)
      ) {
        files.push(fullPath);
      }
    }
  }

  collectFiles(srcPath);


  let processedFiles = 0;
  let changedFiles = 0;
  let instrumentedElements = 0;
  let skippedFiles = 0;

  const componentItemPropRegistry = new Map();
  /*
   * -------------------------------------------------------
   * PROCESS EACH FILE
   * -------------------------------------------------------
   */

  for (const filePath of files) {

    const relativeFilePath = path.relative(srcPath, filePath).replace(/\\/g, "/");

    if (excludedFiles.has(relativeFilePath)) {
      skippedFiles++;
      console.log(`[instrument] Skipped bootstrap file: ${relativeFilePath}`);
      continue;
    }

    // NEW — project-root-relative, matches Code Index / x-source-file-abs convention
    const projectRelativeFilePath =
      path
        .relative(projectPath, filePath)
        .replace(/\\/g, "/");


    const source =
      fs.readFileSync(
        filePath,
        "utf8"
      );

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
      skippedFiles++;

      console.warn(
        `[instrument] Skipping ${filePath}`
      );

      console.warn(
        `[instrument] Parse error: ${error.message}`
      );

      continue;
    }


    let fileChanged = false;

    const fileName =
      path.basename(
        filePath,
        path.extname(filePath)
      );


    /*
     * -------------------------------------------------------
     * TRACK EDITOR IDS
     * -------------------------------------------------------
     */

    const usedIds =
      new Set();


    /*
     * -------------------------------------------------------
     * PASS 1
     *
     * BUILD COMPONENT -> ARRAY ITEM PROP REGISTRY
     *
     * Example:
     *
     * <ProductLink product={featured[0]} />
     *
     * becomes:
     *
     * ProductLink -> "product"
     *
     * IMPORTANT:
     * This pass ONLY builds the registry.
     * It does NOT add/change any JSX attributes.
     * -------------------------------------------------------
     */

    traverse(
      ast,
      {
        JSXOpeningElement(nodePath) {

          const node =
            nodePath.node;


          /*
           * Ignore nodes without source location.
           */

          if (!node.loc) {
            return;
          }


          /*
           * Current JSX tag/component name.
           *
           * Example:
           *
           * <ProductLink />
           *        ↓
           * "ProductLink"
           *
           * <div />
           *        ↓
           * "div"
           */

          const componentName =
            getJSXComponentName(
              node.name
            );


          /*
           * Detect whether this JSX element
           * is using an array item.
           *
           * Example:
           *
           * <ProductLink
           *   product={featured[0]}
           * />
           *
           * dynamicInfo.itemPropName
           * should be "product".
           */

          const dynamicInfo =
            detectDynamicContext(
              nodePath
            );


          /*
           * We only register components when:
           *
           * 1. The element is dynamically connected
           *    to an array.
           *
           * 2. We know which prop carries the
           *    array item.
           */

          if (
            dynamicInfo.dynamic &&
            dynamicInfo.arrayVar
          ) {

            const componentProp =
              dynamicInfo.itemPropName;


            /*
             * No prop name = nothing safe
             * to register.
             */

            if (!componentProp) {
              return;
            }


            /*
             * Check whether this component
             * has already been registered.
             */

            const existing =
              componentItemPropRegistry.get(
                componentName
              );


            /*
             * First occurrence.
             *
             * Example:
             *
             * ProductLink -> product
             */

            if (
              existing === undefined
            ) {

              componentItemPropRegistry.set(
                componentName,
                componentProp
              );

              return;
            }


            /*
             * Same prop again = safe.
             *
             * Example:
             *
             * ProductLink -> product
             * ProductLink -> product
             *
             * Keep:
             *
             * ProductLink -> product
             */

            if (
              existing === componentProp
            ) {
              return;
            }


            /*
             * Same component used with
             * different prop names.
             *
             * Example:
             *
             * <ProductLink product={featured[0]} />
             * <ProductLink item={featured[1]} />
             *
             * We MUST NOT guess.
             *
             * Mark it ambiguous.
             */

            componentItemPropRegistry.set(
              componentName,
              null
            );
          }
        },
      }
    );

    /*
     * -------------------------------------------------------
     * PASS 2
     *
     * JSX SOURCE / ARRAY INSTRUMENTATION
     * -------------------------------------------------------
     */

    traverse(
      ast,
      {
        JSXOpeningElement(nodePath) {
          const node =
            nodePath.node;

          if (!node.loc) {
            return;
          }

          const componentName =
            getJSXComponentName(
              node.name
            );

          const line =
            node.loc.start.line;

          const column =
            node.loc.start.column;

          /*
           * ---------------------------------------------------
           * DYNAMIC CONTEXT
           * ---------------------------------------------------
           */

          const dynamicInfo =
            detectDynamicContext(
              nodePath
            );

          const arrayPathIndexExpressions =
            getArrayPathIndexExpressions(
              nodePath
            );

          // if (
          //   dynamicInfo.dynamic &&
          //   dynamicInfo.arrayVar
          // ) {
          //   const componentProp =
          //     dynamicInfo.itemPropName;

          //   if (componentProp) {
          //     const existing =
          //       componentItemPropRegistry.get(
          //         componentName
          //       );

          //     if (
          //       existing === undefined
          //     ) {
          //       componentItemPropRegistry.set(
          //         componentName,
          //         componentProp
          //       );
          //     } else if (
          //       existing !== componentProp
          //     ) {
          //       componentItemPropRegistry.set(
          //         componentName,
          //         null
          //       );
          //     }
          //   }
          // }

          /*
           * ---------------------------------------------------
           * EDITOR ID
           * ---------------------------------------------------
           */

          const baseId =
            createEditorId(
              fileName,
              line,
              column
            );

          const editorId =
            ensureUniqueId(
              baseId,
              usedIds
            );

          /*
           * ---------------------------------------------------
           * BASIC SOURCE METADATA
           * ---------------------------------------------------
           */

          addOrUpdateAttribute(
            node,
            "x-file-name",
            fileName
          );

          addOrUpdateAttribute(
            node,
            "x-file-path",
            projectRelativeFilePath
          );

          addOrUpdateAttribute(
            node,
            "x-line-number",
            String(line)
          );

          addOrUpdateAttribute(
            node,
            "x-column",
            String(column)
          );

          addOrUpdateAttribute(
            node,
            "x-component",
            componentName
          );

          addOrUpdateAttribute(
            node,
            "x-id",
            editorId
          );

          addOrUpdateAttribute(
            node,
            "data-testid",
            editorId
          );

          addOrUpdateAttribute(
            node,
            "x-dynamic",
            String(
              dynamicInfo.dynamic
            )
          );

          const sourceEditable =
            !isDecorativeElement(nodePath);

          addOrUpdateAttribute(
            node,
            "x-source-editable",
            String(sourceEditable)
          );

          /*
           * ---------------------------------------------------
           * DYNAMIC ARRAY METADATA
           * ---------------------------------------------------
           */

          if (
            dynamicInfo.dynamic &&
            dynamicInfo.arrayVar
          ) {

            /*
             * x-array-var
             */

            addOrUpdateAttribute(
              node,
              "x-array-var",
              dynamicInfo.arrayVar
            );

            /*
             * x-source-var
             */

            addOrUpdateAttribute(
              node,
              "x-source-var",
              dynamicInfo.arrayVar
            );

            /*
             * .map() item parameter
             */

            if (
              dynamicInfo.itemParam
            ) {
              addOrUpdateAttribute(
                node,
                "x-array-item-param",
                dynamicInfo.itemParam
              );
            }

            /*
             * Array index
             */

            if (
              dynamicInfo.indexExpression
            ) {

              addOrUpdateAttributeExpressionNode(
                node,
                "x-array-item-index",
                dynamicInfo.indexExpression
              );

            } else if (
              dynamicInfo.arrayIndex !== null &&
              dynamicInfo.arrayIndex !== undefined
            ) {

              addOrUpdateAttribute(
                node,
                "x-array-item-index",
                String(
                  dynamicInfo.arrayIndex
                )
              );
            }

            /*
 * -------------------------------------------------
 * GENERIC ARRAY PATH INDICES
 * -------------------------------------------------
 */

            if (
              dynamicInfo.arrayPathIndexExpressions &&
              dynamicInfo.arrayPathIndexExpressions.length > 0
            ) {

              const pathExpression =
                buildArrayPathIndicesExpression(
                  dynamicInfo.arrayPathIndexExpressions
                );

              addOrUpdateExpressionAttribute(
                node,
                "x-array-path-indices",
                pathExpression
              );
            }

            /*
             * -------------------------------------------------
             * RUNTIME ARRAY ITEM KEY
             * -------------------------------------------------
             */

            const itemExpression =
              dynamicInfo.itemExpression;

            const fallbackExpression =
              dynamicInfo.indexExpression ||
              (
                dynamicInfo.arrayIndex !== null &&
                  dynamicInfo.arrayIndex !== undefined
                  ? t.numericLiteral(
                    dynamicInfo.arrayIndex
                  )
                  : t.numericLiteral(0)
              );

            if (
              itemExpression
            ) {

              const keyExpression =
                buildArrayItemKeyExpression(
                  itemExpression,
                  fallbackExpression
                );

              addOrUpdateExpressionAttribute(
                node,
                "x-array-item-key",
                keyExpression
              );
            }

            /*
             * -------------------------------------------------
             * ARRAY SOURCE RESOLUTION
             * -------------------------------------------------
             */

            const sourceInfo =
              resolveArraySource(
                nodePath,
                dynamicInfo.arrayVar,
                filePath,
                projectPath
              );

            /*
             * x-array-root
             */

            if (
              sourceInfo.arrayRoot
            ) {
              addOrUpdateAttribute(
                node,
                "x-array-root",
                sourceInfo.arrayRoot
              );
            }

            /*
             * x-source-type
             */

            addOrUpdateAttribute(
              node,
              "x-source-type",
              sourceInfo.sourceType
            );

            if (dynamicInfo.nestedProperty) {
              addOrUpdateAttribute(
                node,
                "x-nested-property",
                dynamicInfo.nestedProperty
              );
            }

            /*
             * x-source-file-abs
             */

            if (
              sourceInfo.sourceFileAbs
            ) {
              addOrUpdateAttribute(
                node,
                "x-source-file-abs",
                sourceInfo.sourceFileAbs
              );
            }

            /*
             * x-array-line
             */

            if (
              sourceInfo.arrayLine !== null &&
              sourceInfo.arrayLine !== undefined
            ) {
              addOrUpdateAttribute(
                node,
                "x-array-line",
                String(
                  sourceInfo.arrayLine
                )
              );
            }
          }


          /*
           * ---------------------------------------------------
           * ARRAY PROPERTY
           *
           * IMPORTANT:
           * THIS IS OUTSIDE THE DYNAMIC IF ABOVE.
           * ---------------------------------------------------
           */

          let propertyDynamicInfo =
            dynamicInfo;

          const enclosingComponentName =
            getEnclosingComponentName(
              nodePath
            );

          let localItemParam =
            null;

          if (
            componentItemPropRegistry &&
            enclosingComponentName
          ) {
            localItemParam =
              componentItemPropRegistry.get(
                enclosingComponentName
              );
          }

          if (
            (
              dynamicInfo.type === "array-index" ||
              !dynamicInfo.dynamic
            ) &&
            dynamicInfo.itemParam == null &&
            localItemParam
          ) {
            propertyDynamicInfo = {
              ...dynamicInfo,
              arrayVar:
                dynamicInfo.arrayVar,
              itemParam:
                localItemParam,
            };
          }

          const propertyPath =
            getDynamicPropertyPath(
              nodePath,
              propertyDynamicInfo
            );

          if (
            propertyPath
          ) {
            addOrUpdateAttribute(
              node,
              "x-array-property",
              propertyPath
            );
          }


          /*
           * ---------------------------------------------------
           * DONE
           * ---------------------------------------------------
           */

          fileChanged = true;
          instrumentedElements++;
        },
      }
    );


    /*
     * -------------------------------------------------------
     * PASS 3
     *
     * FORWARD ARRAY CONTEXT THROUGH LOCAL REACT COMPONENTS
     *
     * Example:
     *
     * <ProductLink
     *   product={featured[2]}
     *   x-array-var="featured"
     *   x-array-item-index="2"
     * />
     *
     * ProductLink:
     *
     * function ProductLink({
     *   product,
     *   anchor = false,
     *   ...__xForward
     * }) {
     *
     *   return (
     *     <Link
     *       {...__xForward}
     *       ...
     *     />
     *   )
     * }
     *
     * This allows the editor to find array context
     * from a nested DOM element using closest().
     * -------------------------------------------------------
     */

    traverse(
      ast,
      {
        FunctionDeclaration(
          functionPath
        ) {
          if (
            forwardArrayContextProps(
              functionPath,
              functionPath.node.id?.name,
              componentItemPropRegistry
            )
          ) {
            fileChanged = true;
          }
        },


        VariableDeclarator(
          variablePath
        ) {
          const init =
            variablePath.node.init;

          if (
            !t.isArrowFunctionExpression(
              init
            ) &&
            !t.isFunctionExpression(
              init
            )
          ) {
            return;
          }

          if (
            !t.isIdentifier(
              variablePath.node.id
            )
          ) {
            return;
          }

          if (
            forwardArrayContextProps(
              variablePath.get("init"),
              variablePath.node.id.name,
              componentItemPropRegistry
            )
          ) {
            fileChanged = true;
          }
        },
      }
    );


    /*
     * -------------------------------------------------------
     * WRITE FILE
     * -------------------------------------------------------
     */

    if (!fileChanged) {
      processedFiles++;
      continue;
    }


    const output =
      generate(
        ast,
        {
          retainLines: true,

          jsescOption: {
            minimal: true,
          },
        },
        source
      );


    fs.writeFileSync(
      filePath,
      output.code,
      "utf8"
    );


    processedFiles++;
    changedFiles++;


    console.log(
      `[instrument] Updated: ${relativeFilePath}`
    );
  }


  return {
    success: true,
    projectPath,
    srcPath,
    filesFound: files.length,
    processedFiles,
    changedFiles,
    skippedFiles,
    instrumentedElements,
  };
}


/*
 * ---------------------------------------------------------
 * JSX COMPONENT NAME
 * ---------------------------------------------------------
 */

function getJSXComponentName(
  nameNode
) {
  if (
    t.isJSXIdentifier(
      nameNode
    )
  ) {
    return nameNode.name;
  }


  if (
    t.isJSXMemberExpression(
      nameNode
    )
  ) {
    return (
      getJSXComponentName(
        nameNode.object
      ) +
      "." +
      getJSXComponentName(
        nameNode.property
      )
    );
  }


  if (
    t.isJSXNamespacedName(
      nameNode
    )
  ) {
    return (
      nameNode.namespace.name +
      ":" +
      nameNode.name.name
    );
  }


  return "unknown";
}


/*
 * ---------------------------------------------------------
 * DETECT DYNAMIC CONTEXT
 * ---------------------------------------------------------
 *
 * Two supported cases:
 *
 * 1. Direct array access
 *
 *    <ProductLink product={featured[2]} />
 *
 * 2. Array map
 *
 *    featured.map((product, index) => (
 *      <ProductCard product={product} />
 *    ))
 *
 * Existing .map() behavior is intentionally preserved.
 * ---------------------------------------------------------
 */

function detectDynamicContext(
  nodePath
) {

  /*
   * -------------------------------------------------------
   * CASE 1
   *
   * Direct array access inside JSX attribute.
   *
   * featured[0]
   * featured[0].name
   * featured[0].image.url
   * -------------------------------------------------------
   */

  if (
    nodePath.isJSXOpeningElement()
  ) {

    const attributes =
      nodePath.node.attributes ||
      [];


    for (
      const attribute of attributes
    ) {

      if (
        !t.isJSXAttribute(
          attribute
        )
      ) {
        continue;
      }


      if (
        !attribute.value ||
        !t.isJSXExpressionContainer(
          attribute.value
        )
      ) {
        continue;
      }


      const expression =
        attribute.value.expression;


      const directArrayAccess =
        getDirectArrayAccess(
          expression
        );


      if (
        directArrayAccess
      ) {

        return {
          dynamic: true,

          arrayVar:
            directArrayAccess.arrayVar,

          itemPropName:
            attribute.name?.name || null,

          itemParam: null,

          indexParam: null,

          arrayIndex:
            directArrayAccess.index,

          type:
            "array-index",

          /*
           * Preserve the actual
           * MemberExpression:
           *
           * featured[2]
           *
           * so runtime key can become:
           *
           * featured[2]?.id
           */

          itemExpression:
            directArrayAccess.expression,

          indexExpression:
            null,
        };
      }
    }
  }


  /*
   * -------------------------------------------------------
   * CASE 2
   *
   * Array .map()
   *
   * IMPORTANT:
   * This branch remains the existing behavior.
   * -------------------------------------------------------
   */

  let current =
    nodePath.parentPath;


  while (current) {

    if (
      current.isCallExpression() &&
      current.node.callee &&
      t.isMemberExpression(
        current.node.callee
      ) &&
      t.isIdentifier(
        current.node.callee.property
      ) &&
      current.node.callee.property.name ===
      "map"
    ) {

      const mapCall =
        current.node;


      const collectionExpression =
        mapCall.callee.object;


      const arrayVar =
        getArrayVariable(
          collectionExpression
        );

      const nestedProperty =
        t.isMemberExpression(collectionExpression) &&
          !collectionExpression.computed &&
          t.isIdentifier(collectionExpression.property)
          ? collectionExpression.property.name
          : null;

      const callback =
        mapCall.arguments[0];


      let itemParam = null;
      let indexParam = null;

      let itemExpression = null;
      let indexExpression = null;


      if (
        t.isArrowFunctionExpression(callback) ||
        t.isFunctionExpression(callback)
      ) {

        /*
         * -------------------------------------------------------
         * ITEM PARAM
         * -------------------------------------------------------
         */

        itemParam =
          getParameterName(
            callback.params[0]
          );


        /*
         * -------------------------------------------------------
         * INDEX PARAM
         *
         * If source already has index:
         *
         * .map((item, index) => ...)
         *
         * use it.
         *
         * Otherwise inject synthetic runtime index:
         *
         * .map((item, __x_idx) => ...)
         * -------------------------------------------------------
         */

        if (callback.params[1]) {

          indexParam =
            getParameterName(
              callback.params[1]
            );

          if (
            t.isIdentifier(
              callback.params[1]
            )
          ) {
            indexExpression =
              t.cloneNode(
                callback.params[1]
              );
          }

        } else {

          const syntheticIndex =
            t.identifier("__x_idx");

          callback.params.push(
            syntheticIndex
          );

          indexParam =
            "__x_idx";

          indexExpression =
            t.cloneNode(
              syntheticIndex
            );
        }


        /*
         * -------------------------------------------------------
         * ITEM EXPRESSION
         * -------------------------------------------------------
         */

        if (
          t.isIdentifier(
            callback.params[0]
          )
        ) {
          itemExpression =
            t.cloneNode(
              callback.params[0]
            );
        }
      }

      let itemPropName = null;

      if (nodePath.isJSXOpeningElement()) {
        const matchingAttr =
          nodePath.node.attributes.find(
            (attr) =>
              t.isJSXAttribute(attr) &&
              t.isJSXExpressionContainer(attr.value) &&
              t.isIdentifier(attr.value.expression) &&
              attr.value.expression.name === itemParam
          );

        itemPropName =
          matchingAttr?.name?.name || null;
      }



      return {
        dynamic: true,

        arrayVar,
        nestedProperty,
        itemParam,

        indexParam,

        arrayIndex: null,

        type:
          "map",

        itemExpression,

        indexExpression,

        itemPropName,
        arrayPathIndexExpressions:
          collectArrayPathIndexExpressions(
            current,
            indexExpression
          )
      };
    }


    current =
      current.parentPath;
  }


  /*
   * -------------------------------------------------------
   * NOT DYNAMIC
   * -------------------------------------------------------
   */

  return {
    dynamic: false,

    arrayVar: null,

    itemParam: null,

    indexParam: null,

    arrayIndex: null,

    type: null,

    itemExpression: null,

    indexExpression: null,
  };
}

function buildArrayPathIndicesExpression(
  expressions
) {
  if (
    !expressions ||
    expressions.length === 0
  ) {
    return null;
  }

  const quasis = [];
  const exprs = [];

  expressions.forEach(
    (expression, index) => {

      quasis.push(
        t.templateElement(
          {
            raw:
              index === 0
                ? ""
                : ",",
            cooked:
              index === 0
                ? ""
                : ","
          },
          false
        )
      );

      exprs.push(
        t.cloneNode(
          expression
        )
      );
    }
  );

  quasis.push(
    t.templateElement(
      {
        raw: "",
        cooked: ""
      },
      true
    )
  );

  return t.templateLiteral(
    quasis,
    exprs
  );
}

function collectArrayPathIndexExpressions(
  mapCallPath,
  currentIndexExpression
) {
  const expressions = [];

  /*
   * Current map index
   */
  if (currentIndexExpression) {
    expressions.push(
      t.cloneNode(
        currentIndexExpression
      )
    );
  }

  /*
   * Walk upward looking for
   * parent .map() calls.
   */
  let current =
    mapCallPath.parentPath;

  while (current) {

    if (
      current.isCallExpression() &&
      current.node.callee &&
      t.isMemberExpression(
        current.node.callee
      ) &&
      t.isIdentifier(
        current.node.callee.property
      ) &&
      current.node.callee.property.name === "map"
    ) {

      const callback =
        current.node.arguments[0];

      if (
        t.isArrowFunctionExpression(callback) ||
        t.isFunctionExpression(callback)
      ) {

        /*
         * Parent map index parameter.
         */
        if (
          callback.params[1] &&
          t.isIdentifier(
            callback.params[1]
          )
        ) {
          expressions.unshift(
            t.cloneNode(
              callback.params[1]
            )
          );
        }
      }
    }

    current =
      current.parentPath;
  }

  return expressions;
}


function isDecorativeElement(nodePath) {
  
  const openingNode = nodePath.node;

  // This function is called from JSXOpeningElement visitor
  if (!t.isJSXOpeningElement(openingNode)) {
    return false;
  }

  const tagName =
    t.isJSXIdentifier(openingNode.name)
      ? openingNode.name.name.toLowerCase()
      : "";



  // Always editable / meaningful elements
  const protectedTags = new Set([
    "a",
    "button",
    "input",
    "textarea",
    "select",
    "option",
    "label",
    "form",
    "img",
    "video",
    "audio",
    "iframe",
    "svg",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "span",
    "strong",
    "b",
    "em",
    "i",
    "small",
    "blockquote",
    "li",
  ]);

  if (protectedTags.has(tagName)) {
    return false;
  }

  const attributes = openingNode.attributes || [];

  // Interactive elements are always editable
  const hasInteraction = attributes.some((attr) => {
    if (!t.isJSXAttribute(attr)) {
      return false;
    }

    const name =
      t.isJSXIdentifier(attr.name)
        ? attr.name.name
        : "";

    return (
      name === "onClick" ||
      name === "onMouseEnter" ||
      name === "onMouseLeave" ||
      name === "onMouseDown" ||
      name === "onMouseUp" ||
      name === "onFocus" ||
      name === "onBlur" ||
      name === "onChange" ||
      name === "role"
    );
  });

  if (hasInteraction) {
    return false;
  }

  const classNameAttr = attributes.find(
    (attr) =>
      t.isJSXAttribute(attr) &&
      t.isJSXIdentifier(attr.name) &&
      attr.name.name === "className"
  );

  if (
    !classNameAttr ||
    !t.isStringLiteral(classNameAttr.value)
  ) {
    return false;
  }

  const className = classNameAttr.value.value;

  // Must be a full-cover absolute layer
  const isFullCoverOverlay =
    /\babsolute\b/.test(className) &&
    /\binset-0\b/.test(className);

  if (!isFullCoverOverlay) {
    return false;
  }

  // Get parent JSXElement to inspect children
  const parentNode = nodePath.parent;

  if (!t.isJSXElement(parentNode)) {
    return false;
  }

  // Empty overlay = decorative
  const hasMeaningfulChildren =
    (parentNode.children || []).some((child) => {
      if (t.isJSXText(child)) {
        return child.value.trim().length > 0;
      }

      if (t.isJSXExpressionContainer(child)) {
        return !t.isJSXEmptyExpression(child.expression);
      }

      if (
        t.isJSXElement(child) ||
        t.isJSXFragment(child)
      ) {
        return true;
      }

      return false;
    });

  if (hasMeaningfulChildren) {
    return false;
  }

  console.log("[DECORATIVE] detected:", {
    tag: tagName,
    className,
  });

  return true;
}


function getArrayPathIndexExpressions(nodePath) {
  const indexExpressions = [];

  let current = nodePath.parentPath;

  while (current) {
    if (
      current.isCallExpression() &&
      current.node.callee &&
      t.isMemberExpression(current.node.callee) &&
      !current.node.callee.computed &&
      t.isIdentifier(current.node.callee.property) &&
      current.node.callee.property.name === "map"
    ) {
      const callback =
        current.node.arguments?.[0];

      if (
        t.isArrowFunctionExpression(callback) ||
        t.isFunctionExpression(callback)
      ) {
        /*
         * map((item, index) => ...)
         *
         * detectDynamicContext() already injects
         * __x_idx when index parameter is missing.
         *
         * IMPORTANT:
         * We read the callback params AFTER that
         * transformation.
         */

        const indexParam =
          callback.params?.[1];

        if (t.isIdentifier(indexParam)) {
          indexExpressions.unshift(
            t.cloneNode(indexParam)
          );
        }
      }
    }

    current =
      current.parentPath;
  }

  return indexExpressions;
}


/*
 * ---------------------------------------------------------
 * DIRECT ARRAY ACCESS
 * ---------------------------------------------------------
 *
 * Supports:
 *
 * featured[0]
 * featured[0].name
 * featured[0].image.url
 *
 * Returns the INNER direct array access:
 *
 * {
 *   arrayVar: "featured",
 *   index: 0,
 *   expression: featured[0]
 * }
 * ---------------------------------------------------------
 */

function getDirectArrayAccess(
  node
) {
  let current = node;


  while (
    t.isMemberExpression(
      current
    )
  ) {

    if (
      current.computed &&
      t.isIdentifier(
        current.object
      ) &&
      t.isNumericLiteral(
        current.property
      )
    ) {

      return {
        arrayVar:
          current.object.name,

        index:
          current.property.value,

        expression:
          t.cloneNode(
            current
          ),
      };
    }


    current =
      current.object;
  }


  return null;
}


/*
 * ---------------------------------------------------------
 * BUILD ARRAY ITEM KEY EXPRESSION
 * ---------------------------------------------------------
 *
 * Runtime:
 *
 * item?.id ?? item?.slug ?? String(index)
 *
 * This is NOT evaluated by Babel.
 * React/browser evaluates it at runtime.
 * ---------------------------------------------------------
 */

function buildArrayItemKeyExpression(
  itemExpression,
  fallbackExpression
) {
  const idAccess =
    t.optionalMemberExpression(
      t.cloneNode(
        itemExpression
      ),
      t.identifier("id"),
      false,
      true
    );


  const slugAccess =
    t.optionalMemberExpression(
      t.cloneNode(
        itemExpression
      ),
      t.identifier("slug"),
      false,
      true
    );


  const fallback =
    t.callExpression(
      t.identifier("String"),
      [
        t.cloneNode(
          fallbackExpression
        ),
      ]
    );


  return t.logicalExpression(
    "??",
    idAccess,
    t.logicalExpression(
      "??",
      slugAccess,
      fallback
    )
  );
}


/*
 * ---------------------------------------------------------
 * RESOLVE ARRAY SOURCE
 * ---------------------------------------------------------
 *
 * Finds where arrayVar comes from.
 *
 * Examples:
 *
 * import { categories } from "../data/products";
 *
 * const categories = [...]
 *
 * function Foo({ categories }) {}
 * ---------------------------------------------------------
 */

function toProjectRelativePath(
  filePath,
  projectRoot
) {
  if (!filePath || !projectRoot) return null;

  return path
    .relative(projectRoot, filePath)
    .replace(/\\/g, "/");
}

function resolveArraySource(
  nodePath,
  arrayVarName,
  currentFilePath,
  projectRoot
) {
  if (!arrayVarName) {
    return {
      sourceType:
        "unknown",

      sourceFileAbs:
        null,

      arrayLine:
        null,
    };
  }


  const binding =
    nodePath.scope.getBinding(
      arrayVarName
    );


  if (!binding) {
    return {
      sourceType:
        "unknown",

      sourceFileAbs:
        null,

      arrayLine:
        null,
    };
  }


  const bindingPath =
    binding.path;


  /*
   * -------------------------------------------------------
   * IMPORTED ARRAY
   * -------------------------------------------------------
   */

  if (
    bindingPath.isImportSpecifier() ||
    bindingPath.isImportDefaultSpecifier() ||
    bindingPath.isImportNamespaceSpecifier()
  ) {

    const importDeclarationPath =
      bindingPath.parentPath;


    const importSource =
      importDeclarationPath?.node
        ?.source
        ?.value;


    const sourceFileAbs =
      resolveModulePath(
        currentFilePath,
        importSource
      );


    return {
      sourceType:
        "static-imported",

      sourceFileAbs:
        toProjectRelativePath(
          sourceFileAbs,
          projectRoot
        ),

      arrayLine:
        sourceFileAbs
          ? (
            bindingPath.node.loc?.start.line ??
            importDeclarationPath?.node.loc?.start.line ??
            null
          )
          : (
            bindingPath.node.loc?.start.line ??
            null
          ),
      arrayRoot: arrayVarName
    };
  }


  /*
   * -------------------------------------------------------
   * LOCAL / DERIVED DECLARATION
   * -------------------------------------------------------
   */

  if (bindingPath.isVariableDeclarator()) {
    const initializer =
      bindingPath.get("init");

    let upstreamArrayName = null;

    if (
      initializer &&
      initializer.node
    ) {
      const initNode =
        initializer.node;

      /*
       * products.filter(...)
       * products.map(...)
       * products.slice(...)
       */
      if (
        t.isCallExpression(initNode) &&
        t.isMemberExpression(initNode.callee) &&
        !initNode.callee.computed &&
        t.isIdentifier(initNode.callee.object)
      ) {
        upstreamArrayName =
          initNode.callee.object.name;
      }

      /*
       * Direct alias:
       *
       * const featured = products;
       */
      else if (
        t.isIdentifier(initNode)
      ) {
        upstreamArrayName =
          initNode.name;
      }
    }

    /*
     * Resolve upstream source if this declaration
     * is derived from another variable.
     */
    if (upstreamArrayName) {
      const upstreamSource =
        resolveArraySource(
          bindingPath,
          upstreamArrayName,
          currentFilePath,
          projectRoot
        );

      if (
        upstreamSource.sourceType !== "unknown"
      ) {
        return {
          sourceType:
            "derived",

          sourceFileAbs:
            upstreamSource.sourceFileAbs,

          arrayLine:
            bindingPath.node.loc?.start.line ??
            null,

          arrayRoot:
            upstreamSource.arrayRoot ||
            upstreamArrayName,

          sourceVar:
            upstreamArrayName,
        };
      }
    }

    /*
     * Truly local declaration.
     *
     * ONLY:
     *
     * const categories = [...]
     *
     * should come here.
     */
    if (
      t.isArrayExpression(
        bindingPath.node.init
      )
    ) {
      return {
        sourceType:
          "local-declaration",

        sourceFileAbs:
          toProjectRelativePath(
            currentFilePath,
            projectRoot
          ),

        arrayLine:
          bindingPath.node.loc?.start.line ??
          null,

        sourceVar:
          null,

        arrayRoot:
          bindingPath.node.id &&
            t.isIdentifier(bindingPath.node.id)
            ? bindingPath.node.id.name
            : null,
      };
    }

    /*
     * Not a literal array and upstream
     * dependency could not be resolved.
     *
     * Example:
     *
     * const visibleProducts =
     *   useMemo(() => {...}, [...])
     */
    return {
      sourceType:
        "derived-unresolved",

      sourceFileAbs:
        null,

      arrayLine:
        bindingPath.node.loc?.start.line ??
        null,

      sourceVar:
        null,

      arrayRoot:
        null,
    };
  }

  /*
 * -------------------------------------------------------
 * MAP CALLBACK PARAMETER
 * -------------------------------------------------------
 *
 * Example:
 *
 * menuCategories.map((category) =>
 *   category.items.map((item) => ...)
 * )
 *
 * When resolving "category", Babel gives us the
 * Identifier binding of the callback parameter.
 *
 * We need to find the map that created "category".
 */
  if (
    bindingPath.isIdentifier() &&
    bindingPath.parentPath?.isFunction()
  ) {
    const callbackPath =
      bindingPath.parentPath;

    const callbackParent =
      callbackPath.parentPath;

    /*
     * IMPORTANT:
     *
     * callbackParent should be the CallExpression:
     *
     * menuCategories.map((category) => ...)
     */
    if (
      callbackParent?.isCallExpression() &&
      t.isMemberExpression(
        callbackParent.node.callee
      ) &&
      !callbackParent.node.callee.computed &&
      t.isIdentifier(
        callbackParent.node.callee.property
      ) &&
      callbackParent.node.callee.property.name === "map"
    ) {

      const collectionNode =
        callbackParent.node.callee.object;

      /*
       * ---------------------------------------------------
       * SIMPLE MAP
       *
       * menuCategories.map((category) => ...)
       * ---------------------------------------------------
       */
      if (
        t.isIdentifier(collectionNode)
      ) {

        const upstreamSource =
          resolveArraySource(
            callbackParent,
            collectionNode.name,
            currentFilePath,
            projectRoot
          );

        return {
          sourceType:
            "map-callback",

          sourceFileAbs:
            upstreamSource.sourceFileAbs,

          arrayLine:
            upstreamSource.arrayLine,

          arrayRoot:
            upstreamSource.arrayRoot ||
            collectionNode.name,

          sourceVar:
            collectionNode.name,
        };
      }

      /*
       * ---------------------------------------------------
       * NESTED MAP
       *
       * category.items.map((item) => ...)
       * ---------------------------------------------------
       */
      if (
        t.isMemberExpression(collectionNode) &&
        !collectionNode.computed &&
        t.isIdentifier(collectionNode.object) &&
        t.isIdentifier(collectionNode.property)
      ) {

        const rootName =
          collectionNode.object.name;

        const nestedProperty =
          collectionNode.property.name;

        /*
         * Resolve the source of "category".
         *
         * This should resolve:
         *
         * category
         *   ↓
         * menuCategories.map(...)
         *   ↓
         * menuCategories
         */
        const upstreamSource =
          resolveArraySource(
            callbackParent,
            rootName,
            currentFilePath,
            projectRoot
          );

        return {
          sourceType:
            "nested-property",

          sourceFileAbs:
            upstreamSource.sourceFileAbs,

          arrayLine:
            upstreamSource.arrayLine,

          arrayRoot:
            upstreamSource.arrayRoot ||
            rootName,

          nestedProperty,

          sourceVar:
            rootName,
        };
      }
    }
  }

  /*
   * -------------------------------------------------------
   * FUNCTION PARAMETER
   * -------------------------------------------------------
   */

  if (
    bindingPath.isFunctionDeclaration() ||
    bindingPath.isFunctionExpression() ||
    bindingPath.isArrowFunctionExpression()
  ) {

    return {
      sourceType:
        "prop-drilled",

      sourceFileAbs:
        toProjectRelativePath(
          currentFilePath,
          projectRoot
        ),

      arrayLine:
        bindingPath.node.loc?.start.line ??
        null,
    };
  }


  /*
   * -------------------------------------------------------
   * UNKNOWN
   * -------------------------------------------------------
   */

  return {
    sourceType:
      "unknown",

    sourceFileAbs:
      toProjectRelativePath(
        currentFilePath,
        projectRoot
      ),

    arrayLine:
      bindingPath.node.loc?.start.line ??
      null,
  };
}


/*
 * ---------------------------------------------------------
 * RESOLVE IMPORTED MODULE PATH
 * ---------------------------------------------------------
 */

function resolveModulePath(
  fromFile,
  importPath
) {
  if (
    !importPath ||
    !importPath.startsWith(".")
  ) {
    return null;
  }


  const basePath =
    path.resolve(
      path.dirname(
        fromFile
      ),
      importPath
    );


  const candidates = [
    basePath,

    `${basePath}.js`,
    `${basePath}.jsx`,
    `${basePath}.ts`,
    `${basePath}.tsx`,

    path.join(
      basePath,
      "index.js"
    ),

    path.join(
      basePath,
      "index.jsx"
    ),

    path.join(
      basePath,
      "index.ts"
    ),

    path.join(
      basePath,
      "index.tsx"
    ),
  ];


  for (
    const candidate of candidates
  ) {

    if (
      fs.existsSync(
        candidate
      ) &&
      fs.statSync(
        candidate
      ).isFile()
    ) {
      return path.resolve(
        candidate
      );
    }
  }


  return null;
}


/*
 * ---------------------------------------------------------
 * FORWARD ARRAY CONTEXT THROUGH LOCAL COMPONENT
 * ---------------------------------------------------------
 *
 * Only touches capitalized local React components.
 *
 * Example:
 *
 * function ProductLink({
 *   product,
 *   anchor = false,
 *   ...__xForward
 * }) {
 *
 *   return (
 *     <Link
 *       {...__xForward}
 *       ...
 *     />
 *   );
 * }
 *
 * IMPORTANT:
 * We forward ONLY x-array-* / x-source-*
 * metadata rather than arbitrary props.
 *
 * This avoids turning instrumentation
 * into a generic prop-forwarding system.
 * ---------------------------------------------------------
 */

function forwardArrayContextProps(
  functionPath,
  componentName,
  componentItemPropRegistry

) {
  if (
    !componentName ||
    !/^[A-Z]/.test(
      componentName
    )
  ) {
    return false;
  }

  const localItemParam = componentItemPropRegistry?.get(componentName) || null;

  const functionNode = functionPath.node;

  const rootJSX =
    findRootJSXElement(
      functionNode
    );


  if (
    !rootJSX ||
    !t.isJSXElement(
      rootJSX
    )
  ) {
    return false;
  }


  const params =
    functionNode.params;


  let firstParam =
    params[0];


  /*
   * We only safely handle object
   * destructured props.
   *
   * ProductLink has:
   *
   * function ProductLink({
   *   product,
   *   anchor = false
   * })
   */

  if (
    !firstParam ||
    !t.isObjectPattern(
      firstParam
    )
  ) {
    return false;
  }


  const properties =
    firstParam.properties;


  let restProperty =
    properties.find(
      (property) =>
        t.isRestElement(
          property
        )
    );


  const restName =
    "__xArrayForward";


  if (!restProperty) {

    restProperty =
      t.restElement(
        t.identifier(
          restName
        )
      );

    properties.push(
      restProperty
    );

  } else if (
    !t.isIdentifier(
      restProperty.argument
    )
  ) {
    return false;

  } else {

    /*
     * Existing rest parameter.
     */

    restProperty =
      restProperty;

  }


  const actualRestName =
    restProperty.argument.name;


  /*
   * Do NOT blindly spread every prop.
   *
   * Pick only our instrumentation
   * context from the rest object.
   */

  const contextExpression =
    buildArrayContextSpreadExpression(
      actualRestName
    );


  /*
   * Put context spread FIRST.
   *
   * Existing explicit instrumentation
   * attributes on root win if collision.
   */

  const alreadyHasSpread =
    rootJSX.openingElement.attributes.some(
      (attribute) =>
        t.isJSXSpreadAttribute(
          attribute
        ) &&
        t.isIdentifier(
          attribute.argument
        ) &&
        attribute.argument.name ===
        "__xArrayContext"
    );


  if (
    alreadyHasSpread
  ) {
    return true;
  }


  /*
   * We cannot directly spread a filtered
   * expression as JSX spread unless we
   * construct the object.
   *
   * const __xArrayContext = ...
   *
   * would require an extra statement.
   *
   * Instead use:
   *
   * {...{
   *   "x-array-var":
   *      __xArrayForward["x-array-var"],
   *   ...
   * }}
   */

  const spreadObject =
    buildArrayContextObject(
      actualRestName
    );


  rootJSX.openingElement.attributes.unshift(
    t.jsxSpreadAttribute(
      spreadObject
    )
  );


  /*
   * Mark this component as changed.
   */

  return true;
}


/*
 * ---------------------------------------------------------
 * BUILD ARRAY CONTEXT OBJECT
 * ---------------------------------------------------------
 */

function buildArrayContextObject(restName) {

  const fields = [
    "x-array-var",
    "x-source-var",
    "x-array-item-param",
    "x-array-item-index",
    "x-array-item-key",

    // ADD THESE
    "x-array-root",
    "x-array-property",

    "x-source-type",
    "x-source-file-abs",
    "x-array-line",
  ];

  const properties =
    fields.map(
      (field) =>
        t.objectProperty(
          t.stringLiteral(field),
          t.memberExpression(
            t.identifier(restName),
            t.stringLiteral(field),
            true
          ),
          true
        )
    );

  return t.objectExpression(
    properties
  );
}


/*
 * ---------------------------------------------------------
 * UNUSED HELPER KEPT OUT
 * ---------------------------------------------------------
 *
 * The context object is built directly
 * by buildArrayContextObject().
 *
 * This function exists only to keep the
 * intent obvious when reading the code.
 * ---------------------------------------------------------
 */

function buildArrayContextSpreadExpression(
  restName
) {
  return buildArrayContextObject(
    restName
  );
}


/*
 * ---------------------------------------------------------
 * FIND ROOT JSX ELEMENT
 * ---------------------------------------------------------
 */

function findRootJSXElement(
  functionNode
) {
  const body =
    functionNode.body;


  /*
   * Arrow:
   *
   * () => <div />
   */

  if (
    t.isJSXElement(body)
  ) {
    return body;
  }


  if (
    t.isJSXFragment(body)
  ) {
    return null;
  }


  /*
   * Block:
   *
   * {
   *   return <div />;
   * }
   */

  if (
    t.isBlockStatement(body)
  ) {

    for (
      const statement of body.body
    ) {

      if (
        t.isReturnStatement(
          statement
        ) &&
        t.isJSXElement(
          statement.argument
        )
      ) {
        return statement.argument;
      }
    }
  }


  return null;
}


/*
 * ---------------------------------------------------------
 * ADD / UPDATE STRING ATTRIBUTE
 * ---------------------------------------------------------
 */

function addOrUpdateAttribute(
  jsxNode,
  attributeName,
  value
) {
  const existing =
    jsxNode.attributes.find(
      (attribute) =>
        t.isJSXAttribute(
          attribute
        ) &&
        t.isJSXIdentifier(
          attribute.name
        ) &&
        attribute.name.name ===
        attributeName
    );


  if (existing) {
    existing.value =
      t.stringLiteral(
        String(value)
      );

    return;
  }


  jsxNode.attributes.push(
    t.jsxAttribute(
      t.jsxIdentifier(
        attributeName
      ),
      t.stringLiteral(
        String(value)
      )
    )
  );
}


/*
 * ---------------------------------------------------------
 * ADD / UPDATE IDENTIFIER EXPRESSION
 *
 * Existing helper semantics preserved.
 * ---------------------------------------------------------
 */

function addOrUpdateAttributeExpression(
  jsxNode,
  attributeName,
  expressionName
) {
  addOrUpdateAttributeExpressionNode(
    jsxNode,
    attributeName,
    t.identifier(
      expressionName
    )
  );
}


/*
 * ---------------------------------------------------------
 * ADD / UPDATE ARBITRARY EXPRESSION
 * ---------------------------------------------------------
 */

function addOrUpdateAttributeExpressionNode(
  jsxNode,
  attributeName,
  expression
) {
  const existing =
    jsxNode.attributes.find(
      (attribute) =>
        t.isJSXAttribute(
          attribute
        ) &&
        t.isJSXIdentifier(
          attribute.name
        ) &&
        attribute.name.name ===
        attributeName
    );


  const value =
    t.jsxExpressionContainer(
      t.cloneNode(
        expression
      )
    );


  if (existing) {
    existing.value =
      value;

    return;
  }


  jsxNode.attributes.push(
    t.jsxAttribute(
      t.jsxIdentifier(
        attributeName
      ),
      value
    )
  );
}


/*
 * ---------------------------------------------------------
 * ADD / UPDATE EXPRESSION ATTRIBUTE
 * ---------------------------------------------------------
 */

function addOrUpdateExpressionAttribute(
  jsxNode,
  attributeName,
  expression
) {
  addOrUpdateAttributeExpressionNode(
    jsxNode,
    attributeName,
    expression
  );
}


/*
 * ---------------------------------------------------------
 * GET ARRAY VARIABLE
 * ---------------------------------------------------------
 */

function getArrayVariable(node) {
  if (!node) {
    return null;
  }

  /*
   * restaurants.map(...)
   */
  if (t.isIdentifier(node)) {
    return node.name;
  }

  /*
   * restaurants.slice(0, 4).map(...)
   */
  if (t.isCallExpression(node) && t.isMemberExpression(node.callee)) {
    return getArrayVariable(node.callee.object);
  }

  /*
   * [...testimonials, ...testimonials].map(...)
   */
  if (t.isArrayExpression(node)) {
    for (const element of node.elements) {
      if (!element) continue;

      if (t.isSpreadElement(element)) {
        const spreadVariable = getArrayVariable(element.argument);
        if (spreadVariable) return spreadVariable;
        continue;
      }

      const variable = getArrayVariable(element);
      if (variable) return variable;
    }
  }

  /*
   * NEW — nested property access:
   *
   * category.items.map(...)
   * product.gallery.map(...)
   * state.cart.map(...)
   *
   * Returns the ROOT identifier only ("category"),
   * not the full dotted path. Property chain
   * ("items") is intentionally dropped here —
   * that's a separate concern (nested-path tracking),
   * not this function's job.
   */
  if (
    t.isMemberExpression(node) &&
    !node.computed &&
    t.isIdentifier(node.property)
  ) {
    return getArrayVariable(node.object);
  }

  return null;
}


/*
 * ---------------------------------------------------------
 * GET PARAMETER NAME
 * ---------------------------------------------------------
 */

function getParameterName(
  param
) {
  if (!param) {
    return null;
  }


  /*
   * (item) => ...
   */

  if (
    t.isIdentifier(
      param
    )
  ) {
    return param.name;
  }


  /*
   * ([number, title, copy]) => ...
   */

  if (
    t.isArrayPattern(
      param
    )
  ) {

    const names =
      param.elements
        .filter(Boolean)
        .map(
          (element) => {
            if (
              t.isIdentifier(
                element
              )
            ) {
              return element.name;
            }

            return null;
          }
        )
        .filter(Boolean);


    return names.length
      ? `[${names.join(", ")}]`
      : null;
  }


  /*
   * ({ title, image }) => ...
   */

  if (
    t.isObjectPattern(
      param
    )
  ) {

    const names =
      param.properties
        .map(
          (property) => {

            if (
              t.isObjectProperty(
                property
              ) &&
              t.isIdentifier(
                property.value
              )
            ) {
              return property.value.name;
            }


            if (
              t.isObjectProperty(
                property
              ) &&
              t.isIdentifier(
                property.key
              )
            ) {
              return property.key.name;
            }


            return null;
          }
        )
        .filter(Boolean);


    return names.length
      ? `{${names.join(", ")}}`
      : null;
  }


  return null;
}


/*
 * ---------------------------------------------------------
 * CREATE EDITOR ID
 * ---------------------------------------------------------
 */

function createEditorId(
  fileName,
  line,
  column
) {
  const safeFileName =
    fileName.replace(
      /[^a-zA-Z0-9_$-]/g,
      "_"
    );


  return `${safeFileName}_${line}_${column}`;
}


/*
 * ---------------------------------------------------------
 * ENSURE UNIQUE ID
 * ---------------------------------------------------------
 */

function ensureUniqueId(
  baseId,
  usedIds
) {
  if (
    !usedIds.has(
      baseId
    )
  ) {
    usedIds.add(
      baseId
    );

    return baseId;
  }


  let counter = 2;

  let uniqueId =
    `${baseId}_${counter}`;


  while (
    usedIds.has(
      uniqueId
    )
  ) {
    counter++;

    uniqueId =
      `${baseId}_${counter}`;
  }


  usedIds.add(
    uniqueId
  );


  return uniqueId;
}


function getDynamicPropertyPath(
  nodePath,
  dynamicInfo,
  localItemParam = null
) {

  const arrayVar =
    dynamicInfo?.arrayVar || null;

  const itemParam =
    localItemParam ||
    dynamicInfo?.itemParam ||
    null;

  if (!arrayVar && !itemParam) {
    return null;
  }

  const matches = [];
  let order = 0;

  function processChainRoot(memberPath, source) {
    const node = memberPath.node;
    const parentPath = memberPath.parentPath;
    const parent = parentPath?.node;

    // IMPORTANT:
    // category.image.url
    // category.image
    //
    // category.image is part of the larger chain,
    // so don't process/overwrite it.
    if (
      isMemberLike(parent) &&
      parent.object === node
    ) {
      return;
    }

    const pathParts =
      getMemberPathParts(memberPath);

    if (
      !pathParts ||
      pathParts.length < 2
    ) {
      return;
    }

    let propertyStartIdx = null;

    // category.image.url
    if (
      itemParam &&
      pathParts[0] === itemParam
    ) {
      propertyStartIdx = 1;
    }

    // featured[0].image.url
    else if (
      !itemParam &&
      pathParts[0] === arrayVar
    ) {
      propertyStartIdx = 2;
    }

    if (propertyStartIdx === null) {
      return;
    }

    const propertyParts =
      pathParts.slice(propertyStartIdx);

    if (!propertyParts.length) {
      return;
    }

    const propertyPath =
      propertyParts.join(".");

    matches.push({
      propertyPath,
      source,
      order: order++,
    });

  }

  function scanExpression(
    exprPath,
    source
  ) {
    if (!exprPath?.node) {
      return;
    }

    if (isMemberLike(exprPath.node)) {
      processChainRoot(
        exprPath,
        source
      );
    }

    exprPath.traverse({
      MemberExpression(path) {
        processChainRoot(
          path,
          source
        );
      },

      OptionalMemberExpression(path) {
        processChainRoot(
          path,
          source
        );
      },
    });
  }

  /*
   * -----------------------------------------
   * 1. JSX ATTRIBUTES
   * -----------------------------------------
   */

  nodePath.get("attributes").forEach((attrPath) => {
    if (!attrPath.isJSXAttribute()) return;

    const attrName =
      attrPath.node.name?.name || "unknown";

    // Don't scan our own instrumentation metadata
    if (
      attrName.startsWith("x-") ||
      attrName === "data-testid"
    ) {
      return;
    }

    const valuePath = attrPath.get("value");

    if (!valuePath.node) return;

    const exprPath =
      valuePath.isJSXExpressionContainer()
        ? valuePath.get("expression")
        : valuePath;

    scanExpression(exprPath, attrName);
  });

  /*
   * -----------------------------------------
   * 2. JSX CHILDREN
   *
   * <p>{category.description}</p>
   * -----------------------------------------
   */

  const jsxElementPath = nodePath.parentPath;

  if (
    jsxElementPath &&
    jsxElementPath.isJSXElement()
  ) {
    jsxElementPath.get("children").forEach((childPath) => {
      if (!childPath.isJSXExpressionContainer()) {
        return;
      }

      scanExpression(
        childPath.get("expression"),
        "children"
      );
    });
  }


  /*
   * -----------------------------------------
   * 3. SELECT PROPERTY
   * -----------------------------------------
   */

  if (!matches.length) {
    return null;
  }

  // Text content gets priority.
  const childMatch =
    matches.find(
      (match) =>
        match.source === "children"
    );

  if (childMatch) {
    return childMatch.propertyPath;
  }

  // Attribute priority.
  const ATTRIBUTE_PRIORITY = [
    "src",
    "href",
    "to",
    "value",
    "placeholder",
    "title",
    "alt",
  ];

  for (
    const attrName of ATTRIBUTE_PRIORITY
  ) {

    const match =
      matches.find(
        (item) =>
          item.source === attrName
      );

    if (match) {
      return match.propertyPath;
    }
  }

  // Fallback.
  matches.sort(
    (a, b) =>
      a.order - b.order
  );

  return matches[0].propertyPath;
}

function getMemberPath(node) {
  const parts = [];

  let current = node;

  while (t.isMemberExpression(current)) {
    if (!t.isIdentifier(current.property)) return null;

    parts.unshift(current.property.name);
    current = current.object;
  }

  return parts.join(".");
}

function getEnclosingComponentName(nodePath) {
  let current =
    nodePath.parentPath;

  while (current) {
    if (
      current.isFunctionDeclaration() &&
      current.node.id
    ) {
      return current.node.id.name;
    }

    if (
      current.isVariableDeclarator() &&
      t.isIdentifier(current.node.id) &&
      (
        t.isArrowFunctionExpression(
          current.node.init
        ) ||
        t.isFunctionExpression(
          current.node.init
        )
      )
    ) {
      return current.node.id.name;
    }

    current =
      current.parentPath;
  }

  return null;
}


function isMemberLike(node) {
  return (
    t.isMemberExpression(node) ||
    t.isOptionalMemberExpression(node)
  );
}

function getMemberPathParts(path) {
  const parts = [];
  let current = path.node;

  while (isMemberLike(current)) {
    if (current.computed) {
      if (
        t.isNumericLiteral(current.property) ||
        t.isStringLiteral(current.property)
      ) {
        parts.unshift(current.property.value);
      } else {
        return null;
      }
    } else if (t.isIdentifier(current.property)) {
      parts.unshift(current.property.name);
    } else {
      return null;
    }

    current = current.object;
  }

  if (t.isIdentifier(current)) {
    parts.unshift(current.name);
    return parts;
  }

  return null;
}

/*
 * ---------------------------------------------------------
 * EXPORT
 * ---------------------------------------------------------
 */

export {
  instrumentReactProject,
};