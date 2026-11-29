const bcrypt = require("bcryptjs");
const User = require("../models/User");
const AdminUser = require("../models/adminUser");
const supabase = require('../config/supabase');
const AuditLog = require("../models/auditLog");

const placementDetails = (assignment) =>
  `Bilik: ${assignment.bilikNumber}; Room: ${assignment.roomName}`;

const parseId = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : NaN;
};

// Validates a bilik/room pair: a user must be placed in a specific room, and
// that room must belong to the chosen bilik. Returns { error } or { bilikId, roomId }.
const resolveAssignment = async (rawBilikId, rawRoomId) => {
  const bilikId = parseId(rawBilikId);
  const roomId = parseId(rawRoomId);

  if (Number.isNaN(bilikId)) return { error: "Bilik must be a valid bilik ID" };
  if (Number.isNaN(roomId)) return { error: "Room must be a valid room ID" };
  if (bilikId === null) return { error: "Bilik is required" };
  if (roomId === null) return { error: "Room is required" };

  const [bilikResult, roomResult] = await Promise.all([
    supabase.from("bilik").select("bilik_id, bilik_number").eq("bilik_id", bilikId).maybeSingle(),
    supabase.from("rooms").select("room_id, bilik_id, name").eq("room_id", roomId).maybeSingle(),
  ]);
  if (bilikResult.error) throw bilikResult.error;
  if (roomResult.error) throw roomResult.error;

  if (!bilikResult.data) return { error: "Bilik not found" };
  if (!roomResult.data) return { error: "Room not found" };
  if (roomResult.data.bilik_id !== bilikId) {
    return { error: "Room does not belong to the selected bilik" };
  }

  return {
    bilikId,
    roomId,
    bilikNumber: bilikResult.data.bilik_number,
    roomName: roomResult.data.name,
  };
};

exports.getUsers = async (req, res) => {
  try {
    const users = await AdminUser.getAllUsers();
    res.json({ users });
  } catch (error) {
    res.status(500).json({ error: "Server error" });
    console.error(error);
  }
};

exports.deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (id === req.user.id) {
      return res.status(400).json({ error: "You cannot delete your own account" });
    }

    // Admin accounts are managed by the support team, not from this page.
    const { data: roleRow, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", id)
      .maybeSingle();
    if (roleError) throw roleError;
    if (roleRow?.role === "admin") {
      return res.status(403).json({ error: "Admin accounts cannot be deleted here" });
    }

    const user = await AdminUser.deleteUser(id);
    if (!user) return res.status(404).json({ error: "User not found" });

    await AuditLog.record(req, {
      action: "DELETE",
      targetType: "USER",
      targetId: user.user_id,
      targetName: user.full_name || user.email,
      details: `${user.email}; login removed`,
    });

    res.json({ message: "User deleted" });
  } catch (error) {
    res.status(500).json({ error: "Failed to delete user" });
    console.error(error);
  }
};

exports.assignUser = async (req, res) => {
  try {
    const { id } = req.params;
    const assignment = await resolveAssignment(
      req.body.bilik_id,
      req.body.room_id,
    );
    if (assignment.error) {
      return res.status(400).json({ error: assignment.error });
    }

    const user = await AdminUser.assignUser(
      id,
      assignment.bilikId,
      assignment.roomId,
    );
    if (!user) return res.status(404).json({ error: "User not found" });

    await AuditLog.record(req, {
      action: "ASSIGN",
      targetType: "USER",
      targetId: user.user_id,
      targetName: user.full_name || user.email,
      details: placementDetails(assignment),
    });

    res.json({ message: "User assignment updated", user });
  } catch (error) {
    res.status(500).json({ error: "Server error" });
    console.error(error);
  }
};

exports.createUser = async (req, res) => {
  try {
    const { email, password, full_name } = req.body;

    if (!email || !password || !full_name) {
      return res.status(400).json({
        error: "Email, password and full name are required",
      });
    }

    // Validate before creating the auth account so a bad bilik/room
    // doesn't leave an orphaned auth user behind.
    const assignment = await resolveAssignment(
      req.body.bilik_id,
      req.body.room_id,
    );
    if (assignment.error) {
      return res.status(400).json({ error: assignment.error });
    }

    const { data: authData, error: authError } =
      await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });

    if (authError) {
      console.error("Auth creation error:", authError);

      return res.status(400).json({
        error: authError.message,
      });
    }

    const userId = authData.user.id;

    // 2. Create application profile
    const { data: profile, error: profileError } = await supabase
      .from("users")
      .insert({
        user_id: userId,
        email,
        full_name,
        bilik_id: assignment.bilikId,
        room_id: assignment.roomId,
      })
      .select()
      .single();

    if (profileError) {
      console.error("Profile creation error:", profileError);

      // IMPORTANT:
      // Auth user was already created.
      // We should clean it up if profile creation fails.
      await supabase.auth.admin.deleteUser(userId);

      return res.status(500).json({
        error: "Failed to create user profile",
      });
    }

    // 3. Give the new account normal-user role
    const { error: roleError } = await supabase.from("user_roles").insert({
      user_id: userId,
      role: "user",
    });

    if (roleError) {
      console.error("Role creation error:", roleError);

      // Clean up both records
      await supabase.from("users").delete().eq("user_id", userId);

      await supabase.auth.admin.deleteUser(userId);

      return res.status(500).json({
        error: "Failed to create user role",
      });
    }

    await AuditLog.record(req, {
      action: "CREATE",
      targetType: "USER",
      targetId: userId,
      targetName: full_name,
      details: `${email}; ${placementDetails(assignment)}`,
    });

    return res.status(201).json({
      message: "User created successfully",
      user: {
        id: userId,
        email,
        full_name,
        role: "user",
        bilik_id: assignment.bilikId,
        room_id: assignment.roomId,
      },
    });
  } catch (err) {
    console.error("Create user error:", err);

    return res.status(500).json({
      error: "Internal server error",
    });
  }
};
