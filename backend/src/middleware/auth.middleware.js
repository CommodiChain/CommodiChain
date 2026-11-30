const authController = require('../controllers/auth.controller');

/**
 * Middleware to authenticate requests using SEP-10 JWT tokens.
 */
function authenticate(req, res, next) {
  return authController.authenticate(req, res, next);
}

/**
 * Middleware factory enforcing that the authenticated user has one of the allowed roles.
 * @param {...string} allowedRoles
 */
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    next();
  };
}

module.exports = {
  authenticate,
  requireRole,
};
