
import {
  getEmbedding
} from "../embeddingService.js";

import {
  cosineSimilarity
} from "../utils/cosineSimilarity.js";


export async function findBestImageWithEmbedding(
  keyword,
  images
) {

  console.log(
    "[EMBEDDING] Reranking..."
  );

  const queryEmbedding =
    await getEmbedding(
      keyword
    );

  let bestImage = null;
  let bestScore = -1;

  for (const image of images) {

    const imageEmbedding =
      await getEmbedding(
        image.tags || ""
      );

    const similarity =
      cosineSimilarity(
        queryEmbedding,
        imageEmbedding
      );

    // console.log({
    //   similarity,
    //   tags: image.tags
    // });

    if (
      similarity >
      bestScore
    ) {

      bestScore =
        similarity;

      bestImage =
        image;

    }

  }

  console.log(
    "[EMBEDDING] Winner:",
    {
      similarity:
        bestScore,
      tags:
        bestImage?.tags
    }
  );

  return bestImage;
}