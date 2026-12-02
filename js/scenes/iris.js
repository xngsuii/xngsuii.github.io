/* HOME 배너 장면 — 붓꽃 (2026-12-03)
   오른쪽 아래에서 올라온 줄기가 왼쪽 위로 뻗고, 그 끝에 꽃 한 송이(위로 선 꽃잎 셋 + 늘어진
   꽃잎 셋)와 옆으로 닫힌 봉오리 둘, 가늘고 긴 잎. 꽃잎은 보라 점, 줄기·잎은 초록 결.
   마우스: 올리면 꽃 전체가 은은하게 빛나고(뒤에 보라 후광), 누르면 꽃잎이 가운데로 움츠러들었다가
   3초쯤 뒤 천천히 다시 피고, 끌면 블랙홀처럼 다른 각도에서 봅니다(한계 있음, 놓으면 제자리).
   둘레에는 빛을 받는 듯한 작은 빛 알갱이가 떠오릅니다. 세로로 긴 배너(오른쪽 기둥·정방형)에
   맞춰 그렸고, 가로형에서는 작게 가운데에 섭니다. */
(function(){
  var hash = HomeScene.util.hash;

  /* ---------- 작은 벡터 도구 ---------- */
  function add(a, b){ return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b){ return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k){ return [a[0] * k, a[1] * k, a[2] * k]; }
  function lerp3(a, b, t){ return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function norm(a){ var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross(a, b){ return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function bez(P0, P1, P2, u){ var m = 1 - u; return [m*m*P0[0] + 2*m*u*P1[0] + u*u*P2[0], m*m*P0[1] + 2*m*u*P1[1] + u*u*P2[1], m*m*P0[2] + 2*m*u*P1[2] + u*u*P2[2]]; }
  function bezD(P0, P1, P2, u){ return add(mul(sub(P1, P0), 2 * (1 - u)), mul(sub(P2, P1), 2 * u)); }

  /* ---------- 줄기 — 오른쪽 아래(B) 에서 왼쪽 위의 꽃(F) 까지 ---------- */
  var STEM_B = [0.8, -2.5, 0.05], STEM_C = [0.3, -0.6, 0.1], FLOWER = [-0.25, 0.7, 0];
  var FLOWER_SIZE = 1.4;        // 꽃이 그림의 주인공 — 1.55 는 너무 커서 90% 로(주인 요청)
  var AXIS = norm(bezD(STEM_B, STEM_C, FLOWER, 1));          // 꽃의 축 = 줄기 끝의 방향
  function basisOf(ax){
    var e1 = norm(cross(ax, [0, 0, 1])), e2 = norm(cross(ax, e1));
    return [e1, e2];
  }
  /* 가지 끝 둘 — 오른쪽은 닫힌 봉오리, 왼쪽은 **작은 꽃**(큰 꽃과 함께 움츠렸다 다시 핌).
     작은 꽃을 왼쪽에 두는 까닭: 세로 배너에서는 줄기 밑동이 오른쪽 아래 끝에 붙어 있어서
     오른쪽에는 꽃잎이 펼쳐질 자리가 없습니다. */
  var BUDS = [
    { from: 0.45, tip: [1.05, -0.05, 0.25], size: 0.62 },
    { from: 0.26, tip: [-0.6, -1.5, -0.2], size: 0.85, open: true }
  ];
  /* 잎 — 밑동에서 위로 뻗는 가늘고 긴 띠 */
  var LEAVES = [
    { c: [0.2, -1.6, 0.15], tip: [-0.15, -0.75, 0.2], w: 0.12 },
    { c: [1.15, -1.8, -0.05], tip: [1.35, -1.0, -0.1], w: 0.1 },
    { c: [0.6, -1.5, -0.25], tip: [0.45, -0.55, -0.3], w: 0.09 }
  ];

  /* ---------- 꽃잎 한 장의 점들 ----------
     중심선은 2차 베지어(P0 → P1 → P2), 폭은 밑동과 끝에서 0. side = 폭 방향, out = 바깥 방향(오목함). */
  var NU = 20, NV = 11;
  function petal(out, P0, P1, P2, side, outDir, width, cup, k0, seed){
    for(var iu = 1; iu <= NU; iu++){
      var u = iu / NU;
      var B = bez(P0, P1, P2, u), D = bezD(P0, P1, P2, u);
      var w = width * Math.sin(Math.PI * Math.pow(u, 0.72));
      var nrm = norm(cross(D, side));
      for(var iv = 0; iv <= NV; iv++){
        var v = -1 + 2 * iv / NV;
        var Q = add(add(B, mul(side, v * w)), mul(outDir, cup * (v * v - 0.35) * w));
        var vein = 0.82 + 0.18 * Math.cos(v * 7 + u * 2);
        out.push({ x: Q[0], y: Q[1], z: Q[2], nx: nrm[0], ny: nrm[1], nz: nrm[2], m: 1,
                   k: k0 * vein * (0.85 + 0.15 * hash(seed + iu * 31 + iv)) });
      }
    }
  }
  /* 꽃 한 송이(또는 봉오리) — s = 1 활짝, 0 오므림. size 로 크기 */
  function bloom(out, F, ax, s, size, seed){
    var bs = basisOf(ax), e1 = bs[0], e2 = bs[1];
    for(var k = 0; k < 6; k++){
      var fall = k % 2 === 1;                                   // 번갈아 선 꽃잎 / 늘어진 꽃잎
      var phi = k * Math.PI / 3 + 0.5;
      var r = add(mul(e1, Math.cos(phi)), mul(e2, Math.sin(phi)));
      var side = add(mul(e1, -Math.sin(phi)), mul(e2, Math.cos(phi)));
      var P1o, P2o, Wo, cupo, P1c, P2c, Wc;
      if(fall){
        P1o = add(F, add(mul(r, 0.78), mul(ax, 0.18)));  P2o = add(F, add(mul(r, 1.18), mul(ax, -0.6)));  Wo = 0.46; cupo = 0.1;
      }else{
        P1o = add(F, add(mul(r, 0.3), mul(ax, 0.55)));   P2o = add(F, add(mul(r, 0.04), mul(ax, 1.08)));  Wo = 0.38; cupo = -0.14;
      }
      P1c = add(F, add(mul(r, 0.1), mul(ax, 0.42)));     P2c = add(F, add(mul(r, 0.015), mul(ax, 0.92))); Wc = 0.17;
      var P0 = F;
      var P1 = lerp3(P1c, P1o, s), P2 = lerp3(P2c, P2o, s);
      var sc = function(P){ return add(F, mul(sub(P, F), size)); };
      petal(out, P0, sc(P1), sc(P2), side, r, (Wc + (Wo - Wc) * s) * size, cupo * s, fall ? 0.95 : 0.8, seed + k * 997);
    }
  }
  /* 줄기·가지 — 가는 관(m=3, 결은 줄기 방향) */
  function tube(out, P0, P1, P2, rad, n, seed){
    for(var i = 0; i <= n; i++){
      var u = i / n, B = bez(P0, P1, P2, u), T = norm(bezD(P0, P1, P2, u));
      var bs = basisOf(T);
      for(var a = 0; a < 4; a++){
        var ang = a * Math.PI / 2 + hash(seed + i) * 0.6;
        var nn = add(mul(bs[0], Math.cos(ang)), mul(bs[1], Math.sin(ang)));
        var Q = add(B, mul(nn, rad));
        out.push({ x: Q[0], y: Q[1], z: Q[2], nx: nn[0], ny: nn[1], nz: nn[2], m: 3, tx: T[0], ty: T[1], tz: T[2],
                   k: 0.75 + 0.25 * hash(seed + i * 7 + a) });
      }
    }
  }
  /* 잎 — 끝으로 갈수록 가늘어지는 띠 */
  function leaf(out, L, seed){
    var P0 = STEM_B, P1 = L.c, P2 = L.tip;
    for(var i = 1; i <= 44; i++){
      var u = i / 44, B = bez(P0, P1, P2, u), T = norm(bezD(P0, P1, P2, u));
      var side = norm(cross(T, [0, 0, 1])), nrm = norm(cross(T, side));
      var w = L.w * (1 - Math.pow(u, 1.6));
      for(var j = -2; j <= 2; j++){
        var Q = add(B, mul(side, j / 2 * w));
        out.push({ x: Q[0], y: Q[1], z: Q[2], nx: nrm[0], ny: nrm[1], nz: nrm[2], m: 3, tx: T[0], ty: T[1], tz: T[2],
                   k: (0.6 + 0.4 * (1 - Math.abs(j) / 2)) * (0.8 + 0.2 * hash(seed + i * 5 + j)) });
      }
    }
  }

  /* 고정된 부분(줄기·잎·봉오리)은 한 번만 만들어 둡니다 — 꽃만 피고 오므라듭니다 */
  var STATIC = (function(){
    var a = [];
    tube(a, STEM_B, STEM_C, FLOWER, 0.05, 70, 11);
    LEAVES.forEach(function(L, i){ leaf(a, L, 500 + i * 101); });
    BUDS.forEach(function(bd, i){
      var at = bez(STEM_B, STEM_C, FLOWER, bd.from);
      var mid = add(lerp3(at, bd.tip, 0.5), [0, 0.25, 0]);
      tube(a, at, mid, bd.tip, 0.035, 26, 900 + i * 37);
      var ax = norm(bezD(at, mid, bd.tip, 1));
      bd.axis = ax;
      if(!bd.open) bloom(a, bd.tip, ax, 0, bd.size, 3000 + i * 211);   // 핀 꽃은 매 프레임 다시 그림
    });
    return a;
  })();
  var CENTER = [-0.15, -0.05, 0];       // 모델 전체의 가운데 — 이 점이 배너 가운데에 옵니다

  /* ---------- 빛 알갱이 — 가운데에서 폭 단위로(배너 높이가 바뀌어도 자리 그대로) ---------- */
  var MOTES = (function(){
    var a = [];
    for(var i = 0; i < 46; i++){
      a.push({ x: hash(i * 7 + 5) - 0.5, y: (hash(i * 13 + 9) - 0.5) * 2.4, v: 0.012 + 0.02 * hash(i * 3 + 1),
               w: hash(i * 17 + 2) * 6.28, ch: ['·', '·', '+', '*', '.'][i % 5], g: i % 3 === 0 });
    }
    return a;
  })();

  /* ---------- 손: 올리기 = 빛남, 누르기 = 움츠림, 끌기 = 다른 각도 ---------- */
  var IN = { drag: false, sx: 0, sy: 0, t0: 0, moved: 0, dy: 0, dp: 0, by: 0, bp: 0,
             hover: false, glow: 0, s: 1, sv: 0, target: 1, reopen: 0, clock: 0 };
  /* 돌리는 한계 — 줄기 밑동이 허공에 떠 보이지 않을 만큼만(주인 요청). 회전도 밑동을 중심으로 합니다. */
  var YAW_MAX = 0.55, PITCH_MAX = 0.15, PER_PX = 0.006;
  var REOPEN_S = 3;
  function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
  function onPointer(type, x, y, e){
    if(type === 'hover'){ IN.hover = true; return; }
    if(type === 'leave'){ IN.hover = false; return; }
    if(type === 'down'){
      IN.cv = e && e.currentTarget; if(IN.cv) IN.cv.style.cursor = 'grabbing';
      IN.drag = true; IN.sx = x; IN.sy = y; IN.t0 = performance.now(); IN.moved = 0; IN.by = IN.dy; IN.bp = IN.dp;
    }else if(type === 'move' && IN.drag){
      var dx = x - IN.sx, dyy = y - IN.sy;
      IN.moved = Math.max(IN.moved, Math.hypot(dx, dyy));
      IN.dy = clamp(IN.by + dx * PER_PX, -YAW_MAX, YAW_MAX);
      IN.dp = clamp(IN.bp + dyy * PER_PX, -PITCH_MAX, PITCH_MAX);
    }else if(type === 'up' && IN.drag){
      IN.drag = false;
      if(IN.cv) IN.cv.style.cursor = 'pointer';
      /* 짧게 누름 — 움츠렸다가 REOPEN_S 초 뒤 다시 핌(움츠린 중에 또 누르면 그때부터 다시 셈) */
      /* 다시 피는 때는 실제 시계로 잽니다 — 그림 시간은 프레임이 드물면(가려진 창 등) 느리게 흘러 영영 안 필 수 있습니다 */
      if(IN.moved < 6 && performance.now() - IN.t0 < 350){ IN.target = 0; IN.reopen = performance.now() + REOPEN_S * 1000; }
    }
  }
  function stepHand(dt){
    if(!dt) return;
    IN.clock += dt;
    if(!IN.drag){ var k = Math.exp(-dt * 1.2); IN.dy *= k; IN.dp *= k; }
    IN.glow += ((IN.hover ? 1 : 0) - IN.glow) * (1 - Math.exp(-dt * (IN.hover ? 5 : 2.2)));
    if(IN.target === 0 && performance.now() >= IN.reopen) IN.target = 1;
    /* 피고 오므리는 것은 용수철 — 오므릴 때는 빠르고 단단하게, 필 때는 느리고 부드럽게 */
    var kk = IN.target === 0 ? 70 : 9, cc = IN.target === 0 ? 2 * Math.sqrt(70) * 0.85 : 2 * Math.sqrt(9) * 1.05;
    IN.sv += ((IN.target - IN.s) * kk - IN.sv * cc) * dt;
    IN.s = clamp(IN.s + IN.sv * dt, -0.05, 1.05);
  }

  /* ---------- 보는 각도와 크기 ----------
     세로로 긴 배너(오른쪽 기둥·정방형): 줄기 밑동(STEM_B)이 배너 **오른쪽 아래 끝**에 붙고, 그 점을
     중심으로 돌립니다 — 꽃이 가운데 둥둥 뜨지 않게(주인 요청). 크기는 왼쪽으로 펼쳐지는 꽃잎과
     위로 선 꽃잎이 거의 다 들어가는 데까지 키웁니다(폭 .32W, 높이 .2H 중 작은 쪽 — 꽃잎 끝은 조금 잘려도 됨).
     가로형: 그림 전체의 가운데(CENTER)를 배너 가운데에 둡니다.
     ax, ay = 기준점이 놓일 자리(배너 폭·높이에 대한 비율), piv = 모델의 기준점. 모양이 바뀌면
     모두 천천히 따라갑니다(금붕어·블랙홀과 같은 방식). */
  /* 큰 꽃 송이의 가운데(늘어진 꽃잎 끝 ~ 선 꽃잎 끝의 한가운데) */
  var BLOOM_MID = [FLOWER[0], FLOWER[1] + 0.33, 0];
  function baseView(W, H){
    var YAW = 0.3, PITCH = 0.06;
    if(H >= W * 1.4){
      // 오른쪽 기둥 — 줄기 밑동을 오른쪽 아래 끝에
      return { U: Math.min(W * 0.32, H * 0.2), ax: 0.84, ay: 0.99, piv: STEM_B, yaw: YAW, pitch: PITCH };
    }
    if(H > W * 0.6){
      /* 정방형 — 밑동은 아래 끝에 둔 채, 큰 꽃 송이가 가로 가운데에 걸치도록 왼쪽으로(주인 요청).
         꽃이 밑동보다 왼쪽에 있으므로 그 거리(화면에서 cos(yaw) 만큼 줄어듦)만큼 밑동을 오른쪽에 둡니다. */
      var U = Math.min(W * 0.32, H * 0.2);
      var ax = 0.5 - (FLOWER[0] - STEM_B[0]) * Math.cos(YAW) * U / W;
      return { U: U, ax: ax, ay: 0.99, piv: STEM_B, yaw: YAW, pitch: PITCH };
    }
    /* 가로형 — 꽃 위주로: 큰 꽃 송이를 가운데에 크게(높이의 약 90%), 줄기는 아래로 잘려 나갑니다 */
    return { U: H / 2.95, ax: 0.53, ay: 0.44, piv: BLOOM_MID, yaw: YAW, pitch: PITCH };
  }
  var LIVE = null;
  function liveView(W, H, dt){
    var T = baseView(W, H);
    if(!LIVE){ LIVE = { U: T.U, ax: T.ax, ay: T.ay, piv: T.piv.slice() }; }
    else{
      var e = dt > 0 ? 1 - Math.exp(-dt * 3) : 0;
      LIVE.U += (T.U - LIVE.U) * e; LIVE.ax += (T.ax - LIVE.ax) * e; LIVE.ay += (T.ay - LIVE.ay) * e;
      for(var i = 0; i < 3; i++) LIVE.piv[i] += (T.piv[i] - LIVE.piv[i]) * e;
    }
    return { U: LIVE.U, ax: LIVE.ax, ay: LIVE.ay, piv: LIVE.piv, yaw: T.yaw, pitch: T.pitch };
  }
  var LIGHT = norm([-0.55, 0.7, -0.55]);          // 왼쪽 위 앞에서 오는 빛

  function render(c){
    var W = c.W, H = c.H, cs = c.cs, buf = c.buf, cols = buf.cols, rows = buf.rows;
    var V, s, glow;
    if(c.snapshot){ V = baseView(W, H); s = 1; glow = 0; }
    else{ stepHand(c.dt); V = liveView(W, H, c.dt); s = Math.max(0, IN.s); glow = IN.glow; }
    var yaw = V.yaw + (c.snapshot ? 0 : IN.dy), pitch = V.pitch + (c.snapshot ? 0 : IN.dp);
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    var U = V.U, FOC = 9, cx0 = W * V.ax, cy0 = H * V.ay, PV = V.piv;
    var pts = STATIC.slice();
    bloom(pts, FLOWER, AXIS, s, FLOWER_SIZE, 77);
    BUDS.forEach(function(bd, i){ if(bd.open) bloom(pts, bd.tip, bd.axis, s, bd.size, 5000 + i * 131); });
    var lift = 1 + 0.32 * glow;
    for(var i = 0; i < pts.length; i++){
      var p = pts[i];
      var x = p.x - PV[0], y = p.y - PV[1], z = p.z - PV[2];
      var x1 = x * cy + z * sy, z1 = -x * sy + z * cy;
      var y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      var pr = FOC / (FOC + z2);
      var sx = cx0 + x1 * pr * U, syy = cy0 - y2 * pr * U;
      var gc = ((sx - c.gx) / cs) | 0, gr = ((syy - c.gy) / cs) | 0;
      if(gc < 0 || gr < 0 || gc >= cols || gr >= rows) continue;
      var k = gr * cols + gc;
      if(z2 >= buf.z[k]) continue;
      var nx1 = p.nx * cy + p.nz * sy, nz1 = -p.nx * sy + p.nz * cy;
      var ny2 = p.ny * cp - nz1 * sp, nz2 = p.ny * sp + nz1 * cp;
      var lit = nx1 * LIGHT[0] + ny2 * LIGHT[1] + nz2 * LIGHT[2];
      if(lit < 0) lit = -lit * 0.45;                         // 얇은 꽃잎 — 뒷면도 비쳐 보이게
      var b = (0.3 + 0.7 * lit) * p.k * lift;
      buf.z[k] = z2; buf.b[k] = b > 1 ? 1 : b; buf.m[k] = p.m;
      if(p.m === 3){
        var tx1 = p.tx * cy + p.tz * sy, tz1 = -p.tx * sy + p.tz * cy;
        var ty2 = p.ty * cp - tz1 * sp;
        buf.a[k] = Math.atan2(ty2, tx1);
      }
    }
    /* 후광 자리 — 큰 꽃의 가운데를 같은 식으로 화면에 옮깁니다 */
    var fx = FLOWER[0] - PV[0], fy = FLOWER[1] - PV[1], fz = FLOWER[2] - PV[2];
    var fx1 = fx * cy + fz * sy, fz1 = -fx * sy + fz * cy;
    var fy2 = fy * cp - fz1 * sp;
    c._flower = [cx0 + fx1 * U, cy0 - fy2 * U, U, glow];
  }

  /* 칸 아래 — 올려 두면 꽃 뒤에 보라 후광 */
  function underlay(g, c){
    var f = c._flower;
    if(!f || f[3] < 0.01) return;
    var R = f[2] * 2.2;
    var gr = g.createRadialGradient(f[0], f[1], 0, f[0], f[1], R);
    gr.addColorStop(0, 'rgba(140,128,255,' + (0.22 * f[3]).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(140,128,255,0)');
    g.fillStyle = gr;
    g.fillRect(f[0] - R, f[1] - R, R * 2, R * 2);
  }
  /* 칸 위 — 빛 알갱이(칸에 맞춰 찍음). 천천히 떠오르고 깜빡이며, 올려 두면 더 밝게 */
  function overlay(g, c){
    var W = c.W, H = c.H, cs = c.cs, t = c.t, glow = c._flower ? c._flower[3] : 0;
    g.font = "400 " + (cs * 1.15).toFixed(1) + "px " + HomeScene.util.FONT;
    for(var i = 0; i < MOTES.length; i++){
      var m = MOTES[i];
      var yy = m.y - (c.snapshot ? 0 : t * m.v);
      yy = ((yy + 1.2) % 2.4 + 2.4) % 2.4 - 1.2;               // 위로 나가면 아래에서 다시
      var px = W / 2 + (m.x + 0.02 * Math.sin(t * 0.6 + m.w)) * W, py = H / 2 + yy * W;
      if(py < 0 || py > H) continue;
      var bx = c.gx + Math.floor((px - c.gx) / cs) * cs + cs / 2, by = c.gy + Math.floor((py - c.gy) / cs) * cs + cs / 2;
      var a = (0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.7 + m.w))) * (1 + 0.6 * glow);
      g.fillStyle = (m.g ? 'rgba(178,240,208,' : 'rgba(208,200,255,') + Math.min(1, a).toFixed(3) + ')';
      g.fillText(m.ch, bx, by);
    }
  }

  HomeScene.register('iris', {
    bg: '#151515',                                          // 다른 장면과 같은 다크 그레이
    pal: ['#3b3f94', '#5b60d2', '#9b95f0', '#e0daff'],      // 꽃잎 — 어두운 남보라 → 연보라
    palM: { 3: ['#2e6a4e', '#4cae7b', '#a4f0c8', '#a4f0c8'] },   // 줄기·잎(결) — 초록
    snapshotT: 2,
    pointerFx: false,
    cursor: 'pointer',
    render: render,
    underlay: underlay,
    overlay: overlay,
    onPointer: onPointer,
    _in: IN
  });
})();
