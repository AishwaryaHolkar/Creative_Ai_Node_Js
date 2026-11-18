import express from "express";
import controller from "../controllers/index.js";
import { authenticateUser } from "../middleware/userAuth.js";
import { authenticateAdmin } from "../middleware/adminAuth.js";
import { createUploader } from "../middleware/upload.js";
import {
  searchImage
} from "../controllers/image_controller.js";

const app = express();

app.get("/search", searchImage); 

export default app;