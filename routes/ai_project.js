import express from 'express';
import controller from '../controllers/index.js';
import { authenticateUser } from '../middleware/userAuth.js';
import { authenticateAdmin } from '../middleware/adminAuth.js';
import { createUploader } from "../middleware/upload.js";
const app = express();



app.post('/generateProject',authenticateUser, controller.aiProjectController.generateProject);
app.get(
  "/generateProject/status/:jobId",
  authenticateUser,
  controller.aiProjectController.getGenerateProjectStatus,
);
app.post('/repairBuild',authenticateUser, controller.aiProjectController.repairBuild);
app.post('/customization',authenticateUser, controller.aiProjectController.customizeProject);
app.post('/customization-suggestion',authenticateUser, controller.aiProjectController.generateCustomizationSuggestions);
app.get(
  "/customization/history",
  authenticateUser,
  controller.aiProjectController.getCustomizationPromptHistory,
);

app.post("/download-project",authenticateUser, controller.aiProjectController.downloadProject);


export default app;
