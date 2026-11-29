const Room = require("../models/room");
const AuditLog = require("../models/auditLog");

// Request field -> rooms column for the devices installed in a room.
const DEVICE_FIELDS = {
  hasCamera: "has_camera",
  hasSensor: "has_sensor",
  hasWaterpump: "has_waterpump",
};

const DEVICE_LABELS = {
  has_camera: "Camera",
  has_sensor: "Sensor",
  has_waterpump: "Water pump",
};

const bilikLabel = (room) =>
  room?.bilik?.bilik_number ?? (room?.bilik_id ? `#${room.bilik_id}` : "none");

const installedDevices = (room) =>
  Object.entries(DEVICE_LABELS)
    .filter(([column]) => room?.[column])
    .map(([, label]) => label)
    .join(", ") || "none";

// Human-readable summary of what an update changed, for the audit log.
const describeRoomChanges = (before, after) => {
  if (!before || !after) return null;
  const changes = [];
  if (before.name !== after.name) {
    changes.push(`Name: ${before.name} → ${after.name}`);
  }
  if (before.bilik_id !== after.bilik_id) {
    changes.push(`Bilik: ${bilikLabel(before)} → ${bilikLabel(after)}`);
  }
  for (const [column, label] of Object.entries(DEVICE_LABELS)) {
    if (!!before[column] !== !!after[column]) {
      changes.push(`${label} ${after[column] ? "installed" : "removed"}`);
    }
  }
  return changes.length ? changes.join("; ") : "No changes";
};

// Returns { error } or { devices } holding only the fields that were sent.
const parseDevices = (body) => {
  const devices = {};
  for (const [field, column] of Object.entries(DEVICE_FIELDS)) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== "boolean") {
      return { error: `${field} must be true or false` };
    }
    devices[column] = body[field];
  }
  return { devices };
};

exports.getRooms = async (req, res) => {
  try {
    const rooms = await Room.getAllRooms();
    res.json({ rooms });
  } catch (error) {
    res.status(500).json({ error: "Server error" });
    console.error(error);
  }
};

exports.addRoom = async (req, res) => {
  const { name, status, cameraEnabled, bilik_id: bilikId = null } = req.body;
  try {
    if (!name) return res.status(400).json({ error: "Room name is required" });
    const { error: deviceError, devices } = parseDevices(req.body);
    if (deviceError) return res.status(400).json({ error: deviceError });
    if (
      bilikId !== null &&
      (!Number.isInteger(Number(bilikId)) || Number(bilikId) < 1)
    ) {
      return res.status(400).json({ error: "Bilik must be a valid bilik ID" });
    }
    const roomId = await Room.addRoom(
      name,
      status ?? "0",
      cameraEnabled ? 1 : 0,
      bilikId === null ? null : Number(bilikId),
      devices,
    );
    const room = await Room.getRoomById(roomId);
    await AuditLog.record(req, {
      action: "CREATE",
      targetType: "ROOM",
      targetId: roomId,
      targetName: name,
      details: `Bilik: ${bilikLabel(room)}; Devices: ${installedDevices(room)}`,
    });
    res.status(201).json({ message: "Room created successfully", roomId });
  } catch (error) {
    res.status(500).json({ error: "Server error" });
    console.error(error);
  }
};

exports.updateRoom = async (req, res) => {
  const { id } = req.params;
  const { name, status, cameraEnabled, bilik_id: bilikId } = req.body;
  try {
    if (!name) return res.status(400).json({ error: "Room name is required" });
    const { error: deviceError, devices } = parseDevices(req.body);
    if (deviceError) return res.status(400).json({ error: deviceError });
    if (
      bilikId !== undefined &&
      bilikId !== null &&
      (!Number.isInteger(Number(bilikId)) || Number(bilikId) < 1)
    ) {
      return res.status(400).json({ error: "Bilik must be a valid bilik ID" });
    }
    const normalizedBilikId = bilikId == null ? bilikId : Number(bilikId);
    const before = await Room.getRoomById(id);
    if (!before) return res.status(404).json({ error: "Room not found" });
    const affected = await Room.updateRoom(
      id,
      name,
      status ?? "0",
      cameraEnabled ? 1 : 0,
      normalizedBilikId,
      devices,
    );
    if (!affected) return res.status(404).json({ error: "Room not found" });
    const after = await Room.getRoomById(id);
    await AuditLog.record(req, {
      action: "UPDATE",
      targetType: "ROOM",
      targetId: id,
      targetName: after?.name ?? name,
      details: describeRoomChanges(before, after),
    });
    res.json({ message: "Room updated successfully" });
  } catch (error) {
    res.status(500).json({ error: "Server error" });
    console.error(error);
  }
};

exports.deleteRoom = async (req, res) => {
  const { id } = req.params;
  try {
    const room = await Room.deleteRoom(id);
    if (!room) return res.status(404).json({ error: "Room not found" });
    await AuditLog.record(req, {
      action: "DELETE",
      targetType: "ROOM",
      targetId: room.room_id,
      targetName: room.name,
    });
    res.json({ message: "Room deleted successfully" });
  } catch (error) {
    res.status(500).json({ error: "Server error" });
    console.error(error);
  }
};
