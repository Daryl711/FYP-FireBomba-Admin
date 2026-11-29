const express = require("express");
const auditRouter = express.Router();
const auditController = require("../controller/auditController");
const requireToken = require("../middleware/auth");

auditRouter.get("/audit-logs", requireToken, auditController.getAuditLogs);

module.exports = auditRouter;
