import { Router } from "express";
import { findUserByEmail, createUser, getUserTenants, addUserToTenant, generatePasswordResetToken, resetPassword, verifyPassword, createTenant } from "../services/auth.js";
import { generateAccessToken, generateRefreshToken, storeRefreshToken, revokeRefreshToken, isRefreshTokenValid, verifyToken } from "../services/auth.js";
import { sendPasswordResetEmail } from "../services/email.js";
import { authMiddleware } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { query } from "../db.js";
import logger from "../services/logger.js";

const router = Router();

const authRateLimit = rateLimit({ windowMs: 60000, max: 20 });
const generalRateLimit = rateLimit({ windowMs: 60000, max: 60 });

router.post("/signup", authRateLimit, async (req, res) => {
  try {
    const { email, password, name, tenantName } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters." });
    }

    const existing = await findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: "User already exists." });
    }

    const user = await createUser(email, password, name || email.split("@")[0]);

    const tenant = await createTenant(tenantName || `${user.name}'s Workspace`, null);

    await addUserToTenant(user.id, tenant.id, "admin");

    const accessToken = generateAccessToken({ ...user, tenantId: tenant.id, role: "admin" });
    const refreshToken = generateRefreshToken(user);
    await storeRefreshToken(user.id, refreshToken);

    res.cookie("accessToken", accessToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.cookie("refreshToken", refreshToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });

    logger.info(`User created: ${user.email}`, { userId: user.id, tenantId: tenant.id });

    res.status(201).json({
      user: { id: user.id, email: user.email, name: user.name },
      tenant: { id: tenant.id, name: tenant.name, plan: tenant.plan, role: "admin" },
      accessToken
    });
  } catch (err) {
    logger.error(`Signup failed: ${err.message}`, { stack: err.stack });
    res.status(500).json({ error: err.message });
  }
});

router.post("/login", authRateLimit, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    const user = await findUserByEmail(email);
    if (!user || !user.password_hash) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const valid = await verifyPassword(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Invalid email or password." });
    }

    const tenants = await getUserTenants(user.id);
    const primaryTenant = tenants[0];

    const accessToken = generateAccessToken({ ...user, tenantId: primaryTenant?.tenant_id, role: primaryTenant?.role || "member" });
    const refreshToken = generateRefreshToken(user);
    await storeRefreshToken(user.id, refreshToken);

    res.cookie("accessToken", accessToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.cookie("refreshToken", refreshToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.json({
      user: { id: user.id, email: user.email, name: user.name },
      tenants,
      accessToken
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/refresh", generalRateLimit, async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({ error: "Refresh token required." });
    }

    const valid = await isRefreshTokenValid(refreshToken);
    if (!valid) {
      return res.status(401).json({ error: "Invalid refresh token." });
    }

    const decoded = verifyToken(refreshToken);
    if (decoded.type !== "refresh") {
      return res.status(401).json({ error: "Invalid token type." });
    }

    const tenants = await getUserTenants(decoded.sub);
    const user = { id: decoded.sub, email: decoded.email, tenantId: tenants[0]?.tenant_id, role: tenants[0]?.role || "member" };

    const newAccessToken = generateAccessToken(user);
    const newRefreshToken = generateRefreshToken(user);

    await revokeRefreshToken(refreshToken);
    await storeRefreshToken(decoded.sub, newRefreshToken);

    res.cookie("accessToken", newAccessToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 24 * 60 * 60 * 1000 });
    res.cookie("refreshToken", newRefreshToken, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000 });

    res.json({ accessToken: newAccessToken });
  } catch (err) {
    res.status(401).json({ error: "Invalid refresh token." });
  }
});

router.post("/logout", authMiddleware, async (req, res) => {
  try {
    const refreshToken = req.cookies?.refreshToken;
    if (refreshToken) {
      await revokeRefreshToken(refreshToken);
    }

    res.clearCookie("accessToken");
    res.clearCookie("refreshToken");
    res.json({ message: "Logged out successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/forgot-password", authRateLimit, async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ error: "Email is required." });
    }

    const token = await generatePasswordResetToken(email);

    if (token) {
      const resetLink = `${process.env.DASHBOARD_URL || "http://localhost:5173"}/reset-password?token=${token}`;
      await sendPasswordResetEmail(email, resetLink);
    }

    res.json({ message: "If an account exists with that email, a reset link has been sent." });
  } catch (err) {
    logger.warn("Forgot password error", { email: req.body?.email, error: err.message });
    res.json({ message: "If an account exists with that email, a reset link has been sent." });
  }
});

router.post("/reset-password", authRateLimit, async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({ error: "Token and new password are required." });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters." });
    }

    await resetPassword(token, newPassword);
    res.json({ message: "Password reset successfully." });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get("/me", authMiddleware, async (req, res) => {
  try {
    const tenants = await getUserTenants(req.user.id);
    res.json({
      user: { id: req.user.id, email: req.user.email, name: req.user.name },
      tenants
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/providers/health", authMiddleware, async (req, res) => {
  const providers = {
    openai: !!process.env.OPENAI_API_KEY,
    deepgram: !!process.env.DEEPGRAM_API_KEY,
    elevenlabs: !!process.env.ELEVENLABS_API_KEY,
    twilio: !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN),
    stripe: !!process.env.STRIPE_SECRET_KEY
  };

  const allConfigured = Object.values(providers).every(v => v);

  res.json({
    status: allConfigured ? "ready" : "incomplete",
    providers,
    message: allConfigured ? "All providers configured" : "Some providers need API keys"
  });
});

export { router as authRouter };
