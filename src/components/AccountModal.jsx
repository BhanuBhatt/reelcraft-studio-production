import { useState } from "react";
import { Cloud, CloudOff, Eye, EyeOff, Lock, LogOut, Mail, RefreshCw, User, X } from "lucide-react";
import {
  friendlyAuthError,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
  signUpWithEmail
} from "../firebase/sync";

function GoogleMark() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.85-.07-1.67-.22-2.46H12v4.65h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.81Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.93-2.92l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.27v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.37l4-3.1Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.63l4 3.1C6.22 6.88 8.87 4.77 12 4.77Z" />
    </svg>
  );
}

export default function AccountModal({
  open,
  user,
  syncState,
  videosCount,
  assetsCount,
  onClose,
  onManualSync,
  showToast
}) {
  const [mode, setMode] = useState("signin"); // "signin" | "signup"
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (!open) return null;

  async function handleGoogle() {
    setErrorMsg("");
    setLoading(true);
    try {
      await signInWithGoogle();
      showToast("Signed in — syncing...");
    } catch (err) {
      setErrorMsg(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleEmailSubmit(e) {
    e.preventDefault();
    setErrorMsg("");
    if (mode === "signup" && !fullName.trim()) {
      setErrorMsg("Enter your name.");
      return;
    }
    if (!email.trim() || !password) {
      setErrorMsg("Enter email and password.");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signin") {
        await signInWithEmail(email, password);
        showToast("Signed in — syncing...");
      } else {
        await signUpWithEmail(fullName, email, password);
        showToast("Account created — syncing...");
      }
      setPassword("");
    } catch (err) {
      setErrorMsg(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    setLoading(true);
    try {
      await signOutUser();
      showToast("Signed out");
      onClose();
    } catch (err) {
      setErrorMsg(friendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  }

  const syncLabel =
    syncState === "synced"
      ? "Synced"
      : syncState === "syncing"
      ? "Syncing..."
      : syncState === "error"
      ? "Setup Needed"
      : "Connected";

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="export-modal account-modal">
        <div className="modal-head">
          <h2 id="account-modal-title">{user ? "Account" : mode === "signin" ? "Sign In" : "Create Account"}</h2>
          <button
            type="button"
            className="icon-close"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={14} />
          </button>
        </div>

        <div className="modal-body account-body">
          {user ? (
            <>
              <div className="export-option-card account-signed-card">
                <div className="account-profile-row">
                  <div className="account-avatar">
                    {(user.displayName || user.email || "U").slice(0, 1).toUpperCase()}
                  </div>
                  <div className="account-user-info">
                    <div className="account-display-name">{user.displayName || "Account"}</div>
                    <div className="account-email-sub">{user.email}</div>
                  </div>
                  <span className={`sync-pill ${syncState || "synced"}`}>
                    {syncState === "error" ? <CloudOff size={12} /> : <Cloud size={12} />}
                    {syncLabel}
                  </span>
                </div>

                <div className="account-stats-row">
                  <div className="account-stat-chip">
                    <strong>{videosCount}</strong>
                    <span>Videos</span>
                  </div>
                  <div className="account-stat-chip">
                    <strong>{assetsCount}</strong>
                    <span>Cutouts</span>
                  </div>
                </div>
              </div>

              {errorMsg && <div className="account-error">{errorMsg}</div>}

              <div className="account-action-row">
                <button
                  type="button"
                  className="ghost-btn account-foot-btn"
                  disabled={loading || syncState === "syncing"}
                  onClick={onManualSync}
                >
                  <RefreshCw size={13} />
                  Sync Now
                </button>
                <button
                  type="button"
                  className="danger-btn account-foot-btn"
                  disabled={loading}
                  onClick={handleSignOut}
                >
                  <LogOut size={13} />
                  Sign Out
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                className="account-google-btn"
                disabled={loading}
                onClick={handleGoogle}
              >
                <GoogleMark />
                <span>Continue with Google</span>
              </button>

              <div className="account-divider">
                <span>OR</span>
              </div>

              <div className="account-mode-tabs">
                <button
                  type="button"
                  className={`account-mode-btn ${mode === "signin" ? "active" : ""}`}
                  onClick={() => {
                    setMode("signin");
                    setErrorMsg("");
                  }}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  className={`account-mode-btn ${mode === "signup" ? "active" : ""}`}
                  onClick={() => {
                    setMode("signup");
                    setErrorMsg("");
                  }}
                >
                  Create Account
                </button>
              </div>

              <form className="account-form" onSubmit={handleEmailSubmit}>
                {mode === "signup" && (
                  <div className="auth-field">
                    <User size={15} className="auth-field-icon" />
                    <input
                      type="text"
                      className="auth-input"
                      placeholder="Full name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                    />
                  </div>
                )}

                <div className="auth-field">
                  <Mail size={15} className="auth-field-icon" />
                  <input
                    type="email"
                    className="auth-input"
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                  />
                </div>

                <div className="auth-field">
                  <Lock size={15} className="auth-field-icon" />
                  <input
                    type={showPass ? "text" : "password"}
                    className="auth-input has-toggle"
                    placeholder={mode === "signup" ? "Password (6+ chars)" : "Password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  />
                  <button
                    type="button"
                    className="auth-eye-btn"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? "Hide password" : "Show password"}
                  >
                    {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>

                {errorMsg && <div className="account-error">{errorMsg}</div>}

                <button
                  type="submit"
                  className="primary-pill account-submit-btn"
                  disabled={loading}
                >
                  {loading
                    ? "Please wait..."
                    : mode === "signin"
                    ? "Sign In"
                    : "Create Account"}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
