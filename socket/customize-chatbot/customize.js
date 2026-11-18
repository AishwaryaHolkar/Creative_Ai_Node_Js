import axios from "axios";

export async function executeCustomization({
    socket,
    conversationId,
    request,
    resolvedCustomization,
    context,
    projectId
}) {


    try {

        const response =
            await axios.post(
                `${process.env.CUSTOMIZE_API_URL}/project/${projectId}/customize`,

                {
                    requestId:
                        request?.requestId || null,

                    resolvedInstruction:
                        resolvedCustomization?.resolvedInstruction ||
                        null,

                     customizationTier:
                        resolvedCustomization?.customizationTier ||
                        null,

                    elements:
                        request?.elements || [],

                    attachments:
                        request?.attachments || []
                },

                {
                    headers: {
                        "Content-Type":
                            "application/json"
                    },

                    timeout: 10 * 60 * 1000
                }
            );

            // console.log("Result after custimzatrion api hit", response.data);

        return response.data;

    } catch (error) {

        console.error(
            "[Customize Chatbot] Customization API failed:",
            {
                conversationId,

                requestId:
                    request?.requestId,

                projectId,

                status:
                    error?.response?.status ||
                    null,

                response:
                    error?.response?.data ||
                    null,

                message:
                    error?.message ||
                    error
            }
        );

        throw error;
    }
}