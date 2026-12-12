import { useState } from "react";
import { useAuth } from "../context/AuthContext";

export default function AuthButton() {
  const { user, loading, loginWithGoogle, logout } = useAuth();

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");

  // Handle Google Sign-In

  async function handleLogin() {
    setProcessing(true);
    setError("");

    try {
      await loginWithGoogle();
    } catch (error) {
      console.error("Login failed:", error);
      setError("Unable to sign in. Please try again.");
    } finally {
      setProcessing(false);
    }
  }

  // Handle Sign-Out
  async function handleLogout() {
    setProcessing(true);
    setError("");

    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
      setError("Unable to sign out. Please try again.");
    } finally {
      setProcessing(false);
    }
  }

  // Wait for Firebase authentication
  if (loading) {
    return <span>Loading...</span>;
  }

  return (
    <div className="auth-container">
      {user ? (
        <div className="auth-user">
          {user.photoURL && (
            <img
              src={user.photoURL}
              alt="Profile"
              className="auth-avatar"
              referrerPolicy="no-referrer"
            />
          )}

          <span>{user.displayName || user.email}</span>

          <button onClick={handleLogout} disabled={processing}>
            {processing ? "Signing out..." : "Sign Out"}
          </button>
        </div>
      ) : (
        <button onClick={handleLogin} disabled={processing}>
          {processing ? "Signing in..." : "Sign in with Google"}
        </button>
      )}

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
