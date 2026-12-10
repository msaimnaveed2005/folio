import { Router } from "express";
import { askReader } from "../controllers/ai.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const aiRouter = Router();

aiRouter.post("/:bookId", authMiddleware, askReader);

export default aiRouter;
