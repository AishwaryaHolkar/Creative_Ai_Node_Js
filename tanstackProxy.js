import httpProxy from "http-proxy";
import { getSecureData } from "./models/common.js";

const tanstackProxy = httpProxy.createProxyServer({
  changeOrigin: true,
  xfwd: true,
  proxyTimeout: 120000,
  timeout: 120000,
});

tanstackProxy.on("error", (error, req, res) => {
  console.error("[TanStack Proxy Error]", error.message);

  if (!res.headersSent) {
    res.writeHead(502, {
      "Content-Type": "text/plain",
    });
  }

  if (!res.writableEnded) {
    res.end("TanStack project server is unavailable");
  }
});

export const serveTanstackProject = async (req, res) => {
  try {
    const { id } = req.params;

    const [project] = await getSecureData(
      "user_templates_no",
      "WHERE preview_id = ?",
      [id],
    );

    if (!project) {
      return res.status(404).send("Project not found");
    }

    const port = Number(project.assigned_port);

    if (!Number.isInteger(port) || port < 3101 || port > 3999) {
      return res.status(503).send("Project is not deployed");
    }

    // Preserve the original URL.
    req.url = req.originalUrl;

    // Rewrite static asset path for Nitro.
    const projectPrefix = `/projects/${id}`;

    if (req.url.startsWith(`${projectPrefix}/assets/`)) {
      req.url = req.url.replace(`${projectPrefix}/assets/`, "/assets/");
    }

    if (req.url.startsWith(`${projectPrefix}/api/`)) {
      req.url = req.url.replace(`${projectPrefix}/api/`, "/api/");
    }

    tanstackProxy.web(req, res, {
      target: `http://127.0.0.1:${port}`,
    });
  } catch (error) {
    console.error("[TanStack Handler Error]", error);

    if (!res.headersSent) {
      return res.status(500).send("Unable to load project");
    }

    if (!res.writableEnded) {
      res.end();
    }
  }
};
