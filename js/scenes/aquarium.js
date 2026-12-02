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
  function layout(W, H){
    return H > W * 0.6 ? { swim:SWIM_SQ, U:W * 0.2 } : { swim:SWIM_WIDE, U:H * 0.42 };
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
    _fishAt: function(i, t, sq){ return fishAt((sq ? SWIM_SQ : SWIM_WIDE)[i], t); }
  });
})();
