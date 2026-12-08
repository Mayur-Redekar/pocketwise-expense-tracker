import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  passwordResetOtpHash: { type: String, select: false },
  passwordResetOtpExpires: { type: Date, select: false },
  passwordResetOtpSentAt: { type: Date, select: false },
  passwordResetOtpAttempts: { type: Number, select: false, default: 0 },
  passwordResetTokenHash: { type: String, select: false },
  passwordResetTokenExpires: { type: Date, select: false },
  sessionVersion: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model("User", userSchema);
