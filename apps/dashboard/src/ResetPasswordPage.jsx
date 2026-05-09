import React, { useState } from "react";
import { getRuntimeConfig } from "./api.js";

async function apiCall(path, opts = {}) {
  const cfg = opts.config || getRuntimeConfig();
  const base = cfg.apiBase || import.meta.env.VITE_API_BASE_URL || "/api";
  const key = cfg.apiKey || import.meta.env.VITE_INTERNAL_API_KEY || "";
  const res = await fetch(`${base}${path}`, {
    ...opts,
    headers: { "Content-Type": "application/json", "x-api-key": key, ...(opts.headers || {}) }
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export function ResetPasswordPage({ onNavigate }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const params = new URLSearchParams(window.location.search);
  const token = params.get("token");

  if (!token) {
    return (
      <div className="authPage">
        <div className="authCard">
          <div className="authHeader">
            <h1>Invalid Link</h1>
            <p>This password reset link is invalid or has expired.</p>
          </div>
          <button className="authButton" onClick={() => onNavigate("forgot-password")}>
            Request New Reset Link
          </button>
        </div>
      </div>
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      await apiCall(`/v1/auth/reset-password`, {
        method: "POST",
        body: JSON.stringify({ token, newPassword: password }),
      });
      setSuccess(true);
    } catch (err) {
      setError(err.message || "Failed to reset password");
    } finally {
      setLoading(false);
    }
  }

  if (success) {
    return (
      <div className="authPage">
        <div className="authCard">
          <div className="authHeader">
            <h1>Password Reset</h1>
          </div>
          <div className="authSuccess">
            <p><strong>Your password has been reset.</strong></p>
            <p>You can now log in with your new password.</p>
          </div>
          <div className="authFooter">
            <p><span className="authLink" onClick={() => onNavigate("login")}>Go to Login</span></p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authHeader">
          <h1>Reset Password</h1>
          <p>Enter your new password below</p>
        </div>
        <form className="authForm" onSubmit={handleSubmit}>
          <label>
            New Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 8 characters"
              required
              minLength={8}
            />
          </label>
          <label>
            Confirm Password
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              required
              minLength={8}
            />
          </label>
          {error && <div className="authError">{error}</div>}
          <button className="authButton" type="submit" disabled={loading}>
            {loading ? "Resetting..." : "Reset Password"}
          </button>
        </form>
        <div className="authFooter">
          <p><span className="authLink" onClick={() => onNavigate("login")}>Back to Login</span></p>
        </div>
      </div>
    </div>
  );
}
