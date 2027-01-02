/* ==================== BUILT-IN HK1 VIRTUAL LABS (LAB 1, 2, 3) ==================== */
function drawArrow(ctx, x1, y1, x2, y2, color, width = 2.6, label = '', labelDx = 6, labelDy = -6) {
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  const hl = Math.min(11, Math.max(6, len * 0.28));
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - hl * Math.cos(ang - 0.42), y2 - hl * Math.sin(ang - 0.42));
  ctx.lineTo(x2 - hl * Math.cos(ang + 0.42), y2 - hl * Math.sin(ang + 0.42));
  ctx.closePath(); ctx.fill();
  if (label) {
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.fillText(label, x2 + labelDx, y2 + labelDy);
  }
  ctx.restore();
}

/* --- LAB 1: Synchronized 1D Ox Track + v(t) Area + d(t) Parabola --- */
let lab1RAF = null, lab1Playing = false, lab1CurT = null;

function resetLab1Anim() {
  cancelAnimationFrame(lab1RAF);
  lab1Playing = false;
  lab1CurT = null;
  const b = document.getElementById('l1PlayBtn');
  if (b) b.textContent = '▶️ Chạy mô phỏng';
}
function toggleLab1Play() {
  const tmax = parseFloat(document.getElementById('l1t')?.value || '6');
  const b = document.getElementById('l1PlayBtn');
  if (lab1Playing) {
    cancelAnimationFrame(lab1RAF); lab1Playing = false;
    if (b) b.textContent = '▶️ Tiếp tục';
    return;
  }
  if (lab1CurT === null || lab1CurT >= tmax) lab1CurT = 0;
  lab1Playing = true;
  if (b) b.textContent = '⏸️ Tạm dừng';
  let last = performance.now();
  function tick(ts) {
    const dt = Math.min(0.05, (ts - last) / 1000); last = ts;
    const spd = parseFloat(document.getElementById('l1Speed')?.value || '1');
    lab1CurT += dt * spd;
    if (lab1CurT >= tmax) {
      lab1CurT = tmax;
      updateLab1();
      lab1Playing = false;
      if (b) b.textContent = '▶️ Chạy lại';
      return;
    }
    updateLab1();
    if (lab1Playing) lab1RAF = requestAnimationFrame(tick);
  }
  lab1RAF = requestAnimationFrame(tick);
}
function presetLab1(v0, a, t) {
  resetLab1Anim();
  document.getElementById('l1v0').value = v0;
  document.getElementById('l1a').value = a;
  document.getElementById('l1t').value = t;
  updateLab1();
  toggleLab1Play();
}
function updateLab1() {
  const cv = document.getElementById('lab1Canvas');
  if (!cv) return;
  const v0 = parseFloat(document.getElementById('l1v0').value);
  const a = parseFloat(document.getElementById('l1a').value);
  const tmax = parseFloat(document.getElementById('l1t').value);
  document.getElementById('l1v0Val').textContent = v0;
  document.getElementById('l1aVal').textContent = a;
  document.getElementById('l1tVal').textContent = tmax;

  const tCursor = lab1CurT === null ? tmax : Math.min(tmax, lab1CurT);
  const vtEnd = v0 + a * tmax;
  const vCur = v0 + a * tCursor;
  const dCur = v0 * tCursor + 0.5 * a * tCursor * tCursor;
  const dTot = v0 * tmax + 0.5 * a * tmax * tmax;

  let tTurn = null;
  if (a !== 0) {
    const tr = -v0 / a;
    if (tr > 0 && tr < tmax) tTurn = tr;
  }
  const calcAreasUpTo = (T) => {
    let sp = 0, sn = 0;
    const d1 = v0 * T + 0.5 * a * T * T;
    if (tTurn && T > tTurn) {
      const da = v0 * tTurn + 0.5 * a * tTurn * tTurn;
      const db = d1 - da;
      if (da >= 0) sp += da; else sn += Math.abs(da);
      if (db >= 0) sp += db; else sn += Math.abs(db);
    } else {
      if (d1 >= 0) sp += d1; else sn += Math.abs(d1);
    }
    return { sp, sn, sTot: sp + sn };
  };
  const arCur = calcAreasUpTo(tCursor);
  const sPos = arCur.sp, sNeg = arCur.sn;

  let dMin = 0, dMax = 0;
  for (let i = 0; i <= 60; i++) {
    const ti = (i / 60) * tmax;
    const di = v0 * ti + 0.5 * a * ti * ti;
    if (di < dMin) dMin = di;
    if (di > dMax) dMax = di;
  }
  const dSpan = Math.max(10, Math.abs(dMin), Math.abs(dMax)) * 1.18;

  const ctx = cv.getContext('2d');
  const dark = document.body.classList.contains('dark');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = dark ? '#0F172A' : '#FFFFFF';
  ctx.fillRect(0, 0, W, H);
  const fg = dark ? '#E2E8F0' : '#1E293B';
  const grid = dark ? '#1E293B' : '#E2E8F0';

  // Top strip: Synchronized 1D Ox Track
  const trX0 = 56, trW = W - 112, trY = 48;
  ctx.fillStyle = dark ? '#18253A' : '#F0FDFA';
  ctx.fillRect(20, 10, W - 40, 64);
  ctx.strokeStyle = dark ? '#25344D' : '#99F6E4'; ctx.lineWidth = 1.2;
  ctx.strokeRect(20, 10, W - 40, 64);
  ctx.fillStyle = fg; ctx.font = 'bold 11.5px Segoe UI';
  ctx.fillText(`🚗 Trục chuyển động Ox (t = ${tCursor.toFixed(2)}s | x = ${dCur.toFixed(1)}m | v = ${vCur.toFixed(1)}m/s)`, 30, 26);

  const mapTrackX = x => trX0 + ((x + dSpan) / (2 * dSpan)) * trW;
  ctx.strokeStyle = '#64748B'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(trX0, trY); ctx.lineTo(trX0 + trW, trY); ctx.stroke();
  drawArrow(ctx, trX0 + trW - 14, trY, trX0 + trW + 6, trY, '#64748B', 2, 'Ox', 4, 4);
  const oxPx = mapTrackX(0);
  ctx.strokeStyle = '#0D9488'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(oxPx, trY - 9); ctx.lineTo(oxPx, trY + 9); ctx.stroke();
  ctx.fillStyle = '#0D9488'; ctx.font = 'bold 10.5px Segoe UI'; ctx.fillText('O (0m)', oxPx - 14, trY + 21);
  if (tTurn) {
    const dTurn = v0 * tTurn + 0.5 * a * tTurn * tTurn;
    const txPx = mapTrackX(dTurn);
    ctx.fillStyle = '#DC2626'; ctx.beginPath(); ctx.arc(txPx, trY, 4, 0, Math.PI * 2); ctx.fill();
    ctx.font = '10px Segoe UI'; ctx.fillText(`Quay đầu (${dTurn.toFixed(1)}m)`, txPx - 32, trY + 21);
  }
  const cartX = mapTrackX(dCur);
  ctx.fillStyle = '#004D40';
  ctx.fillRect(cartX - 13, trY - 10, 26, 16);
  ctx.fillStyle = '#FF9800';
  ctx.beginPath(); ctx.arc(cartX - 7, trY + 6, 3.5, 0, Math.PI * 2); ctx.arc(cartX + 7, trY + 6, 3.5, 0, Math.PI * 2); ctx.fill();
  if (Math.abs(vCur) > 0.3) {
    const vLen = Math.max(16, Math.min(62, Math.abs(vCur) * 3.5)) * Math.sign(vCur);
    drawArrow(ctx, cartX, trY - 13, cartX + vLen, trY - 13, '#DC2626', 2.2, 'v⃗', vCur >= 0 ? 3 : -14, 4);
  }

  // Bottom Left: v(t) | Bottom Right: d(t)
  const p1 = { x0: 50, y0: 102, w: 310, h: 242, title: 'Đồ thị v(t) [m/s] — S₊ (xanh), S₋ (đỏ)' };
  const p2 = { x0: 426, y0: 102, w: 310, h: 242, title: 'Đồ thị Độ dịch chuyển d(t) [m]' };

  const vMaxAbs = Math.max(12, Math.abs(v0), Math.abs(vtEnd)) * 1.15;
  const mapX1 = t => p1.x0 + (t / tmax) * p1.w;
  const mapY1 = v => p1.y0 + p1.h / 2 - (v / vMaxAbs) * (p1.h / 2 - 12);
  ctx.strokeStyle = grid; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gy = p1.y0 + (p1.h / 4) * i;
    ctx.beginPath(); ctx.moveTo(p1.x0, gy); ctx.lineTo(p1.x0 + p1.w, gy); ctx.stroke();
  }
  const yZero1 = mapY1(0);
  const shadeSeg = (ta, tb, va, vb) => {
    const avg = (va + vb) / 2;
    ctx.fillStyle = avg >= 0 ? 'rgba(5,150,105,0.28)' : 'rgba(239,68,68,0.28)';
    ctx.beginPath(); ctx.moveTo(mapX1(ta), yZero1); ctx.lineTo(mapX1(ta), mapY1(va));
    ctx.lineTo(mapX1(tb), mapY1(vb)); ctx.lineTo(mapX1(tb), yZero1); ctx.closePath(); ctx.fill();
  };
  if (tTurn && tCursor > tTurn) { shadeSeg(0, tTurn, v0, 0); shadeSeg(tTurn, tCursor, 0, vCur); }
  else shadeSeg(0, tCursor, v0, vCur);

  ctx.strokeStyle = fg; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(p1.x0, p1.y0); ctx.lineTo(p1.x0, p1.y0 + p1.h); ctx.moveTo(p1.x0, yZero1); ctx.lineTo(p1.x0 + p1.w, yZero1); ctx.stroke();
  ctx.strokeStyle = '#0D9488'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(mapX1(0), mapY1(v0)); ctx.lineTo(mapX1(tmax), mapY1(vtEnd)); ctx.stroke();
  if (tTurn) {
    ctx.fillStyle = '#DC2626';
    ctx.beginPath(); ctx.arc(mapX1(tTurn), yZero1, 5, 0, Math.PI * 2); ctx.fill();
    ctx.font = 'bold 10.5px Segoe UI'; ctx.fillText(`Đổi chiều t=${tTurn.toFixed(1)}s`, mapX1(tTurn) - 34, yZero1 - 10);
  }
  ctx.fillStyle = '#D97706'; ctx.beginPath(); ctx.arc(mapX1(tCursor), mapY1(vCur), 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = fg; ctx.font = 'bold 12px Segoe UI'; ctx.fillText(p1.title, p1.x0, 92);
  ctx.font = '11px Segoe UI';
  ctx.fillText(`v₀=${v0}`, p1.x0 - 42, mapY1(v0) + 4);
  ctx.fillText(`v=${vtEnd.toFixed(1)}`, mapX1(tmax) - 34, mapY1(vtEnd) - 7);
  ctx.fillText(`${tmax}s`, p1.x0 + p1.w - 14, yZero1 + 14);

  const mapX2 = t => p2.x0 + (t / tmax) * p2.w;
  const mapY2 = d => p2.y0 + p2.h / 2 - (d / dSpan) * (p2.h / 2 - 12);
  const yZero2 = mapY2(0);
  ctx.strokeStyle = grid; ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const gy = p2.y0 + (p2.h / 4) * i;
    ctx.beginPath(); ctx.moveTo(p2.x0, gy); ctx.lineTo(p2.x0 + p2.w, gy); ctx.stroke();
  }
  ctx.strokeStyle = fg; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(p2.x0, p2.y0); ctx.lineTo(p2.x0, p2.y0 + p2.h); ctx.moveTo(p2.x0, yZero2); ctx.lineTo(p2.x0 + p2.w, yZero2); ctx.stroke();
  ctx.strokeStyle = '#D97706'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 80; i++) {
    const ti = (i / 80) * tmax;
    const di = v0 * ti + 0.5 * a * ti * ti;
    if (i === 0) ctx.moveTo(mapX2(ti), mapY2(di)); else ctx.lineTo(mapX2(ti), mapY2(di));
  }
  ctx.stroke();
  ctx.fillStyle = '#0D9488'; ctx.beginPath(); ctx.arc(mapX2(tCursor), mapY2(dCur), 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = fg; ctx.font = 'bold 12px Segoe UI'; ctx.fillText(p2.title, p2.x0, 92);
  ctx.font = '11px Segoe UI';
  ctx.fillText(`d=${dTot.toFixed(1)}m`, mapX2(tmax) - 42, mapY2(dTot) - 8);
  ctx.fillText(`${tmax}s`, p2.x0 + p2.w - 14, yZero2 + 14);

  let stateMsg = '';
  if (a === 0) stateMsg = '📏 Chuyển động thẳng đều (a = 0): v không đổi, d-t là đường thẳng.';
  else if (tTurn) stateMsg = `🔁 Đổi chiều tại t = ${tTurn.toFixed(2)}s! Độ dịch chuyển d = S₊ − S₋ = ${(sPos-sNeg).toFixed(1)}m, còn Quãng đường s = S₊ + S₋ = ${(sPos+sNeg).toFixed(1)}m.`;
  else if (v0 * a >= 0 && (v0 !== 0 || a !== 0)) stateMsg = `🚀 NHANH DẦN ĐỀU (a·v ≥ 0${a<0?', lưu ý a < 0 và v < 0 cùng dấu nên nhanh dần theo chiều âm!':''}).`;
  else stateMsg = '🛑 CHẬM DẦN ĐỀU (a·v < 0): vận tốc giảm dần tiến về 0.';
  document.getElementById('l1Insight').textContent = stateMsg;
  document.getElementById('lab1Readout').innerHTML = `
    <div class="lab-stat">Vận tốc v(t)<b>${vCur.toFixed(1)} m/s</b></div>
    <div class="lab-stat">Độ dịch chuyển d = S₊−S₋<b>${dCur.toFixed(1)} m</b></div>
    <div class="lab-stat">Quãng đường s = S₊+S₋<b>${arCur.sTot.toFixed(1)} m</b></div>
    <div class="lab-stat">S₊ / S₋<b>+${sPos.toFixed(1)} / -${sNeg.toFixed(1)} m</b></div>
  `;
}

/* --- LAB 2: Projectile Motion (RK2 Quadratic Drag + Target Challenge) --- */
let lab2RAF = null, lab2T = 0, lab2Running = false, lab2Compare = false;
let lab2Target = null, lab2HitAwarded = false;

function toggleLab2Target() {
  const hint = document.getElementById('l2TargetHint');
  const btn = document.getElementById('l2TargetBtn');
  if (lab2Target) {
    lab2Target = null;
    if (hint) hint.style.display = 'none';
    if (btn) btn.textContent = '🎯 Thử thách bắn bia';
    resetLab2(); return;
  }
  lab2Compare = false;
  const tx = 20 + Math.floor(Math.random() * 55);
  const ty = Math.floor(Math.random() * 14);
  lab2Target = { x: tx, y: ty, r: 2.8, hit: false };
  lab2HitAwarded = false;
  if (btn) btn.textContent = '✕ Tắt bia mục tiêu';
  if (hint) {
    hint.style.display = 'block';
    hint.textContent = `🎯 Bia mục tiêu ở tọa độ (X = ${tx} m, Y = ${ty} m). Tính v₀, góc α, độ cao h rồi bấm "▶️ Phóng bi" để bắn trúng (+15 XP)!`;
  }
  resetLab2();
}
function presetLab2(kind) {
  lab2Compare = (kind === 'compare3060');
  if (kind === 'horiz') {
    document.getElementById('l2h').value = 25; document.getElementById('l2v0').value = 18; document.getElementById('l2ang').value = 0;
    document.getElementById('l2Freefall').checked = true;
  } else if (kind === 'oblique45') {
    document.getElementById('l2h').value = 0; document.getElementById('l2v0').value = 25; document.getElementById('l2ang').value = 45;
    document.getElementById('l2Freefall').checked = false;
  } else {
    document.getElementById('l2h').value = 0; document.getElementById('l2v0').value = 26; document.getElementById('l2ang').value = 30;
    document.getElementById('l2Freefall').checked = false;
  }
  resetLab2(); playLab2();
}
function simProjectile(h, v0, deg, dragOn) {
  const g = 10, rad = deg * Math.PI / 180;
  let x = 0, y = h, vx = v0 * Math.cos(rad), vy = v0 * Math.sin(rad);
  const dt = 0.01, pts = [{ t: 0, x, y, vx, vy }];
  const k = dragOn ? 0.016 : 0;
  let t = 0, maxH = h;
  const deriv = (cvx, cvy) => {
    const spd = Math.hypot(cvx, cvy);
    return { ax: -k * spd * cvx, ay: -g - k * spd * cvy };
  };
  while (y >= 0 && t < 16) {
    const d1 = deriv(vx, vy);
    const vxMid = vx + 0.5 * d1.ax * dt, vyMid = vy + 0.5 * d1.ay * dt;
    const d2 = deriv(vxMid, vyMid);
    const nx = x + vxMid * dt, ny = y + vyMid * dt;
    vx += d2.ax * dt; vy += d2.ay * dt;
    if (ny <= 0 && y > 0) {
      const frac = y / (y - ny);
      x += (nx - x) * frac; y = 0; t += dt * frac;
      pts.push({ t, x, y: 0, vx, vy }); break;
    }
    x = nx; y = ny; t += dt;
    if (y > maxH) maxH = y;
    pts.push({ t, x, y: Math.max(0, y), vx, vy });
    if (y <= 0) break;
  }
  return { pts, tEnd: t, L: x, H: maxH, vEnd: Math.hypot(vx, vy) };
}
function resetLab2() {
  cancelAnimationFrame(lab2RAF); lab2Running = false; lab2T = 0;
  if (lab2Target) lab2Target.hit = false;
  drawLab2Frame(999);
}
function playLab2() {
  cancelAnimationFrame(lab2RAF); lab2Running = true; lab2T = 0;
  if (lab2Target) lab2Target.hit = false;
  lab2HitAwarded = false;
  let lastTs = performance.now();
  function step(ts) {
    const dt = Math.min(0.04, (ts - lastTs) / 1000); lastTs = ts;
    lab2T += dt * 1.3;
    const done = drawLab2Frame(lab2T);
    if (!done && lab2Running) lab2RAF = requestAnimationFrame(step);
    else lab2Running = false;
  }
  lab2RAF = requestAnimationFrame(step);
}
function drawLab2Frame(curT) {
  const cv = document.getElementById('lab2Canvas');
  if (!cv) return true;
  const h = parseFloat(document.getElementById('l2h').value);
  const v0 = parseFloat(document.getElementById('l2v0').value);
  const ang = parseFloat(document.getElementById('l2ang').value);
  const dragOn = document.getElementById('l2Drag').checked;
  const ffOn = document.getElementById('l2Freefall').checked;
  document.getElementById('l2hVal').textContent = h;
  document.getElementById('l2v0Val').textContent = v0;
  document.getElementById('l2angVal').textContent = ang;

  const ideal = simProjectile(h, v0, ang, false);
  const activeSim = dragOn ? simProjectile(h, v0, ang, true) : ideal;
  const comp60 = lab2Compare ? simProjectile(h, v0, 60, dragOn) : null;
  const maxX = Math.max(45, ideal.L * 1.15, comp60 ? comp60.L * 1.15 : 0, lab2Target ? lab2Target.x * 1.25 : 0);
  const maxY = Math.max(30, ideal.H * 1.22, comp60 ? comp60.H * 1.22 : 0, lab2Target ? (lab2Target.y + 12) * 1.2 : 0);

  const ctx = cv.getContext('2d');
  const dark = document.body.classList.contains('dark');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = dark ? '#0F172A' : '#FFFFFF'; ctx.fillRect(0, 0, W, H);
  const padL = 46, padB = 34, padT = 22, padR = 24;
  const pw = W - padL - padR, ph = H - padT - padB;
  const mx = x => padL + (x / maxX) * pw;
  const my = y => padT + ph - (y / maxY) * ph;

  ctx.strokeStyle = dark ? '#1E293B' : '#E2E8F0'; ctx.lineWidth = 1;
  for (let i = 0; i <= 5; i++) {
    const gy = padT + (ph / 5) * i;
    ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(W - padR, gy); ctx.stroke();
  }
  ctx.fillStyle = dark ? '#1E293B' : '#DCFCE7'; ctx.fillRect(padL, my(0), pw, padB - 6);
  ctx.strokeStyle = '#059669'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(padL, my(0)); ctx.lineTo(W - padR, my(0)); ctx.stroke();
  if (h > 0) { ctx.fillStyle = '#94A3B8'; ctx.fillRect(mx(0) - 10, my(h), 12, my(0) - my(h)); }

  if (lab2Target) {
    const tx = mx(lab2Target.x), ty = my(lab2Target.y);
    ctx.strokeStyle = '#DC2626'; ctx.lineWidth = 2.5;
    ctx.fillStyle = lab2Target.hit ? '#10B981' : '#FEE2E2';
    ctx.beginPath(); ctx.arc(tx, ty, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#DC2626'; ctx.beginPath(); ctx.arc(tx, ty, 4, 0, Math.PI * 2); ctx.fill();
    ctx.font = 'bold 11px Segoe UI'; ctx.fillText(`🎯 (${lab2Target.x}m, ${lab2Target.y}m)`, tx - 28, ty - 15);
  }
  const drawCurve = (sim, color, dashed = false) => {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2.6;
    if (dashed) ctx.setLineDash([6, 4]);
    ctx.beginPath();
    sim.pts.forEach((p, idx) => { if (idx === 0) ctx.moveTo(mx(p.x), my(p.y)); else ctx.lineTo(mx(p.x), my(p.y)); });
    ctx.stroke(); ctx.restore();
  };
  if (dragOn) { drawCurve(ideal, '#94A3B8', true); drawCurve(activeSim, '#DC2626', false); }
  else drawCurve(ideal, '#0D9488', false);
  if (comp60) drawCurve(comp60, '#4338CA', true);

  const pt = activeSim.pts.find(p => p.t >= curT) || activeSim.pts[activeSim.pts.length - 1];
  const bx = mx(pt.x), by = my(pt.y), vScale = 2.0;
  drawArrow(ctx, bx, by, bx + pt.vx * vScale, by, '#2563EB', 2.2, `vx=${pt.vx.toFixed(1)}`, 4, -4);
  drawArrow(ctx, bx, by, bx, by - pt.vy * vScale, '#D97706', 2.2, `vy=${pt.vy.toFixed(1)}`, 6, 4);
  drawArrow(ctx, bx, by, bx + pt.vx * vScale, by - pt.vy * vScale, '#DC2626', 2.4, 'v⃗', 4, -6);
  if (pt.y > 1) drawArrow(ctx, bx, by, bx, by + 26, '#059669', 2, 'g⃗', -18, 4);
  ctx.fillStyle = '#004D40'; ctx.beginPath(); ctx.arc(bx, by, 7, 0, Math.PI * 2); ctx.fill();

  if (lab2Target && lab2Running && !lab2Target.hit) {
    if (Math.hypot(pt.x - lab2Target.x, pt.y - lab2Target.y) <= lab2Target.r) {
      lab2Target.hit = true;
      if (!lab2HitAwarded) {
        lab2HitAwarded = true;
        const hint = document.getElementById('l2TargetHint');
        if (hint) hint.textContent = `🎉 TRÚNG BIA TẠI (${lab2Target.x}m, ${lab2Target.y}m)! Tư duy Kĩ sư tuyệt đỉnh!`;
        if ((stu.daily.labHits || 0) < 4) { stu.daily.labHits = (stu.daily.labHits || 0) + 1; addXP(15, 'Trúng bia Thử thách Ném 2D!'); }
        else toast('🎉 Trúng bia hoàn hảo!');
      }
    }
  }
  if (ffOn && h > 0 && ang === 0) {
    const tff = Math.min(curT, Math.sqrt(2 * h / 10));
    const yff = Math.max(0, h - 0.5 * 10 * tff * tff);
    ctx.save(); ctx.strokeStyle = '#94A3B8'; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(mx(0), my(yff)); ctx.lineTo(bx, my(yff)); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#F59E0B'; ctx.beginPath(); ctx.arc(mx(0), my(yff), 6.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = dark ? '#E2E8F0' : '#1E293B'; ctx.font = 'bold 11.5px Segoe UI';
  ctx.fillText(
    (dragOn ? '--- Lí tưởng (xám)   — Thực tế có lực cản RK2 (đỏ)' : '— Parabol lí tưởng (xanh)') +
    (comp60 ? (dragOn ? '   --- 60° có cản' : '   --- Góc phụ 60° (cùng tầm xa L!)') : ''),
    padL + 4, 15
  );
  document.getElementById('lab2Readout').innerHTML = `
    <div class="lab-stat">Thời gian bay t<b>${activeSim.tEnd.toFixed(2)} s</b></div>
    <div class="lab-stat">Tầm cao H_max<b>${activeSim.H.toFixed(1)} m</b></div>
    <div class="lab-stat">Tầm bay xa L<b>${activeSim.L.toFixed(1)} m</b></div>
    <div class="lab-stat">Tốc độ chạm đất<b>${activeSim.vEnd.toFixed(1)} m/s</b></div>
    ${dragOn ? `<div class="lab-stat" style="background:var(--danger-soft);">Giảm tầm xa do cản<b>-${Math.round((1 - activeSim.L / Math.max(0.1, ideal.L)) * 100)}% (L₀=${ideal.L.toFixed(1)}m)</b></div>` : ''}
  `;
  return curT >= activeSim.tEnd;
}

/* --- LAB 3: FBD Friction & Inclined Plane (Strict mu_t <= mu_n + Phase Graph) --- */
function presetLab3(m, ang, f, mun, mut) {
  document.getElementById('l3m').value = m;
  document.getElementById('l3ang').value = ang;
  document.getElementById('l3f').value = f;
  document.getElementById('l3mun').value = mun;
  document.getElementById('l3mut').value = Math.min(mun, mut);
  updateLab3();
}
function updateLab3() {
  const cv = document.getElementById('lab3Canvas');
  if (!cv) return;
  const m = parseFloat(document.getElementById('l3m').value);
  const ang = parseFloat(document.getElementById('l3ang').value);
  const Fk = parseFloat(document.getElementById('l3f').value);
  const g = parseFloat(document.getElementById('l3g')?.value || '10');
  let mun = parseFloat(document.getElementById('l3mun').value);
  let mut = parseFloat(document.getElementById('l3mut').value);
  let clampedNote = '';
  if (mut > mun) { mut = mun; document.getElementById('l3mut').value = mut; clampedNote = ' (Tự khóa μ_t ≤ μ_n)'; }

  document.getElementById('l3mVal').textContent = m;
  document.getElementById('l3angVal').textContent = ang;
  document.getElementById('l3fVal').textContent = Fk;
  document.getElementById('l3munVal').textContent = mun.toFixed(2);
  document.getElementById('l3mutVal').textContent = mut.toFixed(2);

  const rad = ang * Math.PI / 180;
  const P = m * g, Px = P * Math.sin(rad), Py = P * Math.cos(rad), N = Py;
  const FmsnMax = mun * N, Fmst = mut * N, Fdrive = Fk - Px;
  let state = '', FmsSigned = 0, acc = 0;
  if (Math.abs(Fdrive) < 0.05) { state = '⚖️ CÂN BẰNG KHÔNG MA SÁT (F = Pₓ ⇒ F_msn = 0, a = 0)'; }
  else if (Math.abs(Fdrive) <= FmsnMax + 1e-6) {
    state = Fdrive < 0 ? '🛑 ĐỨNG YÊN (Xu hướng trượt xuống ⇒ F_msn hướng LÊN dốc)' : '🛑 ĐỨNG YÊN (Xu hướng trượt lên ⇒ F_msn hướng XUỐNG dốc)';
    FmsSigned = -Fdrive;
  } else if (Fdrive > FmsnMax) { state = '⬆️ ĐANG TRƯỢT LÊN DỐC (F_mst hướng XUỐNG dốc)'; FmsSigned = -Fmst; acc = (Fdrive - Fmst) / m; }
  else { state = '⬇️ ĐANG TRƯỢT XUỐNG DỐC (F_mst hướng LÊN dốc)'; FmsSigned = +Fmst; acc = (Fdrive + Fmst) / m; }
  document.getElementById('l3Status').textContent = `${state} • a = ${acc.toFixed(2)} m/s²${clampedNote}`;

  const ctx = cv.getContext('2d');
  const dark = document.body.classList.contains('dark');
  const W = cv.width, H = cv.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = dark ? '#0F172A' : '#FFFFFF'; ctx.fillRect(0, 0, W, H);

  const bx0 = 86, by0 = 278, planeLen = 350;
  const bx1 = bx0 + planeLen * Math.cos(rad), by1 = by0 - planeLen * Math.sin(rad);
  ctx.fillStyle = dark ? '#1E293B' : '#E2E8F0';
  ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(bx1, by0); ctx.lineTo(bx1, by1); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#0D9488'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(bx0, by0); ctx.lineTo(bx1, by1); ctx.stroke();

  const ux = Math.cos(rad), uy = -Math.sin(rad), nx = -Math.sin(rad), ny = -Math.cos(rad);
  const midX = (bx0 + bx1) / 2, midY = (by0 + by1) / 2;
  const cx = midX + nx * 24, cy = midY + ny * 24;

  ctx.save(); ctx.translate(cx, cy); ctx.rotate(-rad);
  ctx.fillStyle = '#FEF3C7'; ctx.strokeStyle = '#D97706'; ctx.lineWidth = 2.4;
  ctx.fillRect(-32, -22, 64, 44); ctx.strokeRect(-32, -22, 64, 44);
  ctx.fillStyle = '#78350F'; ctx.font = 'bold 13px Segoe UI'; ctx.fillText(`${m} kg`, -16, 5);
  ctx.restore();

  const maxF = Math.max(60, P, Fk, N, Math.abs(FmsSigned)), sc = 92 / maxF;
  drawArrow(ctx, cx, cy, cx, cy + P * sc, '#DC2626', 3, `P=${P.toFixed(1)}N`, 6, 4);
  if (ang > 0) {
    ctx.save(); ctx.setLineDash([4, 3]);
    drawArrow(ctx, cx, cy, cx - ux * Px * sc, cy - uy * Px * sc, '#F97316', 2, `Px=${Px.toFixed(1)}`, -52, 14);
    drawArrow(ctx, cx, cy, cx - nx * Py * sc, cy - ny * Py * sc, '#FB923C', 2, `Py=${Py.toFixed(1)}`, 6, 12);
    ctx.restore();
  }
  drawArrow(ctx, cx, cy, cx + nx * N * sc, cy + ny * N * sc, '#2563EB', 3, `N=${N.toFixed(1)}N`, 6, -4);
  if (Fk > 0) drawArrow(ctx, cx, cy, cx + ux * Fk * sc, cy + uy * Fk * sc, '#7C3AED', 3, `F=${Fk}N`, 6, -6);
  if (Math.abs(FmsSigned) > 0.25) drawArrow(ctx, midX, midY, midX + ux * FmsSigned * sc, midY + uy * FmsSigned * sc, '#059669', 3, `Fms=${Math.abs(FmsSigned).toFixed(1)}N`, 4, 15);

  // Right Phase Graph
  const gx = 510, gy = 48, gw = 226, gh = 195;
  ctx.strokeStyle = dark ? '#334155' : '#CBD5E1'; ctx.lineWidth = 1.2;
  ctx.strokeRect(gx, gy, gw, gh);
  ctx.fillStyle = dark ? '#E2E8F0' : '#1E293B'; ctx.font = 'bold 11.5px Segoe UI';
  ctx.fillText('Đồ thị F_ms theo |F − Pₓ| (Nghỉ → Trượt)', gx - 10, gy - 10);
  const fRefMax = Math.max(FmsnMax * 2.2, Math.abs(Fdrive) * 1.15, 40);
  const mxG = f => gx + Math.min(1, f / fRefMax) * (gw - 18) + 9;
  const myG = f => gy + gh - 14 - Math.min(1, f / Math.max(FmsnMax * 1.35, 30)) * (gh - 28);
  ctx.strokeStyle = '#059669'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.moveTo(mxG(0), myG(0)); ctx.lineTo(mxG(FmsnMax), myG(FmsnMax)); ctx.lineTo(mxG(FmsnMax), myG(Fmst)); ctx.lineTo(mxG(fRefMax), myG(Fmst)); ctx.stroke();
  ctx.fillStyle = '#DC2626'; ctx.beginPath(); ctx.arc(mxG(Math.abs(Fdrive)), myG(Math.abs(FmsSigned)), 6, 0, Math.PI * 2); ctx.fill();
  ctx.font = '10.5px Segoe UI'; ctx.fillStyle = dark ? '#94A3B8' : '#475569';
  ctx.fillText(`F_msn max = ${FmsnMax.toFixed(1)} N`, gx + 8, gy + 16);
  ctx.fillText(`F_mst = ${Fmst.toFixed(1)} N`, gx + 8, gy + 31);
  ctx.fillText(`|F − Pₓ| = ${Math.abs(Fdrive).toFixed(1)} N`, gx + 8, gy + 46);

  document.getElementById('lab3Readout').innerHTML = `
    <div class="lab-stat">Áp lực N = P·cosα<b>${N.toFixed(1)} N</b></div>
    <div class="lab-stat">Thành phần Pₓ = P·sinα<b>${Px.toFixed(1)} N</b></div>
    <div class="lab-stat">Ma sát hiện tại F_ms<b>${Math.abs(FmsSigned).toFixed(1)} N</b></div>
    <div class="lab-stat">Gia tốc a (g=${g})<b>${acc.toFixed(2)} m/s²</b></div>
  `;
}