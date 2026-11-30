const express = require('express');
const sensorRouter = express.Router();
const sensorController = require('../controller/sensorController');
const authMiddleware = require('../middleware/auth');
const requireAdmin = require('../middleware/requireAdmin');

sensorRouter.get('/sensors', authMiddleware, requireAdmin, sensorController.getSensors);

module.exports = sensorRouter;
