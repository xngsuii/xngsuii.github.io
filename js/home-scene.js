/* ================= HOME 배너 장면 — 3D 아스키 / 디더링 수족관 =================
   라이브러리 없이 캔버스 하나로 그립니다.
   1) 금붕어를 3D 점 구름으로 만들고(몸통·꼬리·지느러미, 점마다 법선),
   2) 돌리고 원근 투영해서 배너를 나눈 작은 칸(격자)마다 가장 앞의 점 밝기를 남기고,
   3) 칸마다 그 밝기를 글자(아스키) 또는 망점(하프톤)으로 찍습니다.
   2단계: 두 마리가 제자리 궤도를 돌며 헤엄치고 공기방울이 올라갑니다 — 마우스·설정 연결은 다음 단계. */
(function(){
  'use strict';
  var BG = '#151515';                                   // 사이드바 LP 레코드와 같은 다크 그레이
  var PAL = ['#c1440e', '#ef3921', '#ff9a5c', '#ffd2a8']; // 어두움 → 밝음
  var RAMP = ' .:-=+*o%#@';                             // 아스키: 밝기 순서

  /* ---------- 모델 ----------
     장식 금붕어(베일테일) 실루엣: 짧고 뭉툭한 머리, 깊고 둥근 몸통(배가 더 불룩),
     몸보다 훨씬 큰 지느러미 — 높이 솟아 뒤로 눕는 등지느러미, 몸 길이의 1.5배쯤
     아래·뒤로 늘어지는 두 갈래 꼬리, 길게 늘어진 가슴·배·뒷지느러미.
     몸 길이 방향이 +x(머리 쪽), 위가 +y, 옆이 z. 몸통은 x -0.55 ~ 0.55.
     지느러미는 얇은 판이라 앞뒤 두 면을 찍고, 결(가는 줄무늬)을 밝기로 넣어
     레퍼런스의 지느러미 살이 보이게 합니다. */
  var BODY_HALF = 0.55;
  function bodyTop(u){                 // u: -1 꼬리자루 ~ 1 주둥이
    var b = Math.sqrt(Math.max(0, 1 - u * u));
    var hump = 0.06 * Math.exp(-Math.pow((u - 0.15) / 0.45, 2));  // 등이 살짝 솟음
    var tail = u < -0.55 ? (u + 1) / 0.45 : 1;                     // 꼬리자루로 가늘어짐
    return (0.34 * b + hump) * (0.25 + 0.75 * tail) + 0.03;
  }
  function bodyBot(u){
    var b = Math.sqrt(Math.max(0, 1 - u * u));
    var belly = 0.08 * Math.exp(-Math.pow((u + 0.05) / 0.4, 2));  // 불룩한 배
    var tail = u < -0.55 ? (u + 1) / 0.45 : 1;
    return -(0.38 * b + belly) * (0.22 + 0.78 * tail) + 0.01;
  }
  function fishModel(){
    var P = [];
    function add(x, y, z, nx, ny, nz, k, m, rdx, rdy){
      var l = Math.hypot(nx, ny, nz) || 1;
      P.push({x:x, y:y, z:z, nx:nx/l, ny:ny/l, nz:nz/l, k:(k === undefined ? 1 : k),
              m:m || 1, rdx:rdx || 0, rdy:rdy || 0});
    }
    var i, j;
    // 몸통 — 위·아래 윤곽이 다른 타원 단면(옆으로는 높이의 0.62배)
    var U = 54, T = 40;
    for(i = 0; i <= U; i++){
      var u = -1 + 2 * i / U;
      var x = u * BODY_HALF;
      var top = bodyTop(u), bot = bodyBot(u);
      var cy = (top + bot) / 2, ry = Math.max(0.02, (top - bot) / 2), rz = ry * 0.62;
      for(j = 0; j < T; j++){
        var a = j / T * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        add(x, cy + ry * ca, rz * sa, u * 0.55, ca / ry, sa / rz, 1);
      }
    }
    // 지느러미 한 장: 뿌리 점들에서 살(ray)이 뻗어 나갑니다.
    //   root(t) → {x,y}, ray(t) → {dx,dy,len}, droop: 끝으로 갈수록 처짐, zs: 살마다 z 벌어짐
    function fin(nRoot, nAlong, root, ray, k, opt){
      opt = opt || {};
      for(var a = 0; a <= nRoot; a++){
        var t = a / nRoot, r0 = root(t), rr = ray(t);
        var streak = 0.72 + 0.28 * Math.cos(t * Math.PI * 2 * (opt.rays || 9));   // 지느러미 결
        for(var b = 1; b <= nAlong; b++){
          var sAl = b / nAlong;
          var len = rr.len * sAl;
          var px = r0.x + rr.dx * len;
          var py = r0.y + rr.dy * len - (opt.droop || 0) * sAl * sAl;
          var pz = (opt.z || 0) + (opt.zs || 0) * sAl;
          var kk = k * streak * (1 - 0.22 * sAl);                       // 끝으로 갈수록 투명
          // 살의 방향(처짐까지 반영한 접선) — 아스키에서 | / \ - 중 어느 글자로 그을지 정합니다
          var tdx = rr.dx * rr.len, tdy = rr.dy * rr.len - 2 * (opt.droop || 0) * sAl;
          add(px, py, pz + 0.012, 0, 0.12, 1, kk, 2, tdx, tdy);
          add(px, py, pz - 0.012, 0, 0.12, -1, kk, 2, tdx, tdy);
        }
      }
    }
    function dir(deg){ var r = deg * Math.PI / 180; return { dx:-Math.cos(r), dy:Math.sin(r) }; }  // 0° = 뒤쪽, +위
    // 등지느러미 — 등 가운데에서 높이 솟아 뒤로 눕는 돛(앞쪽 살이 가장 김)
    fin(22, 18,
      function(t){ var u = 0.32 - 0.95 * t; return { x:u * BODY_HALF, y:bodyTop(u) - 0.02 }; },
      function(t){ var d = dir(62 - 30 * t); return { dx:d.dx, dy:d.dy, len:0.95 - 0.55 * t }; },
      0.95, { rays:11 });
    // 꼬리지느러미 — 위 갈래는 짧게 뒤로, 아래 갈래는 길게 아래·뒤로 늘어짐. 두 장(쌍꼬리)이 V 로 벌어짐
    [1, -1].forEach(function(side){
      fin(34, 26,
        function(t){ return { x:-BODY_HALF * 0.98, y:0.03 - 0.06 * t }; },
        function(t){
          var deg = 32 - 100 * t;                          // 위 32° → 아래 -68°
          var d = dir(deg);
          var lobeUp = Math.exp(-Math.pow((t - 0.12) / 0.16, 2));   // 위 갈래
          var lobeDn = Math.exp(-Math.pow((t - 0.72) / 0.22, 2));   // 아래 갈래(더 큼)
          return { dx:d.dx, dy:d.dy, len:0.45 + 0.55 * lobeUp + 1.05 * lobeDn };
        },
        0.92, { rays:14, droop:0.12, z:side * 0.02, zs:side * 0.12 });
    });
    // 가슴지느러미 — 아가미 뒤에서 아래로 길게 늘어짐(양쪽)
    [1, -1].forEach(function(side){
      fin(10, 16,
        function(t){ return { x:0.16 - 0.06 * t, y:-0.16 - 0.04 * t }; },
        function(t){ var d = dir(-72 - 18 * t); return { dx:d.dx, dy:d.dy, len:0.6 - 0.15 * t }; },
        0.9, { rays:5, z:side * 0.2, zs:side * 0.08 });
    });
    // 배지느러미 — 배 아래 가운데에서 아래·뒤로
    [1, -1].forEach(function(side){
      fin(10, 18,
        function(t){ return { x:-0.02 - 0.08 * t, y:bodyBot(-0.05) + 0.03 }; },
        function(t){ var d = dir(-62 - 18 * t); return { dx:d.dx, dy:d.dy, len:0.72 - 0.2 * t }; },
        0.9, { rays:5, z:side * 0.1, zs:side * 0.06 });
    });
    // 뒷지느러미 — 꼬리 쪽 배 아래
    fin(10, 14,
      function(t){ var u = -0.55 - 0.25 * t; return { x:u * BODY_HALF, y:bodyBot(u) + 0.02 }; },
      function(t){ var d = dir(-48 - 12 * t); return { dx:d.dx, dy:d.dy, len:0.55 - 0.2 * t }; },
      0.85, { rays:5 });
    // 눈 — 머리 옆 표면 바로 바깥의 어두운 점(밝기 0 → 그 칸이 비어 바탕이 보입니다)
    var eu = 0.66, ex = eu * BODY_HALF;
    var et = bodyTop(eu), eb = bodyBot(eu), ecy = (et + eb) / 2, ery = (et - eb) / 2, erz = ery * 0.62;
    var ey = ecy + ery * 0.3, ez = erz * Math.sqrt(1 - 0.09) + 0.025;
    for(i = -3; i <= 3; i++){
      for(j = -3; j <= 3; j++){
        if(i * i + j * j > 10) continue;
        [1, -1].forEach(function(sd){ add(ex + i * 0.018, ey + j * 0.018, sd * ez, 0, 0, sd, 0); });
      }
    }
    return P;
  }
  var MODEL = fishModel();

  /* ---------- 장면 ---------- */
  var LIGHT = (function(){ var v = [-0.45, 0.75, 0.55], l = Math.hypot(v[0], v[1], v[2]); return [v[0]/l, v[1]/l, v[2]/l]; })();

  /* 물고기 한 마리를 칸 버퍼에 그립니다.
     f = {x, y, z(깊이), yaw, pitch, roll, scale, ph(헤엄 박자, 라디안), amp(헤엄 세기 0~1)} */
  function drawFish(buf, f, W, H, cs){
    var cyw = Math.cos(f.yaw), syw = Math.sin(f.yaw);
    var cp = Math.cos(f.pitch), sp = Math.sin(f.pitch);
    var cr = Math.cos(f.roll || 0), sr = Math.sin(f.roll || 0);
    var ph = f.ph || 0, amp = f.amp === undefined ? 1 : f.amp;
    var FOCAL = 4.5;
    for(var k = 0; k < MODEL.length; k++){
      var p = MODEL[k];
      var px = p.x, py = p.y, pz = p.z;
      /* 헤엄 — 머리는 거의 그대로, 뒤로 갈수록 크게 옆으로 휘는 물결(몸통 → 꼬리 끝).
         지느러미는 여기에 더해 위아래로 살랑입니다. */
      if(amp){
        var d = Math.min(1.7, Math.max(0, 0.42 - px));
        pz += amp * 0.11 * d * d * Math.sin(ph - 3.0 * px);
        if(p.m === 2) py += amp * 0.035 * d * Math.sin(ph * 1.3 - 4.2 * px + py * 2.0);
      }
      // 굴림(roll, x축) → 기울임(pitch, z축) → 방향(yaw, y축)
      var y1 = py * cr - pz * sr, z1 = py * sr + pz * cr;
      var ny1 = p.ny * cr - p.nz * sr, nz1 = p.ny * sr + p.nz * cr;
      var x2 = px * cp - y1 * sp, y2 = px * sp + y1 * cp;
      var nx2 = p.nx * cp - ny1 * sp, ny2 = p.nx * sp + ny1 * cp;
      var x3 = x2 * cyw + z1 * syw, z3 = -x2 * syw + z1 * cyw;
      var nx3 = nx2 * cyw + nz1 * syw, nz3 = -nx2 * syw + nz1 * cyw;
      var wx = x3 * f.scale + f.x, wy = y2 * f.scale + f.y, wz = z3 * f.scale + f.z;
      var pr = FOCAL / (FOCAL + wz);
      var sx = W / 2 + wx * pr * H * 0.42;
      var sy = H / 2 - wy * pr * H * 0.42;
      var cx = (sx / cs) | 0, cy = (sy / cs) | 0;
      var cols = buf.cols, rows = buf.rows;
      if(cx < 0 || cy < 0 || cx >= cols || cy >= rows) continue;
      var idx = cy * cols + cx;
      if(wz >= buf.z[idx]) continue;                  // 앞에 있는 점만 남깁니다
      if(p.k === 0){ buf.z[idx] = wz; buf.b[idx] = 0; continue; }   // 눈
      var lit = nx3 * LIGHT[0] + ny2 * LIGHT[1] + (-nz3) * LIGHT[2];
      if(lit < 0) lit = -lit * 0.35;                   // 뒷면도 조금은 보이게(얇은 지느러미)
      var b = (p.m === 1 ? 0.3 + 0.7 * lit : 0.18 + 0.82 * lit) * p.k * (0.85 + 0.15 * pr);   // 몸통은 그늘도 조금 밝게
      buf.z[idx] = wz;
      buf.b[idx] = Math.min(1, b);
      buf.m[idx] = p.m;
      if(p.m === 2){
        // 지느러미 살의 화면 위 방향 — 모델의 방향 벡터를 같은 회전으로 돌립니다(z 는 0)
        var dx2 = p.rdx * cp, dy2 = p.rdx * sp + p.rdy;
        buf.a[idx] = Math.atan2(dy2, dx2 * cyw);
      }
    }
  }

  /* ---------- 그리기 ---------- */
  var FONT = "'Pretendard Variable', Pretendard, sans-serif";
  /* 캔버스 크기는 바뀔 때만 다시 잡습니다(매 프레임 잡으면 화면을 통째로 새로 만듭니다).
     창이 90% 로 줄어 있어도 선명하게 — 실제로 화면에 그려지는 크기 × 기기 배율로. */
  function sizeCanvas(canvas){
    var W = canvas.offsetWidth, H = canvas.offsetHeight;
    if(!W || !H) return null;
    var dpr = window.devicePixelRatio || 1;
    var zs = canvas.getBoundingClientRect().width / W || 1;
    var pw = Math.round(W * dpr * zs), ph = Math.round(H * dpr * zs);
    if(canvas.width !== pw || canvas.height !== ph){ canvas.width = pw; canvas.height = ph; }
    return { W:W, H:H, k:dpr * zs };
  }
  /* ---------- 물결(흩어지기) ----------
     마우스를 올리면 그 자리에서 **물결**이 동그랗게 퍼져 나갑니다: 고리 모양의 띠가 바깥으로
     번지며 지나가는 칸을 바깥쪽으로 밀었다가, 띠가 지나가면 칸은 제자리로 돌아옵니다.
     커서를 움직이면 RIPPLE_STEP 만큼 갈 때마다 새 물결이 생겨 지나간 자리를 따라 겹쳐 퍼지고,
     가만히 두면 RIPPLE_IDLE_S 마다 잔잔한 물결이 하나씩 납니다. 손가락은 '올려 두기'가 없어
     닿는 순간과 끄는 동안 같은 방식으로 냅니다. 물결마다 수명 동안 세기가 부드럽게 줄어들어
     (1 − 나이/수명)² 끊기는 데가 없습니다. 칸마다 세기·방향을 조금씩 흩뜨려(hash) 파편처럼.
     등장 때 모여드는 것(burst): 칸마다 배너 **바깥**(테두리 너머, 안 보이는 곳)에서 출발해
     안으로 들어옵니다. 방향은 배너 가운데에서 그 칸 쪽(조금씩 비틀어서), 거리는 그 방향으로
     테두리를 넘을 만큼 + 여유. 칸마다 출발 시각(GATHER_DELAY)과 걸리는 시간(GATHER_DUR)이
     달라 한꺼번에 같은 속도로 모이지 않고, 각자 빠르게 날아와 천천히 자리에 내려앉습니다
     (남은 거리 = (1 − p)³). 모두 같은 속도라 인위적이라는 주인 지적으로 바꿨습니다. */
  var RIPPLE_SPEED = 1.05;      // 퍼지는 속도(배너 높이/초)
  var RIPPLE_LIFE = 1.15;       // 물결 하나의 수명(초)
  var RIPPLE_W = 0.10;          // 띠 두께(배너 높이 대비)
  var RIPPLE_AMP = 0.13;        // 가장 세게 밀리는 거리(배너 높이 대비)
  var RIPPLE_STEP = 0.16;       // 커서가 이만큼(배너 높이 대비) 움직일 때마다 새 물결
  var RIPPLE_IDLE_S = 1.6;      // 가만히 올려 두면 이 간격으로 잔잔한 물결
  var RIPPLE_MAX = 10;
  var GATHER_DELAY = 0.5, GATHER_DUR = [0.7, 1.6];   // 칸마다 0~.5초 늦게 출발, .7~1.6초 걸려 도착
  /* 커서 자리 비우기 — 올려 둔 동안 커서 둘레(HOLE_R)의 칸이 동그랗게 비켜 있습니다.
     세기는 HOLE_IN_S / HOLE_OUT_S 동안 반코사인 곡선으로 오르내리고, 구멍의 중심은 커서를
     지수적으로 따라가서(HOLE_FOLLOW) 커서를 빨리 휘둘러도 구멍이 툭툭 튀지 않습니다.
     물결은 이 구멍 가장자리에서 바깥으로 퍼져 나갑니다. */
  var HOLE_R = 0.26, HOLE_PUSH = 1.5, HOLE_IN_S = 0.45, HOLE_OUT_S = 0.8, HOLE_FOLLOW = 12;
  function easeSine(x){ x = x < 0 ? 0 : x > 1 ? 1 : x; return 0.5 - 0.5 * Math.cos(Math.PI * x); }
  function hash(i){ var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function easeInOut(x){ x = x < 0 ? 0 : x > 1 ? 1 : x; return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function addRipple(F, x, y, s){
    F.rip = F.rip || [];
    F.rip.push({ x:x, y:y, age:0, s:s });
    if(F.rip.length > RIPPLE_MAX) F.rip.shift();
    F.lx = x; F.ly = y; F.idle = 0;
  }
  function stepField(F, cols, rows, cs, ptr, dt){
    var n = cols * rows, k;
    if(F.n !== n){
      F.n = n; F.ox = new Float32Array(n); F.oy = new Float32Array(n);
      F.bx = new Float32Array(n); F.by = new Float32Array(n);
      F.bd = new Float32Array(n); F.bu = new Float32Array(n);
      F.hs = new Float32Array(n); F.ha = new Float32Array(n);
      for(k = 0; k < n; k++){ F.hs[k] = 0.6 + 0.8 * hash(k); F.ha[k] = (hash(k + 7919) - 0.5) * 0.9; }
      F.G = F.G || 0; F.dirty = true;
    }
    var H = rows * cs;
    F.rip = F.rip || [];
    if(F.burst){
      F.burst = false; F.G = 1; F.gt = 0; F.gEnd = 0;
      var Wd = cols * cs;
      for(k = 0; k < n; k++){
        var cx = (k % cols) * cs + cs / 2, cy = Math.floor(k / cols) * cs + cs / 2;
        var ang0 = Math.atan2(cy - H / 2, (cx - Wd / 2) * (H / Wd)) + (hash(k + 101) - 0.5) * 1.1;
        var ux = Math.cos(ang0), uy = Math.sin(ang0);
        // 그 방향으로 테두리를 넘는 거리
        var tx = ux > 1e-4 ? (Wd - cx) / ux : ux < -1e-4 ? -cx / ux : 1e9;
        var ty = uy > 1e-4 ? (H - cy) / uy : uy < -1e-4 ? -cy / uy : 1e9;
        var dist0 = Math.min(tx, ty) + cs * 2 + hash(k + 211) * H * 0.6;
        F.bx[k] = ux * dist0; F.by[k] = uy * dist0;
        var dl = Math.pow(hash(k + 331), 1.6) * GATHER_DELAY;
        F.bd[k] = dl; F.bu[k] = GATHER_DUR[0] + (GATHER_DUR[1] - GATHER_DUR[0]) * hash(k + 557);
        if(dl + F.bu[k] > F.gEnd) F.gEnd = dl + F.bu[k];
      }
    }
    if(ptr && ptr.on){
      if(F.lx === undefined || ptr.fresh){ ptr.fresh = false; addRipple(F, ptr.x, ptr.y, 1); }
      else if(Math.hypot(ptr.x - F.lx, ptr.y - F.ly) >= RIPPLE_STEP * H) addRipple(F, ptr.x, ptr.y, 0.75);
      else if(dt && (F.idle = (F.idle || 0) + dt) >= RIPPLE_IDLE_S) addRipple(F, ptr.x, ptr.y, 0.5);
    }else{ F.lx = undefined; }
    var hov = ptr && ptr.on;
    if(hov && !(F.hp > 0)){ F.hx = ptr.x; F.hy = ptr.y; }
    if(dt){
      F.hp = hov ? Math.min(1, (F.hp || 0) + dt / HOLE_IN_S) : Math.max(0, (F.hp || 0) - dt / HOLE_OUT_S);
      if(hov){ var fk = 1 - Math.exp(-dt * HOLE_FOLLOW); F.hx += (ptr.x - F.hx) * fk; F.hy += (ptr.y - F.hy) * fk; }
    }else if(hov && F.hx === undefined){ F.hx = ptr.x; F.hy = ptr.y; }
    var he = easeSine(F.hp || 0);
    if(dt){
      for(k = F.rip.length - 1; k >= 0; k--){ F.rip[k].age += dt; if(F.rip[k].age >= RIPPLE_LIFE) F.rip.splice(k, 1); }
      if(F.G > 0){ F.gt += dt; if(F.gt >= F.gEnd) F.G = 0; }
    }
    if(!F.rip.length && !(F.G > 0) && !(he > 0)){
      if(F.dirty){ F.ox.fill(0); F.oy.fill(0); F.dirty = false; }
      return F;
    }
    F.dirty = true;
    var hR = HOLE_R * H, hPush = HOLE_PUSH * hR;
    var ge = F.G > 0, gt = F.gt || 0, w = RIPPLE_W * H, amp = RIPPLE_AMP * H, reach = w * 2.6;
    var rs = F.rip.map(function(rp){
      var life = 1 - rp.age / RIPPLE_LIFE, rise = Math.min(1, rp.age / 0.12);
      return { x:rp.x, y:rp.y, rad:rp.age * RIPPLE_SPEED * H, a: amp * rp.s * life * life * (rise * rise * (3 - 2 * rise)) };
    });
    for(var r = 0; r < rows; r++){
      for(var c = 0; c < cols; c++){
        var i = r * cols + c, ox = 0, oy = 0, cx0 = c * cs + cs / 2, cy0 = r * cs + cs / 2;
        if(he > 0){
          var hdx = cx0 - F.hx, hdy = cy0 - F.hy, hd = Math.hypot(hdx, hdy);
          if(hd < hR){
            var hf = 1 - hd / hR; hf = hf * hf * hPush * F.hs[i] * he;
            var ha = (hd > 0.001 ? Math.atan2(hdy, hdx) : 0) + F.ha[i];
            ox += Math.cos(ha) * hf; oy += Math.sin(ha) * hf;
          }
        }
        for(var q = 0; q < rs.length; q++){
          var R0 = rs[q], dx = cx0 - R0.x, dy = cy0 - R0.y, d = Math.hypot(dx, dy), u = d - R0.rad;
          if(u > reach || u < -reach) continue;
          var f = Math.exp(-(u * u) / (w * w)) * R0.a * F.hs[i];
          var a = (d > 0.001 ? Math.atan2(dy, dx) : 0) + F.ha[i];
          ox += Math.cos(a) * f; oy += Math.sin(a) * f;
        }
        if(ge){
          var gp = (gt - F.bd[i]) / F.bu[i]; gp = gp < 0 ? 0 : gp > 1 ? 1 : gp;
          var gr = (1 - gp) * (1 - gp) * (1 - gp);           // 남은 몫 — 빨리 와서 천천히 앉음
          ox += F.bx[i] * gr; oy += F.by[i] * gr;
        }
        F.ox[i] = ox; F.oy[i] = oy;
      }
    }
    return F;
  }
  function paint(canvas, opt, dim){
    dim = dim || sizeCanvas(canvas);
    if(!dim) return;
    var W = dim.W, H = dim.H, mode = opt.mode || 'ascii';
    var g = canvas.getContext('2d');
    g.setTransform(dim.k, 0, 0, dim.k, 0, 0);
    g.fillStyle = BG; g.fillRect(0, 0, W, H);
    var csB = opt.cols ? W / opt.cols : Math.max(3, W / 60);
    if(opt.bg === 'grid'){
      // 격자 — 칸 경계마다 아주 옅은 선(물고기 칸과 같은 간격)
      g.fillStyle = 'rgba(255,255,255,.045)';
      for(var gx = csB; gx < W; gx += csB) g.fillRect(Math.round(gx), 0, 1 / dim.k, H);
      for(var gy = csB; gy < H; gy += csB) g.fillRect(0, Math.round(gy), W, 1 / dim.k);
    }else if(opt.bg === 'scan'){
      // 스캔라인 — 3px 마다 옅은 가로줄 + 7초에 한 번 위에서 아래로 지나가는 밝은 띠
      g.fillStyle = 'rgba(255,255,255,.035)';
      for(var sy = 0; sy < H; sy += 3) g.fillRect(0, sy, W, 1);
      var bandY = ((opt.t || 0) % 7) / 7 * (H + 40) - 20;
      var grd = g.createLinearGradient(0, bandY - 14, 0, bandY + 14);
      grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(.5, 'rgba(255,255,255,.022)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, bandY - 14, W, 28);   // 띠는 눈에 덜 띄게(.05 → .022)
    }

    var cs = opt.cols ? W / opt.cols : Math.max(3, W / 60);   // 칸 크기 — 폭에 비례(가로 60칸)
    var cols = Math.ceil(W / cs), rows = Math.ceil(H / cs);
    var n = cols * rows;
    var F = opt.field ? stepField(opt.field, cols, rows, cs, opt.pointer, opt.dt || 0) : null;
    var buf = { cols:cols, rows:rows, z:new Float32Array(n).fill(1e9), b:new Float32Array(n),
                m:new Uint8Array(n), a:new Float32Array(n) };
    (opt.fish || []).forEach(function(f){ drawFish(buf, f, W, H, cs); });

    g.font = "800 " + (cs * 1.05).toFixed(1) + "px " + FONT;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for(var r = 0; r < rows; r++){
      for(var c = 0; c < cols; c++){
        var i = r * cols + c, b = buf.b[i];
        if(buf.z[i] > 1e8 || b <= 0.02) continue;
        var fin = buf.m[i] === 2;
        // 몸통은 진한 칸, 지느러미는 한 단계 낮은 색 — 몸의 덩어리가 지느러미에 묻히지 않게
        var col = fin ? PAL[Math.min(2, (b * 3) | 0)] : PAL[Math.min(3, (b * 4) | 0)];
        if(mode === 'ascii'){
          var ch;
          if(fin){
            // 지느러미는 살이 뻗는 방향대로 — | / \ -
            var ang = buf.a[i], q8 = Math.round(((ang % Math.PI) + Math.PI) % Math.PI / (Math.PI / 4)) % 4;
            ch = b < 0.3 ? '.' : ['-', '/', '|', '\\'][q8];
          }else{
            ch = RAMP[Math.min(RAMP.length - 1, 1 + ((b * (RAMP.length - 1)) | 0))];
          }
          g.fillStyle = col;
          g.fillText(ch, c * cs + cs / 2 + (F ? F.ox[i] : 0), r * cs + cs / 2 + cs * 0.05 + (F ? F.oy[i] : 0));
        }else{
          // 하프톤 — 칸마다 원 하나, 밝을수록 크게(인쇄 망점처럼). 지느러미는 한 치수 작게.
          var rad = cs * 0.5 * Math.sqrt(b) * (fin ? 0.8 : 1);
          if(rad < 0.35) continue;
          g.fillStyle = col;
          g.beginPath(); g.arc(c * cs + cs / 2 + (F ? F.ox[i] : 0), r * cs + cs / 2 + (F ? F.oy[i] : 0), rad, 0, Math.PI * 2); g.fill();
        }
      }
    }
    // 공기방울 — 칸에 맞춰 찍어 물고기와 같은 결로 보이게
    g.font = "400 " + (cs * 1.1).toFixed(1) + "px " + FONT;
    (opt.bubbles || []).forEach(function(bb){
      var bx = Math.floor(bb.x * W / cs) * cs + cs / 2, by = Math.floor(bb.y * H / cs) * cs + cs / 2;
      g.fillStyle = 'rgba(255,210,168,' + (bb.alpha || 0.55).toFixed(2) + ')';
      g.fillText(bb.ch, bx, by);
    });
  }

  /* ---------- 헤엄치는 장면 ----------
     두 마리가 각자 자리에서 납작한 타원 궤도를 돕니다(옆 → 앞 → 반대 옆 → 뒤로
     몸을 트는 회전이 보이게). 궤도를 도는 방향의 접선이 곧 머리 방향이고, 돌면서
     안쪽으로 살짝 기울며(roll) 위아래로 천천히 떠오르고 가라앉습니다.
     한 바퀴 LOOP_S 초. 두 마리는 크기가 다르고(큰 쪽 0.62, 작은 쪽 0.42 — 같은 깊이에서도
     구분되게), **한 마리가 앞·뒷모습일 때 다른 한 마리는 옆모습**이 되도록 1/4 바퀴 엇갈립니다:
     서로 반대로 돌므로 a₂ = −(a₁ + π/2) 이고, a₁ = π/2(앞·뒤)일 때 a₂ = −π(옆)입니다. */
  var LOOP_S = 16;
  var SWIMMERS = [
    { cx:-1.1, cy:0.22, rx:0.45, rz:0.75, scale:0.62, phase:0.0,  dir: 1, beat:4.6 },
    { cx: 1.1,  cy:0.12, rx:0.40, rz:0.62, scale:0.42, phase:0.25, dir:-1, beat:5.6 }
  ];
  function fishAt(sw, t){
    var w = Math.PI * 2 / LOOP_S;
    var a = (t * w + sw.phase * Math.PI * 2) * sw.dir;
    var x = sw.cx + sw.rx * Math.sin(a), z = 0.45 + sw.rz * Math.cos(a);
    var vx = sw.rx * Math.cos(a) * sw.dir, vz = -sw.rz * Math.sin(a) * sw.dir;   // 진행 방향
    var y = sw.cy + 0.07 * Math.sin(a * 2 + sw.phase * 5);
    var vy = 0.14 * Math.cos(a * 2 + sw.phase * 5) * sw.dir;
    return {
      x:x, y:y, z:z,
      yaw: Math.atan2(-vz, vx),
      pitch: Math.atan2(vy, Math.hypot(vx, vz)) * 0.6,
      roll: -0.22 * Math.sin(a) * sw.dir,                 // 도는 쪽으로 살짝 기울기
      scale: sw.scale,
      ph: t * sw.beat, amp: 1
    };
  }
  /* 공기방울 — 아래에서 생겨 천천히 흔들리며 올라가고, 위에 닿으면 다시 아래에서 */
  var BUBBLES = [];
  function bubbleSeed(i, rnd){
    return { x: 0.06 + rnd() * 0.88, y: 1.05 + rnd() * 0.9, v: 0.05 + rnd() * 0.06,
             wob: rnd() * 6.28, ch: ['o', '°', '.', 'o'][i % 4] };
  }
  (function(){ var s = 7; var rnd = function(){ s = (s * 9301 + 49297) % 233280; return s / 233280; };
    for(var i = 0; i < 9; i++){ var b = bubbleSeed(i, rnd); b.y = rnd() * 1.1; BUBBLES.push(b); }
    BUBBLES.rnd = rnd; })();
  function bubblesAt(dt){
    return BUBBLES.map(function(b, i){
      b.y -= b.v * dt;
      if(b.y < -0.08){ var nb = bubbleSeed(i, BUBBLES.rnd); b.x = nb.x; b.y = 1.05; b.v = nb.v; b.wob = nb.wob; }
      var top = Math.max(0, Math.min(1, b.y * 3));       // 위로 갈수록 옅어짐
      return { x: b.x + 0.012 * Math.sin(b.wob + b.y * 9), y: b.y, ch: b.ch, alpha: 0.2 + 0.4 * top };
    });
  }

  var state = { mode: 'ascii', bg: 'none', scene: 'aquarium', t: 0, last: 0, raf: 0, cv: null, dim: null,
                field: {}, pointer: { on:false, x:0, y:0 } };
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* 그릴 필요가 있는가 — HOME 이 열려 있고, 배너가 보이고, 로그인 상자가 덮고 있지 않을 때만.
     탭이 숨으면 requestAnimationFrame 자체가 멈추므로 따로 볼 필요가 없습니다. */
  function live(){
    var cv = state.cv;
    if(!cv || !cv.isConnected || !cv.offsetWidth) return false;
    var home = document.getElementById('view-home');
    if(home && !home.classList.contains('active')) return false;
    var frame = cv.parentElement;
    if(frame && frame.classList.contains('login-open')) return false;
    return true;
  }
  function frame(now){
    state.raf = 0;
    if(!live()){ state.last = 0; return; }        // 멈춤 — 다시 보일 때 wake() 가 깨웁니다
    var dt = state.last ? Math.min(0.1, (now - state.last) / 1000) : 0;
    state.last = now;
    state.t += dt;
    draw(dt);
    state.raf = requestAnimationFrame(frame);
  }
  function draw(dt){
    if(!state.cv) return;
    paint(state.cv, {
      mode: state.mode,
      fish: SWIMMERS.map(function(sw){ return fishAt(sw, state.t); }),
      bubbles: bubblesAt(dt || 0),
      field: REDUCED ? null : state.field, pointer: state.pointer, dt: dt || 0,
      bg: state.bg, t: state.t
    }, state.dim);
  }
  function wake(){
    if(REDUCED){ state.dim = sizeCanvas(state.cv); draw(0); return; }   // 움직임 줄이기: 한 장면만
    if(!state.raf && live()) state.raf = requestAnimationFrame(frame);
  }
  function mount(){
    if(state.scene === 'photo') return;
    var fr = document.querySelector('#homeBundle .hm-frame');
    if(!fr) return;
    var cv = fr.querySelector('canvas.hm-aq');
    if(!cv){
      cv = document.createElement('canvas');
      cv.className = 'hm-aq';
      cv.setAttribute('aria-hidden', 'true');
      fr.insertBefore(cv, fr.firstChild);
      fr.classList.add('hm-aq-on');
      /* 마우스를 올리면 물결이 납니다(누를 필요 없음) — 손가락은 닿는 동안. 좌표는 창 안의
         크기로 바꿉니다 — 창이 90% 로 줄어 있어 화면 좌표와 다릅니다. */
      var setPtr = function(e, on){
        var r = cv.getBoundingClientRect(), k = cv.offsetWidth / (r.width || 1);
        state.pointer.x = (e.clientX - r.left) * k;
        state.pointer.y = (e.clientY - r.top) * k;
        if(on && !state.pointer.on) state.pointer.fresh = true;
        state.pointer.on = on;
        wake();
      };
      cv.addEventListener('pointerenter', function(e){ if(e.pointerType !== 'touch') setPtr(e, true); });
      cv.addEventListener('pointermove', function(e){ if(e.pointerType !== 'touch' || state.pointer.on) setPtr(e, true); });
      cv.addEventListener('pointerdown', function(e){ if(e.pointerType === 'touch') setPtr(e, true); });
      cv.addEventListener('pointerleave', function(){ state.pointer.on = false; });
      ['pointerup', 'pointercancel'].forEach(function(ev){ cv.addEventListener(ev, function(e){ if(e.pointerType === 'touch') state.pointer.on = false; }); });
      if(window.ResizeObserver) new ResizeObserver(function(){ state.dim = sizeCanvas(cv); draw(0); wake(); }).observe(cv);
      /* HOME 으로 돌아오거나 로그인 상자가 닫히면 다시 움직이게 — 화면 전환과 상자 여닫기는
         클래스로만 드러나므로 그 변화를 지켜봅니다. */
      if(window.MutationObserver){
        var mo = new MutationObserver(function(){ wake(); });
        var hv = document.getElementById('view-home');
        if(hv) mo.observe(hv, { attributes:true, attributeFilter:['class'] });
        mo.observe(fr, { attributes:true, attributeFilter:['class'] });
      }
      if(!mount._vis){ mount._vis = true; document.addEventListener('visibilitychange', wake); }
    }
    state.cv = cv;
    state.dim = sizeCanvas(cv);
    draw(0);
    wake();
    /* 웹폰트가 늦게 오면 글자 폭이 달라지므로 한 번 더 */
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ draw(0); });
  }
  /* SETTING 값 반영 — 사진을 고르면 캔버스를 걷고 사진 배너로 돌아갑니다 */
  function unmount(){
    if(state.raf){ cancelAnimationFrame(state.raf); state.raf = 0; }
    var fr = document.querySelector('#homeBundle .hm-frame');
    if(fr) fr.classList.remove('hm-aq-on');
    if(state.cv){ state.cv.remove(); state.cv = null; }
  }
  function configure(h){
    h = h || {};
    state.mode = h.style === 'halftone' ? 'halftone' : 'ascii';
    state.bg = h.bg === 'grid' || h.bg === 'scan' ? h.bg : 'none';
    state.scene = h.scene === 'photo' ? 'photo' : 'aquarium';
    if(state.scene === 'photo'){ unmount(); return; }
    if(!state.cv || !state.cv.isConnected) mount(); else draw(0);
  }
  /* SETTING 미리보기 한 장 — 두 마리가 서로 다른 각도로 보이는 순간(t=2)을 그립니다 */
  function snapshot(cv, h){
    h = h || {};
    var dim = sizeCanvas(cv);
    if(!dim) return;
    paint(cv, {
      mode: h.style === 'halftone' ? 'halftone' : 'ascii',
      bg: h.bg === 'grid' || h.bg === 'scan' ? h.bg : 'none', t: 2.5,
      fish: SWIMMERS.map(function(sw){ return fishAt(sw, 2); }),
      bubbles: [{x:.12,y:.7,ch:'o',alpha:.5},{x:.15,y:.35,ch:'°',alpha:.4},{x:.86,y:.55,ch:'o',alpha:.5},{x:.5,y:.2,ch:'.',alpha:.4}]
    }, dim);
  }
  window.HomeScene = { mount: mount, configure: configure, snapshot: snapshot,
    burst: function(){ if(state.cv && !REDUCED){ state.field.burst = true; wake(); } },

    setMode: function(m){ state.mode = m; draw(0); },
    _paint: paint, _fishAt: function(i, t){ return fishAt(SWIMMERS[i], t); }, _state: state };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
