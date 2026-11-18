import * as pexelsProvider
  from "./providers/pexelsProvider.js";

import * as unsplashProvider
  from "./providers/unsplashProvider.js";

import * as pixabeyProvider
  from "./providers/pixabeyProvider.js";

import * as picsumProvider
  from "./providers/picsumProvider.js";

export async function getImageByKeyword(
  keyword
) {
  const providers = [
    pexelsProvider,
    unsplashProvider,
    pixabeyProvider,
    picsumProvider
  ];

  for (const provider of providers) {
    try {
      const result =
        await provider.search(keyword);

      if (result?.success) {
        return result;
      }
    } catch (err) {
      console.error(
        "Provider failed",
        err.message
      );
    }
  }

  return null;
}