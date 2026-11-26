import ApiError from "../utils/apiError.js";

// Turn known database/auth errors into clear 4xx messages for the client
const normalizeError = (err) => {
  if (err instanceof ApiError) return err;

  // Schema rules broken, e.g. password too short, bad email
  if (err.name === "ValidationError") {
    const messages = Object.values(err.errors).map((e) => e.message);
    return new ApiError(messages.join(". "), 400);
  }

  // Duplicate unique field, e.g. email or article title already used
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || "field";
    return new ApiError(`That ${field} is already in use`, 400);
  }

  // Malformed id, e.g. /users/not-a-real-id
  if (err.name === "CastError") {
    return new ApiError(`Invalid ${err.path}: ${err.value}`, 400);
  }

  // Bad JSON in the request body
  if (err.type === "entity.parse.failed") {
    return new ApiError("Request body is not valid JSON", 400);
  }

  return err;
};

const globalErrorHandler = (err, req, res, next) => {
  const error = normalizeError(err);
  const statusCode = error.statusCode || 500;
  const status = error.status || "error";

  if (process.env.NODE_ENV === "development") {
    return res.status(statusCode).json({
      status,
      message: error.message,
      error: err,
      stack: err.stack,
    });
  }

  // Hide the details of unexpected errors, but log them for you
  if (statusCode >= 500) console.error(err);
  res.status(statusCode).json({
    status,
    message: statusCode >= 500 ? "Something went wrong" : error.message,
  });
};

export default globalErrorHandler;
