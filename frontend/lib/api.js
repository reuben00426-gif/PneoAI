export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export const getStoredToken = () => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
};

export const setStoredToken = (token) => {
  if (typeof window === "undefined") return;
  if (token) {
    localStorage.setItem("token", token);
  } else {
    localStorage.removeItem("token");
  }
};

export async function readApiResponse(response, fallbackMessage) {
  let data = {};

  try {
    data = await response.json();
  } catch (error) {
    data = {};
  }

  if (response.ok) {
    return data;
  }

  const statusMessages = {
    400: data.error || "Check the details and try again.",
    401: "Please log in again.",
    403: data.error || "You do not have permission to do that.",
    404: "That item could not be found.",
    409: data.error || "This already exists.",
  };

  const error = new Error(
    statusMessages[response.status] ||
      (response.status >= 500
        ? "The server could not complete that request. Please try again."
        : fallbackMessage),
  );
  error.status = response.status;
  throw error;
}

export async function apiFetch(path, options = {}) {
  const token = options.token ?? getStoredToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  return fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });
}

export async function apiRequest(path, options = {}, fallbackMessage = "Request failed.") {
  const response = await apiFetch(path, options);
  return readApiResponse(response, fallbackMessage);
}
