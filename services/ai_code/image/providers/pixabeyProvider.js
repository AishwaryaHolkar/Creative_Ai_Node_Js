import axios from "axios";

import {
  getEmbedding
} from "../embeddingService.js";

import {
  cosineSimilarity
} from "../utils/cosineSimilarity.js";

import {
  findBestImageWithLLM
} from "../utils/findBestImageWithLLM.js";

import dotenv from "dotenv";
dotenv.config();

async function findBestImageWithEmbedding(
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

export async function search(keyword) {
  try {
    console.log(
      "Starting New Searching Pixabay-------:",
      keyword
    );

    console.log(
      "PIXABAY:",
      JSON.stringify(
        process.env.PIXABAY_API_KEY
      )
    );

    const response = await axios.get(
      "https://pixabay.com/api/",
      {
        params: {
          key:
            process.env.PIXABAY_API_KEY,
          q: keyword,
          image_type: "photo",
          per_page: 20,

          safesearch: true
        }
      }
    );

    const images =
      response?.data?.hits || [];

    console.log(
      "Images found:",
      images.length
    );

    if (!images.length) {
      return null;
    }

    const candidates =
      images.map(image => {

        const uniqueTags = [
          ...new Set(
            (image.tags || "")
              .toLowerCase()
              .split(",")
              .map(function (tag) {
                return tag.trim();
              })
              .filter(Boolean)
          )
        ];

        return {
          provider: "pixabay",
          success: true,

          imageUrl:
            image.largeImageURL,

          thumbnailUrl:
            image.webformatURL,

          author:
            image.user,

          sourceUrl:
            image.pageURL,

          tags:
            uniqueTags.join(", "),

          likes:
            image.likes,

          downloads:
            image.downloads,

          views:
            image.views
        };

      });

    const bestImage =
      await findBestImageWithLLM(
        keyword,
        candidates
      );

    if (!bestImage) {
      return null;
    }

    console.log(
      "[FINAL IMAGE]",
      {
        keyword,
        tags: bestImage.tags
      }
    );

    return bestImage;

  } catch (err) {

    console.error(
      "Pixabay search failed:"
    );

    console.error(
      "Status:",
      err?.response?.status
    );

    console.error(
      "Data:",
      err?.response?.data
    );

    console.error(
      "Message:",
      err.message
    );

    return null;
  }
}