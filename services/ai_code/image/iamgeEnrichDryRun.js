import { scanProject }
  from "./utils/imageScanner.js";

import { getImageByKeyword }
  from "./imageProviderService.js";

// later
// import { patchUrl }
//   from "./utils/imageUrlPatcher.js";

export async function enrichProjectImages(
  projectPath
) {

  let matched = 0;
  let failed = 0;


  const candidates =
    scanProject(projectPath);

  if (!candidates.length) {
    console.log(
      "[IMAGE ENRICHMENT] No Picsum images found."
    );

    return;
  }


  for (const candidate of candidates) {
    try {
      if (!candidate.alt) {
        console.warn(
          "[IMAGE ENRICHMENT] Skipping image (no alt text)"
        );

        continue;
      }



      const image =
        await getImageByKeyword(
          candidate.alt
        );

      if (!image) {
        failed++;
        console.warn(
          "[IMAGE ENRICHMENT] No image found."
        );

        continue;
      }
      matched++;

     
      console.log({
        oldUrl:
          candidate.oldUrl,

        newUrl:
          image.imageUrl,

        provider:
          image.provider
      });

      // DRY RUN
      // patchUrl(
      //   candidate.filePath,
      //   candidate.oldUrl,
      //   image.imageUrl
      // );

    } catch (err) {
      failed++;
      console.error(
        "[IMAGE ENRICHMENT] Failed:",
        err.message
      );
    }
  }



  console.log(
  `Matched: ${matched}`
);

console.log(
  `Failed: ${failed}`
);
}