import path from "path";

function normalizePath(value) {
  if (!value) return null;

  return String(value)
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "")
    .toLowerCase();
}

function findGraphFile(codeIndex, filePath) {
  const target = normalizePath(filePath);

  if (!target) return null;

  return (
    codeIndex.find((file) => {
      const current =
        normalizePath(file?.filePath);

      return (
        current === target ||
        current?.endsWith(`/${target}`) ||
        target.endsWith(`/${current}`)
      );
    }) || null
  );
}

function resolveComponentFile(
  selectedGraph,
  componentName,
  codeIndex
) {
  if (!componentName || !selectedGraph) {
    return null;
  }

  const selectedPath =
    normalizePath(selectedGraph.filePath);

  const componentPath =
    `/${String(componentName).toLowerCase()}.jsx`;

  if (
    selectedPath?.endsWith(componentPath)
  ) {
    return selectedGraph.filePath;
  }

  const usage =
    (selectedGraph.componentUsage || [])
      .find(
        (item) =>
          item?.component === componentName ||
          item?.name === componentName
      );

  if (usage?.filePath) {
    return usage.filePath;
  }

  const componentGraph =
    codeIndex.find((file) =>
      normalizePath(file?.filePath)
        ?.endsWith(componentPath)
    );

  return componentGraph?.filePath || null;
}

function escapeRegExp(value) {
  return String(value)
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectSelectedProperty({
  elementContext,
  variable
}) {

  console.log("[DETECT PROPERTY CALLED]", {
    variable,
    selectedLine: elementContext?.selectedLine,
    code: elementContext?.code
  });
  const code =
    elementContext?.code || "";

  if (!code) return null;

  const item =
    variable || "item";

  const selectedLine =
    Number(elementContext.selectedLine);

  const lines =
    code.split("\n");

  const selected =
    lines.find((line) =>
      line.includes(
        `x-line-number="${selectedLine}"`
      )
    ) || "";

  console.log("[PROPERTY DEBUG]", {
    selectedLine,
    item,
    selected
  });

  const expressionRegex =
    new RegExp(
      `\\b${escapeRegExp(item)}(?:\\?\\.)\\.??([A-Za-z_$][\\w$]*)`,
      "g"
    );

  const normalRegex =
    new RegExp(
      `\\b${escapeRegExp(item)}\\.([A-Za-z_$][\\w$]*)`,
      "g"
    );

  const findProperties = (source) => {
    const properties = [];

    for (const match of source.matchAll(
      normalRegex
    )) {
      if (match[1]) {
        properties.push(match[1]);
      }
    }

    return properties;
  };

  let properties = findProperties(selected);

  if (!properties.length) return null;

  return properties[properties.length - 1];
}

function findMapFlow({
  selectedGraph,
  arrayVar,
  arrayItemParam
}) {
  if (!selectedGraph || !arrayVar) {
    return null;
  }

  const flows =
    selectedGraph.dataFlows || [];

  return (
    flows.find(
      (flow) =>
        flow?.arrayVar === arrayVar &&
        (
          !arrayItemParam ||
          flow?.itemParam === arrayItemParam ||
          flow?.arrayItemParam === arrayItemParam
        )
    ) ||
    flows.find(
      (flow) =>
        flow?.arrayVar === arrayVar
    ) ||
    null
  );
}

function findArrayDefinition(
  codeIndex,
  arrayVar
) {
  for (const file of codeIndex || []) {
    const arrayDef =
      (file?.arrays || []).find(
        (array) =>
          array?.name === arrayVar
      );

    if (arrayDef) {
      return {
        file,
        arrayDef
      };
    }
  }

  return null;
}

function resolveDataSource({
  codeGraph = [],
  arrayVar,
  mapFlow
}) {
  if (!arrayVar) {
    return null;
  }

  const candidates = [];

  // -----------------------------------------
  // 1. mapFlow se possible source files
  // -----------------------------------------

  if (mapFlow?.sourceFile) {
    candidates.push(mapFlow.sourceFile);
  }

  if (mapFlow?.dataSource?.filePath) {
    candidates.push(
      mapFlow.dataSource.filePath
    );
  }

  if (mapFlow?.dataSource?.sourceFile) {
    candidates.push(
      mapFlow.dataSource.sourceFile
    );
  }

  // -----------------------------------------
  // 2. Code graph imports / data flows
  // -----------------------------------------

  for (const file of codeGraph) {

    for (const imported of file?.imports || []) {

      const bindings =
        imported?.bindings || [];

      const matchesBinding =
        bindings.some(
          (binding) =>
            binding?.localName === arrayVar ||
            binding?.importedName === arrayVar
        );

      if (
        imported?.filePath &&
        (
          matchesBinding ||
          imported?.name === arrayVar ||
          imported?.variable === arrayVar
        )
      ) {
        candidates.push(
          imported.filePath
        );
      }
    }

    for (const flow of file?.dataFlows || []) {

      if (
        flow?.arrayVar !== arrayVar
      ) {
        continue;
      }

      if (flow?.sourceFile) {
        candidates.push(
          flow.sourceFile
        );
      }

      if (
        flow?.dataSource?.filePath
      ) {
        candidates.push(
          flow.dataSource.filePath
        );
      }

      if (
        flow?.dataSource?.sourceFile
      ) {
        candidates.push(
          flow.dataSource.sourceFile
        );
      }
    }
  }


  // -----------------------------------------
  // 3. DERIVED ARRAY
  // -----------------------------------------

  const derived =
    codeGraph
      .flatMap((file) => (file?.variables || []).map((variable) => ({
        file,
        variable
      })))
      .find(({ variable }) =>
        variable?.name === arrayVar &&
        variable?.sourceRoot
      );

  if (derived) {
    const sourceArray = derived.variable.sourceRoot;

    const source =
      resolveDataSource({
        codeGraph,
        arrayVar: sourceArray,
        mapFlow
      });

    if (source) {
      return {
        ...source,
        array: sourceArray,
        variable: arrayVar,
        sourceType: "derived",
        derivedFrom: arrayVar
      };
    }

    const importedSource =
      derived.file?.imports?.find((item) =>
        (item?.bindings || []).some(
          (binding) =>
            binding?.localName === sourceArray ||
            binding?.importedName === sourceArray
        ) &&
        item?.filePath
      );

    if (importedSource?.filePath) {
      return {
        filePath: importedSource.filePath,
        array: sourceArray,
        variable: arrayVar,
        sourceType: "derived",
        derivedFrom: sourceArray
      };
    }
  }

  // -----------------------------------------
  // 4. DIRECT ARRAY DEFINITION
  // -----------------------------------------

  const direct =
    findArrayDefinition(
      codeGraph,
      arrayVar
    );

  if (direct) {

    return {
      filePath:
        direct.file.filePath,

      array:
        arrayVar,

      variable:
        arrayVar,

      sourceType:
        "array",

      line:
        direct.arrayDef.line ?? null,

      endLine:
        direct.arrayDef.endLine ?? null
    };
  }

  // -----------------------------------------
  // 5. Candidate source files
  // -----------------------------------------

  for (const candidate of candidates) {

    const normalized =
      normalizePath(candidate);

    if (!normalized) {
      continue;
    }

    const graphFile =
      codeGraph.find((file) => {

        const filePath =
          normalizePath(
            file?.filePath
          );

        return (
          filePath === normalized ||
          filePath?.endsWith(
            `/${normalized}`
          ) ||
          normalized.endsWith(
            `/${filePath}`
          )
        );
      });

    if (!graphFile) {
      continue;
    }

    const arrayDef =
      (graphFile.arrays || [])
        .find(
          (array) =>
            array?.name === arrayVar
        );

    if (!arrayDef) {
      continue;
    }

    return {
      filePath:
        graphFile.filePath,

      array:
        arrayVar,

      variable:
        arrayVar,

      sourceType:
        "array",

      line:
        arrayDef.line ?? null,

      endLine:
        arrayDef.endLine ?? null
    };
  }

  return null;
}

function resolveSelectedItem({
  dataSource,
  elementContext
}) {
  const hasKey =
    elementContext?.arrayItemKey != null;

  const hasIndex =
    elementContext?.arrayItemIndex != null;

  const hasPathIndices =
    elementContext?.arrayPathIndices != null;

  const pathIndices =
    Array.isArray(elementContext?.arrayPathIndices)
      ? elementContext.arrayPathIndices.map(Number)
      : hasPathIndices
        ? String(elementContext.arrayPathIndices)
          .split(",")
          .map((value) => Number(value.trim()))
        : [];

  const index =
    hasIndex
      ? Number(elementContext.arrayItemIndex)
      : null;

  const result = {
    key:
      hasKey
        ? String(elementContext.arrayItemKey)
        : null,

    keyType:
      hasKey
        ? "key"
        : hasPathIndices
          ? "path"
          : hasIndex
            ? "index"
            : null,

    index:
      Number.isFinite(index)
        ? index
        : null,

    array:
      dataSource?.array ||
      elementContext?.arrayRoot ||
      elementContext?.arrayVar ||
      null,

    nestedProperty:
      elementContext?.nestedProperty ||
      null,

    arrayPathIndices:
      pathIndices,

    sourceFile:
      dataSource?.filePath ||
      null
  };

  console.log(
    "🔥 RESOLVE SELECTED ITEM OUTPUT:",
    result
  );

  return result;
}

export function resolveElementDependencies({
  elementContext,
  codeGraph = [],
  sourceFiles = []
}) {

  // console.log("[ARRAY DEBUG]", {
  //   arrayVar: elementContext.arrayVar,
  //   sourceType: elementContext.sourceType,
  //   sourceFileAbs: elementContext.sourceFileAbs,
  //   arrayLine: elementContext.arrayLine
  // });

  console.log("[[Resolve Element Dependencies Called]]");
  if (!elementContext) {
    throw new Error(
      "elementContext is required"
    );
  }

  const graph =
    Array.isArray(codeGraph)
      ? codeGraph
      : [];

  const selectedFile =
    normalizePath(
      elementContext.filePath
    );

  const selectedGraph =
    findGraphFile(
      graph,
      selectedFile
    );

  const arrayVar =
    elementContext.arrayRoot ||
    elementContext.arrayVar ||
    null;

  const arrayItemParam =
    elementContext.arrayItemParam ||
    null;

  const arrayItemKey =
    elementContext.arrayItemKey ??
    null;

  const arrayItemIndex =
    elementContext.arrayItemIndex ??
    null;

  const arrayPathIndices =
    elementContext.arrayPathIndices ??
    null;

  const mapFlow =
    findMapFlow({
      selectedGraph,
      arrayVar,
      arrayItemParam
    });

  const componentName =
    elementContext.component ||
    null;

  const componentFile =
    resolveComponentFile(
      selectedGraph,
      componentName,
      graph
    );

  // console.log("ELEMENT CONTEXT", elementContext);

  const property =
    elementContext.arrayProperty ||
    detectSelectedProperty({
      elementContext,
      variable:
        arrayItemParam || "item"
    });

  const nestedProperty =
    elementContext.nestedProperty ||
    null;

  const dataSource = resolveDataSource({
    codeGraph: graph,
    arrayVar,
    mapFlow
  });

  const selectedItem = resolveSelectedItem({
    dataSource,
    elementContext
  });

  return {
    target: {
      filePath:
        selectedFile,

      component:
        componentName,

      property:
        property
          ? `${arrayItemParam || "item"}.${property}`
          : null,

      propertyName:
        property || null
    },

    scope: {
      array:
        arrayVar,

      itemParam:
        arrayItemParam,

      itemKey:
        arrayItemKey,

      itemIndex:
        arrayItemIndex,

      arrayPathIndices,

      nestedProperty,

      itemKeyType:
        arrayItemKey != null
          ? "key"
          : arrayItemIndex != null
            ? "index"
            : arrayPathIndices != null
              ? "path-index"
              : null
    },

    component: {
      filePath:
        componentFile
    },

    dataSource: {
      filePath: dataSource?.filePath || null,
      array: dataSource?.array || null,
      variable: dataSource?.variable || null,
      sourceType: dataSource?.sourceType || null,
      line: dataSource?.line ?? null,
      endLine: dataSource?.endLine ?? null
    },

    selectedItem,
    dependencies: {
      mapFlow,
      dataSource
    }
  };
}