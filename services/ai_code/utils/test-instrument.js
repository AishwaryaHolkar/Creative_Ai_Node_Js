import { instrumentReactProject } from "./instrumentReactProject.js";
import { injectEditorLayer } from "./injectEditorLayer.js";
import path from "path";


async function main() {
  try {
    const projectId = "38c57471-cfba-45dd-bb6c-b2b3d8539717";

    const projectPath = path.resolve(
      "tmp/react-gen",
      projectId
    );

    console.log("Project Path:", projectPath);

    const result = await instrumentReactProject(projectPath);

    await injectEditorLayer(projectPath);

    console.log("");
    console.log("=================================");
    console.log("Instrumentation Completed");
    console.log("=================================");
    console.log(result);
  } catch (error) {
    console.error("");
    console.error("=================================");
    console.error("Instrumentation Failed");
    console.error("=================================");
    console.error(error);

    process.exit(1);
  }
}

main();