// socket/customize-chatbot/request-boundary.js

import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const REQUEST_BOUNDARY_MODEL =
  process.env.CUSTOMIZATION_REQUEST_BOUNDARY_MODEL ||
  process.env.CHAT_MODEL ||
  "gpt-4o-mini";


function buildRequestBoundaryPrompt({
  activeRequest,
  pendingQuestion,
  incomingRequest
}) {

  return `
You are a request boundary classifier for a customization chatbot.

Determine whether the incoming user turn CONTINUES the current active request
or starts a NEW request.

Return ONLY:

{
  "requestAction": "CONTINUATION"
}

or

{
  "requestAction": "NEW_REQUEST"
}


CURRENT ACTIVE REQUEST:
${JSON.stringify(activeRequest || null, null, 2)}

CURRENT PENDING QUESTION:
${JSON.stringify(pendingQuestion || null, null, 2)}

INCOMING USER TURN:
${JSON.stringify(incomingRequest || null, null, 2)}

-----------------------------
CORE RULE:

A pending question has the highest priority.

If CURRENT PENDING QUESTION exists, assume the incoming turn is an answer
to that question unless the user explicitly abandons the current request
and starts a different customization.

Short or incomplete answers MUST still be treated as CONTINUATION.

------------------------------
PENDING QUESTION EXAMPLES:

If the assistant asked:

"How would you like to provide the image?"

User:
"keyboard image"

=> CONTINUATION

If the assistant asked:

"Describe the image you want."

User:
"keyboard"

=> CONTINUATION

If the assistant asked:

"Which image should be used?"

User:
"product keyboard"

=> CONTINUATION

If the assistant asked:

"Upload the image."

User attaches an image.

=> CONTINUATION


IMPORTANT:

Do NOT require the user to repeat the full request.

Do NOT require the incoming message to contain the original
customization instruction.

Do NOT classify a short answer as NEW_REQUEST.

Do NOT use requestId alone to determine the boundary.

Do NOT use message type alone to determine the boundary.

Do NOT treat a missing/different requestId as NEW_REQUEST.

Do NOT treat empty elements as NEW_REQUEST.


---------------------------------
ELEMENT SELECTION BOUNDARY:

If the incoming turn contains a newly selected element
that is different from the element(s) in the CURRENT ACTIVE REQUEST,
treat it as NEW_REQUEST.

A new element selection means the user has started
a separate customization, even if the instruction is similar
or refers to "change this".

Examples:

CURRENT ACTIVE REQUEST:
{
  "elements": [
    { "id": "HomePage_151_16" }
  ]
}

INCOMING:
{
  "elements": [
    { "id": "HomePage_154_14" }
  ],
  "message": "change this to faraz"
}

=> NEW_REQUEST


If the incoming element selection is the SAME element
and the user is providing clarification, additional value,
attachment, or answering a pending question:

=> CONTINUATION


If incoming elements are absent, do not use element absence alone
to determine NEW_REQUEST. Use the conversation context.


-------------------------------
EXPLICIT NEW REQUEST:

Return NEW_REQUEST only if the user clearly abandons the current request
and starts a different customization.

Examples:

Assistant:
"Which image should be used?"

User:
"Forget that. Change the navbar to black."

=> NEW_REQUEST

Assistant:
"Describe the image."

User:
"Instead, change the hero heading to Hello."

=> NEW_REQUEST


OPTION SELECTION:

If an option is answering the current pending question,
return CONTINUATION.

ATTACHMENT:

If an attachment is answering the current pending question,
return CONTINUATION.

CLARIFICATION:

If the user is providing additional information for the current request,
return CONTINUATION.

--------------------------------------
NO PENDING QUESTION:

If incomingRequest contains a newly selected/different element,
=> NEW_REQUEST.

If incomingRequest targets the same element and clearly continues
the same customization,
=> CONTINUATION.

If there is no element information, infer from the active request
and message meaning.

---------------------------------------
FINAL DECISION PRIORITY:

1. Pending question exists + incoming answers it
   => CONTINUATION

2. Pending question exists + incoming is short/partial answer
   => CONTINUATION

3. Pending question exists + explicit abandonment + different request
   => NEW_REQUEST

4. No pending question + same customization
   => CONTINUATION

5. No pending question + clearly different customization
   => NEW_REQUEST


EXACT EXAMPLE:

CURRENT ACTIVE REQUEST:
{
  "optionId": "ai",
  "optionLabel": "Let AI choose one"
}

CURRENT PENDING QUESTION:
{
  "id": "q_image_description",
  "type": "text"
}

INCOMING USER TURN:
{
  "message": "keyboard image"
}

RESULT:
{
  "requestAction": "CONTINUATION"
}


Return ONLY valid JSON.
`;
}


export async function classifyRequestBoundary({
  activeRequest,
  pendingQuestion,
  incomingRequest
}) {

  const prompt =
    buildRequestBoundaryPrompt({
      activeRequest,
      pendingQuestion,
      incomingRequest
    });


  const response =
    await openai.chat.completions.create(
      {
        model:
          REQUEST_BOUNDARY_MODEL,

        messages: [
          {
            role: "system",
            content: prompt
          }
        ],

        response_format: {
          type: "json_object"
        },

        temperature: 0
      },
      {
        timeout: 30000
      }
    );


  const content =
    response?.choices?.[0]?.message?.content;


  if (!content) {
    throw new Error(
      "Request boundary classifier returned an empty response."
    );
  }


  let parsed;

  try {

    parsed =
      JSON.parse(content);

  } catch (error) {

    console.error(
      "[Request Boundary] JSON parse error:",
      error
    );

    throw new Error(
      "Request boundary classifier returned invalid JSON."
    );
  }


  if (
    parsed?.requestAction !==
      "NEW_REQUEST" &&
    parsed?.requestAction !==
      "CONTINUATION"
  ) {

    throw new Error(
      "Request boundary classifier returned an invalid requestAction."
    );
  }


  return {
    requestAction:
      parsed.requestAction
  };
}