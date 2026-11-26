import User from "../models/userModel.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/apiError.js";

export const getMe = catchAsync(async (req, res) => {
  res.status(200).json({
    status: "success",
    data: { user: req.user },
  });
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
