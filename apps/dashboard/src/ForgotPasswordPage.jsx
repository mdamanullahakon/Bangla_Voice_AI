import React, { useState } from "react";
import { getRuntimeConfig } from "./api.js";

export function ForgotPasswordPage({ onNavigate }) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const cfg = getRuntimeConfig();
      const base = cfg.apiBase || import.meta.env.VITE_API_BASE_URL || "/api";

      const res = await fetch(`${base}/v1/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
        credentials: "include"
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      setSent(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="authPage">
        <div className="authCard">
          <div className="authHeader">
            <h1>BVAI</h1>
            <p>Check your email</p>
          </div>
          <div className="authSuccess">
            <p>A password reset link has been sent to <strong>{email}</strong></p>
            <p>Check your inbox and follow the instructions.</p>
          </div>
          <div className="authFooter">
            <span className="authLink" onClick={() => onNavigate("login")}>
              Back to sign in
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authHeader">
          <h1>BVAI</h1>
          <p>Reset your password</p>
        </div>

        <form onSubmit={handleSubmit} className="authForm">
          {error && <div className="authError">{error}</div>}

          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
              autoComplete="email"
            />
          </label>

          <button type="submit" className="authButton" disabled={loading}>
            {loading ? "Sending..." : "Send Reset Link"}
          </button>
        </form>

        <div className="authFooter">
          <span className="authLink" onClick={() => onNavigate("login")}>
            Back to sign in
          </span>
        </div>
      </div>
    </div>
  );
}
