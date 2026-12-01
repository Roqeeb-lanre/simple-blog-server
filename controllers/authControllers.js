import crypto from "crypto";
import jwt from "jsonwebtoken";
import User from "../models/userModel.js";
import catchAsync from "../utils/catchAsync.js";
import ApiError from "../utils/apiError.js";
import sendEmail from "../email.js";


const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

const userResponse = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  photo: user.photo,
  role: user.role,
  savedArticles: user.savedArticles || [],
});

export const signUp = catchAsync(async (req, res, next) => {
  const { name, email, password, photo } = req.body;

 


  const exists = await User.findOne({ email: email?.toLowerCase() });
  if (exists) {
    return next(new ApiError("Email is already in use", 400));
  }

  const user = await User.create({ name, email, password, photo });
  const token = signToken(user._id);

  res.status(201).json({
    status: "success",
    token,
    user: userResponse(user),
  });
});

export const logIn = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new ApiError("Please provide email and password", 400));
  }

  const user = await User.findOne({ email: email.toLowerCase() }).select("+password");

  const isPasswordCorrect = user && (await user.comparePassword(password));
  if (!isPasswordCorrect) {
    return next(new ApiError("Invalid email or password", 401));
  }

  if (user.isActive === false) {
    return next(new ApiError("Account is deactivated", 403));
  }

  const token = signToken(user._id);

  res.status(200).json({
    status: "success",
    token,
    user: userResponse(user),
  });
});

// Blocks anyone who is not logged in
export const protect = catchAsync(async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return next(new ApiError("Not authorized, no token", 401));
  }

  let decodedToken;
  try {
    decodedToken = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    return next(new ApiError("Not authorized, token failed", 401));
  }

  const user = await User.findById(decodedToken.id);

  if (!user) {
    return next(new ApiError("User no longer exists", 401));
  }

  if (user.isActive === false) {
    return next(new ApiError("User no longer exists", 401));
  }

  req.user = user;
  next();
});

// Lets everyone through, but remembers who is logged in (if anyone)
export const optionalAuth = async (req, res, next) => {
  try {
    const header = req.headers.authorization;
    if (header && header.startsWith("Bearer")) {
      const decoded = jwt.verify(header.split(" ")[1], process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (user && user.isActive !== false) req.user = user;
    }
  } catch (error) {
    // bad or expired token: treat the visitor as logged out
  }
  next();
};

// Use after protect: only the listed roles may continue
export const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return next(
        new ApiError(`Access denied. Require role: ${roles.join(" or ")}`, 403)
      );
    }
    next();
  };
};

export const forgotPassword = catchAsync(async (req, res, next) => {
  const { email } = req.body;

  if (!email) return next(new ApiError("Email is required", 400));

  const user = await User.findOne({ email: email.toLowerCase() });

  // Same reply either way, so nobody can probe which emails are registered
  if (!user) {
    return res.status(200).json({
      status: "success",
      message: "If that email exists, a reset link was sent",
    });
  }

  const resetToken = user.createPasswordResetToken();

  await user.save({ validateBeforeSave: false });

  const resetURL = `${process.env.CLIENT_URL}/reset-password/${resetToken}`;

  try {
    await sendEmail({
      to: user.email,
      subject: "Password reset",
      text: `Reset your password here: ${resetURL}\n\nIf you didn't request this, ignore this email.`,
    });

    res.status(200).json({
      status: "success",
      message: "If that email exists, a reset link was sent",
    });
  } catch (err) {
    user.passwordResetToken = undefined;
    user.passwordResetExpires = undefined;
    await user.save({ validateBeforeSave: false });

    return next(new ApiError("Error sending email. Try again later.", 500));
  }
});

export const resetPassword = catchAsync(async (req, res, next) => {
  const { password } = req.body;

  if (!password) {
    return next(new ApiError("Password is required", 400));
  }

  const hashedToken = crypto
    .createHash("sha256")
    .update(req.params.token)
    .digest("hex");

  const user = await User.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: Date.now() },
  });

  if (!user) {
    return next(new ApiError("Token is invalid or has expired", 400));
  }

  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;

  await user.save();

  const token = signToken(user._id);

  res.json({
    token,
    user: {
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

export const updateMe = catchAsync(async (req, res) => {
  const allowed = ["name", "photo", "bio"];
  const update = {};

  allowed.forEach((field) => {
    if (req.body[field] !== undefined) update[field] = req.body[field];
  });

  const user = await User.findByIdAndUpdate(req.user._id, update, {
    new: true,
    runValidators: true,
  }).select("-password");

  res.status(200).json({
    status: "success",
    user,
  });
});

// Logged-in user changes their password (needs the current one)
export const updatePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return next(new ApiError("Please provide current and new password", 400));
  }

  const user = await User.findById(req.user._id).select("+password");

  const isMatch = await user.comparePassword(currentPassword);
  if (!isMatch) {
    return next(new ApiError("Current password is incorrect", 401));
  }

  user.password = newPassword;
  await user.save();

  const token = signToken(user._id);

  res.status(200).json({
    status: "success",
    token,
    user: userResponse(user),
    message: "Password updated successfully",
  });
});
