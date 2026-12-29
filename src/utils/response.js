// meta opsional dipakai untuk daftar berhalaman: { page, limit, total, total_pages }
function ok(res, data = null, message = null, status = 200, meta = undefined) {
  const body = { success: true, data, message };
  if (meta !== undefined) body.meta = meta;
  return res.status(status).json(body);
}

module.exports = { ok };