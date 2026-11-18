function normalizeString(value) {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();

  return normalized || null;
}


function normalizeOptions(options) {
  if (!Array.isArray(options)) {
    return [];
  }

  return options
    .map((option) => ({
      id: normalizeString(option?.id),
      label: normalizeString(option?.label)
    }))
    .filter(
      (option) =>
        option.id &&
        option.label
    );
}

function normalizeQuestions(questions) {

  if (!Array.isArray(questions)) {
    return [];
  }

  return questions
    .map((question) => {

      if (
        !question ||
        typeof question !== "object"
      ) {
        return null;
      }

      const questionId =
        normalizeString(
          question.questionId ||
          question.id
        );

      const message =
        normalizeString(
          question.message
        );

      const options =
        normalizeOptions(
          question.options
        );

      if (
        !questionId ||
        !message ||
        options.length === 0
      ) {
        return null;
      }

      return {
        questionId,
        message,
        options
      };
    })
    .filter(Boolean);
}


function normalizePendingQuestion(
  question
) {
  if (
    !question ||
    typeof question !== "object"
  ) {
    return null;
  }

  const id =
    normalizeString(question.id);

  const type =
    normalizeString(question.type);

  if (!id || !type) {
    return null;
  }

  return {
    id,
    type
  };
}


export function normalizeCustomizationResponse(
  rawResponse
) {

  const response =
    rawResponse &&
      typeof rawResponse === "object"
      ? rawResponse
      : {};


  let replyType =
    normalizeString(
      response.replyType
    ) || "message";


  const allowedReplyTypes = [
    "message",
    "question",
    "options"
  ];


  if (
    !allowedReplyTypes.includes(
      replyType
    )
  ) {
    replyType = "message";
  }


  const options =
    normalizeOptions(
      response.options
    );

  const questions =
    normalizeQuestions(
      response.questions
    );


  const pendingQuestion =
    normalizePendingQuestion(
      response.pendingQuestion
    );


  /*
   * Options response must actually
   * contain options.
   */
  if (
    replyType === "options" &&
    options.length === 0 &&
    questions.length === 0
  ) {
    replyType = "question";
  }


  /*
   * Question response should have
   * a pending question.
   */
  let questionId =
    normalizeString(
      response.questionId
    );


  if (
    replyType === "question" &&
    !questionId &&
    pendingQuestion
  ) {
    questionId =
      pendingQuestion.id;
  }


  /*
   * If no question is actually pending,
   * don't expose a stale question.
   */
  const normalizedPendingQuestion =
    replyType === "question" ||
      replyType === "options"
      ? pendingQuestion
      : null;


  return {

    replyType,

    message:
      normalizeString(
        response.message
      ),

    options,

    questions,

    questionId,

    pendingQuestion:
      normalizedPendingQuestion,

    activeRequest:
      response.activeRequest &&
        typeof response.activeRequest === "object"
        ? response.activeRequest
        : null,

    readyForCustomize:
      response.readyForCustomize === true,

    completedRequest:
      response.completedRequest &&
        typeof response.completedRequest === "object"
        ? response.completedRequest
        : null
  };
}