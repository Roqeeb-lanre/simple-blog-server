import Article, { PUBLISHED } from "../models/articleModel.js";
import catchAsync from "../utils/catchAsync.js";

// Public: the newest articles (4 by default, never more than 5)
export const getLatestArticles = catchAsync(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 4, 5);

  const total = await Article.countDocuments(PUBLISHED);
  const articles = await Article.find(PUBLISHED)
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate("author", "name photo");

  res.status(200).json({
    status: "success",
    length: articles.length,
    total,
    data: articles,
  });
});

// Public: how many articles each category has
export const getCategoryCounts = catchAsync(async (req, res) => {
  const counts = await Article.aggregate([
    { $match: PUBLISHED },
    { $group: { _id: "$category", count: { $sum: 1 } } },
  ]);

  res.status(200).json({ status: "success", data: counts });
});

