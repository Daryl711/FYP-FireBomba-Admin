const express = require("express");
const auditRouter = express.Router();
const auditController = require("../controller/auditController");
const requireToken = require("../middleware/auth");
const requireAdmin = require("../middleware/requireAdmin");

auditRouter.get("/audit-logs", requireToken, requireAdmin, auditController.getAuditLogs);

module.exports = auditRouter;
