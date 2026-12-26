const pool = require('../config/db');

function publicUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    role: row.role,
    coins: row.coins,
    created_at: row.created_at
  };
}

async function findPublicById(id) {
  const [rows] = await pool.query(
    'SELECT id, username, email, role, coins, created_at FROM users WHERE id = ?',
    [id]
  );
  return rows[0] ? publicUser(rows[0]) : null;
}

module.exports = { publicUser, findPublicById };