import multer from "multer";
import path from "path";
import fs from "fs";

const REACT_PROJECTS_ROOT = path.resolve(
  process.cwd(),
  "tmp",
  "react-gen"
);

const MAX_FILE_SIZE =
  50 * 1024 * 1024; // 50 MB

const storage = multer.diskStorage({

  destination: (req, file, cb) => {

    const { projectId } =
      req.params;

    if (!projectId) {
      return cb(
        new Error(
          "projectId is required"
        )
      );
    }

    const projectPath =
      path.join(
        REACT_PROJECTS_ROOT,
        projectId
      );

    const uploadPath =
      path.join(
        projectPath,
        "public",
        "assets",
        "custom"
      );

    fs.mkdirSync(
      uploadPath,
      {
        recursive: true
      }
    );

    cb(
      null,
      uploadPath
    );
  },

  filename: (
    req,
    file,
    cb
  ) => {

    const extension =
      path.extname(
        file.originalname
      ).toLowerCase();

    const baseName =
      path
        .basename(
          file.originalname,
          extension
        )
        .replace(
          /[^a-zA-Z0-9_-]/g,
          "_"
        );

    const finalName =
      `${baseName}-${Date.now()}-${Math.round(
        Math.random() * 1e9
      )}${extension}`;

    cb(
      null,
      finalName
    );
  }
});


const customizationUpload =
  multer({

    storage,

    limits: {
      fileSize:
        MAX_FILE_SIZE,

      files: 20
    },

    fileFilter: (
      req,
      file,
      cb
    ) => {

      const allowedMimeTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "image/svg+xml",
        "image/x-icon",
        "image/vnd.microsoft.icon",

        "video/mp4",
        "video/webm",
        "video/quicktime",

        "audio/mpeg",
        "audio/wav",
        "audio/ogg",

        "application/pdf"
      ];

      if (
        !allowedMimeTypes.includes(
          file.mimetype
        )
      ) {
        return cb(
          new Error(
            `Unsupported file type: ${file.mimetype}`
          )
        );
      }

      cb(
        null,
        true
      );
    }
  });


export default customizationUpload;