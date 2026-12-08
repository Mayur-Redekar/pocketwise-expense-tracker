import jwt from "jsonwebtoken";
import User from "../models/User.js";

export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.pocketwise_session;
    if (!token) return res.status(401).json({ message: "Please log in to continue." });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select("name email sessionVersion");
    if (!user) return res.status(401).json({ message: "Session is no longer valid. Please log in again." });
    if ((payload.sv ?? 0) !== (user.sessionVersion || 0)) {
      res.clearCookie("pocketwise_session", clearCookieOptions());
      return res.status(401).json({ message: "Your password was changed. Please log in again." });
    }
    req.user = user;
    next();
  } catch {
    res.clearCookie("pocketwise_session", clearCookieOptions());
    return res.status(401).json({ message: "Your session expired. Please log in again." });
  }
}

export function cookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 21 * 24 * 60 * 60 * 1000 };
}

export function clearCookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" };
}
