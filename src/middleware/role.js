const { HttpError } = require('../utils/httpError');

module.exports = function requireRole(...peran) {
  return (req, res, next) => {
    if (!req.user || !peran.includes(req.user.role)) {
      return next(new HttpError(403, 'Anda tidak memiliki akses'));
    }
    next();
  };
};