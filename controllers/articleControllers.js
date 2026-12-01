import Article, { PUBLISHED } from "../models/articleModel.js";
import User from "../models/userModel.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/apiError.js";



export const getAllArticles = catchAsync(async (req, res) => {
  const category = req.query.category;
  // Admins see drafts too (for the admin dashboard); everyone else sees published only
  const filter = req.user.role === "admin" && req.query.all === "true" ? {} : { ...PUBLISHED };

  if (category) filter.category = category.toLowerCase();

  const articles = await Article.find(filter)
    .sort({ createdAt: -1 })
    .populate("author", "name photo");

  res.status(200).json({
    status: "success",
    length: articles.length,
    data: articles,
  });
});

// How many users saved each of the given articles: { articleId: count }
const countSaves = async (articleIds) => {
  const rows = await User.aggregate([
    { $match: { savedArticles: { $in: articleIds } } },
    { $unwind: "$savedArticles" },
    { $match: { savedArticles: { $in: articleIds } } },
    { $group: { _id: "$savedArticles", count: { $sum: 1 } } },
  ]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.count]));
};

export const getMyArticles = catchAsync(async (req, res) => {
  const articles = await Article.find({ author: req.user._id }).sort({ createdAt: -1 }).lean();
  const saves = await countSaves(articles.map((a) => a._id));
  const data = articles.map((a) => ({
    ...a,
    status: a.status || "published",
    views: a.views || 0,
    saves: saves[String(a._id)] || 0,
  }));

  res.status(200).json({
    status: "success",
    length: data.length,
    data,
  });
});

export const createArticle = catchAsync(async (req, res) => {
  const { views, ...body } = req.body;
  const article = await Article.create({ ...body, author: req.user._id });

  // Remember the article on the author's profile
  req.user.articles.push(article._id);
  await req.user.save({ validateBeforeSave: false });

  res.status(201).json({ status: "success", data: article });
});

export const updateArticleBySlug = catchAsync(async (req, res, next) => {
  const slug = req.params.slug;

  // 1. Find the article (not populated yet, so article.author is still just the id)
  const article = await Article.findOne({ slug });

  if (!article) {
    return next(new ApiError("Article not found", 404));
  }

  // 2. Only the owner or an admin may edit it
  const isOwner = String(article.author) === String(req.user._id);
  if (req.user.role !== "admin" && !isOwner) {
    return next(new ApiError("You can only change your own articles", 403));
  }

  // 3. Copy the changes onto the article; only admins may change the author
  const update = { ...req.body };
  delete update.views;
  if (req.user.role !== "admin") delete update.author;
  Object.assign(article, update);

  // save() runs the validators and the pre("save") hook, so a new title gets a new slug
  await article.save();

  // 4. Fill in the author's name and photo for the response
  await article.populate({
    path: "author",
    select: "name photo",
  });

  res.status(200).json({ status: "success", data: article });
});

export const deleteArticleBySlug = catchAsync(async (req, res, next) => {
  const article = await Article.findOne({ slug: req.params.slug });

  if (!article) {
    return next(new ApiError("Article not found", 404));
  }

  const isOwner = String(article.author) === String(req.user._id);
  if (req.user.role !== "admin" && !isOwner) {
    return next(new ApiError("You can only delete your own articles", 403));
  }

  await article.deleteOne();

  // Remove it from the author's list too
  await User.findByIdAndUpdate(article.author, { $pull: { articles: article._id } });
  await User.updateMany({ savedArticles: article._id }, { $pull: { savedArticles: article._id } });

  res.status(200).json({ status: "success", message: "Article deleted successfully" });
});

export const getArticleBySlug = catchAsync(async (req, res, next) => {
  const article = await Article.findOne({ slug: req.params.slug }).populate("author", "name photo");

  if (!article) {
    return next(new ApiError("Article not found", 404));
  }

  // Drafts are only visible to their author and admins
  const isOwner = req.user && String(article.author?._id) === String(req.user._id);
  const canSeeDraft = isOwner || req.user?.role === "admin";
  if (article.status === "draft" && !canSeeDraft) {
    return next(new ApiError("Article not found", 404));
  }

  // Count a view when someone other than the author reads a published article
  if (article.status !== "draft" && !isOwner) {
    await Article.updateOne({ _id: article._id }, { $inc: { views: 1 } });
    article.views = (article.views || 0) + 1;
  }

  res.status(200).json({
    status:"success",
    data:{
      article
    }
  });
});