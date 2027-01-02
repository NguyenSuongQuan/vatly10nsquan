/* ==================== VAT LI 10 MASTER PROMAX v8 - CORE ENGINE ==================== */
const APP_CONFIG = {
  appName: 'Vật Lí 10 Master PROMAX v8',
  schoolName: 'Trường THPT số 2 Quang Trung - Gia Lai',
  classes: ['10A1','10A2','10A3','10A4','10A5','10A6','10A7','10A8','10A9','10A10','10A11','10A12'],
  firebase: {
    dbUrl: 'https://vatly10nsq-default-rtdb.asia-southeast1.firebasedatabase.app',
    rootPrefix: 'vl10_pro_v2',
    teacherEmail: 'suongquannguyen0808@gmail.com',
    teacherUid: '6tDWlE3eAPbrsRvusjhibWg4iDR2',
    apiKey: 'AIzaSyDKfpm5ZBc68J_-BFT3I3RXJG_juTvtaZg'
  }
};

// Static assets loaded from assets/data/*.js
const DEFAULT_LESSONS = window.DEFAULT_LESSONS || [];
const DEFAULT_QUESTIONS = window.DEFAULT_QUESTIONS || [];
const DEFAULT_STUDY_GUIDES = window.DEFAULT_STUDY_GUIDES || [];
const DEFAULT_CORE_FLASHCARDS = window.DEFAULT_CORE_FLASHCARDS || [];
const DEFAULT_LABS = window.DEFAULT_LABS || [];
const IMAGES = window.IMAGES || {};
const QUOTES = window.QUOTES || [];

/* ==================== CONSTANTS & GLOBAL RUNTIME STATE ==================== */
const STORE_KEY = 'vl10_student_master_2026_pro_v2';
const OUTBOX_KEY = 'vl10_sync_outbox_v2';
const EXAM_SAVE_KEY = 'vl10_active_exam_autosave_v2';
const CMS_CACHE_KEY = 'vl10_cms_cache_v3';
const DEVICE_ID_KEY = 'vl10_device_session_id_v3';
const ROSTER_LOCAL_KEY = 'vl10_teacher_rosters_v2';
const PIN_SAVED_KEY = 'vl10_saved_pin_hashes_v1';
const PIN_ATTEMPT_KEY = 'vl10_pin_attempts_v1';

let LESSONS = [];
let QUESTIONS = [];
let STUDY_GUIDES = [];
let CORE_FLASHCARDS = [];
let LABS = [];

// O(1) Global Indexes (for instant lookup across 1,143 -> 3,000+ questions)
let QUESTION_MAP = new Map();
let QUESTIONS_BY_LESSON = new Map();
let LESSON_MAP = new Map();
let LAB_MAP = new Map();

let CMS_DATA = { meta: { version: 0 }, lessons: {}, questions: {}, flashcards: {}, guides: {}, labs: {}, images: {} };
let CMS_META_MAP = { questions: {}, flashcards: {}, guides: {}, lessons: {}, labs: {} };

function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }

/* ==================== ANSWER VAULT (OBFUSCATED RUNTIME KEYS) ==================== */
const AnswerVault = (() => {
  const _salt = 'VL10_NSQ_2026_SEAL';
  const _store = new Map();
  function _xorEnc(str) {
    const u = unescape(encodeURIComponent(String(str)));
    let out = '';
    for (let i = 0; i < u.length; i++) out += String.fromCharCode(u.charCodeAt(i) ^ _salt.charCodeAt(i % _salt.length));
    return btoa(out);
  }
  function _xorDec(b64) {
    const raw = atob(b64);
    let out = '';
    for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ _salt.charCodeAt(i % _salt.length));
    return decodeURIComponent(escape(out));
  }
  function normalizeNumStr(v) {
    return String(v ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  }
  function matchSA(userRaw, keyRaw, tol = 0.01) {
    const a = normalizeNumStr(userRaw);
    const b = normalizeNumStr(keyRaw);
    if (!a) return false;
    if (a.toLowerCase() === b.toLowerCase()) return true;
    const na = Number(a), nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && isFinite(na) && isFinite(nb)) {
      const eps = Math.abs(nb) < 1 ? Math.min(tol, 0.005) : tol;
      return Math.abs(na - nb) <= eps + 1e-9;
    }
    return false;
  }
  return {
    sealList(list) {
      _store.clear();
      list.forEach(q => {
        const rec = {};
        if (q.type === 'mcq' && q.correct !== undefined) { rec.correct = Number(q.correct); delete q.correct; }
        if (q.type === 'tf' && Array.isArray(q.answers)) { rec.answers = q.answers.map(Boolean); delete q.answers; }
        if (q.type === 'sa' && q.answer !== undefined) { rec.answer = String(q.answer); rec.tol = Number(q.tol ?? 0.01); delete q.answer; }
        _store.set(q.id, _xorEnc(JSON.stringify(rec)));
      });
    },
    _read(id) {
      const tok = _store.get(id);
      if (!tok) return null;
      try { return JSON.parse(_xorDec(tok)); } catch { return null; }
    },
    checkMCQ(id, origIdx) {
      const r = this._read(id);
      if (!r) return { ok: false, correctIdx: 0 };
      return { ok: Number(origIdx) === Number(r.correct), correctIdx: Number(r.correct) };
    },
    checkTF(id, userArr) {
      const r = this._read(id);
      if (!r || !Array.isArray(r.answers)) return { ok: false, count: 0, answers: [false,false,false,false] };
      let c = 0;
      for (let i = 0; i < 4; i++) if (userArr[i] === r.answers[i]) c++;
      return { ok: c === 4, count: c, answers: r.answers };
    },
    checkSA(id, rawInput) {
      const r = this._read(id);
      if (!r) return { ok: false, answer: '' };
      return { ok: matchSA(rawInput, r.answer, r.tol ?? 0.01), answer: r.answer };
    },
    getKeyForTeacher(id) {
      if (!teacherAuth || !teacherAuth.idToken || teacherAuth.uid !== APP_CONFIG.firebase.teacherUid) return null;
      return this._read(id);
    },
    revealForTeacher(id) { return this.getKeyForTeacher(id); },
    revealAfterSubmit(id) { return this._read(id); }
  };
})();

// Immutable clean copy before sealing
const _RAW_DEFAULT_QUESTIONS = cloneObj(DEFAULT_QUESTIONS);

function getDeviceSessionId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = 'DEV_' + Math.random().toString(36).slice(2, 8).toUpperCase() + Date.now().toString(36).slice(-3).toUpperCase();
    try { localStorage.setItem(DEVICE_ID_KEY, id); } catch {}
  }
  return id;
}

/* ==================== STUDENT STATE OBJECT (v8 CROSS-DEVICE READY) ==================== */
let stu = {
  name: '',
  cls: '',
  xp: 0,
  solvedIds: {},
  mistakes: {},
  mistakeTs: {},
  masteredFlash: {},
  flashSRS: {},
  speedBest: 0,
  examHistory: [],
  audioCount: 0,
  streak: { count: 1, lastDate: '' },
  activeDates: [],
  daily: { date: '', count: 0, labHits: 0 },
  labExplored: {},
  guideReadIds: {},
  selectedSemester: 'ALL',
  dark: false,
  profileLocked: false,
  verifiedStt: null,
  cloudStateSyncedAt: '',
  integrity: {
    events: [],
    tamperCount: 0,
    fastRightStreak: 0,
    solveTimestamps: [],
    xpPausedUntil: 0
  },
  _seal: ''
};

let shownQuotes = [];
let prPage = 1;
const PR_PER_PAGE = 12;
let mistakeOnlyMode = false;
let gapFixIds = null;
const prShownAt = {};

let flashDeck = [];
let flashIdx = 0;
let speedTimer = null, speedSec = 60, speedScore = 0, speedCombo = 0, speedPool = [], speedCur = null;

let activeExam = null;
let progChart = null;
let radarChart = null;
let examRadarChart = null;
let activeAssignment = null;
let PUBLIC_MATRIX_EXAMS = [];
let CLOUD_EXAM_DRAFTS = {};

let teacherAuth = { idToken: null, refreshToken: null, expiresAt: 0, email: '', uid: '' };
let teacherCache = { students: [], submissions: [], assignments: {}, rosters: {}, integrityLogs: [] };
let CLASSROOM_ESSAY_AI = { enabled: false, provider: 'gemini', model: 'gemini-3.1-flash-lite', fallbackModels: 'gemini-2.5-flash-lite, gemini-2.5-flash', customEndpoint: '', keyEnc: '', proxyUrl: '' };
let EXAM_SERVER_CFG = { enabled: false, strictMode: false, url: '' };
let _cameraGraceUntil = 0;

const ASSIGN_RESUBMIT_MAP = {};
const ASSIGN_RESUBMIT_AT_MAP = {};
const _verifiedPinSession = {};
const rosterVerifyCache = {};
const rosterVerifyFetchedAt = {};
let verifyDebounceTimer = null;

const ERR_LABELS = {
  L1: 'L1: Bản chất & Khái niệm',
  L2: 'L2: Dấu, Vectơ & Hệ quy chiếu',
  L3: 'L3: Công thức, Đồ thị & Đơn vị SI',
  L4: 'L4: Biến đổi toán & Bài liên hoàn'
};
const COMP_LABELS = {
  NL1: 'NL1: Nhận thức Vật lí',
  NL2: 'NL2: Tìm hiểu tự nhiên',
  NL3: 'NL3: Vận dụng thực tiễn'
};

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function recomputeStreakFromActiveDates(datesArr) {
  const td = todayStr();
  const set = new Set((datesArr || []).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(String(s))));
  set.add(td);
  const sorted = [...set].sort();
  let count = 0;
  const cur = new Date(td + 'T12:00:00');
  while (true) {
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    if (set.has(iso)) {
      count++;
      cur.setDate(cur.getDate() - 1);
    } else break;
  }
  return { count: Math.max(1, count), lastDate: td, activeDates: sorted.slice(-180) };
}

/* ==================== SHA-256 & NORMALIZATION HELPERS ==================== */
function sha256Hex(asciiStr) {
  const utf8 = unescape(encodeURIComponent(String(asciiStr || '')));
  const rrot = (v, a) => (v >>> a) | (v << (32 - a));
  const maxWord = Math.pow(2, 32);
  let words = [], bitLen = utf8.length * 8;
  const hash = sha256Hex._h || (sha256Hex._h = []);
  const k = sha256Hex._k || (sha256Hex._k = []);
  if (!hash.length) {
    let primeCounter = 0, isComp = {};
    for (let cand = 2; primeCounter < 64; cand++) {
      if (!isComp[cand]) {
        for (let i = 0; i < 313; i += cand) isComp[i] = cand;
        hash[primeCounter] = (Math.pow(cand, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(cand, 1 / 3) * maxWord) | 0;
      }
    }
  }
  let H = hash.slice(0, 8);
  const padded = utf8 + '\x80';
  let len = padded.length;
  for (let i = 0; i < len; i++) words[i >> 2] |= padded.charCodeAt(i) << ((3 - (i % 4)) * 8);
  while ((words.length % 16) !== 14) words.push(0);
  words.push((bitLen / maxWord) | 0);
  words.push(bitLen | 0);
  for (let j = 0; j < words.length; j += 16) {
    const w = words.slice(j, j + 16);
    const oldH = H.slice(0);
    for (let i = 0; i < 64; i++) {
      if (i >= 16) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const s0 = rrot(w15, 7) ^ rrot(w15, 18) ^ (w15 >>> 3);
        const s1 = rrot(w2, 17) ^ rrot(w2, 19) ^ (w2 >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      const a = H[0], e = H[4];
      const temp1 = (H[7] + (rrot(e, 6) ^ rrot(e, 11) ^ rrot(e, 25)) + ((e & H[5]) ^ ((~e) & H[6])) + k[i] + w[i]) | 0;
      const temp2 = ((rrot(a, 2) ^ rrot(a, 13) ^ rrot(a, 22)) + ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]))) | 0;
      H = [(temp1 + temp2) | 0].concat(H);
      H[4] = (H[4] + temp1) | 0;
      H.pop();
    }
    for (let i = 0; i < 8; i++) H[i] = (H[i] + oldH[i]) | 0;
  }
  return H.map(x => ('00000000' + (x >>> 0).toString(16)).slice(-8)).join('');
}

function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function escJsAttr(s) {
  return esc(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}
function slugKey(str) {
  return String(str || 'unknown').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').toLowerCase() || 'hs';
}
function normClassKey(c) {
  return String(c || '').trim().replace(/\s+/g, '').toUpperCase();
}
function isSingleConcreteClass(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return false;
  if (/^(KHỐI|KHOI|ALL|TẤT CẢ|TAT CA|ALL_CLASSES)/.test(s)) return false;
  if (/[,;/\s]/.test(s)) return false;
  return /^[0-9]{2}[A-Z][0-9A-Z]{0,4}$/.test(s);
}
function normStudentName(str) {
  return String(str || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
function formatVietnameseName(raw) {
  let s = String(raw || '').replace(/[0-9_@#$%^&*+=~`<>|/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s.split(' ').map(w => w ? (w.charAt(0).toLocaleUpperCase('vi-VN') + w.slice(1).toLocaleLowerCase('vi-VN')) : '').join(' ');
}
function maskStudentName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return parts.join(' ');
  const first = parts[0];
  const last = parts[parts.length - 1];
  const mid = parts.slice(1, -1).map(w => w.charAt(0).toLocaleUpperCase('vi-VN') + '.').join(' ');
  return `${first} ${mid} ${last}`;
}
function rosterNameHash(cls, name) {
  return sha256Hex(`VL10_QT2_2026|${String(cls || '').trim().toUpperCase()}|${normStudentName(name)}`).slice(0, 16);
}
function rosterPinHash(cls, name, pin) {
  const c = String(cls || '').trim().toUpperCase();
  const n = normStudentName(name);
  const p = String(pin || '').replace(/\D/g, '').slice(0, 4);
  if (!c || !n || p.length !== 4) return '';
  let h = sha256Hex(`VL10_PIN_2026|${c}|${n}|${p}`);
  for (let i = 0; i < 120; i++) h = sha256Hex(`${h}|QT2|${i}`);
  return h.slice(0, 20);
}
function imgSrc(k) {
  if (!k) return '';
  if (/^(?:https?:\/\/|file:\/\/|blob:|data:image\/)/i.test(k)) return k;
  if (/^\.?\/assets\//i.test(k)) {
    try { return new URL(k, document.baseURI).href; } catch { return k; }
  }
  if (CMS_DATA?.images?.[k]) return CMS_DATA.images[k];
  const raw = IMAGES[k] || '';
  if (raw && /^\.?\/assets\//i.test(raw)) {
    try { return new URL(raw, document.baseURI).href; } catch { return raw; }
  }
  return raw;
}
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(window._t);
  window._t = setTimeout(() => el.style.display = 'none', 3600);
}
let _mathJaxQueue = Promise.resolve();
function typeset(el) {
  if (!window.MathJax || !MathJax.typesetPromise) return;
  _mathJaxQueue = _mathJaxQueue.then(() => {
    try {
      if (el && MathJax.typesetClear) MathJax.typesetClear([el]);
      return MathJax.typesetPromise(el ? [el] : undefined);
    } catch { return Promise.resolve(); }
  }).catch(() => {});
}
function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
}
function getRank(xp) {
  if (xp >= 2000) return '👑 Chiến thần Vật lí 10';
  if (xp >= 1000) return '⚡ Bậc thầy Newton';
  if (xp >= 450) return '📐 Kĩ sư Cơ – Năng lượng';
  if (xp >= 150) return '🧭 Nhà thám hiểm Động học';
  return '🚀 Khởi động Vật lí 10';
}
function addXP(pts, reason) {
  if (stu.integrity && stu.integrity.xpPausedUntil > Date.now()) {
    saveStu(false);
    return;
  }
  stu.xp = Number(stu.xp || 0) + Number(pts || 0);
  if (!stu.daily || stu.daily.date !== todayStr()) stu.daily = { date: todayStr(), count: 0, labHits: 0 };
  stu.daily.count = (stu.daily.count || 0) + 1;
  const st = recomputeStreakFromActiveDates(stu.activeDates);
  stu.streak = { count: st.count, lastDate: st.lastDate };
  stu.activeDates = st.activeDates;
  saveStu(true);
  if (reason) toast(`✨ +${pts} XP • ${reason}`);
}
function computeVerifyCode() {
  const bestEx = (stu.examHistory || []).length ? Math.max(...stu.examHistory.map(e => Number(e.score || 0))).toFixed(2) : '0.00';
  const raw = `${stu.name}|${stu.cls}|${stu.xp}|${Object.keys(stu.solvedIds || {}).length}|${bestEx}|NSQ2026`;
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) { h ^= raw.charCodeAt(i); h = Math.imul(h, 16777619); }
  return 'VL10-' + (h >>> 0).toString(36).toUpperCase().padStart(7, '0');
}
function updateDarkBtn() {
  const b = document.getElementById('darkToggleBtn');
  if (b) b.textContent = document.body.classList.contains('dark') ? '☀️' : '🌙';
}
function toggleDarkMode() {
  document.body.classList.toggle('dark');
  stu.dark = document.body.classList.contains('dark');
  updateDarkBtn();
  saveStu(false);
  if (typeof updateLab1 === 'function') updateLab1();
  if (typeof resetLab2 === 'function') resetLab2();
  if (typeof updateLab3 === 'function') updateLab3();
  if (typeof broadcastThemeToLabIframes === 'function') broadcastThemeToLabIframes();
}
function updateMistakeBadges() {
  const c = Object.keys(stu.mistakes || {}).length;
  const p = document.getElementById('pillMistakes'); if (p) p.textContent = c;
  const mb = document.getElementById('mistakeBtnCnt'); if (mb) mb.textContent = c;
}
function getPdfShowIntegrityPref() {
  try { const v = localStorage.getItem('vl10_pdf_show_integrity'); return v === null ? true : v === '1'; } catch { return true; }
}
function syncPdfShowIntegrityControls(show) {
  const flag = !!show;
  ['tPdfShowIntegrity', 'gbOptIntegrity', 'tePdfShowIntegrity'].forEach(id => {
    const el = document.getElementById(id); if (el) el.checked = flag;
  });
  const pill = document.getElementById('tPdfIntegrityPill');
  if (pill) pill.classList.toggle('is-on', flag);
}
function setPdfShowIntegrityPref(show) {
  const flag = !!show;
  try { localStorage.setItem('vl10_pdf_show_integrity', flag ? '1' : '0'); } catch {}
  syncPdfShowIntegrityControls(flag);
  if (document.getElementById('gradebookPdfModal')?.classList.contains('open') && typeof renderGradebookPreview === 'function') {
    renderGradebookPreview();
  }
  toast(flag ? '🛡️ Bản in PDF sẽ HIỂN THỊ chỉ số Trung thực (%).' : '📄 Bản in PDF sẽ ẨN chỉ số Trung thực.');
}
function chuanBiBanIn(mode) {
  if (mode === 'guide' && typeof toggleAllGuides === 'function') toggleAllGuides(true);
  const hideInt = (mode === 'teacher') && !getPdfShowIntegrityPref();
  document.body.classList.toggle('print-hide-integrity', hideInt);
  document.querySelectorAll('.print-textarea-mirror').forEach(e => e.remove());
  document.querySelectorAll('textarea').forEach(ta => {
    const mir = document.createElement('div');
    mir.className = 'print-textarea-mirror';
    mir.textContent = ta.value.trim() || '(Học sinh làm trên giấy nháp)';
    ta.insertAdjacentElement('afterend', mir);
  });
  const cleanupPrintCls = () => { document.body.classList.remove('print-hide-integrity'); };
  window.addEventListener('afterprint', cleanupPrintCls, { once: true });
  setTimeout(() => { window.print(); setTimeout(cleanupPrintCls, 1500); }, 180);
}

/* ==================== PHYSICS MATH NORMALIZER & QUESTION ELIGIBILITY ==================== */
const _SUB_TO_ASCII = {'₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9','ₓ':'x','ᵧ':'y','ₐ':'a','ₑ':'e','ₒ':'o'};
const _PUA_MAP = {
  '\uf044':'$\\Delta$','\uf061':'$\\alpha$','\uf062':'$\\beta$','\uf067':'$\\gamma$','\uf06d':'$\\mu$',
  '\uf070':'$\\pi$','\uf077':'$\\omega$','\uf066':'$\\varphi$','\uf0b1':'$\\pm$','\uf0b4':'$\\times$',
  '\uf0a3':'$\\le$','\uf0b3':'$\\ge$','\uf0b9':'$\\ne$','\uf0bb':'$\\approx$','\uf0ae':'$\\rightarrow$',
  '\uf0de':'$\\Rightarrow$','\uf0d7':'$\\times$','\uf0b0':'°'
};
function _fmtVecTok(tok) {
  const letter = tok[0];
  const rest = tok.slice(2);
  if (rest.startsWith('_')) {
    const sub = rest.slice(1);
    if (/^(ms|hl|qt|dh|đh|lk|can|cản|n|t)$/i.test(sub)) return `\\vec{${letter}}_{\\text{${sub}}}`;
    return `\\vec{${letter}}_{${sub}}`;
  } else if (rest) {
    const sub = rest.replace(/[₀₁₂₃₄₅₆₇₈₉ₓᵧₐₑₒ]/g, ch => _SUB_TO_ASCII[ch] || ch);
    return `\\vec{${letter}}_{${sub}}`;
  }
  return `\\vec{${letter}}`;
}
function normalizePhysicsMath(raw) {
  if (typeof raw !== 'string' || !raw) return raw || '';
  let s = raw;
  s = s.replace(/[\u200B\u200C\u200D\uFEFF\uFFFD]/g, '');
  s = s.replace(/[\uF000-\uF8FF]/g, ch => _PUA_MAP[ch] || '');
  s = s.replace(/<br\s*\/?>/gi, '\n');
  s = s.replace(/<\/?(p|div)[^>]*>/gi, '\n');
  s = s.replace(/<sup[^>]*>(.*?)<\/sup>/gi, '^$1');
  s = s.replace(/<sub[^>]*>(.*?)<\/sub>/gi, '_$1');
  s = s.replace(/<\/?(b|strong|i|em|u|span|font)[^>]*>/gi, '');
  s = s.replace(/\\\\(vec|overrightarrow|frac|dfrac|Delta|alpha|beta|gamma|mu|pi|omega|varphi|sqrt|cdot|times|le|ge|ne|approx|pm|text|mathrm|rightarrow|Rightarrow|sin|cos|tan|circ)/g, '\\$1');
  if (/[\u20d7\u20d6\u20e1]/.test(s)) {
    s = s.replace(/[\u20d6\u20e1]/g, '\u20d7');
    const vt = '[A-Za-z]\u20d7(?:_[A-Za-z0-9]+|[₀₁₂₃₄₅₆₇₈₉ₓᵧ]+)?';
    const eqRe = new RegExp(`(?<!\\$)(${vt}(?:\\s*[=+\\-−]\\s*[+\\-−]?${vt})+)(?!\\$)`, 'g');
    s = s.replace(eqRe, (_, expr) => '$' + expr.replace(/−/g, '-').replace(new RegExp(vt, 'g'), _fmtVecTok) + '$');
    s = s.replace(new RegExp(vt, 'g'), tok => '$' + _fmtVecTok(tok) + '$');
    s = s.replace(/\$\$([^$]+)\$\$/g, '$$$1$$');
  }
  if (s.indexOf('\\') !== -1) {
    const parts = s.split(/(\$[^$]+\$)/g);
    s = parts.map((seg, i) => {
      if (i % 2 === 1) return seg;
      return seg.replace(/\\(?:vec|overrightarrow)\{[A-Za-z0-9]+\}(?:_\{?[A-Za-z0-9]+\}?)?|\\(?:frac|dfrac)\{[^}]+\}\{[^}]+\}|\\(?:Delta|alpha|beta|mu|pi|omega|varphi|pm|le|ge|approx|times|cdot)\b/g, m => `$${m}$`);
    }).join('');
  }
  return s.replace(/\n{3,}/g, '\n\n').trim();
}
function hasUnbalancedDollar(str) {
  const s = String(str || '').replace(/\\\$/g, '');
  const singles = s.replace(/\$\$/g, '').match(/\$/g);
  return singles && (singles.length % 2 !== 0);
}
function normalizeCmsRecord(repo, item) {
  const c = { ...item };
  if (repo === 'questions') {
    if (c.text) c.text = normalizePhysicsMath(c.text);
    if (c.explain) c.explain = normalizePhysicsMath(c.explain);
    if (c.solution) c.solution = normalizePhysicsMath(c.solution);
    if (Array.isArray(c.options)) c.options = c.options.map(normalizePhysicsMath);
    if (Array.isArray(c.statements)) c.statements = c.statements.map(normalizePhysicsMath);
    if (Array.isArray(c.hints)) c.hints = c.hints.map(normalizePhysicsMath);
    if (Array.isArray(c.rubric)) c.rubric = c.rubric.map(r => ({ ...r, desc: normalizePhysicsMath(r.desc || '') }));
  } else if (repo === 'flashcards') {
    if (c.q) c.q = normalizePhysicsMath(c.q);
    if (c.a) c.a = normalizePhysicsMath(c.a);
    if (c.hint) c.hint = normalizePhysicsMath(c.hint);
    if (c.explain) c.explain = normalizePhysicsMath(c.explain);
  }
  return c;
}
function itemHasMathIssue(repo, item) {
  const fields = repo === 'questions'
    ? [item.text, item.explain, item.solution, ...(item.options||[]), ...(item.statements||[]), ...(item.hints||[])]
    : [item.q, item.a, item.hint, item.explain];
  for (const f of fields) {
    if (typeof f !== 'string' || !f) continue;
    if (hasUnbalancedDollar(f)) return true;
    if (normalizePhysicsMath(f) !== f) return true;
  }
  return false;
}
function questionNeedsImage(q) {
  if (!q) return false;
  if (q.imgKey && imgSrc(q.imgKey)) return false;
  const hay = `${q.text || ''} ${(q.statements || []).join(' ')} ${(q.options || []).join(' ')}`;
  return /(?:hình\s*(?:vẽ|bên|sau|dưới|trên|minh\s*họa|\d+)|như\s*hình|cho\s*hình|ở\s*hình|trong\s*hình|xem\s*hình|quan\s*sát\s*(?:hình|đồ\s*thị|sơ\s*đồ)|đồ\s*thị\s*(?:bên|sau|dưới|trên|hình|như\s*hình)|sơ\s*đồ\s*(?:bên|sau|dưới|hình))/i.test(hay);
}
function getExamEligibleQuestions(pool = QUESTIONS) {
  return (pool || []).filter(q => !questionNeedsImage(q));
}
function safeMathSnippet(str, maxLen = 125) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  let cut = s.slice(0, maxLen);
  if ((cut.match(/\$/g) || []).length % 2 === 1) {
    const nextClose = s.indexOf('$', maxLen);
    if (nextClose !== -1 && nextClose - maxLen <= 45) cut = s.slice(0, nextClose + 1);
    else {
      const lastOpen = cut.lastIndexOf('$');
      if (lastOpen > 20) cut = cut.slice(0, lastOpen).trim();
    }
  }
  return cut + (cut.length < s.length ? '...' : '');
}

/* ==================== INDEXEDDB & ACCESSIBLE DIALOGS ==================== */
const VL10_IDB = (() => {
  const DB_NAME = 'vl10_master_pro_idb_v1';
  const STORE = 'kv';
  let _dbPromise = null;
  function _open() {
    if (_dbPromise) return _dbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    _dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch { resolve(null); }
    });
    return _dbPromise;
  }
  return {
    async get(key) {
      const db = await _open(); if (!db) return null;
      return new Promise((resolve) => {
        try {
          const r = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
          r.onsuccess = () => resolve(r.result ?? null);
          r.onerror = () => resolve(null);
        } catch { resolve(null); }
      });
    },
    async set(key, val) {
      const db = await _open(); if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).put(val, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch { resolve(false); }
      });
    },
    async del(key) {
      const db = await _open(); if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch { resolve(false); }
      });
    }
  };
})();

let _uiDialogResolver = null;
let _uiDialogMode = 'confirm';
function uiConfirm(message, opts = {}) {
  const modal = document.getElementById('uiDialogModal');
  if (!modal) return Promise.resolve(window.confirm(message));
  if (_uiDialogResolver) resolveUiDialog(false);
  _uiDialogMode = 'confirm';
  document.getElementById('uiDialogTitle').textContent = opts.title || '🛡️ Xác nhận thao tác';
  document.getElementById('uiDialogMsg').textContent = String(message || '');
  document.getElementById('uiDialogInputWrap').style.display = 'none';
  const okBtn = document.getElementById('uiDialogOkBtn');
  const caBtn = document.getElementById('uiDialogCancelBtn');
  okBtn.textContent = opts.okText || 'Đồng ý';
  okBtn.className = 'btn ' + (opts.danger ? 'btn-danger' : 'btn-primary');
  caBtn.textContent = opts.cancelText || 'Hủy';
  modal.classList.add('open');
  setTimeout(() => okBtn.focus(), 40);
  return new Promise((resolve) => { _uiDialogResolver = resolve; });
}
function uiPrompt(message, defaultVal = '', opts = {}) {
  const modal = document.getElementById('uiDialogModal');
  if (!modal) return Promise.resolve(window.prompt(message, defaultVal));
  if (_uiDialogResolver) resolveUiDialog(false);
  _uiDialogMode = 'prompt';
  document.getElementById('uiDialogTitle').textContent = opts.title || '✏️ Nhập thông tin';
  document.getElementById('uiDialogMsg').textContent = String(message || '');
  document.getElementById('uiDialogInputWrap').style.display = 'block';
  const inp = document.getElementById('uiDialogInput');
  inp.value = String(defaultVal || '');
  inp.placeholder = opts.placeholder || 'Nhập nội dung...';
  const okBtn = document.getElementById('uiDialogOkBtn');
  const caBtn = document.getElementById('uiDialogCancelBtn');
  okBtn.textContent = opts.okText || 'Xác nhận';
  okBtn.className = 'btn btn-primary';
  caBtn.textContent = opts.cancelText || 'Hủy';
  modal.classList.add('open');
  setTimeout(() => { inp.focus(); inp.select(); }, 40);
  return new Promise((resolve) => { _uiDialogResolver = resolve; });
}
function resolveUiDialog(accepted) {
  const modal = document.getElementById('uiDialogModal');
  if (modal) modal.classList.remove('open');
  const res = _uiDialogResolver;
  _uiDialogResolver = null;
  if (!res) return;
  if (_uiDialogMode === 'prompt') {
    const val = document.getElementById('uiDialogInput')?.value ?? '';
    res(accepted ? val : null);
  } else {
    res(!!accepted);
  }
}

/* ==================== INTEGRITY GUARD v5 (REVIEW & RETRY AWARE) ==================== */
const INTEGRITY_META = {
  ESSAY_PHASE_STARTED:  { label: 'Đã chốt Phần I–III, chuyển sang Tự luận (0% trừ)', sev: 'info', deduct: 0, cap: 0, scope: 'exam' },
  ESSAY_IDLE_LOCK:      { label: 'Tự khóa màn hình khi viết Tự luận (0% trừ)', sev: 'info', deduct: 0, cap: 0, scope: 'exam' },
  CAMERA_PICK:          { label: 'Mở Camera / Chọn ảnh bài Tự luận (0% trừ)', sev: 'info', deduct: 0, cap: 0, scope: 'exam' },
  BRIEF_INTERRUPT:      { label: 'Gián đoạn ngắn / Cuộc gọi – Thông báo (0% trừ)', sev: 'info', deduct: 0, cap: 0, scope: 'exam' },
  NET_DROP:             { label: 'Mất kết nối mạng tạm thời (0% trừ)', sev: 'info', deduct: 0, cap: 0, scope: 'exam' },
  TEACHER_EXCUSED:      { label: 'GV đã xác nhận hợp lệ / Minh oan (0% trừ)', sev: 'info', deduct: 0, cap: 0, scope: 'exam' },
  SCREEN_AUTO_LOCK:     { label: 'Màn hình tự khóa / Chờ nháp (0% trừ)', sev: 'info', deduct: 0, cap: 0, scope: 'exam' },
  LEGACY_ZOOM_ARTIFACT: { label: 'Đã lọc báo lặp Zoom/DPI bản cũ (0% trừ)', sev: 'info', deduct: 0, cap: 0, scope: 'exam' },
  TAB_SWITCH:           { label: 'Rời tab / Ứng dụng khác', sev: 'med',  deduct: 5,  cap: 20, scope: 'exam' },
  TAB_SWITCH_LONG:      { label: 'Rời màn hình lâu (≥10s)', sev: 'high', deduct: 12, cap: 36, scope: 'exam' },
  FOCUS_BLUR:           { label: 'Mất tiêu điểm / Cửa sổ nổi', sev: 'med', deduct: 4, cap: 12, scope: 'exam' },
  SPLIT_SCREEN:         { label: 'Thu nhỏ / Chia đôi màn hình', sev: 'med', deduct: 10, cap: 10, scope: 'exam' },
  COPY_ATTEMPT:         { label: 'Sao chép đề / Chuột phải', sev: 'med', deduct: 8,  cap: 16, scope: 'exam' },
  PASTE_ATTEMPT:        { label: 'Dán văn bản (Ctrl+V) vào bài thi', sev: 'med', deduct: 8, cap: 16, scope: 'exam' },
  DEVTOOLS_SHORTCUT:    { label: 'Bấm phím tắt DevTools/Xem nguồn', sev: 'high', deduct: 15, cap: 30, scope: 'exam' },
  DEVTOOLS_OPEN:        { label: 'Nghi vấn mở DevTools gắn dock (F12)', sev: 'high', deduct: 20, cap: 25, scope: 'exam' },
  FAST_HIGH_EXAM:       { label: 'Nộp đề 45p <4 phút đạt ≥7,5đ', sev: 'high', deduct: 25, cap: 25, scope: 'exam' },
  MULTI_DEVICE_SYNC:    { label: 'Thi đồng thời từ nhiều thiết bị', sev: 'high', deduct: 30, cap: 30, scope: 'exam' },
  SERVER_TIME_EXCEEDED: { label: 'Nộp bài quá giờ theo máy chủ', sev: 'high', deduct: 20, cap: 20, scope: 'exam' },
  SERVER_CLOCK_TAMPER:  { label: 'Lệch giờ thiết bị vs máy chủ', sev: 'high', deduct: 30, cap: 30, scope: 'exam' },
  TAMPER_STORAGE:       { label: 'Can thiệp chỉnh sửa localStorage', sev: 'high', deduct: 40, cap: 40, scope: 'security' },
  SUPERHUMAN_SPEED:     { label: 'Luyện tập đúng siêu tốc liên tiếp', sev: 'med', deduct: 15, cap: 15, scope: 'practice' },
  BULK_FARM_SPIKE:      { label: 'Quét kho luyện tập bất thường', sev: 'med', deduct: 20, cap: 20, scope: 'practice' }
};

function isOfficialExamLive() {
  return !!(activeExam && !activeExam.submitted && !activeExam.reviewMode && !activeExam.practiceRetry);
}
function computeStuSeal(obj) {
  const bestEx = (obj.examHistory || []).length ? Math.max(...obj.examHistory.map(e => Number(e.score || 0))).toFixed(2) : '0.00';
  const payload = `SEAL_V3|${obj.name||''}|${obj.cls||''}|${Number(obj.xp||0)}|${Object.keys(obj.solvedIds||{}).length}|${Number(obj.speedBest||0)}|${(obj.examHistory||[]).length}|${bestEx}`;
  return sha256Hex(payload).slice(0, 20);
}
function normalizeIntegrityEvents(events) {
  const arr = (events || []).filter(Boolean).slice().sort((a, b) => (a.ts || 0) - (b.ts || 0));
  const out = [];
  let legacyCollapsed = 0;
  let i = 0;
  while (i < arr.length) {
    const ev = arr[i];
    if (ev.code === 'DEVTOOLS_OPEN') {
      const mDim = String(ev.detail || '').match(/(\d+x\d+px)/i);
      const dimKey = mDim ? mDim[1] : '';
      if (dimKey) {
        let j = i + 1, runIndices = [i], lastTs = ev.ts || 0;
        while (j < arr.length) {
          const cur = arr[j];
          if (cur.code === 'DEVTOOLS_OPEN') {
            const cDim = (String(cur.detail || '').match(/(\d+x\d+px)/i) || [])[1] || '';
            const gap = Math.abs((cur.ts || 0) - lastTs);
            if (cDim === dimKey && (gap <= 120000 || !lastTs)) { runIndices.push(j); lastTs = cur.ts || lastTs; }
          }
          if ((cur.ts || 0) - lastTs > 180000 && lastTs > 0) break;
          j++;
        }
        if (runIndices.length >= 3) {
          const skipSet = new Set(runIndices);
          legacyCollapsed += runIndices.length;
          out.push({
            code: 'LEGACY_ZOOM_ARTIFACT',
            detail: `Gom ${runIndices.length} lần báo lặp khung cố định (${dimKey}) từ bản v3 (0% trừ điểm)`,
            ts: ev.ts || 0, time: ev.time || '', device: ev.device || ''
          });
          for (let k = i + 1; k < j; k++) if (!skipSet.has(k)) out.push(arr[k]);
          i = j; continue;
        }
      }
    }
    out.push(ev); i++;
  }
  return { events: out, legacyCollapsed };
}
function computeIntegrityScoreFromEvents(events, opts = {}) {
  const { examOnly = false } = opts || {};
  const { events: clean } = normalizeIntegrityEvents(events);
  let score = 100;
  const usedCap = {};
  clean.forEach(ev => {
    const meta = INTEGRITY_META[ev.code];
    if (!meta || !meta.deduct) return;
    if (examOnly && meta.scope === 'practice') return;
    const cap = Number.isFinite(meta.cap) ? meta.cap : 100;
    const prev = usedCap[ev.code] || 0;
    const take = Math.min(meta.deduct, Math.max(0, cap - prev));
    if (take > 0) { score -= take; usedCap[ev.code] = prev + take; }
  });
  return Math.max(0, Math.min(100, Math.round(score)));
}
let _examCloudLogCount = 0;
function recordIntegrityEvent(code, detail = '', pushToCloud = false) {
  if (!stu.integrity) stu.integrity = { events: [], tamperCount: 0, fastRightStreak: 0, solveTimestamps: [], xpPausedUntil: 0 };
  const ev = { code, detail: String(detail || ''), ts: Date.now(), time: new Date().toLocaleTimeString('vi-VN'), device: getDeviceSessionId() };
  const meta = INTEGRITY_META[code];
  const isExamScoped = !meta || meta.scope === 'exam';
  if (isOfficialExamLive() && isExamScoped) {
    if (!activeExam.integrityEvents) activeExam.integrityEvents = [];
    activeExam.integrityEvents.push(ev);
    if (typeof updateIntegrityChip === 'function') updateIntegrityChip();
    if (typeof saveExamAutosave === 'function') saveExamAutosave();
  }
  if (!isExamScoped || (meta && meta.sev === 'high')) {
    stu.integrity.events = (stu.integrity.events || []).concat(ev).slice(-40);
  }
  const canPushCloud = pushToCloud && (!isOfficialExamLive() || _examCloudLogCount < 8);
  if (canPushCloud && stu.name && stu.name.trim().length >= 2 && stu.cls) {
    if (isOfficialExamLive()) _examCloudLogCount++;
    const cKey = slugKey(stu.cls).toUpperCase();
    const logId = 'IL_' + Date.now().toString(36).toUpperCase() + '_' + Math.random().toString(36).slice(2,5).toUpperCase();
    const curEvents = isOfficialExamLive() ? (activeExam.integrityEvents || []) : (stu.integrity.events || []);
    enqueueOrSend(`integrity_logs/${cKey}/${logId}`, 'PUT', {
      studentName: stu.name.trim(),
      studentClass: normClassKey(stu.cls),
      examTitle: isOfficialExamLive() ? (activeExam.title || '') : '',
      code, detail: ev.detail, device: ev.device,
      at: new Date().toISOString(),
      integrityScore: computeIntegrityScoreFromEvents(curEvents, { examOnly: isOfficialExamLive() })
    }, true);
  }
}

let _examHiddenAt = 0, _examHiddenIdleSec = 0, _examHiddenWasCamera = false, _examOfflineDuringHide = false;
let _examBlurAt = 0, _lastVisibilityTs = 0, _examInitWidth = 0, _examBaseDPR = 1;
let _examBaseOuterW = 0, _examBaseOuterH = 0, _examBaseDW = 0, _examBaseDH = 0;
let _devtoolsCurrentlyOpen = false, _lastDevtoolsLog = 0, _lastUserInputAt = Date.now();
let _cameraGraceUses = {}, _cameraPickerActive = false, _examWakeLock = null;

async function requestExamWakeLock() {
  const chip = document.getElementById('examWakeChip');
  if (!('wakeLock' in navigator) || !activeExam || activeExam.submitted || activeExam.reviewMode) {
    if (chip) chip.style.display = 'none';
    return;
  }
  try {
    if (_examWakeLock && !_examWakeLock.released) { if (chip) chip.style.display = 'inline-block'; return; }
    _examWakeLock = await navigator.wakeLock.request('screen');
    if (chip) chip.style.display = 'inline-block';
    _examWakeLock.addEventListener('release', () => { if (chip && (!activeExam || activeExam.submitted)) chip.style.display = 'none'; });
  } catch { if (chip) chip.style.display = 'none'; }
}
async function releaseExamWakeLock() {
  const chip = document.getElementById('examWakeChip');
  if (chip) chip.style.display = 'none';
  try { if (_examWakeLock && !_examWakeLock.released) await _examWakeLock.release(); } catch {}
  _examWakeLock = null;
}
function _markUserActivity() { _lastUserInputAt = Date.now(); }
['pointerdown', 'keydown', 'touchstart'].forEach(evt => document.addEventListener(evt, _markUserActivity, { passive: true }));
window.addEventListener('scroll', () => { if (Date.now() - _lastUserInputAt > 1500) _lastUserInputAt = Date.now(); }, { passive: true });

function markCameraCaptureIntent(essayIdx = 0) {
  const key = String(essayIdx ?? 0);
  const used = _cameraGraceUses[key] || 0;
  if (used >= 6) { toast('🛡️ Em đã mở hộp thoại ảnh quá nhiều lần ở bài này; hãy chọn ảnh nhanh nhé!'); return; }
  _cameraGraceUses[key] = used + 1;
  _cameraPickerActive = true;
  _cameraGraceUntil = Date.now() + 90000;
}

document.addEventListener('visibilitychange', () => {
  if (!isOfficialExamLive()) return;
  _lastVisibilityTs = Date.now();
  _examBlurAt = 0;
  if (document.hidden) {
    _examHiddenAt = Date.now();
    _examHiddenIdleSec = Math.round((Date.now() - _lastUserInputAt) / 1000);
    _examHiddenWasCamera = (Date.now() <= _cameraGraceUntil);
    _examOfflineDuringHide = !navigator.onLine;
    if (typeof saveExamAutosave === 'function') saveExamAutosave();
    return;
  }
  requestExamWakeLock();
  if (typeof computeRemainingExamSecs === 'function') {
    activeExam.secsLeft = computeRemainingExamSecs(activeExam);
    if (typeof updateExamTimerUI === 'function') updateExamTimerUI();
    if (activeExam.secsLeft <= 0) {
      if (activeExam.timerInt) clearInterval(activeExam.timerInt);
      if (typeof submitActiveExam === 'function') submitActiveExam(true);
      return;
    }
  }
  if (_examHiddenAt > 0) {
    const awaySec = Math.max(1, Math.round((Date.now() - _examHiddenAt) / 1000));
    const idleBeforeHide = _examHiddenIdleSec;
    const wasCamera = _examHiddenWasCamera || (Date.now() <= _cameraGraceUntil);
    const wasOffline = _examOfflineDuringHide || !navigator.onLine;
    const inEssayPhase = !!activeExam.essayPhaseLocked;
    _examHiddenAt = 0; _examHiddenWasCamera = false; _examOfflineDuringHide = false; _lastUserInputAt = Date.now();
    if (wasCamera) { recordIntegrityEvent('CAMERA_PICK', `Mở Camera / Chọn ảnh Tự luận (${awaySec}s — miễn trừ 0%)`, false); return; }
    if (wasOffline) { recordIntegrityEvent('NET_DROP', `Mất kết nối mạng tạm thời ${awaySec}s (0% trừ)`, false); return; }
    const idleThreshold = inEssayPhase ? 15 : 25;
    if (idleBeforeHide >= idleThreshold) {
      recordIntegrityEvent(inEssayPhase ? 'ESSAY_IDLE_LOCK' : 'SCREEN_AUTO_LOCK', `Màn hình tự khóa sau ${idleBeforeHide}s không chạm (vắng ${awaySec}s — 0% trừ)`, false);
      return;
    }
    if (inEssayPhase) {
      activeExam.briefInterruptsP2 = (activeExam.briefInterruptsP2 || 0);
      if (awaySec < 60 && activeExam.briefInterruptsP2 < 3) {
        activeExam.briefInterruptsP2++;
        recordIntegrityEvent('BRIEF_INTERRUPT', `Gián đoạn ngắn ${awaySec}s ở Pha 2 Tự luận (ân hạn ${activeExam.briefInterruptsP2}/3)`, false);
        return;
      }
    } else {
      activeExam.briefInterruptsP1 = (activeExam.briefInterruptsP1 || 0);
      if (awaySec < 25 && activeExam.briefInterruptsP1 < 1) {
        activeExam.briefInterruptsP1++;
        recordIntegrityEvent('BRIEF_INTERRUPT', `Gián đoạn ngắn đầu tiên ${awaySec}s ở Pha 1 (0% trừ)`, false);
        return;
      }
    }
    activeExam.tabSwitches = (activeExam.tabSwitches || 0) + 1;
    activeExam.awaySeconds = (activeExam.awaySeconds || 0) + awaySec;
    if (typeof updateIntegrityChip === 'function') updateIntegrityChip();
    const longThr = inEssayPhase ? 60 : 10;
    const code = awaySec >= longThr ? 'TAB_SWITCH_LONG' : 'TAB_SWITCH';
    recordIntegrityEvent(code, `Rời màn hình ${awaySec}s (${inEssayPhase ? 'Pha 2' : 'Pha 1'}) khi làm ${activeExam.title}`, awaySec >= (inEssayPhase ? 60 : 15));
    if (activeExam.tabSwitches <= 3) toast(`🛡️ Nhắc nhẹ: Ghi nhận em rời màn hình ${awaySec}s (lần ${activeExam.tabSwitches}).`);
  }
});
window.addEventListener('blur', () => {
  if (!isOfficialExamLive() || document.hidden || Date.now() <= _cameraGraceUntil) return;
  if (Date.now() - _lastVisibilityTs < 1000) return;
  _examBlurAt = Date.now();
});
window.addEventListener('focus', () => {
  if (_cameraPickerActive) { _cameraPickerActive = false; _cameraGraceUntil = Math.min(_cameraGraceUntil, Date.now() + 3000); }
  if (!isOfficialExamLive() || !_examBlurAt) return;
  if (Date.now() <= _cameraGraceUntil || Date.now() - _lastVisibilityTs < 1000) { _examBlurAt = 0; return; }
  const dur = Math.round((Date.now() - _examBlurAt) / 1000);
  _examBlurAt = 0;
  if (!navigator.onLine) { recordIntegrityEvent('NET_DROP', `Mất tiêu điểm ${dur}s khi mất mạng`, false); return; }
  if (activeExam.essayPhaseLocked) {
    if (dur >= 60) { activeExam.awaySeconds = (activeExam.awaySeconds || 0) + dur; recordIntegrityEvent('FOCUS_BLUR', `Mất tiêu điểm ${dur}s ở Pha 2`, true); }
    return;
  }
  if (dur >= 6) { activeExam.awaySeconds = (activeExam.awaySeconds || 0) + dur; recordIntegrityEvent('FOCUS_BLUR', `Mất tiêu điểm cửa sổ ${dur}s`, dur >= 20); }
});
window.addEventListener('resize', () => {
  if (!isOfficialExamLive() || !_examInitWidth) return;
  const isTouchMobile = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.screen.width < 900;
  if (isTouchMobile) return;
  if (_examInitWidth >= 900 && window.innerWidth < _examInitWidth * 0.65) {
    _examInitWidth = window.innerWidth;
    recordIntegrityEvent('SPLIT_SCREEN', `Thu hẹp cửa sổ xuống ${window.innerWidth}px`, false);
  }
});
document.addEventListener('contextmenu', (e) => {
  if (isOfficialExamLive()) {
    const isTouch = e.pointerType === 'touch' || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    e.preventDefault();
    if (!isTouch) { recordIntegrityEvent('COPY_ATTEMPT', 'Mở menu chuột phải trong phòng thi', false); toast('🛡️ Chế độ Phòng thi: tạm khóa chuột phải!'); }
  }
});
document.addEventListener('copy', (e) => {
  if (isOfficialExamLive()) {
    const tag = (document.activeElement?.tagName || '').toUpperCase();
    if (tag !== 'TEXTAREA' && tag !== 'INPUT') {
      e.preventDefault();
      recordIntegrityEvent('COPY_ATTEMPT', 'Thao tác sao chép (Ctrl+C) đề thi', true);
      toast('🛡️ Chế độ Phòng thi: không sao chép nội dung câu hỏi!');
    }
  }
});
document.addEventListener('paste', (e) => {
  if (isOfficialExamLive()) {
    const txt = (e.clipboardData || window.clipboardData)?.getData('text') || '';
    if (txt.trim().length >= 35) {
      recordIntegrityEvent('PASTE_ATTEMPT', `Dán đoạn văn bản dài ${txt.trim().length} kí tự`, false);
      toast('🛡️ Nhắc nhẹ: Đã ghi nhận thao tác dán văn bản!');
    }
  }
});
setInterval(() => {
  if (!isOfficialExamLive()) return;
  const isDesktop = window.screen && window.screen.width >= 960 && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (!isDesktop) return;
  const curDPR = window.devicePixelRatio || 1;
  if (Math.abs(curDPR - _examBaseDPR) > 0.02) {
    _examBaseDPR = curDPR; _examBaseOuterW = window.outerWidth || window.innerWidth; _examBaseOuterH = window.outerHeight || window.innerHeight;
    _examBaseDW = Math.max(0, _examBaseOuterW - window.innerWidth); _examBaseDH = Math.max(0, _examBaseOuterH - window.innerHeight);
    _devtoolsCurrentlyOpen = false; return;
  }
  const curOuterW = window.outerWidth || window.innerWidth, curOuterH = window.outerHeight || window.innerHeight;
  const curDW = Math.max(0, curOuterW - window.innerWidth), curDH = Math.max(0, curOuterH - window.innerHeight);
  const deltaDW = curDW - _examBaseDW, deltaDH = curDH - _examBaseDH;
  const sameOuterW = Math.abs(curOuterW - _examBaseOuterW) <= 45, sameOuterH = Math.abs(curOuterH - _examBaseOuterH) <= 45;
  const dockedNow = (deltaDW > 220 && sameOuterW) || (deltaDH > 220 && sameOuterH);
  if (dockedNow) {
    if (!_devtoolsCurrentlyOpen && Date.now() - _lastDevtoolsLog > 15000) {
      _devtoolsCurrentlyOpen = true; _lastDevtoolsLog = Date.now();
      recordIntegrityEvent('DEVTOOLS_OPEN', `Nghi vấn mở DevTools gắn dock (+${Math.round(deltaDW)}x+${Math.round(deltaDH)}px)`, true);
      toast('🛡️ Cảnh báo: Phát hiện bảng công cụ nhà phát triển đang mở!');
    }
  } else if (deltaDW < 120 && deltaDH < 120) {
    _devtoolsCurrentlyOpen = false;
    if (!sameOuterW || !sameOuterH) { _examBaseOuterW = curOuterW; _examBaseOuterH = curOuterH; _examBaseDW = curDW; _examBaseDH = curDH; }
  }
}, 3500);

function checkPracticeIntegrity(q, ok) {
  if (!stu.integrity) stu.integrity = { events: [], tamperCount: 0, fastRightStreak: 0, solveTimestamps: [], xpPausedUntil: 0 };
  const now = Date.now();
  const minSec = q.type === 'tf' ? 10 : (q.type === 'sa' ? 5 : (q.level === 'NB' ? 2.5 : 5));
  const shown = prShownAt[q.id] || (now - 10000);
  const elapsed = (now - shown) / 1000;
  if (ok) {
    if (elapsed < minSec) {
      stu.integrity.fastRightStreak = (stu.integrity.fastRightStreak || 0) + 1;
      if (stu.integrity.fastRightStreak >= 5) {
        stu.integrity.xpPausedUntil = now + 30000;
        recordIntegrityEvent('SUPERHUMAN_SPEED', `Đúng ${stu.integrity.fastRightStreak} câu siêu tốc (${elapsed.toFixed(1)}s tại ${q.id})`, true);
        toast('🛡️ Em làm quá nhanh! Tạm ngưng cộng XP 30s — hãy đọc kĩ lời giải nhé.');
        stu.integrity.fastRightStreak = 0;
      }
    } else stu.integrity.fastRightStreak = 0;
    const tsArr = (stu.integrity.solveTimestamps || []).filter(t => now - t <= 600000);
    tsArr.push(now); stu.integrity.solveTimestamps = tsArr;
    const last60s = tsArr.filter(t => now - t <= 60000).length;
    if (last60s > 18 || tsArr.length > 80) {
      stu.integrity.xpPausedUntil = now + 60000;
      recordIntegrityEvent('BULK_FARM_SPIKE', `Quét nhanh bất thường: ${last60s} câu/60s`, true);
      toast('⚠️ Tốc độ quét kho bất thường! Tạm dừng cộng XP 60s.');
    }
  } else stu.integrity.fastRightStreak = 0;
}

/* ==================== LOAD / SAVE STUDENT PROFILE ==================== */
function loadStu() {
  try {
    const raw = localStorage.getItem(STORE_KEY) || localStorage.getItem('vl10_student_master_2026_v1');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed._seal) {
        const expected = computeStuSeal(parsed);
        if (parsed._seal !== expected) {
          parsed.integrity = parsed.integrity || { events: [], tamperCount: 0, fastRightStreak: 0, solveTimestamps: [], xpPausedUntil: 0 };
          parsed.integrity.tamperCount = (parsed.integrity.tamperCount || 0) + 1;
          parsed.integrity.events = (parsed.integrity.events || []).concat({
            code: 'TAMPER_STORAGE', detail: `Chữ ký lưu trữ không khớp (XP=${parsed.xp})`,
            ts: Date.now(), time: new Date().toLocaleTimeString('vi-VN'), device: getDeviceSessionId()
          }).slice(-60);
          parsed.xp = Math.min(parsed.xp || 0, Object.keys(parsed.solvedIds || {}).length * 15 + (parsed.examHistory || []).length * 60 + 100);
          setTimeout(() => { recordIntegrityEvent('TAMPER_STORAGE', 'Phát hiện localStorage bị chỉnh sửa', true); }, 1200);
        }
      }
      stu = { ...stu, ...parsed };
    }
  } catch {}
  if (!stu.integrity) stu.integrity = { events: [], tamperCount: 0, fastRightStreak: 0, solveTimestamps: [], xpPausedUntil: 0 };
  if (!stu.mistakeTs) stu.mistakeTs = {};
  if (!stu.labExplored) stu.labExplored = {};
  if (!stu.guideReadIds) stu.guideReadIds = {};
  if (!Array.isArray(stu.activeDates)) stu.activeDates = [];
  if (stu.streak?.lastDate && !stu.activeDates.includes(stu.streak.lastDate)) stu.activeDates.push(stu.streak.lastDate);
  const st = recomputeStreakFromActiveDates(stu.activeDates);
  stu.streak = { count: Math.max(st.count, Number(stu.streak?.lastDate === todayStr() ? stu.streak.count : 1)), lastDate: st.lastDate };
  stu.activeDates = st.activeDates;
  const td = todayStr();
  if (!stu.daily || stu.daily.date !== td) stu.daily = { date: td, count: 0, labHits: 0 };
  if (stu.dark) document.body.classList.add('dark');
  updateDarkBtn();
  saveStu(false);
}
function saveStu(triggerSync = false) {
  try {
    stu._seal = computeStuSeal(stu);
    localStorage.setItem(STORE_KEY, JSON.stringify(stu));
  } catch {}
  updateMistakeBadges();
  updateOutboxBadge();
  if (triggerSync && stu.name && stu.cls) {
    syncStudentProfileToCloud(false);
    scheduleStudentStateSync(false);
  }
}

/* ==================== CMS HYBRID OVERLAY & O(1) INDEX ENGINE ==================== */
function applyParsedCmsObj(parsed) {
  if (!parsed || typeof parsed !== 'object') return false;
  CMS_DATA = {
    meta: parsed.meta || { version: 0 },
    lessons: parsed.lessons || {},
    questions: parsed.questions || {},
    flashcards: parsed.flashcards || {},
    guides: parsed.guides || {},
    labs: parsed.labs || {},
    images: parsed.images || {}
  };
  return true;
}
function loadLocalCmsCache() {
  try { const raw = localStorage.getItem(CMS_CACHE_KEY); if (raw) applyParsedCmsObj(JSON.parse(raw)); } catch {}
}
async function hydrateCmsCacheFromIDB() {
  try {
    const idbData = await VL10_IDB.get('cms_data_v3');
    if (idbData && typeof idbData === 'object') {
      const idbVer = Number(idbData.meta?.version || 0), curVer = Number(CMS_DATA?.meta?.version || 0);
      const idbImgCnt = Object.keys(idbData.images || {}).length, curImgCnt = Object.keys(CMS_DATA?.images || {}).length;
      if (idbVer > curVer || (idbVer === curVer && idbImgCnt > curImgCnt)) {
        applyParsedCmsObj(idbData);
        rebuildActiveData();
        if (typeof renderHome === 'function') renderHome();
      }
    }
  } catch {}
}
function saveLocalCmsCache() {
  VL10_IDB.set('cms_data_v3', CMS_DATA);
  try {
    const raw = JSON.stringify(CMS_DATA);
    if (raw.length <= 1800000) localStorage.setItem(CMS_CACHE_KEY, raw);
    else localStorage.setItem(CMS_CACHE_KEY, JSON.stringify({ ...CMS_DATA, images: {} }));
  } catch {
    try { localStorage.setItem(CMS_CACHE_KEY, JSON.stringify({ ...CMS_DATA, images: {} })); } catch {}
  }
}

function rebuildActiveData() {
  // 1. Lessons (HK1 + HK2 + CDLC)
  const defLessonIds = new Set(DEFAULT_LESSONS.map(l => l.id));
  const lMap = new Map();
  CMS_META_MAP.lessons = {};
  DEFAULT_LESSONS.forEach((l, idx) => {
    const ov = CMS_DATA.lessons?.[l.id];
    if (ov && ov.deleted) CMS_META_MAP.lessons[l.id] = 'trash';
    else if (ov) {
      lMap.set(l.id, { ...cloneObj(l), ...cloneObj(ov), id: l.id, semester: ov.semester || l.semester || 'HK1', _order: ov._order ?? l._order ?? idx });
      CMS_META_MAP.lessons[l.id] = 'edited';
    } else {
      lMap.set(l.id, { ...cloneObj(l), semester: l.semester || 'HK1', _order: l._order ?? idx });
      CMS_META_MAP.lessons[l.id] = 'orig';
    }
  });
  Object.entries(CMS_DATA.lessons || {}).forEach(([id, ov]) => {
    if (!ov || defLessonIds.has(id)) return;
    if (ov.deleted) { CMS_META_MAP.lessons[id] = 'trash'; return; }
    lMap.set(id, { ...cloneObj(ov), id, semester: ov.semester || 'HK2', visible: ov.visible !== false, _order: ov._order ?? 99 });
    CMS_META_MAP.lessons[id] = 'custom';
  });
  LESSONS = [...lMap.values()].sort((a, b) => (a._order ?? 99) - (b._order ?? 99));
  LESSON_MAP = new Map(LESSONS.map(l => [l.id, l]));

  // 2. Questions + O(1) Maps
  const defQIds = new Set(_RAW_DEFAULT_QUESTIONS.map(q => q.id));
  const mergedQ = [];
  CMS_META_MAP.questions = {};
  _RAW_DEFAULT_QUESTIONS.forEach(q => {
    const ov = CMS_DATA.questions?.[q.id];
    if (ov && ov.deleted) CMS_META_MAP.questions[q.id] = 'trash';
    else if (ov) { mergedQ.push({ ...cloneObj(q), ...cloneObj(ov), id: q.id }); CMS_META_MAP.questions[q.id] = 'edited'; }
    else { mergedQ.push(cloneObj(q)); CMS_META_MAP.questions[q.id] = 'orig'; }
  });
  Object.entries(CMS_DATA.questions || {}).forEach(([id, ov]) => {
    if (!ov || defQIds.has(id)) return;
    if (ov.deleted) { CMS_META_MAP.questions[id] = 'trash'; return; }
    mergedQ.push({ ...cloneObj(ov), id });
    CMS_META_MAP.questions[id] = 'custom';
  });
  AnswerVault.sealList(mergedQ);
  QUESTIONS = mergedQ;
  QUESTION_MAP = new Map();
  QUESTIONS_BY_LESSON = new Map();
  QUESTIONS.forEach(q => {
    QUESTION_MAP.set(q.id, q);
    if (!QUESTIONS_BY_LESSON.has(q.lessonId)) QUESTIONS_BY_LESSON.set(q.lessonId, []);
    QUESTIONS_BY_LESSON.get(q.lessonId).push(q);
  });

  // 3. Flashcards
  const defFcIds = new Set(DEFAULT_CORE_FLASHCARDS.map(c => c.id));
  const mergedFC = [];
  CMS_META_MAP.flashcards = {};
  DEFAULT_CORE_FLASHCARDS.forEach(c => {
    const ov = CMS_DATA.flashcards?.[c.id];
    if (ov && ov.deleted) CMS_META_MAP.flashcards[c.id] = 'trash';
    else if (ov) { mergedFC.push({ ...cloneObj(c), ...cloneObj(ov), id: c.id }); CMS_META_MAP.flashcards[c.id] = 'edited'; }
    else { mergedFC.push(cloneObj(c)); CMS_META_MAP.flashcards[c.id] = 'orig'; }
  });
  Object.entries(CMS_DATA.flashcards || {}).forEach(([id, ov]) => {
    if (!ov || defFcIds.has(id)) return;
    if (ov.deleted) { CMS_META_MAP.flashcards[id] = 'trash'; return; }
    mergedFC.push({ ...cloneObj(ov), id });
    CMS_META_MAP.flashcards[id] = 'custom';
  });
  CORE_FLASHCARDS = mergedFC;

  // 4. Study Guides
  const defGIds = new Set(DEFAULT_STUDY_GUIDES.map(g => g.id));
  const mergedG = [];
  CMS_META_MAP.guides = {};
  DEFAULT_STUDY_GUIDES.forEach(g => {
    const ov = CMS_DATA.guides?.[g.id];
    if (ov && ov.deleted) CMS_META_MAP.guides[g.id] = 'trash';
    else if (ov) { mergedG.push({ ...cloneObj(g), ...cloneObj(ov), id: g.id }); CMS_META_MAP.guides[g.id] = 'edited'; }
    else { mergedG.push(cloneObj(g)); CMS_META_MAP.guides[g.id] = 'orig'; }
  });
  Object.entries(CMS_DATA.guides || {}).forEach(([id, ov]) => {
    if (!ov || defGIds.has(id)) return;
    if (ov.deleted) { CMS_META_MAP.guides[id] = 'trash'; return; }
    mergedG.push({ ...cloneObj(ov), id });
    CMS_META_MAP.guides[id] = 'custom';
  });
  STUDY_GUIDES = mergedG;

  // 5. Open Labs Catalog (Built-in + File URL + Inline HTML)
  const defLabIds = new Set(DEFAULT_LABS.map(lb => lb.id));
  const mergedLabs = [];
  CMS_META_MAP.labs = {};
  DEFAULT_LABS.forEach((lb, idx) => {
    const ov = CMS_DATA.labs?.[lb.id];
    if (ov && ov.deleted) CMS_META_MAP.labs[lb.id] = 'trash';
    else if (ov) { mergedLabs.push({ ...cloneObj(lb), ...cloneObj(ov), id: lb.id, _order: ov._order ?? lb._order ?? idx }); CMS_META_MAP.labs[lb.id] = 'edited'; }
    else { mergedLabs.push({ ...cloneObj(lb), _order: lb._order ?? idx }); CMS_META_MAP.labs[lb.id] = 'orig'; }
  });
  Object.entries(CMS_DATA.labs || {}).forEach(([id, ov]) => {
    if (!ov || defLabIds.has(id)) return;
    if (ov.deleted) { CMS_META_MAP.labs[id] = 'trash'; return; }
    mergedLabs.push({ ...cloneObj(ov), id, _order: ov._order ?? 99 });
    CMS_META_MAP.labs[id] = 'custom';
  });
  LABS = mergedLabs.sort((a, b) => (a._order ?? 99) - (b._order ?? 99));
  LAB_MAP = new Map(LABS.map(lb => [lb.id, lb]));

  // Invalidate cached DOM widgets
  const gBox = document.getElementById('guidesContainer'); if (gBox) gBox.dataset.built = '0';
  const ceBox = document.getElementById('customExamChecks'); if (ceBox) ceBox.dataset.built = '';
  const asBox = document.getElementById('asLessonChecks'); if (asBox) asBox.dataset.built = '';
  if (typeof invalidateCmsStatusCache === 'function') invalidateCmsStatusCache();
  updateDynamicCountLabels();
}

function updateDynamicCountLabels() {
  const activeLabsCnt = LABS.filter(lb => lb.enabled !== false).length;
  const cQ = document.getElementById('cmsCntQ'); if (cQ) cQ.textContent = QUESTIONS.length;
  const cFC = document.getElementById('cmsCntFC'); if (cFC) cFC.textContent = CORE_FLASHCARDS.length;
  const cG = document.getElementById('cmsCntG'); if (cG) cG.textContent = STUDY_GUIDES.length;
  const cL = document.getElementById('cmsCntL'); if (cL) cL.textContent = LESSONS.length;
  const cLab = document.getElementById('cmsCntLab'); if (cLab) cLab.textContent = LABS.length;
  document.querySelectorAll('.dyn-q-cnt').forEach(el => el.textContent = QUESTIONS.length);
  document.querySelectorAll('.dyn-fc-cnt').forEach(el => el.textContent = CORE_FLASHCARDS.length);
  document.querySelectorAll('.dyn-l-cnt').forEach(el => el.textContent = LESSONS.filter(l => l.visible !== false).length);
  document.querySelectorAll('.dyn-lab-cnt').forEach(el => el.textContent = activeLabsCnt);
}

async function syncCmsFromFirebase(forceNotify = false) {
  if (!navigator.onLine) {
    if (forceNotify) toast('📡 Ngoại tuyến: đang dùng kho học liệu từ bộ nhớ đệm!');
    return;
  }
  try {
    const remoteMeta = await fbRequest('cms/meta', 'GET', null, false).catch(() => null);
    const rVer = Number(remoteMeta?.version || 0);
    const lVer = Number(CMS_DATA?.meta?.version || 0);
    const rImgVer = Number(remoteMeta?.imagesVersion || 0);
    const lImgVer = Number(CMS_DATA?.meta?.imagesVersion || 0);
    if (forceNotify || rVer > lVer) {
      const skipImages = !forceNotify && rImgVer > 0 && rImgVer === lImgVer && Object.keys(CMS_DATA?.images || {}).length > 0;
      if (skipImages) {
        const [lessons, questions, flashcards, guides, labs] = await Promise.all([
          fbRequest('cms/lessons', 'GET', null, false).catch(() => ({})),
          fbRequest('cms/questions', 'GET', null, false).catch(() => ({})),
          fbRequest('cms/flashcards', 'GET', null, false).catch(() => ({})),
          fbRequest('cms/guides', 'GET', null, false).catch(() => ({})),
          fbRequest('cms/labs', 'GET', null, false).catch(() => ({}))
        ]);
        CMS_DATA = {
          meta: remoteMeta || { version: rVer, imagesVersion: rImgVer },
          lessons: lessons || {}, questions: questions || {}, flashcards: flashcards || {},
          guides: guides || {}, labs: labs || {}, images: CMS_DATA.images || {}
        };
      } else {
        const fullCms = await fbRequest('cms', 'GET', null, false).catch(() => null);
        if (!fullCms || typeof fullCms !== 'object') {
          if (forceNotify) toast(`ℹ️ Kho CMS Cloud chưa có bản vá mới (đang dùng bộ tĩnh ${QUESTIONS.length} câu).`);
          return;
        }
        CMS_DATA = {
          meta: fullCms.meta || { version: rVer, imagesVersion: rImgVer },
          lessons: fullCms.lessons || {}, questions: fullCms.questions || {}, flashcards: fullCms.flashcards || {},
          guides: fullCms.guides || {}, labs: fullCms.labs || {}, images: fullCms.images || {}
        };
      }
      saveLocalCmsCache();
      rebuildActiveData();
      if (typeof renderHome === 'function') renderHome();
      if (typeof renderLabStudioTabs === 'function') renderLabStudioTabs();
      if (document.getElementById('tsub-cms')?.style.display !== 'none' && typeof renderCmsPanel === 'function') renderCmsPanel();
      if (forceNotify) toast(`☁️ Đã đồng bộ Kho Học liệu CMS (v${rVer} • ${QUESTIONS.length} câu • ${LABS.length} Lab)!`);
    }
  } catch (e) {
    if (forceNotify) toast('⚠️ Chưa tải được CMS từ Firebase: ' + e.message);
  }
}

/* ==================== FIREBASE REST ENGINE & IDB-SAFE OUTBOX ==================== */
const IDB_PHOTO_OUTBOX_KEY = 'vl10_idb_photo_outbox_v1';
const IDB_SUB_FALLBACK_KEY = 'vl10_idb_sub_outbox_v1';
let _idbPhotoOutboxCnt = 0;
let _idbSubFallbackCnt = 0;

async function getIdbOutbox(key) {
  try { const v = await VL10_IDB.get(key); return Array.isArray(v) ? v : []; } catch { return []; }
}
async function setIdbOutbox(key, arr) {
  const list = Array.isArray(arr) ? arr : [];
  try { await VL10_IDB.set(key, list); } catch {}
  if (key === IDB_PHOTO_OUTBOX_KEY) _idbPhotoOutboxCnt = list.length;
  if (key === IDB_SUB_FALLBACK_KEY) _idbSubFallbackCnt = list.length;
  updateOutboxBadge();
}
async function refreshIdbOutboxCounts() {
  try {
    const [pArr, sArr] = await Promise.all([getIdbOutbox(IDB_PHOTO_OUTBOX_KEY), getIdbOutbox(IDB_SUB_FALLBACK_KEY)]);
    _idbPhotoOutboxCnt = pArr.length; _idbSubFallbackCnt = sArr.length;
    updateOutboxBadge();
  } catch {}
}
async function pushUniqueIdbOutbox(key, path, method, payload, maxItems = 25) {
  let q = (await getIdbOutbox(key)).filter(it => !(it.path === path && it.method === method));
  q.push({ path, method, payload, priority: 1, ts: Date.now() });
  if (q.length > maxItems) q = q.slice(-maxItems);
  await setIdbOutbox(key, q);
}
function getOutbox() {
  try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || '[]'); } catch { return []; }
}
function setOutbox(arr) {
  try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(arr)); }
  catch {
    const critOnly = (arr || []).filter(it => String(it.path || '').startsWith('submissions/') || String(it.path || '').startsWith('exam_snapshots/'));
    try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(critOnly)); }
    catch {
      critOnly.forEach(it => { pushUniqueIdbOutbox(IDB_SUB_FALLBACK_KEY, it.path, it.method, it.payload, 35); });
      try { localStorage.setItem(OUTBOX_KEY, '[]'); } catch {}
    }
  }
  updateOutboxBadge();
}
function updateOutboxBadge() {
  const q = getOutbox();
  const lsSubCnt = q.filter(it => it.priority === 1 || String(it.path || '').startsWith('submissions/')).length;
  const subCnt = lsSubCnt + _idbSubFallbackCnt;
  const totalCnt = q.length + _idbSubFallbackCnt + _idbPhotoOutboxCnt;
  const dot = document.getElementById('syncDot');
  const lbl = document.getElementById('syncLbl');
  if (!dot || !lbl) return;
  if (!navigator.onLine) {
    dot.className = 'sync-dot offline';
    lbl.textContent = subCnt ? `Offline (${subCnt} bài)` : (totalCnt ? `Offline (${totalCnt})` : 'Offline');
  } else if (subCnt > 0) {
    dot.className = 'sync-dot pending'; lbl.textContent = `Chờ gửi bài (${subCnt})`;
  } else if (_idbPhotoOutboxCnt > 0) {
    dot.className = 'sync-dot pending'; lbl.textContent = `Chờ gửi ảnh (${_idbPhotoOutboxCnt})`;
  } else if (totalCnt > 0) {
    dot.className = 'sync-dot pending'; lbl.textContent = `Chờ gửi (${totalCnt})`;
  } else {
    dot.className = 'sync-dot'; lbl.textContent = 'Đã đồng bộ';
  }
}

async function refreshTeacherTokenIfNeeded(force = false) {
  if (!teacherAuth || !teacherAuth.refreshToken) return false;
  if (!force && teacherAuth.expiresAt && Date.now() < teacherAuth.expiresAt - 120000) return true;
  const apiKey = (localStorage.getItem('vl10_fb_apikey') || APP_CONFIG.firebase.apiKey || '').trim();
  if (!apiKey) return false;
  try {
    const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(teacherAuth.refreshToken)}`
    });
    const data = await res.json();
    if (!res.ok || !data.id_token) return false;
    teacherAuth.idToken = data.id_token;
    teacherAuth.refreshToken = data.refresh_token || teacherAuth.refreshToken;
    teacherAuth.expiresAt = Date.now() + (Number(data.expires_in || 3600) * 1000);
    sessionStorage.setItem('vl10_teacher_auth', JSON.stringify(teacherAuth));
    return true;
  } catch { return false; }
}

async function fbRequest(path, method = 'GET', body = null, useAuth = false, _retried = false) {
  if (useAuth) await refreshTeacherTokenIfNeeded(false);
  const base = APP_CONFIG.firebase.dbUrl.replace(/\/$/, '');
  const prefix = (APP_CONFIG.firebase.rootPrefix || '').replace(/^\/|\/$/g, '');
  const cleanPath = String(path || '').replace(/^\//, '');
  const fullPath = prefix ? `${prefix}/${cleanPath}` : cleanPath;
  const authQ = useAuth && teacherAuth.idToken ? `?auth=${encodeURIComponent(teacherAuth.idToken)}` : '';
  const bodyStr = body !== null ? JSON.stringify(body) : null;
  const isHeavy = cleanPath.startsWith('essay_photos') || cleanPath.startsWith('cms') || (bodyStr && bodyStr.length > 100000);
  const timeoutMs = isHeavy ? 25000 : 12000;
  const maxAttempts = (method === 'POST') ? 1 : 3;

  let lastErr = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const opts = { method, headers: { 'Content-Type': 'application/json' } };
      if (bodyStr !== null) opts.body = bodyStr;
      if (ctrl) opts.signal = ctrl.signal;
      const res = await fetch(`${base}/${fullPath}.json${authQ}`, opts);
      if (timer) clearTimeout(timer);
      if (res.status === 401 && useAuth && !_retried) {
        if (await refreshTeacherTokenIfNeeded(true)) return fbRequest(path, method, body, useAuth, true);
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        const transient = [408, 429, 500, 502, 503, 504].includes(res.status);
        lastErr = new Error(`HTTP ${res.status}: ${errText.slice(0, 120)}`);
        if (transient && attempt < maxAttempts - 1) { await new Promise(r => setTimeout(r, attempt === 0 ? 450 : 1200)); continue; }
        throw lastErr;
      }
      return await res.json();
    } catch (e) {
      if (timer) clearTimeout(timer);
      const isAbort = e && e.name === 'AbortError';
      lastErr = isAbort ? new Error(`Hết thời gian kết nối (${Math.round(timeoutMs / 1000)}s)`) : e;
      const isNet = isAbort || /Failed to fetch|NetworkError|Load failed|HTTP (408|429|500|502|503|504)/i.test(String(lastErr.message || ''));
      if (isNet && attempt < maxAttempts - 1) { await new Promise(r => setTimeout(r, attempt === 0 ? 500 : 1300)); continue; }
      throw lastErr;
    }
  }
  throw lastErr || new Error('Lỗi kết nối Firebase');
}

function getOutboxPriority(path) {
  const p = String(path || '');
  if (p.startsWith('submissions/') || p.startsWith('essay_photos/') || p.startsWith('exam_snapshots/')) return 1;
  return 2;
}
async function pushUniqueOutbox(path, method, payload) {
  const pStr = String(path || '');
  if (pStr.startsWith('essay_photos/')) {
    await pushUniqueIdbOutbox(IDB_PHOTO_OUTBOX_KEY, pStr, method, payload, 25);
    return;
  }
  const priority = getOutboxPriority(pStr);
  let q = getOutbox().filter(it => !(it.path === pStr && it.method === method));
  q.push({ path: pStr, method, payload, priority, ts: Date.now() });
  const critical = q.filter(it => (it.priority || getOutboxPriority(it.path)) === 1).slice(-35);
  const normalLogs = q.filter(it => (it.priority || getOutboxPriority(it.path)) !== 1 && String(it.path||'').startsWith('integrity_logs/')).slice(-8);
  const normalOther = q.filter(it => (it.priority || getOutboxPriority(it.path)) !== 1 && !String(it.path||'').startsWith('integrity_logs/')).slice(-6);
  setOutbox([...critical, ...normalOther, ...normalLogs]);
}
function markHistorySyncedByPath(path) {
  const m = String(path || '').match(/^submissions\/[^/]+\/([^/]+)$/);
  if (!m) return;
  const subId = decodeURIComponent(m[1]);
  const h = (stu.examHistory || []).find(x => x && x.id === subId);
  if (h && !h.cloudSynced) {
    h.cloudSynced = true;
    saveStu(false);
    if (activeExam && activeExam.historyId === subId) activeExam.cloudSynced = true;
  }
}
async function enqueueOrSend(path, method, payload, silent = true) {
  if (!navigator.onLine) {
    await pushUniqueOutbox(path, method, payload);
    if (!silent) toast('📦 Đang ngoại tuyến – Đã bảo vệ dữ liệu trong hàng chờ ưu tiên!');
    return false;
  }
  try {
    await fbRequest(path, method, payload, false);
    markHistorySyncedByPath(path);
    updateOutboxBadge();
    return true;
  } catch {
    await pushUniqueOutbox(path, method, payload);
    if (!silent) toast('⚠️ Chưa gửi được lên Firebase (đã lưu hàng chờ ưu tiên tự gửi lại)!');
    return false;
  }
}

let _isFlushingOutbox = false;
async function flushOutbox(showMsg = false) {
  if (_isFlushingOutbox) return;
  const lsRaw = getOutbox();
  const [idbSubs, idbPhotos] = await Promise.all([getIdbOutbox(IDB_SUB_FALLBACK_KEY), getIdbOutbox(IDB_PHOTO_OUTBOX_KEY)]);
  _idbSubFallbackCnt = idbSubs.length; _idbPhotoOutboxCnt = idbPhotos.length;
  const lsPhotos = lsRaw.filter(it => String(it.path || '').startsWith('essay_photos/'));
  const lsOther = lsRaw.filter(it => !String(it.path || '').startsWith('essay_photos/'));
  const mergedPhotos = [...idbPhotos];
  lsPhotos.forEach(it => { if (!mergedPhotos.some(x => x.path === it.path && x.method === it.method)) mergedPhotos.push(it); });

  if (!lsOther.length && !idbSubs.length && !mergedPhotos.length) {
    if (showMsg) toast('☁️ Mọi dữ liệu học tập đã đồng bộ đầy đủ!');
    updateOutboxBadge(); return;
  }
  if (!navigator.onLine) {
    if (showMsg) toast('📡 Chưa có Internet. Hệ thống sẽ tự gửi ngay khi có mạng!');
    updateOutboxBadge(); return;
  }
  _isFlushingOutbox = true;
  try {
    let okCnt = 0;
    const isPerm = (err) => /HTTP (400|401|403)\b/.test(String(err?.message || ''));
    const lsSubs = lsOther.filter(it => getOutboxPriority(it.path) === 1).sort((a,b) => (a.ts||0)-(b.ts||0));
    const lsNorm = lsOther.filter(it => getOutboxPriority(it.path) !== 1).sort((a,b) => (a.ts||0)-(b.ts||0));
    const remLs = [], remIdbSubs = [], remPhotos = [];
    for (const item of lsSubs) {
      try { await fbRequest(item.path, item.method, item.payload, false); markHistorySyncedByPath(item.path); okCnt++; }
      catch (err) { if (isPerm(err)) markHistorySyncedByPath(item.path); else remLs.push(item); }
    }
    for (const item of idbSubs) {
      try { await fbRequest(item.path, item.method, item.payload, false); markHistorySyncedByPath(item.path); okCnt++; }
      catch (err) { if (isPerm(err)) markHistorySyncedByPath(item.path); else remIdbSubs.push(item); }
    }
    for (const item of mergedPhotos) {
      try { await fbRequest(item.path, item.method, item.payload, false); okCnt++; }
      catch (err) { if (!isPerm(err)) remPhotos.push(item); }
    }
    for (const item of lsNorm) {
      try { await fbRequest(item.path, item.method, item.payload, false); okCnt++; }
      catch (err) { if (!isPerm(err)) remLs.push(item); }
    }
    await setIdbOutbox(IDB_SUB_FALLBACK_KEY, remIdbSubs);
    await setIdbOutbox(IDB_PHOTO_OUTBOX_KEY, remPhotos);
    setOutbox(remLs);
    const left = remLs.length + remIdbSubs.length + remPhotos.length;
    if (okCnt > 0 && document.getElementById('view-progress')?.classList.contains('active') && typeof renderProgress === 'function') renderProgress();
    if (showMsg || okCnt > 0) toast(left ? `☁️ Đã gửi ${okCnt} mục, còn ${left} mục chờ.` : `☁️ Đã đồng bộ thành công ${okCnt} mục lên Firebase!`);
  } finally { _isFlushingOutbox = false; }
}
window.addEventListener('online', () => { updateOutboxBadge(); flushOutbox(true); syncCmsFromFirebase(false); });
window.addEventListener('offline', () => updateOutboxBadge());

/* ==================== STUDENT PROFILE SYNC (GV DASHBOARD) ==================== */
let _profileSyncTimer = null;
let _profileSyncDirty = false;
function _executeStudentProfileSync(notify = false) {
  _profileSyncDirty = false;
  if (_profileSyncTimer) { clearTimeout(_profileSyncTimer); _profileSyncTimer = null; }
  if (!stu.name || stu.name.trim().length < 2 || !stu.cls) {
    if (notify) toast('⚠️ Em hãy chọn Lớp và Họ tên ở Trang chủ trước khi đồng bộ!');
    return;
  }
  const cKey = slugKey(stu.cls).toUpperCase();
  const sKey = slugKey(stu.name);
  const bestEx = (stu.examHistory || []).length ? Math.max(...stu.examHistory.map(e => Number(e.score || 0))) : 0;
  const lessonMastery = {};
  LESSONS.forEach(l => {
    const arr = QUESTIONS_BY_LESSON.get(l.id) || [];
    let done = 0;
    for (let i = 0; i < arr.length; i++) if (stu.solvedIds[arr[i].id]) done++;
    lessonMastery[l.id] = arr.length ? Math.round(done * 100 / arr.length) : 0;
  });
  const intEvents = (stu.integrity?.events || []).slice(-25);
  const latestExamInt = (stu.examHistory || []).length ? Number(stu.examHistory[stu.examHistory.length - 1].integrityScore ?? 100) : 100;
  const _safeCls = normClassKey(stu.cls).slice(0, 20);
  const _safeName = stu.name.trim().slice(0, 80);
  const _safeXp = Math.max(0, Math.min(200000, Math.round(Number(stu.xp) || 0)));
  const payload = {
    name: _safeName, cls: _safeCls, xp: _safeXp,
    streak: stu.streak?.count || 1,
    solvedCount: Object.keys(stu.solvedIds || {}).length,
    mistakeCount: Object.keys(stu.mistakes || {}).length,
    flashMastered: Object.keys(stu.masteredFlash || {}).length,
    bestExam: +bestEx.toFixed(2),
    speedBest: stu.speedBest || 0,
    lessonMastery,
    verifiedStt: stu.verifiedStt || null,
    verifyCode: computeVerifyCode(),
    deviceSessionId: getDeviceSessionId(),
    integrityScore: latestExamInt,
    tamperCount: stu.integrity?.tamperCount || 0,
    integrityEvents: intEvents,
    updatedAt: new Date().toISOString()
  };
  enqueueOrSend(`students/${cKey}/${sKey}`, 'PUT', payload, !notify).then(ok => {
    if (ok && notify) toast('☁️ Đã đồng bộ hồ sơ tự học lên Cổng Giáo viên!');
  });
}
function syncStudentProfileToCloud(notify = false) {
  if (notify) { _executeStudentProfileSync(true); pushStudentStateToCloud(true); return; }
  _profileSyncDirty = true;
  if (_profileSyncTimer) clearTimeout(_profileSyncTimer);
  _profileSyncTimer = setTimeout(() => _executeStudentProfileSync(false), 18000);
}

/* ==================== V8 PROMAX: 3-TIER CROSS-DEVICE CLOUD SYNC (ZERO-PII) ==================== */
let _stateSyncTimer = null;
let _stateSyncDirty = false;
let _lastHydratedKey = '';

function getStudentCloudIdentity() {
  const cls = normClassKey(stu.cls || '');
  const nm = formatVietnameseName(stu.name || '');
  if (!cls || !nm || nm.split(/\s+/).length < 2) return null;
  const cKey = slugKey(cls).toUpperCase();
  const stuHash = rosterNameHash(cls, nm);
  return { cls, nm, cKey, stuHash, cacheKey: `${cKey}|${stuHash}` };
}

function buildCompactStudentStatePayload() {
  // ZERO-PII: Strictly NO name, NO studentName!
  const srsCompact = {};
  Object.entries(stu.flashSRS || {}).forEach(([k, v]) => {
    if (v && typeof v === 'object') {
      srsCompact[k] = [Number(v.level || 1), Math.round(Number(v.nextDue || 0) / 1000)];
    }
  });
  const examIndex = (stu.examHistory || []).slice(-60).map(h => ({
    id: h.id,
    reviewCode: h.reviewCode || '',
    title: h.title || '',
    assignId: h.assignId || '',
    examCode: h.examCode || '',
    matrixId: h.matrixId || '',
    studentClass: h.studentClass || normClassKey(stu.cls || ''),
    score: Number(h.score || 0),
    p1: Number(h.p1 || 0), p2: Number(h.p2 || 0), p3: Number(h.p3 || 0), p4: Number(h.p4 || 0),
    maxRaw: Number(h.maxRaw || 10),
    reviewStatus: h.reviewStatus || 'SELF_CHECKED',
    teacherComment: h.teacherComment || '',
    allowEssayResubmit: !!h.allowEssayResubmit,
    allowEssayResubmitAt: h.allowEssayResubmitAt || '',
    essayResubmitCount: Number(h.essayResubmitCount || 0),
    essayResubmittedAt: h.essayResubmittedAt || '',
    reviewedAt: h.reviewedAt || '',
    hasSnapshot: !!h.hasSnapshot,
    totalPhotos: Number(h.totalPhotos || 0),
    nlPct: h.nlPct || null,
    errCounts: h.errCounts || null,
    wrongIds: (h.wrongIds || []).slice(0, 60),
    date: h.date || '',
    iso: h.iso || '',
    cloudSynced: h.cloudSynced !== false
  }));
  return {
    v: 8,
    xp: Math.max(0, Math.min(200000, Math.round(Number(stu.xp) || 0))),
    speedBest: Number(stu.speedBest || 0),
    audioCount: Number(stu.audioCount || 0),
    activeDates: (stu.activeDates || []).slice(-180),
    daily: stu.daily || { date: todayStr(), count: 0, labHits: 0 },
    solvedIds: Object.keys(stu.solvedIds || {}).filter(k => stu.solvedIds[k]),
    mistakes: Object.keys(stu.mistakes || {}).filter(k => stu.mistakes[k]),
    mistakeTs: stu.mistakeTs || {},
    masteredFlash: Object.keys(stu.masteredFlash || {}).filter(k => stu.masteredFlash[k]),
    flashSRS: srsCompact,
    labExplored: Object.keys(stu.labExplored || {}).filter(k => stu.labExplored[k]),
    guideReadIds: Object.keys(stu.guideReadIds || {}).filter(k => stu.guideReadIds[k]),
    examIndex,
    updatedAt: new Date().toISOString()
  };
}

function mergeStudentStateSafe(cloud) {
  if (!cloud || typeof cloud !== 'object') return false;
  stu.xp = Math.max(Number(stu.xp || 0), Number(cloud.xp || 0));
  stu.speedBest = Math.max(Number(stu.speedBest || 0), Number(cloud.speedBest || 0));
  stu.audioCount = Math.max(Number(stu.audioCount || 0), Number(cloud.audioCount || 0));

  // Union sets
  (cloud.solvedIds || []).forEach(id => { if (id) stu.solvedIds[id] = true; });
  (cloud.masteredFlash || []).forEach(id => { if (id) stu.masteredFlash[id] = true; });
  (cloud.labExplored || []).forEach(id => { if (id) stu.labExplored[id] = true; });
  (cloud.guideReadIds || []).forEach(id => { if (id) stu.guideReadIds[id] = true; });

  // Active dates -> streak recalculation across devices
  const dateUnion = new Set([...(stu.activeDates || []), ...(cloud.activeDates || [])]);
  const st = recomputeStreakFromActiveDates([...dateUnion]);
  stu.streak = { count: st.count, lastDate: st.lastDate };
  stu.activeDates = st.activeDates;

  // Daily goal merge for today
  const td = todayStr();
  if (cloud.daily && cloud.daily.date === td) {
    if (!stu.daily || stu.daily.date !== td) stu.daily = { ...cloud.daily };
    else {
      stu.daily.count = Math.max(Number(stu.daily.count || 0), Number(cloud.daily.count || 0));
      stu.daily.labHits = Math.max(Number(stu.daily.labHits || 0), Number(cloud.daily.labHits || 0));
    }
  }

  // Mistakes merge by timestamp (latest action wins: cleared vs wrong)
  const cloudMisSet = new Set(cloud.mistakes || []);
  const cloudMisTs = cloud.mistakeTs || {};
  const allMisKeys = new Set([...Object.keys(stu.mistakes || {}), ...Object.keys(stu.mistakeTs || {}), ...cloudMisSet, ...Object.keys(cloudMisTs)]);
  allMisKeys.forEach(qid => {
    const locTs = Number(stu.mistakeTs?.[qid] || 0);
    const cldTs = Number(cloudMisTs[qid] || 0);
    if (cldTs > locTs) {
      if (cloudMisSet.has(qid)) stu.mistakes[qid] = true;
      else delete stu.mistakes[qid];
      stu.mistakeTs[qid] = cldTs;
    } else if (locTs === 0 && cldTs === 0 && cloudMisSet.has(qid) && !stu.solvedIds[qid]) {
      stu.mistakes[qid] = true;
    }
  });

  // Flashcard SRS merge
  Object.entries(cloud.flashSRS || {}).forEach(([cid, pair]) => {
    if (!Array.isArray(pair) || pair.length < 2) return;
    const cDue = Number(pair[1] || 0) * 1000;
    const lObj = stu.flashSRS?.[cid];
    if (!lObj || cDue > Number(lObj.nextDue || 0)) {
      stu.flashSRS[cid] = { level: Number(pair[0] || 1), nextDue: cDue };
    }
  });

  // Exam History merge by subId (preserve local essayReviews & prioritize REVIEWED)
  const histMap = new Map();
  (stu.examHistory || []).forEach(h => { if (h && h.id) histMap.set(h.id, h); });
  (cloud.examIndex || []).forEach(ch => {
    if (!ch || !ch.id) return;
    const loc = histMap.get(ch.id);
    if (!loc) {
      histMap.set(ch.id, { ...ch, essayReviews: [], essayDataMeta: [] });
    } else {
      const cloudReviewed = ch.reviewStatus === 'REVIEWED';
      const localReviewed = loc.reviewStatus === 'REVIEWED';
      const merged = {
        ...ch,
        ...loc,
        hasSnapshot: !!(loc.hasSnapshot || ch.hasSnapshot),
        cloudSynced: !!(loc.cloudSynced || ch.cloudSynced),
        essayResubmitCount: Math.max(Number(loc.essayResubmitCount || 0), Number(ch.essayResubmitCount || 0)),
        essayResubmittedAt: (ch.essayResubmittedAt || '') > (loc.essayResubmittedAt || '') ? ch.essayResubmittedAt : (loc.essayResubmittedAt || '')
      };
      if (cloudReviewed && (!localReviewed || (ch.reviewedAt || '') > (loc.reviewedAt || ''))) {
        merged.score = ch.score; merged.p4 = ch.p4; merged.reviewStatus = 'REVIEWED';
        merged.teacherComment = ch.teacherComment || loc.teacherComment || '';
        merged.reviewedAt = ch.reviewedAt || loc.reviewedAt || '';
      }
      histMap.set(ch.id, merged);
    }
  });
  stu.examHistory = [...histMap.values()].sort((a, b) => new Date(a.iso || 0) - new Date(b.iso || 0));
  stu.cloudStateSyncedAt = new Date().toISOString();
  return true;
}

async function pushStudentStateToCloud(notify = false) {
  _stateSyncDirty = false;
  if (_stateSyncTimer) { clearTimeout(_stateSyncTimer); _stateSyncTimer = null; }
  const ident = getStudentCloudIdentity();
  if (!ident) return false;
  // Require PIN verified before overwriting cloud state on PIN-protected classes
  const idxObj = rosterVerifyCache[ident.cls];
  if (idxObj?.pinRequired && !isStudentPinAlreadyVerified(ident.cls, ident.nm, idxObj)) return false;

  const payload = buildCompactStudentStatePayload();
  const ok = await enqueueOrSend(`student_state/${ident.cKey}/${ident.stuHash}`, 'PUT', payload, true);
  if (ok) {
    stu.cloudStateSyncedAt = payload.updatedAt;
    if (notify) toast('☁️ Đã lưu toàn bộ tiến trình luyện tập & chuỗi ngày lên Đám mây!');
  }
  return ok;
}
function scheduleStudentStateSync(immediate = false) {
  if (immediate) { pushStudentStateToCloud(false); return; }
  _stateSyncDirty = true;
  if (_stateSyncTimer) clearTimeout(_stateSyncTimer);
  _stateSyncTimer = setTimeout(() => pushStudentStateToCloud(false), 12000);
}

async function hydrateStudentStateFromCloud(forceNotify = false) {
  if (!navigator.onLine) return false;
  let ident = getStudentCloudIdentity();
  if (!ident) return false;

  // 1. Check if teacher renamed this student -> auto-redirect cleanly!
  try {
    const redirKey = `${ident.cKey}_${ident.stuHash}`;
    const redir = await fbRequest(`profile_redirects/${encodeURIComponent(redirKey)}`, 'GET', null, false);
    if (redir && redir.newName && redir.newCls) {
      stu.name = formatVietnameseName(redir.newName);
      stu.cls = normClassKey(redir.newCls);
      saveStu(false);
      ident = getStudentCloudIdentity();
      toast(`✨ Cô giáo đã chuẩn hóa tên hồ sơ của em thành "${stu.name} (${stu.cls})"!`);
    }
  } catch {}
  if (!ident) return false;

  // 2. Enforce PIN protection before hydrating cross-device state
  const idxObj = await fetchClassVerifyIndex(ident.cls, false);
  if (idxObj?.pinRequired && !isStudentPinAlreadyVerified(ident.cls, ident.nm, idxObj)) {
    return false;
  }

  // 3. Pull cloud student_state + cloud drafts
  try {
    const [cloudState, cloudDrafts] = await Promise.all([
      fbRequest(`student_state/${encodeURIComponent(ident.cKey)}/${encodeURIComponent(ident.stuHash)}`, 'GET', null, false).catch(() => null),
      fbRequest(`exam_drafts/${encodeURIComponent(ident.cKey)}/${encodeURIComponent(ident.stuHash)}`, 'GET', null, false).catch(() => null)
    ]);
    CLOUD_EXAM_DRAFTS = (cloudDrafts && typeof cloudDrafts === 'object') ? cloudDrafts : {};
    let hydrated = false;
    if (cloudState && typeof cloudState === 'object') {
      mergeStudentStateSafe(cloudState);
      hydrated = true;
    }
    _lastHydratedKey = ident.cacheKey;
    saveStu(false);
    // Push merged state back so both devices stay in sync
    if (hydrated || Object.keys(stu.solvedIds || {}).length > 0 || (stu.examHistory || []).length > 0) {
      pushStudentStateToCloud(false);
    }
    if (typeof syncStudentEssayReviews === 'function') syncStudentEssayReviews(false);
    if (typeof renderHome === 'function') renderHome();
    if (typeof renderPublicMatrixExamsLobby === 'function') renderPublicMatrixExamsLobby();
    if (document.getElementById('view-progress')?.classList.contains('active') && typeof renderProgress === 'function') renderProgress();
    if (hydrated && forceNotify) {
      toast(`☁️ Đã khôi phục tiến trình đa thiết bị: ${stu.xp} XP • 🔥 ${stu.streak.count} ngày • ${stu.examHistory.length} bài thi!`);
    }
    return hydrated;
  } catch {
    return false;
  }
}

async function saveExamSnapshotToCloud(entry, examObj) {
  if (!entry || !entry.id || !examObj || !examObj.qsets) return false;
  const cKey = slugKey(normClassKey(entry.studentClass || stu.cls || '10A1')).toUpperCase();
  const compactQ = (arr) => (arr || []).map(q => ({
    id: q.id,
    optOrder: Array.isArray(q.optOrder) ? q.optOrder : null,
    stmtOrder: Array.isArray(q.stmtOrder) ? q.stmtOrder : null,
    points: q.type === 'essay' ? Number(q.points || 1) : undefined
  }));
  // ZERO-PII snapshot: no studentName!
  const snap = {
    subId: entry.id,
    reviewCode: entry.reviewCode || '',
    title: entry.title || examObj.title || '',
    assignId: entry.assignId || examObj.assignId || '',
    examCode: entry.examCode || examObj.examCode || '',
    matrixId: entry.matrixId || examObj.matrixId || '',
    tfMode: examObj.tfMode || 'cv7991',
    answerPolicy: examObj.answerPolicy || 'IMMEDIATE',
    due: examObj.due || '',
    maxRaw: Number(entry.maxRaw || 10),
    qOrder: {
      mcq: compactQ(examObj.qsets.mcq),
      tf: compactQ(examObj.qsets.tf),
      sa: compactQ(examObj.qsets.sa),
      essay: compactQ(examObj.qsets.essay)
    },
    ans: {
      mcq: examObj.ans?.mcq || [],
      tf: examObj.ans?.tf || [],
      sa: examObj.ans?.sa || [],
      essayDrafts: examObj.ans?.essayDrafts || [],
      essaySteps: examObj.ans?.essaySteps || []
    },
    scores: { total: entry.score, p1: entry.p1, p2: entry.p2, p3: entry.p3, p4: entry.p4 },
    nlPct: entry.nlPct || { NL1: 0, NL2: 0, NL3: 0 },
    errCounts: entry.errCounts || {},
    wrongIds: entry.wrongIds || [],
    submittedAt: entry.iso || new Date().toISOString()
  };
  // Also save locally in IDB for instant offline review
  VL10_IDB.set('exam_snap_' + entry.id, snap);
  const ok = await enqueueOrSend(`exam_snapshots/${cKey}/${entry.id}`, 'PUT', snap, true);
  entry.hasSnapshot = true;
  return ok;
}

async function fetchExamSnapshotForReview(entry) {
  if (!entry || !entry.id) return null;
  const localSnap = await VL10_IDB.get('exam_snap_' + entry.id);
  if (localSnap && localSnap.qOrder) return localSnap;
  const cKey = slugKey(normClassKey(entry.studentClass || stu.cls || '10A1')).toUpperCase();
  try {
    const remote = await fbRequest(`exam_snapshots/${encodeURIComponent(cKey)}/${encodeURIComponent(entry.id)}`, 'GET', null, false);
    if (remote && remote.qOrder) {
      VL10_IDB.set('exam_snap_' + entry.id, remote);
      return remote;
    }
  } catch {}
  return null;
}

let _lastCloudDraftSaveAt = 0;
async function saveExamDraftToCloud(examObj, force = false) {
  if (!examObj || examObj.submitted || examObj.reviewMode || examObj.practiceRetry) return;
  if (!force && Date.now() - _lastCloudDraftSaveAt < 40000) return;
  const ident = getStudentCloudIdentity();
  if (!ident || !navigator.onLine) return;
  _lastCloudDraftSaveAt = Date.now();
  const examKey = slugKey(examObj.assignId || examObj.matrixId || examObj.title || 'exam').slice(0, 48);
  const compactQ = (arr) => (arr || []).map(q => ({
    id: q.id, optOrder: Array.isArray(q.optOrder) ? q.optOrder : null, stmtOrder: Array.isArray(q.stmtOrder) ? q.stmtOrder : null
  }));
  const draftPayload = {
    examKey,
    title: examObj.title || '',
    assignId: examObj.assignId || '',
    examCode: examObj.examCode || '',
    matrixId: examObj.matrixId || '',
    tfMode: examObj.tfMode || 'cv7991',
    answerPolicy: examObj.answerPolicy || 'IMMEDIATE',
    due: examObj.due || '',
    totalSecs: Number(examObj.totalSecs || 2700),
    endAtMs: Number(examObj.endAtMs || 0),
    essayPhaseLocked: !!examObj.essayPhaseLocked,
    essayPhaseLockedAt: examObj.essayPhaseLockedAt || '',
    qOrder: {
      mcq: compactQ(examObj.qsets?.mcq),
      tf: compactQ(examObj.qsets?.tf),
      sa: compactQ(examObj.qsets?.sa),
      essay: compactQ(examObj.qsets?.essay)
    },
    ans: {
      mcq: examObj.ans?.mcq || [],
      tf: examObj.ans?.tf || [],
      sa: examObj.ans?.sa || [],
      essayDrafts: examObj.ans?.essayDrafts || [],
      essaySteps: examObj.ans?.essaySteps || []
    },
    updatedAt: new Date().toISOString()
  };
  CLOUD_EXAM_DRAFTS[examKey] = draftPayload;
  try {
    await fbRequest(`exam_drafts/${encodeURIComponent(ident.cKey)}/${encodeURIComponent(ident.stuHash)}/${encodeURIComponent(examKey)}`, 'PUT', draftPayload, false);
  } catch {}
}

async function clearExamDraftFromCloud(assignIdOrTitle) {
  const ident = getStudentCloudIdentity();
  if (!ident) return;
  const examKey = slugKey(assignIdOrTitle || 'exam').slice(0, 48);
  delete CLOUD_EXAM_DRAFTS[examKey];
  if (!navigator.onLine) return;
  try {
    await fbRequest(`exam_drafts/${encodeURIComponent(ident.cKey)}/${encodeURIComponent(ident.stuHash)}/${encodeURIComponent(examKey)}`, 'DELETE', null, false);
  } catch {}
}

window.addEventListener('pagehide', () => {
  if (isOfficialExamLive() && typeof saveExamAutosave === 'function') saveExamAutosave();
  if (_profileSyncDirty && stu.name && stu.cls) _executeStudentProfileSync(false);
  if (_stateSyncDirty && stu.name && stu.cls) pushStudentStateToCloud(false);
});
window.addEventListener('beforeunload', (e) => {
  const inExam = isOfficialExamLive();
  const pendingCritical = getOutbox().some(it => (it.priority || 2) === 1);
  if (inExam || pendingCritical) {
    if (inExam && typeof saveExamAutosave === 'function') saveExamAutosave();
    e.preventDefault();
    e.returnValue = '';
  }
});

/* ==================== ZERO-PII CLASS VERIFY & 4-DIGIT PIN ENGINE ==================== */
async function fetchClassVerifyIndex(cls, forceFresh = false) {
  const c = normClassKey(cls);
  if (!c) return null;
  const age = Date.now() - (rosterVerifyFetchedAt[c] || 0);
  if (!forceFresh && rosterVerifyCache[c] !== undefined && age < 90000) return rosterVerifyCache[c];
  try {
    const data = await fbRequest(`roster_verify/${encodeURIComponent(c)}`, 'GET', null, false);
    rosterVerifyCache[c] = (data && data.hashes) ? data : null;
    rosterVerifyFetchedAt[c] = Date.now();
  } catch {
    if (rosterVerifyCache[c] === undefined) rosterVerifyCache[c] = null;
  }
  return rosterVerifyCache[c];
}
function getSavedPinHashes() {
  try { return JSON.parse(localStorage.getItem(PIN_SAVED_KEY) || '{}') || {}; } catch { return {}; }
}
function saveVerifiedPinHash(cacheKey, pinHash) {
  try { const map = getSavedPinHashes(); map[cacheKey] = pinHash; localStorage.setItem(PIN_SAVED_KEY, JSON.stringify(map)); } catch {}
}
function isStudentPinAlreadyVerified(cls, rawName, idxObj = null) {
  const c = normClassKey(cls);
  const idx = idxObj || rosterVerifyCache[c];
  if (!idx || !idx.pinRequired || !idx.pinHashes) return true;
  const nh = rosterNameHash(c, rawName);
  const expected = idx.pinHashes[nh];
  if (!expected) return false;
  const ck = `${c}|${nh}`;
  if (_verifiedPinSession[ck] === expected) return true;
  const saved = getSavedPinHashes();
  if (saved[ck] === expected) { _verifiedPinSession[ck] = expected; return true; }
  return false;
}
let _stuPinModalCtx = null;
function openStudentPinModal(cls, rawName, expectedHash, purposeText = '') {
  const modal = document.getElementById('studentPinModal');
  if (!modal) return Promise.resolve(false);
  const c = normClassKey(cls);
  const nh = rosterNameHash(c, rawName);
  const ck = `${c}|${nh}`;
  document.getElementById('stuPinClsLbl').textContent = c;
  document.getElementById('stuPinNameLbl').textContent = formatVietnameseName(rawName);
  const subBtn = document.getElementById('stuPinSubmitBtn');
  if (subBtn) subBtn.textContent = purposeText || '🔓 Xác thực & Đồng bộ';
  const inp = document.getElementById('stuPinInput');
  const errBox = document.getElementById('stuPinErrBox');
  inp.value = ''; errBox.style.display = 'none';
  modal.classList.add('open');
  setTimeout(() => inp.focus(), 50);
  return new Promise((resolve) => { _stuPinModalCtx = { cls: c, rawName, nh, ck, expectedHash, resolve }; });
}
function resolveStudentPinModal(ok) {
  const modal = document.getElementById('studentPinModal');
  if (modal) modal.classList.remove('open');
  const ctx = _stuPinModalCtx;
  _stuPinModalCtx = null;
  if (ctx && ctx.resolve) ctx.resolve(!!ok);
}
function getPinAttemptState(ck) {
  try { const all = JSON.parse(localStorage.getItem(PIN_ATTEMPT_KEY) || '{}') || {}; return all[ck] || { fails: 0, lockUntil: 0 }; }
  catch { return { fails: 0, lockUntil: 0 }; }
}
function setPinAttemptState(ck, state) {
  try { const all = JSON.parse(localStorage.getItem(PIN_ATTEMPT_KEY) || '{}') || {}; all[ck] = state; localStorage.setItem(PIN_ATTEMPT_KEY, JSON.stringify(all)); } catch {}
}
function submitStudentPinModal() {
  if (!_stuPinModalCtx) return;
  const { cls, rawName, ck, expectedHash } = _stuPinModalCtx;
  const inp = document.getElementById('stuPinInput');
  const errBox = document.getElementById('stuPinErrBox');
  const showErr = (m) => { errBox.textContent = m; errBox.style.display = 'block'; };
  const att = getPinAttemptState(ck);
  const now = Date.now();
  if (att.lockUntil && now < att.lockUntil) {
    showErr(`⏳ Em nhập sai quá 5 lần. Vui lòng chờ ${Math.ceil((att.lockUntil - now) / 1000)} giây!`);
    return;
  }
  const pin = String(inp.value || '').replace(/\D/g, '');
  if (pin.length !== 4) { showErr('⚠️ Vui lòng nhập đủ 4 chữ số của Mã PIN cá nhân!'); inp.focus(); return; }
  const hashed = rosterPinHash(cls, rawName, pin);
  if (hashed === expectedHash) {
    setPinAttemptState(ck, { fails: 0, lockUntil: 0 });
    _verifiedPinSession[ck] = expectedHash;
    if (document.getElementById('stuPinRemember')?.checked) saveVerifiedPinHash(ck, expectedHash);
    resolveStudentPinModal(true);
    toast(`🔓 Đã xác thực Mã PIN thành công cho ${formatVietnameseName(rawName)}!`);
    hydrateStudentStateFromCloud(true);
    if (typeof renderPublicMatrixExamsLobby === 'function') renderPublicMatrixExamsLobby();
    if (typeof verifyStudentNameZeroPII === 'function') verifyStudentNameZeroPII(false);
    return;
  }
  const nextFails = (att.fails || 0) + 1;
  if (nextFails >= 5) {
    setPinAttemptState(ck, { fails: 0, lockUntil: now + 60000 });
    showErr('🔒 Nhập sai 5 lần liên tiếp! Tạm khóa 60 giây để chống dò mã.');
  } else {
    setPinAttemptState(ck, { fails: nextFails, lockUntil: 0 });
    showErr(`❌ Mã PIN không đúng! (Còn ${5 - nextFails} lần thử)`);
  }
  inp.value = ''; inp.focus();
}
async function ensureStudentPinVerified(cls, rawName, purposeText = '🔓 Xác thực & Vào thi') {
  const c = normClassKey(cls);
  const idxObj = await fetchClassVerifyIndex(c, true);
  if (!idxObj || !idxObj.pinRequired || !idxObj.pinHashes) return { ok: true, required: false, pinVerified: false };
  const nh = rosterNameHash(c, rawName);
  const expected = idxObj.pinHashes[nh];
  if (!expected) {
    await uiConfirm(
      `🔒 Lớp ${c} đang bật chế độ Mã PIN 4 số chống thi hộ!\n\nTên "${formatVietnameseName(rawName)}" chưa khớp học sinh nào trong Sổ lớp ${c}. Em hãy chọn lại đúng tên trong danh sách lớp ở Trang chủ nhé!`,
      { title: '🔒 Chưa tìm thấy Mã PIN của em', okText: 'Về Trang chủ kiểm tra', cancelText: 'Đóng' }
    );
    stu.profileLocked = false;
    goTab('home');
    if (typeof applyProfileLockUI === 'function') applyProfileLockUI();
    return { ok: false, required: true, pinVerified: false };
  }
  if (isStudentPinAlreadyVerified(c, rawName, idxObj)) return { ok: true, required: true, pinVerified: true };
  const ok = await openStudentPinModal(c, rawName, expected, purposeText);
  return { ok, required: true, pinVerified: !!ok };
}

/* ==================== CLASSROOM AI & EXAM SERVER CONFIG LOADERS ==================== */
const _ESSAY_KEY_SALT = 'VL10_QT2_VISION_2026';
function encodeClassroomKey(raw) {
  if (!raw) return '';
  const u = unescape(encodeURIComponent(raw));
  let out = '';
  for (let i = 0; i < u.length; i++) out += String.fromCharCode(u.charCodeAt(i) ^ _ESSAY_KEY_SALT.charCodeAt(i % _ESSAY_KEY_SALT.length));
  return btoa(out);
}
function decodeClassroomKey(enc) {
  if (!enc) return '';
  try {
    const raw = atob(enc);
    let out = '';
    for (let i = 0; i < raw.length; i++) out += String.fromCharCode(raw.charCodeAt(i) ^ _ESSAY_KEY_SALT.charCodeAt(i % _ESSAY_KEY_SALT.length));
    return decodeURIComponent(escape(out));
  } catch { return ''; }
}
async function loadClassroomEssayAiConfig() {
  try {
    const data = await fbRequest('config/essay_ai', 'GET', null, false);
    if (data && typeof data === 'object') {
      CLASSROOM_ESSAY_AI = {
        enabled: !!data.enabled,
        provider: data.provider || 'gemini',
        model: data.model || 'gemini-3.1-flash-lite',
        fallbackModels: typeof data.fallbackModels === 'string' ? data.fallbackModels : 'gemini-2.5-flash-lite, gemini-2.5-flash',
        customEndpoint: String(data.customEndpoint || '').trim(),
        keyEnc: data.keyEnc || '',
        proxyUrl: data.proxyUrl || ''
      };
    }
  } catch {}
}
async function loadExamServerConfig() {
  try {
    const data = await fbRequest('config/exam_server', 'GET', null, false);
    if (data && typeof data === 'object') {
      EXAM_SERVER_CFG = {
        enabled: !!data.enabled,
        strictMode: !!data.strictMode,
        url: String(data.url || '').trim().replace(/\/$/, '')
      };
    }
  } catch {}
}

/* ==================== LAZY-LOAD TEACHER MODULE & GLOBAL NAVIGATION ==================== */
let _teacherModulePromise = null;
function loadTeacherModule() {
  if (typeof window.initTeacherTab === 'function') return Promise.resolve(true);
  if (_teacherModulePromise) return _teacherModulePromise;
  toast('⏳ Đang mở mô-đun Quản lý Giáo viên...');
  _teacherModulePromise = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = './assets/js/teacher-app.js?v=8.0';
    sc.onload = () => resolve(true);
    sc.onerror = () => { _teacherModulePromise = null; toast('❌ Không tải được assets/js/teacher-app.js!'); reject(new Error('Load teacher-app failed')); };
    document.body.appendChild(sc);
  });
  return _teacherModulePromise;
}

async function goTab(id) {
  if (typeof stopSpeech === 'function') stopSpeech();
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('#desktopNav .nav-pill').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
  document.querySelectorAll('#mobileNav .m-nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
  const v = document.getElementById('view-' + id);
  if (v) v.classList.add('active');
  if (id === 'home' && typeof renderHome === 'function') renderHome();
  if (id === 'guide') {
    if (typeof renderGuides === 'function') renderGuides();
    if (typeof renderLabStudioTabs === 'function') renderLabStudioTabs();
    typeset(v);
  }
  if (id === 'flash') {
    if (typeof initFlashFilters === 'function') initFlashFilters(true);
    if (typeof buildFlashDeck === 'function') buildFlashDeck();
  }
  if (id === 'practice') {
    if (typeof initPracticeFilters === 'function') initPracticeFilters(true);
    if (typeof renderPractice === 'function') renderPractice();
  }
  if (id === 'exam') {
    if (typeof renderExamLobbyExtras === 'function') renderExamLobbyExtras();
    if (typeof checkSavedExamBanner === 'function') checkSavedExamBanner();
  }
  if (id === 'progress' && typeof renderProgress === 'function') renderProgress();
  if (id === 'teacher') {
    try {
      await loadTeacherModule();
      if (typeof window.initTeacherTab === 'function') window.initTeacherTab();
    } catch {}
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}