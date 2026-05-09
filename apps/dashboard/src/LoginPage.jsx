import React, { useState } from "react";
import { useAuthStore } from "./authStore.js";

export function LoginPage({ onNavigate }) {
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    try {
      await login(email, password);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="authPage">
      <div className="authCard">
        <div className="authHeader">
          <h1>BVAI</h1>
          <p>Bangla Voice AI Platform</p>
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

          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
              autoComplete="current-password"
            />
          </label>

          <button type="submit" className="authButton" disabled={loading}>
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="authFooter">
          <p>
            Don't have an account?{" "}
            <span className="authLink" onClick={() => onNavigate("signup")}>
              Sign up
            </span>
          </p>
          <span className="authLink" onClick={() => onNavigate("forgot-password")}>
            Forgot password?
          </span>
        </div>
      </div>
    </div>
  );
}
