const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { HttpError } = require('../utils/httpError');

module.exports = function authenticate(req, res, next) {
  const [skema, token] = (req.headers.authorization || '').split(' ');
  if (skema !== 'Bearer' || !token) {
    return next(new HttpError(401, 'Token tidak ditemukan'));
  }
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });
    req.user = { id: Number(payload.sub), role: payload.role };
    next();
  } catch (e) {
    // 401 memicu auto-refresh di aplikasi (REQ-AUTH-08)
    next(new HttpError(401, e.name === 'TokenExpiredError' ? 'Token kedaluwarsa' : 'Token tidak valid'));
  }
};