const supabase = require("../config/supabase");

// How many rows GET /api/audit-logs returns, newest first.
const MAX_LOGS = Number(process.env.AUDIT_LOG_LIMIT) || 500;

// TEMPORARY (see TODO.md): the live Supabase `audit_logs` table still has the
// OLD layout (user_id, entity, entity_id, room_name, sensor_id, sensor_type)
// instead of the one in sql/supabase.sql (admin_id, target_type, target_id,
// target_name). This module translates between the two so the rest of the
// code (controllers + frontend) keeps using the new shape. Remove the mapping
// once the table is migrated.

// Old `entity` values (lowercase) -> new target_type.
const ENTITY_TO_TARGET = {
  bilik: "BILIK",
  room: "ROOM",
  user: "USER",
  alert: "ALERT",
  account: "ACCOUNT",
  admin: "ACCOUNT", // old LOGIN rows
};

// Old rows used free-text actions for camera toggles.
const OLD_ACTION_TO_NEW = {
  "Camera Enabled": "UPDATE",
  "Camera Disabled": "UPDATE",
};

// Records one admin action. `req` supplies who did it (set by the auth
// middleware). Never throws: a failed audit write is logged to the console
// but must not undo or fail the change the admin already made.
exports.record = async (req, { action, targetType, targetId, targetName, details }) => {
  try {
    const { error } = await supabase.from("audit_logs").insert({
      user_id: req.user?.id ?? null,
      performed_by: req.user?.email ?? null,
      action,
      entity: targetType ? String(targetType).toLowerCase() : null,
      entity_id: targetId == null ? null : String(targetId),
      room_name: targetName ?? null,
      details: details || null,
    });
    if (error) throw error;
  } catch (err) {
    console.error("Audit log write failed:", err);
  }
};

exports.getLogs = async () => {
  const { data, error } = await supabase
    .from("audit_logs")
    .select(
      "log_id, user_id, performed_by, action, entity, entity_id, room_name, sensor_type, details, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(MAX_LOGS);

  if (error) throw error;

  return data.map((row) => {
    const oldAction = OLD_ACTION_TO_NEW[row.action];
    const entity = row.entity ? String(row.entity).toLowerCase() : null;
    // Camera rows have no entity but name the room.
    const targetType =
      ENTITY_TO_TARGET[entity] ??
      (row.entity ? String(row.entity).toUpperCase() : row.room_name ? "ROOM" : null);
    const details = oldAction
      ? [row.action, row.details].filter(Boolean).join(" — ")
      : row.details;

    return {
      log_id: row.log_id,
      admin_id: row.user_id,
      performed_by: row.performed_by,
      action: oldAction ?? row.action,
      target_type: targetType,
      target_id: row.entity_id,
      target_name: row.room_name,
      details,
      created_at: row.created_at,
    };
  });
};
