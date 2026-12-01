import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import * as annotationController from "../controllers/annotation.controller.js";

const annotationRouter = Router();

annotationRouter.use(authMiddleware);

annotationRouter.get("/:bookId", annotationController.getBookAnnotations);
annotationRouter.post("/:bookId", annotationController.createAnnotation);
annotationRouter.patch("/:id", annotationController.updateAnnotation);
annotationRouter.delete("/:id", annotationController.deleteAnnotation);

export default annotationRouter;
