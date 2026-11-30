const express = require('express');
const rateLimit = require('express-rate-limit');
const authRouter = express.Router();
const authController = require('../controller/authController');
const authMiddleware = require('../middleware/auth');
const requireAdmin = require('../middleware/requireAdmin');

// Throttle login attempts to slow down password brute-force / credential stuffing.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 attempts per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please try again later." },
});

authRouter.post('/login', loginLimiter, authController.login);
authRouter.post('/logout', authController.logout);
// Also rate-limited: it checks the current password, so it could otherwise be
// used to brute-force it from a hijacked session.
authRouter.put('/credentials', loginLimiter, authMiddleware, requireAdmin, authController.updateCredentials);

module.exports = authRouter;
