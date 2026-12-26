const mysql = require('mysql2/promise');
const env = require('./env');

// timezone 'Z': semua waktu dibaca/ditulis sebagai UTC (SRS Bab 6.4)
const pool = mysql.createPool({
  ...env.db,
  waitForConnections: true,
  connectionLimit: 10,
  charset: 'utf8mb4',
  timezone: 'Z'
});

module.exports = pool;