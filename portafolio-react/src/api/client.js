export const API_URL =
  import.meta.env.VITE_API_URL ??
  `http://${window.location.hostname || "127.0.0.1"}:5000`;

export function resolveMediaUrl(url) {
  if (!url) return "";
  if (/^(https?:|data:|blob:)/i.test(url)) return url;
  const base = API_URL.replace(/\/+$/, "");
  const path = url.startsWith("/") ? url : `/${url}`;
  return `${base}${path}`;
}

export async function apiRequest(endpoint, options = {}) {
  const response = await fetch(`${API_URL}${endpoint}`, {
    credentials: "include",
    ...options,
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  return { ...data, status: response.status, okStatus: response.ok };
}

export function postJson(endpoint, payload = {}) {
  return apiRequest(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function postFormData(endpoint, formData) {
  return apiRequest(endpoint, {
    method: "POST",
    body: formData,
  });
}