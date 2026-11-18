import dotenv from "dotenv";
dotenv.config();

import { generateFullStackApp } from "../services/ai_code/full_stack_generation/tanstack_generation_pipeline.js";

// ========================================
// TEST CONFIGURATION
// ========================================

const testConfig = {
  userPrompt: `
Build Dell, a premium full-stack online marketplace where people can discover, explore, and purchase products from independent sellers. Include advanced search, categories, collections, rich product pages, seller profiles, wishlists, secure checkout, messaging, reviews, ratings, order tracking, and account management. Sellers should be able to sign up and start selling immediately, and the marketplace should charge sellers a fee for each listing. Use a Modern Heirloom color direction and focus on a clean, premium experience with scalable design, high usability, and smooth user interactions.
  `,

  jobId: "TEST_JOB_112",

  templateInfo: {
    publicTemplateId: "test_tanstack_012",
    inquiryPublicId: "37fdcab7-4e3a-4a71-91bb-83d7ccf1a766",
    userId: "236",
    variation: 1,
    previewId: "testpreview001",
  },
};

// ========================================
// RUN GENERATION
// ========================================

async function runTest() {
  console.log("\n=================================");
  console.log("FULL STACK GENERATION TEST");
  console.log("=================================\n");

  console.log("Inquiry ID:", testConfig.templateInfo.inquiryPublicId);
  console.log("Job ID:", testConfig.jobId);
  console.log("Template ID:", testConfig.templateInfo.publicTemplateId);
  console.log("Preview ID:", testConfig.templateInfo.previewId);

  console.log("\nStarting generation...\n");

  const startedAt = Date.now();

  try {
    const result = await generateFullStackApp(
      testConfig.userPrompt,
      testConfig.jobId,
      testConfig.templateInfo
    );

    const duration = (
      (Date.now() - startedAt) / 1000
    ).toFixed(2);

    console.log("\n=================================");
    console.log("GENERATION SUCCESS");
    console.log("=================================");

    console.log("Success:", result.success);
    console.log("Project Path:", result.projectPath);
    console.log("Template ID:", result.templateId);
    console.log("Variation:", result.variation);
    console.log("Generated Pages:", result.generatedPages);
    console.log("Duration:", `${duration} seconds`);

    console.log("\nBackend Validation: Successful");
    console.log("Frontend CodeGen: Completed");

  } catch (error) {
    const duration = (
      (Date.now() - startedAt) / 1000
    ).toFixed(2);

    console.error("\n=================================");
    console.error("GENERATION FAILED");
    console.error("=================================");

    console.error("Error:", error.message);
    console.error("Duration:", `${duration} seconds`);

    if (error.backendValidation) {
      console.error(
        "\nFailed Step:",
        error.backendValidation.failedStep
      );

      console.error(
        "\nBackend Validation Errors:"
      );

      console.error(
        JSON.stringify(
          error.backendValidation.errors,
          null,
          2
        )
      );
    }

    process.exitCode = 1;
  }
}

runTest();