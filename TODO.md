# TODO

## Bugs

- [x] **Expired token does not log the user out** — fixed: `expiresAt` stored at login, auto-logout timer in `AppContext`, `apiFetch` (`src/api/client.js`) logs out on 401, root navigator gated on `user`. Follow-up: silent refresh with the refresh token so admins aren't kicked out every hour.
  - **Symptom:** When the Supabase access token expires (default ~1 hour), the admin stays on the dashboard. Every API call fails with `401 Invalid or expired token`, but the user is never sent back to the login screen.
  - **Cause:** `frontend/src/context/AppContext.js` saves `user` (including `token`) to `localStorage` and loads it back on startup without checking whether it has expired. None of the `Admin*Tab` screens handle a `401` response. They show it as an ordinary fetch error. The refresh token from the login session is never used.
  - **Fix ideas:**
    - Store `expires_at` (and possibly `refresh_token`) from `data.session` in `AdminLogin.js`.
    - On app load, drop a stored user whose `expires_at` has passed.
    - Add a shared fetch helper (e.g. `src/api/client.js`) that adds the `Authorization` header and, on a `401`, calls `setUser(null)` and `supabase.auth.signOut()` so the app returns to `AdminLogin`. Move the screens over to it.
    - Optional: refresh the session silently before it expires instead of logging the user out.

- [ ] **Frontend/backend endpoint drift:** `AdminUsersTab` posts to `/api/user/add-user` and deletes via `/api/auth/users/:id`, but the backend exposes `POST /api/user` and `DELETE /api/user`. Make the two sides match.

## Cleanup

- [ ] Bring `backend/sql/supabase.sql` in line with the code (add the `user_roles` table and the `rooms.status` column).
- [ ] Update the README to describe the Supabase setup instead of XAMPP/MySQL.
- [ ] Remove the leftover `mysql2` and `jsonwebtoken` dependencies from `backend/package.json`.
