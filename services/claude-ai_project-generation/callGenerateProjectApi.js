import axios from "axios";
import { getIO } from "../../index.js";
import { updateProjectGenerationJobMeta } from "../../models/projectGenerationJob.model.js";

const CLAUDE_PROJECT_GENERATION_URL =
  `${process.env.PYTHON_API_BASE_URL}/projects/generate`;
const PAGE_CREATED_EVENT_DELAY_MS = 2000;
const PAGES_GENERATION_COMPLETE_EVENT = "pages-generation-complete";

export async function callGenerateProjectApi(payload) {
  try {
    console.log("callGenerateProjectApi: sending request", {
      templatePublicId: payload?.project_uuid || null,
    });
    const formData = new FormData();

    Object.entries(payload || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    });

    const response = await axios.post(
      CLAUDE_PROJECT_GENERATION_URL,
      formData,
      {
        timeout: 60 * 1000 * 10, // 10 mins
        headers:
          typeof formData.getHeaders === "function"
            ? formData.getHeaders()
            : {},
      },
    );

    // if (payload?.jobId && payload?.userId) {
    //   await updateProjectGenerationJobMeta(payload.jobId, payload.userId, {
    //     pages: uniqueGeneratedPages,
    //   });
    // }

    console.log(
      "generateProject API:",
      response.status,
      response.data?.success
    );

    // const io = getIO();

    // const generatedPages = (
    //   response?.data.file_writer_logs || []
    // )
    //   .filter((x) => {
    //     const msg = x?.message || "";

    //     return (
    //       msg.startsWith("Written:") &&
    //       msg.includes("src/pages/")
    //     );
    //   })
    //   .map((x) => {
    //     const match = x.message.match(
    //       /src\/pages\/([^ ]+)/
    //     );

    //     return match ? match[1] : null;
    //   })
    //   .filter(Boolean);
    // const uniqueGeneratedPages = [...new Set(generatedPages)];

    // for (const page of uniqueGeneratedPages) {
    //   io.to(payload.inquiryPublicId).emit(
    //     "page-created",
    //     { page }
    //   );

    //   await new Promise((r) =>
    //     setTimeout(r, PAGE_CREATED_EVENT_DELAY_MS)
    //   );
    // }

    // io.to(payload.inquiryPublicId).emit(PAGES_GENERATION_COMPLETE_EVENT, {
    //   totalPages: uniqueGeneratedPages.length,
    //   completed: true,
    // });



    // return {
    //   ...response.data,
    //   generatedPages: uniqueGeneratedPages,
    // };

    return {
      success: response.data?.success === true,
      message: response.data?.message,
      projectId: response.data?.project_id,
      pid: response.data?.pid,
      logFile: response.data?.log_file
    };

  } catch (error) {
    const upstreamMessage =
      error?.response?.data?.message ||
      error?.response?.data?.error ||
      error?.message ||
      "Unknown Python API error";

    const isConnectionFailure =
      !error?.response &&
      (
        error?.code === "ECONNRESET" ||
        error?.code === "ECONNABORTED" ||
        /socket hang up/i.test(String(error?.message || ""))
      );

    const serviceError = new Error(
      isConnectionFailure
        ? `Node -> Python generateProject API connection failed: ${upstreamMessage}`
        : `Node -> Python generateProject API failed: ${upstreamMessage}`,
    );

    serviceError.statusCode =
      error?.response?.status || (isConnectionFailure ? 503 : 500);
    serviceError.data = error?.response?.data;
    serviceError.templatePublicId = payload?.project_uuid || null;

    console.error("callGenerateProjectApi error:", {
      source: "node_calling_python_generateProject_api",
      pythonApiUrl: CLAUDE_PROJECT_GENERATION_URL,
      templatePublicId: payload?.project_uuid || null,
      statusCode: serviceError.statusCode,
      message: serviceError.message,
      upstreamMessage,
      upstreamData: error?.response?.data || null,
      axiosCode: error?.code || null,
    });

    throw serviceError;
  }
}
