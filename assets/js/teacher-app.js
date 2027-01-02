/* ==================== VAT LI 10 MASTER PROMAX v8 - TEACHER MODULE ==================== */

function initTeacherTab() {
  const rawSaved = APP_CONFIG.firebase.apiKey || localStorage.getItem('vl10_fb_apikey') || '';
  const mKey = rawSaved.match(/AIza[0-9A-Za-z_\-]{20,}/);
  const savedKey = mKey ? mKey[0] : rawSaved.trim();
  const kInp = document.getElementById('tFbApiKey');
  if (kInp && !kInp.value) kInp.value = savedKey;

  // Restore Multi-AI Provider, Models & per-provider API Key
  if (typeof initTeacherMultiAiUI === 'function') initTeacherMultiAiUI();

  if (!teacherAuth.idToken) {
    try {
      const s = JSON.parse(sessionStorage.getItem('vl10_teacher_auth') || 'null');
      if (s && s.idToken && s.uid === APP_CONFIG.firebase.teacherUid) teacherAuth = s;
    } catch {}
  }
  const authed = !!(teacherAuth.idToken && teacherAuth.uid === APP_CONFIG.firebase.teacherUid);
  document.getElementById('teacherLoginCard').style.display = authed ? 'none' : 'block';
  document.getElementById('teacherDash').style.display = authed ? 'block' : 'none';
  if (authed) {
    document.getElementById('tAuthedEmail').textContent = teacherAuth.email;
    buildAssignLessonChecks();
    loadTeacherData();
    if (window._pendingTeacherSub) {
      const targetSub = window._pendingTeacherSub;
      window._pendingTeacherSub = null;
      switchTeacherSub(targetSub);
    }
  }
}
async function teacherSignIn() {
  const email = document.getElementById('tEmail').value.trim();
  const password = document.getElementById('tPass').value;
  const rawApiInp = (document.getElementById('tFbApiKey').value.trim() || APP_CONFIG.firebase.apiKey || '').trim();
  const mApi = rawApiInp.match(/AIza[0-9A-Za-z_\-]{20,}/);
  const apiKey = mApi ? mApi[0] : rawApiInp;
  if (mApi) document.getElementById('tFbApiKey').value = apiKey;
  const errEl = document.getElementById('tLoginErr');
  errEl.style.display = 'none';

  if (!apiKey) {
    errEl.textContent = '⚠️ Vui lòng mở mục "Firebase Web API Key" bên trên và dán Web API Key (AIzaSy...)!';
    errEl.style.display = 'block'; return;
  }
  if (!email || !password) {
    errEl.textContent = '⚠️ Vui lòng nhập đầy đủ Email và Mật khẩu Firebase!';
    errEl.style.display = 'block'; return;
  }
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error?.message || 'Sai email hoặc mật khẩu');
    if (data.localId !== APP_CONFIG.firebase.teacherUid) {
      throw new Error(`Tài khoản UID (${data.localId}) không khớp UID Quản trị viên được phân quyền!`);
    }
    localStorage.setItem('vl10_fb_apikey', apiKey);
    teacherAuth = { idToken: data.idToken, refreshToken: data.refreshToken || '', expiresAt: Date.now() + (Number(data.expiresIn || 3600) * 1000), email: data.email, uid: data.localId };
    sessionStorage.setItem('vl10_teacher_auth', JSON.stringify(teacherAuth));
    document.getElementById('tPass').value = '';
    toast('🔓 Đăng nhập Cổng Giáo viên thành công!');
    initTeacherTab();
  } catch (e) {
    errEl.textContent = '❌ Đăng nhập thất bại: ' + e.message;
    errEl.style.display = 'block';
  }
}
function teacherSignOut() {
  teacherAuth = { idToken: null, refreshToken: null, expiresAt: 0, email: '', uid: '' };
  sessionStorage.removeItem('vl10_teacher_auth');
  toast('🚪 Đã đăng xuất an toàn khỏi Cổng Giáo viên.');
  initTeacherTab();
}
function switchTeacherSub(id) {
  ['overview','essays','matrix','roster','cms','heatmap','assign','ai'].forEach(k => {
    const p = document.getElementById('tsub-' + k);
    const b = document.getElementById('tsub-btn-' + k);
    if (p) p.style.display = k === id ? 'block' : 'none';
    if (b) b.classList.toggle('active', k === id);
  });
  if (id === 'essays') renderTeacherEssays();
  if (id === 'matrix') { initMatrixStudio(); renderMatrixPublishedList(); }
  if (id === 'roster') { populateRosterClassSelect(); populateRosterAssignSelect(); renderTeacherRoster(); }
  if (id === 'cms') renderCmsPanel();
  if (id === 'heatmap') renderTeacherHeatmap();
  if (id === 'assign') renderTeacherAssignments();
  if (id === 'ai') { renderAnonPreview(); renderClassroomEssayAiConfigUI(); }
}
function getLocalRosters() {
  try { return JSON.parse(localStorage.getItem(ROSTER_LOCAL_KEY) || '{}'); } catch { return {}; }
}
function saveLocalRosters(obj) {
  try { localStorage.setItem(ROSTER_LOCAL_KEY, JSON.stringify(obj || {})); } catch {}
}
function initTeacherLoadScopeSelect() {
  const sel = document.getElementById('tLoadScopeSelect');
  if (!sel) return;
  const prevVal = sel.dataset.inited ? sel.value : (localStorage.getItem('vl10_t_load_scope') || 'ALL');
  const clsSet = new Set([...APP_CONFIG.classes, ...Object.keys(getLocalRosters() || {})]);
  sel.innerHTML = [...clsSet].sort().map(c => `<option value="${esc(c)}">Chỉ lớp ${esc(c)} (siêu nhẹ)</option>`).join('') +
    `<option value="CUSTOM">Lớp khác...</option>` +
    `<option value="ALL">🌐 Tất cả các lớp</option>`;
  if ([...sel.options].some(o => o.value === prevVal)) sel.value = prevVal;
  else sel.value = 'ALL';
  sel.dataset.inited = '1';
  onTeacherLoadScopeChange();
}
function onTeacherLoadScopeChange() {
  const sel = document.getElementById('tLoadScopeSelect');
  const cust = document.getElementById('tLoadScopeCustom');
  if (!sel || !cust) return;
  cust.style.display = sel.value === 'CUSTOM' ? 'inline-block' : 'none';
}
function getActiveLoadScope() {
  const sel = document.getElementById('tLoadScopeSelect');
  if (!sel) return 'ALL';
  if (sel.value === 'CUSTOM') {
    const raw = (document.getElementById('tLoadScopeCustom')?.value || '').trim().toUpperCase();
    return raw ? slugKey(raw).toUpperCase() : 'ALL';
  }
  return sel.value || 'ALL';
}
async function loadTeacherData(forceScope = null) {
  initTeacherLoadScopeSelect();
  const scope = forceScope || getActiveLoadScope();
  localStorage.setItem('vl10_t_load_scope', scope);
  const isAll = scope === 'ALL';
  toast(isAll ? '🔄 Đang tải dữ liệu tất cả các lớp & Kho CMS...' : `⚡ Đang tải nhanh nhánh lớp ${scope} từ Firebase...`);

  let stRaw = null, subRaw = null, asRaw = null, rosRaw = null, intRaw = null;
  let authErrMsg = '';
  const fetchSafe = (p, useAuth) => fbRequest(p, 'GET', null, useAuth).catch(err => {
    if (useAuth && /HTTP (401|403)\b/.test(String(err?.message || ''))) {
      authErrMsg = err.message;
    }
    return null;
  });

  try {
    [stRaw, subRaw, asRaw, rosRaw, intRaw] = await Promise.all([
      fetchSafe(isAll ? 'students' : `students/${encodeURIComponent(scope)}`, true),
      fetchSafe(isAll ? 'submissions' : `submissions/${encodeURIComponent(scope)}`, true),
      fetchSafe('assignments', false),
      fetchSafe(isAll ? 'rosters' : `rosters/${encodeURIComponent(scope)}`, true),
      fetchSafe(isAll ? 'integrity_logs' : `integrity_logs/${encodeURIComponent(scope)}`, true)
    ]);
    if (authErrMsg && !stRaw && !subRaw && !rosRaw) {
      toast('🔐 Phiên đăng nhập Giáo viên đã hết hạn hoặc bị Rules từ chối (' + authErrMsg + '). Cô hãy Đăng xuất và đăng nhập lại nhé!');
      return;
    }

    const kbOf = (o) => Math.round(JSON.stringify(o || {}).length / 102.4) / 10;
    const kbSt = kbOf(stRaw), kbSub = kbOf(subRaw), kbAs = kbOf(asRaw), kbRos = kbOf(rosRaw), kbInt = kbOf(intRaw);
    const approxBytes = JSON.stringify({ stRaw, subRaw, asRaw, rosRaw, intRaw }).length;
    const bwEl = document.getElementById('tBandwidthBadge');
    if (bwEl) {
      bwEl.textContent = `📦 Đã tải (${isAll ? 'Toàn khối' : 'Lớp ' + scope}): ${(approxBytes / 1024).toFixed(1)} KB`;
      bwEl.title = `Chi tiết băng thông:\n• Hồ sơ HS (students): ${kbSt} KB\n• Bài nộp (submissions): ${kbSub} KB\n• Đề giao (assignments): ${kbAs} KB\n• Sổ lớp (rosters): ${kbRos} KB\n• Nhật ký (integrity_logs): ${kbInt} KB`;
      bwEl.className = approxBytes < 350000 ? 'tag t-essay' : 'tag t-TH';
    }

    await syncCmsFromFirebase(false);
    const students = [], submissions = [], integrityLogs = [];
    if (isAll) {
      if (stRaw) Object.entries(stRaw).forEach(([cKey, clsObj]) => {
        if (!clsObj) return;
        Object.entries(clsObj).forEach(([sKey, val]) => { if (val) students.push({ ...val, cKey, sKey }); });
      });
      if (subRaw) Object.entries(subRaw).forEach(([cKey, clsObj]) => {
        if (!clsObj) return;
        Object.entries(clsObj).forEach(([subId, val]) => { if (val) submissions.push({ ...val, cKey, subId }); });
      });
      if (intRaw) Object.entries(intRaw).forEach(([cKey, clsObj]) => {
        if (!clsObj) return;
        Object.entries(clsObj).forEach(([logId, val]) => { if (val) integrityLogs.push({ ...val, cKey, logId }); });
      });
    } else {
      if (stRaw) Object.entries(stRaw).forEach(([sKey, val]) => { if (val) students.push({ ...val, cKey: scope, sKey }); });
      if (subRaw) Object.entries(subRaw).forEach(([subId, val]) => { if (val) submissions.push({ ...val, cKey: scope, subId }); });
      if (intRaw) Object.entries(intRaw).forEach(([logId, val]) => { if (val) integrityLogs.push({ ...val, cKey: scope, logId }); });
    }
    const rosPatch = isAll ? (rosRaw || {}) : (rosRaw ? { [scope]: rosRaw } : {});
    const mergedRosters = { ...getLocalRosters(), ...rosPatch };
    saveLocalRosters(mergedRosters);
    teacherCache = { students, submissions, assignments: asRaw || {}, rosters: mergedRosters, integrityLogs, rosterCloudOk: rosRaw !== null, loadedScope: scope };

    // Phát hiện bài nộp cũ còn nhúng ảnh Base64 trực tiếp trong submissions/ để cô bấm tách giảm 70–90% KB băng thông
    const legacyInlineCnt = submissions.filter(sb =>
      (sb.essayData || []).some(ed => Array.isArray(ed?.photos) && ed.photos.length > 0) ||
      (sb.essayReviews || []).some(rv => Array.isArray(rv?.annotatedPhotos) && rv.annotatedPhotos.length > 0)
    ).length;
    const migBtn = document.getElementById('btnMigrateLegacyPhotos');
    if (migBtn) {
      if (legacyInlineCnt > 0) {
        migBtn.style.display = 'inline-flex';
        migBtn.textContent = `🧹 Tách ảnh ${legacyInlineCnt} bài cũ (Giảm KB)`;
      } else {
        migBtn.style.display = 'none';
      }
    }

    await loadClassroomEssayAiConfig().catch(() => {});
    await loadExamServerConfig().catch(() => {});
    populateTeacherClassFilter();
    populateRosterClassSelect();
    if (!isAll) {
      const cf = document.getElementById('tClassFilter'); if (cf && [...cf.options].some(o => o.value === scope)) cf.value = scope;
      const ef = document.getElementById('tEssayClassFilter'); if (ef && [...ef.options].some(o => o.value === scope)) ef.value = scope;
      const rf = document.getElementById('tRosterClassSelect'); if (rf && [...rf.options].some(o => o.value === scope)) rf.value = scope;
    }

    // Cô lập lỗi hiển thị từng tab con để 1 lỗi nhỏ không bao giờ chặn các tab còn lại
    const renderErrors = [];
    const safeRun = (label, fn) => {
      try { fn(); } catch (err) {
        console.error(`[loadTeacherData -> ${label}]`, err);
        renderErrors.push(`${label}: ${err?.message || err}`);
      }
    };
    safeRun('Overview', renderTeacherOverview);
    safeRun('Essays', renderTeacherEssays);
    safeRun('Matrix', renderMatrixPublishedList);
    safeRun('Roster', renderTeacherRoster);
    safeRun('Heatmap', renderTeacherHeatmap);
    safeRun('Assignments', renderTeacherAssignments);
    safeRun('AnonPreview', renderAnonPreview);
    safeRun('EssayAI', renderClassroomEssayAiConfigUI);
    safeRun('ExamServer', renderExamServerConfigUI);
    if (document.getElementById('tsub-cms')?.style.display !== 'none') safeRun('CMS', renderCmsPanel);

    if (renderErrors.length) {
      toast(`⚠️ Đã tải xong dữ liệu (${students.length} HS, ${submissions.length} bài), nhưng có lỗi hiển thị cục bộ: ${renderErrors[0]}`);
    } else {
      toast(`✅ Đã tải ${isAll ? 'tất cả lớp' : 'lớp ' + scope}: ${students.length} HS, ${submissions.length} bài nộp (${(approxBytes / 1024).toFixed(1)} KB)`);
    }
  } catch (e) {
    toast('❌ Lỗi tải dữ liệu Firebase: ' + (e?.message || e));
  }
}

async function migrateLegacyInlinePhotosToSplit() {
  const targets = (teacherCache.submissions || []).filter(sb =>
    (sb.essayData || []).some(ed => Array.isArray(ed?.photos) && ed.photos.length > 0) ||
    (sb.essayReviews || []).some(rv => Array.isArray(rv?.annotatedPhotos) && rv.annotatedPhotos.length > 0)
  );
  if (!targets.length) {
    toast('✅ Toàn bộ bài nộp đã tối ưu nhẹ, không còn ảnh nhúng cũ!');
    return;
  }
  const ok = await uiConfirm(
    `Phát hiện ${targets.length} bài nộp cũ vẫn đang nhúng ảnh Tự luận trực tiếp trong nhánh submissions/ (làm tăng dung lượng tải Firebase).\n\nCô có muốn tự động tách ảnh sang nhánh riêng essay_photos/ (giữ nguyên 100% ảnh, điểm và nhận xét) để giảm 70–90% băng thông ngay không?`,
    { title: '🧹 Tối ưu băng thông Firebase', okText: `Tách ngay ${targets.length} bài` }
  );
  if (!ok) return;
  let done = 0;
  for (const sb of targets) {
    try {
      const cKey = encodeURIComponent(sb.cKey || normClassKey(sb.studentClass) || '10A1');
      const sid = encodeURIComponent(sb.subId || sb.id);
      const rawPhotos = {};
      const cleanEssayData = (sb.essayData || []).map((ed, qi) => {
        const { photos, ...meta } = ed;
        const cnt = Number(ed.photoCount ?? (Array.isArray(photos) ? photos.length : 0));
        if (Array.isArray(photos) && photos.length) rawPhotos[String(qi)] = photos;
        return { ...meta, photoCount: cnt, photoSplit: true };
      });
      const annMap = {};
      const cleanReviews = (sb.essayReviews || []).map((rv, qi) => {
        if (!rv) return rv;
        const { annotatedPhotos, ...rest } = rv;
        if (Array.isArray(annotatedPhotos)) {
          annotatedPhotos.forEach((ap, pi) => {
            if (ap?.dataUrl) annMap[`${qi}_${(ap.page ? ap.page - 1 : pi)}`] = ap.dataUrl;
          });
        }
        return { ...rest, annotatedCount: Number(rv.annotatedCount ?? (annotatedPhotos?.length || 0)) };
      });
      if (Object.keys(rawPhotos).length) {
        await fbRequest(`essay_photos/${cKey}/${sid}/raw`, 'PUT', rawPhotos, true);
      }
      if (Object.keys(annMap).length) {
        await fbRequest(`essay_photos/${cKey}/${sid}/annotated`, 'PUT', annMap, true);
      }
      const slimSub = { ...sb, essayData: cleanEssayData, essayReviews: cleanReviews };
      delete slimSub.cKey; delete slimSub.subId; delete slimSub._photosLoaded; delete slimSub._annotatedMapCache;
      await fbRequest(`submissions/${cKey}/${sid}`, 'PUT', slimSub, true);
      done++;
      toast(`🧹 Đang tối ưu bài ${done}/${targets.length}...`);
    } catch (err) {
      console.error('migrateLegacyInlinePhotosToSplit error:', err);
    }
  }
  toast(`✅ Đã tách ảnh thành công ${done}/${targets.length} bài cũ! Đang tải lại để đo băng thông mới...`);
  await loadTeacherData();
}
function populateTeacherClassFilter() {
  const sel = document.getElementById('tClassFilter');
  const set = new Set([...APP_CONFIG.classes]);
  teacherCache.students.forEach(s => s.cls && set.add(s.cls.toUpperCase()));
  teacherCache.submissions.forEach(s => s.studentClass && set.add(s.studentClass.toUpperCase()));
  const cur = sel.value || 'ALL';
  const optsHtml = `<option value="ALL">Tất cả các lớp</option>` + [...set].sort().map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
  sel.innerHTML = optsHtml;
  sel.value = cur;
  const esSel = document.getElementById('tEssayClassFilter');
  if (esSel) { const prevE = esSel.value || 'ALL'; esSel.innerHTML = optsHtml; esSel.value = prevE; }
}

let _lastTeacherRowsMap = {};
function buildTeacherRows() {
  const clsF = document.getElementById('tClassFilter')?.value || 'ALL';
  const intF = document.getElementById('tIntegrityFilter')?.value || 'ALL';
  const kw = (document.getElementById('tSearchStu')?.value || '').trim().toLowerCase();
  const map = {};
  teacherCache.students.forEach(s => {
    const key = `${(s.cls||'').toUpperCase()}__${slugKey(s.name)}`;
    map[key] = {
      rowKey: key, name: s.name, cls: (s.cls||'').toUpperCase(), cKey: s.cKey, sKey: s.sKey,
      xp: s.xp||0, streak: s.streak||1, verifyCode: s.verifyCode||'—',
      subs: [], lessonMastery: s.lessonMastery||{},
      profileEvents: Array.isArray(s.integrityEvents) ? s.integrityEvents : [],
      tamperCount: Number(s.tamperCount || 0),
      devices: new Set(s.deviceSessionId ? [s.deviceSessionId] : [])
    };
  });
  teacherCache.submissions.forEach(sub => {
    const key = `${(sub.studentClass||'').toUpperCase()}__${slugKey(sub.studentName)}`;
    if (!map[key]) {
      map[key] = {
        rowKey: key, name: sub.studentName, cls: (sub.studentClass||'').toUpperCase(), cKey: sub.cKey, sKey: slugKey(sub.studentName),
        xp: 0, streak: 1, verifyCode: sub.verifyCode||'—', subs: [], lessonMastery: {},
        profileEvents: [], tamperCount: 0, devices: new Set()
      };
    }
    map[key].subs.push(sub);
    if (sub.verifyCode) map[key].verifyCode = sub.verifyCode;
    if (sub.deviceSessionId) map[key].devices.add(sub.deviceSessionId);
  });
  (teacherCache.integrityLogs || []).forEach(lg => {
    const key = `${(lg.studentClass||'').toUpperCase()}__${slugKey(lg.studentName)}`;
    if (map[key]) {
      map[key].profileEvents.push({
        code: lg.code, detail: lg.detail || '',
        ts: new Date(lg.at || 0).getTime(), time: lg.at ? new Date(lg.at).toLocaleString('vi-VN') : '',
        device: lg.device || ''
      });
      if (lg.device) map[key].devices.add(lg.device);
    }
  });

  let rows = Object.values(map).map(r => {
    r.subs.sort((a, b) => new Date(a.submittedAt||0) - new Date(b.submittedAt||0));
    const first = r.subs.length ? Number(r.subs[0].score||0) : null;
    const best = r.subs.length ? Math.max(...r.subs.map(x => Number(x.score||0))) : null;
    const last = r.subs.length ? Number(r.subs[r.subs.length-1].score||0) : null;
    const delta = (first !== null && last !== null && r.subs.length >= 2) ? +(last - first).toFixed(2) : 0;
    const maxTabs = r.subs.length ? Math.max(...r.subs.map(x => Number(x.tabSwitches||0))) : 0;
    const totalAway = r.subs.reduce((s, x) => s + Number(x.awaySeconds||0), 0);

    // Tách bạch Trung thực theo TỪNG BÀI THI, gom & lọc báo lặp Zoom/DPI bản cũ, tách riêng Cảnh báo Luyện tập
    const dedupEvList = (list) => {
      const seen = new Set();
      const out = [];
      (list || []).forEach(ev => {
        if (!ev || !ev.code) return;
        const sig = `${ev.code}|${Math.floor((ev.ts || 0) / 5000)}|${String(ev.detail || '').slice(0, 28)}`;
        if (seen.has(sig)) return;
        seen.add(sig);
        out.push(ev);
      });
      return out;
    };

    // Multi-device overlapping exam detection -> gắn trực tiếp vào bài thi bị trùng giờ
    const overlapMap = new Map();
    for (let i = 0; i < r.subs.length; i++) {
      for (let j = i + 1; j < r.subs.length; j++) {
        const a = r.subs[i], b = r.subs[j];
        if (a.deviceSessionId && b.deviceSessionId && a.deviceSessionId !== b.deviceSessionId) {
          const aStart = new Date(a.startedAtIso || a.submittedAt || 0).getTime();
          const aEnd = new Date(a.submittedAt || 0).getTime();
          const bStart = new Date(b.startedAtIso || b.submittedAt || 0).getTime();
          const bEnd = new Date(b.submittedAt || 0).getTime();
          if (Math.max(aStart, bStart) <= Math.min(aEnd, bEnd) + 60000) {
            const ovEv = {
              code: 'MULTI_DEVICE_SYNC',
              detail: `Nộp bài trùng khung giờ từ 2 thiết bị (${a.deviceSessionId} & ${b.deviceSessionId})`,
              ts: bEnd, time: new Date(bEnd).toLocaleString('vi-VN'), device: b.deviceSessionId
            };
            if (!overlapMap.has(j)) overlapMap.set(j, []);
            overlapMap.get(j).push(ovEv);
          }
        }
      }
    }

    const practiceEvRaw = [];
    const securityEvRaw = [];
    const orphanExamLogs = [];
    r.profileEvents.forEach(ev => {
      const m = INTEGRITY_META[ev.code];
      if (m?.scope === 'practice') practiceEvRaw.push(ev);
      else if (m?.scope === 'security') securityEvRaw.push(ev);
      else orphanExamLogs.push(ev);
    });

    let totalLegacyCollapsed = 0;
    const examReports = r.subs.map((sb, idx) => {
      const sEnd = new Date(sb.submittedAt || 0).getTime();
      const sStart = sb.startedAtIso ? new Date(sb.startedAtIso).getTime() : (sEnd - Math.max(60, Number(sb.durationSec || 2700)) * 1000);
      const raw = (Array.isArray(sb.integrityEvents) ? sb.integrityEvents.slice() : []);
      if (!raw.length && Number(sb.tabSwitches || 0) >= 3) {
        raw.push({
          code: 'TAB_SWITCH',
          detail: `Chuyển tab ${sb.tabSwitches} lần (${sb.examTitle || ''})`,
          ts: sEnd, time: sb.submittedAt ? new Date(sb.submittedAt).toLocaleString('vi-VN') : '',
          device: sb.deviceSessionId || ''
        });
      }
      // Ghép thêm các log trong khung giờ bài thi đó (nếu chưa có trong sb.integrityEvents)
      orphanExamLogs.forEach(lg => {
        const lts = lg.ts || 0;
        if (lts && lts >= sStart - 15000 && lts <= sEnd + 20000) raw.push(lg);
      });
      if (overlapMap.has(idx)) raw.push(...overlapMap.get(idx));

      const deduped = dedupEvList(raw);
      const norm = normalizeIntegrityEvents(deduped);
      totalLegacyCollapsed += norm.legacyCollapsed;
      const rawExamScore = computeIntegrityScoreFromEvents(norm.events, { examOnly: true });
      const teacherExcused = (sb.teacherExcused && sb.teacherExcused.excused) ? sb.teacherExcused : null;
      const examScore = teacherExcused ? 100 : rawExamScore;
      const activeWarnCnt = teacherExcused ? 0 : norm.events.filter(e => (INTEGRITY_META[e.code]?.deduct || 0) > 0).length;
      return {
        id: sb.subId || sb.id || ('EX_' + idx),
        subId: sb.subId || sb.id || '',
        cKey: sb.cKey || r.cKey || '',
        title: sb.examTitle || 'Đề thi thử',
        examCode: sb.examCode || '',
        score: Number(sb.score || 0),
        submittedAt: sb.submittedAt || '',
        durationSec: Number(sb.durationSec || 0),
        elapsedSecServer: sb.elapsedSecServer ? Number(sb.elapsedSecServer) : null,
        serverVerified: !!sb.serverVerified,
        essayPhaseLocked: !!sb.essayPhaseLocked,
        essayPhaseLockedAt: sb.essayPhaseLockedAt || '',
        teacherExcused,
        rawExamScore,
        tabSwitches: Number(sb.tabSwitches || 0),
        awaySeconds: Number(sb.awaySeconds || 0),
        integrityScore: examScore,
        legacyCollapsed: norm.legacyCollapsed,
        activeWarnCnt,
        events: norm.events.slice().sort((a, b) => (b.ts || 0) - (a.ts || 0))
      };
    });

    const practiceEv = dedupEvList(practiceEvRaw).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const securityEv = dedupEvList(securityEvRaw).sort((a, b) => (b.ts || 0) - (a.ts || 0));

    // Tính điểm trung thực hiển thị: lấy theo BÀI THI GẦN NHẤT (trừ riêng nếu có TAMPER_STORAGE), không cộng dồn lịch sử hay luyện tập!
    const tamperPenalty = securityEv.length ? Math.min(40, securityEv.length * 40) : 0;
    const latestExamIntegrity = examReports.length ? Math.max(0, examReports[examReports.length - 1].integrityScore - tamperPenalty) : Math.max(0, 100 - tamperPenalty);
    const minExamIntegrity = examReports.length ? Math.min(...examReports.map(x => x.integrityScore)) : latestExamIntegrity;
    const integrityScore = latestExamIntegrity;

    // Gom danh sách sự kiện phòng thi đã làm sạch để hiển thị tổng quan (không gồm báo lặp Zoom/DPI rác)
    const allEvRaw = [
      ...securityEv,
      ...examReports.flatMap(er => er.events)
    ];
    const allEv = dedupEvList(allEvRaw).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    const activeWarnCount = allEv.filter(e => (INTEGRITY_META[e.code]?.deduct || 0) > 0).length;

    return {
      ...r, attempts: r.subs.length, first, best, last, delta, maxTabs, totalAway,
      integrityScore, latestExamIntegrity, minExamIntegrity,
      examReports, allEv, activeWarnCount, practiceEv, securityEv, totalLegacyCollapsed,
      devicesList: [...r.devices]
    };
  });

  _lastTeacherRowsMap = {};
  rows.forEach(r => _lastTeacherRowsMap[r.rowKey] = r);

  if (clsF !== 'ALL') rows = rows.filter(r => r.cls === clsF);
  if (intF === 'WARN') rows = rows.filter(r => r.integrityScore < 90);
  if (intF === 'RED') rows = rows.filter(r => r.integrityScore < 60);
  if (kw) rows = rows.filter(r => r.name.toLowerCase().includes(kw));

  const sortBy = document.getElementById('tSortBy')?.value || 'best';
  rows.sort((a, b) => {
    if (sortBy === 'best') return (b.best??-1) - (a.best??-1);
    if (sortBy === 'integrity') return a.integrityScore - b.integrityScore;
    if (sortBy === 'delta') return b.delta - a.delta;
    if (sortBy === 'attempts') return b.attempts - a.attempts;
    return b.xp - a.xp;
  });
  return rows;
}
function renderTeacherOverview() {
  const rows = buildTeacherRows();
  const withScore = rows.filter(r => r.best !== null);
  const avg = withScore.length ? (withScore.reduce((s,r)=>s+r.best,0)/withScore.length).toFixed(2) : '—';
  const goodPct = withScore.length ? Math.round(withScore.filter(r=>r.best>=8).length*100/withScore.length) : 0;
  const redWarn = rows.filter(r => r.integrityScore < 60).length;
  const yelWarn = rows.filter(r => r.integrityScore >= 60 && r.integrityScore < 90).length;

  document.getElementById('tKpis').innerHTML = `
    <div class="kpi"><div class="k-lbl">Học sinh tham gia</div><div class="k-val">${rows.length}</div><div class="k-sub">${teacherCache.submissions.length} tổng lượt thi</div></div>
    <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">Điểm TB (cao nhất)</div><div class="k-val" style="color:var(--emerald)">${avg}</div><div class="k-sub">Tỉ lệ Giỏi (≥8,0đ): ${goodPct}%</div></div>
    <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">HS tiến bộ (Δ &gt; 0)</div><div class="k-val" style="color:var(--amber)">${rows.filter(r=>r.delta>0).length}</div><div class="k-sub">So với lần thi đầu tiên</div></div>
    <div class="kpi t-col-integrity" style="border-top-color:var(--danger)"><div class="k-lbl">🛡️ Cảnh báo trung thực</div><div class="k-val" style="color:var(--danger)">${redWarn} <span style="font-size:14px; color:var(--amber);">(${yelWarn} lưu ý)</span></div><div class="k-sub">Bấm vào huy hiệu % để xem bằng chứng</div></div>
  `;

  const tbody = document.getElementById('tStudentTableBody');
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:26px; color:var(--muted);">Chưa có dữ liệu học sinh khớp bộ lọc.</td></tr>`;
    return;
  }
  tbody.innerHTML = rows.map((r, i) => {
    const icls = r.integrityScore >= 90 ? 'int-good' : (r.integrityScore >= 60 ? 'int-warn' : 'int-bad');
    const iico = r.integrityScore >= 90 ? '🟢' : (r.integrityScore >= 60 ? '🟡' : '🔴');
    return `<tr>
      <td>${i+1}</td>
      <td><b>${esc(r.name)}</b></td>
      <td><span class="tag t-mcq">${esc(r.cls)}</span></td>
      <td><b>${r.attempts}</b>${r.subs.some(x => x.serverVerified) ? ' <span class="tag t-comp" title="Có bài thi đã chấm Phần I–III &amp; đóng dấu thời gian trên Cloudflare Worker">🔐</span>' : ''}</td>
      <td>${r.first !== null ? r.first.toFixed(2) : '—'}</td>
      <td><b style="color:var(--primary);">${r.best !== null ? r.best.toFixed(2) : '—'}</b></td>
      <td>${r.attempts < 2 ? '—' : `<span class="${r.delta>=0?'delta-up':'delta-down'}">${r.delta>=0?'+':''}${r.delta.toFixed(2)}</span>`}</td>
      <td class="t-col-integrity"><button class="int-pill ${icls}" onclick="openIntegrityModal('${esc(r.rowKey)}')" title="Điểm trung thực bài thi gần nhất${r.minExamIntegrity < r.integrityScore ? ' • Thấp nhất các lượt: ' + r.minExamIntegrity + '%' : ''}. Bấm để xem chi tiết từng bài!">${iico} ${r.integrityScore}% ${r.activeWarnCount?`(${r.activeWarnCount})`:''}</button>${r.minExamIntegrity < 90 && r.minExamIntegrity < r.integrityScore ? `<div style="font-size:10.5px; color:var(--amber); font-weight:700;">Min: ${r.minExamIntegrity}%</div>` : ''}${r.practiceEv?.length ? `<div style="font-size:10.5px; color:var(--indigo); font-weight:700;" title="Cảnh báo tốc độ ở tab Luyện tập (không trừ vào điểm phòng thi)">⚡ Luyện: ${r.practiceEv.length}</div>` : ''}</td>
      <td>${r.xp} XP • 🔥${r.streak}</td>
      <td><code style="font-size:11px;">${esc(r.verifyCode)}</code></td>
      <td><div class="btn-row" style="gap:4px; flex-wrap:nowrap;">
        <button class="btn btn-outline btn-sm" style="padding:4px 8px;" onclick="openTeacherRenameModal({ oldName:'${escJsAttr(r.name)}', oldCls:'${escJsAttr(r.cls)}', cKey:'${escJsAttr(r.cKey)}', sKey:'${escJsAttr(r.sKey)}' })" title="Sửa tên hoặc chuyển lớp cho học sinh nhập sai">✏️ Sửa tên</button>
        <button class="btn btn-danger btn-sm" style="padding:4px 8px;" onclick="deleteTeacherStudentRecord('${escJsAttr(r.cKey)}','${escJsAttr(r.sKey)}','${escJsAttr(r.name)}')">🗑️ Xóa</button>
      </div></td>
    </tr>`;
  }).join('');
}
let _intModalFilter = 'ALL';
let _intModalRowKey = '';
function setIntegrityModalFilter(f) {
  _intModalFilter = f;
  if (_intModalRowKey) openIntegrityModal(_intModalRowKey, true);
}

async function toggleTeacherExcuseExam(cKey, subId, rowKey, doExcuse) {
  if (!cKey || !subId) { toast('⚠️ Không tìm thấy mã bài nộp để cập nhật.'); return; }
  let payload = null;
  if (doExcuse) {
    const reason = await uiPrompt('Nhập lý do xác nhận hợp lệ (minh oan) cho lượt thi này:', 'HS báo có cuộc gọi / sự cố thiết bị hợp lệ khi làm Tự luận', { title: '✅ Minh oan lượt thi (100%)' });
    if (reason === null) return;
    payload = {
      teacherExcused: {
        excused: true,
        reason: (reason || 'GV xác nhận hợp lệ').trim(),
        by: teacherAuth?.email || APP_CONFIG.firebase.teacherEmail,
        at: new Date().toISOString()
      }
    };
  } else {
    if (!(await uiConfirm('Hủy trạng thái Minh oan và tính lại độ trung thực theo nhật ký gốc?', { danger: true }))) return;
    payload = { teacherExcused: null };
  }
  try {
    await fbRequest(`submissions/${cKey}/${subId}`, 'PATCH', payload, true);
    const target = (teacherCache.submissions || []).find(s => s.cKey === cKey && (s.subId === subId || s.id === subId));
    if (target) target.teacherExcused = payload.teacherExcused;
    renderTeacherOverview();
    toast(doExcuse ? '✅ Đã xác nhận hợp lệ (Minh oan 100%) & lưu lên Firebase!' : '↩️ Đã hủy trạng thái minh oan.');
    openIntegrityModal(rowKey, true);
  } catch (e) {
    toast('❌ Lỗi cập nhật minh oan: ' + e.message);
  }
}

function openIntegrityModal(rowKey, keepFilter = false) {
  const r = _lastTeacherRowsMap[rowKey];
  if (!r) return;
  _intModalRowKey = rowKey;
  if (!keepFilter) _intModalFilter = 'ALL';
  document.getElementById('intModalTitle').textContent = `🛡️ Biên bản Trung thực v5 PROMAX: ${r.name} (${r.cls})`;
  const icls = r.integrityScore >= 90 ? 'int-good' : (r.integrityScore >= 60 ? 'int-warn' : 'int-bad');
  const verdict = r.integrityScore >= 90
    ? '🟢 TIN CẬY CAO (Bài thi gần nhất) — Không phát hiện dấu hiệu gian lận nghiêm trọng.'
    : (r.integrityScore >= 60
      ? '🟡 CẦN LƯU Ý — Có một vài lần rời màn hình hoặc thao tác đáng chú ý; cô có thể đối chiếu ngữ cảnh hoặc bấm Minh oan 1 chạm nếu HS giải trình hợp lệ.'
      : '🔴 CẢNH BÁO ĐỎ — Ghi nhận dấu hiệu bất thường rõ rệt trong phiên thi (rời màn hình dài, mở DevTools, nộp siêu tốc hoặc can thiệp bộ nhớ).');

  const examRowsHtml = (r.examReports || []).slice().reverse().map((er) => {
    const ecls = er.integrityScore >= 90 ? 'int-good' : (er.integrityScore >= 60 ? 'int-warn' : 'int-bad');
    const eico = er.integrityScore >= 90 ? '🟢' : (er.integrityScore >= 60 ? '🟡' : '🔴');
    const dt = er.submittedAt ? new Date(er.submittedAt).toLocaleString('vi-VN') : '—';
    const p2Str = er.essayPhaseLockedAt ? new Date(er.essayPhaseLockedAt).toLocaleTimeString('vi-VN') : '';
    const canExcuse = er.subId && er.cKey;
    const excuseBtn = er.teacherExcused
      ? `<div style="font-size:10.8px; color:var(--emerald); font-weight:700; margin-top:3px;">✅ GV minh oan (gốc ${er.rawExamScore}%): ${esc(er.teacherExcused.reason || '')}</div>${canExcuse ? `<button class="btn btn-ghost btn-sm" style="margin-top:3px; padding:2px 7px; font-size:11px;" onclick="toggleTeacherExcuseExam('${esc(er.cKey)}','${esc(er.subId)}','${esc(rowKey)}',false)">↩️ Bỏ minh oan</button>` : ''}`
      : (er.rawExamScore < 100 && canExcuse ? `<button class="btn btn-emerald btn-sm" style="margin-top:4px; padding:2px 8px; font-size:11px;" onclick="toggleTeacherExcuseExam('${esc(er.cKey)}','${esc(er.subId)}','${esc(rowKey)}',true)">✅ Minh oan (100%)</button>` : '');
    return `<tr>
      <td><b>${esc(er.title)}</b>${er.examCode ? ` <span class="tag t-comp">${esc(er.examCode)}</span>` : ''}${er.serverVerified ? ` <span class="tag t-essay" title="Chấm Phần I–III &amp; đóng dấu giờ bởi Cloudflare Worker">🔐 Server</span>` : ''}${er.essayPhaseLocked ? ` <span class="tag t-NB" title="HS đã chốt khóa Phần I–III trước khi làm Tự luận">📝 Pha 2${p2Str ? ' ('+esc(p2Str)+')' : ''}</span>` : ''}<div style="font-size:11px; color:var(--muted);">${esc(dt)} • ${Math.floor(er.durationSec/60)}p${er.durationSec%60}s${er.elapsedSecServer ? ` (Server: ${Math.floor(er.elapsedSecServer/60)}p${er.elapsedSecServer%60}s)` : ''}</div></td>
      <td><b>${er.score.toFixed(2)}đ</b></td>
      <td>${er.tabSwitches} lần (${er.awaySeconds}s)</td>
      <td><span class="int-pill ${ecls}">${eico} ${er.integrityScore}%</span>${er.legacyCollapsed ? `<div style="font-size:10.5px; color:var(--primary);">🧹 Lọc ${er.legacyCollapsed} báo lặp Zoom</div>` : ''}${excuseBtn}</td>
    </tr>`;
  }).join('');

  const renderEvList = (list) => list.map(ev => {
    const m = INTEGRITY_META[ev.code] || { label: ev.code, sev: 'med', deduct: 5 };
    const ico = m.sev === 'high' ? '🚨' : (m.sev === 'info' ? 'ℹ️' : '⚠️');
    const cls = m.sev === 'high' ? 'sev-high' : (m.sev === 'info' ? 'sev-info' : '');
    return `<div class="timeline-item ${cls}">
      <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <b>${ico} ${esc(m.label)} <code style="font-size:11px;">[${esc(ev.code)}]</code></b>
        <span style="font-size:11.5px; color:var(--muted); font-weight:700;">${esc(ev.time || '')} ${ev.device?`• ${esc(ev.device)}`:''} ${m.deduct ? `(−${m.deduct}%)` : '(0% trừ)'}</span>
      </div>
      <div style="margin-top:3px;">${esc(ev.detail || 'Ghi nhận tự động bởi IntegrityGuard v5 PROMAX')}</div>
    </div>`;
  }).join('');

  const warnEvs = r.allEv.filter(ev => (INTEGRITY_META[ev.code]?.deduct || 0) > 0);
  const infoEvs = r.allEv.filter(ev => (INTEGRITY_META[ev.code]?.deduct || 0) === 0);
  const shownEvs = _intModalFilter === 'WARN' ? warnEvs : (_intModalFilter === 'INFO' ? infoEvs : r.allEv);

  const body = document.getElementById('intModalBody');
  body.innerHTML = `
    <div class="g4" style="margin-bottom:12px;">
      <div class="kpi"><div class="k-lbl">Trung thực (Gần nhất)</div><div class="k-val"><span class="int-pill ${icls}" style="font-size:18px;">${r.integrityScore}%</span></div><div class="k-sub">Thấp nhất các lượt: ${r.minExamIntegrity}%</div></div>
      <div class="kpi"><div class="k-lbl">Rời màn hình (Max)</div><div class="k-val">${r.maxTabs} lần</div><div class="k-sub">Tổng ${r.totalAway} giây</div></div>
      <div class="kpi"><div class="k-lbl">Thiết bị ghi nhận</div><div class="k-val">${r.devicesList.length || 1}</div><div class="k-sub" style="font-size:10.5px;">${esc(r.devicesList.join(', ') || '1 thiết bị')}</div></div>
      <div class="kpi"><div class="k-lbl">Cảnh báo có trừ điểm</div><div class="k-val" style="color:var(--danger);">${r.activeWarnCount || 0}</div><div class="k-sub">Miễn trừ/Ngữ cảnh: ${infoEvs.length} • Sửa storage: ${r.tamperCount}</div></div>
    </div>
    <div style="padding:10px 13px; border-radius:10px; background:var(--surface-alt); border:1.5px solid var(--border); font-weight:700; font-size:13px; margin-bottom:12px;">${verdict}</div>
    ${r.totalLegacyCollapsed ? `<div style="padding:9px 13px; border-radius:10px; background:var(--primary-soft); border:1.5px solid var(--primary); font-size:12.6px; margin-bottom:12px;">🧹 <b>Chống báo nhầm tự động (IntegrityGuard v5):</b> Đã phát hiện và lọc bỏ <b>${r.totalLegacyCollapsed} cảnh báo lặp DEVTOOLS_OPEN cùng kích thước khung</b> phát sinh từ lỗi Zoom trình duyệt/DPI của phiên bản cũ, trả lại đúng độ trung thực cho học sinh.</div>` : ''}
    ${examRowsHtml ? `
      <h4 style="margin:0 0 8px; color:var(--primary);">📊 Điểm Trung thực tách riêng theo từng bài thi (${r.examReports.length} lượt):</h4>
      <div style="overflow-x:auto; margin-bottom:14px;">
        <table class="data-tbl">
          <thead><tr><th>Đề thi / Thời gian</th><th>Điểm bài</th><th>Rời màn hình</th><th>🛡️ Trung thực &amp; Minh oan</th></tr></thead>
          <tbody>${examRowsHtml}</tbody>
        </table>
      </div>` : ''}
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
      <h4 style="margin:0; color:var(--primary);">📋 Mốc thời gian chi tiết Phòng thi (Timeline bằng chứng):</h4>
      <div class="int-filter-bar" style="margin:0;">
        <button class="int-fbtn ${_intModalFilter==='ALL'?'active':''}" onclick="setIntegrityModalFilter('ALL')">Tất cả (${r.allEv.length})</button>
        <button class="int-fbtn ${_intModalFilter==='WARN'?'active':''}" onclick="setIntegrityModalFilter('WARN')">⚠️ Có trừ điểm (${warnEvs.length})</button>
        <button class="int-fbtn ${_intModalFilter==='INFO'?'active':''}" onclick="setIntegrityModalFilter('INFO')">📝 Tự luận &amp; Miễn trừ (${infoEvs.length})</button>
      </div>
    </div>
    ${shownEvs.length ? renderEvList(shownEvs) : `<div style="padding:16px; text-align:center; color:var(--emerald); font-weight:700;">✨ Không có sự kiện nào trong mục lọc này!</div>`}
    ${r.practiceEv?.length ? `
      <h4 style="margin:14px 0 8px; color:var(--indigo);">⚡ Tín hiệu Luyện tập nhanh (Tách riêng — KHÔNG trừ vào điểm Phòng thi):</h4>
      ${renderEvList(r.practiceEv)}
    ` : ''}
  `;
  document.getElementById('integrityModal').classList.add('open');
}
async function deleteTeacherStudentRecord(cKey, sKey, name) {
  if (!(await uiConfirm(`Xóa bản ghi thử nghiệm của học sinh "${name}" (Lớp ${cKey}) trên Firebase?`, { title: '🗑️ Xóa bản ghi học sinh', danger: true, okText: 'Xóa vĩnh viễn' }))) return;
  try {
    await fbRequest(`students/${cKey}/${sKey}`, 'DELETE', null, true);
    const matchingSubs = teacherCache.submissions.filter(x => x.cKey === cKey && slugKey(x.studentName) === sKey);
    for (const sb of matchingSubs) {
      await fbRequest(`submissions/${cKey}/${sb.subId}`, 'DELETE', null, true);
      await fbRequest(`essay_photos/${cKey}/${sb.subId}`, 'DELETE', null, true).catch(() => {});
    }
    toast(`🗑️ Đã xóa sạch bản ghi của ${name}!`);
    loadTeacherData();
  } catch (e) { toast('❌ Lỗi xóa: ' + e.message); }
}

/* ==================== 7C. KHO HỌC LIỆU CMS CHO GIÁO VIÊN (XEM – SỬA – XÓA – CẬP NHẬT) ==================== */
let cmsRepo = 'questions'; // 'questions' | 'flashcards' | 'guides' | 'lessons'
let cmsPage = 1;
const CMS_PER_PAGE = 15;
let _cmsEditing = null; // { repo, id, isNew }
let _cmsBulkValidated = null;

function switchCmsRepo(repo) {
  cmsRepo = repo; cmsPage = 1;
  ['questions','flashcards','guides','lessons'].forEach(k => {
    document.getElementById('cms-tab-' + k)?.classList.toggle('active', k === repo);
  });
  renderCmsPanel();
}
function renderCmsPanel() {
  updateDynamicCountLabels();
  const qEdit = Object.values(CMS_META_MAP.questions).filter(v => v === 'edited').length;
  const qNew  = Object.values(CMS_META_MAP.questions).filter(v => v === 'custom').length;
  const qTr   = Object.values(CMS_META_MAP.questions).filter(v => v === 'trash').length;
  const ver = CMS_DATA?.meta?.version ? new Date(CMS_DATA.meta.version).toLocaleString('vi-VN') : 'Bản gốc mặc định';

  document.getElementById('cmsKpis').innerHTML = `
    <div class="kpi"><div class="k-lbl">Tổng Câu hỏi hoạt động</div><div class="k-val">${QUESTIONS.length}</div><div class="k-sub">Sửa: ${qEdit} • Mới thêm: ${qNew}</div></div>
    <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">Thẻ 3D &amp; Cẩm nang</div><div class="k-val" style="color:var(--amber)">${CORE_FLASHCARDS.length} / ${STUDY_GUIDES.length}</div><div class="k-sub">${LESSONS.length} chuyên đề đang mở</div></div>
    <div class="kpi" style="border-top-color:var(--danger)"><div class="k-lbl">Thùng rác (Xóa mềm)</div><div class="k-val" style="color:var(--danger)">${qTr}</div><div class="k-sub">Khôi phục bất cứ lúc nào</div></div>
    <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">Phiên bản CMS Cloud</div><div class="k-val" style="font-size:15px; color:var(--emerald); padding-top:6px;">${esc(ver)}</div><div class="k-sub">Ảnh tùy chỉnh: ${Object.keys(CMS_DATA.images||{}).length}</div></div>
  `;

  // Populate CMS filters
  const fl = document.getElementById('cmsFLesson');
  const prevL = fl.value || 'ALL';
  fl.innerHTML = `<option value="ALL">Tất cả ${LESSONS.length} chuyên đề</option>` +
    LESSONS.map(l => `<option value="${esc(l.id)}">${esc(l.id)} – ${esc(l.name.slice(0,38))}</option>`).join('');
  if ([...fl.options].some(o => o.value === prevL)) fl.value = prevL;

  const ft = document.getElementById('cmsFType');
  const ftWrap = document.getElementById('cmsFTypeWrap');
  if (cmsRepo === 'questions') {
    ftWrap.style.display = 'block';
    const prevT = ft.value || 'ALL';
    ft.innerHTML = `<option value="ALL">Tất cả 4 dạng</option><option value="mcq">Phần I – Trắc nghiệm</option><option value="tf">Phần II – Đúng/Sai 4 ý</option><option value="sa">Phần III – Trả lời ngắn</option><option value="essay">Phần IV – Tự luận</option>`;
    if ([...ft.options].some(o => o.value === prevT)) ft.value = prevT;
  } else if (cmsRepo === 'flashcards') {
    ftWrap.style.display = 'block';
    const prevT = ft.value || 'ALL';
    ft.innerHTML = `<option value="ALL">Tất cả 4 nhóm</option><option value="concept">Khái niệm</option><option value="formula">Công thức</option><option value="trap">Soi bẫy</option><option value="realworld">Thực tiễn</option>`;
    if ([...ft.options].some(o => o.value === prevT)) ft.value = prevT;
  } else {
    ftWrap.style.display = 'none';
  }
  document.getElementById('cmsFilterBar').style.display = (cmsRepo === 'lessons') ? 'none' : 'grid';
  renderCmsList();
}

let _cmsStatusCache = { sig: '', repos: {} };
function invalidateCmsStatusCache() { _cmsStatusCache = { sig: '', repos: {} }; }
function getCmsAllItemsWithStatus(repo) {
  const sig = `${CMS_DATA?.meta?.version || 0}_${Object.keys(CMS_DATA?.questions || {}).length}_${Object.keys(CMS_DATA?.flashcards || {}).length}_${Object.keys(CMS_DATA?.guides || {}).length}_${Object.keys(CMS_DATA?.lessons || {}).length}`;
  if (_cmsStatusCache.sig !== sig) _cmsStatusCache = { sig, repos: {} };
  if (_cmsStatusCache.repos[repo]) return _cmsStatusCache.repos[repo];

  const items = [];
  const defArr = repo === 'questions' ? _RAW_DEFAULT_QUESTIONS
               : repo === 'flashcards' ? DEFAULT_CORE_FLASHCARDS
               : repo === 'guides' ? DEFAULT_STUDY_GUIDES : DEFAULT_LESSONS;
  const ovObj = CMS_DATA[repo] || {};
  const defIds = new Set(defArr.map(x => x.id));

  defArr.forEach((d, idx) => {
    const ov = ovObj[d.id];
    if (ov && ov.deleted) items.push({ ...cloneObj(d), ...cloneObj(ov), _status: 'trash', _isDefault: true });
    else if (ov) items.push({ ...cloneObj(d), ...cloneObj(ov), _status: 'edited', _isDefault: true });
    else items.push({ ...cloneObj(d), _order: d._order ?? idx, _status: 'orig', _isDefault: true });
  });
  Object.entries(ovObj).forEach(([id, ov]) => {
    if (!ov || defIds.has(id)) return;
    items.push({ ...cloneObj(ov), id, _status: ov.deleted ? 'trash' : 'custom', _isDefault: false });
  });
  _cmsStatusCache.repos[repo] = items;
  return items;
}

function renderCmsList() {
  const thead = document.getElementById('cmsTableHead');
  const tbody = document.getElementById('cmsTableBody');
  const pager = document.getElementById('cmsPager');
  const info  = document.getElementById('cmsListInfo');

  const fl = document.getElementById('cmsFLesson')?.value || 'ALL';
  const ft = document.getElementById('cmsFType')?.value || 'ALL';
  const fs = document.getElementById('cmsFState')?.value || 'ACTIVE';
  const kw = (document.getElementById('cmsFSearch')?.value || '').trim().toLowerCase();

  let list = getCmsAllItemsWithStatus(cmsRepo);
  if (cmsRepo !== 'lessons') {
    list = list.filter(x => {
      if (fs === 'ACTIVE' && x._status === 'trash') return false;
      if (fs === 'MISSING_IMG' && (x._status === 'trash' || cmsRepo !== 'questions' || !questionNeedsImage(x))) return false;
      if (fs === 'MATH_ISSUE' && (x._status === 'trash' || !itemHasMathIssue(cmsRepo, x))) return false;
      if (fs === 'EDITED' && x._status !== 'edited') return false;
      if (fs === 'CUSTOM' && x._status !== 'custom') return false;
      if (fs === 'TRASH' && x._status !== 'trash') return false;
      if (fl !== 'ALL' && (x.lessonId || x.id) !== fl) return false;
      if (cmsRepo === 'questions' && ft !== 'ALL' && x.type !== ft) return false;
      if (cmsRepo === 'flashcards' && ft !== 'ALL' && x.cat !== ft) return false;
      if (kw) {
        const hay = `${x.id} ${x.text||''} ${x.q||''} ${x.a||''} ${x.title||''} ${x.name||''} ${x.tag||''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  } else {
    list.sort((a, b) => (a._order ?? 99) - (b._order ?? 99));
  }

  const stBadge = s => s === 'orig' ? '<span class="tag cms-orig">Bản gốc</span>'
                     : s === 'edited' ? '<span class="tag cms-edit">✏️ Đã sửa</span>'
                     : s === 'custom' ? '<span class="tag cms-new">✨ Mới thêm</span>'
                     : '<span class="tag cms-trash">🗑️ Thùng rác</span>';

  const totPg = Math.max(1, Math.ceil(list.length / CMS_PER_PAGE));
  if (cmsPage > totPg) cmsPage = totPg;
  const start = (cmsPage - 1) * CMS_PER_PAGE;
  const slice = list.slice(start, start + CMS_PER_PAGE);
  info.textContent = `Đang hiển thị ${slice.length} / ${list.length} mục (Trang ${cmsPage}/${totPg})`;

  updateCmsMissingImgBanner();
  if (cmsRepo === 'questions') {
    thead.innerHTML = `<tr><th>Mã ID</th><th>Chuyên đề</th><th>Dạng / Mức</th><th>Nội dung câu hỏi (MathJax)</th><th>Trạng thái</th><th>Thao tác</th></tr>`;
    tbody.innerHTML = slice.length ? slice.map(q => {
      const missImg = questionNeedsImage(q);
      const hasIssue = itemHasMathIssue('questions', q);
      return `<tr>
      <td><code style="font-size:11.5px; font-weight:800;">${esc(q.id)}</code></td>
      <td><span class="tag t-mcq">${esc(q.lessonId)}</span></td>
      <td><span class="tag t-${q.type}">${q.type.toUpperCase()}</span> <span class="tag t-${q.level}">${q.level}</span> <span class="tag t-comp">${q.comp||'NL1'}</span></td>
      <td style="max-width:430px; line-height:1.45;">
        ${q.imgKey ? '<span class="tag t-essay" title="Đã gắn hình minh họa">🖼️ Có hình</span> ' : ''}
        ${missImg ? '<span class="tag t-VD" title="Câu hỏi có nhắc tới hình vẽ/đồ thị nhưng chưa gắn ảnh">🖼️ Thiếu hình!</span> ' : ''}
        ${hasIssue ? '<span class="tag t-TH" title="Phát hiện lỗi ký hiệu vectơ/font/LaTeX">⚠️ Lỗi công thức</span> ' : ''}
        ${esc(safeMathSnippet(q.text||'', 125))}
      </td>
      <td>${stBadge(q._status)}</td>
      <td style="white-space:nowrap;">
        <button class="btn ${missImg?'btn-amber':'btn-ghost'} btn-sm" onclick="openQuickImgPasteModal('${esc(q.id)}')" title="Dán nhanh ảnh chụp màn hình (Ctrl+V)">📋 Ảnh</button>
        <button class="btn btn-ghost btn-sm" onclick="openCmsPreview('questions','${esc(q.id)}')" title="Xem trước">👁️</button>
        <button class="btn btn-outline btn-sm" onclick="openCmsEditModal('questions','${esc(q.id)}')" title="Chỉnh sửa">✏️</button>
        ${q._status === 'edited' ? `<button class="btn btn-amber btn-sm" onclick="cmsRevertItem('questions','${esc(q.id)}')" title="Khôi phục bản gốc">↩️</button>` : ''}
        ${q._status === 'trash'
          ? `<button class="btn btn-emerald btn-sm" onclick="cmsRestoreItem('questions','${esc(q.id)}')" title="Khôi phục">♻️</button>`
          : `<button class="btn btn-danger btn-sm" onclick="cmsSoftDelete('questions','${esc(q.id)}')" title="Xóa mềm vào Thùng rác">🗑️</button>`}
      </td>
    </tr>`;
    }).join('') : `<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--muted);">Không có câu hỏi nào khớp bộ lọc.</td></tr>`;
  } else if (cmsRepo === 'flashcards') {
    thead.innerHTML = `<tr><th>Mã Thẻ</th><th>Chuyên đề</th><th>Nhóm</th><th>Mặt trước (Câu hỏi)</th><th>Trạng thái</th><th>Thao tác</th></tr>`;
    tbody.innerHTML = slice.length ? slice.map(c => `<tr>
      <td><code style="font-size:11.5px;">${esc(c.id)}</code></td>
      <td><span class="tag t-mcq">${esc(c.lessonId)}</span></td>
      <td><span class="tag t-comp">${esc(c.cat||'concept')}</span></td>
      <td style="max-width:420px;">${c.imgKey?'🖼️ ':''}${esc((c.q||'').replace(/<[^>]+>/g,'').slice(0,115))}</td>
      <td>${stBadge(c._status)}</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-ghost btn-sm" onclick="openCmsPreview('flashcards','${esc(c.id)}')">👁️</button>
        <button class="btn btn-outline btn-sm" onclick="openCmsEditModal('flashcards','${esc(c.id)}')">✏️</button>
        ${c._status === 'edited' ? `<button class="btn btn-amber btn-sm" onclick="cmsRevertItem('flashcards','${esc(c.id)}')">↩️</button>` : ''}
        ${c._status === 'trash'
          ? `<button class="btn btn-emerald btn-sm" onclick="cmsRestoreItem('flashcards','${esc(c.id)}')">♻️</button>`
          : `<button class="btn btn-danger btn-sm" onclick="cmsSoftDelete('flashcards','${esc(c.id)}')">🗑️</button>`}
      </td>
    </tr>`).join('') : `<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--muted);">Không có thẻ nào khớp bộ lọc.</td></tr>`;
  } else if (cmsRepo === 'guides') {
    thead.innerHTML = `<tr><th>Mã Bài</th><th>Tiêu đề Cẩm nang</th><th>Số mục / Công thức</th><th>Trạng thái</th><th>Thao tác</th></tr>`;
    tbody.innerHTML = slice.map(g => `<tr>
      <td><b>${g.icon||'📘'} ${esc(g.id)}</b></td>
      <td><b>${esc(g.title||'')}</b></td>
      <td>${(g.sections||[]).length} mục • ${(g.formulas||[]).length} công thức • ${(g.traps||[]).length} bẫy</td>
      <td>${stBadge(g._status)}</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-outline btn-sm" onclick="openCmsEditModal('guides','${esc(g.id)}')">✏️ Sửa</button>
        ${g._status === 'edited' ? `<button class="btn btn-amber btn-sm" onclick="cmsRevertItem('guides','${esc(g.id)}')">↩️ Gốc</button>` : ''}
        ${g._status === 'trash'
          ? `<button class="btn btn-emerald btn-sm" onclick="cmsRestoreItem('guides','${esc(g.id)}')">♻️</button>`
          : (!g._isDefault ? `<button class="btn btn-danger btn-sm" onclick="cmsSoftDelete('guides','${esc(g.id)}')">🗑️</button>` : '')}
      </td>
    </tr>`).join('');
  } else {
    thead.innerHTML = `<tr><th>Thứ tự</th><th>Mã Chuyên đề</th><th>Tên Chuyên đề</th><th>Chương</th><th>Số câu hỏi</th><th>Trạng thái</th><th>Thao tác</th></tr>`;
    tbody.innerHTML = slice.map((l, i) => `<tr>
      <td>${l._order ?? i}</td>
      <td><code><b>${esc(l.id)}</b></code></td>
      <td><b>${esc(l.name)}</b></td>
      <td>${esc(l.chapter||'')}</td>
      <td>${QUESTIONS.filter(q=>q.lessonId===l.id).length}</td>
      <td>${stBadge(l._status)}</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-outline btn-sm" onclick="openCmsEditModal('lessons','${esc(l.id)}')">✏️ Sửa</button>
        ${l._status === 'edited' ? `<button class="btn btn-amber btn-sm" onclick="cmsRevertItem('lessons','${esc(l.id)}')">↩️</button>` : ''}
        ${!l._isDefault ? (l._status === 'trash'
          ? `<button class="btn btn-emerald btn-sm" onclick="cmsRestoreItem('lessons','${esc(l.id)}')">♻️</button>`
          : `<button class="btn btn-danger btn-sm" onclick="cmsSoftDelete('lessons','${esc(l.id)}')">🗑️</button>`) : ''}
      </td>
    </tr>`).join('');
  }

  if (totPg <= 1) pager.innerHTML = '';
  else {
    let h = `<button class="pg-btn" ${cmsPage<=1?'disabled':''} onclick="cmsPage--; renderCmsList()">◀ Trước</button>`;
    for (let p = 1; p <= totPg; p++) {
      if (p === 1 || p === totPg || Math.abs(p - cmsPage) <= 2) h += `<button class="pg-btn ${p===cmsPage?'active':''}" onclick="cmsPage=${p}; renderCmsList()">${p}</button>`;
      else if (Math.abs(p - cmsPage) === 3) h += `<span>...</span>`;
    }
    h += `<button class="pg-btn" ${cmsPage>=totPg?'disabled':''} onclick="cmsPage++; renderCmsList()">Sau ▶</button>`;
    pager.innerHTML = h;
  }
  typeset(tbody);
}

async function persistCmsNode(subPath, value, method = 'PUT') {
  const newVer = Date.now();
  const prevImgVer = Number(CMS_DATA?.meta?.imagesVersion || 0);
  const imgChanged = String(subPath || '').startsWith('images');
  CMS_DATA.meta = {
    version: newVer,
    imagesVersion: imgChanged ? newVer : (prevImgVer || newVer),
    updatedBy: teacherAuth.email || 'GV',
    updatedAt: new Date().toISOString()
  };
  saveLocalCmsCache();
  rebuildActiveData();
  renderCmsPanel();
  renderHome();
  try {
    await fbRequest(`cms/${subPath}`, method, value, true);
    await fbRequest('cms/meta', 'PUT', CMS_DATA.meta, true);
    return true;
  } catch (e) {
    toast(`⚠️ Đã lưu cục bộ, nhưng chưa ghi lên Firebase (Cô nhớ Publish firebase_rules_vl10_pro_v3.json!): ${e.message}`);
    return false;
  }
}

async function cmsSoftDelete(repo, id) {
  if (!(await uiConfirm(`Chuyển mục "${id}" vào Thùng rác (Xóa mềm – giữ nguyên thống kê đề thi cũ)?`, { danger: true, okText: 'Chuyển Thùng rác' }))) return;
  if (!CMS_DATA[repo]) CMS_DATA[repo] = {};
  const existing = getCmsAllItemsWithStatus(repo).find(x => x.id === id) || { id };
  const payload = { ...existing, deleted: true, deletedAt: new Date().toISOString() };
  delete payload._status; delete payload._isDefault;
  CMS_DATA[repo][id] = payload;
  const ok = await persistCmsNode(`${repo}/${encodeURIComponent(id)}`, payload, 'PUT');
  if (ok) toast(`🗑️ Đã chuyển "${id}" vào Thùng rác & đồng bộ Firebase!`);
}
async function cmsRestoreItem(repo, id) {
  if (!CMS_DATA[repo]?.[id]) return;
  const defArr = repo === 'questions' ? _RAW_DEFAULT_QUESTIONS
               : repo === 'flashcards' ? DEFAULT_CORE_FLASHCARDS
               : repo === 'guides' ? DEFAULT_STUDY_GUIDES : DEFAULT_LESSONS;
  const isDef = defArr.some(x => x.id === id);
  const payload = { ...CMS_DATA[repo][id] };
  delete payload.deleted; delete payload.deletedAt;
  if (isDef && Object.keys(payload).length <= 1) {
    delete CMS_DATA[repo][id];
    await persistCmsNode(`${repo}/${encodeURIComponent(id)}`, null, 'DELETE');
  } else {
    CMS_DATA[repo][id] = payload;
    await persistCmsNode(`${repo}/${encodeURIComponent(id)}`, payload, 'PUT');
  }
  toast(`♻️ Đã khôi phục "${id}" về kho hoạt động!`);
}
async function cmsRevertItem(repo, id) {
  if (!(await uiConfirm(`Hoàn tác mọi chỉnh sửa của "${id}" về đúng bản gốc mặc định?`, { okText: 'Hoàn tác' }))) return;
  if (CMS_DATA[repo]) delete CMS_DATA[repo][id];
  const ok = await persistCmsNode(`${repo}/${encodeURIComponent(id)}`, null, 'DELETE');
  if (ok) toast(`↩️ Đã khôi phục "${id}" về bản gốc!`);
}

function openCmsPreview(repo, id) {
  const item = getCmsAllItemsWithStatus(repo).find(x => x.id === id);
  if (!item) return;
  const body = document.getElementById('cmsPreviewBody');
  document.getElementById('cmsPreviewTitle').textContent = `👁️ Xem trước [${item.id}] – Giao diện Học sinh`;

  if (repo === 'questions') {
    const im = imgSrc(item.imgKey);
    const sim = imgSrc(item.solImgKey);
    let inner = '';
    if (item.type === 'mcq') {
      inner = `<div class="opt-grid">${(item.options||[]).map((o,i) => `<div class="opt-btn ${i===Number(item.correct)?'is-right':''}"><b>${'ABCD'[i]}.</b> ${esc(o)} ${i===Number(item.correct)?'✅':''}</div>`).join('')}</div>`;
    } else if (item.type === 'tf') {
      inner = (item.statements||[]).map((st,i) => `<div class="tf-row"><span><b>${'abcd'[i]})</b> ${esc(st)}</span><span class="tag ${item.answers?.[i]?'t-essay':'t-VD'}">${item.answers?.[i]?'Đúng':'Sai'}</span></div>`).join('');
    } else if (item.type === 'sa') {
      inner = `<div style="margin-top:8px;"><b>Đáp số chuẩn:</b> <span class="tag t-essay" style="font-size:14px;">${esc(item.answer)}</span></div>`;
    } else if (item.type === 'essay') {
      inner = `<div class="explain-box" style="margin-top:10px;"><b>Lời giải:</b>\n${esc(item.solution||'')}</div>
        <div style="margin-top:8px;"><b>Rubric:</b>${(item.rubric||[]).map(r=>`<div style="font-size:13px;">• <b>[+${r.pts}đ]</b> ${esc(r.desc)}</div>`).join('')}</div>
        ${sim ? `<img class="q-img" loading="lazy" decoding="async" src="${sim}">` : ''}`;
    }
    body.innerHTML = `
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
        <span class="tag t-mcq">${esc(item.lessonId)}</span><span class="tag t-${item.type}">${item.type.toUpperCase()}</span>
        <span class="tag t-${item.level}">${item.level}</span><span class="tag t-comp">${item.comp||'NL1'}</span><span class="tag t-err">${item.errCode||'L1'}</span>
      </div>
      <div style="font-size:15px; white-space:pre-line; font-weight:600;">${esc(item.text)}</div>
      ${im ? `<img class="q-img" loading="lazy" decoding="async" src="${im}">` : ''}
      ${inner}
      ${item.explain ? `<div class="explain-box"><b>💡 Giải thích:</b>\n${esc(item.explain)}</div>` : ''}
    `;
  } else {
    const im = imgSrc(item.imgKey);
    body.innerHTML = `
      <div style="border:2px solid var(--primary); border-radius:14px; padding:16px; background:var(--primary-soft); margin-bottom:10px;">
        <div style="font-size:12px; font-weight:800; color:var(--primary);">MẶT TRƯỚC (${esc(item.lessonId)} • ${esc(item.cat)})</div>
        <div style="font-size:16px; font-weight:800; margin:8px 0;">${item.q}</div>
        ${im ? `<img class="fc-img" loading="lazy" decoding="async" src="${im}">` : ''}
        ${item.hint ? `<div style="font-size:12.5px; color:var(--amber); font-weight:700;">💡 Gợi ý: ${item.hint}</div>` : ''}
      </div>
      <div style="border-radius:14px; padding:16px; background:#004D40; color:#fff;">
        <div style="font-size:12px; font-weight:800; opacity:0.85;">MẶT SAU (ĐÁP ÁN)</div>
        <div style="font-size:15px; margin:8px 0;">${item.a}</div>
        ${item.explain ? `<div style="font-size:13px; opacity:0.92; border-top:1px dashed rgba(255,255,255,0.3); padding-top:7px;">${item.explain}</div>` : ''}
      </div>
    `;
  }
  document.getElementById('cmsPreviewModal').classList.add('open');
  typeset(body);
}

/* Smart Image Picker + Auto Canvas WebP Compressor (< 60 KB) */
function renderCmsImgField(inputId, curVal, labelTxt) {
  const allKeys = [...Object.keys(CMS_DATA.images || {}), ...Object.keys(IMAGES)];
  const curSrc = imgSrc(curVal);
  return `
    <div style="margin-top:8px; padding:10px; border:1px solid var(--border); border-radius:10px; background:var(--surface-alt);">
      <label class="lbl">${labelTxt}</label>
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <input type="text" id="${inputId}" value="${esc(curVal||'')}" placeholder="Mã ảnh (VD: bo5_image1), dán URL hoặc Ctrl+V ảnh chụp màn hình..." style="flex:1; min-width:180px;" oninput="updateCmsImgPreview('${inputId}')" onpaste="handleCmsImgPasteEvent(event,'${inputId}')">
        <button type="button" class="btn btn-amber btn-sm" onclick="pasteCmsImgFromClipboard('${inputId}')" title="Dán trực tiếp ảnh vừa chụp màn hình (Win+Shift+S)">📋 Dán ảnh (Ctrl+V)</button>
        <label class="btn btn-outline btn-sm" style="margin:0; cursor:pointer;">📷 Tải ảnh <input type="file" accept="image/*" style="display:none" onchange="compressAndAttachCmsImg(event,'${inputId}')"></label>
        <button type="button" class="btn btn-ghost btn-sm" onclick="toggleCmsImgGallery('${inputId}')">🖼️ Kho (${allKeys.length})</button>
      </div>
      <div id="${inputId}_prev" style="margin-top:6px;">${curSrc ? `<img src="${curSrc}" style="max-height:110px; border-radius:8px; background:#fff; border:1px solid var(--border);">` : ''}</div>
      <div id="${inputId}_gal" class="img-picker-grid" style="display:none;"></div>
    </div>
  `;
}
function updateCmsImgPreview(inputId) {
  const v = document.getElementById(inputId)?.value.trim() || '';
  const src = imgSrc(v);
  const el = document.getElementById(inputId + '_prev');
  if (el) el.innerHTML = src ? `<img src="${src}" style="max-height:110px; border-radius:8px; background:#fff; border:1px solid var(--border);">` : '';
}
function toggleCmsImgGallery(inputId) {
  const g = document.getElementById(inputId + '_gal');
  if (!g) return;
  if (g.style.display === 'grid') { g.style.display = 'none'; return; }
  const keys = [...Object.keys(CMS_DATA.images || {}), ...Object.keys(IMAGES)];
  g.innerHTML = `<div class="img-pick-item" onclick="pickCmsImg('${inputId}','')"><b>✕ Không ảnh</b></div>` +
    keys.map(k => `<div class="img-pick-item" onclick="pickCmsImg('${inputId}','${esc(k)}')"><img src="${imgSrc(k)}" loading="lazy"><div style="margin-top:2px; text-overflow:ellipsis; overflow:hidden; white-space:nowrap;">${esc(k)}</div></div>`).join('');
  g.style.display = 'grid';
}
function pickCmsImg(inputId, key) {
  const inp = document.getElementById(inputId);
  if (inp) inp.value = key;
  updateCmsImgPreview(inputId);
  const g = document.getElementById(inputId + '_gal');
  if (g) g.style.display = 'none';
}
function processAndAttachCmsImgFile(file, inputId, onDone) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = async () => {
      const maxW = 860;
      const scale = img.width > maxW ? (maxW / img.width) : 1;
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * scale);
      cv.height = Math.round(img.height * scale);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      let q = 0.84, dataUrl = cv.toDataURL('image/webp', q);
      while (dataUrl.length > 78000 && q > 0.35) {
        q -= 0.12;
        dataUrl = cv.toDataURL('image/webp', q);
      }
      const key = 'cms_img_' + Date.now().toString(36);
      if (!CMS_DATA.images) CMS_DATA.images = {};
      CMS_DATA.images[key] = dataUrl;
      saveLocalCmsCache();
      try { await fbRequest(`cms/images/${encodeURIComponent(key)}`, 'PUT', dataUrl, true); } catch {}
      if (inputId) {
        const inp = document.getElementById(inputId);
        if (inp) inp.value = key;
        updateCmsImgPreview(inputId);
      }
      toast(`📷 Đã nén ảnh WebP (${Math.round(dataUrl.length * 0.75 / 1024)} KB) & gắn mã "${key}"!`);
      if (typeof onDone === 'function') onDone(key, dataUrl);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}
function compressAndAttachCmsImg(ev, inputId) {
  processAndAttachCmsImgFile(ev.target.files?.[0], inputId);
}
function handleCmsImgPasteEvent(ev, inputId) {
  const items = ev.clipboardData?.items;
  if (!items) return;
  for (const it of items) {
    if (it.type && it.type.startsWith('image/')) {
      ev.preventDefault();
      processAndAttachCmsImgFile(it.getAsFile(), inputId);
      return;
    }
  }
}
async function pasteCmsImgFromClipboard(inputId) {
  try {
    if (!navigator.clipboard || !navigator.clipboard.read) {
      toast('💡 Hãy bấm vào ô Mã ảnh rồi nhấn Ctrl+V để dán ảnh chụp màn hình nhé!');
      document.getElementById(inputId)?.focus();
      return;
    }
    const items = await navigator.clipboard.read();
    for (const ci of items) {
      const imgType = ci.types.find(t => t.startsWith('image/'));
      if (imgType) {
        const blob = await ci.getType(imgType);
        processAndAttachCmsImgFile(blob, inputId);
        return;
      }
    }
    toast('⚠️ Clipboard chưa có ảnh! Hãy chụp màn hình (Win+Shift+S) trước rồi bấm lại.');
  } catch {
    toast('💡 Trình duyệt chặn đọc Clipboard tự động — cô chỉ cần nhấn Ctrl+V ngay tại cửa sổ này!');
    document.getElementById(inputId)?.focus();
  }
}
function openCmsCreateModal() {
  if (cmsRepo === 'questions') {
    const nextNum = QUESTIONS.length + Object.keys(CMS_DATA.questions||{}).length + 1;
    const newId = 'VL10_GV_' + String(nextNum).padStart(3, '0');
    openCmsEditModal('questions', newId, true);
  } else if (cmsRepo === 'flashcards') {
    const newId = 'FC_GV_' + Date.now().toString(36).slice(-4).toUpperCase();
    openCmsEditModal('flashcards', newId, true);
  } else if (cmsRepo === 'guides') {
    const newId = LESSONS[LESSONS.length - 1]?.id || 'L9';
    openCmsEditModal('guides', newId, true);
  } else {
    const newId = 'L' + (LESSONS.length + 1);
    openCmsEditModal('lessons', newId, true);
  }
}

function openCmsEditModal(repo, id, isNew = false) {
  _cmsEditing = { repo, id, isNew };
  const item = isNew ? { id } : (getCmsAllItemsWithStatus(repo).find(x => x.id === id) || { id });
  document.getElementById('cmsEditTitle').textContent = (isNew ? '➕ Thêm mới ' : '✏️ Chỉnh sửa ') + `[${id}]`;
  const body = document.getElementById('cmsEditBody');

  if (repo === 'questions') {
    const qType = item.type || 'mcq';
    body.innerHTML = `
      <div class="g4" style="margin-bottom:10px;">
        <div><label class="lbl">Mã ID câu hỏi</label><input type="text" id="ceId" value="${esc(item.id)}" ${isNew?'':'readonly'}></div>
        <div><label class="lbl">Chuyên đề</label><select id="ceLesson">${LESSONS.map(l=>`<option value="${esc(l.id)}" ${(item.lessonId||'L1')===l.id?'selected':''}>${esc(l.id)} – ${esc(l.name.slice(0,26))}</option>`).join('')}</select></div>
        <div><label class="lbl">Dạng bài (CV 7991)</label><select id="ceType" onchange="renderCmsQTypeSubform()">
          <option value="mcq" ${qType==='mcq'?'selected':''}>Phần I – Trắc nghiệm (mcq)</option>
          <option value="tf" ${qType==='tf'?'selected':''}>Phần II – Đúng/Sai 4 ý (tf)</option>
          <option value="sa" ${qType==='sa'?'selected':''}>Phần III – Trả lời ngắn (sa)</option>
          <option value="essay" ${qType==='essay'?'selected':''}>Phần IV – Tự luận (essay)</option>
        </select></div>
        <div><label class="lbl">Mức độ / Năng lực / Bẫy</label>
          <div style="display:flex; gap:4px;">
            <select id="ceLevel"><option value="NB" ${item.level==='NB'?'selected':''}>NB</option><option value="TH" ${item.level==='TH'?'selected':''}>TH</option><option value="VD" ${item.level==='VD'?'selected':''}>VD</option></select>
            <select id="ceComp"><option value="NL1" ${item.comp==='NL1'?'selected':''}>NL1</option><option value="NL2" ${item.comp==='NL2'?'selected':''}>NL2</option><option value="NL3" ${item.comp==='NL3'?'selected':''}>NL3</option></select>
            <select id="ceErr"><option value="L1" ${item.errCode==='L1'?'selected':''}>L1</option><option value="L2" ${item.errCode==='L2'?'selected':''}>L2</option><option value="L3" ${item.errCode==='L3'?'selected':''}>L3</option><option value="L4" ${item.errCode==='L4'?'selected':''}>L4</option></select>
          </div>
        </div>
      </div>
      <div class="g2" style="margin-bottom:8px;">
        <div><label class="lbl">Nguồn / Đề (VD: Đề CK1 #01, GV bổ sung)</label><input type="text" id="ceSource" value="${esc(item.source||'GV bổ sung')}"></div>
        <div><label class="lbl">Thẻ nhãn ngắn (Tag)</label><input type="text" id="ceTag" value="${esc(item.tag||'GV cập nhật')}"></div>
      </div>
      <div><label class="lbl">Nội dung câu hỏi (Hỗ trợ LaTeX $...$)</label><textarea id="ceText" rows="3">${esc(item.text||'')}</textarea></div>
      ${renderCmsImgField('ceImgKey', item.imgKey || '', '🖼️ Hình minh họa đề bài (tùy chọn)')}
      <div id="ceTypeSubform" style="margin-top:10px;"></div>
      <div style="margin-top:10px;"><label class="lbl">Lời giải / Giải thích chi tiết cho học sinh</label><textarea id="ceExplain" rows="3">${esc(item.explain||'')}</textarea></div>
    `;
    window._cmsEditItemTemp = item;
    renderCmsQTypeSubform();
  } else if (repo === 'flashcards') {
    body.innerHTML = `
      <div class="g3" style="margin-bottom:10px;">
        <div><label class="lbl">Mã Thẻ</label><input type="text" id="ceId" value="${esc(item.id)}" ${isNew?'':'readonly'}></div>
        <div><label class="lbl">Chuyên đề</label><select id="ceLesson">${LESSONS.map(l=>`<option value="${esc(l.id)}" ${(item.lessonId||'L1')===l.id?'selected':''}>${esc(l.id)}</option>`).join('')}</select></div>
        <div><label class="lbl">Nhóm kiến thức</label><select id="ceCat">
          <option value="concept" ${item.cat==='concept'?'selected':''}>Khái niệm &amp; Bản chất</option>
          <option value="formula" ${item.cat==='formula'?'selected':''}>Công thức &amp; Đơn vị</option>
          <option value="trap" ${item.cat==='trap'?'selected':''}>Soi bẫy &amp; Phân biệt</option>
          <option value="realworld" ${item.cat==='realworld'?'selected':''}>Hiện tượng &amp; Thực tiễn</option>
        </select></div>
      </div>
      <div><label class="lbl">Mặt trước (Câu hỏi – hỗ trợ $LaTeX$)</label><textarea id="ceFcQ" rows="2">${esc(item.q||'')}</textarea></div>
      <div style="margin-top:8px;"><label class="lbl">Gợi ý trước khi lật (tùy chọn)</label><input type="text" id="ceFcHint" value="${esc(item.hint||'')}"></div>
      <div style="margin-top:8px;"><label class="lbl">Mặt sau (Đáp án chuẩn – hỗ trợ HTML &amp; $LaTeX$)</label><textarea id="ceFcA" rows="3">${esc(item.a||'')}</textarea></div>
      <div style="margin-top:8px;"><label class="lbl">Khắc sâu bản chất (Giải thích thêm)</label><textarea id="ceFcExp" rows="2">${esc(item.explain||'')}</textarea></div>
      ${renderCmsImgField('ceImgKey', item.imgKey || '', '🖼️ Hình 3D minh họa thẻ (tùy chọn)')}
    `;
  } else if (repo === 'guides') {
    body.innerHTML = `
      <div class="g3" style="margin-bottom:10px;">
        <div><label class="lbl">Mã Chuyên đề (VD: L1..L9)</label><input type="text" id="ceId" value="${esc(item.id)}" ${isNew?'':'readonly'}></div>
        <div><label class="lbl">Biểu tượng Icon</label><input type="text" id="ceGIcon" value="${esc(item.icon||'📘')}"></div>
        <div><label class="lbl">Tiêu đề Cẩm nang</label><input type="text" id="ceGTitle" value="${esc(item.title||'')}"></div>
      </div>
      <div><label class="lbl">Câu dẫn truyền cảm hứng (Hook)</label><textarea id="ceGHook" rows="2">${esc(item.hook||'')}</textarea></div>
      <div style="margin-top:8px;"><label class="lbl">⚠️ Danh sách Bẫy hay gặp (mỗi dòng 1 bẫy)</label><textarea id="ceGTraps" rows="3">${esc((item.traps||[]).join('\n'))}</textarea></div>
      <div style="margin-top:8px;"><label class="lbl">🌍 Kết nối thực tiễn</label><textarea id="ceGReal" rows="2">${esc(item.realworld||'')}</textarea></div>
      <div style="margin-top:8px;"><label class="lbl">🔊 Kịch bản Giọng đọc AI (Voice AI Speech)</label><textarea id="ceGSpeech" rows="3">${esc(item.speech||'')}</textarea></div>
      <details style="margin-top:8px;"><summary style="font-size:12.5px; font-weight:700; color:var(--primary); cursor:pointer;">⚙️ Chỉnh sửa nâng cao Mục kiến thức &amp; Bảng công thức (JSON)</summary>
        <label class="lbl" style="margin-top:6px;">Sections JSON:</label>
        <textarea id="ceGSecJson" rows="5" style="font-family:monospace; font-size:11.5px;">${esc(JSON.stringify(item.sections||[], null, 2))}</textarea>
        <label class="lbl" style="margin-top:6px;">Formulas JSON:</label>
        <textarea id="ceGFormJson" rows="4" style="font-family:monospace; font-size:11.5px;">${esc(JSON.stringify(item.formulas||[], null, 2))}</textarea>
      </details>
    `;
  } else {
    body.innerHTML = `
      <div class="g3" style="margin-bottom:10px;">
        <div><label class="lbl">Mã Chuyên đề (VD: L9)</label><input type="text" id="ceId" value="${esc(item.id)}" ${isNew?'':'readonly'}></div>
        <div><label class="lbl">Thứ tự hiển thị</label><input type="number" id="ceLOrder" value="${item._order ?? LESSONS.length}"></div>
        <div><label class="lbl">Tên Chương</label><input type="text" id="ceLChap" value="${esc(item.chapter||'Chương IV: Mở rộng')}"></div>
      </div>
      <div><label class="lbl">Tên Chuyên đề đầy đủ</label><input type="text" id="ceLName" value="${esc(item.name||'')}"></div>
    `;
  }
  document.getElementById('cmsEditModal').classList.add('open');
}

function renderCmsQTypeSubform() {
  const t = document.getElementById('ceType')?.value || 'mcq';
  const item = window._cmsEditItemTemp || {};
  const box = document.getElementById('ceTypeSubform');
  if (!box) return;

  if (t === 'mcq') {
    const opts = item.options || ['','','',''];
    const corr = Number(item.correct ?? 0);
    box.innerHTML = `<div style="padding:11px; border:1.5px solid var(--primary); border-radius:10px; background:var(--primary-soft);">
      <div style="font-weight:800; color:var(--primary); font-size:13px; margin-bottom:8px;">📋 4 Phương án lựa chọn &amp; Đáp án đúng:</div>
      ${[0,1,2,3].map(i => `<div style="display:flex; gap:8px; align-items:center; margin-bottom:6px;">
        <label style="font-weight:800; white-space:nowrap; cursor:pointer;"><input type="radio" name="ceMcqCorr" value="${i}" ${corr===i?'checked':''}> ${'ABCD'[i]}.</label>
        <input type="text" id="ceOpt${i}" value="${esc(opts[i]||'')}" placeholder="Phương án ${'ABCD'[i]}...">
      </div>`).join('')}
    </div>`;
  } else if (t === 'tf') {
    const sts = item.statements || ['','','',''];
    const ans = item.answers || [true,true,false,true];
    box.innerHTML = `<div style="padding:11px; border:1.5px solid var(--indigo); border-radius:10px; background:var(--indigo-soft);">
      <div style="font-weight:800; color:var(--indigo); font-size:13px; margin-bottom:8px;">✅ 4 Mệnh đề Đúng / Sai (CV 7991):</div>
      ${[0,1,2,3].map(i => `<div style="display:flex; gap:8px; align-items:center; margin-bottom:6px;">
        <b>${'abcd'[i]})</b>
        <input type="text" id="ceTfSt${i}" value="${esc(sts[i]||'')}" placeholder="Mệnh đề ${'abcd'[i]}..." style="flex:1;">
        <select id="ceTfAns${i}" style="width:92px;"><option value="1" ${ans[i]?'selected':''}>Đúng</option><option value="0" ${!ans[i]?'selected':''}>Sai</option></select>
      </div>`).join('')}
    </div>`;
  } else if (t === 'sa') {
    box.innerHTML = `<div class="g2" style="padding:11px; border:1.5px solid var(--amber); border-radius:10px; background:var(--amber-soft);">
      <div><label class="lbl">Đáp số chuẩn (≤4 kí tự, VD: 12,5 hoặc -6)</label><input type="text" id="ceSaAns" value="${esc(item.answer||'')}"></div>
      <div><label class="lbl">Dung sai cho phép (mặc định 0.01)</label><input type="number" step="0.01" id="ceSaTol" value="${item.tol ?? 0.01}"></div>
    </div>`;
  } else {
    const rubs = item.rubric?.length ? item.rubric : [{ desc: 'a) Bước 1...', pts: 0.5 }, { desc: 'b) Bước 2...', pts: 0.5 }];
    box.innerHTML = `<div style="padding:11px; border:1.5px solid var(--emerald); border-radius:10px; background:var(--emerald-soft);">
      <div class="g2" style="margin-bottom:8px;">
        <div><label class="lbl">Tổng điểm bài tự luận</label><input type="number" step="0.25" id="ceEsPts" value="${item.points ?? 1.0}"></div>
        <div></div>
      </div>
      <div><label class="lbl">Lời giải mẫu đầy đủ</label><textarea id="ceEsSol" rows="3">${esc(item.solution||'')}</textarea></div>
      <div style="margin-top:8px;"><label class="lbl">Biểu điểm Rubric (mỗi dòng theo mẫu: <code>0.25 | Mô tả bước đạt điểm</code>)</label>
        <textarea id="ceEsRub" rows="4">${esc(rubs.map(r => `${r.pts} | ${r.desc}`).join('\n'))}</textarea>
      </div>
      ${renderCmsImgField('ceSolImgKey', item.solImgKey || '', '🖼️ Hình vẽ hướng dẫn giải chuẩn (tùy chọn)')}
    </div>`;
  }
}

async function saveCmsEditModal() {
  if (!_cmsEditing) return;
  const { repo, isNew } = _cmsEditing;
  const id = (document.getElementById('ceId')?.value || '').trim().replace(/[^a-zA-Z0-9_\-]/g, '_');
  if (!id) { toast('⚠️ Mã ID không được để trống!'); return; }

  let payload = { id, updatedAt: new Date().toISOString() };
  if (repo === 'questions') {
    const type = document.getElementById('ceType').value;
    const text = normalizePhysicsMath(document.getElementById('ceText').value.trim());
    if (!text) { toast('⚠️ Nội dung câu hỏi không được để trống!'); return; }
    payload = {
      ...payload,
      lessonId: document.getElementById('ceLesson').value,
      type,
      level: document.getElementById('ceLevel').value,
      comp: document.getElementById('ceComp').value,
      errCode: document.getElementById('ceErr').value,
      source: document.getElementById('ceSource').value.trim() || 'GV bổ sung',
      tag: document.getElementById('ceTag').value.trim() || 'GV cập nhật',
      text,
      imgKey: document.getElementById('ceImgKey')?.value.trim() || '',
      caption: '',
      explain: normalizePhysicsMath(document.getElementById('ceExplain').value.trim())
    };
    if (type === 'mcq') {
      payload.options = [0,1,2,3].map(i => normalizePhysicsMath(document.getElementById('ceOpt'+i).value.trim()));
      if (payload.options.some(o => !o)) { toast('⚠️ Vui lòng nhập đủ 4 phương án A, B, C, D!'); return; }
      payload.correct = Number(document.querySelector('input[name="ceMcqCorr"]:checked')?.value ?? 0);
    } else if (type === 'tf') {
      payload.statements = [0,1,2,3].map(i => normalizePhysicsMath(document.getElementById('ceTfSt'+i).value.trim()));
      if (payload.statements.some(s => !s)) { toast('⚠️ Vui lòng nhập đủ 4 mệnh đề a, b, c, d!'); return; }
      payload.answers = [0,1,2,3].map(i => document.getElementById('ceTfAns'+i).value === '1');
    } else if (type === 'sa') {
      payload.answer = document.getElementById('ceSaAns').value.trim();
      payload.tol = parseFloat(document.getElementById('ceSaTol').value) || 0.01;
      if (!payload.answer) { toast('⚠️ Vui lòng nhập đáp số chuẩn!'); return; }
    } else {
      payload.points = parseFloat(document.getElementById('ceEsPts').value) || 1.0;
      payload.solution = normalizePhysicsMath(document.getElementById('ceEsSol').value.trim());
      payload.solImgKey = document.getElementById('ceSolImgKey')?.value.trim() || '';
      payload.rubric = document.getElementById('ceEsRub').value.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
        const parts = l.split('|');
        const pts = parseFloat(parts[0]) || 0.25;
        const desc = (parts.slice(1).join('|') || l).trim();
        return { desc, pts };
      });
    }
  } else if (repo === 'flashcards') {
    payload = {
      ...payload,
      lessonId: document.getElementById('ceLesson').value,
      cat: document.getElementById('ceCat').value,
      q: document.getElementById('ceFcQ').value.trim(),
      hint: document.getElementById('ceFcHint').value.trim(),
      a: document.getElementById('ceFcA').value.trim(),
      explain: document.getElementById('ceFcExp').value.trim(),
      imgKey: document.getElementById('ceImgKey')?.value.trim() || ''
    };
    if (!payload.q || !payload.a) { toast('⚠️ Mặt trước và Mặt sau thẻ không được để trống!'); return; }
  } else if (repo === 'guides') {
    const base = getCmsAllItemsWithStatus('guides').find(x => x.id === id) || {};
    let sections = base.sections || [], formulas = base.formulas || [];
    try { sections = JSON.parse(document.getElementById('ceGSecJson').value || '[]'); } catch { toast('❌ Lỗi cú pháp Sections JSON!'); return; }
    try { formulas = JSON.parse(document.getElementById('ceGFormJson').value || '[]'); } catch { toast('❌ Lỗi cú pháp Formulas JSON!'); return; }
    payload = {
      ...base, ...payload,
      icon: document.getElementById('ceGIcon').value.trim() || '📘',
      title: document.getElementById('ceGTitle').value.trim(),
      hook: document.getElementById('ceGHook').value.trim(),
      traps: document.getElementById('ceGTraps').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean),
      realworld: document.getElementById('ceGReal').value.trim(),
      speech: document.getElementById('ceGSpeech').value.trim(),
      sections, formulas
    };
    delete payload._status; delete payload._isDefault;
  } else {
    payload = {
      ...payload,
      _order: parseInt(document.getElementById('ceLOrder').value, 10) || 99,
      chapter: document.getElementById('ceLChap').value.trim(),
      name: document.getElementById('ceLName').value.trim()
    };
    if (!payload.name) { toast('⚠️ Nhập tên Chuyên đề!'); return; }
  }

  if (!CMS_DATA[repo]) CMS_DATA[repo] = {};
  CMS_DATA[repo][id] = payload;
  closeModal('cmsEditModal');
  const ok = await persistCmsNode(`${repo}/${encodeURIComponent(id)}`, payload, 'PUT');
  if (ok) toast(`✅ Đã ${isNew?'thêm mới':'cập nhật'} "${id}" lên Kho Học liệu Firebase!`);
}

/* Bulk JSON Import with Pre-flight Validator */
function openCmsBulkModal() {
  _cmsBulkValidated = null;
  document.getElementById('cmsBulkReport').innerHTML = '';
  document.getElementById('cmsBulkSaveBtn').disabled = true;
  document.getElementById('cmsBulkModal').classList.add('open');
}
function loadCmsBulkFile(ev) {
  const f = ev.target.files?.[0]; if (!f) return;
  const r = new FileReader();
  r.onload = e => { document.getElementById('cmsBulkInput').value = e.target.result; validateCmsBulkJSON(); };
  r.readAsText(f, 'UTF-8');
  ev.target.value = '';
}
function fillCmsBulkSample() {
  const target = document.getElementById('cmsBulkTarget').value;
  const sample = target === 'questions' ? [
    {
      id: "VL10_GV_NEW1", lessonId: "L8", type: "mcq", level: "TH", comp: "NL3", errCode: "L3",
      source: "GV bổ sung 2026", tag: "Bài 19 • Archimedes",
      text: "Một khối đồng đặc thể tích $V = 0,001\\text{ m}^3$ nhúng ngập trong nước ($\\rho = 1000\\text{ kg/m}^3, g = 10\\text{ m/s}^2$). Lực đẩy Archimedes tác dụng lên khối đồng bằng",
      options: ["10 N.", "100 N.", "1 N.", "0,1 N."], correct: 0,
      explain: "Áp dụng công thức $F_A = \\rho g V = 1000 \\times 10 \\times 0,001 = 10\\text{ N}$."
    }
  ] : [
    {
      id: "FC_GV_NEW1", lessonId: "L8", cat: "formula",
      q: "Công thức tính áp suất chất lỏng ở độ sâu $h$?",
      hint: "Đừng quên áp suất khí quyển $p_0$!",
      a: "$p = p_0 + \\rho g h$",
      explain: "Độ chênh lệch áp suất giữa hai độ sâu cách nhau $\\Delta h$ là $\\Delta p = \\rho g \\Delta h$."
    }
  ];
  document.getElementById('cmsBulkInput').value = JSON.stringify(sample, null, 2);
  validateCmsBulkJSON();
}
function hasUnbalancedDollar(str) {
  const s = String(str || '').replace(/\\\$/g, '');
  const singles = s.replace(/\$\$/g, '').match(/\$/g);
  return singles && (singles.length % 2 !== 0);
}
function validateCmsBulkJSON() {
  const raw = document.getElementById('cmsBulkInput').value.trim();
  const target = document.getElementById('cmsBulkTarget').value;
  const dupMode = document.getElementById('cmsBulkDup').value;
  const rep = document.getElementById('cmsBulkReport');
  const saveBtn = document.getElementById('cmsBulkSaveBtn');
  _cmsBulkValidated = null; saveBtn.disabled = true;

  let arr;
  try {
    arr = JSON.parse(raw);
    if (!Array.isArray(arr)) throw new Error('Dữ liệu gốc phải là một mảng JSON [ ... ]');
  } catch (e) {
    rep.innerHTML = `<div style="padding:9px; border-radius:9px; background:var(--danger-soft); color:var(--danger); font-weight:700;">❌ Lỗi cú pháp JSON: ${esc(e.message)}</div>`;
    return;
  }

  const existingIds = new Set(getCmsAllItemsWithStatus(target).map(x => x.id));
  const errors = [], warns = [], validItems = [];

  arr.forEach((it, idx) => {
    const rowNo = idx + 1;
    if (!it || typeof it !== 'object') { errors.push(`Mục #${rowNo}: Không phải object hợp lệ.`); return; }
    const id = String(it.id || `${target==='questions'?'VL10_IMP':'FC_IMP'}_${Date.now().toString(36)}_${rowNo}`).replace(/[^a-zA-Z0-9_\-]/g,'_');
    if (existingIds.has(id)) {
      if (dupMode === 'SKIP') { warns.push(`Mục #${rowNo} [${id}]: Trùng ID → sẽ bỏ qua.`); return; }
      warns.push(`Mục #${rowNo} [${id}]: Trùng ID → sẽ ghi đè cập nhật.`);
    }
    if (target === 'questions') {
      if (!it.text || !it.lessonId || !['mcq','tf','sa','essay'].includes(it.type)) {
        errors.push(`Mục #${rowNo} [${id}]: Thiếu text, lessonId hoặc type (mcq/tf/sa/essay).`); return;
      }
      if (it.type === 'mcq' && (!Array.isArray(it.options) || it.options.length !== 4 || it.correct === undefined)) {
        errors.push(`Mục #${rowNo} [${id}]: Câu MCQ phải có đủ 4 options và correct (0–3).`); return;
      }
      if (it.type === 'tf' && (!Array.isArray(it.statements) || it.statements.length !== 4 || !Array.isArray(it.answers))) {
        errors.push(`Mục #${rowNo} [${id}]: Câu TF phải có đủ 4 statements và 4 answers.`); return;
      }
      if (it.type === 'sa' && (it.answer === undefined || String(it.answer).trim() === '')) {
        errors.push(`Mục #${rowNo} [${id}]: Câu SA thiếu đáp số answer.`); return;
      }
      const cleanedQ = normalizeCmsRecord('questions', { ...it, id, level: it.level || 'TH', comp: it.comp || 'NL1', errCode: it.errCode || 'L1', source: it.source || 'Nhập JSON' });
      if (hasUnbalancedDollar(cleanedQ.text) || hasUnbalancedDollar(cleanedQ.explain) || (cleanedQ.options||[]).some(hasUnbalancedDollar) || (cleanedQ.statements||[]).some(hasUnbalancedDollar)) {
        warns.push(`Mục #${rowNo} [${id}]: Cảnh báo dấu $ MathJax lẻ (chưa đóng công thức).`);
      }
      if (questionNeedsImage(cleanedQ)) {
        warns.push(`Mục #${rowNo} [${id}]: Câu hỏi có nhắc tới hình vẽ/đồ thị nhưng đang thiếu imgKey (cô có thể dán ảnh sau khi nhập).`);
      }
      validItems.push(cleanedQ);
    } else {
      if (!it.q || !it.a || !it.lessonId) {
        errors.push(`Mục #${rowNo} [${id}]: Thẻ thiếu q, a hoặc lessonId.`); return;
      }
      validItems.push({ ...it, id, cat: it.cat || 'concept' });
    }
  });

  rep.innerHTML = `
    <div style="padding:10px 12px; border-radius:10px; background:${errors.length?'var(--danger-soft)':'var(--emerald-soft)'}; border:1px solid ${errors.length?'var(--danger)':'var(--emerald)'};">
      <b>🔍 Kết quả Kiểm định: ${validItems.length} hợp lệ • ${errors.length} lỗi nghiêm trọng • ${warns.length} cảnh báo</b>
      ${errors.length ? `<ul style="margin:6px 0 0 18px; color:var(--danger);">${errors.slice(0,10).map(e=>`<li>${esc(e)}</li>`).join('')}</ul>` : ''}
      ${warns.length ? `<ul style="margin:6px 0 0 18px; color:var(--amber);">${warns.slice(0,10).map(w=>`<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    </div>
  `;
  if (!errors.length && validItems.length > 0) {
    _cmsBulkValidated = { target, items: validItems };
    saveBtn.disabled = false;
  }
}
async function commitCmsBulkImport() {
  if (!_cmsBulkValidated) return;
  const { target, items } = _cmsBulkValidated;
  if (!CMS_DATA[target]) CMS_DATA[target] = {};
  const patchObj = {};
  items.forEach(it => {
    const rec = { ...it, updatedAt: new Date().toISOString() };
    CMS_DATA[target][it.id] = rec;
    patchObj[it.id] = rec;
  });
  closeModal('cmsBulkModal');
  const ok = await persistCmsNode(target, patchObj, 'PATCH');
  if (ok) toast(`☁️ Đã nhập hàng loạt thành công ${items.length} mục vào kho "${target}"!`);
}
function exportFullCmsJSON() {
  const fullQ = getCmsAllItemsWithStatus('questions').filter(x => x._status !== 'trash').map(x => { const c = { ...x }; delete c._status; delete c._isDefault; return c; });
  const fullFC = getCmsAllItemsWithStatus('flashcards').filter(x => x._status !== 'trash').map(x => { const c = { ...x }; delete c._status; delete c._isDefault; return c; });
  const out = { exportedAt: new Date().toISOString(), app: APP_CONFIG.appName, lessons: LESSONS, questions: fullQ, flashcards: fullFC };
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `Kho_Hoc_Lieu_VL10_CMS_${todayStr()}.json`; a.click();
  toast(`💾 Đã xuất sao lưu toàn bộ Kho Học liệu (${fullQ.length} câu, ${fullFC.length} thẻ)!`);
}

function updateCmsMissingImgBanner() {
  const el = document.getElementById('cmsMissingImgBanner');
  if (!el) return;
  const activeQ = getCmsAllItemsWithStatus('questions').filter(x => x._status !== 'trash');
  const missList = activeQ.filter(questionNeedsImage);
  const issueList = activeQ.filter(x => itemHasMathIssue('questions', x));
  if (!missList.length && !issueList.length) {
    el.style.display = 'none';
    return;
  }
  el.style.display = 'flex';
  el.innerHTML = `
    <div style="font-size:13px; color:#78350F;">
      ${missList.length ? `<div>🖼️ Phát hiện <b>${missList.length} câu hỏi</b> có nhắc đến hình vẽ/đồ thị nhưng <b>chưa gắn ảnh minh họa</b> (${missList.slice(0,5).map(x=>`<code>${esc(x.id)}</code>`).join(', ')}${missList.length>5?'...':''}).</div>` : ''}
      ${issueList.length ? `<div style="margin-top:3px;">⚠️ Phát hiện <b>${issueList.length} câu hỏi</b> có lỗi font chữ, ký hiệu vectơ hoặc công thức LaTeX cần chuẩn hóa.</div>` : ''}
    </div>
    <div class="btn-row">
      ${missList.length ? `<button class="btn btn-amber btn-sm" onclick="filterCmsMissingImages()">🖼️ Lọc ${missList.length} câu thiếu hình</button>` : ''}
      ${issueList.length ? `<button class="btn btn-primary btn-sm" onclick="openCmsMathAuditModal()">🧹 Quét &amp; Sửa ngay (${issueList.length})</button>` : ''}
    </div>
  `;
}

function filterCmsMissingImages() {
  switchCmsRepo('questions');
  const fs = document.getElementById('cmsFState');
  if (fs) fs.value = 'MISSING_IMG';
  cmsPage = 1;
  renderCmsList();
}

/* --- MODAL 9: CMS MATH & FONT AUDIT --- */
let _cmsMathAuditPlan = [];
function openCmsMathAuditModal() {
  const repos = ['questions', 'flashcards'];
  _cmsMathAuditPlan = [];
  const oddList = [];

  repos.forEach(repo => {
    const all = getCmsAllItemsWithStatus(repo).filter(x => x._status !== 'trash');
    all.forEach(item => {
      const cleaned = normalizeCmsRecord(repo, item);
      const diffs = [];
      const checkKeys = repo === 'questions' ? ['text','explain','solution'] : ['q','a','hint','explain'];
      checkKeys.forEach(k => {
        if ((item[k] || '') !== (cleaned[k] || '')) {
          diffs.push({ field: k, before: item[k] || '', after: cleaned[k] || '' });
        }
        if (hasUnbalancedDollar(cleaned[k])) oddList.push({ repo, id: item.id, field: k, val: cleaned[k] });
      });
      if (repo === 'questions') {
        ['options','statements','hints'].forEach(arrK => {
          if (Array.isArray(item[arrK])) {
            item[arrK].forEach((v, idx) => {
              const nv = cleaned[arrK][idx];
              if (v !== nv) diffs.push({ field: `${arrK}[${idx}]`, before: v, after: nv });
              if (hasUnbalancedDollar(nv)) oddList.push({ repo, id: item.id, field: `${arrK}[${idx}]`, val: nv });
            });
          }
        });
      }
      if (diffs.length) {
        const cleanPayload = { ...cleaned };
        delete cleanPayload._status; delete cleanPayload._isDefault;
        _cmsMathAuditPlan.push({ repo, id: item.id, payload: cleanPayload, diffs });
      }
    });
  });

  const body = document.getElementById('cmsMathAuditBody');
  const sum = document.getElementById('cmsMathAuditSummary');
  const btn = document.getElementById('cmsMathAuditCommitBtn');

  if (!_cmsMathAuditPlan.length && !oddList.length) {
    body.innerHTML = `<div style="padding:22px; text-align:center; background:var(--emerald-soft); border:1.5px solid var(--emerald); border-radius:12px;">
      <div style="font-size:36px;">✅</div>
      <b style="color:#065F46; font-size:15px;">Toàn bộ Kho Học liệu (cả bản gốc &amp; Firebase) đều sạch 100%!</b>
      <div style="font-size:12.8px; color:var(--muted); margin-top:4px;">Không phát hiện lỗi ký tự vectơ tổ hợp, gạch chéo kép, thẻ HTML thô, ký tự rác Word/MathType hay dấu $ lẻ.</div>
    </div>`;
    sum.textContent = '0 lỗi cần sửa.';
    btn.disabled = true;
  } else {
    let htmlOut = '';
    if (oddList.length) {
      htmlOut += `<div style="padding:10px 12px; border-radius:10px; background:var(--danger-soft); border:1.5px solid var(--danger); margin-bottom:12px; font-size:12.5px;">
        <b style="color:var(--danger);">🚨 Phát hiện ${oddList.length} trường bị LẺ DẤU $ MathJax (cần cô bấm ✏️ sửa tay):</b>
        <ul style="margin:6px 0 0 18px;">${oddList.slice(0,15).map(o => `<li><code>${esc(o.id)}</code> (${esc(o.field)}): ${esc(String(o.val).slice(0,85))}... <button class="btn btn-outline btn-sm" style="padding:1px 7px; font-size:11px;" onclick="closeModal('cmsMathAuditModal'); openCmsEditModal('${o.repo}','${esc(o.id)}')">✏️ Sửa ngay</button></li>`).join('')}</ul>
      </div>`;
    }
    if (_cmsMathAuditPlan.length) {
      htmlOut += `<div style="font-size:12.8px; margin-bottom:8px; color:var(--primary); font-weight:700;">✨ Tìm thấy ${_cmsMathAuditPlan.length} mục có thể chuẩn hóa tự động (bảng đối chiếu Trước → Sau):</div>
      <div style="max-height:46vh; overflow-y:auto; border:1px solid var(--border); border-radius:10px;">
        <table class="data-tbl">
          <thead><tr><th>Mã ID</th><th>Trường</th><th>Trước khi sửa (Lỗi)</th><th>Sau khi chuẩn hóa (MathJax)</th></tr></thead>
          <tbody>${_cmsMathAuditPlan.slice(0, 60).map(p => p.diffs.slice(0, 2).map(d => `<tr>
            <td><code>${esc(p.id)}</code></td>
            <td><span class="tag t-mcq">${esc(d.field)}</span></td>
            <td style="font-size:11.8px; color:var(--danger); max-width:260px; word-break:break-word;">${esc(d.before.slice(0,130))}</td>
            <td style="font-size:12.2px; color:#065F46; max-width:280px; word-break:break-word;">${esc(d.after.slice(0,150))}</td>
          </tr>`).join('')).join('')}</tbody>
        </table>
      </div>`;
    }
    body.innerHTML = htmlOut;
    sum.textContent = `Sẵn sàng chuẩn hóa tự động ${_cmsMathAuditPlan.length} mục • ${oddList.length} cảnh báo dấu $ lẻ.`;
    btn.disabled = _cmsMathAuditPlan.length === 0;
  }
  document.getElementById('cmsMathAuditModal').classList.add('open');
  typeset(body);
}

async function commitCmsMathAuditFixes() {
  if (!_cmsMathAuditPlan.length) return;
  const byRepo = { questions: {}, flashcards: {} };
  _cmsMathAuditPlan.forEach(p => {
    const rec = { ...p.payload, updatedAt: new Date().toISOString() };
    if (!CMS_DATA[p.repo]) CMS_DATA[p.repo] = {};
    CMS_DATA[p.repo][p.id] = rec;
    byRepo[p.repo][p.id] = rec;
  });
  closeModal('cmsMathAuditModal');
  let ok = true;
  if (Object.keys(byRepo.questions).length) ok = (await persistCmsNode('questions', byRepo.questions, 'PATCH')) && ok;
  if (Object.keys(byRepo.flashcards).length) ok = (await persistCmsNode('flashcards', byRepo.flashcards, 'PATCH')) && ok;
  if (ok) toast(`🧹 Đã chuẩn hóa công thức & đồng bộ thành công ${_cmsMathAuditPlan.length} mục lên Firebase!`);
  _cmsMathAuditPlan = [];
}

/* --- MODAL 10: QUICK PASTE SCREENSHOT IMAGE FOR QUESTION --- */
let _qpActiveQId = null;
let _qpPendingImgKey = '';

function openQuickImgPasteModal(qid) {
  const q = getCmsAllItemsWithStatus('questions').find(x => x.id === qid);
  if (!q) return;
  _qpActiveQId = qid;
  _qpPendingImgKey = q.imgKey || '';
  document.getElementById('qpImgTitle').textContent = `📋 Dán nhanh Hình ảnh (Ctrl+V) – [${qid}]`;
  const qt = document.getElementById('qpImgQText');
  qt.innerHTML = `<b>Nội dung câu hỏi:</b> ${esc(q.text || '')}`;
  renderQuickPastePreview();
  document.getElementById('quickImgPasteModal').classList.add('open');
  setTimeout(() => document.getElementById('qpPasteZone')?.focus(), 100);
  typeset(qt);
}

function renderQuickPastePreview() {
  const wrap = document.getElementById('qpImgPreviewWrap');
  const src = imgSrc(_qpPendingImgKey);
  wrap.innerHTML = src
    ? `<div style="font-size:12px; color:var(--emerald); font-weight:800; margin-bottom:6px;">✅ Ảnh đang gắn: <code>${esc(_qpPendingImgKey)}</code></div><img src="${src}" style="max-width:100%; max-height:240px; border-radius:10px; border:1.5px solid var(--border); background:#fff; padding:4px;">`
    : `<div style="font-size:12.5px; color:var(--muted);">Chưa có ảnh minh họa cho câu này.</div>`;
}

function handleQuickPasteFileInput(ev) {
  const file = ev.target.files?.[0];
  if (!file) return;
  processAndAttachCmsImgFile(file, null, key => { _qpPendingImgKey = key; renderQuickPastePreview(); });
}

async function readClipboardImageForQuickPaste() {
  try {
    if (!navigator.clipboard || !navigator.clipboard.read) {
      toast('💡 Hãy nhấn Ctrl+V trực tiếp trên bàn phím để dán ảnh vừa chụp!');
      return;
    }
    const items = await navigator.clipboard.read();
    for (const ci of items) {
      const imgType = ci.types.find(t => t.startsWith('image/'));
      if (imgType) {
        const blob = await ci.getType(imgType);
        processAndAttachCmsImgFile(blob, null, key => { _qpPendingImgKey = key; renderQuickPastePreview(); });
        return;
      }
    }
    toast('⚠️ Clipboard chưa có ảnh! Cô hãy bấm Win+Shift+S chụp màn hình trước nhé.');
  } catch {
    toast('💡 Hãy nhấn Ctrl+V trực tiếp trên bàn phím để dán ảnh vào khung này!');
  }
}

function clearQuickPasteImg() {
  _qpPendingImgKey = '';
  renderQuickPastePreview();
}

async function saveQuickPasteImg() {
  if (!_qpActiveQId) return;
  const q = getCmsAllItemsWithStatus('questions').find(x => x.id === _qpActiveQId);
  if (!q) return;
  const rec = { ...q, imgKey: _qpPendingImgKey, updatedAt: new Date().toISOString() };
  delete rec._status; delete rec._isDefault;
  if (!CMS_DATA.questions) CMS_DATA.questions = {};
  CMS_DATA.questions[_qpActiveQId] = rec;
  closeModal('quickImgPasteModal');
  const ok = await persistCmsNode(`questions/${encodeURIComponent(_qpActiveQId)}`, rec, 'PUT');
  if (ok) toast(`🖼️ Đã lưu hình ảnh cho câu "${_qpActiveQId}" lên Firebase!`);
}

// Global Ctrl+V listener when Quick Paste Modal or CMS Edit Modal is open
document.addEventListener('paste', function(ev) {
  const qpOpen = document.getElementById('quickImgPasteModal')?.classList.contains('open');
  const ceOpen = document.getElementById('cmsEditModal')?.classList.contains('open');
  if (!qpOpen && !ceOpen) return;
  const items = ev.clipboardData?.items;
  if (!items) return;
  for (const it of items) {
    if (it.type && it.type.startsWith('image/')) {
      ev.preventDefault();
      if (qpOpen) {
        processAndAttachCmsImgFile(it.getAsFile(), null, key => { _qpPendingImgKey = key; renderQuickPastePreview(); });
      } else if (ceOpen && document.getElementById('ceImgKey')) {
        processAndAttachCmsImgFile(it.getAsFile(), 'ceImgKey');
      }
      return;
    }
  }
});

/* ==================== 7D. HEATMAP & ASSIGNMENT HUB ==================== */
function renderTeacherHeatmap() {
  const clsF = document.getElementById('tClassFilter')?.value || 'ALL';
  const subs = teacherCache.submissions.filter(s => clsF === 'ALL' || (s.studentClass||'').toUpperCase() === clsF);
  const qMiss = {};
  subs.forEach(s => (s.wrongIds||[]).forEach(id => qMiss[id] = (qMiss[id]||0) + 1));

  const stus = teacherCache.students.filter(s => clsF === 'ALL' || (s.cls||'').toUpperCase() === clsF);
  document.getElementById('tLessonHeatmap').innerHTML = LESSONS.map(l => {
    const vals = stus.map(s => s.lessonMastery?.[l.id]).filter(v => typeof v === 'number');
    const avg = vals.length ? Math.round(vals.reduce((a,b)=>a+b,0)/vals.length) : 0;
    const col = avg < 50 ? '#DC2626' : (avg < 75 ? '#D97706' : '#059669');
    return `<div style="margin-bottom:10px;">
      <div style="display:flex; justify-content:space-between; font-size:12.5px; font-weight:700;">
        <span>${esc(l.name)}</span><span style="color:${col};">${avg}% thành thạo</span>
      </div>
      <div class="heat-bar"><div class="heat-fill" style="width:${avg}%; background:${col};"></div></div>
    </div>`;
  }).join('');

  const topHard = Object.entries(qMiss).sort((a,b) => b[1]-a[1]).slice(0, 10);
  const hardBox = document.getElementById('tHardestQuestions');
  const allQRef = getCmsAllItemsWithStatus('questions');
  if (!topHard.length) {
    hardBox.innerHTML = `<div style="color:var(--muted); font-size:13px;">Chưa có dữ liệu câu sai (khi học sinh nộp đề thi thử, hệ thống sẽ tự động xếp hạng Top 10 câu khó nhất tại đây).</div>`;
  } else {
    hardBox.innerHTML = topHard.map(([qid, cnt], idx) => {
      const q = allQRef.find(x => x.id === qid);
      if (!q) return '';
      const pct = subs.length ? Math.round(cnt * 100 / subs.length) : 0;
      return `<div style="padding:8px 10px; border:1px solid var(--border); border-radius:9px; margin-bottom:8px; background:var(--danger-soft);">
        <div style="display:flex; justify-content:space-between; gap:8px; font-size:12.5px;">
          <b>#${idx+1} [${esc(q.id)} • ${esc(q.lessonId)} • ${esc(q.errCode||'L1')}]</b>
          <span class="tag t-VD">Sai ${cnt} lượt (${pct}%)</span>
        </div>
        <div style="font-size:12.8px; margin-top:4px;">${esc((q.text||'').slice(0,140))}${(q.text||'').length>140?'...':''}</div>
      </div>`;
    }).join('');
    typeset(hardBox);
  }
  populateCttExamFilter();
  renderCttItemAnalysis();
}

let _lastCttRows = [];
function populateCttExamFilter() {
  const sel = document.getElementById('tCttExamFilter');
  if (!sel) return;
  const prev = sel.value || 'ALL';
  const assigns = Object.values(teacherCache.assignments || {}).sort((a,b) => new Date(b.createdAt||0) - new Date(a.createdAt||0));
  let h = `<option value="ALL">📊 Tất cả bài nộp (theo lớp đang chọn)</option>`;
  if (assigns.length) {
    h += `<optgroup label="📤 Đề giao / Ma trận (${assigns.length})">`;
    assigns.forEach(a => {
      h += `<option value="ASSIGN:${esc(a.id)}">${a.mode==='MATRIX_BLUEPRINT'?'📐':'📝'} ${esc(a.title)}</option>`;
    });
    h += `</optgroup>`;
  }
  const tMap = {};
  (teacherCache.submissions || []).forEach(sb => {
    const clean = stripExamCodeSuffix(sb.examTitle || '');
    const k = normExamTitleKey(clean);
    if (k && !tMap[k]) tMap[k] = clean;
  });
  const tEntries = Object.entries(tMap);
  if (tEntries.length) {
    h += `<optgroup label="📄 Theo tên Đề thi (${tEntries.length})">`;
    tEntries.forEach(([k, label]) => { h += `<option value="TITLE:${esc(k)}">${esc(label)}</option>`; });
    h += `</optgroup>`;
  }
  sel.innerHTML = h;
  sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'ALL';
}

function inferExamQuestionIdsForSub(sb, allQRef) {
  if (Array.isArray(sb.examQIds) && sb.examQIds.length) return sb.examQIds;
  const rawT = String(sb.examTitle || '');
  const mOff = rawT.match(/(?:SỐ\s*0?([1-5])\b|MÃ\s*10([1-5])\b)/i);
  if (mOff) {
    const num = mOff[1] || mOff[2];
    const srcName = `Đề CK1 #0${num}`;
    const matched = allQRef.filter(q => q.source === srcName && q.type !== 'essay').map(q => q.id);
    if (matched.length) return matched;
  }
  return null;
}

function computeCttItemRows() {
  const clsF = document.getElementById('tClassFilter')?.value || 'ALL';
  const examF = document.getElementById('tCttExamFilter')?.value || 'ALL';
  const subs = (teacherCache.submissions || []).filter(s => {
    if (clsF !== 'ALL' && (s.studentClass || '').toUpperCase() !== clsF) return false;
    if (examF !== 'ALL' && !matchSubmissionToTarget(s, examF)) return false;
    return true;
  });
  if (!subs.length) return { subsCount: 0, rows: [] };

  const allQRef = getCmsAllItemsWithStatus('questions');
  const qById = {};
  allQRef.forEach(q => { qById[q.id] = q; });

  const prepared = subs.map(sb => ({
    sb,
    score: Number(sb.score || 0),
    wrongSet: new Set(sb.wrongIds || []),
    qIds: inferExamQuestionIdsForSub(sb, allQRef),
    choices: sb.itemChoices || null
  }));

  const candQIds = new Set();
  prepared.forEach(p => {
    if (p.qIds) p.qIds.forEach(id => candQIds.add(id));
    p.wrongSet.forEach(id => candQIds.add(id));
    if (p.choices) Object.keys(p.choices).forEach(id => candQIds.add(id));
  });

  const rows = [];
  candQIds.forEach(qid => {
    const q = qById[qid];
    if (!q || q.type === 'essay') return;
    let elig = prepared.filter(p => (p.qIds && p.qIds.includes(qid)) || p.wrongSet.has(qid) || (p.choices && Object.prototype.hasOwnProperty.call(p.choices, qid)));
    if (examF !== 'ALL' && prepared.some(p => !p.qIds)) {
      elig = prepared;
    }
    const n = elig.length;
    if (!n) return;

    let correctCnt = 0;
    const dist = { 0: 0, 1: 0, 2: 0, 3: 0, blank: 0, totalChoices: 0 };
    elig.forEach(p => {
      if (!p.wrongSet.has(qid)) correctCnt++;
      if (q.type === 'mcq' && p.choices && Object.prototype.hasOwnProperty.call(p.choices, qid)) {
        const ch = p.choices[qid];
        dist.totalChoices++;
        if (ch >= 0 && ch <= 3) dist[ch]++;
        else dist.blank++;
      }
    });
    const P = correctCnt / n;

    let D = null;
    if (n >= 4) {
      const sorted = elig.slice().sort((a, b) => b.score - a.score);
      const kGrp = Math.max(1, Math.round(n * 0.27));
      const topGrp = sorted.slice(0, kGrp);
      const botGrp = sorted.slice(-kGrp);
      const pTop = topGrp.filter(p => !p.wrongSet.has(qid)).length / topGrp.length;
      const pBot = botGrp.filter(p => !p.wrongSet.has(qid)).length / botGrp.length;
      D = +(pTop - pBot).toFixed(2);
    }

    const rev = AnswerVault.getKeyForTeacher(qid);
    const correctOpt = (q.type === 'mcq' && rev && typeof rev.correct === 'number') ? rev.correct : -1;

    let verdict = 'GOOD';
    if ((D !== null && D < 0.15) || P < 0.25) verdict = 'FLAG';
    else if (P < 0.30) verdict = 'HARD';
    else if (P > 0.85) verdict = 'EASY';
    else if (D === null || D >= 0.25) verdict = 'GOOD';
    else verdict = 'MID';

    rows.push({
      qid, q, n, correctCnt,
      P: +P.toFixed(2),
      D,
      dist,
      correctOpt,
      verdict
    });
  });

  return { subsCount: subs.length, rows };
}

function renderCttItemAnalysis() {
  const { subsCount, rows } = computeCttItemRows();
  const qualF = document.getElementById('tCttQualFilter')?.value || 'ALL';
  const sortBy = document.getElementById('tCttSortBy')?.value || 'd_asc';
  const kpiBox = document.getElementById('tCttKpis');
  const tbody = document.getElementById('tCttTableBody');
  if (!kpiBox || !tbody) return;

  const flagCnt = rows.filter(r => r.verdict === 'FLAG').length;
  const hardCnt = rows.filter(r => r.P < 0.30).length;
  const goodCnt = rows.filter(r => r.P >= 0.30 && r.P <= 0.80 && (r.D === null || r.D >= 0.25)).length;
  const avgP = rows.length ? Math.round((rows.reduce((s, r) => s + r.P, 0) / rows.length) * 100) : 0;

  kpiBox.innerHTML = `
    <div class="kpi"><div class="k-lbl">Số câu phân tích</div><div class="k-val">${rows.length}</div><div class="k-sub">Từ ${subsCount} lượt nộp bài</div></div>
    <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">🌟 Câu chuẩn tốt</div><div class="k-val" style="color:var(--emerald)">${goodCnt}</div><div class="k-sub">Độ khó TB toàn bộ: ${avgP}%</div></div>
    <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">🔴 Câu khó (P &lt; 30%)</div><div class="k-val" style="color:var(--amber)">${hardCnt}</div><div class="k-sub">Nên ưu tiên chữa trên lớp</div></div>
    <div class="kpi" style="border-top-color:var(--danger)"><div class="k-lbl">🚨 Cần rà soát (D&lt;0,15)</div><div class="k-val" style="color:var(--danger)">${flagCnt}</div><div class="k-sub">Phân biệt thấp / Bẫy nhiễu</div></div>
  `;

  let shown = rows.filter(r => {
    if (qualF === 'FLAG') return r.verdict === 'FLAG';
    if (qualF === 'HARD') return r.P < 0.30;
    if (qualF === 'EASY') return r.P > 0.85;
    if (qualF === 'GOOD') return r.P >= 0.30 && r.P <= 0.80 && (r.D === null || r.D >= 0.25);
    return true;
  });

  shown.sort((a, b) => {
    if (sortBy === 'd_asc') return ((a.D ?? 9) - (b.D ?? 9)) || (a.P - b.P);
    if (sortBy === 'p_asc') return a.P - b.P;
    if (sortBy === 'p_desc') return b.P - a.P;
    return b.n - a.n;
  });
  _lastCttRows = shown;

  if (!shown.length) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:22px; color:var(--muted);">Chưa có dữ liệu câu hỏi khớp bộ lọc (chỉ số độ phân biệt D cần ít nhất 4 bài nộp).</td></tr>`;
    return;
  }

  tbody.innerHTML = shown.slice(0, 60).map(r => {
    const pPct = Math.round(r.P * 100);
    const pCls = r.P < 0.30 ? 'ctt-bad' : (r.P > 0.85 ? 'ctt-good' : 'ctt-great');
    const pLbl = r.P < 0.30 ? 'Khó' : (r.P > 0.85 ? 'Dễ' : 'Vừa');
    let dHtml = `<span class="ctt-pill ctt-mid">Cần ≥4 bài</span>`;
    if (r.D !== null) {
      const dCls = r.D >= 0.40 ? 'ctt-great' : (r.D >= 0.25 ? 'ctt-good' : (r.D >= 0.15 ? 'ctt-mid' : 'ctt-bad'));
      const dLbl = r.D >= 0.40 ? 'Rất tốt' : (r.D >= 0.25 ? 'Tốt' : (r.D >= 0.15 ? 'TB' : 'Kém'));
      dHtml = `<span class="ctt-pill ${dCls}">D = ${r.D.toFixed(2)} (${dLbl})</span>`;
    }
    let distHtml = `<span style="font-size:11px; color:var(--muted);">${r.q.type === 'mcq' ? 'Chưa có log chọn A–D (tự ghi từ bản v7.4)' : (r.q.type === 'tf' ? 'Dạng Đúng/Sai 4 ý' : 'Dạng Trả lời ngắn')}</span>`;
    if (r.q.type === 'mcq' && r.dist.totalChoices > 0) {
      distHtml = `<div class="ctt-dist-wrap">` + [0,1,2,3].map(oi => {
        const pct = Math.round(r.dist[oi] * 100 / r.dist.totalChoices);
        const isKey = oi === r.correctOpt;
        const isTrap = !isKey && pct >= 25;
        return `<span class="ctt-dist-chip ${isKey ? 'is-key' : (isTrap ? 'is-trap' : '')}" title="${isKey ? 'Đáp án đúng' : (isTrap ? 'Phương án nhiễu hút nhiều HS!' : '')}">${'ABCD'[oi]}:${pct}%${isKey ? '✓' : (isTrap ? '⚠️' : '')}</span>`;
      }).join('') + `</div>`;
    }
    const vBadge = r.verdict === 'FLAG'
      ? `<span class="ctt-pill ctt-bad">🚨 Rà soát lại</span>`
      : (r.verdict === 'HARD'
        ? `<span class="ctt-pill ctt-mid">🔴 Chữa trên lớp</span>`
        : (r.verdict === 'EASY'
          ? `<span class="ctt-pill ctt-good">🔵 Quá dễ</span>`
          : `<span class="ctt-pill ctt-great">✅ Đạt chuẩn</span>`));

    return `<tr>
      <td><b>${esc(r.qid)}</b><div style="font-size:11px; color:var(--muted);">${esc(r.q.lessonId)} • ${esc(r.q.type.toUpperCase())} • ${esc(r.q.level||'TH')}</div></td>
      <td style="max-width:260px; font-size:12.4px;">${esc((r.q.text||'').slice(0, 105))}${(r.q.text||'').length > 105 ? '...' : ''}</td>
      <td><b>${r.n}</b><div style="font-size:10.8px; color:var(--muted);">Đúng: ${r.correctCnt}</div></td>
      <td><span class="ctt-pill ${pCls}">P = ${pPct}% (${pLbl})</span></td>
      <td>${dHtml}</td>
      <td>${distHtml}</td>
      <td>${vBadge}</td>
    </tr>`;
  }).join('');
  typeset(tbody);
}

function exportCttItemAnalysisCSV() {
  if (!_lastCttRows.length) { toast('⚠️ Chưa có dữ liệu phân tích CTT để xuất!'); return; }
  const lines = [['Ma cau','Chuyen de','Dang','Muc do','So luot','So dung','Do kho P (%)','Do phan biet D','Chon A (%)','Chon B (%)','Chon C (%)','Chon D (%)','Danh gia'].join(',')];
  _lastCttRows.forEach(r => {
    const tc = r.dist.totalChoices || 0;
    const pA = tc ? Math.round(r.dist[0]*100/tc) : '';
    const pB = tc ? Math.round(r.dist[1]*100/tc) : '';
    const pC = tc ? Math.round(r.dist[2]*100/tc) : '';
    const pD = tc ? Math.round(r.dist[3]*100/tc) : '';
    lines.push([
      `"${r.qid}"`, `"${r.q.lessonId}"`, `"${r.q.type}"`, `"${r.q.level||''}"`,
      r.n, r.correctCnt, Math.round(r.P*100), r.D !== null ? r.D.toFixed(2) : '',
      pA, pB, pC, pD, `"${r.verdict}"`
    ].join(','));
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `Phan_Tich_CTT_Cau_Hoi_VL10_${todayStr()}.csv`;
  a.click();
  toast(`📥 Đã xuất bảng phân tích Tâm trắc học CTT (${_lastCttRows.length} câu)!`);
}

function buildAssignLessonChecks() {
  const box = document.getElementById('asLessonChecks');
  if (!box || box.dataset.built) return;
  box.dataset.built = '1';
  box.innerHTML = LESSONS.map(l => `
    <label style="font-size:12px; font-weight:700; display:inline-flex; gap:4px; align-items:center;">
      <input type="checkbox" class="as-lchk" value="${esc(l.id)}" ${['L2','L3'].includes(l.id)?'checked':''}> ${esc(l.id)}
    </label>
  `).join('');
}
async function createFirebaseAssignment() {
  const title = document.getElementById('asTitle').value.trim();
  const cls = document.getElementById('asClass').value.trim() || 'Khối 10';
  const due = document.getElementById('asDue').value || '';
  const mode = document.getElementById('asMode').value;
  const lessons = mode === 'CUSTOM' ? Array.from(document.querySelectorAll('.as-lchk:checked')).map(c => c.value) : [];
  if (!title) { toast('⚠️ Nhập tiêu đề nhiệm vụ trước khi giao!'); return; }
  if (mode === 'CUSTOM' && !lessons.length) { toast('⚠️ Chọn ít nhất 1 chuyên đề để ghép đề!'); return; }

  const id = 'AS_' + Date.now().toString(36).toUpperCase();
  const allowEssayResubmit = !!document.getElementById('asAllowEssayResubmit')?.checked;
  const payload = { id, title, cls, due, mode, lessons, allowEssayResubmit, createdAt: new Date().toISOString() };
  try {
    await fbRequest(`assignments/${id}`, 'PUT', payload, true);
    teacherCache.assignments[id] = payload;
    renderTeacherAssignments();
    document.getElementById('asTitle').value = '';
    toast('📤 Đã tạo & lưu Nhiệm vụ Giao bài lên Firebase!');
  } catch (e) { toast('❌ Lỗi lưu đề giao: ' + e.message); }
}
function renderTeacherAssignments() {
  const box = document.getElementById('tAssignmentsList');
  const items = Object.values(teacherCache.assignments || {}).sort((a,b)=> new Date(b.createdAt||0)-new Date(a.createdAt||0));
  if (!items.length) { box.innerHTML = `<div style="color:var(--muted);">Chưa có đề giao nào. Hãy tạo nhiệm vụ ở cột bên trái!</div>`; return; }
  const baseUrl = window.location.href.split('?')[0];
  box.innerHTML = items.map(a => {
    const link = `${baseUrl}?assign=${encodeURIComponent(a.id)}`;
    const subCnt = countUniqueStudentsForTarget('ASSIGN:' + a.id);
    const safeCls = esc(a.cls || '').replace(/'/g, "\\'");
    return `<div style="padding:10px 12px; border:1px solid var(--border); border-radius:10px; margin-bottom:9px; background:var(--surface-alt);">
      <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <b style="color:var(--primary);">${esc(a.title)}</b>
        <span class="tag ${a.mode==='MATRIX_BLUEPRINT'?'t-comp':'t-mcq'}">${esc(a.cls)} • ${a.mode==='MATRIX_BLUEPRINT'?'📐 MA TRẬN (Mỗi HS 1 mã đề)':esc(a.mode)}${a.lessons?.length?' ('+a.lessons.join('+')+')':''}</span>
      </div>
      <div style="font-size:11.5px; color:var(--muted); margin:4px 0;">Hạn: ${a.due||'Không giới hạn'} &bull; Mã: <code>${esc(a.id)}</code> &bull; <b style="color:var(--emerald);">✅ ${subCnt} HS đã nộp</b></div>
      <div class="btn-row" style="margin-bottom:6px;">
        <label class="resub-toggle-pill ${a.allowEssayResubmit ? 'is-on' : ''}" title="Tick để cho phép học sinh đã nộp bài đề này được chụp/tải lại bài Tự luận (giữ nguyên điểm Trắc nghiệm P1–P3)">
          <input type="checkbox" ${a.allowEssayResubmit ? 'checked' : ''} onchange="toggleAssignmentEssayResubmit('${escJsAttr(a.id)}', this.checked)">
          ${a.allowEssayResubmit ? '🔓 Đang cho phép HS nộp lại Tự luận' : '📷 Cho phép HS nộp lại Tự luận'}
        </label>
      </div>
      <div class="btn-row">
        <button class="btn btn-emerald btn-sm" onclick="openAssignmentAttendance('${escJsAttr(a.id)}','${escJsAttr(a.cls || '')}')">📋 Điểm danh nộp bài</button>
        <button class="btn btn-indigo btn-sm" onclick="printAssignmentFeedbackPDF('${escJsAttr(a.id)}','${escJsAttr(a.cls || '')}')">🖨️ In PDF kèm nhận xét</button>
        <button class="btn btn-primary btn-sm" onclick="copyText('${escJsAttr(link)}')">🔗 Copy Link Zalo</button>
        <button class="btn btn-danger btn-sm" onclick="deleteAssignment('${escJsAttr(a.id)}')">🗑️ Xóa</button>
      </div>
    </div>`;
  }).join('');
}
function copyText(txt) {
  navigator.clipboard?.writeText(txt).then(() => toast('📋 Đã sao chép Link gửi nhóm Zalo lớp!')).catch(() => prompt('Copy link giao bài:', txt));
}
async function deleteAssignment(id) {
  if (!(await uiConfirm('Xóa nhiệm vụ giao bài này?', { danger: true, okText: 'Xóa nhiệm vụ' }))) return;
  try {
    await fbRequest(`assignments/${id}`, 'DELETE', null, true);
    delete teacherCache.assignments[id];
    renderTeacherAssignments();
    toast('🗑️ Đã xóa nhiệm vụ.');
  } catch (e) { toast('❌ Lỗi xóa: ' + e.message); }
}

const AI_PROVIDERS = {
  gemini: {
    name: 'Google Gemini',
    format: 'gemini',
    keyPlaceholder: 'AIzaSy... hoặc AQ.... (tại aistudio.google.com/apikey)',
    hint: '💡 Khuyên dùng: gemini-3.1-flash-lite (hoặc gemini-flash-lite-latest) làm Model chính + chuỗi dự phòng gemini-2.5-flash-lite, gemini-2.5-flash, gemini-3-flash-preview. Hệ thống tự nghỉ 4s khi chạm trần 429 RPM!',
    defaultModel: 'gemini-3.1-flash-lite',
    defaultVisionModel: 'gemini-3.1-flash-lite',
    defaultFallbacks: 'gemini-flash-lite-latest, gemini-2.5-flash-lite, gemini-2.5-flash, gemini-3-flash-preview',
    models: [
      { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite (Khuyên dùng – Nhanh & Free ổn định)' },
      { id: 'gemini-flash-lite-latest', label: 'gemini-flash-lite-latest (Alias Lite mới nhất)' },
      { id: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite (Siêu nhanh – Tiết kiệm quota)' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (Cân bằng – Vision & PDF ổn định)' },
      { id: 'gemini-flash-latest', label: 'gemini-flash-latest (Alias Flash mới nhất)' },
      { id: 'gemini-3-flash-preview', label: 'gemini-3-flash-preview (Thế hệ 3 Preview)' },
      { id: 'gemini-3.1-flash-lite-preview', label: 'gemini-3.1-flash-lite-preview (Thế hệ 3.1 Lite Preview)' },
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro (Suy luận Vật lí chuyên sâu – Paid/Hạn mức thấp)' },
      { id: 'gemini-3.1-pro-preview', label: 'gemini-3.1-pro-preview (Pro 3.1 Preview – Paid/Chuyên sâu)' },
      { id: 'gemini-pro-latest', label: 'gemini-pro-latest (Alias Pro mới nhất)' }
    ],
    visionModels: [
      { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite (Chấm nhanh HS nộp bài)' },
      { id: 'gemini-flash-lite-latest', label: 'gemini-flash-lite-latest (Alias Lite mới nhất)' },
      { id: 'gemini-2.5-flash-lite', label: 'gemini-2.5-flash-lite (Siêu nhanh – Tiết kiệm quota)' },
      { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (Đọc ảnh viết tay & FBD chuẩn)' },
      { id: 'gemini-flash-latest', label: 'gemini-flash-latest (Alias Flash mới nhất)' },
      { id: 'gemini-3-flash-preview', label: 'gemini-3-flash-preview (Thế hệ 3 Preview)' },
      { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro (Chuyên sâu cho bài khó)' },
      { id: 'gemini-3.1-pro-preview', label: 'gemini-3.1-pro-preview (Pro 3.1 Preview)' }
    ]
  },
  groq: {
    name: 'Groq Cloud',
    format: 'openai',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
    modelsUrl: 'https://api.groq.com/openai/v1/models',
    keyPlaceholder: 'gsk_... (Miễn phí tại console.groq.com/keys)',
    hint: '⚡ Groq có gói MIỄN PHÍ rất nhanh (không cần thẻ tín dụng). Chọn Llama 4 Scout/Maverick nếu cần đọc ảnh tự luận!',
    defaultModel: 'llama-3.3-70b-versatile',
    defaultVisionModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    defaultFallbacks: 'meta-llama/llama-4-scout-17b-16e-instruct, qwen/qwen3-32b',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'llama-3.3-70b-versatile (Miễn phí – Phân tích tiếng Việt rất tốt)' },
      { id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'llama-4-scout-17b (Miễn phí – Hỗ trợ cả Vision đọc ảnh!)' },
      { id: 'meta-llama/llama-4-maverick-17b-128e-instruct', label: 'llama-4-maverick-17b (Vision + Suy luận mạnh)' },
      { id: 'qwen/qwen3-32b', label: 'qwen/qwen3-32b (Mạnh giải Toán – Vật lí)' }
    ],
    visionModels: [
      { id: 'meta-llama/llama-4-scout-17b-16e-instruct', label: 'llama-4-scout-17b (Miễn phí – Đọc ảnh viết tay nhanh)' },
      { id: 'meta-llama/llama-4-maverick-17b-128e-instruct', label: 'llama-4-maverick-17b (Vision chính xác cao)' }
    ]
  },
  openrouter: {
    name: 'OpenRouter',
    format: 'openai',
    endpoint: 'https://openrouter.ai/api/v1/chat/completions',
    modelsUrl: 'https://openrouter.ai/api/v1/models',
    keyPlaceholder: 'sk-or-v1-... (Tạo tại openrouter.ai/keys)',
    hint: '🌐 1 Key OpenRouter gọi được cả Gemini, GPT, Claude, Llama, Qwen, DeepSeek. Các model có đuôi :free hoặc openrouter/free đều miễn phí!',
    defaultModel: 'openrouter/free',
    defaultVisionModel: 'qwen/qwen2.5-vl-72b-instruct:free',
    defaultFallbacks: 'google/gemini-2.5-flash, meta-llama/llama-4-maverick:free, deepseek/deepseek-chat-v3-0324:free',
    models: [
      { id: 'openrouter/free', label: 'openrouter/free (Tự động chọn model MIỄN PHÍ đang sẵn sàng)' },
      { id: 'google/gemini-2.5-flash', label: 'google/gemini-2.5-flash (Nhanh & Vision qua OpenRouter)' },
      { id: 'meta-llama/llama-4-maverick:free', label: 'meta-llama/llama-4-maverick:free (Miễn phí + Vision)' },
      { id: 'qwen/qwen2.5-vl-72b-instruct:free', label: 'qwen2.5-vl-72b-instruct:free (Miễn phí + Vision)' },
      { id: 'deepseek/deepseek-chat-v3-0324:free', label: 'deepseek-chat-v3:free (Miễn phí – Giỏi Vật lí)' },
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini (Ổn định + Vision)' },
      { id: 'anthropic/claude-3.5-sonnet', label: 'anthropic/claude-3.5-sonnet (Sư phạm xuất sắc)' }
    ],
    visionModels: [
      { id: 'qwen/qwen2.5-vl-72b-instruct:free', label: 'qwen2.5-vl-72b-instruct:free (Miễn phí đọc ảnh tốt)' },
      { id: 'meta-llama/llama-4-maverick:free', label: 'meta-llama/llama-4-maverick:free (Miễn phí Vision)' },
      { id: 'google/gemini-2.5-flash', label: 'google/gemini-2.5-flash (Chấm ảnh siêu chuẩn)' },
      { id: 'openai/gpt-4o-mini', label: 'openai/gpt-4o-mini (Vision ổn định)' }
    ]
  },
  openai: {
    name: 'OpenAI',
    format: 'openai',
    endpoint: 'https://api.openai.com/v1/chat/completions',
    modelsUrl: 'https://api.openai.com/v1/models',
    keyPlaceholder: 'sk-proj-... (tại platform.openai.com/api-keys)',
    hint: '🤖 Hỗ trợ đầy đủ cả phân tích văn bản lẫn chấm ảnh Tự luận (Vision) với GPT-4o / GPT-4.1.',
    defaultModel: 'gpt-4o-mini',
    defaultVisionModel: 'gpt-4o-mini',
    defaultFallbacks: 'gpt-4.1-mini, gpt-4o',
    models: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini (Nhanh, chi phí thấp, hỗ trợ Vision)' },
      { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini (Thế hệ mới, chính xác cao)' },
      { id: 'gpt-4o', label: 'gpt-4o (Đa phương thức mạnh)' },
      { id: 'gpt-4.1', label: 'gpt-4.1 (Suy luận chuyên sâu)' }
    ],
    visionModels: [
      { id: 'gpt-4o-mini', label: 'gpt-4o-mini (Nhanh, rẻ, đọc chữ viết tay tốt)' },
      { id: 'gpt-4.1-mini', label: 'gpt-4.1-mini (Vision nâng cao)' },
      { id: 'gpt-4o', label: 'gpt-4o (Đọc ảnh khó & sơ đồ FBD xuất sắc)' }
    ]
  },
  deepseek: {
    name: 'DeepSeek',
    format: 'openai',
    endpoint: 'https://api.deepseek.com/v1/chat/completions',
    modelsUrl: 'https://api.deepseek.com/v1/models',
    keyPlaceholder: 'sk-... (tại platform.deepseek.com)',
    hint: '🧠 DeepSeek rất mạnh về lập luận Toán – Vật lí và chi phí cực thấp (chỉ xử lí văn bản, không đọc ảnh).',
    defaultModel: 'deepseek-chat',
    defaultVisionModel: 'deepseek-chat',
    defaultFallbacks: 'deepseek-reasoner',
    models: [
      { id: 'deepseek-chat', label: 'deepseek-chat (Nhanh, chính xác Vật lí)' },
      { id: 'deepseek-reasoner', label: 'deepseek-reasoner (Suy luận sâu R1)' }
    ],
    visionModels: [
      { id: 'deepseek-chat', label: 'deepseek-chat (Chỉ chấm theo nháp gõ phím)' }
    ]
  },
  mistral: {
    name: 'Mistral AI',
    format: 'openai',
    endpoint: 'https://api.mistral.ai/v1/chat/completions',
    modelsUrl: 'https://api.mistral.ai/v1/models',
    keyPlaceholder: 'API Key tại console.mistral.ai',
    hint: '🌬️ Mistral có gói thử nghiệm miễn phí (La Plateforme) và hỗ trợ đọc ảnh bằng Pixtral.',
    defaultModel: 'mistral-small-latest',
    defaultVisionModel: 'pixtral-12b-2409',
    defaultFallbacks: 'pixtral-12b-2409, mistral-large-latest',
    models: [
      { id: 'mistral-small-latest', label: 'mistral-small-latest (Nhanh, hỗ trợ đa ngôn ngữ)' },
      { id: 'pixtral-12b-2409', label: 'pixtral-12b-2409 (Vision đọc ảnh viết tay)' },
      { id: 'mistral-large-latest', label: 'mistral-large-latest (Phân tích sâu)' }
    ],
    visionModels: [
      { id: 'pixtral-12b-2409', label: 'pixtral-12b-2409 (Vision đọc ảnh)' },
      { id: 'mistral-small-latest', label: 'mistral-small-latest' }
    ]
  },
  custom: {
    name: 'Custom OpenAI-Compatible',
    format: 'openai',
    endpoint: '',
    keyPlaceholder: 'API Key của dịch vụ tương thích OpenAI...',
    hint: '⚙️ Dùng cho Cerebras, Together AI, SiliconFlow, Ollama hoặc Proxy cá nhân chuẩn /v1/chat/completions.',
    defaultModel: '',
    defaultVisionModel: '',
    defaultFallbacks: '',
    models: [],
    visionModels: []
  }
};

function _providerKeyStorageName(provider) {
  return provider === 'gemini' ? 'vl10_gemini_key' : `vl10_ai_key_${provider}`;
}
function getTeacherAiProvider() {
  const val = document.getElementById('tAiProvider')?.value || localStorage.getItem('vl10_ai_provider') || 'gemini';
  return AI_PROVIDERS[val] ? val : 'gemini';
}
function getVisionAiProvider() {
  const val = document.getElementById('cfgEssayAiProvider')?.value || CLASSROOM_ESSAY_AI?.provider || 'gemini';
  return AI_PROVIDERS[val] ? val : 'gemini';
}
function sanitizeModelIdForProvider(provider, raw, fallback = '') {
  const clean = String(raw || '').trim().replace(/^models\//i, '');
  if (!clean) return fallback || AI_PROVIDERS[provider]?.defaultModel || 'gemini-2.5-flash';
  if (provider === 'gemini') {
    return /^gemini-[a-z0-9.\-]+$/i.test(clean) ? clean : (fallback || 'gemini-2.5-flash');
  }
  return /^[a-z0-9._:/\-]+$/i.test(clean) ? clean : (fallback || AI_PROVIDERS[provider]?.defaultModel || '');
}
function sanitizeGeminiModelId(raw, fallback = 'gemini-2.5-flash') {
  return sanitizeModelIdForProvider('gemini', raw, fallback);
}
function parseFallbackModelList(rawStr, provider) {
  return String(rawStr || '')
    .split(/[\n,;]+/)
    .map(s => s.trim())
    .filter(Boolean)
    .map(s => sanitizeModelIdForProvider(provider, s, ''))
    .filter(Boolean);
}
function populateProviderModelSelect(selectId, customInputId, provider, selectedModel = '', isVision = false) {
  const sel = document.getElementById(selectId);
  const cust = document.getElementById(customInputId);
  if (!sel) return;
  const spec = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
  const list = isVision ? spec.visionModels : spec.models;
  let htmlOpts = list.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
  htmlOpts += `<option value="CUSTOM">⚙️ Tự nhập Model ID khác...</option>`;
  sel.innerHTML = htmlOpts;

  const target = selectedModel || (isVision ? spec.defaultVisionModel : spec.defaultModel);
  if (target && list.some(m => m.id === target)) {
    sel.value = target;
    if (cust) cust.style.display = 'none';
  } else {
    sel.value = 'CUSTOM';
    if (cust) {
      cust.value = target || '';
      cust.style.display = 'block';
    }
  }
}
function loadStoredKeyForProvider(provider) {
  const kName = _providerKeyStorageName(provider);
  const ss = sessionStorage.getItem(kName) || '';
  const ls = localStorage.getItem(kName) || '';
  return { key: ss || ls, remembered: !!ls };
}
function saveGeminiKeyPref() {
  const provider = getTeacherAiProvider();
  const kName = _providerKeyStorageName(provider);
  const key = (document.getElementById('tGeminiKey')?.value || '').trim();
  const rem = !!document.getElementById('tGeminiRemember')?.checked;
  sessionStorage.setItem(kName, key);
  if (rem && key) localStorage.setItem(kName, key);
  else localStorage.removeItem(kName);
}
function clearGeminiKey() {
  const provider = getTeacherAiProvider();
  const kName = _providerKeyStorageName(provider);
  const inp = document.getElementById('tGeminiKey');
  if (inp) inp.value = '';
  const rem = document.getElementById('tGeminiRemember');
  if (rem) rem.checked = false;
  sessionStorage.removeItem(kName);
  localStorage.removeItem(kName);
  toast(`🗑️ Đã xóa sạch API Key của ${AI_PROVIDERS[provider]?.name || provider}!`);
}
function saveTeacherAiPrefs() {
  const provider = getTeacherAiProvider();
  const prefs = {
    provider,
    model: getSelectedGeminiModel(),
    fallbackModels: (document.getElementById('tAiFallbackModels')?.value || '').trim(),
    autoFallback: !!document.getElementById('tAiAutoFallback')?.checked,
    useProxyFallback: !!document.getElementById('tAiUseProxyFallback')?.checked,
    customEndpoint: (document.getElementById('tAiCustomEp')?.value || '').trim()
  };
  localStorage.setItem('vl10_ai_provider', provider);
  localStorage.setItem(`vl10_ai_prefs_${provider}`, JSON.stringify(prefs));
}
function onTeacherAiModelChange() {
  const sel = document.getElementById('tGeminiModel');
  const cust = document.getElementById('tGeminiCustomModel');
  if (sel && cust) cust.style.display = sel.value === 'CUSTOM' ? 'block' : 'none';
  saveTeacherAiPrefs();
}
function onTeacherAiProviderChange(isInit = false) {
  const provider = getTeacherAiProvider();
  const spec = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(`vl10_ai_prefs_${provider}`) || '{}') || {}; } catch {}

  const keyEl = document.getElementById('tGeminiKey');
  const remEl = document.getElementById('tGeminiRemember');
  const lblEl = document.getElementById('tGeminiKeyLabel');
  const hintEl = document.getElementById('tAiProviderHint');
  const epWrap = document.getElementById('tAiCustomEpWrap');
  const epInp = document.getElementById('tAiCustomEp');
  const fbInp = document.getElementById('tAiFallbackModels');
  const afChk = document.getElementById('tAiAutoFallback');
  const prxChk = document.getElementById('tAiUseProxyFallback');

  const stored = loadStoredKeyForProvider(provider);
  if (keyEl) {
    keyEl.value = stored.key;
    keyEl.placeholder = spec.keyPlaceholder;
  }
  if (remEl) remEl.checked = stored.remembered;
  if (lblEl) lblEl.textContent = `2. ${spec.name} API Key`;
  if (hintEl) hintEl.textContent = spec.hint || '';
  if (epWrap) epWrap.style.display = provider === 'custom' ? 'block' : 'none';
  if (epInp) epInp.value = saved.customEndpoint || '';
  if (fbInp) fbInp.value = saved.fallbackModels !== undefined ? saved.fallbackModels : (spec.defaultFallbacks || '');
  if (afChk && saved.autoFallback !== undefined) afChk.checked = !!saved.autoFallback;
  if (prxChk && saved.useProxyFallback !== undefined) prxChk.checked = !!saved.useProxyFallback;

  populateProviderModelSelect('tGeminiModel', 'tGeminiCustomModel', provider, saved.model || spec.defaultModel, false);
  if (!isInit) saveTeacherAiPrefs();
}
function onVisionProviderChange(selectedModel = '', fallbackStr = null, customEp = null) {
  const provider = getVisionAiProvider();
  const spec = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
  populateProviderModelSelect('cfgEssayAiModel', 'cfgEssayAiCustomModel', provider, selectedModel || spec.defaultVisionModel, true);
  const fbInp = document.getElementById('cfgEssayAiFallback');
  if (fbInp) fbInp.value = fallbackStr !== null ? fallbackStr : (spec.defaultFallbacks || '');
  const epWrap = document.getElementById('cfgEssayCustomEpWrap');
  const epInp = document.getElementById('cfgEssayAiCustomEp');
  if (epWrap) epWrap.style.display = provider === 'custom' ? 'block' : 'none';
  if (epInp && customEp !== null) epInp.value = customEp;
}
function initTeacherMultiAiUI() {
  const pSel = document.getElementById('tAiProvider');
  if (pSel) {
    const savedP = localStorage.getItem('vl10_ai_provider') || 'gemini';
    if (AI_PROVIDERS[savedP]) pSel.value = savedP;
  }
  onTeacherAiProviderChange(true);
  renderClassroomEssayAiConfigUI();
}
function getSelectedGeminiModel() {
  const provider = getTeacherAiProvider();
  const spec = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
  const sel = document.getElementById('tGeminiModel')?.value || spec.defaultModel;
  if (sel === 'CUSTOM') return sanitizeModelIdForProvider(provider, document.getElementById('tGeminiCustomModel')?.value, spec.defaultModel);
  return sanitizeModelIdForProvider(provider, sel, spec.defaultModel);
}
function getSelectedVisionModel() {
  const provider = getVisionAiProvider();
  const spec = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;
  const sel = document.getElementById('cfgEssayAiModel')?.value || spec.defaultVisionModel;
  if (sel === 'CUSTOM') return sanitizeModelIdForProvider(provider, document.getElementById('cfgEssayAiCustomModel')?.value, spec.defaultVisionModel);
  return sanitizeModelIdForProvider(provider, sel, spec.defaultVisionModel);
}
function getTeacherModelChain() {
  const provider = getTeacherAiProvider();
  const primary = getSelectedGeminiModel();
  const autoFb = !!document.getElementById('tAiAutoFallback')?.checked;
  const extras = autoFb ? parseFallbackModelList(document.getElementById('tAiFallbackModels')?.value, provider) : [];
  return [...new Set([primary, ...extras].filter(Boolean))];
}
function extractCleanJsonFromAiText(rawTxt) {
  let t = String(rawTxt || '').trim();
  t = t.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  t = t.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(t); } catch {}
  const firstBrace = t.indexOf('{');
  const firstBracket = t.indexOf('[');
  let start = -1, end = -1;
  if (firstBrace !== -1 && (firstBracket === -1 || firstBrace < firstBracket)) {
    start = firstBrace; end = t.lastIndexOf('}');
  } else if (firstBracket !== -1) {
    start = firstBracket; end = t.lastIndexOf(']');
  }
  if (start !== -1 && end > start) {
    return JSON.parse(t.slice(start, end + 1));
  }
  throw new Error('AI không trả về đúng định dạng JSON hợp lệ.');
}

/* Core Universal Caller: Gemini Native (Direct / Netlify Proxy / Cloudflare Worker) + OpenAI-Compatible (Groq / OpenRouter / OpenAI / DeepSeek / Mistral / Custom) */
async function callSingleProviderModel({ provider, model, apiKey, proxyUrl, customEndpoint, prompt, images = [], binaryFiles = [], expectJson = false, temperature = 0.2, maxTokens = 2048 }) {
  const spec = AI_PROVIDERS[provider] || AI_PROVIDERS.gemini;

  if (spec.format === 'gemini') {
    const parts = [{ text: prompt }];
    (images || []).slice(0, 2).forEach(dataUrl => {
      const m = String(dataUrl).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
    });
    (binaryFiles || []).slice(0, 2).forEach(bf => {
      if (bf.mimeType && bf.base64) parts.push({ inlineData: { mimeType: bf.mimeType, data: bf.base64 } });
    });
    const genCfg = { temperature, maxOutputTokens: maxTokens };
    if (expectJson) genCfg.responseMimeType = 'application/json';
    const body = { contents: [{ parts }], generationConfig: genCfg };

    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 45000) : null;
    let res;
    try {
      if (proxyUrl && !apiKey) {
        const isWorkerRoute = /\/api\/essay-grade\b/i.test(proxyUrl);
        const proxyBody = isWorkerRoute ? { model, payload: body } : { model, ...body };
        res = await fetch(proxyUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(proxyBody),
          signal: ctrl ? ctrl.signal : undefined
        });
      } else if (apiKey) {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify(body),
          signal: ctrl ? ctrl.signal : undefined
        });
      } else {
        throw new Error('Chưa nhập Gemini API Key và chưa bật Proxy Netlify.');
      }
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error('Hết thời gian chờ AI (45s) – tự chuyển model dự phòng.');
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
    const candParts = data.candidates?.[0]?.content?.parts || [];
    const txt = candParts.filter(p => !p.thought && p.text).map(p => p.text).join('\n').trim();
    if (!txt) throw new Error('Gemini không trả về nội dung văn bản.');
    return txt;
  }

  // OpenAI-Compatible providers (Groq, OpenRouter, OpenAI, DeepSeek, Mistral, Custom)
  const endpoint = (provider === 'custom' ? customEndpoint : spec.endpoint || '').trim();
  if (!endpoint) throw new Error('Chưa nhập Endpoint URL cho Custom AI Provider.');
  if (!apiKey) throw new Error(`Chưa nhập API Key cho ${spec.name}.`);

  const contentParts = [{ type: 'text', text: prompt }];
  (images || []).slice(0, 2).forEach(dataUrl => {
    if (/^data:image\//i.test(String(dataUrl))) {
      contentParts.push({ type: 'image_url', image_url: { url: dataUrl } });
    }
  });
  (binaryFiles || []).slice(0, 2).forEach(bf => {
    if (bf.mimeType && bf.base64 && /^image\//i.test(bf.mimeType)) {
      contentParts.push({ type: 'image_url', image_url: { url: `data:${bf.mimeType};base64,${bf.base64}` } });
    }
  });

  const hasMedia = contentParts.length > 1;
  const reqBody = {
    model,
    messages: [{ role: 'user', content: hasMedia ? contentParts : prompt }],
    temperature,
    max_tokens: maxTokens
  };
  // OpenAI & Groq & Mistral support response_format json_object (only for non-media or supported providers)
  if (expectJson && !hasMedia && ['openai', 'deepseek', 'mistral'].includes(provider)) {
    reqBody.response_format = { type: 'json_object' };
  }

  const headers = {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = window.location.origin || 'https://vatly10nsquan.netlify.app';
    headers['X-Title'] = 'Vat Ly 10 Master PRO';
  }

  const oaiCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const oaiTimer = oaiCtrl ? setTimeout(() => oaiCtrl.abort(), 45000) : null;
  let res;
  try {
    res = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(reqBody), signal: oaiCtrl ? oaiCtrl.signal : undefined });
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('Hết thời gian chờ AI (45s) – tự chuyển model dự phòng.');
    throw err;
  } finally {
    if (oaiTimer) clearTimeout(oaiTimer);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || data.message || `HTTP ${res.status}`);
  const msgContent = data.choices?.[0]?.message?.content;
  let txt = '';
  if (typeof msgContent === 'string') txt = msgContent.trim();
  else if (Array.isArray(msgContent)) txt = msgContent.filter(p => p.type === 'text' && p.text).map(p => p.text).join('\n').trim();
  if (!txt) throw new Error(`${spec.name} (${model}) không trả về nội dung.`);
  return txt;
}

async function callUniversalAI(opts) {
  const provider = AI_PROVIDERS[opts.provider] ? opts.provider : 'gemini';
  const modelList = [...new Set((opts.models || [opts.model]).filter(Boolean))];
  if (!modelList.length) throw new Error('Chưa chọn Model AI nào.');
  const triedErrors = [];
  for (let i = 0; i < modelList.length; i++) {
    const m = modelList[i];
    // Retry 1 time with 4s backoff on 429 RPM limit for primary model before switching to fallback
    const maxAttempts = (i === 0) ? 2 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const text = await callSingleProviderModel({ ...opts, provider, model: m });
        return { text, usedModel: m, usedProvider: provider, triedErrors };
      } catch (e) {
        const msg = String(e?.message || e);
        const is429 = /429|rate limit|quota|resource exhausted/i.test(msg);
        if (attempt < maxAttempts && is429) {
          await new Promise(r => setTimeout(r, 4000));
          continue;
        }
        triedErrors.push(`${m}: ${msg}`);
        break;
      }
    }
  }
  const summary = triedErrors.join(' | ');
  throw new Error(modelList.length > 1 ? `Đã thử ${modelList.length} model đều thất bại → ${summary}` : triedErrors[0]);
}

function getTeacherActiveAiConfig() {
  const provider = getTeacherAiProvider();
  const rawKey = (document.getElementById('tGeminiKey')?.value || '').trim();
  const useProxy = provider === 'gemini' && !rawKey && !!document.getElementById('tAiUseProxyFallback')?.checked;
  const proxyUrl = useProxy ? (CLASSROOM_ESSAY_AI.proxyUrl || document.getElementById('cfgEssayAiProxy')?.value || '/.netlify/functions/gemini-essay-proxy').trim() : '';
  const apiKey = rawKey || (!useProxy && provider === (CLASSROOM_ESSAY_AI.provider || 'gemini') ? decodeClassroomKey(CLASSROOM_ESSAY_AI.keyEnc) : '');
  const customEndpoint = (document.getElementById('tAiCustomEp')?.value || '').trim();
  const models = getTeacherModelChain();
  return { provider, apiKey, proxyUrl, customEndpoint, models };
}

async function testGeminiConnection() {
  const cfg = getTeacherActiveAiConfig();
  const spec = AI_PROVIDERS[cfg.provider] || AI_PROVIDERS.gemini;
  const st = document.getElementById('tGeminiTestStatus');
  if (!cfg.apiKey && !cfg.proxyUrl) {
    toast(`⚠️ Hãy nhập ${spec.name} API Key (hoặc cấu hình Proxy Netlify) trước khi kiểm tra!`);
    return;
  }
  st.style.display = 'block';
  st.style.background = 'var(--amber-soft)'; st.style.color = '#92400E';
  st.textContent = `⏳ Đang kiểm tra kết nối ${spec.name} (${cfg.models.join(' → ')})${cfg.proxyUrl && !cfg.apiKey ? ' qua Proxy Netlify' : ''}...`;
  const t0 = performance.now();
  try {
    const res = await callUniversalAI({
      ...cfg,
      prompt: 'Trả lời đúng 1 từ: OK',
      temperature: 0.1,
      maxTokens: 64
    });
    const ms = Math.round(performance.now() - t0);
    st.style.background = 'var(--emerald-soft)'; st.style.color = '#065F46';
    const fbNote = res.triedErrors.length ? `\n↪️ Đã tự động chuyển sang model dự phòng sau khi gặp lỗi ở: ${res.triedErrors.join(' | ')}` : '';
    st.textContent = `✅ Kết nối thành công tới ${spec.name} → "${res.usedModel}" (${ms} ms)${cfg.proxyUrl && !cfg.apiKey ? ' [qua Proxy]' : ''}! Sẵn sàng phân tích Zero-PII.${fbNote}`;
  } catch (e) {
    st.style.background = 'var(--danger-soft)'; st.style.color = '#991B1B';
    let tip = '';
    if (/free tier is not available|billing/i.test(e.message)) {
      tip = '\n💡 Gợi ý xử lí nhanh: Project Google này đã bị khóa Free Tier. Cô có thể (1) bấm đổi "Nhà cung cấp AI" sang Groq Cloud hoặc OpenRouter (có gói miễn phí), hoặc (2) tạo Key ở 1 Project AI Studio mới, hoặc (3) xóa trống ô Key để chạy thử qua Proxy Netlify nếu Key trên Netlify thuộc Project khác!';
    }
    st.textContent = `❌ Kết nối thất bại (${spec.name}): ${e.message}${tip}`;
  }
}

async function discoverAvailableAiModels() {
  const cfg = getTeacherActiveAiConfig();
  const spec = AI_PROVIDERS[cfg.provider] || AI_PROVIDERS.gemini;
  const st = document.getElementById('tGeminiTestStatus');
  if (!cfg.apiKey) {
    toast(`⚠️ Hãy dán ${spec.name} API Key vào ô để quét danh sách model khả dụng!`);
    return;
  }
  st.style.display = 'block';
  st.style.background = 'var(--amber-soft)'; st.style.color = '#92400E';
  st.textContent = `🔍 Đang quét danh sách Model khả dụng của ${spec.name}...`;
  try {
    let found = [];
    if (cfg.provider === 'gemini') {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cfg.apiKey)}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.error?.message || `HTTP ${r.status}`);
      found = (d.models || [])
        .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map(m => String(m.name || '').replace(/^models\//, ''))
        .filter(id => /^gemini-/i.test(id))
        .slice(0, 18);
    } else if (spec.modelsUrl) {
      const r = await fetch(spec.modelsUrl, { headers: { 'Authorization': `Bearer ${cfg.apiKey}` } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error?.message || `HTTP ${r.status}`);
      found = (d.data || []).map(m => m.id).filter(Boolean).slice(0, 20);
    } else {
      throw new Error('Custom Endpoint không hỗ trợ tự quét danh sách model.');
    }
    if (!found.length) throw new Error('Không tìm thấy model phù hợp.');
    st.style.background = 'var(--emerald-soft)'; st.style.color = '#065F46';
    st.textContent = `🔍 Tìm thấy ${found.length} model tại ${spec.name}:\n${found.join(', ')}\n💡 Cô có thể copy tên model bất kỳ dán vào ô "Model tùy chỉnh" hoặc ô "Chuỗi Model dự phòng"!`;
  } catch (e) {
    st.style.background = 'var(--danger-soft)'; st.style.color = '#991B1B';
    st.textContent = `❌ Quét Model thất bại: ${e.message}`;
  }
}

function buildAnonymizedPayload() {
  const rows = buildTeacherRows();
  const errTot = { L1:0, L2:0, L3:0, L4:0 };
  const anonStudents = rows.map((r, idx) => {
    const lastSub = r.subs[r.subs.length - 1];
    if (lastSub?.errCounts) Object.entries(lastSub.errCounts).forEach(([k,v]) => errTot[k] = (errTot[k]||0) + v);
    return {
      maHS: `HS${String(idx+1).padStart(2,'0')}`,
      soLuotThi: r.attempts,
      diemLan1: r.first, diemCaoNhat: r.best, tienBoDelta: r.delta,
      diemTrungThuc: r.integrityScore,
      canhBaoTrungThuc: r.allEv.length,
      nangLucNL: lastSub?.nlPct || null,
      loiL1_L4: lastSub?.errCounts || null,
      xp: r.xp
    };
  });
  return { tongSoHS: anonStudents.length, tongHopLoiLop: errTot, danhSachAnDanh: anonStudents };
}
function renderAnonPreview() {
  const el = document.getElementById('tAnonPreview');
  if (!el) return;
  el.textContent = JSON.stringify(buildAnonymizedPayload(), null, 2);
}
async function runZeroPiiAiAnalysis() {
  const cfg = getTeacherActiveAiConfig();
  const spec = AI_PROVIDERS[cfg.provider] || AI_PROVIDERS.gemini;
  if (!cfg.apiKey && !cfg.proxyUrl) {
    toast(`⚠️ Vui lòng nhập ${spec.name} API Key (hoặc cấu hình Proxy Netlify) để phân tích!`);
    return;
  }
  const payload = buildAnonymizedPayload();
  if (!payload.tongSoHS) { toast('⚠️ Chưa có dữ liệu học sinh để phân tích!'); return; }

  const box = document.getElementById('tAiReportBox');
  box.style.display = 'block';
  box.textContent = `⏳ Đang gửi dữ liệu ẨN DANH (Zero-PII) tới ${spec.name} (${cfg.models.join(' → ')}) để lập báo cáo chẩn đoán năng lực & giáo án phụ đạo...`;

  const promptText = `Bạn là chuyên gia sư phạm Vật lí THPT (Chương trình GDPT 2018, Công văn 7991). Dưới đây là dữ liệu ĐÃ ẨN DANH 100% (chỉ gồm mã HS01, HS02...) kết quả học kì I Vật lí 10 của một lớp:\n${JSON.stringify(payload)}\n\nHãy phân tích ngắn gọn, sắc bén và thực chiến:\n1. Nhận xét bức tranh năng lực 3 trục (NL1, NL2, NL3) và phân bố tiến bộ (Delta).\n2. Chỉ ra lỗ hổng lớn nhất theo 4 tầng lỗi (L1 Khái niệm, L2 Dấu/Vectơ, L3 Công thức/Đồ thị/Đơn vị SI, L4 Toán/Liên hoàn).\n3. Đánh giá ý thức & độ trung thực tự học (nếu có mã HS có diemTrungThuc < 90%) và gợi ý cách trao đổi sư phạm tích cực.\n4. Phân nhóm học sinh (chỉ gọi theo mã HS01, HS02...) thành 3 nhóm: Cần kèm sát / Bứt phá / Bồi dưỡng nâng cao & đề xuất kế hoạch chữa bài 15 phút đầu giờ.`;

  try {
    const res = await callUniversalAI({
      ...cfg,
      prompt: promptText,
      temperature: 0.3,
      maxTokens: 3072
    });
    box.textContent = `🤖 Nguồn AI: ${spec.name} • Model phản hồi: ${res.usedModel}\n` + '─'.repeat(52) + '\n\n' + res.text;
    toast(`🤖 Đã hoàn tất phân tích AI Zero-PII (${res.usedModel})!`);
  } catch (e) {
    box.textContent = `❌ Lỗi gọi ${spec.name}: ` + e.message;
  }
}

/* ==================== 7F. CLASS ROSTER, ZERO-PII SHA-256 VERIFY & ATTENDANCE ==================== */

function cleanRosterLine(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  s = s.replace(/^\d+\s*[\.\)\-:,;\t]\s*/, '').replace(/^[\-\*\•]\s*/, '').trim().replace(/\s+/g, ' ');
  const low = normStudentName(s);
  if (!low || ['ho va ten', 'ho ten', 'ten hoc sinh', 'danh sach', 'stt', 'lop', 'name', 'student'].includes(low)) return '';
  return s;
}
function parseRosterNames(text) {
  const seen = new Set(), list = [];
  String(text || '').split(/\r?\n/).forEach(line => {
    const cleaned = cleanRosterLine(line);
    if (!cleaned || cleaned.length < 2) return;
    const key = normStudentName(cleaned);
    if (!key || seen.has(key)) return;
    seen.add(key); list.push(cleaned);
  });
  return list;
}
function getActiveRosterClass() {
  const sel = document.getElementById('tRosterClassSelect');
  const cust = document.getElementById('tRosterClassCustom');
  if (!sel) return '10A1';
  if (sel.value === 'CUSTOM') return (cust?.value || '').trim().toUpperCase();
  return (sel.value || '10A1').toUpperCase();
}
function populateRosterClassSelect() {
  const sel = document.getElementById('tRosterClassSelect');
  if (!sel) return;
  const set = new Set([...APP_CONFIG.classes]);
  Object.keys(teacherCache.rosters || {}).forEach(c => set.add(c.toUpperCase()));
  teacherCache.students.forEach(s => s.cls && set.add(s.cls.toUpperCase()));
  teacherCache.submissions.forEach(s => s.studentClass && set.add(s.studentClass.toUpperCase()));
  const cur = sel.value || (document.getElementById('tClassFilter')?.value !== 'ALL' ? document.getElementById('tClassFilter')?.value : '10A1') || '10A1';
  const rosterClsCnt = Object.values(teacherCache.rosters || {}).filter(r => r && Array.isArray(r.names) && r.names.length).length;
  sel.innerHTML = `<option value="ALL_CLASSES">🌐 Toàn Khối (${rosterClsCnt} lớp có sổ)</option>` +
    [...set].sort().map(c => {
      const cnt = teacherCache.rosters?.[c]?.names?.length || 0;
      return `<option value="${esc(c)}">${esc(c)}${cnt ? ` (${cnt} HS)` : ''}</option>`;
    }).join('') + `<option value="CUSTOM">➕ Lớp khác...</option>`;
  if (cur === 'ALL_CLASSES') sel.value = 'ALL_CLASSES';
  else if ([...set].includes(cur.toUpperCase())) sel.value = cur.toUpperCase();
  else sel.value = [...set].sort()[0] || '10A1';
}

function getGradeWideRosterClasses() {
  const set = new Set();
  Object.entries(teacherCache.rosters || {}).forEach(([c, obj]) => {
    if (obj && Array.isArray(obj.names) && obj.names.length) set.add(c.toUpperCase());
  });
  if (!set.size) {
    (teacherCache.students || []).forEach(s => s.cls && set.add(s.cls.toUpperCase()));
    (teacherCache.submissions || []).forEach(s => s.studentClass && set.add(s.studentClass.toUpperCase()));
  }
  return [...set].sort();
}

function jumpToClassFromGradeMatrix(cls) {
  const cSel = document.getElementById('tRosterClassSelect');
  const cCust = document.getElementById('tRosterClassCustom');
  if (cSel) {
    if ([...cSel.options].some(o => o.value === cls)) {
      cSel.value = cls;
      if (cCust) cCust.style.display = 'none';
    } else {
      cSel.value = 'CUSTOM';
      if (cCust) { cCust.style.display = 'inline-block'; cCust.value = cls; }
    }
  }
  renderTeacherRoster();
}

function copySingleClassReminderFromMatrix(cls, targetVal) {
  if (!targetVal || targetVal === 'GENERAL') {
    const { records } = computeRosterAttendance(cls);
    const miss = records.filter(r => r.status === 'NOT_STARTED');
    if (!miss.length) { toast(`🎉 100% lớp ${cls} đã vào luyện tập!`); return; }
    copyText(`📌 NHẮC NHỞ TỰ HỌC VẬT LÍ 10 – LỚP ${cls}\nHiện còn ${miss.length}/${records.length} bạn CHƯA vào luyện tập:\n${miss.map((r,i)=>`${i+1}. ${r.name}`).join('\n')}\nCác em tranh thủ vào ôn tập nhé! 🌻`);
    return;
  }
  const { meta, records } = computeAssignmentAttendance(cls, targetVal);
  const miss = records.filter(r => r.status === 'NOT_SUBMITTED');
  if (!miss.length) { toast(`🎉 100% lớp ${cls} đã nộp "${meta.title}"!`); return; }
  const msg = `📌 ĐIỂM DANH NỘP BÀI VẬT LÍ 10 – LỚP ${cls}\n📝 Đề/Nhiệm vụ: ${meta.title}${meta.due ? `\n⏰ Hạn nộp: ${meta.due}` : ''}\n📊 Đã nộp: ${records.length - miss.length}/${records.length} HS • Còn ${miss.length} bạn CHƯA NỘP:\n${miss.map((r,i)=>`${i+1}. ${r.name}`).join('\n')}${meta.link ? `\n🔗 Link làm bài: ${meta.link}` : ''}\nCác em tranh thủ hoàn thành sớm nhé! 🌻`;
  copyText(msg);
}

function renderGradeWideRosterMatrix(targetVal, isAssignMode, kw) {
  const classes = getGradeWideRosterClasses().filter(c => !kw || c.toLowerCase().includes(kw));
  const meta = getRosterTargetMeta(targetVal);
  const thead = document.getElementById('tRosterTableHead');
  const tbody = document.getElementById('tRosterTableBody');
  const actionBar = document.getElementById('tRosterActionBar');
  const metaBox = document.getElementById('tRosterAssignMeta');
  const det = document.getElementById('tRosterEditorDetails');
  if (det) det.open = false;
  const pinPanel = document.getElementById('tRosterPinPanel');
  if (pinPanel) pinPanel.style.display = 'none';
  document.getElementById('tRosterUnmatchedBox').style.display = 'none';

  const rows = classes.map(c => {
    if (isAssignMode) {
      const res = computeAssignmentAttendance(c, targetVal);
      const total = res.records.length;
      const done = res.records.filter(r => r.status !== 'NOT_SUBMITTED').length;
      const late = res.records.filter(r => r.status === 'SUBMITTED_LATE').length;
      const miss = res.records.filter(r => r.status === 'NOT_SUBMITTED').length;
      const pend = res.records.filter(r => r.hasPendingEssay).length;
      const scores = res.records.filter(r => r.bestScore !== null).map(r => r.bestScore);
      const avg = scores.length ? (scores.reduce((a,b)=>a+b,0) / scores.length) : null;
      return { cls: c, total, done, secondary: late, pend, miss, pct: total ? Math.round(done*100/total) : 0, avg, unmatched: res.unmatched.length };
    } else {
      const res = computeRosterAttendance(c);
      const total = res.records.length;
      const done = res.records.filter(r => r.status === 'DONE_EXAM').length;
      const prac = res.records.filter(r => r.status === 'PRACTICED').length;
      const miss = res.records.filter(r => r.status === 'NOT_STARTED').length;
      const active = done + prac;
      const scores = res.records.filter(r => r.bestExam !== null).map(r => r.bestExam);
      const avg = scores.length ? (scores.reduce((a,b)=>a+b,0) / scores.length) : null;
      return { cls: c, total, done, secondary: prac, pend: 0, miss, pct: total ? Math.round(active*100/total) : 0, avg, unmatched: res.unmatched.length };
    }
  });

  const totStu = rows.reduce((s, r) => s + r.total, 0);
  const totDone = rows.reduce((s, r) => s + r.done, 0);
  const totSec = rows.reduce((s, r) => s + r.secondary, 0);
  const totMiss = rows.reduce((s, r) => s + r.miss, 0);
  const totPend = rows.reduce((s, r) => s + r.pend, 0);
  const gradePct = totStu ? Math.round((isAssignMode ? totDone : (totDone + totSec)) * 100 / totStu) : 0;

  if (metaBox) {
    metaBox.innerHTML = `🌐 <b>Báo cáo Toàn Khối (${rows.length} lớp • ${totStu} HS)</b>${meta.due ? ` • Hạn: <b>${esc(meta.due)}</b>` : ''}`;
  }
  document.getElementById('tRosterKpis').innerHTML = `
    <div class="kpi"><div class="k-lbl">🌐 Toàn Khối (${rows.length} lớp)</div><div class="k-val">${totStu}</div><div class="k-sub">Tổng sĩ số đã nạp sổ lớp</div></div>
    <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">${isAssignMode ? '🟢 Đã nộp bài này' : '🟢 Đã thi thử 45p'}</div><div class="k-val" style="color:var(--emerald)">${totDone}</div><div class="k-sub">${totStu ? Math.round(totDone*100/totStu) : 0}% sĩ số toàn khối</div></div>
    <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">${isAssignMode ? '⏰ Nộp muộn / Chờ chấm TL' : '🟡 Mới luyện tập'}</div><div class="k-val" style="color:var(--amber)">${isAssignMode ? `${totSec} / ${totPend}` : totSec}</div><div class="k-sub">${isAssignMode ? 'Cần GV theo dõi/chấm' : 'Chưa thi thử 45p'}</div></div>
    <div class="kpi" style="border-top-color:var(--danger)"><div class="k-lbl">${isAssignMode ? '🔴 Chưa nộp toàn khối' : '🔴 Chưa vào luyện tập'}</div><div class="k-val" style="color:var(--danger)">${totMiss}</div><div class="k-sub">${totStu ? Math.round(totMiss*100/totStu) : 0}% cần nhắc nhở</div></div>
  `;
  document.getElementById('tRosterProgLbl').textContent = isAssignMode
    ? `Tiến độ nộp "${meta.title}" Toàn Khối: ${totDone}/${totStu} HS (${gradePct}%)`
    : `Tiến độ tham gia học tập Toàn Khối: ${totDone + totSec}/${totStu} HS (${gradePct}%)`;
  document.getElementById('tRosterProgFill').style.width = gradePct + '%';
  document.getElementById('tRosterSyncBadge').textContent = `🌐 Tổng hợp từ ${rows.length} lớp đã nạp sổ (chọn từng lớp để sửa sổ)`;
  document.getElementById('tRosterSummaryHint').textContent = `Đang hiện bảng tổng hợp ${rows.length} lớp toàn khối`;

  if (actionBar) {
    actionBar.innerHTML = `
      ${isAssignMode ? `<button class="btn btn-primary btn-sm" style="background:#00695C;" onclick="printTargetFeedbackPDF('${escJsAttr(targetVal)}','ALL_CLASSES')">🖨️ In PDF kèm nhận xét (Toàn khối)</button>` : ''}
      <button class="btn btn-indigo btn-sm" onclick="openGradebookPdfModal()">🖨️ In PDF Sổ điểm theo lớp</button>
      <button class="btn btn-primary btn-sm" onclick="copyRosterReminder('GRADE_SUMMARY')">📋 Copy Báo cáo Toàn Khối (Zalo)</button>
      <button class="btn btn-danger btn-sm" onclick="copyRosterReminder('GRADE_MISSING')">📋 Copy DS CHƯA NỘP Toàn Khối (Zalo)</button>
      <button class="btn btn-emerald btn-sm" onclick="exportRosterAttendanceCSV()">📥 Xuất Excel Toàn Khối (.CSV)</button>
    `;
  }

  if (thead) {
    thead.innerHTML = isAssignMode
      ? `<tr><th>Lớp</th><th>Sĩ số</th><th>🟢 Đã nộp</th><th>⏰ Muộn / ⏳ Chờ TL</th><th>🔴 Chưa nộp</th><th style="min-width:140px;">Tiến độ (%)</th><th>Điểm TB</th><th>Thao tác nhanh</th></tr>`
      : `<tr><th>Lớp</th><th>Sĩ số</th><th>🟢 Đã thi 45p</th><th>🟡 Mới luyện</th><th>🔴 Chưa vào</th><th style="min-width:140px;">Tham gia (%)</th><th>Điểm TB</th><th>Thao tác nhanh</th></tr>`;
  }

  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:26px; color:var(--muted);">🌐 Chưa có lớp nào nạp Sổ danh sách. Cô hãy chọn từng lớp (VD: 10A1) để dán danh sách học sinh trước nhé!</td></tr>`;
    return;
  }

  const safeTarget = esc(targetVal).replace(/'/g, "\\'");
  tbody.innerHTML = rows.map(r => {
    const barCol = r.pct >= 90 ? '#059669' : (r.pct >= 60 ? '#D97706' : '#DC2626');
    const safeCls = esc(r.cls).replace(/'/g, "\\'");
    return `<tr>
      <td><b style="color:var(--primary); font-size:14px;">${esc(r.cls)}</b>${r.unmatched ? ` <span class="tag t-TH" title="${r.unmatched} HS gõ lệch tên">⚠️+${r.unmatched}</span>` : ''}</td>
      <td><b>${r.total}</b></td>
      <td><b style="color:var(--emerald);">${r.done}</b></td>
      <td>${isAssignMode ? `${r.secondary} / ${r.pend}` : r.secondary}</td>
      <td><b style="color:${r.miss ? 'var(--danger)' : 'var(--emerald)'};">${r.miss}</b></td>
      <td>
        <div style="display:flex; align-items:center; gap:7px;">
          <div class="heat-bar" style="flex:1;"><div class="heat-fill" style="width:${r.pct}%; background:${barCol};"></div></div>
          <b style="font-size:12px; color:${barCol}; min-width:34px;">${r.pct}%</b>
        </div>
      </td>
      <td><b>${r.avg !== null ? r.avg.toFixed(2) + 'đ' : '—'}</b></td>
      <td>
        <div class="btn-row" style="gap:4px;">
          <button class="btn btn-outline btn-sm" style="padding:3px 8px; font-size:11.5px;" onclick="jumpToClassFromGradeMatrix('${safeCls}')">👁️ Chi tiết</button>
          <button class="btn btn-danger btn-sm" style="padding:3px 8px; font-size:11.5px;" onclick="copySingleClassReminderFromMatrix('${safeCls}','${safeTarget}')">📋 Nhắc Zalo</button>
        </div>
      </td>
    </tr>`;
  }).join('');
}
function onRosterClassChange() {
  const sel = document.getElementById('tRosterClassSelect');
  const cust = document.getElementById('tRosterClassCustom');
  if (sel.value === 'CUSTOM') { cust.style.display = 'inline-block'; cust.focus(); }
  else { cust.style.display = 'none'; }
  renderTeacherRoster();
}
function importRosterFile(ev) {
  const file = ev.target.files?.[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    const raw = String(e.target.result || '');
    const lines = raw.split(/\r?\n/).filter(l => l.trim());
    let extracted = [];
    if (file.name.toLowerCase().endsWith('.csv') && lines.some(l => l.includes(',') || l.includes(';'))) {
      const sep = (lines[0].split(';').length > lines[0].split(',').length) ? ';' : ',';
      const rows = lines.map(l => l.split(sep).map(c => c.replace(/^"|"$/g, '').trim()));
      const headNorm = rows[0].map(normStudentName);
      let nameCol = headNorm.findIndex(h => h.includes('ho va ten') || h.includes('ho ten') || h === 'ten' || h.includes('hoc sinh') || h.includes('name'));
      const startRow = nameCol >= 0 ? 1 : 0;
      if (nameCol < 0) {
        const sample = rows[Math.min(1, rows.length - 1)] || rows[0];
        nameCol = sample.findIndex(c => /[a-zA-ZÀ-ỹ]{2,}/.test(c));
        if (nameCol < 0) nameCol = 0;
      }
      const hoCol = headNorm.findIndex(h => h === 'ho' || h.includes('ho dem') || h.includes('ho va ten dem'));
      const tenCol = headNorm.findIndex((h, idx) => idx !== hoCol && (h === 'ten' || h === 'ten hs'));
      for (let i = startRow; i < rows.length; i++) {
        if (hoCol >= 0 && tenCol >= 0) {
          const full = `${rows[i][hoCol] || ''} ${rows[i][tenCol] || ''}`.trim();
          if (full) extracted.push(full);
        } else if (rows[i][nameCol]) extracted.push(rows[i][nameCol]);
      }
    } else extracted = lines;
    const cleaned = parseRosterNames(extracted.join('\n'));
    document.getElementById('tRosterInput').value = cleaned.join('\n');
    toast(`📂 Đã đọc ${cleaned.length} học sinh từ tệp! Bấm "💾 Lưu & Bật Kiểm chứng" để áp dụng.`);
    ev.target.value = '';
  };
  reader.readAsText(file, 'UTF-8');
}

let _teacherShowPins = false;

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
function generateSafe4DigitPin() {
  const weak = new Set(['0000','1111','2222','3333','4444','5555','6666','7777','8888','9999','1234','2345','3456','4567','5678','6789','4321','5432','6543','7654','8765','9876','2025','2026','2027','1010','2020']);
  for (let k = 0; k < 50; k++) {
    let val = 0;
    if (window.crypto && window.crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      val = 1000 + (buf[0] % 9000);
    } else {
      val = 1000 + Math.floor(Math.random() * 9000);
    }
    const s = String(val);
    if (!weak.has(s) && !/^(\d)\1{2}/.test(s)) return s;
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}
function buildZeroPiiVerifyPayload(cls, names, pinOpts = null) {
  const hashes = {};
  const pinHashes = {};
  const pins = (pinOpts && pinOpts.pins && typeof pinOpts.pins === 'object') ? pinOpts.pins : {};
  const pinRequired = !!(pinOpts && pinOpts.pinRequired);
  (names || []).forEach((nm, idx) => {
    const h = rosterNameHash(cls, nm);
    if (!h) return;
    hashes[h] = idx + 1;
    const rawPin = pins[normStudentName(nm)];
    if (rawPin && /^\d{4}$/.test(String(rawPin))) {
      const ph = rosterPinHash(cls, nm, rawPin);
      if (ph) pinHashes[h] = ph;
    }
  });
  return {
    cls,
    count: (names || []).length,
    hashes,
    pinRequired: pinRequired && Object.keys(pinHashes).length > 0,
    pinHashes: Object.keys(pinHashes).length ? pinHashes : null,
    updatedAt: new Date().toISOString()
  };
}

function editDistance(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    dp[i][j] = a[i-1] === b[j-1] ? dp[i-1][j-1] : 1 + Math.min(dp[i-1][j], dp[i][j-1], dp[i-1][j-1]);
  return dp[m][n];
}
function findBestRosterSuggestion(actualName, missingRosterNames) {
  const na = normStudentName(actualName), wa = na.split(' ').filter(Boolean);
  if (!na || !missingRosterNames.length) return null;
  let best = null, bestScore = 0;
  missingRosterNames.forEach(cand => {
    const nc = normStudentName(cand), wc = nc.split(' ').filter(Boolean);
    const maxLen = Math.max(na.length, nc.length) || 1;
    let score = 1 - editDistance(na, nc) / maxLen;
    if (wa.length >= 2 && wc.length >= 2 && wa[0] === wc[0] && wa[wa.length - 1] === wc[wc.length - 1]) score = Math.max(score, 0.82);
    if (score > bestScore && score >= 0.62) { bestScore = score; best = cand; }
  });
  return best;
}
async function repairStudentTypoToRoster(cls, wrongName, targetRosterName) {
  if (!(await uiConfirm(`Chuẩn hóa tên hồ sơ "${wrongName}" → "${targetRosterName}" (lớp ${cls}) trên Firebase?`, { okText: 'Ghép tên ngay' }))) return;
  toast('🔄 Đang chuẩn hóa tên học sinh trên Firebase...');
  const cKey = slugKey(cls).toUpperCase(), targetSKey = slugKey(targetRosterName), targetNorm = normStudentName(wrongName);
  try {
    const oldProfiles = teacherCache.students.filter(s => (s.cls || '').toUpperCase() === cls && normStudentName(s.name) === targetNorm);
    for (const p of oldProfiles) {
      const updated = { ...p, name: targetRosterName, updatedAt: new Date().toISOString() };
      delete updated.cKey; delete updated.sKey;
      await fbRequest(`students/${encodeURIComponent(cKey)}/${encodeURIComponent(targetSKey)}`, 'PUT', updated, true);
      if (p.sKey && p.sKey !== targetSKey) await fbRequest(`students/${encodeURIComponent(p.cKey)}/${encodeURIComponent(p.sKey)}`, 'DELETE', null, true).catch(() => {});
    }
    const oldSubs = teacherCache.submissions.filter(sb => (sb.studentClass || '').toUpperCase() === cls && normStudentName(sb.studentName) === targetNorm);
    for (const sb of oldSubs) await fbRequest(`submissions/${encodeURIComponent(sb.cKey)}/${encodeURIComponent(sb.subId)}/studentName`, 'PUT', targetRosterName, true);
    toast(`✅ Đã ghép "${wrongName}" → "${targetRosterName}" thành công!`);
    await loadTeacherData();
  } catch (e) { toast('❌ Lỗi chuẩn hóa trên Firebase: ' + e.message); }
}
async function saveClassRoster(overrideNames = null, overridePinOpts = null) {
  const cls = getActiveRosterClass();
  if (!cls || cls === 'ALL_CLASSES') { toast('⚠️ Vui lòng chọn một lớp cụ thể trước khi lưu!'); return; }
  const names = overrideNames || parseRosterNames(document.getElementById('tRosterInput').value);
  if (!names.length) { toast('⚠️ Danh sách học sinh đang trống!'); return; }
  const prevObj = teacherCache.rosters?.[cls] || {};
  const prevPins = (overridePinOpts && overridePinOpts.pins) ? overridePinOpts.pins : (prevObj.pins || {});
  const pinRequired = (overridePinOpts && typeof overridePinOpts.pinRequired === 'boolean') ? overridePinOpts.pinRequired : !!prevObj.pinRequired;

  const hadAnyPins = Object.keys(prevPins).length > 0 || pinRequired;
  const nextPins = {};
  names.forEach(nm => {
    const k = normStudentName(nm);
    if (!k) return;
    if (prevPins[k] && /^\d{4}$/.test(String(prevPins[k]))) nextPins[k] = String(prevPins[k]);
    else if (hadAnyPins) nextPins[k] = generateSafe4DigitPin();
  });

  const payload = {
    cls,
    names,
    pins: Object.keys(nextPins).length ? nextPins : null,
    pinRequired: pinRequired && Object.keys(nextPins).length > 0,
    updatedAt: new Date().toISOString()
  };
  const verifyPayload = buildZeroPiiVerifyPayload(cls, names, { pins: nextPins, pinRequired: payload.pinRequired });
  if (!teacherCache.rosters) teacherCache.rosters = {};
  teacherCache.rosters[cls] = payload;
  rosterVerifyCache[cls] = verifyPayload;
  rosterVerifyFetchedAt[cls] = Date.now();
  saveLocalRosters(teacherCache.rosters);

  let rosterOk = false, verifyOk = false;
  try { await fbRequest(`rosters/${encodeURIComponent(cls)}`, 'PUT', payload, true); rosterOk = true; } catch {}
  try { await fbRequest(`roster_verify/${encodeURIComponent(cls)}`, 'PUT', verifyPayload, true); verifyOk = true; } catch {}
  if (rosterOk && verifyOk) {
    teacherCache.rosters[cls]._synced = 'cloud';
    toast(payload.pinRequired
      ? `🔐 Đã lưu ${names.length} HS lớp ${cls} & đồng bộ mã băm PIN 4 số chống thi hộ!`
      : `🛡️ Đã lưu ${names.length} HS lớp ${cls} & bật Kiểm chứng ẩn danh SHA-256!`);
  }
  else if (rosterOk) { teacherCache.rosters[cls]._synced = 'cloud_no_hash'; toast(`☁️ Đã lưu DS lớp ${cls}. Hãy Publish Rules v3 để bật kiểm chứng SHA-256!`); }
  else { teacherCache.rosters[cls]._synced = 'local'; toast(`💾 Đã lưu ${names.length} HS lớp ${cls} cục bộ. Publish Rules v3 để lên Cloud!`); }
  populateRosterClassSelect();
  const sel = document.getElementById('tRosterClassSelect'); if (sel) sel.value = cls;
  const cust = document.getElementById('tRosterClassCustom'); if (cust) cust.style.display = 'none';
  const det = document.getElementById('tRosterEditorDetails'); if (det) det.open = false;
  renderTeacherRoster();
}

function toggleTeacherShowPins() {
  _teacherShowPins = !_teacherShowPins;
  renderTeacherRoster();
}

async function generateClassPins(overwriteAll = false) {
  const cls = getActiveRosterClass();
  const obj = teacherCache.rosters?.[cls];
  if (!cls || cls === 'ALL_CLASSES' || !obj?.names?.length) {
    toast('⚠️ Lớp này chưa có danh sách học sinh. Hãy dán & lưu danh sách lớp trước!');
    return;
  }
  if (overwriteAll) {
    const ok = await uiConfirm(
      `Đổi mới toàn bộ Mã PIN 4 số cho ${obj.names.length} học sinh lớp ${cls}?\n\n(Các mã PIN cũ các em đã lưu sẽ tự động hết hiệu lực ngay lập tức!)`,
      { title: '🔄 Đổi mới toàn bộ Mã PIN lớp', danger: true, okText: 'Đổi mới toàn bộ' }
    );
    if (!ok) return;
  }
  const pins = overwriteAll ? {} : { ...(obj.pins || {}) };
  let added = 0;
  obj.names.forEach(nm => {
    const k = normStudentName(nm);
    if (!k) return;
    if (overwriteAll || !pins[k] || !/^\d{4}$/.test(String(pins[k]))) {
      pins[k] = generateSafe4DigitPin();
      added++;
    }
  });
  if (!overwriteAll && added === 0) {
    toast(`✅ 100% học sinh lớp ${cls} đã có Mã PIN 4 số rồi! Cô có thể bấm "🖨️ In phiếu PIN" để phát cho lớp.`);
    return;
  }
  await saveClassRoster(obj.names, { pins, pinRequired: !!obj.pinRequired });
}

async function toggleClassPinRequired() {
  const cls = getActiveRosterClass();
  const obj = teacherCache.rosters?.[cls];
  if (!cls || cls === 'ALL_CLASSES' || !obj?.names?.length) {
    toast('⚠️ Hãy lưu danh sách học sinh lớp này trước khi bật khóa PIN!');
    return;
  }
  const nextReq = !obj.pinRequired;
  const pins = { ...(obj.pins || {}) };
  if (nextReq) {
    obj.names.forEach(nm => {
      const k = normStudentName(nm);
      if (k && (!pins[k] || !/^\d{4}$/.test(String(pins[k])))) pins[k] = generateSafe4DigitPin();
    });
  }
  await saveClassRoster(obj.names, { pins, pinRequired: nextReq });
}

async function regenerateSingleStudentPin(idx) {
  const cls = getActiveRosterClass();
  const obj = teacherCache.rosters?.[cls];
  const nm = obj?.names?.[idx];
  if (!nm) return;
  const ok = await uiConfirm(
    `Cấp lại Mã PIN 4 số mới cho học sinh:\n• ${nm} (Lớp ${cls})\n\nMã PIN cũ của em này sẽ hết hiệu lực ngay lập tức.`,
    { title: '🔄 Cấp lại Mã PIN cá nhân', okText: 'Cấp PIN mới' }
  );
  if (!ok) return;
  const pins = { ...(obj.pins || {}) };
  const newPin = generateSafe4DigitPin();
  pins[normStudentName(nm)] = newPin;
  _teacherShowPins = true;
  await saveClassRoster(obj.names, { pins, pinRequired: !!obj.pinRequired });
  toast(`🔐 Mã PIN mới của ${nm}: ${newPin}`);
}

function exportClassPinsCSV() {
  const cls = getActiveRosterClass();
  const obj = teacherCache.rosters?.[cls];
  if (!obj?.names?.length) { toast('⚠️ Lớp này chưa có danh sách học sinh!'); return; }
  const pins = obj.pins || {};
  const lines = [['STT','Ho va ten','Lop','Ma PIN 4 so (Bao mat GV)','Trang thai khoa PIN'].join(',')];
  obj.names.forEach((nm, idx) => {
    const p = pins[normStudentName(nm)] || '';
    lines.push([idx + 1, `"${nm.replace(/"/g,'""')}"`, `"${cls}"`, p ? `="${p}"` : '', obj.pinRequired ? 'Dang BAT' : 'Dang TAT'].join(','));
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `Ma_PIN_Thi_Lop_${cls}_${todayStr()}.csv`;
  a.click();
  toast(`📥 Đã xuất bảng Mã PIN 4 số lớp ${cls} (.CSV)!`);
}

function printClassPinSlips() {
  const cls = getActiveRosterClass();
  const obj = teacherCache.rosters?.[cls];
  if (!obj?.names?.length) { toast('⚠️ Lớp này chưa có danh sách học sinh!'); return; }
  const pins = obj.pins || {};
  const hasAny = obj.names.some(nm => pins[normStudentName(nm)]);
  if (!hasAny) { toast('⚠️ Lớp này chưa cấp Mã PIN! Cô bấm "🎲 Cấp PIN cho HS chưa có" trước nhé.'); return; }

  const cards = obj.names.map((nm, idx) => {
    const p = pins[normStudentName(nm)] || '----';
    return `<div class="slip">
      <div class="sh">PHIẾU MÃ PIN THI VẬT LÍ 10 • LỚP ${esc(cls)}</div>
      <div class="sn">${String(idx + 1).padStart(2,'0')}. ${esc(nm)}</div>
      <div class="sp">MÃ PIN: <span>${esc(p)}</span></div>
      <div class="sf">⚠️ Bảo mật mã PIN cá nhân – Không chia sẻ để chống thi hộ • THPT số 2 Quang Trung</div>
    </div>`;
  }).join('');

  const w = window.open('', '_blank', 'width=940,height=720');
  if (!w) { toast('⚠️ Trình duyệt chặn cửa sổ in! Cô hãy cho phép Pop-up rồi bấm lại.'); return; }
  w.document.write(`<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Phiếu Mã PIN Lớp ${esc(cls)}</title>
    <style>
      @page { size: A4 portrait; margin: 9mm; }
      body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; color: #0F172A; }
      .top-bar { display:flex; justify-content:space-between; align-items:center; padding:8px 12px; background:#E0F2F1; border:1px solid #004D40; border-radius:8px; margin-bottom:10px; }
      .grid { display:grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
      .slip { border: 1.5px dashed #004D40; border-radius: 7px; padding: 7px 8px; break-inside: avoid; page-break-inside: avoid; }
      .sh { font-size: 9.5px; font-weight: 800; color: #004D40; text-transform: uppercase; letter-spacing: 0.3px; }
      .sn { font-size: 12px; font-weight: 800; margin: 3px 0 4px; color: #1E293B; }
      .sp { font-size: 11px; font-weight: 700; color: #334155; background: #FEF3C7; border: 1px solid #D97706; border-radius: 5px; padding: 3px 6px; text-align: center; }
      .sp span { font-family: 'Consolas', monospace; font-size: 17px; font-weight: 900; letter-spacing: 4px; color: #B91C1C; }
      .sf { font-size: 8.5px; color: #64748B; margin-top: 4px; line-height: 1.25; }
      @media print { .top-bar { display: none !important; } }
    </style></head><body>
    <div class="top-bar">
      <b>🖨️ PHIẾU CẮT PHÁT MÃ PIN 4 SỐ – LỚP ${esc(cls)} (${obj.names.length} HS)</b>
      <button onclick="window.print()" style="background:#004D40; color:#fff; border:none; padding:6px 14px; border-radius:7px; font-weight:700; cursor:pointer;">🖨️ In ngay A4</button>
    </div>
    <div class="grid">${cards}</div>
  </body></html>`);
  w.document.close();
}
async function syncAllRosterVerifyIndexes() {
  const entries = Object.entries(teacherCache.rosters || {});
  if (!entries.length) { toast('⚠️ Chưa có danh sách lớp nào!'); return; }
  let okCnt = 0;
  for (const [cls, obj] of entries) {
    if (!obj?.names?.length) continue;
    try {
      const vp = buildZeroPiiVerifyPayload(cls, obj.names, { pins: obj.pins || {}, pinRequired: !!obj.pinRequired });
      await fbRequest(`roster_verify/${encodeURIComponent(cls)}`, 'PUT', vp, true);
      rosterVerifyCache[cls] = vp; obj._synced = 'cloud'; okCnt++;
    } catch {}
  }
  toast(okCnt > 0 ? `🛡️ Đã đồng bộ mã kiểm chứng SHA-256 cho ${okCnt}/${entries.length} lớp!` : '❌ Chưa ghi được nhánh roster_verify — Publish Firebase Rules v3 trước nhé!');
  renderTeacherRoster();
}
async function clearClassRoster() {
  const cls = getActiveRosterClass();
  if (!cls || !teacherCache.rosters?.[cls]) { toast('Lớp này chưa có danh sách để xóa.'); return; }
  if (!(await uiConfirm(`Xóa toàn bộ danh sách sĩ số của lớp ${cls}?`, { danger: true, okText: 'Xóa danh sách' }))) return;
  delete teacherCache.rosters[cls]; saveLocalRosters(teacherCache.rosters);
  try {
    await fbRequest(`rosters/${encodeURIComponent(cls)}`, 'DELETE', null, true);
    await fbRequest(`roster_verify/${encodeURIComponent(cls)}`, 'DELETE', null, true);
    delete rosterVerifyCache[cls];
  } catch {}
  document.getElementById('tRosterInput').value = '';
  populateRosterClassSelect(); renderTeacherRoster(); toast(`🗑️ Đã xóa danh sách lớp ${cls}.`);
}
async function quickAddRosterStudent(prefillName = '') {
  const cls = getActiveRosterClass();
  if (!cls) { toast('⚠️ Chọn lớp trước khi thêm học sinh!'); return; }
  const nm = prefillName || await uiPrompt(`Nhập Họ và tên học sinh cần bổ sung vào lớp ${cls}:`, '', { title: '➕ Bổ sung học sinh vào sổ lớp' });
  if (!nm || !nm.trim()) return;
  const curNames = [...(teacherCache.rosters?.[cls]?.names || [])];
  const cleaned = cleanRosterLine(nm);
  if (!cleaned) return;
  if (curNames.some(x => normStudentName(x) === normStudentName(cleaned))) { toast(`ℹ️ "${cleaned}" đã có trong sổ lớp ${cls}.`); return; }
  curNames.push(cleaned); saveClassRoster(curNames);
}
async function removeRosterStudentAt(idx) {
  const cls = getActiveRosterClass();
  const curNames = [...(teacherCache.rosters?.[cls]?.names || [])];
  const target = curNames[idx];
  if (!target || !(await uiConfirm(`Xóa "${target}" khỏi danh sách lớp ${cls}?`, { danger: true, okText: 'Xóa khỏi sổ' }))) return;
  curNames.splice(idx, 1);
  if (!curNames.length) clearClassRoster(); else saveClassRoster(curNames);
}
function computeRosterAttendance(cls) {
  const rosterObj = teacherCache.rosters?.[cls], names = rosterObj?.names || [];
  const activityMap = {};
  teacherCache.students.filter(s => (s.cls || '').toUpperCase() === cls).forEach(s => {
    const k = normStudentName(s.name); if (!k) return;
    activityMap[k] = { actualName: s.name, xp: Number(s.xp||0), streak: Number(s.streak||1), solvedCount: Number(s.solvedCount||0), flashMastered: Number(s.flashMastered||0), bestExam: Number(s.bestExam||0), updatedAt: s.updatedAt||'', subs: [] };
  });
  teacherCache.submissions.filter(sb => (sb.studentClass || '').toUpperCase() === cls).forEach(sb => {
    const k = normStudentName(sb.studentName); if (!k) return;
    if (!activityMap[k]) activityMap[k] = { actualName: sb.studentName, xp: 0, streak: 1, solvedCount: 0, flashMastered: 0, bestExam: 0, updatedAt: sb.submittedAt||'', subs: [] };
    activityMap[k].subs.push(sb);
    const sc = Number(sb.score||0); if (sc > activityMap[k].bestExam) activityMap[k].bestExam = sc;
    if (sb.submittedAt && (!activityMap[k].updatedAt || sb.submittedAt > activityMap[k].updatedAt)) activityMap[k].updatedAt = sb.submittedAt;
  });
  const matchedKeys = new Set();
  const records = names.map((nm, idx) => {
    const k = normStudentName(nm), act = activityMap[k] || null;
    if (act) matchedKeys.add(k);
    let status = 'NOT_STARTED';
    if (act) {
      if (act.subs.length > 0 || act.bestExam > 0) status = 'DONE_EXAM';
      else if (act.xp > 0 || act.solvedCount > 0 || act.flashMastered > 0 || act.updatedAt) status = 'PRACTICED';
    }
    return { idx, name: nm, status, solvedCount: act ? act.solvedCount : 0, xp: act ? act.xp : 0, streak: act ? act.streak : 0, attempts: act ? act.subs.length : 0, bestExam: act && (act.subs.length > 0 || act.bestExam > 0) ? act.bestExam : null, updatedAt: act ? act.updatedAt : '' };
  });
  const unmatched = Object.entries(activityMap).filter(([k]) => !matchedKeys.has(k)).map(([, v]) => v);
  return { cls, rosterObj, names, records, unmatched };
}
/* === V7.3 PROMAX: ASSIGNMENT / EXAM SUBMISSION ATTENDANCE ENGINE === */
function stripExamCodeSuffix(title) {
  return String(title || '').replace(/\s*\((?:MÃ\s*ĐỀ\s*)?(?:MĐ|MD)?\d{3,5}\)\s*$/i, '').trim();
}
function normExamTitleKey(title) {
  return stripExamCodeSuffix(title).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
}

function getRosterNamesCI(cls) {
  const cUp = normClassKey(cls);
  if (!cUp) return [];
  const direct = teacherCache.rosters?.[cUp]?.names;
  if (Array.isArray(direct)) return direct;
  const hit = Object.entries(teacherCache.rosters || {}).find(([k]) => normClassKey(k) === cUp);
  return Array.isArray(hit?.[1]?.names) ? hit[1].names : [];
}
function isNameInRosterCI(cls, stuNormKey) {
  if (!stuNormKey) return false;
  return getRosterNamesCI(cls).some(nm => normStudentName(nm) === stuNormKey);
}
function findMisfiledSubsForRosterStudent(targetCls, stuNormKey, candidateSubs, excludeSubIds = null) {
  const tc = normClassKey(targetCls);
  if (!stuNormKey || !Array.isArray(candidateSubs) || !candidateSubs.length) return [];
  const hits = candidateSubs.filter(sb => {
    if (!sb) return false;
    if (excludeSubIds && sb.subId && excludeSubIds.has(`${normClassKey(sb.cKey || sb.studentClass)}__${sb.subId}`)) return false;
    const sCls = normClassKey(sb.studentClass || sb.cKey);
    if (!sCls || sCls === tc) return false;
    if (normStudentName(sb.studentName) !== stuNormKey) return false;
    // Chỉ nhận diện là nộp nhầm lớp nếu tên HS KHÔNG nằm trong sổ lớp chính thức của lớp kia (VD: quên đổi khỏi 10A1)
    return !isNameInRosterCI(sCls, stuNormKey);
  });
  return hits.sort((a, b) => {
    const aDef = normClassKey(a.studentClass || a.cKey) === '10A1' ? 0 : 1;
    const bDef = normClassKey(b.studentClass || b.cKey) === '10A1' ? 0 : 1;
    return aDef - bDef;
  });
}
async function moveStudentSubmissionsToClass(fromCls, toCls, studentName) {
  const srcCls = normClassKey(fromCls);
  const dstCls = normClassKey(toCls);
  const targetNorm = normStudentName(studentName);
  if (!srcCls || !dstCls || srcCls === dstCls || !targetNorm) return;
  const ok = await uiConfirm(
    `Chuyển toàn bộ bài nộp của học sinh "${studentName}" từ lớp ${srcCls} sang đúng lớp ${dstCls} trên Firebase?\n\n(Thao tác giữ nguyên điểm, ảnh Tự luận và nhận xét GV; đồng thời xóa bản trùng ở ${srcCls}.)`,
    { title: '↪️ Chuyển bài nộp về đúng lớp', okText: `Chuyển về ${dstCls}` }
  );
  if (!ok) return;
  toast(`🔄 Đang chuyển bài nộp của ${studentName}: ${srcCls} → ${dstCls}...`);
  try {
    const subsToMove = (teacherCache.submissions || []).filter(sb =>
      normClassKey(sb.studentClass || sb.cKey) === srcCls && normStudentName(sb.studentName) === targetNorm
    );
    const dstKey = slugKey(dstCls).toUpperCase();
    for (const sb of subsToMove) {
      const oldCk = sb.cKey || srcCls;
      const sid = sb.subId || sb.id;
      if (!sid) continue;
      const cleanSub = { ...sb, studentClass: dstCls };
      delete cleanSub.cKey; delete cleanSub.subId; delete cleanSub._photosLoaded; delete cleanSub._annotatedMapCache;
      await fbRequest(`submissions/${encodeURIComponent(dstKey)}/${encodeURIComponent(sid)}`, 'PUT', cleanSub, true);
      // Di chuyển ảnh tự luận kèm theo (nếu có)
      const oldPhotos = await fbRequest(`essay_photos/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'GET', null, true).catch(() => null);
      if (oldPhotos) {
        await fbRequest(`essay_photos/${encodeURIComponent(dstKey)}/${encodeURIComponent(sid)}`, 'PUT', oldPhotos, true);
        await fbRequest(`essay_photos/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'DELETE', null, true).catch(() => {});
      }
      await fbRequest(`submissions/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'DELETE', null, true);
    }
    toast(`✅ Đã chuyển ${subsToMove.length} bài nộp của ${studentName} sang lớp ${dstCls}!`);
    await loadTeacherData();
  } catch (e) {
    toast('❌ Lỗi chuyển lớp trên Firebase: ' + e.message);
  }
}

function matchSubmissionToTarget(sb, targetVal) {
  if (!sb || !targetVal || targetVal === 'GENERAL') return true;
  if (targetVal.startsWith('ASSIGN:')) {
    const aid = targetVal.slice(7);
    const a = teacherCache.assignments?.[aid];
    if (sb.assignId && sb.assignId === aid) return true;
    if (sb.matrixId && sb.matrixId === aid) return true;
    if (!a) return false;
    const sbTitleNorm = normExamTitleKey(sb.examTitle || '');
    const aTitleNorm = normExamTitleKey(a.title || '');
    if (a.mode === 'MATRIX_BLUEPRINT') {
      return aTitleNorm && (sbTitleNorm === aTitleNorm || sbTitleNorm.startsWith(aTitleNorm));
    }
    if (/^OFF[1-5]$/.test(String(a.mode || ''))) {
      const num = String(a.mode).replace('OFF', '');
      const rawT = String(sb.examTitle || '');
      if (new RegExp(`(SỐ\\s*0?${num}\\b|MÃ\\s*10${num}\\b)`, 'i').test(rawT)) return true;
    }
    if (a.mode === 'MATRIX') {
      if (aTitleNorm && (sbTitleNorm === aTitleNorm || sbTitleNorm.startsWith(aTitleNorm))) return true;
      if (sbTitleNorm.includes('ngau nhien ma tran')) {
        const aTs = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const sTs = sb.submittedAt ? new Date(sb.submittedAt).getTime() : 0;
        if (!aTs || !sTs || sTs >= aTs - 3600000) return true;
      }
    }
    if (a.mode === 'CUSTOM') {
      if (aTitleNorm && (sbTitleNorm === aTitleNorm || sbTitleNorm.startsWith(aTitleNorm))) return true;
      if (Array.isArray(a.lessons) && a.lessons.length) {
        const mL = String(sb.examTitle || '').match(/\((L\d+(?:\s*\+\s*L\d+)*)\)/i);
        if (mL) {
          const sbL = mL[1].split('+').map(x => x.trim().toUpperCase()).sort().join('+');
          const aL = a.lessons.map(x => String(x).trim().toUpperCase()).sort().join('+');
          if (sbL === aL) return true;
        }
      }
    }
    if (aTitleNorm && sbTitleNorm === aTitleNorm) return true;
    return false;
  }
  if (targetVal.startsWith('TITLE:')) {
    const key = targetVal.slice(6);
    return normExamTitleKey(sb.examTitle || '') === key;
  }
  return false;
}

function countUniqueStudentsForTarget(targetVal, onlyClass = '') {
  const seen = new Set();
  const clsUp = String(onlyClass || '').trim().toUpperCase();
  (teacherCache.submissions || []).forEach(sb => {
    if (clsUp && (sb.studentClass || '').toUpperCase() !== clsUp) return;
    if (!matchSubmissionToTarget(sb, targetVal)) return;
    const k = `${(sb.studentClass || '').toUpperCase()}__${normStudentName(sb.studentName)}`;
    seen.add(k);
  });
  return seen.size;
}

function getRosterTargetMeta(targetVal) {
  if (!targetVal || targetVal === 'GENERAL') return { mode: 'GENERAL', title: 'Tổng hợp Luyện tập & Thi thử chung', assignObj: null, due: '', link: '' };
  if (targetVal.startsWith('ASSIGN:')) {
    const aid = targetVal.slice(7);
    const a = teacherCache.assignments?.[aid] || null;
    const baseUrl = window.location.href.split('?')[0];
    return {
      mode: 'ASSIGN',
      id: aid,
      title: a?.title || `Nhiệm vụ ${aid}`,
      assignObj: a,
      cls: a?.cls || '',
      due: a?.due || '',
      link: `${baseUrl}?assign=${encodeURIComponent(aid)}`
    };
  }
  if (targetVal.startsWith('TITLE:')) {
    const key = targetVal.slice(6);
    const sample = (teacherCache.submissions || []).find(sb => normExamTitleKey(sb.examTitle || '') === key);
    return {
      mode: 'TITLE',
      id: key,
      title: stripExamCodeSuffix(sample?.examTitle || key),
      assignObj: null,
      cls: '',
      due: '',
      link: window.location.href.split('?')[0]
    };
  }
  return { mode: 'GENERAL', title: 'Tổng hợp Luyện tập & Thi thử chung', assignObj: null, due: '', link: '' };
}

function populateRosterAssignSelect(forceVal = null) {
  const sel = document.getElementById('tRosterAssignSelect');
  if (!sel) return;
  const prev = forceVal !== null ? forceVal : (sel.value || 'GENERAL');
  const assigns = Object.values(teacherCache.assignments || {}).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  let optHtml = `<option value="GENERAL">📊 Tổng hợp Luyện tập &amp; Thi thử chung của lớp</option>`;
  if (assigns.length) {
    optHtml += `<optgroup label="📤 Đề / Nhiệm vụ cô giao trên Firebase (${assigns.length})">`;
    assigns.forEach(a => {
      const val = 'ASSIGN:' + a.id;
      const cnt = countUniqueStudentsForTarget(val);
      const tag = a.mode === 'MATRIX_BLUEPRINT' ? '📐 Ma trận' : (a.mode || 'Đề giao');
      optHtml += `<option value="${esc(val)}">${esc(tag)} • [${esc(a.cls || 'Khối 10')}] ${esc(a.title)}${a.due ? ' (Hạn: ' + esc(a.due) + ')' : ''} — ${cnt} HS đã nộp</option>`;
    });
    optHtml += `</optgroup>`;
  }

  // Distinct submitted exam titles (for Official exams 101-105 / Random / etc.)
  const titleMap = {};
  (teacherCache.submissions || []).forEach(sb => {
    const cleanT = stripExamCodeSuffix(sb.examTitle || '');
    const key = normExamTitleKey(cleanT);
    if (!key) return;
    if (!titleMap[key]) titleMap[key] = cleanT;
  });
  const extraTitles = Object.entries(titleMap);
  if (extraTitles.length) {
    optHtml += `<optgroup label="📝 Điểm danh nhanh theo tên Đề thi đã có HS nộp (${extraTitles.length})">`;
    extraTitles.forEach(([k, label]) => {
      const val = 'TITLE:' + k;
      const cnt = countUniqueStudentsForTarget(val);
      optHtml += `<option value="${esc(val)}">📄 ${esc(label)} — ${cnt} HS đã nộp</option>`;
    });
    optHtml += `</optgroup>`;
  }

  sel.innerHTML = optHtml;
  const hasPrev = [...sel.options].some(o => o.value === prev);
  sel.value = hasPrev ? prev : 'GENERAL';
}

function onRosterAssignTargetChange() {
  const stSel = document.getElementById('tRosterStatusFilter');
  if (stSel) stSel.value = 'ALL';
  renderTeacherRoster();
}

function openAssignmentAttendance(assignId, targetCls = '') {
  switchTeacherSub('roster');
  const clsClean = String(targetCls || '').trim().toUpperCase();
  const isSpecificCls = clsClean && !/^(KHỐI|KHOI|ALL|TẤT CẢ|TAT CA)/.test(clsClean) && !clsClean.includes(',') && !clsClean.includes(' ');
  const cSel = document.getElementById('tRosterClassSelect');
  const cCust = document.getElementById('tRosterClassCustom');
  if (cSel) {
    if (isSpecificCls) {
      if ([...cSel.options].some(o => o.value === clsClean)) {
        cSel.value = clsClean;
        if (cCust) cCust.style.display = 'none';
      } else {
        cSel.value = 'CUSTOM';
        if (cCust) { cCust.style.display = 'inline-block'; cCust.value = clsClean; }
      }
    } else if (/^(KHỐI|KHOI|ALL|TẤT CẢ|TAT CA)/.test(clsClean)) {
      cSel.value = 'ALL_CLASSES';
      if (cCust) cCust.style.display = 'none';
    }
  }
  populateRosterAssignSelect('ASSIGN:' + assignId);
  const stSel = document.getElementById('tRosterStatusFilter');
  if (stSel) stSel.value = 'ALL';
  renderTeacherRoster();
  toast('📋 Đã mở bảng điểm danh HS đã/chưa nộp cho đề giao này!');
}

function isSubmissionLate(sb, dueStr) {
  if (!dueStr || !sb?.submittedAt) return false;
  const deadline = new Date(`${dueStr}T23:59:59`).getTime();
  const subTs = new Date(sb.submittedAt).getTime();
  return Number.isFinite(deadline) && Number.isFinite(subTs) && subTs > deadline;
}

function computeAssignmentAttendance(cls, targetVal) {
  const clsNorm = normClassKey(cls);
  const rosterObj = teacherCache.rosters?.[clsNorm] || Object.entries(teacherCache.rosters || {}).find(([k]) => normClassKey(k) === clsNorm)?.[1] || null;
  const names = rosterObj?.names || [];
  const meta = getRosterTargetMeta(targetVal);

  const allTargetSubs = (teacherCache.submissions || []).filter(sb => matchSubmissionToTarget(sb, targetVal));
  const subMap = {};
  allTargetSubs
    .filter(sb => normClassKey(sb.studentClass || sb.cKey) === clsNorm)
    .forEach(sb => {
      const k = normStudentName(sb.studentName);
      if (!k) return;
      if (!subMap[k]) subMap[k] = { actualName: sb.studentName, subs: [], misfiledFrom: '' };
      subMap[k].subs.push(sb);
    });

  const summarizeSubs = (arr) => {
    const sortedByTime = arr.slice().sort((a, b) => new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0));
    const firstSub = sortedByTime[0];
    const latestSub = sortedByTime[sortedByTime.length - 1];
    const bestSub = arr.slice().sort((a, b) => (Number(b.score || 0) - Number(a.score || 0)) || (new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0)))[0];
    const late = meta.due ? isSubmissionLate(firstSub, meta.due) : false;
    const hasPendingEssay = arr.some(s => (s.reviewStatus === 'PENDING_TEACHER' || s.reviewStatus === 'AI_GRADED_PENDING_TEACHER') && (s.essayData || []).some(e => e.photoCount > 0 || e.draft));
    const codes = [...new Set(arr.map(s => s.examCode).filter(Boolean))];
    const rawInt = (latestSub?.teacherExcused?.excused) ? 100 : (typeof latestSub?.integrityScore === 'number' ? latestSub.integrityScore : computeIntegrityScoreFromEvents(latestSub?.integrityEvents || [], { examOnly: true }));
    return {
      attempts: arr.length,
      bestScore: Number(bestSub?.score || 0),
      bestSub,
      latestSub,
      firstSub,
      late,
      hasPendingEssay,
      codes,
      integrityScore: rawInt,
      submittedAt: latestSub?.submittedAt || ''
    };
  };

  const matchedKeys = new Set();
  const records = names.map((nm, idx) => {
    const k = normStudentName(nm);
    let hit = subMap[k] || null;
    let misfiledFrom = '';
    if (hit) {
      matchedKeys.add(k);
    } else {
      const misSubs = findMisfiledSubsForRosterStudent(clsNorm, k, allTargetSubs);
      if (misSubs.length) {
        hit = { actualName: misSubs[0].studentName, subs: misSubs };
        misfiledFrom = normClassKey(misSubs[0].studentClass || misSubs[0].cKey);
      }
    }
    if (!hit) {
      return {
        idx, name: nm, status: 'NOT_SUBMITTED', misfiledFrom: '',
        attempts: 0, bestScore: null, bestSub: null, latestSub: null,
        late: false, hasPendingEssay: false, codes: [], integrityScore: null, submittedAt: ''
      };
    }
    const sm = summarizeSubs(hit.subs);
    return {
      idx, name: nm, misfiledFrom,
      status: sm.late ? 'SUBMITTED_LATE' : 'SUBMITTED_ONTIME',
      ...sm
    };
  });

  const unmatched = Object.entries(subMap)
    .filter(([k]) => !matchedKeys.has(k))
    .map(([, v]) => ({ actualName: v.actualName, ...summarizeSubs(v.subs) }));

  return { cls, rosterObj, names, meta, records, unmatched };
}

function syncRosterStatusFilterOptions(isAssignMode) {
  const sel = document.getElementById('tRosterStatusFilter');
  const lbl = document.getElementById('tRosterStatusFilterLbl');
  if (!sel) return;
  const curMode = sel.dataset.mode || 'GENERAL';
  const nextMode = isAssignMode ? 'ASSIGN' : 'GENERAL';
  if (curMode === nextMode) return;
  sel.dataset.mode = nextMode;
  if (isAssignMode) {
    if (lbl) lbl.textContent = 'Lọc theo trạng thái nộp đề giao';
    sel.innerHTML = `
      <option value="ALL">Tất cả sĩ số lớp</option>
      <option value="NOT_SUBMITTED">🔴 Chưa nộp đề này</option>
      <option value="SUBMITTED">🟢 Đã nộp đề này (Tất cả)</option>
      <option value="LATE">⏰ Nộp muộn (sau hạn)</option>
      <option value="PENDING_ESSAY">⏳ Đã nộp – Chờ GV chấm Tự luận</option>
    `;
  } else {
    if (lbl) lbl.textContent = 'Lọc theo trạng thái luyện tập';
    sel.innerHTML = `
      <option value="ALL">Tất cả sĩ số lớp</option>
      <option value="NOT_STARTED">🔴 Chưa vào luyện tập</option>
      <option value="PRACTICED">🟡 Đã vào luyện tập (chưa thi 45p)</option>
      <option value="DONE_EXAM">🟢 Đã thi thử 45p &amp; luyện tập</option>
      <option value="NO_EXAM">⚠️ Chưa nộp bài thi thử 45p (🔴 + 🟡)</option>
    `;
  }
}

function renderTeacherRoster() {
  populateRosterAssignSelect();
  const targetVal = document.getElementById('tRosterAssignSelect')?.value || 'GENERAL';
  const isAssignMode = targetVal !== 'GENERAL';
  syncRosterStatusFilterOptions(isAssignMode);

  const cls = getActiveRosterClass();
  const stFilter = document.getElementById('tRosterStatusFilter')?.value || 'ALL';
  const kw = (document.getElementById('tRosterSearch')?.value || '').trim().toLowerCase();
  if (cls === 'ALL_CLASSES') {
    renderGradeWideRosterMatrix(targetVal, isAssignMode, kw);
    return;
  }
  const thead = document.getElementById('tRosterTableHead');
  const actionBar = document.getElementById('tRosterActionBar');
  const metaBox = document.getElementById('tRosterAssignMeta');

  // Update Teacher PIN Control Panel for active single class
  const _curRosObj = teacherCache.rosters?.[cls];
  const _curPinsMap = _curRosObj?.pins || {};
  const _pinPanel = document.getElementById('tRosterPinPanel');
  if (_pinPanel) {
    if (_curRosObj?.names?.length) {
      _pinPanel.style.display = 'block';
      const issuedCnt = _curRosObj.names.filter(nm => /^\d{4}$/.test(String(_curPinsMap[normStudentName(nm)] || ''))).length;
      const isReq = !!_curRosObj.pinRequired;
      const stTag = document.getElementById('tRosterPinStatusTag');
      if (stTag) {
        stTag.className = isReq ? 'tag t-essay' : 'tag t-err';
        stTag.textContent = isReq ? `🔒 ĐANG BẬT (${issuedCnt}/${_curRosObj.names.length} HS có PIN)` : `🔓 ĐANG TẮT (${issuedCnt}/${_curRosObj.names.length} HS có PIN)`;
      }
      const togBtn = document.getElementById('tBtnTogglePinReq');
      if (togBtn) {
        togBtn.textContent = isReq ? '🔓 Tắt bắt buộc PIN lớp này' : '🔒 Bật bắt buộc PIN khi Thi thử 45p';
        togBtn.className = isReq ? 'btn btn-amber btn-sm' : 'btn btn-indigo btn-sm';
      }
      const revBtn = document.getElementById('tBtnRevealPins');
      if (revBtn) revBtn.textContent = _teacherShowPins ? '🙈 Ẩn cột PIN (An toàn chiếu TV)' : '👁️ Hiện cột PIN';
    } else {
      _pinPanel.style.display = 'none';
    }
  }
  const renderPinBadgeForRow = (nm, idx) => {
    const p = _curPinsMap[normStudentName(nm)];
    if (!p || !/^\d{4}$/.test(String(p))) return '';
    return ` <span class="pin-chip" title="${_teacherShowPins ? 'Mã PIN 4 số cá nhân' : 'Đang ẩn – bấm Hiện cột PIN để xem'}">🔐 ${_teacherShowPins ? esc(p) : '••••'}</span>` +
      ` <button type="button" class="btn btn-ghost btn-sm" style="padding:0 5px; font-size:10.5px; line-height:1.4;" onclick="regenerateSingleStudentPin(${idx})" title="Cấp lại Mã PIN mới cho em này">🔄</button>`;
  };

  if (!isAssignMode) {
    if (metaBox) metaBox.innerHTML = `📌 Đang xem điểm danh tổng hợp toàn bộ hoạt động lớp <b>${esc(cls)}</b>`;
    if (thead) thead.innerHTML = `<tr><th>STT</th><th>Họ và tên (Theo sổ lớp)</th><th>Trạng thái</th><th>Câu chinh phục</th><th>Tổng XP / Streak</th><th>Lượt thi / Cao nhất</th><th>Cập nhật gần nhất</th><th>Thao tác</th></tr>`;
    if (actionBar) actionBar.innerHTML = `
      <button class="btn btn-indigo btn-sm" onclick="openGradebookPdfModal('${esc(cls).replace(/'/g, "\\'")}')">🖨️ In PDF Sổ điểm nhiều cột</button>
      <button class="btn btn-danger btn-sm" onclick="copyRosterReminder('NOT_STARTED')">📋 Copy DS chưa vào (Zalo)</button>
      <button class="btn btn-amber btn-sm" onclick="copyRosterReminder('NO_EXAM')">📋 Copy DS chưa thi 45p (Zalo)</button>
      <button class="btn btn-emerald btn-sm" onclick="exportRosterAttendanceCSV()">📥 Xuất Excel Điểm danh (.CSV)</button>
    `;

    const { rosterObj, names, records, unmatched } = computeRosterAttendance(cls);
    const ta = document.getElementById('tRosterInput'); if (ta && document.activeElement !== ta) ta.value = names.join('\n');
    const det = document.getElementById('tRosterEditorDetails'); if (det && !names.length) det.open = true;

    const total = records.length, doneExam = records.filter(r => r.status === 'DONE_EXAM').length;
    const practiced = records.filter(r => r.status === 'PRACTICED').length, notStarted = records.filter(r => r.status === 'NOT_STARTED').length;
    const activeCnt = doneExam + practiced, activePct = total ? Math.round(activeCnt * 100 / total) : 0;

    document.getElementById('tRosterKpis').innerHTML = `
      <div class="kpi"><div class="k-lbl">Sĩ số lớp ${esc(cls)}</div><div class="k-val">${total}</div><div class="k-sub">${total ? 'Đã nạp danh sách lớp' : 'Chưa nhập danh sách lớp'}</div></div>
      <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">🟢 Đã thi thử &amp; luyện</div><div class="k-val" style="color:var(--emerald)">${doneExam}</div><div class="k-sub">${total ? Math.round(doneExam*100/total) : 0}% sĩ số lớp</div></div>
      <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">🟡 Mới luyện (chưa thi)</div><div class="k-val" style="color:var(--amber)">${practiced}</div><div class="k-sub">Đã có XP / luyện câu</div></div>
      <div class="kpi" style="border-top-color:var(--danger)"><div class="k-lbl">🔴 Chưa vào luyện tập</div><div class="k-val" style="color:var(--danger)">${notStarted}</div><div class="k-sub">${total ? Math.round(notStarted*100/total) : 0}% cần nhắc nhở</div></div>
    `;
    document.getElementById('tRosterProgLbl').textContent = `Tiến độ tham gia luyện tập lớp ${cls}: ${activeCnt}/${total} HS (${activePct}%)`;
    document.getElementById('tRosterProgFill').style.width = activePct + '%';
    document.getElementById('tRosterSyncBadge').textContent = !rosterObj ? '⚠️ Chưa có danh sách cho lớp này'
      : (rosterObj._synced === 'local' ? '💾 Đang lưu cục bộ (Publish Rules v3 để lên Cloud)' : `☁️ Cập nhật: ${new Date(rosterObj.updatedAt).toLocaleString('vi-VN')}`);

    const filtered = records.filter(r => {
      if (stFilter === 'NOT_STARTED' && r.status !== 'NOT_STARTED') return false;
      if (stFilter === 'PRACTICED' && r.status !== 'PRACTICED') return false;
      if (stFilter === 'DONE_EXAM' && r.status !== 'DONE_EXAM') return false;
      if (stFilter === 'NO_EXAM' && r.status === 'DONE_EXAM') return false;
      if (kw && !r.name.toLowerCase().includes(kw) && !normStudentName(r.name).includes(normStudentName(kw))) return false;
      return true;
    });
    document.getElementById('tRosterSummaryHint').textContent = `Đang hiện ${filtered.length} / ${total} học sinh`;
    const tbody = document.getElementById('tRosterTableBody');
    if (!total) tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:26px; color:var(--muted);">📋 Lớp <b>${esc(cls)}</b> chưa có danh sách học sinh.</td></tr>`;
    else if (!filtered.length) tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--muted);">🎉 Không có học sinh nào khớp bộ lọc trạng thái này!</td></tr>`;
    else {
      tbody.innerHTML = filtered.map(r => {
        const badge = r.status === 'DONE_EXAM' ? `<span class="tag t-essay">🟢 Đã thi &amp; luyện</span>`
          : (r.status === 'PRACTICED' ? `<span class="tag t-TH">🟡 Đã vào luyện tập</span>` : `<span class="tag t-VD">🔴 Chưa vào luyện</span>`);
        const timeStr = r.updatedAt ? new Date(r.updatedAt).toLocaleString('vi-VN', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '—';
        return `<tr style="${r.status==='NOT_STARTED' ? 'background:rgba(220,38,38,0.04);' : ''}">
          <td>${r.idx + 1}</td><td><b>${esc(r.name)}</b>${renderPinBadgeForRow(r.name, r.idx)}</td><td>${badge}</td>
          <td>${r.status === 'NOT_STARTED' ? '—' : `<b>${r.solvedCount}</b> / ${QUESTIONS.length}`}</td>
          <td>${r.status === 'NOT_STARTED' ? '—' : `${r.xp} XP • 🔥${r.streak}`}</td>
          <td>${r.bestExam !== null ? `<b>${r.attempts || 1} lượt</b> • <b style="color:var(--primary);">${r.bestExam.toFixed(2)}đ</b>` : '—'}</td>
          <td style="font-size:12px; color:var(--muted);">${timeStr}</td>
          <td><button class="btn btn-ghost btn-sm" onclick="removeRosterStudentAt(${r.idx})" title="Xóa khỏi danh sách lớp">✕</button></td>
        </tr>`;
      }).join('');
    }
    const unBox = document.getElementById('tRosterUnmatchedBox');
    if (unmatched.length) {
      const missingNames = records.filter(r => r.status === 'NOT_STARTED').map(r => r.name);
      unBox.style.display = 'block';
      unBox.innerHTML = `<div style="font-weight:800; color:var(--amber); margin-bottom:6px;">⚠️ Phát hiện ${unmatched.length} học sinh đã vào học lớp ${esc(cls)} nhưng tên chưa khớp Sổ danh sách:</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">${unmatched.map(u => {
          const sug = findBestRosterSuggestion(u.actualName, missingNames);
          const safeWrong = esc(u.actualName).replace(/'/g, "\\'"), safeSug = sug ? esc(sug).replace(/'/g, "\\'") : '', safeCls = esc(cls).replace(/'/g, "\\'");
          return `<span style="background:var(--surface); border:1px solid var(--border); padding:5px 10px; border-radius:9px; font-size:12.5px; display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <b>${esc(u.actualName)}</b> (${u.xp} XP${u.subs.length ? `, ${u.bestExam.toFixed(2)}đ` : ''})
            ${sug ? `<button class="btn btn-emerald btn-sm" style="padding:2px 8px; font-size:11px;" onclick="repairStudentTypoToRoster('${safeCls}','${safeWrong}','${safeSug}')">🔗 Ghép về: ${esc(sug)}</button>` : ''}
            <button class="btn btn-primary btn-sm" style="padding:2px 7px; font-size:11px;" onclick="openTeacherRenameModal({ oldName:'${safeWrong}', oldCls:'${safeCls}' })">✏️ Sửa tên</button>
            <button class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px;" onclick="quickAddRosterStudent('${safeWrong}')">+ Thêm vào sổ</button>
          </span>`;
        }).join('')}</div>`;
    } else unBox.style.display = 'none';
    return;
  }

  /* ===== ASSIGNMENT / EXAM SUBMISSION ATTENDANCE MODE ===== */
  const { rosterObj, names, meta, records, unmatched } = computeAssignmentAttendance(cls, targetVal);
  const ta = document.getElementById('tRosterInput'); if (ta && document.activeElement !== ta) ta.value = names.join('\n');
  const det = document.getElementById('tRosterEditorDetails'); if (det && names.length) det.open = false;

  const total = records.length;
  const submittedCnt = records.filter(r => r.status !== 'NOT_SUBMITTED').length;
  const onTimeCnt = records.filter(r => r.status === 'SUBMITTED_ONTIME').length;
  const lateCnt = records.filter(r => r.status === 'SUBMITTED_LATE').length;
  const missingCnt = records.filter(r => r.status === 'NOT_SUBMITTED').length;
  const pendingEssayCnt = records.filter(r => r.hasPendingEssay).length;
  const subPct = total ? Math.round(submittedCnt * 100 / total) : 0;

  if (metaBox) {
    metaBox.innerHTML = `${meta.due ? `⏰ Hạn nộp: <b>${esc(meta.due)}</b> • ` : ''}${meta.link && meta.mode === 'ASSIGN' ? `<button type="button" class="btn btn-outline btn-sm" style="padding:3px 9px; font-size:11.5px;" onclick="copyText('${esc(meta.link)}')">🔗 Copy Link bài giao</button>` : ''}`;
  }
  if (thead) thead.innerHTML = `<tr><th>STT</th><th>Họ và tên (Theo sổ lớp)</th><th>Trạng thái nộp bài</th><th>Lượt / Mã đề</th><th>Điểm cao nhất</th><th class="t-col-integrity">🛡️ Trung thực</th><th>Giờ nộp gần nhất</th><th>Thao tác</th></tr>`;
  if (actionBar) actionBar.innerHTML = `
    <button class="btn btn-primary btn-sm" style="background:#00695C;" onclick="printTargetFeedbackPDF('${escJsAttr(targetVal)}','${escJsAttr(cls)}')">🖨️ In PDF kèm nhận xét GV</button>
    <button class="btn btn-indigo btn-sm" onclick="openGradebookPdfModal('${escJsAttr(cls)}')">🖨️ In PDF Sổ điểm nhiều cột</button>
    <button class="btn btn-danger btn-sm" onclick="copyRosterReminder('ASSIGN_MISSING')">📋 Copy DS CHƯA NỘP bài này (Zalo)</button>
    <button class="btn btn-primary btn-sm" onclick="copyRosterReminder('ASSIGN_DONE')">✅ Copy DS ĐÃ NỘP + Điểm (Zalo)</button>
    <button class="btn btn-emerald btn-sm" onclick="exportRosterAttendanceCSV()">📥 Xuất Excel Đề này (.CSV)</button>
  `;

  document.getElementById('tRosterKpis').innerHTML = `
    <div class="kpi"><div class="k-lbl">Sĩ số lớp ${esc(cls)}</div><div class="k-val">${total}</div><div class="k-sub">${total ? 'Đã nạp danh sách lớp' : `${unmatched.length} HS nộp (chưa nhập sổ lớp)`}</div></div>
    <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">🟢 Đã nộp bài này</div><div class="k-val" style="color:var(--emerald)">${submittedCnt}</div><div class="k-sub">${total ? `${subPct}% sĩ số • Đúng hạn: ${onTimeCnt}` : 'Nhập sổ lớp để tính %'}</div></div>
    <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">${meta.due ? '⏰ Nộp muộn / Chờ chấm' : '⏳ Chờ GV chấm Tự luận'}</div><div class="k-val" style="color:var(--amber)">${meta.due ? `${lateCnt} / ${pendingEssayCnt}` : pendingEssayCnt}</div><div class="k-sub">${meta.due ? `Muộn: ${lateCnt} • Chờ chấm TL: ${pendingEssayCnt}` : 'Bài có ảnh/nháp Tự luận'}</div></div>
    <div class="kpi" style="border-top-color:var(--danger)"><div class="k-lbl">🔴 Chưa nộp bài này</div><div class="k-val" style="color:var(--danger)">${missingCnt}</div><div class="k-sub">${total ? Math.round(missingCnt*100/total) : 0}% sĩ số cần nhắc Zalo</div></div>
  `;
  document.getElementById('tRosterProgLbl').textContent = `Tiến độ nộp "${meta.title}" – Lớp ${cls}: ${submittedCnt}/${total} HS (${subPct}%)`;
  document.getElementById('tRosterProgFill').style.width = subPct + '%';
  document.getElementById('tRosterSyncBadge').textContent = !rosterObj ? '⚠️ Nhập danh sách lớp để hiện đủ HS chưa nộp'
    : `☁️ Sổ lớp ${cls} (${names.length} HS) • Đã nộp: ${submittedCnt}/${total}`;

  const filtered = records.filter(r => {
    if (stFilter === 'NOT_SUBMITTED' && r.status !== 'NOT_SUBMITTED') return false;
    if (stFilter === 'SUBMITTED' && r.status === 'NOT_SUBMITTED') return false;
    if (stFilter === 'LATE' && r.status !== 'SUBMITTED_LATE') return false;
    if (stFilter === 'PENDING_ESSAY' && !r.hasPendingEssay) return false;
    if (kw && !r.name.toLowerCase().includes(kw) && !normStudentName(r.name).includes(normStudentName(kw))) return false;
    return true;
  });

  document.getElementById('tRosterSummaryHint').textContent = `Đang hiện ${filtered.length} / ${total} học sinh (Đề: ${meta.title})`;
  const tbody = document.getElementById('tRosterTableBody');

  if (!total) {
    if (unmatched.length) {
      tbody.innerHTML = unmatched.map((u, idx) => {
        const dtStr = u.submittedAt ? new Date(u.submittedAt).toLocaleString('vi-VN', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '—';
        const icls = u.integrityScore >= 90 ? 'int-good' : (u.integrityScore >= 60 ? 'int-warn' : 'int-bad');
        const safeSub = u.bestSub?.subId ? esc(u.bestSub.subId) : '';
        const safeCk = u.bestSub?.cKey ? esc(u.bestSub.cKey) : esc(cls);
        return `<tr>
          <td>${idx + 1}</td>
          <td><b>${esc(u.actualName)}</b> <span class="tag t-TH">Chưa có trong sổ</span></td>
          <td><span class="tag ${u.late ? 't-TH' : 't-essay'}">${u.late ? '⏰ Đã nộp (Muộn)' : '🟢 Đã nộp'}</span>${u.hasPendingEssay ? ' <span class="tag status-chip-pending">⏳ Chờ chấm TL</span>' : ''}</td>
          <td><b>${u.attempts} lượt</b>${u.codes.length ? `<div style="font-size:11px; color:var(--indigo);">${esc(u.codes.join(', '))}</div>` : ''}</td>
          <td><b style="color:var(--primary);">${u.bestScore.toFixed(2)}đ</b></td>
          <td class="t-col-integrity"><span class="int-pill ${icls}">${u.integrityScore}%</span></td>
          <td style="font-size:12px; color:var(--muted);">${dtStr}</td>
          <td>${safeSub ? `<button class="btn btn-outline btn-sm" onclick="openTeacherEssayModal('${safeCk}','${safeSub}')">📝 Xem bài</button>` : '—'}</td>
        </tr>`;
      }).join('');
    } else {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:26px; color:var(--muted);">📋 Lớp <b>${esc(cls)}</b> chưa có danh sách học sinh và chưa có bài nộp cho đề này. Cô hãy dán danh sách lớp ở khung trên để điểm danh đầy đủ!</td></tr>`;
    }
  } else if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding:24px; color:var(--muted);">🎉 Không có học sinh nào khớp bộ lọc trạng thái này!</td></tr>`;
  } else {
    tbody.innerHTML = filtered.map(r => {
      const badge = r.status === 'NOT_SUBMITTED'
        ? `<span class="tag t-VD">🔴 Chưa nộp</span>`
        : (r.status === 'SUBMITTED_LATE'
          ? `<span class="tag t-TH">⏰ Đã nộp (Muộn)</span>`
          : `<span class="tag t-essay">🟢 Đã nộp</span>`);
      const essayTag = r.hasPendingEssay ? ` <span class="tag status-chip-pending">⏳ Chờ chấm TL</span>` : '';
      const timeStr = r.submittedAt ? new Date(r.submittedAt).toLocaleString('vi-VN', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' }) : '—';
      const icls = r.integrityScore === null ? '' : (r.integrityScore >= 90 ? 'int-good' : (r.integrityScore >= 60 ? 'int-warn' : 'int-bad'));
      const rowKey = `${cls}__${slugKey(r.name)}`;
      const hasRow = !!_lastTeacherRowsMap?.[rowKey];
      const safeSub = r.bestSub?.subId ? esc(r.bestSub.subId) : '';
      const safeCk = r.bestSub?.cKey ? esc(r.bestSub.cKey) : esc(cls);
      const ptsDetail = r.bestSub ? `<div style="font-size:10.8px; color:var(--muted);">P1:${Number(r.bestSub.p1||0).toFixed(2)} • P2:${Number(r.bestSub.p2||0).toFixed(2)} • P3:${Number(r.bestSub.p3||0).toFixed(2)} • P4:${Number(r.bestSub.p4||0).toFixed(2)}</div>` : '';
      return `<tr style="${r.status==='NOT_SUBMITTED' ? 'background:rgba(220,38,38,0.045);' : ''}">
        <td>${r.idx + 1}</td>
        <td><b>${esc(r.name)}</b>${renderPinBadgeForRow(r.name, r.idx)}</td>
        <td>${badge}${essayTag}${r.misfiledFrom ? ` <span class="tag t-TH" title="HS quên đổi lớp nên bài nộp đang nằm ở lớp ${esc(r.misfiledFrom)}">⚠️ Nộp nhầm ${esc(r.misfiledFrom)}</span>` : ''}${r.bestSub?.pinVerified ? ' <span class="tag t-NB" title="Đã xác thực Mã PIN 4 số cá nhân">🔐 PIN✓</span>' : ''}</td>
        <td>${r.attempts ? `<b>${r.attempts} lượt</b>${r.codes.length ? `<div style="font-size:11px; color:var(--indigo); font-weight:700;">🔐 ${esc(r.codes.join(', '))}</div>` : ''}` : '—'}</td>
        <td>${r.bestScore !== null ? `<b style="color:var(--primary); font-size:14px;">${r.bestScore.toFixed(2)}đ</b>${ptsDetail}` : '—'}</td>
        <td class="t-col-integrity">${r.integrityScore !== null ? `<span class="int-pill ${icls}" ${hasRow ? `onclick="openIntegrityModal('${esc(rowKey)}')" title="Bấm xem biên bản trung thực"` : ''}>${r.integrityScore >= 90 ? '🟢' : (r.integrityScore >= 60 ? '🟡' : '🔴')} ${r.integrityScore}%</span>` : '—'}</td>
        <td style="font-size:12px; color:var(--muted);">${timeStr}</td>
        <td>
          <div class="btn-row" style="gap:4px;">
            ${r.misfiledFrom ? `<button class="btn btn-amber btn-sm" style="padding:3px 7px; font-size:11.2px;" onclick="moveStudentSubmissionsToClass('${escJsAttr(r.misfiledFrom)}','${escJsAttr(cls)}','${escJsAttr(r.name)}')" title="Chuyển hẳn bài nộp trên Firebase về đúng lớp ${esc(cls)}">↪️ Về ${esc(cls)}</button>` : ''}
            ${safeSub ? `<button class="btn btn-outline btn-sm" style="padding:3px 7px; font-size:11.5px;" onclick="openTeacherEssayModal('${escJsAttr(safeCk)}','${escJsAttr(safeSub)}')">${r.hasPendingEssay ? '📝 Chấm TL' : '👁️ Bài làm'}</button>` : ''}
            <button class="btn btn-ghost btn-sm" style="padding:3px 7px; font-size:11.5px;" onclick="removeRosterStudentAt(${r.idx})" title="Xóa khỏi danh sách lớp">✕</button>
          </div>
        </td>
      </tr>`;
    }).join('');
  }

  const unBox = document.getElementById('tRosterUnmatchedBox');
  if (total && unmatched.length) {
    const missingNames = records.filter(r => r.status === 'NOT_SUBMITTED').map(r => r.name);
    unBox.style.display = 'block';
    unBox.innerHTML = `<div style="font-weight:800; color:var(--amber); margin-bottom:6px;">⚠️ Phát hiện ${unmatched.length} học sinh đã nộp đề "${esc(meta.title)}" ở lớp ${esc(cls)} nhưng tên gõ chưa khớp Sổ danh sách:</div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">${unmatched.map(u => {
        const sug = findBestRosterSuggestion(u.actualName, missingNames);
        const safeWrong = esc(u.actualName).replace(/'/g, "\\'"), safeSug = sug ? esc(sug).replace(/'/g, "\\'") : '', safeCls = esc(cls).replace(/'/g, "\\'");
        return `<span style="background:var(--surface); border:1px solid var(--border); padding:5px 10px; border-radius:9px; font-size:12.5px; display:inline-flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <b>${esc(u.actualName)}</b> (${u.bestScore.toFixed(2)}đ • ${u.attempts} lượt)
          ${sug ? `<button class="btn btn-emerald btn-sm" style="padding:2px 8px; font-size:11px;" onclick="repairStudentTypoToRoster('${safeCls}','${safeWrong}','${safeSug}')">🔗 Ghép về: ${esc(sug)}</button>` : ''}
          <button class="btn btn-primary btn-sm" style="padding:2px 7px; font-size:11px;" onclick="openTeacherRenameModal({ oldName:'${safeWrong}', oldCls:'${safeCls}' })">✏️ Sửa tên</button>
          <button class="btn btn-outline btn-sm" style="padding:2px 7px; font-size:11px;" onclick="quickAddRosterStudent('${safeWrong}')">+ Thêm vào sổ</button>
        </span>`;
      }).join('')}</div>`;
  } else {
    unBox.style.display = 'none';
  }
}

function copyRosterReminder(mode) {
  const cls = getActiveRosterClass();
  const targetVal = document.getElementById('tRosterAssignSelect')?.value || 'GENERAL';
  if (mode === 'GRADE_SUMMARY' || mode === 'GRADE_MISSING') {
    const classes = getGradeWideRosterClasses();
    if (!classes.length) { toast('⚠️ Chưa có lớp nào nạp danh sách sĩ số!'); return; }
    const isAs = targetVal !== 'GENERAL';
    const meta = getRosterTargetMeta(targetVal);
    if (mode === 'GRADE_SUMMARY') {
      const lines = [`📊 BÁO CÁO TIẾN ĐỘ TOÀN KHỐI – VẬT LÍ 10`, `📝 Mục điểm danh: ${meta.title}${meta.due ? ` (Hạn: ${meta.due})` : ''}`];
      let tAll = 0, tDone = 0;
      classes.forEach(c => {
        if (isAs) {
          const { records } = computeAssignmentAttendance(c, targetVal);
          const done = records.filter(r => r.status !== 'NOT_SUBMITTED').length;
          tAll += records.length; tDone += done;
          lines.push(`• Lớp ${c}: ${done}/${records.length} HS đã nộp (${records.length ? Math.round(done*100/records.length) : 0}%) — Còn thiếu ${records.length - done} HS`);
        } else {
          const { records } = computeRosterAttendance(c);
          const act = records.filter(r => r.status !== 'NOT_STARTED').length;
          tAll += records.length; tDone += act;
          lines.push(`• Lớp ${c}: ${act}/${records.length} HS đã tham gia (${records.length ? Math.round(act*100/records.length) : 0}%)`);
        }
      });
      lines.push(`👉 TỔNG TOÀN KHỐI: ${tDone}/${tAll} HS (${tAll ? Math.round(tDone*100/tAll) : 0}%)`);
      copyText(lines.join('\n'));
      return;
    }
    const blocks = [`📌 DANH SÁCH CHƯA HOÀN THÀNH TOÀN KHỐI – VẬT LÍ 10\n📝 ${meta.title}${meta.due ? ` (Hạn: ${meta.due})` : ''}`];
    let totMiss = 0;
    classes.forEach(c => {
      const recs = isAs ? computeAssignmentAttendance(c, targetVal).records : computeRosterAttendance(c).records;
      const miss = isAs ? recs.filter(r => r.status === 'NOT_SUBMITTED') : recs.filter(r => r.status === 'NOT_STARTED');
      if (miss.length) {
        totMiss += miss.length;
        blocks.push(`\n🏫 Lớp ${c} (${miss.length}/${recs.length} HS):\n` + miss.map((r, i) => `  ${i + 1}. ${r.name}`).join('\n'));
      }
    });
    if (!totMiss) { toast('🎉 Tuyệt vời! 100% toàn khối đã hoàn thành!'); return; }
    if (meta.link && isAs) blocks.push(`\n🔗 Link làm bài: ${meta.link}`);
    copyText(blocks.join('\n'));
    return;
  }

  if (mode === 'ASSIGN_MISSING' || mode === 'ASSIGN_DONE') {
    const { meta, records } = computeAssignmentAttendance(cls, targetVal);
    if (!records.length) { toast(`⚠️ Lớp ${cls} chưa có danh sách học sinh trong sổ lớp!`); return; }
    if (mode === 'ASSIGN_MISSING') {
      const missing = records.filter(r => r.status === 'NOT_SUBMITTED');
      if (!missing.length) { toast(`🎉 Xuất sắc! 100% học sinh lớp ${cls} đã nộp bài "${meta.title}"!`); return; }
      const header = `📌 ĐIỂM DANH NỘP BÀI VẬT LÍ 10 – LỚP ${cls}\n📝 Đề/Nhiệm vụ: ${meta.title}` +
        (meta.due ? `\n⏰ Hạn hoàn thành: ${meta.due}` : '') +
        `\n📊 Đã nộp: ${records.length - missing.length}/${records.length} HS • Hiện còn ${missing.length} bạn CHƯA NỘP bài:`;
      const body = missing.map((r, i) => `${i + 1}. ${r.name}`).join('\n');
      const footer = meta.link ? `\n🔗 Link làm bài trực tiếp: ${meta.link}\nCác em tranh thủ hoàn thành và nộp bài sớm để cô chấm nhé! 🌻` : `\nCác em tranh thủ vào Web App hoàn thành và nộp bài sớm nhé! 🌻`;
      copyText(`${header}\n${body}${footer}`);
      return;
    }
    const done = records.filter(r => r.status !== 'NOT_SUBMITTED');
    if (!done.length) { toast(`ℹ️ Chưa có học sinh nào lớp ${cls} nộp bài này.`); return; }
    const header = `✅ DANH SÁCH ĐÃ NỘP BÀI VẬT LÍ 10 – LỚP ${cls} (${done.length}/${records.length} HS)\n📝 Đề/Nhiệm vụ: ${meta.title}`;
    const body = done.map((r, i) => `${i + 1}. ${r.name} — ${r.bestScore.toFixed(2)}đ${r.late ? ' (Nộp muộn)' : ''}${r.hasPendingEssay ? ' (Chờ GV chấm TL)' : ''}`).join('\n');
    copyText(`${header}\n${body}`);
    return;
  }

  const { records } = computeRosterAttendance(cls);
  if (!records.length) { toast('⚠️ Lớp này chưa có danh sách học sinh!'); return; }
  const target = mode === 'NOT_STARTED' ? records.filter(r => r.status === 'NOT_STARTED') : records.filter(r => r.status !== 'DONE_EXAM');
  if (!target.length) { toast(`🎉 Tuyệt vời! 100% học sinh lớp ${cls} đã hoàn thành!`); return; }
  const title = mode === 'NOT_STARTED'
    ? `📌 NHẮC NHỞ TỰ HỌC VẬT LÍ 10 – LỚP ${cls}\nHiện còn ${target.length}/${records.length} bạn CHƯA vào luyện tập trên Web App:`
    : `📌 NHẮC NHỞ THI THỬ VẬT LÍ 10 – LỚP ${cls}\nHiện còn ${target.length}/${records.length} bạn CHƯA hoàn thành bài Thi thử 45 phút:`;
  copyText(`${title}\n${target.map((r, i) => `${i + 1}. ${r.name}`).join('\n')}\nCác em tranh thủ vào ôn tập, làm bài và bấm "Đồng bộ GV" để cô ghi nhận tiến độ nhé! 🌻`);
}

function exportRosterAttendanceCSV() {
  const cls = getActiveRosterClass();
  const targetVal = document.getElementById('tRosterAssignSelect')?.value || 'GENERAL';
  if (cls === 'ALL_CLASSES') {
    const classes = getGradeWideRosterClasses();
    if (!classes.length) { toast('⚠️ Chưa có lớp nào nạp Sổ danh sách để xuất Excel!'); return; }
    const isAs = targetVal !== 'GENERAL';
    const meta = getRosterTargetMeta(targetVal);
    const lines = isAs
      ? [['Lop','STT','Ho va ten','De / Nhiem vu','Trang thai nop','So luot','Ma de','Diem cao nhat','Trung thuc (%)','Gio nop'].join(',')]
      : [['Lop','STT','Ho va ten','Trang thai','So cau chinh phuc','Tong XP','So luot thi','Diem cao nhat','Cap nhat gan nhat'].join(',')];
    const stMapAs = { SUBMITTED_ONTIME: 'Da nop dung han', SUBMITTED_LATE: 'Nop muon', NOT_SUBMITTED: 'Chua nop bai' };
    const stMapGen = { DONE_EXAM: 'Da thi thu & luyen tap', PRACTICED: 'Da vao luyen tap', NOT_STARTED: 'Chua vao luyen tap' };
    classes.forEach(c => {
      if (isAs) {
        computeAssignmentAttendance(c, targetVal).records.forEach(r => {
          lines.push([`"${c}"`, r.idx+1, `"${r.name.replace(/"/g,'""')}"`, `"${meta.title.replace(/"/g,'""')}"`, `"${stMapAs[r.status]}"`, r.attempts, `"${r.codes.join('; ')}"`, r.bestScore!==null?r.bestScore.toFixed(2):'', r.integrityScore!==null?r.integrityScore:'', `"${r.submittedAt?new Date(r.submittedAt).toLocaleString('vi-VN'):''}"`].join(','));
        });
      } else {
        computeRosterAttendance(c).records.forEach(r => {
          lines.push([`"${c}"`, r.idx+1, `"${r.name.replace(/"/g,'""')}"`, `"${stMapGen[r.status]}"`, r.solvedCount, r.xp, r.attempts, r.bestExam!==null?r.bestExam.toFixed(2):'', `"${r.updatedAt?new Date(r.updatedAt).toLocaleString('vi-VN'):''}"`].join(','));
        });
      }
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
    a.download = `Diem_Danh_Toan_Khoi_${slugKey(meta.title).slice(0,24) || 'VL10'}_${todayStr()}.csv`;
    a.click();
    toast(`📥 Đã xuất Excel điểm danh Toàn Khối (${classes.length} lớp)!`);
    return;
  }

  if (targetVal !== 'GENERAL') {
    const { meta, records } = computeAssignmentAttendance(cls, targetVal);
    if (!records.length) { toast(`⚠️ Lớp ${cls} chưa có danh sách học sinh để xuất Excel!`); return; }
    const stMap = { SUBMITTED_ONTIME: 'Da nop dung han', SUBMITTED_LATE: 'Nop muon (sau han)', NOT_SUBMITTED: 'Chua nop bai' };
    const lines = [['STT','Ho va ten','Lop','De / Nhiem vu','Trang thai nop','So luot','Ma de','Diem cao nhat','P1','P2','P3','P4','Trang thai Tu luan','Trung thuc (%)','Gio nop gan nhat'].join(',')];
    records.forEach(r => {
      const b = r.bestSub;
      const esSt = r.status === 'NOT_SUBMITTED' ? '' : (r.hasPendingEssay ? 'Cho GV cham TL' : 'Da hoan tat');
      lines.push([
        r.idx + 1,
        `"${r.name.replace(/"/g,'""')}"`,
        `"${cls}"`,
        `"${meta.title.replace(/"/g,'""')}"`,
        `"${stMap[r.status]}"`,
        r.attempts,
        `"${r.codes.join('; ')}"`,
        r.bestScore !== null ? r.bestScore.toFixed(2) : '',
        b ? Number(b.p1 || 0).toFixed(2) : '',
        b ? Number(b.p2 || 0).toFixed(2) : '',
        b ? Number(b.p3 || 0).toFixed(2) : '',
        b ? Number(b.p4 || 0).toFixed(2) : '',
        `"${esSt}"`,
        r.integrityScore !== null ? r.integrityScore : '',
        `"${r.submittedAt ? new Date(r.submittedAt).toLocaleString('vi-VN') : ''}"`
      ].join(','));
    });
    const safeFileTitle = slugKey(meta.title).slice(0, 32) || 'De_Giao';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
    a.download = `Diem_Danh_Nop_Bai_${cls}_${safeFileTitle}_${todayStr()}.csv`;
    a.click();
    toast(`📥 Đã xuất bảng điểm danh nộp bài "${meta.title}" lớp ${cls} (.CSV)!`);
    return;
  }

  const { records } = computeRosterAttendance(cls);
  if (!records.length) { toast('⚠️ Lớp này chưa có danh sách để xuất Excel!'); return; }
  const statusMap = { DONE_EXAM: 'Da thi thu & luyen tap', PRACTICED: 'Da vao luyen tap (chua thi)', NOT_STARTED: 'Chua vao luyen tap' };
  const lines = [['STT','Ho va ten','Lop','Trang thai','So cau chinh phuc','Tong XP','Chuoi ngay','So luot thi','Diem cao nhat','Cap nhat gan nhat'].join(',')];
  records.forEach(r => lines.push([r.idx + 1, `"${r.name.replace(/"/g,'""')}"`, `"${cls}"`, `"${statusMap[r.status]}"`, r.solvedCount, r.xp, r.streak, r.attempts, r.bestExam !== null ? r.bestExam.toFixed(2) : '', `"${r.updatedAt ? new Date(r.updatedAt).toLocaleString('vi-VN') : ''}"`].join(',')));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `Diem_Danh_Luyen_Tap_${cls}_${todayStr()}.csv`; a.click();
  toast(`📥 Đã xuất bảng điểm danh luyện tập lớp ${cls} (.CSV)!`);
}
function exportTeacherCSV() {
  const rows = buildTeacherRows();
  if (!rows.length) { toast('⚠️ Không có dữ liệu để xuất CSV!'); return; }
  const header = ['STT','Ho va ten','Lop','So luot thi','Diem lan 1','Diem cao nhat','Tien bo Delta','Diem trung thuc (%)','So canh bao','Tong roi tab (s)','Tong XP','Chuoi ngay','Ma xac thuc'];
  const lines = [header.join(',')];
  rows.forEach((r, i) => {
    lines.push([
      i+1, `"${r.name.replace(/"/g,'""')}"`, `"${r.cls}"`, r.attempts,
      r.first ?? '', r.best ?? '', r.delta, r.integrityScore, r.activeWarnCount ?? r.allEv.length, r.totalAway,
      r.xp, r.streak, `"${r.verifyCode}"`
    ].join(','));
  });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `Bang_Diem_Trung_Thuc_VL10_${todayStr()}.csv`; a.click();
  toast('📥 Đã xuất bảng điểm & chỉ số trung thực Excel (.CSV UTF-8 BOM)!');
}

function renderClassroomEssayAiConfigUI() {
  const chk = document.getElementById('cfgEssayAiEnabled');
  const pSel = document.getElementById('cfgEssayAiProvider');
  const prx = document.getElementById('cfgEssayAiProxy');
  const tag = document.getElementById('tEssayAiStatusTag');
  const prov = AI_PROVIDERS[CLASSROOM_ESSAY_AI.provider] ? CLASSROOM_ESSAY_AI.provider : 'gemini';
  if (chk) chk.checked = !!CLASSROOM_ESSAY_AI.enabled;
  if (pSel) pSel.value = prov;
  onVisionProviderChange(CLASSROOM_ESSAY_AI.model || '', CLASSROOM_ESSAY_AI.fallbackModels ?? '', CLASSROOM_ESSAY_AI.customEndpoint || '');
  if (prx) prx.value = CLASSROOM_ESSAY_AI.proxyUrl || '';
  if (tag) {
    const ok = CLASSROOM_ESSAY_AI.enabled && (CLASSROOM_ESSAY_AI.keyEnc || (prov === 'gemini' && CLASSROOM_ESSAY_AI.proxyUrl));
    tag.textContent = ok ? `✅ ĐANG BẬT (${AI_PROVIDERS[prov].name}: ${CLASSROOM_ESSAY_AI.model})` : '🔒 Đang tắt';
    tag.className = ok ? 'tag t-essay' : 'tag t-err';
  }
}
async function saveClassroomEssayAiConfig() {
  const enabled = !!document.getElementById('cfgEssayAiEnabled')?.checked;
  const provider = getVisionAiProvider();
  const model = getSelectedVisionModel();
  const fallbackModels = (document.getElementById('cfgEssayAiFallback')?.value || '').trim();
  const customEndpoint = (document.getElementById('cfgEssayAiCustomEp')?.value || '').trim();
  const proxyUrl = provider === 'gemini' ? (document.getElementById('cfgEssayAiProxy')?.value || '').trim() : '';
  const storedForProv = loadStoredKeyForProvider(provider).key;
  const rawKey = (getTeacherAiProvider() === provider ? (document.getElementById('tGeminiKey')?.value || '').trim() : '') || storedForProv;
  let keyEnc = (CLASSROOM_ESSAY_AI.provider === provider ? CLASSROOM_ESSAY_AI.keyEnc : '') || '';
  if (rawKey) keyEnc = encodeClassroomKey(rawKey);
  if (enabled && !keyEnc && !proxyUrl) {
    toast(`⚠️ Hãy nhập ${AI_PROVIDERS[provider].name} API Key ở mục bên dưới (hoặc Proxy Netlify nếu dùng Gemini) trước khi bật!`);
    return;
  }
  const payload = {
    enabled, provider, model, fallbackModels, customEndpoint,
    keyEnc: proxyUrl ? '' : keyEnc,
    proxyUrl,
    updatedAt: new Date().toISOString()
  };
  try {
    await fbRequest('config/essay_ai', 'PUT', payload, true);
    CLASSROOM_ESSAY_AI = payload;
    renderClassroomEssayAiConfigUI();
    toast(enabled ? `✅ Đã bật ${AI_PROVIDERS[provider].name} (${model}) chấm nhanh Tự luận cho HS!` : '🔒 Đã lưu cấu hình (tắt AI chấm tự luận).');
  } catch (e) {
    toast('❌ Lỗi lưu cấu hình lên Firebase: ' + e.message);
  }
}
async function disableClassroomEssayAiConfig() {
  const payload = { enabled: false, provider: 'gemini', model: 'gemini-2.5-flash', fallbackModels: 'gemini-2.5-flash-lite, gemini-2.0-flash', customEndpoint: '', keyEnc: '', proxyUrl: '', updatedAt: new Date().toISOString() };
  try {
    await fbRequest('config/essay_ai', 'PUT', payload, true);
    CLASSROOM_ESSAY_AI = payload;
    renderClassroomEssayAiConfigUI();
    toast('🔒 Đã tắt AI chấm tự luận & gỡ hoàn toàn Key khỏi Firebase!');
  } catch (e) { toast('❌ Lỗi: ' + e.message); }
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
function renderExamServerConfigUI() {
  const eChk = document.getElementById('cfgExamServerEnabled');
  const sChk = document.getElementById('cfgExamServerStrict');
  const urlI = document.getElementById('cfgExamServerUrl');
  const tag  = document.getElementById('tExamServerStatusTag');
  if (eChk) eChk.checked = !!EXAM_SERVER_CFG.enabled;
  if (sChk) sChk.checked = !!EXAM_SERVER_CFG.strictMode;
  if (urlI) urlI.value = EXAM_SERVER_CFG.url || '';
  if (tag) {
    const on = EXAM_SERVER_CFG.enabled && EXAM_SERVER_CFG.url;
    tag.textContent = on ? (EXAM_SERVER_CFG.strictMode ? '🛡️ NGHIÊM NGẶT' : '✅ ĐANG BẬT') : '🔒 Đang tắt';
    tag.className = on ? 'tag t-essay' : 'tag t-err';
  }
}
async function testExamServerUrl() {
  const u = (document.getElementById('cfgExamServerUrl')?.value || '').trim().replace(/\/$/, '');
  const box = document.getElementById('cfgExamServerTestBox');
  if (!box) return;
  box.style.display = 'block';
  if (!u) { box.style.background = 'var(--danger-soft)'; box.textContent = '⚠️ Cô chưa nhập URL Cloudflare Worker!'; return; }
  box.style.background = 'var(--primary-soft)'; box.textContent = '⏳ Đang kiểm tra kết nối /api/health...';
  try {
    const res = await fetch(`${u}/api/health`);
    const data = await res.json();
    if (data.ok && data.signSecretConfigured) {
      box.style.background = 'var(--emerald-soft)';
      box.textContent = `✅ Kết nối thành công! Khóa đáp án: ${data.keyCount} câu • EXAM_SIGN_SECRET: Đã cài • Gemini Proxy: ${data.geminiConfigured ? 'Sẵn sàng' : 'Chưa đặt'}`;
    } else {
      box.style.background = 'var(--amber-soft)';
      box.textContent = `⚠️ Worker phản hồi nhưng cần kiểm tra Secret: signSecret=${data.signSecretConfigured}, keyCount=${data.keyCount}`;
    }
  } catch (e) {
    box.style.background = 'var(--danger-soft)';
    box.textContent = '❌ Không kết nối được Worker: ' + e.message;
  }
}
async function saveExamServerConfig() {
  const enabled = !!document.getElementById('cfgExamServerEnabled')?.checked;
  const strictMode = !!document.getElementById('cfgExamServerStrict')?.checked;
  const url = (document.getElementById('cfgExamServerUrl')?.value || '').trim().replace(/\/$/, '');
  if (enabled && !url) { toast('⚠️ Hãy nhập URL Cloudflare Worker trước khi bật!'); return; }
  const payload = { enabled, strictMode, url, updatedAt: new Date().toISOString() };
  try {
    await fbRequest('config/exam_server', 'PUT', payload, true);
    EXAM_SERVER_CFG = payload;
    renderExamServerConfigUI();
    toast(enabled ? '🛡️ Đã bật Máy chủ Khảo thí Cấp 2 cho toàn bộ học sinh!' : '🔒 Đã tắt Máy chủ Khảo thí Cấp 2.');
  } catch (e) {
    toast('❌ Lỗi lưu config/exam_server: ' + e.message);
  }
}
async function disableExamServerConfig() {
  const eChk = document.getElementById('cfgExamServerEnabled');
  const sChk = document.getElementById('cfgExamServerStrict');
  if (eChk) eChk.checked = false;
  if (sChk) sChk.checked = false;
  await saveExamServerConfig();
}
function fillDefaultNetlifyProxy() {
  const inp = document.getElementById('cfgEssayAiProxy');
  if (inp) inp.value = '/.netlify/functions/gemini-essay-proxy';
  const chk = document.getElementById('cfgEssayAiEnabled');
  if (chk) chk.checked = true;
  toast('⚡ Đã điền đường dẫn Proxy Netlify! Cô bấm "Test Proxy" rồi "Lưu cấu hình" nhé.');
}
async function testEssayProxyUrl() {
  const url = (document.getElementById('cfgEssayAiProxy')?.value || '').trim();
  const box = document.getElementById('cfgEssayProxyTestBox');
  if (!url) { toast('⚠️ Cô hãy nhập hoặc bấm "Điền Proxy Netlify mặc định" trước!'); return; }
  if (box) { box.style.display = 'block'; box.style.background = 'var(--amber-soft)'; box.style.color = '#92400E'; box.textContent = '⏳ Đang kiểm tra kết nối Proxy Netlify...'; }
  try {
    const res = await fetch(url, { method: 'GET' });
    const data = await res.json();
    if (res.ok && data.ok) {
      if (data.keyConfigured) {
        if (box) { box.style.background = 'var(--emerald-soft)'; box.style.color = '#065F46'; box.textContent = '✅ Proxy Netlify hoạt động hoàn hảo! Biến môi trường GEMINI_API_KEY đã được bảo mật trên server (ẩn 100% khỏi HS).'; }
      } else {
        if (box) { box.style.background = 'var(--amber-soft)'; box.style.color = '#92400E'; box.textContent = '⚠️ Proxy đã chạy nhưng CHƯA thấy biến GEMINI_API_KEY trên Netlify! Cô vào Netlify → Environment variables để thêm GEMINI_API_KEY và Redeploy.'; }
      }
    } else {
      throw new Error(data.error?.message || `HTTP ${res.status}`);
    }
  } catch (e) {
    if (box) { box.style.background = 'var(--danger-soft)'; box.style.color = 'var(--danger)'; box.textContent = `❌ Chưa kết nối được Proxy (${e.message}). Lưu ý: Proxy chỉ chạy khi mở app trên link Netlify đã cài file netlify/functions/gemini-essay-proxy.js!`; }
  }
}

/* ==================== TEACHER ESSAY RE-GRADING STUDIO ==================== */
let _teActiveSub = null;
const QUICK_TEACHER_CHIPS = [
  'Trình bày khoa học, vẽ sơ đồ lực FBD chuẩn!',
  'Đổi đơn vị SI chính xác, kết quả chuẩn!',
  'Cần chú ý chọn hệ trục tọa độ Oxy rõ ràng hơn.',
  'Thiếu bước chiếu lên trục Oy để tìm áp lực N.',
  'Chú ý dấu của gia tốc và vận tốc theo chiều dương đã chọn.',
  'Kết quả đúng nhưng cần ghi rõ đơn vị ở đáp số cuối.'
];

function renderTeacherEssays() {
  const clsF = document.getElementById('tEssayClassFilter')?.value || 'ALL';
  const stF  = document.getElementById('tEssayStatusFilter')?.value || 'PENDING';
  const kw   = (document.getElementById('tEssaySearch')?.value || '').trim().toLowerCase();

  const allEssaySubs = (teacherCache.submissions || []).filter(sb =>
    Array.isArray(sb.essayData) && sb.essayData.length > 0
  ).sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));

  const pendingCnt = allEssaySubs.filter(sb => sb.reviewStatus !== 'REVIEWED').length;
  const reviewedCnt = allEssaySubs.filter(sb => sb.reviewStatus === 'REVIEWED').length;
  const badgeEl = document.getElementById('tPendingEssaysCnt');
  if (badgeEl) badgeEl.textContent = pendingCnt;

  const kpiEl = document.getElementById('tEssayKpis');
  if (kpiEl) {
    const avgP4 = allEssaySubs.length ? (allEssaySubs.reduce((s, x) => s + Number(x.p4 || 0), 0) / allEssaySubs.length).toFixed(2) : '—';
    const photoSubs = allEssaySubs.filter(sb => sb.essayData.some(e => Number(e.photoCount ?? (e.photos?.length || 0)) > 0)).length;
    kpiEl.innerHTML = `
      <div class="kpi"><div class="k-lbl">Bài nộp có Tự luận</div><div class="k-val">${allEssaySubs.length}</div><div class="k-sub">${photoSubs} bài có ảnh viết tay</div></div>
      <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">⏳ Chờ GV rà soát</div><div class="k-val" style="color:var(--amber)">${pendingCnt}</div><div class="k-sub">Cần duyệt điểm &amp; nhận xét</div></div>
      <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">✅ GV đã chấm &amp; trả</div><div class="k-val" style="color:var(--emerald)">${reviewedCnt}</div><div class="k-sub">HS đã xem được phản hồi</div></div>
      <div class="kpi" style="border-top-color:var(--indigo)"><div class="k-lbl">Điểm TB Phần IV</div><div class="k-val" style="color:var(--indigo)">${avgP4}</div><div class="k-sub">Trên tổng bài có tự luận</div></div>
    `;
  }

  let rows = allEssaySubs.filter(sb => {
    if (clsF !== 'ALL' && (sb.studentClass || '').toUpperCase() !== clsF) return false;
    if (stF === 'PENDING' && sb.reviewStatus === 'REVIEWED') return false;
    if (stF === 'REVIEWED' && sb.reviewStatus !== 'REVIEWED') return false;
    if (kw && !(String(sb.studentName||'') + ' ' + String(sb.examTitle||'')).toLowerCase().includes(kw)) return false;
    return true;
  });

  const tbody = document.getElementById('tEssayTableBody');
  if (!tbody) return;
  if (!rows.length) {
    tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; padding:26px; color:var(--muted);">📭 Chưa có bài nộp Tự luận nào khớp bộ lọc! (Khi HS nộp đề Thi thử v4 có ảnh hoặc nháp Tự luận, bài sẽ hiện ngay tại đây.)</td></tr>`;
    if (typeof updateBatchAiQueueCount === 'function') updateBatchAiQueueCount();
    return;
  }
  tbody.innerHTML = rows.map((sb, idx) => {
    const p13 = (Number(sb.p1||0) + Number(sb.p2||0) + Number(sb.p3||0)).toFixed(2);
    const photoCnt = (sb.essayData||[]).reduce((s, e) => s + Number(e.photoCount ?? (e.photos?.length || 0)), 0);
    const draftCnt = (sb.essayData||[]).filter(e => e.draft && e.draft.trim()).length;
    const aiSum = (sb.essayData||[]).reduce((s, e) => s + (e.aiGrade ? Number(e.aiGrade.totalScore||0) : 0), 0);
    const hasAi = (sb.essayData||[]).some(e => e.aiGrade);
    const isRev = sb.reviewStatus === 'REVIEWED';
    const stTag = isRev
      ? `<span class="tag status-chip-done">✅ Đã chấm &amp; trả</span>`
      : (hasAi ? `<span class="tag status-chip-ai">🤖 AI chấm • Chờ duyệt</span>` : `<span class="tag status-chip-pending">⏳ Chờ GV chấm</span>`);
    const assignResubOn = !!(sb.assignId && teacherCache.assignments?.[sb.assignId]?.allowEssayResubmit);
    const resubBadge = sb.essayResubmitCount > 0
      ? `<div style="margin-top:3px;"><span class="resub-badge" title="Nộp lại lúc: ${sb.essayResubmittedAt ? new Date(sb.essayResubmittedAt).toLocaleString('vi-VN') : ''}">🔁 Nộp lại TL (lần ${sb.essayResubmitCount})</span></div>`
      : '';
    const resubTick = `<div style="margin-top:4px; display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
      <label class="resub-toggle-pill ${sb.allowEssayResubmit ? 'is-on' : ''}" style="padding:1px 6px; font-size:10.5px;" title="Tick để mở riêng cho em này nộp lại/bổ sung ảnh Tự luận (không ảnh hưởng P1–P3)">
        <input type="checkbox" ${sb.allowEssayResubmit ? 'checked' : ''} onchange="toggleSubmissionEssayResubmit('${escJsAttr(sb.cKey)}','${escJsAttr(sb.subId)}', this.checked)">
        ${sb.allowEssayResubmit ? '🔓 Đã mở nộp lại' : '📷 Mở nộp lại'}
      </label>${sb.allowEssayResubmit ? `<button type="button" class="btn btn-outline btn-sm" style="padding:1px 6px; font-size:10.3px;" onclick="copyStudentEssayResubmitLink('${escJsAttr(sb.cKey)}','${escJsAttr(sb.subId)}')" title="Copy link nộp lại đúng đề cũ (dùng được cả trên điện thoại khác qua Zalo)">🔗 Link nộp lại</button>` : ''}${assignResubOn && !sb.allowEssayResubmit ? ' <span style="font-size:10px; color:var(--emerald); font-weight:700;" title="Đề giao đang bật cho nộp lại TL chung">(Đề mở)</span>' : ''}
    </div>`;
    return `<tr>
      <td>${idx + 1}</td>
      <td><b>${esc(sb.studentName)}</b><div style="font-size:11px; color:var(--muted);">${sb.submittedAt ? new Date(sb.submittedAt).toLocaleString('vi-VN') : ''}</div>${resubBadge}</td>
      <td><span class="tag t-mcq">${esc(sb.studentClass)}</span></td>
      <td style="max-width:210px; font-size:12.2px;">${esc(sb.examTitle)}</td>
      <td>📷 <b>${photoCnt}</b> ảnh • 📝 ${draftCnt} nháp</td>
      <td>${p13}</td>
      <td>${hasAi ? `<b>${aiSum.toFixed(2)}</b>` : `${Number(sb.p4||0).toFixed(2)} (HS)`}</td>
      <td>${isRev ? `<b style="color:var(--emerald);">${Number(sb.p4||0).toFixed(2)}</b>` : '—'}</td>
      <td><b style="color:var(--primary); font-size:14px;">${Number(sb.score||0).toFixed(2)}</b></td>
      <td>${stTag}${resubTick}</td>
      <td><div class="btn-row" style="gap:4px; flex-wrap:nowrap;">
        <button class="btn btn-primary btn-sm" onclick="openTeacherEssayModal('${escJsAttr(sb.cKey)}','${escJsAttr(sb.subId)}')">🔍 ${isRev?'Sửa điểm':'Chấm bài'}</button>
        <button class="btn btn-ghost btn-sm" style="padding:4px 7px;" onclick="openTeacherRenameModal({ oldName:'${escJsAttr(sb.studentName)}', oldCls:'${escJsAttr(sb.studentClass)}', cKey:'${escJsAttr(sb.cKey)}', subId:'${escJsAttr(sb.subId)}' })" title="Sửa tên hoặc lớp HS nhập sai">✏️</button>
      </div></td>
    </tr>`;
  }).join('');
  if (typeof updateBatchAiQueueCount === 'function') updateBatchAiQueueCount();
}

function formatAiEssayFeedbackForTeacher(aiG) {
  if (!aiG) return '';
  const parts = [];
  const str = String(aiG.strengths || '').trim();
  const err = String(aiG.errors || '').trim();
  const adv = String(aiG.advice || '').trim();
  if (str && !/^không\s*có/i.test(str)) {
    parts.push(`• Điểm tốt: ${str}`);
  }
  if (err && !/^không\s*có\s*lỗi\s*(đáng\s*kể|nào)?\.?$/i.test(err)) {
    parts.push(`• Cần lưu ý: ${err}`);
  }
  if (adv && !/^không\s*có/i.test(adv)) {
    parts.push(`• Gợi ý: ${adv}`);
  }
  if (!parts.length && aiG.transcribedSummary) {
    parts.push(String(aiG.transcribedSummary).trim());
  }
  return parts.join('\n');
}

function renderTeacherEssayAiBoxHTML(i, aiG, maxPts) {
  if (!aiG) {
    return `<div style="font-size:12.2px; color:var(--muted); margin-bottom:8px;">ℹ️ Chưa có bản chấm AI cho bài này. Bấm <b>🤖 AI chấm &amp; điền nhận xét</b> để AI chấm theo Rubric và tự điền sẵn nhận xét vào ô GV!</div>`;
  }
  const mx = Number(maxPts || 1);
  return `<div class="ai-grade-card" style="margin-top:0; margin-bottom:10px;">
    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
      <b>🤖 AI đề xuất: ${Number(aiG.totalScore||0).toFixed(2)} / ${mx.toFixed(2)}đ</b>
      <span style="font-size:11.5px; opacity:0.85;">${esc(aiG.legibility || '')}${aiG._usedModel ? ' • ' + esc(aiG._usedModel) : ''}</span>
    </div>
    ${aiG.transcribedSummary ? `<div style="font-size:12.2px; margin-top:4px;"><b>Tóm tắt bài làm:</b> ${esc(aiG.transcribedSummary)}</div>` : ''}
    ${aiG.strengths ? `<div style="font-size:12.2px; color:#065F46; margin-top:2px;"><b>Điểm tốt:</b> ${esc(aiG.strengths)}</div>` : ''}
    ${aiG.errors ? `<div style="font-size:12.2px; color:var(--danger); margin-top:2px;"><b>Lỗi AI phát hiện:</b> ${esc(aiG.errors)}</div>` : ''}
    ${aiG.advice ? `<div style="font-size:12.2px; color:var(--indigo); margin-top:2px;"><b>Gợi ý:</b> ${esc(aiG.advice)}</div>` : ''}
    <div class="btn-row" style="margin-top:8px;">
      <button type="button" class="btn btn-primary btn-sm" onclick="teacherApplyAiToEssay(${i}, 'replace')">📝 Đưa điểm &amp; nhận xét AI vào ô GV</button>
      <button type="button" class="btn btn-outline btn-sm" onclick="teacherCopyAiCommentToBox(${i}, false)">✍️ Chỉ chép nhận xét AI</button>
      <button type="button" class="btn btn-ghost btn-sm" onclick="teacherCopyAiCommentToBox(${i}, true)">➕ Nối thêm vào cuối ô GV</button>
    </div>
  </div>`;
}

function flashTextareaAutofill(ta) {
  if (!ta) return;
  ta.classList.remove('ai-autofilled');
  void ta.offsetWidth;
  ta.classList.add('ai-autofilled');
  const lines = String(ta.value || '').split('\n').length;
  ta.rows = Math.max(3, Math.min(8, lines + 1));
}

function syncRubricCheckboxesFromAi(essayIdx, aiG, rubricList) {
  if (!aiG || !Array.isArray(rubricList) || !rubricList.length) return;
  rubricList.forEach((r, ri) => {
    const chk = document.getElementById(`teRub_${essayIdx}_${ri}`);
    if (!chk) return;
    const aiStep = (aiG.rubricResults || []).find(x => Number(x.stepIndex) === ri);
    if (aiStep) {
      chk.checked = Number(aiStep.earned || 0) >= Number(r.pts || 0) * 0.6;
    }
  });
}

function teacherCopyAiCommentToBox(i, append = false, silent = false) {
  if (!_teActiveSub) return false;
  const ed = _teActiveSub.essayData?.[i];
  const aiG = ed?.aiGrade;
  if (!aiG) {
    if (!silent) toast(`⚠️ Bài ${i+1} chưa có kết quả chấm AI!`);
    return false;
  }
  const ta = document.getElementById('teCmt_' + i);
  if (!ta) return false;
  const formatted = formatAiEssayFeedbackForTeacher(aiG);
  if (!formatted) {
    if (!silent) toast('⚠️ Bản chấm AI không có nội dung nhận xét để chép.');
    return false;
  }
  ta.dataset.prevVal = ta.value;
  const undoBtn = document.getElementById('teCmtUndo_' + i);
  if (undoBtn) undoBtn.style.display = 'inline-flex';
  if (append && ta.value.trim()) {
    ta.value = ta.value.trim() + '\n' + formatted;
  } else {
    ta.value = formatted;
  }
  flashTextareaAutofill(ta);
  if (!silent) toast(`📝 Đã đưa nhận xét AI vào ô GV Bài ${i+1} — Cô chỉ cần sửa/bổ sung thêm ý!`);
  return true;
}

function teacherUndoCommentBox(taId, undoBtnId) {
  const ta = document.getElementById(taId);
  if (!ta || ta.dataset.prevVal === undefined) return;
  const cur = ta.value;
  ta.value = ta.dataset.prevVal;
  ta.dataset.prevVal = cur;
  flashTextareaAutofill(ta);
  toast('↩️ Đã hoàn tác nội dung ô nhận xét!');
  const btn = document.getElementById(undoBtnId);
  if (btn && !ta.dataset.prevVal) btn.style.display = 'none';
}

function teacherApplyAiToEssay(i, commentMode = 'replace') {
  if (!_teActiveSub) return;
  const ed = _teActiveSub.essayData?.[i];
  const aiG = ed?.aiGrade;
  if (!aiG) { toast(`⚠️ Bài ${i+1} chưa có bản chấm AI!`); return; }
  const allQRef = getCmsAllItemsWithStatus('questions');
  const qRef = allQRef.find(x => x.id === ed.qId) || {};
  const scInp = document.getElementById('teSc_' + i);
  if (scInp && typeof aiG.totalScore === 'number') scInp.value = aiG.totalScore;
  syncRubricCheckboxesFromAi(i, aiG, qRef.rubric || []);
  teacherCopyAiCommentToBox(i, commentMode === 'append', true);
  updateTeacherEssayLiveTotal();
  toast(`✅ Đã đưa cả điểm (${Number(aiG.totalScore||0).toFixed(2)}đ) & nhận xét AI vào Bài ${i+1} — Cô có thể chỉnh sửa trực tiếp!`);
}

async function openTeacherEssayModal(cKey, subId) {
  const sb = teacherCache.submissions.find(x => x.cKey === cKey && x.subId === subId);
  if (!sb) return;
  _teActiveSub = sb;
  _teAnnotatedMap = { ...(sb._annotatedMapCache || {}) };
  (sb.essayReviews || []).forEach((rev, qi) => {
    (rev?.annotatedPhotos || []).forEach(ap => {
      if (ap && ap.dataUrl && ap.page >= 1) {
        _teAnnotatedMap[`${qi}_${ap.page - 1}`] = ap.dataUrl;
      }
    });
  });

  const needsPhotoFetch = !sb._photosLoaded && (
    (sb.essayData || []).some(ed => Number(ed.photoCount || 0) > 0 && !(ed.photos && ed.photos.length)) ||
    (sb.essayReviews || []).some(rv => Number(rv?.annotatedCount || 0) > 0 && !(rv?.annotatedPhotos && rv.annotatedPhotos.length))
  );
  if (needsPhotoFetch) {
    document.getElementById('teModalTitle').textContent = `⏳ Đang tải ảnh bài làm: ${sb.studentName} (${sb.studentClass})...`;
    document.getElementById('teModalBody').innerHTML = `<div style="padding:30px; text-align:center; font-weight:700; color:var(--primary);">⏳ Đang tải riêng ảnh viết tay của <b>${esc(sb.studentName)}</b> từ nhánh <code>essay_photos/${esc(cKey)}/${esc(subId)}</code>...</div>`;
    document.getElementById('teacherEssayModal').classList.add('open');
    try {
      const bundle = await fbRequest(`essay_photos/${encodeURIComponent(cKey)}/${encodeURIComponent(subId)}`, 'GET', null, true);
      if (bundle && typeof bundle === 'object') {
        if (bundle.raw && typeof bundle.raw === 'object') {
          (sb.essayData || []).forEach((ed, qi) => {
            const arr = bundle.raw[String(qi)];
            if (Array.isArray(arr) && arr.length) ed.photos = arr;
          });
        }
        if (bundle.annotated && typeof bundle.annotated === 'object') {
          Object.entries(bundle.annotated).forEach(([k, url]) => {
            if (url) _teAnnotatedMap[k] = url;
          });
        }
      }
      sb._photosLoaded = true;
      sb._annotatedMapCache = { ..._teAnnotatedMap };
    } catch (e) {
      toast('⚠️ Không tải được ảnh từ essay_photos/: ' + e.message);
    }
  } else {
    sb._photosLoaded = true;
  }
  const allQRef = getCmsAllItemsWithStatus('questions');
  document.getElementById('teModalTitle').textContent = `📝 Chấm Tự luận & Trả bài: ${sb.studentName} (${sb.studentClass}) – ${sb.examTitle}`;

  const body = document.getElementById('teModalBody');
  const p13 = Number(sb.p1||0) + Number(sb.p2||0) + Number(sb.p3||0);
  const existingReviews = sb.essayReviews || [];
  const hasEssays = Array.isArray(sb.essayData) && sb.essayData.length > 0;
  const hasAnyGradableEssay = (sb.essayData || []).some(ed => (ed.photos && ed.photos.length) || (ed.draft && ed.draft.trim()));
  const hasAnyAiGrade = (sb.essayData || []).some(ed => ed.aiGrade && typeof ed.aiGrade.totalScore === 'number');

  body.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; background:var(--primary-soft); padding:10px 13px; border-radius:10px; margin-bottom:12px; font-size:12.8px;">
      <div>
        <span>Điểm Trắc nghiệm (P1+P2+P3): <b>${p13.toFixed(2)}đ</b> (P1:${sb.p1} • P2:${sb.p2} • P3:${sb.p3}) &bull; 🛡️ Trung thực: <b>${sb.integrityScore ?? 100}%</b></span>
        ${sb.essayResubmitCount > 0 ? ` <span class="resub-badge">🔁 Đã nộp lại TL (lần ${sb.essayResubmitCount}${sb.essayResubmittedAt ? ' • ' + new Date(sb.essayResubmittedAt).toLocaleString('vi-VN') : ''})</span>` : ''}
      </div>
      <div class="btn-row">
        ${hasEssays ? `<label id="teModalResubLbl" class="resub-toggle-pill ${sb.allowEssayResubmit ? 'is-on' : ''}" title="Tick để cho phép riêng học sinh này nộp lại / bổ sung ảnh Tự luận">
          <input type="checkbox" id="teModalResubChk" ${sb.allowEssayResubmit ? 'checked' : ''} onchange="toggleSubmissionEssayResubmit('${escJsAttr(sb.cKey)}','${escJsAttr(sb.subId)}', this.checked, true)">
          ${sb.allowEssayResubmit ? '🔓 Đang cho em này nộp lại TL' : '📷 Cho em này nộp lại TL'}
        </label>
        <button type="button" id="btnTeCopyResubLink" class="btn btn-outline btn-sm" style="display:${sb.allowEssayResubmit ? 'inline-flex' : 'none'};" onclick="copyStudentEssayResubmitLink('${escJsAttr(sb.cKey)}','${escJsAttr(sb.subId)}')" title="Copy link Zalo nộp lại đúng các câu Tự luận của bài này (chạy xuyên thiết bị)">🔗 Copy Link nộp lại TL</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" onclick="openTeacherRenameModal({ oldName:'${escJsAttr(sb.studentName)}', oldCls:'${escJsAttr(sb.studentClass)}', cKey:'${escJsAttr(sb.cKey)}', subId:'${escJsAttr(sb.subId)}', reopenEssay:true })" title="Sửa tên hoặc lớp nếu HS nhập sai">✏️ Sửa tên HS</button>
        ${hasEssays && hasAnyGradableEssay ? `<button type="button" id="btnTeAiAll" class="btn btn-indigo btn-sm" onclick="teacherRunAiAllEssays(false)">🤖 AI chấm tất cả câu TL</button>` : ''}
        ${hasEssays && hasAnyGradableEssay ? `<button type="button" id="btnTeAiAllPlusOverall" class="btn btn-amber btn-sm" onclick="teacherRunAiAllEssays(true)" title="AI chấm từng câu Tự luận, tự điền điểm + nhận xét GV từng câu rồi viết luôn Nhận xét toàn bài cả 4 phần">⚡ AI Chấm TL + NX toàn bài</button>` : ''}
        ${hasEssays && hasAnyAiGrade ? `<button type="button" class="btn btn-outline btn-sm" onclick="teacherAcceptAllAiScores()">📋 Lấy điểm &amp; NX AI toàn bộ</button>` : ''}
        ${!hasEssays ? `<span class="tag t-mcq">Bài Trắc nghiệm • Giữ nguyên ${Number(sb.score||0).toFixed(2)}đ</span>` : ''}
      </div>
    </div>
    ${!hasEssays ? `<div style="padding:11px 13px; border-radius:10px; background:var(--surface-alt); border:1px dashed var(--primary); font-size:12.8px; margin-bottom:10px; color:var(--text);">ℹ️ Đề này không có câu Tự luận — cô có thể bấm <b>✨ AI Nhận xét toàn bài</b> bên dưới để AI viết nhận xét tổng quát dựa trên kết quả P1–P3, chỉnh sửa rồi bấm <b>💾 Lưu &amp; Trả bài</b> hoặc <b>🖨️ In PDF trả HS</b>.</div>` : ''}
    ${(sb.essayData || []).map((ed, i) => {
      const qRef = allQRef.find(x => x.id === ed.qId) || {};
      const maxPts = Number(ed.maxPts || qRef.points || 1.0);
      const rev = existingReviews[i];
      const aiG = ed.aiGrade;
      const initScore = rev ? Number(rev.teacherScore) : (aiG ? Number(aiG.totalScore) : 0);
      const initComment = rev ? (rev.teacherComment || '') : (aiG ? formatAiEssayFeedbackForTeacher(aiG) : '');
      const photos = ed.photos || [];
      const promptText = ed.text || qRef.text || '(Không tìm thấy nội dung đề bài trong kho)';
      const promptImgUrl = imgSrc(qRef.imgKey || ed.imgKey || '');
      const rubricList = Array.isArray(qRef.rubric) ? qRef.rubric : [];
      return `<div class="card" style="padding:14px 16px; margin-bottom:14px; border:1.5px solid var(--border);">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:9px; flex-wrap:wrap;">
          <b style="color:var(--primary); font-size:15px;">Bài Tự luận ${i+1} (${maxPts.toFixed(2)} điểm) • <code>${esc(ed.qId)}</code></b>
          <div class="btn-row" id="teEssayHdrBtns_${i}">
            ${(photos.length || ed.draft) ? `<button type="button" id="btnTeAi_${i}" class="btn btn-indigo btn-sm" onclick="teacherRunAiOnEssay(${i})">🤖 AI chấm &amp; điền nhận xét</button>` : ''}
            ${aiG ? `<button type="button" data-ai-quick="1" class="btn btn-outline btn-sm" onclick="teacherApplyAiToEssay(${i}, 'replace')">📋 Lấy điểm &amp; NX AI (${Number(aiG.totalScore||0).toFixed(2)}đ)</button>` : ''}
          </div>
        </div>

        <div class="te-prompt-box">
          <div style="font-size:12px; font-weight:900; color:var(--primary); text-transform:uppercase; letter-spacing:0.4px; margin-bottom:4px;">📋 ĐỀ BÀI TỰ LUẬN ${i+1}</div>
          <div style="white-space:pre-line;">${esc(promptText)}</div>
          ${promptImgUrl ? `<img src="${promptImgUrl}" class="te-prompt-img" loading="lazy" decoding="async" alt="Hình minh họa đề bài ${i+1}" onclick="openLightbox(this.src,'Hình đề Bài Tự luận ${i+1} (${esc(ed.qId)})')">` : ''}
        </div>

        <div class="grade-split">
          <div>
            <div style="font-size:12.5px; font-weight:800; color:var(--primary); margin-bottom:5px;">📷 Ảnh bài làm viết tay của HS (${photos.length} ảnh):</div>
            ${photos.length ? photos.map((src, pi) => {
              const annSrc = _teAnnotatedMap[`${i}_${pi}`] || '';
              const showSrc = annSrc || src;
              return `
              <div style="margin-bottom:8px; border:1.5px solid ${annSrc?'#F87171':'var(--border)'}; border-radius:10px; padding:8px; background:var(--surface-alt); text-align:center;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px; padding:0 3px;">
                  <span style="font-size:11.5px; font-weight:700; color:var(--muted);">Trang ${pi+1}</span>
                  <span id="teAnnBadge_${i}_${pi}" class="rp-annotated-badge" style="display:${annSrc?'inline-flex':'none'};">🖍️ Đã chấm đỏ</span>
                </div>
                <img id="teImg_${i}_${pi}" data-rot="0" src="${showSrc}" style="max-width:100%; max-height:460px; object-fit:contain; border-radius:7px; cursor:zoom-in; background:#fff;" onclick="openLightbox(this.src,'Bài ${i+1} – Trang ${pi+1} (${esc(sb.studentName)})')">
                <div class="btn-row" style="justify-content:center; margin-top:7px;">
                  <button type="button" class="btn btn-danger btn-sm" onclick="openRedPenStudio(${i}, ${pi})">🖍️ Chấm đỏ lên ảnh</button>
                  <button type="button" class="btn btn-ghost btn-sm" onclick="rotateTeacherPreviewImg('teImg_${i}_${pi}', ${i}, ${pi})">🔄 Xoay 90°</button>
                  <button type="button" class="btn btn-outline btn-sm" onclick="openLightbox(document.getElementById('teImg_${i}_${pi}').src,'Bài ${i+1} – Trang ${pi+1}')">🔍 Phóng to</button>
                  <button type="button" id="teAnnRev_${i}_${pi}" class="btn btn-ghost btn-sm" style="display:${annSrc?'inline-flex':'none'};" onclick="revertTeacherAnnotatedImg(${i}, ${pi})" title="Bỏ nét chấm đỏ, quay lại ảnh gốc của HS">↩️ Ảnh gốc</button>
                </div>
              </div>
            `; }).join('') : `<div style="padding:14px; border:1px dashed var(--border); border-radius:9px; color:var(--muted); font-size:12.5px;">Học sinh không tải ảnh cho bài này.</div>`}
            <div style="margin-top:6px; padding:8px 10px; border-radius:9px; background:var(--surface-alt); border:1px solid var(--border); font-size:12.5px;">
              <b>📝 Nháp gõ phím của HS:</b><div style="white-space:pre-line; margin-top:3px;">${esc(ed.draft || '(Trống)')}</div>
            </div>
          </div>

          <div>
            <details open style="margin-bottom:10px; background:var(--emerald-soft); border:1.5px solid var(--emerald); border-radius:10px; padding:9px 12px;">
              <summary style="font-size:12.8px; font-weight:800; color:#065F46; cursor:pointer;">✅ Lời giải chuẩn &amp; Biểu điểm Rubric (Tích bước để cộng điểm nhanh)</summary>
              ${qRef.solution ? `<div style="font-size:12.6px; white-space:pre-line; margin-top:7px; padding-bottom:7px; border-bottom:1px dashed rgba(5,150,105,0.35);"><b>Lời giải chuẩn:</b>\n${esc(qRef.solution)}</div>` : ''}
              ${rubricList.length ? `<div style="font-size:12.4px; margin-top:7px;">
                <div style="font-weight:800; color:var(--primary); margin-bottom:3px;">📏 Tích các ý HS đạt được:</div>
                ${rubricList.map((r, ri) => {
                  const aiStep = aiG?.rubricResults?.find(x => Number(x.stepIndex) === ri);
                  const checked = aiStep ? (Number(aiStep.earned || 0) >= Number(r.pts || 0) * 0.6) : false;
                  return `<label class="te-rubric-row">
                    <input type="checkbox" id="teRub_${i}_${ri}" data-pts="${Number(r.pts||0)}" ${checked?'checked':''} onchange="recalcTeacherRubricScore(${i}, ${maxPts})">
                    <span><b>[+${Number(r.pts||0).toFixed(2)}đ]</b> ${esc(r.desc)}</span>
                  </label>`;
                }).join('')}
              </div>` : `<div style="font-size:12px; color:var(--muted); margin-top:5px;">(Chưa có chi tiết bước Rubric — cô chấm trực tiếp vào ô điểm bên dưới)</div>`}
            </details>

            <div id="teAiBox_${i}">
              ${renderTeacherEssayAiBoxHTML(i, aiG, maxPts)}
            </div>

            <div class="g2" style="margin-bottom:8px;">
              <div>
                <label class="lbl">👩‍🏫 Điểm GV chấm chính thức (0 – ${maxPts.toFixed(2)}đ)</label>
                <input type="number" id="teSc_${i}" min="0" max="${maxPts}" step="0.25" value="${initScore}" oninput="updateTeacherEssayLiveTotal()">
              </div>
              <div style="display:flex; align-items:flex-end; gap:5px;">
                <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('teSc_${i}').value=0; updateTeacherEssayLiveTotal()">0đ</button>
                <button type="button" class="btn btn-ghost btn-sm" onclick="document.getElementById('teSc_${i}').value=${(maxPts/2).toFixed(2)}; updateTeacherEssayLiveTotal()">${(maxPts/2).toFixed(2)}đ</button>
                <button type="button" class="btn btn-emerald btn-sm" onclick="document.getElementById('teSc_${i}').value=${maxPts.toFixed(2)}; updateTeacherEssayLiveTotal()">${maxPts.toFixed(2)}đ</button>
              </div>
            </div>
            <div>
              <div class="te-cmt-head">
                <label class="lbl" style="margin:0;">💬 Giáo viên nhận xét Bài ${i+1} (Chỉnh sửa / bổ sung trực tiếp)</label>
                <div class="btn-row">
                  <button type="button" id="teCopyAiBtn_${i}" class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:11.3px; display:${aiG?'inline-flex':'none'};" onclick="teacherCopyAiCommentToBox(${i}, false)">📝 Lấy NX AI</button>
                  <button type="button" id="teCmtUndo_${i}" class="btn btn-ghost btn-sm" style="padding:2px 8px; font-size:11.3px; display:none;" onclick="teacherUndoCommentBox('teCmt_${i}','teCmtUndo_${i}')">↩️ Hoàn tác</button>
                </div>
              </div>
              <textarea id="teCmt_${i}" rows="${Math.max(3, Math.min(6, (initComment||'').split('\n').length + 1))}" placeholder="Bấm 🤖 AI chấm & điền nhận xét ở trên hoặc gõ trực tiếp nhận xét của cô...">${esc(initComment)}</textarea>
              <div style="margin-top:4px;">${QUICK_TEACHER_CHIPS.map(ch => `<span class="fb-chip" onclick="appendTeacherChip('teCmt_${i}','${esc(ch)}')">+ ${esc(ch.slice(0,30))}...</span>`).join('')}</div>
            </div>
          </div>
        </div>
      </div>`;
    }).join('')}

    <div class="te-overall-box">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <div>
          <label class="lbl" style="margin:0; color:var(--indigo); font-size:13.2px;">🌟 Giáo viên nhận xét toàn bài (Tổng hợp cả 4 phần • Tự đồng bộ trả về HS)</label>
          <div style="font-size:11.5px; color:var(--muted);">🛡️ Zero-PII: Chỉ gửi điểm 4 phần, năng lực NL1–NL3 &amp; lỗi sai ẩn danh sang AI — tuyệt đối không gửi Họ tên/Lớp của HS.</div>
        </div>
        <div class="btn-row">
          <select id="teOverallAiTone" style="width:auto; padding:4px 8px; font-size:12px;">
            <option value="balanced" selected>🌱 Khích lệ &amp; Gợi ý cụ thể</option>
            <option value="concise">⚡ Ngắn gọn (2–3 câu)</option>
            <option value="detailed">🎯 Chi tiết theo cả 4 phần</option>
          </select>
          <button type="button" id="btnTeOverallAi" class="btn btn-indigo btn-sm" onclick="teacherGenerateOverallAiFeedback()">✨ AI Nhận xét toàn bài (4 phần)</button>
          <button type="button" id="teOverallUndoBtn" class="btn btn-ghost btn-sm" style="display:none;" onclick="teacherUndoCommentBox('teOverallCmt','teOverallUndoBtn')">↩️ Hoàn tác</button>
        </div>
      </div>
      <div id="teOverallAiStatus" style="display:none; font-size:12.2px; font-weight:700; margin-bottom:6px; padding:6px 10px; border-radius:8px;"></div>
      <textarea id="teOverallCmt" rows="${Math.max(4, Math.min(8, (sb.teacherComment||'').split('\n').length + 1))}" placeholder="Bấm '✨ AI Nhận xét toàn bài (4 phần)' để AI soạn sẵn dựa trên kết quả P1–P4, sau đó cô chỉnh sửa thêm rồi bấm '💾 Lưu & Trả bài' cho học sinh...">${esc(sb.teacherComment || '')}</textarea>
      <div style="margin-top:5px;">
        <span class="fb-chip" onclick="appendTeacherChip('teOverallCmt','Em nắm chắc kiến thức nền tảng, tiếp tục phát huy nhé!')">+ Nắm chắc kiến thức...</span>
        <span class="fb-chip" onclick="appendTeacherChip('teOverallCmt','Cần rèn thêm kĩ năng đổi đơn vị SI và đọc kỹ dữ kiện đề bài ở Phần II–III.')">+ Rèn đổi đơn vị &amp; đọc đề...</span>
        <span class="fb-chip" onclick="appendTeacherChip('teOverallCmt','Trình bày Tự luận cần ghi rõ công thức tổng quát trước khi thay số và vẽ đầy đủ sơ đồ lực FBD.')">+ Ghi công thức &amp; vẽ FBD...</span>
        <span class="fb-chip" onclick="appendTeacherChip('teOverallCmt','Em hãy xem lại các câu sai trong Sổ tay Sửa lỗi và làm lại 1 lượt để củng cố kiến thức nhé!')">+ Ôn lại Sổ tay Sửa lỗi...</span>
      </div>
    </div>
  `;
  const teIntChk = document.getElementById('tePdfShowIntegrity');
  if (teIntChk) teIntChk.checked = getPdfShowIntegrityPref();
  updateTeacherEssayLiveTotal();
  document.getElementById('teacherEssayModal').classList.add('open');
  typeset(body);
}

function recalcTeacherRubricScore(essayIdx, maxPts) {
  let sum = 0;
  let ri = 0;
  while (true) {
    const chk = document.getElementById(`teRub_${essayIdx}_${ri}`);
    if (!chk) break;
    if (chk.checked) sum += Number(chk.dataset.pts || 0);
    ri++;
  }
  const scInp = document.getElementById('teSc_' + essayIdx);
  if (scInp) scInp.value = Math.min(Number(maxPts || 1), +sum.toFixed(2));
  updateTeacherEssayLiveTotal();
}
function rotateTeacherPreviewImg(imgId, essayIdx, photoIdx) {
  const el = document.getElementById(imgId);
  if (!el) return;
  const img = new Image();
  img.onload = () => {
    const cv = document.createElement('canvas');
    cv.width = img.naturalHeight;
    cv.height = img.naturalWidth;
    const ctx = cv.getContext('2d');
    ctx.translate(cv.width / 2, cv.height / 2);
    ctx.rotate(Math.PI / 2);
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    const rotatedUrl = cv.toDataURL('image/jpeg', 0.9);
    el.src = rotatedUrl;
    el.dataset.rot = String((Number(el.dataset.rot || 0) + 90) % 360);
    el.dataset.rotatedUrl = rotatedUrl;
  };
  img.src = el.src;
}
function appendTeacherChip(taId, txt) {
  const ta = document.getElementById(taId);
  if (!ta) return;
  ta.value = ta.value.trim() ? (ta.value.trim() + ' ' + txt) : txt;
  flashTextareaAutofill(ta);
}
function teacherAcceptAllAiScores() {
  if (!_teActiveSub) return;
  const allQRef = getCmsAllItemsWithStatus('questions');
  let appliedCnt = 0;
  (_teActiveSub.essayData || []).forEach((ed, i) => {
    if (ed.aiGrade && typeof ed.aiGrade.totalScore === 'number') {
      const inp = document.getElementById('teSc_' + i);
      if (inp) inp.value = ed.aiGrade.totalScore;
      const qRef = allQRef.find(x => x.id === ed.qId) || {};
      syncRubricCheckboxesFromAi(i, ed.aiGrade, qRef.rubric || []);
      teacherCopyAiCommentToBox(i, false, true);
      appliedCnt++;
    }
  });
  updateTeacherEssayLiveTotal();
  if (appliedCnt) {
    toast(`📋 Đã áp dụng điểm + nhận xét AI cho ${appliedCnt} câu Tự luận — Cô chỉnh sửa lại rồi bấm Lưu & Trả bài!`);
  } else {
    toast('ℹ️ Chưa có câu Tự luận nào có kết quả chấm AI.');
  }
}
function getLiveTeacherEssayTotals() {
  if (!_teActiveSub) return { hasEssays: false, p13: 0, p4: 0, maxEs: 0, maxRaw: 10, scaled: 0 };
  const hasEssays = Array.isArray(_teActiveSub.essayData) && _teActiveSub.essayData.length > 0;
  const p13 = Number(_teActiveSub.p1||0) + Number(_teActiveSub.p2||0) + Number(_teActiveSub.p3||0);
  if (!hasEssays) {
    return { hasEssays: false, p13: +p13.toFixed(2), p4: Number(_teActiveSub.p4||0), maxEs: 0, maxRaw: Number(_teActiveSub.maxRaw || 10), scaled: Number(_teActiveSub.score || 0) };
  }
  let p4 = 0, maxEs = 0;
  _teActiveSub.essayData.forEach((ed, i) => {
    const mx = Number(ed.maxPts || 1);
    maxEs += mx;
    const v = Math.max(0, Math.min(mx, parseFloat(document.getElementById('teSc_' + i)?.value) || 0));
    p4 += v;
  });
  p4 = +p4.toFixed(2);
  const maxRaw = Number(_teActiveSub.maxRaw || (7 + maxEs));
  const scaled = maxRaw > 0 ? Math.min(10, +(((p13 + p4) / maxRaw) * 10).toFixed(2)) : 0;
  return { hasEssays: true, p13: +p13.toFixed(2), p4, maxEs: +maxEs.toFixed(2), maxRaw, scaled };
}
function updateTeacherEssayLiveTotal() {
  if (!_teActiveSub) return;
  const el = document.getElementById('teModalLiveTotal');
  const tot = getLiveTeacherEssayTotals();
  if (!tot.hasEssays) {
    if (el) el.innerHTML = `📊 Điểm chính thức (giữ nguyên): <span style="font-size:20px; color:var(--emerald);">${tot.scaled.toFixed(2)} / 10</span> (TN: ${tot.p13.toFixed(2)})`;
    return;
  }
  if (el) el.innerHTML = `📊 Tổng điểm chính thức: <span style="font-size:20px; color:var(--emerald);">${tot.scaled.toFixed(2)} / 10</span> (TN: ${tot.p13.toFixed(2)} + TL: ${tot.p4.toFixed(2)})`;
}
async function teacherRunAiOnEssay(i, opts = {}) {
  if (!_teActiveSub) return false;
  const cfg = getTeacherActiveAiConfig();
  if (!cfg.apiKey && !cfg.proxyUrl) { toast('⚠️ Cô hãy cấu hình Proxy hoặc nhập API Key ở tab 🤖 Chẩn đoán AI trước nhé!'); return false; }
  const ed = _teActiveSub.essayData?.[i];
  if (!ed) return false;
  const allQRef = getCmsAllItemsWithStatus('questions');
  const qRef = allQRef.find(x => x.id === ed.qId) || { text: ed.text, points: ed.maxPts, solution: '', rubric: [] };
  const maxPts = Number(ed.maxPts || qRef.points || 1.0);
  const box = document.getElementById('teAiBox_' + i);
  const btn = document.getElementById('btnTeAi_' + i);
  if (btn) { btn.disabled = true; btn.textContent = '⏳ AI đang chấm...'; }
  if (box) box.innerHTML = `<div class="ai-grade-card">⏳ ${esc(AI_PROVIDERS[cfg.provider]?.name || 'AI')} đang đọc ảnh Bài ${i+1} (${esc(cfg.models[0])})...</div>`;
  try {
    const res = await callGeminiVisionEssayGrader(qRef, ed.photos || [], ed.draft || '', cfg.apiKey, cfg.models[0], cfg.proxyUrl, cfg);
    ed.aiGrade = res;
    if (box) {
      box.innerHTML = renderTeacherEssayAiBoxHTML(i, res, maxPts);
      typeset(box);
    }
    const scInp = document.getElementById('teSc_' + i);
    if (scInp) scInp.value = res.totalScore;
    syncRubricCheckboxesFromAi(i, res, qRef.rubric || []);

    const copyBtn = document.getElementById('teCopyAiBtn_' + i);
    if (copyBtn) copyBtn.style.display = 'inline-flex';
    const ta = document.getElementById('teCmt_' + i);
    if (ta) {
      const hadText = ta.value.trim().length > 0;
      teacherCopyAiCommentToBox(i, false, true);
      if (hadText && !opts.silent) {
        toast(`🤖 AI đã chấm Bài ${i+1}: ${res.totalScore.toFixed(2)}đ & cập nhật ô nhận xét GV (bấm ↩️ Hoàn tác nếu muốn giữ lời cũ)!`);
      } else if (!opts.silent) {
        toast(`🤖 AI đã chấm Bài ${i+1}: ${res.totalScore.toFixed(2)}đ & tự điền sẵn nhận xét vào ô GV!`);
      }
    }
    const hdrBtns = document.getElementById('teEssayHdrBtns_' + i);
    if (hdrBtns && !hdrBtns.querySelector('[data-ai-quick="1"]')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-outline btn-sm'; b.dataset.aiQuick = '1';
      b.textContent = `📋 Lấy điểm & NX AI (${res.totalScore.toFixed(2)}đ)`;
      b.onclick = () => teacherApplyAiToEssay(i, 'replace');
      hdrBtns.appendChild(b);
    } else if (hdrBtns) {
      const qb = hdrBtns.querySelector('[data-ai-quick="1"]');
      if (qb) qb.textContent = `📋 Lấy điểm & NX AI (${res.totalScore.toFixed(2)}đ)`;
    }
    updateTeacherEssayLiveTotal();
    return true;
  } catch (e) {
    if (box) box.innerHTML = `<div style="color:var(--danger); font-size:12.5px; margin-bottom:8px;">❌ Lỗi AI: ${esc(e.message)}</div>`;
    return false;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '🤖 AI chấm & điền nhận xét'; }
  }
}

async function teacherRunAiAllEssays(alsoOverall = false) {
  if (!_teActiveSub) return;
  const cfg = getTeacherActiveAiConfig();
  if (!cfg.apiKey && !cfg.proxyUrl) { toast('⚠️ Cô hãy cấu hình Proxy hoặc nhập API Key ở tab 🤖 Chẩn đoán AI trước nhé!'); return; }
  const b1 = document.getElementById('btnTeAiAll');
  const b2 = document.getElementById('btnTeAiAllPlusOverall');
  if (b1) b1.disabled = true;
  if (b2) b2.disabled = true;
  try {
    const essays = _teActiveSub.essayData || [];
    let graded = 0;
    for (let i = 0; i < essays.length; i++) {
      const ed = essays[i];
      if (!((ed.photos && ed.photos.length) || (ed.draft && ed.draft.trim()))) continue;
      if (graded > 0) await new Promise(r => setTimeout(r, 1100));
      const ok = await teacherRunAiOnEssay(i, { silent: true });
      if (ok) graded++;
    }
    toast(`🤖 AI đã chấm & điền sẵn nhận xét cho ${graded}/${essays.length} câu Tự luận!`);
    if (alsoOverall) {
      await new Promise(r => setTimeout(r, 600));
      await teacherGenerateOverallAiFeedback();
    }
  } finally {
    if (b1) b1.disabled = false;
    if (b2) b2.disabled = false;
  }
}

async function teacherGenerateOverallAiFeedback() {
  if (!_teActiveSub) return;
  const cfg = getTeacherActiveAiConfig();
  if (!cfg.apiKey && !cfg.proxyUrl) {
    toast('⚠️ Cô hãy cấu hình Proxy hoặc nhập API Key ở tab 🤖 Chẩn đoán AI trước nhé!');
    return;
  }
  const btn = document.getElementById('btnTeOverallAi');
  const stEl = document.getElementById('teOverallAiStatus');
  const tone = document.getElementById('teOverallAiTone')?.value || 'balanced';
  if (btn) { btn.disabled = true; btn.textContent = '⏳ AI đang tổng hợp cả 4 phần...'; }
  if (stEl) {
    stEl.style.display = 'block';
    stEl.style.background = 'var(--amber-soft)'; stEl.style.color = '#92400E';
    stEl.textContent = `⏳ ${AI_PROVIDERS[cfg.provider]?.name || 'AI'} (${cfg.models[0]}) đang phân tích kết quả cả 4 phần (Zero-PII)...`;
  }
  try {
    const res = await requestOverallAiFeedbackForSub(_teActiveSub, cfg, { tone, useLiveDom: true });
    const ta = document.getElementById('teOverallCmt');
    if (ta) {
      ta.dataset.prevVal = ta.value;
      ta.value = res.text;
      flashTextareaAutofill(ta);
      ta.focus();
    }
    const undoBtn = document.getElementById('teOverallUndoBtn');
    if (undoBtn) undoBtn.style.display = 'inline-flex';
    if (stEl) {
      stEl.style.background = 'var(--emerald-soft)'; stEl.style.color = '#065F46';
      stEl.textContent = `✅ Đã tạo nhận xét tổng quát cả 4 phần (${AI_PROVIDERS[res.usedProvider]?.name || res.usedProvider}: ${res.usedModel}) — Cô chỉnh sửa thêm rồi bấm 💾 Lưu & Trả bài nhé!`;
    }
    toast('✨ AI đã soạn xong Nhận xét toàn bài (cả 4 phần) vào ô GV!');
  } catch (e) {
    if (stEl) {
      stEl.style.background = 'var(--danger-soft)'; stEl.style.color = 'var(--danger)';
      stEl.textContent = '❌ Lỗi gọi AI nhận xét toàn bài: ' + e.message;
    }
    toast('❌ Không gọi được AI nhận xét toàn bài: ' + e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '✨ AI Nhận xét toàn bài (4 phần)'; }
  }
}

async function requestOverallAiFeedbackForSub(sb, cfg, opts = {}) {
  const tone = opts.tone || 'balanced';
  const toneInstruction = tone === 'concise'
    ? 'Viết thật ngắn gọn, súc tích trong đúng 2–3 câu (dưới 75 từ), đi thẳng vào điểm mạnh, lỗi cần khắc phục và lời động viên.'
    : tone === 'detailed'
      ? 'Viết chi tiết, mạch lạc theo 3 gạch đầu dòng rõ ràng: (1) Đánh giá kết quả cả 4 phần & năng lực nổi bật, (2) Các lỗ hổng/lỗi sai cụ thể cần khắc phục ngay, (3) Hướng dẫn lộ trình tự ôn luyện tuần tới. Khoảng 110–150 từ.'
      : 'Viết tự nhiên như lời cô giáo nhận xét trực tiếp vào bài kiểm tra của học sinh (4–5 câu, khoảng 80–115 từ): khen điểm mạnh cụ thể, chỉ rõ lỗi sai trọng tâm ở cả Trắc nghiệm & Tự luận, kèm lời khuyên khích lệ ấm áp.';

  const essays = Array.isArray(sb.essayData) ? sb.essayData : [];
  const hasEssays = essays.length > 0;
  const p13 = Number(sb.p1 || 0) + Number(sb.p2 || 0) + Number(sb.p3 || 0);
  let p4 = 0, maxEs = 0;
  const essaySummaryLines = essays.map((ed, i) => {
    const mx = Number(ed.maxPts || 1);
    maxEs += mx;
    const rev = (sb.essayReviews || [])[i];
    const aiG = ed.aiGrade;
    const sc = opts.useLiveDom
      ? Math.max(0, Math.min(mx, parseFloat(document.getElementById('teSc_' + i)?.value) || 0))
      : (rev && typeof rev.teacherScore === 'number'
          ? Number(rev.teacherScore)
          : (aiG && typeof aiG.totalScore === 'number' ? Number(aiG.totalScore) : 0));
    p4 += sc;
    const cmt = opts.useLiveDom
      ? (document.getElementById('teCmt_' + i)?.value || '').trim()
      : (rev?.teacherComment || (aiG ? formatAiEssayFeedbackForTeacher(aiG) : ''));
    const detail = cmt
      || (aiG ? `Điểm tốt: ${aiG.strengths || ''}; Lỗi: ${aiG.errors || ''}` : ((ed.photoCount > 0 || (ed.photos && ed.photos.length) || ed.draft) ? 'Có làm bài' : 'Bỏ trống'));
    return `- Bài Tự luận ${i+1} (${sc.toFixed(2)}/${mx.toFixed(2)}đ): ${detail.replace(/\s+/g, ' ').slice(0, 220)}`;
  });
  p4 = +p4.toFixed(2);
  const maxRaw = Number(sb.maxRaw || (7 + maxEs));
  const scaled = hasEssays
    ? (maxRaw > 0 ? Math.min(10, +(((p13 + p4) / maxRaw) * 10).toFixed(2)) : 0)
    : Number(sb.score || 0);

  const allQRef = getCmsAllItemsWithStatus('questions');
  const qMap = new Map(allQRef.map(q => [q.id, q]));
  const lessonMap = new Map(LESSONS.map(l => [l.id, l.name]));
  const wrongLessonCounts = {};
  const wrongItemsBrief = [];
  (sb.wrongIds || []).forEach(qid => {
    const q = qMap.get(qid);
    if (!q) return;
    const lName = lessonMap.get(q.lessonId) || q.lessonId || 'Chuyên đề';
    wrongLessonCounts[lName] = (wrongLessonCounts[lName] || 0) + 1;
    if (wrongItemsBrief.length < 8) {
      const typeLbl = q.type === 'mcq' ? 'P1-TN' : q.type === 'tf' ? 'P2-Đ/S' : q.type === 'sa' ? 'P3-TLN' : 'P4-TL';
      const shortStem = String(q.text || '').replace(/\s+/g, ' ').slice(0, 85);
      wrongItemsBrief.push(`- [${typeLbl} | ${q.lessonId} | Lỗi ${q.errCode || 'L1'}]: ${shortStem}...`);
    }
  });

  const nl = sb.nlPct || {};
  const ec = sb.errCounts || {};
  const durationMin = sb.durationSec ? Math.round(sb.durationSec / 60) : null;

  // TUYỆT ĐỐI ZERO-PII (Luật BVDLCN 91/2025): Không chứa Họ tên, Lớp, Trường học của học sinh!
  const prompt = `Bạn là cô giáo dạy Vật lí 10 THPT (chương trình GDPT 2018 Việt Nam) tận tâm, giàu kinh nghiệm sư phạm.
Hãy viết lời nhận xét TỔNG QUÁT TOÀN BÀI gửi trực tiếp cho học sinh (xưng hô "em", không dùng tên riêng, không dùng tiêu đề thừa như "Nhận xét:", không dùng ký hiệu Markdown như ** hoặc ##) dựa trên kết quả ĐẦY ĐỦ CẢ 4 PHẦN bài làm dưới đây:

=== HỒ SƠ KẾT QUẢ BÀI KIỂM TRA (ẨN DANH 100%) ===
- Đề kiểm tra: ${sb.examTitle || 'Kiểm tra Vật lí 10'}
- Tổng điểm chính thức (thang 10): ${scaled.toFixed(2)} / 10${durationMin ? ` (Thời gian làm bài: ${durationMin} phút)` : ''}
- Điểm từng phần:
  + Phần I (Trắc nghiệm 4 lựa chọn): ${Number(sb.p1||0).toFixed(2)} đ
  + Phần II (Đúng / Sai): ${Number(sb.p2||0).toFixed(2)} đ
  + Phần III (Trả lời ngắn): ${Number(sb.p3||0).toFixed(2)} đ
  + Phần IV (Tự luận): ${hasEssays ? `${p4.toFixed(2)} / ${maxEs.toFixed(2)} đ` : 'Đề không có phần tự luận'}
- Mức độ đạt 3 trục năng lực Vật lí (GDPT 2018):
  + NL1 (Nhận thức Vật lí): ${nl.NL1 ?? 'Chưa có'}%
  + NL2 (Tìm hiểu tự nhiên/Đồ thị/Thực nghiệm): ${nl.NL2 ?? 'Chưa có'}%
  + NL3 (Vận dụng kiến thức vào thực tiễn): ${nl.NL3 ?? 'Chưa có'}%
- Phân loại lỗi sai Trắc nghiệm (P1–P3):
  + L1 (Nhớ khái niệm/công thức): ${ec.L1 || 0} câu
  + L2 (Đổi đơn vị SI/tính toán/dấu): ${ec.L2 || 0} câu
  + L3 (Đọc đồ thị/phân tích hiện tượng): ${ec.L3 || 0} câu
  + L4 (Vận dụng/Sơ đồ lực FBD/tổng hợp): ${ec.L4 || 0} câu
- Chuyên đề còn sai nhiều: ${Object.entries(wrongLessonCounts).map(([k,v]) => `${k} (${v} câu)`).join('; ') || 'Không sai câu trắc nghiệm nào'}
${wrongItemsBrief.length ? `- Một số câu trắc nghiệm sai tiêu biểu:\n${wrongItemsBrief.join('\n')}` : ''}
${essaySummaryLines.length ? `- Chi tiết kết quả Phần IV (Tự luận):\n${essaySummaryLines.join('\n')}` : ''}

=== YÊU CẦU PHONG CÁCH ===
${toneInstruction}
Chỉ trả về nội dung lời nhận xét thuần văn bản tiếng Việt tự nhiên để cô giáo có thể chỉnh sửa thêm vài ý và gửi trả ngay cho học sinh.`;

  const res = await callUniversalAI({
    provider: cfg.provider,
    models: cfg.models,
    apiKey: cfg.proxyUrl && cfg.provider === 'gemini' ? '' : cfg.apiKey,
    proxyUrl: cfg.provider === 'gemini' ? cfg.proxyUrl : '',
    customEndpoint: cfg.customEndpoint,
    prompt,
    expectJson: false,
    temperature: 0.35,
    maxTokens: 700
  });
  const quoteStripRe = new RegExp('^[\\x22\\x27\\u201C]+|[\\x22\\x27\\u201D]+$', 'g');
  const cleaned = String(res.text || '')
    .replace(quoteStripRe, '')
    .replace(/^\s*(?:Nhận\s*xét(?:\s*toàn\s*bài|\s*chung)?\s*:)\s*/i, '')
    .replace(/\*\*/g, '')
    .trim();
  if (!cleaned) throw new Error('AI trả về nội dung trống.');
  return { text: cleaned, usedModel: res.usedModel, usedProvider: res.usedProvider, p4, scaled };
}

/* === V7.8 PROMAX: CLASS-WIDE BATCH AI ESSAY GRADING QUEUE === */
const _batchAiQueue = { running: false, paused: false, stopRequested: false };

function getBatchAiFilteredCandidates() {
  const clsF = document.getElementById('tEssayClassFilter')?.value || 'ALL';
  const stF  = document.getElementById('tEssayStatusFilter')?.value || 'PENDING';
  const kw   = (document.getElementById('tEssaySearch')?.value || '').trim().toLowerCase();
  const mode = document.getElementById('tBatchAiMode')?.value || 'ESSAY_AND_OVERALL';
  const force = !!document.getElementById('tBatchAiForceRegrade')?.checked;

  const list = (teacherCache.submissions || []).filter(sb => {
    if (!Array.isArray(sb.essayData) || !sb.essayData.length) return false;
    if (clsF !== 'ALL' && (sb.studentClass || '').toUpperCase() !== clsF) return false;
    if (stF === 'PENDING' && sb.reviewStatus === 'REVIEWED') return false;
    if (stF === 'REVIEWED' && sb.reviewStatus !== 'REVIEWED') return false;
    if (kw && !(String(sb.studentName||'') + ' ' + String(sb.examTitle||'')).toLowerCase().includes(kw)) return false;

    const needEssay = sb.essayData.some(ed => {
      const hasWork = Number(ed.photoCount ?? (ed.photos?.length || 0)) > 0 || (ed.draft && ed.draft.trim());
      return hasWork && (force || !ed.aiGrade);
    });
    const needOverall = force || !String(sb.teacherComment || '').trim();
    if (mode === 'ESSAY_ONLY') return needEssay;
    if (mode === 'OVERALL_ONLY') return needOverall;
    return needEssay || needOverall;
  }).sort((a, b) => new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0));
  return list;
}

function updateBatchAiQueueCount() {
  const cands = getBatchAiFilteredCandidates();
  const b1 = document.getElementById('tBatchAiCountBadge');
  const b2 = document.getElementById('tBatchAiBtnCnt');
  if (b1) b1.textContent = `${cands.length} bài cần AI xử lí`;
  if (b2) b2.textContent = cands.length;
}

function appendBatchAiLog(line, color = '') {
  const box = document.getElementById('tBatchAiLog');
  if (!box) return;
  const ts = new Date().toLocaleTimeString('vi-VN', { hour12: false });
  const row = document.createElement('div');
  if (color) row.style.color = color;
  row.textContent = `[${ts}] ${line}`;
  box.appendChild(row);
  box.scrollTop = box.scrollHeight;
}

async function batchAiInterruptibleWait(ms) {
  let elapsed = 0;
  while (elapsed < ms) {
    if (_batchAiQueue.stopRequested) return false;
    while (_batchAiQueue.paused && !_batchAiQueue.stopRequested) {
      await new Promise(r => setTimeout(r, 250));
    }
    if (_batchAiQueue.stopRequested) return false;
    const step = Math.min(250, ms - elapsed);
    await new Promise(r => setTimeout(r, step));
    elapsed += step;
  }
  return !_batchAiQueue.stopRequested;
}

function togglePauseTeacherBatchAiQueue() {
  if (!_batchAiQueue.running) return;
  _batchAiQueue.paused = !_batchAiQueue.paused;
  const btn = document.getElementById('btnBatchAiPause');
  const st = document.getElementById('tBatchAiStatusTxt');
  if (_batchAiQueue.paused) {
    if (btn) btn.textContent = '▶️ Tiếp tục';
    if (st) st.textContent = '⏸️ Hàng đợi đang tạm dừng (bấm ▶️ Tiếp tục hoặc ⏹️ Dừng hẳn)...';
    appendBatchAiLog('⏸️ Cô đã tạm dừng hàng đợi.', '#B45309');
  } else {
    if (btn) btn.textContent = '⏸️ Tạm dừng';
    appendBatchAiLog('▶️ Đang tiếp tục chạy hàng đợi...', '#059669');
  }
}

function stopTeacherBatchAiQueue() {
  if (!_batchAiQueue.running) return;
  _batchAiQueue.stopRequested = true;
  _batchAiQueue.paused = false;
  appendBatchAiLog('⏹️ Đang dừng an toàn sau lượt hiện tại...', '#DC2626');
}

async function saveBatchAiDraftToFirebase(sb) {
  const p13 = Number(sb.p1 || 0) + Number(sb.p2 || 0) + Number(sb.p3 || 0);
  let p4Ai = 0, maxEs = 0;
  const cleanEssayData = (sb.essayData || []).map((ed) => {
    const mx = Number(ed.maxPts || 1);
    maxEs += mx;
    if (ed.aiGrade && typeof ed.aiGrade.totalScore === 'number') {
      p4Ai += Math.max(0, Math.min(mx, Number(ed.aiGrade.totalScore)));
    }
    const { photos, ...meta } = ed;
    const cnt = Number(ed.photoCount ?? (Array.isArray(photos) ? photos.length : 0));
    return { ...meta, photoCount: cnt, photoSplit: true };
  });
  p4Ai = +p4Ai.toFixed(2);
  const maxRaw = Number(sb.maxRaw || (7 + maxEs));
  const estScore = maxRaw > 0 ? Math.min(10, +(((p13 + p4Ai) / maxRaw) * 10).toFixed(2)) : Number(sb.score || 0);

  const isAlreadyReviewed = sb.reviewStatus === 'REVIEWED';
  const nextStatus = isAlreadyReviewed ? 'REVIEWED' : 'AI_GRADED_PENDING_TEACHER';
  const updatedSub = {
    ...sb,
    p4: isAlreadyReviewed ? Number(sb.p4 || 0) : p4Ai,
    score: isAlreadyReviewed ? Number(sb.score || 0) : estScore,
    essayData: cleanEssayData,
    reviewStatus: nextStatus,
    aiBatchGradedAt: new Date().toISOString()
  };
  delete updatedSub.cKey; delete updatedSub.subId;
  delete updatedSub._photosLoaded; delete updatedSub._annotatedMapCache;

  await fbRequest(`submissions/${encodeURIComponent(sb.cKey)}/${encodeURIComponent(sb.subId)}`, 'PUT', updatedSub, true);

  // Đồng bộ lại vào RAM (giữ nguyên cờ ảnh đã tách)
  sb.p4 = updatedSub.p4;
  sb.score = updatedSub.score;
  sb.reviewStatus = updatedSub.reviewStatus;
  sb.aiBatchGradedAt = updatedSub.aiBatchGradedAt;
}

async function startTeacherBatchAiQueue() {
  if (_batchAiQueue.running) return;
  const cfg = getTeacherActiveAiConfig();
  if (!cfg.apiKey && !cfg.proxyUrl) {
    toast('⚠️ Cô hãy cấu hình Proxy hoặc nhập API Key ở tab 🤖 Chẩn đoán AI trước khi chạy hàng đợi!');
    return;
  }
  const cands = getBatchAiFilteredCandidates();
  if (!cands.length) {
    toast('ℹ️ Không còn bài nào trong bộ lọc cần AI xử lí (cô có thể tick "Chấm lại cả câu đã có AI" nếu muốn chạy lại).');
    return;
  }

  const mode = document.getElementById('tBatchAiMode')?.value || 'ESSAY_AND_OVERALL';
  const delayMs = Math.max(1500, Number(document.getElementById('tBatchAiDelay')?.value || 3500));
  const tone = document.getElementById('tBatchAiTone')?.value || 'balanced';
  const saveCloud = !!document.getElementById('tBatchAiSaveCloud')?.checked;
  const force = !!document.getElementById('tBatchAiForceRegrade')?.checked;

  const modeLabel = mode === 'ESSAY_ONLY'
    ? 'Chỉ chấm câu Tự luận'
    : mode === 'OVERALL_ONLY' ? 'Chỉ viết sẵn Nhận xét toàn bài (4 phần)' : 'Chấm Tự luận + Viết sẵn Nhận xét toàn bài (4 phần)';
  const ok = await uiConfirm(
    `Chạy hàng đợi AI cho ${cands.length} bài nộp đang lọc?\n• Chế độ: ${modeLabel}\n• Giãn cách chống 429: ${(delayMs/1000).toFixed(1)}s / lượt gọi AI\n• Bảo mật: Zero-PII 100% (không gửi Họ tên/Lớp)\n• Lưu ý: AI chỉ lưu nháp điểm & nhận xét sẵn — CHƯA tự trả bài cho HS!`,
    { title: '🤖 Khởi chạy Hàng đợi AI chấm cả lớp', okText: `🚀 Chạy ${cands.length} bài` }
  );
  if (!ok) return;

  _batchAiQueue.running = true;
  _batchAiQueue.paused = false;
  _batchAiQueue.stopRequested = false;

  const btnStart = document.getElementById('btnBatchAiStart');
  const btnPause = document.getElementById('btnBatchAiPause');
  const btnStop  = document.getElementById('btnBatchAiStop');
  const progWrap = document.getElementById('tBatchAiProgressWrap');
  const progFill = document.getElementById('tBatchAiProgFill');
  const stTxt    = document.getElementById('tBatchAiStatusTxt');
  const statTxt  = document.getElementById('tBatchAiStatsTxt');
  const logBox   = document.getElementById('tBatchAiLog');

  if (btnStart) btnStart.disabled = true;
  if (btnPause) { btnPause.style.display = 'inline-flex'; btnPause.textContent = '⏸️ Tạm dừng'; }
  if (btnStop)  btnStop.style.display = 'inline-flex';
  if (progWrap) progWrap.style.display = 'block';
  if (logBox)   logBox.innerHTML = '';

  const allQRef = getCmsAllItemsWithStatus('questions');
  const qMap = new Map(allQRef.map(q => [q.id, q]));

  let doneOk = 0, skipped = 0, failed = 0, apiCalls = 0;
  const updateProgressUI = (idx, label) => {
    const pct = Math.round((idx / cands.length) * 100);
    if (progFill) progFill.style.width = `${pct}%`;
    if (stTxt) stTxt.textContent = label;
    if (statTxt) statTxt.textContent = `✅ ${doneOk} • ⏭️ ${skipped} • ❌ ${failed} (${idx}/${cands.length})`;
  };

  appendBatchAiLog(`🚀 Bắt đầu hàng đợi ${cands.length} bài • Provider: ${AI_PROVIDERS[cfg.provider]?.name || cfg.provider} (${cfg.models[0]}) • Giãn cách ${(delayMs/1000).toFixed(1)}s`, '#4338CA');

  try {
    for (let idx = 0; idx < cands.length; idx++) {
      while (_batchAiQueue.paused && !_batchAiQueue.stopRequested) {
        await new Promise(r => setTimeout(r, 250));
      }
      if (_batchAiQueue.stopRequested) break;

      const sb = cands[idx];
      const tagStu = `${sb.studentName} (${sb.studentClass})`;
      updateProgressUI(idx, `⏳ Đang xử lí bài ${idx + 1}/${cands.length}: ${tagStu}...`);

      let changedThisSub = false;
      let hadErrorThisSub = false;

      // 1. Chấm các câu Tự luận nếu chế độ yêu cầu
      if (mode === 'ESSAY_ONLY' || mode === 'ESSAY_AND_OVERALL') {
        const essaysToGrade = (sb.essayData || []).map((ed, qi) => ({ ed, qi })).filter(({ ed }) => {
          const hasWork = Number(ed.photoCount ?? (ed.photos?.length || 0)) > 0 || (ed.draft && ed.draft.trim());
          return hasWork && (force || !ed.aiGrade);
        });

        if (essaysToGrade.length) {
          // Tải riêng ảnh viết tay từ nhánh essay_photos nếu cần
          const needPhoto = essaysToGrade.some(({ ed }) => Number(ed.photoCount || 0) > 0 && !(ed.photos && ed.photos.length));
          let fetchedBundle = false;
          if (needPhoto && !sb._photosLoaded) {
            try {
              const bundle = await fbRequest(`essay_photos/${encodeURIComponent(sb.cKey)}/${encodeURIComponent(sb.subId)}`, 'GET', null, true);
              if (bundle && typeof bundle === 'object' && bundle.raw && typeof bundle.raw === 'object') {
                (sb.essayData || []).forEach((ed, qi) => {
                  const arr = bundle.raw[String(qi)];
                  if (Array.isArray(arr) && arr.length) ed.photos = arr;
                });
                fetchedBundle = true;
              }
            } catch (e) {
              appendBatchAiLog(`⚠️ ${tagStu}: Không tải được ảnh từ essay_photos (${e.message})`, '#B45309');
            }
          }

          for (const { ed, qi } of essaysToGrade) {
            if (_batchAiQueue.stopRequested) break;
            if (apiCalls > 0) {
              const keepGoing = await batchAiInterruptibleWait(delayMs);
              if (!keepGoing) break;
            }
            const qRef = qMap.get(ed.qId) || { text: ed.text, points: ed.maxPts, solution: '', rubric: [] };
            try {
              apiCalls++;
              const res = await callGeminiVisionEssayGrader(qRef, ed.photos || [], ed.draft || '', cfg.apiKey, cfg.models[0], cfg.proxyUrl, cfg);
              ed.aiGrade = res;
              changedThisSub = true;
              appendBatchAiLog(`  ✓ ${tagStu} – Bài TL ${qi + 1}: ${res.totalScore.toFixed(2)}/${Number(ed.maxPts||1).toFixed(2)}đ`, '#065F46');
            } catch (e) {
              hadErrorThisSub = true;
              const msg = String(e?.message || e);
              appendBatchAiLog(`  ✗ ${tagStu} – Bài TL ${qi + 1} lỗi: ${msg}`, '#DC2626');
              if (/429|rate limit|quota|resource exhausted/i.test(msg)) {
                appendBatchAiLog('  ⏳ Phát hiện giới hạn tốc độ 429 — tự nghỉ thêm 8 giây...', '#B45309');
                const kg = await batchAiInterruptibleWait(8000);
                if (!kg) break;
              }
            }
          }
          // Giải phóng ảnh khỏi RAM ngay sau khi chấm để tiết kiệm bộ nhớ khi chạy cả lớp 45 HS
          if (fetchedBundle) {
            (sb.essayData || []).forEach(ed => { delete ed.photos; });
          }
        }
      }

      if (_batchAiQueue.stopRequested) break;

      // 2. Viết sẵn Nhận xét toàn bài (4 phần – Zero-PII) nếu chế độ yêu cầu
      if (mode === 'OVERALL_ONLY' || mode === 'ESSAY_AND_OVERALL') {
        const needOverall = force || !String(sb.teacherComment || '').trim();
        if (needOverall) {
          if (apiCalls > 0) {
            const keepGoing = await batchAiInterruptibleWait(delayMs);
            if (!keepGoing) break;
          }
          try {
            apiCalls++;
            const ovRes = await requestOverallAiFeedbackForSub(sb, cfg, { tone, useLiveDom: false });
            sb.teacherComment = ovRes.text;
            sb.aiOverallDraft = true;
            changedThisSub = true;
            appendBatchAiLog(`  ✨ ${tagStu}: Đã viết sẵn Nhận xét toàn bài (${ovRes.scaled.toFixed(2)}đ • ${ovRes.usedModel})`, '#4338CA');
          } catch (e) {
            hadErrorThisSub = true;
            const msg = String(e?.message || e);
            appendBatchAiLog(`  ✗ ${tagStu} – Lỗi viết NX toàn bài: ${msg}`, '#DC2626');
            if (/429|rate limit|quota|resource exhausted/i.test(msg)) {
              appendBatchAiLog('  ⏳ Phát hiện giới hạn tốc độ 429 — tự nghỉ thêm 8 giây...', '#B45309');
              const kg = await batchAiInterruptibleWait(8000);
              if (!kg) break;
            }
          }
        }
      }

      // 3. Lưu nháp AI lên Firebase (submissions/ — CHƯA publish sang essay_reviews!)
      if (changedThisSub && saveCloud) {
        try {
          await saveBatchAiDraftToFirebase(sb);
        } catch (e) {
          hadErrorThisSub = true;
          appendBatchAiLog(`  ⚠️ ${tagStu}: Chấm xong nhưng lưu nháp Firebase lỗi (${e.message})`, '#B45309');
        }
      }

      if (changedThisSub && !hadErrorThisSub) doneOk++;
      else if (hadErrorThisSub) failed++;
      else skipped++;

      updateProgressUI(idx + 1, `✅ Đã xong ${idx + 1}/${cands.length}: ${tagStu}`);
      renderTeacherEssays();
    }

    if (_batchAiQueue.stopRequested) {
      updateProgressUI(doneOk + skipped + failed, `⏹️ Đã dừng hàng đợi: ✅ ${doneOk} thành công, ⏭️ ${skipped} bỏ qua, ❌ ${failed} lỗi.`);
      toast(`⏹️ Đã dừng hàng đợi AI (Hoàn thành ${doneOk} bài).`);
    } else {
      updateProgressUI(cands.length, `🎉 Hoàn tất Hàng đợi AI cả lớp! (${doneOk} bài đã sẵn sàng để cô duyệt & trả bài)`);
      appendBatchAiLog(`🎉 HOÀN TẤT: ${doneOk} bài thành công, ${skipped} bỏ qua, ${failed} lỗi. Cô bấm 🔍 Chấm bài để rà soát & Lưu trả bài nhé!`, '#059669');
      toast(`🎉 Hàng đợi AI đã chấm & viết sẵn nhận xét xong ${doneOk}/${cands.length} bài!`);
    }
  } finally {
    _batchAiQueue.running = false;
    _batchAiQueue.paused = false;
    _batchAiQueue.stopRequested = false;
    if (btnStart) btnStart.disabled = false;
    if (btnPause) btnPause.style.display = 'none';
    if (btnStop)  btnStop.style.display = 'none';
    renderTeacherEssays();
    renderTeacherOverview();
  }
}

function exportTeacherEssaysCSV() {
  const rows = (teacherCache.submissions || []).filter(sb => Array.isArray(sb.essayData) && sb.essayData.length > 0);
  if (!rows.length) { toast('⚠️ Chưa có bài nộp Tự luận nào để xuất!'); return; }
  const header = ['STT','Ho va ten','Lop','De thi','So anh TL','Diem P1-P3','Diem P4 AI','Diem P4 GV','Tong diem','Trang thai','Nhan xet chung GV','Thoi gian nop'];
  const lines = [header.join(',')];
  rows.forEach((sb, idx) => {
    const p13 = (Number(sb.p1||0) + Number(sb.p2||0) + Number(sb.p3||0)).toFixed(2);
    const photoCnt = (sb.essayData||[]).reduce((s, e) => s + Number(e.photoCount ?? (e.photos?.length || 0)), 0);
    const aiSum = (sb.essayData||[]).reduce((s, e) => s + (e.aiGrade ? Number(e.aiGrade.totalScore||0) : 0), 0);
    const hasAi = (sb.essayData||[]).some(e => e.aiGrade);
    lines.push([
      idx + 1, `"${String(sb.studentName||'').replace(/"/g,'""')}"`, `"${sb.studentClass||''}"`,
      `"${String(sb.examTitle||'').replace(/"/g,'""')}"`, photoCnt, p13,
      hasAi ? aiSum.toFixed(2) : '', sb.reviewStatus === 'REVIEWED' ? Number(sb.p4||0).toFixed(2) : '',
      Number(sb.score||0).toFixed(2), sb.reviewStatus || '',
      `"${String(sb.teacherComment||'').replace(/"/g,'""')}"`, `"${sb.submittedAt||''}"`
    ].join(','));
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `Cham_Tu_Luan_VL10_${todayStr()}.csv`; a.click();
  toast('📥 Đã xuất bảng chấm Tự luận (.CSV) thành công!');
}
let _teSavingReview = false;
async function saveTeacherEssayReview(openNextPending = false) {
  if (!_teActiveSub || _teSavingReview) return;
  _teSavingReview = true;
  const btnRet = document.getElementById('btnTeSaveReturn');
  const btnNxt = document.getElementById('btnTeSaveNext');
  if (btnRet) { btnRet.disabled = true; btnRet.textContent = '⏳ Đang lưu...'; }
  if (btnNxt) { btnNxt.disabled = true; btnNxt.textContent = '⏳ Đang lưu...'; }
  const sb = _teActiveSub;
  const p13 = Number(sb.p1||0) + Number(sb.p2||0) + Number(sb.p3||0);
  let p4 = 0, maxEs = 0;
  const annotatedMapToSave = {};
  const essayReviews = (sb.essayData || []).map((ed, i) => {
    const mx = Number(ed.maxPts || 1);
    maxEs += mx;
    const sc = Math.max(0, Math.min(mx, Math.round((parseFloat(document.getElementById('teSc_' + i)?.value) || 0) * 100) / 100));
    const cmt = (document.getElementById('teCmt_' + i)?.value || '').trim();
    p4 += sc;
    const annotatedPhotos = [];
    (ed.photos || []).forEach((_, pi) => {
      const aUrl = _teAnnotatedMap[`${i}_${pi}`];
      if (aUrl) {
        annotatedPhotos.push({ page: pi + 1, dataUrl: aUrl });
        annotatedMapToSave[`${i}_${pi}`] = aUrl;
      }
    });
    return {
      qId: ed.qId,
      maxPts: mx,
      aiScore: ed.aiGrade ? Number(ed.aiGrade.totalScore) : null,
      teacherScore: sc,
      teacherComment: cmt,
      annotatedPhotos
    };
  });
  const hasEssays = Array.isArray(sb.essayData) && sb.essayData.length > 0;
  let newScore;
  if (hasEssays) {
    p4 = +p4.toFixed(2);
    const maxRaw = Number(sb.maxRaw || (7 + maxEs));
    newScore = maxRaw > 0 ? Math.min(10, +(((p13 + p4) / maxRaw) * 10).toFixed(2)) : 0;
  } else {
    p4 = Number(sb.p4 || 0);
    newScore = Number(sb.score || 0);
  }
  const overallCmt = (document.getElementById('teOverallCmt')?.value || '').trim();
  const nowIso = new Date().toISOString();

  // Tách ảnh gốc bài cũ (nếu còn nằm inline) & loại bỏ toàn bộ base64 khỏi nhánh submissions/ để siêu nhẹ
  const legacyRawPhotos = {};
  const cleanEssayData = (sb.essayData || []).map((ed, qi) => {
    const { photos, ...meta } = ed;
    const cnt = Number(ed.photoCount ?? (Array.isArray(photos) ? photos.length : 0));
    if (Array.isArray(photos) && photos.length && !ed.photoSplit) {
      legacyRawPhotos[String(qi)] = photos;
    }
    return { ...meta, photoCount: cnt, photoSplit: true };
  });
  const subEssayReviewsLight = essayReviews.map(r => ({
    qId: r.qId, maxPts: r.maxPts, aiScore: r.aiScore,
    teacherScore: r.teacherScore, teacherComment: r.teacherComment,
    annotatedCount: (r.annotatedPhotos || []).length
  }));

  const updatedSub = {
    ...sb,
    p4, score: newScore,
    essayData: cleanEssayData,
    essayReviews: subEssayReviewsLight,
    teacherComment: overallCmt,
    reviewStatus: 'REVIEWED',
    allowEssayResubmit: false,
    reviewedAt: nowIso,
    reviewedBy: teacherAuth.email || 'GV'
  };
  delete updatedSub.cKey; delete updatedSub.subId;
  delete updatedSub._photosLoaded; delete updatedSub._annotatedMapCache;

  try {
    if (Object.keys(legacyRawPhotos).length > 0) {
      await fbRequest(`essay_photos/${encodeURIComponent(sb.cKey)}/${encodeURIComponent(sb.subId)}/raw`, 'PUT', legacyRawPhotos, true);
    }
    if (Object.keys(annotatedMapToSave).length > 0) {
      await fbRequest(`essay_photos/${encodeURIComponent(sb.cKey)}/${encodeURIComponent(sb.subId)}/annotated`, 'PUT', annotatedMapToSave, true);
    }
    await fbRequest(`submissions/${encodeURIComponent(sb.cKey)}/${encodeURIComponent(sb.subId)}`, 'PUT', updatedSub, true);

    // Publish Zero-PII official feedback for student lookup (NO studentName, NO studentClass!)
    if (sb.reviewCode) {
      const zeroPiiReview = {
        subId: sb.subId,
        examTitle: sb.examTitle,
        status: 'REVIEWED',
        p1: sb.p1, p2: sb.p2, p3: sb.p3, p4,
        totalScore: newScore,
        essayReviews,
        overallComment: overallCmt,
        allowEssayResubmit: false,
        reviewedAt: nowIso
      };
      await fbRequest(`essay_reviews/${encodeURIComponent(sb.reviewCode)}`, 'PUT', zeroPiiReview, true);
    }

    // Giữ ảnh đã tải trong RAM của phiên GV để mở lại tức thì mà không tải lại mạng
    const inMemPhotos = (sb.essayData || []).map(ed => ed.photos || null);
    Object.assign(sb, updatedSub);
    (sb.essayData || []).forEach((ed, qi) => { if (inMemPhotos[qi]) ed.photos = inMemPhotos[qi]; });
    sb._photosLoaded = true;
    sb._annotatedMapCache = { ...annotatedMapToSave };

    const sKey = slugKey(sb.studentName);
    const stuRec = teacherCache.students.find(s => s.cKey === sb.cKey && s.sKey === sKey);
    if (stuRec && newScore > Number(stuRec.bestExam || 0)) {
      stuRec.bestExam = newScore;
      await fbRequest(`students/${encodeURIComponent(sb.cKey)}/${encodeURIComponent(sKey)}/bestExam`, 'PUT', newScore, true).catch(() => {});
    }

    renderTeacherEssays();
    renderTeacherOverview();
    toast(`✅ Đã lưu điểm chính thức (${newScore.toFixed(2)}đ) & tách nhẹ ảnh chấm đỏ lên Firebase!`);
    if (openNextPending) {
      const clsF = document.getElementById('tEssayClassFilter')?.value || 'ALL';
      const nextSub = (teacherCache.submissions || []).find(x =>
        Array.isArray(x.essayData) && x.essayData.length > 0 && x.reviewStatus !== 'REVIEWED' &&
        (clsF === 'ALL' || (x.studentClass || '').toUpperCase() === clsF)
      );
      if (nextSub) {
        openTeacherEssayModal(nextSub.cKey, nextSub.subId);
        return;
      }
      toast('🎉 Cô đã chấm xong toàn bộ bài Tự luận đang chờ!');
    }
    closeModal('teacherEssayModal');
  } catch (e) {
    toast('❌ Lỗi lưu bài chấm lên Firebase (Cô nhớ Publish Firebase Rules mới có nhánh essay_photos!): ' + e.message);
  } finally {
    _teSavingReview = false;
    if (btnRet) { btnRet.disabled = false; btnRet.textContent = '💾 Lưu & Trả bài'; }
    if (btnNxt) { btnNxt.disabled = false; btnNxt.textContent = '💾 Lưu & Chấm em kế tiếp ⏭️'; }
  }
}

/* ==================== V5: RED PEN CANVAS ANNOTATION ENGINE ==================== */
let _teAnnotatedMap = {};
const RP = {
  essayIdx: -1,
  photoIdx: -1,
  baseImg: null,
  rotDeg: 0,
  tool: 'pen',
  color: '#DC2626',
  width: 5,
  strokes: [],
  activeStroke: null,
  drawing: false,
  bound: false
};

function toggleRedPenRefPane() {
  const ws = document.getElementById('rpWorkspace');
  const btn = document.getElementById('rpToggleRefBtn');
  if (!ws) return;
  const hidden = ws.classList.toggle('rp-ref-hidden');
  if (btn) btn.textContent = hidden ? '📄 Hiện Đề & Đáp án' : '📄 Ẩn Đề & Đáp án';
}

function openRedPenStudio(essayIdx, photoIdx) {
  if (!_teActiveSub) return;
  const ed = _teActiveSub.essayData?.[essayIdx];
  const origSrc = ed?.photos?.[photoIdx];
  if (!origSrc) { toast('⚠️ Không tìm thấy ảnh bài làm gốc!'); return; }
  const prevEl = document.getElementById(`teImg_${essayIdx}_${photoIdx}`);
  const startSrc = prevEl?.dataset?.rotatedUrl || _teAnnotatedMap[`${essayIdx}_${photoIdx}`] || origSrc;
  RP.essayIdx = essayIdx;
  RP.photoIdx = photoIdx;
  RP.rotDeg = 0;
  RP.strokes = [];
  RP.activeStroke = null;
  RP.drawing = false;

  document.getElementById('rpModalTitle').textContent = `🖍️ Chấm đỏ Bài ${essayIdx + 1} – Trang ${photoIdx + 1} (${_teActiveSub.studentName})`;
  setRedPenTool('pen');
  setRedPenColor('#DC2626', 'red');
  updateRpStrokeCount();

  // Hiển thị Đề bài, Hình vẽ, Lời giải chuẩn & Rubric ngay bên cạnh Canvas chấm đỏ
  const refPane = document.getElementById('rpRefPane');
  if (refPane) {
    const allQRef = getCmsAllItemsWithStatus('questions');
    const qRef = allQRef.find(x => x.id === ed.qId) || {};
    const promptTxt = ed.text || qRef.text || '(Không có nội dung đề bài)';
    const promptImg = imgSrc(qRef.imgKey || ed.imgKey || '');
    const rubric = Array.isArray(qRef.rubric) ? qRef.rubric : [];
    refPane.innerHTML = `
      <div style="font-weight:900; color:var(--primary); font-size:13px; margin-bottom:6px; border-bottom:1.5px solid var(--border); padding-bottom:5px;">
        📋 ĐỀ BÀI ${essayIdx + 1} (${Number(ed.maxPts || qRef.points || 1).toFixed(2)}đ) • <code>${esc(ed.qId)}</code>
      </div>
      <div style="white-space:pre-line; margin-bottom:9px;">${esc(promptTxt)}</div>
      ${promptImg ? `<img src="${promptImg}" class="te-prompt-img" style="max-height:170px; margin-bottom:9px;" onclick="openLightbox(this.src,'Hình đề Bài ${essayIdx+1}')">` : ''}
      ${qRef.solution ? `<div style="background:var(--emerald-soft); border-left:3.5px solid var(--emerald); padding:8px 10px; border-radius:8px; margin-bottom:9px; white-space:pre-line;">
        <b style="color:#065F46;">✅ Lời giải chuẩn:</b>
${esc(qRef.solution)}
      </div>` : ''}
      ${rubric.length ? `<div style="background:var(--surface); border:1px solid var(--border); padding:8px 10px; border-radius:8px;">
        <b style="color:var(--primary);">📏 Biểu điểm Rubric:</b>
        ${rubric.map(r => `<div style="margin-top:3px;">• <b>[+${Number(r.pts||0).toFixed(2)}đ]</b> ${esc(r.desc)}</div>`).join('')}
      </div>` : ''}
    `;
    const ws = document.getElementById('rpWorkspace');
    const tBtn = document.getElementById('rpToggleRefBtn');
    if (ws) ws.classList.remove('rp-ref-hidden');
    if (tBtn) tBtn.textContent = '📄 Ẩn Đề & Đáp án';
  }

  const img = new Image();
  img.onload = () => {
    RP.baseImg = img;
    setupRedPenCanvasSize();
    renderRedPenCanvas();
    bindRedPenEvents();
    document.getElementById('redPenModal').classList.add('open');
    if (refPane) typeset(refPane);
  };
  img.onerror = () => toast('❌ Không tải được ảnh vào bảng chấm đỏ!');
  img.src = startSrc;
}

function setupRedPenCanvasSize() {
  const cv = document.getElementById('rpCanvas');
  if (!cv || !RP.baseImg) return;
  const rot90 = Math.abs(RP.rotDeg % 180) === 90;
  const natW = rot90 ? RP.baseImg.naturalHeight : RP.baseImg.naturalWidth;
  const natH = rot90 ? RP.baseImg.naturalWidth : RP.baseImg.naturalHeight;
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(natW, natH));
  cv.width = Math.max(300, Math.round(natW * scale));
  cv.height = Math.max(220, Math.round(natH * scale));
}

function setRedPenTool(tool) {
  RP.tool = tool;
  ['pen','ellipse','line','arrow','check','cross','text'].forEach(t => {
    document.getElementById('rpTool-' + t)?.classList.toggle('active', t === tool);
  });
  const tb = document.getElementById('rpTextBar');
  if (tb) tb.style.display = (tool === 'text') ? 'block' : 'none';
}

function setRedPenColor(hex, key) {
  RP.color = hex;
  ['red','green','blue','amber'].forEach(k => {
    document.getElementById('rpCol-' + k)?.classList.toggle('active', k === key);
  });
}

function setRedPenWidth(val) {
  RP.width = Math.max(2, Number(val) || 5);
}

function updateRpStrokeCount() {
  const el = document.getElementById('rpStrokeCnt');
  if (el) el.textContent = String(RP.strokes.length);
}

async function rotateRedPenBase() {
  if (!RP.baseImg) return;
  if (RP.strokes.length && !(await uiConfirm('Xoay ảnh nền sẽ xóa các nét vẽ tạm hiện tại (để không lệch vị trí). Tiếp tục xoay?', { okText: 'Xoay ảnh' }))) return;
  RP.strokes = [];
  RP.rotDeg = (RP.rotDeg + 90) % 360;
  setupRedPenCanvasSize();
  updateRpStrokeCount();
  renderRedPenCanvas();
}

function undoRedPen() {
  if (!RP.strokes.length) return;
  RP.strokes.pop();
  updateRpStrokeCount();
  renderRedPenCanvas();
}

async function clearRedPen() {
  if (!RP.strokes.length) {
    // Also offer resetting back to original un-annotated student image if opened on an already annotated image
    const origSrc = _teActiveSub?.essayData?.[RP.essayIdx]?.photos?.[RP.photoIdx];
    if (origSrc && RP.baseImg && RP.baseImg.src !== origSrc && await uiConfirm('Khôi phục lại ảnh bài làm GỐC chưa có nét chấm đỏ trước đó?', { okText: 'Khôi phục ảnh gốc' })) {
      const img = new Image();
      img.onload = () => { RP.baseImg = img; RP.rotDeg = 0; setupRedPenCanvasSize(); renderRedPenCanvas(); };
      img.src = origSrc;
    }
    return;
  }
  RP.strokes = [];
  updateRpStrokeCount();
  renderRedPenCanvas();
}

function getRpPoint(e) {
  const cv = document.getElementById('rpCanvas');
  const rect = cv.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (cv.width / rect.width),
    y: (e.clientY - rect.top) * (cv.height / rect.height)
  };
}

function bindRedPenEvents() {
  if (RP.bound) return;
  const cv = document.getElementById('rpCanvas');
  if (!cv) return;
  RP.bound = true;

  cv.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch {}
    const pt = getRpPoint(e);
    const scaleFactor = Math.max(0.85, Math.min(2.2, cv.width / 820));
    const sw = RP.width * scaleFactor;

    if (RP.tool === 'check' || RP.tool === 'cross') {
      RP.strokes.push({ type: RP.tool, color: RP.color, width: sw, x: pt.x, y: pt.y, size: 22 * scaleFactor });
      updateRpStrokeCount();
      renderRedPenCanvas();
      return;
    }
    if (RP.tool === 'text') {
      const txt = (document.getElementById('rpStampText')?.value || '').trim();
      if (!txt) { toast('⚠️ Cô hãy nhập chữ vào ô nhãn trước khi chạm lên ảnh!'); return; }
      RP.strokes.push({ type: 'text', color: RP.color, width: sw, x: pt.x, y: pt.y, text: txt, fontSize: Math.round(24 * scaleFactor) });
      updateRpStrokeCount();
      renderRedPenCanvas();
      return;
    }

    RP.drawing = true;
    if (RP.tool === 'pen') {
      RP.activeStroke = { type: 'pen', color: RP.color, width: sw, pts: [pt] };
    } else {
      RP.activeStroke = { type: RP.tool, color: RP.color, width: sw, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y };
    }
    renderRedPenCanvas();
  });

  cv.addEventListener('pointermove', (e) => {
    if (!RP.drawing || !RP.activeStroke) return;
    e.preventDefault();
    const pt = getRpPoint(e);
    if (RP.activeStroke.type === 'pen') {
      RP.activeStroke.pts.push(pt);
    } else {
      RP.activeStroke.x2 = pt.x;
      RP.activeStroke.y2 = pt.y;
    }
    renderRedPenCanvas();
  });

  const finishStroke = (e) => {
    if (!RP.drawing || !RP.activeStroke) return;
    RP.drawing = false;
    try { cv.releasePointerCapture(e.pointerId); } catch {}
    RP.strokes.push(RP.activeStroke);
    RP.activeStroke = null;
    updateRpStrokeCount();
    renderRedPenCanvas();
  };
  cv.addEventListener('pointerup', finishStroke);
  cv.addEventListener('pointercancel', finishStroke);
}

function drawSingleRedPenStroke(ctx, s) {
  ctx.save();
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (s.type === 'pen') {
    const pts = s.pts || [];
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, s.width / 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (pts.length > 1) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i+1].x) / 2;
        const my = (pts[i].y + pts[i+1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
    }
  } else if (s.type === 'ellipse') {
    const cx = (s.x1 + s.x2) / 2, cy = (s.y1 + s.y2) / 2;
    const rx = Math.max(4, Math.abs(s.x2 - s.x1) / 2);
    const ry = Math.max(4, Math.abs(s.y2 - s.y1) / 2);
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (s.type === 'line') {
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  } else if (s.type === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
    const ang = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
    const headLen = Math.max(14, s.width * 3.8);
    ctx.beginPath();
    ctx.moveTo(s.x2, s.y2);
    ctx.lineTo(s.x2 - headLen * Math.cos(ang - Math.PI / 6), s.y2 - headLen * Math.sin(ang - Math.PI / 6));
    ctx.moveTo(s.x2, s.y2);
    ctx.lineTo(s.x2 - headLen * Math.cos(ang + Math.PI / 6), s.y2 - headLen * Math.sin(ang + Math.PI / 6));
    ctx.stroke();
  } else if (s.type === 'check') {
    const sz = s.size || 24;
    ctx.lineWidth = Math.max(4, s.width * 1.25);
    ctx.beginPath();
    ctx.moveTo(s.x - sz * 0.55, s.y);
    ctx.lineTo(s.x - sz * 0.12, s.y + sz * 0.48);
    ctx.lineTo(s.x + sz * 0.72, s.y - sz * 0.58);
    ctx.stroke();
  } else if (s.type === 'cross') {
    const sz = s.size || 22;
    ctx.lineWidth = Math.max(4, s.width * 1.2);
    ctx.beginPath();
    ctx.moveTo(s.x - sz * 0.5, s.y - sz * 0.5);
    ctx.lineTo(s.x + sz * 0.5, s.y + sz * 0.5);
    ctx.moveTo(s.x + sz * 0.5, s.y - sz * 0.5);
    ctx.lineTo(s.x - sz * 0.5, s.y + sz * 0.5);
    ctx.stroke();
  } else if (s.type === 'text') {
    const fs = s.fontSize || 24;
    ctx.font = `900 ${fs}px "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(4, Math.round(fs * 0.22));
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.strokeText(s.text, s.x, s.y);
    ctx.fillStyle = s.color;
    ctx.fillText(s.text, s.x, s.y);
  }
  ctx.restore();
}

function renderRedPenCanvas() {
  const cv = document.getElementById('rpCanvas');
  if (!cv || !RP.baseImg) return;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, cv.width, cv.height);
  ctx.save();
  ctx.translate(cv.width / 2, cv.height / 2);
  ctx.rotate((RP.rotDeg * Math.PI) / 180);
  const rot90 = Math.abs(RP.rotDeg % 180) === 90;
  const dw = rot90 ? cv.height : cv.width;
  const dh = rot90 ? cv.width : cv.height;
  ctx.drawImage(RP.baseImg, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  RP.strokes.forEach(s => drawSingleRedPenStroke(ctx, s));
  if (RP.activeStroke) drawSingleRedPenStroke(ctx, RP.activeStroke);
}

function saveRedPenAnnotation() {
  const cv = document.getElementById('rpCanvas');
  if (!cv || RP.essayIdx < 0 || RP.photoIdx < 0) return;
  renderRedPenCanvas();
  let dataUrl = cv.toDataURL('image/jpeg', 0.82);
  if (dataUrl.length > 340000) dataUrl = cv.toDataURL('image/jpeg', 0.68);
  const key = `${RP.essayIdx}_${RP.photoIdx}`;
  _teAnnotatedMap[key] = dataUrl;

  const imgEl = document.getElementById(`teImg_${RP.essayIdx}_${RP.photoIdx}`);
  if (imgEl) {
    imgEl.src = dataUrl;
    imgEl.dataset.rot = '0';
    delete imgEl.dataset.rotatedUrl;
    imgEl.style.transform = '';
    if (imgEl.parentElement) imgEl.parentElement.style.borderColor = '#F87171';
  }
  const bdg = document.getElementById(`teAnnBadge_${RP.essayIdx}_${RP.photoIdx}`);
  if (bdg) bdg.style.display = 'inline-flex';
  const revBtn = document.getElementById(`teAnnRev_${RP.essayIdx}_${RP.photoIdx}`);
  if (revBtn) revBtn.style.display = 'inline-flex';

  closeModal('redPenModal');
  toast(`🖍️ Đã lưu ảnh chấm đỏ cho Bài ${RP.essayIdx + 1} – Trang ${RP.photoIdx + 1}! Bấm "Lưu & Trả bài" để gửi về học sinh.`);
}

function revertTeacherAnnotatedImg(essayIdx, photoIdx) {
  if (!_teActiveSub) return;
  const origSrc = _teActiveSub.essayData?.[essayIdx]?.photos?.[photoIdx];
  if (!origSrc) return;
  delete _teAnnotatedMap[`${essayIdx}_${photoIdx}`];
  const imgEl = document.getElementById(`teImg_${essayIdx}_${photoIdx}`);
  if (imgEl) {
    imgEl.src = origSrc;
    delete imgEl.dataset.rotatedUrl;
    if (imgEl.parentElement) imgEl.parentElement.style.borderColor = 'var(--border)';
  }
  const bdg = document.getElementById(`teAnnBadge_${essayIdx}_${photoIdx}`);
  if (bdg) bdg.style.display = 'none';
  const revBtn = document.getElementById(`teAnnRev_${essayIdx}_${photoIdx}`);
  if (revBtn) revBtn.style.display = 'none';
  toast('↩️ Đã khôi phục ảnh bài làm gốc của học sinh.');
}

let MX_UPLOADED_FILES = []; // [{ name, kind: 'text'|'binary', text?, mimeType?, base64? }]
let MX_STATE = {
  title: 'Kiểm tra Cuối kì I – Vật lí 10 (Ma trận chuẩn CV 7991)',
  durationMin: 45,
  tfMode: 'cv7991',
  specSummary: '',
  rows: []
};

/* --- Native Pure-JS DOCX Table & Text Extractor (Zero External Dependencies) --- */
async function extractDocxTextNative(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const dv = new DataView(arrayBuffer);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Tệp .docx không đúng cấu trúc ZIP hợp lệ.');
  const cdEntries = dv.getUint16(eocd + 10, true);
  let cdOffset = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');

  let docXmlStr = '';
  for (let i = 0; i < cdEntries; i++) {
    if (dv.getUint32(cdOffset, true) !== 0x02014b50) break;
    const compMethod = dv.getUint16(cdOffset + 10, true);
    const compSize = dv.getUint32(cdOffset + 20, true);
    const nameLen = dv.getUint16(cdOffset + 28, true);
    const extraLen = dv.getUint16(cdOffset + 30, true);
    const commentLen = dv.getUint16(cdOffset + 32, true);
    const localHeaderOff = dv.getUint32(cdOffset + 42, true);
    const fileName = dec.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    if (fileName === 'word/document.xml') {
      const lNameLen = dv.getUint16(localHeaderOff + 26, true);
      const lExtraLen = dv.getUint16(localHeaderOff + 28, true);
      const dataStart = localHeaderOff + 30 + lNameLen + lExtraLen;
      const compBytes = bytes.subarray(dataStart, dataStart + compSize);
      if (compMethod === 0) {
        docXmlStr = dec.decode(compBytes);
      } else if (compMethod === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        writer.write(compBytes);
        writer.close();
        const outBuf = await new Response(ds.readable).arrayBuffer();
        docXmlStr = dec.decode(outBuf);
      } else {
        throw new Error('Trình duyệt chưa hỗ trợ giải nén deflate-raw.');
      }
      break;
    }
  }
  if (!docXmlStr) throw new Error('Không tìm thấy word/document.xml trong tệp .docx.');

  const xmlDoc = new DOMParser().parseFromString(docXmlStr, 'application/xml');
  const lines = [];
  const body = xmlDoc.getElementsByTagName('w:body')[0] || xmlDoc.documentElement;

  const getTextOfNode = (node) => {
    const tNodes = node.getElementsByTagName('w:t');
    let s = '';
    for (let k = 0; k < tNodes.length; k++) s += tNodes[k].textContent || '';
    return s.replace(/\s+/g, ' ').trim();
  };

  Array.from(body.childNodes || []).forEach(ch => {
    if (ch.nodeName === 'w:p') {
      const txt = getTextOfNode(ch);
      if (txt) lines.push(txt);
    } else if (ch.nodeName === 'w:tbl') {
      lines.push('--- BẢNG ---');
      const rows = ch.getElementsByTagName('w:tr');
      for (let r = 0; r < rows.length; r++) {
        const cells = rows[r].getElementsByTagName('w:tc');
        const rowCells = [];
        for (let c = 0; c < cells.length; c++) {
          rowCells.push(getTextOfNode(cells[c]));
        }
        if (rowCells.some(Boolean)) lines.push(rowCells.join(' | '));
      }
      lines.push('--- HẾT BẢNG ---');
    }
  });
  return lines.join('\n');
}

/* --- Initialize Matrix State & Presets --- */
function makeEmptyMatrixRows() {
  return LESSONS.map(l => ({
    lessonId: l.id,
    mcq: { NB: 0, TH: 0, VD: 0 },
    tf:  { NB: 0, TH: 0, VD: 0 },
    sa:  { NB: 0, TH: 0, VD: 0 },
    essay: { NB: 0, TH: 0, VD: 0 },
    specNotes: ''
  }));
}

function initMatrixStudio(forceReset = false) {
  if (forceReset || !MX_STATE.rows.length) {
    loadMatrixPreset('CK1', true);
  } else {
    const existIds = new Set(MX_STATE.rows.map(r => r.lessonId));
    LESSONS.forEach(l => {
      if (!existIds.has(l.id)) {
        MX_STATE.rows.push({
          lessonId: l.id,
          mcq: { NB:0, TH:0, VD:0 }, tf: { NB:0, TH:0, VD:0 },
          sa: { NB:0, TH:0, VD:0 }, essay: { NB:0, TH:0, VD:0 },
          specNotes: ''
        });
      }
    });
    renderMatrixGrid();
  }
}

function loadMatrixPreset(kind = 'CK1', silent = false) {
  const rows = makeEmptyMatrixRows();
  const setCell = (lid, type, nb, th, vd, note = '') => {
    const r = rows.find(x => x.lessonId === lid);
    if (!r) return;
    r[type] = { NB: nb, TH: th, VD: vd };
    if (note) r.specNotes = note;
  };
  if (kind === 'CK1') {
    MX_STATE.title = 'Kiểm tra Cuối kì I – Vật lí 10 (Ma trận chuẩn CV 7991)';
    MX_STATE.durationMin = 45;
    setCell('L1', 'mcq', 2, 0, 0, 'Đơn vị SI, an toàn phòng thí nghiệm, sai số phép đo');
    setCell('L2', 'mcq', 2, 0, 0, 'Độ dịch chuyển, vận tốc, đồ thị d-t, tổng hợp vận tốc');
    setCell('L2', 'sa',  0, 1, 0);
    setCell('L3', 'mcq', 1, 1, 0, 'Gia tốc, CĐ thẳng biến đổi đều, rơi tự do, đồ thị v-t');
    setCell('L3', 'sa',  0, 0, 1);
    setCell('L4', 'mcq', 1, 0, 0, 'Thực hành đo gia tốc rơi tự do bằng đồng hồ hiện số');
    setCell('L5', 'mcq', 1, 0, 0, 'Chuyển động ném ngang, tầm xa, thời gian rơi');
    setCell('L5', 'tf',  0, 1, 0);
    setCell('L5', 'essay', 0, 0, 1);
    setCell('L6', 'mcq', 1, 0, 0, 'Tổng hợp & phân tích lực, điều kiện cân bằng lực');
    setCell('L6', 'essay', 0, 0, 1);
    setCell('L7', 'mcq', 1, 1, 0, 'Ba định luật Newton, quán tính, cặp lực - phản lực');
    setCell('L7', 'tf',  0, 1, 0);
    setCell('L7', 'sa',  0, 0, 1);
    setCell('L8', 'mcq', 1, 0, 0, 'Trọng lực, lực căng dây, ma sát trượt/nghỉ, lực cản & nâng');
    setCell('L8', 'sa',  0, 1, 0);
    setCell('L8', 'essay', 0, 0, 1);
  } else if (kind === 'GK1') {
    MX_STATE.title = 'Kiểm tra Giữa kì I – Vật lí 10 (Chương I & II Động học)';
    MX_STATE.durationMin = 45;
    setCell('L1', 'mcq', 3, 0, 0, 'Đối tượng Vật lí, đơn vị SI, quy tắc an toàn, sai số');
    setCell('L2', 'mcq', 3, 0, 0, 'Độ dịch chuyển, tốc độ, đồ thị d-t, công thức cộng vận tốc');
    setCell('L2', 'sa',  0, 2, 0);
    setCell('L3', 'mcq', 2, 2, 0, 'Gia tốc, phương trình CĐ thẳng BĐĐ, đồ thị v-t, rơi tự do');
    setCell('L3', 'sa',  0, 0, 2);
    setCell('L4', 'mcq', 1, 0, 0, 'Thí nghiệm đo gia tốc rơi tự do');
    setCell('L5', 'mcq', 1, 0, 0, 'Chuyển động ném ngang & ném xiên');
    setCell('L5', 'tf',  0, 2, 0);
    setCell('L5', 'essay', 0, 0, 3);
  }
  MX_STATE.rows = rows;
  const ti = document.getElementById('mxTitle'); if (ti) ti.value = MX_STATE.title;
  const du = document.getElementById('mxDuration'); if (du) du.value = MX_STATE.durationMin;
  renderMatrixGrid();
  if (!silent) toast(`📘 Đã nạp mẫu Ma trận ${kind}! Cô có thể chỉnh sửa từng ô hoặc tải file Ma trận của mình lên.`);
}

function clearMatrixGrid() {
  MX_STATE.rows = makeEmptyMatrixRows();
  renderMatrixGrid();
  toast('🧹 Đã đặt tất cả các ô Ma trận về 0.');
}

function getBankCountForCell(lessonId, type, level) {
  return getExamEligibleQuestions(QUESTIONS).filter(q => q.lessonId === lessonId && q.type === type && (!level || q.level === level)).length;
}

function computeMatrixSummary() {
  let cP1 = 0, cP2 = 0, cP3 = 0, cP4 = 0;
  let ptsNB = 0, ptsTH = 0, ptsVD = 0;
  let totalPts = 0;
  const missingCells = [];
  const lowVariantCells = [];

  MX_STATE.rows.forEach(r => {
    [['mcq', 0.25], ['tf', 1.0], ['sa', 0.5], ['essay', 1.0]].forEach(([t, w]) => {
      ['NB', 'TH', 'VD'].forEach(lv => {
        const n = Math.max(0, parseInt(r[t]?.[lv] || 0, 10) || 0);
        if (n <= 0) return;
        if (t === 'mcq') cP1 += n;
        else if (t === 'tf') cP2 += n;
        else if (t === 'sa') cP3 += n;
        else cP4 += n;
        const p = n * w;
        totalPts += p;
        if (lv === 'NB') ptsNB += p;
        else if (lv === 'TH') ptsTH += p;
        else ptsVD += p;

        const exactAvail = getBankCountForCell(r.lessonId, t, lv);
        const lessonTypeAvail = getBankCountForCell(r.lessonId, t, null);
        if (exactAvail < n) {
          missingCells.push({
            lessonId: r.lessonId, type: t, level: lv, need: n,
            exactAvail, lessonTypeAvail, specNotes: r.specNotes || ''
          });
        } else if (exactAvail < n + 2) {
          lowVariantCells.push({ lessonId: r.lessonId, type: t, level: lv, need: n, exactAvail });
        }
      });
    });
  });

  const pctNB = totalPts > 0 ? Math.round((ptsNB / totalPts) * 100) : 0;
  const pctTH = totalPts > 0 ? Math.round((ptsTH / totalPts) * 100) : 0;
  const pctVD = totalPts > 0 ? Math.max(0, 100 - pctNB - pctTH) : 0;

  return {
    cP1, cP2, cP3, cP4,
    totalQ: cP1 + cP2 + cP3 + cP4,
    totalPts: +totalPts.toFixed(2),
    ptsNB: +ptsNB.toFixed(2), ptsTH: +ptsTH.toFixed(2), ptsVD: +ptsVD.toFixed(2),
    pctNB, pctTH, pctVD,
    missingCells, lowVariantCells
  };
}

function updateMatrixCell(rowIdx, type, level, val) {
  const n = Math.max(0, Math.min(30, parseInt(val, 10) || 0));
  if (!MX_STATE.rows[rowIdx]) return;
  if (!MX_STATE.rows[rowIdx][type]) MX_STATE.rows[rowIdx][type] = { NB:0, TH:0, VD:0 };
  MX_STATE.rows[rowIdx][type][level] = n;
  renderMatrixGrid();
}

function updateMatrixSpecNote(rowIdx, val) {
  if (MX_STATE.rows[rowIdx]) MX_STATE.rows[rowIdx].specNotes = String(val || '').trim();
}

function renderMatrixGrid() {
  const tbody = document.getElementById('mxTableBody');
  const tfoot = document.getElementById('mxTableFoot');
  const kpis = document.getElementById('mxKpis');
  const covBanner = document.getElementById('mxCoverageBanner');
  if (!tbody || !tfoot) return;

  const sum = computeMatrixSummary();
  const typeCols = ['mcq','tf','sa','essay'];
  const lvCols = ['NB','TH','VD'];

  if (kpis) {
    kpis.innerHTML = `
      <div class="kpi"><div class="k-lbl">Tổng câu theo Ma trận</div><div class="k-val">${sum.totalQ}</div><div class="k-sub">TN:${sum.cP1} • ĐS:${sum.cP2} • TLN:${sum.cP3} • TL:${sum.cP4}</div></div>
      <div class="kpi" style="border-top-color:${Math.abs(sum.totalPts-10)<0.01?'var(--emerald)':'var(--amber)'}"><div class="k-lbl">Tổng điểm dự kiến</div><div class="k-val" style="color:${Math.abs(sum.totalPts-10)<0.01?'var(--emerald)':'var(--amber)'};">${sum.totalPts.toFixed(2)}đ</div><div class="k-sub">${Math.abs(sum.totalPts-10)<0.01?'✅ Chuẩn thang 10,0đ':'⚠️ Khác 10,0đ (sẽ tự quy đổi thang 10)'}</div></div>
      <div class="kpi" style="border-top-color:var(--indigo)"><div class="k-lbl">Tỉ lệ NB – TH – VD</div><div class="k-val" style="font-size:19px; color:var(--indigo);">${sum.pctNB}% – ${sum.pctTH}% – ${sum.pctVD}%</div><div class="k-sub">Chuẩn CV 7991: 40% – 30% – 30%</div></div>
      <div class="kpi" style="border-top-color:${sum.missingCells.length?'var(--danger)':'var(--emerald)'}"><div class="k-lbl">Độ phủ Kho câu hỏi</div><div class="k-val" style="font-size:20px; color:${sum.missingCells.length?'var(--danger)':'var(--emerald)'};">${sum.missingCells.length ? `Thiếu ${sum.missingCells.length} ô` : 'Đủ 100% ✅'}</div><div class="k-sub">${sum.missingCells.length ? 'Bấm AI Sinh câu bổ sung hoặc dùng bù thông minh' : 'Sẵn sàng sinh hàng trăm mã đề riêng'}</div></div>
    `;
  }

  if (covBanner) {
    if (sum.totalQ === 0) {
      covBanner.style.background = 'var(--amber-soft)'; covBanner.style.color = '#92400E';
      covBanner.innerHTML = '⚠️ Bảng Ma trận đang trống (0 câu). Cô hãy tải file Ma trận lên hoặc bấm nút <b>📘 Mẫu CK1 (40-30-30)</b> ở trên!';
    } else if (sum.missingCells.length) {
      const missStr = sum.missingCells.slice(0, 6).map(m => `${m.lessonId}-${m.type.toUpperCase()}-${m.level} (cần ${m.need}, kho có ${m.exactAvail})`).join('; ');
      covBanner.style.background = 'var(--danger-soft)'; covBanner.style.color = '#991B1B';
      covBanner.innerHTML = `⚠️ Phát hiện <b>${sum.missingCells.length} ô Ma trận</b> chưa đủ câu đúng mức độ trong kho: <code>${esc(missStr)}${sum.missingCells.length>6?'...':''}</code>. Cô có thể bấm <b>✨ AI Sinh câu bổ sung cho các ô thiếu</b> để nạp thẳng vào Kho CMS, hoặc xuất bản ngay (hệ thống sẽ tự lấy bù thông minh từ cùng chuyên đề/dạng bài).`;
    } else {
      covBanner.style.background = 'var(--emerald-soft)'; covBanner.style.color = '#065F46';
      covBanner.innerHTML = `✅ <b>Hoàn hảo!</b> Kho câu hỏi hiện tại phủ kín 100% mọi ô Ma trận (${sum.totalQ} câu • ${sum.totalPts.toFixed(2)}đ). Mỗi học sinh khi bấm vào thi sẽ tự động nhận <b>1 Mã đề 4 chữ số khác nhau</b> theo đúng Ma trận này!`;
    }
  
    const skippedMissingImg = QUESTIONS.filter(questionNeedsImage).length;
    if (skippedMissingImg > 0) {
      covBanner.innerHTML += `<div style="margin-top:6px; padding-top:6px; border-top:1px dashed currentColor; font-size:12px;">🛡️ <b>Bộ lọc an toàn đang bật:</b> Đã tự động bỏ qua <b>${skippedMissingImg} câu đang thiếu hình ảnh</b> khỏi nguồn sinh đề để học sinh không gặp câu mất hình. <button type="button" class="btn btn-amber btn-sm" style="padding:2px 8px; font-size:11px; margin-left:4px;" onclick="switchTeacherSub('cms'); filterCmsMissingImages();">🖼️ Xem &amp; Dán ảnh ngay</button></div>`;
    }
  }

  tbody.innerHTML = MX_STATE.rows.map((r, ri) => {
    const lObj = LESSONS.find(x => x.id === r.lessonId) || { id: r.lessonId, name: r.lessonId };
    let rowNeed = 0, rowMiss = 0;
    const cellsHtml = typeCols.map(t => lvCols.map(lv => {
      const val = Number(r[t]?.[lv] || 0);
      const avail = getBankCountForCell(r.lessonId, t, lv);
      if (val > 0) {
        rowNeed += val;
        if (avail < val) rowMiss++;
      }
      const cls = val > 0 ? (avail < val ? 'mx-num mx-short' : 'mx-num has-val') : 'mx-num';
      return `<td>
        <input type="number" min="0" max="30" class="${cls}" value="${val}" title="Kho ${r.lessonId} (${t.toUpperCase()} ${lv}): hiện có ${avail} câu" onchange="updateMatrixCell(${ri},'${t}','${lv}',this.value)">
        <div style="font-size:9.5px; color:${val>0&&avail<val?'var(--danger)':'var(--muted)'}; line-height:1.1;">/${avail}</div>
      </td>`;
    }).join('')).join('');

    const covHtml = rowNeed === 0
      ? `<span style="color:var(--muted); font-size:11px;">—</span>`
      : (rowMiss === 0
        ? `<span class="mx-cov-pill mx-cov-ok">✅ Đủ (${rowNeed})</span>`
        : `<span class="mx-cov-pill mx-cov-miss">⚠️ Thiếu ${rowMiss} ô</span>`);

    return `<tr>
      <td><span class="tag t-NB">${esc(lObj.id)}</span> <span style="font-size:11.5px;">${esc(lObj.name.replace(/^Bài\s*/i,'B'))}</span></td>
      ${cellsHtml}
      <td><input type="text" value="${esc(r.specNotes||'')}" placeholder="YCCĐ trọng tâm..." style="padding:4px 6px; font-size:11.5px;" onchange="updateMatrixSpecNote(${ri},this.value)"></td>
      <td>${covHtml}</td>
    </tr>`;
  }).join('');

  const colSums = [];
  typeCols.forEach(t => lvCols.forEach(lv => {
    const s = MX_STATE.rows.reduce((acc, r) => acc + Number(r[t]?.[lv] || 0), 0);
    colSums.push(`<td><b>${s}</b></td>`);
  }));
  tfoot.innerHTML = `<tr style="background:var(--primary-soft);">
    <td><b>TỔNG CỘNG (${sum.totalQ} câu)</b></td>
    ${colSums.join('')}
    <td style="text-align:left; font-size:11.5px;"><b>NB:${sum.ptsNB}đ • TH:${sum.ptsTH}đ • VD:${sum.ptsVD}đ</b></td>
    <td><b style="color:var(--primary);">${sum.totalPts.toFixed(2)}đ</b></td>
  </tr>`;
}

/* --- Handle Multi-Format Matrix & Spec File Uploads --- */
async function handleMatrixFilesUpload(ev) {
  const files = Array.from(ev.target.files || []);
  ev.target.value = '';
  if (!files.length) return;
  const stEl = document.getElementById('mxParseStatus');
  if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--amber-soft)'; stEl.style.color = '#92400E'; stEl.textContent = `⏳ Đang đọc ${files.length} tệp Ma trận / Bản đặc tả...`; }

  let combinedText = (document.getElementById('mxRawText')?.value || '').trim();
  for (const f of files) {
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    try {
      if (ext === 'docx') {
        const ab = await f.arrayBuffer();
        const txt = await extractDocxTextNative(ab);
        MX_UPLOADED_FILES.push({ name: f.name, kind: 'text', text: txt });
        combinedText += (combinedText ? '\n\n' : '') + `=== TỆP WORD: ${f.name} ===\n` + txt;
      } else if (['txt','csv','json','html','htm'].includes(ext)) {
        let txt = await f.text();
        if (ext === 'html' || ext === 'htm') {
          const doc = new DOMParser().parseFromString(txt, 'text/html');
          const rows = Array.from(doc.querySelectorAll('tr')).map(tr =>
            Array.from(tr.querySelectorAll('th,td')).map(td => td.textContent.replace(/\s+/g,' ').trim()).join(' | ')
          ).filter(Boolean);
          txt = rows.length ? rows.join('\n') : (doc.body?.innerText || txt);
        }
        MX_UPLOADED_FILES.push({ name: f.name, kind: 'text', text: txt });
        combinedText += (combinedText ? '\n\n' : '') + `=== TỆP: ${f.name} ===\n` + txt;
      } else if (['png','jpg','jpeg','webp'].includes(ext)) {
        const dataUrl = await compressEssayFileToDataUrl(f);
        const m = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (m) MX_UPLOADED_FILES.push({ name: f.name, kind: 'binary', mimeType: m[1], base64: m[2] });
      } else if (ext === 'pdf') {
        if (f.size > 4.5 * 1024 * 1024) {
          toast(`⚠️ File PDF "${f.name}" lớn hơn 4.5MB — cô hãy tách riêng trang Ma trận hoặc lưu sang .docx/.png!`);
          continue;
        }
        const dataUrl = await new Promise((res, rej) => {
          const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f);
        });
        const m = String(dataUrl).match(/^data:(application\/pdf);base64,(.+)$/);
        if (m) MX_UPLOADED_FILES.push({ name: f.name, kind: 'binary', mimeType: m[1], base64: m[2] });
      } else {
        toast(`⚠️ Định dạng .${ext} chưa hỗ trợ trực tiếp. Cô hãy lưu sang .docx, .pdf, .png, .csv hoặc .json!`);
      }
    } catch (e) {
      toast(`❌ Lỗi đọc tệp ${f.name}: ${e.message}`);
    }
  }
  const rawEl = document.getElementById('mxRawText');
  if (rawEl) rawEl.value = combinedText.slice(0, 45000);
  renderUploadedMatrixFiles();

  const trimmed = combinedText.replace(/^=== TỆP:.*?===\n/, '').trim();
  if (trimmed.startsWith('{') && trimmed.includes('"rows"')) {
    parseMatrixOfflineSmart();
    return;
  }
  if (stEl) {
    stEl.style.background = 'var(--emerald-soft)'; stEl.style.color = '#065F46';
    stEl.innerHTML = `✅ Đã nạp xong <b>${MX_UPLOADED_FILES.length} tệp</b>! Cô hãy bấm <b>🤖 AI Đọc Ma trận &amp; Đặc tả</b> (khuyên dùng cho Word/PDF/Ảnh CV 7991) hoặc <b>⚡ Đọc nhanh Ngoại tuyến</b>.`;
  }
}

function renderUploadedMatrixFiles() {
  const box = document.getElementById('mxUploadedFilesList');
  if (!box) return;
  if (!MX_UPLOADED_FILES.length) {
    box.innerHTML = `<span style="font-size:12px; color:var(--muted);">Chưa chọn tệp nào (cô có thể tải file hoặc dán nội dung Ma trận vào ô bên cạnh).</span>`;
    return;
  }
  box.innerHTML = MX_UPLOADED_FILES.map((f, idx) => `
    <span class="mx-file-pill">
      ${f.kind==='binary'?'🖼️/📄':'📝'} ${esc(f.name)}
      <button type="button" style="border:none; background:none; color:var(--danger); cursor:pointer; font-weight:900; padding:0 2px;" onclick="removeUploadedMatrixFile(${idx})">×</button>
    </span>
  `).join('') + `<button type="button" class="btn btn-ghost btn-sm" onclick="clearUploadedMatrixFiles()">Xóa tệp</button>`;
}
function removeUploadedMatrixFile(idx) {
  MX_UPLOADED_FILES.splice(idx, 1);
  renderUploadedMatrixFiles();
}
function clearUploadedMatrixFiles() {
  MX_UPLOADED_FILES = [];
  const rawEl = document.getElementById('mxRawText');
  if (rawEl) rawEl.value = '';
  renderUploadedMatrixFiles();
}

function applyParsedMatrixObject(parsed) {
  if (!parsed || !Array.isArray(parsed.rows)) throw new Error('Cấu trúc Ma trận thiếu mảng rows.');
  const fresh = makeEmptyMatrixRows();
  parsed.rows.forEach(pr => {
    const lid = String(pr.lessonId || '').trim().toUpperCase();
    const target = fresh.find(x => x.lessonId.toUpperCase() === lid);
    if (!target) return;
    ['mcq','tf','sa','essay'].forEach(t => {
      if (pr[t] && typeof pr[t] === 'object') {
        target[t] = {
          NB: Math.max(0, parseInt(pr[t].NB || 0, 10) || 0),
          TH: Math.max(0, parseInt(pr[t].TH || 0, 10) || 0),
          VD: Math.max(0, parseInt(pr[t].VD || 0, 10) || 0)
        };
      }
    });
    if (pr.specNotes) target.specNotes = String(pr.specNotes).trim();
  });
  MX_STATE.rows = fresh;
  if (parsed.title) {
    MX_STATE.title = String(parsed.title).trim();
    const ti = document.getElementById('mxTitle'); if (ti) ti.value = MX_STATE.title;
  }
  if (parsed.durationMin) {
    MX_STATE.durationMin = Math.max(10, Math.min(120, parseInt(parsed.durationMin, 10) || 45));
    const du = document.getElementById('mxDuration'); if (du) du.value = MX_STATE.durationMin;
  }
  if (parsed.tfMode === 'linear' || parsed.tfMode === 'cv7991') {
    MX_STATE.tfMode = parsed.tfMode;
    const tfSel = document.getElementById('mxTfMode'); if (tfSel) tfSel.value = parsed.tfMode;
  }
  MX_STATE.specSummary = String(parsed.specSummary || '').trim();
  renderMatrixGrid();
}

/* --- Smart Offline Parser (JSON / CSV / Structured CV 7991 Table Text) --- */
function parseMatrixOfflineSmart() {
  const raw = (document.getElementById('mxRawText')?.value || '').trim();
  const stEl = document.getElementById('mxParseStatus');
  if (!raw) { toast('⚠️ Chưa có văn bản hoặc tệp JSON/DOCX để đọc ngoại tuyến!'); return; }

  try {
    const cleanJson = raw.replace(/^=== TỆP:.*?===\n/, '').trim();
    if (cleanJson.startsWith('{')) {
      const obj = JSON.parse(cleanJson);
      applyParsedMatrixObject(obj);
      if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--emerald-soft)'; stEl.style.color = '#065F46'; stEl.textContent = '✅ Đã nhập thành công Ma trận từ JSON!'; }
      toast('✅ Đã nạp Ma trận từ JSON!');
      return;
    }
  } catch {}

  const lessonMatchers = [
    { id: 'L1', re: /bài\s*1|bài\s*2|bài\s*3|mở đầu|an toàn|sai số|\bL1\b/i },
    { id: 'L2', re: /bài\s*4|bài\s*5|bài\s*6|bài\s*7|độ dịch chuyển|cộng vận tốc|tổng hợp vận tốc|đồ thị d|\bL2\b/i },
    { id: 'L3', re: /bài\s*8|bài\s*9|bài\s*10|gia tốc|biến đổi đều|rơi tự do|đồ thị v|\bL3\b/i },
    { id: 'L4', re: /bài\s*11|thực hành.*rơi tự do|\bL4\b/i },
    { id: 'L5', re: /bài\s*12|chuyển động ném|ném ngang|ném xiên|\bL5\b/i },
    { id: 'L6', re: /bài\s*13|tổng hợp.*lực|phân tích lực|cân bằng lực|\bL6\b/i },
    { id: 'L7', re: /bài\s*14|bài\s*15|bài\s*16|định luật newton|quán tính|\bL7\b/i },
    { id: 'L8', re: /bài\s*17|bài\s*18|bài\s*19|trọng lực|lực căng|ma sát|lực cản|lực nâng|archimedes|\bL8\b/i }
  ];
  const fresh = makeEmptyMatrixRows();
  let matchedRows = 0;
  raw.split(/\r?\n/).forEach(line => {
    const clean = line.trim();
    if (!clean || /^tổng|^cộng|^tỉ lệ|^điểm/i.test(clean)) return;
    const hit = lessonMatchers.find(m => m.re.test(clean));
    if (!hit) return;
    const cells = clean.includes('|') ? clean.split('|').map(x => x.trim()) : clean.split(',').map(x => x.trim());
    const nums = [];
    cells.forEach((c, ci) => {
      if (ci === 0 && /^\d+$/.test(c)) return;
      const m = c.match(/^(\d{1,2})(?:\s*(?:câu|ý|bài))?$/i);
      if (m) nums.push(parseInt(m[1], 10));
    });
    if (nums.length >= 12) {
      const target = fresh.find(x => x.lessonId === hit.id);
      if (target) {
        const vals = nums.slice(0, 12);
        target.mcq.NB += vals[0]; target.mcq.TH += vals[1]; target.mcq.VD += vals[2];
        target.tf.NB  += vals[3]; target.tf.TH  += vals[4]; target.tf.VD  += vals[5];
        target.sa.NB  += vals[6]; target.sa.TH  += vals[7]; target.sa.VD  += vals[8];
        target.essay.NB += vals[9]; target.essay.TH += vals[10]; target.essay.VD += vals[11];
        matchedRows++;
      }
    }
  });

  if (matchedRows > 0) {
    MX_STATE.rows = fresh;
    renderMatrixGrid();
    if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--emerald-soft)'; stEl.style.color = '#065F46'; stEl.textContent = `⚡ Đọc nhanh ngoại tuyến thành công ${matchedRows} dòng Ma trận! Cô kiểm tra lại các ô số ở Bảng Bước 2 nhé.`; }
    toast(`⚡ Đã đọc ngoại tuyến ${matchedRows} dòng Ma trận!`);
  } else {
    if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--amber-soft)'; stEl.style.color = '#92400E'; stEl.textContent = '⚠️ Cấu trúc bảng Word/PDF có nhiều ô gộp (merge cells) — cô hãy bấm nút "🤖 AI Đọc Ma trận & Đặc tả" để AI bóc tách chính xác 100%!'; }
    toast('💡 File có ô gộp phức tạp — cô hãy bấm "🤖 AI Đọc Ma trận & Đặc tả"!');
  }
}

/* --- AI Multimodal Parser for Word/PDF/Image CV 7991 Matrix & Spec --- */
async function callTeacherGeminiJSON(promptText, binaryFiles = [], maxTokens = 2048) {
  const cfg = getTeacherActiveAiConfig();
  if (!cfg.apiKey && !cfg.proxyUrl) {
    throw new Error('Cô hãy cấu hình Proxy Netlify hoặc nhập API Key ở tab 🤖 Chẩn đoán AI trước!');
  }
  const res = await callUniversalAI({
    ...cfg,
    prompt: promptText,
    binaryFiles: (binaryFiles || []).slice(0, 2),
    expectJson: true,
    temperature: 0.15,
    maxTokens
  });
  return extractCleanJsonFromAiText(res.text);
}

async function parseUploadedMatrixWithAI() {
  const rawTxt = (document.getElementById('mxRawText')?.value || '').trim();
  const binFiles = MX_UPLOADED_FILES.filter(f => f.kind === 'binary');
  if (!rawTxt && !binFiles.length) {
    toast('⚠️ Cô hãy tải file Ma trận / Bản đặc tả (Word/PDF/Ảnh) hoặc dán nội dung vào ô trước!');
    return;
  }
  const stEl = document.getElementById('mxParseStatus');
  if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--indigo-soft)'; stEl.style.color = 'var(--indigo)'; stEl.textContent = '🤖 Gemini AI đang đọc cấu trúc Ma trận & Bản đặc tả CV 7991...'; }

  const lessonsDesc = LESSONS.map(l => `- ${l.id}: ${l.name} (${l.chapter})`).join('\n');
  const prompt = `Bạn là chuyên gia khảo thí Vật lí 10 THPT Việt Nam theo Công văn 7991/BGDĐT-GDTrH.
Hãy đọc kỹ tài liệu Ma trận đề kiểm tra và/hoặc Bản đặc tả đính kèm (văn bản hoặc ảnh/PDF), rồi ánh xạ chính xác số lượng CÂU HỎI vào các Chuyên đề sau:
${lessonsDesc}

QUY TẮC BÓC TÁCH CHÍNH XÁC:
1. 4 dạng câu hỏi CV 7991:
   - "mcq": Phần I – Trắc nghiệm nhiều lựa chọn (0,25đ/câu).
   - "tf": Phần II – Trắc nghiệm Đúng/Sai (MỖI CÂU gồm 4 ý a,b,c,d = 1,0đ/câu). Nếu bảng ma trận ghi số ý (ví dụ 4 ý hoặc 2 ý NB + 2 ý TH), hãy quy đổi chính xác về SỐ CÂU nguyên cho "tf" (tổng số câu Phần II thường là 2 đến 4 câu, mỗi câu 1,0đ), đặt vào mức độ nhận thức chủ đạo (TH hoặc NB/VD).
   - "sa": Phần III – Trả lời ngắn (0,5đ/câu).
   - "essay": Phần IV – Tự luận (1,0đ/bài).
2. 3 mức độ nhận thức: "NB" (Biết/Nhận biết), "TH" (Hiểu/Thông hiểu), "VD" (Vận dụng/Vận dụng cao).
3. Nếu trong Ma trận nhiều bài nhỏ cùng thuộc 1 mã chuyên đề (ví dụ Bài 4, 5, 6, 7 đều thuộc L2), hãy CỘNG DỒN chính xác số câu của chúng vào mã L2.
4. Trích xuất ngắn gọn Yêu cầu cần đạt (YCCĐ) trọng tâm của từng chuyên đề vào trường "specNotes".
5. Trả về DUY NHẤT 1 đối tượng JSON đúng cấu trúc:
{
  "title": "Tên đề kiểm tra trích từ tài liệu",
  "durationMin": 45,
  "tfMode": "cv7991",
  "specSummary": "Tóm tắt cấu trúc đề & tỉ lệ nhận thức",
  "rows": [
    {
      "lessonId": "L1",
      "mcq": { "NB": 2, "TH": 0, "VD": 0 },
      "tf":  { "NB": 0, "TH": 0, "VD": 0 },
      "sa":  { "NB": 0, "TH": 0, "VD": 0 },
      "essay": { "NB": 0, "TH": 0, "VD": 0 },
      "specNotes": "YCCĐ ngắn gọn"
    }
  ]
}

=== VĂN BẢN MA TRẬN / BẢN ĐẶC TẢ ===
${rawTxt ? rawTxt.slice(0, 26000) : '(Xem trực tiếp trong ảnh/PDF đính kèm)'}`;

  try {
    const parsed = await callTeacherGeminiJSON(prompt, binFiles, 2048);
    applyParsedMatrixObject(parsed);
    const sum = computeMatrixSummary();
    if (stEl) {
      stEl.style.background = 'var(--emerald-soft)'; stEl.style.color = '#065F46';
      stEl.innerHTML = `✅ AI đã bóc tách thành công Ma trận: <b>${sum.totalQ} câu (${sum.totalPts.toFixed(2)}đ)</b> • Tỉ lệ <b>NB ${sum.pctNB}% – TH ${sum.pctTH}% – VD ${sum.pctVD}%</b>. Cô rà soát nhanh bảng bên dưới rồi bấm Xuất bản nhé!`;
    }
    toast(`✅ AI đã đọc xong Ma trận (${sum.totalQ} câu)!`);
  } catch (e) {
    if (stEl) { stEl.style.background = 'var(--danger-soft)'; stEl.style.color = 'var(--danger)'; stEl.textContent = `❌ Chưa đọc được bằng AI: ${e.message}`; }
    toast('❌ Lỗi AI đọc Ma trận: ' + e.message);
  }
}

/* --- AI Generate Missing Questions for Matrix Gaps (Batched for Proxy Safety -> Saved to CMS) --- */
async function aiGenerateMissingMatrixQuestions() {
  const sum = computeMatrixSummary();
  if (!sum.missingCells.length) {
    toast('✅ Kho câu hỏi hiện tại đã đủ 100% các ô Ma trận rồi!');
    return;
  }
  const toGen = sum.missingCells.slice(0, 6);
  const batches = [];
  for (let i = 0; i < toGen.length; i += 2) batches.push(toGen.slice(i, i + 2));

  if (!(await uiConfirm(`AI sẽ biên soạn bổ sung câu hỏi Vật lí 10 chuẩn GDPT 2018 & CV 7991 cho ${toGen.length} ô Ma trận còn thiếu (chia ${batches.length} lượt nhỏ để đảm bảo JSON sắc nét & an toàn qua Netlify Proxy) rồi nạp thẳng vào Kho CMS.\n\nTiếp tục?`, { title: '✨ AI Sinh câu bổ sung theo Ma trận', okText: 'Sinh câu ngay' }))) return;

  const logEl = document.getElementById('mxAiGenLog');
  if (logEl) { logEl.style.display = 'block'; logEl.innerHTML = `⏳ <b>Đang biên soạn đợt 1 / ${batches.length}...</b>`; }

  let totalAdded = 0;
  const baseTs = Date.now().toString(36).toUpperCase();

  try {
    for (let bi = 0; bi < batches.length; bi++) {
      if (logEl) logEl.innerHTML = `⏳ <b>AI đang biên soạn câu hỏi chuẩn Đặc tả — đợt ${bi + 1} / ${batches.length} (đã lưu ${totalAdded} câu)...</b>`;
      const reqSpecs = batches[bi].map(m => {
        const lObj = LESSONS.find(x => x.id === m.lessonId);
        const cnt = Math.min(2, Math.max(1, (m.need - m.exactAvail) + 1));
        return `- Chuyên đề ${m.lessonId} (${lObj?.name || m.lessonId}): tạo ${cnt} câu dạng "${m.type}", mức độ "${m.level}". YCCĐ: ${m.specNotes || 'Bám sát SGK Vật lí 10 GDPT 2018'}`;
      }).join('\n');

      const prompt = `Bạn là chuyên gia ra đề Vật lí 10 THPT Việt Nam chuẩn Công văn 7991 & GDPT 2018.
Biên soạn chính xác khoa học các câu hỏi bổ sung sau (kiểm chứng đáp số 2 lần, công thức bọc trong $...$, đơn vị SI chuẩn):
${reqSpecs}

Trả về DUY NHẤT JSON { "questions": [ ... ] } với cấu trúc từng loại:
- "mcq": { "lessonId":"L1", "type":"mcq", "level":"TH", "comp":"NL1", "errCode":"L1", "text":"...", "options":["...","...","...","..."], "correct":0, "explain":"..." }
- "tf":  { "lessonId":"L5", "type":"tf",  "level":"TH", "comp":"NL2", "errCode":"L2", "text":"Bối cảnh thực nghiệm...", "statements":["ý a","ý b","ý c","ý d"], "answers":[true,false,true,false], "explain":"..." }
- "sa":  { "lessonId":"L3", "type":"sa",  "level":"VD", "comp":"NL3", "errCode":"L3", "text":"...(kết quả tối đa 4 kí tự)...", "answer":"12,5", "tol":0.05, "explain":"..." }
- "essay": { "lessonId":"L8", "type":"essay", "level":"VD", "comp":"NL3", "errCode":"L4", "points":1.0, "text":"...", "hints":["Gợi ý 1","Gợi ý 2"], "solution":"Lời giải chuẩn...", "rubric":[{"desc":"Bước 1","pts":0.25},{"desc":"Bước 2","pts":0.25},{"desc":"Bước 3","pts":0.25},{"desc":"Bước 4","pts":0.25}] }`;

      const parsed = await callTeacherGeminiJSON(prompt, [], 2048);
      const arr = Array.isArray(parsed) ? parsed : (parsed.questions || []);
      for (let idx = 0; idx < arr.length; idx++) {
        const q = arr[idx];
        if (!q || !q.text || !['mcq','tf','sa','essay'].includes(q.type)) continue;
        if (q.type === 'mcq' && (!Array.isArray(q.options) || q.options.length !== 4)) continue;
        if (q.type === 'tf' && (!Array.isArray(q.statements) || q.statements.length !== 4 || !Array.isArray(q.answers))) continue;
        if (q.type === 'sa' && (q.answer === undefined || q.answer === null || !String(q.answer).trim())) continue;
        const qId = `VL10_MX_${baseTs}_${bi + 1}_${idx + 1}`;
        const cleanQ = {
          id: qId,
          lessonId: LESSONS.some(l => l.id === q.lessonId) ? q.lessonId : 'L8',
          type: q.type,
          level: ['NB','TH','VD'].includes(q.level) ? q.level : 'TH',
          comp: ['NL1','NL2','NL3'].includes(q.comp) ? q.comp : 'NL1',
          errCode: ['L1','L2','L3','L4'].includes(q.errCode) ? q.errCode : 'L1',
          source: 'AI Ma trận CV 7991',
          text: String(q.text).trim(),
          explain: String(q.explain || '').trim(),
          imgKey: ''
        };
        if (q.type === 'mcq') { cleanQ.options = q.options.map(String); cleanQ.correct = Math.max(0, Math.min(3, Number(q.correct)||0)); }
        if (q.type === 'tf')  { cleanQ.statements = q.statements.map(String); cleanQ.answers = q.answers.map(Boolean); }
        if (q.type === 'sa')  { cleanQ.answer = String(q.answer).trim(); cleanQ.tol = Number(q.tol ?? 0.05); }
        if (q.type === 'essay') {
          cleanQ.points = Number(q.points || 1.0);
          cleanQ.hints = Array.isArray(q.hints) ? q.hints.map(String) : ['Xác định dữ kiện và hệ quy chiếu.', 'Áp dụng công thức Vật lí tương ứng.'];
          cleanQ.solution = String(q.solution || '');
          cleanQ.rubric = Array.isArray(q.rubric) && q.rubric.length ? q.rubric.map(r => ({ desc: String(r.desc||''), pts: Number(r.pts||0.25) })) : [{ desc: 'Lập luận đúng & kết quả chính xác', pts: cleanQ.points }];
        }
        if (!CMS_DATA.questions) CMS_DATA.questions = {};
        CMS_DATA.questions[qId] = cleanQ;
        await persistCmsNode(`questions/${encodeURIComponent(qId)}`, cleanQ, 'PUT');
        totalAdded++;
      }
    }
    renderMatrixGrid();
    if (logEl) logEl.innerHTML = `✅ <b>Đã biên soạn &amp; nạp thẳng ${totalAdded} câu hỏi mới vào Kho CMS!</b> Cô có thể vào tab <b>📚 Kho Học liệu (CMS)</b> để kiểm duyệt/chỉnh sửa thêm bất cứ lúc nào.`;
    toast(`✨ Đã thêm ${totalAdded} câu hỏi chuẩn Đặc tả vào Kho CMS!`);
  } catch (e) {
    renderMatrixGrid();
    if (logEl) logEl.innerHTML = `⚠️ Đã lưu ${totalAdded} câu trước khi gặp lỗi: ${esc(e.message)}`;
    toast('❌ ' + e.message);
  }
}

function exportMatrixJSON() {
  const payload = {
    title: (document.getElementById('mxTitle')?.value || MX_STATE.title).trim(),
    durationMin: parseInt(document.getElementById('mxDuration')?.value || 45, 10) || 45,
    tfMode: document.getElementById('mxTfMode')?.value || 'cv7991',
    specSummary: MX_STATE.specSummary || '',
    rows: MX_STATE.rows,
    exportedAt: new Date().toISOString()
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  a.download = `Ma_Tran_VL10_${todayStr()}.json`;
  a.click();
  toast('💾 Đã xuất tệp JSON Ma trận để tái sử dụng!');
}

function getCurrentMatrixConfigFromUI() {
  return {
    title: (document.getElementById('mxTitle')?.value || MX_STATE.title || 'Đề Ma trận Vật lí 10').trim(),
    durationMin: Math.max(10, Math.min(120, parseInt(document.getElementById('mxDuration')?.value || 45, 10) || 45)),
    tfMode: document.getElementById('mxTfMode')?.value || 'cv7991',
    uniqueMode: document.getElementById('mxUniqueMode')?.value || 'LOCKED',
    shuffleQ: !!document.getElementById('mxShuffleQ')?.checked,
    shuffleOpts: !!document.getElementById('mxShuffleOpts')?.checked,
    showInLobby: !!document.getElementById('mxShowLobby')?.checked,
    specSummary: MX_STATE.specSummary || '',
    rows: cloneObj(MX_STATE.rows)
  };
}

function previewMatrixSampleVariants() {
  const sum = computeMatrixSummary();
  if (!sum.totalQ) { toast('⚠️ Bảng Ma trận đang có 0 câu!'); return; }
  const cfg = getCurrentMatrixConfigFromUI();
  const sampleStudents = [
    { name: 'Nguyễn Văn An', cls: '10A1' },
    { name: 'Trần Thị Bình', cls: '10A1' },
    { name: 'Lê Minh Châu', cls: '10A1' }
  ];
  const samples = sampleStudents.map(s => ({
    ...s,
    gen: generateUniqueStudentMatrixExam(cfg, 'PREVIEW_MX', s.name, s.cls)
  }));
  document.getElementById('mxPrevTitle').textContent = `👁️ Xem trước 3 Mã đề khác nhau sinh tự động từ Ma trận (${sum.totalQ} câu)`;
  document.getElementById('mxPrevBody').innerHTML = `
    <div style="background:var(--primary-soft); padding:9px 13px; border-radius:10px; font-size:12.8px; margin-bottom:12px;">
      <b>✅ Kiểm chứng tính riêng biệt:</b> Mỗi học sinh nhận <b>1 Mã đề 4 chữ số duy nhất</b>, câu hỏi bốc đúng từng ô Ma trận, thứ tự câu &amp; đáp án A/B/C/D – a/b/c/d đều xáo trộn riêng biệt!
    </div>
    <div class="g3">
      ${samples.map(sp => {
        const { mcq, tf, sa, essay } = sp.gen.qsets;
        return `<div class="card" style="padding:12px 13px; margin-bottom:0; border:1.5px solid var(--indigo);">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
            <b style="color:var(--primary);">${esc(sp.name)}</b>
            <span class="tag t-comp" style="font-size:12px;">🔐 ${esc(sp.gen.examCode)}</span>
          </div>
          <div style="font-size:11.5px; color:var(--muted); margin-bottom:7px;">TN:${mcq.length} • Đ/S:${tf.length} • TLN:${sa.length} • TL:${essay.length}</div>
          <div style="font-size:11.5px; line-height:1.55;">
            <div><b>P1:</b> ${mcq.map(q=>`<code>${q.id}</code>`).join(', ') || '—'}</div>
            <div style="margin-top:4px;"><b>P2:</b> ${tf.map(q=>`<code>${q.id}</code>`).join(', ') || '—'}</div>
            <div style="margin-top:4px;"><b>P3:</b> ${sa.map(q=>`<code>${q.id}</code>`).join(', ') || '—'}</div>
            <div style="margin-top:4px;"><b>P4:</b> ${essay.map(q=>`<code>${q.id}</code>`).join(', ') || '—'}</div>
          </div>
        </div>`;
      }).join('')}
    </div>
  `;
  document.getElementById('matrixPreviewModal').classList.add('open');
}

function previewMatrixClassCodes(assignIdOverride = null) {
  const rosters = Object.assign({}, getLocalRosters(), teacherCache.rosters || {});
  const rawCls = (document.getElementById('mxClass')?.value || '10A5').trim();
  const clsUpper = rawCls.toUpperCase();
  const matchedKey = Object.keys(rosters).find(k => String(k).trim().toUpperCase() === clsUpper);
  let targetCls = matchedKey || null;
  let names = targetCls ? (rosters[targetCls]?.students || rosters[targetCls]?.names || []) : [];

  // Fallback: nếu đang ở tab Sổ lớp có danh sách trên ô nhập liệu
  if (!names.length) {
    const activeRosterCls = (typeof getActiveRosterClass === 'function' ? getActiveRosterClass() : '').trim().toUpperCase();
    const rawInp = document.getElementById('tRosterInput')?.value || '';
    const parsedInp = typeof parseRosterNames === 'function' ? parseRosterNames(rawInp) : [];
    if (parsedInp.length && (!clsUpper || activeRosterCls === clsUpper || !matchedKey)) {
      targetCls = activeRosterCls || clsUpper || '10A5';
      names = parsedInp;
    }
  }

  if (!targetCls || !names.length) {
    toast('⚠️ Chưa có Sổ danh sách lớp cho "' + (rawCls || '10A5') + '"! Cô vào tab 📋 Sổ lớp & Điểm danh để lưu danh sách lớp trước nhé.');
    return;
  }
  const aid = assignIdOverride || ('AS_PREVIEW_' + slugKey(document.getElementById('mxTitle')?.value || 'MX'));
  document.getElementById('mxPrevTitle').textContent = `📋 Bảng Mã đề riêng theo Sổ lớp ${targetCls} (${names.length} học sinh)`;
  document.getElementById('mxPrevBody').innerHTML = `
    <div style="font-size:12.6px; color:var(--muted); margin-bottom:10px;">
      Mỗi học sinh dưới đây khi nhập đúng Họ tên &amp; Lớp <b>${esc(targetCls)}</b> sẽ tự động nhận đúng <b>Mã đề riêng 4 chữ số</b> tương ứng (không ai giống ai):
    </div>
    <div style="max-height:55vh; overflow:auto;">
      <table class="data-tbl">
        <thead><tr><th>STT</th><th>Họ và tên</th><th>Lớp</th><th>🔐 Mã đề riêng</th></tr></thead>
        <tbody>
          ${names.map((nm, i) => {
            const { examCode } = computeStudentExamSeed(aid, nm, targetCls);
            return `<tr><td>${i+1}</td><td><b>${esc(nm)}</b></td><td>${esc(targetCls)}</td><td><span class="tag t-comp" style="font-size:12.5px;">${esc(examCode)}</span></td></tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
  document.getElementById('matrixPreviewModal').classList.add('open');
}

async function publishMatrixBlueprintExam() {
  const sum = computeMatrixSummary();
  if (sum.totalQ === 0) { toast('⚠️ Bảng Ma trận đang có 0 câu! Cô hãy nạp Ma trận trước khi xuất bản.'); return; }
  const cfg = getCurrentMatrixConfigFromUI();
  if (!cfg.title) { toast('⚠️ Nhập tên Đề kiểm tra theo Ma trận trước khi xuất bản!'); return; }
  const cls = (document.getElementById('mxClass')?.value || 'Khối 10').trim();
  const due = document.getElementById('mxDue')?.value || '';
  const id = 'AS_MX_' + Date.now().toString(36).toUpperCase();

  const payload = {
    id,
    title: cfg.title,
    cls,
    due,
    mode: 'MATRIX_BLUEPRINT',
    showInLobby: cfg.showInLobby,
    allowEssayResubmit: !!document.getElementById('mxAllowEssayResubmit')?.checked,
    matrixConfig: cfg,
    summary: {
      totalQ: sum.totalQ, totalPts: sum.totalPts,
      cP1: sum.cP1, cP2: sum.cP2, cP3: sum.cP3, cP4: sum.cP4,
      pctNB: sum.pctNB, pctTH: sum.pctTH, pctVD: sum.pctVD
    },
    createdAt: new Date().toISOString()
  };

  try {
    await fbRequest(`assignments/${id}`, 'PUT', payload, true);
    teacherCache.assignments[id] = payload;
    renderMatrixPublishedList();
    renderTeacherAssignments();
    loadPublicMatrixExams(false);
    const link = `${window.location.href.split('?')[0]}?assign=${encodeURIComponent(id)}`;
    copyText(link);
    toast(`☁️ Đã xuất bản Đề Ma trận (${sum.totalQ} câu – Mỗi HS 1 mã đề riêng) & copy Link Zalo!`);
  } catch (e) {
    toast('❌ Lỗi xuất bản Đề Ma trận: ' + e.message);
  }
}

async function deleteMatrixBlueprintExam(id) {
  await deleteAssignment(id);
  renderMatrixPublishedList();
  loadPublicMatrixExams(false);
}

function renderMatrixPublishedList() {
  const box = document.getElementById('mxPublishedList');
  if (!box) return;
  const items = Object.values(teacherCache.assignments || {})
    .filter(a => a && a.mode === 'MATRIX_BLUEPRINT' && a.matrixConfig)
    .sort((a,b) => new Date(b.createdAt||0) - new Date(a.createdAt||0));
  if (!items.length) {
    box.innerHTML = `<div style="color:var(--muted); padding:10px 0;">Chưa có gói Đề Ma trận nào được xuất bản. Cô hãy nạp Ma trận ở Bước 1–2 rồi bấm <b>☁️ Xuất bản Đề Ma trận</b>!</div>`;
    return;
  }
  const baseUrl = window.location.href.split('?')[0];
  box.innerHTML = items.map(a => {
    const link = `${baseUrl}?assign=${encodeURIComponent(a.id)}`;
    const sm = a.summary || {};
    const subCnt = countUniqueStudentsForTarget('ASSIGN:' + a.id);
    const safeCls = esc(a.cls || '').replace(/'/g, "\\'");
    return `<div style="padding:10px 12px; border:1.5px solid var(--border); border-radius:10px; margin-bottom:9px; background:var(--surface-alt);">
      <div style="display:flex; justify-content:space-between; gap:6px; flex-wrap:wrap;">
        <b style="color:var(--indigo);">${esc(a.title)}</b>
        <span class="tag t-comp">${esc(a.cls)} • ${a.matrixConfig?.durationMin||45}p • ✅ ${subCnt} HS nộp</span>
      </div>
      <div style="font-size:11.6px; color:var(--muted); margin:4px 0;">
        ${sm.totalQ||'?'} câu (TN:${sm.cP1||0} • ĐS:${sm.cP2||0} • TLN:${sm.cP3||0} • TL:${sm.cP4||0}) &bull; NB ${sm.pctNB||0}% – TH ${sm.pctTH||0}% – VD ${sm.pctVD||0}% &bull; ${a.matrixConfig?.uniqueMode==='REROLL'?'🎲 Sinh mã mới mỗi lượt':'🔐 1 HS = 1 Mã đề cố định'}
      </div>
      <div class="btn-row" style="margin-bottom:6px;">
        <label class="resub-toggle-pill ${a.allowEssayResubmit ? 'is-on' : ''}" title="Tick để cho phép học sinh đã nộp đề Ma trận này được nộp lại / bổ sung ảnh Tự luận (khóa cứng điểm P1–P3)">
          <input type="checkbox" ${a.allowEssayResubmit ? 'checked' : ''} onchange="toggleAssignmentEssayResubmit('${escJsAttr(a.id)}', this.checked)">
          ${a.allowEssayResubmit ? '🔓 Đang cho phép HS nộp lại Tự luận' : '📷 Cho phép HS nộp lại Tự luận'}
        </label>
      </div>
      <div class="btn-row">
        <button class="btn btn-emerald btn-sm" onclick="openAssignmentAttendance('${escJsAttr(a.id)}','${escJsAttr(a.cls || '')}')">📋 Điểm danh nộp bài</button>
        <button class="btn btn-indigo btn-sm" onclick="printAssignmentFeedbackPDF('${escJsAttr(a.id)}','${escJsAttr(a.cls || '')}')">🖨️ In PDF kèm nhận xét</button>
        <button class="btn btn-primary btn-sm" onclick="copyText('${escJsAttr(link)}')">🔗 Copy Link Zalo</button>
        <button class="btn btn-outline btn-sm" onclick="loadPublishedMatrixIntoEditor('${escJsAttr(a.id)}')">✏️ Nạp lại vào bảng</button>
        <button class="btn btn-amber btn-sm" onclick="previewMatrixClassCodes('${esc(a.id)}')">🔐 Mã đề lớp</button>
        <button class="btn btn-danger btn-sm" onclick="deleteMatrixBlueprintExam('${esc(a.id)}')">🗑️</button>
      </div>
    </div>`;
  }).join('');
}

function loadPublishedMatrixIntoEditor(assignId) {
  const a = teacherCache.assignments?.[assignId];
  if (!a || !a.matrixConfig) return;
  applyParsedMatrixObject(a.matrixConfig);
  const clsEl = document.getElementById('mxClass'); if (clsEl) clsEl.value = a.cls || 'Khối 10';
  const dueEl = document.getElementById('mxDue'); if (dueEl) dueEl.value = a.due || '';
  const uSel = document.getElementById('mxUniqueMode'); if (uSel) uSel.value = a.matrixConfig.uniqueMode || 'LOCKED';
  toast('✏️ Đã nạp cấu trúc Ma trận vào bảng để cô chỉnh sửa!');
}

/* ==================== V7.6 PROMAX: VISUAL CLASS GRADEBOOK PDF & STYLED EXCEL ==================== */
let _gbAllCandidates = [];

function gbMatchesClassScope(assignCls, targetCls) {
  const ac = String(assignCls || '').trim().toUpperCase();
  const tc = String(targetCls || '').trim().toUpperCase();
  if (!ac) return true;
  if (/^(KHỐI|KHOI|ALL|TẤT CẢ|TAT CA|10\s*TOÀN)/.test(ac)) return true;
  const parts = ac.split(/[,;/\s]+/).filter(Boolean);
  return parts.includes(tc) || ac === tc;
}

function getGradebookAvailableClasses() {
  const set = new Set();
  Object.entries(teacherCache.rosters || {}).forEach(([c, obj]) => {
    if (obj && Array.isArray(obj.names) && obj.names.length) set.add(c.toUpperCase());
  });
  (teacherCache.submissions || []).forEach(sb => sb.studentClass && set.add(sb.studentClass.toUpperCase()));
  (teacherCache.students || []).forEach(s => s.cls && set.add(s.cls.toUpperCase()));
  if (!set.size) APP_CONFIG.classes.forEach(c => set.add(c.toUpperCase()));
  return [...set].sort();
}

function buildGradebookCandidateColumns(cls) {
  const clsUp = String(cls || '').trim().toUpperCase();
  const cols = [];
  const coveredNormTitles = new Set();

  // 1. All teacher-created assignments on Firebase (chronological order: Bài 1 -> Bài 2 -> ...)
  const assigns = Object.values(teacherCache.assignments || {})
    .filter(a => a && a.id)
    .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

  assigns.forEach((a, idx) => {
    const val = 'ASSIGN:' + a.id;
    const subCnt = countUniqueStudentsForTarget(val, clsUp);
    const forThisCls = gbMatchesClassScope(a.cls, clsUp);
    const tNorm = normExamTitleKey(a.title || '');
    if (tNorm) coveredNormTitles.add(tNorm);
    cols.push({
      val,
      kind: 'ASSIGN',
      shortLabel: `Bài ${idx + 1}`,
      title: a.title || `Nhiệm vụ ${a.id}`,
      assignCls: a.cls || 'Khối 10',
      due: a.due || '',
      mode: a.mode || '',
      subCnt,
      forThisCls,
      defaultChecked: forThisCls || subCnt > 0
    });
  });

  // 2. Additional submitted exams in this class that weren't linked to a formal assignment (e.g. Official 101-105)
  const extraMap = {};
  (teacherCache.submissions || []).forEach(sb => {
    if ((sb.studentClass || '').toUpperCase() !== clsUp) return;
    if (assigns.some(a => matchSubmissionToTarget(sb, 'ASSIGN:' + a.id))) return;
    const clean = stripExamCodeSuffix(sb.examTitle || '');
    const key = normExamTitleKey(clean);
    if (!key || coveredNormTitles.has(key)) return;
    if (!extraMap[key]) extraMap[key] = clean;
  });

  Object.entries(extraMap).forEach(([k, label]) => {
    const val = 'TITLE:' + k;
    const subCnt = countUniqueStudentsForTarget(val, clsUp);
    cols.push({
      val,
      kind: 'TITLE',
      shortLabel: label.length > 18 ? label.slice(0, 17) + '…' : label,
      title: label,
      assignCls: clsUp,
      due: '',
      mode: 'EXAM',
      subCnt,
      forThisCls: false,
      defaultChecked: assigns.length === 0
    });
  });

  return cols;
}

function openGradebookPdfModal(preferredCls = '') {
  const modal = document.getElementById('gradebookPdfModal');
  if (!modal) return;
  const sel = document.getElementById('gbClassSelect');
  const classes = getGradebookAvailableClasses();
  const activeRosterCls = getActiveRosterClass();
  const filterCls = document.getElementById('tClassFilter')?.value || '';
  let pick = String(preferredCls || '').trim().toUpperCase();
  if (!pick || pick === 'ALL' || pick === 'ALL_CLASSES') {
    if (activeRosterCls && activeRosterCls !== 'ALL_CLASSES' && activeRosterCls !== 'CUSTOM') pick = activeRosterCls;
    else if (filterCls && filterCls !== 'ALL') pick = filterCls;
    else pick = classes[0] || '10A1';
  }
  if (!classes.includes(pick) && pick) classes.unshift(pick);

  sel.innerHTML = classes.map(c => {
    const rCnt = teacherCache.rosters?.[c]?.names?.length || 0;
    const sCnt = (teacherCache.submissions || []).filter(s => (s.studentClass || '').toUpperCase() === c).length;
    return `<option value="${esc(c)}">Lớp ${esc(c)} (${rCnt ? `${rCnt} HS sổ` : 'Chưa nạp sổ'} • ${sCnt} bài nộp)</option>`;
  }).join('');
  sel.value = pick;

  const gbIntEl = document.getElementById('gbOptIntegrity');
  if (gbIntEl) gbIntEl.checked = getPdfShowIntegrityPref();
  populateGradebookColumnsUI();
  modal.classList.add('open');
  renderGradebookPreview();
}

function onGradebookClassChange() {
  populateGradebookColumnsUI();
  renderGradebookPreview();
}

function populateGradebookColumnsUI() {
  const cls = document.getElementById('gbClassSelect')?.value || '10A1';
  const box = document.getElementById('gbColumnsChecklist');
  if (!box) return;
  _gbAllCandidates = buildGradebookCandidateColumns(cls);
  if (!_gbAllCandidates.length) {
    box.innerHTML = `<div style="grid-column:1/-1; color:var(--muted); padding:8px; font-size:12.6px;">ℹ️ Chưa có đề giao nào trên Firebase hoặc bài nộp của lớp ${esc(cls)}. Cô hãy tạo đề ở tab <b>📤 Giao đề</b> / <b>📐 Ma trận &amp; Sinh đề</b> hoặc bấm <b>🔄 Tải dữ liệu mới nhất</b>!</div>`;
    return;
  }
  box.innerHTML = _gbAllCandidates.map((c, idx) => {
    const tag = c.kind === 'ASSIGN'
      ? (c.mode === 'MATRIX_BLUEPRINT' ? '📐 Ma trận' : '📤 GV giao')
      : '📝 Thi tự do';
    return `<label class="gb-assign-chk">
      <input type="checkbox" class="gb-col-cb" data-idx="${idx}" ${c.defaultChecked ? 'checked' : ''} onchange="renderGradebookPreview()">
      <div style="flex:1; min-width:0;">
        <div style="font-weight:800; color:var(--primary); line-height:1.3;">${esc(c.title)}</div>
        <div style="font-size:11px; color:var(--muted); margin-top:2px;">
          ${tag} • ${esc(c.assignCls)}${c.due ? ` • Hạn: ${esc(c.due)}` : ''} • <b style="color:var(--emerald);">${c.subCnt} HS lớp ${esc(cls)} nộp</b>
        </div>
      </div>
    </label>`;
  }).join('');
}

function selectGradebookColumns(mode) {
  document.querySelectorAll('.gb-col-cb').forEach(cb => {
    const c = _gbAllCandidates[Number(cb.dataset.idx)];
    if (!c) return;
    if (mode === 'ALL') cb.checked = true;
    else if (mode === 'NONE') cb.checked = false;
    else if (mode === 'ALL_ASSIGN') cb.checked = (c.kind === 'ASSIGN');
    else if (mode === 'FOR_CLASS') cb.checked = (c.kind === 'ASSIGN' && (c.forThisCls || c.subCnt > 0));
  });
  renderGradebookPreview();
}

function getSelectedGradebookCols() {
  const out = [];
  document.querySelectorAll('.gb-col-cb:checked').forEach(cb => {
    const c = _gbAllCandidates[Number(cb.dataset.idx)];
    if (c) out.push(c);
  });
  return out;
}

function pickSubByRule(subs, rule) {
  if (!subs || !subs.length) return null;
  const byTime = subs.slice().sort((a, b) => new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0));
  if (rule === 'FIRST') return byTime[0];
  if (rule === 'LATEST') return byTime[byTime.length - 1];
  return subs.slice().sort((a, b) => (Number(b.score || 0) - Number(a.score || 0)) || (new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0)))[0];
}

function buildGradebookMatrixData() {
  const cls = normClassKey(document.getElementById('gbClassSelect')?.value || '10A1') || '10A1';
  const scoreRule = document.getElementById('gbScoreRule')?.value || 'BEST';
  const avgRule = document.getElementById('gbAvgRule')?.value || 'SUBMITTED';
  const cols = getSelectedGradebookCols();

  const rosterNames = getRosterNamesCI(cls);
  const hasRoster = rosterNames.length > 0;
  const allSubs = teacherCache.submissions || [];
  const classSubs = allSubs.filter(sb => normClassKey(sb.studentClass || sb.cKey) === cls);
  const classStus = (teacherCache.students || []).filter(s => normClassKey(s.cls || s.cKey) === cls);

  // Build ordered student list: official roster first, then any extra students who submitted/studied under this class
  const stuList = [];
  const seenKey = new Set();
  rosterNames.forEach((nm, idx) => {
    const k = normStudentName(nm);
    if (!k || seenKey.has(k)) return;
    seenKey.add(k);
    stuList.push({ stt: idx + 1, name: nm, key: k, extra: false });
  });
  const extraMap = new Map();
  classSubs.forEach(sb => {
    const k = normStudentName(sb.studentName);
    if (k && !seenKey.has(k) && !extraMap.has(k)) extraMap.set(k, sb.studentName);
  });
  if (!hasRoster) {
    classStus.forEach(s => {
      const k = normStudentName(s.name);
      if (k && !seenKey.has(k) && !extraMap.has(k)) extraMap.set(k, s.name);
    });
  }
  [...extraMap.entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'vi'))
    .forEach(([k, nm]) => {
      seenKey.add(k);
      stuList.push({ stt: stuList.length + 1, name: nm, key: k, extra: hasRoster });
    });

  // Group submissions by student key & column
  const colStats = cols.map(() => ({ submitted: 0, sumScore: 0, late: 0, pendingEssay: 0, ge8: 0, lt5: 0 }));

  const rows = stuList.map(st => {
    const stuSubs = classSubs.filter(sb => normStudentName(sb.studentName) === st.key);
    let doneCnt = 0;
    let sumSubmitted = 0;
    const cells = cols.map((col, ci) => {
      let matched = stuSubs.filter(sb => matchSubmissionToTarget(sb, col.val));
      let misfiledFrom = '';
      if (!matched.length && !st.extra) {
        const colAllSubs = allSubs.filter(sb => matchSubmissionToTarget(sb, col.val));
        const mis = findMisfiledSubsForRosterStudent(cls, st.key, colAllSubs);
        if (mis.length) {
          matched = mis;
          misfiledFrom = normClassKey(mis[0].studentClass || mis[0].cKey);
        }
      }
      if (!matched.length) return { submitted: false, score: null, integrity: null, attempts: 0, late: false, pendingEssay: false, code: '', misfiledFrom: '' };
      const picked = pickSubByRule(matched, scoreRule);
      const firstSub = matched.slice().sort((a, b) => new Date(a.submittedAt || 0) - new Date(b.submittedAt || 0))[0];
      const sc = Number(picked?.score || 0);
      const late = col.due ? isSubmissionLate(firstSub, col.due) : false;
      const pendingEssay = matched.some(s => (s.reviewStatus === 'PENDING_TEACHER' || s.reviewStatus === 'AI_GRADED_PENDING_TEACHER') && (s.essayData || []).some(e => e.photoCount > 0 || e.draft));
      doneCnt++;
      sumSubmitted += sc;
      colStats[ci].submitted++;
      colStats[ci].sumScore += sc;
      if (late) colStats[ci].late++;
      if (pendingEssay) colStats[ci].pendingEssay++;
      if (sc >= 8) colStats[ci].ge8++;
      if (sc < 5) colStats[ci].lt5++;
      const intVal = picked?.integrityScore !== undefined && picked?.integrityScore !== null
        ? Math.max(0, Math.min(100, Math.round(Number(picked.integrityScore))))
        : 100;
      return {
        submitted: true,
        score: sc,
        integrity: intVal,
        attempts: matched.length,
        late,
        pendingEssay,
        code: picked?.examCode || '',
        misfiledFrom
      };
    });

    let avg = null;
    if (cols.length > 0) {
      if (avgRule === 'ALL_ZERO') avg = sumSubmitted / cols.length;
      else if (doneCnt > 0) avg = sumSubmitted / doneCnt;
    }
    const intVals = cells.filter(c => c.submitted && c.integrity !== null).map(c => c.integrity);
    const avgIntegrity = intVals.length ? Math.round(intVals.reduce((a, b) => a + b, 0) / intVals.length) : null;
    const minIntegrity = intVals.length ? Math.min(...intVals) : null;
    return { ...st, cells, doneCnt, avg, avgIntegrity, minIntegrity };
  });

  // Overall grade distribution based on row averages
  const validAvgs = rows.filter(r => r.avg !== null).map(r => r.avg);
  const overallAvg = validAvgs.length ? (validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length) : null;
  const dist = {
    gioi: validAvgs.filter(v => v >= 8).length,
    kha: validAvgs.filter(v => v >= 6.5 && v < 8).length,
    dat: validAvgs.filter(v => v >= 5 && v < 6.5).length,
    chuaDat: validAvgs.filter(v => v < 5).length,
    noSub: rows.filter(r => r.doneCnt === 0).length
  };
  const totalExpected = rows.length * cols.length;
  const totalDone = rows.reduce((s, r) => s + r.doneCnt, 0);

  const validInts = rows.filter(r => r.avgIntegrity !== null).map(r => r.avgIntegrity);
  const overallIntegrity = validInts.length ? Math.round(validInts.reduce((a, b) => a + b, 0) / validInts.length) : null;
  return {
    cls, scoreRule, avgRule, hasRoster,
    cols, rows, colStats,
    overallAvg, overallIntegrity, dist,
    totalExpected, totalDone,
    completionPct: totalExpected ? Math.round(totalDone * 100 / totalExpected) : 0
  };
}

function gbIntegrityCssClass(val, useColor) {
  if (!useColor || val === null || !Number.isFinite(val)) return '';
  if (val >= 90) return 'gb-sc-hi';
  if (val >= 60) return 'gb-sc-mid';
  return 'gb-sc-low';
}
function gbIntegrityInlineBg(val, useColor) {
  if (!useColor || val === null || !Number.isFinite(val)) return '';
  if (val >= 90) return 'background:#D1FAE5;color:#065F46;font-weight:800;';
  if (val >= 60) return 'background:#FEF3C7;color:#92400E;font-weight:800;';
  return 'background:#FEE2E2;color:#991B1B;font-weight:800;';
}

function gbScoreCssClass(sc, useColor) {
  if (!useColor || sc === null || !Number.isFinite(sc)) return '';
  if (sc >= 8.0) return 'gb-sc-hi';
  if (sc >= 6.5) return 'gb-sc-gd';
  if (sc >= 5.0) return 'gb-sc-mid';
  return 'gb-sc-low';
}

function gbScoreInlineBg(sc, useColor) {
  if (!useColor || sc === null || !Number.isFinite(sc)) return '';
  if (sc >= 8.0) return 'background:#D1FAE5;color:#065F46;font-weight:800;';
  if (sc >= 6.5) return 'background:#E0F2FE;color:#0369A1;font-weight:800;';
  if (sc >= 5.0) return 'background:#FEF3C7;color:#92400E;font-weight:800;';
  return 'background:#FEE2E2;color:#991B1B;font-weight:800;';
}

function formatShortColTitle(col, idx) {
  const raw = String(col.title || '').trim();
  const base = raw.length > 26 ? raw.slice(0, 25) + '…' : raw;
  return { tag: `B${idx + 1}`, sub: base };
}

function renderGradebookPreview() {
  const metaEl = document.getElementById('gbPreviewMeta');
  const wrap = document.getElementById('gbPreviewWrap');
  if (!wrap) return;
  const data = buildGradebookMatrixData();
  const useColor = !!document.getElementById('gbOptColor')?.checked;
  const showAvg = !!document.getElementById('gbOptAvg')?.checked;
  const showNote = !!document.getElementById('gbOptNote')?.checked;
  const showIntegrity = !!document.getElementById('gbOptIntegrity')?.checked;

  if (!data.cols.length) {
    if (metaEl) metaEl.textContent = `⚠️ Cô hãy tick chọn ít nhất 1 cột điểm bài giao ở mục 5 để xem trước và in PDF.`;
    wrap.innerHTML = `<div style="padding:26px; text-align:center; color:var(--muted);">Chưa chọn cột điểm bài giao nào.</div>`;
    return;
  }
  if (!data.rows.length) {
    if (metaEl) metaEl.textContent = `⚠️ Lớp ${data.cls} chưa có danh sách học sinh và chưa có bài nộp nào.`;
    wrap.innerHTML = `<div style="padding:26px; text-align:center; color:var(--muted);">Lớp <b>${esc(data.cls)}</b> hiện chưa có dữ liệu học sinh. Cô hãy dán danh sách lớp trong tab <b>📋 Sổ lớp &amp; Điểm danh</b> trước nhé!</div>`;
    return;
  }

  if (metaEl) {
    metaEl.innerHTML = `📋 Xem trước Sổ điểm <b>Lớp ${esc(data.cls)}</b>: <b>${data.rows.length} HS</b> × <b>${data.cols.length} bài giao</b> • Tiến độ nộp chung: <b style="color:var(--emerald);">${data.totalDone}/${data.totalExpected} lượt (${data.completionPct}%)</b>` +
      (data.overallAvg !== null ? ` • ĐTB lớp: <b style="color:var(--primary);">${data.overallAvg.toFixed(2)}đ</b>` : '');
  }

  const headCols = data.cols.map((c, idx) => {
    const f = formatShortColTitle(c, idx);
    return `<th title="${esc(c.title)}">${esc(f.tag)}<div style="font-weight:500; font-size:10px; opacity:0.9;">${esc(f.sub)}</div></th>`;
  }).join('');

  const bodyRows = data.rows.map(r => {
    const scoreCells = r.cells.map(cell => {
      if (!cell.submitted) {
        return `<td class="${useColor ? 'gb-sc-miss' : ''}">Chưa nộp</td>`;
      }
      const clsSc = gbScoreCssClass(cell.score, useColor);
      const notes = [];
      if (showNote && cell.late) notes.push('⏰Muộn');
      if (showNote && cell.pendingEssay) notes.push('⏳TL');
      if (showNote && cell.misfiledFrom) notes.push(`↪${cell.misfiledFrom}`);
      if (showNote && cell.attempts > 1) notes.push(`${cell.attempts}L`);
      return `<td class="${clsSc}">${cell.score.toFixed(2)}${notes.length ? `<div style="font-size:9.5px; font-weight:600; opacity:0.85;">${notes.join(' • ')}</div>` : ''}</td>`;
    }).join('');
    const avgCls = gbScoreCssClass(r.avg, useColor);
    const doneRatio = `${r.doneCnt}/${data.cols.length}`;
    return `<tr>
      <td>${r.stt}</td>
      <td class="gb-left"><b>${esc(r.name)}</b>${r.extra ? ' <span class="tag t-TH" style="font-size:9.5px;">Ngoài sổ</span>' : ''}</td>
      ${scoreCells}
      ${showAvg ? `<td><b style="color:${r.doneCnt===data.cols.length?'var(--emerald)':'var(--amber)'};">${doneRatio}</b></td>` : ''}
      ${showAvg ? `<td class="${avgCls}">${r.avg !== null ? r.avg.toFixed(2) : '—'}</td>` : ''}
      ${showIntegrity ? `<td class="${gbIntegrityCssClass(r.avgIntegrity, useColor)}">${r.avgIntegrity !== null ? `${r.avgIntegrity}%${r.minIntegrity !== null && r.minIntegrity < r.avgIntegrity && r.minIntegrity < 90 ? `<div style="font-size:9.5px; opacity:0.85;">Min ${r.minIntegrity}%</div>` : ''}` : '—'}</td>` : ''}
    </tr>`;
  }).join('');

  const footCols = data.colStats.map(cs => {
    const avgC = cs.submitted ? (cs.sumScore / cs.submitted).toFixed(2) : '—';
    const pctC = data.rows.length ? Math.round(cs.submitted * 100 / data.rows.length) : 0;
    return `<td style="background:var(--primary-soft); font-weight:800; color:var(--primary); font-size:11.2px;">TB: ${avgC}<div style="font-size:10px; color:var(--muted);">Nộp ${cs.submitted}/${data.rows.length} (${pctC}%)</div></td>`;
  }).join('');

  wrap.innerHTML = `<table class="gb-tbl">
    <thead>
      <tr>
        <th style="width:42px;">STT</th>
        <th class="gb-left" style="min-width:175px;">Họ và tên học sinh</th>
        ${headCols}
        ${showAvg ? '<th style="width:68px;">Đã nộp</th>' : ''}
        ${showAvg ? '<th style="width:68px;">ĐTB</th>' : ''}
        ${showIntegrity ? '<th style="width:74px;">🛡️ Trung thực</th>' : ''}
      </tr>
    </thead>
    <tbody>${bodyRows}</tbody>
    <tfoot>
      <tr>
        <td colspan="2" class="gb-left" style="background:var(--primary-soft); font-weight:800; color:var(--primary);">📊 TỔNG HỢP LỚP ${esc(data.cls)}</td>
        ${footCols}
        ${showAvg ? `<td style="background:var(--primary-soft); font-weight:800; color:var(--primary);">${data.completionPct}%</td>` : ''}
        ${showAvg ? `<td style="background:var(--primary-soft); font-weight:900; color:var(--primary);">${data.overallAvg !== null ? data.overallAvg.toFixed(2) : '—'}</td>` : ''}
        ${showIntegrity ? `<td style="background:var(--primary-soft); font-weight:800; color:var(--primary);">${data.overallIntegrity !== null ? data.overallIntegrity + '%' : '—'}</td>` : ''}
      </tr>
    </tfoot>
  </table>`;
}

function buildGradebookPrintableDocument(data, opts) {
  const { useColor, showAvg, showNote, showSummary, showIntegrity = true, orient } = opts;
  const isLand = orient === 'LANDSCAPE' || (orient === 'AUTO' && (data.cols.length + (showIntegrity ? 1 : 0)) >= 4);
  const pageSizeCss = isLand ? 'A4 landscape' : 'A4 portrait';
  const compactFont = data.cols.length >= 7 ? '10px' : (data.cols.length >= 5 ? '11px' : '12px');
  const ruleLblMap = { BEST: 'Điểm cao nhất', LATEST: 'Lần nộp gần nhất', FIRST: 'Lần nộp đầu tiên' };
  const avgLblMap = { SUBMITTED: 'TB các bài đã nộp', ALL_ZERO: 'Chia đều tổng bài giao (chưa nộp = 0đ)' };
  const now = new Date();
  const dateVi = `ngày ${String(now.getDate()).padStart(2,'0')} tháng ${String(now.getMonth()+1).padStart(2,'0')} năm ${now.getFullYear()}`;
  const teacherSign = (teacherAuth.email || '').includes('suongquan') ? 'Nguyễn Sương Quân' : (teacherAuth.email || 'Giáo viên bộ môn');

  const headCols = data.cols.map((c, idx) => {
    const f = formatShortColTitle(c, idx);
    return `<th><div class="ch-tag">${esc(f.tag)}</div><div class="ch-sub">${esc(f.sub)}</div></th>`;
  }).join('');

  const bodyRows = data.rows.map(r => {
    const cellsHtml = r.cells.map(cell => {
      if (!cell.submitted) {
        return `<td style="${useColor ? 'background:#FEF2F2;color:#B91C1C;font-weight:700;' : 'color:#64748B;'}">Chưa nộp</td>`;
      }
      const st = gbScoreInlineBg(cell.score, useColor);
      const notes = [];
      if (showNote && cell.late) notes.push('Muộn');
      if (showNote && cell.pendingEssay) notes.push('Chờ TL');
      if (showNote && cell.attempts > 1) notes.push(`${cell.attempts}L`);
      return `<td style="${st}">${cell.score.toFixed(2)}${notes.length ? `<div class="cell-note">${notes.join('·')}</div>` : ''}</td>`;
    }).join('');
    const avgSt = gbScoreInlineBg(r.avg, useColor);
    return `<tr>
      <td>${r.stt}</td>
      <td class="left"><b>${esc(r.name)}</b>${r.extra ? ' <span class="extra-tag">(Ngoài sổ)</span>' : ''}</td>
      ${cellsHtml}
      ${showAvg ? `<td><b>${r.doneCnt}/${data.cols.length}</b></td>` : ''}
      ${showAvg ? `<td style="${avgSt}">${r.avg !== null ? r.avg.toFixed(2) : '—'}</td>` : ''}
      <td class="col-integrity" style="${gbIntegrityInlineBg(r.avgIntegrity, useColor)}">${r.avgIntegrity !== null ? `${r.avgIntegrity}%${r.minIntegrity !== null && r.minIntegrity < r.avgIntegrity && r.minIntegrity < 90 ? `<div class="cell-note">Min ${r.minIntegrity}%</div>` : ''}` : '—'}</td>
    </tr>`;
  }).join('');

  const footCols = data.colStats.map(cs => {
    const avgC = cs.submitted ? (cs.sumScore / cs.submitted).toFixed(2) : '—';
    const pctC = data.rows.length ? Math.round(cs.submitted * 100 / data.rows.length) : 0;
    return `<td><b>${avgC}</b><div class="cell-note">Nộp ${cs.submitted}/${data.rows.length} (${pctC}%)</div></td>`;
  }).join('');

  const legendItems = data.cols.map((c, idx) =>
    `<li><b>B${idx + 1}:</b> ${esc(c.title)}${c.due ? ` <i>(Hạn: ${esc(c.due)})</i>` : ''} — Đã nộp: <b>${data.colStats[idx].submitted}/${data.rows.length}</b> HS</li>`
  ).join('');

  const summaryBlock = showSummary ? `
    <div class="sum-grid">
      <div class="sum-box"><span>Sĩ số lớp</span><b>${data.rows.length} HS</b></div>
      <div class="sum-box"><span>Tiến độ nộp bài</span><b style="color:#059669;">${data.totalDone}/${data.totalExpected} (${data.completionPct}%)</b></div>
      <div class="sum-box"><span>Điểm TB chung</span><b style="color:#004D40;">${data.overallAvg !== null ? data.overallAvg.toFixed(2) + ' đ' : '—'}</b></div>
      <div class="sum-box"><span>Tốt (≥8,0)</span><b style="color:#065F46;">${data.dist.gioi} HS</b></div>
      <div class="sum-box"><span>Khá (6,5–7,9)</span><b style="color:#0369A1;">${data.dist.kha} HS</b></div>
      <div class="sum-box"><span>Đạt (5,0–6,4)</span><b style="color:#B45309;">${data.dist.dat} HS</b></div>
      <div class="sum-box"><span>Chưa đạt (&lt;5,0)</span><b style="color:#B91C1C;">${data.dist.chuaDat} HS</b></div>
    </div>
    <div class="bottom-row">
      <div class="legend-box">
        <div class="lg-title">📌 CHÚ GIẢI CÁC CỘT ĐIỂM BÀI GIAO:</div>
        <ul>${legendItems}</ul>
        ${useColor ? `<div class="color-key">🎨 Quy ước màu: <span class="ck ck-hi">≥ 8,0</span> <span class="ck ck-gd">6,5–7,9</span> <span class="ck ck-mid">5,0–6,4</span> <span class="ck ck-low">&lt; 5,0</span> <span class="ck ck-ms">Chưa nộp</span></div>` : ''}
      </div>
      <div class="sign-box">
        <div><i>An Khê, ${dateVi}</i></div>
        <div style="font-weight:800; margin-top:3px;">GIÁO VIÊN BỘ MÔN</div>
        <div style="height:48px;"></div>
        <div style="font-weight:800; color:#004D40;">${esc(teacherSign)}</div>
      </div>
    </div>
  ` : '';

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8">
    <title>Bảng điểm Lớp ${esc(data.cls)} – Vật lí 10</title>
    <style>
      @page { size: ${pageSizeCss}; margin: 10mm 9mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { font-family: 'Segoe UI', Arial, Tahoma, sans-serif; margin: 0; color: #0F172A; background: #fff; font-size: ${compactFont}; line-height: 1.35; }
      .toolbar {
        display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap;
        background: #E0F2F1; border-bottom: 2px solid #004D40; padding: 10px 16px; position: sticky; top: 0; z-index: 20;
      }
      .tbtn { border: none; border-radius: 8px; padding: 7px 14px; font-weight: 800; font-size: 12.5px; cursor: pointer; font-family: inherit; }
      .tbtn-p { background: #004D40; color: #fff; }
      .tbtn-g { background: #059669; color: #fff; }
      .sheet { padding: 14px 16px; max-width: ${isLand ? '1280px' : '900px'}; margin: 0 auto; }
      .hdr { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #004D40; padding-bottom: 8px; margin-bottom: 10px; }
      .hdr-l { font-size: 11px; line-height: 1.4; }
      .hdr-r { text-align: right; font-size: 11px; line-height: 1.4; }
      .main-title { text-align: center; margin: 6px 0 3px; font-size: 16.5px; font-weight: 900; color: #004D40; text-transform: uppercase; letter-spacing: 0.4px; }
      .sub-meta { text-align: center; font-size: 11.2px; color: #475569; margin-bottom: 10px; }
      table { width: 100%; border-collapse: collapse; }
      thead { display: table-header-group; }
      tfoot { display: table-row-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      th {
        background: #004D40; color: #fff; border: 1px solid #00352C; padding: 6px 5px;
        text-align: center; vertical-align: middle; font-weight: 800;
      }
      th.left, td.left { text-align: left; }
      .ch-tag { font-size: 11.5px; font-weight: 900; }
      .ch-sub { font-size: 9.2px; font-weight: 500; opacity: 0.92; margin-top: 2px; line-height: 1.2; }
      td { border: 1px solid #CBD5E1; padding: 5px 5px; text-align: center; vertical-align: middle; }
      tbody tr:nth-child(even) td { background: #F8FAFC; }
      tfoot td { background: #E0F2F1 !important; color: #004D40; font-weight: 800; border-top: 2px solid #004D40; }
      .cell-note { font-size: 8.6px; font-weight: 600; opacity: 0.82; margin-top: 1px; }
      .extra-tag { font-size: 9px; color: #B45309; font-weight: 700; }
      .sum-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; margin-top: 11px; break-inside: avoid; }
      .sum-box { border: 1px solid #CBD5E1; border-top: 3px solid #004D40; border-radius: 7px; padding: 5px 6px; text-align: center; background: #FDFBF7; }
      .sum-box span { display: block; font-size: 9.2px; color: #64748B; font-weight: 700; text-transform: uppercase; }
      .sum-box b { font-size: 13px; }
      .bottom-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-top: 12px; break-inside: avoid; }
      .legend-box { flex: 1; background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 8px; padding: 8px 11px; font-size: 10.5px; }
      .lg-title { font-weight: 800; color: #004D40; margin-bottom: 4px; }
      .legend-box ul { margin: 0 0 6px 16px; padding: 0; }
      .legend-box li { margin-bottom: 2px; }
      .color-key { display: flex; gap: 5px; flex-wrap: wrap; align-items: center; margin-top: 5px; font-weight: 700; }
      .ck { padding: 1px 6px; border-radius: 4px; font-size: 9.8px; border: 1px solid rgba(0,0,0,0.08); }
      .ck-hi { background: #D1FAE5; color: #065F46; }
      .ck-gd { background: #E0F2FE; color: #0369A1; }
      .ck-mid { background: #FEF3C7; color: #92400E; }
      .ck-low { background: #FEE2E2; color: #991B1B; }
      .ck-ms { background: #FEF2F2; color: #B91C1C; }
      .sign-box { width: 220px; text-align: center; font-size: 11.5px; flex-shrink: 0; }
      body.hide-integrity .col-integrity { display: none !important; }
      @media print {
        .toolbar { display: none !important; }
        .sheet { padding: 0; max-width: none; }
      }
    </style>
  </head><body class="${showIntegrity ? '' : 'hide-integrity'}">
    <div class="toolbar">
      <div>
        <b style="color:#004D40; font-size:13.5px;">📄 BẢN XEM IN PDF A4 – SỔ ĐIỂM LỚP ${esc(data.cls)} (${data.rows.length} HS × ${data.cols.length} cột bài giao)</b>
        <div style="font-size:11.5px; color:#334155;">Mẹo lưu PDF đẹp: Bấm <b>In / Lưu PDF</b> → Đích: <b>Lưu dưới dạng PDF</b> → Tùy chọn khác: tick <b>Đồ họa nền (Background graphics)</b>.</div>
      </div>
      <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
        <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#004D40; cursor:pointer; background:#fff; padding:5px 9px; border-radius:7px; border:1px solid #99F6E4;">
          <input type="checkbox" style="width:auto;" ${showIntegrity ? 'checked' : ''} onchange="document.body.classList.toggle('hide-integrity', !this.checked)">
          🛡️ In chỉ số trung thực
        </label>
        <button class="tbtn tbtn-p" onclick="window.print()">🖨️ In / Lưu thành PDF ngay</button>
      </div>
    </div>
    <div class="sheet">
      <div class="hdr">
        <div class="hdr-l">
          <div style="font-weight:800; color:#004D40;">SỞ GD&amp;ĐT GIA LAI</div>
          <div style="font-weight:900; font-size:12px;">TRƯỜNG THPT SỐ 2 QUANG TRUNG</div>
          <div>Tổ: Vật lí – Công nghệ</div>
        </div>
        <div class="hdr-r">
          <div style="font-weight:800; color:#004D40;">HỆ THỐNG TỰ HỌC &amp; KHẢO THÍ VẬT LÍ 10</div>
          <div>Xuất lúc: ${now.toLocaleString('vi-VN')}</div>
          <div>Khổ giấy: ${isLand ? 'A4 Ngang' : 'A4 Dọc'} • Quy tắc: ${esc(ruleLblMap[data.scoreRule] || '')}</div>
        </div>
      </div>

      <div class="main-title">BẢNG TỔNG HỢP ĐIỂM CÁC BÀI LÀM GIÁO VIÊN GIAO – LỚP ${esc(data.cls)}</div>
      <div class="sub-meta">Môn: Vật lí 10 (GDPT 2018) &bull; Sĩ số: <b>${data.rows.length} HS</b> &bull; Số bài giao thống kê: <b>${data.cols.length} bài</b> &bull; Tính ĐTB: ${esc(avgLblMap[data.avgRule] || '')}</div>

      <table>
        <thead>
          <tr>
            <th style="width:32px;">STT</th>
            <th class="left" style="min-width:155px;">Họ và tên học sinh</th>
            ${headCols}
            ${showAvg ? '<th style="width:52px;">Đã nộp</th>' : ''}
            ${showAvg ? '<th style="width:52px;">ĐTB</th>' : ''}
            <th class="col-integrity" style="width:56px;">Trung thực</th>
          </tr>
        </thead>
        <tbody>${bodyRows}</tbody>
        <tfoot>
          <tr>
            <td colspan="2" class="left">TỔNG HỢP CHUNG LỚP ${esc(data.cls)}</td>
            ${footCols}
            ${showAvg ? `<td>${data.completionPct}%</td>` : ''}
            ${showAvg ? `<td>${data.overallAvg !== null ? data.overallAvg.toFixed(2) : '—'}</td>` : ''}
            <td class="col-integrity">${data.overallIntegrity !== null ? data.overallIntegrity + '%' : '—'}</td>
          </tr>
        </tfoot>
      </table>

      ${summaryBlock}
    </div>
  </body></html>`;
}

function printGradebookPDF() {
  const data = buildGradebookMatrixData();
  if (!data.cols.length) { toast('⚠️ Cô hãy chọn ít nhất 1 cột điểm bài giao trước khi in PDF!'); return; }
  if (!data.rows.length) { toast(`⚠️ Lớp ${data.cls} chưa có danh sách học sinh hoặc bài nộp!`); return; }

  const opts = {
    useColor: !!document.getElementById('gbOptColor')?.checked,
    showAvg: !!document.getElementById('gbOptAvg')?.checked,
    showNote: !!document.getElementById('gbOptNote')?.checked,
    showSummary: !!document.getElementById('gbOptSummary')?.checked,
    showIntegrity: !!document.getElementById('gbOptIntegrity')?.checked,
    orient: document.getElementById('gbPaperOrient')?.value || 'AUTO'
  };
  const docHtml = buildGradebookPrintableDocument(data, opts);
  const w = window.open('', '_blank', 'width=1160,height=780');
  if (!w) {
    toast('⚠️ Trình duyệt chặn cửa sổ in Pop-up! Cô hãy cho phép Pop-up trên thanh địa chỉ rồi bấm lại.');
    return;
  }
  w.document.open();
  w.document.write(docHtml);
  w.document.close();
  setTimeout(() => { try { w.focus(); w.print(); } catch {} }, 450);
  toast(`🖨️ Đã mở bản in PDF A4 Sổ điểm lớp ${data.cls} (${data.rows.length} HS × ${data.cols.length} bài)!`);
}

function exportGradebookStyledExcel() {
  const data = buildGradebookMatrixData();
  if (!data.cols.length) { toast('⚠️ Cô hãy chọn ít nhất 1 cột điểm bài giao trước khi xuất Excel!'); return; }
  if (!data.rows.length) { toast(`⚠️ Lớp ${data.cls} chưa có dữ liệu học sinh để xuất Excel!`); return; }

  const useColor = !!document.getElementById('gbOptColor')?.checked;
  const showAvg = !!document.getElementById('gbOptAvg')?.checked;
  const showIntegrity = !!document.getElementById('gbOptIntegrity')?.checked;
  const totalCols = 2 + data.cols.length + (showAvg ? 2 : 0) + (showIntegrity ? 1 : 0);

  const headCols = data.cols.map((c, idx) =>
    `<th style="background:#004D40;color:#FFFFFF;font-weight:bold;border:1px solid #00352C;padding:6px;text-align:center;mso-number-format:'\\@';">B${idx + 1}: ${esc(c.title)}</th>`
  ).join('');

  const bodyRows = data.rows.map((r, ri) => {
    const zBg = ri % 2 === 1 ? '#F8FAFC' : '#FFFFFF';
    const cells = r.cells.map(cell => {
      if (!cell.submitted) {
        return `<td style="border:1px solid #CBD5E1;text-align:center;${useColor ? 'background:#FEE2E2;color:#991B1B;font-weight:bold;' : `background:${zBg};color:#64748B;`}">Chưa nộp</td>`;
      }
      const st = gbScoreInlineBg(cell.score, useColor) || `background:${zBg};`;
      return `<td style="border:1px solid #CBD5E1;text-align:center;mso-number-format:'0.00';${st}">${cell.score.toFixed(2)}</td>`;
    }).join('');
    const avgSt = gbScoreInlineBg(r.avg, useColor) || `background:${zBg};font-weight:bold;`;
    return `<tr>
      <td style="border:1px solid #CBD5E1;text-align:center;background:${zBg};">${r.stt}</td>
      <td style="border:1px solid #CBD5E1;text-align:left;background:${zBg};font-weight:bold;">${esc(r.name)}${r.extra ? ' (Ngoài sổ)' : ''}</td>
      ${cells}
      ${showAvg ? `<td style="border:1px solid #CBD5E1;text-align:center;background:${zBg};font-weight:bold;mso-number-format:'\\@';">${r.doneCnt}/${data.cols.length}</td>` : ''}
      ${showAvg ? `<td style="border:1px solid #CBD5E1;text-align:center;mso-number-format:'0.00';${avgSt}">${r.avg !== null ? r.avg.toFixed(2) : ''}</td>` : ''}
      ${showIntegrity ? `<td style="border:1px solid #CBD5E1;text-align:center;${gbIntegrityInlineBg(r.avgIntegrity, useColor) || `background:${zBg};`}">${r.avgIntegrity !== null ? r.avgIntegrity + '%' : ''}</td>` : ''}
    </tr>`;
  }).join('');

  const footCols = data.colStats.map(cs => {
    const avgC = cs.submitted ? (cs.sumScore / cs.submitted).toFixed(2) : '';
    return `<td style="border:1px solid #004D40;background:#E0F2F1;color:#004D40;font-weight:bold;text-align:center;mso-number-format:'0.00';">${avgC}</td>`;
  }).join('');

  const xlsHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="UTF-8"><style>body{font-family:Segoe UI,Arial,sans-serif;font-size:11pt;}</style></head>
    <body>
      <table>
        <tr><td colspan="${totalCols}" style="font-size:14pt;font-weight:bold;color:#004D40;text-align:center;padding:8px;">BẢNG TỔNG HỢP ĐIỂM CÁC BÀI GIAO – LỚP ${esc(data.cls)} (VẬT LÍ 10)</td></tr>
        <tr><td colspan="${totalCols}" style="font-size:10pt;color:#475569;text-align:center;padding-bottom:8px;">Trường THPT số 2 Quang Trung – Gia Lai | Sĩ số: ${data.rows.length} HS | Tiến độ nộp: ${data.totalDone}/${data.totalExpected} (${data.completionPct}%) | Xuất ngày ${new Date().toLocaleDateString('vi-VN')}</td></tr>
        <tr>
          <th style="background:#004D40;color:#FFFFFF;font-weight:bold;border:1px solid #00352C;padding:6px;width:45px;">STT</th>
          <th style="background:#004D40;color:#FFFFFF;font-weight:bold;border:1px solid #00352C;padding:6px;width:210px;text-align:left;">Họ và tên học sinh</th>
          ${headCols}
          ${showAvg ? `<th style="background:#004D40;color:#FFFFFF;font-weight:bold;border:1px solid #00352C;padding:6px;">Đã nộp</th>` : ''}
          ${showAvg ? `<th style="background:#004D40;color:#FFFFFF;font-weight:bold;border:1px solid #00352C;padding:6px;">ĐTB</th>` : ''}
          ${showIntegrity ? `<th style="background:#004D40;color:#FFFFFF;font-weight:bold;border:1px solid #00352C;padding:6px;">Trung thực</th>` : ''}
        </tr>
        ${bodyRows}
        <tr>
          <td colspan="2" style="border:1px solid #004D40;background:#E0F2F1;color:#004D40;font-weight:bold;text-align:left;">ĐIỂM TRUNG BÌNH LỚP ${esc(data.cls)}</td>
          ${footCols}
          ${showAvg ? `<td style="border:1px solid #004D40;background:#E0F2F1;color:#004D40;font-weight:bold;text-align:center;">${data.completionPct}%</td>` : ''}
          ${showAvg ? `<td style="border:1px solid #004D40;background:#E0F2F1;color:#004D40;font-weight:bold;text-align:center;mso-number-format:'0.00';">${data.overallAvg !== null ? data.overallAvg.toFixed(2) : ''}</td>` : ''}
          ${showIntegrity ? `<td style="border:1px solid #004D40;background:#E0F2F1;color:#004D40;font-weight:bold;text-align:center;">${data.overallIntegrity !== null ? data.overallIntegrity + '%' : ''}</td>` : ''}
        </tr>
      </table>
    </body></html>`;

  const blob = new Blob(['\uFEFF' + xlsHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `So_Diem_Bai_Giao_Lop_${data.cls}_${todayStr()}.xls`;
  a.click();
  toast(`📊 Đã xuất file Excel định dạng đẹp có màu cho lớp ${data.cls} (.XLS)!`);
}


/* ==================== IN PDF A4 ĐỀ GIAO & PHẢN HỒI NHẬN XÉT GV ==================== */
function escJsAttr(s) {
  return esc(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r?\n/g, ' ');
}

function _getFeedbackTeacherSign() {
  return (teacherAuth?.email || '').includes('suongquan')
    ? 'Nguyễn Sương Quân'
    : (teacherAuth?.email || 'Giáo viên bộ môn');
}

function _buildFeedbackPdfShell({ title, subtitle, metaRight, isLand = false, bodyHtml, toolbarLabel, showMissingToggle = false, showIntegrityToggle = false, defaultShowIntegrity = true }) {
  const mjSrc = document.querySelector('script[src*="mathjax" i]')?.src || '';
  const mjTag = mjSrc
    ? `<script>window.MathJax={tex:{inlineMath:[['$','$'],['\\\\(','\\\\)']],displayMath:[['$$','$$'],['\\\\[','\\\\]']]}};<\/script><script src="${esc(mjSrc)}" defer><\/script>`
    : '';
  const toggleParts = [];
  if (showIntegrityToggle) {
    toggleParts.push(`<label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#004D40; cursor:pointer; background:#fff; padding:5px 9px; border-radius:7px; border:1px solid #99F6E4;">
         <input type="checkbox" id="toggleShowIntegrity" style="width:auto;" ${defaultShowIntegrity ? 'checked' : ''} onchange="document.body.classList.toggle('hide-integrity', !this.checked)">
         🛡️ In chỉ số trung thực
       </label>`);
  }
  if (showMissingToggle) {
    toggleParts.push(`<label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#004D40; cursor:pointer; background:#fff; padding:5px 9px; border-radius:7px; border:1px solid #99F6E4;">
         <input type="checkbox" id="toggleHideMissing" style="width:auto;" onchange="document.querySelectorAll('tr.row-missing').forEach(tr => tr.style.display = this.checked ? 'none' : '')">
         Ẩn HS chưa nộp
       </label>`);
  }
  const toggleHtml = toggleParts.join('');
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(title)}</title>
    ${mjTag}
    <style>
      @page { size: A4 ${isLand ? 'landscape' : 'portrait'}; margin: 10mm 9mm 12mm; }
      * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      body { font-family: 'Segoe UI', Arial, Tahoma, sans-serif; margin: 0; color: #0F172A; background: #fff; font-size: 11.4px; line-height: 1.4; }
      .toolbar { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:#E0F2F1; border-bottom:2px solid #004D40; padding:10px 16px; position:sticky; top:0; z-index:20; }
      .tb-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
      .tbtn { border:none; border-radius:8px; padding:7px 14px; font-weight:800; font-size:12.5px; cursor:pointer; background:#004D40; color:#fff; font-family:inherit; }
      .tbtn:hover { background:#00352C; }
      .sheet { padding:14px 16px; max-width:${isLand ? '1280px' : '860px'}; margin:0 auto; }
      .hdr { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; border-bottom:2px solid #004D40; padding-bottom:7px; margin-bottom:9px; font-size:11px; line-height:1.4; }
      .main-title { text-align:center; margin:5px 0 3px; font-size:16px; font-weight:900; color:#004D40; text-transform:uppercase; letter-spacing:0.3px; }
      .sub-meta { text-align:center; font-size:11.2px; color:#475569; margin-bottom:10px; }
      table { width:100%; border-collapse:collapse; }
      thead { display:table-header-group; }
      tr { break-inside:avoid; page-break-inside:avoid; }
      th { background:#004D40; color:#fff; border:1px solid #00352C; padding:6px 5px; font-weight:800; text-align:center; vertical-align:middle; }
      th.left, td.left { text-align:left; }
      td { border:1px solid #CBD5E1; padding:5px 6px; vertical-align:top; text-align:center; }
      tbody tr:nth-child(even) td { background:#F8FAFC; }
      .kpi-row { display:grid; grid-template-columns:repeat(4,1fr); gap:8px; margin:10px 0; break-inside:avoid; }
      .kpi-box { border:1px solid #CBD5E1; border-top:3px solid #004D40; border-radius:7px; padding:6px 8px; text-align:center; background:#FDFBF7; }
      .kpi-box span { display:block; font-size:9.3px; color:#64748B; font-weight:700; text-transform:uppercase; }
      .kpi-box b { font-size:14.5px; color:#004D40; }
      .cmt-box { background:#D1FAE5; border-left:4px solid #004D40; border-radius:7px; padding:9px 12px; margin:10px 0; break-inside:avoid; white-space:pre-line; font-size:11.6px; }
      .es-card { border:1px solid #CBD5E1; border-radius:8px; padding:9px 12px; margin-bottom:9px; break-inside:avoid; }
      .es-head { display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; border-bottom:1px dashed #CBD5E1; padding-bottom:4px; margin-bottom:6px; font-weight:800; color:#004D40; }
      .photo-grid { display:flex; flex-wrap:wrap; gap:8px; margin-top:7px; }
      .photo-item { border:1.5px solid #F87171; border-radius:7px; padding:4px; background:#FEF2F2; max-width:350px; text-align:center; break-inside:avoid; }
      .photo-item img { max-width:100%; max-height:310px; object-fit:contain; display:block; margin:0 auto; border-radius:5px; background:#fff; }
      .tag-ok { background:#D1FAE5; color:#065F46; padding:1px 6px; border-radius:4px; font-weight:700; font-size:9.7px; display:inline-block; }
      .tag-wait { background:#FEF3C7; color:#92400E; padding:1px 6px; border-radius:4px; font-weight:700; font-size:9.7px; display:inline-block; }
      .tag-miss { background:#FEE2E2; color:#991B1B; padding:1px 6px; border-radius:4px; font-weight:700; font-size:9.7px; display:inline-block; }
      .ann-note { font-size:9.4px; color:#991B1B; font-weight:700; margin-top:2px; }
      .sign-row { display:flex; justify-content:space-between; align-items:flex-end; gap:14px; margin-top:16px; break-inside:avoid; font-size:11px; }
      .foot { margin-top:11px; border-top:1px solid #CBD5E1; padding-top:5px; text-align:center; font-size:9.8px; color:#64748B; }
      body.hide-integrity .col-integrity { display:none !important; }
      body.hide-integrity .kpi-row.has-integrity-kpi { grid-template-columns:repeat(3,1fr); }
      @media print {
        .toolbar { display:none !important; }
        .sheet { padding:0; max-width:none; }
      }
    </style>
  </head><body class="${(showIntegrityToggle && !defaultShowIntegrity) ? 'hide-integrity' : ''}">
    <div class="toolbar">
      <div>
        <b style="color:#004D40; font-size:13px;">${esc(toolbarLabel)}</b>
        <div style="font-size:11px; color:#334155;">Chọn Đích: <b>Lưu dưới dạng PDF</b> &bull; Bật <b>Đồ họa nền (Background graphics)</b> để giữ trọn màu sắc.</div>
      </div>
      <div class="tb-actions">
        ${toggleHtml}
        <button class="tbtn" onclick="window.print()">🖨️ In / Lưu thành PDF ngay</button>
      </div>
    </div>
    <div class="sheet">
      <div class="hdr">
        <div>
          <div style="font-weight:800; color:#004D40;">SỞ GD&amp;ĐT GIA LAI</div>
          <div style="font-weight:900; font-size:12px;">TRƯỜNG THPT SỐ 2 QUANG TRUNG</div>
          <div>Tổ: Vật lí – Công nghệ</div>
        </div>
        <div style="text-align:right;">
          <div style="font-weight:800; color:#004D40;">HỆ THỐNG TỰ HỌC &amp; KHẢO THÍ VẬT LÍ 10</div>
          <div>${esc(metaRight)}</div>
          <div>Xuất lúc: ${new Date().toLocaleString('vi-VN')}</div>
        </div>
      </div>
      <div class="main-title">${esc(title)}</div>
      <div class="sub-meta">${subtitle}</div>
      ${bodyHtml}
      <div class="foot">Trường THPT số 2 Quang Trung - Gia Lai &bull; Designed with NSQ 🌻</div>
    </div>
    <script>
      (function() {
        var printed = false;
        function triggerPrint() {
          if (printed) return;
          printed = true;
          try { window.focus(); window.print(); } catch(e) {}
        }
        function waitImages(maxMs) {
          var imgs = Array.prototype.slice.call(document.images || []);
          var pending = imgs.filter(function(im) { return !im.complete; });
          if (!pending.length) return Promise.resolve();
          return new Promise(function(resolve) {
            var done = 0;
            var timer = setTimeout(resolve, maxMs);
            function step() {
              done++;
              if (done >= pending.length) { clearTimeout(timer); resolve(); }
            }
            pending.forEach(function(im) {
              im.addEventListener('load', step, { once: true });
              im.addEventListener('error', step, { once: true });
            });
          });
        }
        function waitMathJax(maxMs) {
          if (!(window.MathJax && MathJax.typesetPromise)) return Promise.resolve();
          return Promise.race([
            MathJax.typesetPromise().catch(function() {}),
            new Promise(function(resolve) { setTimeout(resolve, maxMs); })
          ]);
        }
        window.addEventListener('load', function() {
          Promise.all([waitImages(2500), waitMathJax(3000)]).then(function() {
            setTimeout(triggerPrint, 220);
          });
        });
      })();
    <\/script>
  </body></html>`;
}

function _openFeedbackPdfWindow(docHtml, okToast, fallbackFilename = 'Ban_In_PDF_VL10.html') {
  const w = window.open('', '_blank', 'width=1160,height=780');
  if (!w) {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([docHtml], { type: 'text/html;charset=utf-8;' }));
      a.download = fallbackFilename;
      a.click();
      toast('⚠️ Trình duyệt chặn Pop-up — đã tự tải file bản in (.HTML), cô mở file rồi bấm In / Lưu PDF nhé!');
    } catch (e) {
      toast('⚠️ Trình duyệt đang chặn Pop-up! Cô hãy cho phép Pop-up trên thanh địa chỉ rồi bấm lại.');
    }
    return;
  }
  w.document.open();
  w.document.write(docHtml);
  w.document.close();
  if (okToast) toast(okToast);
}

/* 1) IN PDF TỔNG HỢP 1 ĐỀ GIAO CỦA CẢ LỚP / TOÀN KHỐI (KÈM LỜI NHẬN XÉT GV) */
function printAssignmentFeedbackPDF(assignId, targetCls = '') {
  if (!assignId) { toast('⚠️ Thiếu mã đề giao!'); return; }
  printTargetFeedbackPDF('ASSIGN:' + assignId, targetCls);
}

function printTargetFeedbackPDF(targetVal, targetCls = '') {
  if (!targetVal || targetVal === 'GENERAL') {
    toast('⚠️ Cô hãy chọn một đề giao hoặc bài kiểm tra cụ thể để in PDF nhận xét!');
    return;
  }
  const meta = getRosterTargetMeta(targetVal);
  const rawCls = String(targetCls || meta.cls || '').trim().toUpperCase();
  const forceAll = rawCls === 'ALL_CLASSES';
  const isAll = forceAll || !rawCls || /^(KHỐI|KHOI|ALL|TẤT CẢ|TAT CA)/.test(rawCls) || rawCls.includes(',') || rawCls.includes(' ');

  const getRosterNamesForCls = (c) => getRosterNamesCI(c);
  const subKeyOf = (sb) => `${normClassKey(sb.cKey || sb.studentClass)}__${sb.subId || sb.id || ''}`;

  // Xác định các lớp thực sự có bài nộp khớp với đề giao này
  const matchedSubs = (teacherCache.submissions || []).filter(sb => matchSubmissionToTarget(sb, targetVal));
  const subClassSet = new Set(
    matchedSubs.map(sb => normClassKey(sb.studentClass || sb.cKey)).filter(Boolean)
  );
  const explicitMulti = (!forceAll && rawCls.includes(','))
    ? rawCls.split(/[,;/]+/).map(s => normClassKey(s)).filter(s => s && !/^(KHỐI|KHOI|ALL|TẤT CẢ|TAT CA|ALL_CLASSES)/.test(s))
    : [];

  // Phát hiện nếu tiêu đề đề giao có ghi tên lớp cụ thể (VD: "10A6.ÔN TẬP HỌC KỲ I") trong khi meta.cls để "Khối 10"
  const titleClsMatch = String(meta.title || '').toUpperCase().match(/\b(10[A-Z]\d{1,2})\b/);
  const hintedClsFromTitle = titleClsMatch ? normClassKey(titleClsMatch[1]) : '';

  let classList = [];
  let autoDetectedFallback = false;
  if (!isAll) {
    const cNorm = normClassKey(rawCls);
    classList = [cNorm];
    if (!getRosterNamesForCls(cNorm).length && !subClassSet.has(cNorm) && subClassSet.size > 0) {
      classList = [...subClassSet].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
      autoDetectedFallback = true;
    }
  } else if (explicitMulti.length > 0) {
    const mSet = new Set([...explicitMulti, ...subClassSet]);
    classList = [...mSet].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  } else if (subClassSet.size > 0) {
    classList = [...subClassSet];
    if (hintedClsFromTitle && getRosterNamesForCls(hintedClsFromTitle).length && !classList.includes(hintedClsFromTitle)) {
      classList.unshift(hintedClsFromTitle);
    }
    // Ưu tiên xử lý lớp có sổ lớp chính thức (và lớp ghi trên tiêu đề) trước để gom đúng các bài HS quên đổi khỏi 10A1
    classList.sort((a, b) => {
      const aHint = a === hintedClsFromTitle ? 0 : 1;
      const bHint = b === hintedClsFromTitle ? 0 : 1;
      if (aHint !== bHint) return aHint - bHint;
      const aHasR = getRosterNamesForCls(a).length ? 0 : 1;
      const bHasR = getRosterNamesForCls(b).length ? 0 : 1;
      if (aHasR !== bHasR) return aHasR - bHasR;
      const aIsDef = a === '10A1' ? 1 : 0;
      const bIsDef = b === '10A1' ? 1 : 0;
      if (aIsDef !== bIsDef) return aIsDef - bIsDef;
      return a.localeCompare(b, 'vi', { numeric: true });
    });
  } else {
    const rSet = new Set(
      Object.entries(teacherCache.rosters || {})
        .filter(([, obj]) => obj && Array.isArray(obj.names) && obj.names.length)
        .map(([k]) => normClassKey(k))
        .filter(Boolean)
    );
    classList = [...rSet].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  }
  if (!classList.length) {
    toast('⚠️ Chưa có danh sách lớp hoặc bài nộp nào cho đề giao này! (Cô kiểm tra Phạm vi tải Firebase ở góc trên có đang để đúng lớp hoặc "Tất cả các lớp" chưa nhé.)');
    return;
  }

  const hasAnyComment = (sb) =>
    !!((sb.teacherComment || '').trim() || (sb.essayReviews || []).some(r => r && (r.teacherComment || '').trim()));

  const pickBestSub = (subs) => subs.slice().sort((a, b) =>
    ((b.reviewStatus === 'REVIEWED' ? 1 : 0) - (a.reviewStatus === 'REVIEWED' ? 1 : 0)) ||
    ((hasAnyComment(b) ? 1 : 0) - (hasAnyComment(a) ? 1 : 0)) ||
    (Number(b.score || 0) - Number(a.score || 0)) ||
    (new Date(b.reviewedAt || b.submittedAt || 0) - new Date(a.reviewedAt || a.submittedAt || 0))
  )[0];

  const allRows = [];
  const claimedSubKeys = new Set();
  const renderedClassSet = new Set();
  let doneCnt = 0, revCnt = 0, sumScore = 0, misfiledRecoveredCnt = 0;

  classList.forEach(cls => {
    const rNames = getRosterNamesForCls(cls);
    const seen = new Set();
    const clsSubs = matchedSubs.filter(sb => normClassKey(sb.studentClass || sb.cKey) === cls && !claimedSubKeys.has(subKeyOf(sb)));
    // Nếu đây là lớp phụ (VD 10A1) phát sinh chỉ do HS lớp khác nộp nhầm, mà toàn bộ bài nộp đã được gom về đúng lớp chính -> bỏ qua lớp rỗng này
    if (isAll && !explicitMulti.includes(cls) && cls !== hintedClsFromTitle && clsSubs.length === 0) {
      return;
    }
    renderedClassSet.add(cls);

    const addStudent = (nm, extra = false) => {
      const k = normStudentName(nm);
      if (!k || seen.has(k)) return;
      seen.add(k);
      let mine = clsSubs.filter(sb => normStudentName(sb.studentName) === k && !claimedSubKeys.has(subKeyOf(sb)));
      let misfiledFrom = '';
      if (!mine.length && !extra) {
        const mis = findMisfiledSubsForRosterStudent(cls, k, matchedSubs, claimedSubKeys);
        if (mis.length) {
          mine = mis;
          misfiledFrom = normClassKey(mis[0].studentClass || mis[0].cKey);
          misfiledRecoveredCnt++;
        }
      }
      mine.forEach(sb => claimedSubKeys.add(subKeyOf(sb)));
      const best = mine.length ? pickBestSub(mine) : null;
      if (best) {
        doneCnt++;
        sumScore += Number(best.score || 0);
        if (best.reviewStatus === 'REVIEWED' || hasAnyComment(best)) revCnt++;
      }
      allRows.push({ cls, name: nm, extra, misfiledFrom, sub: best, attempts: mine.length });
    };
    rNames.forEach(nm => addStudent(nm, false));
    clsSubs
      .filter(sb => !claimedSubKeys.has(subKeyOf(sb)))
      .slice()
      .sort((a, b) => String(a.studentName || '').localeCompare(String(b.studentName || ''), 'vi'))
      .forEach(sb => addStudent(sb.studentName, rNames.length > 0));
  });
  classList = [...renderedClassSet].sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));

  if (!allRows.length) {
    toast('⚠️ Chưa có danh sách học sinh hoặc bài nộp nào để in PDF!');
    return;
  }

  const avg = doneCnt ? (sumScore / doneCnt).toFixed(2) : '—';
  const showClsTag = classList.length > 1;
  const rowsHtml = allRows.map((r, idx) => {
    const sb = r.sub;
    const clsBadge = showClsTag ? ` <small style="color:#475569;">(${esc(r.cls)})</small>` : '';
    if (!sb) {
      return `<tr class="row-missing">
        <td>${idx + 1}</td>
        <td class="left"><b>${esc(r.name)}</b>${clsBadge}</td>
        <td>—</td><td><span class="tag-miss">Chưa nộp</span></td>
        <td>—</td><td>—</td><td>—</td><td class="col-integrity">—</td><td class="left" style="color:#94A3B8;">(Chưa có bài nộp)</td>
      </tr>`;
    }
    const p13 = (Number(sb.p1||0) + Number(sb.p2||0) + Number(sb.p3||0)).toFixed(2);
    const hasEs = Array.isArray(sb.essayData) && sb.essayData.length > 0;
    const isRev = sb.reviewStatus === 'REVIEWED';
    const isLate = meta.due ? isSubmissionLate(sb, meta.due) : false;
    const stHtml = isRev
      ? '<span class="tag-ok">✅ Đã nhận xét</span>'
      : (hasEs ? '<span class="tag-wait">⏳ Chờ chấm TL</span>' : '<span class="tag-ok">Đã nộp (TN)</span>');
    const lateNote = isLate ? '<div style="font-size:8.8px; color:#B45309; font-weight:700; margin-top:2px;">Nộp muộn</div>' : '';

    const cmtParts = [];
    if ((sb.teacherComment || '').trim()) {
      cmtParts.push(`<b>Chung:</b> ${esc(sb.teacherComment.trim())}`);
    }
    (sb.essayReviews || []).forEach((rv, qi) => {
      if (!rv) return;
      const annCnt = Number(rv.annotatedCount ?? (rv.annotatedPhotos?.length || 0));
      const annTag = annCnt > 0 ? ` <span class="ann-note">[🖍️ ${annCnt} ảnh chấm đỏ]</span>` : '';
      const hasC = (rv.teacherComment || '').trim();
      if (hasC || isRev) {
        cmtParts.push(`<b>TL${qi + 1} (${Number(rv.teacherScore||0).toFixed(2)}/${Number(rv.maxPts||1).toFixed(2)}đ):</b> ${hasC ? esc(rv.teacherComment.trim()) : '<i>Đã chấm điểm theo Rubric.</i>'}${annTag}`);
      }
    });
    const cmtHtml = cmtParts.length
      ? cmtParts.join('<br>')
      : '<span style="color:#94A3B8;">(Chưa có nhận xét GV)</span>';

    return `<tr>
      <td>${idx + 1}</td>
      <td class="left"><b>${esc(r.name)}</b>${clsBadge}${r.extra ? ' <small style="color:#B45309;">(Ngoài sổ)</small>' : ''}${r.misfiledFrom ? ` <small style="color:#B45309; font-weight:700;">(Nộp nhầm ${esc(r.misfiledFrom)})</small>` : ''}${r.attempts > 1 ? `<div style="font-size:9px; color:#64748B;">${r.attempts} lần nộp</div>` : ''}</td>
      <td>${esc(sb.examCode || '—')}</td>
      <td>${stHtml}${lateNote}</td>
      <td>${p13}</td>
      <td>${hasEs ? `${Number(sb.p4||0).toFixed(2)}${isRev ? '' : '<div style="font-size:8.5px; color:#64748B;">(tạm)</div>'}` : '—'}</td>
      <td><b style="color:#004D40; font-size:12.5px;">${Number(sb.score||0).toFixed(2)}</b></td>
      <td class="col-integrity" style="${gbIntegrityInlineBg(Number(sb.integrityScore ?? 100), true)}">${Number(sb.integrityScore ?? 100)}%</td>
      <td class="left" style="font-size:10.4px; line-height:1.38;">${cmtHtml}</td>
    </tr>`;
  }).join('');

  const now = new Date();
  const dateVi = `ngày ${String(now.getDate()).padStart(2,'0')} tháng ${String(now.getMonth()+1).padStart(2,'0')} năm ${now.getFullYear()}`;
  const teacherSign = _getFeedbackTeacherSign();

  const bodyHtml = `
    <div class="kpi-row">
      <div class="kpi-box"><span>Sĩ số thống kê</span><b>${allRows.length} HS</b></div>
      <div class="kpi-box"><span>Đã nộp bài</span><b style="color:#059669;">${doneCnt} / ${allRows.length}</b></div>
      <div class="kpi-box"><span>Đã có nhận xét GV</span><b style="color:#4338CA;">${revCnt} bài</b></div>
      <div class="kpi-box"><span>Điểm TB bài nộp</span><b style="color:#D97706;">${avg}</b></div>
    </div>
    <table>
      <thead><tr>
        <th style="width:32px;">STT</th>
        <th class="left" style="width:168px;">Họ và tên học sinh</th>
        <th style="width:60px;">Mã đề</th>
        <th style="width:94px;">Trạng thái</th>
        <th style="width:52px;">P1–P3</th>
        <th style="width:60px;">P4 (TL)</th>
        <th style="width:54px;">Tổng</th>
        <th class="col-integrity" style="width:60px;">Trung thực</th>
        <th class="left">Lời nhận xét &amp; phản hồi của Giáo viên</th>
      </tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="sign-row">
      <div style="color:#475569; max-width:560px;">
        <b>Ghi chú:</b> Khi một học sinh nộp nhiều lần, bảng ưu tiên hiển thị bài đã được giáo viên chấm và trả nhận xét chính thức; nếu chưa có sẽ ưu tiên bài có nhận xét hoặc điểm cao nhất. Bật <i>“Ẩn HS chưa nộp”</i> trên thanh công cụ nếu chỉ muốn in danh sách đã nộp.
      </div>
      <div style="text-align:center; width:220px; flex-shrink:0;">
        <div><i>An Khê, ${dateVi}</i></div>
        <div style="font-weight:800; margin-top:3px;">GIÁO VIÊN BỘ MÔN</div>
        <div style="height:44px;"></div>
        <div style="font-weight:800; color:#004D40;">${esc(teacherSign)}</div>
      </div>
    </div>`;

  const codeInfo = meta.mode === 'ASSIGN' ? `Mã đề giao: ${meta.id} • Khổ A4 Ngang` : 'Thống kê theo tên đề • Khổ A4 Ngang';
  const docHtml = _buildFeedbackPdfShell({
    title: 'BẢNG ĐIỂM & NHẬN XÉT PHẢN HỒI ĐỀ GIAO',
    subtitle: `Đề: <b>${esc(meta.title)}</b> &bull; Lớp: <b>${esc(classList.join(', '))}</b> &bull; Hạn nộp: ${esc(meta.due || 'Không giới hạn')}`,
    metaRight: codeInfo,
    isLand: true,
    bodyHtml,
    toolbarLabel: `📄 BẢN IN PDF ĐỀ GIAO KÈM NHẬN XÉT GV – ${meta.title}`,
    showMissingToggle: true,
    showIntegrityToggle: true,
    defaultShowIntegrity: getPdfShowIntegrityPref()
  });
  _openFeedbackPdfWindow(
    docHtml,
    `🖨️ Đã mở bản in PDF kèm nhận xét GV – Lớp ${classList.join(', ')} (${allRows.length} HS • ${doneCnt} đã nộp • ${revCnt} có nhận xét)${misfiledRecoveredCnt ? ` • Đã tự gộp ${misfiledRecoveredCnt} HS nộp nhầm lớp` : ''}${autoDetectedFallback ? ' [Tự nhận diện lớp nộp]' : ''}!`,
    `PDF_NhanXet_DeGiao_${slugKey(classList.join('_') || 'Lop')}_${todayStr()}.html`
  );
}

/* 2) IN PDF PHIẾU PHẢN HỒI CÁ NHÂN (PHÍA HỌC SINH – TỪ studentReviewModal) */

function printTeacherEssaySinglePDF() {
  if (!_teActiveSub) return;
  const sb = _teActiveSub;
  const allQRef = getCmsAllItemsWithStatus('questions');
  const hasEssays = Array.isArray(sb.essayData) && sb.essayData.length > 0;
  const p13 = Number(sb.p1||0) + Number(sb.p2||0) + Number(sb.p3||0);
  let p4 = 0, maxEs = 0;

  const essaysHtml = (sb.essayData || []).map((ed, i) => {
    const qRef = allQRef.find(x => x.id === ed.qId) || {};
    const mx = Number(ed.maxPts || qRef.points || 1);
    maxEs += mx;
    const scEl = document.getElementById('teSc_' + i);
    const cmtEl = document.getElementById('teCmt_' + i);
    const sc = scEl
      ? Math.max(0, Math.min(mx, parseFloat(scEl.value) || 0))
      : Number(sb.essayReviews?.[i]?.teacherScore || 0);
    const cmt = cmtEl ? cmtEl.value.trim() : (sb.essayReviews?.[i]?.teacherComment || '');
    p4 += sc;
    const photos = (ed.photos || []).map((orig, pi) => {
      const prevEl = document.getElementById(`teImg_${i}_${pi}`);
      const annUrl = _teAnnotatedMap[`${i}_${pi}`];
      const src = prevEl?.dataset?.rotatedUrl || annUrl || orig;
      return { page: pi + 1, src, isAnn: !!annUrl };
    });
    return `<div class="es-card">
      <div class="es-head">
        <span>Bài Tự luận ${i + 1}${ed.qId ? ` (${esc(ed.qId)})` : ''}</span>
        <span>${ed.aiGrade ? `AI tạm: ${Number(ed.aiGrade.totalScore||0).toFixed(2)}đ • ` : ''}GV chấm: ${sc.toFixed(2)} / ${mx.toFixed(2)}đ</span>
      </div>
      <div style="font-size:11px; color:#334155; margin-bottom:5px; white-space:pre-line;"><b>Đề bài:</b> ${esc(ed.text || qRef.text || '')}</div>
      ${ed.draft ? `<div style="font-size:10.9px; background:#F8FAFC; border:1px solid #E2E8F0; padding:5px 8px; border-radius:6px; margin-bottom:5px; white-space:pre-line;"><b>Nháp HS:</b> ${esc(ed.draft)}</div>` : ''}
      <div style="font-size:11.6px;"><b>💬 Nhận xét của cô:</b> ${esc(cmt || 'Đã rà soát theo biểu điểm Rubric.')}</div>
      ${photos.length ? `<div class="photo-grid">${photos.map(p => `<div class="photo-item" style="border-color:${p.isAnn ? '#F87171' : '#CBD5E1'}; background:${p.isAnn ? '#FEF2F2' : '#F8FAFC'};"><img src="${p.src}" alt="Trang ${p.page}"><div class="ann-note" style="color:${p.isAnn ? '#991B1B' : '#475569'};">${p.isAnn ? '🖍️ Đã chấm đỏ' : '📷 Ảnh bài làm'} – Trang ${p.page}</div></div>`).join('')}</div>` : ''}
    </div>`;
  }).join('');

  let total;
  if (hasEssays) {
    const maxRaw = Number(sb.maxRaw || (7 + maxEs));
    total = maxRaw > 0 ? Math.min(10, +(((p13 + p4) / maxRaw) * 10).toFixed(2)) : 0;
  } else {
    p4 = Number(sb.p4 || 0);
    total = Number(sb.score || 0);
  }
  const overallCmt = (document.getElementById('teOverallCmt')?.value ?? sb.teacherComment ?? '').trim();
  const now = new Date();
  const dateVi = `ngày ${String(now.getDate()).padStart(2,'0')} tháng ${String(now.getMonth()+1).padStart(2,'0')} năm ${now.getFullYear()}`;
  const teacherSign = _getFeedbackTeacherSign();

  const bodyHtml = `
    <div style="display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap; font-size:12px; margin-bottom:6px;">
      <span>Họ và tên: <b>${esc(sb.studentName)}</b> &bull; Lớp: <b>${esc(sb.studentClass)}</b> &bull; Mã đề: <b>${esc(sb.examCode || '—')}</b></span>
      <span>Nộp lúc: <b>${sb.submittedAt ? new Date(sb.submittedAt).toLocaleString('vi-VN') : '—'}</b></span>
    </div>
    <div class="kpi-row has-integrity-kpi">
      <div class="kpi-box"><span>Tổng điểm chính thức</span><b style="color:#059669;">${total.toFixed(2)} / 10</b></div>
      <div class="kpi-box"><span>Trắc nghiệm (P1–P3)</span><b>${p13.toFixed(2)}</b></div>
      <div class="kpi-box"><span>Tự luận (P4 – GV)</span><b style="color:#D97706;">${p4.toFixed(2)}</b></div>
      <div class="kpi-box col-integrity"><span>Trung thực</span><b>${sb.integrityScore ?? 100}%</b></div>
    </div>
    ${overallCmt ? `<div class="cmt-box"><b>🌟 Lời nhận xét chung của Giáo viên:</b>\n${esc(overallCmt)}</div>` : ''}
    ${essaysHtml || '<div class="es-card" style="color:#475569;">Đề này không có bài tự luận. Điểm số giữ nguyên từ kết quả Trắc nghiệm (P1–P3).</div>'}
    <div class="sign-row">
      <div style="color:#64748B;">Đã rà soát bởi: <b>${esc(teacherAuth?.email || 'GV bộ môn')}</b></div>
      <div style="text-align:center; width:215px; flex-shrink:0;">
        <div><i>An Khê, ${dateVi}</i></div>
        <div style="font-weight:800; margin-top:2px;">GIÁO VIÊN CHẤM BÀI</div>
        <div style="height:40px;"></div>
        <div style="font-weight:800; color:#004D40;">${esc(teacherSign)}</div>
      </div>
    </div>`;

  const docHtml = _buildFeedbackPdfShell({
    title: 'PHIẾU CHẤM & NHẬN XÉT PHẢN HỒI BÀI LÀM',
    subtitle: `Đề giao: <b>${esc(sb.examTitle || '')}</b>`,
    metaRight: `Lớp ${sb.studentClass} • Khổ A4 Dọc`,
    isLand: false,
    bodyHtml,
    toolbarLabel: `📄 PHIẾU CHẤM PDF – ${sb.studentName} (${sb.studentClass})`,
    showIntegrityToggle: true,
    defaultShowIntegrity: getPdfShowIntegrityPref()
  });
  _openFeedbackPdfWindow(
    docHtml,
    `🖨️ Đã mở bản in PDF bài làm & nhận xét của ${sb.studentName}!`,
    `Phieu_Cham_${slugKey(sb.studentName || 'HS')}_${todayStr()}.html`
  );
}


/* ==================== PWA & DEEP-LINK STARTUP ROUTER (?tab=teacher&sub=essays) ==================== */

async function toggleAssignmentEssayResubmit(assignId, enabled) {
  const a = teacherCache.assignments?.[assignId];
  if (!a) return;
  const flag = !!enabled;
  const nowIso = new Date().toISOString();
  try {
    await fbRequest(`assignments/${encodeURIComponent(assignId)}`, 'PATCH', {
      allowEssayResubmit: flag,
      allowEssayResubmitAt: flag ? nowIso : ''
    }, true);
    a.allowEssayResubmit = flag;
    a.allowEssayResubmitAt = flag ? nowIso : '';
    ASSIGN_RESUBMIT_MAP[assignId] = flag;
    ASSIGN_RESUBMIT_AT_MAP[assignId] = a.allowEssayResubmitAt;
    renderTeacherAssignments();
    renderMatrixPublishedList();
    renderTeacherEssays();
    toast(flag
      ? `🔓 Đã BẬT cho phép HS nộp lại Tự luận (giữ nguyên đề cũ & P1–P3) cho "${a.title}"!`
      : `🔒 Đã TẮT quyền nộp lại Tự luận cho "${a.title}".`);
  } catch (e) {
    toast('❌ Lỗi cập nhật quyền nộp lại đề giao: ' + e.message);
    renderTeacherAssignments();
    renderMatrixPublishedList();
  }
}

function buildZeroPiiEssayMetaLight(sb) {
  const allQRef = getCmsAllItemsWithStatus('questions');
  return (sb.essayData || []).map(ed => {
    const qRef = allQRef.find(x => x.id === ed.qId) || {};
    return {
      qId: String(ed.qId || ''),
      lessonId: String(ed.lessonId || qRef.lessonId || ''),
      maxPts: Number(ed.maxPts || qRef.points || 1.0),
      text: String(ed.text || qRef.text || ''),
      imgKey: String(qRef.imgKey || ed.imgKey || ''),
      draft: String(ed.draft || ''),
      photoCount: Number(ed.photoCount ?? (ed.photos?.length || 0)),
      photoSplit: true
    };
  });
}

async function copyStudentEssayResubmitLink(cKey, subId) {
  const sb = (teacherCache.submissions || []).find(x => x.cKey === cKey && x.subId === subId);
  if (!sb) return;
  if (!sb.allowEssayResubmit || !sb.reviewCode) {
    await toggleSubmissionEssayResubmit(cKey, subId, true, false);
  }
  if (!sb.reviewCode) { toast('⚠️ Chưa có mã đối soát cho bài nộp này!'); return; }
  const baseUrl = window.location.href.split('?')[0];
  const link = `${baseUrl}?resub=${encodeURIComponent(sb.reviewCode)}`;
  navigator.clipboard?.writeText(link)
    .then(() => toast(`🔗 Đã copy Link nộp lại Tự luận (đúng đề cũ, dùng được xuyên thiết bị) cho "${sb.studentName}"!`))
    .catch(() => prompt(`Copy link nộp lại Tự luận cho ${sb.studentName}:`, link));
}

async function toggleSubmissionEssayResubmit(cKey, subId, enabled, fromModal = false) {
  const sb = (teacherCache.submissions || []).find(x => x.cKey === cKey && x.subId === subId);
  if (!sb) return;
  const flag = !!enabled;
  const nowIso = new Date().toISOString();
  try {
    if (!sb.reviewCode) {
      sb.reviewCode = 'RV_' + Date.now().toString(36).toUpperCase() + '_' + Math.random().toString(36).slice(2, 6).toUpperCase();
    }
    const subPatch = {
      reviewCode: sb.reviewCode,
      allowEssayResubmit: flag,
      allowEssayResubmitAt: flag ? nowIso : ''
    };
    if (flag && sb.reviewStatus === 'REVIEWED') {
      subPatch.reviewStatus = 'PENDING_TEACHER';
      sb.reviewStatus = 'PENDING_TEACHER';
    }
    await fbRequest(`submissions/${encodeURIComponent(cKey)}/${encodeURIComponent(subId)}`, 'PATCH', subPatch, true);
    sb.allowEssayResubmit = flag;
    sb.allowEssayResubmitAt = flag ? nowIso : '';

    // Đồng bộ cờ & danh sách câu Tự luận ẩn danh 100% Zero-PII sang essay_reviews/{reviewCode}
    const essayMetaLight = buildZeroPiiEssayMetaLight(sb);
    let existingRev = await fbRequest(`essay_reviews/${encodeURIComponent(sb.reviewCode)}`, 'GET', null, true).catch(() => null);
    const revPayload = {
      ...(existingRev && typeof existingRev === 'object' ? existingRev : {}),
      subId: sb.subId,
      targetCKey: sb.cKey,
      assignId: sb.assignId || '',
      examTitle: sb.examTitle || '',
      examCode: sb.examCode || '',
      maxRaw: Number(sb.maxRaw || 10),
      status: flag ? 'RESUBMIT_OPEN' : (sb.reviewStatus || existingRev?.status || 'PENDING_TEACHER'),
      p1: Number(sb.p1 || 0), p2: Number(sb.p2 || 0), p3: Number(sb.p3 || 0), p4: Number(sb.p4 || 0),
      totalScore: Number(sb.score || 0),
      essayResubmitCount: Number(sb.essayResubmitCount || 0),
      essayMetaLight,
      allowEssayResubmit: flag,
      allowEssayResubmitAt: flag ? nowIso : ''
    };
    await fbRequest(`essay_reviews/${encodeURIComponent(sb.reviewCode)}`, 'PUT', revPayload, true);

    if (fromModal) {
      const lbl = document.getElementById('teModalResubLbl');
      if (lbl) {
        lbl.classList.toggle('is-on', flag);
        const chk = document.getElementById('teModalResubChk');
        lbl.innerHTML = '';
        if (chk) { chk.checked = flag; lbl.appendChild(chk); }
        lbl.appendChild(document.createTextNode(flag ? ' 🔓 Đang cho em này nộp lại TL' : ' 📷 Cho em này nộp lại TL'));
      }
      const copyBtn = document.getElementById('btnTeCopyResubLink');
      if (copyBtn) copyBtn.style.display = flag ? 'inline-flex' : 'none';
    }
    renderTeacherEssays();
    toast(flag
      ? `🔓 Đã mở nộp lại TL cho "${sb.studentName}"! Bấm "🔗 Link nộp lại" để gửi Zalo nếu em dùng điện thoại khác.`
      : `🔒 Đã khóa lại quyền nộp lại Tự luận của "${sb.studentName}".`);
  } catch (e) {
    toast('❌ Lỗi cập nhật quyền nộp lại của HS: ' + e.message);
    renderTeacherEssays();
  }
}

/* --- STUDENT SIDE: Cross-Device ?resub=<reviewCode> Auto-Loader (V7.9.2 FIX 3) --- */

let _trRenameCtx = null;

function openTeacherRenameModal(opts) {
  if (!opts || !opts.oldName) return;
  const oldName = String(opts.oldName).trim();
  const oldCls = normClassKey(opts.oldCls || opts.cKey || '10A1') || '10A1';
  const oldNorm = normStudentName(oldName);
  const matchingStus = (teacherCache.students || []).filter(s => normClassKey(s.cls || s.cKey) === oldCls && normStudentName(s.name) === oldNorm);
  const matchingSubs = (teacherCache.submissions || []).filter(sb => normClassKey(sb.studentClass || sb.cKey) === oldCls && normStudentName(sb.studentName) === oldNorm);

  _trRenameCtx = {
    oldName,
    oldCls,
    cKey: opts.cKey || slugKey(oldCls).toUpperCase(),
    sKey: opts.sKey || slugKey(oldName),
    subId: opts.subId || '',
    reopenEssay: !!opts.reopenEssay
  };

  const infoBox = document.getElementById('trOldInfoBox');
  if (infoBox) {
    infoBox.innerHTML = `
      <div><b>Hồ sơ hiện tại:</b> <span style="color:var(--danger); font-weight:900;">${esc(oldName)}</span> &bull; Lớp: <span class="tag t-mcq">${esc(oldCls)}</span></div>
      <div style="font-size:12px; color:var(--muted); margin-top:3px;">
        Tìm thấy trên Firebase: <b>${matchingStus.length}</b> hồ sơ luyện tập &amp; <b>${matchingSubs.length}</b> bài nộp thi thử${opts.subId ? ` (đang mở bài <code>${esc(opts.subId)}</code>)` : ''}.
      </div>
    `;
  }

  const clsSel = document.getElementById('trNewClass');
  const clsCust = document.getElementById('trNewClassCustom');
  const knownClasses = new Set([...APP_CONFIG.classes, ...Object.keys(teacherCache.rosters || {}), oldCls]);
  const sortedCls = [...knownClasses].map(c => normClassKey(c)).filter(Boolean).sort((a, b) => a.localeCompare(b, 'vi', { numeric: true }));
  if (clsSel) {
    clsSel.innerHTML = sortedCls.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('') + `<option value="CUSTOM">Lớp khác...</option>`;
    clsSel.value = sortedCls.includes(oldCls) ? oldCls : 'CUSTOM';
  }
  if (clsCust) {
    clsCust.style.display = (clsSel?.value === 'CUSTOM') ? 'block' : 'none';
    clsCust.value = oldCls;
  }

  const nmInp = document.getElementById('trNewName');
  if (nmInp) nmInp.value = formatVietnameseName(oldName) || oldName;

  const scopeWrap = document.getElementById('trScopeWrap');
  const scopeSel = document.getElementById('trRenameScope');
  if (scopeWrap && scopeSel) {
    scopeWrap.style.display = opts.subId ? 'block' : 'none';
    scopeSel.value = 'ALL';
  }

  populateTeacherRenameRosterPick();
  document.getElementById('teacherRenameModal').classList.add('open');
  if (nmInp) setTimeout(() => { nmInp.focus(); nmInp.select(); }, 80);
}

function getTeacherRenameTargetClass() {
  const sel = document.getElementById('trNewClass')?.value || '';
  if (sel === 'CUSTOM') return normClassKey(document.getElementById('trNewClassCustom')?.value || '');
  return normClassKey(sel);
}

function onTeacherRenameClassChange() {
  const sel = document.getElementById('trNewClass')?.value || '';
  const cust = document.getElementById('trNewClassCustom');
  if (cust) cust.style.display = (sel === 'CUSTOM') ? 'block' : 'none';
  populateTeacherRenameRosterPick();
}

function populateTeacherRenameRosterPick() {
  const pickSel = document.getElementById('trRosterQuickPick');
  if (!pickSel) return;
  const cls = getTeacherRenameTargetClass();
  const names = getRosterNamesCI(cls);
  if (!names.length) {
    pickSel.innerHTML = `<option value="">(Lớp ${esc(cls || '?')} chưa nạp Sổ danh sách — gõ tay bên dưới)</option>`;
    return;
  }
  const bestSug = _trRenameCtx ? findBestRosterSuggestion(_trRenameCtx.oldName, names) : '';
  pickSel.innerHTML = `<option value="">-- Chọn từ Sổ lớp ${esc(cls)} (${names.length} HS) --</option>` +
    names.map(nm => `<option value="${esc(nm)}">${esc(nm)}${nm === bestSug ? ' ⭐ (Gợi ý gần nhất)' : ''}</option>`).join('');
  if (bestSug) {
    pickSel.value = bestSug;
  }
}

function onTeacherRenameRosterPick() {
  const v = document.getElementById('trRosterQuickPick')?.value || '';
  if (v) {
    const nmInp = document.getElementById('trNewName');
    if (nmInp) nmInp.value = v;
  }
}

function mergeStudentProfilesSafe(existingTarget, incoming, newName, newCls) {
  if (!existingTarget) {
    const out = { ...incoming, name: newName, cls: newCls, updatedAt: new Date().toISOString() };
    delete out.cKey; delete out.sKey;
    return out;
  }
  const mergedMastery = { ...(existingTarget.lessonMastery || {}) };
  Object.entries(incoming.lessonMastery || {}).forEach(([k, v]) => {
    mergedMastery[k] = Math.max(Number(mergedMastery[k] || 0), Number(v || 0));
  });
  const out = {
    ...existingTarget,
    name: newName,
    cls: newCls,
    xp: Math.max(Number(existingTarget.xp || 0), Number(incoming.xp || 0)),
    streak: Math.max(Number(existingTarget.streak || 1), Number(incoming.streak || 1)),
    bestExam: Math.max(Number(existingTarget.bestExam || 0), Number(incoming.bestExam || 0)),
    solvedCount: Math.max(Number(existingTarget.solvedCount || 0), Number(incoming.solvedCount || 0)),
    lessonMastery: mergedMastery,
    verifyCode: existingTarget.verifyCode || incoming.verifyCode || '',
    updatedAt: new Date().toISOString()
  };
  delete out.cKey; delete out.sKey;
  return out;
}

async function commitTeacherRenameStudent() {
  if (!_trRenameCtx) return;
  const newName = String(document.getElementById('trNewName')?.value || '').trim().replace(/\s+/g, ' ');
  const newCls = getTeacherRenameTargetClass();
  const scope = (_trRenameCtx.subId && document.getElementById('trRenameScope')?.value === 'SINGLE_SUB') ? 'SINGLE_SUB' : 'ALL';

  if (!newName || newName.length < 2) {
    toast('⚠️ Vui lòng nhập Họ và tên mới hợp lệ!');
    return;
  }
  if (!newCls) {
    toast('⚠️ Vui lòng chọn hoặc nhập Lớp mới hợp lệ!');
    return;
  }
  if (newName === _trRenameCtx.oldName && newCls === _trRenameCtx.oldCls) {
    toast('ℹ️ Tên và Lớp mới giống hệt dữ liệu cũ!');
    return;
  }

  const btn = document.getElementById('btnTrCommit');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang cập nhật Firebase...'; }

  const oldCls = _trRenameCtx.oldCls;
  const oldNorm = normStudentName(_trRenameCtx.oldName);
  const newCKey = slugKey(newCls).toUpperCase();
  const newSKey = slugKey(newName);

  try {
    let movedSubsCnt = 0;

    if (scope === 'ALL') {
      const oldProfiles = (teacherCache.students || []).filter(s =>
        normClassKey(s.cls || s.cKey) === oldCls && normStudentName(s.name) === oldNorm
      );
      if (oldProfiles.length) {
        let targetExisting = await fbRequest(`students/${encodeURIComponent(newCKey)}/${encodeURIComponent(newSKey)}`, 'GET', null, true).catch(() => null);
        for (const p of oldProfiles) {
          targetExisting = mergeStudentProfilesSafe(targetExisting, p, newName, newCls);
        }
        await fbRequest(`students/${encodeURIComponent(newCKey)}/${encodeURIComponent(newSKey)}`, 'PUT', targetExisting, true);
        for (const p of oldProfiles) {
          if (p.cKey !== newCKey || p.sKey !== newSKey) {
            await fbRequest(`students/${encodeURIComponent(p.cKey)}/${encodeURIComponent(p.sKey)}`, 'DELETE', null, true).catch(() => {});
          }
        }
      }

      const subsToUpdate = (teacherCache.submissions || []).filter(sb =>
        normClassKey(sb.studentClass || sb.cKey) === oldCls && normStudentName(sb.studentName) === oldNorm
      );
      for (const sb of subsToUpdate) {
        const oldCk = sb.cKey || slugKey(oldCls).toUpperCase();
        const sid = sb.subId || sb.id;
        if (!sid) continue;
        if (oldCk === newCKey) {
          await fbRequest(`submissions/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}/studentName`, 'PUT', newName, true);
        } else {
          const cleanSub = { ...sb, studentName: newName, studentClass: newCls };
          delete cleanSub.cKey; delete cleanSub.subId; delete cleanSub._photosLoaded; delete cleanSub._annotatedMapCache;
          await fbRequest(`submissions/${encodeURIComponent(newCKey)}/${encodeURIComponent(sid)}`, 'PUT', cleanSub, true);
          const oldPhotos = await fbRequest(`essay_photos/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'GET', null, true).catch(() => null);
          if (oldPhotos) {
            await fbRequest(`essay_photos/${encodeURIComponent(newCKey)}/${encodeURIComponent(sid)}`, 'PUT', oldPhotos, true);
            await fbRequest(`essay_photos/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'DELETE', null, true).catch(() => {});
          }
          await fbRequest(`submissions/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'DELETE', null, true);
        }
        movedSubsCnt++;
      }
    } else {
      const sb = (teacherCache.submissions || []).find(x => x.cKey === _trRenameCtx.cKey && x.subId === _trRenameCtx.subId);
      if (sb) {
        const oldCk = sb.cKey;
        const sid = sb.subId;
        if (oldCk === newCKey) {
          await fbRequest(`submissions/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}/studentName`, 'PUT', newName, true);
        } else {
          const cleanSub = { ...sb, studentName: newName, studentClass: newCls };
          delete cleanSub.cKey; delete cleanSub.subId; delete cleanSub._photosLoaded; delete cleanSub._annotatedMapCache;
          await fbRequest(`submissions/${encodeURIComponent(newCKey)}/${encodeURIComponent(sid)}`, 'PUT', cleanSub, true);
          const oldPhotos = await fbRequest(`essay_photos/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'GET', null, true).catch(() => null);
          if (oldPhotos) {
            await fbRequest(`essay_photos/${encodeURIComponent(newCKey)}/${encodeURIComponent(sid)}`, 'PUT', oldPhotos, true);
            await fbRequest(`essay_photos/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'DELETE', null, true).catch(() => {});
          }
          await fbRequest(`submissions/${encodeURIComponent(oldCk)}/${encodeURIComponent(sid)}`, 'DELETE', null, true);
        }
        movedSubsCnt = 1;
      }
    }

    const reopenInfo = _trRenameCtx.reopenEssay && _trRenameCtx.subId ? { cKey: newCKey, subId: _trRenameCtx.subId } : null;
    closeModal('teacherRenameModal');
    toast(`✅ Đã sửa "${_trRenameCtx.oldName}" (${oldCls}) → "${newName}" (${newCls}) trên Firebase (${movedSubsCnt} bài nộp)!`);
    await loadTeacherData();
    if (reopenInfo) {
      openTeacherEssayModal(reopenInfo.cKey, reopenInfo.subId);
    }
  } catch (e) {
    toast('❌ Lỗi sửa tên học sinh trên Firebase: ' + e.message);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = '💾 Lưu & Cập nhật Firebase'; }
  }
}


/* ==================== V7.9.1: UNIFIED PDF INTEGRITY PRINT TOGGLE ==================== */

/* ==================== TEACHER PORTAL PROMAX v8.1 UPGRADES ====================
 * 1) Nút 1 chạm "☁️ Đồng bộ bài cũ v7 → v8": Đổ toàn bộ students/ & submissions/ sang student_state/ + exam_snapshots/ (Zero-PII)
 * 2) Sổ lớp: Bật/tắt "Chọn tên từ danh sách lớp" + Chế độ hiển thị (Đầy đủ / Rút gọn Zero-PII)
 * 3) CMS: Thêm kho "🧪 Phòng Lab" + Mở rộng Chuyên đề (Học kì HK1/HK2/CDLC, Tuần, STEM, Từ khóa Ma trận)
 * 4) Ma trận: Cờ chống lộ đáp án theo hạn nộp (IMMEDIATE / AFTER_DUE) + Đọc Ma trận ngoại tuyến động
 * 5) Sửa tên HS: Tự ghi profile_redirects lên Firebase để máy cũ HS tự đồng bộ tên chuẩn
 */

/* --- 0. ONE-CLICK LEGACY v7.9.2 -> v8 CROSS-DEVICE MIGRATION ENGINE --- */
function injectV8LegacySyncButton() {
  if (document.getElementById('btnMigrateV7ToV8State')) return;
  const bwBadge = document.getElementById('tBandwidthBadge');
  const host = bwBadge?.parentElement;
  if (!host) return;
  const btn = document.createElement('button');
  btn.id = 'btnMigrateV7ToV8State';
  btn.type = 'button';
  btn.className = 'btn btn-indigo btn-sm';
  btn.style.cssText = 'padding:4px 10px; font-size:11.6px;';
  btn.title = 'Đổ toàn bộ điểm, bài thi & tiến trình đã nộp từ bản v7.9.2 sang nhánh đa thiết bị v8 (Zero-PII) để học sinh mở trên máy nào cũng thấy đủ bài đã làm!';
  btn.textContent = '☁️ Đồng bộ bài cũ v7 → v8';
  btn.onclick = migrateLegacyHistoryToV8State;
  host.insertBefore(btn, bwBadge);
}

const _v81_origInitTeacherTab = initTeacherTab;
initTeacherTab = function() {
  _v81_origInitTeacherTab();
  injectV8LegacySyncButton();
};

const _v81_origLoadTeacherData = loadTeacherData;
loadTeacherData = async function(forceScope = null) {
  injectV8LegacySyncButton();
  return _v81_origLoadTeacherData(forceScope);
};

function _v81ResolveAssignIdForLegacySub(sb) {
  if (sb.assignId) return sb.assignId;
  if (sb.matrixId) return sb.matrixId;
  const assigns = Object.values(teacherCache.assignments || {});
  for (const a of assigns) {
    if (a && a.id && matchSubmissionToTarget(sb, 'ASSIGN:' + a.id)) return a.id;
  }
  return '';
}

function _v81BuildLegacySnapshot(sb, resolvedAssignId, clsNorm) {
  let qsets = null;
  const assignObj = resolvedAssignId ? teacherCache.assignments?.[resolvedAssignId] : null;
  if (assignObj?.mode === 'MATRIX_BLUEPRINT' && assignObj.matrixConfig && assignObj.matrixConfig.uniqueMode !== 'REROLL' && typeof generateUniqueStudentMatrixExam === 'function') {
    try {
      qsets = generateUniqueStudentMatrixExam(assignObj.matrixConfig, assignObj.id, sb.studentName || '', clsNorm, '').qsets;
    } catch {}
  }
  if (!qsets && Array.isArray(sb.examQIds) && sb.examQIds.length) {
    const mcq = [], tf = [], sa = [];
    sb.examQIds.forEach(qid => {
      const q = QUESTION_MAP.get(qid);
      if (!q) return;
      if (q.type === 'mcq') mcq.push(cloneObj(q));
      else if (q.type === 'tf') tf.push(cloneObj(q));
      else if (q.type === 'sa') sa.push(cloneObj(q));
    });
    const essay = (sb.essayData || []).map(ed => {
      const q = QUESTION_MAP.get(ed.qId);
      return q ? cloneObj(q) : { id: ed.qId, type: 'essay', points: Number(ed.maxPts || 1), text: ed.text || '', rubric: [] };
    });
    if (mcq.length || tf.length || sa.length || essay.length) qsets = { mcq, tf, sa, essay };
  }
  if (!qsets) {
    const offM = String(sb.examTitle || '').match(/(?:MÃ\s*10([1-5])|SỐ\s*0?([1-5]))/i);
    if (offM) {
      const srcName = `Đề CK1 #0${offM[1] || offM[2]}`;
      const sub = QUESTIONS.filter(q => q.source === srcName);
      if (sub.length) {
        qsets = {
          mcq: sub.filter(q => q.type === 'mcq').map(cloneObj),
          tf: sub.filter(q => q.type === 'tf').map(cloneObj),
          sa: sub.filter(q => q.type === 'sa').map(cloneObj),
          essay: sub.filter(q => q.type === 'essay').map(cloneObj)
        };
      }
    }
  }
  if (!qsets) return null;

  const compactQ = (arr) => (arr || []).map(q => ({
    id: q.id,
    optOrder: Array.isArray(q.optOrder) ? q.optOrder : null,
    stmtOrder: Array.isArray(q.stmtOrder) ? q.stmtOrder : null,
    points: q.type === 'essay' ? Number(q.points || 1) : undefined
  }));
  const choicesMap = sb.itemChoices || {};
  const mcqAns = qsets.mcq.map(q => {
    const origCh = choicesMap[q.id];
    if (typeof origCh !== 'number' || origCh < 0) return -1;
    return Array.isArray(q.optOrder) ? q.optOrder.indexOf(origCh) : origCh;
  });
  const essayDrafts = qsets.essay.map((q, i) => String(sb.essayData?.[i]?.draft || ''));
  const essaySteps = qsets.essay.map((q, i) => Array.isArray(sb.essayData?.[i]?.rubricChecked) ? sb.essayData[i].rubricChecked : (q.rubric || []).map(() => false));

  // ZERO-PII: Tuyệt đối không chứa studentName!
  return {
    subId: sb.subId || sb.id,
    reviewCode: sb.reviewCode || '',
    title: sb.examTitle || '',
    assignId: resolvedAssignId || '',
    examCode: sb.examCode || '',
    matrixId: sb.matrixId || resolvedAssignId || '',
    tfMode: assignObj?.matrixConfig?.tfMode || 'cv7991',
    answerPolicy: assignObj?.answerPolicy || 'IMMEDIATE',
    due: assignObj?.due || '',
    maxRaw: Number(sb.maxRaw || 10),
    isLegacyMigrated: true,
    qOrder: { mcq: compactQ(qsets.mcq), tf: compactQ(qsets.tf), sa: compactQ(qsets.sa), essay: compactQ(qsets.essay) },
    ans: { mcq: mcqAns, tf: qsets.tf.map(() => [null, null, null, null]), sa: qsets.sa.map(() => ''), essayDrafts, essaySteps },
    scores: { total: Number(sb.score || 0), p1: Number(sb.p1 || 0), p2: Number(sb.p2 || 0), p3: Number(sb.p3 || 0), p4: Number(sb.p4 || 0) },
    nlPct: sb.nlPct || { NL1: 0, NL2: 0, NL3: 0 },
    errCounts: sb.errCounts || {},
    wrongIds: sb.wrongIds || [],
    submittedAt: sb.submittedAt || new Date().toISOString()
  };
}

let _v8Migrating = false;
async function migrateLegacyHistoryToV8State() {
  if (_v8Migrating) return;
  const scope = teacherCache.loadedScope || 'ALL';
  const stus = teacherCache.students || [];
  const subs = teacherCache.submissions || [];
  if (!stus.length && !subs.length) {
    toast('⚠️ Chưa có dữ liệu học sinh/bài nộp! Cô bấm "🔄 Tải dữ liệu mới nhất" trước nhé.');
    return;
  }

  // Nhóm toàn bộ hồ sơ + bài nộp theo (Lớp chuẩn, Tên chuẩn)
  const grouped = new Map();
  const resolveOfficialName = (clsNorm, rawName) => {
    const rNames = getRosterNamesCI(clsNorm);
    const k = normStudentName(rawName);
    const hit = rNames.find(n => normStudentName(n) === k);
    return hit || formatVietnameseName(rawName);
  };
  const ensureBucket = (clsRaw, nameRaw) => {
    const clsNorm = normClassKey(clsRaw);
    const nameNorm = normStudentName(nameRaw);
    if (!clsNorm || !nameNorm || nameNorm.split(' ').length < 2) return null;
    const key = `${clsNorm}__${nameNorm}`;
    if (!grouped.has(key)) {
      const dispName = resolveOfficialName(clsNorm, nameRaw);
      grouped.set(key, {
        clsNorm,
        cKey: slugKey(clsNorm).toUpperCase(),
        dispName,
        stuHash: rosterNameHash(clsNorm, dispName),
        profiles: [],
        subs: []
      });
    }
    return grouped.get(key);
  };

  stus.forEach(s => { const b = ensureBucket(s.cls || s.cKey, s.name); if (b) b.profiles.push(s); });
  subs.forEach(sb => { const b = ensureBucket(sb.studentClass || sb.cKey, sb.studentName); if (b) b.subs.push(sb); });

  const buckets = [...grouped.values()];
  if (!buckets.length) { toast('⚠️ Không tìm thấy học sinh hợp lệ để đồng bộ.'); return; }

  const scopeNote = scope === 'ALL' ? 'TOÀN KHỐI (Tất cả các lớp)' : `chỉ Lớp ${scope} (muốn đồng bộ cả khối thì chọn "Tất cả các lớp" ở thanh trên trước)`;
  const ok = await uiConfirm(
    `Đồng bộ lịch sử bài thi & tiến trình cũ từ bản v7.9.2 sang nhánh đa thiết bị v8?\n\n` +
    `• Phạm vi hiện tại: ${scopeNote}\n` +
    `• Tổng số học sinh sẽ đồng bộ: ${buckets.length} HS (${subs.length} bài nộp)\n` +
    `• An toàn tuyệt đối: Tự gộp (KHÔNG ghi đè mất tiến trình mới) và ẩn danh 100% Zero-PII!\n` +
    `• Sau khi chạy xong, học sinh mở trên bất kỳ thiết bị nào sẽ thấy ngay toàn bộ bài đã làm!`,
    { title: '☁️ Đồng bộ lịch sử v7.9.2 → Đa thiết bị v8', okText: `🚀 Đồng bộ ngay ${buckets.length} HS` }
  );
  if (!ok) return;

  _v8Migrating = true;
  const btn = document.getElementById('btnMigrateV7ToV8State');
  if (btn) { btn.disabled = true; btn.textContent = `⏳ 0/${buckets.length} HS...`; }

  let doneStu = 0, syncedSubs = 0, createdSnaps = 0, failedStu = 0;

  const processOneBucket = async (b) => {
    try {
      const statePath = `student_state/${encodeURIComponent(b.cKey)}/${encodeURIComponent(b.stuHash)}`;
      const existing = await fbRequest(statePath, 'GET', null, true).catch(() => null);
      const ex = (existing && typeof existing === 'object') ? existing : {};

      const maxXp = Math.max(Number(ex.xp || 0), ...b.profiles.map(p => Number(p.xp || 0)), 0);
      const maxSpeed = Math.max(Number(ex.speedBest || 0), ...b.profiles.map(p => Number(p.speedBest || 0)), 0);

      const dateSet = new Set(Array.isArray(ex.activeDates) ? ex.activeDates : []);
      const solvedSet = new Set(Array.isArray(ex.solvedIds) ? ex.solvedIds : []);
      const mistakeSet = new Set(Array.isArray(ex.mistakes) ? ex.mistakes : []);
      const histMap = new Map();
      (ex.examIndex || []).forEach(item => { if (item && item.id) histMap.set(item.id, item); });

      b.profiles.forEach(p => {
        if (p.updatedAt && /^\d{4}-\d{2}-\d{2}/.test(p.updatedAt)) dateSet.add(p.updatedAt.slice(0, 10));
      });

      for (const sb of b.subs) {
        const sid = sb.subId || sb.id;
        if (!sid) continue;
        const resolvedAssignId = _v81ResolveAssignIdForLegacySub(sb);
        if (sb.submittedAt && /^\d{4}-\d{2}-\d{2}/.test(sb.submittedAt)) dateSet.add(sb.submittedAt.slice(0, 10));

        const wrongSet = new Set(sb.wrongIds || []);
        (sb.examQIds || []).forEach(qid => {
          if (wrongSet.has(qid)) mistakeSet.add(qid);
          else { solvedSet.add(qid); mistakeSet.delete(qid); }
        });
        wrongSet.forEach(qid => { if (!solvedSet.has(qid)) mistakeSet.add(qid); });

        // Tạo bản chụp xem lại exam_snapshots (nếu chưa có)
        let hasSnap = !!histMap.get(sid)?.hasSnapshot;
        if (!hasSnap) {
          const snapObj = _v81BuildLegacySnapshot(sb, resolvedAssignId, b.clsNorm);
          if (snapObj) {
            const snapPath = `exam_snapshots/${encodeURIComponent(b.cKey)}/${encodeURIComponent(sid)}`;
            const curSnap = await fbRequest(snapPath, 'GET', null, true).catch(() => null);
            if (!curSnap) {
              await fbRequest(snapPath, 'PUT', snapObj, true).catch(() => {});
              createdSnaps++;
            }
            hasSnap = true;
          }
        }

        const lightEssayMeta = (sb.essayData || []).map(ed => ({
          qId: String(ed.qId || ''),
          lessonId: String(ed.lessonId || ''),
          maxPts: Number(ed.maxPts || 1),
          text: String(ed.text || ''),
          draft: String(ed.draft || ''),
          photoCount: Number(ed.photoCount ?? (ed.photos?.length || 0)),
          photoSplit: true
        }));
        const lightEssayReviews = (sb.essayReviews || []).map(rv => ({
          qId: String(rv.qId || ''),
          maxPts: Number(rv.maxPts || 1),
          aiScore: rv.aiScore ?? null,
          teacherScore: Number(rv.teacherScore || 0),
          teacherComment: String(rv.teacherComment || ''),
          annotatedCount: Number(rv.annotatedCount ?? (rv.annotatedPhotos?.length || 0))
        }));

        const prevH = histMap.get(sid) || {};
        histMap.set(sid, {
          ...prevH,
          id: sid,
          reviewCode: sb.reviewCode || prevH.reviewCode || '',
          title: sb.examTitle || prevH.title || '',
          assignId: resolvedAssignId || prevH.assignId || '',
          examCode: sb.examCode || prevH.examCode || '',
          matrixId: sb.matrixId || resolvedAssignId || prevH.matrixId || '',
          studentClass: b.clsNorm,
          score: Number(sb.score || 0),
          p1: Number(sb.p1 || 0), p2: Number(sb.p2 || 0), p3: Number(sb.p3 || 0), p4: Number(sb.p4 || 0),
          maxRaw: Number(sb.maxRaw || 10),
          reviewStatus: sb.reviewStatus || prevH.reviewStatus || 'SELF_CHECKED',
          teacherComment: sb.teacherComment || prevH.teacherComment || '',
          allowEssayResubmit: !!sb.allowEssayResubmit,
          allowEssayResubmitAt: sb.allowEssayResubmitAt || '',
          essayResubmitCount: Number(sb.essayResubmitCount || 0),
          essayResubmittedAt: sb.essayResubmittedAt || '',
          reviewedAt: sb.reviewedAt || prevH.reviewedAt || '',
          hasSnapshot: hasSnap,
          totalPhotos: lightEssayMeta.reduce((s, e) => s + e.photoCount, 0),
          nlPct: sb.nlPct || prevH.nlPct || null,
          errCounts: sb.errCounts || prevH.errCounts || null,
          wrongIds: (sb.wrongIds || []).slice(0, 60),
          examQIds: (sb.examQIds || []).slice(0, 60),
          essayDataMeta: lightEssayMeta,
          essayReviews: lightEssayReviews,
          date: sb.submittedAt ? new Date(sb.submittedAt).toLocaleString('vi-VN') : (prevH.date || ''),
          iso: sb.submittedAt || prevH.iso || new Date().toISOString(),
          cloudSynced: true
        });
        syncedSubs++;
      }

      const mergedExamIndex = [...histMap.values()].sort((a, b2) => new Date(a.iso || 0) - new Date(b2.iso || 0)).slice(-60);
      const payload = {
        v: 8,
        xp: Math.max(0, Math.min(200000, Math.round(maxXp))),
        speedBest: maxSpeed,
        audioCount: Number(ex.audioCount || 0),
        activeDates: [...dateSet].sort().slice(-180),
        daily: ex.daily || { date: todayStr(), count: 0, labHits: 0 },
        solvedIds: [...solvedSet],
        mistakes: [...mistakeSet],
        mistakeTs: ex.mistakeTs || {},
        masteredFlash: Array.isArray(ex.masteredFlash) ? ex.masteredFlash : [],
        flashSRS: ex.flashSRS || {},
        labExplored: Array.isArray(ex.labExplored) ? ex.labExplored : [],
        guideReadIds: Array.isArray(ex.guideReadIds) ? ex.guideReadIds : [],
        examIndex: mergedExamIndex,
        migratedFromV7At: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await fbRequest(statePath, 'PUT', payload, true);
      doneStu++;
    } catch (err) {
      failedStu++;
      console.error('migrateLegacyHistoryToV8State error:', b.dispName, err);
    } finally {
      if (btn) btn.textContent = `⏳ ${doneStu + failedStu}/${buckets.length} HS...`;
    }
  };

  // Chạy song song 5 luồng để đồng bộ siêu nhanh (~8-15 giây cho cả khối)
  const queue = buckets.slice();
  const workers = Array.from({ length: Math.min(5, queue.length) }, async () => {
    while (queue.length) {
      const next = queue.shift();
      if (next) await processOneBucket(next);
    }
  });
  await Promise.all(workers);

  _v8Migrating = false;
  if (btn) { btn.disabled = false; btn.textContent = '☁️ Đồng bộ bài cũ v7 → v8'; }
  toast(`✅ Đồng bộ thành công ${doneStu}/${buckets.length} HS (${syncedSubs} bài thi • ${createdSnaps} bản xem lại)${failedStu ? ` • ${failedStu} lỗi` : ''}!`);
}

/* --- 1. ROSTER NAME PICKER + PRIVACY MODE --- */
const _v7_buildZeroPiiVerifyPayload = buildZeroPiiVerifyPayload;
buildZeroPiiVerifyPayload = function(cls, names, pinOpts = null) {
  const base = _v7_buildZeroPiiVerifyPayload(cls, names, pinOpts);
  const allowNamePicker = pinOpts && typeof pinOpts.allowNamePicker === 'boolean' ? pinOpts.allowNamePicker : true;
  const pickerPrivacy = (pinOpts && pinOpts.pickerPrivacy === 'MASKED') ? 'MASKED' : 'FULL';
  const picker = allowNamePicker
    ? (names || []).map((nm, idx) => ({
        stt: idx + 1,
        label: pickerPrivacy === 'MASKED' ? maskStudentName(nm) : nm,
        name: pickerPrivacy === 'MASKED' ? '' : nm,
        masked: pickerPrivacy === 'MASKED'
      }))
    : [];
  return { ...base, allowNamePicker, pickerPrivacy, picker };
};

const _v7_saveClassRoster = saveClassRoster;
saveClassRoster = async function(overrideNames = null, overridePinOpts = null) {
  const cls = getActiveRosterClass();
  if (!cls || cls === 'ALL_CLASSES') { toast('⚠️ Chọn một lớp cụ thể trước khi lưu!'); return; }
  const names = overrideNames || parseRosterNames(document.getElementById('tRosterInput').value);
  if (!names.length) { toast('⚠️ Danh sách học sinh đang trống!'); return; }

  const prevObj = teacherCache.rosters?.[cls] || {};
  const prevPins = (overridePinOpts && overridePinOpts.pins) ? overridePinOpts.pins : (prevObj.pins || {});
  const pinRequired = (overridePinOpts && typeof overridePinOpts.pinRequired === 'boolean') ? overridePinOpts.pinRequired : !!prevObj.pinRequired;
  const allowNamePicker = (overridePinOpts && typeof overridePinOpts.allowNamePicker === 'boolean')
    ? overridePinOpts.allowNamePicker
    : (typeof prevObj.allowNamePicker === 'boolean' ? prevObj.allowNamePicker : true);
  const pickerPrivacy = (overridePinOpts && overridePinOpts.pickerPrivacy)
    ? overridePinOpts.pickerPrivacy
    : (prevObj.pickerPrivacy || 'FULL');

  const hadAnyPins = Object.keys(prevPins).length > 0 || pinRequired;
  const nextPins = {};
  names.forEach(nm => {
    const k = normStudentName(nm);
    if (!k) return;
    if (prevPins[k] && /^\d{4}$/.test(String(prevPins[k]))) nextPins[k] = String(prevPins[k]);
    else if (hadAnyPins) nextPins[k] = generateSafe4DigitPin();
  });

  const payload = {
    cls, names,
    pins: Object.keys(nextPins).length ? nextPins : null,
    pinRequired: pinRequired && Object.keys(nextPins).length > 0,
    allowNamePicker, pickerPrivacy,
    updatedAt: new Date().toISOString()
  };
  const verifyPayload = buildZeroPiiVerifyPayload(cls, names, {
    pins: nextPins, pinRequired: payload.pinRequired, allowNamePicker, pickerPrivacy
  });
  if (!teacherCache.rosters) teacherCache.rosters = {};
  teacherCache.rosters[cls] = payload;
  rosterVerifyCache[cls] = verifyPayload;
  rosterVerifyFetchedAt[cls] = Date.now();
  saveLocalRosters(teacherCache.rosters);

  let rosterOk = false, verifyOk = false;
  try { await fbRequest(`rosters/${encodeURIComponent(cls)}`, 'PUT', payload, true); rosterOk = true; } catch {}
  try { await fbRequest(`roster_verify/${encodeURIComponent(cls)}`, 'PUT', verifyPayload, true); verifyOk = true; } catch {}
  if (rosterOk && verifyOk) {
    teacherCache.rosters[cls]._synced = 'cloud';
    toast(`✅ Đã lưu ${names.length} HS lớp ${cls} • Chọn tên: ${allowNamePicker ? (pickerPrivacy === 'MASKED' ? 'BẬT (Rút gọn)' : 'BẬT (Đầy đủ)') : 'TẮT'}!`);
  } else {
    toast(`💾 Đã lưu lớp ${cls} (kiểm tra Rules Firebase nếu chưa lên Cloud).`);
  }
  populateRosterClassSelect();
  const sel = document.getElementById('tRosterClassSelect'); if (sel) sel.value = cls;
  const cust = document.getElementById('tRosterClassCustom'); if (cust) cust.style.display = 'none';
  const det = document.getElementById('tRosterEditorDetails'); if (det) det.open = false;
  renderTeacherRoster();
};

async function toggleClassNamePicker() {
  const cls = getActiveRosterClass();
  const obj = teacherCache.rosters?.[cls];
  if (!cls || cls === 'ALL_CLASSES' || !obj?.names?.length) { toast('⚠️ Hãy lưu sổ lớp trước!'); return; }
  await saveClassRoster(obj.names, {
    pins: obj.pins || {}, pinRequired: !!obj.pinRequired,
    allowNamePicker: !(obj.allowNamePicker !== false), pickerPrivacy: obj.pickerPrivacy || 'FULL'
  });
}
async function setClassPickerPrivacy(mode) {
  const cls = getActiveRosterClass();
  const obj = teacherCache.rosters?.[cls];
  if (!cls || cls === 'ALL_CLASSES' || !obj?.names?.length) return;
  await saveClassRoster(obj.names, {
    pins: obj.pins || {}, pinRequired: !!obj.pinRequired,
    allowNamePicker: obj.allowNamePicker !== false,
    pickerPrivacy: mode === 'MASKED' ? 'MASKED' : 'FULL'
  });
}

const _v7_renderTeacherRoster = renderTeacherRoster;
renderTeacherRoster = function() {
  _v7_renderTeacherRoster();
  const bar = document.getElementById('tRosterPickerBar');
  if (!bar) return;
  const cls = getActiveRosterClass();
  const obj = teacherCache.rosters?.[cls];
  if (!cls || cls === 'ALL_CLASSES' || !obj?.names?.length) { bar.style.display = 'none'; return; }
  const allow = obj.allowNamePicker !== false;
  const priv = obj.pickerPrivacy || 'FULL';
  bar.style.display = 'flex';
  bar.innerHTML = `
    <div style="flex:1; min-width:220px;">
      <strong style="color:var(--primary); font-size:13px;">📋 Chọn tên nhanh ở Trang chủ Học sinh (Lớp ${esc(cls)})</strong>
      <div style="font-size:11.6px; color:var(--muted);">Chấm dứt gõ sai dấu tiếng Việt / biệt danh. Kết hợp tốt nhất với Mã PIN 4 số bên dưới!</div>
    </div>
    <div class="btn-row">
      <button type="button" class="btn ${allow ? 'btn-emerald' : 'btn-ghost'} btn-sm" onclick="toggleClassNamePicker()">
        ${allow ? '✅ Đang BẬT chọn tên' : '🔒 Đang TẮT (HS tự gõ)'}
      </button>
      ${allow ? `<select style="width:auto; padding:5px 8px; font-size:12px;" onchange="setClassPickerPrivacy(this.value)">
        <option value="FULL" ${priv === 'FULL' ? 'selected' : ''}>Hiển thị đầy đủ (05. Nguyễn Văn An)</option>
        <option value="MASKED" ${priv === 'MASKED' ? 'selected' : ''}>Rút gọn bảo mật (05. Nguyễn V. An)</option>
      </select>` : ''}
    </div>`;
};

/* --- 2. CMS OPEN LAB STUDIO + ENHANCED LESSONS --- */
switchCmsRepo = function(repo) {
  cmsRepo = repo; cmsPage = 1;
  ['questions','flashcards','guides','lessons','labs'].forEach(k => {
    document.getElementById('cms-tab-' + k)?.classList.toggle('active', k === repo);
  });
  renderCmsPanel();
};

const _v7_getCmsAllItemsWithStatus = getCmsAllItemsWithStatus;
getCmsAllItemsWithStatus = function(repo) {
  if (repo !== 'labs') return _v7_getCmsAllItemsWithStatus(repo);
  const items = [];
  const ovObj = CMS_DATA.labs || {};
  const defIds = new Set(DEFAULT_LABS.map(x => x.id));
  DEFAULT_LABS.forEach((d, idx) => {
    const ov = ovObj[d.id];
    if (ov && ov.deleted) items.push({ ...cloneObj(d), ...cloneObj(ov), _status: 'trash', _isDefault: true });
    else if (ov) items.push({ ...cloneObj(d), ...cloneObj(ov), _status: 'edited', _isDefault: true });
    else items.push({ ...cloneObj(d), _order: d._order ?? idx, _status: 'orig', _isDefault: true });
  });
  Object.entries(ovObj).forEach(([id, ov]) => {
    if (!ov || defIds.has(id)) return;
    items.push({ ...cloneObj(ov), id, _status: ov.deleted ? 'trash' : 'custom', _isDefault: false });
  });
  return items.sort((a, b) => (a._order ?? 99) - (b._order ?? 99));
};

const _v7_renderCmsPanel = renderCmsPanel;
renderCmsPanel = function() {
  _v7_renderCmsPanel();
  const bar = document.getElementById('cmsFilterBar');
  if (bar && cmsRepo === 'labs') bar.style.display = 'none';
};

const _v7_renderCmsList = renderCmsList;
renderCmsList = function() {
  if (cmsRepo !== 'labs' && cmsRepo !== 'lessons') { _v7_renderCmsList(); return; }
  const thead = document.getElementById('cmsTableHead');
  const tbody = document.getElementById('cmsTableBody');
  const pager = document.getElementById('cmsPager');
  const info  = document.getElementById('cmsListInfo');
  const stBadge = s => s === 'orig' ? '<span class="tag cms-orig">Bản gốc</span>'
                     : s === 'edited' ? '<span class="tag cms-edit">✏️ Đã sửa</span>'
                     : s === 'custom' ? '<span class="tag cms-new">✨ Mới thêm</span>'
                     : '<span class="tag cms-trash">🗑️ Thùng rác</span>';

  if (cmsRepo === 'lessons') {
    const list = getCmsAllItemsWithStatus('lessons').sort((a, b) => (a._order ?? 99) - (b._order ?? 99));
    info.textContent = `Tổng ${list.length} Chuyên đề (Học kì I, Học kì II & Chuyên đề lựa chọn)`;
    thead.innerHTML = `<tr><th>STT</th><th>Mã / HK</th><th>Tên Chuyên đề &amp; Tuần</th><th>Chương</th><th>Câu hỏi</th><th>Hiển thị</th><th>Thao tác</th></tr>`;
    tbody.innerHTML = list.map((l, i) => `<tr>
      <td>${l._order ?? i + 1}</td>
      <td><code><b>${esc(l.id)}</b></code><div style="margin-top:2px;"><span class="tag ${l.semester === 'HK2' ? 't-essay' : (l.semester === 'CDLC' ? 't-comp' : 't-mcq')}">${esc(l.semester || 'HK1')}</span></div></td>
      <td><b>${esc(l.name)}</b>${l.weeks ? `<div style="font-size:11px; color:var(--muted);">${esc(l.weeks)}${l.stemProject ? ' • 🛠️ ' + esc(l.stemProject.slice(0, 52)) : ''}</div>` : ''}</td>
      <td style="font-size:12px;">${esc(l.chapter || '')}</td>
      <td><b>${(QUESTIONS_BY_LESSON.get(l.id) || []).length}</b></td>
      <td>${l.visible === false ? '<span class="tag t-VD">Đang ẩn</span>' : '<span class="tag t-essay">Đang hiện</span>'} ${stBadge(l._status)}</td>
      <td style="white-space:nowrap;">
        <button class="btn btn-outline btn-sm" onclick="openCmsEditModal('lessons','${escJsAttr(l.id)}')">✏️ Sửa</button>
        ${l._status === 'edited' ? `<button class="btn btn-amber btn-sm" onclick="cmsRevertItem('lessons','${escJsAttr(l.id)}')">↩️</button>` : ''}
        ${!l._isDefault ? (l._status === 'trash'
          ? `<button class="btn btn-emerald btn-sm" onclick="cmsRestoreItem('lessons','${escJsAttr(l.id)}')">♻️</button>`
          : `<button class="btn btn-danger btn-sm" onclick="cmsSoftDelete('lessons','${escJsAttr(l.id)}')">🗑️</button>`) : ''}
      </td>
    </tr>`).join('');
    pager.innerHTML = ''; return;
  }

  const list = getCmsAllItemsWithStatus('labs');
  info.textContent = `Tổng ${list.length} Phòng thí nghiệm ảo (${list.filter(x => x.enabled !== false && x._status !== 'trash').length} đang bật cho học sinh)`;
  thead.innerHTML = `<tr><th>Thứ tự</th><th>Mã / HK</th><th>Tên Phòng Lab &amp; Chuyên đề</th><th>Chế độ nạp</th><th>Bật cho HS</th><th>Trạng thái</th><th>Thao tác</th></tr>`;
  const modeMap = { builtin: '⚡ Tích hợp sẵn', file_url: '🔗 File URL / PhET', inline_html: '💻 Mã HTML trên Cloud' };
  tbody.innerHTML = list.map((lb, i) => `<tr>
    <td>${lb._order ?? i + 1}</td>
    <td><code><b>${esc(lb.id)}</b></code><div style="margin-top:2px;"><span class="tag ${lb.semester === 'HK2' ? 't-essay' : 't-mcq'}">${esc(lb.semester || 'HK1')}</span></div></td>
    <td><b>${lb.icon || '🔬'} ${esc(lb.title || '')}</b><div style="font-size:11.2px; color:var(--muted);">Gắn bài: <b>${esc(lb.lessonId || '—')}</b>${lb.stemTag ? ` • ${esc(lb.stemTag)}` : ''}${lb.mode === 'file_url' && lb.url ? ` • <code>${esc(lb.url.slice(0, 42))}</code>` : ''}</div></td>
    <td><span class="tag t-comp">${modeMap[lb.mode] || esc(lb.mode)}</span></td>
    <td><label class="resub-toggle-pill ${lb.enabled !== false ? 'is-on' : ''}" style="padding:2px 8px; font-size:11px;"><input type="checkbox" ${lb.enabled !== false ? 'checked' : ''} onchange="toggleCmsLabEnabled('${escJsAttr(lb.id)}', this.checked)"> ${lb.enabled !== false ? 'Đang BẬT' : 'Đang ẨN'}</label></td>
    <td>${stBadge(lb._status)}</td>
    <td style="white-space:nowrap;">
      <button class="btn btn-outline btn-sm" onclick="openCmsEditModal('labs','${escJsAttr(lb.id)}')">✏️ Sửa / Nạp code</button>
      ${lb._status === 'edited' ? `<button class="btn btn-amber btn-sm" onclick="cmsRevertItem('labs','${escJsAttr(lb.id)}')">↩️</button>` : ''}
      ${!lb._isDefault ? (lb._status === 'trash'
        ? `<button class="btn btn-emerald btn-sm" onclick="cmsRestoreItem('labs','${escJsAttr(lb.id)}')">♻️</button>`
        : `<button class="btn btn-danger btn-sm" onclick="cmsSoftDelete('labs','${escJsAttr(lb.id)}')">🗑️</button>`) : ''}
    </td>
  </tr>`).join('');
  pager.innerHTML = '';
};

async function toggleCmsLabEnabled(id, enabled) {
  const cur = getCmsAllItemsWithStatus('labs').find(x => x.id === id);
  if (!cur) return;
  const payload = { ...cur, enabled: !!enabled, updatedAt: new Date().toISOString() };
  delete payload._status; delete payload._isDefault;
  if (!CMS_DATA.labs) CMS_DATA.labs = {};
  CMS_DATA.labs[id] = payload;
  const ok = await persistCmsNode(`labs/${encodeURIComponent(id)}`, payload, 'PUT');
  if (ok) toast(enabled ? `✅ Đã BẬT Lab "${cur.title}" cho học sinh!` : `🔒 Đã tạm ẨN Lab "${cur.title}".`);
}

const _v7_openCmsCreateModal = openCmsCreateModal;
openCmsCreateModal = function() {
  if (cmsRepo === 'labs') {
    const newId = 'LAB_' + String(LABS.length + 1).padStart(2, '0') + '_' + Date.now().toString(36).slice(-3).toUpperCase();
    openCmsEditModal('labs', newId, true); return;
  }
  _v7_openCmsCreateModal();
};

function onCmsLabModeChange() {
  const mode = document.getElementById('ceLabMode')?.value || 'file_url';
  const urlW = document.getElementById('ceLabUrlWrap'), htmlW = document.getElementById('ceLabHtmlWrap');
  if (urlW) urlW.style.display = mode === 'file_url' ? 'block' : 'none';
  if (htmlW) htmlW.style.display = mode === 'inline_html' ? 'block' : 'none';
}
function loadCmsLabHtmlFile(ev) {
  const f = ev.target.files?.[0]; if (!f) return;
  if (f.size > 450000) toast('⚠️ Tệp HTML > 450 KB — nên thả vào assets/labs/ trên GitHub và dùng chế độ File URL!');
  const r = new FileReader();
  r.onload = e => {
    const txt = String(e.target.result || '');
    const ta = document.getElementById('ceLabHtmlCode'); if (ta) ta.value = txt;
    toast(`📂 Đã nạp "${f.name}" (${(txt.length / 1024).toFixed(1)} KB) — bấm Lưu để xuất bản!`);
  };
  r.readAsText(f, 'UTF-8'); ev.target.value = '';
}

const _v7_openCmsEditModal = openCmsEditModal;
openCmsEditModal = async function(repo, id, isNew = false) {
  if (repo !== 'labs' && repo !== 'lessons') return _v7_openCmsEditModal(repo, id, isNew);
  _cmsEditing = { repo, id, isNew };
  const item = isNew ? { id } : (getCmsAllItemsWithStatus(repo).find(x => x.id === id) || { id });
  document.getElementById('cmsEditTitle').textContent = (isNew ? '➕ Thêm mới ' : '✏️ Chỉnh sửa ') + `[${id}]`;
  const body = document.getElementById('cmsEditBody');

  if (repo === 'lessons') {
    body.innerHTML = `
      <div class="g4" style="margin-bottom:10px;">
        <div><label class="lbl">Mã Chuyên đề</label><input type="text" id="ceId" value="${esc(item.id)}" ${isNew ? '' : 'readonly'}></div>
        <div><label class="lbl">Học kì / Nhóm</label><select id="ceLSem"><option value="HK1" ${(item.semester || 'HK1') === 'HK1' ? 'selected' : ''}>📘 Học kì I</option><option value="HK2" ${item.semester === 'HK2' ? 'selected' : ''}>📗 Học kì II</option><option value="CDLC" ${item.semester === 'CDLC' ? 'selected' : ''}>🌟 Chuyên đề</option></select></div>
        <div><label class="lbl">Thứ tự</label><input type="number" id="ceLOrder" value="${item._order ?? (LESSONS.length + 1)}"></div>
        <div><label class="lbl">Tuần PPCT</label><input type="text" id="ceLWeeks" value="${esc(item.weeks || '')}"></div>
      </div>
      <div class="g2" style="margin-bottom:8px;">
        <div><label class="lbl">Tên Chương</label><input type="text" id="ceLChap" value="${esc(item.chapter || 'Chương mới')}"></div>
        <div style="display:flex; align-items:flex-end; padding-bottom:6px;"><label style="display:inline-flex; align-items:center; gap:6px; font-weight:700; cursor:pointer;"><input type="checkbox" id="ceLVisible" style="width:auto;" ${item.visible !== false ? 'checked' : ''}> Hiển thị cho học sinh</label></div>
      </div>
      <div style="margin-bottom:8px;"><label class="lbl">Tên Chuyên đề đầy đủ</label><input type="text" id="ceLName" value="${esc(item.name || '')}"></div>
      <div style="margin-bottom:8px;"><label class="lbl">Dự án STEM / Thiết bị</label><input type="text" id="ceLStem" value="${esc(item.stemProject || '')}"></div>
      <div><label class="lbl">Từ khóa nhận diện Ma trận (cách nhau dấu phẩy)</label><input type="text" id="ceLKeywords" value="${esc((item.keywords || []).join(', '))}"></div>`;
    document.getElementById('cmsEditModal').classList.add('open'); return;
  }

  const mode = item.mode || (isNew ? 'file_url' : 'builtin');
  body.innerHTML = `
    <div class="g4" style="margin-bottom:10px;">
      <div><label class="lbl">Mã Phòng Lab</label><input type="text" id="ceId" value="${esc(item.id)}" ${isNew ? '' : 'readonly'}></div>
      <div><label class="lbl">Học kì</label><select id="ceLabSem"><option value="HK1" ${(item.semester || 'HK1') === 'HK1' ? 'selected' : ''}>📘 HK1</option><option value="HK2" ${item.semester === 'HK2' ? 'selected' : ''}>📗 HK2</option><option value="CDLC" ${item.semester === 'CDLC' ? 'selected' : ''}>🌟 CĐ</option></select></div>
      <div><label class="lbl">Chuyên đề</label><select id="ceLabLesson">${LESSONS.map(l => `<option value="${esc(l.id)}" ${(item.lessonId || 'L9') === l.id ? 'selected' : ''}>${esc(l.id)} – ${esc(l.name.slice(0, 26))}</option>`).join('')}</select></div>
      <div><label class="lbl">Thứ tự / Cao (px)</label><div style="display:flex; gap:4px;"><input type="number" id="ceLabOrder" value="${item._order ?? (LABS.length + 1)}" style="width:65px;"><input type="number" id="ceLabHeight" value="${item.heightPx ?? 560}" min="420" max="920" step="20"></div></div>
    </div>
    <div class="g3" style="margin-bottom:8px;">
      <div><label class="lbl">Icon</label><input type="text" id="ceLabIcon" value="${esc(item.icon || '🔬')}"></div>
      <div style="grid-column:span 2;"><label class="lbl">Tên Phòng Lab</label><input type="text" id="ceLabTitle" value="${esc(item.title || '')}"></div>
    </div>
    <div class="g2" style="margin-bottom:10px;">
      <div><label class="lbl">Chế độ nạp</label><select id="ceLabMode" onchange="onCmsLabModeChange()">
        <option value="file_url" ${mode === 'file_url' ? 'selected' : ''}>🔗 File URL (./assets/labs/*.html / PhET / Stellarium)</option>
        <option value="inline_html" ${mode === 'inline_html' ? 'selected' : ''}>💻 Tải / Dán mã HTML lên Firebase</option>
        ${item.mode === 'builtin' ? `<option value="builtin" selected>⚡ Tích hợp sẵn (Slot ${item.builtinSlot || 1})</option>` : ''}
      </select></div>
      <div style="display:flex; align-items:flex-end; padding-bottom:6px;"><label style="display:inline-flex; align-items:center; gap:6px; font-weight:800; color:var(--primary); cursor:pointer;"><input type="checkbox" id="ceLabEnabled" style="width:auto;" ${item.enabled !== false ? 'checked' : ''}> ✅ Bật hiển thị cho HS</label></div>
    </div>
    <div id="ceLabUrlWrap" style="display:${mode === 'file_url' ? 'block' : 'none'}; margin-bottom:10px; padding:10px 12px; border-radius:10px; background:var(--primary-soft); border:1px solid var(--primary);">
      <label class="lbl">🔗 Đường dẫn tệp Lab hoặc Link mô phỏng</label>
      <input type="text" id="ceLabUrl" value="${esc(item.url || './assets/labs/lab-template-sdk.html')}">
    </div>
    <div id="ceLabHtmlWrap" style="display:${mode === 'inline_html' ? 'block' : 'none'}; margin-bottom:10px; padding:10px 12px; border-radius:10px; background:var(--indigo-soft); border:1px solid var(--indigo);">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
        <label class="lbl" style="margin:0;">💻 Mã nguồn HTML5 đơn tệp</label>
        <label class="btn btn-indigo btn-sm" style="margin:0; cursor:pointer;">📂 Tải .HTML từ máy <input type="file" accept=".html,.htm" style="display:none;" onchange="loadCmsLabHtmlFile(event)"></label>
      </div>
      <textarea id="ceLabHtmlCode" rows="7" style="font-family:monospace; font-size:11.5px;"></textarea>
    </div>
    <div class="g2" style="margin-bottom:8px;">
      <div><label class="lbl">Nhãn STEM</label><input type="text" id="ceLabStem" value="${esc(item.stemTag || '')}"></div>
      <div><label class="lbl">Kết nối thực nghiệm</label><input type="text" id="ceLabPasco" value="${esc(item.pascoNote || '')}"></div>
    </div>
    <div><label class="lbl">📋 Phiếu nhiệm vụ 3 bước (mỗi dòng 1 bước)</label><textarea id="ceLabSteps" rows="3">${esc((item.inquirySteps || []).join('\n'))}</textarea></div>`;
  document.getElementById('cmsEditModal').classList.add('open');

  if (mode === 'inline_html' && !isNew) {
    try {
      const code = await fbRequest(`cms_lab_code/${encodeURIComponent(id)}`, 'GET', null, true);
      const ta = document.getElementById('ceLabHtmlCode');
      if (typeof code === 'string' && ta) ta.value = code;
    } catch {}
  }
};

const _v7_saveCmsEditModal = saveCmsEditModal;
saveCmsEditModal = async function() {
  if (!_cmsEditing) return;
  const { repo, isNew } = _cmsEditing;
  if (repo !== 'labs' && repo !== 'lessons') return _v7_saveCmsEditModal();
  const id = (document.getElementById('ceId')?.value || '').trim().replace(/[^a-zA-Z0-9_\-]/g, '_');
  if (!id) { toast('⚠️ Mã ID không được để trống!'); return; }

  if (repo === 'lessons') {
    const name = (document.getElementById('ceLName')?.value || '').trim();
    if (!name) { toast('⚠️ Nhập tên Chuyên đề!'); return; }
    const payload = {
      id, semester: document.getElementById('ceLSem')?.value || 'HK1',
      _order: parseInt(document.getElementById('ceLOrder')?.value, 10) || 99,
      weeks: (document.getElementById('ceLWeeks')?.value || '').trim(),
      chapter: (document.getElementById('ceLChap')?.value || '').trim(),
      name, stemProject: (document.getElementById('ceLStem')?.value || '').trim(),
      keywords: (document.getElementById('ceLKeywords')?.value || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
      visible: !!document.getElementById('ceLVisible')?.checked, updatedAt: new Date().toISOString()
    };
    if (!CMS_DATA.lessons) CMS_DATA.lessons = {};
    CMS_DATA.lessons[id] = payload; closeModal('cmsEditModal');
    if (await persistCmsNode(`lessons/${encodeURIComponent(id)}`, payload, 'PUT')) toast(`✅ Đã lưu Chuyên đề "${id}"!`);
    return;
  }

  const title = (document.getElementById('ceLabTitle')?.value || '').trim();
  if (!title) { toast('⚠️ Nhập tên Phòng thí nghiệm!'); return; }
  const mode = document.getElementById('ceLabMode')?.value || 'file_url';
  const prev = getCmsAllItemsWithStatus('labs').find(x => x.id === id) || {};
  const payload = {
    id, _order: parseInt(document.getElementById('ceLabOrder')?.value, 10) || 99,
    semester: document.getElementById('ceLabSem')?.value || 'HK1',
    lessonId: document.getElementById('ceLabLesson')?.value || 'L1',
    icon: (document.getElementById('ceLabIcon')?.value || '🔬').trim(),
    title, mode, builtinSlot: prev.builtinSlot || null,
    url: mode === 'file_url' ? (document.getElementById('ceLabUrl')?.value || '').trim() : '',
    heightPx: Math.max(420, Math.min(920, parseInt(document.getElementById('ceLabHeight')?.value, 10) || 560)),
    enabled: !!document.getElementById('ceLabEnabled')?.checked,
    stemTag: (document.getElementById('ceLabStem')?.value || '').trim(),
    pascoNote: (document.getElementById('ceLabPasco')?.value || '').trim(),
    inquirySteps: (document.getElementById('ceLabSteps')?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean),
    codeVersion: mode === 'inline_html' ? Date.now() : (prev.codeVersion || 0),
    updatedAt: new Date().toISOString()
  };
  if (mode === 'inline_html') {
    const htmlCode = (document.getElementById('ceLabHtmlCode')?.value || '').trim();
    if (!htmlCode || htmlCode.length < 40) { toast('⚠️ Hãy tải tệp .HTML hoặc dán mã nguồn mô phỏng!'); return; }
    try {
      await fbRequest(`cms_lab_code/${encodeURIComponent(id)}`, 'PUT', htmlCode, true);
      if (typeof _inlineLabCodeMem !== 'undefined') { _inlineLabCodeMem[id] = htmlCode; _inlineLabCodeMem[id + '_v'] = payload.codeVersion; }
      VL10_IDB.set('lab_code_' + id, htmlCode);
    } catch (e) { toast('❌ Lỗi ghi cms_lab_code: ' + e.message); return; }
  }
  if (!CMS_DATA.labs) CMS_DATA.labs = {};
  CMS_DATA.labs[id] = payload; closeModal('cmsEditModal');
  if (await persistCmsNode(`labs/${encodeURIComponent(id)}`, payload, 'PUT')) {
    if (typeof renderLabStudioTabs === 'function') renderLabStudioTabs();
    toast(`✅ Đã ${isNew ? 'thêm mới' : 'cập nhật'} Phòng Lab "${title}"!`);
  }
};

/* --- 3. MATRIX ANTI-LEAK ANSWER POLICY + DYNAMIC KEYWORDS PARSER --- */
publishMatrixBlueprintExam = async function() {
  const sum = computeMatrixSummary();
  if (sum.totalQ === 0) { toast('⚠️ Bảng Ma trận đang có 0 câu!'); return; }
  const cfg = getCurrentMatrixConfigFromUI();
  if (!cfg.title) { toast('⚠️ Nhập tên Đề kiểm tra!'); return; }
  const cls = (document.getElementById('mxClass')?.value || 'Khối 10').trim();
  const due = document.getElementById('mxDue')?.value || '';
  const answerPolicy = document.getElementById('mxAnswerPolicy')?.value || 'IMMEDIATE';
  const id = 'AS_MX_' + Date.now().toString(36).toUpperCase();
  const payload = {
    id, title: cfg.title, cls, due, mode: 'MATRIX_BLUEPRINT', showInLobby: cfg.showInLobby,
    allowEssayResubmit: !!document.getElementById('mxAllowEssayResubmit')?.checked,
    answerPolicy, answersUnlocked: answerPolicy === 'IMMEDIATE', matrixConfig: cfg,
    summary: { totalQ: sum.totalQ, totalPts: sum.totalPts, cP1: sum.cP1, cP2: sum.cP2, cP3: sum.cP3, cP4: sum.cP4, pctNB: sum.pctNB, pctTH: sum.pctTH, pctVD: sum.pctVD },
    createdAt: new Date().toISOString()
  };
  try {
    await fbRequest(`assignments/${id}`, 'PUT', payload, true);
    teacherCache.assignments[id] = payload;
    renderMatrixPublishedList(); renderTeacherAssignments(); loadPublicMatrixExams(false);
    copyText(`${window.location.href.split('?')[0]}?assign=${encodeURIComponent(id)}`);
    toast(`☁️ Đã xuất bản Đề Ma trận (${sum.totalQ} câu)!`);
  } catch (e) { toast('❌ Lỗi xuất bản: ' + e.message); }
};

async function toggleMatrixAnswersUnlock(assignId, unlocked) {
  const a = teacherCache.assignments?.[assignId]; if (!a) return;
  try {
    await fbRequest(`assignments/${encodeURIComponent(assignId)}`, 'PATCH', { answersUnlocked: !!unlocked }, true);
    a.answersUnlocked = !!unlocked; renderMatrixPublishedList(); loadPublicMatrixExams(false);
    toast(unlocked ? `🔓 Đã MỞ xem đáp án chi tiết!` : `🔒 Đã KHÓA đáp án đến hạn nộp.`);
  } catch (e) { toast('❌ Lỗi cập nhật: ' + e.message); }
}

const _v7_renderMatrixPublishedList = renderMatrixPublishedList;
renderMatrixPublishedList = function() {
  _v7_renderMatrixPublishedList();
  const box = document.getElementById('mxPublishedList'); if (!box) return;
  Object.values(teacherCache.assignments || {})
    .filter(a => a && a.mode === 'MATRIX_BLUEPRINT' && a.answerPolicy === 'AFTER_DUE')
    .forEach(a => {
      box.querySelectorAll('div[style*="border-radius:10px"]').forEach(card => {
        if (card.innerHTML.includes(a.id) && !card.dataset.v8AnsToggle) {
          card.dataset.v8AnsToggle = '1';
          const row = card.querySelector('.btn-row');
          if (row) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = a.answersUnlocked ? 'btn btn-emerald btn-sm' : 'btn btn-amber btn-sm';
            btn.textContent = a.answersUnlocked ? '🔓 Đang mở ĐA' : '🔒 Khóa ĐA (đến hạn)';
            btn.onclick = () => toggleMatrixAnswersUnlock(a.id, !a.answersUnlocked);
            row.appendChild(btn);
          }
        }
      });
    });
};

parseMatrixOfflineSmart = function() {
  const raw = (document.getElementById('mxRawText')?.value || '').trim();
  const stEl = document.getElementById('mxParseStatus');
  if (!raw) { toast('⚠️ Chưa có văn bản/JSON Ma trận!'); return; }
  try {
    const cleanJson = raw.replace(/^=== TỆP:.*?===\n/, '').trim();
    if (cleanJson.startsWith('{')) { applyParsedMatrixObject(JSON.parse(cleanJson)); return; }
  } catch {}
  const fresh = makeEmptyMatrixRows();
  let matchedRows = 0;
  const dynamicMatchers = LESSONS.map(l => ({
    id: l.id,
    kws: (Array.isArray(l.keywords) && l.keywords.length ? l.keywords : [l.id, l.name]).map(k => normStudentName(k)).filter(Boolean)
  }));
  raw.split(/\r?\n/).forEach(line => {
    const clean = line.trim();
    if (!clean || /^tổng|^cộng|^tỉ lệ|^điểm/i.test(clean)) return;
    const normLine = normStudentName(clean);
    const hit = dynamicMatchers.find(m => m.kws.some(kw => kw.length >= 2 && normLine.includes(kw)));
    if (!hit) return;
    const cells = clean.includes('|') ? clean.split('|').map(x => x.trim()) : clean.split(',').map(x => x.trim());
    const nums = [];
    cells.forEach((c, ci) => { if (!(ci === 0 && /^\d+$/.test(c))) { const m = c.match(/^(\d{1,2})(?:\s*(?:câu|ý|bài))?$/i); if (m) nums.push(parseInt(m[1], 10)); } });
    if (nums.length >= 12) {
      const t = fresh.find(x => x.lessonId === hit.id);
      if (t) {
        t.mcq.NB += nums[0]; t.mcq.TH += nums[1]; t.mcq.VD += nums[2];
        t.tf.NB  += nums[3]; t.tf.TH  += nums[4]; t.tf.VD  += nums[5];
        t.sa.NB  += nums[6]; t.sa.TH  += nums[7]; t.sa.VD  += nums[8];
        t.essay.NB += nums[9]; t.essay.TH += nums[10]; t.essay.VD += nums[11];
        matchedRows++;
      }
    }
  });
  if (matchedRows > 0) {
    MX_STATE.rows = fresh; renderMatrixGrid();
    if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--emerald-soft)'; stEl.style.color = '#065F46'; stEl.textContent = `⚡ Đọc ngoại tuyến khớp ${matchedRows} dòng!`; }
  } else if (stEl) {
    stEl.style.display = 'block'; stEl.style.background = 'var(--amber-soft)'; stEl.style.color = '#92400E'; stEl.textContent = '⚠️ Bảng có ô gộp — hãy bấm "🤖 AI Đọc Ma trận"!';
  }
};

/* --- 4. AUTO PROFILE REDIRECT WHEN TEACHER RENAMES A STUDENT --- */
const _v7_commitTeacherRenameStudent = commitTeacherRenameStudent;
commitTeacherRenameStudent = async function() {
  const ctxSnap = _trRenameCtx ? { ..._trRenameCtx } : null;
  const newName = String(document.getElementById('trNewName')?.value || '').trim().replace(/\s+/g, ' ');
  const newCls = getTeacherRenameTargetClass();
  const scope = (ctxSnap?.subId && document.getElementById('trRenameScope')?.value === 'SINGLE_SUB') ? 'SINGLE_SUB' : 'ALL';
  await _v7_commitTeacherRenameStudent();

  if (ctxSnap && scope === 'ALL' && newName && newCls && (newName !== ctxSnap.oldName || newCls !== ctxSnap.oldCls)) {
    const oldCKey = slugKey(ctxSnap.oldCls).toUpperCase(), oldHash = rosterNameHash(ctxSnap.oldCls, ctxSnap.oldName);
    const newCKey = slugKey(newCls).toUpperCase(), newHash = rosterNameHash(newCls, newName);
    try {
      await fbRequest(`profile_redirects/${encodeURIComponent(oldCKey + '_' + oldHash)}`, 'PUT', { newName, newCls, newHash, updatedAt: new Date().toISOString() }, true);
      const oldState = await fbRequest(`student_state/${encodeURIComponent(oldCKey)}/${encodeURIComponent(oldHash)}`, 'GET', null, true).catch(() => null);
      if (oldState && (oldCKey !== newCKey || oldHash !== newHash)) {
        const curNew = await fbRequest(`student_state/${encodeURIComponent(newCKey)}/${encodeURIComponent(newHash)}`, 'GET', null, true).catch(() => null);
        if (!curNew) await fbRequest(`student_state/${encodeURIComponent(newCKey)}/${encodeURIComponent(newHash)}`, 'PUT', oldState, true).catch(() => {});
      }
    } catch {}
  }
};


/* ==================== V8.2: ESSAY QUEUE CLEANER (SKIP + BULK CLEAN + AUTO-HIDE BLANK) ==================== */
const V82_AUTOHIDE_KEY = 'vl10_v82_autohide_blank';
let _v82SelectedEssayIds = new Set();
let _v82Busy = false;

function _v82GetAutoHideBlank() {
  try { return localStorage.getItem(V82_AUTOHIDE_KEY) !== '0'; } catch { return true; }
}
function _v82SetAutoHideBlank(val) {
  try { localStorage.setItem(V82_AUTOHIDE_KEY, val ? '1' : '0'); } catch {}
  _v82SelectedEssayIds.clear();
  renderTeacherEssays();
  _v82RefreshPendingBadge();
  toast(val ? '✅ Đã BẬT tự ẩn bài trắng (0 ảnh, 0 nháp) khỏi hàng chờ!' : '👁️ Đã TẮT tự ẩn — hiện lại cả các bài trắng chưa xử lí.');
}

function _v82GetEssayStats(sb) {
  const eds = Array.isArray(sb?.essayData) ? sb.essayData : [];
  let photos = 0, draftChars = 0;
  eds.forEach(ed => {
    photos += Number(ed?.photoCount ?? (Array.isArray(ed?.photos) ? ed.photos.length : 0));
    draftChars += String(ed?.draft || '').trim().length;
  });
  return { count: eds.length, photos, draftChars, isBlank: photos === 0 && draftChars === 0 };
}

function _v82IsSkippedOrAutoHidden(sb) {
  if (!sb || sb.reviewStatus === 'REVIEWED') return false;
  if (sb.reviewStatus === 'SKIPPED') return true;
  if (_v82GetAutoHideBlank() && !sb.manualPending && _v82GetEssayStats(sb).isBlank) return true;
  return false;
}

function _v82IsRealPendingEssay(sb) {
  if (!sb) return false;
  const st = _v82GetEssayStats(sb);
  if (st.count === 0) return false;
  if (sb.reviewStatus === 'REVIEWED' || sb.reviewStatus === 'SKIPPED') return false;
  if (_v82GetAutoHideBlank() && !sb.manualPending && st.isBlank) return false;
  return true;
}

function _v82GetSubFbInfo(sb) {
  const cKey = sb.cKey || slugKey(normClassKey(sb.studentClass || '10A1')).toUpperCase();
  const sid = String(sb.subId || sb.id || '');
  return { cKey, sid, path: `submissions/${encodeURIComponent(cKey)}/${encodeURIComponent(sid)}` };
}

function _v82RefreshPendingBadge() {
  const subs = teacherCache?.submissions || [];
  const realPending = subs.filter(_v82IsRealPendingEssay).length;
  const badge = document.getElementById('tPendingEssaysCnt');
  if (badge) badge.textContent = String(realPending);
}

function _v82EnsureStatusOptions(sel) {
  if (!sel) return;
  if (![...sel.options].some(o => o.value === 'SKIPPED')) {
    const opt = document.createElement('option');
    opt.value = 'SKIPPED';
    opt.textContent = '⏭️ Đã bỏ qua / Bài trắng';
    sel.appendChild(opt);
  }
}

function _v82FindSubForRow(tr, byId) {
  const btns = tr.querySelectorAll('[onclick]');
  for (const b of btns) {
    const oc = b.getAttribute('onclick') || '';
    const matches = oc.match(/['"]([^'"]+)['"]/g) || [];
    for (const m of matches) {
      const tok = m.slice(1, -1);
      if (byId.has(tok)) return byId.get(tok);
    }
  }
  const cells = tr.cells;
  if (cells && cells.length >= 4) {
    const nKey = normStudentName(cells[1].textContent || '');
    const cKey = normClassKey(cells[2].textContent || '');
    const tTxt = (cells[3].textContent || '').trim().slice(0, 26).toLowerCase();
    for (const sb of byId.values()) {
      if (normStudentName(sb.studentName) === nKey && normClassKey(sb.studentClass || sb.cKey) === cKey) {
        if (!tTxt || String(sb.examTitle || '').toLowerCase().includes(tTxt)) return sb;
      }
    }
  }
  return null;
}

function _v82UpdateSelectionUI() {
  const btn = document.getElementById('btnV82BulkSkip');
  if (btn) {
    const n = _v82SelectedEssayIds.size;
    btn.disabled = n === 0 || _v82Busy;
    btn.textContent = `⏭️ Bỏ qua đã chọn (${n})`;
  }
  const allCb = document.getElementById('v82CheckAllEssays');
  const rowCbs = [...document.querySelectorAll('.v82-row-cb')];
  if (allCb) {
    allCb.checked = rowCbs.length > 0 && rowCbs.every(c => c.checked);
    allCb.indeterminate = !allCb.checked && rowCbs.some(c => c.checked);
  }
}

function _v82ToggleRowSelect(sid, checked) {
  if (checked) _v82SelectedEssayIds.add(sid);
  else _v82SelectedEssayIds.delete(sid);
  _v82UpdateSelectionUI();
}

function _v82ToggleSelectAll(checked) {
  document.querySelectorAll('.v82-row-cb').forEach(cb => {
    cb.checked = checked;
    const sid = cb.dataset.sid;
    if (sid) {
      if (checked) _v82SelectedEssayIds.add(sid);
      else _v82SelectedEssayIds.delete(sid);
    }
  });
  _v82UpdateSelectionUI();
}

async function _v82PatchReviewStatuses(targetSubs, newStatus, extraPatch = {}) {
  if (_v82Busy || !targetSubs.length) return { ok: 0, fail: 0 };
  _v82Busy = true;
  let ok = 0, fail = 0;
  const nowIso = new Date().toISOString();
  const queue = targetSubs.slice();
  const workers = Array.from({ length: Math.min(5, queue.length) }, async () => {
    while (queue.length) {
      const sb = queue.shift();
      if (!sb) continue;
      const { path } = _v82GetSubFbInfo(sb);
      const patch = {
        reviewStatus: newStatus,
        skippedAt: newStatus === 'SKIPPED' ? nowIso : null,
        manualPending: newStatus === 'PENDING_TEACHER' ? true : null,
        ...extraPatch
      };
      try {
        await fbRequest(path, 'PATCH', patch, true);
        Object.assign(sb, patch);
        ok++;
      } catch {
        fail++;
      }
    }
  });
  await Promise.all(workers);
  _v82Busy = false;
  return { ok, fail };
}

async function skipSingleEssaySub(sid) {
  const sb = (teacherCache?.submissions || []).find(x => String(x.subId || x.id) === String(sid));
  if (!sb) return;
  const res = await _v82PatchReviewStatuses([sb], 'SKIPPED');
  if (res.ok) {
    _v82SelectedEssayIds.delete(String(sid));
    renderTeacherEssays();
    _v82RefreshPendingBadge();
    toast(`⏭️ Đã bỏ qua rà soát bài của ${sb.studentName} (vẫn giữ nguyên điểm P1–P3)!`);
  } else {
    toast('❌ Không cập nhật được trạng thái bỏ qua trên Firebase.');
  }
}

async function restoreSingleEssaySub(sid) {
  const sb = (teacherCache?.submissions || []).find(x => String(x.subId || x.id) === String(sid));
  if (!sb) return;
  const res = await _v82PatchReviewStatuses([sb], 'PENDING_TEACHER');
  if (res.ok) {
    renderTeacherEssays();
    _v82RefreshPendingBadge();
    toast(`↩️ Đã đưa bài của ${sb.studentName} trở lại danh sách Chờ GV chấm!`);
  } else {
    toast('❌ Không khôi phục được trạng thái bài trên Firebase.');
  }
}

async function bulkSkipSelectedEssays() {
  const ids = [..._v82SelectedEssayIds];
  if (!ids.length) { toast('⚠️ Cô hãy tích chọn ít nhất 1 bài trước!'); return; }
  const targets = (teacherCache?.submissions || []).filter(sb => ids.includes(String(sb.subId || sb.id)) && sb.reviewStatus !== 'REVIEWED');
  if (!targets.length) return;
  const ok = await uiConfirm(
    `Chuyển ${targets.length} bài tự luận đã chọn sang mục "⏭️ Đã bỏ qua"?\n\n• Làm sạch ngay danh sách Chờ GV chấm.\n• Giữ nguyên 100% điểm P1–P3 và Sổ điểm PDF/Excel.\n• Có thể khôi phục bất cứ lúc nào trong bộ lọc "⏭️ Đã bỏ qua".`,
    { title: '⏭️ Bỏ qua hàng loạt bài đã chọn', okText: `Bỏ qua ${targets.length} bài` }
  );
  if (!ok) return;
  const btn = document.getElementById('btnV82BulkSkip');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang xử lí...'; }
  const res = await _v82PatchReviewStatuses(targets, 'SKIPPED');
  _v82SelectedEssayIds.clear();
  renderTeacherEssays();
  _v82RefreshPendingBadge();
  toast(`✅ Đã bỏ qua xong ${res.ok} bài${res.fail ? ` (${res.fail} lỗi)` : ''}!`);
}

async function bulkCleanBlankEssays() {
  const clsF = document.getElementById('tEssayClassFilter')?.value || 'ALL';
  const targets = (teacherCache?.submissions || []).filter(sb => {
    if (!sb || sb.reviewStatus === 'REVIEWED' || sb.reviewStatus === 'SKIPPED') return false;
    if (clsF !== 'ALL' && normClassKey(sb.studentClass || sb.cKey) !== normClassKey(clsF)) return false;
    const st = _v82GetEssayStats(sb);
    return st.count > 0 && st.isBlank;
  });
  if (!targets.length) {
    toast('✨ Không còn bài trắng (0 ảnh, 0 nháp) nào tồn đọng!');
    return;
  }
  const ok = await uiConfirm(
    `Tìm thấy ${targets.length} bài học sinh bỏ trắng Phần IV (0 ảnh • 0 chữ nháp)${clsF !== 'ALL' ? ' ở lớp ' + clsF : ''}.\n\nChuyển tất cả sang trạng thái "⏭️ Đã bỏ qua" (chốt P4 = 0, giữ nguyên điểm P1–P3) ngay bây giờ?`,
    { title: '🧹 Dọn sạch bài trắng tự luận', okText: `🧹 Dọn ngay ${targets.length} bài trắng` }
  );
  if (!ok) return;
  const btn = document.getElementById('btnV82CleanBlank');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Đang dọn...'; }
  const res = await _v82PatchReviewStatuses(targets, 'SKIPPED', { p4: 0 });
  _v82SelectedEssayIds.clear();
  renderTeacherEssays();
  _v82RefreshPendingBadge();
  toast(`🧹 Đã dọn sạch ${res.ok} bài trắng khỏi hàng chờ!`);
}

function _v82EnsureToolbarAndHeader(realFilter, blankPendingCnt) {
  const tbody = document.getElementById('tEssayTableBody');
  const tbl = tbody?.closest('table');
  const tblWrap = tbl?.parentElement;
  if (!tbl || !tblWrap) return;

  const firstTh = tbl.querySelector('thead th:first-child');
  if (firstTh) {
    if (realFilter === 'PENDING' || realFilter === 'ALL') {
      firstTh.innerHTML = `<label style="display:inline-flex; align-items:center; gap:4px; cursor:pointer; margin:0;"><input type="checkbox" id="v82CheckAllEssays" style="width:auto;" onchange="_v82ToggleSelectAll(this.checked)"> #</label>`;
    } else {
      firstTh.textContent = '#';
    }
  }

  let bar = document.getElementById('tEssayV82Bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'tEssayV82Bar';
    bar.style.cssText = 'display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; background:var(--surface-alt); border:1.5px solid var(--border); border-radius:11px; padding:9px 13px; margin-bottom:10px;';
    tblWrap.parentNode.insertBefore(bar, tblWrap);
  }
  const autoHide = _v82GetAutoHideBlank();
  bar.innerHTML = `
    <div class="btn-row">
      <button type="button" id="btnV82CleanBlank" class="btn btn-amber btn-sm" onclick="bulkCleanBlankEssays()" ${blankPendingCnt === 0 ? 'disabled' : ''}>
        🧹 Dọn bài trắng 0 ảnh (${blankPendingCnt})
      </button>
      <button type="button" id="btnV82BulkSkip" class="btn btn-outline btn-sm" onclick="bulkSkipSelectedEssays()" disabled>
        ⏭️ Bỏ qua đã chọn (${_v82SelectedEssayIds.size})
      </button>
    </div>
    <label style="display:inline-flex; align-items:center; gap:6px; font-size:12.3px; font-weight:700; color:var(--primary); cursor:pointer;">
      <input type="checkbox" style="width:auto;" ${autoHide ? 'checked' : ''} onchange="_v82SetAutoHideBlank(this.checked)">
      🛡️ Tự ẩn bài trắng (0 ảnh, 0 nháp) khỏi hàng chờ về sau
    </label>
  `;
}

function _v82RenderAccurateEssayKpis() {
  const kpiEl = document.getElementById('tEssayKpis');
  if (!kpiEl) return;
  const subs = (teacherCache?.submissions || []).filter(sb => _v82GetEssayStats(sb).count > 0);
  const withPhoto = subs.filter(sb => _v82GetEssayStats(sb).photos > 0).length;
  const blankCnt = subs.filter(sb => _v82GetEssayStats(sb).isBlank).length;
  const reviewed = subs.filter(sb => sb.reviewStatus === 'REVIEWED').length;
  const realPending = subs.filter(_v82IsRealPendingEssay).length;
  const hiddenCnt = subs.filter(_v82IsSkippedOrAutoHidden).length;
  const avgP4 = subs.length ? (subs.reduce((s, x) => s + Number(x.p4 || 0), 0) / subs.length).toFixed(2) : '0.00';

  kpiEl.innerHTML = `
    <div class="kpi"><div class="k-lbl">Bài nộp có Tự luận</div><div class="k-val">${subs.length}</div><div class="k-sub">${withPhoto} có ảnh • ${blankCnt} bài trắng</div></div>
    <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">⏳ Chờ GV rà soát</div><div class="k-val" style="color:var(--amber)">${realPending}</div><div class="k-sub">${hiddenCnt ? `Đã bỏ qua / ẩn ${hiddenCnt} bài` : 'Sạch gọn hàng chờ'}</div></div>
    <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">✅ GV đã chấm &amp; trả</div><div class="k-val" style="color:var(--emerald)">${reviewed}</div><div class="k-sub">HS đã xem được phản hồi</div></div>
    <div class="kpi" style="border-top-color:var(--indigo)"><div class="k-lbl">Điểm TB Phần IV</div><div class="k-val" style="color:var(--indigo)">${avgP4}</div><div class="k-sub">Trên tổng bài có tự luận</div></div>
  `;
}

/* Chặn Hàng đợi AI chấm nhầm vào bài đã Bỏ qua hoặc bài trắng đang tự ẩn */
const _v82_origGetBatchAiCandidates = getBatchAiFilteredCandidates;
getBatchAiFilteredCandidates = function() {
  const stF = document.getElementById('tEssayStatusFilter')?.value || 'PENDING';
  if (stF === 'SKIPPED') return [];
  const base = _v82_origGetBatchAiCandidates();
  if (stF === 'PENDING') {
    return base.filter(sb => _v82IsRealPendingEssay(sb));
  }
  return base.filter(sb => sb.reviewStatus !== 'SKIPPED');
};

const _v82_origRenderTeacherEssays = renderTeacherEssays;
renderTeacherEssays = function() {
  const statusSel = document.getElementById('tEssayStatusFilter');
  _v82EnsureStatusOptions(statusSel);
  const realFilter = statusSel ? statusSel.value : 'PENDING';

  if (statusSel && realFilter === 'SKIPPED') statusSel.value = 'ALL';
  _v82_origRenderTeacherEssays();
  if (statusSel && realFilter === 'SKIPPED') statusSel.value = 'SKIPPED';

  const clsF = document.getElementById('tEssayClassFilter')?.value || 'ALL';
  const blankPendingCnt = (teacherCache?.submissions || []).filter(sb => {
    if (!sb || sb.reviewStatus === 'REVIEWED' || sb.reviewStatus === 'SKIPPED') return false;
    if (clsF !== 'ALL' && normClassKey(sb.studentClass || sb.cKey) !== normClassKey(clsF)) return false;
    const st = _v82GetEssayStats(sb);
    return st.count > 0 && st.isBlank;
  }).length;

  _v82EnsureToolbarAndHeader(realFilter, blankPendingCnt);

  const tbody = document.getElementById('tEssayTableBody');
  if (tbody) {
    const byId = new Map();
    (teacherCache?.submissions || []).forEach(sb => {
      const id = String(sb.subId || sb.id || '');
      if (id) byId.set(id, sb);
    });

    const rows = [...tbody.querySelectorAll('tr')];
    let visIdx = 0;
    rows.forEach(tr => {
      if (!tr.cells || tr.cells.length < 6) return;
      const sb = _v82FindSubForRow(tr, byId);
      if (!sb) return;

      const sid = String(sb.subId || sb.id || '');
      const st = _v82GetEssayStats(sb);
      const isReviewed = sb.reviewStatus === 'REVIEWED';
      const isSkipped = sb.reviewStatus === 'SKIPPED';
      const isAutoHiddenBlank = !isReviewed && !isSkipped && _v82GetAutoHideBlank() && !sb.manualPending && st.isBlank;

      if (realFilter === 'PENDING' && (isReviewed || isSkipped || isAutoHiddenBlank)) {
        tr.remove();
        return;
      }
      if (realFilter === 'SKIPPED' && !(isSkipped || isAutoHiddenBlank)) {
        tr.remove();
        return;
      }

      visIdx++;
      const statusCell = tr.cells[tr.cells.length - 2];
      const actCell = tr.cells[tr.cells.length - 1];
      const actHost = actCell?.querySelector('.btn-row') || actCell;

      if ((realFilter === 'PENDING' || realFilter === 'ALL') && !isReviewed && !isSkipped) {
        const checked = _v82SelectedEssayIds.has(sid) ? 'checked' : '';
        tr.cells[0].innerHTML = `<label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; margin:0; font-weight:700;"><input type="checkbox" class="v82-row-cb" data-sid="${esc(sid)}" style="width:auto;" ${checked} onchange="_v82ToggleRowSelect('${escJsAttr(sid)}', this.checked)"> ${visIdx}</label>`;
      } else {
        tr.cells[0].textContent = String(visIdx);
      }

      if (isSkipped) {
        if (statusCell) statusCell.innerHTML = `<span class="tag t-err">⏭️ Đã bỏ qua</span>`;
        if (actHost && !actCell.querySelector('.v82-act-btn')) {
          actHost.insertAdjacentHTML('beforeend', `<button type="button" class="btn btn-outline btn-sm v82-act-btn" style="padding:3px 8px; font-size:11.2px;" onclick="restoreSingleEssaySub('${escJsAttr(sid)}')" title="Đưa bài này trở lại danh sách Chờ GV chấm">↩️ Chấm lại</button>`);
        }
      } else if (isAutoHiddenBlank) {
        if (statusCell) statusCell.innerHTML = `<span class="tag t-err">⚪ Bài trắng (tự ẩn)</span>`;
        if (actHost && !actCell.querySelector('.v82-act-btn')) {
          actHost.insertAdjacentHTML('beforeend', `<button type="button" class="btn btn-outline btn-sm v82-act-btn" style="padding:3px 8px; font-size:11.2px;" onclick="restoreSingleEssaySub('${escJsAttr(sid)}')">↩️ Chấm lại</button>`);
        }
      } else if (!isReviewed) {
        if (actHost && !actCell.querySelector('.v82-act-btn')) {
          actHost.insertAdjacentHTML('beforeend', `<button type="button" class="btn btn-ghost btn-sm v82-act-btn" style="padding:3px 8px; font-size:11.2px; color:var(--muted);" onclick="skipSingleEssaySub('${escJsAttr(sid)}')" title="Bỏ qua không rà soát bài này (vẫn giữ nguyên điểm P1–P3)">⏭️ Bỏ qua</button>`);
        }
      }
    });

    if (visIdx === 0) {
      const msg = realFilter === 'PENDING'
        ? '🎉 Tuyệt vời! Không còn bài tự luận nào cần rà soát trong bộ lọc này.'
        : (realFilter === 'SKIPPED' ? 'Không có bài nào trong mục Đã bỏ qua / Bài trắng.' : 'Không có bài tự luận nào khớp bộ lọc.');
      tbody.innerHTML = `<tr><td colspan="11" style="text-align:center; color:var(--muted); padding:22px; font-weight:600;">${msg}</td></tr>`;
    }
  }

  _v82RenderAccurateEssayKpis();
  _v82RefreshPendingBadge();
  _v82UpdateSelectionUI();
  if (typeof updateBatchAiQueueCount === 'function') updateBatchAiQueueCount();
};

const _v82_origLoadTeacherData = loadTeacherData;
loadTeacherData = async function(forceScope = null) {
  const res = await _v82_origLoadTeacherData(forceScope);
  _v82RefreshPendingBadge();
  return res;
};

if (typeof saveTeacherEssayReview === 'function') {
  const _v82_origSaveTeacherEssayReview = saveTeacherEssayReview;
  saveTeacherEssayReview = async function(openNext = false) {
    // Nếu bấm "Lưu & Chấm em kế tiếp", tự mở đúng em kế tiếp chưa bị Bỏ qua / ẩn trắng
    const res = await _v82_origSaveTeacherEssayReview(false);
    _v82RefreshPendingBadge();
    if (openNext) {
      const clsF = document.getElementById('tEssayClassFilter')?.value || 'ALL';
      const nextSub = (teacherCache.submissions || []).find(x =>
        _v82IsRealPendingEssay(x) &&
        (clsF === 'ALL' || (x.studentClass || '').toUpperCase() === clsF)
      );
      if (nextSub) {
        openTeacherEssayModal(nextSub.cKey, nextSub.subId);
      } else {
        toast('🎉 Cô đã chấm xong toàn bộ bài Tự luận cần rà soát!');
      }
    }
    return res;
  };
}
