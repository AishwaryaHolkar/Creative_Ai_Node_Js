function normalizeResponse(response = {}) {
  return {
    replyType:
      response.replyType ||
      "message",

    message:
      response.message ||
      null,

    options:
      Array.isArray(response.options)
        ? response.options
        : [],

    questions:
      Array.isArray(response.questions)
        ? response.questions.map((question) => ({
          questionId:
            question?.questionId ||
            null,

          message:
            question?.message ||
            null,

          options:
            Array.isArray(question?.options)
              ? question.options.map((option) => ({
                id:
                  option?.id ||
                  null,

                label:
                  option?.label ||
                  null
              }))
              : []
        }))
        : [],

    questionId:
      response.questionId ||
      null,

    pendingQuestion:
      response.pendingQuestion ||
      null,

    activeRequest:
      response.activeRequest ||
      null,

    readyForCustomize:
      Boolean(
        response.readyForCustomize
      ),

    completedRequest:
      response.completedRequest ||
      null,

    attachments:
      Array.isArray(response.attachments)
        ? response.attachments
        : [],

    summary:
      response.summary ||
      null
  };
}


export function emitCustomizationResponse(
  socket,
  response
) {

  if (!socket) {
    return;
  }

  const payload =
    normalizeResponse(
      response
    );

  // console.log(
  //     "[Customize DEBUG] EMITTING customizationResponse:",
  //     JSON.stringify(response, null, 2)
  // );

  socket.emit(
    "customizationResponse",
    payload
  );
}


export function emitCustomizationError(
  socket,
  message,
  details = null
) {

  if (!socket) {
    return;
  }

  socket.emit(
    "customizationError",
    {
      message:
        message ||
        "Customization request failed.",

      details
    }
  );
}


export function emitCustomizationReady(
  socket,
  request
) {

  if (!socket) {
    return;
  }

  socket.emit(
    "customizationReady",
    {
      requestId:
        request?.requestId ||
        null,

      request:
        request || null
    }
  );
}