/* ==================== STUDENT STUDY SUITE v8 PROMAX ====================
 * Bao gồm:
 *  1) Chọn tên thông minh theo Sổ lớp (Combobox + PIN 4 số + Khóa tên + Đồng bộ 2 chiều)
 *  2) Bộ lọc Học kì toàn cục (HK1 / HK2 / Chuyên đề lựa chọn)
 *  3) Cẩm nang & Giọng đọc AI (Physics Math-to-Speech)
 *  4) Flashcard 3D SRS & Thử thách Phản xạ 60 giây
 *  5) Phòng Luyện tập 1.143+ câu & Sổ tay Sửa lỗi đồng bộ đa thiết bị
 *  6) Tab Thành tích: Lịch nhiệt chuỗi 28 ngày, Radar 3 trục, Lịch sử bài thi & Chứng nhận PNG
 */

/* ==================== SEMESTER FILTER ENGINE ==================== */
function getVisibleLessons(respectSemester = true) {
  const sem = stu?.selectedSemester || 'ALL';
  return LESSONS.filter(l => {
    if (l.visible === false) return false;
    if (respectSemester && sem !== 'ALL' && l.semester && l.semester !== sem) return false;
    return true;
  });
}

function renderSemesterBar(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const cur = stu?.selectedSemester || 'ALL';
  const sems = window.VL10_SEMESTERS || [
    { id: 'ALL', short: 'Tất cả' }, { id: 'HK1', short: 'Học kì I' },
    { id: 'HK2', short: 'Học kì II' }, { id: 'CDLC', short: 'Chuyên đề' }
  ];
  el.innerHTML = `<span style="font-size:12px; font-weight:800; color:var(--primary); margin-right:4px;">📚 Học kì:</span>` +
    sems.map(s => `<button type="button" class="sem-pill ${cur === s.id ? 'active' : ''}" onclick="setStudentSemester('${s.id}')">${esc(s.short)}</button>`).join('');
}

function setStudentSemester(semId) {
  stu.selectedSemester = semId || 'ALL';
  saveStu(false);
  renderHome();
  const gBox = document.getElementById('guidesContainer'); if (gBox) gBox.dataset.built = '0';
  if (document.getElementById('view-guide')?.classList.contains('active')) {
    renderGuides();
    if (typeof renderLabStudioTabs === 'function') renderLabStudioTabs();
  }
  if (document.getElementById('view-flash')?.classList.contains('active')) { initFlashFilters(true); buildFlashDeck(); }
  if (document.getElementById('view-practice')?.classList.contains('active')) { initPracticeFilters(true); prPage = 1; renderPractice(); }
}

/* ==================== 1. TRANG CHỦ & SMART ROSTER NAME PICKER ==================== */
let _stuManualNameMode = false;

function syncClassSelectorUI() {
  const sel = document.getElementById('stuClassSelect');
  const cust = document.getElementById('stuClassCustom');
  if (!sel || !cust) return;
  const cur = normClassKey(stu.cls || '');
  if (!cur) {
    sel.value = '';
    cust.style.display = 'none';
  } else if (APP_CONFIG.classes.includes(cur)) {
    sel.value = cur;
    cust.style.display = 'none';
  } else {
    sel.value = 'CUSTOM';
    cust.style.display = 'inline-block';
    cust.value = cur;
  }
}

async function onClassSelectChange() {
  const sel = document.getElementById('stuClassSelect');
  const cust = document.getElementById('stuClassCustom');
  _stuManualNameMode = false;
  if (sel.value === 'CUSTOM') {
    cust.style.display = 'inline-block';
    cust.focus();
    return;
  }
  cust.style.display = 'none';
  stu.cls = normClassKey(sel.value || '');
  saveStu(false);
  if (stu.cls) {
    await fetchClassVerifyIndex(stu.cls, false);
    renderStudentNamePickerDropdown('');
  }
  renderHome();
  verifyStudentNameZeroPII(false);
  if (stu.cls && stu.name) hydrateStudentStateFromCloud(false);
}

function getActiveClassPickerList() {
  const cls = normClassKey(stu.cls || '');
  if (!cls) return [];
  const idx = rosterVerifyCache[cls];
  if (!idx || !idx.allowNamePicker || !Array.isArray(idx.picker) || !idx.picker.length) return [];
  return idx.picker;
}

function openStudentNamePicker() {
  if (stu.profileLocked || _stuManualNameMode) return;
  const list = getActiveClassPickerList();
  if (!list.length) return;
  const inp = document.getElementById('stuNameInput');
  renderStudentNamePickerDropdown(inp ? inp.value : '');
  document.getElementById('stuNamePickerDrop')?.classList.add('open');
}

function closeStudentNamePicker() {
  document.getElementById('stuNamePickerDrop')?.classList.remove('open');
}

function filterStudentNamePicker(rawVal) {
  scheduleStudentNameVerify();
  if (stu.profileLocked || _stuManualNameMode) return;
  const list = getActiveClassPickerList();
  if (!list.length) { closeStudentNamePicker(); return; }
  renderStudentNamePickerDropdown(rawVal);
  document.getElementById('stuNamePickerDrop')?.classList.add('open');
}

function renderStudentNamePickerDropdown(query = '') {
  const drop = document.getElementById('stuNamePickerDrop');
  if (!drop) return;
  const list = getActiveClassPickerList();
  if (!list.length) { drop.classList.remove('open'); drop.innerHTML = ''; return; }
  const qNorm = normStudentName(query);
  const filtered = list.filter(it => {
    if (!qNorm) return true;
    const hay = `${it.stt || ''} ${normStudentName(it.name || it.label || '')}`;
    return hay.includes(qNorm) || String(it.stt || '') === qNorm;
  });
  if (!filtered.length) {
    drop.innerHTML = `<div style="padding:10px; font-size:12.3px; color:var(--muted); text-align:center;">Không tìm thấy tên khớp "${esc(query)}" trong sổ lớp ${esc(stu.cls)}.</div>
      <div class="stu-picker-manual" onmousedown="event.preventDefault(); switchToManualNameInput()">✍️ Em không có trong danh sách → Tự nhập tay</div>`;
    return;
  }
  drop.innerHTML = filtered.slice(0, 60).map((it) => {
    const disp = it.label || it.name || '';
    const sttTxt = String(it.stt || '').padStart(2, '0');
    const safeName = escJsAttr(it.name || '');
    const safeLabel = escJsAttr(disp);
    return `<div class="stu-picker-opt" onmousedown="event.preventDefault(); pickStudentFromRoster('${safeName}','${safeLabel}',${Number(it.stt || 0)},${it.masked ? 'true' : 'false'})">
      <span><span class="stu-picker-stt">#${sttTxt}</span> ${esc(disp)}</span>
      <span style="font-size:11px; color:var(--muted);">Chọn ↵</span>
    </div>`;
  }).join('') + `<div class="stu-picker-manual" onmousedown="event.preventDefault(); switchToManualNameInput()">✍️ Không thấy tên em? Bấm để nhập tay</div>`;
}

function switchToManualNameInput() {
  _stuManualNameMode = true;
  closeStudentNamePicker();
  const inp = document.getElementById('stuNameInput');
  if (inp) { inp.placeholder = 'Nhập đầy đủ Họ và tên (có dấu)...'; inp.focus(); }
  toast('✍️ Đã chuyển sang chế độ tự nhập Họ tên.');
}

async function pickStudentFromRoster(fullName, label, stt, isMasked) {
  closeStudentNamePicker();
  let chosenName = formatVietnameseName(fullName || '');
  if (isMasked || !chosenName) {
    const typed = await uiPrompt(
      `Lớp ${stu.cls} đang bật chế độ bảo mật rút gọn tên (${label}).\nEm hãy gõ đầy đủ Họ và tên thật của mình (STT #${String(stt).padStart(2,'0')}) để xác nhận:`,
      '',
      { title: '🛡️ Xác nhận Họ tên đầy đủ', placeholder: 'VD: Nguyễn Văn An' }
    );
    if (!typed || !typed.trim()) return;
    chosenName = formatVietnameseName(typed);
  }
  const inp = document.getElementById('stuNameInput');
  if (inp) inp.value = chosenName;
  stu.name = chosenName;
  stu.verifiedStt = stt || null;

  const cls = normClassKey(stu.cls || '');
  const idxObj = await fetchClassVerifyIndex(cls, false);
  if (idxObj?.pinRequired) {
    const gate = await ensureStudentPinVerified(cls, chosenName, '🔓 Xác thực & Đồng bộ tiến trình');
    if (!gate.ok) return;
  }
  stu.profileLocked = true;
  saveStu(true);
  applyProfileLockUI();
  renderHome();
  await verifyStudentNameZeroPII(true);
  await hydrateStudentStateFromCloud(true);
  toast(`✅ Đã chọn hồ sơ chuẩn: ${stu.name} (${cls}) • Đã đồng bộ đa thiết bị!`);
}

document.addEventListener('click', (e) => {
  if (!e.target.closest('.stu-picker-wrap')) closeStudentNamePicker();
});

function scheduleStudentNameVerify() {
  clearTimeout(verifyDebounceTimer);
  verifyDebounceTimer = setTimeout(() => verifyStudentNameZeroPII(false), 320);
}

async function verifyStudentNameZeroPII(autoLockOnMatch = false) {
  const badge = document.getElementById('stuVerifyBadge');
  if (!badge) return { state: 'NONE' };
  const rawName = (document.getElementById('stuNameInput')?.value ?? stu.name ?? '').trim();
  const sel = document.getElementById('stuClassSelect')?.value;
  const cls = normClassKey((sel === 'CUSTOM' ? document.getElementById('stuClassCustom')?.value : sel) || stu.cls || '');

  if (!cls) {
    badge.style.display = 'block'; badge.style.background = 'rgba(254,243,199,0.96)'; badge.style.color = '#92400E'; badge.style.border = '1px solid #F59E0B';
    badge.textContent = '📌 Em hãy chọn đúng Lớp trước để mở danh sách chọn tên & đồng bộ kết quả!';
    stu.verifiedStt = null; return { state: 'NO_CLASS' };
  }
  const idxObj = await fetchClassVerifyIndex(cls);
  const inp = document.getElementById('stuNameInput');
  if (inp && idxObj?.allowNamePicker && idxObj?.picker?.length && !_stuManualNameMode) {
    inp.placeholder = `Bấm chọn tên trong sổ lớp ${cls} (${idxObj.picker.length} HS)...`;
  }
  if (!rawName) {
    if (idxObj?.allowNamePicker && idxObj?.picker?.length) {
      badge.style.display = 'block'; badge.style.background = 'rgba(255,255,255,0.18)'; badge.style.color = '#FEF3C7'; badge.style.border = '1px solid rgba(255,255,255,0.32)';
      badge.textContent = `📋 Lớp ${cls} đã có danh sách ${idxObj.picker.length} HS — Bấm vào ô Họ tên để chọn tên em ngay!`;
    } else badge.style.display = 'none';
    stu.verifiedStt = null; return { state: 'EMPTY' };
  }
  if (rawName.split(/\s+/).filter(Boolean).length < 2) {
    badge.style.display = 'block'; badge.style.background = 'rgba(254,226,226,0.95)'; badge.style.color = '#991B1B'; badge.style.border = '1px solid #FCA5A5';
    badge.textContent = '⚠️ Nhập đầy đủ Họ + Tên đệm + Tên (ít nhất 2 từ), không dùng biệt danh!';
    stu.verifiedStt = null; return { state: 'TOO_SHORT' };
  }
  if (!idxObj || !idxObj.hashes) {
    badge.style.display = 'block'; badge.style.background = 'rgba(255,255,255,0.16)'; badge.style.color = '#E0F2F1'; badge.style.border = '1px solid rgba(255,255,255,0.28)';
    badge.textContent = `✅ Hồ sơ hợp lệ: ${formatVietnameseName(rawName)} (${cls})`;
    stu.verifiedStt = null; return { state: 'NO_ROSTER' };
  }
  const stt = idxObj.hashes[rosterNameHash(cls, rawName)];
  if (stt) {
    stu.verifiedStt = stt;
    const isAsciiOnly = /^[A-Za-z\s]+$/.test(rawName);
    badge.style.display = 'block'; badge.style.background = 'rgba(209,250,229,0.96)'; badge.style.color = '#065F46'; badge.style.border = '1px solid #34D399';
    const pinNote = idxObj.pinRequired
      ? (isStudentPinAlreadyVerified(cls, rawName, idxObj) ? ' • 🔐 Đã xác thực PIN' : ' • 🔐 Yêu cầu PIN 4 số')
      : '';
    badge.textContent = `🛡️ Khớp Sổ lớp ${cls} (STT #${String(stt).padStart(2,'0')}${pinNote})` +
      (isAsciiOnly ? ' — Gợi ý: gõ thêm dấu tiếng Việt!' : '');
    if (autoLockOnMatch && !stu.profileLocked && !isAsciiOnly) { stu.profileLocked = true; applyProfileLockUI(); }
    saveStu(false);
    return { state: 'MATCH', stt };
  } else {
    stu.verifiedStt = null;
    badge.style.display = 'block'; badge.style.background = 'rgba(254,243,199,0.97)'; badge.style.color = '#92400E'; badge.style.border = '1px solid #F59E0B';
    badge.textContent = `⚠️ Tên chưa khớp Sổ lớp ${cls} (${idxObj.count} HS) — Hãy bấm vào ô tên để chọn đúng tên trong danh sách lớp!`;
    return { state: 'MISMATCH' };
  }
}

async function saveProfile() {
  const inp = document.getElementById('stuNameInput');
  const formatted = formatVietnameseName(inp.value);
  inp.value = formatted;
  stu.name = formatted;
  const sel = document.getElementById('stuClassSelect').value;
  stu.cls = normClassKey(sel === 'CUSTOM' ? document.getElementById('stuClassCustom').value : sel);
  saveStu(true);
  document.getElementById('greetName').textContent = stu.name || 'bạn';
  const vRes = await verifyStudentNameZeroPII(true);
  if (stu.cls && stu.name && stu.name.split(/\s+/).length >= 2) {
    const idxObj = rosterVerifyCache[stu.cls];
    if (vRes.state === 'MATCH' && idxObj?.pinRequired && !isStudentPinAlreadyVerified(stu.cls, stu.name, idxObj)) {
      await ensureStudentPinVerified(stu.cls, stu.name, '🔓 Xác thực & Đồng bộ tiến trình');
    } else {
      await hydrateStudentStateFromCloud(true);
    }
  }
  toast(`✅ Đã lưu hồ sơ: ${stu.name || 'Học sinh'}${stu.cls ? ' (' + stu.cls + ')' : ''}`);
}

function toggleProfileLock() {
  if (!stu.cls) { toast('⚠️ Em hãy chọn Lớp trước khi khóa hồ sơ!'); return; }
  if (!stu.name || stu.name.trim().split(/\s+/).length < 2) {
    toast('⚠️ Em hãy chọn hoặc nhập đầy đủ Họ và tên (ít nhất 2 từ) trước khi khóa!');
    return;
  }
  stu.profileLocked = !stu.profileLocked;
  if (!stu.profileLocked) _stuManualNameMode = false;
  saveStu(false);
  applyProfileLockUI();
  toast(stu.profileLocked ? '🔒 Đã khóa tên hồ sơ!' : '🔓 Đã mở khóa, em có thể chọn lại tên hoặc lớp.');
}

function applyProfileLockUI() {
  const inp = document.getElementById('stuNameInput');
  const sel = document.getElementById('stuClassSelect');
  const cust = document.getElementById('stuClassCustom');
  const btn = document.getElementById('btnLockProfile');
  const pickBtn = document.getElementById('btnOpenNamePicker');
  if (!inp || !btn) return;
  const locked = !!stu.profileLocked && !!stu.name && !!stu.cls;
  inp.readOnly = locked;
  inp.style.background = locked ? '#E0F2F1' : '#fff';
  inp.style.fontWeight = locked ? '800' : '400';
  if (sel) sel.disabled = locked;
  if (cust) cust.readOnly = locked;
  if (pickBtn) pickBtn.style.display = locked ? 'none' : 'inline-flex';
  btn.textContent = locked ? '✏️ Đổi tên' : '🔒 Khóa tên';
}

function nextQuote() {
  if (!QUOTES.length) return;
  if (shownQuotes.length >= QUOTES.length) shownQuotes = [];
  const avail = QUOTES.filter((_, i) => !shownQuotes.includes(i));
  const pick = avail[Math.floor(Math.random() * avail.length)];
  shownQuotes.push(QUOTES.indexOf(pick));
  const qt = document.getElementById('quoteText');
  const qa = document.getElementById('quoteAuthor');
  if (qt) qt.textContent = `"${pick.text}"`;
  if (qa) qa.textContent = '— ' + pick.author;
}

function renderHome() {
  const inp = document.getElementById('stuNameInput');
  if (inp && document.activeElement !== inp) inp.value = stu.name || '';
  syncClassSelectorUI();
  applyProfileLockUI();
  verifyStudentNameZeroPII(false);
  renderSemesterBar('homeSemesterBar');

  document.getElementById('greetName').textContent = stu.name || 'bạn';
  document.getElementById('rankChip').textContent = getRank(stu.xp);
  document.getElementById('streakPill').textContent = `🔥 Chuỗi ${stu.streak?.count || 1} ngày`;
  const syncChip = document.getElementById('homeCloudSyncChip');
  if (syncChip) {
    syncChip.textContent = stu.cloudStateSyncedAt
      ? `☁️ Đồng bộ đa thiết bị: ${new Date(stu.cloudStateSyncedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
      : '☁️ Chọn lớp & tên để đồng bộ mọi máy';
  }
  const dCnt = stu.daily?.count || 0;
  document.getElementById('dailyGoalLbl').textContent = `${Math.min(dCnt, 10)} / 10 hoạt động`;
  document.getElementById('dailyGoalFill').style.width = Math.min(100, dCnt * 10) + '%';

  const visLessons = getVisibleLessons(true);
  const visLessonSet = new Set(visLessons.map(l => l.id));
  let totalQ = 0, solvedQ = 0;
  visLessons.forEach(l => {
    const arr = QUESTIONS_BY_LESSON.get(l.id) || [];
    totalQ += arr.length;
    for (let i = 0; i < arr.length; i++) if (stu.solvedIds[arr[i].id]) solvedQ++;
  });
  const pct = totalQ ? Math.round(solvedQ * 100 / totalQ) : 0;
  const mis = Object.keys(stu.mistakes || {}).length;
  const bestEx = (stu.examHistory || []).length ? Math.max(...stu.examHistory.map(e => Number(e.score || 0))).toFixed(2) : '—';

  document.getElementById('homeKpis').innerHTML = `
    <div class="kpi" style="border-top-color:var(--amber)"><div class="k-lbl">Điểm kinh nghiệm (XP)</div><div class="k-val" style="color:var(--amber)">${stu.xp}</div><div class="k-sub">${getRank(stu.xp)}</div></div>
    <div class="kpi" style="border-top-color:var(--primary)"><div class="k-lbl">Tiến độ Kho ${totalQ} câu</div><div class="k-val">${solvedQ} <span style="font-size:15px; color:var(--muted);">/ ${totalQ}</span></div><div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div></div>
    <div class="kpi" style="border-top-color:var(--danger)"><div class="k-lbl">Sổ tay Câu cần sửa</div><div class="k-val" style="color:var(--danger)">${mis}</div><div class="k-sub">${mis ? 'Bấm Luyện tập để dọn sạch!' : 'Tuyệt vời! Sạch lỗi tồn đọng'}</div></div>
    <div class="kpi" style="border-top-color:var(--emerald)"><div class="k-lbl">Điểm Thi thử cao nhất</div><div class="k-val" style="color:var(--emerald)">${bestEx}</div><div class="k-sub">${(stu.examHistory || []).length} lượt thi đã lưu đám mây</div></div>
  `;

  document.getElementById('lessonMasteryList').innerHTML = visLessons.map(l => {
    const arr = QUESTIONS_BY_LESSON.get(l.id) || [];
    let done = 0;
    for (let i = 0; i < arr.length; i++) if (stu.solvedIds[arr[i].id]) done++;
    const p = arr.length ? Math.round(done * 100 / arr.length) : 0;
    const semTag = l.semester === 'HK2' ? 't-essay' : (l.semester === 'CDLC' ? 't-comp' : 't-mcq');
    return `<div style="margin-bottom:10px;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12.8px;">
        <span style="font-weight:700;"><span class="tag ${semTag}" style="font-size:10px; margin-right:4px;">${esc(l.semester || 'HK1')}</span>${esc(l.name)}</span>
        <div style="display:flex; align-items:center; gap:7px; flex-shrink:0;">
          <span style="color:var(--muted); font-weight:700;">${done}/${arr.length} (${p}%)</span>
          <button class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:11px;" onclick="jumpPracticeLesson('${escJsAttr(l.id)}')">Ôn bài</button>
        </div>
      </div>
      <div class="prog-track"><div class="prog-fill" style="width:${p}%"></div></div>
    </div>`;
  }).join('');
}

function jumpPracticeLesson(lid) {
  mistakeOnlyMode = false; gapFixIds = null;
  goTab('practice');
  const sel = document.getElementById('prLesson');
  if (sel) {
    if (![...sel.options].some(o => o.value === lid)) {
      stu.selectedSemester = 'ALL';
      initPracticeFilters(true);
    }
    sel.value = lid;
  }
  prPage = 1;
  renderPractice();
}

function startSmartStudy() {
  if (Object.keys(stu.mistakes || {}).length > 0) {
    gapFixIds = null; mistakeOnlyMode = true;
    goTab('practice');
    toast('📌 Ưu tiên chinh phục lại các câu trong Sổ tay Sửa lỗi!');
    return;
  }
  const lastEx = (stu.examHistory || [])[stu.examHistory.length - 1];
  if (lastEx?.errCounts) {
    const worstErr = Object.entries(lastEx.errCounts).sort((a,b) => b[1]-a[1])[0];
    if (worstErr && worstErr[1] > 0) {
      const pool = QUESTIONS.filter(q => q.errCode === worstErr[0] && !stu.solvedIds[q.id] && q.type !== 'essay');
      if (pool.length >= 3) {
        gapFixIds = shuffleArr(pool).slice(0, 8).map(q => q.id);
        mistakeOnlyMode = false; prPage = 1;
        goTab('practice');
        toast(`⚡ Gợi ý thích ứng: Luyện 8 câu vá nhóm lỗi ${ERR_LABELS[worstErr[0]]}!`);
        return;
      }
    }
  }
  const vis = getVisibleLessons(true);
  let weakest = vis[0]?.id || 'L1', minP = 2;
  vis.forEach(l => {
    const arr = QUESTIONS_BY_LESSON.get(l.id) || [];
    if (!arr.length) return;
    let d = 0; for (let i = 0; i < arr.length; i++) if (stu.solvedIds[arr[i].id]) d++;
    const p = d / arr.length;
    if (p < minP) { minP = p; weakest = l.id; }
  });
  jumpPracticeLesson(weakest);
  toast('⚡ Hệ thống đề xuất em ôn tiếp chuyên đề còn mới nhất!');
}

/* ==================== 2. CẨM NANG & VOICE AI ==================== */
function openLightbox(imgKey, caption) {
  const src = imgSrc(imgKey);
  if (!src) return;
  document.getElementById('imgLightboxEl').src = src;
  document.getElementById('imgLightboxCap').textContent = caption || '';
  document.getElementById('imgLightbox').classList.add('open');
}
function openLightboxFromEl(el) { if (el) openLightbox(el.dataset.imgkey || '', el.dataset.caption || ''); }
function closeLightbox() { document.getElementById('imgLightbox')?.classList.remove('open'); }

function jumpToGuide(gid) {
  const card = document.getElementById('guide-' + gid);
  if (!card) return;
  card.classList.add('open');
  if (!stu.guideReadIds) stu.guideReadIds = {};
  if (!stu.guideReadIds[gid]) { stu.guideReadIds[gid] = true; saveStu(true); }
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function jumpFlashLesson(lid) {
  goTab('flash');
  document.getElementById('fcSourceFilter').value = 'CORE';
  const sel = document.getElementById('fcLessonFilter');
  if (sel && ![...sel.options].some(o => o.value === lid)) { stu.selectedSemester = 'ALL'; initFlashFilters(true); }
  if (sel) sel.value = lid;
  document.getElementById('fcCatFilter').value = 'ALL';
  document.getElementById('fcStateFilter').value = 'ALL';
  buildFlashDeck();
}

function renderGuides() {
  renderSemesterBar('guideSemesterBar');
  const box = document.getElementById('guidesContainer');
  if (!box) return;
  const sem = stu?.selectedSemester || 'ALL';
  if (box.dataset.built === '1' && box.dataset.sem === sem) return;

  const visIds = new Set(getVisibleLessons(true).map(l => l.id));
  const filtered = STUDY_GUIDES.filter(g => sem === 'ALL' || visIds.has(g.id));
  const jumpBar = document.getElementById('guideJumpBar');
  if (jumpBar) {
    jumpBar.innerHTML = filtered.map(g =>
      `<button class="guide-jump-btn" onclick="jumpToGuide('${escJsAttr(g.id)}')">${g.icon || '📘'} ${esc(g.id)}</button>`
    ).join('');
  }
  if (!filtered.length) {
    box.innerHTML = `<div style="padding:26px; text-align:center; color:var(--muted);">📘 Chưa có bài Cẩm nang nào trong học kì này (Cô giáo có thể thêm mới ngay trong Quản lý GV → CMS → 📖 Cẩm nang).</div>`;
  } else {
    box.innerHTML = filtered.map((g, idx) => {
      const lObj = LESSON_MAP.get(g.id);
      const labForLesson = LABS.find(lb => lb.enabled !== false && lb.lessonId === g.id);
      return `<div class="guide-card ${idx === 0 ? 'open' : ''}" id="guide-${esc(g.id)}">
        <div class="guide-head" onclick="document.getElementById('guide-${escJsAttr(g.id)}').classList.toggle('open')">
          <div>
            <div style="font-weight:800; color:var(--primary); font-size:15px;">${g.icon || '📘'} ${g.title}</div>
            ${lObj?.stemProject ? `<div style="font-size:11.6px; color:var(--muted); margin-top:2px;">🛠️ ${esc(lObj.stemProject)}</div>` : ''}
          </div>
          <div class="btn-row" onclick="event.stopPropagation()">
            ${labForLesson ? `<button class="btn btn-indigo btn-sm" onclick="selectStudioLab('${escJsAttr(labForLesson.id)}'); scrollToEl('labStudioRoot')">🧪 Mở Lab</button>` : ''}
            <button class="btn btn-primary btn-sm" onclick="speakText('${escJsAttr(g.id)}')">🔊 Audio AI</button>
            <button class="btn btn-amber btn-sm" onclick="jumpFlashLesson('${escJsAttr(g.id)}')">🃏 Thẻ 3D</button>
            <button class="btn btn-outline btn-sm" onclick="jumpPracticeLesson('${escJsAttr(g.id)}')">🎯 Luyện bài</button>
          </div>
        </div>
        <div class="guide-body">
          ${g.hook ? `<div class="guide-hook">✨ ${g.hook}</div>` : ''}
          ${(g.figures && g.figures.length) ? `<div class="fig3d-grid">${g.figures.map(f => `
            <div class="fig3d-card" data-imgkey="${esc(f.key)}" data-caption="${esc(f.caption)}" onclick="openLightboxFromEl(this)">
              <img src="${imgSrc(f.key)}" alt="${esc(f.caption)}" loading="lazy">
              <div class="fig3d-cap"><span>${esc(f.caption)}</span><span style="white-space:nowrap; color:var(--primary); font-weight:800;">🔍 Phóng to</span></div>
            </div>`).join('')}</div>` : ''}
          ${(g.sections || []).map(sec => `<div class="guide-sec"><h4>${sec.heading}</h4><ul>${(sec.items||[]).map(it => `<li>${it}</li>`).join('')}</ul></div>`).join('')}
          ${(g.formulas && g.formulas.length) ? `<div style="margin:12px 0;">
            <div style="font-weight:800; color:var(--primary); font-size:14px; margin-bottom:6px;">📐 Bảng Công thức Cốt lõi &amp; Đơn vị SI</div>
            <div style="overflow-x:auto;"><table class="formula-tbl">
              <thead><tr><th style="width:28%;">Đại lượng / Quy luật</th><th style="width:36%;">Biểu thức chuẩn</th><th>Đơn vị SI &amp; Ghi chú</th></tr></thead>
              <tbody>${g.formulas.map(fm => `<tr><td><b>${fm.name}</b></td><td>${fm.eq}</td><td>${fm.note}</td></tr>`).join('')}</tbody>
            </table></div></div>` : ''}
          ${(g.examples && g.examples.length) ? g.examples.map(ex => `<div class="guide-ex"><b>🧩 ${ex.title}</b><div class="guide-ex-steps">${ex.steps}</div></div>`).join('') : ''}
          ${(g.traps && g.traps.length) ? `<div class="guide-box guide-trap"><b>⚠️ Bẫy hay gặp cần tránh:</b><ul style="margin:4px 0 0 18px; padding:0;">${g.traps.map(t => `<li>${t}</li>`).join('')}</ul></div>` : ''}
          ${g.realworld ? `<div class="guide-box guide-real"><b>🌍 Kết nối thực tiễn &amp; Cảm hứng khoa học:</b> ${g.realworld}</div>` : ''}
        </div>
      </div>`;
    }).join('');
  }
  box.dataset.built = '1';
  box.dataset.sem = sem;
  typeset(box);
}
function toggleAllGuides(open) { document.querySelectorAll('.guide-card').forEach(c => c.classList.toggle('open', open)); }

function physicsToSpeech(txt) {
  return String(txt || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\\vec\{([^}]+)\}/g, 'véc tơ $1 ').replace(/\\overrightarrow\{([^}]+)\}/g, 'véc tơ $1 ')
    .replace(/\\overline\{([^}]+)\}/g, '$1 trung bình ')
    .replace(/\\dfrac\{([^}]+)\}\{([^}]+)\}/g, '$1 chia cho $2 ').replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 chia cho $2 ')
    .replace(/\\sqrt\{([^}]+)\}/g, 'căn bậc hai của $1 ')
    .replace(/\\Delta/g, 'đenta ').replace(/\\delta/g, 'đenta nhỏ ')
    .replace(/\\alpha/g, 'anpha ').replace(/\\beta/g, 'bêta ')
    .replace(/\\mu/g, 'muy ').replace(/\\rho/g, 'rô ').replace(/\\pi/g, 'pi ').replace(/\\Omega/g, 'ôm ')
    .replace(/\\sin/g, 'sin ').replace(/\\cos/g, 'cốt ').replace(/\\tan/g, 'tang ')
    .replace(/\\cdot|\\times/g, ' nhân ').replace(/\\pm/g, ' cộng trừ ')
    .replace(/\\le/g, ' nhỏ hơn hoặc bằng ').replace(/\\ge/g, ' lớn hơn hoặc bằng ')
    .replace(/\\ne/g, ' khác ').replace(/\\approx/g, ' xấp xỉ ').replace(/\\Rightarrow|⇒|→/g, ' suy ra ')
    .replace(/m\/s\^?2|m\/s²/g, 'mét trên giây bình phương').replace(/m\/s/g, 'mét trên giây')
    .replace(/kg\/m\^?3|kg\/m³/g, 'kilôgam trên mét khối').replace(/km\/h/g, 'kilô mét trên giờ')
    .replace(/\$|\{|\}|\\/g, ' ').replace(/\s+/g, ' ').trim();
}
function speakRaw(text, label) {
  if (!('speechSynthesis' in window)) { toast('⚠️ Trình duyệt không hỗ trợ đọc giọng nói.'); return; }
  window.speechSynthesis.cancel();
  const bar = document.getElementById('speechStatusBar');
  const barTxt = document.getElementById('speechStatusText');
  const u = new SpeechSynthesisUtterance(physicsToSpeech(text));
  u.lang = 'vi-VN'; u.rate = parseFloat(document.getElementById('voiceRate')?.value || '1.0');
  const vi = window.speechSynthesis.getVoices().find(v => v.lang.toLowerCase().includes('vi'));
  if (vi) u.voice = vi;
  u.onstart = () => { if (bar && barTxt) { barTxt.textContent = '🔊 Đang đọc: ' + (label || 'Bài giảng AI'); bar.style.display = 'flex'; } };
  u.onend = u.onerror = () => { if (bar) bar.style.display = 'none'; };
  window.speechSynthesis.speak(u);
}
function speakText(gid) {
  const g = STUDY_GUIDES.find(x => x.id === gid);
  if (!g) return;
  stu.audioCount = (stu.audioCount || 0) + 1;
  if (!stu.guideReadIds) stu.guideReadIds = {};
  stu.guideReadIds[gid] = true;
  addXP(10, 'Nghe ôn bài bằng Voice AI');
  speakRaw(g.speech || g.hook || g.title, g.title);
}
function stopSpeech() {
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  const bar = document.getElementById('speechStatusBar');
  if (bar) bar.style.display = 'none';
}

/* ==================== 3. FLASHCARD 3D SRS & PHẢN XẠ 60S ==================== */
const FC_CAT_META = {
  concept:   { label: '📘 Khái niệm & Bản chất', cls: 'cat-concept' },
  formula:   { label: '📐 Công thức & Đơn vị',  cls: 'cat-formula' },
  trap:      { label: '⚠️ Soi bẫy & Phân biệt', cls: 'cat-trap' },
  realworld: { label: '🌍 Hiện tượng & Thực tiễn', cls: 'cat-realworld' }
};

function initFlashFilters(forceRebuild = false) {
  renderSemesterBar('flashSemesterBar');
  const sel = document.getElementById('fcLessonFilter');
  if (!sel) return;
  const vis = getVisibleLessons(true);
  const prev = sel.value || 'ALL';
  if (!sel.options.length || forceRebuild) {
    sel.innerHTML = `<option value="ALL">Tất cả ${vis.length} chuyên đề</option>` +
      vis.map(l => `<option value="${esc(l.id)}">${esc(l.id)} – ${esc(l.name)}</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'ALL';
  }
  const srcSel = document.getElementById('fcSourceFilter');
  if (srcSel && srcSel.options.length >= 2) {
    srcSel.options[0].textContent = `⭐ ${CORE_FLASHCARDS.length} Thẻ Kiến thức Cơ bản`;
    srcSel.options[1].textContent = `📝 ${QUESTIONS.filter(q => q.type === 'mcq').length} Thẻ Trắc nghiệm Mở rộng`;
  }
  document.getElementById('speedBestLbl').textContent = stu.speedBest || 0;
  let sx = 0;
  const sc = document.getElementById('fcScene');
  if (sc && !sc.dataset.swipe) {
    sc.dataset.swipe = '1';
    sc.addEventListener('touchstart', e => { sx = e.changedTouches[0].clientX; }, { passive: true });
    sc.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 55) moveFlash(dx < 0 ? 1 : -1);
    }, { passive: true });
  }
}

function buildFlashDeck() {
  const src = document.getElementById('fcSourceFilter')?.value || 'CORE';
  const lid = document.getElementById('fcLessonFilter')?.value || 'ALL';
  const cat = document.getElementById('fcCatFilter')?.value || 'ALL';
  const st = document.getElementById('fcStateFilter')?.value || 'ALL';
  const catSel = document.getElementById('fcCatFilter');
  if (catSel) catSel.disabled = (src !== 'CORE');
  const visSet = new Set(getVisibleLessons(true).map(l => l.id));

  let base = src === 'CORE'
    ? CORE_FLASHCARDS.filter(c => visSet.has(c.lessonId) && (lid === 'ALL' || c.lessonId === lid) && (cat === 'ALL' || c.cat === cat))
    : QUESTIONS.filter(q => q.type === 'mcq' && visSet.has(q.lessonId) && (lid === 'ALL' || q.lessonId === lid)).map(q => {
        const rev = AnswerVault.revealAfterSubmit(q.id);
        return {
          id: q.id, lessonId: q.lessonId, cat: 'mcq', level: q.level, imgKey: q.imgKey,
          q: esc(q.text), hint: 'Tự nhớ đáp án chuẩn trước khi lật thẻ!',
          a: esc(q.options?.[rev?.correct ?? 0] || ''), explain: esc(q.explain || '')
        };
      });

  const masteredBase = base.filter(c => stu.masteredFlash[c.id]).length;
  const pct = base.length ? Math.round(masteredBase * 100 / base.length) : 0;
  document.getElementById('fcMasteryStat').textContent = `Thông thạo: ${masteredBase} / ${base.length} (${pct}%)`;
  document.getElementById('fcProgFill').style.width = pct + '%';

  const now = Date.now();
  let deck = base;
  if (st === 'DUE') deck = deck.filter(c => !stu.flashSRS?.[c.id] || stu.flashSRS[c.id].nextDue <= now);
  if (st === 'UNMASTERED') deck = deck.filter(c => !stu.masteredFlash[c.id]);
  if (st === 'MASTERED') deck = deck.filter(c => stu.masteredFlash[c.id]);
  flashDeck = deck; flashIdx = 0;
  renderFlashcard();
}
function shuffleFlashDeck() {
  for (let i = flashDeck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [flashDeck[i], flashDeck[j]] = [flashDeck[j], flashDeck[i]];
  }
  flashIdx = 0; renderFlashcard(); toast('🔀 Đã xáo trộn bộ thẻ Flashcard 3D!');
}
function revealFlashHint(e) {
  e.stopPropagation();
  const c = flashDeck[flashIdx];
  const el = document.getElementById('fcHintSlot');
  if (el && c && c.hint) {
    el.innerHTML = `<div style="margin-top:8px; padding:7px 12px; border-radius:9px; background:#FFFBEB; border:1px solid #F59E0B; color:#78350F; font-size:12.8px; font-weight:600;">💡 Gợi ý: ${c.hint}</div>`;
    typeset(el);
  }
}
function renderFlashcard() {
  const cardEl = document.getElementById('fcCardEl');
  if (!cardEl) return;
  cardEl.classList.remove('flipped');
  if (!flashDeck.length) {
    document.getElementById('fcCounter').textContent = 'Không có thẻ nào đến hạn trong bộ lọc này';
    document.getElementById('fcFront').innerHTML = `<div style="margin:auto; text-align:center; color:var(--muted); font-size:15px;">🎉 Tuyệt vời! Không còn thẻ tồn đọng trong bộ lọc này.</div>`;
    document.getElementById('fcBack').innerHTML = '';
    return;
  }
  const c = flashDeck[flashIdx];
  const srs = stu.flashSRS?.[c.id];
  const srsTxt = !srs ? '📘 Mới' : (srs.level === 3 ? '🟢 Thông thạo' : srs.level === 2 ? '🟡 Hơi nhớ' : '🔴 Cần ôn sớm');
  const lName = LESSON_MAP.get(c.lessonId)?.name || c.lessonId;
  const im = imgSrc(c.imgKey);
  const meta = FC_CAT_META[c.cat] || { label: `📝 Trắc nghiệm (${c.level || 'NB'})`, cls: 't-mcq' };

  document.getElementById('fcCounter').textContent = `Thẻ ${flashIdx + 1} / ${flashDeck.length} • ${srsTxt}`;
  document.getElementById('fcFront').innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
      <span class="cat-badge ${meta.cls}">${meta.label}</span>
      <span style="font-size:12px; color:var(--primary); font-weight:700;">${esc(lName)}</span>
    </div>
    <div style="margin:auto 0; text-align:center; padding:10px 0;">
      <div style="font-size:16.5px; font-weight:800; line-height:1.5;">${c.q}</div>
      ${im ? `<div style="margin-top:8px;"><img class="fc-img" loading="lazy" decoding="async" src="${im}" alt="Minh họa 3D">
        <button class="btn btn-ghost btn-sm" style="margin-top:4px; padding:3px 9px; font-size:11px;" data-imgkey="${esc(c.imgKey)}" data-caption="${esc(lName)}" onclick="event.stopPropagation(); openLightboxFromEl(this)">🔍 Phóng to</button></div>` : ''}
      ${c.hint ? `<div id="fcHintSlot"><span class="fc-hint-pill" onclick="revealFlashHint(event)">💡 Xem gợi ý trước khi lật</span></div>` : ''}
    </div>
    <div style="text-align:center; font-size:12px; color:var(--muted);">👆 Chạm vào thẻ (hoặc phím <b>Space</b>) để lật xem đáp án</div>
  `;
  document.getElementById('fcBack').innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center;">
      <span style="font-size:12px; opacity:0.92; font-weight:800;">✅ KIẾN THỨC CHUẨN KHOA HỌC</span>
      <span style="font-size:11.5px; background:rgba(255,255,255,0.2); padding:2px 9px; border-radius:999px;">${esc(c.lessonId)}</span>
    </div>
    <div style="margin:auto 0; padding:10px 0;">
      <div style="font-size:15.5px; font-weight:700; background:rgba(255,255,255,0.14); padding:13px 16px; border-radius:12px; margin-bottom:10px; line-height:1.6;">${c.a}</div>
      ${c.explain ? `<div style="font-size:13.2px; opacity:0.95; line-height:1.55; background:rgba(0,0,0,0.18); padding:9px 13px; border-radius:10px;">💡 <b>Khắc sâu bản chất:</b> ${c.explain}</div>` : ''}
    </div>
    <div style="text-align:center; font-size:12px; opacity:0.88;">Đánh giá SRS: Phím <b>1</b> (Quên) • <b>2</b> (Hơi nhớ) • <b>3</b> (Thông thạo)</div>
  `;
  typeset(cardEl);
}
function flipFlashcard() { document.getElementById('fcCardEl')?.classList.toggle('flipped'); }
function moveFlash(d) {
  if (!flashDeck.length) return;
  flashIdx = (flashIdx + d + flashDeck.length) % flashDeck.length;
  renderFlashcard();
}
function rateFlashSRS(level) {
  if (!flashDeck.length) return;
  const c = flashDeck[flashIdx];
  if (!stu.flashSRS) stu.flashSRS = {};
  const DAY = 86400000;
  if (level === 1) {
    stu.flashSRS[c.id] = { level: 1, nextDue: Date.now() };
    delete stu.masteredFlash[c.id];
    if (flashDeck.length > 3) flashDeck.splice(Math.min(flashDeck.length, flashIdx + 4), 0, c);
    toast('🔴 Hẹn hiện lại thẻ này sau 3 thẻ nữa!');
  } else if (level === 2) {
    stu.flashSRS[c.id] = { level: 2, nextDue: Date.now() + DAY };
    delete stu.masteredFlash[c.id];
    toast('🟡 SRS: Hẹn ôn lại thẻ này vào ngày mai!');
  } else {
    stu.flashSRS[c.id] = { level: 3, nextDue: Date.now() + 3 * DAY };
    if (!stu.masteredFlash[c.id]) addXP(5, 'Thông thạo 1 thẻ Flashcard SRS');
    stu.masteredFlash[c.id] = true;
  }
  saveStu(true);
  const st = document.getElementById('fcStateFilter').value || 'ALL';
  if (st !== 'ALL') buildFlashDeck();
  else { moveFlash(1); }
}
function speakCurrentFlash() {
  if (!flashDeck.length) return;
  const c = flashDeck[flashIdx];
  speakRaw('Câu hỏi: ' + c.q + '. Đáp án chuẩn: ' + c.a + (c.explain ? '. Giải thích: ' + c.explain : ''), 'Flashcard ' + c.lessonId);
}
function setFlashMode(m) {
  clearInterval(speedTimer);
  document.getElementById('fcCardsPanel').style.display = m === 'cards' ? 'block' : 'none';
  document.getElementById('fcSpeedPanel').style.display = m === 'speed' ? 'block' : 'none';
  if (m === 'speed') {
    document.getElementById('speedIntro').style.display = 'block';
    document.getElementById('speedArena').style.display = 'none';
    document.getElementById('speedEnd').style.display = 'none';
  }
}
function startSpeedRecall() {
  speedSec = 60; speedScore = 0; speedCombo = 0;
  const visSet = new Set(getVisibleLessons(true).map(l => l.id));
  speedPool = [...getExamEligibleQuestions(QUESTIONS).filter(q => q.type === 'mcq' && visSet.has(q.lessonId))].sort(() => Math.random() - 0.5);
  if (!speedPool.length) speedPool = [...getExamEligibleQuestions(QUESTIONS).filter(q => q.type === 'mcq')].sort(() => Math.random() - 0.5);
  document.getElementById('speedIntro').style.display = 'none';
  document.getElementById('speedEnd').style.display = 'none';
  document.getElementById('speedArena').style.display = 'block';
  document.getElementById('spScore').textContent = '0';
  document.getElementById('spCombo').textContent = '0';
  document.getElementById('spTimer').textContent = '60';
  nextSpeedQuestion();
  clearInterval(speedTimer);
  speedTimer = setInterval(() => {
    speedSec--; document.getElementById('spTimer').textContent = speedSec;
    if (speedSec <= 0) finishSpeedRecall();
  }, 1000);
}
function nextSpeedQuestion() {
  if (!speedPool.length) speedPool = [...getExamEligibleQuestions(QUESTIONS).filter(q => q.type === 'mcq')].sort(() => Math.random() - 0.5);
  speedCur = speedPool.pop();
  const area = document.getElementById('spQuestionArea');
  const im = imgSrc(speedCur.imgKey);
  area.innerHTML = `
    <div style="font-weight:700; font-size:15px; margin-bottom:8px;">${esc(speedCur.text)}</div>
    ${im ? `<img class="fc-img" loading="lazy" decoding="async" src="${im}">` : ''}
    <div class="opt-grid">${speedCur.options.map((o, i) => `<button class="opt-btn" onclick="answerSpeed(${i}, this)"><b>${'ABCD'[i]}.</b> ${esc(o)}</button>`).join('')}</div>
  `;
  typeset(area);
}
function answerSpeed(idx, btn) {
  if (speedSec <= 0) return;
  const chk = AnswerVault.checkMCQ(speedCur.id, idx);
  if (chk.ok) {
    speedCombo++; const mult = speedCombo >= 6 ? 3 : (speedCombo >= 3 ? 2 : 1);
    speedScore += 10 * mult; stu.solvedIds[speedCur.id] = true; delete stu.mistakes[speedCur.id];
    stu.mistakeTs[speedCur.id] = Date.now(); btn.classList.add('is-right');
  } else {
    speedCombo = 0; stu.mistakes[speedCur.id] = true; stu.mistakeTs[speedCur.id] = Date.now(); btn.classList.add('is-wrong');
  }
  document.getElementById('spScore').textContent = speedScore;
  document.getElementById('spCombo').textContent = speedCombo + (speedCombo >= 3 ? '🔥' : '');
  setTimeout(nextSpeedQuestion, 300);
}
function finishSpeedRecall() {
  clearInterval(speedTimer);
  document.getElementById('speedArena').style.display = 'none';
  const isNewBest = speedScore > (stu.speedBest || 0);
  if (isNewBest) stu.speedBest = speedScore;
  const xpGain = Math.max(10, Math.round(speedScore / 4));
  addXP(xpGain, 'Hoàn thành Phản xạ 60s');
  document.getElementById('speedBestLbl').textContent = stu.speedBest;
  const endEl = document.getElementById('speedEnd');
  endEl.style.display = 'block';
  endEl.innerHTML = `
    <div style="font-size:44px;">${isNewBest ? '🏆' : '⚡'}</div>
    <h3 style="color:var(--primary); margin:6px 0;">Hết giờ! Em đạt ${speedScore} điểm</h3>
    <p style="font-size:14px;">${isNewBest ? '🎉 KỶ LỤC CÁ NHÂN MỚI!' : `Kỷ lục hiện tại: ${stu.speedBest} điểm`} &bull; Thưởng <b>+${xpGain} XP</b>!</p>
    <button class="btn btn-amber" onclick="startSpeedRecall()">🔁 Thử lại ngay</button>
  `;
}

/* ==================== 4. PHÒNG LUYỆN TẬP 1.143+ CÂU & SỔ TAY SỬA LỖI ==================== */
function initPracticeFilters(forceRebuild = false) {
  renderSemesterBar('practiceSemesterBar');
  const sel = document.getElementById('prLesson');
  if (!sel) return;
  const vis = getVisibleLessons(true);
  const visSet = new Set(vis.map(l => l.id));
  const visQ = QUESTIONS.filter(q => visSet.has(q.lessonId));
  const prev = sel.value || 'ALL';
  if (!sel.options.length || forceRebuild) {
    sel.innerHTML = `<option value="ALL">Tất cả ${vis.length} chuyên đề (${visQ.length} câu)</option>` +
      vis.map(l => `<option value="${esc(l.id)}">${esc(l.id)} – ${esc(l.name)} (${(QUESTIONS_BY_LESSON.get(l.id)||[]).length})</option>`).join('');
    sel.value = [...sel.options].some(o => o.value === prev) ? prev : 'ALL';
  }
  const tSel = document.getElementById('prType');
  if (tSel && tSel.options.length >= 5) {
    tSel.options[0].textContent = `Tất cả 4 dạng (${visQ.length})`;
    tSel.options[1].textContent = `Phần I – Trắc nghiệm 4 lựa chọn (${visQ.filter(q=>q.type==='mcq').length})`;
    tSel.options[2].textContent = `Phần II – Đúng / Sai 4 ý (${visQ.filter(q=>q.type==='tf').length})`;
    tSel.options[3].textContent = `Phần III – Trả lời ngắn 4 kí tự (${visQ.filter(q=>q.type==='sa').length})`;
    tSel.options[4].textContent = `Phần IV – Tự luận 3 tầng + Rubric (${visQ.filter(q=>q.type==='essay').length})`;
  }
}
function toggleMistakeVaultMode() { gapFixIds = null; mistakeOnlyMode = !mistakeOnlyMode; prPage = 1; renderPractice(); }
function resetPracticeFilters() {
  mistakeOnlyMode = false; gapFixIds = null;
  document.getElementById('prLesson').value = 'ALL';
  document.getElementById('prType').value = 'ALL';
  document.getElementById('prLevel').value = 'ALL';
  document.getElementById('prSearch').value = '';
  prPage = 1; renderPractice();
}
function launchGapFixer(weakLessonIds) {
  const pool = QUESTIONS.filter(q => weakLessonIds.includes(q.lessonId) && q.type !== 'essay');
  const picked = shuffleArr(pool).slice(0, 10).map(q => q.id);
  if (!picked.length) { toast('🎉 Em không có lỗ hổng nào cần vá!'); return; }
  gapFixIds = picked; mistakeOnlyMode = false; prPage = 1;
  goTab('practice');
  toast(`🎯 Đã rút 10 câu vá lỗ hổng từ chuyên đề yếu (${weakLessonIds.join(', ')})!`);
}
function checkSaLenHint(inp, warnId) {
  const w = document.getElementById(warnId);
  if (w) w.style.display = inp.value.trim().replace(/\s+/g, '').length > 4 ? 'block' : 'none';
}

function renderPractice() {
  const btnM = document.getElementById('btnMistakeOnly');
  if (btnM) {
    const misCnt = Object.keys(stu.mistakes || {}).length;
    btnM.className = mistakeOnlyMode ? 'btn btn-amber btn-sm' : 'btn btn-danger btn-sm';
    btnM.innerHTML = mistakeOnlyMode ? `📌 Đang mở Sổ tay Sửa lỗi (${misCnt}) – Thoát` : `📌 Sổ tay Sửa lỗi (${misCnt})`;
  }
  const fl = document.getElementById('prLesson')?.value || 'ALL';
  const ft = document.getElementById('prType')?.value || 'ALL';
  const fv = document.getElementById('prLevel')?.value || 'ALL';
  const kw = (document.getElementById('prSearch')?.value || '').trim().toLowerCase();
  const visSet = new Set(getVisibleLessons(true).map(l => l.id));

  const baseList = (fl !== 'ALL' && !gapFixIds && !mistakeOnlyMode)
    ? (QUESTIONS_BY_LESSON.get(fl) || [])
    : QUESTIONS;

  const list = baseList.filter(q => {
    if (gapFixIds) return gapFixIds.includes(q.id);
    if (mistakeOnlyMode && !stu.mistakes[q.id]) return false;
    if (!mistakeOnlyMode && fl === 'ALL' && !visSet.has(q.lessonId)) return false;
    if (fl !== 'ALL' && q.lessonId !== fl) return false;
    if (ft !== 'ALL' && q.type !== ft) return false;
    if (fv !== 'ALL') {
      if (['NL1','NL2','NL3'].includes(fv) && q.comp !== fv) return false;
      if (['NB','TH','VD'].includes(fv) && q.level !== fv) return false;
    }
    if (kw && !(q.text + ' ' + (q.tag||'') + ' ' + (q.explain||'')).toLowerCase().includes(kw)) return false;
    return true;
  });

  const totPg = Math.max(1, Math.ceil(list.length / PR_PER_PAGE));
  if (prPage > totPg) prPage = totPg;
  const start = (prPage - 1) * PR_PER_PAGE;
  const slice = list.slice(start, start + PR_PER_PAGE);

  document.getElementById('prSummaryBar').textContent = gapFixIds
    ? `🎯 CHẾ ĐỘ VÁ LỖ HỔNG: Đang luyện ${list.length} câu nhắm đúng lỗi sai.`
    : mistakeOnlyMode
      ? `📌 Sổ tay Sửa lỗi: còn ${list.length} câu cần chinh phục lại (làm đúng sẽ tự động gỡ khỏi sổ tay +15 XP!)`
      : `Đang hiển thị ${slice.length} / ${list.length} câu hỏi (Trang ${prPage}/${totPg})`;

  const nowTs = Date.now();
  const cont = document.getElementById('practiceList');
  if (!slice.length) {
    cont.innerHTML = `<div style="text-align:center; padding:36px; color:var(--muted);">${mistakeOnlyMode ? '🎉 Tuyệt vời! Sổ tay Sửa lỗi đang trống sạch bóng!' : 'Không có câu hỏi nào khớp bộ lọc.'}</div>`;
  } else {
    const tLbl = { mcq:'Phần I • TN', tf:'Phần II • Đ/S', sa:'Phần III • TLN', essay:'Phần IV • Tự luận' };
    cont.innerHTML = slice.map((q, i) => {
      prShownAt[q.id] = nowTs;
      const n = start + i + 1;
      const im = imgSrc(q.imgKey);
      const lName = LESSON_MAP.get(q.lessonId)?.name || q.lessonId;
      const solvedBadge = stu.solvedIds[q.id] ? `<span class="tag t-essay">✅ Đã chinh phục</span>` : '';
      const misBadge = stu.mistakes[q.id] ? `<span class="tag t-VD">📌 Cần sửa</span>` : '';

      let interHtml = '';
      if (q.type === 'mcq') {
        interHtml = `<div class="opt-grid" id="pr-opts-${esc(q.id)}">
          ${(q.options||[]).map((o, oi) => `<button class="opt-btn" onclick="checkPrMCQ('${escJsAttr(q.id)}', ${oi})"><b>${'ABCD'[oi]}.</b> ${esc(o)}</button>`).join('')}
        </div><div id="pr-fb-${esc(q.id)}"></div>`;
      } else if (q.type === 'tf') {
        interHtml = `<div id="pr-tf-${esc(q.id)}">
          ${(q.statements||[]).map((st, si) => `<div class="tf-row">
            <div style="flex:1;"><b>${'abcd'[si]})</b> ${esc(st)}</div>
            <div class="tf-btn-grp">
              <button class="tf-choice" data-q="${esc(q.id)}" data-s="${si}" data-v="1" onclick="pickPrTF(this)">Đúng</button>
              <button class="tf-choice" data-q="${esc(q.id)}" data-s="${si}" data-v="0" onclick="pickPrTF(this)">Sai</button>
            </div>
          </div>`).join('')}
          <div style="margin-top:9px;"><button class="btn btn-primary btn-sm" id="pr-tf-btn-${esc(q.id)}" onclick="checkPrTF('${escJsAttr(q.id)}')">✅ Kiểm tra 4 ý</button></div>
        </div><div id="pr-fb-${esc(q.id)}"></div>`;
      } else if (q.type === 'sa') {
        interHtml = `<div style="display:flex; gap:8px; align-items:center; margin-top:10px; flex-wrap:wrap;">
          <input type="text" id="pr-sa-${esc(q.id)}" placeholder="Nhập đáp số (VD: 12,5)" style="max-width:190px;" oninput="checkSaLenHint(this,'pr-saw-${esc(q.id)}')" onkeydown="if(event.key==='Enter') checkPrSA('${escJsAttr(q.id)}')">
          <button class="btn btn-primary btn-sm" id="pr-sa-btn-${esc(q.id)}" onclick="checkPrSA('${escJsAttr(q.id)}')">✅ Kiểm tra đáp số</button>
        </div>
        <div class="sa-len-warn" id="pr-saw-${esc(q.id)}">⚠️ Đáp số Trả lời ngắn chuẩn CV 7991 tối đa 4 kí tự.</div>
        <div id="pr-fb-${esc(q.id)}"></div>`;
      } else if (q.type === 'essay') {
        const sim = imgSrc(q.solImgKey);
        const h1 = q.hints?.[0] || q.rubric?.[0]?.desc || 'Bước 1: Chọn hệ trục tọa độ Oxy tối ưu và vẽ sơ đồ các vectơ lực / chuyển động thành phần.';
        const h2 = q.hints?.[1] || q.rubric?.[1]?.desc || 'Bước 2: Viết phương trình Vật lí cốt lõi rồi thay số chuẩn đơn vị SI.';
        interHtml = `
          <textarea rows="2" placeholder="Viết nhanh hướng giải / nháp công thức của em vào đây trước khi mở gợi ý..." style="margin-top:9px;"></textarea>
          <div class="btn-row" style="margin-top:8px;">
            <button class="btn btn-outline btn-sm" onclick="revealScaffold('pr-h1-${escJsAttr(q.id)}')">🧭 Gợi ý 1</button>
            <button class="btn btn-amber btn-sm" onclick="revealScaffold('pr-h2-${escJsAttr(q.id)}')">📐 Gợi ý 2</button>
            <button class="btn btn-primary btn-sm" onclick="revealScaffold('pr-sol-${escJsAttr(q.id)}')">⚖️ Mở lời giải &amp; Tự chấm Rubric</button>
          </div>
          <div id="pr-h1-${esc(q.id)}" class="hint-box" style="display:none;"><b>🧭 Tầng 1:</b> ${esc(h1)}</div>
          <div id="pr-h2-${esc(q.id)}" class="hint-box" style="display:none; background:var(--indigo-soft); border-left-color:var(--indigo);"><b>📐 Tầng 2:</b> ${esc(h2)}</div>
          <div id="pr-sol-${esc(q.id)}" style="display:none; margin-top:10px; background:var(--emerald-soft); border:1.5px solid var(--emerald); border-radius:11px; padding:12px 14px;">
            <strong style="color:var(--primary); font-size:13.5px;">⚖️ Biểu điểm Rubric (${Number(q.points||1).toFixed(2)}đ):</strong>
            <div style="margin:8px 0;">${(q.rubric||[]).map(r => `<label style="display:flex; gap:8px; align-items:flex-start; font-size:13.3px; margin:5px 0; cursor:pointer;">
              <input type="checkbox" class="pr-rub-${esc(q.id)}" data-pts="${r.pts}" onchange="calcPrEssay('${escJsAttr(q.id)}')">
              <span><b style="color:var(--primary);">[+${r.pts}đ]</b> ${esc(r.desc)}</span></label>`).join('')}</div>
            ${q.solution ? `<details style="margin-top:6px;"><summary style="font-size:12.5px; font-weight:700; cursor:pointer; color:var(--primary);">📄 Xem lời giải chi tiết</summary><div style="white-space:pre-line; font-size:13px; margin-top:6px;">${esc(q.solution)}</div></details>` : ''}
            ${sim ? `<div style="margin-top:8px;"><img class="q-img" loading="lazy" decoding="async" src="${sim}" onclick="openLightbox('${escJsAttr(q.solImgKey)}','Hình hướng dẫn giải')"></div>` : ''}
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:8px; border-top:1px dashed var(--emerald); padding-top:8px; flex-wrap:wrap; gap:8px;">
              <span style="font-weight:800; color:var(--primary);">Điểm tự chấm: <span id="pr-escore-${esc(q.id)}">0.00</span> / ${(q.points||1).toFixed(2)}đ</span>
              <button class="btn btn-emerald btn-sm" onclick="confirmPrEssay('${escJsAttr(q.id)}')">✅ Xác nhận đã ôn xong (+20 XP)</button>
            </div>
          </div>`;
      }
      return `<div class="q-box">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:7px;">
          <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
            <strong style="color:var(--primary);">Câu #${n}</strong>
            <span class="tag t-${q.type}">${tLbl[q.type]}</span>
            <span class="tag t-${q.level}">${q.level}</span>
            <span class="tag t-comp">${q.comp || 'NL1'}</span>
            <span class="tag t-err" title="${ERR_LABELS[q.errCode]||''}">${q.errCode || 'L1'}</span>
            ${solvedBadge} ${misBadge}
          </div>
          <span style="font-size:11.8px; color:var(--muted); font-weight:600;">${esc(lName)}</span>
        </div>
        <div style="font-size:14.6px; white-space:pre-line;">${esc(q.text)}</div>
        ${im ? `<img class="q-img" loading="lazy" decoding="async" src="${im}" alt="Minh họa" onclick="openLightbox('${escJsAttr(q.imgKey)}','${escJsAttr(q.caption||q.tag)}')">` : ''}
        ${interHtml}
      </div>`;
    }).join('');
  }
  const pg = document.getElementById('practicePager');
  if (totPg <= 1) pg.innerHTML = '';
  else {
    let h = `<button class="pg-btn" ${prPage<=1?'disabled':''} onclick="prPage--; renderPractice(); window.scrollTo(0,180)">◀ Trước</button>`;
    for (let p = 1; p <= totPg; p++) {
      if (p === 1 || p === totPg || Math.abs(p - prPage) <= 2) h += `<button class="pg-btn ${p===prPage?'active':''}" onclick="prPage=${p}; renderPractice(); window.scrollTo(0,180)">${p}</button>`;
      else if (Math.abs(p - prPage) === 3) h += `<span>...</span>`;
    }
    h += `<button class="pg-btn" ${prPage>=totPg?'disabled':''} onclick="prPage++; renderPractice(); window.scrollTo(0,180)">Sau ▶</button>`;
    pg.innerHTML = h;
  }
  typeset(cont);
}

function revealScaffold(elId) { const el = document.getElementById(elId); if (el) { el.style.display = 'block'; typeset(el); } }
function recordOutcome(q, ok) {
  checkPracticeIntegrity(q, ok);
  if (!stu.mistakeTs) stu.mistakeTs = {};
  stu.mistakeTs[q.id] = Date.now();
  if (ok) {
    const wasMistake = !!stu.mistakes[q.id];
    delete stu.mistakes[q.id];
    if (!stu.solvedIds[q.id]) {
      stu.solvedIds[q.id] = true;
      addXP(wasMistake ? 15 : 10, wasMistake ? 'Chinh phục thành công lỗi sai!' : 'Trả lời chính xác!');
    } else if (wasMistake) addXP(15, 'Chinh phục thành công lỗi sai!');
    else saveStu(true);
  } else {
    stu.mistakes[q.id] = true;
    saveStu(true);
  }
}
function checkPrMCQ(qid, chosen) {
  const q = QUESTION_MAP.get(qid); if (!q) return;
  const chk = AnswerVault.checkMCQ(qid, chosen);
  document.querySelectorAll(`#pr-opts-${qid} .opt-btn`).forEach((b, i) => {
    b.disabled = true;
    if (i === chk.correctIdx) b.classList.add('is-right');
    else if (i === chosen) b.classList.add('is-wrong');
  });
  recordOutcome(q, chk.ok);
  const fb = document.getElementById('pr-fb-' + qid);
  fb.innerHTML = `<div class="explain-box" style="border-left-color:${chk.ok?'var(--emerald)':'var(--danger)'}; background:${chk.ok?'var(--emerald-soft)':'var(--danger-soft)'};">
    <b>${chk.ok ? '🎉 Chính xác!' : `❌ Chưa đúng (Đáp án ${'ABCD'[chk.correctIdx]} • Bẫy ${ERR_LABELS[q.errCode]||q.errCode}). Đã lưu vào Sổ tay Sửa lỗi!`}</b>\n${esc(q.explain || '')}
  </div>`;
  typeset(fb);
}
function pickPrTF(btn) {
  const qid = btn.dataset.q, s = btn.dataset.s, v = btn.dataset.v;
  document.querySelectorAll(`.tf-choice[data-q="${qid}"][data-s="${s}"]`).forEach(b => b.classList.remove('active-t','active-f'));
  btn.classList.add(v === '1' ? 'active-t' : 'active-f');
}
function checkPrTF(qid) {
  const q = QUESTION_MAP.get(qid); if (!q) return;
  const picks = [0,1,2,3].map(s => {
    const actT = document.querySelector(`.tf-choice[data-q="${qid}"][data-s="${s}"].active-t`);
    const actF = document.querySelector(`.tf-choice[data-q="${qid}"][data-s="${s}"].active-f`);
    return actT ? true : (actF ? false : null);
  });
  const chk = AnswerVault.checkTF(qid, picks);
  document.querySelectorAll(`.tf-choice[data-q="${qid}"]`).forEach(b => b.disabled = true);
  const btn = document.getElementById('pr-tf-btn-' + qid); if (btn) btn.disabled = true;
  const pts = [0, 0.1, 0.25, 0.5, 1.0][chk.count];
  recordOutcome(q, chk.ok);
  const fb = document.getElementById('pr-fb-' + qid);
  fb.innerHTML = `<div class="explain-box"><b>📊 Em đúng ${chk.count}/4 ý (${pts}đ chuẩn CV 7991)</b> — Đáp án: ${chk.answers.map((a,i)=>`${'abcd'[i]}) ${a?'Đúng':'Sai'}`).join(' | ')}\n${esc(q.explain || '')}</div>`;
  typeset(fb);
}
function checkPrSA(qid) {
  const q = QUESTION_MAP.get(qid); if (!q) return;
  const inp = document.getElementById('pr-sa-' + qid);
  if (!inp.value.trim()) { toast('⚠️ Em hãy nhập đáp số trước khi kiểm tra!'); return; }
  const chk = AnswerVault.checkSA(qid, inp.value);
  inp.disabled = true;
  const btn = document.getElementById('pr-sa-btn-' + qid); if (btn) btn.disabled = true;
  recordOutcome(q, chk.ok);
  const fb = document.getElementById('pr-fb-' + qid);
  fb.innerHTML = `<div class="explain-box" style="border-left-color:${chk.ok?'var(--emerald)':'var(--danger)'}; background:${chk.ok?'var(--emerald-soft)':'var(--danger-soft)'};">
    <b>${chk.ok ? '🎉 Chính xác tuyệt đối!' : `❌ Chưa khớp (Đáp số đúng: ${esc(chk.answer)}). Đã lưu vào Sổ tay Sửa lỗi!`}</b>\n${esc(q.explain || '')}
  </div>`;
  typeset(fb);
}
function calcPrEssay(qid) {
  let sum = 0;
  document.querySelectorAll(`.pr-rub-${qid}:checked`).forEach(cb => sum += parseFloat(cb.dataset.pts) || 0);
  document.getElementById('pr-escore-' + qid).textContent = sum.toFixed(2);
}
function confirmPrEssay(qid) {
  const q = QUESTION_MAP.get(qid);
  if (!stu.solvedIds[qid]) {
    stu.solvedIds[qid] = true; delete stu.mistakes[qid];
    if (!stu.mistakeTs) stu.mistakeTs = {};
    stu.mistakeTs[qid] = Date.now();
    if (q) checkPracticeIntegrity(q, true);
    addXP(20, 'Hoàn thành Tự luận & Tự chấm Rubric!');
  } else toast('✅ Đã ghi nhận lượt ôn tập bài tự luận!');
}

/* ==================== 5. TAB THÀNH TÍCH, LỊCH NHIỆT 28 NGÀY & CHỨNG NHẬN ==================== */
function renderStreakHeatmap28() {
  const box = document.getElementById('streakHeatmap28');
  if (!box) return;
  const set = new Set(stu.activeDates || []);
  const td = todayStr();
  set.add(td);
  const cells = [];
  const base = new Date(td + 'T12:00:00');
  for (let offset = 27; offset >= 0; offset--) {
    const d = new Date(base.getTime() - offset * 86400000);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const active = set.has(iso);
    const isToday = iso === td;
    const lbl = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    cells.push(`<div class="streak-cell ${active ? 'active' : ''} ${isToday ? 'today' : ''}" title="${lbl}: ${active ? 'Đã học trên Web App' : 'Nghỉ'}">${d.getDate()}</div>`);
  }
  box.innerHTML = cells.join('');
}

function renderProgress() {
  renderStreakHeatmap28();
  const histAll = stu.examHistory || [];
  const filterMode = document.getElementById('progHistFilter')?.value || 'ALL';
  const hist = histAll.filter(h => {
    if (filterMode === 'ASSIGN') return !!(h.assignId || h.matrixId);
    if (filterMode === 'FREE') return !(h.assignId || h.matrixId);
    return true;
  });

  if (typeof Chart !== 'undefined') {
    if (progChart) progChart.destroy();
    progChart = new Chart(document.getElementById('progLineChart'), {
      type: 'line',
      data: {
        labels: histAll.length ? histAll.map((_, i) => `Lần ${i+1}`) : ['Chưa thi'],
        datasets: [{ label: 'Điểm Thi thử (/10)', data: histAll.length ? histAll.map(h => Number(h.score || 0)) : [0], borderColor: '#00695C', backgroundColor: 'rgba(0,105,92,0.16)', fill: true, tension: 0.3, pointRadius: 5, pointBackgroundColor: '#D97706' }]
      },
      options: { scales: { y: { beginAtZero: true, max: 10 } } }
    });

    const cTot = { NL1:0, NL2:0, NL3:0 }, cOk = { NL1:0, NL2:0, NL3:0 };
    QUESTIONS.forEach(q => { const c = q.comp||'NL1'; cTot[c]++; if (stu.solvedIds[q.id]) cOk[c]++; });
    const pNL = ['NL1','NL2','NL3'].map(k => cTot[k] ? Math.round(cOk[k]*100/cTot[k]) : 0);
    if (radarChart) radarChart.destroy();
    radarChart = new Chart(document.getElementById('progRadarChart'), {
      type: 'radar',
      data: {
        labels: ['NL1: Nhận thức', 'NL2: Tìm hiểu TN', 'NL3: Vận dụng'],
        datasets: [{ label: `% Thành thạo (${QUESTIONS.length} câu)`, data: pNL, backgroundColor: 'rgba(217,119,6,0.2)', borderColor: '#D97706', pointBackgroundColor: '#004D40', pointRadius: 4 }]
      },
      options: { scales: { r: { beginAtZero: true, max: 100 } } }
    });
    document.getElementById('progCompSummary').innerHTML = `NL1: <b>${pNL[0]}%</b> &bull; NL2: <b>${pNL[1]}%</b> &bull; NL3: <b>${pNL[2]}%</b>`;
  }

  document.getElementById('examHistoryList').innerHTML = hist.length
    ? hist.slice().reverse().slice(0, 20).map(h => {
        const stBadge = h.reviewStatus === 'REVIEWED'
          ? `<span class="tag status-chip-done">✅ GV đã chấm lại</span>`
          : (h.reviewStatus === 'AI_GRADED_PENDING_TEACHER'
            ? `<span class="tag status-chip-ai">🤖 AI chấm tạm • Chờ GV</span>`
            : (h.reviewStatus === 'PENDING_TEACHER' ? `<span class="tag status-chip-pending">⏳ Chờ GV chấm TL</span>` : ''));
        const syncBadge = h.cloudSynced === true
          ? `<span class="tag t-essay">☁️ Đã lưu GV${h.studentClass ? ' (' + esc(h.studentClass) + ')' : ''}</span>`
          : (h.cloudSynced === false ? `<span class="tag t-VD">⚠️ Chưa lên GV</span>` : `<span class="tag t-err">☁️ Lưu máy</span>`);
        const canResubEs = (typeof isHistoryEssayResubmitAllowed === 'function') && isHistoryEssayResubmitAllowed(h);
        const resubChip = h.essayResubmitCount > 0 ? `<span class="resub-badge">🔁 Đã nộp lại TL (lần ${h.essayResubmitCount})</span>` : '';
        return `<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding:8px 0; border-bottom:1px dashed var(--border);">
          <div>
            <b>${esc(String(h.title || '').slice(0, 48))}</b> ${h.examCode ? `<span class="tag t-comp" style="font-size:10.5px;">${esc(h.examCode)}</span>` : ''}
            <small style="color:var(--muted);">(${esc(h.date || '')})</small>
            <div style="margin-top:3px; display:flex; gap:5px; align-items:center; flex-wrap:wrap;">${syncBadge} ${stBadge} ${resubChip} ${canResubEs ? `<span class="tag t-essay">🔓 GV mở nộp lại TL</span>` : ''} ${h.teacherComment ? `<small style="color:var(--emerald); font-weight:700;">💬 Có nhận xét của cô!</small>` : ''}</div>
          </div>
          <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
            <b style="color:var(--primary); font-size:14.5px; margin-right:3px;">${Number(h.score||0).toFixed(2)} đ</b>
            <button class="btn btn-primary btn-sm" style="padding:2px 9px; font-size:11.2px;" onclick="openExamReviewMode('${escJsAttr(h.id)}')" title="Xem lại trọn vẹn đề thi, câu đã chọn, đáp án & ảnh bút chấm đỏ">👁️ Xem lại bài</button>
            ${canResubEs ? `<button class="btn btn-amber btn-sm" style="padding:2px 9px; font-size:11.2px;" onclick="openStudentEssayResubmitModal('${escJsAttr(h.id)}')">📷 Nộp lại TL</button>` : ''}
            ${(h.reviewStatus === 'REVIEWED' || h.essayReviews?.length || h.teacherComment)
              ? `<button class="btn btn-outline btn-sm" style="padding:2px 8px; font-size:11px;" onclick="openStudentReviewModal('${escJsAttr(h.id)}')">💬 Nhận xét GV</button>` : ''}
            ${h.cloudSynced === false ? `<button class="btn btn-amber btn-sm" style="padding:2px 8px; font-size:11px;" onclick="resendExamHistoryToCloud('${escJsAttr(h.id)}')">☁️ Gửi lại</button>` : ''}
          </div>
        </div>`;
      }).join('')
    : `<div style="color:var(--muted); text-align:center; padding:14px;">Chưa có lịch sử thi thử khớp bộ lọc.</div>`;

  let solved = 0;
  QUESTIONS.forEach(q => { if (stu.solvedIds[q.id]) solved++; });
  const bestEx = histAll.length ? Math.max(...histAll.map(e => Number(e.score || 0))) : 0;
  const labCnt = Object.keys(stu.labExplored || {}).length;
  const badges = [
    { ico:'🌱', name:'Bước chân đầu tiên', desc:'Đạt 50 XP', ok: stu.xp >= 50 },
    { ico:'🔥', name:'Kỷ luật Bền bỉ', desc:'Chuỗi ≥ 3 ngày học', ok: (stu.streak?.count||1) >= 3 },
    { ico:'🧪', name:'Nhà thực nghiệm', desc:'Khám phá ≥ 2 Phòng Lab', ok: labCnt >= 2 },
    { ico:'🃏', name:'Trí nhớ SRS', desc:'Thuộc ≥ 15 Flashcard', ok: Object.keys(stu.masteredFlash||{}).length >= 15 },
    { ico:'⚡', name:'Tia chớp 60 giây', desc:'Đạt ≥ 100đ Phản xạ', ok: (stu.speedBest||0) >= 100 },
    { ico:'🧭', name:'Chinh phục 100 câu', desc:'Làm đúng ≥ 100 câu', ok: solved >= 100 },
    { ico:'🏅', name:'Ngôi sao Điểm Giỏi', desc:'Đạt ≥ 8,0 điểm thi thử', ok: bestEx >= 8 },
    { ico:'👑', name:'Huyền thoại VL10', desc:'Đạt ≥ 1500 XP', ok: stu.xp >= 1500 }
  ];
  document.getElementById('badgesGrid').innerHTML = badges.map(b => `
    <div class="badge-tile ${b.ok?'unlocked':''}">
      <div class="badge-ico">${b.ico}</div>
      <div style="font-size:12px; font-weight:800; color:var(--primary);">${b.name}</div>
      <div style="font-size:11px; color:var(--muted);">${b.desc}</div>
    </div>
  `).join('');

  document.getElementById('certStudentName').textContent = stu.name || 'Học sinh Vật lí 10';
  document.getElementById('certClass').textContent = stu.cls || '—';
  document.getElementById('certRank').textContent = getRank(stu.xp);
  document.getElementById('certStreak').textContent = `🔥 ${stu.streak?.count || 1} ngày`;
  document.getElementById('certXp').textContent = stu.xp;
  document.getElementById('certSolved').textContent = `${solved} / ${QUESTIONS.length}`;
  document.getElementById('certBestExam').textContent = bestEx.toFixed(2);
  document.getElementById('certBestSpeed').textContent = stu.speedBest || 0;
  document.getElementById('certDate').textContent = new Date().toLocaleDateString('vi-VN');
  document.getElementById('certVerifyCode').textContent = computeVerifyCode();
}

async function downloadCertificatePNG() {
  const node = document.getElementById('certNode');
  if (!node || typeof html2canvas === 'undefined') { toast('⚠️ Không thể xuất PNG lúc này!'); return; }
  const canvas = await html2canvas(node, { scale: 2, backgroundColor: '#FDFBF7' });
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `Chung_Nhan_VL10_${slugKey(stu.name||'HocSinh')}_${computeVerifyCode()}.png`;
  a.click();
  toast('🎓 Đã tải Giấy Chứng Nhận PNG kèm Mã xác thực!');
}
function exportProgressJSON() {
  const blob = new Blob([JSON.stringify(stu, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `Tien_do_Vat_Li_10_${slugKey(stu.name||'HS')}.json`; a.click();
}
function importProgressJSON(ev) {
  const f = ev.target.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = e => {
    try { stu = { ...stu, ...JSON.parse(e.target.result) }; saveStu(true); renderHome(); renderProgress(); toast('✅ Đã khôi phục tiến độ tự học!'); }
    catch { toast('❌ Tệp sao lưu không hợp lệ!'); }
  };
  r.readAsText(f);
}