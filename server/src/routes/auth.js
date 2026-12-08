
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";
import { Resend } from "resend";
import crypto from "crypto";

import User from "../models/User.js";
import Transaction from "../models/Transaction.js";
import Budget from "../models/Budget.js";
import Circle from "../models/Circle.js";

import {
  requireAuth,
  cookieOptions,
  clearCookieOptions
} from "../middleware/auth.js";

const router = Router();

// Rate limits
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    message: "Too many login attempts. Please wait 15 minutes and try again."
  }
});

const forgotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    message: "Too many password reset requests. Please try again later."
  }
});

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    message: "Too many OTP attempts. Please request a new code later."
  }
});

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    message: "Too many password reset attempts. Please try again later."
  }
});

const genericResetMessage =
  "If an account exists for that email, a verification code has been sent.";

// Create login session
const issueSession = (user, res) => {
  const token = jwt.sign(
    {
      sub: String(user._id),
      sv: user.sessionVersion || 0
    },
    process.env.JWT_SECRET,
    { expiresIn: "21d" }
  );

  res.cookie("pocketwise_session", token, cookieOptions());
};

// Hash sensitive tokens and OTPs
const digest = (value) =>
  crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(String(value))
    .digest("hex");

// Constant-time comparison
const safeEqual = (a, b) => {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));

  return (
    left.length === right.length &&
    crypto.timingSafeEqual(left, right)
  );
};

// Escape HTML content
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));

// Send password reset email using Resend
async function sendPasswordResetEmail(user, otp) {
  if (!process.env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is missing.");
  }

  if (!process.env.EMAIL_FROM) {
    throw new Error("EMAIL_FROM is missing.");
  }

  const resend = new Resend(process.env.RESEND_API_KEY);

  const safeName = escapeHtml(user.name);

  const { data, error } = await resend.emails.send({
    from: process.env.EMAIL_FROM,
    to: [user.email],
    subject: "Your PocketWise password reset code",

    text: `Hello ${user.name},

Your PocketWise verification code is: ${otp}

This code expires in 5 minutes. Do not share it with anyone.

If you did not request this, you can ignore this email.

PocketWise`,

    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;color:#18332f">

        <div style="background:#0f766e;color:white;padding:22px;border-radius:16px">
          <h1 style="margin:0">PocketWise</h1>
          <p style="margin:8px 0 0">Password reset verification</p>
        </div>

        <p>Hello ${safeName},</p>

        <p>Use this code to reset your password:</p>

        <div style="font-size:32px;letter-spacing:8px;font-weight:bold;background:#eef8f4;padding:18px;text-align:center;border-radius:12px;color:#0f766e">
          ${otp}
        </div>

        <p>This code expires in <b>5 minutes</b>. Do not share it with anyone.</p>

        <p style="color:#71857d;font-size:13px">
          If you did not request this, you can safely ignore this email.
        </p>

      </div>
    `
  });

  if (error) {
    throw new Error(error.message || "Resend email delivery failed.");
  }

  if (!data?.id) {
    throw new Error("Resend did not confirm the email request.");
  }

  return data;
}

// First account claims existing single-user records
// so the update does not orphan the user's data.
async function claimLegacyData(userId) {
  const hasUsers = await User.countDocuments();

  if (hasUsers !== 1) return;

  await Promise.all([
    Transaction.updateMany(
      { owner: { $exists: false } },
      { $set: { owner: userId } }
    ),

    Budget.updateMany(
      { owner: { $exists: false } },
      { $set: { owner: userId } }
    ),

    Circle.updateMany(
      { owner: { $exists: false } },
      { $set: { owner: userId } }
    )
  ]);
}

// REGISTER
router.post("/register", authLimiter, async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    if (name.length < 2) {
      return res.status(400).json({
        message: "Enter your name (at least 2 characters)."
      });
    }

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({
        message: "Enter a valid email address."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters."
      });
    }

    if (await User.exists({ email })) {
      return res.status(409).json({
        message: "An account with this email already exists."
      });
    }

    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 12)
    });

    await claimLegacyData(user._id);

    issueSession(user, res);

    res.status(201).json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      },
      expiresInDays: 21
    });

  } catch (error) {
    next(error);
  }
});

// LOGIN
router.post("/login", authLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    const user = await User.findOne({ email }).select(
      "+passwordHash name email sessionVersion"
    );

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({
        message: "Incorrect email or password."
      });
    }

    issueSession(user, res);

    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email
      },
      expiresInDays: 21
    });

  } catch (error) {
    next(error);
  }
});

// FORGOT PASSWORD
router.post("/forgot-password", forgotLimiter, async (req, res, next) => {
  let user;

  try {
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({
        message: "Enter a valid email address."
      });
    }

    user = await User.findOne({ email }).select(
      "+passwordResetOtpHash +passwordResetOtpExpires +passwordResetOtpSentAt +passwordResetOtpAttempts"
    );

    if (!user) {
      return res.json({ message: genericResetMessage });
    }

    const now = Date.now();

    // 60-second resend cooldown
    if (
      user.passwordResetOtpSentAt &&
      now - user.passwordResetOtpSentAt.getTime() < 60_000
    ) {
      return res.json({ message: genericResetMessage });
    }

    // Generate six-digit OTP
    const otp = String(
      crypto.randomInt(0, 1_000_000)
    ).padStart(6, "0");

    user.passwordResetOtpHash = digest(otp);
    user.passwordResetOtpExpires = new Date(now + 5 * 60_000);
    user.passwordResetOtpSentAt = new Date(now);
    user.passwordResetOtpAttempts = 0;

    user.passwordResetTokenHash = undefined;
    user.passwordResetTokenExpires = undefined;

    await user.save();

    try {
      // Send OTP using Resend
      await sendPasswordResetEmail(user, otp);

    } catch (mailError) {
      // Clear OTP if email sending fails
      user.passwordResetOtpHash = undefined;
      user.passwordResetOtpExpires = undefined;
      user.passwordResetOtpSentAt = undefined;
      user.passwordResetOtpAttempts = 0;

      await user.save();

      console.error(
        "Password reset email failed:",
        mailError.message
      );

      return res.json({ message: genericResetMessage });
    }

    return res.json({ message: genericResetMessage });

  } catch (error) {
    next(error);
  }
});

// VERIFY RESET OTP
router.post("/verify-reset-otp", verifyLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const otp = String(req.body.otp || "").trim();

    if (
      !/^\S+@\S+\.\S+$/.test(email) ||
      !/^\d{6}$/.test(otp)
    ) {
      return res.status(400).json({
        message: "Enter your email and the 6-digit code."
      });
    }

    const user = await User.findOne({ email }).select(
      "+passwordResetOtpHash +passwordResetOtpExpires +passwordResetOtpAttempts"
    );

    if (
      !user ||
      !user.passwordResetOtpHash ||
      !user.passwordResetOtpExpires ||
      user.passwordResetOtpExpires.getTime() < Date.now()
    ) {
      return res.status(400).json({
        message: "The code is invalid or expired. Please request a new one."
      });
    }

    // Maximum five incorrect attempts
    if (user.passwordResetOtpAttempts >= 5) {
      user.passwordResetOtpHash = undefined;
      user.passwordResetOtpExpires = undefined;

      await user.save();

      return res.status(429).json({
        message: "Too many incorrect codes. Please request a new one."
      });
    }

    if (!safeEqual(digest(otp), user.passwordResetOtpHash)) {
      user.passwordResetOtpAttempts += 1;

      await user.save();

      return res.status(400).json({
        message: "The code is incorrect. Please try again."
      });
    }

    // Generate reset token after successful OTP verification
    const resetToken = crypto.randomBytes(32).toString("hex");

    user.passwordResetTokenHash = digest(resetToken);
    user.passwordResetTokenExpires = new Date(Date.now() + 10 * 60_000);

    user.passwordResetOtpHash = undefined;
    user.passwordResetOtpExpires = undefined;
    user.passwordResetOtpAttempts = 0;

    await user.save();

    res.json({
      message: "Email verified. You can now create a new password.",
      resetToken
    });

  } catch (error) {
    next(error);
  }
});

// RESET PASSWORD
router.post("/reset-password", resetLimiter, async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const resetToken = String(req.body.resetToken || "");
    const password = String(req.body.password || "");

    if (
      !/^\S+@\S+\.\S+$/.test(email) ||
      resetToken.length < 32
    ) {
      return res.status(400).json({
        message: "Your password reset session is invalid. Start again."
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        message: "Password must contain at least 8 characters."
      });
    }

    const user = await User.findOne({ email }).select(
      "+passwordResetTokenHash +passwordResetTokenExpires sessionVersion"
    );

    if (
      !user ||
      !user.passwordResetTokenHash ||
      !user.passwordResetTokenExpires ||
      user.passwordResetTokenExpires.getTime() < Date.now() ||
      !safeEqual(digest(resetToken), user.passwordResetTokenHash)
    ) {
      return res.status(400).json({
        message: "Your password reset session is invalid or expired. Start again."
      });
    }

    user.passwordHash = await bcrypt.hash(password, 12);

    // Invalidate existing sessions
    user.sessionVersion = (user.sessionVersion || 0) + 1;

    user.passwordResetOtpHash = undefined;
    user.passwordResetOtpExpires = undefined;
    user.passwordResetOtpSentAt = undefined;
    user.passwordResetOtpAttempts = 0;

    user.passwordResetTokenHash = undefined;
    user.passwordResetTokenExpires = undefined;

    await user.save();

    res.clearCookie(
      "pocketwise_session",
      clearCookieOptions()
    );

    res.json({
      message: "Your password has been reset successfully. Please sign in with your new password."
    });

  } catch (error) {
    next(error);
  }
});

// GET CURRENT USER
router.get("/me", requireAuth, (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email
    }
  });
});

// LOGOUT
router.post("/logout", (_req, res) => {
  res.clearCookie(
    "pocketwise_session",
    clearCookieOptions()
  );

  res.json({ message: "Logged out." });
});

export default router;
