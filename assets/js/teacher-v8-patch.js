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
