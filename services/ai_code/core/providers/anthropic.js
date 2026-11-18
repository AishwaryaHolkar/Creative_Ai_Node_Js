import Anthropic from "@anthropic-ai/sdk";
import dotenv from "dotenv";

dotenv.config();

const client = new Anthropic({
    apiKey: process.env.ANTHROPIC_API_KEY,
});

export async function generate({
    model,
    systemPrompt,
    userPrompt,
    maxOutputTokens = 50000,
}) {
    console.log("Claude request started...");
    const start = Date.now();
    const response = await client.messages.create({
        model,
        system: systemPrompt,
        max_tokens: maxOutputTokens,
        messages: [
            {
                role: "user",
                content: userPrompt,
            },
        ],
    });

    console.log("Claude completed in", Date.now() - start, "ms");

    const text = response.content
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("");

    return text;
}

export async function stream({
    systemPrompt,
    userPrompt,
    onChunk = () => { },
    model = "claude-sonnet-5",
    maxOutputTokens = 50000,
}) {
    let fullText = "";

    console.log("streamClaude: opening stream", {
        model,
        maxOutputTokens,
    });

    const stream = await client.messages.stream({
        model,
        system: systemPrompt,
        max_tokens: maxOutputTokens,
        messages: [
            {
                role: "user",
                content: userPrompt,
            },
        ],
    });

    for await (const event of stream) {
        

        if (event.type === "content_block_delta" && event.delta.type === "text_delta") {
            
            fullText += event.delta.text;

            const shouldContinue = onChunk(event.delta.text);

            if (shouldContinue === false) {
                console.log("Generation stopped by writer");

                await stream.abort();

                return fullText;
            }
        }
    }

    await stream.finalMessage();

    console.log("streamClaude: stream completed", {
        chars: fullText.length,
    });

    return fullText;
}
