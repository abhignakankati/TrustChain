import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:4000";

export const api = axios.create({
  baseURL: API_BASE_URL,
});

let refreshPromise: Promise<string | null> | null = null;

function clearStoredSession() {
  localStorage.removeItem("iam_jwt");
  localStorage.removeItem("iam_refresh_token");
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("trustchain:auth-expired"));
  }
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem("iam_refresh_token");
  if (!refreshToken) return null;

  if (!refreshPromise) {
    refreshPromise = axios
      .post(`${API_BASE_URL}/api/auth/refresh`, { refreshToken })
      .then(({ data }) => {
        if (data?.token) {
          localStorage.setItem("iam_jwt", data.token);
        }
        if (data?.refreshToken) {
          localStorage.setItem("iam_refresh_token", data.refreshToken);
        }
        return (data?.token as string) ?? null;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }

  return refreshPromise;
}

/**
 * Attaches the JWT to every outgoing request if one is stored. Reads from
 * localStorage on each request so a fresh login or refresh is picked up
 * without requiring a page reload.
 */
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("iam_jwt");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * On a 401 from a non-auth endpoint, attempts a single-flight token refresh
 * before clearing the session and returning to the signed-out state.
 */
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config as (typeof error.config & { _retry?: boolean }) | undefined;
    const url = originalRequest?.url ?? "";
    const isAuthEndpoint =
      url.includes("/api/auth/refresh") ||
      url.includes("/api/auth/verify") ||
      url.includes("/api/auth/logout");

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthEndpoint) {
      originalRequest._retry = true;
      const newToken = await refreshAccessToken();
      if (newToken) {
        originalRequest.headers.Authorization = `Bearer ${newToken}`;
        return api(originalRequest);
      }
      clearStoredSession();
    } else if (error.response?.status === 401) {
      clearStoredSession();
    }

    return Promise.reject(error);
  }
);
