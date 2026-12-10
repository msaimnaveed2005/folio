import { Router } from "express";
import { getReadingInsights, recordReadingActivity } from "../controllers/readingInsights.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const readingRouter = Router();

readingRouter.use(authMiddleware);
readingRouter.get("/insights", getReadingInsights);
readingRouter.post("/:bookId/events", recordReadingActivity);

export default readingRouter;
