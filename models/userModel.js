import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import validator from "validator"
import crypto from "crypto";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      maxlength: [60, "Name must be 60 characters or less"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email"],
      validate:{
        validator: (clientInput) => validator.isEmail(clientInput),
        message: "Please prove a valid email"
      }
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [8, "Password must be at least 8 characters"],
      select: false,
    },
    photo: {
      type: String,
      default: "",
    },
    bio: {
      type: String,
      trim: true,
      maxlength: [200, "Bio must be 200 characters or less"],
    },
    // Ids of the articles this user has written
    articles: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Article",
      },
    ],
    // Articles this user bookmarked to read later
    savedArticles: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Article",
      },
    ],
    role: {
  type: String,
  enum: ["user", "author", "admin"],
  default: "user",
},
    isActive: {
  type: Boolean,
  default: true,
},
 passwordResetToken: String,
 passwordResetExpires: Date,
  },
  { timestamps: true }
);

// Hash the password before saving
userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 12);
});

// Compare a typed password with the saved one
userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};
userSchema.methods.createPasswordResetToken = function () {
  const resetToken = crypto.randomBytes(32).toString("hex");

  this.passwordResetToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  this.passwordResetExpires = Date.now() + 10 * 60 * 1000;

  return resetToken;
};

const User = mongoose.model("User", userSchema);

export default User;