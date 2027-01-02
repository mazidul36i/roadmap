import React, { useState } from "react";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { auth } from "@lib/firebase";
import { BrandMark } from "@app/BrandMark";

// Firebase error codes, in words a person can act on.
const AUTH_ERRORS: Record<string, string> = {
  "auth/invalid-credential": "That email and password don't match.",
  "auth/wrong-password": "That email and password don't match.",
  "auth/user-not-found": "No account uses that email.",
  "auth/invalid-email": "That email address doesn't look right.",
  "auth/email-already-in-use": "An account already uses that email. Sign in instead.",
  "auth/weak-password": "Use a password of at least 6 characters.",
  "auth/too-many-requests": "Too many tries. Wait a minute, then try again.",
  "auth/network-request-failed": "Can't reach the server. Check your connection.",
};

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const { user } = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(user, { displayName: name.trim() });
      }
    } catch (err: any) {
      setError(AUTH_ERRORS[err?.code] ?? "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    setError("");
    setNotice("");
    if (!email.trim()) {
      setError("Enter your email above, then choose Forgot password.");
      return;
    }
    try {
      await sendPasswordResetEmail(auth, email.trim());
      // Same words whether or not the account exists, so the form doesn't reveal who has one.
      setNotice(`If an account uses ${email.trim()}, a reset link is on its way. Check your inbox.`);
    } catch (err: any) {
      if (err?.code === "auth/user-not-found") setNotice(`If an account uses ${email.trim()}, a reset link is on its way. Check your inbox.`);
      else setError(AUTH_ERRORS[err?.code] ?? "Couldn't send the reset email. Try again.");
    }
  };

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-header">
          <BrandMark size={44} />
          <h1>{isLogin ? "Sign in to Forge" : "Create your Forge account"}</h1>
          <p>Your prep, pipeline and notes, saved to your account.</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          {error && <div className="login-error" role="alert">{error}</div>}
          {notice && <div className="login-notice" role="status">{notice}</div>}

          {!isLogin && (
            <div className="form-group">
              <label htmlFor="login-name">Name</label>
              <input id="login-name" type="text" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="login-email">Email</label>
            <input id="login-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
          </div>

          <div className="form-group">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete={isLogin ? "current-password" : "new-password"}
              minLength={6}
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
            <label className="login-show">
              <input type="checkbox" checked={showPassword} onChange={e => setShowPassword(e.target.checked)} /> Show password
            </label>
          </div>

          <button type="submit" disabled={loading} className="login-button">
            {loading ? "One moment…" : isLogin ? "Sign in" : "Create account"}
          </button>
        </form>

        <div className="login-footer">
          {isLogin && (
            <button type="button" className="toggle-auth" onClick={resetPassword}>
              Forgot password?
            </button>
          )}
          <button
            type="button"
            className="toggle-auth"
            onClick={() => {
              setIsLogin(!isLogin);
              setError("");
              setNotice("");
            }}
          >
            {isLogin ? "New here? Create an account" : "Have an account? Sign in"}
          </button>
        </div>
      </div>
    </div>
  );
}
