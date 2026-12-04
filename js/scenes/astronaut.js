/* HOME 배너 장면 — 우주인 (2026-12-04)
   허공에 비스듬히 떠 있는 우주인 한 명. 자세는 주인이 준 레퍼런스(펜화): 앞을 보고 머리는 왼쪽 위로
   기울었고, 한 팔은 아래로 늘어지고 다른 팔은 옆으로 뻗어 손을 펴고, 두 무릎은 앞으로 굽었고
   발은 아래로. 몸은 단순한 입체(헬멧 공·몸통 타원체·배낭 상자·팔다리 캡슐·손바닥과 손가락)를
   이어 붙인 점 구름이고, 무릎·허벅지 띠, 팔의 줄무늬, 가슴 하네스, 장화 밑창을 밝기로 새겨
   넣었습니다. 칸은 엔진의 def.cells 로 기본보다 잘게 씁니다.
   생명줄: 허리를 한 바퀴 남짓 감은 뒤 매끈한 곡선으로 위쪽 화면 밖(우주선)으로 이어집니다.
   감긴 부분은 우주인과 함께 움직이고, 끝은 공간에 고정이라 우주인을 끌면 줄이 휩니다.
   배경: 별이 계속 위로 흘러가 우주인이 아래로 떨어지는 것처럼 보입니다(가까운 별일수록 빠름).
   마우스: 끌면 돌아가고(한계 있음) 놓으면 줄에 끌리듯 천천히 제자리로, 별도 깊이대로 함께 기웁니다.
   올려 두면 헬멧 바이저에 빛이 한 번씩 스칩니다. 짧은 클릭은 없음.
   모델 좌표(미터): y = 위(머리 쪽), x = 화면 오른쪽(우주인의 왼쪽), z = 뒤(앞면은 -z, 카메라 쪽). */
(function(){
  var hash = HomeScene.util.hash;

  function add(a, b){ return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function sub(a, b){ return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function mul(a, k){ return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b){ return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a){ var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross(a, b){ return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function clamp(v, a, b){ return v < a ? a : v > b ? b : v; }
  var X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], FWD = [0, 0, -1];

  /* ---------- 자세 — 관절 자리(레퍼런스, 선 자세로 적음) ----------
     화면에서는 이 자세 그대로 몸 전체를 눕힙니다(BASE). 캐릭터의 왼팔(+x)은 위로 뻗어 들고,
     오른팔(−x)은 아래로 늘어뜨립니다. */
  var J = {
    pelvis: [0, 0, 0], chest: [0, 0.42, 0], neck: [0, 0.64, -0.01], head: [-0.03, 0.83, -0.03],
    /* 캐릭터 오른팔 — 옆으로 뻗어 살짝 내림(누우면 몸 옆 허공에 걸쳐 있음) */
    shA: [-0.21, 0.54, 0], elA: [-0.42, 0.43, -0.1], wrA: [-0.62, 0.3, -0.16],
    /* 캐릭터 왼팔 — 옆으로 활짝 벌림(위로 뻗기보다 팔 벌린 느낌, 주인 지정). 위에서 보면 어깨 → 팔꿈치가
       조금 아래로, 팔꿈치 → 손목이 다시 조금 올라와 팔꿈치에서 약 20° 굽음. 하늘 쪽(−z)으로는 살짝만 듦 */
    shB: [0.21, 0.54, 0], elB: [0.44, 0.49, -0.1], wrB: [0.66, 0.53, -0.18],
    hipA: [-0.1, -0.04, 0], knA: [-0.08, -0.4, -0.22], anA: [-0.13, -0.78, -0.04],
    hipB: [0.1, -0.04, 0], knB: [0.22, -0.37, -0.24], anB: [0.31, -0.71, 0.06]
  };
  /* 캐릭터 오른쪽 다리는 고관절에서 15° 들어 올림 — 하늘(누운 몸의 앞, −z) 쪽으로(주인 요청).
     허벅지·정강이·발목이 고관절을 중심으로 함께 돕니다 */
  (function(){
    var a = 15 * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), h = J.hipA;
    ['knA', 'anA'].forEach(function(k){
      var v = sub(J[k], h);
      J[k] = add(h, [v[0], v[1] * c - v[2] * sn, v[1] * sn + v[2] * c]);
    });
  })();
  var HEAD_R = 0.2;
  /* 바이저는 얼굴 앞을 봅니다 — 위로 젖히면 목이 꺾여 보였습니다(주인 지적) */
  var FACE = norm([0.28, 0.12, -1]);
  var PIVOT = [0, 0.1, -0.08];

  /* ---------- 몸 = 하나의 부드러운 덩어리 ----------
     팔다리·몸통을 따로 붙이면 관절마다 이음새가 보였습니다(주인 지적: 도형을 갖다 붙인 모양).
     그래서 몸은 거리장(SDF)으로 만듭니다: 각 부분(캡슐·타원체)의 거리를 '부드러운 최소'로 합쳐
     관절과 허리가 한 몸처럼 이어지고, 표면 점은 각 부분에서 뿌린 뒤 합친 표면 위로 끌어다 놓으며,
     빛을 받는 방향(법선)도 합친 표면의 기울기라 이음새 없이 매끄럽게 음영이 이어집니다.
     ks = 이 부분이 이웃과 섞이는 너비(m) — 몸통·어깨·엉덩이는 넓게, 손가락은 좁게(뭉치지 않게).
     헬멧·가슴 장치·배낭은 장비라 따로 단단한 모양으로 둡니다. */
  var PR = [];
  function smin(a, b, k){ if(k <= 0) return Math.min(a, b); var h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
  function capsule(A, B, r1, r2, ks, det){
    var D = sub(B, A), L2 = dot(D, D), len = Math.sqrt(L2);
    PR.push({ t: 0, A: A, B: B, D: D, L2: L2, len: len, r1: r1, r2: r2, ks: ks, det: det || {},
              bc: mul(add(A, B), 0.5), br: len / 2 + Math.max(r1, r2) });
  }
  function ellip(C, E, R, ks, kfn){
    PR.push({ t: 1, C: C, E: E, R: R, ks: ks, kfn: kfn, bc: C, br: Math.max(R[0], R[1], R[2]) });
  }
  function sdOne(P, p){
    if(P.t === 0){
      var pa = sub(p, P.A), h = clamp(dot(pa, P.D) / P.L2, 0, 1);
      var q = sub(pa, mul(P.D, h));
      return Math.hypot(q[0], q[1], q[2]) - (P.r1 + (P.r2 - P.r1) * h);
    }
    var d = sub(p, P.C), l = [dot(d, P.E[0]), dot(d, P.E[1]), dot(d, P.E[2])];
    var k0 = Math.hypot(l[0] / P.R[0], l[1] / P.R[1], l[2] / P.R[2]);
    var k1 = Math.hypot(l[0] / (P.R[0] * P.R[0]), l[1] / (P.R[1] * P.R[1]), l[2] / (P.R[2] * P.R[2]));
    return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(P.R[0], P.R[1], P.R[2]);
  }
  function sdf(list, p){
    var d = 1e9;
    for(var i = 0; i < list.length; i++) d = smin(d, sdOne(list[i], p), list[i].ks);
    return d;
  }
  function grad(list, p){
    var e = 0.0015;
    return norm([sdf(list, [p[0] + e, p[1], p[2]]) - sdf(list, [p[0] - e, p[1], p[2]]),
                 sdf(list, [p[0], p[1] + e, p[2]]) - sdf(list, [p[0], p[1] - e, p[2]]),
                 sdf(list, [p[0], p[1], p[2] + e]) - sdf(list, [p[0], p[1], p[2] - e])]);
  }

  /* ---------- 표면 점 ---------- */
  var PTS = [];
  var DENS = 12000;                            // 1㎡ 당 점 수 — 칸이 잘아도 앞면이 빈틈없이 덮이게
  var seed = 1;
  function rnd(){ seed++; return hash(seed * 1.618 + 0.5); }
  var CUR_BONE = -1;                           // 장비 조각을 붙일 뼈(−1 이면 거리로 정함 — skin())
  function put(P, n, k){ PTS.push({ x: P[0], y: P[1], z: P[2], nx: n[0], ny: n[1], nz: n[2], k: k, b1: CUR_BONE, b2: CUR_BONE, w: 1 }); }
  function frame(ax){
    var up = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    var e1 = norm(cross(ax, up)), e2 = cross(ax, e1);
    return [e1, e2];
  }
  /* 부분 하나에서 표면 후보를 뿌리고 그 자리의 밝기(주름·띠)를 정합니다 */
  function seedPart(P, emit){
    var i, n, u, ph, k, q;
    if(P.t === 0){
      var ax = mul(P.D, 1 / P.len), fr = frame(ax), det = P.det;
      var folds = [];
      for(var f = 0; f < (det.folds || 0); f++) folds.push({ u: 0.2 + 0.6 * rnd(), tilt: (rnd() - 0.5) * 0.3, ph: rnd() * 6.28, w: 0.07 + 0.04 * rnd() });
      n = Math.max(30, Math.round(Math.PI * (P.r1 + P.r2) * (P.len + (P.r1 + P.r2) * 0.5) * DENS));
      for(i = 0; i < n; i++){
        u = rnd() * 1.2 - 0.1; ph = rnd() * Math.PI * 2;                  // 끝을 조금 넘겨 둥근 끝까지
        var uu = clamp(u, 0, 1), r = P.r1 + (P.r2 - P.r1) * uu;
        var nr = add(mul(fr[0], Math.cos(ph)), mul(fr[1], Math.sin(ph)));
        k = det.k || 1;
        for(q = 0; q < folds.length; q++){
          var F = folds[q], dd = (uu - F.u - F.tilt * Math.cos(ph - F.ph) * r / P.len * 3) / F.w;
          k -= 0.24 * Math.exp(-dd * dd);
        }
        var bands = det.bands || [];
        for(q = 0; q < bands.length; q++) if(Math.abs(uu - bands[q].u) < bands[q].w) k = Math.min(k, bands[q].k);
        emit(add(add(P.A, mul(P.D, u)), mul(nr, r)), k);
      }
    }else{
      var R = P.R;
      n = Math.max(20, Math.round(4 * Math.PI * (R[0] * R[1] + R[1] * R[2] + R[0] * R[2]) / 3 * DENS));
      for(i = 0; i < n; i++){
        var z = 2 * rnd() - 1; ph = rnd() * Math.PI * 2;
        var s = Math.sqrt(1 - z * z), lu = [s * Math.cos(ph), s * Math.sin(ph), z];
        var p = P.C;
        for(q = 0; q < 3; q++) p = add(p, mul(P.E[q], lu[q] * R[q]));
        k = P.kfn ? P.kfn(lu) : 1;
        if(k === null) continue;
        emit(p, k);
      }
    }
  }
  /* 부분들(list)을 합친 표면에 점을 앉힙니다 — 후보를 표면까지 몇 번 끌어당기고, 다른 부분 속에
     묻힌 점(끌어도 표면에 닿지 않는 점)은 버립니다. 계산은 가까운 부분만으로(빠르게). */
  function surface(list){
    list.forEach(function(P){
      var near = list.filter(function(o){
        var d = sub(o.bc, P.bc);
        return Math.hypot(d[0], d[1], d[2]) < o.br + P.br + 0.12;
      });
      seedPart(P, function(p, k){
        /* 후보는 이미 자기 부분의 표면 위라 몇 번이면 닿습니다. 기울기는 한 번 구한 것을 다시 씁니다 */
        var d = sdf(near, p), g = null;
        for(var it = 0; it < 3 && Math.abs(d) > 0.0008; it++){
          g = grad(near, p);
          p = sub(p, mul(g, d));
          d = sdf(near, p);
        }
        if(Math.abs(d) > 0.003) return;              // 다른 부분 속에 묻힌 점
        put(p, g && it < 2 ? g : grad(near, p), k * (0.93 + 0.07 * rnd()));
      });
    });
  }
  /* 장비 — 단단한 상자(모서리 이음매만 어둡게) */
  function box(C, E, R, kBase){
    for(var f = 0; f < 6; f++){
      var a = f >> 1, sg = f & 1 ? 1 : -1, b = (a + 1) % 3, c = (a + 2) % 3;
      var n = Math.max(12, Math.round(4 * R[b] * R[c] * DENS));
      for(var i = 0; i < n; i++){
        var ub = 2 * rnd() - 1, uc = 2 * rnd() - 1;
        var P = add(add(add(C, mul(E[a], sg * R[a])), mul(E[b], ub * R[b])), mul(E[c], uc * R[c]));
        var k = kBase * (Math.max(Math.abs(ub), Math.abs(uc)) > 0.88 ? 0.55 : 1);
        put(P, mul(E[a], sg), k * (0.92 + 0.08 * rnd()));
      }
    }
  }
  /* 단단한 타원체(헬멧 등) — 법선은 타원체 그대로 */
  function hardBlob(C, E, R, kfn){
    var n = Math.max(20, Math.round(4 * Math.PI * (R[0] * R[1] + R[1] * R[2] + R[0] * R[2]) / 3 * DENS));
    for(var i = 0; i < n; i++){
      var z = 2 * rnd() - 1, ph = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z);
      var u = [s * Math.cos(ph), s * Math.sin(ph), z];
      var P = C, N = [0, 0, 0];
      for(var a = 0; a < 3; a++){ P = add(P, mul(E[a], u[a] * R[a])); N = add(N, mul(E[a], u[a] / R[a])); }
      var res = kfn ? kfn(u) : 1;
      if(res === null) continue;
      put(P, norm(N), res);
    }
  }
  /* 장갑 — 손목, 손바닥, 네 손가락, 따로 떨어진 엄지(엄지와 나머지가 갈라져 보이게 — 주인 요청).
     d = 손이 뻗는 방향, pn = 손바닥이 보는 쪽, side = 엄지 쪽, curl = 0 폄 … 1 오므림 */
  function hand(Wr, d, pn, side, curl){
    d = norm(d); pn = norm(sub(pn, mul(d, dot(pn, d))));
    var s = norm(cross(d, pn));
    capsule(sub(Wr, mul(d, 0.06)), add(Wr, mul(d, 0.02)), 0.068, 0.066, 0.03, { k: 0.8 });
    var pc = add(Wr, mul(d, 0.07));
    ellip(pc, [d, pn, s], [0.058, 0.027, 0.05], 0.025, function(){ return 0.88; });
    for(var f = 0; f < 4; f++){
      var off = (f - 1.5) * 0.024 * -side;
      var base = add(add(pc, mul(d, 0.045)), mul(s, off));
      var cl = curl * (0.8 + 0.25 * f / 3);
      var dir = norm(add(mul(d, Math.cos(cl * 1.4)), mul(pn, Math.sin(cl * 1.4))));
      var len = [0.07, 0.08, 0.076, 0.062][f];
      var spread = mul(s, off * 0.6 * (1 - curl));
      capsule(base, add(add(base, mul(dir, len)), spread), 0.016, 0.014, 0.006, { k: 0.86 });
    }
    var tb = add(pc, mul(s, 0.046 * side));
    var td = norm(add(add(mul(d, 0.65), mul(s, 0.55 * side)), mul(pn, 0.35 + 0.4 * curl)));
    capsule(tb, add(tb, mul(td, 0.065)), 0.02, 0.016, 0.01, { k: 0.86 });
  }

  /* ---------- 뼈대 — 떨어지는 동안 몸이 조금씩 움직이도록 ----------
     몸을 만드는 데 0.35초가 걸려 매 프레임 다시 만들 수는 없으므로, 만든 점을 뼈에 붙여 둡니다.
     점마다 가장 가까운 뼈 둘과 그 비율(w)을 정해 두고(관절 근처는 두 뼈가 섞여 이음새가 늘어나듯
     구부러짐), 매 프레임 뼈를 조금씩 돌려 점을 옮깁니다. 뼈는 부모 → 자식 순서.
     a → b = 뼈의 선분(가까움을 재는 데), r = 그 둘레 굵기, pv = 도는 중심(관절), mv = 움직임. */
  var BONES = [];
  function bone(a, b, r, parent, mv){ BONES.push({ a: a, b: b, r: r, parent: parent, pv: a, mv: mv || [] }); return BONES.length - 1; }
  (function(){
    var pel = bone([0, -0.06, 0], [0, 0.2, 0], 0.2, -1);
    var che = bone([0, 0.2, 0], J.neck, 0.2, pel, [[X, 0.045, 0], [Z, 0.03, 1.3]]);
    bone(J.neck, J.head, 0.19, che, [[X, 0.07, 0.8], [Y, 0.06, 2.1]]);
    /* 팔·다리 — 몸에 가까운 쪽부터 위상이 조금씩 늦어 물결처럼 끌려가는 느낌(낙하 중 공기에 흔들림) */
    var arm = function(sh, el, wr, m){
      var u = bone(sh, el, 0.09, che, m[0]);
      var f = bone(el, wr, 0.072, u, m[1]);
      bone(wr, add(wr, mul(norm(sub(wr, el)), 0.15)), 0.05, f, m[2]);
    };
    arm(J.shA, J.elA, J.wrA, [[[Z, 0.1, 2.0], [X, 0.07, 0.4]], [[X, 0.1, 2.6], [Z, 0.05, 3.3]], [[X, 0.16, 3.1]]]);
    var bendB = norm(cross(sub(J.wrB, J.elB), sub(J.elB, J.shB)));
    arm(J.shB, J.elB, J.wrB, [[[X, 0.09, 0.3], [Z, 0.08, 1.7]], [[bendB, 0.13, 1.0]], [[X, 0.16, 1.6]]]);
    var leg = function(hip, kn, an, m){
      var th = bone(hip, kn, 0.11, pel, m[0]);
      var sh = bone(kn, an, 0.09, th, m[1]);
      bone(an, add(an, mul(norm(add(mul(FWD, 0.85), mul(norm(sub(an, kn)), 0.5))), 0.2)), 0.09, sh, m[2]);
    };
    leg(J.hipA, J.knA, J.anA, [[[X, 0.09, 3.0], [Z, 0.05, 4.0]], [[X, 0.12, 3.6]], [[X, 0.13, 4.2]]]);
    leg(J.hipB, J.knB, J.anB, [[[X, 0.08, 1.2], [Z, 0.05, 0.2]], [[X, 0.11, 1.8]], [[X, 0.13, 2.4]]]);
  })();
  function segDist(p, a, b){
    var ab = sub(b, a), h = clamp(dot(sub(p, a), ab) / dot(ab, ab), 0, 1), q = sub(p, add(a, mul(ab, h)));
    return Math.hypot(q[0], q[1], q[2]);
  }
  /* 점마다 뼈 둘과 비율 — 뼈의 겉(선분에서 r 떨어진 곳)에 가까울수록 그 뼈를 따릅니다 */
  function skin(){
    for(var i = 0; i < PTS.length; i++){
      var P = PTS[i];
      if(P.b1 >= 0) continue;
      var p = [P.x, P.y, P.z], i1 = 0, i2 = 0, d1 = 1e9, d2 = 1e9;
      for(var b = 0; b < BONES.length; b++){
        var d = Math.max(0, segDist(p, BONES[b].a, BONES[b].b) - BONES[b].r);
        if(d < d1){ d2 = d1; i2 = i1; d1 = d; i1 = b; } else if(d < d2){ d2 = d; i2 = b; }
      }
      var e1 = Math.exp(-d1 / 0.03), e2 = Math.exp(-d2 / 0.03);
      P.b1 = i1; P.b2 = i2; P.w = e1 / (e1 + e2);
    }
  }
  function rotAxis(ax, ang){
    var c = Math.cos(ang), s = Math.sin(ang), t = 1 - c, x = ax[0], y = ax[1], z = ax[2];
    return [[t * x * x + c, t * x * y - s * z, t * x * z + s * y],
            [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
            [t * x * z - s * y, t * y * z + s * x, t * z * z + c]];
  }
  /* 한 프레임의 뼈 자세 — 12초에 한 바퀴 도는 미세한 흔들림(모두 같은 주기라 끊김 없이 이어짐) */
  var LOOP_S = 12;                              // 한 바퀴 12초(주인 요청 — 6초는 빨랐음)
  function poseBones(t){
    var w = Math.PI * 2 / LOOP_S, out = [];
    for(var i = 0; i < BONES.length; i++){
      var B = BONES[i], R = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      for(var m = 0; m < B.mv.length; m++) R = mmul(R, rotAxis(B.mv[m][0], B.mv[m][1] * Math.sin(w * t + B.mv[m][2])));
      var lt = sub(B.pv, amul(R, B.pv));
      if(B.parent < 0){ out.push({ M: R, t: lt }); continue; }
      var Pp = out[B.parent];
      out.push({ M: mmul(Pp.M, R), t: add(amul(Pp.M, lt), Pp.t) });
    }
    return out;
  }
  function mmul(a, b){
    var r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for(var i = 0; i < 3; i++) for(var j = 0; j < 3; j++) r[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
    return r;
  }
  function amul(M, v){ return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]]; }

  (function build(){
    var torsoC = mul(add(J.chest, J.pelvis), 0.5), up = norm(sub(J.chest, J.pelvis));
    /* 몸통(가슴~배) + 골반 — 허리에서 이음새 없이 이어지도록 넓게 섞음 */
    ellip(torsoC, [up, FWD, X], [0.33, 0.15, 0.22], 0.1, function(u){
      var k = 1;
      if(Math.abs(u[0] + 0.62) < 0.07) k = 0.45;                                   // 허리 띠
      if(u[1] > 0.25 && u[0] > -0.3 && Math.abs(Math.abs(u[2]) - 0.42) < 0.07) k = 0.5;   // 가슴 하네스 끈
      if(u[1] > 0.3 && u[0] < 0.1) k -= 0.2 * Math.exp(-Math.pow((u[2] + u[0] * 0.4 - 0.1) / 0.08, 2));
      return k;
    });
    ellip([0, -0.03, 0], [Y, FWD, X], [0.13, 0.14, 0.2], 0.1, function(){ return 0.95; });   // 골반
    capsule(add(J.chest, [0, 0.1, 0]), J.neck, 0.12, 0.09, 0.08, { k: 0.9 });               // 목·어깨 비탈
    /* 팔 — 어깨에서 몸통 안쪽부터 시작해 넓게 섞어 어깨가 둥글게 이어지게 */
    capsule([-0.12, 0.52, 0], J.shA, 0.1, 0.095, 0.1, { k: 0.95 });
    capsule([0.12, 0.52, 0], J.shB, 0.1, 0.095, 0.1, { k: 0.95 });
    capsule(J.shA, J.elA, 0.092, 0.074, 0.06, { folds: 2, bands: [{ u: 0.3, w: 0.05, k: 0.38 }, { u: 0.47, w: 0.05, k: 0.38 }, { u: 0.64, w: 0.05, k: 0.38 }] });
    capsule(J.elA, J.wrA, 0.074, 0.064, 0.05, { folds: 2 });
    capsule(J.shB, J.elB, 0.092, 0.074, 0.06, { folds: 2 });
    capsule(J.elB, J.wrB, 0.074, 0.064, 0.05, { folds: 2 });
    hand(J.wrA, sub(J.wrA, J.elA), [0, -0.3, -1], 1, 0.4);
    hand(J.wrB, sub(J.wrB, J.elB), [0.6, -0.2, -0.3], 1, 0.12);
    /* 다리 — 엉덩이는 골반 안쪽에서 시작, 무릎은 넓게 섞어 접힌 자리가 자연스럽게 */
    [[J.hipA, J.knA, J.anA], [J.hipB, J.knB, J.anB]].forEach(function(L){
      capsule(L[0], L[1], 0.12, 0.094, 0.08, { folds: 3, bands: [{ u: 0.82, w: 0.06, k: 0.32 }] });
      capsule(L[1], L[2], 0.094, 0.084, 0.06, { folds: 2, bands: [{ u: 0.15, w: 0.06, k: 0.32 }] });
      var leg = norm(sub(L[2], L[1]));
      capsule(sub(L[2], mul(leg, 0.18)), add(L[2], mul(leg, 0.03)), 0.098, 0.1, 0.04, { k: 0.92, bands: [{ u: 0.04, w: 0.06, k: 0.45 }] });   // 장화 목
      var foot = norm(add(mul(FWD, 0.85), mul(leg, 0.5)));
      var side = norm(cross(foot, leg));
      ellip(add(add(L[2], mul(leg, 0.07)), mul(foot, 0.06)), [foot, leg, side], [0.15, 0.08, 0.085], 0.04,
            function(u){ return u[1] > 0.5 ? 0.32 : 0.9; });                     // 발 — 밑창은 진하게
    });
    surface(PR);

    /* ---- 장비(단단한 모양) — 가슴 장치·배낭·목 고리는 가슴 뼈, 헬멧은 머리 뼈를 따라 움직임 ---- */
    CUR_BONE = 1;
    box(add(J.chest, [0, -0.04, -0.16]), [X, Y, Z], [0.13, 0.08, 0.035], 0.62);        // 가슴 장치
    box(add(J.chest, [0.06, -0.04, -0.2]), [X, Y, Z], [0.025, 0.02, 0.008], 0.3);
    box(add(J.chest, [-0.05, -0.04, -0.2]), [X, Y, Z], [0.03, 0.012, 0.008], 0.3);
    box(add(torsoC, [0, 0.08, 0.25]), [X, Y, Z], [0.21, 0.3, 0.09], 0.85);             // 배낭
    hardBlob(J.neck, [Y, FWD, X], [0.05, 0.15, 0.16], function(){ return 0.42; });     // 목둘레 고리
    CUR_BONE = 2;
    hardBlob(J.head, [X, Y, Z], [HEAD_R, HEAD_R, HEAD_R], function(u){
      var dd = u[0] * FACE[0] + u[1] * FACE[1] + u[2] * FACE[2];
      if(dd > 0.64) return -1;                                      // 바이저(어두운 유리 — render 가 처리)
      if(dd > 0.54) return 0.33;                                    // 바이저 테두리
      if(u[1] > 0.55 && Math.abs(u[0]) < 0.12) return 0.6;          // 정수리 줄
      return 1;
    });
    var ear = norm([-1, 0.05, 0.2]);
    hardBlob(add(J.head, mul(ear, HEAD_R * 0.97)), [ear, Y, cross(ear, Y)], [0.022, 0.055, 0.055], function(u){ return u[0] > 0.3 ? 0.4 : 0.8; });
    CUR_BONE = -1;
    skin();
  })();

  /* ---------- 눕히기 ----------
     선 자세로 만든 몸을 처음 누운 판의 좌표로 옮깁니다 — 그 판의 **카메라 각도를 그대로** 쓰기 위해서
     (주인 지정: 머리는 오른쪽, 등은 아래, 옆에서 조금 위로 본 각도). 그 판의 좌표는
     x = 머리 쪽, y = 몸의 앞(누워 있으니 위·하늘), z = 몸의 오른쪽.
     열(column) = 선 자세의 x(캐릭터 왼쪽) → (0,0,−1), y(위) → (1,0,0), z(뒤) → (0,−1,0). */
  var BASE = [[0, 1, 0], [0, 0, -1], [-1, 0, 0]];

  /* ---------- 배경 별 — 깊이가 있고(끌면 함께 기욺), 계속 위로 흘러갑니다(떨어지는 느낌) ---------- */
  var STARS = (function(){
    var a = [];
    for(var i = 0; i < 220; i++){
      var z = (hash(i * 29 + 113) - 0.5) * 1.6, near = (0.8 - z) / 1.6;   // 0 멀리 … 1 가까이
      a.push({ x: hash(i * 5 + 191) - 0.5, y: (hash(i * 9 + 137) - 0.5) * 2.6, z: z,
               v: 0.02 + 0.07 * near * near,                         // 위로 흐르는 속도(폭/초) — 가까울수록 빠름
               s: hash(i * 3 + 107) < 0.12 ? 1.8 : 1.1, a: 0.18 + 0.4 * hash(i * 19 + 103), tw: hash(i * 23 + 101) * 6.28 });
    }
    return a;
  })();
  var FALL_SPAN = 2.6;                          // 별이 도는 세로 범위(폭 단위) — 오른쪽 기둥 높이까지 덮음

  /* ---------- 배치 ---------- */
  function baseView(W, H){
    /* 조금 작게, 조금 아래로(주인 요청) — 누운 몸은 가로로 길어서 폭도 함께 봅니다 */
    if(H > W * 1.4) return { U: Math.min(W * 0.3, H * 0.13), cx: 0.5, cy: 0.56 };
    if(H > W * 0.6) return { U: Math.min(W * 0.26, H * 0.26), cx: 0.5, cy: 0.58 };
    return { U: Math.min(H * 0.34, W * 0.13), cx: 0.5, cy: 0.58 };
  }
  var LIVE = null;
  function liveView(W, H, dt){
    var T = baseView(W, H);
    if(!LIVE){ LIVE = { U: T.U, cx: T.cx, cy: T.cy }; return LIVE; }
    var e = dt > 0 ? 1 - Math.exp(-dt * 3) : 0;
    LIVE.U += (T.U - LIVE.U) * e; LIVE.cx += (T.cx - LIVE.cx) * e; LIVE.cy += (T.cy - LIVE.cy) * e;
    return LIVE;
  }

  /* ---------- 손 ---------- */
  var IN = { drag: false, sx: 0, sy: 0, dy: 0, dp: 0, by: 0, bp: 0, hover: false, glint: -1, gNext: 0 };
  var DRAG_MAX = 0.9, PER_PX = 0.007;
  var GLINT_S = 0.9, GLINT_EVERY = 2.8;
  function onPointer(type, x, y, e){
    if(type === 'down'){
      IN.cv = e && e.currentTarget;
      if(IN.cv) IN.cv.style.cursor = 'grabbing';
      IN.drag = true; IN.sx = x; IN.sy = y; IN.by = IN.dy; IN.bp = IN.dp;
    }else if(type === 'move' && IN.drag){
      IN.dy = clamp(IN.by + (x - IN.sx) * PER_PX, -DRAG_MAX, DRAG_MAX);
      IN.dp = clamp(IN.bp + (y - IN.sy) * PER_PX, -DRAG_MAX, DRAG_MAX);
    }else if(type === 'up' && IN.drag){
      IN.drag = false;
      if(IN.cv) IN.cv.style.cursor = 'grab';
    }else if(type === 'hover'){
      if(!IN.hover){ IN.hover = true; if(IN.glint < 0) IN.glint = 0; }
    }else if(type === 'leave'){ IN.hover = false; }
  }
  function stepHand(dt){
    if(!dt) return;
    if(!IN.drag){ var k = Math.exp(-dt * 0.9); IN.dy *= k; IN.dp *= k; }   // 줄에 끌리듯 천천히 제자리
    if(IN.glint >= 0){ IN.glint += dt; if(IN.glint > GLINT_S){ IN.glint = -1; IN.gNext = GLINT_EVERY - GLINT_S; } }
    else if(IN.hover){ IN.gNext -= dt; if(IN.gNext <= 0) IN.glint = 0; }
  }

  /* ---------- 회전 ----------
     yaw(세로축) → pitch(가로축) → roll(화면 위 기울기, + 면 시계 반대 — 머리가 왼쪽으로). 카메라는 -z 에서 +z 를 봅니다. */
  function rotM(yaw, pitch, roll){
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    return mm([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]], mm([[1, 0, 0], [0, cp, -sp], [0, sp, cp]], [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]));
  }
  function mm(a, b){
    var r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for(var i = 0; i < 3; i++) for(var j = 0; j < 3; j++) r[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
    return r;
  }
  function ap(M, v){ return [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]]; }

  var LIGHT = norm([-0.45, 0.8, -0.5]);         // 왼쪽 위 앞에서 오는 빛(화면 기준, y 위)
  var FOC = 9;

  /* ---------- 생명줄 ----------
     허리 둘레를 한 바퀴 남짓 감는 나선(모델 좌표 — 우주인과 함께 움직임), 그 끝에서 3차 곡선으로
     위쪽 화면 밖의 고정점(우주선)까지. 감긴 줄은 몸통 겉보다 조금 바깥이라 앞쪽은 몸 위에 보이고
     뒤쪽은 몸과 배낭에 가려집니다. */
  var WRAP_C = [0, 0.06, 0], WRAP_RX = 0.24, WRAP_RZ = 0.18, WRAP_RISE = 0.09;
  var WRAP_T0 = Math.PI * 0.5, WRAP_T1 = Math.PI * 4 - 0.35;      // 등에서 시작해 한 바퀴 반 남짓, 화면 오른쪽 옆구리에서 빠져나감
  function wrapAt(th){
    var f = (th - WRAP_T0) / (WRAP_T1 - WRAP_T0);
    return [WRAP_C[0] + WRAP_RX * Math.cos(th), WRAP_C[1] + WRAP_RISE * f, WRAP_C[2] + WRAP_RZ * Math.sin(th)];
  }
  var TETHER_END = [2.2, 5.2, 1.4];             // 화면 밖 위쪽, 조금 오른쪽 깊은 곳(카메라 좌표, 미터)

  function plot(c, P, b, ang, cx0, cy0, U){
    var buf = c.buf, cs = c.cs;
    var pr = FOC / (FOC + P[2]);
    if(pr <= 0) return;
    var sx = cx0 + P[0] * pr * U, sy = cy0 - P[1] * pr * U;
    var gc = ((sx - c.gx) / cs) | 0, gr = ((sy - c.gy) / cs) | 0;
    if(gc < 0 || gr < 0 || gc >= buf.cols || gr >= buf.rows) return;
    var k = gr * buf.cols + gc;
    if(P[2] >= buf.z[k]) return;
    buf.z[k] = P[2]; buf.b[k] = b; buf.m[k] = 2; buf.a[k] = ang;
  }

  function render(c){
    var W = c.W, H = c.H, cs = c.cs, buf = c.buf, cols = buf.cols, rows = buf.rows;
    var V, t = c.t, snap = c.snapshot;
    if(snap){ V = baseView(W, H); }
    else{ stepHand(c.dt); V = liveView(W, H, c.dt); }
    /* 둥실 — 아주 느리게 돌고 흔들림. 끌기는 그 위에 더해집니다 */
    /* 기본 각도 — 처음 누운 판(yaw .25, pitch −.38)에서 카메라를 살짝 아래 + 왼쪽으로 옮긴 각도(주인 지정, 정방형 캡처 기준) */
    var yaw = -0.5 + 0.16 * Math.sin(t * 0.11) + (snap ? 0 : IN.dy);
    var pitch = -0.08 + 0.08 * Math.sin(t * 0.083 + 1) + (snap ? 0 : IN.dp);
    var roll = 0.2 + 0.07 * Math.sin(t * 0.07 + 2);
    var bob = 0.03 * Math.sin(t * 0.37);
    var M = mm(rotM(yaw, pitch, roll), BASE);           // 눕힌 자세 위에 둥실·끌기
    var U = V.U, cx0 = W * V.cx, cy0 = H * V.cy;
    var glintPos = IN.glint >= 0 && !snap ? -1.3 + 2.6 * (IN.glint / GLINT_S) : null;
    var VIS_HL = norm([-0.4, 0.55, -0.73]);
    var BP = poseBones(t);
    for(var i = 0; i < PTS.length; i++){
      var p = PTS[i];
      /* 뼈 둘의 자세를 비율대로 섞어 점을 옮김 */
      var A1 = BP[p.b1], A2 = BP[p.b2], w1 = p.w, w2 = 1 - w1, m1 = A1.M, m2 = A2.M;
      var sxp = w1 * (m1[0][0] * p.x + m1[0][1] * p.y + m1[0][2] * p.z + A1.t[0]) + w2 * (m2[0][0] * p.x + m2[0][1] * p.y + m2[0][2] * p.z + A2.t[0]);
      var syp = w1 * (m1[1][0] * p.x + m1[1][1] * p.y + m1[1][2] * p.z + A1.t[1]) + w2 * (m2[1][0] * p.x + m2[1][1] * p.y + m2[1][2] * p.z + A2.t[1]);
      var szp = w1 * (m1[2][0] * p.x + m1[2][1] * p.y + m1[2][2] * p.z + A1.t[2]) + w2 * (m2[2][0] * p.x + m2[2][1] * p.y + m2[2][2] * p.z + A2.t[2]);
      var q = ap(M, [sxp - PIVOT[0], syp - PIVOT[1] + bob, szp - PIVOT[2]]);
      var pr = FOC / (FOC + q[2]);
      var sx = cx0 + q[0] * pr * U, sy = cy0 - q[1] * pr * U;
      var gc = ((sx - c.gx) / cs) | 0, gr = ((sy - c.gy) / cs) | 0;
      if(gc < 0 || gr < 0 || gc >= cols || gr >= rows) continue;
      var k = gr * cols + gc;
      if(q[2] >= buf.z[k]) continue;
      var nsk = [w1 * (m1[0][0] * p.nx + m1[0][1] * p.ny + m1[0][2] * p.nz) + w2 * (m2[0][0] * p.nx + m2[0][1] * p.ny + m2[0][2] * p.nz),
                 w1 * (m1[1][0] * p.nx + m1[1][1] * p.ny + m1[1][2] * p.nz) + w2 * (m2[1][0] * p.nx + m2[1][1] * p.ny + m2[1][2] * p.nz),
                 w1 * (m1[2][0] * p.nx + m1[2][1] * p.ny + m1[2][2] * p.nz) + w2 * (m2[2][0] * p.nx + m2[2][1] * p.ny + m2[2][2] * p.nz)];
      var n = ap(M, nsk);
      if(n[2] > 0.25) continue;                               // 뒤를 보는 면 — 앞면을 덮어쓰지 않게
      var b;
      if(p.k < 0){
        /* 바이저 — 어두운 유리. 늘 있는 작은 반사 하나 + 올렸을 때 스치는 빛 */
        b = dot(n, VIS_HL) > 0.94 ? 0.55 : 0;
        if(glintPos !== null){
          var gl = (n[0] * 0.8 + n[1] * 0.6) - glintPos;
          b = Math.max(b, 0.95 * Math.exp(-gl * gl / 0.012));
        }
      }else{
        var lit = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
        b = (0.24 + 0.9 * Math.max(0, lit)) * p.k;
        if(n[2] > -0.25) b *= 0.65;                           // 윤곽 살짝 어둡게 — 팔다리가 몸통 앞을 지날 때 경계
      }
      buf.z[k] = q[2]; buf.b[k] = b > 1 ? 1 : b < 0 ? 0 : b; buf.m[k] = 1;
    }
    /* 생명줄 — 허리에 감긴 부분 */
    var off = [-PIVOT[0], -PIVOT[1] + bob, -PIVOT[2]];
    var lenW = (WRAP_T1 - WRAP_T0) * (WRAP_RX + WRAP_RZ) / 2;
    var nW = Math.ceil(lenW * U / (cs * 0.3)), prev = null, P;
    for(var j = 0; j <= nW; j++){
      var th = WRAP_T0 + (WRAP_T1 - WRAP_T0) * j / nW;
      P = ap(M, add(wrapAt(th), off));
      if(prev) plot(c, P, 0.3, Math.atan2(P[1] - prev[1], P[0] - prev[0]), cx0, cy0, U);
      prev = P;
    }
    /* 감긴 끝에서 위쪽 화면 밖까지 — 매끈한 3차 곡선, 천천히 출렁 */
    var thE = WRAP_T1, P0 = ap(M, add(wrapAt(thE), off));
    var T0 = norm(ap(M, [-WRAP_RX * Math.sin(thE), WRAP_RISE / (WRAP_T1 - WRAP_T0), WRAP_RZ * Math.cos(thE)]));
    var sway = snap ? 0 : 0.35 * Math.sin(t * 0.45);
    var C1 = add(add(P0, mul(T0, 0.35)), [0.85, -0.35, -0.15]);   // 옆으로 크게 휘어 나간 뒤
    var C2 = add(TETHER_END, [-0.5 + sway, -3.4, -0.6]);          // 위로 올라감
    var E = TETHER_END;
    var nT = Math.ceil(7 * U / (cs * 0.3));
    prev = P0;
    for(j = 1; j <= nT; j++){
      var u = j / nT, m = 1 - u;
      var a0 = m * m * m, a1 = 3 * m * m * u, a2 = 3 * m * u * u, a3 = u * u * u;
      P = [a0 * P0[0] + a1 * C1[0] + a2 * C2[0] + a3 * E[0], a0 * P0[1] + a1 * C1[1] + a2 * C2[1] + a3 * E[1], a0 * P0[2] + a1 * C1[2] + a2 * C2[2] + a3 * E[2]];
      plot(c, P, 0.62, Math.atan2(P[1] - prev[1], P[0] - prev[0]), cx0, cy0, U);
      prev = P;
    }
    /* 끝점에서 곡선의 마지막 방향 그대로 한참 더 — 배너가 세로로 길어지거나(오른쪽 기둥) 옮겨 가는
       중에도 줄의 끝이 화면 안에 들어오지 않게(주인 지적: 끄트머리가 보였음). 화면 밖에 찍히는 점은
       plot 이 버리므로 비용은 화면 안의 몇 칸뿐입니다. */
    var TD = norm(sub(E, C2)), EXT = 30;
    var nE = Math.ceil(EXT * U / (cs * 0.3));
    for(j = 1; j <= nE; j++){
      P = add(E, mul(TD, EXT * j / nE));
      if(P[1] * U * FOC / (FOC + P[2]) > cy0 + cs * 4) break;     // 화면 위쪽 끝을 넘어가면 그만
      plot(c, P, 0.62, Math.atan2(TD[1], TD[0]), cx0, cy0, U);
    }
  }

  var STAR_TILT = 0.35, STAR_F = 2.2;
  function underlay(g, c){
    var W = c.W, H = c.H, t = c.t;
    var sp = c.snapshot ? 0 : IN.dp * STAR_TILT, sr = c.snapshot ? 0 : -IN.dy * STAR_TILT;
    var cp = Math.cos(sp), spn = Math.sin(sp), cr = Math.cos(sr), srn = Math.sin(sr);
    for(var i = 0; i < STARS.length; i++){
      var s = STARS[i];
      /* 위로 흐름 — FALL_SPAN 안에서 돌아 다시 아래에서 나옵니다 */
      var yy = s.y - t * s.v;
      yy = ((yy + FALL_SPAN / 2) % FALL_SPAN + FALL_SPAN) % FALL_SPAN - FALL_SPAN / 2;
      var k = (STAR_F + s.z) / STAR_F, X0 = s.x * k, Y0 = -yy * k, Z0 = s.z;
      var Y1 = Y0 * cp + Z0 * spn, Z1 = -Y0 * spn + Z0 * cp;
      var X2 = X0 * cr + Z1 * srn, Z2 = -X0 * srn + Z1 * cr;
      var q = STAR_F / (STAR_F + Z2);
      if(q <= 0) continue;
      var sx = W / 2 + X2 * q * W, sy = H / 2 - Y1 * q * W;
      if(sy < -12 || sy > H + 12 || sx < -2 || sx > W + 2) continue;
      var a = s.a * (c.snapshot ? 1 : 0.65 + 0.35 * Math.sin(t * 1.3 + s.tw));
      g.fillStyle = 'rgba(255,255,255,' + a.toFixed(3) + ')';
      /* 빠른(가까운) 별은 짧은 꼬리 — 아래쪽으로 남는 자국 */
      var tail = s.v > 0.045 ? s.v * W * 0.14 : 0;
      g.fillRect(Math.round(sx), Math.round(sy), s.s, s.s + tail);
    }
  }

  HomeScene.register('astronaut', {
    bg: '#151515',
    pal: ['#6f6f6f', '#a8a8a8', '#dcdcdc', '#ffffff'],
    palAscii: ['#8f8f8f', '#c2c2c2', '#e6e6e6', '#ffffff'],
    cells: 150,                  // 칸을 잘게 — 손가락·띠까지 읽히도록(주인 요청: 입자 작게 해도 됨)
    cellsAscii: 115,             // 아스키는 글자가 너무 작아지면 뭉개져서 조금 덜 잘게
    minCell: 2,
    snapshotT: 4,
    pointerFx: false,
    cursor: 'grab',
    render: render,
    underlay: underlay,
    onPointer: onPointer,
    _in: IN, _n: PTS.length
  });
})();
