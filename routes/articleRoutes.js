import express from "express";
import * as articleController from "../controllers/articleControllers.js";
import * as latestController from "../controllers/latestController.js";
import * as authController from "../controllers/authControllers.js";

const articleRouter = express.Router();

// These two MUST come before "/:slug"
articleRouter.get("/latest", latestController.getLatestArticles);
articleRouter.get("/counts", latestController.getCategoryCounts);

articleRouter
  .route("/")
  .get(authController.protect, articleController.getAllArticles)
  // Any logged-in user can write an article
  .post(authController.protect, articleController.createArticle);

articleRouter
  .route("/:slug")
  .get(articleController.getArticleBySlug)
  // Logged-in users only; the controller checks they own the article (or are admin)
  .patch(authController.protect, articleController.updateArticleBySlug)
  .delete(authController.protect, articleController.deleteArticleBySlug);

export default articleRouter;