import { scanProject }
  from "./utils/imageScanner.js";

import { getImageByKeyword }
  from "./imageProviderService.js";

import { patchUrl }
  from "./utils/imageUrlPatcher.js";

import {
  downloadImage
} from "./utils/downloadImage.js";


export async function enrichProjectImages(
  projectPath
  
) {

  const candidates =
    scanProject(projectPath);

  if (!candidates.length) {

    console.log(
      "[IMAGE ENRICHMENT] No Picsum images found."
    );

    return;

  }



  let replaced = 0;
  let skipped = 0;
  let failed = 0;

  function sleep(ms) {
    return new Promise(
      function (resolve) {
        setTimeout(
          resolve,
          ms
        );
      }
    );
  }

  for (const candidate of candidates) {

    try {

      if (!candidate.alt) {

        skipped++;

      } else {

        const image =
          await getImageByKeyword(
            candidate.alt
          );

        if (!image) {

          skipped++;

        } else {

          const patched =
            patchUrl(
              candidate.filePath,
              candidate.oldUrl,
              image.imageUrl
            );

          if (patched) {

            replaced++;

          } else {

            skipped++;

          }

        }

      }

    } catch (err) {

      failed++;

      console.error(
        "[IMAGE ENRICHMENT] Failed:",
        err.message
      );

    }

  }

  console.log("");

  console.log(
    "====================================="
  );

  console.log(
    "[IMAGE ENRICHMENT] Complete"
  );

  console.log(
    "====================================="
  );

  console.log(
    `Replaced: ${replaced}`
  );

  console.log(
    `Skipped : ${skipped}`
  );

  console.log(
    `Failed  : ${failed}`
  );

}