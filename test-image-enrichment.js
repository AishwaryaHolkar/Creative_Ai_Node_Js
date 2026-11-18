import dotenv from "dotenv";

dotenv.config();

import { enrichProjectImages }
  from "./services/ai_code/image/imageEnrichmentService.js";

await enrichProjectImages(
  "output/project_1781244415011"
);