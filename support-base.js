// support-base.js - الصح بتاع مشروعك
const db = require('./db.js');

async function saveSign(userId, word, label, landmarks) {
  try {
    await db.query(
      'INSERT INTO signs (user_id, word, label, landmarks, created_at) VALUES ($1, $2, $3, $4, $5)',
      [userId, word, label, JSON.stringify(landmarks), Date.now()]
    );
    console.log('اتحفظت ✅');
  } catch (e) {
    console.log('حصل مشكلة:', e.message);
    await db.query(
      'INSERT INTO support_logs (user_id, problem, created_at) VALUES ($1, $2, $3)',
      [userId, e.message, Date.now()]
    );
  }
}

async function getAllSigns() {
  try {
    const result = await db.query('SELECT * FROM signs ORDER BY created_at DESC');
    const rows = Array.isArray(result) ? result : (result.rows || []);
    return rows.map(r => {
      let lm = r.landmarks;
      if (typeof lm === 'string') {
        try { lm = JSON.parse(lm); } catch (e) { lm = []; }
      }
      return { ...r, landmarks: lm || [] };
    });
  } catch (e) {
    console.log('مشكلة في جلب الإشارات:', e.message);
    return [];
  }
}

module.exports = { saveSign, getAllSigns };