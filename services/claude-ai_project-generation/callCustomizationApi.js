import axios from "axios";

const CLAUDE_CUSTOMIZATION_URL = `${process.env.PYTHON_API_BASE_URL}/api/ai/custom-agent`;

export async function callCustomizationApi(payload) {
  try {
    const formData = new FormData();

    Object.entries(payload || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        const serialized =
          typeof value === "object"
            ? JSON.stringify(value)
            : String(value);
        formData.append(key, serialized);
      }
    });

    console.log(`[Customization API DEBUG] Before sending request to Python:`, {
      endpointUrl: CLAUDE_CUSTOMIZATION_URL,
      projectPath: payload?.project_path,
      promptLength: payload?.prompt?.length || 0,
      fieldsBeingSent: Object.keys(payload || {}),
      isSnapshotPresent: !!payload?.projectSnapshot,
      isMemoryPresent: !!payload?.agentMemory,
      isExecutionPlanPresent: !!payload?.executionPlan,
      isConfirmedRequirementsPresent: !!payload?.confirmedRequirements,
      isSafeAssumptionsPresent: !!payload?.safeAssumptions
    });

    const response = await axios.post(CLAUDE_CUSTOMIZATION_URL, formData, {
      timeout: 60 * 1000 * 10,
      headers:
        typeof formData.getHeaders === "function" ? formData.getHeaders() : {},
    });

    console.log(`[Customization API DEBUG] After response:`, {
      httpStatus: response.status,
      success: response.data?.success ?? false,
      responseKeys: Object.keys(response.data || {}),
      changedFilesCount: response.data?.changedFiles?.length || response.data?.data?.changedFiles?.length || 0,
      error: response.data?.error || response.data?.message || null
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

    console.log(`[Customization API DEBUG] After response (Error):`, {
    httpStatus: error?.response?.status || null,
    success: false,
    errorMessage: upstreamMessage
  });

  const serviceError = new Error(
    isConnectionFailure
      ? `Node -> Python custom-agent API connection failed: ${upstreamMessage}`
      : `Node -> Python custom-agent API failed: ${upstreamMessage}`,
  );

    serviceError.statusCode =
      error?.response?.status || (isConnectionFailure ? 503 : 500);
    serviceError.data = error?.response?.data;

    console.error("callCustomizationApi error:", {
      source: "node_calling_python_customization_api",
      pythonApiUrl: CLAUDE_CUSTOMIZATION_URL,
      statusCode: serviceError.statusCode,
      message: serviceError.message,
      upstreamMessage,
      upstreamData: error?.response?.data || null,
      axiosCode: error?.code || null,
    });

    throw serviceError;
  }
}

