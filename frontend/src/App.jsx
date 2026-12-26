import { useState, useEffect } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import toast, { Toaster } from "react-hot-toast";
import api from "./lib/axios.js";
import { ThemeProvider, useTheme } from "./lib/themeContext.jsx";
import HomePage from "./pages/HomePage.jsx";
import CreatePage from "./pages/CreatePage.jsx";
import NoteDetail from "./pages/NoteDetail.jsx";
import NotFoundPage from "./components/NotFoundPage.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import ArchivePage from "./pages/ArchivePage.jsx";
import TrashPage from "./pages/TrashPage.jsx";
import VerifyEmailPage from "./pages/VerifyEmailPage.jsx";
import ForgotPasswordPage from "./pages/ForgotPasswordPage.jsx";
import ResetPasswordPage from "./pages/ResetPasswordPage.jsx";

function AppShell() {
  const { theme } = useTheme();
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/auth/profile")
      .then((res) => {
        if (res.data.authenticated) {
          setUser(res.data.user);
          const loggedInFlag = sessionStorage.getItem("logged-in-toast");
          if (!loggedInFlag) {
            toast.success(`Welcome back, ${res.data.user.name || "User"}!`);
            sessionStorage.setItem("logged-in-toast", "true");
          }
        } else {
          setUser(null);
          sessionStorage.removeItem("logged-in-toast");
        }
      })
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("notice") === "deletion_cancelled") {
      toast.success("Welcome back! Your scheduled account deletion has been cancelled.");
      params.delete("notice");
      const nextQuery = params.toString();
      window.history.replaceState(
        {},
        "",
        `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ""}`
      );
    }
  }, []);

  const bgClass = theme === "dark" ? "vault-bg-dark" : "vault-bg-light";

  if (loading) {
    return (
      <div className={`flex flex-col items-center justify-center min-h-[100dvh] gap-4 ${bgClass}`}>
        <div className="w-14 h-14 overflow-hidden rounded-2xl border border-emerald-500/30 shadow-lg shadow-emerald-500/10 bg-base-100">
          <img
            src="/mindvault_logo.png"
            alt="MindVault logo"
            className="object-cover w-full h-full animate-pulse"
          />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-base-content/70">
          <span className="loading loading-spinner loading-sm text-emerald-500" />
          <span>Loading MindVault...</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative min-h-[100dvh] overflow-x-hidden ${bgClass}`}>
      <Toaster
        position="top-center"
        reverseOrder={false}
        toastOptions={{
          duration: 3000,
          style: {
            borderRadius: "12px",
            fontSize: "0.875rem",
            background: theme === "dark" ? "#1e293b" : "#ffffff",
            color: theme === "dark" ? "#f1f5f9" : "#0f172a",
            border:
              theme === "dark"
                ? "1px solid rgba(148, 163, 184, 0.2)"
                : "1px solid rgba(15, 23, 42, 0.1)",
            boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.2)",
          },
        }}
      />

      <div key={location.pathname} className="mv-route-enter">
        <Routes location={location}>
          {/* Unauthenticated & Public Auth Routes */}
          <Route
            path="/login"
            element={!user ? <LoginPage setUser={setUser} /> : <Navigate to="/" />}
          />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Authenticated Routes */}
          <Route
            path="/"
            element={user ? <HomePage user={user} setUser={setUser} /> : <Navigate to="/login" />}
          />
          <Route
            path="/profile"
            element={user ? <ProfilePage user={user} setUser={setUser} /> : <Navigate to="/login" />}
          />
          <Route
            path="/archive"
            element={user ? <ArchivePage user={user} setUser={setUser} /> : <Navigate to="/login" />}
          />
          <Route
            path="/trash"
            element={user ? <TrashPage user={user} setUser={setUser} /> : <Navigate to="/login" />}
          />
          <Route
            path="/create"
            element={user ? <CreatePage user={user} setUser={setUser} /> : <Navigate to="/login" />}
          />
          <Route
            path="/notes/:id"
            element={user ? <NoteDetail /> : <Navigate to="/login" />}
          />

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </div>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}

export default App;
