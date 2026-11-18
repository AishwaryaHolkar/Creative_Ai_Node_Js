import { showLoader, getDynamicLoader, emitProjectReady } from "./events.js";

import { generateBuildPreview, buildFinalPrompt } from "./llm.js";

import { emitBotReply } from "./events.js";

import { persistConversationState } from "./persistence.js";

export async function runReadyPipeline(socket, ctx, action) {
  ctx.state.build = ctx.state.build || {};

  // Dynamic loader
  const preparing =
    action === "update_build"
      ? {
          message: "Updating your project...",
          duration: 1200,
        }
      : getDynamicLoader("preparing");

  showLoader(socket, preparing.message);

  // Generate latest preview
  const preview = await generateBuildPreview({
    state: ctx.state,
  });

  ctx.state.build.summary = preview.summary;

  ctx.state.build.features = preview.features;

  // Dynamic finalizing loader
  const finalizing =
    action === "update_build"
      ? {
          message: "Refreshing project preview...",
          duration: 1000,
        }
      : getDynamicLoader("finalizing");

  showLoader(socket, finalizing.message);

  // Build latest final prompt
  const finalPromptResult = await buildFinalPrompt(ctx.messages, ctx.state);

  console.log("Final Prompt Result:", finalPromptResult);

  const validModes = ["full_stack", "frontend_demo"];

  // Preserve initially selected frontend_demo
  let projectMode =
    ctx.state.projectMode === "frontend_demo"
      ? "frontend_demo"
      : validModes.includes(finalPromptResult?.projectMode)
        ? finalPromptResult.projectMode
        : ctx.state.projectMode || "frontend_demo";

  const finalPromptData = {
    prompt: finalPromptResult?.prompt || "",
    projectMode,
    assets: Array.isArray(finalPromptResult?.assets)
      ? finalPromptResult.assets
      : []
  };

  // Stringify complete object into finalPrompt
  const finalPrompt = JSON.stringify(finalPromptData);

  ctx.state.projectMode = projectMode;

  ctx.state.build = {
    ...ctx.state.build,
    finalPrompt,
    projectMode,
    prepared: true
  };

  console.log("Final Prompt String:", finalPrompt);
  console.log("Final Project Mode:", projectMode);

  // Persist latest build state
  await persistConversationState(socket, ctx.state);

  // Show preview only on first generation
  if (action === "prepare_build") {
    const features = Array.isArray(ctx.state.build.features)
      ? ctx.state.build.features
          .filter(Boolean)
          .map((feature) => `• ${feature}`)
      : [];

    const buildPreviewMessage = [
      "🚀 Your Project Summary is Ready",
      ctx.state.build.summary?.trim(),
      features.length ? "✨ Core Features" : "",
      ...features,
    ]
      .filter(Boolean)
      .join("\n\n");

    await emitBotReply(socket, ctx, buildPreviewMessage);
  }

  // Always emit latest project payload
  emitProjectReady(socket, ctx.state);
}
