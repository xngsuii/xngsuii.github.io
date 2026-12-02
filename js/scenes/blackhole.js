/* HOME 배너 장면 — 블랙홀 (2026-12-03)
   검은 구 둘레를 도는 납작한 원반. 원반은 수천 개의 점이고, 안쪽일수록 빠르게(케플러 회전)
   천천히 돕니다. 각도는 레퍼런스처럼 거의 옆에서 본 모습(살짝 기울어 오른쪽이 올라감).
   오른쪽 기둥처럼 세로로 길어지면 위에서 내려다보는 쪽으로 기울어 원반이 높이를 더 쓰고,
   남는 위아래는 배경의 옅은 별이 채웁니다(별은 어느 모양에서나 같은 밀도).
   마우스: 누른 채 끌면 끄는 방향대로 기울었다가(한 바퀴 돌지는 않음) 놓으면 천천히 제자리로,
   짧게 누르면 회전이 빨라졌다가 원래대로. 금붕어의 커서 둘레 비키기·물결은 쓰지 않습니다.
   칸 좌표 변환·칸 버퍼는 엔진(home-scene.js)의 약속을 따릅니다. */
(function(){
  var hash = HomeScene.util.hash;

  /* ---------- 원반의 점들 ---------- */
  var R_HOLE = 0.5;           // 검은 구 반지름(모델 단위) — 원반 지름의 약 12%(레퍼런스 비율)
  var R_IN = 0.78, R_OUT = 4.0;
  var N = 2600;
  var PTS = (function(){
    var a = [];
    for(var i = 0; i < N; i++){
      var u = hash(i * 3 + 1), v = hash(i * 7 + 2), w = hash(i * 11 + 3);
      /* 안쪽에 더 많이, 고리처럼 몰린 띠가 보이게 — 반지름을 고리 몇 개에 살짝 끌어당깁니다 */
      var r = R_IN + (R_OUT - R_IN) * Math.pow(u, 1.35);
      var ring = Math.round(r / 0.17) * 0.17;
      r += (ring - r) * 0.55 * hash(i * 13 + 4);
      var f = 1 - (r - R_IN) / (R_OUT - R_IN);
      /* 도는 게 보이도록 — 고리마다 밝은 호(弧)가 두 군데 있고, 바깥으로 갈수록 조금씩 비틀어
         나선처럼 이어집니다. 점마다 붙은 무늬라 점과 함께 돌고, 안쪽이 빨라 나선이 감깁니다.
         (점이 고리에 고르게 퍼져 있으면 돌아도 같은 그림이라 도는 것이 안 보였습니다) */
      var arc = 0.5 + 0.5 * Math.sin(2 * v * Math.PI * 2 + 2.6 * r + ring * 1.7);
      a.push({
        r: r,
        th: v * Math.PI * 2,
        h: (w - 0.5) * 0.05 * (0.4 + r * 0.25),              // 원반 두께(바깥이 조금 두꺼움)
        om: 0.65 * Math.pow(R_IN / r, 1.5),                  // 각속도 — 안쪽이 빠름(안쪽 한 바퀴 ≈ 10초)
        b: (0.3 + 0.55 * Math.pow(f, 1.3)) * (0.5 + 0.5 * hash(i * 17 + 5)) * (0.22 + 0.78 * arc * arc)
      });
    }
    return a;
  })();

  /* ---------- 배경 별 — 가운데에서 폭(W) 단위로 놓아 배너 높이가 바뀌어도 자리가 그대로 ---------- */
  var STARS = (function(){
    var a = [];
    for(var i = 0; i < 180; i++){
      /* z = 깊이(폭 단위, 가운데 판 기준 ±0.8) — 끌어서 기울일 때 가까운 별이 더 많이 움직입니다 */
      a.push({ x: hash(i * 5 + 91) - 0.5, y: (hash(i * 9 + 37) - 0.5) * 2.6, z: (hash(i * 29 + 13) - 0.5) * 1.6,
               s: hash(i * 3 + 7) < 0.14 ? 1.8 : 1.1, a: 0.2 + 0.38 * hash(i * 19 + 3), tw: hash(i * 23 + 1) * 6.28 });
    }
    return a;
  })();

  /* ---------- 보는 각도 ----------
     pitch = 옆모습(0)에서 위로 넘어간 정도, roll = 화면 위 기울기(+ 면 오른쪽이 올라감).
     가로형은 레퍼런스(타원 세로/가로 ≈ .28), 세로로 길면 위에서 본 쪽으로. 배너 모양이 바뀌면
     금붕어처럼 곧장 바꾸지 않고 천천히 따라갑니다. */
  function baseView(W, H){
    /* 세로로 길면 덜 기울이고(.55) 크게(.16W — 원반 끝이 조금 잘려도 됨, 주인 판단) */
    return H > W * 0.6 ? { pitch: 0.55, roll: 0.22, U: W * 0.16 } : { pitch: 0.29, roll: 0.25, U: Math.min(W * 0.094, H * 0.3) };
  }
  var LIVE = null;
  function liveView(W, H, dt){
    var T = baseView(W, H);
    if(!LIVE){ LIVE = { pitch: T.pitch, roll: T.roll, U: T.U }; return LIVE; }
    var e = dt > 0 ? 1 - Math.exp(-dt * 3) : 0;
    LIVE.pitch += (T.pitch - LIVE.pitch) * e; LIVE.roll += (T.roll - LIVE.roll) * e; LIVE.U += (T.U - LIVE.U) * e;
    return LIVE;
  }

  /* ---------- 손 ---------- */
  var IN = { drag: false, sx: 0, sy: 0, t0: 0, moved: 0, dp: 0, dr: 0, boost: 0, ph: 0 };
  var DRAG_MAX = 0.75;            // 끌어서 바꿀 수 있는 각도(라디안) — 한 바퀴 돌지 않게
  var DRAG_PER_PX = 0.006;
  function onPointer(type, x, y){
    if(type === 'down'){
      IN.cv = arguments[3] && arguments[3].currentTarget;
      if(IN.cv) IN.cv.style.cursor = 'grabbing';
      IN.drag = true; IN.sx = x; IN.sy = y; IN.t0 = performance.now(); IN.moved = 0;
      IN.bp = IN.dp; IN.br = IN.dr;
    }else if(type === 'move' && IN.drag){
      var dx = x - IN.sx, dy = y - IN.sy;
      IN.moved = Math.max(IN.moved, Math.hypot(dx, dy));
      // 아래로 끌면 위에서 내려다보는 쪽으로, 옆으로 끌면 그쪽으로 기울어집니다
      IN.dp = clamp(IN.bp + dy * DRAG_PER_PX, -DRAG_MAX, DRAG_MAX);
      IN.dr = clamp(IN.br - dx * DRAG_PER_PX, -DRAG_MAX, DRAG_MAX);
    }else if(type === 'up' && IN.drag){
      IN.drag = false;
      if(IN.cv) IN.cv.style.cursor = 'grab';
      /* 짧게 눌렀다 뗀 것 — 회전이 빨라졌다가 천천히 원래대로 */
      if(IN.moved < 6 && performance.now() - IN.t0 < 350) IN.boost = Math.min(9, IN.boost + 5);
    }
  }
  function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
  function stepHand(dt){
    if(!dt) return;
    if(!IN.drag){ var k = Math.exp(-dt * 1.1); IN.dp *= k; IN.dr *= k; }   // 놓으면 천천히 제자리
    IN.boost *= Math.exp(-dt * 0.9);
    IN.ph += dt * (1 + IN.boost);
  }

  /* 한 점을 화면으로 — 원반은 x-z 평면, 카메라는 +z 를 봅니다(y 는 위) */
  function makeView(V){
    var p = clamp(V.pitch + IN.dp, 0.04, 1.45), r = V.roll + IN.dr;
    return { cp: Math.cos(p), sp: Math.sin(p), cr: Math.cos(r), sr: Math.sin(r), U: V.U };
  }

  function render(c){
    var W = c.W, H = c.H, cs = c.cs, buf = c.buf, cols = buf.cols, rows = buf.rows;
    var V, ph;
    if(c.snapshot){ V = baseView(W, H); ph = c.t; }
    else{ stepHand(c.dt); V = liveView(W, H, c.dt); ph = IN.ph; }
    var M = makeView(V), U = M.U, FOC = 12;
    var cx0 = W / 2, cy0 = H / 2;
    /* 검은 구 — 칸 버퍼에 '앞면 깊이 + 밝기 0' 으로 넣어 뒤의 점을 가립니다(그림은 underlay) */
    var Rs = R_HOLE * U * (FOC / FOC);
    var c0 = Math.max(0, ((cx0 - Rs - c.gx) / cs) | 0), c1 = Math.min(cols - 1, ((cx0 + Rs - c.gx) / cs) | 0);
    var r0 = Math.max(0, ((cy0 - Rs - c.gy) / cs) | 0), r1 = Math.min(rows - 1, ((cy0 + Rs - c.gy) / cs) | 0);
    for(var rr = r0; rr <= r1; rr++){
      for(var cc = c0; cc <= c1; cc++){
        var px = c.gx + cc * cs + cs / 2 - cx0, py = c.gy + rr * cs + cs / 2 - cy0;
        var d2 = (px * px + py * py) / (Rs * Rs);
        if(d2 >= 1) continue;
        var idx = rr * cols + cc;
        buf.z[idx] = -Math.sqrt(1 - d2) * R_HOLE; buf.b[idx] = 0; buf.m[idx] = 9;   // 9 = 구(점이 겹쳐 쌓이지 않게)
      }
    }
    for(var i = 0; i < N; i++){
      var P = PTS[i];
      var th = P.th + P.om * ph;
      var ct = Math.cos(th), st = Math.sin(th);
      var x = P.r * ct, y = P.h, z = P.r * st;
      // pitch(x 축) → roll(화면 위 회전). 위에서 내려다보는 쪽 — 먼 쪽(z+)이 구 위로 올라가고
      // 가까운 쪽이 구의 아래 절반 앞을 지나갑니다(레퍼런스와 같음)
      var y1 = y * M.cp + z * M.sp, z1 = -y * M.sp + z * M.cp;
      var x2 = x * M.cr - y1 * M.sr, y2 = x * M.sr + y1 * M.cr;
      var pr = FOC / (FOC + z1);
      var sx = cx0 + x2 * pr * U, sy = cy0 - y2 * pr * U;
      var gc = ((sx - c.gx) / cs) | 0, gr = ((sy - c.gy) / cs) | 0;
      if(gc < 0 || gr < 0 || gc >= cols || gr >= rows) continue;
      var k = gr * cols + gc;
      var mk = buf.m[k];
      if(mk === 9 && z1 >= buf.z[k]) continue;      // 구 뒤에 있으면 가려짐
      // 다가오는 쪽이 조금 더 밝게(도플러 느낌)
      var b = P.b * (0.82 + 0.28 * ct);
      // 결은 궤도의 접선 방향 — 화면 위 방향(y 위가 +)
      var tx = -st, tz = ct;
      var ty1 = tz * M.sp;
      var tx2 = tx * M.cr - ty1 * M.sr, ty2 = tx * M.sr + ty1 * M.cr;
      /* 고리의 양 끝처럼 궤도가 화면 안쪽으로 파고드는 곳은 결이 세로로 서 버리므로
         결(m=2) 대신 점(m=1)으로 찍습니다 */
      var mm = Math.hypot(tx2, ty2) < 0.8 ? 1 : 2;
      if(mm === 1) b *= 0.55;                        // 점으로 찍는 곳은 무거운 글자(@ % #)가 되지 않게 옅게
      if(mk === 1 || mk === 2){
        // 같은 칸에 점이 겹치면 밝기가 쌓여 고리가 또렷해집니다(가장 앞의 점의 결을 따름)
        var nb = Math.max(buf.b[k], b) + 0.07 * Math.min(buf.b[k], b);
        buf.b[k] = nb > 1 ? 1 : nb;
        if(z1 < buf.z[k]){ buf.z[k] = z1; buf.m[k] = mm; buf.a[k] = Math.atan2(ty2, tx2); }
        continue;
      }
      buf.z[k] = z1; buf.b[k] = b > 1 ? 1 : b; buf.m[k] = mm;
      buf.a[k] = Math.atan2(ty2, tx2);
    }
    c._view = M;
  }

  /* 칸 아래 — 별, 그리고 구멍.
     별은 깊이(z)를 가진 점이라, 끌어서 기울이면 같은 방향으로 조금(원반의 35%) 기울고
     가까운 별일수록 더 많이 움직입니다(원근). 가만히 있을 때는 원래 자리 그대로입니다.
     구멍(구)은 배경과 같은 색의 단색 — 검은 공이 아니라 뚫린 것처럼 보이게(주인 요청). 입체라서
     뒤의 점은 여전히 가리고, 격자·스캔라인 무늬도 그 자리만 비어 구멍이 또렷해집니다. */
  var STAR_TILT = 0.35, STAR_F = 2.2;
  function underlay(g, c){
    var W = c.W, H = c.H, t = c.t;
    var sp = c.snapshot ? 0 : IN.dp * STAR_TILT, sr = c.snapshot ? 0 : IN.dr * STAR_TILT;
    var cp = Math.cos(sp), spn = Math.sin(sp), cr = Math.cos(sr), srn = Math.sin(sr);
    for(var i = 0; i < STARS.length; i++){
      var s = STARS[i];
      // 가만히 있을 때 (x, y) 에 보이도록 깊이만큼 키워 둔 자리(y 는 위가 +)
      var k = (STAR_F + s.z) / STAR_F, X = s.x * k, Y = -s.y * k, Z = s.z;
      var Y1 = Y * cp + Z * spn, Z1 = -Y * spn + Z * cp;
      var X2 = X * cr - Y1 * srn, Y2 = X * srn + Y1 * cr;
      var q = STAR_F / (STAR_F + Z1);
      if(q <= 0) continue;
      var sx = W / 2 + X2 * q * W, sy = H / 2 - Y2 * q * W;
      if(sy < -2 || sy > H + 2 || sx < -2 || sx > W + 2) continue;
      var a = s.a * (c.snapshot ? 1 : 0.65 + 0.35 * Math.sin(t * 1.3 + s.tw));
      g.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      g.fillRect(Math.round(sx), Math.round(sy), s.s, s.s);
    }
    var M = c._view || makeView(baseView(W, H));
    g.fillStyle = '#151515';
    g.beginPath(); g.arc(W / 2, H / 2, R_HOLE * M.U, 0, Math.PI * 2); g.fill();
  }

  HomeScene.register('blackhole', {
    bg: '#151515',                                         // 금붕어 배경과 같은 다크 그레이
    /* 어두움 → 밝음. 원반의 점은 모두 '결'(m=2)로 그려지고 엔진은 결에 앞의 세 색만 쓰므로,
       셋째 칸이 곧 가장 밝은 점 — 사이트의 흰색(--bg #ffffff)입니다 */
    pal: ['#7a7a7a', '#bdbdbd', '#ffffff', '#ffffff'],
    palAscii: ['#a6a6a6', '#d2d2d2', '#ffffff', '#ffffff'],   // 아스키 — 흩어진 바깥 점이 너무 안 보여 어두운 두 칸을 올림(주인 요청)
    snapshotT: 3,
    ramp: ' .·:-~+*',                                      // 점으로 찍는 곳의 글자 — 무거운 @ # % 없이 가볍게
    pointerFx: false,                                      // 커서 둘레 비키기·물결 없음
    cursor: 'grab',
    render: render,
    underlay: underlay,
    onPointer: onPointer,
    _in: IN
  });
})();
