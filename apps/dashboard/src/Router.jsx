import React, { useEffect, useState } from "react";
import { useAuthStore } from "./authStore.js";
import { LoginPage } from "./LoginPage.jsx";
import { SignupPage } from "./SignupPage.jsx";
import { ForgotPasswordPage } from "./ForgotPasswordPage.jsx";
import { ResetPasswordPage } from "./ResetPasswordPage.jsx";
import { HomePage } from "./HomePage.jsx";
import { App } from "./App.jsx";

export function Router() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const checkAuth = useAuthStore((s) => s.checkAuth);
  const [page, setPage] = useState("home");
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    checkAuth().then((ok) => {
      setAuthChecked(true);
    });
  }, []);

  if (!authChecked) {
    return <div className="authPage"><div className="authCard"><p>Loading...</p></div></div>;
  }

  if (isAuthenticated) {
    return <App />;
  }

  const params = new URLSearchParams(window.location.search);
  if (params.get("token")) {
    return <ResetPasswordPage onNavigate={setPage} />;
  }

  switch (page) {
    case "login":
      return <LoginPage onNavigate={setPage} />;
    case "signup":
      return <SignupPage onNavigate={setPage} />;
    case "forgot-password":
      return <ForgotPasswordPage onNavigate={setPage} />;
    default:
      return <HomePage onNavigate={setPage} />;
  }
}
