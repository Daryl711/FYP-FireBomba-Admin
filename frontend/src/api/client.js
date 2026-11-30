// Thin wrapper around fetch for authenticated backend calls.
//
// A 401 from the backend means the Supabase access token is missing, expired
// or revoked (see backend/middleware/auth.js), so the admin is logged out.
// AppProvider registers the handler; the response is still returned so the
// caller can finish its own error handling.
//
// Don't use this for endpoints that answer 401 for other reasons, e.g.
// POST /api/auth/login (wrong password) or PUT /api/auth/credentials (wrong
// current password).

let onUnauthorized = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

export async function apiFetch(url, options) {
  const res = await fetch(url, options);
  if (res.status === 401 && onUnauthorized) onUnauthorized();
  return res;
}
