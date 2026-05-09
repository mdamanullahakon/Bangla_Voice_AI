import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query, shouldUseMemoryFallback } from "../db.js";

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is required");
  }
  return secret;
}

function getExpiresIn() {
  return process.env.JWT_EXPIRES_IN || "24h";
}
const REFRESH_TOKEN_EXPIRES_IN = "7d";

const memUsers = new Map();
const memTenants = new Map();
const memUserTenants = [];
const memRefreshTokens = new Map();
const memPasswordResets = new Map();
let memUserIdCounter = 1;
let memTenantIdCounter = 1;

function useMem() { return shouldUseMemoryFallback(); }

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function generateAccessToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, tenantId: user.tenantId },
    getSecret(),
    { expiresIn: getExpiresIn() }
  );
}

export function generateRefreshToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, type: "refresh" },
    getSecret(),
    { expiresIn: REFRESH_TOKEN_EXPIRES_IN }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, getSecret());
}

export async function createUser(email, password, name) {
  const passwordHash = await hashPassword(password);
  if (useMem()) {
    const id = String(memUserIdCounter++);
    const user = { id, email, password_hash: passwordHash, name: name || email.split("@")[0], email_verified: false, created_at: new Date() };
    memUsers.set(email, user);
    return { id: user.id, email: user.email, name: user.name, email_verified: user.email_verified, created_at: user.created_at };
  }
  const result = await query(
    `INSERT INTO users (email, password_hash, name, email_verified)
     VALUES ($1, $2, $3, false)
     RETURNING id, email, name, email_verified, created_at`,
    [email, passwordHash, name]
  );
  return result.rows[0];
}

export async function findUserByEmail(email) {
  if (useMem()) {
    return memUsers.get(email) || null;
  }
  const result = await query(
    "SELECT id, email, password_hash, name, email_verified, created_at FROM users WHERE email = $1",
    [email]
  );
  return result.rows[0] || null;
}

export async function getUserTenants(userId) {
  if (useMem()) {
    return memUserTenants.filter(ut => ut.user_id === userId).map(ut => ({
      tenant_id: ut.tenant_id,
      tenant_name: ut.tenant_name,
      plan: ut.plan,
      role: ut.role
    }));
  }
  const result = await query(
    `SELECT t.id as tenant_id, t.name as tenant_name, t.plan, ut.role
     FROM user_tenants ut
     JOIN tenants t ON ut.tenant_id = t.id
     WHERE ut.user_id = $1`,
    [userId]
  );
  return result.rows;
}

export async function addUserToTenant(userId, tenantId, role = "member") {
  if (useMem()) {
    const existing = memUserTenants.find(ut => ut.user_id === userId && ut.tenant_id === tenantId);
    if (existing) return;
    const tenant = memTenants.get(tenantId);
    memUserTenants.push({
      user_id: userId,
      tenant_id: tenantId,
      tenant_name: tenant ? tenant.name : "Default Workspace",
      plan: tenant ? tenant.plan : "free",
      role
    });
    return;
  }
  await query(
    `INSERT INTO user_tenants (user_id, tenant_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, tenant_id) DO NOTHING`,
    [userId, tenantId, role]
  );
}

export async function createTenant(name, domain) {
  if (useMem()) {
    const id = String(memTenantIdCounter++);
    const tenant = { id, name: name || "Default Workspace", domain: domain || null, plan: "free" };
    memTenants.set(id, tenant);
    return { id: tenant.id, name: tenant.name, plan: tenant.plan };
  }
  const result = await query(
    "INSERT INTO tenants (name, domain, plan) VALUES ($1, $2, 'free') RETURNING id, name, plan",
    [name, domain]
  );
  return result.rows[0];
}

export async function storeRefreshToken(userId, token) {
  if (useMem()) {
    memRefreshTokens.set(token, { userId, token, createdAt: new Date() });
    return;
  }
  await query(
    `INSERT INTO refresh_tokens (user_id, token)
     VALUES ($1, $2)`,
    [userId, token]
  );
}

export async function revokeRefreshToken(token) {
  if (useMem()) {
    memRefreshTokens.delete(token);
    return;
  }
  await query("DELETE FROM refresh_tokens WHERE token = $1", [token]);
}

export async function isRefreshTokenValid(token) {
  if (useMem()) {
    return memRefreshTokens.has(token);
  }
  const result = await query("SELECT id FROM refresh_tokens WHERE token = $1", [token]);
  return result.rows.length > 0;
}

export async function generatePasswordResetToken(email) {
  const user = await findUserByEmail(email);
  if (!user) return null;

  const token = jwt.sign({ sub: user.id, email: user.email, type: "reset" }, getSecret(), { expiresIn: "1h" });

  if (useMem()) {
    memPasswordResets.set(token, { userId: user.id, token, expiresAt: new Date(Date.now() + 3600000) });
    return token;
  }

  await query(
    `INSERT INTO password_resets (user_id, token, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '1 hour')`,
    [user.id, token]
  );

  return token;
}

export async function resetPassword(token, newPassword) {
  if (useMem()) {
    const reset = memPasswordResets.get(token);
    if (!reset || reset.expiresAt < new Date()) {
      throw new Error("Invalid or expired reset token");
    }
    for (const user of memUsers.values()) {
      if (user.id === reset.userId) {
        user.password_hash = await hashPassword(newPassword);
        break;
      }
    }
    memPasswordResets.delete(token);
    return;
  }

  const result = await query(
    "SELECT user_id FROM password_resets WHERE token = $1 AND expires_at > NOW()",
    [token]
  );

  if (result.rows.length === 0) {
    throw new Error("Invalid or expired reset token");
  }

  const passwordHash = await hashPassword(newPassword);
  await query("UPDATE users SET password_hash = $1 WHERE id = $2", [passwordHash, result.rows[0].user_id]);
  await query("DELETE FROM password_resets WHERE token = $1", [token]);
  await query("DELETE FROM refresh_tokens WHERE user_id = $1", [result.rows[0].user_id]);
}
