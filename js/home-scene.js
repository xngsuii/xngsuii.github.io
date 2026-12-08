/* ================= HOME 배너 장면 — 공통 엔진 =================
   라이브러리 없이 캔버스 하나로 그립니다. 배너를 작은 칸(가로 60칸)으로 나누고,
   장면이 칸마다 밝기(b)·재질(m: 1 덩어리, 2 결/지느러미)·결 방향(a)을 채우면
   엔진이 그 칸을 글자(아스키) 또는 망점(하프톤)으로 찍습니다.

   장면은 js/scenes/<id>.js 에 따로 있고, **고른 장면 파일만** 불러옵니다(loadScene).
   장면 파일은 HomeScene.register(id, def) 로 자신을 알리며 def 는:
     bg, pal[4](어두움→밝음), ramp?(아스키 밝기 순서), snapshotT(미리보기 시각),
     render(c)        — c = {buf, W, H, cs, t, dt, mode, snapshot} 의 buf 를 채움
     overlay?(g, c)   — 칸 위에 얹을 것(공기방울 등)
   엔진이 맡는 것: 캔버스 크기, 그리기 반복과 멈춤, 배경 무늬, 커서 둘레 비키기·물결,
   등장 때 배너 밖에서 모여들기 — 모든 장면이 같은 손맛을 갖도록. */
(function(){
  'use strict';
  var SCRIPT = document.currentScript;
  var VER = SCRIPT ? (/[?&]v=([^&]+)/.exec(SCRIPT.src) || [])[1] || '' : '';
  var BASE = SCRIPT ? SCRIPT.src.replace(/home-scene\.js.*$/, '') : 'js/';
  var RAMP = ' .:-=+*o%#@';                             // 아스키: 밝기 순서(기본)
  var FONT = "'Pretendard Variable', Pretendard, sans-serif";

  /* ---------- 장면 불러오기 ---------- */
  var SCENES = {}, waiting = {};
  function register(id, def){
    SCENES[id] = def;
    (waiting[id] || []).forEach(function(cb){ cb(def); });
    delete waiting[id];
  }
  function loadScene(id, cb){
    if(SCENES[id]) return cb(SCENES[id]);
    if(waiting[id]){ waiting[id].push(cb); return; }
    waiting[id] = [cb];
    var s = document.createElement('script');
    s.src = BASE + 'scenes/' + id + '.js' + (VER ? '?v=' + VER : '');
    s.onerror = function(){ delete waiting[id]; };
    document.head.appendChild(s);
  }

  /* ---------- 그리기 ----------
     캔버스 크기는 바뀔 때만 다시 잡습니다(매 프레임 잡으면 화면을 통째로 새로 만듭니다).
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

  /* ---------- 커서 둘레 비키기 · 물결 · 등장 ----------
     크기의 기준 L 은 min(H, W/2.6) — 가로형 배너의 높이입니다. 정방형에서도 같은 L 을 써서
     구멍·물결이 배너를 바꿔도 같은 크기로 보이게 합니다(정방형 높이로 재면 두 배 넘게 커짐).
     등장 거리는 실제 높이 H 기준이라 정방형에서는 더 멀리서 날아옵니다.

     물결: 마우스를 올리면 그 자리에서 고리 모양의 띠가 바깥으로 번지며 지나가는 칸을
     밀었다가 놓아 줍니다. 커서를 RIPPLE_STEP 만큼 움직일 때마다 새 물결, 가만히 두면
     RIPPLE_IDLE_S 마다 잔잔한 물결. 물결마다 (1 − 나이/수명)² 로 줄어들어 끊기는 데가 없습니다.
     커서 자리: 올려 둔 동안 커서 둘레(HOLE_R)의 칸이 동그랗게 비켜 있습니다. 세기는 반코사인으로
     오르내리고, 중심은 커서를 지수적으로 따라가(HOLE_FOLLOW) 툭툭 튀지 않습니다.
     등장(burst): 칸마다 배너 **바깥**에서 출발해 들어옵니다. 칸마다 출발 시각·걸리는 시간이 달라
     각자 빠르게 날아와 천천히 내려앉습니다(남은 거리 = (1 − p)³). */
  var RIPPLE_SPEED = 1.05;      // 퍼지는 속도(L/초)
  var RIPPLE_LIFE = 1.15;       // 물결 하나의 수명(초)
  var RIPPLE_W = 0.10;          // 띠 두께(L 대비)
  var RIPPLE_AMP = 0.13;        // 가장 세게 밀리는 거리(L 대비)
  var RIPPLE_STEP = 0.16;       // 커서가 이만큼(L 대비) 움직일 때마다 새 물결
  var RIPPLE_IDLE_S = 1.6;      // 가만히 올려 두면 이 간격으로 잔잔한 물결
  var RIPPLE_MAX = 10;
  var GATHER_DELAY = 0.5, GATHER_DUR = [0.7, 1.6];   // 칸마다 0~.5초 늦게 출발, .7~1.6초 걸려 도착
  var HOLE_R = 0.18;            // 커서 둘레 반경(L 대비) — .26 → .44 → .37 → .26 → .18(주인 조정)
  var HOLE_PUSH = 1.5, HOLE_IN_S = 0.45, HOLE_OUT_S = 0.8, HOLE_FOLLOW = 12;
  function easeSine(x){ x = x < 0 ? 0 : x > 1 ? 1 : x; return 0.5 - 0.5 * Math.cos(Math.PI * x); }
  function hash(i){ var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function easeInOut(x){ x = x < 0 ? 0 : x > 1 ? 1 : x; return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function addRipple(F, x, y, s){
    F.rip = F.rip || [];
    F.rip.push({ x:x, y:y, age:0, s:s });
    if(F.rip.length > RIPPLE_MAX) F.rip.shift();
    F.lx = x; F.ly = y; F.idle = 0;
  }
  /* gx, gy = 칸 격자의 시작점(0 이하 — 가운데에 맞춘 격자, paint 참고), Wr/Hr = 실제 크기 */
  function stepField(F, cols, rows, cs, ptr, dt, gx, gy, Wr, Hr){
    var n = cols * rows, k;
    if(F.n !== n){
      F.n = n; F.ox = new Float32Array(n); F.oy = new Float32Array(n);
      F.bx = new Float32Array(n); F.by = new Float32Array(n);
      F.bd = new Float32Array(n); F.bu = new Float32Array(n);
      F.hs = new Float32Array(n); F.ha = new Float32Array(n);
      for(k = 0; k < n; k++){ F.hs[k] = 0.6 + 0.8 * hash(k); F.ha[k] = (hash(k + 7919) - 0.5) * 0.9; }
      F.G = 0; F.dirty = true;
    }
    var H = Hr, Wd = Wr, L = Math.min(H, Wd / 2.6);
    F.rip = F.rip || [];
    if(F.burst){
      F.burst = false; F.G = 1; F.gt = 0; F.gEnd = 0;
      for(k = 0; k < n; k++){
        var cx = gx + (k % cols) * cs + cs / 2, cy = gy + Math.floor(k / cols) * cs + cs / 2;
        var ang0 = Math.atan2(cy - H / 2, (cx - Wd / 2) * (H / Wd)) + (hash(k + 101) - 0.5) * 1.1;
        var ux = Math.cos(ang0), uy = Math.sin(ang0);
        // 그 방향으로 테두리를 넘는 거리 + 여유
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
      else if(Math.hypot(ptr.x - F.lx, ptr.y - F.ly) >= RIPPLE_STEP * L) addRipple(F, ptr.x, ptr.y, 0.75);
      else if(dt && (F.idle = (F.idle || 0) + dt) >= RIPPLE_IDLE_S) addRipple(F, ptr.x, ptr.y, 0.5);
    }else{ F.lx = undefined; }
    var hov = ptr && ptr.on;
    if(hov && !(F.hp > 0)){ F.hx = ptr.x; F.hy = ptr.y; }
    if(dt){
      F.hp = hov ? Math.min(1, (F.hp || 0) + dt / HOLE_IN_S) : Math.max(0, (F.hp || 0) - dt / HOLE_OUT_S);
      if(hov){ var fk = 1 - Math.exp(-dt * HOLE_FOLLOW); F.hx += (ptr.x - F.hx) * fk; F.hy += (ptr.y - F.hy) * fk; }
      for(k = F.rip.length - 1; k >= 0; k--){ F.rip[k].age += dt; if(F.rip[k].age >= RIPPLE_LIFE) F.rip.splice(k, 1); }
      if(F.G > 0){ F.gt += dt; if(F.gt >= F.gEnd) F.G = 0; }
    }
    var he = easeSine(F.hp || 0);
    if(!F.rip.length && !(F.G > 0) && !(he > 0)){
      if(F.dirty){ F.ox.fill(0); F.oy.fill(0); F.dirty = false; }
      return F;
    }
    F.dirty = true;
    var hR = HOLE_R * L, hPush = HOLE_PUSH * hR;
    var ge = F.G > 0, gt = F.gt || 0, w = RIPPLE_W * L, amp = RIPPLE_AMP * L, reach = w * 2.6;
    var rs = F.rip.map(function(rp){
      var life = 1 - rp.age / RIPPLE_LIFE, rise = Math.min(1, rp.age / 0.12);
      return { x:rp.x, y:rp.y, rad:rp.age * RIPPLE_SPEED * L, a: amp * rp.s * life * life * (rise * rise * (3 - 2 * rise)) };
    });
    for(var r = 0; r < rows; r++){
      for(var c = 0; c < cols; c++){
        var i = r * cols + c, ox = 0, oy = 0, cx0 = gx + c * cs + cs / 2, cy0 = gy + r * cs + cs / 2;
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


  /* ---------- 툰 렌더링 (Three.js) ----------
     장면이 def.toon = {bg, line?, create(THREE) → {scene, camera, update(c)}, overlay?(g, c)} 를
     주면 '툰' 그리기에서 칸 대신 진짜 3D 로 그립니다. 주지 않은 장면은 아스키로 그립니다.
     Three.js 는 **툰을 고른 순간에만** 불러옵니다(index.html 의 import map → jsDelivr).
     그리는 길: 장면을 깊이 텍스처가 붙은 렌더 타깃에 두 배 크기로 그리고 → 화면 한 장짜리
     셰이더가 깊이·윤곽이 끊기는 자리에 선을 긋고 → 그 결과를 배너 캔버스(2D)에 줄여 붙입니다.
     두 배로 그려 줄이는 것이 계단 없애기(안티앨리어싱)입니다. 2D 캔버스에 붙이므로 크기 맞추기,
     멈춤, 미리보기, 배경 무늬는 아스키와 똑같은 길을 탑니다. */
  var TOON_SS = 2;             // 두 배로 그려 줄이기
  var TOON_LINE_PX = 1.3;      // 선 굵기(화면 px)
  var TOON = { T:null, loading:false, failed:false, cbs:[], gl:null, rt:null, post:null, inst:{} };
  function toonEnsure(cb){
    if(TOON.T) return cb(TOON.T);
    if(TOON.failed) return;
    TOON.cbs.push(cb);
    if(TOON.loading) return;
    TOON.loading = true;
    import('three').then(function(T){
      TOON.T = T;
      var list = TOON.cbs; TOON.cbs = [];
      list.forEach(function(f){ try{ f(T); }catch(e){ console.error(e); } });
    }).catch(function(e){ TOON.failed = true; TOON.loading = false; console.warn('[home-scene] three.js 를 불러오지 못했어요', e); });
  }
  function toonSetup(T){
    if(TOON.gl) return;
    var gl = new T.WebGLRenderer({ alpha:true, antialias:false, preserveDrawingBuffer:true });
    gl.setPixelRatio(1);
    gl.setClearColor(0x000000, 0);
    var rt = new T.WebGLRenderTarget(2, 2, { depthTexture: new T.DepthTexture(2, 2) });
    var cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    var mat = new T.ShaderMaterial({
      uniforms: { tColor:{ value:rt.texture }, tDepth:{ value:rt.depthTexture }, texel:{ value:new T.Vector2() },
                  near:{ value:0.1 }, far:{ value:50 }, thick:{ value:2 }, lineColor:{ value:new T.Color() },
                  ht:{ value:0 }, pitch:{ value:6 }, cBase:{ value:new T.Color() }, cDot:{ value:new T.Color() },
                  cHi:{ value:new T.Color() }, cEye:{ value:new T.Color() }, cLit:{ value:new T.Color() }, litAt:{ value:2 }, litMid:{ value:2 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 texel;',
        'uniform float near; uniform float far; uniform float thick; uniform vec3 lineColor;',
        'uniform float ht; uniform float pitch; uniform vec3 cBase; uniform vec3 cDot; uniform vec3 cHi; uniform vec3 cEye; uniform vec3 cLit; uniform float litAt; uniform float litMid;',
        'varying vec2 vUv;',
        'float lin(vec2 uv){ float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }',
        'void main(){',
        '  vec4 c = texture2D(tColor, vUv);',
        '  float d0 = lin(vUv);',
        '  float e = 0.0;',
        '  for(int i = 0; i < 8; i++){',
        '    float a = float(i) * 0.7853982;',
        '    vec2 o = vec2(cos(a), sin(a)) * texel * thick;',
        '    vec4 cn = texture2D(tColor, vUv + o);',
        /* 바깥 윤곽: 내가 바탕이고 이웃이 물체면 선(선이 물체 바깥쪽에 놓입니다) */
        '    if(c.a < 0.5 && cn.a > 0.5) e = 1.0;',
        /* 안쪽 선: 둘 다 물체인데 이웃이 꽤 앞에 있으면 — 뒤에 있는 쪽에 선을 긋습니다 */
        '    if(c.a > 0.5 && cn.a > 0.5){ float dn = lin(vUv + o); if(d0 - dn > 0.018 * d0) e = 1.0; }',
        '  }',
        /* 망점(def.toon.halftone): 면은 한 가지 색(cBase)으로 평평하게 칠하고, **그늘에만**
           화면에 고정된 격자의 점(cDot)을 찍습니다 — 어두울수록 점이 큼, 밝은 면은 점 없이 민색.
           만화 인쇄의 스크린톤 그림자입니다. 장면은 재질을 회색 밝기로만 칠해 두고(색은 여기서
           입힘), 아주 어두운 것(0)은 눈·입 속, 순백(1)은 반짝임으로 칩니다. */
        '  vec4 o4 = c;',
        '  if(ht > 0.5 && c.a > 0.5){',
        '    float tone = pow(max(c.r, max(c.g, c.b)), 0.4545);',
        '    if(tone < 0.05) o4 = vec4(cEye, 1.0);',
        '    else if(c.r > 0.995 && c.g > 0.995 && c.b > 0.995) o4 = vec4(cHi, 1.0);',
        /* 가장 밝은 명암 단은 따로 고른 밝은 색(halftone.lit)으로 평평하게 — 없으면 litAt 2 라 안 걸림 */
        '    else if(tone > litAt) o4 = vec4(cLit, 1.0);',
        /* 하이라이트 둘레(litMid ~ litAt): 면 색 위에 하이라이트 색 점 — 덩어리 경계를 점으로 풀기 */
        '    else if(tone > litMid){',
        '      vec2 f2 = fract(gl_FragCoord.xy / pitch) - 0.5;',
        '      float aa2 = 0.9 / pitch;',
        '      float d2 = 1.0 - smoothstep(0.24 - aa2, 0.24 + aa2, length(f2));',
        '      o4 = vec4(mix(cBase, cLit, d2), 1.0);',
        '    }',
        '    else {',
        '      vec2 f = fract(gl_FragCoord.xy / pitch) - 0.5;',
        '      float s = 1.0 - smoothstep(0.38, 0.86, tone);',
        '      float r = 0.56 * sqrt(s);',
        '      float aa = 0.9 / pitch;',
        '      float dt = r < 0.03 ? 0.0 : 1.0 - smoothstep(r - aa, r + aa, length(f));',
        '      o4 = vec4(mix(cBase, cDot, dt), 1.0);',
        '    }',
        '  }',
        '  gl_FragColor = mix(o4, vec4(lineColor, 1.0), e);',
        '  #include <colorspace_fragment>',
        '}'
      ].join('\n'),
      depthTest:false, depthWrite:false
    });
    var quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
    var ps = new T.Scene(); ps.add(quad);
    TOON.gl = gl; TOON.rt = rt; TOON.post = { scene:ps, cam:cam, mat:mat };
  }
  /* 툰으로 한 장 그려 2D 캔버스 g 에 붙입니다. 아직 Three.js 가 없으면 불러오기를 걸고
     false — 오면 retry() 로 다시 그립니다. */
  function toonPaint(g, def, id, dim, c, retry){
    if(!TOON.T){ toonEnsure(function(){ if(retry) retry(); }); return false; }
    var T = TOON.T;
    toonSetup(T);
    var inst = TOON.inst[id];
    if(!inst) inst = TOON.inst[id] = def.toon.create(T);
    inst.update(c);
    toonDraw(g, def.toon, inst.scene, inst.camera, c.W, c.H, dim.k);
    return true;
  }
  /* 3D 장면 하나를 선·망점까지 입혀 2D 캔버스에 붙입니다. look = {line, halftone?} —
     배너와 모델 확인 페이지(dev/model.html)가 같은 길로 그려 겉모습이 똑같습니다. */
  function toonDraw(g, look, scene, camera, W, H, k){
    var T = TOON.T;
    toonSetup(T);
    var c = { W:W, H:H }, dim = { k:k }, def = { toon: look }, inst = { scene:scene, camera:camera };
    var pw = Math.max(2, Math.round(c.W * dim.k * TOON_SS)), ph = Math.max(2, Math.round(c.H * dim.k * TOON_SS));
    var gl = TOON.gl, rt = TOON.rt, P = TOON.post;
    if(gl.domElement.width !== pw || gl.domElement.height !== ph){ gl.setSize(pw, ph, false); rt.setSize(pw, ph); }
    gl.setRenderTarget(rt); gl.clear(); gl.render(inst.scene, inst.camera);
    var u = P.mat.uniforms;
    u.texel.value.set(1 / pw, 1 / ph);
    u.near.value = inst.camera.near; u.far.value = inst.camera.far;
    u.thick.value = (def.toon.lineW || TOON_LINE_PX) * dim.k * TOON_SS;   // 선 굵기(화면 px) — 장면마다
    u.lineColor.value.set(def.toon.line || '#24160f');
    u.thick.value = def.toon.line === null ? 0 : u.thick.value;   // 선 끔(확인 페이지)
    var ht = def.toon.halftone;
    u.ht.value = ht ? 1 : 0;
    if(ht){
      u.pitch.value = (ht.pitch || 3) * dim.k * TOON_SS;      // 점 간격(화면 px) → 렌더 px
      u.cLit.value.set(ht.lit || ht.base); u.litAt.value = ht.lit ? (ht.litAt || 0.9) : 2; u.litMid.value = ht.lit && ht.litMid ? ht.litMid : 2;
      u.cBase.value.set(ht.base); u.cDot.value.set(ht.dot); u.cHi.value.set(ht.hi || ht.dot); u.cEye.value.set(ht.eye || def.toon.bg);
    }
    gl.setRenderTarget(null); gl.clear(); gl.render(P.scene, P.cam);
    g.save();
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(gl.domElement, 0, 0, c.W, c.H);
    g.restore();
  }

  /* opt = {def(장면), mode, bg, t, dt, field, pointer, snapshot, id, retry} */
  function paint(canvas, opt, dim){
    dim = dim || sizeCanvas(canvas);
    var def = opt.def;
    if(!dim || !def) return;
    var W = dim.W, H = dim.H, mode = opt.mode || 'ascii', ramp = def.ramp || RAMP;
    /* 툰은 장면이 3D 길(def.toon)을 줄 때만 — 아니면 아스키로 */
    var toon = mode === 'toon' && def.toon && !TOON.failed;
    if(mode === 'toon' && !toon) mode = 'ascii';
    /* 아스키는 글자가 가늘어 같은 색이라도 하프톤 점보다 어둡게 보입니다 — 장면이 palAscii 를 주면 그쪽 */
    var PAL = (mode === 'ascii' && def.palAscii) || def.pal;
    var g = canvas.getContext('2d');
    g.setTransform(dim.k, 0, 0, dim.k, 0, 0);
    g.fillStyle = (toon && def.toon.bg) || def.bg; g.fillRect(0, 0, W, H);
    /* 배경 무늬 선 — 어두운 바탕에는 흰 선, 툰의 밝은 바탕에는 검은 선 */
    var ink = toon ? '0,0,0' : '255,255,255';
    /* 칸 크기 — 폭에 비례(기본 가로 60칸). 세밀한 장면은 def.cells 로 칸을 더 잘게(우주인),
       def.minCell 은 아주 좁은 배너에서도 지킬 가장 작은 칸(px) */
    var cs = Math.max(def.minCell || 3, W / ((mode === 'ascii' && def.cellsAscii) || def.cells || 60));
    /* 칸 격자는 **가운데에 맞춥니다** — 칸 경계 하나가 늘 정가운데를 지납니다. 왼쪽 위에
       맞추면 배너가 위아래로 늘고 줄 때(오른쪽 기둥) 가로줄이 전부 물고기 밑으로 미끄러져
       물고기가 칸 하나씩 떨렸습니다. gx, gy 는 0 이하(맨 첫 칸이 조금 잘려 들어감). */
    var gx = (W / 2) % cs - cs, gy = (H / 2) % cs - cs;
    if(opt.bg === 'grid'){
      // 격자 — 칸 경계마다 아주 옅은 선
      g.fillStyle = 'rgba(' + ink + ',.045)';
      for(var lx = gx + cs; lx < W; lx += cs) g.fillRect(Math.round(lx), 0, 1 / dim.k, H);
      for(var ly = gy + cs; ly < H; ly += cs) g.fillRect(0, Math.round(ly), W, 1 / dim.k);
    }else if(opt.bg === 'scan'){
      // 스캔라인 — 3px 마다 옅은 가로줄 + 7초에 한 번 위에서 아래로 지나가는 옅은 띠
      g.fillStyle = 'rgba(' + ink + ',.035)';
      for(var sy = 0; sy < H; sy += 3) g.fillRect(0, sy, W, 1);
      var bandY = ((opt.t || 0) % 7) / 7 * (H + 40) - 20;
      var grd = g.createLinearGradient(0, bandY - 14, 0, bandY + 14);
      grd.addColorStop(0, 'rgba(' + ink + ',0)'); grd.addColorStop(.5, 'rgba(' + ink + ',.022)'); grd.addColorStop(1, 'rgba(' + ink + ',0)');
      g.fillStyle = grd; g.fillRect(0, bandY - 14, W, 28);
    }

    if(toon){
      var tc = { W:W, H:H, t:opt.t || 0, dt:opt.dt || 0, snapshot:!!opt.snapshot };
      if(toonPaint(g, def, opt.id || state.scene, dim, tc, opt.retry) && def.toon.overlay) def.toon.overlay(g, tc);
      return;
    }
    var cols = Math.ceil((W - gx) / cs), rows = Math.ceil((H - gy) / cs), n = cols * rows;
    var F = opt.field ? stepField(opt.field, cols, rows, cs, opt.pointer, opt.dt || 0, gx, gy, W, H) : null;
    var buf = { cols:cols, rows:rows, z:new Float32Array(n).fill(1e9), b:new Float32Array(n),
                m:new Uint8Array(n), a:new Float32Array(n) };
    /* 장면은 화면 좌표 (sx, sy) 를 칸 ((sx - gx) / cs, (sy - gy) / cs) 로 바꿔 씁니다 */
    var c = { buf:buf, W:W, H:H, cs:cs, gx:gx, gy:gy, t:opt.t || 0, dt:opt.dt || 0, mode:mode, snapshot:!!opt.snapshot };
    def.render(c);
    /* 칸보다 아래에 깔 그림(블랙홀의 검은 구 등) — 칸이 그 위에 찍힙니다 */
    if(def.underlay) def.underlay(g, c);

    g.font = "800 " + (cs * 1.05).toFixed(1) + "px " + FONT;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for(var r = 0; r < rows; r++){
      for(var cc = 0; cc < cols; cc++){
        var i = r * cols + cc, b = buf.b[i];
        if(buf.z[i] > 1e8 || b <= 0.02) continue;
        /* m: 1 덩어리, 2 결, 3 둘째 결(다른 색 — 붓꽃의 줄기·잎). 장면이 palM 을 주면 종류마다 다른 색 */
        var mk = buf.m[i], fin = mk === 2 || mk === 3;
        var P = (def.palM && def.palM[mk]) || PAL;
        // 덩어리는 진한 칸, 결(지느러미 등)은 한 단계 낮은 색 — 덩어리가 결에 묻히지 않게
        var col = fin ? P[Math.min(2, (b * 3) | 0)] : P[Math.min(3, (b * 4) | 0)];
        var px = gx + cc * cs + cs / 2 + (F ? F.ox[i] : 0), py = gy + r * cs + cs / 2 + (F ? F.oy[i] : 0);
        if(mode === 'ascii'){
          var ch;
          if(fin){
            // 결은 뻗는 방향대로 — | / \ -
            var ang = buf.a[i], q8 = Math.round(((ang % Math.PI) + Math.PI) % Math.PI / (Math.PI / 4)) % 4;
            ch = b < 0.3 ? '.' : ['-', '/', '|', '\\'][q8];
          }else{
            ch = ramp[Math.min(ramp.length - 1, 1 + ((b * (ramp.length - 1)) | 0))];
          }
          g.fillStyle = col;
          g.fillText(ch, px, py + cs * 0.05);
        }else{
          // 하프톤 — 칸마다 원 하나, 밝을수록 크게(인쇄 망점처럼). 결은 한 치수 작게.
          var rad = cs * 0.5 * Math.sqrt(b) * (fin ? 0.8 : 1);
          if(rad < 0.35) continue;
          g.fillStyle = col;
          g.beginPath(); g.arc(px, py, rad, 0, Math.PI * 2); g.fill();
        }
      }
    }
    if(def.overlay) def.overlay(g, c);
  }

  var state = { mode: 'ascii', bg: 'none', scene: 'aquarium', def: null, t: 0, last: 0, raf: 0, cv: null, dim: null,
                field: {}, pointer: { on:false, x:0, y:0 }, wantBurst: false };
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* 그릴 필요가 있는가 — HOME 이 열려 있고, 배너가 보이고, 로그인 상자가 덮고 있지 않을 때만.
     탭이 숨으면 requestAnimationFrame 자체가 멈추므로 따로 볼 필요가 없습니다. */
  function live(){
    var cv = state.cv;
    if(!cv || !state.def || !cv.isConnected || !cv.offsetWidth) return false;
    var home = document.getElementById('view-home');
    // HOME 안에 있을 때만 HOME 이 열려 있어야 합니다 — 오른쪽 기둥으로 옮긴 묶음은 어느 메뉴에서나 보입니다
    if(home && home.contains(cv) && !home.classList.contains('active')) return false;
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
    if(!state.cv || !state.def) return;
    paint(state.cv, { def: state.def, mode: state.mode, bg: state.bg, t: state.t, dt: dt || 0,
                      id: state.scene, retry: function(){ draw(0); wake(); },
                      field: REDUCED ? null : state.field,
                      /* 커서 둘레 비키기·물결은 장면이 원할 때만(pointerFx:false 면 끔 — 등장 모임은 그대로) */
                      pointer: state.def.pointerFx === false ? null : state.pointer }, state.dim);
  }
  function wake(){
    if(REDUCED){ state.dim = sizeCanvas(state.cv); draw(0); return; }   // 움직임 줄이기: 한 장면만
    if(!state.raf && live()) state.raf = requestAnimationFrame(frame);
  }
  /* 고른 장면을 불러와 붙입니다 — 파일이 늦게 와도 그때 그리기 시작합니다 */
  function useScene(id){
    state.scene = id;
    loadScene(id, function(def){
      if(state.scene !== id) return;               // 그사이 다른 장면을 골랐으면 무시
      state.def = def;
      if(state.cv) state.cv.style.cursor = def.cursor || '';
      if(state.wantBurst && !REDUCED){ state.wantBurst = false; state.field.burst = true; }
      if(state.cv){ state.dim = sizeCanvas(state.cv); draw(0); wake(); }
    });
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
      cv.addEventListener('pointerenter', function(e){ if(e.pointerType !== 'touch'){ setPtr(e, true); fwd('hover', e); } });
      cv.addEventListener('pointermove', function(e){ if(e.pointerType !== 'touch' || state.pointer.on) setPtr(e, true); if(e.pointerType !== 'touch') fwd('hover', e); });
      cv.addEventListener('pointerdown', function(e){ if(e.pointerType === 'touch') setPtr(e, true); });
      cv.addEventListener('pointerleave', function(e){ state.pointer.on = false; fwd('leave', e); });
      ['pointerup', 'pointercancel'].forEach(function(ev){ cv.addEventListener(ev, function(e){ if(e.pointerType === 'touch') state.pointer.on = false; }); });
      /* 장면이 직접 다루는 누르기·끌기(def.onPointer(type, x, y, e), type = down/move/up,
         그리고 누르지 않은 채 올려 둔 것 hover / 나간 것 leave).
         끄는 동안의 움직임과 놓기는 window 에서 받습니다 — 손이 배너 밖으로 나가도 끊기지 않게. */
      var fwd = function(type, e){
        var d = state.def;
        if(!d || !d.onPointer) return;
        var r = cv.getBoundingClientRect(), k = cv.offsetWidth / (r.width || 1);
        d.onPointer(type, (e.clientX - r.left) * k, (e.clientY - r.top) * k, e);
        wake();
      };
      cv.addEventListener('pointerdown', function(e){
        if(!state.def || !state.def.onPointer) return;
        fwd('down', e);
        var mv = function(ev){ if(ev.pointerId === e.pointerId) fwd('move', ev); };
        var up = function(ev){
          if(ev.pointerId !== e.pointerId) return;
          window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
          fwd('up', ev);
        };
        window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
      });
      if(window.ResizeObserver) new ResizeObserver(function(){ state.dim = sizeCanvas(cv); draw(0); wake(); }).observe(cv);
      /* HOME 으로 돌아오거나 로그인 상자가 닫히면 다시 움직이게 */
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
    useScene(state.scene);
    /* 웹폰트가 늦게 오면 글자 폭이 달라지므로 한 번 더 */
    if(document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ draw(0); });
  }
  /* 사진을 고르면 캔버스를 걷고 사진 배너로 돌아갑니다 */
  function unmount(){
    if(state.raf){ cancelAnimationFrame(state.raf); state.raf = 0; }
    var fr = document.querySelector('#homeBundle .hm-frame');
    if(fr) fr.classList.remove('hm-aq-on');
    if(state.cv){ state.cv.remove(); state.cv = null; }
  }
  /* SETTING 값 반영 — h = {scene, style, bg} */
  function configure(h){
    h = h || {};
    state.mode = h.style === 'halftone' || h.style === 'toon' ? h.style : 'ascii';
    state.bg = h.bg === 'grid' || h.bg === 'scan' ? h.bg : 'none';
    var id = h.scene || 'aquarium';
    if(id === 'photo'){ state.scene = 'photo'; unmount(); return; }
    if(id !== state.scene){ state.def = null; state.t = 0; }
    state.scene = id;
    if(!state.cv || !state.cv.isConnected) mount(); else useScene(id);
  }
  /* SETTING 미리보기 한 장 — 장면 파일이 아직 없으면 불러온 뒤에 그립니다 */
  function snapshot(cv, h){
    h = h || {};
    var id = h.scene && h.scene !== 'photo' ? h.scene : 'aquarium';
    loadScene(id, function(def){
      var dim = sizeCanvas(cv);
      if(!dim) return;
      paint(cv, { def: def, snapshot: true, t: def.snapshotT || 2, id: id,
                  retry: function(){ snapshot(cv, h); },
                  mode: h.style === 'halftone' || h.style === 'toon' ? h.style : 'ascii',
                  bg: h.bg === 'grid' || h.bg === 'scan' ? h.bg : 'none' }, dim);
    });
  }
  window.HomeScene = { mount: mount, configure: configure, snapshot: snapshot, register: register,
    toon: { ensure: toonEnsure, draw: toonDraw },
    burst: function(){
      if(!state.cv || REDUCED) return;
      if(state.def){ state.field.burst = true; wake(); } else state.wantBurst = true;   // 장면 파일이 오면 그때
    },
    util: { FONT: FONT, hash: hash, easeInOut: easeInOut, easeSine: easeSine },
    _paint: function(cv, opt){ opt.def = opt.def || state.def; paint(cv, opt); }, _state: state, _scenes: SCENES };
  if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
