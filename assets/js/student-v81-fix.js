/* ==================== VAT LI 10 MASTER PROMAX v8.1 - STUDENT IDENTITY ISOLATION & SYNC FIX ==================== */

/* 1. Ép tải teacher-app.js?v=8.1 để phá sạch cache cũ trên mọi trình duyệt */
loadTeacherModule = function() {
  if (typeof window.initTeacherTab === 'function') return Promise.resolve(true);
  if (_teacherModulePromise) return _teacherModulePromise;
  toast('⏳ Đang mở mô-đun Quản lý Giáo viên v8.1...');
  _teacherModulePromise = new Promise((resolve, reject) => {
    const sc = document.createElement('script');
    sc.src = './assets/js/teacher-app.js?v=8.1';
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

  // Xóa bản nháp thi dở cục bộ của học sinh trước đó trên máy này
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

/* Gắn tự động nút "🧹 Đổi HS" cạnh nút Khóa tên trên Trang chủ */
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

/* 3. Sửa lỗi mergeStudentStateSafe không giữ lại essayDataMeta/examQIds/itemChoices từ bản đồng bộ v7->v8 */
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
  saveStu(false); // TUYỆT ĐỐI chưa đẩy lên Cloud trước khi kéo dữ liệu thật của HS này về!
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

/* 5. Tăng cường nhận diện bài đã nộp trong Sảnh thi (khớp cả assignId, matrixId lẫn tiêu đề chuẩn hóa) */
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

/* Khởi chạy hook nút Đổi HS & ghi nhận _ownerKey cho phiên hiện tại */
window.addEventListener('DOMContentLoaded', () => {
  if (!stu._ownerKey && stu.name && stu.cls) {
    stu._ownerKey = computeLocalOwnerKey(stu.cls, stu.name);
    saveStu(false);
  }
  ensureCleanSwitchButton();
});