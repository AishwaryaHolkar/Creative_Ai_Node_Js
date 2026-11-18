import fs from "fs";
import path from "path";
import * as parser from "@babel/parser";
import traverseModule from "@babel/traverse";
import generateModule from "@babel/generator";

const traverse = traverseModule.default || traverseModule;
const generate = generateModule.default || generateModule;


/**
 * Apply an LLM-generated data update.
 *
 * Example:
 *
 * menuCategories
 *   → itemKey: "cold"
 *   → nestedArray: "items"
 *   → nestedItemIndex: 0
 *   → property: "name"
 *
 * "Cold Brew"
 *      ↓
 * "Cold Coffee"
 */
export function applyDataPatch({
  projectRoot,
  result,
  writer
}) {

  if (!result) {
    throw new Error(
      "applyDataPatch: result is required"
    );
  }

  if (result.operation !== "update-data") {
    throw new Error(
      `applyDataPatch: unsupported operation ${result.operation}`
    );
  }

  const {
    filePath,
    target,
    newValue
  } = result;

  if (!filePath) {
    throw new Error(
      "applyDataPatch: filePath is required"
    );
  }

  if (!target) {
    throw new Error(
      "applyDataPatch: target is required"
    );
  }

  if (newValue === undefined) {
    throw new Error(
      "applyDataPatch: newValue is required"
    );
  }


  const absolutePath =
    path.isAbsolute(filePath)
      ? filePath
      : path.join(projectRoot, filePath);


  if (!fs.existsSync(absolutePath)) {
    throw new Error(
      `applyDataPatch: file not found: ${filePath}`
    );
  }


  const source =
    fs.readFileSync(
      absolutePath,
      "utf8"
    );


  const ast =
    parser.parse(
      source,
      {
        sourceType: "module",

        plugins: [
          "jsx",
          "typescript"
        ]
      }
    );


  let targetArrayFound = false;
  let targetPropertyFound = false;

  let replacement = null;


  traverse(ast, {

    VariableDeclarator(pathNode) {

      if (targetArrayFound) {
        return;
      }

      const id =
        pathNode.node.id;

      if (!id || id.type !== "Identifier") {
        return;
      }

      if (
        id.name !== target.array
      ) {
        return;
      }


      const init =
        pathNode.node.init;

      if (!init || init.type !== "ArrayExpression") {
        return;
      }


      targetArrayFound = true;


      /*
       * ---------------------------------------------------
       * FIND OUTER ARRAY ITEM
       * ---------------------------------------------------
       */

      let outerIndex = null;

      /*
       * Prefer explicit array path.
       *
       * [0, 3]
       *   0 = menuCategories index
       *   3 = items index
       */
      if (Array.isArray(target.arrayPathIndices)) {
        outerIndex = Number(target.arrayPathIndices[0]);
      }

      /*
       * Fallback to itemIndex.
       */
      if (
        outerIndex === null &&
        Number.isInteger(target.itemIndex)
      ) {
        outerIndex = target.itemIndex;
      }

      let outerItem = null;

      if (
        Number.isInteger(outerIndex) &&
        outerIndex >= 0 &&
        outerIndex < init.elements.length
      ) {
        outerItem = init.elements[outerIndex];
      }


      if (
        !outerItem ||
        outerItem.type !==
        "ObjectExpression"
      ) {
        return;
      }


      /*
       * ---------------------------------------------------
       * NESTED ARRAY
       * ---------------------------------------------------
       */

      if (target.nestedArray) {

        const nestedProperty =
          outerItem.properties.find(
            (property) => {

              if (
                property.type !==
                "ObjectProperty"
              ) {
                return false;
              }

              const key =
                property.key;

              return (
                key.type === "Identifier" &&
                key.name ===
                target.nestedArray
              ) ||
                (
                  key.type === "StringLiteral" &&
                  key.value ===
                  target.nestedArray
                );
            }
          );


        if (
          !nestedProperty ||
          nestedProperty.value.type !==
          "ArrayExpression"
        ) {
          return;
        }


        const nestedArray =
          nestedProperty.value;


        const nestedIndex =
          Array.isArray(target.arrayPathIndices) &&
            Number.isInteger(Number(target.arrayPathIndices[1]))
            ? Number(target.arrayPathIndices[1])
            : Number.isInteger(target.nestedItemIndex)
              ? target.nestedItemIndex
              : 0;


        const nestedItem =
          nestedArray.elements[
          nestedIndex
          ];


        if (
          !nestedItem ||
          nestedItem.type !==
          "ObjectExpression"
        ) {
          return;
        }


        /*
         * Find final property.
         */
        const property =
          findObjectPropertyPath(
            nestedItem,
            target.property
          );

        if (!property) {
          return;
        }

        property.value =
          createLiteral(newValue);

        targetPropertyFound = true;

        return;
      }


      /*
       * ---------------------------------------------------
       * DIRECT PROPERTY
       * ---------------------------------------------------
       */

      const property =
        findObjectPropertyPath(
          outerItem,
          target.property
        );


      if (!property) {
        return;
      }


      property.value =
        createLiteral(newValue);

      targetPropertyFound = true;
    }
  });


  if (!targetArrayFound) {
    throw new Error(
      `applyDataPatch: array "${target.array}" not found in ${filePath}`
    );
  }


  if (!targetPropertyFound) {
    throw new Error(
      `applyDataPatch: target property "${target.property}" not found`
    );
  }


  /*
   * Generate only after AST mutation.
   */
  replacement =
    generate(
      ast,
      {
        retainLines: false,

        compact: false,

        jsescOption: {
          minimal: true
        }
      },
      source
    ).code;


  /*
   * For now replace entire source file.
   *
   * We can later make this range-based.
   */
  const resultPatch =
    writer.patchFile({
      relativePath: filePath,
      start: 0,
      end: source.length,
      replacement
    });


  return {
    success: true,

    operation:
      "update-data",

    filePath,

    target,

    newValue,

    patch:
      resultPatch
  };
}

function findObjectPropertyPath(
  objectNode,
  propertyPath
) {
  if (
    !objectNode ||
    objectNode.type !== "ObjectExpression"
  ) {
    return null;
  }

  const parts =
    String(propertyPath)
      .split(".")
      .map((part) => part.trim())
      .filter(Boolean);

  if (!parts.length) {
    return null;
  }

  let currentObject =
    objectNode;

  let property = null;

  for (
    let i = 0;
    i < parts.length;
    i++
  ) {

    const part =
      parts[i];

    property =
      currentObject.properties.find(
        (property) => {

          if (
            property.type !==
            "ObjectProperty"
          ) {
            return false;
          }

          const key =
            property.key;

          return (
            (
              key.type ===
              "Identifier" &&
              key.name === part
            ) ||
            (
              key.type ===
              "StringLiteral" &&
              key.value === part
            )
          );
        }
      );

    if (!property) {
      return null;
    }

    /**
     * Last part = actual property to mutate.
     */
    if (
      i === parts.length - 1
    ) {
      return property;
    }

    /**
     * Intermediate property must
     * contain another object.
     *
     * image -> { url: ... }
     */
    if (
      !property.value ||
      property.value.type !==
      "ObjectExpression"
    ) {
      return null;
    }

    currentObject =
      property.value;
  }

  return null;
}

/**
 * Convert JS values into Babel AST literals.
 */
function createLiteral(value) {

  if (value === null) {
    return {
      type: "NullLiteral"
    };
  }


  if (typeof value === "string") {
    return {
      type: "StringLiteral",
      value
    };
  }


  if (typeof value === "number") {
    return {
      type: "NumericLiteral",
      value
    };
  }


  if (typeof value === "boolean") {
    return {
      type: "BooleanLiteral",
      value
    };
  }


  /*
   * Fallback for complex values.
   */
  return {
    type: "StringLiteral",
    value: String(value)
  };
}