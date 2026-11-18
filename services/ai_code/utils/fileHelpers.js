import path from "path";
import fs from "fs-extra";

import {
  buildProjectCodeIndex,
} from "../core/code-index/indexProject.js";

import {
  buildDependencyGraph,
} from "../core/code-index/resolveDependencies.js";

export async function patchViteBase(
  projectRoot,
  previewId
) {

  const viteConfigPath =
    path.join(
      projectRoot,
      "vite.config.js"
    );

  await fs.writeFile(
    viteConfigPath,
    `import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: '/project/${previewId}/',
  plugins: [react()],
  build: {
    sourcemap: true,
  },
})
`
  );

  return {
    success: true,
    viteConfigPath
  };
}


export async function patchReactRouterBasename(
  projectRoot,
  previewId,
  addScrollToTop = true
) {

  const mainPath = path.join(
    projectRoot,
    "src",
    "main.jsx"
  );

  try {

    let content =
      await fs.readFile(
        mainPath,
        "utf8"
      );

    const basename =
      `/project/${previewId}`;

    // Add basename if missing
    if (
      !content.includes(
        "<BrowserRouter basename="
      )
    ) {

      content =
        content.replace(
          "<BrowserRouter>",
          `<BrowserRouter basename="${basename}">`
        );

    }


    // ==========================================================
    // ScrollToTop
    // Only add for normal CodeGen projects
    // ==========================================================

    if (addScrollToTop) {

      // Add ScrollToTop import if missing
      if (
        !content.includes(
          'from "./components/shared/ScrollToTop"'
        )
      ) {

        content =
          `import ScrollToTop from "./components/shared/ScrollToTop";\n` +
          content;

      }

      // Add ScrollToTop component if missing
      if (
        !content.includes(
          "<ScrollToTop />"
        )
      ) {

        content =
          content.replace(
            /<BrowserRouter([^>]*)>/,
            `$&\n<ScrollToTop />`
          );

      }

    }


    await fs.writeFile(
      mainPath,
      content,
      "utf8"
    );

    return {
      success: true,
      patched: true,
      basename
    };

  } catch (error) {

    if (
      error?.code === "ENOENT"
    ) {

      return {
        success: false,
        reason:
          "src/main.jsx not found"
      };

    }

    throw error;
  }

}


export async function ensureScrollToTopComponent(
  projectRoot
) {

  const componentPath =
    path.join(
      projectRoot,
      "src",
      "components",
      "shared",
      "ScrollToTop.jsx"
    );

  // Already exists
  if (await fs.pathExists(componentPath)
  ) {

    return {
      success: true,
      created: false
    };

  }

  await fs.ensureDir(
    path.dirname(
      componentPath
    )
  );

  await fs.writeFile(
    componentPath,
`import { useEffect } from "react";
import { useLocation } from "react-router-dom";

export default function ScrollToTop() {

  const { pathname } = useLocation();

  useEffect(() => {

    window.scrollTo(
      0,
      0
    );

  }, [pathname]);

  return null;

}
`,
    "utf8"
  );

  return {
    success: true,
    created: true
  };

}


export async function buildProjectGraph(projectPath) {
  const index =
    await buildProjectCodeIndex(projectPath);

  const graph =
    buildDependencyGraph(
      index,
      projectPath
    );

  return {
    index,
    graph
  };
}