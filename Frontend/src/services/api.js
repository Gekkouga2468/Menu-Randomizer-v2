import { auth } from "../firebase";

// Flask backend URL
const API_BASE_URL =
  import.meta.env.VITE_API_URL || "http://127.0.0.1:5000/api";
// Centralized API request function
export async function apiRequest(
  endpoint,
  { method = "GET", body, requiresAuth = false } = {},
) {
  const headers = {};

  // Attach JSON header when sending data
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  // Attach Firebase ID token for protected endpoints
  if (requiresAuth) {
    const user = auth.currentUser;

    if (!user) {
      throw new Error("Authentication required");
    }

    const token = await user.getIdToken();

    headers["Authorization"] = `Bearer ${token}`;
  }

  // Send request to Flask
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Read backend response
  const data = await response.json().catch(() => null);

  // Handle unsuccessful requests
  if (!response.ok) {
    const error = new Error(data?.error || "API request failed");

    error.status = response.status;
    error.data = data;

    throw error;
  }

  return data;
}
