// Fetch wrappers for backend calls. Both always send the httpOnly auth cookie.
//
// The access token lives in an httpOnly cookie set by the backend at login, so
// it is never readable by JavaScript. For the browser to attach that cookie to
// a cross-origin (localhost:8081 -> localhost:3000) request, the fetch must use
// credentials: "include". Routing every API call through these helpers
// guarantees that without repeating it at each call site.

let onUnauthorized = null;

// AppProvider registers the handler that logs the admin out.
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// Sends the cookie only. Use this for endpoints that answer 401 for reasons
// other than a dead session, e.g. POST /api/auth/login (wrong password) or
// PUT /api/auth/credentials (wrong current password).
export function credentialFetch(input, options = {}) {
  return fetch(input, { ...options, credentials: "include" });
}

// For authenticated calls. A 401 means the cookie's access token is missing,
// expired or revoked (see backend/middleware/auth.js), so the admin is logged
// out. The response is still returned so the caller can finish its own error
// handling.
export async function apiFetch(input, options = {}) {
  const res = await credentialFetch(input, options);
  if (res.status === 401 && onUnauthorized) onUnauthorized();
  return res;
}
