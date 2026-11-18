import OpenAI from "openai";

import { capabilityPlannerTools } from "./capabilityPlannerTools.js";

import { executeCapabilityTool } from "./capabilityPlannerExecutor.js";

import { capabilityResolutionSchema } from "./capabilityPlannerSchema.js";

import { CAPABILITY_PLANNER_SYSTEM_PROMPT } from "./capabilityPlannerPrompt.js";

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

const DEFAULT_MODEL = "gpt-5.6-luna";

const MAX_TOOL_CALLS = 20;
const MAX_ROUNDS = 12;
const MAX_OUTPUT_TOKENS = 12000;

/**
 * Capability Planner Agent
 *
 * Uses OpenAI Responses API function calling.
 *
 * Flow:
 * Model -> Tool Call -> Node Executor
 *       -> Tool Result -> Model
 *       -> Final JSON
 */
export async function runCapabilityPlannerModel({
  systemPrompt,
  userPrompt,
  tools = capabilityPlannerTools,
  model = DEFAULT_MODEL,
  maxOutputTokens = MAX_OUTPUT_TOKENS,
  platformContext,
}) {
  const input = [
    {
      role: "user",
      content: userPrompt,
    },
  ];

  let totalToolCalls = 0;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const response = await client.responses.create({
      model,

      instructions: systemPrompt,

      input,

      tools,

      max_output_tokens: maxOutputTokens,

      store: false,
    });

    if (response.status === "incomplete") {
      throw new Error(
        `Capability Planner response incomplete: ${
          response.incomplete_details?.reason || "unknown reason"
        }`,
      );
    }

    if (response.status === "failed") {
      throw new Error("Capability Planner model request failed.");
    }

    const functionCalls = (response.output || []).filter(
      (item) => item.type === "function_call",
    );

    // No more tool calls: model has returned its final answer.
    if (functionCalls.length === 0) {
      const outputText = response.output_text;

      if (!outputText) {
        throw new Error("Capability Planner returned an empty final response.");
      }

      let parsedOutput;

      try {
        parsedOutput = JSON.parse(outputText);
      } catch {
        throw new Error("Capability Planner returned invalid JSON.");
      }

      const { error, value } = capabilityResolutionSchema.validate(
        parsedOutput,
        {
          abortEarly: false,
          convert: true,
          allowUnknown: false,
        },
      );

      if (error) {
        throw new Error(
          `Capability Planner output validation failed: ${error.details
            .map((item) => item.message)
            .join("; ")}`,
        );
      }

      return value;
    }

    totalToolCalls += functionCalls.length;

    if (totalToolCalls > MAX_TOOL_CALLS) {
      throw new Error("Capability Planner exceeded maximum tool calls.");
    }

    // Preserve the model's tool-call output items.
    input.push(...response.output);

    // Execute each requested tool on our Node.js backend.
    for (const call of functionCalls) {
      let args;

      try {
        args = JSON.parse(call.arguments || "{}");
      } catch {
        throw new Error(`Invalid arguments for tool: ${call.name}`);
      }

      let result;

      try {
        result = await executeCapabilityTool(call.name, args, {
          platformContext,
        });
      } catch (error) {
        // Return tool errors to the model so it can recover.
        result = {
          success: false,
          error: error.message,
        };
      }

      input.push({
        type: "function_call_output",
        call_id: call.call_id,
        output: JSON.stringify(result),
      });
    }
  }

  throw new Error(
    `Capability Planner exceeded maximum rounds (${MAX_ROUNDS}).`,
  );
}
