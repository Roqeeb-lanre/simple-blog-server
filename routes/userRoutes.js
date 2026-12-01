import express from "express";
import {
  signUp,
  logIn,
  protect,
  restrictTo,
  forgotPassword,
  resetPassword,
  updateMe,
  updatePassword,
} from "../controllers/authControllers.js";
import {
  getMe,
  getAllUsers,
  getUser,
  updateUser,
  deleteUser,
  getSavedArticles,
  saveArticle,
  unsaveArticle,
  getSiteStats,
} from "../controllers/userControllers.js";

const userRouter = express.Router();

// Public
userRouter.post("/signup", signUp);
userRouter.post("/login", logIn);
userRouter.post("/forgot-password", forgotPassword);
userRouter.patch("/reset-password/:token", resetPassword);

// Any logged-in user
userRouter.get("/me", protect, getMe);
userRouter.patch("/me", protect, updateMe);
userRouter.patch("/update-password", protect, updatePassword);
userRouter.get("/me/saved", protect, getSavedArticles);
userRouter
  .route("/me/saved/:articleId")
  .post(protect, saveArticle)
  .delete(protect, unsaveArticle);

// Admin only. These MUST stay last, or "/:id" would also catch "/me".
userRouter.get("/", protect, restrictTo("admin"), getAllUsers);
userRouter.get("/stats", protect, restrictTo("admin"), getSiteStats);
userRouter
  .route("/:id")
  .get(protect, restrictTo("admin"), getUser)
  .patch(protect, restrictTo("admin"), updateUser)
  .delete(protect, restrictTo("admin"), deleteUser);

export default userRouter;
