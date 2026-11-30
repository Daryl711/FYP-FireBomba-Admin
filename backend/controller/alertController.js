const AlertModel = require('../models/alert');
const AuditLog = require('../models/auditLog');

exports.getAlerts = async (req, res) => {
    try {
        const alerts = await AlertModel.getAllAlerts();
        res.json({ alerts });
    } catch (error) {
        res.status(500).json({ error: "Server error" });
        console.error(error);
    }
};

exports.acknowledgeAlert = async (req, res) => {
    try {
        const { id } = req.params;
        const alert = await AlertModel.acknowledgeAlert(id);
        if (!alert) return res.status(404).json({ error: "Alert not found" });
        await AuditLog.record(req, {
            action: "ACKNOWLEDGE",
            targetType: "ALERT",
            targetId: alert.alert_id,
            targetName: alert.warning_title,
            details: alert.is_read ? "Marked as read" : "Marked as unread",
        });
        res.json({ message: "Alert updated" });
    } catch (error) {
        res.status(500).json({ error: "Server error" });
        console.error(error);
    }
};

exports.deleteAlert = async (req, res) => {
    try {
        const { id } = req.params;
        const alert = await AlertModel.deleteAlert(id);
        if (!alert) return res.status(404).json({ error: "Alert not found" });
        await AuditLog.record(req, {
            action: "DELETE",
            targetType: "ALERT",
            targetId: alert.alert_id,
            targetName: alert.warning_title,
        });
        res.json({ message: "Alert deleted" });
    } catch (error) {
        res.status(500).json({ error: "Server error" });
        console.error(error);
    }
};
