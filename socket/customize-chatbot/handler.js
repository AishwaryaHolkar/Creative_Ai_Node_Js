// socket/customize-chatbot/handler.js

import {
    getSocketConversationId,
    getContextByConversationId
} from "./state.js";

import {
    persistCustomizationMessage,
    resumeCustomizationConversation
} from "./persistence.js";

import {
    processCustomizationMessage
} from "./flow.js";


function normalizeString(value) {
    if (typeof value !== "string") {
        return null;
    }

    const normalized = value.trim();

    return normalized
        ? normalized
        : null;
}


function normalizeCustomizationInput(input = {}) {
    return {

        requestId:
            normalizeString(
                input.requestId
            ),

        templatePublicId:
            normalizeString(
                input.templatePublicId
            ),

        type:
            normalizeString(
                input.type
            ) || "customization-message",

        message:
            normalizeString(
                input.message
            ),

        elements:
            Array.isArray(input.elements)
                ? input.elements
                : [],

        attachments:
            Array.isArray(input.attachments)
                ? input.attachments
                : [],

        optionId:
            normalizeString(
                input.optionId
            ),

        optionLabel:
            normalizeString(
                input.optionLabel
            ) ||
            normalizeString(
                input.label
            ),

        questionId:
            normalizeString(
                input.questionId
            ),

        answers:
            Array.isArray(input.answers)
                ? input.answers.map((answer) => ({
                    questionId:
                        normalizeString(
                            answer?.questionId
                        ),

                    optionId:
                        normalizeString(
                            answer?.optionId
                        ),

                    optionLabel:
                        normalizeString(
                            answer?.optionLabel
                        )
                }))
                : [],
    };
}


function validateCustomizationInput(input) {


    const hasAnswers =
        Array.isArray(input?.answers) &&
        input.answers.length > 0;

    const hasMessage =
        Boolean(input.message);

    const hasElements =
        Array.isArray(input.elements) &&
        input.elements.length > 0;

    const hasOption =
        input.type === "option-selection" &&
        Boolean(
            input.optionId ||
            input.optionLabel
        );

    const hasQuestionAnswer =
        input.type === "question-answer" &&
        Boolean(input.message);

    const hasAttachments =
        Array.isArray(input.attachments) &&
        input.attachments.length > 0;

    if (
        !hasMessage &&
        !hasElements &&
        !hasAnswers &&
        !hasOption &&
        !hasQuestionAnswer &&
        !hasAttachments
    ) {
        return {
            valid: false,

            message:
                "Please provide a customization message or select an element."
        };
    }

    return {
        valid: true
    };
}


export function registerCustomizeHandlers(socket) {

    /*
     * ONE frontend event only:
     *
     * customizationMessage
     */
    socket.on(
        "customizationMessage",
        async (rawInput = {}) => {

            try {

                // console.log(
                //     "[Customize Chatbot] Incoming message:",
                //     rawInput
                // );


                /*
                 * ----------------------------------------
                 * 1. Normalize input
                 * ----------------------------------------
                 */
                const input =
                    normalizeCustomizationInput(
                        rawInput
                    );


                /*
                 * ----------------------------------------
                 * 2. Validate input
                 * ----------------------------------------
                 */
                const validation =
                    validateCustomizationInput(
                        input
                    );

                if (!validation.valid) {

                    socket.emit(
                        "customizationError",
                        {
                            message:
                                validation.message
                        }
                    );

                    return;
                }


                /*
                 * ----------------------------------------
                 * 3. Get current conversation/context
                 * ----------------------------------------
                 */
                let conversationId =
                    getSocketConversationId(
                        socket
                    );

                let context =
                    conversationId
                        ? getContextByConversationId(
                            conversationId
                        )
                        : null;


                // console.log(
                //     "[Customize DEBUG] Conversation:",
                //     {
                //         conversationId,
                //         hasContext:
                //             Boolean(context),
                //         templatePublicId:
                //             input.templatePublicId
                //     }
                // );


                /*
                 * ----------------------------------------
                 * 4. Create/resume conversation
                 * ----------------------------------------
                 *
                 * If the socket has no valid runtime
                 * context, this is either:
                 *
                 * - first message
                 * - stale localStorage conversation ID
                 *
                 * In both cases, use the templatePublicId
                 * from this message.
                 */
                if (!context) {

                    if (
                        !input.templatePublicId
                    ) {

                        socket.emit(
                            "customizationError",
                            {
                                message:
                                    "templatePublicId is required."
                            }
                        );

                        return;
                    }

                console.log("resumeCustomizationConversation");
                    context =
                        await resumeCustomizationConversation(
                            socket,
                            null,
                            input.templatePublicId
                        );


                    conversationId =
                        getSocketConversationId(
                            socket
                        );


                    context =
                        conversationId
                            ? getContextByConversationId(
                                conversationId
                            )
                            : context;


                    if (
                        !conversationId ||
                        !context
                    ) {

                        socket.emit(
                            "customizationError",
                            {
                                message:
                                    "Failed to initialize customization conversation."
                            }
                        );

                        return;
                    }


                    console.log(
                        "[Customize Chatbot] New conversation ready:"
                        // {
                        //     conversationId,
                        //     templatePublicId:
                        //         input.templatePublicId
                        // }
                    );
                }


                /*
                 * ----------------------------------------
                 * 6. Build user message content
                 * ----------------------------------------
                 */
                let content =
                    input.message ||
                    input.optionLabel ||
                    null;


                if (
                    !content &&
                    input.elements.length > 0
                ) {
                    content =
                        "Element customization request";
                }


                /*
                 * ----------------------------------------
                 * 7. Persist user message
                 * ----------------------------------------
                 */
                if (content) {

                    // console.log(
                    //     "[Customize DEBUG] Before processCustomizationMessage",
                    //     {
                    //         conversationId,
                    //         hasContext: Boolean(
                    //             getContextByConversationId(
                    //                 conversationId
                    //             )
                    //         )
                    //     }
                    // );

                    await persistCustomizationMessage(
                        socket,
                        {
                            role:
                                "user",

                            content,

                            requestId:
                                input.requestId || null,

                            replyType:
                                "message",

                            questionId:
                                input.questionId,

                            options:
                                [],

                            attachments:
                                input.attachments,

                            elementContext:
                                input.elements
                        }
                    );
                }


                console.log("after persist ");
                console.log("[CUSTOMIZE STATE] INPUT", {
                    type: input.type,
                    requestId: input.requestId,
                    message: input.message,
                    elements: input.elements,
                    answers: input.answers,
                    attachments: input.attachments?.length || 0
                });

                /*
                 * ----------------------------------------
                 * 8. Send to customization flow
                 * ----------------------------------------
                 */
                await processCustomizationMessage(
                    socket,
                    {
                        conversationId,

                        templatePublicId:
                            input.templatePublicId,

                        type:
                            input.type,

                        message:
                            input.message,

                        elements:
                            input.elements,

                        attachments:
                            input.attachments,

                        optionId:
                            input.optionId,

                        optionLabel:
                            input.optionLabel,

                        questionId:
                            input.questionId,

                        answers:
                            input.answers
                    }
                );


            } catch (error) {

                console.error(
                    "[Customize Chatbot] Message handler failed:",
                    error
                );

                socket.emit(
                    "customizationError",
                    {
                        message: error.message || "Failed to process customization request. Please try again."
                    }
                );
            }

        }
    );

    socket.on(
    "resumeCustomizationConversation",
    async ({
        conversationId
    } = {}) => {

        try {

            console.log(
                "[Customize Chatbot] RESUME REQUEST:",
                conversationId
            );

            if (!conversationId) {
                socket.emit(
                    "customizationError",
                    {
                        message:
                            "conversationId is required."
                    }
                );

                return;
            }

            await resumeCustomizationConversation(
                socket,
                conversationId
            );

        } catch (error) {

            console.error(
                "[Customize Chatbot] Resume failed:",
                error
            );

            socket.emit(
                "customizationError",
                {
                    message:
                        "Failed to resume customization conversation."
                }
            );
        }
    }
);
}