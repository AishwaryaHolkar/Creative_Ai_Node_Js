import path from "path";


function normalizePath(filePath = "") {
  return String(filePath)
    .replace(/\\/g, "/")
    .replace(/^\.\/+/, "")
    .trim();
}


function getFileName(filePath = "") {
  return path.posix
    .basename(
      normalizePath(filePath)
    )
    .replace(/\.(jsx?|tsx?)$/, "");
}


function getWords(text = "") {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}


function scoreFile({
  file,
  promptWords,
  elements
}) {

  const filePath =
    normalizePath(file.filePath);

  const fileName =
    getFileName(filePath)
      .toLowerCase();

  const fileWords =
    getWords(fileName);

  let score = 0;


  /*
   * -------------------------------------------------------
   * 1. FILE NAME MATCH
   * -------------------------------------------------------
   */

  for (const word of promptWords) {

    if (
      word.length > 2 &&
      fileWords.includes(word)
    ) {
      score += 20;
    }
  }


  /*
   * -------------------------------------------------------
   * 2. SELECTED ELEMENT METADATA
   * -------------------------------------------------------
   */

  for (const element of elements || []) {

    const elementFile =
      normalizePath(
        element?.filePath ||
        element?.sourceFileAbs ||
        ""
      );

    if (
      elementFile &&
      elementFile === filePath
    ) {
      score += 100;
    }


    const componentName =
      String(
        element?.componentName ||
        element?.component ||
        ""
      )
        .toLowerCase();

    if (
      componentName &&
      fileName === componentName
    ) {
      score += 80;
    }
  }


  /*
   * -------------------------------------------------------
   * 3. COMPONENT NAMES
   * -------------------------------------------------------
   */

  for (
    const component
    of file.components || []
  ) {

    const name =
      String(
        component?.name || ""
      ).toLowerCase();

    if (!name) {
      continue;
    }

    for (const word of promptWords) {

      if (
        name.includes(word) ||
        word.includes(name)
      ) {
        score += 15;
      }
    }
  }


  /*
   * -------------------------------------------------------
   * 4. LOCAL DATA / VARIABLE SIGNALS
   * -------------------------------------------------------
   */

  for (
    const variable
    of file.variables || []
  ) {

    const name =
      String(
        variable?.name || ""
      ).toLowerCase();

    for (const word of promptWords) {

      if (
        name &&
        (
          name.includes(word) ||
          word.includes(name)
        )
      ) {
        score += 5;
      }
    }
  }


  return score;
}


/**
 * Resolve a small set of candidate files
 * from the Tree-sitter code index.
 *
 * IMPORTANT:
 * This does NOT send the code-index to the LLM.
 * It is only used locally to narrow the search.
 */
export function resolveCandidateFiles({
  prompt = "",
  elements = [],
  codeIndex = [],
  sourceFiles = [],
  maxCandidates = 12
}) {

  if (
    !Array.isArray(codeIndex) ||
    !codeIndex.length
  ) {
    return [];
  }


  const allowed =
    new Set(
      sourceFiles.map(
        normalizePath
      )
    );


  const promptWords =
    getWords(prompt);


  /*
   * -------------------------------------------------------
   * STEP 1
   * Score every indexed file.
   * -------------------------------------------------------
   */

  const scored =
    codeIndex
      .filter(
        (file) =>
          file?.filePath
      )
      .map((file) => ({

        filePath:
          normalizePath(
            file.filePath
          ),

        score:
          scoreFile({
            file,
            promptWords,
            elements
          }),

        file
      }))
      .filter(
        ({ filePath }) =>
          allowed.has(filePath)
      );


  /*
   * -------------------------------------------------------
   * STEP 2
   * Keep directly relevant files.
   * -------------------------------------------------------
   */

  const selected =
    scored
      .filter(
        ({ score }) =>
          score > 0
      )
      .sort(
        (a, b) =>
          b.score - a.score
      )
      .slice(
        0,
        maxCandidates
      );


  return selected.map(
    ({ filePath }) =>
      filePath
  );
}