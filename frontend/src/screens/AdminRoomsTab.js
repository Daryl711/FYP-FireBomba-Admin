import React, { useState, useCallback, useMemo, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  TextInput,
  FlatList,
  Alert,
  Platform,
  useWindowDimensions,
  Modal,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import { API_BASE_URL } from "../../constants/api";
import { showAlert } from "../utils/alert";
import { apiFetch } from "../config/api";

function formatDate(dateStr) {
  if (!dateStr) return "—";
  return new Date(dateStr).toISOString().slice(0, 10);
}

// Devices that can be installed in a room. `key` is the field on the room
// (and in the API request); `column` is what the API returns.
const DEVICES = [
  { key: "hasCamera", column: "has_camera", label: "Camera", icon: "videocam-outline" },
  { key: "hasSensor", column: "has_sensor", label: "Sensor", icon: "pulse-outline" },
  { key: "hasWaterpump", column: "has_waterpump", label: "Water Pump", icon: "water-outline" },
];

const missingDevices = (room) => DEVICES.filter((d) => !room[d.key]);

const EMPTY_FORM = {
  name: "",
  status: "0",
  cameraEnabled: false,
  bilikId: null,
  hasCamera: false,
  hasSensor: false,
  hasWaterpump: false,
};

export default function AdminRoomsTab() {
  const { user } = useApp();
  const { t } = useI18n();
  const { width } = useWindowDimensions();
  const isWide = Platform.OS === "web" && width >= 768;

  const [rooms, setRooms] = useState([]);
  const [bilikOptions, setBilikOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("name");
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [alertOnly, setAlertOnly] = useState(false);
  const [missingOnly, setMissingOnly] = useState(false);
  const [residentsByRoom, setResidentsByRoom] = useState({});

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bilikMenuOpen, setBilikMenuOpen] = useState(false);

  const authHeader = { Authorization: `Bearer ${user?.token}` };

  const fetchRooms = useCallback(async () => {
    try {
      const [roomsRes, bilikRes, usersRes] = await Promise.all([
        apiFetch(`${API_BASE_URL}/api/rooms`, { headers: authHeader }),
        apiFetch(`${API_BASE_URL}/api/bilik`, { headers: authHeader }),
        apiFetch(`${API_BASE_URL}/api/user`, { headers: authHeader }),
      ]);
      const [roomsData, bilikData, usersData] = await Promise.all([
        roomsRes.json(),
        bilikRes.json(),
        usersRes.json(),
      ]);
      if (!roomsRes.ok)
        throw new Error(t(roomsData.error || "Failed to fetch rooms"));
      if (!bilikRes.ok)
        throw new Error(t(bilikData.error || "Failed to fetch bilik"));
      if (!usersRes.ok)
        throw new Error(t(usersData.error || "Failed to fetch users"));
      const byRoom = {};
      for (const u of usersData.users) {
        if (u.room_id == null) continue;
        if (!byRoom[u.room_id]) byRoom[u.room_id] = [];
        byRoom[u.room_id].push(u.full_name);
      }
      setResidentsByRoom(byRoom);
      setBilikOptions(
        bilikData.bilik.map((item) => ({
          id: item.bilik_id,
          number: item.bilik_number,
          household: item.household_name,
        })),
      );
      const mapped = roomsData.rooms.map((r) => ({
        id: r.room_id,
        name: r.name,
        bilikId: r.bilik_id,
        isAlert: r.status === "1" || r.status === 1,
        cameraEnabled: r.camera_enabled === 1 || r.camera_enabled === true,
        ...Object.fromEntries(DEVICES.map((d) => [d.key, r[d.column] === true])),
        lastUpdated: formatDate(r.last_updated),
      }));
      setRooms(mapped);
    } catch (err) {
      showAlert(t("Error"), err.message);
    }
  }, [user?.token, t]);

  useEffect(() => {
    fetchRooms().finally(() => setLoading(false));
  }, [fetchRooms]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchRooms();
    setRefreshing(false);
  }, [fetchRooms]);

  const totalRooms = rooms.length;
  const alertCount = rooms.filter((r) => r.isAlert).length;
  const missingCount = rooms.filter((r) => missingDevices(r).length > 0).length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const res = rooms.filter((r) => {
      const associatedBilik = bilikOptions.find(
        (item) => item.id === r.bilikId,
      );
      const residents = (residentsByRoom[r.id] || []).join(" ");
      const matchSearch =
        `${r.name} ${associatedBilik?.number || ""} ${associatedBilik?.household || ""} ${residents}`
          .toLowerCase()
          .includes(q);
      const matchAlert = alertOnly ? r.isAlert : true;
      const matchMissing = missingOnly ? missingDevices(r).length > 0 : true;
      return matchSearch && matchAlert && matchMissing;
    });
    return [...res].sort((a, b) => {
      if (sortBy === "updated")
        return (
          new Date(a.lastUpdated).getTime() - new Date(b.lastUpdated).getTime()
        );
      return a.name.localeCompare(b.name);
    });
  }, [rooms, bilikOptions, residentsByRoom, search, sortBy, alertOnly, missingOnly]);

  const sortLabel = sortBy === "updated" ? t("Sort by Date") : t("Sort by Name");

  const openAddModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setBilikMenuOpen(false);
    setFormError("");
    setModalVisible(true);
  };

  const openEditModal = (room) => {
    setEditingId(room.id);
    setForm({
      name: room.name,
      status: room.isAlert ? "1" : "0",
      cameraEnabled: room.cameraEnabled,
      bilikId: room.bilikId ?? null,
      hasCamera: room.hasCamera,
      hasSensor: room.hasSensor,
      hasWaterpump: room.hasWaterpump,
    });
    setBilikMenuOpen(false);
    setFormError("");
    setModalVisible(true);
  };

  const handleSave = async () => {
    setFormError("");
    if (!form.name.trim()) {
      setFormError(t("Room name is required."));
      return;
    }
    setSubmitting(true);
    try {
      const isEdit = editingId !== null;
      const url = isEdit
        ? `${API_BASE_URL}/api/rooms/${editingId}`
        : `${API_BASE_URL}/api/rooms`;
      const res = await apiFetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json", ...authHeader },
        body: JSON.stringify({
          name: form.name.trim(),
          status: form.status,
          cameraEnabled: form.cameraEnabled,
          bilik_id: form.bilikId,
          hasCamera: form.hasCamera,
          hasSensor: form.hasSensor,
          hasWaterpump: form.hasWaterpump,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(t(data.error || "Failed to save room"));
        return;
      }
      setModalVisible(false);
      await fetchRooms();
    } catch {
      setFormError(t("Unable to connect to server."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = useCallback(
    (roomId, roomName) => {
      showAlert(
        t("Delete Room"),
        t("Delete {name}? This action cannot be undone.", { name: roomName }),
        [
          { text: t("Cancel"), style: "cancel" },
          {
            text: t("Delete"),
            style: "destructive",
            onPress: async () => {
              try {
                const res = await apiFetch(`${API_BASE_URL}/api/rooms/${roomId}`, {
                  method: "DELETE",
                  headers: authHeader,
                });
                if (!res.ok) {
                  showAlert(t("Error"), t("Failed to delete room"));
                  return;
                }
                setRooms((cur) => cur.filter((r) => r.id !== roomId));
              } catch {
                showAlert(t("Error"), t("Unable to connect to server."));
              }
            },
          },
        ],
      );
    },
    [user?.token, t],
  );

  const renderItem = ({ item, index }) => {
    const isEven = index % 2 === 0;
    const associatedBilik = bilikOptions.find(
      (option) => option.id === item.bilikId,
    );
    const residents = residentsByRoom[item.id] || [];
    return (
      <View style={[styles.row, isEven && styles.rowEven]}>
        <View style={styles.colLarge}>
          <View style={styles.roomInfo}>
            <View style={styles.roomIconWrap}>
              <Ionicons name="home-outline" size={16} color="#6b7280" />
            </View>
            <View style={styles.roomDetails}>
              <Text style={styles.roomName}>{item.name}</Text>
              <Text style={styles.roomBilik} numberOfLines={1}>
                {associatedBilik
                  ? `${t("Bilik: {number}", { number: associatedBilik.number })}${associatedBilik.household ? ` · ${associatedBilik.household}` : ""}`
                  : t("No Bilik assigned")}
              </Text>
              <View style={styles.residentRow}>
                <Ionicons
                  name="people-outline"
                  size={11}
                  color={residents.length ? "#6b7280" : "#b45309"}
                />
                <Text
                  style={[
                    styles.residentText,
                    !residents.length && styles.residentTextNone,
                  ]}
                  numberOfLines={1}
                >
                  {residents.length ? residents.join(", ") : t("No residents")}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.colSmall}>
          <View
            style={[
              styles.badge,
              item.isAlert ? styles.badgeAlert : styles.badgeSafe,
            ]}
          >
            <View
              style={[
                styles.dot,
                item.isAlert ? styles.dotAlert : styles.dotSafe,
              ]}
            />
            <Text
              style={[
                styles.badgeText,
                item.isAlert ? styles.badgeTextAlert : styles.badgeTextSafe,
              ]}
            >
              {item.isAlert ? t("Alert") : t("Safe")}
            </Text>
          </View>
        </View>

        <View style={styles.colDevices}>
          {DEVICES.map((d) => {
            const installed = item[d.key];
            return (
              <View
                key={d.key}
                style={[
                  styles.deviceChip,
                  installed ? styles.deviceChipOn : styles.deviceChipOff,
                ]}
                accessibilityLabel={t(installed ? "{device} installed" : "{device} not installed", { device: t(d.label) })}
              >
                <Ionicons
                  name={installed ? "checkmark-circle" : "close-circle-outline"}
                  size={12}
                  color={installed ? "#0369a1" : "#9ca3af"}
                />
                <Text
                  style={[
                    styles.deviceChipText,
                    installed ? styles.deviceChipTextOn : styles.deviceChipTextOff,
                  ]}
                >
                  {t(d.label)}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.colMedium}>
          <Text style={styles.dateText}>{item.lastUpdated}</Text>
        </View>

        <View style={styles.colAction}>
          <View style={styles.actionButtons}>
            <TouchableOpacity
              style={styles.editBtn}
              onPress={() => openEditModal(item)}
            >
              <Ionicons name="create-outline" size={16} color="#0369a1" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.deleteBtn}
              onPress={() => handleDelete(item.id, item.name)}
            >
              <Ionicons name="trash-outline" size={16} color="#e53935" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, isWide && styles.modalCardWeb]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingId ? t("Edit Room") : t("Add New Room")}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color="#374151" />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.fieldLabel}>{t("Room Name")}</Text>
              <TextInput
                style={styles.fieldInput}
                placeholder={t("e.g. Room 1")}
                placeholderTextColor="#9ca3af"
                value={form.name}
                onChangeText={(v) => setForm((f) => ({ ...f, name: v }))}
              />

              <Text style={styles.fieldLabel}>{t("Associated Bilik")}</Text>
              <TouchableOpacity
                style={styles.bilikSelect}
                onPress={() => setBilikMenuOpen((open) => !open)}
                accessibilityRole="button"
                accessibilityLabel={t("Select associated bilik")}
              >
                <Text
                  style={[
                    styles.bilikSelectText,
                    form.bilikId == null && styles.bilikPlaceholder,
                  ]}
                >
                  {bilikOptions.find((item) => item.id === form.bilikId)
                    ?.number || t("No Bilik assigned")}
                </Text>
                <Ionicons
                  name={bilikMenuOpen ? "chevron-up" : "chevron-down"}
                  size={16}
                  color="#6b7280"
                />
              </TouchableOpacity>
              {bilikMenuOpen ? (
                <View style={styles.bilikOptions}>
                  <ScrollView
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    <TouchableOpacity
                      style={styles.bilikOption}
                      onPress={() => {
                        setForm((current) => ({ ...current, bilikId: null }));
                        setBilikMenuOpen(false);
                      }}
                    >
                      <Text style={styles.bilikOptionText}>
                        {t("No Bilik assigned")}
                      </Text>
                    </TouchableOpacity>
                    {bilikOptions.map((item) => (
                      <TouchableOpacity
                        key={item.id}
                        style={styles.bilikOption}
                        onPress={() => {
                          setForm((current) => ({
                            ...current,
                            bilikId: item.id,
                          }));
                          setBilikMenuOpen(false);
                        }}
                      >
                        <Text style={styles.bilikOptionText} numberOfLines={1}>
                          {item.number}
                          {item.household ? ` · ${item.household}` : ""}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              ) : null}

              <Text style={styles.fieldLabel}>{t("Installed Devices")}</Text>
              <View style={styles.deviceToggles}>
                {DEVICES.map((d) => {
                  const on = form[d.key];
                  return (
                    <TouchableOpacity
                      key={d.key}
                      style={[styles.deviceToggle, on && styles.deviceToggleOn]}
                      onPress={() =>
                        setForm((current) => ({ ...current, [d.key]: !current[d.key] }))
                      }
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={t("{device} installed", { device: t(d.label) })}
                    >
                      <Ionicons
                        name={d.icon}
                        size={18}
                        color={on ? "#0369a1" : "#6b7280"}
                      />
                      <Text
                        style={[
                          styles.deviceToggleText,
                          on && styles.deviceToggleTextOn,
                        ]}
                      >
                        {t(d.label)}
                      </Text>
                      <Ionicons
                        name={on ? "checkbox" : "square-outline"}
                        size={20}
                        color={on ? "#0369a1" : "#9ca3af"}
                      />
                    </TouchableOpacity>
                  );
                })}
              </View>

              {formError ? (
                <View style={styles.formErrorWrap}>
                  <Ionicons
                    name="alert-circle-outline"
                    size={14}
                    color="#dc2626"
                  />
                  <Text style={styles.formErrorText}>{formError}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={[
                  styles.submitBtn,
                  submitting && styles.submitBtnDisabled,
                ]}
                onPress={handleSave}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.submitBtnText}>
                    {editingId ? t("Save Changes") : t("Create Room")}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <View style={[styles.headerTop, isWide && styles.headerTopWeb]}>
        <Text style={styles.headerTitle}>{t("Manage Rooms")}</Text>
        <Text style={styles.headerSubtitle}>{t("Monitor and manage rooms")}</Text>
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={styles.statIconWrap}>
              <Ionicons
                name="home-outline"
                size={20}
                color="rgba(255,255,255,0.9)"
              />
            </View>
            <Text style={styles.statNumber}>{totalRooms}</Text>
            <Text style={styles.statLabel}>{t("Total Rooms")}</Text>
          </View>
          <View style={styles.statCard}>
            <View style={styles.statIconWrap}>
              <Ionicons
                name="alert-circle-outline"
                size={20}
                color="rgba(255,255,255,0.9)"
              />
            </View>
            <Text style={styles.statNumber}>{alertCount}</Text>
            <Text style={styles.statLabel}>{t("Alert")}</Text>
          </View>
          <View style={styles.statCard}>
            <View style={styles.statIconWrap}>
              <Ionicons
                name="hardware-chip-outline"
                size={20}
                color="rgba(255,255,255,0.9)"
              />
            </View>
            <Text style={styles.statNumber}>{missingCount}</Text>
            <Text style={styles.statLabel}>{t("Missing Devices")}</Text>
          </View>
        </View>
      </View>

      <View style={[styles.content, isWide && styles.contentWeb]}>
        <View style={styles.toolbar}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#9ca3af" />
            <TextInput
              placeholder={t("Search by room, bilik or resident...")}
              placeholderTextColor="#9ca3af"
              value={search}
              onChangeText={setSearch}
              style={styles.searchInput}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <Ionicons name="close-circle" size={16} color="#9ca3af" />
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.controlsWrap}>
            <View style={styles.leftControls}>
              <TouchableOpacity
                style={styles.sortBtn}
                onPress={() => setShowSortMenu((o) => !o)}
              >
                <Ionicons name="funnel-outline" size={14} color="#374151" />
                <Text numberOfLines={1} style={styles.sortText}>
                  {sortLabel}
                </Text>
                <Ionicons
                  name={showSortMenu ? "chevron-up" : "chevron-down"}
                  size={14}
                  color="#374151"
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.filterBtn, alertOnly && styles.filterBtnActive]}
                onPress={() => setAlertOnly((v) => !v)}
              >
                <Text
                  style={[
                    styles.filterText,
                    alertOnly && styles.filterTextActive,
                  ]}
                >
                  {t("Alert Only")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.filterBtn, missingOnly && styles.filterBtnActive]}
                onPress={() => setMissingOnly((v) => !v)}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.filterText,
                    missingOnly && styles.filterTextActive,
                  ]}
                >
                  {t("Missing Devices")}
                </Text>
              </TouchableOpacity>

              {showSortMenu && (
                <View style={styles.sortMenu}>
                  {[
                    ["name", t("Sort by Name")],
                    ["updated", t("Sort by Date")],
                  ].map(([val, label]) => (
                    <TouchableOpacity
                      key={val}
                      style={styles.sortOption}
                      onPress={() => {
                        setSortBy(val);
                        setShowSortMenu(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.sortOptionText,
                          sortBy === val && styles.sortOptionActive,
                        ]}
                      >
                        {label}
                      </Text>
                      {sortBy === val && (
                        <Ionicons name="checkmark" size={16} color="#e53935" />
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>

            <TouchableOpacity style={styles.addBtn} onPress={openAddModal}>
              <Ionicons name="add-outline" size={16} color="#fff" />
              <Text style={styles.addText}>{t("Add Room")}</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.tableCard}>
          <View style={styles.tableHeader}>
            <Text style={[styles.headerCell, styles.nameCell]}>{t("Room")}</Text>
            <Text style={[styles.headerCell, styles.statusCell]}>{t("Status")}</Text>
            <Text style={[styles.headerCell, styles.devicesCell]}>{t("Devices")}</Text>
            <Text style={[styles.headerCell, styles.dateCell]}>
              {t("Last Updated")}
            </Text>
            <Text style={[styles.headerCell, styles.actionCell]}>{t("Actions")}</Text>
          </View>

          {loading ? (
            <ActivityIndicator
              size="large"
              color="#e53935"
              style={styles.loader}
            />
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(i) => String(i.id)}
              renderItem={renderItem}
              refreshing={refreshing}
              onRefresh={onRefresh}
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <Ionicons name="home-outline" size={40} color="#d1d5db" />
                  <Text style={styles.empty}>{t("No rooms found.")}</Text>
                </View>
              }
            />
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f9fafb" },
  headerTop: {
    backgroundColor: "#e53935",
    paddingVertical: 20,
    paddingHorizontal: 16,
  },
  headerTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
  headerSubtitle: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 13,
    marginTop: 2,
    marginBottom: 16,
  },
  statsRow: { flexDirection: "row", justifyContent: "space-between" },
  statCard: {
    flex: 1,
    marginHorizontal: 4,
    backgroundColor: "rgba(255,255,255,0.15)",
    padding: 12,
    borderRadius: 10,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.12)",
  },
  statIconWrap: { marginBottom: 4 },
  statNumber: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "700",
    lineHeight: 28,
  },
  statLabel: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 11,
    marginTop: 2,
    fontWeight: "500",
  },
  content: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 16,
  },
  toolbar: { marginBottom: 14, zIndex: 10 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: "#e5e7eb",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    marginBottom: 12,
    gap: 10,
    // subtle shadow / elevation
    shadowColor: "#000",
    shadowOpacity: 0.03,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    color: "#111827",
    fontSize: 14,
    outlineWidth: 0,
    outlineStyle: "none",
  },
  controlsWrap: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    position: "relative",
    zIndex: 10,
  },
  leftControls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    position: "relative",
  },
  sortBtn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minWidth: 130,
  },
  sortText: { color: "#374151", fontSize: 13, fontWeight: "600", flex: 1 },
  sortMenu: {
    position: "absolute",
    top: 46,
    left: 0,
    backgroundColor: "#fff",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    minWidth: 160,
    zIndex: 20,
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  sortOption: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sortOptionText: { color: "#374151", fontSize: 14 },
  sortOptionActive: { color: "#e53935", fontWeight: "600" },
  filterBtn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#e5e7eb",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  filterBtnActive: { backgroundColor: "#fee2e2", borderColor: "#fca5a5" },
  filterText: { color: "#374151", fontSize: 13, fontWeight: "600" },
  filterTextActive: { color: "#b91c1c" },
  addBtn: {
    backgroundColor: "#e53935",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  addText: { color: "#fff", fontWeight: "700", fontSize: 13 },
  tableCard: {
    flex: 1,
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    overflow: "hidden",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  tableHeader: {
    flexDirection: "row",
    paddingVertical: 11,
    paddingHorizontal: 16,
    backgroundColor: "#f8f9fb",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  headerCell: {
    color: "#9ca3af",
    fontWeight: "700",
    fontSize: 11,
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  nameCell: { flex: 1.7 },
  statusCell: { flex: 0.9, textAlign: "center" },
  devicesCell: { flex: 1.6, textAlign: "center" },
  dateCell: { flex: 1.1, textAlign: "center" },
  actionCell: { flex: 0.8, textAlign: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
    backgroundColor: "#fff",
  },
  rowEven: { backgroundColor: "#fafbfc" },
  colLarge: { flex: 1.7 },
  colSmall: { flex: 0.9, alignItems: "center" },
  colMedium: { flex: 1.1, alignItems: "center" },
  colDevices: {
    flex: 1.6,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 4,
  },
  deviceChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 12,
  },
  deviceChipOn: { backgroundColor: "#e0f2fe" },
  deviceChipOff: { backgroundColor: "#f3f4f6" },
  deviceChipText: { fontSize: 11, fontWeight: "600" },
  deviceChipTextOn: { color: "#0369a1" },
  deviceChipTextOff: { color: "#9ca3af" },
  residentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  residentText: { color: "#6b7280", fontSize: 11, flex: 1 },
  residentTextNone: { color: "#b45309" },
  deviceToggles: { gap: 8 },
  deviceToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: "#f9fafb",
  },
  deviceToggleOn: { borderColor: "#7dd3fc", backgroundColor: "#f0f9ff" },
  deviceToggleText: { flex: 1, color: "#374151", fontSize: 14 },
  deviceToggleTextOn: { color: "#0369a1", fontWeight: "600" },
  colAction: { flex: 0.8, alignItems: "center" },
  roomInfo: { flexDirection: "row", alignItems: "center", gap: 10 },
  roomDetails: { flex: 1 },
  roomIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#f3f4f6",
    alignItems: "center",
    justifyContent: "center",
  },
  roomName: { fontSize: 14, fontWeight: "600", color: "#111827", flex: 1 },
  roomBilik: { color: "#6b7280", fontSize: 11, marginTop: 2 },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
    gap: 4,
  },
  badgeSafe: { backgroundColor: "#dcfce7" },
  badgeAlert: { backgroundColor: "#fee2e2" },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotSafe: { backgroundColor: "#16a34a" },
  dotAlert: { backgroundColor: "#e53935" },
  badgeText: { fontSize: 12, fontWeight: "600", textTransform: "capitalize" },
  badgeTextSafe: { color: "#15803d" },
  badgeTextAlert: { color: "#b91c1c" },
  dateText: { color: "#9ca3af", fontSize: 12, textAlign: "center" },
  actionButtons: { flexDirection: "row", alignItems: "center", gap: 6 },
  editBtn: { padding: 7, backgroundColor: "#eff6ff", borderRadius: 8 },
  deleteBtn: { padding: 7, backgroundColor: "#fff1f2", borderRadius: 8 },
  loader: { marginTop: 32 },
  emptyWrap: { alignItems: "center", marginTop: 40, gap: 10 },
  empty: { textAlign: "center", color: "#9ca3af", fontSize: 14 },
  headerTopWeb: { paddingHorizontal: 32 },
  contentWeb: {
    paddingHorizontal: 32,
    maxWidth: 1200,
    alignSelf: "center",
    width: "100%",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 24,
    width: "100%",
    maxHeight: "90%",
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  modalCardWeb: { maxWidth: 440 },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  modalTitle: { fontSize: 18, fontWeight: "700", color: "#111827" },
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 6,
    marginTop: 14,
  },
  fieldInput: {
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
    color: "#111827",
    backgroundColor: "#f9fafb",
  },
  bilikSelect: {
    minHeight: 44,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#f9fafb",
  },
  bilikSelectText: { flex: 1, color: "#111827", fontSize: 14 },
  bilikPlaceholder: { color: "#9ca3af" },
  bilikOptions: {
    maxHeight: 180,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 10,
    marginTop: 6,
    overflow: "hidden",
  },
  bilikOption: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: "#f3f4f6",
  },
  bilikOptionText: { color: "#374151", fontSize: 14 },
  formErrorWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
  },
  formErrorText: { color: "#dc2626", fontSize: 13, flex: 1 },
  submitBtn: {
    backgroundColor: "#e53935",
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
    minHeight: 50,
  },
  submitBtnDisabled: { backgroundColor: "#f87171" },
  submitBtnText: { color: "#fff", fontSize: 15, fontWeight: "700" },
});
