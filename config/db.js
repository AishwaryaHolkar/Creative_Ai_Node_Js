import mysql from "mysql2/promise";
import dotenv from "dotenv";
dotenv.config();


const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_DATABASE,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
    // Timeouts
  connectTimeout: 60000,     // 60 seconds
  idleTimeout: 600000,       // 10 minutes (mysql2 v3+)
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000
});

const db = {
  // ✅ Call this once while server starting
  async connect() {
    try {
      const conn = await pool.getConnection();
      console.log("✅ MySQL Connected Successfully");
      conn.release();
    } catch (err) {
      console.log("❌ MySQL Connection Failed:", err.message);
      return false; // ? don't stop server
    }
  },

  // work with: db.query(sql, [params])
  async query(sql, params = []) {
    try {
        if (!Array.isArray(params)) {
        params = [params]; 
      }

      const [rows] = await pool.query(sql, params); 
      return rows;
    } catch (err) {
      console.log("❌ DB QUERY ERROR:", err.message);
      console.log("SQL:", sql);
      console.log("PARAMS:", params);
      throw err;
    }
  },

  async close() {
    await pool.end();
  },
};

export default db;
