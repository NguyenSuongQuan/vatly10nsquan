/* ==================== VAT LI 10 MASTER PROMAX v8.3 ====================
 * 1) Phá cache tự động teacher-app.js?v=8.3 trên mọi trình duyệt
 * 2) Cô lập hồ sơ học sinh cục bộ (_ownerKey) + nút "🧹 Đổi HS" (chống dính dữ liệu khi đổi HS trên cùng máy)
 * 3) Nâng cấp giao diện Lịch nhiệt 28 ngày (Tab 🏆 Thành tích) thành Bảng Động lực & Chuỗi Kỷ luật ProMax
 *    (Khắc phục triệt để lỗi xếp dọc 6..26 khi thiếu CSS, bố cục 2 cột truyền cảm hứng chuẩn Xanh cổ vịt - Vàng hổ phách)
 */

/* 1. Ép tải teacher-app.js?v=8.3 để phá sạch cache cũ trên mọi trình duyệt */
loadTeacherModule = function() {
  if (typeof window.initTeacherTab === 'function') return Promise.resolve(true);
  if (_teacherModulePromise) return _teacherModulePromise;
  toast('⏳ Đang mở mô-đun Quản lý Giáo viên v8.3...');
  _teacherModulePromise = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = './assets/js/teacher-app.js?v=8.3';
    sc.onload = () => resolve(true);
    sc.onerror = () => {
      _teacherModulePromise = null;
      toast('❌ Không tải được assets/js/teacher-app.js! Cô kiểm tra lại tệp trên GitHub/Netlify nhé.');
      reject(new Error('Load teacher-app failed'));
    };
    document.body.appendChild(sc);
  });
  return _teacherModulePromise;
};

/* 2. Quản lí khóa chủ sở hữu cục bộ (_ownerKey) — Chấm dứt 100% lỗi dính dữ liệu khi đổi HS trên cùng máy */
function computeLocalOwnerKey(cls, name) {
  const c = normClassKey(cls || '');
  const n = formatVietnameseName(name || '');
  if (!c || !n || n.split(/\s+/).length < 2) return '';
  return `${c}|${rosterNameHash(c, n)}`;
}

function resetLocalStudentProgress(newName, newCls, verifiedStt = null) {
  const td = todayStr();
  const keepDark = !!stu.dark;
  const keepSem = stu.selectedSemester || 'ALL';
  if (_profileSyncTimer) { clearTimeout(_profileSyncTimer); _profileSyncTimer = null; }
  if (_stateSyncTimer) { clearTimeout(_stateSyncTimer); _stateSyncTimer = null; }
  _profileSyncDirty = false;
  _stateSyncDirty = false;
  _lastHydratedKey = '';
  CLOUD_EXAM_DRAFTS = {};

  try { localStorage.removeItem(EXAM_SAVE_KEY); } catch {}
  if (typeof VL10_IDB !== 'undefined') VL10_IDB.del('exam_autosave_photos');

  const cleanCls = normClassKey(newCls || '');
  const cleanName = formatVietnameseName(newName || '');
  stu = {
    name: cleanName,
    cls: cleanCls,
    _ownerKey: computeLocalOwnerKey(cleanCls, cleanName),
    xp: 0,
    solvedIds: {},
    mistakes: {},
    mistakeTs: {},
    masteredFlash: {},
    flashSRS: {},
    speedBest: 0,
    examHistory: [],
    audioCount: 0,
    streak: { count: 1, lastDate: td },
    activeDates: [td],
    daily: { date: td, count: 0, labHits: 0 },
    labExplored: {},
    guideReadIds: {},
    selectedSemester: keepSem,
    dark: keepDark,
    profileLocked: false,
    verifiedStt: verifiedStt || null,
    cloudStateSyncedAt: '',
    integrity: { events: [], tamperCount: 0, fastRightStreak: 0, solveTimestamps: [], xpPausedUntil: 0 },
    _seal: ''
  };
  saveStu(false);
  updateMistakeBadges();
}

async function cleanSwitchStudentOnThisDevice() {
  const ok = await uiConfirm(
    'Xóa sạch dữ liệu tạm trên trình duyệt này để đăng nhập bằng một học sinh khác?\n\n(Dữ liệu đã đồng bộ của học sinh cũ trên Firebase vẫn được bảo toàn 100%.)',
    { title: '🧹 Đổi học sinh / Làm sạch máy này', okText: 'Làm sạch & Đổi HS', cancelText: 'Hủy' }
  );
  if (!ok) return;
  const keepCls = stu.cls || '';
  resetLocalStudentProgress('', keepCls, null);
  _stuManualNameMode = false;
  applyProfileLockUI();
  renderHome();
  renderPublicMatrixExamsLobby();
  if (document.getElementById('view-progress')?.classList.contains('active')) renderProgress();
  toast('🧹 Đã làm sạch máy! Hãy chọn Lớp và Tên học sinh để tải riêng hồ sơ đám mây.');
  document.getElementById('stuNameInput')?.focus();
}

function ensureCleanSwitchButton() {
  const lockBtn = document.getElementById('btnLockProfile');
  if (!lockBtn || document.getElementById('btnCleanSwitchStu')) return;
  const btn = document.createElement('button');
  btn.id = 'btnCleanSwitchStu';
  btn.type = 'button';
  btn.className = 'btn btn-sm';
  btn.style.cssText = 'background:rgba(255,255,255,0.14); color:#FEF3C7; border:1px solid rgba(255,255,255,0.3);';
  btn.title = 'Xóa sạch dữ liệu tạm trên máy này để thử hoặc đổi sang học sinh khác (không mất dữ liệu trên Cloud)';
  btn.textContent = '🧹 Đổi HS';
  btn.onclick = cleanSwitchStudentOnThisDevice;
  lockBtn.insertAdjacentElement('afterend', btn);
}

/* 3. Gộp dữ liệu đám mây an toàn giữ đủ essayDataMeta / examQIds / essayReviews */
mergeStudentStateSafe = function(cloud) {
  if (!cloud || typeof cloud !== 'object') return false;
  stu.xp = Math.max(Number(stu.xp || 0), Number(cloud.xp || 0));
  stu.speedBest = Math.max(Number(stu.speedBest || 0), Number(cloud.speedBest || 0));
  stu.audioCount = Math.max(Number(stu.audioCount || 0), Number(cloud.audioCount || 0));

  (cloud.solvedIds || []).forEach(id => { if (id) stu.solvedIds[id] = true; });
  (cloud.masteredFlash || []).forEach(id => { if (id) stu.masteredFlash[id] = true; });
  (cloud.labExplored || []).forEach(id => { if (id) stu.labExplored[id] = true; });
  (cloud.guideReadIds || []).forEach(id => { if (id) stu.guideReadIds[id] = true; });

  const dateUnion = new Set([...(stu.activeDates || []), ...(cloud.activeDates || [])]);
  const st = recomputeStreakFromActiveDates([...dateUnion]);
  stu.streak = { count: st.count, lastDate: st.lastDate };
  stu.activeDates = st.activeDates;

  const td = todayStr();
  if (cloud.daily && cloud.daily.date === td) {
    if (!stu.daily || stu.daily.date !== td) stu.daily = { ...cloud.daily };
    else {
      stu.daily.count = Math.max(Number(stu.daily.count || 0), Number(cloud.daily.count || 0));
      stu.daily.labHits = Math.max(Number(stu.daily.labHits || 0), Number(cloud.daily.labHits || 0));
    }
  }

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

  Object.entries(cloud.flashSRS || {}).forEach(([cid, pair]) => {
    if (!Array.isArray(pair) || pair.length < 2) return;
    const cDue = Number(pair[1] || 0) * 1000;
    const lObj = stu.flashSRS?.[cid];
    if (!lObj || cDue > Number(lObj.nextDue || 0)) {
      stu.flashSRS[cid] = { level: Number(pair[0] || 1), nextDue: cDue };
    }
  });

  const histMap = new Map();
  (stu.examHistory || []).forEach(h => { if (h && h.id) histMap.set(h.id, h); });
  (cloud.examIndex || []).forEach(ch => {
    if (!ch || !ch.id) return;
    const loc = histMap.get(ch.id);
    if (!loc) {
      histMap.set(ch.id, {
        ...ch,
        essayReviews: Array.isArray(ch.essayReviews) ? ch.essayReviews : [],
        essayDataMeta: Array.isArray(ch.essayDataMeta) ? ch.essayDataMeta : []
      });
    } else {
      const cloudReviewed = ch.reviewStatus === 'REVIEWED';
      const localReviewed = loc.reviewStatus === 'REVIEWED';
      const merged = {
        ...ch,
        ...loc,
        assignId: loc.assignId || ch.assignId || '',
        matrixId: loc.matrixId || ch.matrixId || '',
        hasSnapshot: !!(loc.hasSnapshot || ch.hasSnapshot),
        cloudSynced: !!(loc.cloudSynced || ch.cloudSynced),
        essayDataMeta: (loc.essayDataMeta && loc.essayDataMeta.length) ? loc.essayDataMeta : (ch.essayDataMeta || []),
        essayReviews: (loc.essayReviews && loc.essayReviews.length) ? loc.essayReviews : (ch.essayReviews || []),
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
};

/* 4. Bọc lại pickStudentFromRoster & saveProfile: TỰ XÓA SẠCH DỮ LIỆU CŨ trước khi nạp HS mới */
pickStudentFromRoster = async function(fullName, label, stt, isMasked) {
  closeStudentNamePicker();
  let chosenName = formatVietnameseName(fullName || '');
  if (isMasked || !chosenName) {
    const typed = await uiPrompt(
      `Lớp ${stu.cls} đang bật chế độ bảo mật rút gọn tên (${label}).\nEm hãy gõ đầy đủ Họ và tên thật của mình (STT #${String(stt).padStart(2,'0')}):`,
      '',
      { title: '🛡️ Xác nhận Họ tên đầy đủ', placeholder: 'VD: Nguyễn Văn An' }
    );
    if (!typed || !typed.trim()) return;
    chosenName = formatVietnameseName(typed);
  }

  const cls = normClassKey(stu.cls || '');
  const idxObj = await fetchClassVerifyIndex(cls, false);
  if (idxObj?.pinRequired) {
    const gate = await ensureStudentPinVerified(cls, chosenName, '🔓 Xác thực & Tải hồ sơ của em');
    if (!gate.ok) return;
  }

  const prevKey = stu._ownerKey || computeLocalOwnerKey(stu.cls, stu.name);
  const nextKey = computeLocalOwnerKey(cls, chosenName);
  const switchedPerson = !!(prevKey && nextKey && prevKey !== nextKey);

  if (switchedPerson) {
    resetLocalStudentProgress(chosenName, cls, stt || null);
  } else {
    stu.name = chosenName;
    stu.cls = cls;
    stu._ownerKey = nextKey;
    stu.verifiedStt = stt || null;
  }

  const inp = document.getElementById('stuNameInput');
  if (inp) inp.value = chosenName;
  stu.profileLocked = true;
  saveStu(false);
  applyProfileLockUI();
  renderHome();
  await verifyStudentNameZeroPII(true);
  const gotCloud = await hydrateStudentStateFromCloud(true);
  if (!gotCloud && !switchedPerson && (Object.keys(stu.solvedIds || {}).length > 0 || (stu.examHistory || []).length > 0)) {
    saveStu(true);
  }
  renderPublicMatrixExamsLobby();
  if (document.getElementById('view-progress')?.classList.contains('active')) renderProgress();
  if (!gotCloud) {
    toast(`✅ Đã chọn hồ sơ: ${stu.name} (${cls})${switchedPerson ? ' (đã làm sạch bộ nhớ tạm người cũ)' : ''}!`);
  }
};

saveProfile = async function() {
  const inp = document.getElementById('stuNameInput');
  const formatted = formatVietnameseName(inp?.value || '');
  if (inp) inp.value = formatted;
  const sel = document.getElementById('stuClassSelect')?.value || '';
  const nextCls = normClassKey(sel === 'CUSTOM' ? document.getElementById('stuClassCustom')?.value : sel);

  const prevKey = stu._ownerKey || computeLocalOwnerKey(stu.cls, stu.name);
  const nextKey = computeLocalOwnerKey(nextCls, formatted);
  const switchedPerson = !!(prevKey && nextKey && prevKey !== nextKey);

  if (switchedPerson) {
    resetLocalStudentProgress(formatted, nextCls, null);
  } else {
    stu.name = formatted;
    stu.cls = nextCls;
    if (nextKey) stu._ownerKey = nextKey;
    saveStu(false);
  }

  document.getElementById('greetName').textContent = stu.name || 'bạn';
  const vRes = await verifyStudentNameZeroPII(true);
  if (stu.cls && stu.name && stu.name.split(/\s+/).length >= 2) {
    const idxObj = rosterVerifyCache[stu.cls];
    if (vRes.state === 'MATCH' && idxObj?.pinRequired && !isStudentPinAlreadyVerified(stu.cls, stu.name, idxObj)) {
      await ensureStudentPinVerified(stu.cls, stu.name, '🔓 Xác thực & Tải hồ sơ');
    } else {
      const gotCloud = await hydrateStudentStateFromCloud(true);
      if (!gotCloud && !switchedPerson && (Object.keys(stu.solvedIds || {}).length > 0 || (stu.examHistory || []).length > 0)) {
        saveStu(true);
      }
    }
  }
  renderHome();
  renderPublicMatrixExamsLobby();
  toast(`✅ Đã cập nhật hồ sơ: ${stu.name || 'Học sinh'}${stu.cls ? ' (' + stu.cls + ')' : ''}`);
};

/* 5. Nhận diện chuẩn bài đã nộp trong Sảnh thi */
function _v81NormTitleKey(t) {
  return String(t || '')
    .replace(/\s*\((?:MÃ\s*ĐỀ\s*)?(?:MĐ|MD|MT-)?\d{3,5}\)\s*$/i, '')
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();
}
findMatchingHistoryForAssignment = function(assignId) {
  if (!assignId) return null;
  const assignObj = (PUBLIC_MATRIX_EXAMS || []).find(a => a && a.id === assignId)
    || (activeAssignment && activeAssignment.id === assignId ? activeAssignment : null);
  const aTitleNorm = assignObj ? _v81NormTitleKey(assignObj.title) : '';

  const list = (stu.examHistory || []).filter(h => {
    if (!h) return false;
    if (h.assignId === assignId || h.matrixId === assignId) return true;
    if (aTitleNorm) {
      const hNorm = _v81NormTitleKey(h.title || '');
      if (hNorm && (hNorm === aTitleNorm || hNorm.startsWith(aTitleNorm))) return true;
    }
    return false;
  }).sort((a, b) => new Date(b.iso || 0) - new Date(a.iso || 0));
  return list.find(h => getResolvedEssayMetaForHistory(h).length > 0) || list[0] || null;
};

/* ==================== 6. PROMAX v8.3 STREAK HEATMAP & MOMENTUM DASHBOARD ==================== */
function injectV83ProMaxStreakStyles() {
  if (document.getElementById('vl10-v83-promax-streak-css')) return;
  const st = document.createElement('style');
  st.id = 'vl10-v83-promax-streak-css';
  st.textContent = `
    #streakHeatmap28.streak-heat-wrap {
      display: block !important;
      width: 100%;
    }
    .sh-pro-grid {
      display: grid;
      grid-template-columns: minmax(290px, 1.05fr) minmax(320px, 1.25fr);
      gap: 18px;
      align-items: stretch;
    }
    @media (max-width: 860px) {
      .sh-pro-grid { grid-template-columns: 1fr; }
    }

    /* Left Hero Momentum Card */
    .sh-hero-card {
      position: relative;
      overflow: hidden;
      border-radius: 16px;
      padding: 20px 22px;
      background: linear-gradient(135deg, #004D40 0%, #00695C 55%, #0F766E 100%);
      color: #FFFFFF;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 14px;
      box-shadow: 0 10px 26px rgba(0, 77, 64, 0.22);
    }
    .sh-hero-card::before {
      content: '';
      position: absolute;
      width: 210px; height: 210px;
      top: -70px; right: -60px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(255, 152, 0, 0.32) 0%, rgba(255, 152, 0, 0) 72%);
      pointer-events: none;
    }
    .sh-hero-top {
      display: flex;
      align-items: center;
      gap: 14px;
      position: relative;
      z-index: 1;
    }
    .sh-flame-orb {
      width: 62px; height: 62px;
      border-radius: 16px;
      background: linear-gradient(145deg, #FF9800 0%, #F59E0B 55%, #EA580C 100%);
      display: flex; align-items: center; justify-content: center;
      font-size: 31px;
      flex-shrink: 0;
      box-shadow: 0 8px 20px rgba(245, 158, 11, 0.45), inset 0 1px 2px rgba(255,255,255,0.4);
      animation: shFlamePulse 2.6s ease-in-out infinite;
    }
    @keyframes shFlamePulse {
      0%, 100% { transform: scale(1); box-shadow: 0 8px 20px rgba(245, 158, 11, 0.42); }
      50% { transform: scale(1.045); box-shadow: 0 10px 28px rgba(255, 152, 0, 0.65); }
    }
    .sh-big-num {
      font-size: 32px;
      font-weight: 900;
      line-height: 1.05;
      letter-spacing: -0.5px;
    }
    .sh-big-num span {
      font-size: 14px;
      font-weight: 700;
      opacity: 0.9;
      margin-left: 3px;
    }
    .sh-rank-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin-top: 5px;
      padding: 3px 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid rgba(255, 255, 255, 0.28);
      font-size: 11.8px;
      font-weight: 700;
      color: #FEF3C7;
    }

    /* Milestone Progress Bar */
    .sh-milestone-box {
      position: relative;
      z-index: 1;
      background: rgba(0, 0, 0, 0.18);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 12px;
      padding: 11px 13px;
    }
    .sh-milestone-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 6px;
    }
    .sh-milestone-track {
      height: 9px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.2);
      overflow: hidden;
    }
    .sh-milestone-fill {
      height: 100%;
      border-radius: 999px;
      background: linear-gradient(90deg, #FCD34D 0%, #FF9800 60%, #FB923C 100%);
      transition: width 0.5s ease;
    }
    .sh-milestone-sub {
      margin-top: 6px;
      font-size: 11.8px;
      color: #CCFBF1;
      line-height: 1.4;
    }

    /* 3 Mini Stats inside Hero */
    .sh-mini-stats {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      position: relative;
      z-index: 1;
    }
    .sh-mini-tile {
      background: rgba(255, 255, 255, 0.11);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 11px;
      padding: 8px 9px;
      text-align: center;
    }
    .sh-mini-tile .v {
      font-size: 17px;
      font-weight: 900;
      color: #FFFFFF;
      line-height: 1.15;
    }
    .sh-mini-tile .l {
      font-size: 10.6px;
      color: #CCFBF1;
      margin-top: 2px;
      font-weight: 600;
    }

    .sh-hero-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      position: relative;
      z-index: 1;
      padding-top: 4px;
    }
    .sh-quote {
      font-size: 12px;
      font-style: italic;
      color: #E0F2F1;
      flex: 1;
      min-width: 170px;
      line-height: 1.4;
    }

    /* Right Panel: 28-Day Visual Calendar Grid */
    .sh-cal-panel {
      background: var(--surface-alt, #F8FAFC);
      border: 1.5px solid var(--border, #E2E8F0);
      border-radius: 16px;
      padding: 16px 18px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 11px;
    }
    body.dark .sh-cal-panel {
      background: #131E31;
      border-color: #25344D;
    }
    .sh-cal-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .sh-cal-title {
      font-size: 13.5px;
      font-weight: 800;
      color: var(--primary, #004D40);
    }
    body.dark .sh-cal-title { color: #5EEAD4; }
    .sh-cal-range {
      font-size: 11.5px;
      font-weight: 700;
      color: var(--muted, #64748B);
      background: var(--surface, #FFFFFF);
      border: 1px solid var(--border, #E2E8F0);
      padding: 3px 9px;
      border-radius: 999px;
    }
    body.dark .sh-cal-range { background: #1E293B; border-color: #334155; color: #CBD5E1; }

    .sh-weekdays {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 7px;
      text-align: center;
      font-size: 11px;
      font-weight: 800;
      color: var(--muted, #64748B);
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .sh-cal-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 7px;
    }
    .sh-cell-empty {
      min-height: 46px;
      border-radius: 11px;
      background: transparent;
    }
    .sh-day-cell {
      position: relative;
      min-height: 46px;
      border-radius: 11px;
      background: var(--surface, #FFFFFF);
      border: 1.5px solid var(--border, #E2E8F0);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      cursor: default;
      transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
      user-select: none;
    }
    .sh-day-cell:hover {
      transform: translateY(-2px);
      box-shadow: 0 5px 14px rgba(15, 23, 42, 0.1);
      z-index: 2;
    }
    body.dark .sh-day-cell {
      background: #1B283E;
      border-color: #2B3B56;
      color: #94A3B8;
    }
    .sh-day-cell .d-num {
      font-size: 13.5px;
      font-weight: 800;
      line-height: 1.1;
      color: var(--muted, #64748B);
    }
    .sh-day-cell .d-sub {
      font-size: 9.5px;
      font-weight: 700;
      opacity: 0.72;
      line-height: 1;
    }
    .sh-day-cell.is-active {
      background: linear-gradient(145deg, #0D9488 0%, #059669 100%);
      border-color: #047857;
      color: #FFFFFF;
      box-shadow: 0 4px 11px rgba(5, 150, 105, 0.28);
    }
    .sh-day-cell.is-active .d-num { color: #FFFFFF; }
    .sh-day-cell.is-active .d-sub { color: #FEF3C7; opacity: 1; }

    .sh-day-cell.is-today {
      border: 2.2px solid #F59E0B !important;
      box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.24), 0 6px 14px rgba(217, 119, 6, 0.28);
    }
    .sh-day-cell.is-today.is-active {
      background: linear-gradient(145deg, #004D40 0%, #0D9488 65%, #10B981 100%);
    }
    .sh-day-cell.is-today::after {
      content: 'Hôm nay';
      position: absolute;
      top: -8px;
      padding: 1px 5px;
      border-radius: 999px;
      background: #F59E0B;
      color: #FFFFFF;
      font-size: 8.5px;
      font-weight: 900;
      letter-spacing: 0.2px;
      white-space: nowrap;
      box-shadow: 0 2px 5px rgba(0,0,0,0.18);
    }

    .sh-cal-legend {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 11.5px;
      color: var(--muted, #64748B);
      padding-top: 4px;
      border-top: 1px dashed var(--border, #E2E8F0);
    }
    .sh-leg-items {
      display: flex;
      align-items: center;
      gap: 12px;
      flex-wrap: wrap;
    }
    .sh-leg-dot {
      display: inline-block;
      width: 12px; height: 12px;
      border-radius: 4px;
      vertical-align: -2px;
      margin-right: 4px;
    }
  `;
  document.head.appendChild(st);
}

function _v83ComputeBestStreak(isoDates) {
  const sorted = [...new Set((isoDates || []).filter(s => /^\d{4}-\d{2}-\d{2}$/.test(s)))].sort();
  if (!sorted.length) return 1;
  let best = 1, cur = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1] + 'T12:00:00').getTime();
    const curr = new Date(sorted[i] + 'T12:00:00').getTime();
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) { cur++; if (cur > best) best = cur; }
    else if (diffDays > 1) cur = 1;
  }
  return best;
}

renderStreakHeatmap28 = function() {
  injectV83ProMaxStreakStyles();
  const box = document.getElementById('streakHeatmap28');
  if (!box) return;

  const td = todayStr();
  const activeSet = new Set(stu.activeDates || []);
  activeSet.add(td);

  const curStreak = Math.max(1, Number(stu.streak?.count || 1));
  const bestStreak = Math.max(curStreak, _v83ComputeBestStreak([...activeSet]));
  const base = new Date(td + 'T12:00:00');

  // Tạo danh sách đúng 28 ngày gần nhất
  const days28 = [];
  let activeIn28 = 0;
  const wdNames = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  for (let offset = 27; offset >= 0; offset--) {
    const d = new Date(base.getTime() - offset * 86400000);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const isActive = activeSet.has(iso);
    if (isActive) activeIn28++;
    const isToday = iso === td;
    const dowMon0 = (d.getDay() + 6) % 7; // 0 = T2 ... 6 = CN
    const dd = d.getDate();
    const mm = d.getMonth() + 1;
    const lblFull = `${wdNames[d.getDay()]}, ${String(dd).padStart(2, '0')}/${String(mm).padStart(2, '0')}/${d.getFullYear()}`;
    days28.push({ iso, dd, mm, dowMon0, isActive, isToday, lblFull });
  }

  const consistencyPct = Math.round((activeIn28 / 28) * 100);
  const firstDay = days28[0];
  const lastDay = days28[days28.length - 1];
  const rangeTxt = `${String(firstDay.dd).padStart(2, '0')}/${String(firstDay.mm).padStart(2, '0')} → ${String(lastDay.dd).padStart(2, '0')}/${String(lastDay.mm).padStart(2, '0')}`;

  // Mốc cột mốc truyền cảm hứng
  const milestones = [
    { target: 3,  title: 'Khởi động Bền bỉ' },
    { target: 7,  title: 'Chiến binh Tuần lễ' },
    { target: 14, title: 'Kỷ luật Vàng 14 ngày' },
    { target: 21, title: 'Thói quen Nhà Khoa học' },
    { target: 28, title: 'Huyền thoại 28 ngày' }
  ];
  const nextMs = milestones.find(m => curStreak < m.target) || milestones[milestones.length - 1];
  const msPct = Math.min(100, Math.round((curStreak / nextMs.target) * 100));
  const remainDays = Math.max(0, nextMs.target - curStreak);
  const msSubMsg = remainDays > 0
    ? `Chỉ còn <b>${remainDays} ngày</b> nữa để mở khóa mốc <b>"${nextMs.title}"</b>! Giữ nhịp 15 phút mỗi ngày nhé!`
    : `🎉 Tuyệt đỉnh! Em đã chinh phục trọn vẹn mốc <b>"${nextMs.title}"</b> — tinh thần tự học đáng ngưỡng mộ!`;

  const inspoQuote = curStreak >= 14
    ? '“Kỷ luật tạo nên gia tốc — mỗi ngày một bước nhỏ tạo nên cú bứt phá lớn!”'
    : (curStreak >= 3
      ? '“Ngọn lửa đang cháy rất đều! Đừng để chuỗi ngày nỗ lực của em bị gián đoạn nhé.”'
      : '“Mọi hành trình chinh phục điểm 9–10 Vật lí đều bắt đầu từ 15 phút kiên trì hôm nay.”');

  // Căn lề đúng thứ T2 -> CN
  const leadingEmpty = firstDay.dowMon0;
  let calCellsHtml = '';
  for (let i = 0; i < leadingEmpty; i++) {
    calCellsHtml += `<div class="sh-cell-empty"></div>`;
  }
  days28.forEach((item, idx) => {
    const showMonthTag = item.dd === 1 || idx === 0;
    const subTxt = item.isActive ? '🔥' : (showMonthTag ? `T${item.mm}` : '·');
    const tip = `${item.lblFull} • ${item.isActive ? '🔥 Đã học trên Web App' : 'Ngày nghỉ'}`;
    calCellsHtml += `
      <div class="sh-day-cell ${item.isActive ? 'is-active' : ''} ${item.isToday ? 'is-today' : ''}" title="${esc(tip)}">
        <span class="d-num">${item.dd}</span>
        <span class="d-sub">${subTxt}</span>
      </div>`;
  });

  const syncInfo = stu.cloudStateSyncedAt
    ? `☁️ Đã đồng bộ ${new Date(stu.cloudStateSyncedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
    : '☁️ Chọn Lớp & Tên để đồng bộ mọi thiết bị';

  box.innerHTML = `
    <div class="sh-pro-grid">
      <div class="sh-hero-card">
        <div class="sh-hero-top">
          <div class="sh-flame-orb">🔥</div>
          <div>
            <div style="font-size:11.5px; text-transform:uppercase; letter-spacing:0.8px; color:#CCFBF1; font-weight:800;">Phong độ Tự học Vật lí 10</div>
            <div class="sh-big-num">${curStreak} <span>ngày liên tiếp</span></div>
            <div class="sh-rank-pill">${esc(getRank(stu.xp))} • ${stu.xp} XP</div>
          </div>
        </div>

        <div class="sh-milestone-box">
          <div class="sh-milestone-head">
            <span>🎯 Mốc tiếp theo: ${nextMs.title}</span>
            <span style="color:#FCD34D;">${curStreak} / ${nextMs.target} ngày (${msPct}%)</span>
          </div>
          <div class="sh-milestone-track"><div class="sh-milestone-fill" style="width:${msPct}%"></div></div>
          <div class="sh-milestone-sub">${msSubMsg}</div>
        </div>

        <div class="sh-mini-stats">
          <div class="sh-mini-tile"><div class="v">${activeIn28}/28</div><div class="l">Ngày đã học</div></div>
          <div class="sh-mini-tile"><div class="v">${consistencyPct}%</div><div class="l">Độ bền 4 tuần</div></div>
          <div class="sh-mini-tile"><div class="v">🏆 ${bestStreak}</div><div class="l">Kỷ lục chuỗi</div></div>
        </div>

        <div class="sh-hero-foot">
          <div class="sh-quote">${inspoQuote}</div>
          <button type="button" class="btn btn-amber btn-sm" style="box-shadow:0 4px 12px rgba(0,0,0,0.22);" onclick="startSmartStudy()">⚡ Luyện tiếp giữ chuỗi</button>
        </div>
      </div>

      <div class="sh-cal-panel">
        <div class="sh-cal-header">
          <div class="sh-cal-title">📅 Nhật ký 28 ngày gần nhất (Theo tuần T2 – CN)</div>
          <span class="sh-cal-range">${rangeTxt}</span>
        </div>
        <div class="sh-weekdays">
          <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span style="color:var(--amber);">CN</span>
        </div>
        <div class="sh-cal-grid">${calCellsHtml}</div>
        <div class="sh-cal-legend">
          <div class="sh-leg-items">
            <span><i class="sh-leg-dot" style="background:var(--surface,#fff); border:1.5px solid var(--border,#cbd5e1);"></i>Ngày nghỉ</span>
            <span><i class="sh-leg-dot" style="background:linear-gradient(145deg,#0D9488,#059669);"></i>Đã luyện tập 🔥</span>
            <span><i class="sh-leg-dot" style="background:#004D40; border:2px solid #F59E0B;"></i>Hôm nay</span>
          </div>
          <span style="font-weight:700; color:var(--primary);">${esc(syncInfo)}</span>
        </div>
      </div>
    </div>
  `;
};

/* Khởi chạy hook nút Đổi HS, ghi nhận _ownerKey & tiêm CSS ProMax */
window.addEventListener('DOMContentLoaded', () => {
  injectV83ProMaxStreakStyles();
  if (!stu._ownerKey && stu.name && stu.cls) {
    stu._ownerKey = computeLocalOwnerKey(stu.cls, stu.name);
    saveStu(false);
  }
  ensureCleanSwitchButton();
});

/* ==================== V8.3.1: LAB FULLSCREEN + THEATER FALLBACK + WIDTH FIX ==================== */
(function () {
  let _labTheaterActive = false;
  let _labTheaterBackdrop = null;

  function ensureLabIframeFullscreenAttrs() {
    document.querySelectorAll('iframe').forEach((ifr) => {
      const src = ifr.getAttribute('src') || '';
      const isLabFrame =
        ifr.closest('#view-guides, #labStudioMount, [id*="lab"], [class*="lab"]') ||
        /lab|phao|mohinh/i.test(src) ||
        ifr.hasAttribute('srcdoc');
      if (!isLabFrame) return;
      ifr.setAttribute('allowfullscreen', '');
      ifr.setAttribute('webkitallowfullscreen', '');
      ifr.setAttribute('mozallowfullscreen', '');
      const allow = ifr.getAttribute('allow') || '';
      if (!allow.includes('fullscreen')) {
        ifr.setAttribute('allow', (allow ? allow + '; ' : '') + 'fullscreen; autoplay');
      }
      ifr.style.width = '100%';
      ifr.style.minHeight = '640px';
    });
  }

  function findLabStageContainer(triggerEl) {
    const candidates = [
      triggerEl?.closest('.lab-stage, .lab-frame-wrap, .lab-card, .card'),
      document.getElementById('labStudioMount'),
      document.querySelector('#view-guides .lab-container, #view-guides .card, #view-guides')
    ];
    for (const el of candidates) {
      if (el && el.querySelector('iframe')) return el;
    }
    const ifr = document.querySelector('#view-guides iframe, iframe');
    return ifr ? ifr.parentElement : null;
  }

  function setTheaterMode(stage, enable) {
    if (!stage) return;
    if (enable) {
      if (!stage.dataset.prevStyle) {
        stage.dataset.prevStyle = stage.getAttribute('style') || '';
      }
      _labTheaterBackdrop = document.createElement('div');
      _labTheaterBackdrop.id = 'vl10LabTheaterBackdrop';
      _labTheaterBackdrop.style.cssText =
        'position:fixed;inset:0;z-index:9990;background:rgba(2,6,23,0.92);backdrop-filter:blur(4px);';
      document.body.appendChild(_labTheaterBackdrop);

      stage.classList.add('vl10-lab-theater');
      stage.style.cssText =
        'position:fixed;inset:12px;z-index:9995;width:calc(100vw - 24px);height:calc(100vh - 24px);max-width:none;max-height:none;margin:0;background:#0b1120;border-radius:14px;overflow:auto;display:flex;flex-direction:column;';
      const ifr = stage.querySelector('iframe');
      if (ifr) {
        ifr.style.flex = '1';
        ifr.style.width = '100%';
        ifr.style.height = '100%';
        ifr.style.minHeight = '0';
      }
      _labTheaterActive = true;
      if (typeof toast === 'function') {
        toast('🖥️ Đã bật chế độ Chiếu mở rộng (nhấn ESC để thoát).');
      }
    } else {
      stage.classList.remove('vl10-lab-theater');
      if (stage.dataset.prevStyle !== undefined) {
        stage.setAttribute('style', stage.dataset.prevStyle);
        delete stage.dataset.prevStyle;
      }
      const ifr = stage.querySelector('iframe');
      if (ifr) {
        ifr.style.width = '100%';
        ifr.style.height = '';
        ifr.style.minHeight = '640px';
      }
      if (_labTheaterBackdrop) {
        _labTheaterBackdrop.remove();
        _labTheaterBackdrop = null;
      }
      _labTheaterActive = false;
    }
  }

  async function toggleLabFullscreenSafe(ev) {
    const btn = ev.currentTarget;
    const stage = findLabStageContainer(btn);
    if (!stage) return;
    ensureLabIframeFullscreenAttrs();

    if (_labTheaterActive) {
      setTheaterMode(stage, false);
      return;
    }
    if (document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch {}
      return;
    }

    const target = stage.querySelector('iframe') || stage;
    const req =
      stage.requestFullscreen ||
      stage.webkitRequestFullscreen ||
      target.requestFullscreen ||
      target.webkitRequestFullscreen;

    if (req) {
      try {
        await req.call(stage.requestFullscreen ? stage : target);
        return;
      } catch {
        // Trình duyệt/khung nhúng chặn Fullscreen API -> chuyển sang chế độ mở rộng
      }
    }
    setTheaterMode(stage, true);
  }

  function hookFullscreenButtons() {
    ensureLabIframeFullscreenAttrs();
    document.querySelectorAll('button, [role="button"]').forEach((el) => {
      if (el.dataset.vl10FsHooked) return;
      const txt = (el.textContent || '').trim();
      if (/chiếu toàn màn hình|toàn màn hình|fullscreen/i.test(txt)) {
        el.dataset.vl10FsHooked = '1';
        el.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          toggleLabFullscreenSafe(e);
        }, true);
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && _labTheaterActive) {
      const stage = document.querySelector('.vl10-lab-theater');
      setTheaterMode(stage, false);
    }
  });

  const obs = new MutationObserver(() => hookFullscreenButtons());
  window.addEventListener('DOMContentLoaded', () => {
    hookFullscreenButtons();
    obs.observe(document.body, { childList: true, subtree: true });
  });
})();
