import fs from "fs";
import path from "path";
import axios from "axios";

function sleep(ms) {
  return new Promise(function(resolve) {
    setTimeout(resolve, ms);
  });
}

export async function downloadImage(
  imageUrl,
  projectPath
) {

  try {

    const imagesDir =
      path.join(
        projectPath,
        "public",
        "images"
      );

    if (
      !fs.existsSync(imagesDir)
    ) {

      fs.mkdirSync(
        imagesDir,
        {
          recursive: true
        }
      );

    }

    var extension = ".jpg";

    try {

      const urlWithoutQuery =
        imageUrl.split("?")[0];

      const ext =
        path.extname(
          urlWithoutQuery
        );

      if (ext) {
        extension = ext;
      }

    } catch (e) {}

    const fileName =
      "image-" +
      Date.now() +
      "-" +
      Math.floor(
        Math.random() * 10000
      ) +
      extension;

    const filePath =
      path.join(
        imagesDir,
        fileName
      );

    console.log(
      "[DOWNLOAD] Downloading:",
      imageUrl
    );

    let response = null;

    for (
      let attempt = 1;
      attempt <= 3;
      attempt++
    ) {

      try {

        response =
          await axios({
            url: imageUrl,
            method: "GET",
            responseType: "stream",
            timeout: 30000
          });

        break;

      } catch (err) {

        const status =
          err &&
          err.response &&
          err.response.status;

        if (
          status === 429 &&
          attempt < 3
        ) {

          const waitTime =
            attempt * 3000;

          console.warn(
            "[DOWNLOAD] Rate limited (429). Retrying in " +
            waitTime +
            "ms..."
          );

          await sleep(
            waitTime
          );

          continue;
        }

        throw err;

      }

    }

    await new Promise(
      function(
        resolve,
        reject
      ) {

        const writer =
          fs.createWriteStream(
            filePath
          );

        response.data.pipe(
          writer
        );

        writer.on(
          "finish",
          resolve
        );

        writer.on(
          "error",
          reject
        );

      }
    );

    const publicPath =
      "/images/" +
      fileName;

    console.log(
      "[DOWNLOAD] Saved:",
      publicPath
    );

    return publicPath;

  } catch (err) {

    console.error(
      "[DOWNLOAD] Failed:",
      err.message
    );

    return null;

  }

}