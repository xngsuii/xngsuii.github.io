/* ================= HOME 배너 장면: 수족관 =================
   베일테일 금붕어 두 마리가 제자리 궤도를 돌고 공기방울이 올라갑니다.
   그리기·움직임 공통부는 js/home-scene.js(엔진) — 이 파일은 고를 때만 불러옵니다. */
(function(){
  'use strict';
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

  var LIGHT = (function(){ var v = [-0.45, 0.75, 0.55], l = Math.hypot(v[0], v[1], v[2]); return [v[0]/l, v[1]/l, v[2]/l]; })();

  /* 물고기 한 마리를 칸 버퍼에 그립니다.
     f = {x, y, z(깊이), yaw, pitch, roll, scale, ph(헤엄 박자, 라디안), amp(헤엄 세기 0~1)}
     U = 모델 1 단위가 화면에서 몇 px 인지(배너 모양마다 다름 — layout() 참고) */
  function drawFish(buf, f, W, H, cs, U, gx, gy){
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
      var sx = W / 2 + wx * pr * U;
      var sy = H / 2 - wy * pr * U;
      var cx = ((sx - gx) / cs) | 0, cy = ((sy - gy) / cs) | 0;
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

  /* ---------- 헤엄치는 장면 ----------
     두 마리가 각자 자리에서 납작한 타원 궤도를 돕니다(옆 → 앞 → 반대 옆 → 뒤로
     몸을 트는 회전이 보이게). 궤도를 도는 방향의 접선이 곧 머리 방향이고, 돌면서
     안쪽으로 살짝 기울며(roll) 위아래로 천천히 떠오르고 가라앉습니다.
     한 바퀴 LOOP_S 초. 두 마리는 크기가 다르고(큰 쪽 0.62, 작은 쪽 0.42 — 같은 깊이에서도
     구분되게), **한 마리가 앞·뒷모습일 때 다른 한 마리는 옆모습**이 되도록 1/4 바퀴 엇갈립니다:
     서로 반대로 돌므로 a₂ = −(a₁ + π/2) 이고, a₁ = π/2(앞·뒤)일 때 a₂ = −π(옆)입니다.
     배너가 정방형이면 좌우 대신 **대각선 위아래**로 놓습니다(SWIM_SQ). */
  var LOOP_S = 16;
  var SWIM_WIDE = [
    { cx:-1.1, cy:0.22, rx:0.45, rz:0.75, scale:0.62, phase:0.0,  dir: 1, beat:4.6 },
    { cx: 1.1, cy:0.12, rx:0.40, rz:0.62, scale:0.42, phase:0.25, dir:-1, beat:5.6 }
  ];
  var SWIM_SQ = [
    { cx:-0.55, cy: 0.85, rx:0.45, rz:0.75, scale:0.62, phase:0.0,  dir: 1, beat:4.6 },
    { cx: 0.65, cy:-0.85, rx:0.40, rz:0.62, scale:0.42, phase:0.25, dir:-1, beat:5.6 }
  ];
  /* 배너 모양에 따른 배치 — 가로형은 높이 기준(0.42H), 정방형은 너비 기준(0.2W: 위아래·좌우
     모두 ±2.5 단위가 보임). 물고기의 화면 위 크기는 두 모양에서 비슷합니다. */
  /* 오른쪽 기둥(사이드바로 옮긴 배너, 세로가 가로의 1.4배 이상)에서는 1.2배 — 넓은 화면에서
     물고기가 잘 안 보인다는 주인 지적. 정방형 설정(세로 ≈ 가로)은 그대로입니다.
     liveLayout 이 U 를 서서히 따라가므로 옮기는 동안 크기도 부드럽게 바뀝니다. */
  var COLUMN_SCALE = 1.2;
  function layout(W, H){
    if(H > W * 0.6) return { swim:SWIM_SQ, U:W * 0.2 * (H >= W * 1.4 ? COLUMN_SCALE : 1) };
    return { swim:SWIM_WIDE, U:H * 0.42 };
  }
  /* 배너 모양이 바뀌어도(오른쪽 기둥으로 옮겨 늘고 줄 때) 물고기가 튀지 않게 — 자리·크기를
     새 배치로 곧장 바꾸지 않고 1초 남짓에 걸쳐 따라가게 합니다. 배너는 가운데를 기준으로
     늘고 줄므로(캔버스 가운데가 그대로) 배치가 같으면 물고기는 화면에서 꼼짝하지 않습니다. */
  var LIVE = null, LIVE_EASE = 3.2;     // 1/초
  var LIVE_KEYS = ['cx', 'cy', 'rx', 'rz', 'scale'];
  function liveLayout(W, H, dt){
    var T = layout(W, H);
    if(!LIVE){
      LIVE = { U:T.U, swim:T.swim.map(function(sw){ var o = {}; for(var k in sw) o[k] = sw[k]; return o; }) };
      return LIVE;
    }
    var e = dt > 0 ? 1 - Math.exp(-dt * LIVE_EASE) : 0;
    LIVE.U += (T.U - LIVE.U) * e;
    LIVE.swim.forEach(function(sw, i){
      LIVE_KEYS.forEach(function(k){ sw[k] += (T.swim[i][k] - sw[k]) * e; });
    });
    return LIVE;
  }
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
  /* 자리는 가운데에서 몇 px 위·아래인지(yc)로 들고 있습니다 — 높이에 대한 비율로 들고 있으면
     배너가 위아래로 늘 때 방울이 함께 밀려 튑니다. */
  function bubblesAt(dt, H){
    return BUBBLES.map(function(b, i){
      if(b.yc === undefined) b.yc = (b.y - 0.5) * H;
      b.yc -= b.v * H * dt;
      if(b.yc < -H * 0.58){ var nb = bubbleSeed(i, BUBBLES.rnd); b.x = nb.x; b.yc = H * 0.55; b.v = nb.v; b.wob = nb.wob; }
      var y = 0.5 + b.yc / H;
      var top = Math.max(0, Math.min(1, y * 3));          // 위로 갈수록 옅어짐
      return { x: b.x + 0.012 * Math.sin(b.wob + y * 9), y: y, ch: b.ch, alpha: 0.2 + 0.4 * top };
    });
  }
  var SNAP_BUBBLES = [{x:.12,y:.7,ch:'o',alpha:.5},{x:.15,y:.35,ch:'°',alpha:.4},{x:.86,y:.55,ch:'o',alpha:.5},{x:.5,y:.2,ch:'.',alpha:.4}];


  /* ---------- 툰(Three.js) ----------
     **모델을 새로 만들지 않습니다.** 아스키가 점을 뿌리던 바로 그 수식(bodyTop·bodyBot,
     지느러미의 뿌리·살 함수)으로 점 대신 면을 짓습니다. 헤엄(몸이 휘는 물결, 지느러미 살랑임)도
     drawFish 와 같은 식을 꼭짓점에 매 프레임 적용하고, 자리·방향은 같은 fishAt 을 씁니다 —
     그래서 아스키와 툰이 같은 순간에 같은 자세입니다.
     좌표: 아스키는 '+z 가 멀리'(FOCAL 4.5 원근)입니다. Three.js 카메라는 -z 를 보므로 맨 위 그룹을
     z 로 뒤집고(scale.z = -1, 면 방향은 Three.js 가 알아서 뒤집습니다) 카메라를 z = 4.5 에 둡니다.
     화각은 U(모델 1 단위의 px)에서 그대로 — tan(fov/2) = (H/2) / (4.5·U). */
  /* 재질은 **회색 밝기만** — 색은 엔진의 망점 셰이더가 오렌지 한 톤으로 입힙니다.
     몸통이 가장 밝고, 지느러미는 살(진하게) · 막(옅게)으로 점 크기가 달라져 결이 보입니다.
     눈동자는 검정(=눈 색으로 칠함), 반짝임은 순백(=밝은 색 그대로). */
  var TOON_BODY = '#c8c8c8', TOON_EYE = '#000000';
  /* 지느러미도 몸통과 **같은 밝기**로 칠합니다. 살·막·끝을 다르게 칠했더니 밝은 단(halftone.lit)이
     빛이 아니라 그 칠을 따라 잘려 줄무늬가 됐습니다(주인 지적). 이제 명암은 빛과 면의 방향에서만
     나오고, 결은 지느러미의 얕은 주름이 만드는 그늘로만 보입니다. 다시 칠을 나누고 싶으면 이 셋을. */
  var TOON_FIN_RAY = '#c8c8c8', TOON_FIN_WEB = '#c8c8c8', TOON_FIN_TIP = '#c8c8c8';
  /* 툰 전용 몸 윤곽 — 아스키의 bodyTop·bodyBot 에 레퍼런스(류킨 계열)의 특징을 더합니다:
     머리 뒤 솟은 등(혹), 더 불룩한 배. 아스키는 칸이 굵어 차이가 안 보이므로 건드리지 않습니다. */
  function toonTop(u){ return bodyTop(u) + 0.06 * Math.exp(-Math.pow((u - 0.22) / 0.3, 2)); }
  function toonBot(u){ return bodyBot(u) - 0.035 * Math.exp(-Math.pow((u + 0.02) / 0.38, 2)); }
  function toonFish(T, grad){
    var grp = new T.Group();
    var parts = [];        // {geo, base(Float32Array), fin(bool)}
    var bodyMat = new T.MeshToonMaterial({ color: TOON_BODY, gradientMap: grad });
    function mk(pos, idx, col, mat, fin){
      var geo = new T.BufferGeometry();
      var base = new Float32Array(pos);
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
      if(col) geo.setAttribute('color', new T.BufferAttribute(new Float32Array(col), 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      var mesh = new T.Mesh(geo, mat);
      grp.add(mesh);
      parts.push({ geo:geo, base:base, fin:fin, mesh:mesh });
    }
    /* ---- 몸통 ----
       단면 고리(U+1) × 둘레(S). 레퍼런스에서 가져온 것:
       · 단면이 더 통통함(옆 폭 0.62 → 0.74)
       · 아가미 뚜껑의 금 — 머리 뒤(u≈0.40)에서 옆면이 살짝 파임
       · 비늘 — 몸 가운데에 작은 돌기를 엇갈려 깔아 툰 명암이 비늘처럼 끊기게
       · 주둥이 — 끝을 조금 내밀고, 아래에 입술 고리(아래 따로) */
    var U = 110, S = 56, pos = [], idx = [], i, j;
    for(i = 0; i <= U; i++){
      var u = -1 + 2 * i / U, x = u * BODY_HALF;
      var top = toonTop(u), bot = toonBot(u);
      var cy = (top + bot) / 2, ry = Math.max(0.02, (top - bot) / 2), rz = ry * 0.74;
      var gill = Math.exp(-Math.pow((u - 0.40) / 0.022, 2));
      var scaleZone = Math.max(0, Math.min(1, (0.32 - u) / 0.12)) * Math.max(0, Math.min(1, (u + 0.78) / 0.12));
      for(j = 0; j < S; j++){
        var a = j / S * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        var side = Math.pow(Math.abs(sa), 1.5);
        var k = 1 - 0.05 * gill * side;
        // 비늘: 몸 길이로 16줄, 둘레로 14개, 줄마다 반 칸 엇갈림
        var su = (u + 1) * 8, sv = a / (Math.PI * 2) * 14 + 0.5 * Math.floor(su);
        var bump = Math.pow((0.5 - 0.5 * Math.cos(2 * Math.PI * su)) * (0.5 - 0.5 * Math.cos(2 * Math.PI * sv)), 1.5);
        /* 비늘 돌기는 껐습니다(0) — 툰의 명암 경계를 톱니처럼 갈라 반대쪽이 비치는 것처럼
           보였습니다(주인 지적). 수식은 남겨 둡니다. */
        k *= 1 + 0 * bump * scaleZone * side;
        pos.push(x, cy + ry * ca * k, rz * sa * k * (1 + 0.06 * ca));   // 위쪽이 조금 더 넓은 어깨
      }
    }
    var tailC = pos.length / 3; pos.push(-BODY_HALF - 0.01, (toonTop(-1) + toonBot(-1)) / 2, 0);
    var noseC = pos.length / 3; pos.push(BODY_HALF + 0.008, (toonTop(1) + toonBot(1)) / 2 - 0.02, 0);
    /* 삼각형은 **바깥을 향하게** 감습니다. 처음엔 반대로 감아서 면이 안쪽을 보고 있었고,
       그래서 몸 바깥 대신 반대편 안쪽 벽이 그려져 '반대쪽이 비치는' 것처럼 보였고 빛도 거꾸로
       받았습니다(주인 지적). 위쪽 꼭짓점의 법선이 +y 인지로 확인합니다. */
    for(i = 0; i < U; i++){
      for(j = 0; j < S; j++){
        var a0 = i * S + j, a1 = i * S + (j + 1) % S, b0 = a0 + S, b1 = a1 + S;
        idx.push(a0, a1, b0, a1, b1, b0);
      }
    }
    for(j = 0; j < S; j++){
      idx.push(tailC, (j + 1) % S, j);
      idx.push(noseC, U * S + j, U * S + (j + 1) % S);
    }
    mk(pos, idx, null, bodyMat, false);

    /* ---- 지느러미 ----
       아스키의 fin() 과 같은 매개변수 + 툰에서만 보이는 세 가지(레퍼런스의 하늘거리는 결):
       · 주름(pleat) — 살마다 판이 앞뒤로 접혀, 명암이 살을 따라 줄무늬로 끊김
       · 너울(ruffle) — 끝으로 갈수록 크게 물결치는 가장자리
       · 톱니 — 살 끝이 막보다 조금 길어 가장자리가 잘게 갈라짐 */
    var finMat = new T.MeshToonMaterial({ vertexColors:true, side:T.DoubleSide, gradientMap: grad });
    var cRay = new T.Color(TOON_FIN_RAY), cWeb = new T.Color(TOON_FIN_WEB), cTip = new T.Color(TOON_FIN_TIP), tmp = new T.Color();
    function fin(nRoot, nAlong, root, ray, opt){
      opt = opt || {};
      var rays = opt.rays || 9, p = [], col = [], ix = [], a, b;
      var pleat = opt.pleat === undefined ? 0 : opt.pleat;     // 주름 없음 — 있으면 밝은 단이 살마다 끊겨 줄무늬가 됩니다
      var ruffle = opt.ruffle === undefined ? 0.05 : opt.ruffle;
      for(a = 0; a <= nRoot; a++){
        var t = a / nRoot, r0 = root(t), rr = ray(t);
        var cw = Math.cos(t * Math.PI * 2 * rays);
        var streak = 0.5 + 0.5 * cw;                              // 1 = 살, 0 = 막
        var lenK = 0.975 + 0.025 * Math.pow(streak, 2);            // 톱니 — 살 끝이 아주 조금만 더 깁니다
        for(b = 0; b <= nAlong; b++){
          var sAl = b / nAlong, len = rr.len * sAl * lenK;
          var z = (opt.z || 0) + (opt.zs || 0) * sAl
                + pleat * cw * Math.pow(sAl, 0.7)
                + ruffle * sAl * sAl * sAl * Math.sin(t * Math.PI * (opt.waves || 4) + 1.3);
          p.push(r0.x + rr.dx * len,
                 r0.y + rr.dy * len - (opt.droop || 0) * sAl * sAl,
                 z);
          tmp.copy(cWeb).lerp(cRay, Math.pow(streak, 3) * 0.9).lerp(cTip, Math.pow(sAl, 1.6) * 0.85);
          col.push(tmp.r, tmp.g, tmp.b);
        }
      }
      var n = nAlong + 1;
      for(a = 0; a < nRoot; a++) for(b = 0; b < nAlong; b++){
        var q0 = a * n + b, q1 = q0 + 1, q2 = q0 + n, q3 = q2 + 1;
        ix.push(q0, q2, q1, q1, q2, q3);
      }
      mk(p, ix, col, finMat, true);
    }
    function dir(deg){ var r = deg * Math.PI / 180; return { dx:-Math.cos(r), dy:Math.sin(r) }; }
    // 등지느러미 — 높이 솟은 돛(레퍼런스처럼 조금 더 높게)
    fin(88, 20,
      function(t){ var u = 0.32 - 0.95 * t; return { x:u * BODY_HALF, y:toonTop(u) - 0.025 }; },
      function(t){ var d = dir(64 - 32 * t); return { dx:d.dx, dy:d.dy, len:(0.92 - 0.5 * t) * (0.9 + 0.1 * Math.sin(Math.PI * t)) }; },
      { rays:11, ruffle:0.035, waves:3 });
    // 꼬리 — 두 장(쌍꼬리). 아래 갈래가 길게 늘어지고 가장자리가 크게 너울댑니다
    [1, -1].forEach(function(side){
      fin(140, 28,
        function(t){ return { x:-BODY_HALF * 0.98, y:0.03 - 0.06 * t }; },
        function(t){
          var d = dir(34 - 104 * t);
          var lobeUp = Math.exp(-Math.pow((t - 0.12) / 0.16, 2));
          var lobeDn = Math.exp(-Math.pow((t - 0.72) / 0.22, 2));
          return { dx:d.dx, dy:d.dy, len:0.45 + 0.68 * lobeUp + 1.18 * lobeDn };
        },
        { rays:14, droop:0.14, z:side * 0.02, zs:side * 0.12, ruffle:0.09 * side, waves:6 });
    });
    // 가슴지느러미 — 아가미 뒤, 부채처럼 펼침
    [1, -1].forEach(function(side){
      fin(36, 12,
        function(t){ return { x:0.17 - 0.07 * t, y:-0.12 - 0.05 * t }; },
        function(t){ var d = dir(-25 - 40 * t); return { dx:d.dx, dy:d.dy, len:0.46 - 0.1 * t }; },
        { rays:6, z:side * 0.2, zs:side * 0.3, ruffle:0.03 * side, waves:2 });
    });
    // 배지느러미 — 배 아래에서 길게 아래·뒤로
    [1, -1].forEach(function(side){
      fin(36, 14,
        function(t){ return { x:-0.02 - 0.08 * t, y:toonBot(-0.05) + 0.04 }; },
        function(t){ var d = dir(-48 - 20 * t); return { dx:d.dx, dy:d.dy, len:0.66 - 0.2 * t }; },
        { rays:6, z:side * 0.1, zs:side * 0.16, ruffle:0.03 * side, waves:2 });
    });
    // 뒷지느러미
    fin(36, 12,
      function(t){ var u = -0.55 - 0.25 * t; return { x:u * BODY_HALF, y:toonBot(u) + 0.03 }; },
      function(t){ var d = dir(-48 - 12 * t); return { dx:d.dx, dy:d.dy, len:0.58 - 0.2 * t }; },
      { rays:6, ruffle:0.025, waves:2 });

    /* ---- 눈 ----
       레퍼런스의 금붕어는 눈이 옆으로 **튀어나와** 있습니다. 몸과 같은 재질의 둥근 받침이 솟고,
       그 위에 큰 검은 눈동자 + 흰 반짝임. 머리 쪽이라 헤엄 물결이 거의 없어 따로 휘지 않습니다. */
    var eu = 0.62, ex = eu * BODY_HALF;
    var et = toonTop(eu), eb = toonBot(eu), ecy = (et + eb) / 2, ery = (et - eb) / 2, erz = ery * 0.74;
    var ey = ecy + ery * 0.28, ez = erz * Math.sqrt(1 - 0.08);
    var eyeMat = new T.MeshBasicMaterial({ color: TOON_EYE });
    var hiMat = new T.MeshBasicMaterial({ color: '#ffffff' });
    var socketGeo = new T.SphereGeometry(0.085, 24, 16), eyeGeo = new T.SphereGeometry(0.058, 20, 14), hiGeo = new T.SphereGeometry(0.011, 10, 8);
    [1, -1].forEach(function(sd){
      var so = new T.Mesh(socketGeo, bodyMat); so.position.set(ex, ey, sd * (ez - 0.005)); so.scale.set(1, 1, 0.75); grp.add(so);
      var e = new T.Mesh(eyeGeo, eyeMat); e.position.set(ex + 0.006, ey, sd * (ez + 0.035)); e.scale.set(1, 1, 0.6); grp.add(e);
      var h = new T.Mesh(hiGeo, hiMat); h.position.set(ex + 0.026, ey + 0.026, sd * (ez + 0.066)); grp.add(h);
    });
    /* ---- 입 ----
       앞에서 보면 '( = )' — 좌·우 두 입술이 반원으로 도톰하게 감싸고, 그 사이 입 속은 검게.
       (작은 고리 하나는 너무 옹졸했고, 위아래로 벌린 것은 주인이 말한 모양이 아니었습니다)
       반원 고리는 제 평면(XY)의 위쪽 반이라, Z 로 ±90° 돌려 왼쪽·오른쪽 반으로 만든 뒤
       Y 로 90° 세워 주둥이 앞을 보게 합니다 — 그러면 고리의 x 가 몸의 옆(z)이 됩니다. */
    var my = (toonTop(1) + toonBot(1)) / 2 - 0.02, mx = BODY_HALF + 0.028;
    var lGeo = new T.TorusGeometry(0.046, 0.019, 10, 24, Math.PI); lGeo.rotateZ(-Math.PI / 2);
    var rGeo = new T.TorusGeometry(0.046, 0.019, 10, 24, Math.PI); rGeo.rotateZ(Math.PI / 2);
    var lipL = new T.Mesh(lGeo, bodyMat), lipR = new T.Mesh(rGeo, bodyMat);
    lipL.position.set(mx, my, -0.012); lipR.position.set(mx, my, 0.012);
    lipL.rotation.y = lipR.rotation.y = Math.PI / 2;
    grp.add(lipL); grp.add(lipR);
    var gape = new T.Mesh(new T.CircleGeometry(0.044, 24), eyeMat);       // 입 속
    gape.position.set(mx - 0.004, my, 0); gape.rotation.y = Math.PI / 2; gape.scale.set(0.7, 1, 1);
    grp.add(gape);

    // 매 프레임: 아스키 drawFish 와 같은 헤엄 물결을 꼭짓점에
    function swim(ph, amp){
      parts.forEach(function(pt){
        var arr = pt.geo.attributes.position.array, base = pt.base;
        for(var k = 0; k < base.length; k += 3){
          var px = base[k], py = base[k + 1], pz = base[k + 2];
          var d = Math.min(1.7, Math.max(0, 0.42 - px));
          pz += amp * 0.11 * d * d * Math.sin(ph - 3.0 * px);
          if(pt.fin) py += amp * 0.035 * d * Math.sin(ph * 1.3 - 4.2 * px + py * 2.0);
          arr[k] = px; arr[k + 1] = py; arr[k + 2] = pz;
        }
        pt.geo.attributes.position.needsUpdate = true;
        pt.geo.computeVertexNormals();
      });
    }
    function wire(on){ bodyMat.wireframe = on; finMat.wireframe = on; }
    return { group: grp, swim: swim, wire: wire };
  }
  /* 무대 — 빛과 명암 단계. 배너와 모델 확인 페이지(dev/model.html)가 함께 씁니다. */
  function toonStage(T){
    var scene = new T.Scene();
    /* 명암 단 — 빛과 면이 이루는 각(-1 ~ 1)을 여덟 칸으로 나눠 밝기를 정합니다.
       서른두 칸: 그늘(열여섯) · 중간(열둘) · 스밈(셋, 212) · 하이라이트(마지막 하나, 255 — 빛과의 각이 0.94 넘는 곳만).
       하이라이트는 빛을 거의 정면으로 받는 좁은 곳에만 민색으로 앉고, 그 둘레의 '스밈' 단은
       붉은 면 위에 하이라이트 색 점을 찍어 덩어리가 칼같이 끊기지 않고 점으로 번지게 합니다
       (halftone.litMid ~ litAt). 칸 수·값을 바꾸면 dev/model.html 로 단마다 밝기를 다시 재세요. */
    var g3 = new Uint8Array(32);
    for(var gi = 0; gi < 32; gi++) g3[gi] = gi < 16 ? 90 : gi < 28 ? 170 : gi < 31 ? 212 : 255;
    var grad = new T.DataTexture(g3, 32, 1, T.RedFormat);
    grad.minFilter = grad.magFilter = T.NearestFilter; grad.needsUpdate = true;
    scene.add(new T.AmbientLight('#ffffff', 0.45));
    var sun = new T.DirectionalLight('#ffffff', 2.6);
    sun.position.set(LIGHT[0], LIGHT[1], LIGHT[2]);   // 아스키와 같은 빛 방향(왼쪽 위 앞)
    scene.add(sun);
    return { scene: scene, grad: grad, sun: sun };
  }
  function toonCreate(T){
    var st = toonStage(T), scene = st.scene, grad = st.grad;
    var root = new T.Group(); root.scale.z = -1; scene.add(root);
    var fish = [toonFish(T, grad), toonFish(T, grad)];
    fish.forEach(function(f){ root.add(f.group); });
    var camera = new T.PerspectiveCamera(30, 1, 0.5, 30);
    camera.position.set(0, 0, 4.5); camera.lookAt(0, 0, 0);
    var bubbles = toonBubbleSet(T, root);
    return {
      scene: scene, camera: camera,
      update: function(c){
        var L = c.snapshot ? layout(c.W, c.H) : liveLayout(c.W, c.H, c.dt);
        camera.aspect = c.W / c.H;
        camera.fov = 2 * Math.atan(c.H / (2 * 4.5 * L.U)) * 180 / Math.PI;
        camera.updateProjectionMatrix();
        bubbles.place(c.snapshot ? SNAP_BUBBLES : bubblesAt(c.dt, c.H), c.W, c.H, L.U, c.t);
        L.swim.forEach(function(sw, i){
          var f = fishAt(sw, c.t), g = fish[i].group;
          g.position.set(f.x, f.y, f.z);
          g.rotation.set(f.roll || 0, f.yaw, f.pitch, 'YZX');   // 굴림 → 기울임 → 방향, 아스키와 같은 순서
          g.scale.setScalar(f.scale);
          fish[i].swim(f.ph || 0, f.amp === undefined ? 1 : f.amp);
        });
      }
    };
  }
  /* ---- 툰의 공기방울 — 진짜 구 ----
     움직임은 아스키와 같은 bubblesAt(화면 위 자리, 아래에서 생겨 흔들리며 올라감)을 그대로 쓰고,
     그 화면 자리를 방울마다 정한 깊이에서 3D 자리로 되돌려 구를 놓습니다(깊이가 달라 물고기
     앞·뒤로 지나갑니다). 겉모습은 망점으로 그린 유리 방울:
       · 가운데는 **투명**(그 자리를 아예 그리지 않음 → 뒤의 물고기·바탕이 그대로 보임).
         처음엔 밝기 0 으로 칠해 눈 색(#0e0e0e)으로 꽉 차 보였습니다(주인 지적).
       · 테두리로 갈수록(시선과 면이 비스듬할수록) '스밈' 단의 밝기 → 크림색 점
       · 카메라 쪽 왼쪽 위에 작은 순백 반짝임(→ halftone.hi)
     밝기는 망점 셰이더가 읽는 값(감마 0.4545 를 거친 값)으로 맞춰 내보냅니다 — 0.73 은
     스밈 단(litMid 0.705 ~ litAt 0.755) 한가운데입니다. */
  var BUBBLE_RIM_TONE = 0.73;
  function toonBubbleSet(T, root){
    var mat = new T.ShaderMaterial({
      uniforms: { rim: { value: BUBBLE_RIM_TONE } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0);'
        + ' vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float rim; varying vec3 vN; varying vec3 vV;'
        + ' void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));'
        + ' if(f <= 0.42) discard;'                                   /* 가운데는 비워 둡니다 — 뒤가 비쳐 보이게 */
        + ' gl_FragColor = vec4(vec3(pow(rim, 2.2)), 1.0); }'
    });
    var hiMat = new T.MeshBasicMaterial({ color: '#ffffff' });
    var geo = new T.SphereGeometry(1, 24, 16), hiGeo = new T.SphereGeometry(0.11, 10, 8);   // 반짝임 — 0.2 는 거슬려 줄임(주인)
    var list = [], rnd = 0.37;
    function next(){ rnd = (rnd * 9301 + 0.4927) % 1; return rnd; }
    for(var i = 0; i < 12; i++){
      var g = new T.Group();
      g.add(new T.Mesh(geo, mat));
      var h = new T.Mesh(hiGeo, hiMat); h.position.set(-0.42, 0.52, -0.72); g.add(h);   // 카메라 쪽(-z, 뒤집힌 무대)
      g.visible = false;
      root.add(g);
      list.push({ g: g, z: -0.6 + 1.9 * next(), ph: next() * 6.283, w: 2.9 + 0.5 * next() });   // 깊이(물고기 앞·뒤) · 일렁임 박자(한 번에 약 2초)
    }
    return {
      /* bs = bubblesAt/SNAP_BUBBLES 의 화면 자리 목록, U = 모델 1 단위의 px */
      place: function(bs, W, H, U, t){
        list.forEach(function(it, i){
          var bb = bs[i];
          if(!bb){ it.g.visible = false; return; }
          var pr = 4.5 / (4.5 + it.z);
          /* 구 반지름 — 배너 크기에 비례(U 기준: 가로형 배너 높이 122px 에서 5.2 / 3.6 / 2.4px) */
          var rpx = U * (bb.ch === '.' ? 0.047 : bb.ch === '°' ? 0.07 : 0.1);
          /* 올라갈수록 천천히 줄어 맨 위에서는 처음의 절반 — 멀어지는 것처럼 보여 3D 느낌이 삽니다
             (주인 제안). bb.y 는 화면 위 자리(1 = 바닥, 0 = 꼭대기). */
          var up = Math.max(0, Math.min(1, bb.y));
          rpx *= 0.5 + 0.5 * up;
          it.g.visible = true;
          it.g.position.set((bb.x * W - W / 2) / (pr * U), (H / 2 - bb.y * H) / (pr * U), it.z);
          /* 일렁임 — 약한 스쿼시·스트레치. 위아래로 눌리면 옆으로 퍼져 부피는 그대로이고(k),
             기울기도 조금 흔들립니다. 방울마다 박자(w)·시작(ph)이 달라 함께 맞춰 움직이지 않습니다. */
          var r = rpx / (pr * U), k = 0.09 * Math.sin((t || 0) * it.w + it.ph);
          it.g.scale.set(r * (1 + 0.5 * k), r * (1 - k), r * (1 + 0.5 * k));
          it.g.rotation.z = 0.18 * Math.sin((t || 0) * it.w * 0.37 + it.ph * 1.7);
        });
      }
    };
  }
  HomeScene.register('aquarium', {
    bg: '#151515',                                        // 사이드바 LP 레코드와 같은 다크 그레이
    pal: ['#c1440e', '#ef3921', '#ff9a5c', '#ffd2a8'],    // 어두움 → 밝음
    snapshotT: 2,                                         // 미리보기: 두 마리가 서로 다른 각도로 보이는 순간
    /* 칸 버퍼에 두 마리를 그립니다 */
    render: function(c){
      var L = c.snapshot ? layout(c.W, c.H) : liveLayout(c.W, c.H, c.dt);
      L.swim.forEach(function(sw){ drawFish(c.buf, fishAt(sw, c.t), c.W, c.H, c.cs, L.U, c.gx, c.gy); });
    },
    /* 칸 위에 얹는 것 — 공기방울(칸에 맞춰 찍어 물고기와 같은 결로) */
    overlay: function(g, c){
      var cs = c.cs, W = c.W, H = c.H;
      g.font = "400 " + (cs * 1.1).toFixed(1) + "px " + HomeScene.util.FONT;
      (c.snapshot ? SNAP_BUBBLES : bubblesAt(c.dt, H)).forEach(function(bb){
        var bx = c.gx + Math.floor((bb.x * W - c.gx) / cs) * cs + cs / 2, by = c.gy + Math.floor((bb.y * H - c.gy) / cs) * cs + cs / 2;
        g.fillStyle = 'rgba(255,210,168,' + (bb.alpha || 0.55).toFixed(2) + ')';
        g.fillText(bb.ch, bx, by);
      });
    },
    /* 툰 — 아스키와 같은 어두운 바탕. 몸은 오렌지 한 색으로 평평하게, 그늘만 짙은 망점,
       외곽은 굵은 검은 선(만화 인쇄 느낌 — 주인이 준 레퍼런스) */
    toon: { bg: '#151515', line: '#0e0e0e', lineW: 2.4, create: toonCreate,   // 공기방울은 3D(toonBubbleSet)
            halftone: { pitch: 3.2, base: '#c0301e', dot: '#5a140b', lit: '#f6da9d', litAt: 0.755, litMid: 0.705, hi: '#fff4dc', eye: '#0e0e0e' } },   // 붉은 한 톤(주인이 고른 #C0301E)
    /* 모델 확인 페이지(dev/model.html)용 */
    _toonStage: toonStage, _toonFish: toonFish,
    _fishAt: function(i, t, sq){ return fishAt((sq ? SWIM_SQ : SWIM_WIDE)[i], t); }
  });
})();
