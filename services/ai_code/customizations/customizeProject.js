import {
  buildCustomizationSystemPrompt,
  buildCustomizationUserPrompt
} from "./prompts/customizationPrompts.js";


import {
  StreamingFileWriter
} from "../core/artifactEmitter.js";


const CUSTOMIZATION_MODEL_ID =
  "gpt-5.6-terra";

const MAX_OUTPUT_TOKENS =
  16000;


export async function customizeProject({
  projectId,

  projectPath,

  userRequest,

  customizationTier = null,

  elements = [],

  attachments = [],

  analyzerContext = null,

  projectContext,

  streamLLM,
}) {

  /*
   * ---------------------------------------------------------
   * VALIDATION
   * ---------------------------------------------------------
   */

  if (!projectId) {
    throw new Error(
      "projectId is required"
    );
  }


  if (!projectPath) {
    throw new Error(
      "projectPath is required"
    );
  }


  if (
    !userRequest &&
    elements.length === 0 &&
    attachments.length === 0
  ) {

    throw new Error(
      "Customization requires a user request, selected elements, or attachments"
    );
  }


  if (!projectContext) {
    throw new Error(
      "projectContext is required"
    );
  }


  if (
    typeof streamLLM !== "function"
  ) {

    throw new Error(
      "OpenAI stream function is required"
    );
  }


  /*
   * ---------------------------------------------------------
   * RELEVANT SOURCE FILES
   * ---------------------------------------------------------
   */

  const sourceFiles =
    projectContext.relevantFiles || [];


  if (!sourceFiles.length) {
    throw new Error(
      "No relevant source files found for customization"
    );
  }


  /*
   * ---------------------------------------------------------
   * ALLOWED FILE PATHS
   * ---------------------------------------------------------
   */



  try {

    /*
     * -------------------------------------------------------
     * BUILD PROMPTS
     * -------------------------------------------------------
     */

    const systemPrompt =
      buildCustomizationSystemPrompt();


    const userPrompt =
      buildCustomizationUserPrompt({

        userRequest,

        elements,

        attachments,

        analyzerContext,

        projectContext,

        sourceFiles
      });


    /*
     * -------------------------------------------------------
     * CUSTOMIZATION WITH RETRY
     * -------------------------------------------------------
     *
     * Attempt 1
     *    ↓
     * truncated?
     *    ↓ yes
     * Attempt 2
     *    ↓
     * truncated?
     *    ↓ yes
     * throw error
     */

    let attempt = 1;

    let attemptResult;


    while (attempt <= 2) {

      attemptResult =
        await runCustomizationAttempt({
          projectPath,
          systemPrompt,
          userPrompt,
          streamLLM
        });


      if (
        !attemptResult.finishResult.truncated
      ) {

        break;
      }


      console.warn(
        `⚠️ Customization truncated. Retrying (${attempt}/2)`
      );


      attempt++;
    }


    /*
     * -------------------------------------------------------
     * FINAL RESULT FROM LAST ATTEMPT
     * -------------------------------------------------------
     */

    const writer =
      attemptResult.writer;


    const finishResult =
      attemptResult.finishResult;


    /*
     * -------------------------------------------------------
     * BOTH ATTEMPTS FAILED
     * -------------------------------------------------------
     */

    if (
      finishResult.truncated
    ) {

      throw new Error(
        `Customization response was truncated while writing ${finishResult.filePath ||
        "a file"
        }`
      );
    }


    /*
     * -------------------------------------------------------
     * CHANGED FILES
     * -------------------------------------------------------
     */

    const changedFiles =
      writer.filesWritten.map(
        (file) =>
          file.path
      );


    /*
     * -------------------------------------------------------
     * RESULT
     * -------------------------------------------------------
     */

    return {

      success:
        true,

      projectId,

      changedFiles,

      changes:
        writer.filesWritten,

      summary:
        finishResult.summary || {

          summary:
            changedFiles.length > 0
              ? "Project customization completed"
              : "No file changes were required",

          changes:
            []
        }
    };


  } catch (error) {

    throw error;
  }
}


/*
 * ---------------------------------------------------------
 * SINGLE CUSTOMIZATION ATTEMPT
 * ---------------------------------------------------------
 */

async function runCustomizationAttempt({
  projectPath,
  systemPrompt,
  userPrompt,
  streamLLM

}) {

  /*
   * Fresh writer for every attempt.
   *
   * This is important because a truncated
   * attempt must not pollute the retry.
   */

  const writer =
    new StreamingFileWriter(
      projectPath
    );

  writer.setAllowOverwrite(
    true
  );


  try {

    await streamLLM({

      model:
        CUSTOMIZATION_MODEL_ID,

      systemPrompt,

      userPrompt,

      maxOutputTokens:
        MAX_OUTPUT_TOKENS,

      onChunk:
        (chunk) => {

          writer.feed(
            chunk
          );


          /*
           * Stop stream if duplicate
           * file blocks are detected.
           */

          return !writer.duplicateDetected;
        }
    });


    const finishResult =
      writer.finish();


    return {

      writer,

      finishResult
    };


  } finally {
    writer.setAllowOverwrite(false);
  }
}