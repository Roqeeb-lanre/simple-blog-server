import Article from "../models/articleModel.js";
import User from "../models/userModel.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/apiError.js";



export const getAllArticles = catchAsync(async (req, res) => {
  const category = req.query.category;
  const filter = {};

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

export const getMyArticles = catchAsync(async (req, res) => {
  const articles = await Article.find({ author: req.user._id }).sort({ createdAt: -1 });

  res.status(200).json({
    status: "success",
    length: articles.length,
    data: articles,
  });
});

export const createArticle = catchAsync(async (req, res) => {
  const article = await Article.create({ ...req.body, author: req.user._id });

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
  
  res.status(200).json({
    status:"success",
    data:{
      article
    }
  });
});