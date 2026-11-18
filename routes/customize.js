import express from "express";
import controller from "../controllers/index.js";
import { authenticateUser } from "../middleware/userAuth.js";
import customizationUpload from "../middleware/customizationUpload.js";

const app = express();

app.post(
  "/project/:projectId/customize",
//   authenticateUser,
  customizationUpload.array("files", 20),
  controller.customizeController.customizeProject
);

/*
 * New: Upload customization assets
 *
 * This API only uploads files.
 * It does NOT call customizationPipeline.
 */
app.post(
  "/project/:projectId/customize/assets",

  (req, res, next) => {
    customizationUpload.array("files", 20)(
      req,
      res,
      (error) => {

        if (error) {
          console.error(
            "[Customization Upload] Multer error:",
            error
          );

          return res.status(400).json({
            success: false,
            message:
              error?.message ||
              "File upload failed"
          });
        }

        next();
      }
    );
  },

  controller.customizeController.uploadCustomizationAssets
);


export default app;