import axios from "axios";

const CLAUDE_REPAIR_BUILD_URL = `${process.env.PYTHON_API_BASE_URL}/api/ai/repairBuild`;

export async function callRepairBuildApi(payload) {
  try {
    console.log("callRepairBuildApi: sending request", {
      templatePublicId: payload?.templatePublicId || null,
      projectPath: payload?.project_path || null,
    });

    // const formData = new FormData();

    // Object.entries(payload || {}).forEach(([key, value]) => {
    //   if (value !== undefined && value !== null) {
    //     formData.append(key, String(value));
    //   }
    // });

    console.log(
      "callRepairBuildApi: formData payload",
      JSON.stringify(payload, null, 2),
    );

    // const response = await axios.post(CLAUDE_REPAIR_BUILD_URL, formData, {
    //   timeout: 60 * 1000 * 10,
    //   headers:
    //     typeof formData.getHeaders === "function" ? formData.getHeaders() : {},
    // });

    const response = await axios.post(CLAUDE_REPAIR_BUILD_URL, payload, {
      timeout: 16 * 60 * 1000, // 960 seconds
      headers: {
        "Content-Type": "application/json",
      },
    });

    console.log("callRepairBuildApi success:", {
      templatePublicId: payload?.templatePublicId || null,
      statusCode: response?.status || 200,
      success: response?.data || null,
    });

    return response.data;
  } catch (error) {
    const upstreamMessage =
      error?.response?.data?.message ||
      error?.response?.data?.error ||
      error?.message ||
      "Unknown Python API error";

    const isConnectionFailure =
      !error?.response &&
      (error?.code === "ECONNRESET" ||
        error?.code === "ECONNABORTED" ||
        /socket hang up/i.test(String(error?.message || "")));

    const serviceError = new Error(
      isConnectionFailure
        ? `Node -> Python repairBuild API connection failed: ${upstreamMessage}`
        : `Node -> Python repairBuild API failed: ${upstreamMessage}`,
    );

    serviceError.statusCode =
      error?.response?.status || (isConnectionFailure ? 503 : 500);
    serviceError.data = error?.response?.data;
    serviceError.templatePublicId = payload?.templatePublicId || null;

    console.error(
      "callRepairBuildApi error:",
      JSON.stringify(
        {
          source: "node_calling_python_repairBuild_api",
          pythonApiUrl: CLAUDE_REPAIR_BUILD_URL,
          templatePublicId: payload?.templatePublicId || null,
          statusCode: serviceError.statusCode,
          message: serviceError.message,
          upstreamMessage,
          upstreamData: error?.response?.data || null,
          axiosCode: error?.code || null,
        },
        null,
        2,
      ),
    );

    throw serviceError;
  }
}
