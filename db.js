// قاعدة البيانات: SQLite مدمجة في Node.js
const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(path.join(dataDir, 'app.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE,
  pass_hash  TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name    TEXT NOT NULL,
  phone   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lat        REAL,
  lng        REAL,
  message    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS alert_deliveries (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id   INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  contact_name TEXT NOT NULL,
  phone      TEXT NOT NULL,
  status     TEXT NOT NULL,
  detail     TEXT
);

-- الترجمات محلية - على الابليكيشن مش على الايميل
CREATE TABLE IF NOT EXISTS translations (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  direction  TEXT NOT NULL,
  content    TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- العينات محفوظة على الابليكيشن نفسه مش على الايميل
CREATE TABLE IF NOT EXISTS samples (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  label      TEXT NOT NULL,
  features   TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_samples_label ON samples(label);

CREATE TABLE IF NOT EXISTS signs (
  word        TEXT PRIMARY KEY,
  emoji       TEXT NOT NULL,
  description TEXT NOT NULL
);
`);

// قاموس الاشارات الاساسي - كل كلمة ليها ايموجي
const seed = [
  // تحيات
  ['مرحبا', '👋', 'لوّح بيدك المفتوحة'],
  ['هاي', '👋', 'لوّح بيدك المفتوحة'],
  ['اهلا', '👋', 'لوّح بيدك المفتوحة'],
  ['أهلا', '👋', 'لوّح بيدك المفتوحة'],
  ['سلام', '👋', 'لوّح بيدك المفتوحة'],
  ['ازيك', '👋', 'لوّح بيدك المفتوحة'],
  ['صباح الخير', '🌞', 'يد مفتوحة تطلع لفوق زي الشمس'],
  ['مساء الخير', '🌙', 'يد بتنزل لتحت زي القمر'],
  ['باي', '👋', 'لوّح بيدك وانت ماشي'],
  ['مع السلامة', '👋', 'لوّح بيدك وانت ماشي'],
  // شكر واعتذار
  ['شكرا', '🙏', 'ضع يدك على صدرك وحركها للأمام'],
  ['عفوا', '😊', 'يد على الصدر مع ابتسامة'],
  ['من فضلك', '🤲', 'يدان مفتوحتان للأعلى'],
  ['اسف', '🙏', 'يد على الصدر مع انحناء بسيط'],
  ['آسف', '🙏', 'يد على الصدر مع انحناء بسيط'],
  // نعم ولا
  ['نعم', '✅', 'اهزز قبضتك للأعلى والأسفل'],
  ['لا', '❌', 'حرّك السبابة والوسطى مع الإبهام كفم يُغلق'],
  ['ممكن', '🤔', 'يد مفتوحة مع هزة بسيطة'],
  ['تمام', '👌', 'علامة تمام بالاصابع'],
  // ضمائر
  ['أنا', '👆', 'أشر إلى صدرك'],
  ['انا', '👆', 'أشر إلى صدرك'],
  ['انت', '👉', 'أشر للي قدامك'],
  ['أنت', '👉', 'أشر للي قدامك'],
  ['هو', '👉', 'أشر بعيد'],
  ['هي', '👉', 'أشر بعيد'],
  ['احنا', '🫂', 'يدان تشيران لينا كلنا'],
  // عائلة
  ['بابا', '👨', 'ابهام على الجبهة'],
  ['ماما', '👩', 'ابهام على الخد'],
  ['اخويا', '👦', 'اشارة الاخ'],
  ['اختي', '👧', 'اشارة الاخت'],
  ['صاحبي', '🤝', 'ايدين بيسلموا على بعض'],
  ['أهلي', '👨‍👩‍👧', 'يدان تلتفان في دائرة'],
  ['اهلي', '👨‍👩‍👧', 'يدان تلتفان في دائرة'],
  // احتياجات
  ['ماء', '💧', 'ثلاثة أصابع تلمس الذقن'],
  ['اكل', '🍽️', 'يد على الفم'],
  ['جعان', '🍽️', 'يد على البطن مع حركة دائرية'],
  ['عطشان', '🥤', 'السبابة على الحلق ثم للأسفل'],
  ['محتاج', '🤲', 'يدان مفتوحتان تتجهان لجسمك'],
  ['مساعدة', '🆘', 'قبضة على كف مفتوحة ثم ارفعهما'],
  ['طوارئ', '🚨', 'يد مرفوعة مع هز سريع'],
  ['اتصل', '📞', 'ابهام وخنصر عند الأذن'],
  // مشاعر وصحة
  ['بخير', '👍', 'إبهام للأعلى'],
  ['تعبان', '😩', 'يد على الجبهة'],
  ['حلو', '😍', 'يد على الخد مع ابتسامة'],
  ['زعلان', '😢', 'اصابع نازلة على الخد'],
  ['سعيد', '😊', 'يدان مرفوعتان مع ابتسامة'],
  ['خايف', '😨', 'يدان على الصدر'],
  ['ألم', '😣', 'قبضتان تدوران قرب مكان الألم'],
  ['الم', '😣', 'قبضتان تدوران قرب مكان الألم'],
  ['طبيب', '🩺', 'أصابع على المعصم كأنك تقيس النبض'],
  ['مستشفى', '🏥', 'اشارة الصليب'],
  ['دواء', '💊', 'اصابع صغيرة على الكف'],
  // اماكن وافعال
  ['بيت', '🏠', 'يدان عاملين سقف'],
  ['مدرسة', '🏫', 'يدان عاملين سقف المدرسة'],
  ['اين', '🤷', 'حرّك السبابة يمينًا ويسارًا'],
  ['أين', '🤷', 'حرّك السبابة يمينًا ويسارًا'],
  ['امتى', '⏰', 'اصبع على المعصم زي الساعة'],
  ['ليه', '❓', 'علامة استفهام بالايد'],
  ['ازاي', '❓', 'علامة استفهام بالايد'],
  ['العب', '🎮', 'ايدين ماسكين دراع لعب'],
  ['انام', '😴', 'ايدين تحت الخد زي النوم'],
  ['اذاكر', '📚', 'ايدين عاملين كتاب'],
  ['اروح', '🚶', 'اصابع بتمشي على الكف'],
  ['اجي', '👋', 'ايد بتنادي عليك'],
  ['اقعد', '🪑', 'ايد نازلة لتحت زي القعاد'],
  ['اقف', '🧍', 'ايد طالعة لفوق'],
  ['امشي', '🚶', 'اصابع بتمشي'],
  ['بحبك', '❤️', 'ايدين عاملين قلب'],
  ['احبك', '❤️', 'ايدين عاملين قلب'],
  ['وحشتني', '🥹', 'ايدين على القلب']
];
const ins = db.prepare('INSERT OR IGNORE INTO signs (word, emoji, description) VALUES (?, ?, ?)');
for (const s of seed) ins.run(...s);

module.exports = db;