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

// GET /api/users/stats: numbers for the admin dashboard
export const getSiteStats = catchAsync(async (req, res) => {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    roleRows,
    newUsersThisWeek,
    inactiveUsers,
    totalArticles,
    draftArticles,
    viewRows,
    categoryRows,
    topArticles,
    recentUsers,
  ] = await Promise.all([
    User.countDocuments(),
    User.aggregate([{ $group: { _id: "$role", count: { $sum: 1 } } }]),
    User.countDocuments({ createdAt: { $gte: weekAgo } }),
    User.countDocuments({ isActive: false }),
    Article.countDocuments(),
    Article.countDocuments({ status: "draft" }),
    Article.aggregate([{ $group: { _id: null, views: { $sum: { $ifNull: ["$views", 0] } } } }]),
    Article.aggregate([
      { $group: { _id: "$category", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Article.find({ status: { $ne: "draft" } })
      .sort({ views: -1, createdAt: -1 })
      .limit(5)
      .select("title slug views category")
      .populate("author", "name"),
    User.find().sort({ createdAt: -1 }).limit(5).select("name email role photo createdAt"),
  ]);

  const roles = { user: 0, author: 0, admin: 0 };
  roleRows.forEach((r) => (roles[r._id || "user"] = r.count));

  res.status(200).json({
    status: "success",
    data: {
      users: { total: totalUsers, roles, newThisWeek: newUsersThisWeek, inactive: inactiveUsers },
      articles: {
        total: totalArticles,
        drafts: draftArticles,
        views: viewRows[0]?.views || 0,
        byCategory: categoryRows.map((c) => ({ category: c._id || "other", count: c.count })),
      },
      topArticles,
      recentUsers,
    },
  });
});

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

  // An admin can't lock themselves out
  const isSelf = String(req.params.id) === String(req.user._id);
  if (isSelf && ((update.role && update.role !== "admin") || update.isActive === false)) {
    return next(new ApiError("You cannot remove your own admin access", 400));
  }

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
