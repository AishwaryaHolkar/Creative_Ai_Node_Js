import { generateLLMResponse }
    from "../utils/llmCall.js";


function extractJson(text) {

    const match =
        text.match(
            /\{[\s\S]*\}/
        );

    if (!match) {
        throw new Error(
            "No JSON found"
        );
    }

    return JSON.parse(
        match[0]
    );
}

export async function findBestImageWithLLM(
    keyword,
    candidates
) {

    try {

        const items =
            candidates
                .map(
                    (item, index) =>
                        `${index + 1}. ${item.tags}`
                )
                .join("\n");

        const response =
            await generateLLMResponse({
                systemPrompt: `
You are an image reranking engine.

Your task is to select the candidate image
that best matches the search request.

Prefer:
- exact subject matches
- exact objects
- exact scenes
- exact products

Avoid:
- generic matches
- loosely related matches
- images matching only one keyword

Return ONLY valid JSON.

{
  "winner": 1,
  "reason": "short explanation"
}`,

                userPrompt: `
Keyword:
${keyword}

Candidate Images:

${items}

Select the image that best matches the keyword.
`,

                model: "gpt-5.6-luna",
                maxOutputTokens: 100

            });

        console.log(
            "[LLM RERANK RESPONSE]",
            response
        );

        const parsed =
            extractJson(
                response
            );

        const winnerIndex =
            Number(parsed.winner) - 1;

        return (
            candidates[winnerIndex] ||
            candidates[0]
        );

    } catch (err) {

        console.error(
            "[LLM RERANK FAILED]",
            err.message
        );

        return candidates[0];
    }
}