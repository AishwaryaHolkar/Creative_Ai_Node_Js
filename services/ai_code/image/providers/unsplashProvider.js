import axios from "axios";

import {
  findBestImageWithEmbedding
} from "../utils/findBestImageWithEmbedding.js";

import {
  findBestImageWithLLM
} from "../utils/findBestImageWithLLM.js";

import dotenv from "dotenv";
dotenv.config();

export async function search(keyword) {

  try {

    console.log(
      "Starting New Searching Unsplash-------:",
      keyword
    );

    const response =
      await axios.get(
        "https://api.unsplash.com/search/photos",
        {
          params: {
            query: keyword,
            per_page: 20
          },
          headers: {
            Authorization:
              `Client-ID ${process.env.UNSPLASH_ACCESS_KEY}`
          }
        }
      );

    const images =
      response?.data?.results || [];

    console.log(
      "Images found:",
      images.length
    );

    if (!images.length) {
      return null;
    }

    const candidates =
      images.map(image => {

        const tags = [
          image.alt_description,
          image.description,
          keyword
        ]
          .filter(Boolean)
          .join(", ");

        return {

          provider: "unsplash",

          success: true,

          imageUrl:
            image.urls.regular,

          thumbnailUrl:
            image.urls.small,

          author:
            image.user?.name,

          sourceUrl:
            image.links?.html,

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
      "Unsplash search failed:"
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