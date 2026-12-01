import User from "../models/userModel.js";
import Article from "../models/articleModel.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/apiError.js";

export const getMe = catchAsync(async (req, res) => {
  res.status(200).json({
    status: "success",
    data: { user: req.user },
  });
});

// ---------- Saved articles (any logged-in user) ----------

// GET /api/users/me/saved
export const getSavedArticles = catchAsync(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: "savedArticles",
    populate: { path: "author", select: "name photo" },
  });
  // Skip any saved article that was deleted since
  const articles = user.savedArticles.filter(Boolean);

  res.status(200).json({ status: "success", length: articles.length, data: articles });
});

// POST /api/users/me/saved/:articleId
export const saveArticle = catchAsync(async (req, res, next) => {
  const article = await Article.findById(req.params.articleId);
  if (!article) return next(new ApiError("Article not found", 404));

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $addToSet: { savedArticles: article._id } },
    { new: true }
  );
  res.status(200).json({ status: "success", data: user.savedArticles });
});

// DELETE /api/users/me/saved/:articleId
export const unsaveArticle = catchAsync(async (req, res) => {
  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $pull: { savedArticles: req.params.articleId } },
    { new: true }
  );
  res.status(200).json({ status: "success", data: user.savedArticles });
});

// ---------- Admin only (routes use protect + restrictTo("admin")) ----------

// GET /api/users
export const getAllUsers = catchAsync(async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 });

  res.status(200).json({
    status: "success",
    length: users.length,
    data: users,
  });
});

// GET /api/users/:id
export const getUser = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.params.id).populate("articles", "title slug");

  if (!user) return next(new ApiError("User not found", 404));

  res.status(200).json({ status: "success", data: user });
});

// PATCH /api/users/:id
export const updateUser = catchAsync(async (req, res, next) => {
  // Admin can change these fields. Passwords are changed by the user themselves.
  const allowed = ["name", "email", "photo", "bio", "role", "isActive"];
  const update = {};
  allowed.forEach((field) => {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  });

  const user = await User.findByIdAndUpdate(req.params.id, update, {
    new: true,
    runValidators: true,
  });

  if (!user) return next(new ApiError("User not found", 404));

  res.status(200).json({ status: "success", data: user });
});

// DELETE /api/users/:id
export const deleteUser = catchAsync(async (req, res, next) => {
  if (String(req.params.id) === String(req.user._id)) {
    return next(new ApiError("You cannot delete your own admin account", 400));
  }

  const user = await User.findByIdAndDelete(req.params.id);

  if (!user) return next(new ApiError("User not found", 404));

  res.status(200).json({ status: "success", message: "User deleted successfully" });
});
