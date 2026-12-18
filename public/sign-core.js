// =====================================================================
//  محرك التعرف على الإشارة (بيشتغل في المتصفح وفي الاختبار)
//  الفكرة:
//   1) MediaPipe بيطلّع 21 نقطة لكل يد.
//   2) بنحوّل النقاط لأرقام مستقلة عن مكان اليد وبُعدها عن الكاميرا (normalize).
//   3) بنقارنها بالإشارات اللي أنتِ علّمتيها (kNN = أقرب الجيران).
//   4) المثبّت بيتأكد إن الإشارة ثابتة كذا فريم قبل ما يكتبها.
//  + جديد: إشارة المساعدة 4 صوابع (فتح - قفل 3 مرات) -> تبعت رسالة + مكان تلقائي
// =====================================================================

// ===== غيري هنا رقم أهلك بس =====
const HELP_PHONE = "201145857004"; // مثال: 201012345678
const HELP_NEEDED_CYCLES = 3; // لازم يفتح ويقفل 3 مرات
const HELP_COOLDOWN_MS = 30000; // ميبعتش تاني غير بعد 30 ثانية

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SignCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const HAND_LEN = 63;
  const FEATURE_LEN = HAND_LEN * 2 + 3;

  // ===== إشارة المساعدة =====
  let helpLastState = "";
  let helpCount = 0;
  let helpLastSent = 0;
  let helpOnAlert = null; // لو حابة توصليها بحاجة تانية

  function isHandOpen4(lm) {
    // 4 صوابع مفتوحين ولا لا - من غير الصباع الكبير
    // tips: 8,12,16,20 - pips: 6,10,14,18
    let openFingers = 0;
    const tips = [8, 12, 16, 20];
    const pips = [6, 10, 14, 18];
    for (let i = 0; i < 4; i++) {
      if (lm[tips[i]].y < lm[pips[i]].y) openFingers++;
    }
    return openFingers >= 4;
  }

  function sendHelpAlert() {
    const now = Date.now();
    if (now - helpLastSent < HELP_COOLDOWN_MS) return;
    helpLastSent = now;
    console.log("تم اكتشاف إشارة المساعدة - بيبعت رسالة");
    if (typeof helpOnAlert === 'function') {
      try { helpOnAlert(); } catch(e) {}
    }
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(function(pos) {
        const link = "https://maps.google.com/?q=" + pos.coords.latitude + "," + pos.coords.longitude;
        const msg = "الحقوني انا في خطر - مكاني هنا: " + link;
        window.open("https://wa.me/" + HELP_PHONE + "?text=" + encodeURIComponent(msg), "_blank");
      }, function() {
        window.open("https://wa.me/" + HELP_PHONE + "?text=" + encodeURIComponent("الحقوني انا في خطر"), "_blank");
      });
    } else {
      window.open("https://wa.me/" + HELP_PHONE + "?text=" + encodeURIComponent("الحقوني انا في خطر"), "_blank");
    }
  }

  function checkHelpGesture(hands) {
    if (!hands || !hands.length) return;
    const lm = hands[0].landmarks;
    if (!lm || lm.length < 21) return;
    const nowOpen = isHandOpen4(lm);
    const currentState = nowOpen ? "open" : "closed";
    if (currentState !== helpLastState) {
      if (helpLastState === "open" && currentState === "closed") {
        helpCount++;
        console.log("فتح وقفل: " + helpCount);
      }
      helpLastState = currentState;
    }
    if (helpCount >= HELP_NEEDED_CYCLES) {
      helpCount = 0;
      sendHelpAlert();
    }
  }

  function normalizeHand(lm) {
    const w = lm[0];
    let scale = 0;
    for (const p of lm) {
      const d = Math.hypot(p.x - w.x, p.y - w.y, p.z - w.z);
      if (d > scale) scale = d;
    }
    if (scale < 1e-6) scale = 1;
    const out = new Array(HAND_LEN);
    for (let i = 0; i < 21; i++) {
      out[i * 3] = (lm[i].x - w.x) / scale;
      out[i * 3 + 1] = (lm[i].y - w.y) / scale;
      out[i * 3 + 2] = (lm[i].z - w.z) / scale;
    }
    return { vec: out, scale };
  }

  function buildFeatures(hands) {
    if (!hands || !hands.length) return null;
    // هنا بنشوف إشارة المساعدة في كل فريم - من غير ما نأثر على الترجمة العادية
    try { checkHelpGesture(hands); } catch(e) {}
    const out = new Array(FEATURE_LEN).fill(0);
    let right = null, left = null;
    for (const h of hands.slice(0, 2)) {
      if (h.handedness === 'Left' && !left) left = h;
      else if (!right) right = h;
      else if (!left) left = h;
    }
    let sR = 0, sL = 0;
    if (right) { const n = normalizeHand(right.landmarks); out.splice(0, HAND_LEN, ...n.vec); sR = n.scale; }
    if (left) { const n = normalizeHand(left.landmarks); out.splice(HAND_LEN, HAND_LEN, ...n.vec); sL = n.scale; }
    if (right && left) {
      const s = Math.max(sR, sL) || 1;
      const a = right.landmarks[0], b = left.landmarks[0];
      out[HAND_LEN * 2] = (a.x - b.x) / s;
      out[HAND_LEN * 2 + 1] = (a.y - b.y) / s;
      out[HAND_LEN * 2 + 2] = (a.z - b.z) / s;
    }
    return out.map((v) => Math.round(v * 1000) / 1000);
  }

  function dist(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; }
    return Math.sqrt(s);
  }

  function classify(features, samples, opts = {}) {
    const k = opts.k || 5;
    const maxDistance = opts.maxDistance || 2.0;
    if (!features || !samples.length) return null;
    const scored = samples.map((s) => ({ label: s.label, d: dist(features, s.features) }));
    scored.sort((x, y) => x.d - y.d);
    const top = scored.slice(0, k);
    if (top[0].d > maxDistance) return null;
    const votes = new Map();
    let total = 0;
    for (const t of top) {
      const w = 1 / (t.d + 0.05);
      votes.set(t.label, (votes.get(t.label) || 0) + w);
      total += w;
    }
    let best = null, bw = 0;
    for (const [label, w] of votes) if (w > bw) { best = label; bw = w; }
    const nearest = top.find((t) => t.label === best).d;
    return { label: best, distance: nearest, confidence: bw / total };
  }

  class Stabilizer {
    constructor(needed = 8, releaseFrames = 10) {
      this.needed = needed; this.releaseFrames = releaseFrames;
      this.cur = null; this.count = 0; this.committed = null; this.empty = 0;
    }
    push(label) {
      if (!label) {
        this.empty++;
        this.cur = null; this.count = 0;
        if (this.empty >= this.releaseFrames) this.committed = null;
        return null;
      }
      this.empty = 0;
      if (label === this.cur) this.count++;
      else { this.cur = label; this.count = 1; }
      if (this.count >= this.needed && label !== this.committed) {
        this.committed = label;
        return label;
      }
      return null;
    }
    reset() { this.cur = null; this.count = 0; this.committed = null; this.empty = 0; }
  }

  return { HAND_LEN, FEATURE_LEN, normalizeHand, buildFeatures, classify, Stabilizer, checkHelpGesture, sendHelpAlert, setHelpCallback: function(fn){ helpOnAlert = fn; } };
});