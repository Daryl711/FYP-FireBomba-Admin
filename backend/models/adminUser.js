const supabase = require("../config/supabase");

exports.getAllUsers = async () => {
  const { data, error } = await supabase
    .from("users")
    .select("user_id, full_name, email, role, created_at, bilik_id, room_id")
    .order("full_name", { ascending: true });

  if (error) {
    throw error;
  }

  return data;
};

// One profile ({ user_id, full_name, email }) or null.
exports.getUserById = async (userId) => {
  const { data, error } = await supabase
    .from("users")
    .select("user_id, full_name, email")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
};

// Removes a resident completely: profile row, role row and Supabase Auth
// login. The profile goes first so that if another table still references it
// the delete fails before anything has changed.
exports.deleteUser = async (userId) => {
  const { data: profile, error: profileError } = await supabase
    .from("users")
    .delete()
    .eq("user_id", userId)
    .select("user_id, full_name, email")
    .maybeSingle();

  if (profileError) {
    throw profileError;
  }
  if (!profile) return null;

  const { error: roleError } = await supabase
    .from("user_roles")
    .delete()
    .eq("user_id", userId);

  if (roleError) {
    throw roleError;
  }

  const { error: authError } = await supabase.auth.admin.deleteUser(userId);

  // A profile without a login (status 404) is still a successful delete.
  if (authError && authError.status !== 404) {
    throw authError;
  }

  return profile;
};

exports.assignUser = async (userId, bilikId, roomId) => {
  const { data, error } = await supabase
    .from("users")
    .update({ bilik_id: bilikId, room_id: roomId })
    .eq("user_id", userId)
    .select("user_id, full_name, email, bilik_id, room_id")
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
};

exports.addUserByAdmin = async (fullName, email, role, bilikId) => {
  const { data, error } = await supabase
    .from("users")
    .insert({
      user_id: null, // Do NOT use this if user_id references auth.users
      full_name: fullName,
      email,
      role,
      bilik_id: bilikId,
    })
    .select("user_id")
    .single();

  if (error) {
    throw error;
  }

  return data.user_id;
};
