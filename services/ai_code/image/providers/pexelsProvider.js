import axios from "axios";

import {
  findBestImageWithEmbedding
} from "../utils/findBestImageWithEmbedding.js";

import {
  findBestImageWithLLM
} from "../utils/findBestImageWithLLM.js";

import dotenv from "dotenv";
dotenv.config();

export async function search(
  keyword
) {

  try {

    console.log(
      "Starting New Searching Pexels-------:",
      keyword
    );

    const response =
      await axios.get(
        "https://api.pexels.com/v1/search",
        {
          params: {
            query: keyword,
            per_page: 20
          },
          headers: {
            Authorization:
              process.env.PEXELS_API_KEY
          }
        }
      );

    const images =
      response?.data?.photos || [];

    console.log(
      "Images found:",
      images.length
    );

    if (!images.length) {
      return null;
    }

    const candidates =
      images.map(photo => {

        const tags = [
          photo.alt,
          keyword
        ]
          .filter(Boolean)
          .join(", ");

        return {

          provider: "pexels",

          success: true,

          imageUrl:
            photo.src.large2x,

          thumbnailUrl:
            photo.src.medium,

          author:
            photo.photographer,

          sourceUrl:
            photo.url,

          tags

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
      "Pexels search failed:"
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