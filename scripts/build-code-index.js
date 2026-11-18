import fs from "fs/promises";
import path from "path";

import {
  buildProjectCodeIndex,
} from "../services/ai_code/core/code-index/indexProject.js";

import {
  buildDependencyGraph,
} from "../services/ai_code/core/code-index/resolveDependencies.js";


const templatePublicId =
  process.argv[2];

if (!templatePublicId) {
  console.error(
    "Usage: node scripts/build-code-index.js <templatePublicId>"
  );

  process.exit(1);
}


const projectRoot =
  path.resolve(
    process.cwd(),
    "tmp",
    "react-gen",
    templatePublicId
  );


const codeIndexPath =
  path.join(
    projectRoot,
    "code-index.json"
  );


const codeGraphPath =
  path.join(
    projectRoot,
    "code-graph.json"
  );


try {

  /*
   * 1. Parse project and build code index.
   */
  const index =
    await buildProjectCodeIndex(
      projectRoot
    );


  /*
   * 2. Write raw code index.
   */
  await fs.writeFile(
    codeIndexPath,
    JSON.stringify(
      index,
      null,
      2
    ),
    "utf8"
  );


  /*
   * 3. Resolve file/component relationships.
   */
  const graph =
    buildDependencyGraph(
      index,
      projectRoot
    );


  /*
   * 4. Write dependency graph.
   */
  await fs.writeFile(
    codeGraphPath,
    JSON.stringify(
      graph,
      null,
      2
    ),
    "utf8"
  );


  console.log(
    `[Code Index] Written: ${codeIndexPath}`
  );

  console.log(
    `[Code Graph] Written: ${codeGraphPath}`
  );


} catch (error) {

  console.error(
    "❌ Code index/graph failed:",
    error.message || error
  );

  process.exit(1);
}