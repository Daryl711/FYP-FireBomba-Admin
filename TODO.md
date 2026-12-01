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

- [ ] **Audit log uses a temporary old-schema workaround — needs a permanent fix.**
  - **Symptom:** The Audit Log tab showed "Failed to fetch audit logs" (Supabase error `42703: column audit_logs.admin_id does not exist`).
  - **Cause:** The live `audit_logs` table still has the old layout from commit `21d4169` (`user_id`, `entity`, `entity_id`, `room_name`, `sensor_id`, `sensor_type`). Commit `7ea5a99` changed the code and `backend/sql/supabase.sql` to a new layout (`admin_id`, `target_type`, `target_id`, `target_name`), but `CREATE TABLE IF NOT EXISTS` never replaced the existing table.
  - **Temporary fix (for the presentation):** `backend/models/auditLog.js` maps between the two layouts. Writes go to the old columns, with lowercase `entity` and the target name in `room_name`. Reads are mapped back to the new shape, so the controllers and the frontend are unchanged. Old free-text actions (`Camera Enabled`/`Camera Disabled`) are shown as `UPDATE`, and `LOGIN` rows have no frontend label, so they show as "Other".
  - **Permanent fix:**
    - Migrate the table to the schema in `backend/sql/supabase.sql`. Either drop and recreate it, or `ALTER` it: rename `user_id`→`admin_id`, `entity`→`target_type` (uppercased), `entity_id`→`target_id` and `room_name`→`target_name`; convert the camera/LOGIN rows; drop `sensor_id`/`sensor_type`; add the CHECK constraints.
    - Then remove the mapping from `auditLog.js`.
    - Find out what is still writing old-format rows (e.g. camera toggles on 2026-12-01). It may be an outdated backend on EC2 or another app sharing the database. Update it too.
    - Consider making `AuditLog.record` failures visible: they currently fail silently.

- [ ] **Frontend/backend endpoint drift:** `AdminUsersTab` posts to `/api/user/add-user` and deletes via `/api/auth/users/:id`, but the backend exposes `POST /api/user` and `DELETE /api/user`. Make the two sides match.

## Cleanup

- [ ] Bring `backend/sql/supabase.sql` in line with the code (add the `user_roles` table and the `rooms.status` column).
- [ ] Update the README to describe the Supabase setup instead of XAMPP/MySQL.
- [ ] Remove the leftover `mysql2` and `jsonwebtoken` dependencies from `backend/package.json`.
