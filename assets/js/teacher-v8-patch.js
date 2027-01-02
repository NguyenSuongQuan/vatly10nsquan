/* ==================== TEACHER PORTAL PROMAX v8 UPGRADES ====================
 * 1) Sổ lớp: Bật/tắt "Chọn tên từ danh sách lớp" + Chế độ hiển thị (Đầy đủ / Rút gọn Zero-PII)
 * 2) CMS: Thêm kho "🧪 Phòng Lab" (Admin thêm/sửa/bật-tắt Lab: Built-in, File URL, hoặc Upload HTML)
 *         + Mở rộng Chuyên đề (Học kì HK1/HK2/CDLC, Tuần, STEM, Từ khóa Ma trận, Ẩn/Hiện)
 * 3) Ma trận: Cờ chống lộ đáp án theo hạn nộp (IMMEDIATE / AFTER_DUE + Mở khóa nhanh)
 *             + Đọc Ma trận ngoại tuyến động theo từ khóa của mọi chuyên đề
 * 4) Sửa tên HS: Tự ghi profile_redirects lên Firebase để máy cũ HS tự đồng bộ tên chuẩn
 */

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
    allowNamePicker,
    pickerPrivacy,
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
  const nextVal = !(obj.allowNamePicker !== false);
  await saveClassRoster(obj.names, {
    pins: obj.pins || {}, pinRequired: !!obj.pinRequired,
    allowNamePicker: nextVal, pickerPrivacy: obj.pickerPrivacy || 'FULL'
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
      ${allow ? `<select style="width:auto; padding:5px 8px; font-size:12px;" onchange="setClassPickerPrivacy(this.value)" title="Chế độ hiển thị tên trong danh sách chọn">
        <option value="FULL" ${priv === 'FULL' ? 'selected' : ''}>Hiển thị đầy đủ (05. Nguyễn Văn An)</option>
        <option value="MASKED" ${priv === 'MASKED' ? 'selected' : ''}>Rút gọn bảo mật (05. Nguyễn V. An)</option>
      </select>` : ''}
    </div>`;
};

/* --- 2. CMS OPEN LAB STUDIO + ENHANCED LESSONS (HK1 / HK2 / CDLC) --- */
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
  if (cmsRepo !== 'labs' && cmsRepo !== 'lessons') {
    _v7_renderCmsList();
    return;
  }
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
    pager.innerHTML = '';
    return;
  }

  // CMS REPO: LABS
  const list = getCmsAllItemsWithStatus('labs');
  info.textContent = `Tổng ${list.length} Phòng thí nghiệm ảo (${list.filter(x => x.enabled !== false && x._status !== 'trash').length} đang bật cho học sinh)`;
  thead.innerHTML = `<tr><th>Thứ tự</th><th>Mã / HK</th><th>Tên Phòng Lab &amp; Chuyên đề</th><th>Chế độ nạp</th><th>Bật cho HS</th><th>Trạng thái</th><th>Thao tác</th></tr>`;
  const modeMap = { builtin: '⚡ Tích hợp sẵn', file_url: '🔗 File URL / PhET', inline_html: '💻 Mã HTML trên Cloud' };
  tbody.innerHTML = list.map((lb, i) => `<tr>
    <td>${lb._order ?? i + 1}</td>
    <td><code><b>${esc(lb.id)}</b></code><div style="margin-top:2px;"><span class="tag ${lb.semester === 'HK2' ? 't-essay' : 't-mcq'}">${esc(lb.semester || 'HK1')}</span></div></td>
    <td>
      <b>${lb.icon || '🔬'} ${esc(lb.title || '')}</b>
      <div style="font-size:11.2px; color:var(--muted);">Gắn bài: <b>${esc(lb.lessonId || '—')}</b>${lb.stemTag ? ` • ${esc(lb.stemTag)}` : ''}${lb.mode === 'file_url' && lb.url ? ` • <code>${esc(lb.url.slice(0, 42))}</code>` : ''}</div>
    </td>
    <td><span class="tag t-comp">${modeMap[lb.mode] || esc(lb.mode)}</span></td>
    <td>
      <label class="resub-toggle-pill ${lb.enabled !== false ? 'is-on' : ''}" style="padding:2px 8px; font-size:11px;">
        <input type="checkbox" ${lb.enabled !== false ? 'checked' : ''} onchange="toggleCmsLabEnabled('${escJsAttr(lb.id)}', this.checked)">
        ${lb.enabled !== false ? 'Đang BẬT' : 'Đang ẨN'}
      </label>
    </td>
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
    openCmsEditModal('labs', newId, true);
    return;
  }
  _v7_openCmsCreateModal();
};

let _pendingLabHtmlCode = '';
function onCmsLabModeChange() {
  const mode = document.getElementById('ceLabMode')?.value || 'file_url';
  const urlW = document.getElementById('ceLabUrlWrap');
  const htmlW = document.getElementById('ceLabHtmlWrap');
  if (urlW) urlW.style.display = mode === 'file_url' ? 'block' : 'none';
  if (htmlW) htmlW.style.display = mode === 'inline_html' ? 'block' : 'none';
}
function loadCmsLabHtmlFile(ev) {
  const f = ev.target.files?.[0]; if (!f) return;
  if (f.size > 450000) {
    toast('⚠️ Tệp HTML lớn hơn 450 KB — cô nên thả vào thư mục assets/labs/ trên GitHub và dùng chế độ "File URL" để tải siêu nhanh!');
  }
  const r = new FileReader();
  r.onload = e => {
    const txt = String(e.target.result || '');
    const ta = document.getElementById('ceLabHtmlCode');
    if (ta) ta.value = txt;
    _pendingLabHtmlCode = txt;
    toast(`📂 Đã nạp tệp "${f.name}" (${(txt.length / 1024).toFixed(1)} KB) — bấm Lưu để xuất bản!`);
  };
  r.readAsText(f, 'UTF-8');
  ev.target.value = '';
}

const _v7_openCmsEditModal = openCmsEditModal;
openCmsEditModal = async function(repo, id, isNew = false) {
  if (repo !== 'labs' && repo !== 'lessons') {
    return _v7_openCmsEditModal(repo, id, isNew);
  }
  _cmsEditing = { repo, id, isNew };
  const item = isNew ? { id } : (getCmsAllItemsWithStatus(repo).find(x => x.id === id) || { id });
  document.getElementById('cmsEditTitle').textContent = (isNew ? '➕ Thêm mới ' : '✏️ Chỉnh sửa ') + `[${id}]`;
  const body = document.getElementById('cmsEditBody');

  if (repo === 'lessons') {
    body.innerHTML = `
      <div class="g4" style="margin-bottom:10px;">
        <div><label class="lbl">Mã Chuyên đề (VD: L15, CD4)</label><input type="text" id="ceId" value="${esc(item.id)}" ${isNew ? '' : 'readonly'}></div>
        <div><label class="lbl">Học kì / Nhóm</label><select id="ceLSem">
          <option value="HK1" ${(item.semester || 'HK1') === 'HK1' ? 'selected' : ''}>📘 Học kì I</option>
          <option value="HK2" ${item.semester === 'HK2' ? 'selected' : ''}>📗 Học kì II</option>
          <option value="CDLC" ${item.semester === 'CDLC' ? 'selected' : ''}>🌟 Chuyên đề lựa chọn</option>
        </select></div>
        <div><label class="lbl">Thứ tự hiển thị</label><input type="number" id="ceLOrder" value="${item._order ?? (LESSONS.length + 1)}"></div>
        <div><label class="lbl">Tuần PPCT</label><input type="text" id="ceLWeeks" value="${esc(item.weeks || '')}" placeholder="VD: Tuần 21–22"></div>
      </div>
      <div class="g2" style="margin-bottom:8px;">
        <div><label class="lbl">Tên Chương</label><input type="text" id="ceLChap" value="${esc(item.chapter || 'Chương mới')}"></div>
        <div style="display:flex; align-items:flex-end; padding-bottom:6px;">
          <label style="display:inline-flex; align-items:center; gap:6px; font-weight:700; cursor:pointer; font-size:13px;">
            <input type="checkbox" id="ceLVisible" style="width:auto;" ${item.visible !== false ? 'checked' : ''}> Hiển thị chuyên đề này cho học sinh
          </label>
        </div>
      </div>
      <div style="margin-bottom:8px;"><label class="lbl">Tên Chuyên đề đầy đủ</label><input type="text" id="ceLName" value="${esc(item.name || '')}"></div>
      <div style="margin-bottom:8px;"><label class="lbl">Dự án STEM / Thiết bị thực nghiệm</label><input type="text" id="ceLStem" value="${esc(item.stemProject || '')}" placeholder="VD: STEM Thiết kế xe thế năng (PASCO/SPARKvue)"></div>
      <div><label class="lbl">Từ khóa nhận diện Ma trận ngoại tuyến (cách nhau bằng dấu phẩy)</label><input type="text" id="ceLKeywords" value="${esc((item.keywords || []).join(', '))}" placeholder="VD: bài 25, động năng, thế năng, cơ năng, l11"></div>
    `;
    document.getElementById('cmsEditModal').classList.add('open');
    return;
  }

  // REPO === 'labs'
  _pendingLabHtmlCode = '';
  const mode = item.mode || (isNew ? 'file_url' : 'builtin');
  body.innerHTML = `
    <div class="g4" style="margin-bottom:10px;">
      <div><label class="lbl">Mã Phòng Lab</label><input type="text" id="ceId" value="${esc(item.id)}" ${isNew ? '' : 'readonly'}></div>
      <div><label class="lbl">Học kì</label><select id="ceLabSem">
        <option value="HK1" ${(item.semester || 'HK1') === 'HK1' ? 'selected' : ''}>📘 Học kì I</option>
        <option value="HK2" ${item.semester === 'HK2' ? 'selected' : ''}>📗 Học kì II</option>
        <option value="CDLC" ${item.semester === 'CDLC' ? 'selected' : ''}>🌟 Chuyên đề</option>
      </select></div>
      <div><label class="lbl">Gắn với Chuyên đề</label><select id="ceLabLesson">
        ${LESSONS.map(l => `<option value="${esc(l.id)}" ${(item.lessonId || 'L9') === l.id ? 'selected' : ''}>${esc(l.id)} – ${esc(l.name.slice(0, 26))}</option>`).join('')}
      </select></div>
      <div><label class="lbl">Thứ tự / Chiều cao (px)</label>
        <div style="display:flex; gap:4px;">
          <input type="number" id="ceLabOrder" value="${item._order ?? (LABS.length + 1)}" style="width:65px;">
          <input type="number" id="ceLabHeight" value="${item.heightPx ?? 560}" min="420" max="920" step="20">
        </div>
      </div>
    </div>
    <div class="g3" style="margin-bottom:8px;">
      <div><label class="lbl">Icon</label><input type="text" id="ceLabIcon" value="${esc(item.icon || '🔬')}"></div>
      <div style="grid-column:span 2;"><label class="lbl">Tên Phòng thí nghiệm ảo</label><input type="text" id="ceLabTitle" value="${esc(item.title || '')}" placeholder="VD: Lab 4: Quy tắc Moment lực & Cây cầu cân bằng"></div>
    </div>
    <div class="g2" style="margin-bottom:10px;">
      <div><label class="lbl">Chế độ nạp mô phỏng (Mode)</label><select id="ceLabMode" onchange="onCmsLabModeChange()">
        <option value="file_url" ${mode === 'file_url' ? 'selected' : ''}>🔗 File URL (./assets/labs/*.html hoặc PhET/GeoGebra/Stellarium)</option>
        <option value="inline_html" ${mode === 'inline_html' ? 'selected' : ''}>💻 Tải / Dán trực tiếp mã nguồn HTML lên Firebase</option>
        ${item.mode === 'builtin' ? `<option value="builtin" selected>⚡ Tích hợp sẵn (Built-in Slot ${item.builtinSlot || 1})</option>` : ''}
      </select></div>
      <div style="display:flex; align-items:flex-end; gap:10px; padding-bottom:6px;">
        <label style="display:inline-flex; align-items:center; gap:6px; font-weight:800; color:var(--primary); cursor:pointer;">
          <input type="checkbox" id="ceLabEnabled" style="width:auto;" ${item.enabled !== false ? 'checked' : ''}> ✅ Bật hiển thị cho học sinh
        </label>
      </div>
    </div>
    <div id="ceLabUrlWrap" style="display:${mode === 'file_url' ? 'block' : 'none'}; margin-bottom:10px; padding:10px 12px; border-radius:10px; background:var(--primary-soft); border:1px solid var(--primary);">
      <label class="lbl">🔗 Đường dẫn tệp Lab hoặc Link mô phỏng (Khuyên dùng cho Lab 3D nặng)</label>
      <input type="text" id="ceLabUrl" value="${esc(item.url || './assets/labs/lab-template-sdk.html')}" placeholder="./assets/labs/ten-lab.html hoặc https://phet.colorado.edu/...">
      <div style="font-size:11.5px; color:var(--muted); margin-top:4px;">💡 Cô có thể dùng mẫu có sẵn <code>./assets/labs/lab-template-sdk.html</code> (Lab Định luật Hooke) hoặc thả file HTML mới vào thư mục <code>assets/labs/</code> trên GitHub.</div>
    </div>
    <div id="ceLabHtmlWrap" style="display:${mode === 'inline_html' ? 'block' : 'none'}; margin-bottom:10px; padding:10px 12px; border-radius:10px; background:var(--indigo-soft); border:1px solid var(--indigo);">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
        <label class="lbl" style="margin:0;">💻 Mã nguồn HTML5 đơn tệp (Lưu tách tại cms_lab_code — 0 KB lúc mở trang)</label>
        <label class="btn btn-indigo btn-sm" style="margin:0; cursor:pointer;">📂 Tải tệp .HTML từ máy <input type="file" accept=".html,.htm" style="display:none;" onchange="loadCmsLabHtmlFile(event)"></label>
      </div>
      <textarea id="ceLabHtmlCode" rows="7" style="font-family:monospace; font-size:11.5px;" placeholder="Dán trọn bộ <!DOCTYPE html>...</html> hoặc bấm Tải tệp .HTML từ máy..."></textarea>
    </div>
    <div class="g2" style="margin-bottom:8px;">
      <div><label class="lbl">Nhãn STEM / Thiết bị</label><input type="text" id="ceLabStem" value="${esc(item.stemTag || '')}" placeholder="VD: STEM Cây cầu cân bằng • PASCO"></div>
      <div><label class="lbl">Ghi chú kết nối thực nghiệm (PASCO/SPARKvue)</label><input type="text" id="ceLabPasco" value="${esc(item.pascoNote || '')}"></div>
    </div>
    <div><label class="lbl">📋 Phiếu nhiệm vụ khám phá 3 bước (mỗi dòng 1 bước: Dự đoán → Thí nghiệm → Kết luận)</label>
      <textarea id="ceLabSteps" rows="3">${esc((item.inquirySteps || []).join('\n'))}</textarea>
    </div>
  `;
  document.getElementById('cmsEditModal').classList.add('open');

  if (mode === 'inline_html' && !isNew) {
    const ta = document.getElementById('ceLabHtmlCode');
    if (ta) ta.placeholder = '⏳ Đang tải mã nguồn hiện có từ cms_lab_code...';
    try {
      const code = await fbRequest(`cms_lab_code/${encodeURIComponent(id)}`, 'GET', null, true);
      if (typeof code === 'string' && ta) ta.value = code;
    } catch {}
  }
};

const _v7_saveCmsEditModal = saveCmsEditModal;
saveCmsEditModal = async function() {
  if (!_cmsEditing) return;
  const { repo, isNew } = _cmsEditing;
  if (repo !== 'labs' && repo !== 'lessons') {
    return _v7_saveCmsEditModal();
  }
  const id = (document.getElementById('ceId')?.value || '').trim().replace(/[^a-zA-Z0-9_\-]/g, '_');
  if (!id) { toast('⚠️ Mã ID không được để trống!'); return; }

  if (repo === 'lessons') {
    const name = (document.getElementById('ceLName')?.value || '').trim();
    if (!name) { toast('⚠️ Nhập tên Chuyên đề!'); return; }
    const payload = {
      id,
      semester: document.getElementById('ceLSem')?.value || 'HK1',
      _order: parseInt(document.getElementById('ceLOrder')?.value, 10) || 99,
      weeks: (document.getElementById('ceLWeeks')?.value || '').trim(),
      chapter: (document.getElementById('ceLChap')?.value || '').trim(),
      name,
      stemProject: (document.getElementById('ceLStem')?.value || '').trim(),
      keywords: (document.getElementById('ceLKeywords')?.value || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean),
      visible: !!document.getElementById('ceLVisible')?.checked,
      updatedAt: new Date().toISOString()
    };
    if (!CMS_DATA.lessons) CMS_DATA.lessons = {};
    CMS_DATA.lessons[id] = payload;
    closeModal('cmsEditModal');
    const ok = await persistCmsNode(`lessons/${encodeURIComponent(id)}`, payload, 'PUT');
    if (ok) toast(`✅ Đã lưu Chuyên đề "${id}" lên Firebase!`);
    return;
  }

  // SAVE LAB
  const title = (document.getElementById('ceLabTitle')?.value || '').trim();
  if (!title) { toast('⚠️ Nhập tên Phòng thí nghiệm!'); return; }
  const mode = document.getElementById('ceLabMode')?.value || 'file_url';
  const prev = getCmsAllItemsWithStatus('labs').find(x => x.id === id) || {};
  const payload = {
    id,
    _order: parseInt(document.getElementById('ceLabOrder')?.value, 10) || 99,
    semester: document.getElementById('ceLabSem')?.value || 'HK1',
    lessonId: document.getElementById('ceLabLesson')?.value || 'L1',
    icon: (document.getElementById('ceLabIcon')?.value || '🔬').trim(),
    title,
    mode,
    builtinSlot: prev.builtinSlot || null,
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
    if (!htmlCode || htmlCode.length < 40) { toast('⚠️ Vui lòng tải tệp .HTML hoặc dán mã nguồn mô phỏng!'); return; }
    try {
      await fbRequest(`cms_lab_code/${encodeURIComponent(id)}`, 'PUT', htmlCode, true);
      if (typeof _inlineLabCodeMem !== 'undefined') {
        _inlineLabCodeMem[id] = htmlCode;
        _inlineLabCodeMem[id + '_v'] = payload.codeVersion;
      }
      VL10_IDB.set('lab_code_' + id, htmlCode);
    } catch (e) {
      toast('❌ Lỗi ghi mã nguồn lên cms_lab_code: ' + e.message);
      return;
    }
  }

  if (!CMS_DATA.labs) CMS_DATA.labs = {};
  CMS_DATA.labs[id] = payload;
  closeModal('cmsEditModal');
  const ok = await persistCmsNode(`labs/${encodeURIComponent(id)}`, payload, 'PUT');
  if (ok) {
    if (typeof renderLabStudioTabs === 'function') renderLabStudioTabs();
    toast(`✅ Đã ${isNew ? 'thêm mới' : 'cập nhật'} Phòng Lab "${title}" lên Firebase!`);
  }
};

/* --- 3. MATRIX ANTI-LEAK ANSWER POLICY + DYNAMIC KEYWORDS OFFLINE PARSER --- */
const _v7_publishMatrixBlueprintExam = publishMatrixBlueprintExam;
publishMatrixBlueprintExam = async function() {
  const sum = computeMatrixSummary();
  if (sum.totalQ === 0) { toast('⚠️ Bảng Ma trận đang có 0 câu!'); return; }
  const cfg = getCurrentMatrixConfigFromUI();
  if (!cfg.title) { toast('⚠️ Nhập tên Đề kiểm tra theo Ma trận!'); return; }
  const cls = (document.getElementById('mxClass')?.value || 'Khối 10').trim();
  const due = document.getElementById('mxDue')?.value || '';
  const answerPolicy = document.getElementById('mxAnswerPolicy')?.value || 'IMMEDIATE';
  const id = 'AS_MX_' + Date.now().toString(36).toUpperCase();

  const payload = {
    id, title: cfg.title, cls, due,
    mode: 'MATRIX_BLUEPRINT',
    showInLobby: cfg.showInLobby,
    allowEssayResubmit: !!document.getElementById('mxAllowEssayResubmit')?.checked,
    answerPolicy,
    answersUnlocked: answerPolicy === 'IMMEDIATE',
    matrixConfig: cfg,
    summary: { totalQ: sum.totalQ, totalPts: sum.totalPts, cP1: sum.cP1, cP2: sum.cP2, cP3: sum.cP3, cP4: sum.cP4, pctNB: sum.pctNB, pctTH: sum.pctTH, pctVD: sum.pctVD },
    createdAt: new Date().toISOString()
  };
  try {
    await fbRequest(`assignments/${id}`, 'PUT', payload, true);
    teacherCache.assignments[id] = payload;
    renderMatrixPublishedList();
    renderTeacherAssignments();
    loadPublicMatrixExams(false);
    copyText(`${window.location.href.split('?')[0]}?assign=${encodeURIComponent(id)}`);
    toast(`☁️ Đã xuất bản Đề Ma trận (${sum.totalQ} câu • ${answerPolicy === 'AFTER_DUE' ? 'Chống lộ ĐA đến hạn nộp' : 'Mở ĐA ngay'})!`);
  } catch (e) { toast('❌ Lỗi xuất bản Đề Ma trận: ' + e.message); }
};

async function toggleMatrixAnswersUnlock(assignId, unlocked) {
  const a = teacherCache.assignments?.[assignId];
  if (!a) return;
  try {
    await fbRequest(`assignments/${encodeURIComponent(assignId)}`, 'PATCH', { answersUnlocked: !!unlocked }, true);
    a.answersUnlocked = !!unlocked;
    renderMatrixPublishedList();
    loadPublicMatrixExams(false);
    toast(unlocked ? `🔓 Đã MỞ xem đáp án chi tiết cho "${a.title}"!` : `🔒 Đã KHÓA đáp án chi tiết (chỉ mở sau hạn nộp).`);
  } catch (e) { toast('❌ Lỗi cập nhật khóa đáp án: ' + e.message); }
}

const _v7_renderMatrixPublishedList = renderMatrixPublishedList;
renderMatrixPublishedList = function() {
  _v7_renderMatrixPublishedList();
  const box = document.getElementById('mxPublishedList');
  if (!box) return;
  const items = Object.values(teacherCache.assignments || {})
    .filter(a => a && a.mode === 'MATRIX_BLUEPRINT' && a.matrixConfig && a.answerPolicy === 'AFTER_DUE')
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  if (!items.length) return;
  // Inject quick unlock/lock answer toggle into matching cards
  items.forEach(a => {
    const cards = box.querySelectorAll('div[style*="border-radius:10px"]');
    cards.forEach(card => {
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
  if (!raw) { toast('⚠️ Chưa có văn bản hoặc JSON Ma trận để đọc!'); return; }
  try {
    const cleanJson = raw.replace(/^=== TỆP:.*?===\n/, '').trim();
    if (cleanJson.startsWith('{')) {
      applyParsedMatrixObject(JSON.parse(cleanJson));
      if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--emerald-soft)'; stEl.style.color = '#065F46'; stEl.textContent = '✅ Đã nhập thành công Ma trận từ JSON!'; }
      return;
    }
  } catch {}

  const fresh = makeEmptyMatrixRows();
  let matchedRows = 0;
  const dynamicMatchers = LESSONS.map(l => {
    const kws = Array.isArray(l.keywords) && l.keywords.length ? l.keywords : [l.id.toLowerCase(), l.name.toLowerCase()];
    return { id: l.id, kws: kws.map(k => normStudentName(k)).filter(Boolean) };
  });

  raw.split(/\r?\n/).forEach(line => {
    const clean = line.trim();
    if (!clean || /^tổng|^cộng|^tỉ lệ|^điểm/i.test(clean)) return;
    const normLine = normStudentName(clean);
    const hit = dynamicMatchers.find(m => m.kws.some(kw => kw.length >= 2 && normLine.includes(kw)));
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
        target.mcq.NB += nums[0]; target.mcq.TH += nums[1]; target.mcq.VD += nums[2];
        target.tf.NB  += nums[3]; target.tf.TH  += nums[4]; target.tf.VD  += nums[5];
        target.sa.NB  += nums[6]; target.sa.TH  += nums[7]; target.sa.VD  += nums[8];
        target.essay.NB += nums[9]; target.essay.TH += nums[10]; target.essay.VD += nums[11];
        matchedRows++;
      }
    }
  });
  if (matchedRows > 0) {
    MX_STATE.rows = fresh; renderMatrixGrid();
    if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--emerald-soft)'; stEl.style.color = '#065F46'; stEl.textContent = `⚡ Đọc nhanh ngoại tuyến khớp ${matchedRows} dòng (tự nhận diện động HK1–HK2–CĐLC)!`; }
  } else {
    if (stEl) { stEl.style.display = 'block'; stEl.style.background = 'var(--amber-soft)'; stEl.style.color = '#92400E'; stEl.textContent = '⚠️ Bảng có nhiều ô gộp — bấm "🤖 AI Đọc Ma trận & Đặc tả" để bóc tách chuẩn 100%!'; }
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
    const oldCKey = slugKey(ctxSnap.oldCls).toUpperCase();
    const oldHash = rosterNameHash(ctxSnap.oldCls, ctxSnap.oldName);
    const newCKey = slugKey(newCls).toUpperCase();
    const newHash = rosterNameHash(newCls, newName);
    try {
      // Write redirect pointer so student's old browser automatically switches to clean name
      await fbRequest(`profile_redirects/${encodeURIComponent(oldCKey + '_' + oldHash)}`, 'PUT', {
        newName, newCls, newHash, updatedAt: new Date().toISOString()
      }, true);
      // Also copy student_state if old hash has state and new hash doesn't
      const oldState = await fbRequest(`student_state/${encodeURIComponent(oldCKey)}/${encodeURIComponent(oldHash)}`, 'GET', null, true).catch(() => null);
      if (oldState && (oldCKey !== newCKey || oldHash !== newHash)) {
        const curNew = await fbRequest(`student_state/${encodeURIComponent(newCKey)}/${encodeURIComponent(newHash)}`, 'GET', null, true).catch(() => null);
        if (!curNew) {
          await fbRequest(`student_state/${encodeURIComponent(newCKey)}/${encodeURIComponent(newHash)}`, 'PUT', oldState, true).catch(() => {});
        }
      }
    } catch {}
  }
};