import multer from "multer";
import path from "path";
import fs from "fs";

/**
 * Create a multer upload instance dynamically.
 *
 * @param {string} subFolder - Subfolder inside public
 * @param {number} maxCount - Max number of files
 * @param {string} fieldName - Field name in form data
 * @param {boolean} multiple - true for multiple files
 * @param {string|null} rootPath - Project root path
 */
export function createUploader(
  subFolder,
  maxCount = 5,
  fieldName = "file",
  multiple = false,
  rootPath = null
) {
  const projectRoot = rootPath || process.cwd();

  const folderPath = path.join(
    projectRoot,
    "public",
    subFolder
  );

  if (!fs.existsSync(folderPath)) {
    fs.mkdirSync(folderPath, { recursive: true });
  }

  const storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, folderPath);
    },

    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);

      const baseName = path
        .basename(file.originalname, ext)
        .replace(/\s+/g, "_");

      const finalName = `${baseName}-${Date.now()}${ext}`;

      file.finalName = finalName;

      file.fileUrl = `/${subFolder}/${finalName}`;

      cb(null, finalName);
    }
  });

  const upload = multer({
    storage
  });

  return multiple
    ? upload.array(fieldName, maxCount)
    : upload.single(fieldName);
}