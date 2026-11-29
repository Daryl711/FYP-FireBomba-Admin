const supabase = require("../config/supabase");

// How many rows GET /api/audit-logs returns, newest first.
const MAX_LOGS = Number(process.env.AUDIT_LOG_LIMIT) || 500;

// Records one admin action. `req` supplies who did it (set by the auth
// middleware). Never throws: a failed audit write is logged to the console
// but must not undo or fail the change the admin already made.
exports.record = async (req, { action, targetType, targetId, targetName, details }) => {
  try {
    const { error } = await supabase.from("audit_logs").insert({
      admin_id: req.user?.id ?? null,
      performed_by: req.user?.email ?? null,
      action,
      target_type: targetType,
      target_id: targetId == null ? null : String(targetId),
      target_name: targetName ?? null,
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
      "log_id, admin_id, performed_by, action, target_type, target_id, target_name, details, created_at",
    )
    .order("created_at", { ascending: false })
    .limit(MAX_LOGS);

  if (error) throw error;
  return data;
};
