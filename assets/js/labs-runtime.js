/* ==================== OPEN LAB STUDIO RUNTIME v8 (PLUGIN + SANDBOX + BRIDGE) ==================== */
let _activeStudioLabId = '';
const _inlineLabCodeMem = {};

function getVisibleLabsForCurrentSemester() {
  const sem = stu?.selectedSemester || 'ALL';
  return (LABS || []).filter(lb => {
    if (lb.enabled === false) return false;
    if (sem !== 'ALL' && lb.semester && lb.semester !== sem) return false;
    return true;
  });
}

function renderLabStudioTabs() {
  const tabBar = document.getElementById('labStudioTabs');
  if (!tabBar) return;
  const list = getVisibleLabsForCurrentSemester();
  if (!list.length) {
    tabBar.innerHTML = `<strong style="color:#FEF3C7; font-size:13.5px;">🧪 PHÒNG THÍ NGHIỆM ẢO:</strong>
      <span style="color:#E0F2F1; font-size:12.5px;">Chưa có Lab nào được bật trong học kì này (Cô giáo có thể bật/thêm Lab mới trong CMS → 🧪 Phòng Lab).</span>`;
    ['lab-panel-1', 'lab-panel-2', 'lab-panel-3', 'lab-panel-custom'].forEach(id => {
      const el = document.getElementById(id); if (el) el.style.display = 'none';
    });
    return;
  }
  if (!_activeStudioLabId || !list.some(x => x.id === _activeStudioLabId)) {
    _activeStudioLabId = list[0].id;
  }
  tabBar.innerHTML = `<strong style="color:#FEF3C7; font-size:13.2px; margin-right:4px;">🧪 PHÒNG LAB (${list.length}):</strong>` +
    list.map(lb => `
      <button type="button" class="lab-tab ${lb.id === _activeStudioLabId ? 'active' : ''}"
        onclick="selectStudioLab('${escJsAttr(lb.id)}')">
        ${lb.icon || '🔬'} ${esc(lb.title)}
      </button>
    `).join('');
  selectStudioLab(_activeStudioLabId, true);
}

async function selectStudioLab(labId, silent = false) {
  const lb = LAB_MAP.get(labId) || LABS.find(x => x.id === labId);
  if (!lb) return;
  _activeStudioLabId = lb.id;

  // Pause builtin Lab 1 animation when switching away
  if (typeof resetLab1Anim === 'function') resetLab1Anim();

  // Highlight active tab
  document.querySelectorAll('#labStudioTabs .lab-tab').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('onclick')?.includes(`'${labId}'`));
  });

  // Hide all panels
  ['lab-panel-1', 'lab-panel-2', 'lab-panel-3', 'lab-panel-custom'].forEach(pid => {
    const el = document.getElementById(pid);
    if (el) el.style.display = 'none';
  });

  // Record explored lab for cross-device student experience
  if (stu && stu.labExplored && !stu.labExplored[lb.id]) {
    stu.labExplored[lb.id] = true;
    saveStu(true);
  }

  // Update Studio Meta Toolbar & Inquiry Card
  renderLabStudioMeta(lb);

  if (lb.mode === 'builtin' && [1, 2, 3].includes(Number(lb.builtinSlot))) {
    const slot = Number(lb.builtinSlot);
    const panel = document.getElementById('lab-panel-' + slot);
    if (panel) panel.style.display = 'block';
    if (slot === 1 && typeof updateLab1 === 'function') updateLab1();
    if (slot === 2 && typeof resetLab2 === 'function') resetLab2();
    if (slot === 3 && typeof updateLab3 === 'function') updateLab3();
    typeset(panel);
    return;
  }

  // Custom File URL or Inline HTML Lab (Sandboxed Iframe)
  const cPanel = document.getElementById('lab-panel-custom');
  if (!cPanel) return;
  cPanel.style.display = 'block';
  const stage = document.getElementById('labCustomStage');
  if (!stage) return;
  const hPx = Math.max(420, Math.min(920, Number(lb.heightPx) || 560));

  if (lb.mode === 'file_url') {
    const safeUrl = String(lb.url || '').trim();
    if (!safeUrl) {
      stage.innerHTML = `<div style="padding:36px; text-align:center; color:var(--muted);">⚠️ Lab <b>${esc(lb.title)}</b> chưa gắn đường dẫn tệp mô phỏng. Cô vào <b>Quản lý GV → CMS → 🧪 Phòng Lab</b> để gắn link hoặc tải file HTML!</div>`;
      return;
    }
    stage.innerHTML = `<div class="lab-iframe-wrap">
      <iframe id="activeLabIframe" class="lab-iframe-el" style="height:${hPx}px;"
        src="${esc(safeUrl)}"
        sandbox="allow-scripts allow-same-origin allow-downloads allow-popups allow-forms"
        allow="fullscreen" loading="lazy" onload="broadcastThemeToLabIframes()"></iframe>
    </div>`;
  } else if (lb.mode === 'inline_html') {
    stage.innerHTML = `<div style="padding:34px; text-align:center; font-weight:700; color:var(--primary);">⏳ Đang nạp mã nguồn phòng thí nghiệm <b>${esc(lb.title)}</b>...</div>`;
    let htmlCode = _inlineLabCodeMem[lb.id] || await VL10_IDB.get('lab_code_' + lb.id);
    if (!htmlCode || (lb.codeVersion && _inlineLabCodeMem[lb.id + '_v'] !== lb.codeVersion)) {
      try {
        const remoteCode = await fbRequest(`cms_lab_code/${encodeURIComponent(lb.id)}`, 'GET', null, false);
        if (typeof remoteCode === 'string' && remoteCode.trim()) {
          htmlCode = remoteCode;
          _inlineLabCodeMem[lb.id] = htmlCode;
          _inlineLabCodeMem[lb.id + '_v'] = lb.codeVersion || 1;
          VL10_IDB.set('lab_code_' + lb.id, htmlCode);
        }
      } catch {}
    }
    if (!htmlCode) {
      stage.innerHTML = `<div style="padding:34px; text-align:center; color:var(--danger); font-weight:700;">⚠️ Không tải được mã nguồn Lab "${esc(lb.title)}" từ nhánh cms_lab_code (kiểm tra mạng hoặc nạp lại mã trong CMS).</div>`;
      return;
    }
    const iframe = document.createElement('iframe');
    iframe.id = 'activeLabIframe';
    iframe.className = 'lab-iframe-el';
    iframe.style.height = hPx + 'px';
    iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-downloads allow-popups allow-forms');
    iframe.setAttribute('allow', 'fullscreen');
    iframe.srcdoc = htmlCode;
    iframe.onload = () => broadcastThemeToLabIframes();
    const wrap = document.createElement('div');
    wrap.className = 'lab-iframe-wrap';
    wrap.appendChild(iframe);
    stage.innerHTML = '';
    stage.appendChild(wrap);
  }
  if (!silent) typeset(cPanel);
}

function renderLabStudioMeta(lb) {
  const bar = document.getElementById('labStudioToolbar');
  const inq = document.getElementById('labStudioInquiry');
  const lObj = LESSON_MAP.get(lb.lessonId);
  if (bar) {
    bar.innerHTML = `
      <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
        <span class="tag t-comp">${esc(lb.semester || 'HK1')}</span>
        ${lb.lessonId ? `<span class="tag t-mcq">${esc(lb.lessonId)}</span>` : ''}
        ${lb.stemTag ? `<span class="tag t-essay">🔬 ${esc(lb.stemTag)}</span>` : ''}
        <span style="font-size:12.2px; color:var(--muted); font-weight:600;">${lObj ? esc(lObj.name) : ''}</span>
      </div>
      <div class="btn-row">
        ${lb.mode !== 'builtin' ? `<button type="button" class="btn btn-ghost btn-sm" onclick="reloadActiveStudioLab()">🔄 Tải lại Lab</button>` : ''}
        ${lb.lessonId ? `<button type="button" class="btn btn-outline btn-sm" onclick="jumpPracticeLesson('${escJsAttr(lb.lessonId)}')">🎯 Luyện bài ${esc(lb.lessonId)}</button>` : ''}
        <button type="button" class="btn btn-primary btn-sm" id="btnLabFullscreen" onclick="toggleLabStudioFullscreen()">🖥️ Chiếu toàn màn hình</button>
      </div>
    `;
  }
  if (inq) {
    const steps = Array.isArray(lb.inquirySteps) ? lb.inquirySteps.filter(Boolean) : [];
    if (!lb.pascoNote && !steps.length) {
      inq.style.display = 'none';
    } else {
      inq.style.display = 'block';
      inq.innerHTML = `
        ${lb.pascoNote ? `<div style="margin-bottom:${steps.length ? '6px' : '0'};"><b>🧪 Kết nối thực nghiệm (PASCO / STEM):</b> ${esc(lb.pascoNote)}</div>` : ''}
        ${steps.length ? `<div><b>📋 Phiếu nhiệm vụ khám phá 3 bước:</b><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>` : ''}
      `;
      typeset(inq);
    }
  }
}

function reloadActiveStudioLab() {
  if (_activeStudioLabId) selectStudioLab(_activeStudioLabId);
}

function toggleLabStudioFullscreen() {
  const studio = document.getElementById('labStudioRoot');
  const btn = document.getElementById('btnLabFullscreen');
  if (!studio) return;
  const isFs = studio.classList.toggle('is-fullscreen');
  if (btn) btn.textContent = isFs ? '✕ Thu nhỏ Lab' : '🖥️ Chiếu toàn màn hình';
}

function broadcastThemeToLabIframes() {
  const ifr = document.getElementById('activeLabIframe');
  if (!ifr || !ifr.contentWindow) return;
  try {
    ifr.contentWindow.postMessage({
      type: 'VL10_THEME',
      dark: document.body.classList.contains('dark'),
      studentClass: stu?.cls || ''
    }, '*');
  } catch {}
}

// Two-way postMessage Bridge for custom teacher-authored Labs (Zero-PII + anti-farm XP cap)
window.addEventListener('message', (ev) => {
  const d = ev.data;
  if (!d || typeof d !== 'object') return;
  if (d.type === 'VL10_LAB_READY') {
    broadcastThemeToLabIframes();
    return;
  }
  if (d.type === 'VL10_LAB_COMPLETE') {
    const lid = String(d.labId || _activeStudioLabId || 'LAB_CUSTOM');
    const pts = Math.max(5, Math.min(25, Number(d.xp || 15)));
    const note = String(d.note || 'Hoàn thành nhiệm vụ thực nghiệm trong Phòng Lab!').slice(0, 120);
    if (stu.labExplored) stu.labExplored[lid] = true;
    if (!stu.daily || stu.daily.date !== todayStr()) stu.daily = { date: todayStr(), count: 0, labHits: 0 };
    if ((stu.daily.labHits || 0) < 4) {
      stu.daily.labHits = (stu.daily.labHits || 0) + 1;
      addXP(pts, note);
    } else {
      saveStu(true);
      toast(`🎉 ${note} (Đã nhận đủ 4 lượt thưởng XP Phòng Lab hôm nay)`);
    }
  }
});

// Backward compatibility alias for v7.9.2 buttons
function switchLab(n) {
  const target = LABS.find(lb => lb.mode === 'builtin' && Number(lb.builtinSlot) === Number(n));
  if (target) selectStudioLab(target.id);
}