/* ==================== STUDENT EXAM, REVIEW MODE, PRACTICE RETRY & BOOTSTRAP v8 PROMAX ==================== */

function shuffleArr(a) {
  const c = [...a];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}
function scrollToEl(id) { document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }

/* ==================== SEEDED PRNG & UNIQUE PER-STUDENT MATRIX EXAM GENERATOR ==================== */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seededShuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function computeStudentExamSeed(assignId, stuName, stuCls, salt = '') {
  const norm = `${String(assignId || 'MX').trim()}|${normStudentName(stuName || 'HS')}|${slugKey(stuCls || '10A1').toUpperCase()}|${salt}`;
  const hex = sha256Hex(norm);
  const seed = parseInt(hex.slice(0, 8), 16) >>> 0;
  const codeNum = 1001 + (seed % 8999);
  return { seed, examCode: 'MT-' + codeNum, codeNum };
}
function generateUniqueStudentMatrixExam(matrixCfg, assignId, stuName, stuCls, salt = '') {
  const { seed, examCode } = computeStudentExamSeed(assignId, stuName, stuCls, salt);
  const rng = mulberry32(seed);
  const usedIds = new Set();
  const shuffleQ = matrixCfg.shuffleQ !== false;
  const shuffleOpts = matrixCfg.shuffleOpts !== false;
  const lessonChapterMap = {};
  LESSONS.forEach(l => { lessonChapterMap[l.id] = l.chapter || ''; });

  const eligibleQ = getExamEligibleQuestions(QUESTIONS);
  const drawFromPool = (lessonId, type, level, count) => {
    const picked = [];
    const tiers = [
      () => eligibleQ.filter(q => !usedIds.has(q.id) && q.lessonId === lessonId && q.type === type && q.level === level),
      () => eligibleQ.filter(q => !usedIds.has(q.id) && q.lessonId === lessonId && q.type === type),
      () => eligibleQ.filter(q => !usedIds.has(q.id) && lessonChapterMap[q.lessonId] === lessonChapterMap[lessonId] && q.type === type && q.level === level),
      () => eligibleQ.filter(q => !usedIds.has(q.id) && q.type === type && q.level === level),
      () => eligibleQ.filter(q => !usedIds.has(q.id) && q.type === type)
    ];
    for (const getTier of tiers) {
      if (picked.length >= count) break;
      const cand = seededShuffle(getTier(), rng);
      for (const q of cand) {
        if (picked.length >= count) break;
        usedIds.add(q.id);
        picked.push(q);
      }
    }
    return picked;
  };

  const rawSets = { mcq: [], tf: [], sa: [], essay: [] };
  (matrixCfg.rows || []).forEach(r => {
    ['mcq', 'tf', 'sa', 'essay'].forEach(t => {
      ['NB', 'TH', 'VD'].forEach(lv => {
        const n = Math.max(0, parseInt(r[t]?.[lv] || 0, 10) || 0);
        if (n > 0) rawSets[t].push(...drawFromPool(r.lessonId, t, lv, n));
      });
    });
  });

  const finalizeSet = (list, type) => {
    const ordered = shuffleQ ? seededShuffle(list, rng) : list.slice();
    return ordered.map(q => {
      const c = cloneObj(q);
      if (shuffleOpts && type === 'mcq' && Array.isArray(c.options) && c.options.length === 4) {
        const ord = seededShuffle([0, 1, 2, 3], rng);
        c.options = ord.map(idx => q.options[idx]);
        c.optOrder = ord;
      }
      if (shuffleOpts && type === 'tf' && Array.isArray(c.statements) && c.statements.length === 4) {
        const sOrd = seededShuffle([0, 1, 2, 3], rng);
        c.statements = sOrd.map(idx => q.statements[idx]);
        c.stmtOrder = sOrd;
      }
      return c;
    });
  };

  return {
    examCode, seed,
    qsets: {
      mcq: finalizeSet(rawSets.mcq, 'mcq'),
      tf: finalizeSet(rawSets.tf, 'tf'),
      sa: finalizeSet(rawSets.sa, 'sa'),
      essay: finalizeSet(rawSets.essay, 'essay')
    }
  };
}

function reconstructQsetsFromCompactOrder(qOrder) {
  const rebuild = (arr, type) => (arr || []).map(item => {
    const base = QUESTION_MAP.get(item.id);
    if (!base) {
      return {
        id: item.id, type, lessonId: 'L1', comp: 'NL1', level: 'TH',
        text: `(Câu hỏi ${item.id} không còn trong kho hiện tại)`,
        options: type === 'mcq' ? ['A','B','C','D'] : undefined,
        statements: type === 'tf' ? ['a','b','c','d'] : undefined,
        points: item.points || 1, rubric: []
      };
    }
    const c = cloneObj(base);
    if (type === 'mcq' && Array.isArray(item.optOrder) && item.optOrder.length === 4 && Array.isArray(base.options)) {
      c.options = item.optOrder.map(idx => base.options[idx]);
      c.optOrder = item.optOrder.slice();
    }
    if (type === 'tf' && Array.isArray(item.stmtOrder) && item.stmtOrder.length === 4 && Array.isArray(base.statements)) {
      c.statements = item.stmtOrder.map(idx => base.statements[idx]);
      c.stmtOrder = item.stmtOrder.slice();
    }
    if (type === 'essay' && item.points) c.points = Number(item.points);
    return c;
  });
  return {
    mcq: rebuild(qOrder?.mcq, 'mcq'),
    tf: rebuild(qOrder?.tf, 'tf'),
    sa: rebuild(qOrder?.sa, 'sa'),
    essay: rebuild(qOrder?.essay, 'essay')
  };
}

/* ==================== ANTI-LEAK ANSWER POLICY HELPER ==================== */
function shouldRevealExamAnswers(examObj) {
  if (!examObj || (!examObj.submitted && !examObj.reviewMode)) return false;
  if (examObj.practiceRetry) return true;
  const assignObj = PUBLIC_MATRIX_EXAMS.find(a => a && a.id && (a.id === examObj.assignId || a.id === examObj.matrixId))
    || (activeAssignment && activeAssignment.id === examObj.assignId ? activeAssignment : null);
  const policy = assignObj?.answerPolicy || examObj.answerPolicy || 'IMMEDIATE';
  if (policy !== 'AFTER_DUE') return true;
  if (assignObj?.answersUnlocked === true) return true;
  const due = assignObj?.due || examObj.due || '';
  if (!due) return false;
  const deadlineMs = new Date(`${due}T23:59:59`).getTime();
  return Number.isFinite(deadlineMs) && Date.now() > deadlineMs;
}

/* ==================== EXAM LOBBY & 4-STATE MATRIX CARDS ==================== */
async function loadPublicMatrixExams(notify = false) {
  try {
    const asRaw = await fbRequest('assignments', 'GET', null, false);
    Object.values(asRaw || {}).forEach(a => {
      if (a && a.id) {
        ASSIGN_RESUBMIT_MAP[a.id] = !!a.allowEssayResubmit;
        ASSIGN_RESUBMIT_AT_MAP[a.id] = String(a.allowEssayResubmitAt || '');
      }
    });
    refreshAssignBannerResubmitBtn();
    const list = Object.values(asRaw || {})
      .filter(a => a && a.mode === 'MATRIX_BLUEPRINT' && a.matrixConfig && a.showInLobby !== false)
      .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    PUBLIC_MATRIX_EXAMS = list;
    renderPublicMatrixExamsLobby();
    if (notify) toast(list.length ? `🔄 Đã tải ${list.length} đề theo Ma trận của Giáo viên!` : 'ℹ️ Hiện chưa có đề Ma trận công khai nào từ GV.');
  } catch {
    if (notify) toast('⚠️ Chưa tải được danh sách đề Ma trận từ Firebase.');
  }
}

function findDraftForAssignment(assignId) {
  if (!assignId) return null;
  try {
    const raw = localStorage.getItem(EXAM_SAVE_KEY);
    if (raw) {
      const loc = JSON.parse(raw);
      if (loc && !loc.submitted && (loc.assignId === assignId || loc.matrixId === assignId)) {
        return { source: 'LOCAL', data: loc };
      }
    }
  } catch {}
  const key = slugKey(assignId).slice(0, 48);
  const cld = CLOUD_EXAM_DRAFTS?.[key];
  if (cld && cld.qOrder && computeRemainingExamSecs(cld) > 0) {
    return { source: 'CLOUD', examKey: key, data: cld };
  }
  return null;
}

function renderPublicMatrixExamsLobby() {
  const sec = document.getElementById('examLobbyMatrixSection');
  const grid = document.getElementById('examLobbyMatrixGrid');
  if (!sec || !grid) return;
  if (!PUBLIC_MATRIX_EXAMS.length) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';

  grid.innerHTML = PUBLIC_MATRIX_EXAMS.map((a, idx) => {
    const sm = a.summary || {};
    const dur = a.matrixConfig?.durationMin || 45;
    const _clsUp = normClassKey(stu.cls || '');
    const _pinNeeded = !!(_clsUp && rosterVerifyCache[_clsUp]?.pinRequired) && !isStudentPinAlreadyVerified(_clsUp, stu.name || '');
    const stuPreviewCode = (!_pinNeeded && stu.name && stu.name.trim().split(/\s+/).length >= 2 && a.matrixConfig?.uniqueMode !== 'REROLL')
      ? computeStudentExamSeed(a.id, stu.name, stu.cls || '10A1').examCode : '';

    const prevSub = findMatchingHistoryForAssignment(a.id);
    const activeDraft = !prevSub ? findDraftForAssignment(a.id) : null;
    const hasEssay = getResolvedEssayMetaForHistory(prevSub).length > 0 || Number(sm.cP4 || 0) > 0;
    const canResubOld = !!(prevSub && hasEssay && isResubmitOpenForHistoryAndAssign(prevSub, a));

    let statePill = `<span class="mx-state-pill mx-st-new">🆕 Chưa làm</span>`;
    let metaLine = _pinNeeded
      ? '🔐 Nhập Mã PIN 4 số khi vào thi để mở Mã đề riêng'
      : (stuPreviewCode ? `🔐 Mã đề riêng của em: <code>${esc(stuPreviewCode)}</code>` : '🔐 Tự động sinh Mã đề 4 chữ số riêng theo Họ tên');
    let actionsHtml = `<button class="btn btn-indigo btn-sm" style="width:100%;" onclick="startMatrixBlueprintExamByIdx(${idx})">🚀 Vào thi chính thức (${dur} phút)</button>`;

    if (canResubOld) {
      statePill = `<span class="mx-state-pill mx-st-resub">🔓 Mở bổ sung Tự luận</span>`;
      metaLine = `✅ Đã nộp ${prevSub.examCode ? '(' + esc(prevSub.examCode) + ') ' : ''}• Điểm hiện tại: <b>${Number(prevSub.score || 0).toFixed(2)}đ</b>`;
      actionsHtml = `
        <button class="btn btn-emerald btn-sm" style="width:100%;" onclick="openStudentEssayResubmitModal('${escJsAttr(prevSub.id)}')">📷 Nộp lại / Bổ sung Tự luận</button>
        <div class="btn-row" style="margin-top:6px;">
          <button class="btn btn-primary btn-sm" style="flex:1;" onclick="openExamReviewMode('${escJsAttr(prevSub.id)}')">👁️ Xem lại bài</button>
          <button class="btn btn-outline btn-sm" style="flex:1;" onclick="startMatrixPracticeRetry('${escJsAttr(a.id)}')">🔁 Ôn P1–P3</button>
        </div>`;
    } else if (prevSub) {
      const revTxt = prevSub.reviewStatus === 'REVIEWED' ? '👩‍🏫 Cô đã chấm' : (hasEssay ? '⏳ Chờ cô chấm TL' : '✅ Đã hoàn thành');
      statePill = `<span class="mx-state-pill mx-st-done">✅ Đã nộp • ${Number(prevSub.score || 0).toFixed(2)}đ</span>`;
      metaLine = `${prevSub.examCode ? `🔐 Mã <code>${esc(prevSub.examCode)}</code> • ` : ''}${revTxt}`;
      actionsHtml = `
        <div class="btn-row">
          <button class="btn btn-primary btn-sm" style="flex:1;" onclick="openExamReviewMode('${escJsAttr(prevSub.id)}')">👁️ Xem lại bài đã làm</button>
          <button class="btn btn-amber btn-sm" style="flex:1;" onclick="startMatrixPracticeRetry('${escJsAttr(a.id)}')" title="Luyện lại Phần I–III để ôn tập (ẩn nộp Tự luận, không ghi đè điểm chính thức)">🔁 Làm lại ôn tập</button>
        </div>`;
    } else if (activeDraft) {
      const rem = computeRemainingExamSecs(activeDraft.data);
      const mm = Math.floor(rem / 60), ss = rem % 60;
      statePill = `<span class="mx-state-pill mx-st-draft">⏳ Đang làm dở (${mm}p${ss}s)</span>`;
      metaLine = activeDraft.source === 'CLOUD' ? '☁️ Khôi phục bản nháp từ thiết bị khác!' : '💾 Bản nháp đang lưu trên thiết bị này';
      actionsHtml = activeDraft.source === 'LOCAL'
        ? `<button class="btn btn-amber btn-sm" style="width:100%;" onclick="resumeSavedExam()">▶️ Tiếp tục làm bài ngay</button>`
        : `<button class="btn btn-amber btn-sm" style="width:100%;" onclick="resumeCloudDraft('${escJsAttr(activeDraft.examKey)}')">☁️ Tiếp tục bài làm dở</button>`;
    }

    const antiLeakTag = a.answerPolicy === 'AFTER_DUE' && !a.answersUnlocked
      ? `<span class="tag t-TH" style="font-size:10px;" title="Đáp án chi tiết sẽ mở sau hạn nộp ${esc(a.due || '')}">🔒 ĐA mở sau hạn</span>` : '';

    return `<div class="mx-lobby-card">
      <div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:5px; flex-wrap:wrap; margin-bottom:5px;">
          ${statePill}
          <span class="tag t-mcq">${esc(a.cls || 'Khối 10')} • ${dur}p</span>
        </div>
        <strong style="color:var(--primary); font-size:14px;">${esc(a.title)}</strong>
        <div style="font-size:12px; color:var(--muted); margin-top:4px;">
          ${sm.totalQ || '?'} câu (TN:${sm.cP1 || 0} • Đ/S:${sm.cP2 || 0} • TLN:${sm.cP3 || 0} • TL:${sm.cP4 || 0}) ${a.due ? '• Hạn: ' + esc(a.due) : ''} ${antiLeakTag}
        </div>
        <div style="font-size:11.8px; color:var(--indigo); font-weight:700; margin-top:5px;">${metaLine}</div>
      </div>
      <div style="margin-top:6px;">${actionsHtml}</div>
    </div>`;
  }).join('');
}

function renderExamLobbyExtras() {
  const h = document.getElementById('examProfileHint');
  if (h) h.innerHTML = (stu.name && stu.cls)
    ? `👤 Thí sinh: <b>${esc(stu.name)}</b> – Lớp <b>${esc(stu.cls)}</b> (Đồng bộ đa thiết bị)`
    : `⚠️ Em hãy chọn Lớp & Họ tên ở Trang chủ trước khi vào thi!`;
  renderPublicMatrixExamsLobby();
  const box = document.getElementById('customExamChecks');
  if (box && !box.dataset.built) {
    box.dataset.built = '1';
    box.innerHTML = getVisibleLessons(false).map(l => {
      const cnt = (QUESTIONS_BY_LESSON.get(l.id) || []).length;
      if (!cnt) return '';
      return `<label style="display:inline-flex; align-items:center; gap:5px; background:var(--surface); padding:5px 10px; border-radius:8px; border:1px solid var(--border); font-size:12px; font-weight:700; cursor:pointer;">
        <input type="checkbox" class="ce-chk" value="${esc(l.id)}" ${['L2','L3','L5'].includes(l.id) ? 'checked' : ''}> ${esc(l.id)}: ${esc(l.name.split(':')[0])} (${cnt})
      </label>`;
    }).join('');
  }
}

/* ==================== AUTOSAVE (LOCAL + CLOUD DRAFT) ==================== */
function computeRemainingExamSecs(examObj) {
  if (!examObj) return 0;
  if (typeof examObj.endAtMs === 'number' && Number.isFinite(examObj.endAtMs)) {
    return Math.max(0, Math.ceil((examObj.endAtMs - Date.now()) / 1000));
  }
  return Math.max(0, Number(examObj.secsLeft || 0));
}
function checkSavedExamBanner() {
  const box = document.getElementById('examResumeBox');
  if (!box || activeExam) { if (box) box.style.display = 'none'; return; }
  try {
    const raw = localStorage.getItem(EXAM_SAVE_KEY);
    if (raw) {
      const saved = JSON.parse(raw);
      if (saved && !saved.submitted && !saved.reviewMode) {
        const rem = computeRemainingExamSecs(saved);
        box.style.display = 'flex';
        document.getElementById('examResumeMeta').textContent = `${saved.title} • Còn lại ${Math.floor(rem / 60)} phút ${rem % 60} giây${saved.hasIdbPhotos ? ' (📷 Đã bảo vệ ảnh TL)' : ''}.`;
        return;
      }
    }
  } catch {}
  // Check cloud drafts from another device
  const cloudDrafts = Object.values(CLOUD_EXAM_DRAFTS || {}).filter(d => d && d.qOrder && computeRemainingExamSecs(d) > 0);
  if (cloudDrafts.length) {
    const d = cloudDrafts.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0))[0];
    const rem = computeRemainingExamSecs(d);
    box.style.display = 'flex';
    document.getElementById('examResumeMeta').innerHTML = `☁️ <b>Từ thiết bị khác:</b> ${esc(d.title)} • Còn lại ${Math.floor(rem / 60)}p ${rem % 60}s <button class="btn btn-indigo btn-sm" style="margin-left:8px;" onclick="resumeCloudDraft('${escJsAttr(d.examKey)}')">☁️ Tiếp tục bài này</button>`;
    return;
  }
  box.style.display = 'none';
}
function saveExamAutosave() {
  if (!activeExam || activeExam.submitted || activeExam.reviewMode) return;
  const photos = activeExam.ans?.essayPhotos || [];
  const hasPhotos = photos.some(arr => Array.isArray(arr) && arr.length > 0);
  if (hasPhotos) VL10_IDB.set('exam_autosave_photos', photos);
  const copy = { ...activeExam, timerInt: null, hasIdbPhotos: hasPhotos };
  try {
    const raw = JSON.stringify(copy);
    if (raw.length > 450000 && copy.ans && copy.ans.essayPhotos) {
      localStorage.setItem(EXAM_SAVE_KEY, JSON.stringify({ ...copy, ans: { ...copy.ans, essayPhotos: copy.ans.essayPhotos.map(() => []) } }));
    } else localStorage.setItem(EXAM_SAVE_KEY, raw);
  } catch {
    try { localStorage.setItem(EXAM_SAVE_KEY, JSON.stringify({ ...copy, ans: { ...copy.ans, essayPhotos: (copy.ans?.essayPhotos || []).map(() => []) } })); } catch {}
  }
  if (!activeExam.practiceRetry) saveExamDraftToCloud(activeExam, false);
}
function discardSavedExam() {
  try {
    const saved = JSON.parse(localStorage.getItem(EXAM_SAVE_KEY) || 'null');
    if (saved) clearExamDraftFromCloud(saved.assignId || saved.matrixId || saved.title);
  } catch {}
  localStorage.removeItem(EXAM_SAVE_KEY);
  VL10_IDB.del('exam_autosave_photos');
  document.getElementById('examResumeBox').style.display = 'none';
  renderPublicMatrixExamsLobby();
  toast('🗑️ Đã xóa bản lưu đề thi cũ.');
}
async function resumeSavedExam() {
  try {
    const saved = JSON.parse(localStorage.getItem(EXAM_SAVE_KEY));
    if (!saved) return;
    if (saved.hasIdbPhotos && saved.ans) {
      const idbPhotos = await VL10_IDB.get('exam_autosave_photos');
      if (Array.isArray(idbPhotos) && idbPhotos.some(a => Array.isArray(a) && a.length)) saved.ans.essayPhotos = idbPhotos;
    }
    if (!saved.endAtMs) saved.endAtMs = Date.now() + Math.max(0, Number(saved.secsLeft || 0)) * 1000;
    saved.secsLeft = computeRemainingExamSecs(saved);
    document.getElementById('examResumeBox').style.display = 'none';
    startExamFromState(saved);
    toast('▶️ Đã khôi phục bài thi đúng thời gian thực!');
    if (saved.secsLeft <= 0) setTimeout(() => submitActiveExam(true), 600);
  } catch { discardSavedExam(); }
}
async function resumeCloudDraft(examKey) {
  const d = CLOUD_EXAM_DRAFTS?.[examKey];
  if (!d || !d.qOrder) { toast('⚠️ Bản nháp đám mây đã hết hạn hoặc đã được nộp!'); return; }
  const qsets = reconstructQsetsFromCompactOrder(d.qOrder);
  const rem = computeRemainingExamSecs(d);
  const state = {
    title: d.title, assignId: d.assignId || '', examCode: d.examCode || '', matrixId: d.matrixId || '',
    tfMode: d.tfMode || 'cv7991', answerPolicy: d.answerPolicy || 'IMMEDIATE', due: d.due || '',
    qsets,
    ans: {
      mcq: Array.isArray(d.ans?.mcq) ? d.ans.mcq : qsets.mcq.map(() => -1),
      tf: Array.isArray(d.ans?.tf) ? d.ans.tf : qsets.tf.map(() => [null, null, null, null]),
      sa: Array.isArray(d.ans?.sa) ? d.ans.sa : qsets.sa.map(() => ''),
      essayDrafts: Array.isArray(d.ans?.essayDrafts) ? d.ans.essayDrafts : qsets.essay.map(() => ''),
      essaySteps: Array.isArray(d.ans?.essaySteps) ? d.ans.essaySteps : qsets.essay.map(q => (q.rubric || []).map(() => false)),
      essayPhotos: qsets.essay.map(() => []),
      essayAiGrades: qsets.essay.map(() => null),
      essayTeacherReviews: qsets.essay.map(() => null)
    },
    submitted: false, reviewMode: false, practiceRetry: false,
    totalSecs: Number(d.totalSecs || 2700), secsLeft: rem, endAtMs: Number(d.endAtMs || (Date.now() + rem * 1000)),
    tabSwitches: 0, awaySeconds: 0, briefInterruptsP1: 0, briefInterruptsP2: 0,
    essayPhaseLocked: !!d.essayPhaseLocked, essayPhaseLockedAt: d.essayPhaseLockedAt || '',
    integrityEvents: [], deviceSessionId: getDeviceSessionId(), startedAt: Date.now(), timerInt: null
  };
  goTab('exam');
  startExamFromState(state);
  toast('☁️ Đã khôi phục bài thi đang làm dở từ Đám mây!');
  if (rem <= 0) setTimeout(() => submitActiveExam(true), 600);
}

/* ==================== LAUNCHERS: OFFICIAL, RANDOM, MATRIX, PRACTICE RETRY, REVIEW MODE ==================== */
function startOfficialExam(num, assignId = '') {
  const srcName = `Đề CK1 #0${num}`;
  const sub = getExamEligibleQuestions(QUESTIONS.filter(q => q.source === srcName));
  launchExam(`ĐỀ THI THỬ CHÍNH THỨC SỐ 0${num} (MÃ 10${num})`, {
    mcq: sub.filter(q => q.type === 'mcq').map(cloneObj),
    tf: sub.filter(q => q.type === 'tf').map(cloneObj),
    sa: sub.filter(q => q.type === 'sa').map(cloneObj),
    essay: sub.filter(q => q.type === 'essay').map(cloneObj)
  }, 45 * 60, assignId);
}
function buildMatrixExamSets(lessonFilter = null) {
  const eligible = getExamEligibleQuestions(QUESTIONS);
  const visSet = new Set(getVisibleLessons(true).map(l => l.id));
  const basePool = lessonFilter
    ? eligible.filter(q => lessonFilter.includes(q.lessonId))
    : eligible.filter(q => visSet.has(q.lessonId));
  const srcPool = basePool.length >= 15 ? basePool : eligible;
  const pick = (lid, type, level, n) => {
    let pool = srcPool.filter(q => (!lid || q.lessonId === lid) && q.type === type && (!level || q.level === level));
    if (pool.length < n) pool = srcPool.filter(q => (!lid || q.lessonId === lid) && q.type === type);
    return shuffleArr(pool).slice(0, n).map(q => {
      const c = cloneObj(q);
      if (c.type === 'mcq' && c.options?.length === 4) {
        const ord = shuffleArr([0, 1, 2, 3]);
        c.options = ord.map(i => q.options[i]);
        c.optOrder = ord;
      }
      return c;
    });
  };
  if (lessonFilter || (stu.selectedSemester && stu.selectedSemester !== 'HK1')) {
    return {
      mcq: pick(null, 'mcq', null, 12),
      tf: pick(null, 'tf', null, 2),
      sa: pick(null, 'sa', null, 4),
      essay: pick(null, 'essay', null, Math.min(3, srcPool.filter(q => q.type === 'essay').length))
    };
  }
  return {
    mcq: [...pick('L1','mcq','NB',2), ...pick('L2','mcq','NB',2), ...pick('L3','mcq','NB',1), ...pick('L3','mcq','TH',1), ...pick('L4','mcq','NB',1), ...pick('L5','mcq','NB',1), ...pick('L6','mcq','NB',1), ...pick('L7','mcq','NB',1), ...pick('L7','mcq','TH',1), ...pick('L8','mcq',null,1)],
    tf: [...pick('L5','tf',null,1), ...pick('L8','tf',null,1)],
    sa: [...pick('L2','sa',null,1), ...pick('L3','sa',null,1), ...pick('L7','sa',null,1), ...pick('L8','sa',null,1)],
    essay: [...pick('L5','essay',null,1), ...pick('L6','essay',null,1), ...pick('L8','essay',null,1)]
  };
}
function startRandomMatrixExam(assignId = '') {
  const code = 200 + Math.floor(Math.random() * 799);
  launchExam(`ĐỀ THI THỬ NGẪU NHIÊN MA TRẬN (MÃ ${code})`, buildMatrixExamSets(null), 45 * 60, assignId);
}
function startCustomLessonsExam(overrideLessons = null, overrideTitle = null, assignId = '') {
  const chosen = overrideLessons || Array.from(document.querySelectorAll('.ce-chk:checked')).map(c => c.value);
  if (!chosen.length) { toast('⚠️ Em hãy chọn ít nhất 1 chuyên đề!'); return; }
  launchExam(overrideTitle || `ĐỀ GHÉP CHUYÊN ĐỀ (${chosen.join(' + ')})`, buildMatrixExamSets(chosen), 25 * 60, assignId);
}

function startMatrixBlueprintExamByIdx(idx) {
  const a = PUBLIC_MATRIX_EXAMS[idx];
  if (a) startMatrixBlueprintExam(a, false);
}
function startMatrixPracticeRetry(assignId) {
  const a = PUBLIC_MATRIX_EXAMS.find(x => x && x.id === assignId) || (activeAssignment?.id === assignId ? activeAssignment : null);
  if (!a || !a.matrixConfig) { toast('⚠️ Không tìm thấy cấu trúc Ma trận của đề này!'); return; }
  startMatrixBlueprintExam(a, true);
}

async function startMatrixBlueprintExam(assignObj, isPracticeRetry = false) {
  if (!assignObj || !assignObj.matrixConfig) { toast('⚠️ Đề Ma trận không hợp lệ!'); return; }
  const prevSub = findMatchingHistoryForAssignment(assignObj.id);
  if (!isPracticeRetry && prevSub) {
    if (getResolvedEssayMetaForHistory(prevSub).length > 0 && isResubmitOpenForHistoryAndAssign(prevSub, assignObj)) {
      openStudentEssayResubmitModal(prevSub.id);
      toast('🔓 Đã mở đúng bài Tự luận của đề em đã nộp (khóa cứng P1–P3)!');
      return;
    }
    const wantRetry = await uiConfirm(
      `✅ Em đã nộp chính thức đề "${assignObj.title}" (${Number(prevSub.score || 0).toFixed(2)}đ).\n\n• Bấm [Làm lại để ôn tập] để luyện lại Phần I–III (ẩn chức năng nộp Tự luận, KHÔNG ghi đè điểm chính thức).\n• Hoặc bấm [Hủy] để xem lại bài em đã nộp.`,
      { title: '🔁 Chế độ Ôn tập lại đề đã nộp', okText: 'Làm lại để ôn tập', cancelText: 'Hủy' }
    );
    if (!wantRetry) return;
    isPracticeRetry = true;
  }

  const nm = formatVietnameseName(stu.name || '');
  const cls = normClassKey(stu.cls || '');
  if (!cls || !nm || nm.split(/\s+/).length < 2) {
    toast('⚠️ Em hãy chọn Lớp & Họ tên đầy đủ ở Trang chủ trước khi vào làm bài!');
    goTab('home');
    document.getElementById('stuNameInput')?.focus();
    return;
  }
  if (!isPracticeRetry) {
    const pinGate = await ensureStudentPinVerified(cls, nm);
    if (!pinGate.ok) return;
  }

  const cfg = assignObj.matrixConfig;
  const salt = (isPracticeRetry || cfg.uniqueMode === 'REROLL') ? ('R_' + Date.now()) : '';
  const { examCode, qsets } = generateUniqueStudentMatrixExam(cfg, assignObj.id, nm, cls, salt);
  if (isPracticeRetry) {
    // ẨN HOÀN TOÀN PHẦN IV TỰ LUẬN khi học sinh làm lại để ôn tập (chỉ mở khi GV mở quyền nộp lại!)
    qsets.essay = [];
  }
  const durSecs = Math.max(600, (Number(cfg.durationMin) || 45) * 60);
  const fullTitle = isPracticeRetry ? `[ÔN TẬP P1–P3] ${assignObj.title} (${examCode})` : `${assignObj.title} (${examCode})`;
  await launchExam(fullTitle, qsets, durSecs, assignObj.id, {
    examCode, matrixId: assignObj.id, tfMode: cfg.tfMode || 'cv7991',
    answerPolicy: assignObj.answerPolicy || 'IMMEDIATE',
    due: assignObj.due || '',
    practiceRetry: isPracticeRetry
  });
  toast(isPracticeRetry
    ? `🧪 Đã mở chế độ Ôn tập Phần I–III (không ghi đè điểm chính thức, ẩn nộp Tự luận)!`
    : `🔐 Đã cấp Mã đề riêng ${examCode} theo đúng Ma trận cho ${nm}!`);
}

/* ==================== V8 PROMAX: READ-ONLY EXAM REVIEW MODE (CROSS-DEVICE) ==================== */
async function openExamReviewMode(histId) {
  const h = (stu.examHistory || []).find(x => x && x.id === histId);
  if (!h) { toast('⚠️ Không tìm thấy bài thi này trong lịch sử!'); return; }

  toast('⏳ Đang tải lại trọn vẹn đề thi, bài làm & chấm đỏ từ Đám mây...');
  let snap = await fetchExamSnapshotForReview(h);
  let qsets = null;
  let ans = null;

  if (snap && snap.qOrder) {
    qsets = reconstructQsetsFromCompactOrder(snap.qOrder);
    ans = {
      mcq: Array.isArray(snap.ans?.mcq) ? snap.ans.mcq : qsets.mcq.map(() => -1),
      tf: Array.isArray(snap.ans?.tf) ? snap.ans.tf : qsets.tf.map(() => [null, null, null, null]),
      sa: Array.isArray(snap.ans?.sa) ? snap.ans.sa : qsets.sa.map(() => ''),
      essayDrafts: Array.isArray(snap.ans?.essayDrafts) ? snap.ans.essayDrafts : qsets.essay.map(() => ''),
      essaySteps: Array.isArray(snap.ans?.essaySteps) ? snap.ans.essaySteps : qsets.essay.map(q => (q.rubric || []).map(() => false)),
      essayPhotos: qsets.essay.map(() => []),
      essayAiGrades: qsets.essay.map(() => null),
      essayTeacherReviews: qsets.essay.map(() => null)
    };
  } else {
    // Graceful fallback for legacy v7.9 records without exam_snapshots
    const offM = String(h.title || '').match(/(?:MÃ\s*10([1-5])|SỐ\s*0?([1-5]))/i);
    if (offM) {
      const srcName = `Đề CK1 #0${offM[1] || offM[2]}`;
      const sub = QUESTIONS.filter(q => q.source === srcName);
      qsets = {
        mcq: sub.filter(q => q.type === 'mcq').map(cloneObj),
        tf: sub.filter(q => q.type === 'tf').map(cloneObj),
        sa: sub.filter(q => q.type === 'sa').map(cloneObj),
        essay: sub.filter(q => q.type === 'essay').map(cloneObj)
      };
    } else if (h.assignId) {
      const aObj = PUBLIC_MATRIX_EXAMS.find(x => x && x.id === h.assignId);
      if (aObj?.matrixConfig && aObj.matrixConfig.uniqueMode !== 'REROLL' && stu.name && stu.cls) {
        qsets = generateUniqueStudentMatrixExam(aObj.matrixConfig, aObj.id, stu.name, stu.cls, '').qsets;
      }
    }
    if (!qsets) {
      openStudentReviewModal(histId);
      toast('ℹ️ Bài nộp cũ trước bản v8 chưa có bản chụp câu hỏi — đã mở Phiếu kết quả & Nhận xét GV!');
      return;
    }
    ans = {
      mcq: qsets.mcq.map(q => (h.itemChoices && typeof h.itemChoices[q.id] === 'number') ? h.itemChoices[q.id] : -1),
      tf: qsets.tf.map(() => [null, null, null, null]),
      sa: qsets.sa.map(() => ''),
      essayDrafts: qsets.essay.map((_, i) => h.essayDataMeta?.[i]?.draft || ''),
      essaySteps: qsets.essay.map(q => (q.rubric || []).map(() => false)),
      essayPhotos: qsets.essay.map(() => []),
      essayAiGrades: qsets.essay.map((_, i) => h.essayDataMeta?.[i]?.aiGrade || null),
      essayTeacherReviews: qsets.essay.map((_, i) => h.essayReviews?.[i] || null)
    };
  }

  // Pull teacher official review + raw & red-pen annotated photos from Firebase
  const cKey = slugKey(normClassKey(h.studentClass || stu.cls || '10A1')).toUpperCase();
  const [revData, photoBundle] = await Promise.all([
    h.reviewCode ? fbRequest(`essay_reviews/${encodeURIComponent(h.reviewCode)}`, 'GET', null, false).catch(() => null) : Promise.resolve(null),
    fbRequest(`essay_photos/${encodeURIComponent(cKey)}/${encodeURIComponent(h.id)}`, 'GET', null, false).catch(() => null)
  ]);

  if (photoBundle && typeof photoBundle === 'object') {
    if (photoBundle.raw) {
      qsets.essay.forEach((_, i) => {
        if (Array.isArray(photoBundle.raw[String(i)])) ans.essayPhotos[i] = photoBundle.raw[String(i)];
      });
    }
  }
  if (revData && typeof revData === 'object') {
    if (Array.isArray(revData.essayReviews)) {
      revData.essayReviews.forEach((rv, i) => { if (i < qsets.essay.length) ans.essayTeacherReviews[i] = rv; });
      h.essayReviews = revData.essayReviews;
    }
    if (revData.status === 'REVIEWED') {
      h.reviewStatus = 'REVIEWED';
      h.p4 = Number(revData.p4 ?? h.p4);
      h.score = Number(revData.totalScore ?? h.score);
      h.teacherComment = revData.overallComment || h.teacherComment || '';
      h.reviewedAt = revData.reviewedAt || h.reviewedAt || '';
      saveStu(false);
    }
  } else if (Array.isArray(h.essayReviews) && h.essayReviews.length) {
    h.essayReviews.forEach((rv, i) => { if (i < qsets.essay.length) ans.essayTeacherReviews[i] = rv; });
  }
  // Attach annotated photos from essay_photos/{cKey}/{subId}/annotated if missing on review object
  if (photoBundle?.annotated && typeof photoBundle.annotated === 'object') {
    qsets.essay.forEach((_, i) => {
      const rv = ans.essayTeacherReviews[i] || (ans.essayTeacherReviews[i] = { teacherScore: Number(h.p4 || 0), teacherComment: '' });
      if (!Array.isArray(rv.annotatedPhotos) || !rv.annotatedPhotos.length) {
        const list = [];
        Object.entries(photoBundle.annotated).forEach(([k, url]) => {
          const m = k.match(/^(\d+)_(\d+)$/);
          if (m && Number(m[1]) === i && url) list.push({ page: Number(m[2]) + 1, dataUrl: url });
        });
        if (list.length) rv.annotatedPhotos = list.sort((a, b) => a.page - b.page);
      }
    });
  }

  const reviewState = {
    title: h.title || snap?.title || 'Xem lại bài thi',
    assignId: h.assignId || snap?.assignId || '',
    examCode: h.examCode || snap?.examCode || '',
    matrixId: h.matrixId || snap?.matrixId || '',
    tfMode: snap?.tfMode || 'cv7991',
    answerPolicy: snap?.answerPolicy || 'IMMEDIATE',
    due: snap?.due || '',
    historyId: h.id,
    reviewCode: h.reviewCode || '',
    qsets, ans,
    submitted: true,
    reviewMode: true,
    practiceRetry: false,
    cloudSynced: h.cloudSynced !== false,
    photosSynced: true,
    teacherComment: h.teacherComment || '',
    reviewStatus: h.reviewStatus || '',
    reviewedAt: h.reviewedAt || '',
    submittedDateStr: h.date || (snap?.submittedAt ? new Date(snap.submittedAt).toLocaleString('vi-VN') : ''),
    savedScores: { total: Number(h.score || 0), p1: Number(h.p1 || 0), p2: Number(h.p2 || 0), p3: Number(h.p3 || 0), p4: Number(h.p4 || 0) },
    savedNlPct: h.nlPct || snap?.nlPct || { NL1: 0, NL2: 0, NL3: 0 },
    savedErrCounts: h.errCounts || snap?.errCounts || {},
    savedWrongIds: h.wrongIds || snap?.wrongIds || [],
    integrityEvents: h.integrityEvents || [],
    tabSwitches: Number(h.tabSwitches || 0),
    awaySeconds: Number(h.awaySeconds || 0),
    totalSecs: 0, secsLeft: 0, timerInt: null
  };

  goTab('exam');
  if (activeExam?.timerInt) clearInterval(activeExam.timerInt);
  releaseExamWakeLock();
  activeExam = reviewState;
  document.getElementById('examResumeBox').style.display = 'none';
  document.getElementById('examLobby').style.display = 'none';
  const arena = document.getElementById('examArena');
  arena.style.display = 'block';
  arena.classList.remove('exam-noselect');
  document.getElementById('btnSubmitExam').style.display = 'none';
  document.getElementById('btnEnterEssayPhase').style.display = 'none';
  document.getElementById('btnPrintExam').style.display = 'inline-flex';
  const preBar = document.getElementById('examPreNoticeBar'); if (preBar) preBar.style.display = 'none';
  document.getElementById('activeExamTitle').textContent = '📖 XEM LẠI: ' + activeExam.title;
  const codeChip = document.getElementById('activeExamCodeChip');
  if (codeChip) {
    if (activeExam.examCode) { codeChip.style.display = 'inline-block'; codeChip.textContent = '🔐 MÃ ĐỀ: ' + activeExam.examCode; }
    else codeChip.style.display = 'none';
  }
  const tDisp = document.getElementById('examTimerDisp');
  if (tDisp) { tDisp.textContent = 'XEM LẠI'; tDisp.classList.remove('urgent'); }
  updateIntegrityChip();
  renderExamModeBanner();
  renderExamQuestions();
  renderExamResultBanner({
    ...reviewState.savedScores,
    nlPct: reviewState.savedNlPct,
    errCounts: reviewState.savedErrCounts,
    wrongIds: reviewState.savedWrongIds,
    weakLessons: [...new Set((reviewState.savedWrongIds || []).map(id => QUESTION_MAP.get(id)?.lessonId).filter(Boolean))]
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });
  toast('📖 Đã mở lại nguyên trạng bài em đã làm (chế độ chỉ đọc)!');
}

/* ==================== LAUNCH & ACTIVE EXAM ENGINE ==================== */
async function launchExam(title, qsets, totalSecs = 2700, assignId = '', extraMeta = null) {
  const isPracticeRetry = !!extraMeta?.practiceRetry;
  const nm = formatVietnameseName(stu.name || '');
  const cls = normClassKey(stu.cls || '');
  if (!cls || !nm || nm.split(/\s+/).length < 2) {
    toast('⚠️ Em hãy chọn Lớp & nhập đầy đủ Họ và tên ở Trang chủ trước khi vào phòng thi!');
    goTab('home');
    document.getElementById('stuNameInput')?.focus();
    return;
  }
  let pinVerified = false;
  if (!isPracticeRetry) {
    const vRes = await verifyStudentNameZeroPII(false);
    if (vRes && vRes.state === 'MISMATCH') {
      const okProceed = await uiConfirm(
        `⚠️ Tên "${nm}" chưa khớp với Sổ danh sách lớp ${cls}!\n\n• Bấm [Hủy] để quay về Trang chủ chọn đúng tên trong sổ lớp.\n• Bấm [Đồng ý] nếu em chắc chắn đã gõ đúng và muốn vào thi ngay.`,
        { title: '⚠️ Kiểm tra tên trước khi thi' }
      );
      if (!okProceed) { stu.profileLocked = false; goTab('home'); applyProfileLockUI(); return; }
    }
    const pinGate = await ensureStudentPinVerified(cls, nm);
    if (!pinGate.ok) return;
    pinVerified = !!pinGate.pinVerified;
  }

  const state = {
    title, assignId, pinVerified,
    examCode: extraMeta?.examCode || '',
    matrixId: extraMeta?.matrixId || '',
    tfMode: extraMeta?.tfMode || document.getElementById('examTfMode')?.value || 'cv7991',
    answerPolicy: extraMeta?.answerPolicy || 'IMMEDIATE',
    due: extraMeta?.due || '',
    practiceRetry: isPracticeRetry,
    reviewMode: false,
    qsets,
    ans: {
      mcq: qsets.mcq.map(() => -1),
      tf: qsets.tf.map(() => [null, null, null, null]),
      sa: qsets.sa.map(() => ''),
      essayDrafts: qsets.essay.map(() => ''),
      essaySteps: qsets.essay.map(q => (q.rubric || []).map(() => false)),
      essayPhotos: qsets.essay.map(() => []),
      essayAiGrades: qsets.essay.map(() => null),
      essayTeacherReviews: qsets.essay.map(() => null)
    },
    submitted: false,
    totalSecs, secsLeft: totalSecs, endAtMs: Date.now() + totalSecs * 1000,
    tabSwitches: 0, awaySeconds: 0, briefInterruptsP1: 0, briefInterruptsP2: 0,
    essayPhaseLocked: (qsets.mcq.length + qsets.tf.length + qsets.sa.length) === 0 && qsets.essay.length > 0,
    essayPhaseLockedAt: ((qsets.mcq.length + qsets.tf.length + qsets.sa.length) === 0 && qsets.essay.length > 0) ? new Date().toISOString() : '',
    integrityEvents: [], deviceSessionId: getDeviceSessionId(), startedAt: Date.now(),
    serverExamToken: '', serverVerified: false, serverReceipt: '', serverResult: null, timerInt: null
  };

  if (!isPracticeRetry && EXAM_SERVER_CFG.enabled && EXAM_SERVER_CFG.url) {
    const qMeta = [
      ...qsets.mcq.map(q => ({ id: q.id, type: 'mcq', optOrder: q.optOrder || null })),
      ...qsets.tf.map(q => ({ id: q.id, type: 'tf', stmtOrder: q.stmtOrder || null })),
      ...qsets.sa.map(q => ({ id: q.id, type: 'sa' })),
      ...qsets.essay.map(q => ({ id: q.id, type: 'essay', points: Number(q.points || 1) }))
    ];
    try {
      const sRes = await fetch(`${EXAM_SERVER_CFG.url}/api/exam/start`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentName: nm, studentClass: cls, examCode: state.examCode, matrixId: state.matrixId, tfMode: state.tfMode, title, totalSecs, qMeta })
      });
      const sData = await sRes.json();
      if (!sRes.ok || !sData.ok) throw new Error(sData.error || 'Không cấp được token phiên thi');
      state.serverExamToken = sData.examToken;
      state.startedAt = sData.startedAtServer || Date.now();
      toast('🛡️ Phiên thi đã được đóng dấu thời gian trên Máy chủ Cấp 2!');
    } catch (e) {
      if (EXAM_SERVER_CFG.strictMode) { toast('🔒 Chế độ thi nghiêm ngặt yêu cầu kết nối Máy chủ Khảo thí: ' + e.message); return; }
      toast('⚠️ Chưa kết nối được Máy chủ Cấp 2 (chạy chế độ cục bộ): ' + e.message);
    }
  }
  startExamFromState(state);
}

function renderExamModeBanner() {
  const el = document.getElementById('examModeBanner');
  if (!el) return;
  if (!activeExam) { el.style.display = 'none'; return; }
  if (activeExam.reviewMode) {
    const reveal = shouldRevealExamAnswers(activeExam);
    el.style.display = 'flex';
    el.className = 'exam-mode-banner exam-mode-review';
    el.innerHTML = `
      <div>
        <b>📖 CHẾ ĐỘ XEM LẠI BÀI ĐÃ NỘP (CHỈ ĐỌC)</b>
        <div style="font-size:12.2px; color:var(--muted); margin-top:2px;">
          Nộp lúc: <b>${esc(activeExam.submittedDateStr || '—')}</b>${activeExam.examCode ? ` • Mã đề: <code>${esc(activeExam.examCode)}</code>` : ''}
          ${!reveal ? ` • <b style="color:var(--amber);">🔒 Đáp án đúng P1–P3 sẽ mở sau hạn nộp (${esc(activeExam.due || 'khi GV mở')})</b>` : ' • ✅ Đang hiển thị đủ bài chọn, đáp án & nhận xét'}
        </div>
      </div>
      <div class="btn-row">
        ${activeExam.assignId ? `<button class="btn btn-amber btn-sm" onclick="startMatrixPracticeRetry('${escJsAttr(activeExam.assignId)}')">🔁 Làm lại để ôn tập (P1–P3)</button>` : ''}
        <button class="btn btn-outline btn-sm" onclick="exitExamLobby()">← Về Sảnh thi</button>
      </div>`;
  } else if (activeExam.practiceRetry) {
    el.style.display = 'flex';
    el.className = 'exam-mode-banner exam-mode-retry';
    el.innerHTML = `
      <div>
        <b>🧪 CHẾ ĐỘ LÀM LẠI ĐỂ ÔN TẬP (PHẦN I–III)</b>
        <div style="font-size:12.2px; margin-top:2px;">
          Đã <b>ẩn chức năng nộp Tự luận</b> (chỉ mở khi GV bật quyền nộp lại). Kết quả lượt ôn tập này <b>KHÔNG ghi đè điểm chính thức</b> đã nộp cho Cô giáo!
        </div>
      </div>
      <span class="tag t-TH">Không ghi đè điểm</span>`;
  } else {
    el.style.display = 'none';
  }
}

function startExamFromState(state) {
  if (activeExam?.timerInt) clearInterval(activeExam.timerInt);
  activeExam = state;
  _examInitWidth = window.innerWidth; _examBaseDPR = window.devicePixelRatio || 1;
  _examBaseOuterW = window.outerWidth || window.innerWidth; _examBaseOuterH = window.outerHeight || window.innerHeight;
  _examBaseDW = Math.max(0, _examBaseOuterW - window.innerWidth); _examBaseDH = Math.max(0, _examBaseOuterH - window.innerHeight);
  _devtoolsCurrentlyOpen = false; _lastUserInputAt = Date.now(); _examHiddenAt = 0; _examBlurAt = 0; _cameraGraceUses = {}; _examCloudLogCount = 0;

  document.getElementById('examResumeBox').style.display = 'none';
  document.getElementById('examLobby').style.display = 'none';
  const arena = document.getElementById('examArena');
  arena.style.display = 'block';
  arena.classList.toggle('exam-noselect', isOfficialExamLive());
  document.getElementById('examResultBanner').style.display = 'none';
  document.getElementById('btnSubmitExam').style.display = 'inline-flex';
  document.getElementById('btnSubmitExam').textContent = activeExam.practiceRetry ? '✅ Chấm bài ôn tập' : '✅ Nộp bài';
  document.getElementById('btnPrintExam').style.display = 'none';
  document.getElementById('activeExamTitle').textContent = activeExam.title;
  const codeChip = document.getElementById('activeExamCodeChip');
  if (codeChip) {
    if (activeExam.examCode) { codeChip.style.display = 'inline-block'; codeChip.textContent = '🔐 MÃ ĐỀ: ' + activeExam.examCode; }
    else codeChip.style.display = 'none';
  }
  const preBar = document.getElementById('examPreNoticeBar');
  if (preBar) preBar.style.display = isOfficialExamLive() ? 'flex' : 'none';

  renderExamModeBanner();
  updateIntegrityChip();
  updateEssayPhaseUI();
  renderExamQuestions();
  updateExamTimerUI();
  saveExamAutosave();
  requestExamWakeLock();

  if (!activeExam.endAtMs) activeExam.endAtMs = Date.now() + Math.max(0, Number(activeExam.secsLeft || activeExam.totalSecs || 2700)) * 1000;
  activeExam.secsLeft = computeRemainingExamSecs(activeExam);
  updateExamTimerUI();
  let _saveTick = 0;
  activeExam.timerInt = setInterval(() => {
    if (!activeExam || activeExam.submitted || activeExam.reviewMode) return;
    activeExam.secsLeft = computeRemainingExamSecs(activeExam);
    updateExamTimerUI();
    _saveTick++;
    if (_saveTick % 5 === 0) saveExamAutosave();
    if (activeExam.secsLeft <= 0) { clearInterval(activeExam.timerInt); submitActiveExam(true); }
  }, 1000);
}

function updateIntegrityChip() {
  const el = document.getElementById('examIntegrityChip');
  if (!el || !activeExam) return;
  if (activeExam.reviewMode) { el.textContent = '📖 Chế độ Xem lại'; el.className = 'tag t-comp'; return; }
  if (activeExam.practiceRetry) { el.textContent = '🧪 Ôn tập tự luyện'; el.className = 'tag t-TH'; return; }
  const n = activeExam.tabSwitches || 0, aw = activeExam.awaySeconds || 0;
  const sc = computeIntegrityScoreFromEvents(activeExam.integrityEvents || [], { examOnly: true });
  el.textContent = `🛡️ Trung thực: ${sc}% • Rời tab: ${n}${aw ? ' (' + aw + 's)' : ''}`;
  el.className = sc < 60 ? 'tag t-VD' : (sc < 90 ? 'tag t-TH' : 'tag t-essay');
}
function getObjectiveProgress() {
  if (!activeExam?.qsets) return { done: 0, total: 0, pct: 100, missMcq: 0, missTf: 0, missSa: 0 };
  const { mcq, tf, sa } = activeExam.qsets;
  const total = mcq.length + tf.length + sa.length;
  const doneMcq = (activeExam.ans.mcq || []).filter(v => v >= 0).length;
  const doneTf = (activeExam.ans.tf || []).filter(arr => Array.isArray(arr) && arr.every(v => v !== null)).length;
  const doneSa = (activeExam.ans.sa || []).filter(v => String(v || '').trim().length > 0).length;
  const done = doneMcq + doneTf + doneSa;
  return { done, total, pct: total > 0 ? Math.round((done * 100) / total) : 100, missMcq: mcq.length - doneMcq, missTf: tf.length - doneTf, missSa: sa.length - doneSa };
}
function updateEssayPhaseUI() {
  const btn = document.getElementById('btnEnterEssayPhase');
  const chip = document.getElementById('examPhaseChip');
  const banner = document.getElementById('examEssayPhaseBanner');
  if (!activeExam) { if (btn) btn.style.display = 'none'; if (chip) chip.style.display = 'none'; return; }
  const hasEssay = (activeExam.qsets?.essay?.length || 0) > 0 && !activeExam.practiceRetry;
  const objProg = getObjectiveProgress();
  const locked = !!activeExam.essayPhaseLocked;
  const sub = !!activeExam.submitted || !!activeExam.reviewMode;
  if (!hasEssay || sub) {
    if (btn) btn.style.display = 'none';
    if (chip) chip.style.display = (locked && !activeExam.reviewMode) ? 'inline-block' : 'none';
    return;
  }
  if (locked) {
    if (btn) btn.style.display = 'none';
    if (chip) { chip.style.display = 'inline-block'; chip.textContent = '📝 Pha 2: Tự luận'; }
  } else {
    if (chip) chip.style.display = 'none';
    if (btn) {
      btn.style.display = 'inline-flex';
      btn.className = objProg.pct >= 100 ? 'btn btn-emerald btn-sm' : (objProg.pct >= 80 ? 'btn btn-amber btn-sm' : 'btn btn-ghost btn-sm');
      btn.textContent = objProg.pct >= 100 ? '📝 Chốt P1–P3 sang Tự luận (100%)' : (objProg.pct >= 80 ? `🔓 Chốt P1–P3 (${objProg.pct}%)` : `🔒 Xong P1–P3 (${objProg.done}/${objProg.total})`);
    }
  }
  if (banner) {
    if (locked) {
      banner.className = 'phase-banner locked';
      banner.innerHTML = `<div><b style="color:var(--emerald);">✅ ĐANG Ở PHA 2: CHẾ ĐỘ LÀM TỰ LUẬN</b><div style="font-size:12.2px; margin-top:2px;">Phần I–III đã khóa an toàn. Miễn trừ 90s chụp ảnh, tự khóa màn hình khi viết nháp &amp; ân hạn cuộc gọi ngắn (&lt;60s).</div></div><span class="phase-locked-tag">🛡️ Nới tay Tự luận: BẬT</span>`;
    } else {
      banner.className = 'phase-banner';
      const btnCls = objProg.pct >= 100 ? 'btn-emerald' : (objProg.pct >= 80 ? 'btn-amber' : 'btn-ghost');
      banner.innerHTML = `<div style="flex:1; min-width:220px;"><b style="color:var(--primary);">🔐 Chế độ Khảo thí 2 Pha (Chống trừ oan khi viết giấy Tự luận)</b><div style="font-size:12.2px; color:var(--muted); margin-top:2px;">Hoàn thành ≥80% Phần I–III (${objProg.done}/${objProg.total} câu), sau đó chốt khóa để kích hoạt chế độ nới tay viết giấy &amp; chụp ảnh!</div></div><button type="button" class="btn ${btnCls} btn-sm" onclick="activateEssayPhase()">📝 Chốt P1–P3 sang Tự luận</button>`;
    }
  }
}
async function activateEssayPhase() {
  if (!isOfficialExamLive() || activeExam.essayPhaseLocked) return;
  const objProg = getObjectiveProgress();
  if (objProg.total > 0 && objProg.pct < 80) { toast(`🔒 Em cần hoàn thành ít nhất 80% Phần I–III (${objProg.done}/${objProg.total}) trước khi chốt!`); return; }
  const ok = await uiConfirm(`Xác nhận CHỐT KHÓA Phần I–III (${objProg.done}/${objProg.total} câu) và chuyển sang Pha 2 Tự luận?\n\nSau khi chốt sẽ không sửa lại P1–P3, đổi lại được nới tay tối đa khi viết giấy và chụp ảnh!`, { title: '📝 Chốt P1–P3 sang Tự luận' });
  if (!ok) return;
  activeExam.essayPhaseLocked = true;
  activeExam.essayPhaseLockedAt = new Date().toISOString();
  recordIntegrityEvent('ESSAY_PHASE_STARTED', `Chốt Phần I–III (${objProg.done}/${objProg.total})`, false);
  requestExamWakeLock();
  updateEssayPhaseUI(); renderExamQuestions(); saveExamAutosave(); saveExamDraftToCloud(activeExam, true);
  toast('📝 Đã bật chế độ Pha 2 Tự luận! Em cứ yên tâm viết giấy & chụp ảnh.');
  document.getElementById('ex-es-0')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function updateExamTimerUI() {
  if (!activeExam || activeExam.reviewMode) return;
  const m = Math.floor(Math.max(0, activeExam.secsLeft) / 60), s = Math.max(0, activeExam.secsLeft) % 60;
  const el = document.getElementById('examTimerDisp');
  if (el) { el.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`; el.classList.toggle('urgent', activeExam.secsLeft <= 300); }
}
function renderExamNavDots() {
  if (!activeExam?.qsets) return;
  const { mcq, tf, sa, essay } = activeExam.qsets;
  let html = '';
  mcq.forEach((_, i) => html += `<button class="nav-dot ${activeExam.ans.mcq[i] >= 0 ? 'done' : ''}" onclick="scrollToEl('ex-mcq-${i}')">${i + 1}</button>`);
  tf.forEach((_, i) => html += `<button class="nav-dot ${(activeExam.ans.tf[i] || []).every(x => x !== null) ? 'done' : ''}" onclick="scrollToEl('ex-tf-${i}')">Đ${i + 1}</button>`);
  sa.forEach((_, i) => html += `<button class="nav-dot ${String(activeExam.ans.sa[i] || '').trim() ? 'done' : ''}" onclick="scrollToEl('ex-sa-${i}')">N${i + 1}</button>`);
  if (!activeExam.practiceRetry) {
    essay.forEach((_, i) => html += `<button class="nav-dot ${(String(activeExam.ans.essayDrafts[i] || '').trim() || (activeExam.ans.essayPhotos?.[i]?.length > 0) || (activeExam.ans.essaySteps[i] || []).some(Boolean)) ? 'done' : ''}" onclick="scrollToEl('ex-es-${i}')">T${i + 1}</button>`);
  }
  document.getElementById('examNavDots').innerHTML = html;
}
function selectExamMCQ(i, oi) {
  if (!activeExam || activeExam.submitted || activeExam.reviewMode) return;
  if (activeExam.essayPhaseLocked) { toast('🔒 Phần I–III đã được chốt khóa!'); return; }
  activeExam.ans.mcq[i] = oi;
  document.querySelectorAll(`#ex-mcq-${i} .opt-btn`).forEach((b, idx) => b.classList.toggle('selected', idx === oi));
  renderExamNavDots(); updateEssayPhaseUI(); saveExamAutosave();
}
function selectExamTF(i, si, val) {
  if (!activeExam || activeExam.submitted || activeExam.reviewMode) return;
  if (activeExam.essayPhaseLocked) { toast('🔒 Phần I–III đã được chốt khóa!'); return; }
  activeExam.ans.tf[i][si] = val;
  document.querySelectorAll(`#ex-tf-${i} .tf-choice[data-s="${si}"]`).forEach(b => {
    b.classList.remove('active-t', 'active-f');
    if (val === true && b.dataset.v === '1') b.classList.add('active-t');
    if (val === false && b.dataset.v === '0') b.classList.add('active-f');
  });
  renderExamNavDots(); updateEssayPhaseUI(); saveExamAutosave();
}
function updateExamSA(i, val) {
  if (!activeExam || activeExam.submitted || activeExam.reviewMode || activeExam.essayPhaseLocked) return;
  activeExam.ans.sa[i] = val; renderExamNavDots(); updateEssayPhaseUI(); saveExamAutosave();
}
function updateExamEssayDraft(i, val) {
  if (!activeExam || activeExam.submitted || activeExam.reviewMode) return;
  activeExam.ans.essayDrafts[i] = val; renderExamNavDots(); saveExamAutosave();
}
function getExamMcqCorrectDisplayedIdx(q) {
  const rev = AnswerVault.revealAfterSubmit(q.id);
  const origCorrect = rev ? rev.correct : 0;
  return Array.isArray(q.optOrder) ? q.optOrder.indexOf(origCorrect) : origCorrect;
}

function renderExamQuestions() {
  const { mcq, tf, sa, essay } = activeExam.qsets;
  const sub = !!activeExam.submitted || !!activeExam.reviewMode;
  const revealKey = shouldRevealExamAnswers(activeExam);
  const objLocked = sub || !!activeExam.essayPhaseLocked;
  const lockPill = (!sub && activeExam.essayPhaseLocked) ? `<span class="phase-locked-tag">🔒 Đã chốt Pha 1</span>` : '';
  let html = '';

  if (mcq.length) {
    html += `<div class="card"><div class="card-head"><h3 class="card-title">PHẦN I. Trắc nghiệm nhiều phương án lựa chọn (${(mcq.length * 0.25).toFixed(2)} điểm)</h3>${lockPill}</div>`;
    mcq.forEach((q, i) => {
      const im = imgSrc(q.imgKey);
      const chosen = activeExam.ans.mcq[i];
      const corrDisp = (sub && revealKey) ? getExamMcqCorrectDisplayedIdx(q) : -1;
      html += `<div class="q-box" id="ex-mcq-${i}">
        <div><b>Câu ${i + 1}.</b> <span class="tag t-comp">${q.comp || 'NL1'}</span> ${esc(q.text)}</div>
        ${im ? `<img class="q-img" loading="lazy" decoding="async" src="${im}" onclick="openLightbox('${escJsAttr(q.imgKey)}','Hình Câu ${i + 1}')">` : ''}
        <div class="opt-grid">
          ${(q.options || []).map((o, oi) => {
            let cls = 'opt-btn';
            if ((!sub || !revealKey) && chosen === oi) cls += ' selected';
            if (sub && revealKey) { if (oi === corrDisp) cls += ' is-right'; else if (chosen === oi) cls += ' is-wrong'; }
            return `<button class="${cls}" ${objLocked ? 'disabled' : ''} onclick="selectExamMCQ(${i}, ${oi})"><b>${'ABCD'[oi]}.</b> ${esc(o)}</button>`;
          }).join('')}
        </div>
        ${sub ? (revealKey
          ? `<div class="explain-box" style="border-left-color:${chosen === corrDisp ? 'var(--emerald)' : 'var(--danger)'}; background:${chosen === corrDisp ? 'var(--emerald-soft)' : 'var(--danger-soft)'};">${chosen === corrDisp ? '✅ Chính xác (+0,25đ)' : '❌ Đáp án đúng: ' + 'ABCD'[corrDisp]} — ${esc(q.explain || '')}</div>`
          : `<div class="answer-locked-box">🔒 Em đã chọn: <b>${chosen >= 0 ? 'ABCD'[chosen] : 'Bỏ trống'}</b> • Đáp án chi tiết sẽ mở sau hạn nộp (${esc(activeExam.due || 'khi GV mở khóa')}).</div>`) : ''}
      </div>`;
    });
    html += `</div>`;
  }

  if (tf.length) {
    html += `<div class="card"><div class="card-head"><h3 class="card-title">PHẦN II. Trắc nghiệm Đúng – Sai (${(tf.length * 1.0).toFixed(2)} điểm)</h3>${lockPill}</div>`;
    tf.forEach((q, i) => {
      const im = imgSrc(q.imgKey);
      const rev = (sub && revealKey) ? AnswerVault.revealAfterSubmit(q.id) : null;
      const ansArr = rev?.answers || [false, false, false, false];
      html += `<div class="q-box" id="ex-tf-${i}">
        <div><b>Câu ${i + 1}.</b> <span class="tag t-comp">${q.comp || 'NL2'}</span> ${esc(q.text)}</div>
        ${im ? `<img class="q-img" loading="lazy" decoding="async" src="${im}" onclick="openLightbox('${escJsAttr(q.imgKey)}','Hình Phần II')">` : ''}
        ${(q.statements || []).map((st, si) => {
          const cur = activeExam.ans.tf[i]?.[si];
          const origSi = Array.isArray(q.stmtOrder) ? q.stmtOrder[si] : si;
          const isTrueKey = !!ansArr[origSi];
          return `<div class="tf-row">
            <div style="flex:1;"><b>${'abcd'[si]})</b> ${esc(st)} ${(sub && revealKey) ? `<span class="tag ${isTrueKey ? 't-essay' : 't-VD'}">ĐA: ${isTrueKey ? 'Đúng' : 'Sai'}</span>` : ''}</div>
            <div class="tf-btn-grp">
              <button class="tf-choice ${cur === true ? 'active-t' : ''}" data-s="${si}" data-v="1" ${objLocked ? 'disabled' : ''} onclick="selectExamTF(${i},${si},true)">Đúng</button>
              <button class="tf-choice ${cur === false ? 'active-f' : ''}" data-s="${si}" data-v="0" ${objLocked ? 'disabled' : ''} onclick="selectExamTF(${i},${si},false)">Sai</button>
            </div>
          </div>`;
        }).join('')}
        ${sub ? (revealKey ? `<div class="explain-box">${esc(q.explain || '')}</div>` : `<div class="answer-locked-box">🔒 Đáp án &amp; lời giải chi tiết sẽ mở sau hạn nộp.</div>`) : ''}
      </div>`;
    });
    html += `</div>`;
  }

  if (sa.length) {
    html += `<div class="card"><div class="card-head"><h3 class="card-title">PHẦN III. Trắc nghiệm Trả lời ngắn (${(sa.length * 0.5).toFixed(2)} điểm)</h3>${lockPill}</div>`;
    sa.forEach((q, i) => {
      const im = imgSrc(q.imgKey);
      const val = activeExam.ans.sa[i] || '';
      const chk = (sub && revealKey) ? AnswerVault.checkSA(q.id, val) : null;
      html += `<div class="q-box" id="ex-sa-${i}">
        <div><b>Câu ${i + 1}.</b> <span class="tag t-comp">${q.comp || 'NL3'}</span> ${esc(q.text)}</div>
        ${im ? `<img class="q-img" loading="lazy" decoding="async" src="${im}" onclick="openLightbox('${escJsAttr(q.imgKey)}','Hình Phần III')">` : ''}
        <div style="margin-top:8px; display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <input type="text" style="max-width:180px;" placeholder="Ghi đáp số (≤4 kí tự)" value="${esc(val)}" ${objLocked ? 'disabled' : ''} oninput="updateExamSA(${i}, this.value); checkSaLenHint(this,'ex-saw-${i}')">
          ${(sub && revealKey) ? `<span class="tag ${chk.ok ? 't-essay' : 't-VD'}">${chk.ok ? '✅ Đúng (+0,5đ)' : '❌ Đáp số đúng: ' + esc(chk.answer)}</span>` : ''}
        </div>
        <div class="sa-len-warn" id="ex-saw-${i}">⚠️ Đáp số chuẩn CV 7991 tối đa 4 kí tự.</div>
        ${sub ? (revealKey ? `<div class="explain-box">${esc(q.explain || '')}</div>` : `<div class="answer-locked-box">🔒 Đáp số chuẩn sẽ mở sau hạn nộp.</div>`) : ''}
      </div>`;
    });
    html += `</div>`;
  }

  // PART IV: ESSAY — COMPLETELY HIDDEN IN PRACTICE RETRY MODE!
  if (essay.length && !activeExam.practiceRetry) {
    const esMaxPts = essay.reduce((s, q) => s + Number(q.points || 1), 0);
    if (!activeExam.ans.essayPhotos) activeExam.ans.essayPhotos = essay.map(() => []);
    if (!activeExam.ans.essayAiGrades) activeExam.ans.essayAiGrades = essay.map(() => null);
    if (!activeExam.ans.essayTeacherReviews) activeExam.ans.essayTeacherReviews = essay.map(() => null);
    html += `<div class="card"><div class="card-head">
      <h3 class="card-title">PHẦN IV. Tự luận (${esMaxPts.toFixed(2)} điểm)</h3>
      <span class="tag ${CLASSROOM_ESSAY_AI?.enabled ? 't-essay' : 't-TH'}">${activeExam.reviewMode ? '📖 Bài tự luận đã nộp & chấm đỏ' : (CLASSROOM_ESSAY_AI?.enabled ? '🤖 AI chấm nhanh: ĐANG BẬT' : '👩‍🏫 Nộp ảnh cho GV chấm')}</span>
    </div>
    ${!sub ? `<div id="examEssayPhaseBanner" class="phase-banner"></div>` : ''}
    <div id="examAiStatusBar" style="display:none; padding:10px 14px; border-radius:10px; background:var(--indigo-soft); border:1.5px solid var(--indigo); color:var(--indigo); font-weight:800; font-size:13.2px; margin-bottom:12px;"></div>`;

    essay.forEach((q, i) => {
      const im = imgSrc(q.imgKey), sim = imgSrc(q.solImgKey);
      const draft = activeExam.ans.essayDrafts[i] || '';
      const photos = activeExam.ans.essayPhotos[i] || [];
      const aiG = activeExam.ans.essayAiGrades[i];
      const trG = activeExam.ans.essayTeacherReviews[i];
      const qPts = Number(q.points || 1);
      html += `<div class="q-box" id="ex-es-${i}">
        <div style="white-space:pre-line;"><b>Bài ${i + 1} (${qPts.toFixed(2)} điểm).</b> <span class="tag t-comp">${q.comp || 'NL3'}</span> ${esc(q.text)}</div>
        ${im ? `<img class="q-img" loading="lazy" decoding="async" src="${im}" onclick="openLightbox('${escJsAttr(q.imgKey)}','Hình Bài ${i + 1}')">` : ''}
        <textarea rows="3" placeholder="Gõ tóm tắt các bước giải HOẶC viết giấy rồi chụp ảnh bên dưới..." style="margin-top:8px;" ${sub ? 'readonly' : ''} oninput="updateExamEssayDraft(${i}, this.value)">${esc(draft)}</textarea>
        <div class="essay-upload-zone">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <b style="color:var(--primary); font-size:13px;">📸 Ảnh bài làm Tự luận Bài ${i + 1} (${photos.length}/2 ảnh)</b>
            ${!sub ? `<div class="btn-row">
              <label class="btn btn-primary btn-sm" style="margin:0; cursor:pointer;" onclick="markCameraCaptureIntent(${i})">📷 Chụp ảnh <input type="file" accept="image/*" capture="environment" style="display:none" onchange="handleExamEssayPhoto(${i}, event)"></label>
              <label class="btn btn-outline btn-sm" style="margin:0; cursor:pointer;" onclick="markCameraCaptureIntent(${i})">🖼️ Chọn ảnh <input type="file" accept="image/*" multiple style="display:none" onchange="handleExamEssayPhoto(${i}, event)"></label>
            </div>` : ''}
          </div>
          <div class="essay-photo-grid" id="ex-es-photos-${i}">${renderExamEssayPhotosHTML(i, photos, sub)}</div>
        </div>
        <div id="ex-es-ai-${i}">${sub ? renderEssayAiCardHTML(i, aiG, qPts, trG) : ''}</div>
        ${(sub && revealKey) ? `<div style="margin-top:10px; background:var(--amber-soft); border:1.5px solid var(--amber); border-radius:10px; padding:12px;">
          <b style="color:var(--amber);">⚖️ Biểu điểm Rubric chuẩn (${qPts.toFixed(2)}đ):</b>
          ${(q.rubric || []).map((r, ri) => `<label style="display:flex; gap:8px; margin:6px 0; font-size:13.3px; cursor:pointer;">
            <input type="checkbox" ${activeExam.ans.essaySteps[i]?.[ri] ? 'checked' : ''} ${(trG || aiG || activeExam.reviewMode) ? 'disabled' : ''} onchange="activeExam.ans.essaySteps[${i}][${ri}]=this.checked; recalcSubmittedExam(true)">
            <span><b style="color:var(--primary);">[+${r.pts}đ]</b> ${esc(r.desc)}</span></label>`).join('')}
          ${sim ? `<img class="q-img" loading="lazy" decoding="async" src="${sim}" onclick="openLightbox('${escJsAttr(q.solImgKey)}','Hình giải Bài ${i + 1}')">` : ''}
        </div>` : ''}
      </div>`;
    });
    html += `</div>`;
  }

  const cont = document.getElementById('examQuestionsContainer');
  cont.innerHTML = html;
  renderExamNavDots();
  updateEssayPhaseUI();
  typeset(cont);
}

/* ==================== GRADING, SUBMISSION & SNAPSHOT ==================== */
function computeExamAnalytics() {
  const { mcq, tf, sa, essay } = activeExam.qsets;
  let p1 = 0, p2 = 0, p3 = 0, p4 = 0;
  const nlTot = { NL1: 0, NL2: 0, NL3: 0 }, nlOk = { NL1: 0, NL2: 0, NL3: 0 };
  const errCounts = { L1: 0, L2: 0, L3: 0, L4: 0 };
  const wrongIds = [], weakLessonsSet = new Set(), examQIds = [], itemChoices = {};
  const tally = (q, ok) => {
    const c = q.comp || 'NL1'; nlTot[c]++; if (ok) nlOk[c]++;
    if (!ok) { const e = q.errCode || 'L1'; errCounts[e] = (errCounts[e] || 0) + 1; wrongIds.push(q.id); weakLessonsSet.add(q.lessonId); }
  };
  mcq.forEach((q, i) => {
    examQIds.push(q.id);
    const chosen = activeExam.ans.mcq[i];
    const origChosen = (chosen >= 0 && Array.isArray(q.optOrder)) ? q.optOrder[chosen] : chosen;
    itemChoices[q.id] = chosen >= 0 ? origChosen : -1;
    const chk = chosen >= 0 ? AnswerVault.checkMCQ(q.id, origChosen) : { ok: false };
    if (chk.ok) p1 += 0.25;
    tally(q, chk.ok);
  });
  tf.forEach((q, i) => {
    examQIds.push(q.id);
    const dispAns = activeExam.ans.tf[i];
    let origAns = dispAns;
    if (Array.isArray(q.stmtOrder) && q.stmtOrder.length === 4) {
      origAns = [null, null, null, null];
      q.stmtOrder.forEach((origIdx, dispIdx) => { origAns[origIdx] = dispAns[dispIdx]; });
    }
    const chk = AnswerVault.checkTF(q.id, origAns);
    p2 += activeExam.tfMode === 'linear' ? chk.count * 0.25 : [0, 0.1, 0.25, 0.5, 1.0][chk.count];
    tally(q, chk.ok);
  });
  sa.forEach((q, i) => {
    examQIds.push(q.id);
    const chk = AnswerVault.checkSA(q.id, activeExam.ans.sa[i]);
    if (chk.ok) p3 += 0.5;
    tally(q, chk.ok);
  });
  let maxEssayPts = 0;
  if (!activeExam.practiceRetry) {
    essay.forEach((q, i) => {
      const qMax = Number(q.points || 1.0);
      maxEssayPts += qMax;
      const tr = activeExam.ans.essayTeacherReviews?.[i], ai = activeExam.ans.essayAiGrades?.[i];
      let ep = 0;
      if (tr && typeof tr.teacherScore === 'number') ep = tr.teacherScore;
      else if (ai && typeof ai.totalScore === 'number') ep = ai.totalScore;
      else (q.rubric || []).forEach((r, ri) => { if (activeExam.ans.essaySteps[i]?.[ri]) ep += Number(r.pts) || 0; });
      p4 += Math.max(0, Math.min(qMax, ep));
    });
  }
  const maxRaw = mcq.length * 0.25 + tf.length * 1.0 + sa.length * 0.5 + maxEssayPts;
  const scaled = maxRaw > 0 ? Math.min(10, +(((p1 + p2 + p3 + p4) / maxRaw) * 10).toFixed(2)) : 0;
  const nlPct = {};
  ['NL1','NL2','NL3'].forEach(k => nlPct[k] = nlTot[k] ? Math.round(nlOk[k] * 100 / nlTot[k]) : 100);
  return { p1: +p1.toFixed(2), p2: +p2.toFixed(2), p3: +p3.toFixed(2), p4: +p4.toFixed(2), total: scaled, nlPct, errCounts, wrongIds, examQIds, itemChoices, weakLessons: [...weakLessonsSet] };
}

function buildExamEssaySplitPayloads() {
  if (!activeExam) return { essayDataMeta: [], rawPhotosMap: {}, totalPhotos: 0 };
  const rawPhotosMap = {};
  let totalPhotos = 0;
  const essayDataMeta = (activeExam.qsets.essay || []).map((q, i) => {
    const photos = (activeExam.ans.essayPhotos?.[i] || []).slice(0, 2);
    if (photos.length) { rawPhotosMap[String(i)] = photos; totalPhotos += photos.length; }
    return {
      qId: q.id, lessonId: q.lessonId, maxPts: Number(q.points || 1.0), text: q.text,
      draft: (activeExam.ans.essayDrafts?.[i] || '').trim(), photoCount: photos.length, photoSplit: true,
      aiGrade: activeExam.ans.essayAiGrades?.[i] || null, rubricChecked: activeExam.ans.essaySteps?.[i] || []
    };
  });
  return { essayDataMeta, rawPhotosMap, totalPhotos };
}
function buildSubmissionPayloadFromEntry(entry) {
  const { essayDataMeta, rawPhotosMap, totalPhotos } = buildExamEssaySplitPayloads();
  const hasEssayContent = essayDataMeta.some(e => e.photoCount > 0 || e.draft);
  const hasAi = essayDataMeta.some(e => e.aiGrade && typeof e.aiGrade.totalScore === 'number');
  const maxRaw = (activeExam.qsets.mcq.length * 0.25) + (activeExam.qsets.tf.length * 1.0) +
                 (activeExam.qsets.sa.length * 0.5) + essayDataMeta.reduce((s, e) => s + Number(e.maxPts || 1), 0);
  return {
    payload: {
      studentName: String(stu.name || 'Học sinh ẩn danh').trim().slice(0, 80),
      studentClass: (normClassKey(stu.cls || '10A1') || '10A1').slice(0, 20),
      examTitle: entry.title, assignId: entry.assignId || '', examCode: entry.examCode || '', matrixId: entry.matrixId || '',
      score: Math.max(0, Math.min(10, Number(entry.score || 0))),
      p1: Number(entry.p1 || 0), p2: Number(entry.p2 || 0), p3: Number(entry.p3 || 0), p4: Number(entry.p4 || 0),
      maxRaw: +maxRaw.toFixed(2), nlPct: entry.nlPct, errCounts: entry.errCounts, wrongIds: entry.wrongIds,
      examQIds: entry.examQIds || [], itemChoices: entry.itemChoices || {},
      durationSec: entry.durationSec, elapsedSecServer: entry.elapsedSecServer || null,
      serverVerified: !!entry.serverVerified, serverReceipt: entry.serverReceipt || '', pinVerified: !!entry.pinVerified,
      tabSwitches: entry.tabSwitches, awaySeconds: entry.awaySeconds || 0,
      essayPhaseLocked: !!entry.essayPhaseLocked, essayPhaseLockedAt: entry.essayPhaseLockedAt || '',
      integrityScore: entry.integrityScore ?? 100, integrityEvents: entry.integrityEvents || [],
      deviceSessionId: entry.deviceSessionId || getDeviceSessionId(), startedAtIso: entry.startedAtIso || entry.iso,
      reviewCode: entry.reviewCode || '',
      reviewStatus: hasAi ? 'AI_GRADED_PENDING_TEACHER' : (hasEssayContent ? 'PENDING_TEACHER' : 'SELF_CHECKED'),
      essayData: essayDataMeta, verifyCode: computeVerifyCode(), submittedAt: entry.iso
    },
    rawPhotosMap, totalPhotos
  };
}

async function submitActiveExam(isAutoTimer = false) {
  if (!activeExam || activeExam.submitted || activeExam.reviewMode) return;
  const { mcq, tf, sa, essay } = activeExam.qsets;
  if (!isAutoTimer) {
    const missMcq = activeExam.ans.mcq.filter(v => v < 0).length;
    const missTf = activeExam.ans.tf.filter(arr => arr.some(v => v === null)).length;
    const missSa = activeExam.ans.sa.filter(v => !String(v || '').trim()).length;
    const missEs = activeExam.practiceRetry ? 0 : essay.filter((_, i) => !(activeExam.ans.essayDrafts?.[i] || '').trim() && !(activeExam.ans.essayPhotos?.[i]?.length > 0)).length;
    if (missMcq + missTf + missSa + missEs > 0) {
      const msg = `⚠️ Em vẫn còn câu chưa hoàn thành:\n` +
        (missMcq ? `• Phần I (TN): ${missMcq} câu\n` : '') + (missTf ? `• Phần II (Đ/S): ${missTf} câu\n` : '') +
        (missSa ? `• Phần III (TLN): ${missSa} câu\n` : '') + (missEs ? `• Phần IV (TL): ${missEs} bài\n` : '') +
        `\nXác nhận ${activeExam.practiceRetry ? 'chấm bài ôn tập' : 'NỘP BÀI'} ngay?`;
      if (!(await uiConfirm(msg, { title: '✅ Xác nhận Nộp bài', okText: 'Xác nhận' }))) return;
    }
  }
  if (activeExam.timerInt) clearInterval(activeExam.timerInt);
  releaseExamWakeLock();
  activeExam.submitted = true;
  document.getElementById('examArena').classList.remove('exam-noselect');
  document.getElementById('btnSubmitExam').style.display = 'none';
  const _preN = document.getElementById('examPreNoticeBar'); if (_preN) _preN.style.display = 'none';
  document.getElementById('btnPrintExam').style.display = 'inline-flex';

  // Update solved/mistakes
  const nowTs = Date.now();
  mcq.forEach((q, i) => {
    const ch = activeExam.ans.mcq[i], orig = (ch >= 0 && Array.isArray(q.optOrder)) ? q.optOrder[ch] : ch;
    const ok = ch >= 0 && AnswerVault.checkMCQ(q.id, orig).ok;
    stu.mistakeTs[q.id] = nowTs;
    if (ok) { stu.solvedIds[q.id] = true; delete stu.mistakes[q.id]; } else stu.mistakes[q.id] = true;
  });
  tf.forEach((q, i) => {
    let origArr = activeExam.ans.tf[i];
    if (Array.isArray(q.stmtOrder) && q.stmtOrder.length === 4) {
      origArr = [null, null, null, null];
      q.stmtOrder.forEach((origIdx, dispIdx) => { origArr[origIdx] = activeExam.ans.tf[i][dispIdx]; });
    }
    const ok = AnswerVault.checkTF(q.id, origArr).ok;
    stu.mistakeTs[q.id] = nowTs;
    if (ok) { stu.solvedIds[q.id] = true; delete stu.mistakes[q.id]; } else stu.mistakes[q.id] = true;
  });
  sa.forEach((q, i) => {
    const ok = AnswerVault.checkSA(q.id, activeExam.ans.sa[i]).ok;
    stu.mistakeTs[q.id] = nowTs;
    if (ok) { stu.solvedIds[q.id] = true; delete stu.mistakes[q.id]; } else stu.mistakes[q.id] = true;
  });

  // PRACTICE RETRY SHORT-CIRCUIT: Do NOT overwrite official submissions or create spam!
  if (activeExam.practiceRetry) {
    localStorage.removeItem(EXAM_SAVE_KEY);
    const sc = computeExamAnalytics();
    addXP(20, 'Hoàn thành lượt Làm lại ôn tập P1–P3!');
    renderExamQuestions();
    renderExamResultBanner(sc);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  // OFFICIAL SUBMISSION FLOW
  const clientDur = Math.max(1, (activeExam.totalSecs || 2700) - (activeExam.secsLeft || 0));
  const isRepeatSameExam = (stu.examHistory || []).some(h => (activeExam.examCode && h.examCode === activeExam.examCode) || (!activeExam.examCode && h.title === activeExam.title));
  let serverResult = null;
  if (activeExam.serverExamToken && EXAM_SERVER_CFG.enabled && EXAM_SERVER_CFG.url) {
    toast('🛡️ Đang xác thực trên Máy chủ Khảo thí...');
    try {
      const gRes = await fetch(`${EXAM_SERVER_CFG.url}/api/exam/grade`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examToken: activeExam.serverExamToken, clientDurationSec: clientDur, isRepeatSameExam, ans: { mcq: activeExam.ans.mcq, tf: activeExam.ans.tf, sa: activeExam.ans.sa } })
      });
      const gData = await gRes.json();
      if (gRes.ok && gData.ok && gData.serverVerified) {
        serverResult = gData; activeExam.serverVerified = true; activeExam.serverReceipt = gData.serverReceipt || ''; activeExam.serverResult = gData;
      } else throw new Error(gData.error || 'Máy chủ từ chối');
    } catch (e) {
      if (EXAM_SERVER_CFG.strictMode) {
        activeExam.submitted = false; document.getElementById('btnSubmitExam').style.display = 'inline-flex';
        toast('🔒 Lỗi Máy chủ Khảo thí — Đã giữ nguyên bài làm, hãy kiểm tra mạng và bấm Nộp lại: ' + e.message); return;
      }
      toast('⚠️ Chưa kết nối được Máy chủ khi nộp (tạm chấm cục bộ): ' + e.message);
    }
  }

  localStorage.removeItem(EXAM_SAVE_KEY);
  VL10_IDB.del('exam_autosave_photos');
  clearExamDraftFromCloud(activeExam.assignId || activeExam.matrixId || activeExam.title);

  const sc = computeExamAnalytics();
  if (serverResult) {
    const maxEssayPts = essay.reduce((s, q) => s + Number(q.points || 1), 0);
    const maxRaw = mcq.length * 0.25 + tf.length * 1.0 + sa.length * 0.5 + maxEssayPts;
    sc.p1 = Number(serverResult.p1 || 0); sc.p2 = Number(serverResult.p2 || 0); sc.p3 = Number(serverResult.p3 || 0);
    sc.total = maxRaw > 0 ? Math.min(10, +(((sc.p1 + sc.p2 + sc.p3 + sc.p4) / maxRaw) * 10).toFixed(2)) : 0;
    if (Array.isArray(serverResult.wrongIds)) sc.wrongIds = serverResult.wrongIds;
    if (serverResult.errCounts) sc.errCounts = serverResult.errCounts;
  }
  const durationSec = serverResult?.elapsedSecServer || clientDur;
  const totalQCount = mcq.length + tf.length + sa.length + essay.length;
  if (!isRepeatSameExam && totalQCount >= 15 && durationSec < 240 && sc.total >= 7.5) {
    activeExam.integrityEvents = (activeExam.integrityEvents || []).concat({
      code: 'FAST_HIGH_EXAM', detail: `Nộp ${totalQCount} câu trong ${durationSec}s đạt ${sc.total.toFixed(2)}đ`,
      ts: Date.now(), time: new Date().toLocaleTimeString('vi-VN'), device: activeExam.deviceSessionId || getDeviceSessionId()
    });
  }
  const intScore = computeIntegrityScoreFromEvents(activeExam.integrityEvents || [], { examOnly: true });
  const entryId = `EH_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, 'X')}`;
  const reviewCode = sha256Hex(`${entryId}|${getDeviceSessionId()}|REV_VL10_2026`).slice(0, 18);
  const hasEssayContent = essay.some((_, i) => (activeExam.ans.essayPhotos?.[i]?.length > 0) || (activeExam.ans.essayDrafts?.[i] || '').trim());
  const curClsNorm = normClassKey(stu.cls || '10A1') || '10A1';

  const entry = {
    id: entryId, reviewCode, title: activeExam.title, assignId: activeExam.assignId || '',
    examCode: activeExam.examCode || '', matrixId: activeExam.matrixId || '', studentClass: curClsNorm,
    score: sc.total, p1: sc.p1, p2: sc.p2, p3: sc.p3, p4: sc.p4,
    reviewStatus: hasEssayContent ? 'PENDING_TEACHER' : 'SELF_CHECKED',
    teacherComment: '', essayReviews: [], nlPct: sc.nlPct, errCounts: sc.errCounts, wrongIds: sc.wrongIds,
    examQIds: sc.examQIds || [], itemChoices: sc.itemChoices || {}, durationSec,
    elapsedSecServer: serverResult?.elapsedSecServer || null, serverVerified: !!serverResult?.serverVerified, serverReceipt: serverResult?.serverReceipt || '',
    pinVerified: !!activeExam.pinVerified, tabSwitches: activeExam.tabSwitches || 0, awaySeconds: activeExam.awaySeconds || 0,
    essayPhaseLocked: !!activeExam.essayPhaseLocked, essayPhaseLockedAt: activeExam.essayPhaseLockedAt || '',
    integrityScore: intScore, integrityEvents: (activeExam.integrityEvents || []).slice(-45),
    deviceSessionId: activeExam.deviceSessionId || getDeviceSessionId(),
    startedAtIso: serverResult?.startedAtIso || new Date(activeExam.startedAt || Date.now()).toISOString(),
    date: new Date().toLocaleString('vi-VN'), iso: serverResult?.submittedAtIso || new Date().toISOString(),
    cloudSynced: false, photosSynced: true, hasSnapshot: true
  };
  activeExam.historyId = entry.id; activeExam.reviewCode = reviewCode; activeExam.cloudSynced = false;

  const cKey = slugKey(curClsNorm).toUpperCase();
  const { payload: subPayload, rawPhotosMap, totalPhotos } = buildSubmissionPayloadFromEntry(entry);
  entry.maxRaw = subPayload.maxRaw; entry.essayDataMeta = subPayload.essayData || []; entry.totalPhotos = totalPhotos;
  stu.examHistory.push(entry);
  addXP(50, 'Hoàn thành bài Thi thử 45 phút!');

  toast('☁️ Đang gửi bài nộp & lưu bản xem lại lên Đám mây...');
  const [subOk] = await Promise.all([
    enqueueOrSend(`submissions/${cKey}/${entry.id}`, 'PUT', subPayload, false),
    saveExamSnapshotToCloud(entry, activeExam)
  ]);
  entry.cloudSynced = !!subOk; activeExam.cloudSynced = !!subOk;
  let photosOk = true;
  if (totalPhotos > 0) {
    photosOk = await enqueueOrSend(`essay_photos/${cKey}/${entry.id}/raw`, 'PUT', rawPhotosMap, false);
    entry.photosSynced = !!photosOk;
  }
  activeExam.photosSynced = photosOk;
  saveStu(false);
  _executeStudentProfileSync(false);
  pushStudentStateToCloud(false);

  toast(subOk ? '☁️ Đã nộp bài & lưu hồ sơ xem lại đa thiết bị thành công!' : '⚠️ Chưa lên được máy chủ – Đã lưu hàng chờ ưu tiên!');
  renderExamQuestions();
  renderExamResultBanner(sc);
  renderPublicMatrixExamsLobby();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (hasEssayContent) await gradeExamEssaysWithAI();
}

async function retryActiveExamSubmitSync() {
  if (!activeExam?.historyId) return;
  await flushOutbox(false);
  if (await resendExamHistoryToCloud(activeExam.historyId, true)) {
    activeExam.cloudSynced = true;
    renderExamResultBanner(computeExamAnalytics());
  }
}
async function resendExamHistoryToCloud(entryId, silentSuccess = false) {
  const h = (stu.examHistory || []).find(x => x && x.id === entryId);
  if (!h) { toast('⚠️ Không tìm thấy bài thi trong lịch sử!'); return false; }
  if (h.reviewStatus === 'REVIEWED') { h.cloudSynced = true; saveStu(false); toast('✅ Bài này đã được Cô giáo chấm & khóa điểm chính thức!'); return true; }
  const nm = formatVietnameseName(stu.name || '').slice(0, 80);
  if (!nm || nm.split(/\s+/).length < 2) { toast('⚠️ Chọn Họ tên ở Trang chủ trước!'); goTab('home'); return false; }
  const clsNorm = (normClassKey(stu.cls || h.studentClass || '10A1') || '10A1').slice(0, 20);
  const cKey = slugKey(clsNorm).toUpperCase();
  const payload = {
    studentName: nm, studentClass: clsNorm, examTitle: h.title || 'Đề Vật lí 10',
    assignId: h.assignId || '', examCode: h.examCode || '', matrixId: h.matrixId || '',
    score: Number(h.score || 0), p1: Number(h.p1 || 0), p2: Number(h.p2 || 0), p3: Number(h.p3 || 0), p4: Number(h.p4 || 0),
    maxRaw: Number(h.maxRaw || 10), nlPct: h.nlPct || { NL1: 0, NL2: 0, NL3: 0 }, errCounts: h.errCounts || {}, wrongIds: h.wrongIds || [],
    examQIds: h.examQIds || [], itemChoices: h.itemChoices || {}, durationSec: Number(h.durationSec || 0),
    tabSwitches: Number(h.tabSwitches || 0), awaySeconds: Number(h.awaySeconds || 0), integrityScore: h.integrityScore ?? 100,
    integrityEvents: h.integrityEvents || [], deviceSessionId: h.deviceSessionId || getDeviceSessionId(),
    reviewCode: h.reviewCode || '', reviewStatus: h.reviewStatus || 'SELF_CHECKED', essayData: h.essayDataMeta || [],
    verifyCode: computeVerifyCode(), submittedAt: h.iso || new Date().toISOString(), resentAt: new Date().toISOString()
  };
  try {
    await fbRequest(`submissions/${encodeURIComponent(cKey)}/${encodeURIComponent(h.id)}`, 'PUT', payload, false);
    h.cloudSynced = true; h.studentClass = clsNorm; saveStu(false); await flushOutbox(false);
    if (document.getElementById('view-progress')?.classList.contains('active')) renderProgress();
    if (!silentSuccess) toast(`✅ Đã gửi lại bài lên Cổng Giáo viên (Lớp ${clsNorm})!`);
    return true;
  } catch (e) {
    if (/HTTP (401|403)\b/.test(String(e?.message || ''))) { h.cloudSynced = true; saveStu(false); return true; }
    await pushUniqueOutbox(`submissions/${cKey}/${h.id}`, 'PUT', payload);
    toast('⚠️ Mạng chập chờn – Đã đưa bài vào hàng chờ ưu tiên!'); return false;
  }
}

function recalcSubmittedExam(pushToCloud = true) {
  if (!activeExam || activeExam.reviewMode || activeExam.practiceRetry) return;
  const sc = computeExamAnalytics();
  if (activeExam.serverResult) {
    const { mcq, tf, sa, essay } = activeExam.qsets;
    const maxRaw = mcq.length * 0.25 + tf.length * 1.0 + sa.length * 0.5 + essay.reduce((s, q) => s + Number(q.points || 1), 0);
    sc.p1 = Number(activeExam.serverResult.p1 || 0); sc.p2 = Number(activeExam.serverResult.p2 || 0); sc.p3 = Number(activeExam.serverResult.p3 || 0);
    sc.total = maxRaw > 0 ? Math.min(10, +(((sc.p1 + sc.p2 + sc.p3 + sc.p4) / maxRaw) * 10).toFixed(2)) : 0;
  }
  const h = stu.examHistory.find(x => x.id === activeExam.historyId);
  if (h) {
    h.p4 = sc.p4; h.score = sc.total;
    if (activeExam.ans.essayAiGrades?.some(Boolean)) h.reviewStatus = 'AI_GRADED_PENDING_TEACHER';
    const { payload: subPayload } = buildSubmissionPayloadFromEntry(h);
    h.essayDataMeta = subPayload.essayData || []; h.maxRaw = subPayload.maxRaw;
    saveStu(pushToCloud);
    if (pushToCloud) {
      const cKey = slugKey(normClassKey(stu.cls || h.studentClass || '10A1')).toUpperCase();
      enqueueOrSend(`submissions/${cKey}/${h.id}`, 'PUT', subPayload, true);
    }
  }
  renderExamResultBanner(sc); renderExamNavDots();
}

function renderExamResultBanner(sc) {
  const b = document.getElementById('examResultBanner');
  if (!b) return;
  b.style.display = 'block'; b.style.border = '2px solid var(--emerald)'; b.style.background = 'var(--emerald-soft)';
  const msg = activeExam.practiceRetry
    ? '🧪 Kết quả lượt Ôn tập P1–P3 (Không ghi đè điểm chính thức đã nộp)!'
    : (sc.total >= 8.5 ? '🌟 Xuất sắc! Em làm chủ rất tốt kiến thức Vật lí 10!' : sc.total >= 6.5 ? '👍 Rất tốt! Dùng nút Vá lỗ hổng để bứt phá lên mốc Giỏi!' : '💪 Cố lên! Các câu sai đã tự động vào Sổ tay Sửa lỗi.');
  const errChips = Object.entries(sc.errCounts || {}).filter(([, v]) => v > 0).map(([k, v]) => `<span class="tag t-VD">${ERR_LABELS[k] || k}: ${v} câu</span>`).join(' ');
  const weakJson = JSON.stringify(sc.weakLessons || []).replace(/"/g, "'");
  const syncStrip = activeExam.practiceRetry ? '' : (activeExam.cloudSynced
    ? `<div style="margin-bottom:9px; padding:7px 11px; border-radius:9px; background:#D1FAE5; border:1.5px solid #10B981; color:#065F46; font-size:12.4px; font-weight:800;">🟢 Đã lưu lên Cổng Giáo viên &amp; đồng bộ xem lại đa thiết bị (Mã: <code>${esc(activeExam.historyId || '')}</code>)</div>`
    : `<div style="margin-bottom:9px; padding:8px 12px; border-radius:9px; background:#FEF3C7; border:2px solid #F59E0B; color:#92400E; font-size:12.5px; font-weight:800; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;"><span>🟠 Đang lưu tạm trên máy! Bấm gửi lại khi có mạng:</span><button class="btn btn-amber btn-sm" onclick="retryActiveExamSubmitSync()">☁️ Gửi lại ngay</button></div>`);
  const teacherCmtBlock = activeExam.teacherComment
    ? `<div class="teacher-review-card" style="margin:8px 0;"><b>👩‍🏫 Nhận xét chung của Cô giáo:</b><div style="white-space:pre-line; margin-top:3px;">${esc(activeExam.teacherComment)}</div></div>` : '';

  b.innerHTML = `
    ${syncStrip}
    <div class="g2" style="align-items:center;">
      <div>
        <h3 style="margin:0; color:var(--primary);">${activeExam.reviewMode ? '📖 KẾT QUẢ BÀI ĐÃ NỘP' : '🎉 KẾT QUẢ &amp; CHẨN ĐOÁN NĂNG LỰC'}</h3>
        <div style="font-size:13.5px; margin-top:4px;">${msg}</div>
        ${teacherCmtBlock}
        <div style="margin:8px 0; display:flex; gap:6px; flex-wrap:wrap;">${errChips || '<span class="tag t-essay">✨ Không mắc lỗi trắc nghiệm nào!</span>'}</div>
        <div class="btn-row" style="margin-top:8px;">
          ${(!activeExam.practiceRetry && activeExam.historyId && (activeExam.qsets?.essay?.length > 0) && isExamEntryEssayResubmitAllowed(activeExam.historyId, activeExam.assignId))
            ? `<button class="btn btn-emerald btn-sm" onclick="openStudentEssayResubmitModal('${escJsAttr(activeExam.historyId)}')">📷 Nộp lại / Bổ sung Tự luận</button>` : ''}
          ${(sc.weakLessons || []).length ? `<button class="btn btn-amber btn-sm" onclick="launchGapFixer(${weakJson})">🎯 Luyện 10 câu vá lỗ hổng</button>` : ''}
          <button class="btn btn-outline btn-sm" onclick="chuanBiBanIn('exam')">🖨️ In / Lưu PDF A4</button>
        </div>
      </div>
      <div style="display:flex; align-items:center; justify-content:space-around; gap:12px; flex-wrap:wrap;">
        <div style="text-align:center; background:var(--surface); border:2px solid var(--primary); border-radius:12px; padding:10px 18px;">
          <div style="font-size:11px; font-weight:700; color:var(--muted);">TỔNG ĐIỂM (/10)</div>
          <div style="font-size:34px; font-weight:900; color:var(--primary); line-height:1.1;">${Number(sc.total || 0).toFixed(2)}</div>
          <div style="font-size:11.5px; font-weight:700;">P1:${sc.p1} | P2:${sc.p2} | P3:${sc.p3}${activeExam.practiceRetry ? '' : ` | P4:${sc.p4}`}</div>
        </div>
        <div style="width:190px; height:170px; background:var(--surface); border-radius:12px; padding:6px; border:1px solid var(--border);"><canvas id="examRadarCanvas"></canvas></div>
      </div>
    </div>`;
  if (typeof Chart !== 'undefined') {
    if (examRadarChart) examRadarChart.destroy();
    examRadarChart = new Chart(document.getElementById('examRadarCanvas'), {
      type: 'radar',
      data: { labels: ['NL1', 'NL2', 'NL3'], datasets: [{ label: '% Đạt', data: [sc.nlPct?.NL1 || 0, sc.nlPct?.NL2 || 0, sc.nlPct?.NL3 || 0], backgroundColor: 'rgba(13,148,136,0.22)', borderColor: '#004D40', pointBackgroundColor: '#D97706' }] },
      options: { plugins: { legend: { display: false } }, scales: { r: { beginAtZero: true, max: 100, ticks: { display: false } } } }
    });
  }
}

function exitExamLobby() {
  if (activeExam?.timerInt) clearInterval(activeExam.timerInt);
  releaseExamWakeLock();
  activeExam = null;
  document.getElementById('examArena').style.display = 'none';
  document.getElementById('examArena').classList.remove('exam-noselect');
  document.getElementById('examLobby').style.display = 'block';
  renderPublicMatrixExamsLobby();
  checkSavedExamBanner();
}

/* ==================== ESSAY PHOTO CAPTURE & STUDENT AI VISION QUICK-GRADE ==================== */
function renderExamEssayPhotosHTML(essayIdx, photos, readOnly) {
  if (!photos || !photos.length) return `<div style="font-size:12px; color:var(--muted); padding:4px 0;">Chưa có ảnh bài làm cho Bài ${essayIdx + 1}.</div>`;
  return photos.map((src, pi) => `<div class="essay-photo-thumb">
    <img src="${src}" alt="Ảnh ${essayIdx + 1}.${pi + 1}" onclick="openLightbox(this.src,'Ảnh Bài ${essayIdx + 1} – Trang ${pi + 1}')">
    <div style="font-size:11px; color:var(--muted); margin-top:3px; font-weight:700;">Trang ${pi + 1} (${Math.round(src.length * 0.75 / 1024)} KB)</div>
    ${!readOnly ? `<div class="essay-photo-actions">
      <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px; font-size:11px;" onclick="rotateExamEssayPhoto(${essayIdx},${pi})">🔄 Xoay</button>
      <button type="button" class="btn btn-danger btn-sm" style="padding:2px 7px; font-size:11px;" onclick="removeExamEssayPhoto(${essayIdx},${pi})">🗑️</button>
    </div>` : ''}
  </div>`).join('');
}
function compressEssayFileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
    reader.onload = e => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp không phải hình ảnh hợp lệ'));
      img.onload = () => {
        const maxDim = 1280; let w = img.width, h = img.height;
        if (Math.max(w, h) > maxDim) { const r = maxDim / Math.max(w, h); w = Math.round(w * r); h = Math.round(h * r); }
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d'); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
        let q = 0.80, url = cv.toDataURL('image/jpeg', q);
        while (url.length > 210000 && q > 0.45) { q -= 0.1; url = cv.toDataURL('image/jpeg', q); }
        resolve(url);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}
async function handleExamEssayPhoto(essayIdx, ev) {
  _cameraPickerActive = false; _cameraGraceUntil = Date.now() + 1800;
  if (!activeExam || activeExam.submitted) return;
  const files = Array.from(ev.target.files || []); ev.target.value = '';
  if (!files.length) return;
  if (!activeExam.ans.essayPhotos) activeExam.ans.essayPhotos = activeExam.qsets.essay.map(() => []);
  const arr = activeExam.ans.essayPhotos[essayIdx];
  for (const f of files) {
    if (arr.length >= 2) { toast('⚠️ Mỗi bài tối đa 2 ảnh!'); break; }
    try { arr.push(await compressEssayFileToDataUrl(f)); } catch (e) { toast('❌ ' + e.message); }
  }
  const slot = document.getElementById(`ex-es-photos-${essayIdx}`);
  if (slot) slot.innerHTML = renderExamEssayPhotosHTML(essayIdx, arr, false);
  renderExamNavDots(); saveExamAutosave();
  toast(`📷 Đã đính kèm ảnh Bài ${essayIdx + 1} (${arr.length}/2 ảnh)!`);
}
function rotateExamEssayPhoto(essayIdx, photoIdx) {
  if (!activeExam || activeExam.submitted) return;
  const src = activeExam.ans.essayPhotos?.[essayIdx]?.[photoIdx]; if (!src) return;
  const img = new Image();
  img.onload = () => {
    const cv = document.createElement('canvas'); cv.width = img.height; cv.height = img.width;
    const ctx = cv.getContext('2d'); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(Math.PI / 2); ctx.drawImage(img, -img.width / 2, -img.height / 2);
    activeExam.ans.essayPhotos[essayIdx][photoIdx] = cv.toDataURL('image/jpeg', 0.8);
    const slot = document.getElementById(`ex-es-photos-${essayIdx}`);
    if (slot) slot.innerHTML = renderExamEssayPhotosHTML(essayIdx, activeExam.ans.essayPhotos[essayIdx], false);
    saveExamAutosave();
  };
  img.src = src;
}
function removeExamEssayPhoto(essayIdx, photoIdx) {
  if (!activeExam || activeExam.submitted) return;
  activeExam.ans.essayPhotos?.[essayIdx]?.splice(photoIdx, 1);
  const slot = document.getElementById(`ex-es-photos-${essayIdx}`);
  if (slot) slot.innerHTML = renderExamEssayPhotosHTML(essayIdx, activeExam.ans.essayPhotos[essayIdx], false);
  renderExamNavDots(); saveExamAutosave();
}

function extractCleanJsonFromAiText(rawTxt) {
  let t = String(rawTxt || '').trim().replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(t); } catch {}
  const fb = t.indexOf('{'), fa = t.indexOf('[');
  let s = -1, e = -1;
  if (fb !== -1 && (fa === -1 || fb < fa)) { s = fb; e = t.lastIndexOf('}'); }
  else if (fa !== -1) { s = fa; e = t.lastIndexOf(']'); }
  if (s !== -1 && e > s) return JSON.parse(t.slice(s, e + 1));
  throw new Error('AI không trả về đúng định dạng JSON.');
}
async function callStudentVisionModel(prompt, photos, cfg) {
  const models = [...new Set([cfg.model, ...String(cfg.fallbackModels || '').split(/[,;\n]+/).map(s => s.trim())].filter(Boolean))];
  const errs = [];
  for (const m of models) {
    try {
      const parts = [{ text: prompt }];
      (photos || []).slice(0, 2).forEach(u => {
        const mt = String(u).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (mt) parts.push({ inlineData: { mimeType: mt[1], data: mt[2] } });
      });
      const body = { contents: [{ parts }], generationConfig: { temperature: 0.15, maxOutputTokens: 2048, responseMimeType: 'application/json' } };
      let res;
      if (cfg.proxyUrl && cfg.provider === 'gemini') {
        const isW = /\/api\/essay-grade\b/i.test(cfg.proxyUrl);
        res = await fetch(cfg.proxyUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isW ? { model: m, payload: body } : { model: m, ...body }) });
      } else if (cfg.apiKey && cfg.provider === 'gemini') {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey }, body: JSON.stringify(body) });
      } else {
        const epMap = { groq: 'https://api.groq.com/openai/v1/chat/completions', openrouter: 'https://openrouter.ai/api/v1/chat/completions', openai: 'https://api.openai.com/v1/chat/completions', mistral: 'https://api.mistral.ai/v1/chat/completions' };
        const ep = cfg.provider === 'custom' ? cfg.customEndpoint : epMap[cfg.provider];
        if (!ep || !cfg.apiKey) throw new Error('Thiếu Endpoint hoặc API Key AI Vision.');
        const cParts = [{ type: 'text', text: prompt }, ...(photos || []).slice(0, 2).map(u => ({ type: 'image_url', image_url: { url: u } }))];
        res = await fetch(ep, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${cfg.apiKey}` }, body: JSON.stringify({ model: m, messages: [{ role: 'user', content: cParts }], temperature: 0.15, max_tokens: 2048 }) });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
      const txt = cfg.provider === 'gemini'
        ? (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought && p.text).map(p => p.text).join('\n').trim()
        : String(data.choices?.[0]?.message?.content || '').trim();
      if (!txt) throw new Error('AI trả về rỗng');
      return { text: txt, usedModel: m };
    } catch (e) { errs.push(`${m}: ${e.message}`); }
  }
  throw new Error(errs.join(' | '));
}

async function callGeminiVisionEssayGrader(questionObj, photos, typedDraft, apiKey, model, proxyUrl = '', extraOpts = null) {
  const maxPts = Number(questionObj.points || 1.0);
  const rubricText = (questionObj.rubric || []).map((r, i) => `Bước ${i + 1} (${r.pts}đ): ${r.desc}`).join('\n');
  const prompt = `Bạn là giáo viên Vật lí 10 (GDPT 2018) chấm bài tự luận viết tay chính xác khoa học. Tổng điểm tối đa ${maxPts}đ.\n=== ĐỀ BÀI ===\n${questionObj.text}\n=== LỜI GIẢI CHUẨN ===\n${questionObj.solution || '(Theo Rubric)'}\n=== RUBRIC ===\n${rubricText || maxPts}\n=== NHÁP HS ===\n${typedDraft || '(Chấm theo ảnh)'}\nTrả về DUY NHẤT JSON: {"legibility":"Rõ nét","transcribedSummary":"...","rubricResults":[{"stepIndex":0,"earned":0.25,"max":0.25,"comment":"..."}],"totalScore":0.75,"strengths":"...","errors":"...","advice":"..."}`;
  const cfg = {
    provider: extraOpts?.provider || CLASSROOM_ESSAY_AI?.provider || 'gemini',
    model: model || CLASSROOM_ESSAY_AI?.model || 'gemini-3.1-flash-lite',
    fallbackModels: extraOpts?.fallbackModels ?? CLASSROOM_ESSAY_AI?.fallbackModels ?? '',
    customEndpoint: extraOpts?.customEndpoint || CLASSROOM_ESSAY_AI?.customEndpoint || '',
    apiKey: apiKey || '', proxyUrl: proxyUrl || ''
  };
  const res = typeof window.callUniversalAI === 'function'
    ? await window.callUniversalAI({ provider: cfg.provider, models: extraOpts?.models || [cfg.model, ...String(cfg.fallbackModels).split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean)], apiKey: cfg.proxyUrl && cfg.provider === 'gemini' ? '' : cfg.apiKey, proxyUrl: cfg.provider === 'gemini' ? cfg.proxyUrl : '', customEndpoint: cfg.customEndpoint, prompt, images: (photos || []).slice(0, 2), expectJson: true, temperature: 0.15, maxTokens: 2048 })
    : await callStudentVisionModel(prompt, photos, cfg);
  const parsed = extractCleanJsonFromAiText(res.text);
  const safeRubric = (parsed.rubricResults || []).map((r, idx) => {
    const stepMax = Number(questionObj.rubric?.[r.stepIndex ?? idx]?.pts ?? r.max ?? 0.25);
    return { stepIndex: r.stepIndex ?? idx, earned: Math.max(0, Math.min(stepMax, Math.round((Number(r.earned) || 0) * 100) / 100)), max: stepMax, comment: String(r.comment || '') };
  });
  let total = Number(parsed.totalScore);
  if (Number.isNaN(total)) total = safeRubric.reduce((s, r) => s + r.earned, 0);
  total = Math.max(0, Math.min(maxPts, Math.round(total * 100) / 100));
  return { legibility: String(parsed.legibility || 'Rõ nét'), transcribedSummary: String(parsed.transcribedSummary || ''), rubricResults: safeRubric, totalScore: total, strengths: String(parsed.strengths || ''), errors: String(parsed.errors || ''), advice: String(parsed.advice || ''), model: res.usedModel || model, _usedModel: res.usedModel || model, gradedAt: new Date().toISOString() };
}

function renderEssayAiCardHTML(i, aiG, maxPts, trG) {
  let html = '';
  if (trG) {
    html += `<div class="teacher-review-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <b style="color:#065F46;">👩‍🏫 ĐIỂM CHÍNH THỨC CỦA GIÁO VIÊN – BÀI ${i + 1}</b>
        <span class="tag t-essay" style="font-size:13.5px;">${Number(trG.teacherScore || 0).toFixed(2)} / ${maxPts.toFixed(2)}đ</span>
      </div>
      <div style="margin-top:6px;"><b>💬 Nhận xét của cô:</b> ${esc(trG.teacherComment || 'Đã chấm theo Rubric.')}</div>
      ${(trG.annotatedPhotos && trG.annotatedPhotos.length) ? `<div style="margin-top:9px; padding:8px 10px; border-radius:9px; background:var(--danger-soft); border:1.5px solid #F87171;">
        <div style="font-size:12px; font-weight:800; color:#991B1B; margin-bottom:5px;">🖍️ Ảnh Cô giáo đã chấm đỏ (Bấm phóng to):</div>
        <div class="essay-photo-grid" style="margin-top:0;">${trG.annotatedPhotos.map(ap => `<div class="essay-photo-thumb" style="width:190px; border-color:#F87171;"><img src="${ap.dataUrl}" style="height:140px; object-fit:contain;" onclick="openLightbox(this.src,'Chấm đỏ Bài ${i + 1} – Trang ${ap.page}')"><div style="font-size:11px; color:#991B1B; font-weight:800; margin-top:3px;">🖍️ Trang ${ap.page}</div></div>`).join('')}</div>
      </div>` : ''}
    </div>`;
  }
  if (aiG) {
    html += `<div class="ai-grade-card">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
        <b style="color:var(--indigo);">🤖 AI Chấm nhanh (Điểm tạm)</b>
        <span class="tag t-comp" style="font-size:13.5px;">${Number(aiG.totalScore || 0).toFixed(2)} / ${maxPts.toFixed(2)}đ</span>
      </div>
      <div style="font-size:12.4px;"><b>🔎 Tóm tắt:</b> [${esc(aiG.legibility)}] ${esc(aiG.transcribedSummary)}</div>
      ${aiG.strengths ? `<div style="font-size:12.5px; color:var(--emerald);"><b>✅ Điểm tốt:</b> ${esc(aiG.strengths)}</div>` : ''}
      ${aiG.errors ? `<div style="font-size:12.5px; color:var(--danger);"><b>⚠️ Cần sửa:</b> ${esc(aiG.errors)}</div>` : ''}
      ${aiG.advice ? `<div style="font-size:12.5px; color:var(--primary);"><b>💡 Gợi ý:</b> ${esc(aiG.advice)}</div>` : ''}
    </div>`;
  } else if (activeExam?.submitted && !activeExam.reviewMode) {
    const hasWork = (activeExam.ans.essayPhotos?.[i]?.length > 0) || (activeExam.ans.essayDrafts?.[i] || '').trim();
    if (hasWork && CLASSROOM_ESSAY_AI?.enabled && (CLASSROOM_ESSAY_AI.keyEnc || CLASSROOM_ESSAY_AI.proxyUrl)) {
      html += `<div style="margin-top:8px;"><button class="btn btn-indigo btn-sm" onclick="retrySingleEssayAiGrade(${i})">🤖 Chấm nhanh bài ${i + 1} bằng AI Vision</button></div>`;
    }
  }
  return html;
}

async function gradeExamEssaysWithAI() {
  if (!activeExam || activeExam.practiceRetry || activeExam.reviewMode) return;
  if (!(CLASSROOM_ESSAY_AI?.enabled && (CLASSROOM_ESSAY_AI.keyEnc || CLASSROOM_ESSAY_AI.proxyUrl))) return;
  const apiKey = decodeClassroomKey(CLASSROOM_ESSAY_AI.keyEnc), model = CLASSROOM_ESSAY_AI.model, proxyUrl = CLASSROOM_ESSAY_AI.proxyUrl || '';
  if (!apiKey && !proxyUrl) return;
  const essays = activeExam.qsets.essay || [];
  const idxs = essays.map((_, i) => i).filter(i => !activeExam.ans.essayAiGrades?.[i] && ((activeExam.ans.essayPhotos?.[i]?.length > 0) || (activeExam.ans.essayDrafts?.[i] || '').trim().length >= 8));
  if (!idxs.length) return;
  const bar = document.getElementById('examAiStatusBar');
  if (bar) { bar.style.display = 'block'; bar.textContent = `🤖 AI Vision đang chấm nhanh Tự luận (0/${idxs.length})...`; }
  let okCnt = 0;
  for (let k = 0; k < idxs.length; k++) {
    const i = idxs[k];
    if (bar) bar.textContent = `🤖 AI Vision đang chấm Bài ${i + 1} (${k + 1}/${idxs.length})...`;
    try {
      const res = await callGeminiVisionEssayGrader(essays[i], activeExam.ans.essayPhotos?.[i] || [], activeExam.ans.essayDrafts?.[i] || '', apiKey, model, proxyUrl);
      activeExam.ans.essayAiGrades[i] = res; okCnt++;
      const slot = document.getElementById(`ex-es-ai-${i}`);
      if (slot) { slot.innerHTML = renderEssayAiCardHTML(i, res, Number(essays[i].points || 1), null); typeset(slot); }
      recalcSubmittedExam(false);
    } catch {}
  }
  if (okCnt > 0) { renderExamQuestions(); recalcSubmittedExam(true); toast(`🤖 AI đã chấm nhanh xong ${okCnt} bài Tự luận!`); }
}
async function retrySingleEssayAiGrade(i) {
  if (!activeExam || !CLASSROOM_ESSAY_AI?.enabled) return;
  const slot = document.getElementById(`ex-es-ai-${i}`);
  if (slot) slot.innerHTML = `<div class="ai-grade-card">⏳ Đang gọi AI Vision chấm Bài ${i + 1}...</div>`;
  try {
    const q = activeExam.qsets.essay[i];
    const res = await callGeminiVisionEssayGrader(q, activeExam.ans.essayPhotos?.[i] || [], activeExam.ans.essayDrafts?.[i] || '', decodeClassroomKey(CLASSROOM_ESSAY_AI.keyEnc), CLASSROOM_ESSAY_AI.model, CLASSROOM_ESSAY_AI.proxyUrl || '');
    activeExam.ans.essayAiGrades[i] = res;
    if (slot) { slot.innerHTML = renderEssayAiCardHTML(i, res, Number(q.points || 1), null); typeset(slot); }
    recalcSubmittedExam(true);
  } catch (e) { if (slot) slot.innerHTML = `<div style="color:var(--danger); font-size:12.5px;">❌ Lỗi AI: ${esc(e.message)}</div>`; }
}

/* ==================== TWO-WAY REVIEW RECEIVER & ESSAY RESUBMIT (?resub=) ==================== */
function getLocalResubDoneIso(rc) { try { return rc ? (localStorage.getItem('vl10_resub_done_' + rc) || '') : ''; } catch { return ''; } }
function setLocalResubDoneIso(rc, iso) { try { if (rc && iso) localStorage.setItem('vl10_resub_done_' + rc, iso); } catch {} }
function hasStudentCompletedResubmitWindow(rc, histIso, openIso) {
  const doneMs = Math.max(Date.parse(histIso || '') || 0, Date.parse(getLocalResubDoneIso(rc) || '') || 0);
  if (!doneMs) return false;
  const openMs = Date.parse(openIso || '') || 0;
  return !(openMs > 0 && openMs > doneMs);
}
function getResolvedEssayMetaForHistory(h) {
  if (!h) return [];
  if (Array.isArray(h.essayDataMeta) && h.essayDataMeta.length > 0) return h.essayDataMeta;
  const toMeta = (q) => ({ qId: q.id, lessonId: q.lessonId || '', maxPts: Number(q.points || 1), text: q.text || '', imgKey: q.imgKey || '', draft: '', photoCount: 0, photoSplit: true, aiGrade: null, rubricChecked: [] });
  if (Array.isArray(h.examQIds) && h.examQIds.length) {
    const f = h.examQIds.map(id => QUESTION_MAP.get(id)).filter(q => q && q.type === 'essay');
    if (f.length) { h.essayDataMeta = f.map(toMeta); return h.essayDataMeta; }
  }
  if (Array.isArray(h.essayReviews) && h.essayReviews.length) {
    const f = h.essayReviews.map(r => QUESTION_MAP.get(r?.qId)).filter(Boolean);
    if (f.length) { h.essayDataMeta = f.map(toMeta); return h.essayDataMeta; }
  }
  const offM = String(h.title || '').match(/(?:MÃ\s*10([1-5])|SỐ\s*0?([1-5]))/i);
  if (offM) {
    const f = QUESTIONS.filter(q => q.source === `Đề CK1 #0${offM[1] || offM[2]}` && q.type === 'essay');
    if (f.length) { h.essayDataMeta = f.map(toMeta); return h.essayDataMeta; }
  }
  return [];
}
function findMatchingHistoryForAssignment(assignId) {
  if (!assignId) return null;
  const list = (stu.examHistory || []).filter(h => h && (h.assignId === assignId || h.matrixId === assignId)).sort((a, b) => new Date(b.iso || 0) - new Date(a.iso || 0));
  return list.find(h => getResolvedEssayMetaForHistory(h).length > 0) || list[0] || null;
}
function isHistoryEssayResubmitAllowed(h) {
  if (!h || !getResolvedEssayMetaForHistory(h).length) return false;
  if (h.allowEssayResubmit === true && !hasStudentCompletedResubmitWindow(h.reviewCode, h.essayResubmittedAt, h.allowEssayResubmitAt || '')) return true;
  if (h.assignId && ASSIGN_RESUBMIT_MAP[h.assignId] === true && h.reviewStatus !== 'REVIEWED' && !hasStudentCompletedResubmitWindow(h.reviewCode, h.essayResubmittedAt, ASSIGN_RESUBMIT_AT_MAP[h.assignId] || '')) return true;
  return false;
}
function isResubmitOpenForHistoryAndAssign(h, a) {
  if (!h || !getResolvedEssayMetaForHistory(h).length) return false;
  if (isHistoryEssayResubmitAllowed(h)) return true;
  if (a && a.allowEssayResubmit && h.reviewStatus !== 'REVIEWED') {
    return !hasStudentCompletedResubmitWindow(h.reviewCode, h.essayResubmittedAt, String(a.allowEssayResubmitAt || ASSIGN_RESUBMIT_AT_MAP[a.id] || ''));
  }
  return false;
}
function isExamEntryEssayResubmitAllowed(histId, assignId) {
  const h = (stu.examHistory || []).find(x => x && x.id === histId);
  if (h && isHistoryEssayResubmitAllowed(h)) return true;
  if (assignId && (ASSIGN_RESUBMIT_MAP[assignId] === true || (activeAssignment?.id === assignId && activeAssignment?.allowEssayResubmit))) {
    if (!h) return true;
    if (h.reviewStatus === 'REVIEWED') return false;
    return !hasStudentCompletedResubmitWindow(h.reviewCode, h.essayResubmittedAt, String(ASSIGN_RESUBMIT_AT_MAP[assignId] || activeAssignment?.allowEssayResubmitAt || ''));
  }
  return false;
}
function refreshAssignBannerResubmitBtn() {
  const btn = document.getElementById('btnAssignEssayResub');
  if (!btn || !activeAssignment) return;
  const m = findMatchingHistoryForAssignment(activeAssignment.id);
  btn.style.display = (m && getResolvedEssayMetaForHistory(m).length > 0 && isResubmitOpenForHistoryAndAssign(m, activeAssignment)) ? 'inline-flex' : 'none';
}
function openResubmitForActiveAssignment() {
  if (!activeAssignment) return;
  const m = findMatchingHistoryForAssignment(activeAssignment.id);
  if (!m || !getResolvedEssayMetaForHistory(m).length) { toast('ℹ️ Chưa thấy bài cũ — nếu dùng máy khác hãy mở Link nộp lại TL riêng do Cô gửi!'); return; }
  openStudentEssayResubmitModal(m.id);
}

async function syncStudentEssayReviews(notify = false) {
  if (!navigator.onLine) { if (notify) toast('📡 Cần Internet để đồng bộ nhận xét & điểm!'); return; }
  let resubOpenedCnt = 0, updatedCnt = 0;
  try {
    const asRaw = await fbRequest('assignments', 'GET', null, false);
    Object.values(asRaw || {}).forEach(a => {
      if (a?.id) { ASSIGN_RESUBMIT_MAP[a.id] = !!a.allowEssayResubmit; ASSIGN_RESUBMIT_AT_MAP[a.id] = String(a.allowEssayResubmitAt || ''); }
    });
  } catch {}
  const candidates = (stu.examHistory || []).filter(h => h.reviewCode || h.assignId);
  for (const h of candidates) {
    const prevAllowed = isHistoryEssayResubmitAllowed(h);
    if (h.reviewCode) {
      try {
        const rev = await fbRequest(`essay_reviews/${encodeURIComponent(h.reviewCode)}`, 'GET', null, false);
        if (rev && typeof rev === 'object') {
          if (Array.isArray(rev.essayMetaLight) && rev.essayMetaLight.length && (!Array.isArray(h.essayDataMeta) || !h.essayDataMeta.length)) {
            h.essayDataMeta = rev.essayMetaLight.map(x => ({ ...x, photoSplit: true }));
          }
          if (typeof rev.allowEssayResubmit === 'boolean') {
            h.allowEssayResubmitAt = String(rev.allowEssayResubmitAt || '');
            h.allowEssayResubmit = !!rev.allowEssayResubmit && !hasStudentCompletedResubmitWindow(h.reviewCode, h.essayResubmittedAt, h.allowEssayResubmitAt);
            if (!prevAllowed && h.allowEssayResubmit) resubOpenedCnt++;
          }
          if (rev.status === 'REVIEWED' && !h.allowEssayResubmit) {
            const changed = h.reviewStatus !== 'REVIEWED' || h.reviewedAt !== rev.reviewedAt || Number(h.score) !== Number(rev.totalScore);
            h.p4 = Number(rev.p4 ?? h.p4); h.score = Number(rev.totalScore ?? h.score); h.reviewStatus = 'REVIEWED';
            h.essayReviews = rev.essayReviews || []; h.teacherComment = rev.overallComment || ''; h.reviewedAt = rev.reviewedAt || '';
            if (changed) updatedCnt++;
          }
        }
      } catch {}
    }
  }
  saveStu(false);
  renderHome(); refreshAssignBannerResubmitBtn(); renderPublicMatrixExamsLobby();
  if (document.getElementById('view-progress')?.classList.contains('active')) renderProgress();
  if (updatedCnt > 0) toast(`🎉 Cô giáo đã chấm lại & trả nhận xét cho ${updatedCnt} bài thi!`);
  else if (resubOpenedCnt > 0) toast(`🔓 Cô giáo đã mở quyền nộp lại Tự luận cho ${resubOpenedCnt} bài!`);
  else if (notify) toast('✅ Đã đồng bộ mới nhất từ Cổng Giáo viên!');
}

function openStudentReviewModal(histId) {
  const h = (stu.examHistory || []).find(x => x.id === histId);
  if (!h) return;
  document.getElementById('srModalTitle').textContent = `👩‍🏫 Kết quả chính thức: ${h.title}`;
  const body = document.getElementById('srModalBody');
  const p13 = (Number(h.p1 || 0) + Number(h.p2 || 0) + Number(h.p3 || 0)).toFixed(2);
  body.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
      <span style="font-size:12.2px; color:var(--muted); font-weight:600;">📄 Phiếu phản hồi chính thức từ Giáo viên</span>
      <div class="btn-row">
        <button type="button" class="btn btn-outline btn-sm" onclick="closeModal('studentReviewModal'); openExamReviewMode('${escJsAttr(histId)}')">👁️ Xem lại toàn bộ đề</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="printStudentReviewPDF('${escJsAttr(histId)}')">🖨️ In PDF A4</button>
      </div>
    </div>
    <div class="g4" style="margin-bottom:12px;">
      <div class="kpi"><div class="k-lbl">Tổng điểm</div><div class="k-val" style="color:var(--emerald);">${Number(h.score || 0).toFixed(2)}</div><div class="k-sub">Thang 10</div></div>
      <div class="kpi"><div class="k-lbl">Trắc nghiệm (P1–P3)</div><div class="k-val">${p13}</div><div class="k-sub">P1:${h.p1} | P2:${h.p2} | P3:${h.p3}</div></div>
      <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">Tự luận (P4)</div><div class="k-val" style="color:var(--amber);">${Number(h.p4 || 0).toFixed(2)}</div><div class="k-sub">GV rà soát</div></div>
      <div class="kpi" style="border-top-color:var(--indigo)"><div class="k-lbl">Ngày trả bài</div><div class="k-val" style="font-size:13.5px; padding-top:6px;">${h.reviewedAt ? new Date(h.reviewedAt).toLocaleString('vi-VN') : (h.date || '')}</div></div>
    </div>
    ${h.teacherComment ? `<div class="teacher-review-card" style="margin-bottom:12px;"><b>🌟 Lời nhắn chung của Cô giáo:</b><div style="margin-top:4px; white-space:pre-line;">${esc(h.teacherComment)}</div></div>` : ''}
    ${(h.essayReviews || []).map((r, i) => `<div class="q-box" style="padding:12px 14px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <b>Bài Tự luận ${i + 1} (<code>${esc(r.qId || '')}</code>)</b>
        <span class="tag t-essay" style="font-size:13px;">👩‍🏫 ${Number(r.teacherScore || 0).toFixed(2)} / ${Number(r.maxPts || 1).toFixed(2)}đ</span>
      </div>
      <div style="margin-top:6px; font-size:13.3px;"><b>💬 Nhận xét:</b> ${esc(r.teacherComment || 'Đã chấm theo Rubric.')}</div>
      ${(r.annotatedPhotos && r.annotatedPhotos.length) ? `<div class="essay-photo-grid">${r.annotatedPhotos.map(ap => `<div class="essay-photo-thumb" style="width:200px; border-color:#F87171;"><img src="${ap.dataUrl}" style="height:150px; object-fit:contain;" onclick="openLightbox(this.src,'Chấm đỏ Trang ${ap.page}')"><div style="font-size:11px; color:#991B1B; font-weight:800; margin-top:3px;">🖍️ Trang ${ap.page}</div></div>`).join('')}</div>` : ''}
    </div>`).join('')}`;
  document.getElementById('studentReviewModal').classList.add('open');
  typeset(body);
}

function printStudentReviewPDF(histId) {
  const h = (stu.examHistory || []).find(x => x.id === histId);
  if (!h) return;
  const p13 = (Number(h.p1 || 0) + Number(h.p2 || 0) + Number(h.p3 || 0)).toFixed(2);
  const esHtml = (h.essayReviews || []).map((r, i) => {
    const qRef = QUESTION_MAP.get(r.qId) || {};
    const ph = (r.annotatedPhotos || []).filter(ap => ap?.dataUrl);
    return `<div style="border:1px solid #CBD5E1; border-radius:8px; padding:9px 12px; margin-bottom:9px; break-inside:avoid;">
      <div style="display:flex; justify-content:space-between; font-weight:800; color:#004D40; border-bottom:1px dashed #CBD5E1; padding-bottom:4px; margin-bottom:5px;">
        <span>Bài Tự luận ${i + 1}</span><span>GV chấm: ${Number(r.teacherScore || 0).toFixed(2)} / ${Number(r.maxPts || 1).toFixed(2)}đ</span>
      </div>
      ${qRef.text ? `<div style="font-size:11px; color:#334155; margin-bottom:4px;"><b>Đề bài:</b> ${esc(qRef.text)}</div>` : ''}
      <div><b>💬 Nhận xét của cô:</b> ${esc(r.teacherComment || 'Đã chấm theo Rubric.')}</div>
      ${ph.length ? `<div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:6px;">${ph.map(ap => `<img src="${ap.dataUrl}" style="max-width:340px; max-height:300px; border:1.5px solid #F87171; border-radius:6px;">`).join('')}</div>` : ''}
    </div>`;
  }).join('');
  const doc = `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Phiếu phản hồi ${esc(stu.name)}</title>
    <style>@page{size:A4 portrait;margin:10mm;}body{font-family:'Segoe UI',Arial,sans-serif;font-size:12px;color:#0F172A;margin:0;} .h{border-bottom:2px solid #004D40;padding-bottom:6px;margin-bottom:10px;display:flex;justify-content:space-between;} .k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:10px 0;} .kb{border:1px solid #CBD5E1;border-top:3px solid #004D40;border-radius:6px;padding:6px;text-align:center;} @media print{.nb{display:none!important;}}</style></head><body>
    <div class="nb" style="background:#E0F2F1;padding:8px 12px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;"><b>📄 Phiếu kết quả Vật lí 10</b><button onclick="window.print()" style="background:#004D40;color:#fff;border:none;padding:6px 14px;border-radius:7px;font-weight:700;cursor:pointer;">🖨️ In / Lưu PDF</button></div>
    <div class="h"><div><b>TRƯỜNG THPT SỐ 2 QUANG TRUNG</b><br>Tổ Vật lí – Công nghệ</div><div style="text-align:right;"><b>PHIẾU PHẢN HỒI BÀI LÀM</b><br>${esc(h.date || '')}</div></div>
    <h2 style="text-align:center;color:#004D40;margin:4px 0;">${esc(h.title || '')}</h2>
    <div style="text-align:center;margin-bottom:8px;">Học sinh: <b>${esc(stu.name || '')}</b> • Lớp: <b>${esc(stu.cls || '')}</b>${h.examCode ? ` • Mã đề: <b>${esc(h.examCode)}</b>` : ''}</div>
    <div class="k"><div class="kb"><div>TỔNG ĐIỂM</div><b style="font-size:18px;color:#059669;">${Number(h.score || 0).toFixed(2)}</b></div><div class="kb"><div>P1–P3</div><b>${p13}</b></div><div class="kb"><div>P4 (TL)</div><b>${Number(h.p4 || 0).toFixed(2)}</b></div><div class="kb"><div>TRẠNG THÁI</div><b>${h.reviewStatus === 'REVIEWED' ? 'Đã chấm' : 'Đã nộp'}</b></div></div>
    ${h.teacherComment ? `<div style="background:#D1FAE5;border-left:4px solid #004D40;padding:9px 12px;border-radius:6px;margin-bottom:10px;white-space:pre-line;"><b>🌟 Nhận xét chung:</b>\n${esc(h.teacherComment)}</div>` : ''}
    ${esHtml}</body></html>`;
  const w = window.open('', '_blank', 'width=900,height=720');
  if (w) { w.document.open(); w.document.write(doc); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch {} }, 400); }
}

/* ==================== URL ASSIGNMENTS (?assign=) & CROSS-DEVICE RESUBMIT (?resub=) ==================== */
async function checkUrlAssignment() {
  const aid = new URLSearchParams(window.location.search).get('assign');
  if (!aid) return;
  try {
    const data = await fbRequest(`assignments/${encodeURIComponent(aid)}`, 'GET', null, false);
    if (!data) return;
    activeAssignment = data;
    let autoNote = '';
    if (isSingleConcreteClass(data.cls)) {
      const targetCls = normClassKey(data.cls);
      if (normClassKey(stu.cls || '') !== targetCls && (!stu.profileLocked || !stu.name)) {
        stu.cls = targetCls; saveStu(false); syncClassSelectorUI();
        await fetchClassVerifyIndex(targetCls, false);
        verifyStudentNameZeroPII(false);
        autoNote = ` • ✅ Tự chọn lớp ${targetCls}`;
      }
    }
    if (data.id) { ASSIGN_RESUBMIT_MAP[data.id] = !!data.allowEssayResubmit; ASSIGN_RESUBMIT_AT_MAP[data.id] = String(data.allowEssayResubmitAt || ''); }
    document.getElementById('assignBannerText').textContent = `${data.title} (Lớp ${data.cls}${data.due ? ' • Hạn: ' + data.due : ''}${autoNote}${data.allowEssayResubmit ? ' • 📷 Mở nộp lại TL' : ''})`;
    document.getElementById('assignBanner').style.display = 'flex';
    refreshAssignBannerResubmitBtn();
  } catch {}
}
async function launchActiveAssignment() {
  if (!activeAssignment) return;
  const prevSub = findMatchingHistoryForAssignment(activeAssignment.id);
  if (prevSub && getResolvedEssayMetaForHistory(prevSub).length > 0 && isResubmitOpenForHistoryAndAssign(prevSub, activeAssignment)) {
    openStudentEssayResubmitModal(prevSub.id); return;
  }
  if (isSingleConcreteClass(activeAssignment.cls)) {
    const targetCls = normClassKey(activeAssignment.cls);
    if (normClassKey(stu.cls || '') !== targetCls) {
      if (await uiConfirm(`Nhiệm vụ giao cho lớp ${targetCls}, hồ sơ em đang là ${stu.cls || 'chưa chọn'}. Chuyển sang lớp ${targetCls} trước khi làm bài?`)) {
        stu.cls = targetCls; saveStu(true); syncClassSelectorUI(); verifyStudentNameZeroPII(false);
      }
    }
  }
  goTab('exam');
  const m = activeAssignment.mode || '';
  if (m === 'MATRIX_BLUEPRINT' && activeAssignment.matrixConfig) startMatrixBlueprintExam(activeAssignment, false);
  else if (m.startsWith('OFF')) startOfficialExam(parseInt(m.replace('OFF', ''), 10), activeAssignment.id);
  else if (m === 'CUSTOM') startCustomLessonsExam(activeAssignment.lessons, activeAssignment.title, activeAssignment.id);
  else startRandomMatrixExam(activeAssignment.id);
}

let _serState = null;
async function checkUrlEssayResubmit() {
  const code = (new URLSearchParams(window.location.search).get('resub') || '').trim();
  if (!code) return;
  toast('⏳ Đang tải đúng các câu Tự luận của bài cũ...');
  try {
    const rev = await fbRequest(`essay_reviews/${encodeURIComponent(code)}`, 'GET', null, false);
    if (!rev?.subId) { toast('⚠️ Không tìm thấy mã nộp lại Tự luận này!'); return; }
    if (rev.allowEssayResubmit !== true) { toast('🔒 Cô giáo đã khóa quyền nộp lại Tự luận cho bài này.'); return; }
    const openedAt = String(rev.allowEssayResubmitAt || '');
    const localMatch = (stu.examHistory || []).find(x => x && (x.reviewCode === code || x.id === rev.subId));
    if (hasStudentCompletedResubmitWindow(code, localMatch?.essayResubmittedAt || '', openedAt)) { toast('✅ Em đã nộp lại cho lượt mở này rồi!'); return; }
    if (localMatch) {
      localMatch.allowEssayResubmit = true; localMatch.allowEssayResubmitAt = openedAt;
      if (Array.isArray(rev.essayMetaLight) && rev.essayMetaLight.length && !localMatch.essayDataMeta?.length) localMatch.essayDataMeta = rev.essayMetaLight.map(x => ({ ...x, photoSplit: true }));
      saveStu(false); openStudentEssayResubmitModal(localMatch.id);
    } else openStudentEssayResubmitModal(null, { ...rev, reviewCode: code });
  } catch (e) { toast('❌ Lỗi tải link nộp lại TL: ' + e.message); }
}

function openStudentEssayResubmitModal(histId, crossDeviceRev = null) {
  const h = histId ? (stu.examHistory || []).find(x => x && x.id === histId) : null;
  let essayMeta = [], isCrossDevice = false;
  if (h) {
    essayMeta = getResolvedEssayMetaForHistory(h);
    if (!essayMeta.length) { toast('ℹ️ Bài này không có câu Tự luận.'); return; }
    if (!isHistoryEssayResubmitAllowed(h) && !(activeAssignment?.id === h.assignId && isResubmitOpenForHistoryAndAssign(h, activeAssignment))) {
      toast('🔒 Cô giáo đang khóa quyền nộp lại Tự luận!'); return;
    }
  } else if (crossDeviceRev?.subId && crossDeviceRev.targetCKey) {
    isCrossDevice = true; essayMeta = Array.isArray(crossDeviceRev.essayMetaLight) ? crossDeviceRev.essayMetaLight : [];
    if (!essayMeta.length) { toast('⚠️ Không có danh sách câu Tự luận!'); return; }
  } else return;

  const isSameActive = !isCrossDevice && activeExam && activeExam.historyId === h.id;
  const photos = essayMeta.map((_, i) => (isSameActive && Array.isArray(activeExam.ans?.essayPhotos?.[i])) ? activeExam.ans.essayPhotos[i].slice(0, 2) : []);
  const drafts = essayMeta.map((ed, i) => (isSameActive && activeExam.ans?.essayDrafts?.[i]) ? String(activeExam.ans.essayDrafts[i]) : String(ed.draft || ''));
  _serState = { histId: h ? h.id : null, crossDeviceRev: isCrossDevice ? crossDeviceRev : null, essayMeta, photos, drafts, saving: false };

  const srcObj = isCrossDevice ? crossDeviceRev : h;
  const p13 = (Number(srcObj.p1 || 0) + Number(srcObj.p2 || 0) + Number(srcObj.p3 || 0)).toFixed(2);
  document.getElementById('serModalTitle').textContent = `📷 Nộp lại / Bổ sung Tự luận: ${srcObj.examTitle || srcObj.title || ''}`;
  const body = document.getElementById('serModalBody');
  body.innerHTML = `
    <div style="background:var(--primary-soft); border:1.5px solid var(--primary); border-radius:11px; padding:10px 13px; margin-bottom:13px; font-size:12.8px;">
      <b>🔓 Cô giáo đã mở quyền bổ sung Phần IV Tự luận!</b> • Điểm P1–P3 khóa cứng: <b>${p13}đ</b>${srcObj.examCode ? ` • Mã đề: <code>${esc(srcObj.examCode)}</code>` : ''}
    </div>
    ${essayMeta.map((ed, i) => {
      const qRef = QUESTION_MAP.get(ed.qId) || {};
      const qImg = imgSrc(qRef.imgKey || ed.imgKey || '');
      return `<div class="q-box" style="padding:13px 15px; margin-bottom:12px;">
        <b style="color:var(--primary);">Bài Tự luận ${i + 1} (${Number(ed.maxPts || qRef.points || 1).toFixed(2)}đ)</b>
        <div style="white-space:pre-line; font-size:13.4px; margin:6px 0 8px;">${esc(ed.text || qRef.text || '')}</div>
        ${qImg ? `<img class="q-img" src="${qImg}" style="max-height:190px;" onclick="openLightbox(this.src,'Hình Bài ${i + 1}')">` : ''}
        <div class="essay-upload-zone">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <b style="font-size:12.6px; color:var(--primary);">📷 Chụp / Tải ảnh mới (tối đa 2 ảnh):</b>
            <div class="btn-row">
              <label class="btn btn-primary btn-sm" style="margin:0; cursor:pointer;">📸 Chụp ảnh <input type="file" accept="image/*" capture="environment" style="display:none;" onchange="handleSerEssayPhoto(${i}, event)"></label>
              <label class="btn btn-outline btn-sm" style="margin:0; cursor:pointer;">🖼️ Chọn ảnh <input type="file" accept="image/*" multiple style="display:none;" onchange="handleSerEssayPhoto(${i}, event)"></label>
            </div>
          </div>
          <div id="ser-photos-${i}" class="essay-photo-grid">${renderSerPhotosHTML(i, photos[i])}</div>
        </div>
        <textarea id="ser-draft-${i}" rows="3" style="margin-top:8px;" placeholder="Gõ bổ sung lời giải nháp..." oninput="if(_serState) _serState.drafts[${i}]=this.value;">${esc(drafts[i])}</textarea>
      </div>`;
    }).join('')}`;
  document.getElementById('studentEssayResubmitModal').classList.add('open');
  typeset(body);
}
function renderSerPhotosHTML(essayIdx, photos) {
  if (!photos?.length) return `<div style="font-size:12px; color:var(--muted);">Chưa chọn ảnh mới.</div>`;
  return photos.map((src, pi) => `<div class="essay-photo-thumb">
    <img src="${src}" onclick="openLightbox(this.src,'Ảnh nộp lại Trang ${pi + 1}')">
    <div class="essay-photo-actions">
      <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 7px; font-size:11px;" onclick="rotateSerEssayPhoto(${essayIdx},${pi})">🔄 Xoay</button>
      <button type="button" class="btn btn-danger btn-sm" style="padding:2px 7px; font-size:11px;" onclick="removeSerEssayPhoto(${essayIdx},${pi})">🗑️</button>
    </div>
  </div>`).join('');
}
async function handleSerEssayPhoto(essayIdx, ev) {
  if (!_serState) return;
  const files = Array.from(ev.target.files || []); ev.target.value = '';
  const arr = _serState.photos[essayIdx];
  for (const f of files) {
    if (arr.length >= 2) { toast('⚠️ Tối đa 2 ảnh/bài!'); break; }
    try { arr.push(await compressEssayFileToDataUrl(f)); } catch (e) { toast('❌ ' + e.message); }
  }
  const slot = document.getElementById(`ser-photos-${essayIdx}`);
  if (slot) slot.innerHTML = renderSerPhotosHTML(essayIdx, arr);
}
function rotateSerEssayPhoto(essayIdx, photoIdx) {
  const src = _serState?.photos?.[essayIdx]?.[photoIdx]; if (!src) return;
  const img = new Image();
  img.onload = () => {
    const cv = document.createElement('canvas'); cv.width = img.height; cv.height = img.width;
    const ctx = cv.getContext('2d'); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(Math.PI / 2); ctx.drawImage(img, -img.width / 2, -img.height / 2);
    _serState.photos[essayIdx][photoIdx] = cv.toDataURL('image/jpeg', 0.8);
    const slot = document.getElementById(`ser-photos-${essayIdx}`);
    if (slot) slot.innerHTML = renderSerPhotosHTML(essayIdx, _serState.photos[essayIdx]);
  };
  img.src = src;
}
function removeSerEssayPhoto(essayIdx, photoIdx) {
  if (!_serState) return;
  _serState.photos?.[essayIdx]?.splice(photoIdx, 1);
  const slot = document.getElementById(`ser-photos-${essayIdx}`);
  if (slot) slot.innerHTML = renderSerPhotosHTML(essayIdx, _serState.photos[essayIdx]);
}
async function submitStudentEssayResubmit() {
  if (!_serState || _serState.saving) return;
  const isCrossDevice = !!_serState.crossDeviceRev, rev = _serState.crossDeviceRev;
  const h = !isCrossDevice ? (stu.examHistory || []).find(x => x && x.id === _serState.histId) : null;
  if (!isCrossDevice && !h) return;

  const rawPhotosMap = {};
  let totalPhotos = 0, totalDraftChars = 0;
  const newEssayMeta = (_serState.essayMeta || []).map((ed, i) => {
    const pArr = (_serState.photos[i] || []).slice(0, 2);
    const dTxt = String(_serState.drafts[i] ?? document.getElementById(`ser-draft-${i}`)?.value ?? '').trim();
    if (pArr.length) { rawPhotosMap[String(i)] = pArr; totalPhotos += pArr.length; }
    totalDraftChars += dTxt.length;
    return { ...ed, draft: dTxt, photoCount: pArr.length, photoSplit: true, aiGrade: null };
  });
  if (totalPhotos === 0 && totalDraftChars === 0) { toast('⚠️ Chụp ít nhất 1 ảnh hoặc gõ lời giải trước khi gửi!'); return; }

  const btn = document.getElementById('btnSerSubmit');
  _serState.saving = true;
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang gửi...'; }
  const srcObj = isCrossDevice ? rev : h;
  const clsNorm = isCrossDevice ? String(rev.targetCKey || '10A1').toUpperCase() : normClassKey(h.studentClass || stu.cls || '10A1');
  const cKey = isCrossDevice ? clsNorm : slugKey(clsNorm).toUpperCase();
  const subId = isCrossDevice ? rev.subId : h.id;
  const reviewCode = isCrossDevice ? (rev.reviewCode || '') : (h.reviewCode || '');
  const nowIso = new Date().toISOString();
  const nextCnt = Number(srcObj.essayResubmitCount || 0) + 1;
  const p13 = Number(srcObj.p1 || 0) + Number(srcObj.p2 || 0) + Number(srcObj.p3 || 0);
  const maxRaw = Number(srcObj.maxRaw || 10);
  const baseScaled = maxRaw > 0 ? Math.min(10, +((p13 / maxRaw) * 10).toFixed(2)) : Number(srcObj.score || srcObj.totalScore || 0);
  const patchPayload = { score: baseScaled, p4: 0, reviewStatus: 'PENDING_TEACHER', allowEssayResubmit: false, essayResubmitCount: nextCnt, essayResubmittedAt: nowIso, essayData: newEssayMeta };

  try {
    if (totalPhotos > 0) await fbRequest(`essay_photos/${encodeURIComponent(cKey)}/${encodeURIComponent(subId)}/raw`, 'PUT', rawPhotosMap, false);
    await fbRequest(`submissions/${encodeURIComponent(cKey)}/${encodeURIComponent(subId)}`, 'PATCH', patchPayload, false);
    if (reviewCode) setLocalResubDoneIso(reviewCode, nowIso);
    if (h) {
      Object.assign(h, { essayDataMeta: newEssayMeta, totalPhotos, p4: 0, score: baseScaled, reviewStatus: 'PENDING_TEACHER', allowEssayResubmit: false, essayResubmitCount: nextCnt, essayResubmittedAt: nowIso, cloudSynced: true });
      saveStu(true);
    }
    if (isCrossDevice) { try { window.history.replaceState({}, '', window.location.pathname + window.location.hash); } catch {} }
    renderHome(); if (document.getElementById('view-progress')?.classList.contains('active')) renderProgress();
    refreshAssignBannerResubmitBtn(); renderPublicMatrixExamsLobby();
    closeModal('studentEssayResubmitModal');
    toast(`✅ Đã nộp lại bài Tự luận thành công (${totalPhotos} ảnh • Lần ${nextCnt})!`);
  } catch (e) { toast('❌ Lỗi gửi bài nộp lại: ' + e.message); }
  finally { if (_serState) _serState.saving = false; if (btn) { btn.disabled = false; btn.textContent = '☁️ Gửi bài Tự luận mới lên GV'; } }
}

/* ==================== GLOBAL KEYBOARD SHORTCUTS, WEBVIEW GUARD & BOOTSTRAP ==================== */
document.addEventListener('keydown', (e) => {
  const dlg = document.getElementById('uiDialogModal');
  if (dlg?.classList.contains('open')) {
    if (e.key === 'Escape') { e.preventDefault(); resolveUiDialog(false); }
    else if (e.key === 'Enter' && _uiDialogMode === 'prompt') { e.preventDefault(); resolveUiDialog(true); }
    return;
  }
  const pinMod = document.getElementById('studentPinModal');
  if (pinMod?.classList.contains('open')) {
    if (e.key === 'Escape') { e.preventDefault(); resolveStudentPinModal(false); }
    return;
  }
  if (isOfficialExamLive()) {
    const k = (e.key || '').toUpperCase();
    if (e.key === 'F12' || (e.ctrlKey && e.shiftKey && ['I','J','C'].includes(k)) || (e.ctrlKey && k === 'U')) {
      e.preventDefault();
      recordIntegrityEvent('DEVTOOLS_SHORTCUT', `Bấm phím tắt ${k} trong phòng thi`, true);
      toast('🛡️ Không mở công cụ nhà phát triển khi đang thi!');
      return;
    }
  }
  if (e.key === 'Escape') {
    if (document.getElementById('imgLightbox')?.classList.contains('open')) { closeLightbox(); return; }
    const openModals = [...document.querySelectorAll('.modal-backdrop.open')];
    if (openModals.length) { openModals[openModals.length - 1].classList.remove('open'); return; }
  }
  const flashView = document.getElementById('view-flash');
  const tag = (document.activeElement?.tagName || '').toUpperCase();
  if (flashView?.classList.contains('active') && document.getElementById('fcCardsPanel')?.style.display !== 'none' && !['INPUT','TEXTAREA','SELECT'].includes(tag)) {
    if (e.code === 'Space') { e.preventDefault(); flipFlashcard(); }
    if (e.key === 'ArrowRight') moveFlash(1);
    if (e.key === 'ArrowLeft') moveFlash(-1);
    if (e.key === '1') rateFlashSRS(1);
    if (e.key === '2') rateFlashSRS(2);
    if (e.key === '3') rateFlashSRS(3);
  }
});

function handleStartupTabRoute() {
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('assign') || params.get('resub')) return;
    const tab = (params.get('tab') || '').trim().toLowerCase();
    const sub = (params.get('sub') || '').trim().toLowerCase();
    const validTabs = ['home', 'guide', 'flash', 'practice', 'exam', 'progress', 'teacher'];
    const validSubs = ['overview', 'essays', 'matrix', 'roster', 'cms', 'heatmap', 'assign', 'ai'];
    if (tab === 'teacher') {
      if (validSubs.includes(sub)) window._pendingTeacherSub = sub;
      goTab('teacher');
    } else if (validTabs.includes(tab) && tab !== 'home') goTab(tab);
  } catch {}
}

function checkInAppWebViewBanner() {
  const ua = navigator.userAgent || '';
  const isInApp = /Zalo|FBAN|FBAV|Messenger|Line\//i.test(ua);
  const el = document.getElementById('inAppWebViewNotice');
  if (el && isInApp) el.style.display = 'flex';
}

window.addEventListener('DOMContentLoaded', () => {
  loadLocalCmsCache();
  rebuildActiveData();
  hydrateCmsCacheFromIDB();
  loadStu();
  syncPdfShowIntegrityControls(getPdfShowIntegrityPref());
  updateMistakeBadges();
  updateOutboxBadge();
  refreshIdbOutboxCounts();
  nextQuote();
  renderHome();
  checkInAppWebViewBanner();
  checkUrlAssignment();
  checkUrlEssayResubmit();
  handleStartupTabRoute();
  flushOutbox(false);
  syncCmsFromFirebase(false);
  loadClassroomEssayAiConfig();
  loadExamServerConfig();
  loadPublicMatrixExams(false);
  setTimeout(() => hydrateStudentStateFromCloud(false), 900);
  setTimeout(() => syncStudentEssayReviews(false), 1600);
  setTimeout(() => typeset(), 800);
});