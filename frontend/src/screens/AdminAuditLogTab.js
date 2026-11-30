import React, { useState, useCallback, useMemo, useEffect } from 'react';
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useI18n } from '../i18n';
import { API_BASE_URL } from '../../constants/api';
import { showAlert } from "../utils/alert";
import { apiFetch } from "../config/api";

// Backend action code -> label and badge colours.
const ACTIONS = {
	CREATE: { label: 'Created', color: '#16a34a', bg: '#f0fdf4', icon: 'add-circle-outline' },
	UPDATE: { label: 'Updated', color: '#2563eb', bg: '#eff6ff', icon: 'create-outline' },
	ASSIGN: { label: 'Assigned', color: '#7c3aed', bg: '#f5f3ff', icon: 'home-outline' },
	ACKNOWLEDGE: { label: 'Acknowledged', color: '#ea580c', bg: '#fff7ed', icon: 'checkmark-circle-outline' },
	DELETE: { label: 'Deleted', color: '#dc2626', bg: '#fef2f2', icon: 'trash-outline' },
};
const UNKNOWN_ACTION = { label: 'Other', color: '#4b5563', bg: '#f3f4f6', icon: 'ellipse-outline' };

// Backend target type -> label. Order is the filter menu order.
const TARGET_TYPES = [
	['BILIK', 'Bilik'],
	['ROOM', 'Room'],
	['USER', 'User'],
	['ALERT', 'Alert'],
	['ACCOUNT', 'Account'],
];
const TARGET_LABELS = Object.fromEntries(TARGET_TYPES);

function formatDateTime(dateStr) {
	if (!dateStr) return '';
	// Local timezone, same format as the Alerts tab.
	const d = new Date(dateStr);
	const pad = (n) => String(n).padStart(2, '0');
	const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
	const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
	return `${date}\n${time}`;
}

export default function AdminAuditLogTab() {
	const { user } = useApp();
	const { t } = useI18n();
	const { width } = useWindowDimensions();
	const isWide = Platform.OS === 'web' && width >= 768;

	const [logs, setLogs] = useState([]);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [search, setSearch] = useState('');
	const [sortBy, setSortBy] = useState('newest');
	const [showSortMenu, setShowSortMenu] = useState(false);
	const [typeFilter, setTypeFilter] = useState('all');
	const [showTypeMenu, setShowTypeMenu] = useState(false);

	const authHeader = { Authorization: `Bearer ${user?.token}` };

	const fetchLogs = useCallback(async () => {
		try {
			const res = await apiFetch(`${API_BASE_URL}/api/audit-logs`, {
				headers: authHeader,
			});
			const data = await res.json();
			if (!res.ok) throw new Error(t(data.error || 'Failed to fetch audit logs'));
			setLogs(
				data.logs.map((l) => ({
					id: l.log_id,
					performedBy: l.performed_by,
					action: l.action,
					targetType: l.target_type,
					targetName: l.target_name,
					details: l.details,
					time: l.created_at,
				})),
			);
		} catch (err) {
			showAlert(t('Error'), err.message);
		}
	}, [user?.token, t]);

	useEffect(() => {
		fetchLogs().finally(() => setLoading(false));
	}, [fetchLogs]);

	const onRefresh = useCallback(async () => {
		setRefreshing(true);
		await fetchLogs();
		setRefreshing(false);
	}, [fetchLogs]);

	const countOf = (action) => logs.filter((l) => l.action === action).length;

	const filtered = useMemo(() => {
		const q = search.trim().toLowerCase();
		const res = logs.filter((l) => {
			const actionLabel = t((ACTIONS[l.action] ?? UNKNOWN_ACTION).label);
			const typeLabel = t(TARGET_LABELS[l.targetType] ?? l.targetType ?? '');
			const haystack = `${l.performedBy ?? ''} ${actionLabel} ${typeLabel} ${l.targetName ?? ''} ${l.details ?? ''}`;
			const matchSearch = haystack.toLowerCase().includes(q);
			const matchType = typeFilter === 'all' || l.targetType === typeFilter;
			return matchSearch && matchType;
		});
		return [...res].sort((a, b) => {
			const ta = new Date(a.time).getTime();
			const tb = new Date(b.time).getTime();
			return sortBy === 'oldest' ? ta - tb : tb - ta;
		});
	}, [logs, search, sortBy, typeFilter, t]);

	const sortLabel = sortBy === 'oldest' ? t('Oldest First') : t('Newest First');
	const typeLabel = typeFilter === 'all' ? t('All Types') : t(TARGET_LABELS[typeFilter]);

	const renderItem = ({ item, index }) => {
		const action = ACTIONS[item.action] ?? UNKNOWN_ACTION;
		const target = t(TARGET_LABELS[item.targetType] ?? item.targetType ?? '');
		return (
			<View style={[styles.row, index % 2 === 0 && styles.rowEven]}>
				<View style={[styles.actionIcon, { backgroundColor: action.bg }]}>
					<Ionicons name={action.icon} size={18} color={action.color} />
				</View>

				<View style={styles.colActivity}>
					<View style={styles.titleRow}>
						<View style={[styles.actionBadge, { backgroundColor: action.bg }]}>
							<Text style={[styles.actionText, { color: action.color }]}>{t(action.label)}</Text>
						</View>
						<Text style={styles.targetText} numberOfLines={1}>
							{target}
							{item.targetName ? `: ${item.targetName}` : ''}
						</Text>
					</View>
					{item.details ? (
						<Text style={styles.detailsText} numberOfLines={isWide ? 2 : 3}>{item.details}</Text>
					) : null}
					<Text style={styles.byText} numberOfLines={1}>
						{t('by {admin}', { admin: item.performedBy ?? t('Unknown admin') })}
					</Text>
				</View>

				<View style={styles.colTime}>
					<Text style={styles.timeText}>{formatDateTime(item.time)}</Text>
				</View>
			</View>
		);
	};

	return (
		<SafeAreaView style={styles.container}>
			<StatusBar barStyle="light-content" />

			<View style={[styles.headerTop, isWide && styles.headerTopWeb]}>
				<Text style={styles.headerTitle}>{t('Audit Log')}</Text>
				<Text style={styles.headerSubtitle}>{t('Track every change made by admins')}</Text>
				<View style={styles.statsRow}>
					{[
						{ icon: 'document-text-outline', count: logs.length, label: 'Total' },
						{ icon: 'add-circle-outline', count: countOf('CREATE'), label: 'Created' },
						{ icon: 'create-outline', count: countOf('UPDATE') + countOf('ASSIGN'), label: 'Updated' },
						{ icon: 'trash-outline', count: countOf('DELETE'), label: 'Deleted' },
					].map(({ icon, count, label }) => (
						<View key={label} style={styles.statCard}>
							<View style={styles.statIconWrap}>
								<Ionicons name={icon} size={20} color="rgba(255,255,255,0.9)" />
							</View>
							<Text style={styles.statNumber}>{count}</Text>
							<Text style={styles.statLabel} numberOfLines={1}>{t(label)}</Text>
						</View>
					))}
				</View>
			</View>

			<View style={[styles.content, isWide && styles.contentWeb]}>
				<View style={styles.toolbar}>
					<View style={styles.searchBox}>
						<Ionicons name="search" size={16} color="#9ca3af" />
						<TextInput
							placeholder={t('Search by admin, action or name...')}
							placeholderTextColor="#9ca3af"
							value={search}
							onChangeText={setSearch}
							style={styles.searchInput}
						/>
						{search.length > 0 && (
							<TouchableOpacity onPress={() => setSearch('')} accessibilityLabel={t('Clear search')}>
								<Ionicons name="close-circle" size={16} color="#9ca3af" />
							</TouchableOpacity>
						)}
					</View>

					<View style={styles.controlsWrap}>
						<View style={styles.menuWrap}>
							<TouchableOpacity
								style={styles.menuBtn}
								onPress={() => { setShowSortMenu((o) => !o); setShowTypeMenu(false); }}
							>
								<Ionicons name="funnel-outline" size={14} color="#374151" />
								<Text numberOfLines={1} style={styles.menuBtnText}>{sortLabel}</Text>
								<Ionicons name={showSortMenu ? 'chevron-up' : 'chevron-down'} size={14} color="#374151" />
							</TouchableOpacity>
							{showSortMenu && (
								<View style={styles.menu}>
									{[['newest', t('Newest First')], ['oldest', t('Oldest First')]].map(([val, label]) => (
										<TouchableOpacity
											key={val}
											style={styles.menuOption}
											onPress={() => { setSortBy(val); setShowSortMenu(false); }}
										>
											<Text style={[styles.menuOptionText, sortBy === val && styles.menuOptionActive]}>{label}</Text>
											{sortBy === val && <Ionicons name="checkmark" size={16} color="#e53935" />}
										</TouchableOpacity>
									))}
								</View>
							)}
						</View>

						<View style={styles.menuWrap}>
							<TouchableOpacity
								style={[styles.menuBtn, typeFilter !== 'all' && styles.menuBtnActive]}
								onPress={() => { setShowTypeMenu((o) => !o); setShowSortMenu(false); }}
							>
								<Ionicons name="layers-outline" size={14} color={typeFilter !== 'all' ? '#e53935' : '#374151'} />
								<Text numberOfLines={1} style={[styles.menuBtnText, typeFilter !== 'all' && styles.menuBtnTextActive]}>
									{typeLabel}
								</Text>
								<Ionicons name={showTypeMenu ? 'chevron-up' : 'chevron-down'} size={14} color="#374151" />
							</TouchableOpacity>
							{showTypeMenu && (
								<View style={styles.menu}>
									{[['all', 'All Types'], ...TARGET_TYPES].map(([val, label]) => (
										<TouchableOpacity
											key={val}
											style={styles.menuOption}
											onPress={() => { setTypeFilter(val); setShowTypeMenu(false); }}
										>
											<Text style={[styles.menuOptionText, typeFilter === val && styles.menuOptionActive]}>{t(label)}</Text>
											{typeFilter === val && <Ionicons name="checkmark" size={16} color="#e53935" />}
										</TouchableOpacity>
									))}
								</View>
							)}
						</View>
					</View>
				</View>

				<View style={styles.tableCard}>
					<View style={styles.tableHeader}>
						<Text style={[styles.headerCell, styles.hActivity]}>{t('Activity')}</Text>
						<Text style={[styles.headerCell, styles.hTime]}>{t('Time')}</Text>
					</View>

					{loading ? (
						<ActivityIndicator size="large" color="#e53935" style={styles.loader} />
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
									<Ionicons name="document-text-outline" size={40} color="#d1d5db" />
									<Text style={styles.empty}>{t('No audit logs found.')}</Text>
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
	container: { flex: 1, backgroundColor: '#f9fafb' },
	headerTop: { backgroundColor: '#e53935', paddingVertical: 20, paddingHorizontal: 16 },
	headerTitle: { color: '#fff', fontSize: 22, fontWeight: '700', letterSpacing: 0.3 },
	headerSubtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2, marginBottom: 16 },
	statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
	statCard: {
		flex: 1,
		marginHorizontal: 4,
		backgroundColor: 'rgba(255,255,255,0.15)',
		padding: 12,
		borderRadius: 10,
		alignItems: 'center',
		borderWidth: 1,
		borderColor: 'rgba(255,255,255,0.12)',
	},
	statIconWrap: { marginBottom: 4 },
	statNumber: { color: '#fff', fontSize: 22, fontWeight: '700', lineHeight: 28 },
	statLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 11, marginTop: 2, fontWeight: '500' },
	content: { flex: 1, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 16 },
	toolbar: { marginBottom: 14, zIndex: 10 },
	searchBox: {
		flexDirection: 'row',
		alignItems: 'center',
		backgroundColor: '#fff',
		paddingHorizontal: 16,
		paddingVertical: 11,
		borderRadius: 14,
		borderWidth: 1.5,
		borderColor: '#e5e7eb',
		shadowColor: '#000',
		shadowOpacity: 0.05,
		shadowRadius: 8,
		shadowOffset: { width: 0, height: 2 },
		elevation: 2,
		marginBottom: 12,
		gap: 10,
	},
	searchInput: { flex: 1, color: '#111827', fontSize: 14, outlineWidth: 0, outlineStyle: 'none' },
	controlsWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 10 },
	menuWrap: { position: 'relative' },
	menuBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb', paddingHorizontal: 10, paddingVertical: 10, borderRadius: 10, flexDirection: 'row', alignItems: 'center', gap: 5, minWidth: 130 },
	menuBtnActive: { backgroundColor: '#fff1f1', borderColor: '#fca5a5' },
	menuBtnText: { color: '#374151', fontSize: 13, fontWeight: '600', flex: 1 },
	menuBtnTextActive: { color: '#e53935' },
	menu: { position: 'absolute', top: 46, left: 0, backgroundColor: '#fff', borderRadius: 10, borderWidth: 1, borderColor: '#e5e7eb', minWidth: 160, zIndex: 20, elevation: 6, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
	menuOption: { paddingVertical: 11, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
	menuOptionText: { color: '#374151', fontSize: 14 },
	menuOptionActive: { color: '#e53935', fontWeight: '600' },
	tableCard: { flex: 1, backgroundColor: '#fff', borderRadius: 14, borderWidth: 1, borderColor: '#e5e7eb', overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
	tableHeader: { flexDirection: 'row', paddingVertical: 11, paddingHorizontal: 16, backgroundColor: '#f8f9fb', borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
	headerCell: { color: '#9ca3af', fontWeight: '700', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.6 },
	hActivity: { flex: 1, paddingLeft: 48 },
	hTime: { width: 84, textAlign: 'center' },
	row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#f3f4f6', backgroundColor: '#fff', gap: 12 },
	rowEven: { backgroundColor: '#fafbfc' },
	actionIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
	colActivity: { flex: 1, minWidth: 0 },
	titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
	actionBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
	actionText: { fontSize: 11, fontWeight: '700' },
	targetText: { fontSize: 13, fontWeight: '600', color: '#111827', flex: 1 },
	detailsText: { fontSize: 12, color: '#4b5563', marginTop: 4 },
	byText: { fontSize: 11, color: '#9ca3af', marginTop: 3 },
	colTime: { width: 84, alignItems: 'center' },
	timeText: { fontSize: 11, color: '#9ca3af', textAlign: 'center', lineHeight: 16 },
	loader: { marginTop: 32 },
	emptyWrap: { alignItems: 'center', marginTop: 40, gap: 10 },
	empty: { textAlign: 'center', color: '#9ca3af', fontSize: 14 },
	headerTopWeb: { paddingHorizontal: 32 },
	contentWeb: { paddingHorizontal: 32, maxWidth: 1200, alignSelf: 'center', width: '100%' },
});
