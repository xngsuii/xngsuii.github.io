/* ============================================================
   링크로 들어왔을 때의 로딩 막
   ============================================================
   이 한 덩어리만 파일 맨 앞에 있습니다. 까닭: 글을 찾으려면 파이어스토어가
   와야 하고 그게 대략 800ms 인데, 그 사이 HOME 이 보였다가 글로 넘어가면
   사이트가 고장난 것처럼 보입니다. main.js 는 </body> 바로 앞에서 읽히므로
   여기가 **사진 한 장 없이 막을 띄울 수 있는 가장 이른 자리**입니다.

   길잡이(rtParse·rtRoute …)는 저 아래 '주소로 글 가리키기' 칸에 있습니다.
   여기서 그 함수들을 부르지 않는 것이 중요합니다 — 함수 선언은 끌어올려지지만
   그 칸의 const·let 은 아직 만들어지지 않아 손대면 터집니다. 그래서 이 함수는
   정규식 하나로 혼자 판단합니다. */
function rtHoldIfDeepLink(){
  if(!/^#(pair|oc|archive)(=|$)|^#(arc|log)=/.test(location.hash || '')) return;
  document.getElementById('rtBoot')?.classList.add('on');
}
rtHoldIfDeepLink();

function rtBootUp(){
  const el = document.getElementById('rtBoot');
  return !!(el && el.classList.contains('on'));
}
/* 막이 걷힐 때까지 미뤄 둔 '떠 있는 위젯'이 있는지. var 인 까닭은 아래
   rtReady 와 같습니다 — revealAfterLoad 가 이 줄보다 먼저 불릴 수 있습니다. */
var rtPopsPending = false;

/* 막대를 끝까지 채우고 걷습니다. 두 번 불러도 한 번만 걷힙니다. */
function rtBootDone(){
  const el = document.getElementById('rtBoot');
  if(!el || !el.classList.contains('on')) return;
  const bar = document.getElementById('rtBootBar');
  if(bar){
    /* **지금 차 있는 만큼을 먼저 못 박습니다.** 애니메이션을 끊고 나서 재면
       규칙에 적힌 4% 가 나와서 막대가 뒤로 튑니다. */
    const now = getComputedStyle(bar).width;
    bar.style.animation = 'none';
    bar.style.width = now;
    void bar.offsetWidth;
    bar.style.transition = 'width .2s ease-out';
    bar.style.width = '100%';
  }
  setTimeout(()=>{
    el.classList.add('rt-off');
    setTimeout(()=>{
      el.classList.remove('on', 'rt-off');
      /* 미뤄 둔 떠 있는 위젯을 이제 엽니다 (revealAfterLoad 쪽 설명 참고).
         .on 을 먼저 떼었으므로 rtBootUp 은 이미 false 이고, 되돌이는 없습니다. */
      if(rtPopsPending){ rtPopsPending = false; rtRevealPops(); }
    }, 260);
  }, 210);
}
function rtRevealPops(){
  document.getElementById('widgetPops')?.classList.remove('wg-hold');
}

/* ============================================================
   AUTH
   ============================================================ */
/* 로그인 상태는 Firebase Authentication이 관리합니다.
   비밀번호는 코드에 저장하지 않으며, 편집 권한은
   Firestore 보안 규칙이 서버에서 최종 확인합니다. */
let isLoggedIn = false;
/* PREVIEW — 로그인은 그대로 두고 화면만 보기 모드로 봅니다(✦ MENU 의 PREVIEW).
   켜져 있는 동안 isLoggedIn 은 false 이고 storageSet 은 아무것도 쓰지 않습니다 —
   보는 사람과 똑같은 상태를 보여주는 것이 목적이라, 그 사이 무언가가 저장되면
   안 됩니다. 새로고침하면 꺼집니다(세션 동안만). 끄는 단추는 #previewBadge. */
let previewMode = false;

/* 한 군데가 터져도 나머지 화면은 계속 그리도록 감쌉니다 —
   예전에 렌더 한 곳이 예외를 내면 그 뒤가 통째로 멈춰 편집 모드에 갇혔습니다. */
function safely(label, fn){
  try{ fn(); }catch(e){ console.error(label+' 그리기 실패', e); }
}
function applyEditMode(){
  document.body.classList.toggle('logged-in', isLoggedIn);
  /* 나가면 위젯의 편집 표시도 함께 내려야 합니다 */
  if(typeof syncWidgetEditing === 'function') safely('위젯 편집', syncWidgetEditing);
  /* 예전의 LOCKED/UNLOCKED 배지는 없앴습니다 — 이 글자가 그 역할을 합니다 */
  const pcBtn = document.getElementById('postcardBtn');
  loginLabel(isLoggedIn ? 'Sign out' : 'Sign in');
  if(isLoggedIn) closeLoginSheet();

  document.getElementById('siteName').readOnly = !isLoggedIn;
  document.getElementById('homeIntro').contentEditable = isLoggedIn ? 'true' : 'false';
  { const h = document.getElementById('homeHandle'); if(h) h.contentEditable = isLoggedIn ? 'true' : 'false'; }
  { const n = document.getElementById('homeDockNote'); if(n) n.contentEditable = isLoggedIn ? 'true' : 'false'; }

  safely('배너', ()=>{ introBannerAdj && introBannerAdj.paint(); });
  /* 보기 모드로 돌아오면 선택 줄이 남아 있으면 안 됩니다 —
     이 줄은 [data-editonly] 이 아니라 JS 가 여닫으므로 여기서 꺼줍니다. */
  safely('선택 모드 해제', ()=>{
    if(isLoggedIn) return;
    selectMode = false; selectedPairIds.clear();
    document.getElementById('selectPairBtn').innerText = '선택';
    document.getElementById('pairSelectBar').style.display = 'none';
    ocSelectMode = false; ocSelectedIds.clear();
  });
  // ＋·✎ 와 끌어서 옮기기는 편집 모드에서만 달리므로 다시 그립니다
  safely('사이드바 분류', renderNavSubs);
  /* PORTAL 도 같은 이유로 — 보기 모드에서는 ＋·✎ 가 빠지고, 링크가 하나도
     없으면 줄째 사라집니다(빈 메뉴를 남기지 않습니다). */
  safely('PORTAL', renderPortalSub);
  safely('PAIR 목록', renderPairPosts);
  safely('카드', renderCards);
  safely('OC 목록', renderOcPosts);
  safely('ARCHIVE', renderArchive);
  /* 보기 모드로 돌아오면 제거 모드(✕)는 남아 있으면 안 됩니다 */
  safely('스티커', ()=>{ if(!isLoggedIn) stickerRemoveMode = false; renderStickers(); });
  /* 로그인해야 보이는 자리라, 편집 모드로 들어온 그때 한 번 그려 둡니다 */
  safely('용량 게이지', renderStorageMeter);
  /* 위젯의 끌기 손잡이는 편집 모드에만 달립니다 */
  safely('위젯', renderWidgets);
  /* 디데이·단어사전은 편집 모드에서 글자 자리가 고쳐 쓰는 칸이 됩니다 */
  safely('내장 위젯', renderBuiltinWidgets);
  safely('PAIR 상세', ()=>{
    if(!currentPairPostId) return;
    const p = getCurrentPost();
    if(p) fillPairDetail(p);
  });
  /* 관리 화면은 편집 전용입니다 — 보고 있는 중에 로그아웃하면 HOME 으로
     내보냅니다. ✦ MENU 줄 자체는 [data-editonly] 로 사라지므로, 그냥 두면
     돌아올 길이 없는 화면에 갇힙니다. */
  safely('관리 화면', ()=>{
    if(isLoggedIn) return;
    setSideMenuOpen(false);
    const cur = document.body.dataset.view;
    if(cur !== 'setting' && cur !== 'widget') return;
    navItems.forEach(b=> b.classList.remove('active'));
    document.querySelector('.nav-item[data-view="home"]')?.classList.add('active');
    activateView('home');
    markCurrentView('home');
  });
  safely('ARCHIVE 수정', ()=>{
    /* 보기 모드로 돌아가면 고칠 수 없습니다 — 열려 있던 수정 자리를 접습니다 */
    if(!isLoggedIn && arcEditing()){
      exitArcEdit();
      const item = editingArcId ? state.archive.find(x=>x.id===editingArcId) : null;
      editingArcId = null;
      if(item) openArcView(item); else backToArchiveList();
    }
  });
  safely('OC 상세', ()=>{
    if(!(currentOcId && ocDetailOpen())) return;
    const o = getCurrentOc();
    if(o) fillOcDetail(o);
  });
}

/* ---- 로그인 ----
   창(모달)이 아니라 HOME 엽서 자리에서 열립니다. 엽서 내용은 visibility 로만
   숨기므로 높이가 그대로여서 상자가 화면 가운데에 앉고 페이지가 튀지 않습니다. */
/* 닫히는 애니메이션(테두리 되감기)에 걸리는 시간. style.css 의 .login-sheet.closing
   규칙(.37s 지연 + .55s)과 같아야 합니다. */
const LOGIN_CLOSE_MS = 300;
/* 창이 사라진 뒤 가려져 있던 엽서가 다시 진해지는 데 걸리는 시간.
   style.css 의 .intro-card.login-back 규칙과 같아야 합니다. */
const CARD_BACK_MS = 300;
let loginCloseTimer = null;
let cardBackTimer = null;
function loginSheetOpen(){
  const s = document.getElementById('loginSheet');
  /* 닫히는 중은 '열려 있음'으로 보지 않습니다 — 그 사이 버튼을 누르면
     로그인을 시도하는 대신 다시 열려야 하기 때문입니다. */
  return !!(s && s.classList.contains('open') && !s.classList.contains('closing'));
}
function openLoginSheet(){
  const sheet = document.getElementById('loginSheet');
  const card  = document.querySelector('.intro-card');
  if(!sheet || !card) return;
  clearTimeout(loginCloseTimer);
  clearTimeout(cardBackTimer);
  sheet.classList.remove('closing');            // 닫히던 중이었다면 되돌립니다
  card.classList.remove('login-back');          // 엽서가 다시 나타나던 중이었다면 그만둡니다
  document.getElementById('loginId').value = '';
  document.getElementById('loginPw').value = '';
  const err = document.getElementById('loginError');
  err.style.display = 'none';
  sheet.classList.add('open');
  card.classList.add('login-open');
  /* 테두리가 다 그려진 뒤에 칸으로 들어갑니다. preventScroll 을 주는 것은
     칸에 포커스가 가면 브라우저가 엽서 칸을 스크롤해 버리기 때문입니다. */
  setTimeout(()=>{
    if(loginSheetOpen()) document.getElementById('loginId').focus({preventScroll:true});
  }, 620);
}
/* 열릴 때의 애니메이션을 거꾸로 돌린 뒤에 감춥니다. 그동안 .open 은 그대로 두어야
   합니다 — 지우는 순간 display:none 이 되어 되감기가 보이지 않습니다.
   immediate 는 화면 밖에서 접을 때(다른 메뉴로 옮길 때) 씁니다. */
function closeLoginSheet(immediate){
  const sheet = document.getElementById('loginSheet');
  const card  = document.querySelector('.intro-card');
  if(!sheet || !sheet.classList.contains('open')) return;
  if(immediate){
    clearTimeout(loginCloseTimer);
    clearTimeout(cardBackTimer);
    sheet.classList.remove('open', 'closing');
    if(card) card.classList.remove('login-open', 'login-back');
    return;
  }
  /* 이미 닫히는 중이면 아무것도 하지 않고 나갑니다 — 특히 타이머를 지우면
     안 됩니다. 로그인에 성공하면 이 함수가 두 번 불립니다(로그인 알림이
     signIn() 의 await 가 끝나기 전에 오기 때문에 applyEditMode 가 먼저,
     그 다음 submitLogin 이). 두 번째에서 타이머를 지워버리면 창을 치우고
     엽서를 되살리는 일이 영영 일어나지 않아 흰 화면만 남습니다. */
  if(sheet.classList.contains('closing')) return;
  clearTimeout(loginCloseTimer);
  clearTimeout(cardBackTimer);
  sheet.classList.add('closing');
  loginCloseTimer = setTimeout(()=>{
    sheet.classList.remove('open', 'closing');
    if(!card) return;
    card.classList.remove('login-open');
    /* 가려져 있던 엽서가 툭 하고 튀어나오지 않게 서서히 진해집니다 */
    card.classList.add('login-back');
    cardBackTimer = setTimeout(()=> card.classList.remove('login-back'), CARD_BACK_MS);
  }, LOGIN_CLOSE_MS);
}
const postcardBtnEl = document.getElementById('postcardBtn');
/* 단추 글자는 밑줄(.pb-label::after) 때문에 span 안에 있습니다 —
   postcardBtnEl.innerText 로 바로 쓰면 그 span 이 통째로 날아갑니다.
   값을 넣으면 바꾸고, 없이 부르면 지금 글자를 돌려줍니다. */
function loginLabel(text){
  const el = document.querySelector('#postcardBtn .pb-label');
  if(!el) return '';
  if(text !== undefined) el.innerText = text;
  return el.innerText;
}
async function submitLogin(){
  const email = document.getElementById('loginId').value.trim();
  const pw    = document.getElementById('loginPw').value;
  const errEl = document.getElementById('loginError');
  errEl.style.display = 'none';
  postcardBtnEl.disabled = true;
  try{
    await window.SiteStore.signIn(email, pw);
    closeLoginSheet();
  }catch(e){
    errEl.innerText = loginErrorMessage(e);
    errEl.style.display = 'block';
  }finally{
    postcardBtnEl.disabled = false;
  }
}
/* 버튼 하나가 세 가지 일을 합니다 —
   편집 모드면 로그아웃, 상자가 닫혀 있으면 열기, 열려 있으면 로그인. */
postcardBtnEl.addEventListener('click', async ()=>{
  if(!isLoggedIn){
    if(loginSheetOpen()) await submitLogin();
    else openLoginSheet();
    return;
  }
  /* 저장이 밀려 있으면 몇 초 걸릴 수 있어 버튼을 잠가 둡니다 */
  postcardBtnEl.disabled = true;
  const before = loginLabel();
  loginLabel('...');
  try{
    await window.SiteStore.signOut();
  }catch(e){
    console.error('로그아웃 실패', e);
    alert('로그아웃하지 못했어요. 잠시 뒤 다시 눌러주세요.');
  }finally{
    postcardBtnEl.disabled = false;
    if(loginLabel() === '...') loginLabel(before);
  }
});
/* 그만두려면 Esc 를 누르거나 상자 바깥을 누릅니다 (따로 취소 단추는 없습니다).
   LOGIN 단추는 지금 로그인 단추이므로 바깥으로 치지 않습니다 — 안 그러면
   누르는 순간 상자가 먼저 닫혀 로그인이 되지 않습니다. */
['home-intro-page', 'dockSide'].forEach(id=> document.getElementById(id)?.addEventListener('mousedown', (e)=>{
  if(!loginSheetOpen()) return;
  if(e.target.closest('.ls-box') || e.target.closest('.postcard-btn')) return;
  closeLoginSheet();
}));
document.addEventListener('keydown', (e)=>{
  if(e.key === 'Escape' && loginSheetOpen()) closeLoginSheet();
});
/* Firebase 오류 코드를 사람이 읽을 수 있는 안내로 바꿉니다 */
function loginErrorMessage(e){
  switch(e && e.code){
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return '이메일 또는 비밀번호가 일치하지 않습니다.';
    case 'auth/invalid-email':
      return '이메일 형식이 올바르지 않습니다.';
    case 'auth/too-many-requests':
      return '시도가 너무 많았습니다. 잠시 후 다시 시도해주세요.';
    case 'auth/network-request-failed':
      return '네트워크 연결을 확인해주세요.';
    case 'auth/unauthorized-domain':
      return '이 주소는 Firebase에 승인되지 않았습니다. 콘솔 > Authentication > 설정 > 승인된 도메인에 추가해주세요.';
    case 'auth/operation-not-allowed':
      return '이메일/비밀번호 로그인이 꺼져 있습니다. 콘솔 > Authentication에서 사용 설정해주세요.';
    default:
      return (e && e.message) || '로그인에 실패했습니다.';
  }
}

['loginId','loginPw'].forEach(id=>{
  document.getElementById(id).addEventListener('keydown', (e)=>{
    if(e.key==='Enter'){ e.preventDefault(); submitLogin(); }
  });
});

/* ============================================================
   STORAGE
   ============================================================ */
async function storageGet(key, fallback){
  try{ return window.SiteStore.get(key, fallback); }catch(e){ return fallback; }
}
/* 글 목록이 바뀌면 **최신글 위젯을 바로 다시 그립니다.**
   저장되는 길은 글쓰기·수정·삭제·폴더 이동까지 전부 여기 한 군데를 지나므로,
   저마다 부르게 하지 않고 여기서 한 번만 봅니다. 예전에는 새로고침해야
   올라왔습니다(주인 지적). 그릴 것이 없으면 renderRecent 가 곧바로 돌아옵니다. */
const RECENT_WATCH = ['pairPosts', 'ocPosts', 'archive'];
async function storageSet(key, value){
  if(previewMode) return;      // 미리보기 중에는 아무것도 저장하지 않습니다
  try{ await window.SiteStore.set(key, value); }catch(e){ console.error('저장 실패', e); }
  if(RECENT_WATCH.includes(key) && typeof renderRecent === 'function'){
    safely('최신글', renderRecent);
  }
}
/* ------------------------------------------------------------
   사진은 화면보다 늦게 도착합니다
   ------------------------------------------------------------
   글·목록만 먼저 받아 곧바로 그리기 때문에(firebase-store.js 참고),
   그리는 시점에는 아직 사진이 안 왔을 수 있습니다. state 에는
   blob://<id> 참조가 그대로 들어 있고 imgUrl() 로 꺼내 씁니다.
   아직이면 빈 문자열이 나오므로 자리만 비워두고, 도착하면
   화면 전체가 아니라 그 요소만 다시 칠합니다 — 전체를 다시 그리면
   글을 쓰던 중이었을 때 커서가 튑니다.
   ------------------------------------------------------------ */
function imgUrl(v){
  if(!v) return '';
  try{ return window.SiteStore.resolve(v); }catch(e){ return v; }
}
function imgReady(v){
  if(!v) return true;
  try{ return window.SiteStore.hasAll(v); }catch(e){ return true; }
}
function prefetchImgs(v){
  try{ window.SiteStore.prefetch(v); }catch(e){}
}
/* 글을 크게 열 때 미리 부를 사진 — 갤러리는 뺍니다.
   글 전체를 넘기면 그 인물의 갤러리 폴더 전부(란시는 138장)를 받아버립니다.
   사진을 미리 다 받던 시절에는 '순서만 앞당기기'라 공짜였지만, 지금은 부른 것만
   받으므로 그대로 두면 창 한 번 여는 데 읽기 수백 건이 나갑니다.
   갤러리는 지금 보고 있는 폴더의 한 페이지(15장)만 필요하고, 그건 격자를
   그리면서 applyThumbBg 가 알아서 부릅니다. */
function prefetchDetailImgs(o){
  if(!o) return;
  const { galleryFolders, gallery, ...rest } = o;   // 나머지: 표지·프로필·메시지·연혁 등
  prefetchImgs(rest);
}
const pendingPaints = [];
function whenImgArrives(v, el, redraw){
  if(imgReady(v)) return;
  prefetchImgs(v);
  // 그리는 함수가 여러 번 불려도 대기표는 하나만 둡니다
  if(pendingPaints.some(p=> p.el===el && p.v===v)) return;
  pendingPaints.push({ v, el, redraw });
}
function flushPendingPaints(){
  for(let i=pendingPaints.length-1; i>=0; i--){
    const p = pendingPaints[i];
    if(p.el && !p.el.isConnected){ pendingPaints.splice(i,1); continue; }   // 이미 사라진 자리
    if(!imgReady(p.v)) continue;
    pendingPaints.splice(i,1);
    try{ p.redraw(); }catch(e){ console.error('사진 다시 칠하기 실패', e); }
  }
}

function clamp(v,min,max){ return Math.max(min,Math.min(max,v)); }
function escapeHtml(s){ return (s||'').replace(/[&<>"']/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
/* 이미지는 저장 용량을 아끼려고 자동으로 압축합니다.
   (이미지가 아닌 첨부파일은 원본 그대로 유지) */
function fileToDataUrl(file){ return window.SiteStore.compressImage(file); }
function blankImg(){ return {src:'',scale:100,x:50,y:50}; }
function normalizeImg(v){ if(!v) return blankImg(); if(typeof v==='string') return {src:v,scale:100,x:50,y:50}; return v; }
function nowStamp(){ const d=new Date(); const yy=String(d.getFullYear()).slice(-2); const mm=String(d.getMonth()+1).padStart(2,'0'); const dd=String(d.getDate()).padStart(2,'0'); return `${yy}.${mm}.${dd}`; }

let state = {
  profile:{ name:'이름', bio:'여기에 소개글을 적어주세요.', photo:'' },
  siteName:'사이트 이름', homeIntro:'', homeBanner: blankImg(),
  cards:[], pairPosts:[], archive:[], archiveSeqCounter:0,
  archiveFolders:[], archiveFoldersOoc:[], archiveFoldersEtc:[], ocPosts:[],
  pairCats:[], ocCats:[],
  /* 사이드바 뮤직 위젯의 재생 목록 — [{id, title, artist, videoId 또는 src}] */
  musicList:[],
  /* 화면에 붙여 두는 스티커 — [{id, src, lines, w, x, y, out}] */
  stickers:[],
  /* PORTAL — 사이드바 맨 아래의 바깥 사이트 목록 [{id, name, url}] */
  portalLinks:[],
  portalUpdated:'',
  portalGroups:[],
  portalMadeBy:'',
  /* 위젯 — [{id, name, on, where, mobile, order, icon, x, y, min, html, css}] */
  widgets:[],
  /* 커서 그림 네 가지 — {default, pointer, text, grab} 각각 {src,x,y,name} 또는 null */
  cursors:{},
  /* 커서 이펙트 — {preset, code} */
  cursorFx:{ preset:'none', code:'' },
  /* 클릭 효과음 — {src, vol, skip, name}. src 가 비면 기본 소리입니다. */
  clickSound:{ src:'', vol:0.4, skip:0, name:'' },
  /* 사이드바 메뉴 이름 — 비면 원래 이름 */
  navNames:{},
  /* STORAGE 게이지를 사이드바에 둘지 */
  showStorage:true,
  /* 비밀 폴더 전역 비밀번호의 해시. 비어 있으면 '아직 안 정함' */
  secretPw:'',
  /* 디데이 배너 — [{id,name,date,note,photo}] */
  ddays:[],
  /* 단어사전 한 쪽 */
  dictWord:null,
  /* 최신글 위젯 설정 — {source, count} */
  recentCfg:{ source:'all', count:5 },
  /* 변경 기록 — [{id, date:'261124', title, body}] (normalizeChangelog) */
  changelog:[],
  /* 팝업 위젯의 겉모습 — WIDGET › DESIGN (normalizeWgDesign) */
  wgDesign:null,
  /* 사이트 겉모습 — SETTING › LOOK (normalizeLookCfg) */
  lookCfg:null,
  /* 색 고르기 창의 자주 쓰는 색 — {text:[], hl:[]} (normalizeColorPresets) */
  colorPresets:null
};

/* ---- PROMPT 폴더 ----
   PAIR_GALLERY 의 폴더와 같은 모양({id,name,secret,pwHash,blur})이지만
   이미지가 아니라 아카이브 글을 담습니다. 글 쪽에 folderId 를 적어두고
   폴더 목록은 따로 저장합니다(개수가 적어 스칼라 키로 충분).
   기본 폴더 id 는 갤러리의 'default' 와 겹치지 않게 다른 이름을 씁니다 —
   비밀 폴더 열람 기록(unlockedFolders)을 두 곳이 함께 쓰기 때문입니다. */
const ARC_DEFAULT_FOLDER = 'arcdefault';
/* 세부 카테고리(OOC·PROMPT·ETC)마다 폴더 목록을 따로 둡니다 — 담기는 글이
   서로 다르니 폴더도 섞이면 안 됩니다. PROMPT 는 먼저 있던 키를 그대로 씁니다. */
const ARC_FOLDER_KEY = { ooc:'archiveFoldersOoc', nai:'archiveFolders', etc:'archiveFoldersEtc', review:'archiveFoldersReview' };
const ARC_DEFAULT_FOLDER_ID = { ooc:'arcoocdefault', nai:ARC_DEFAULT_FOLDER, etc:'arcetcdefault', review:'revmusical' };
/* REVIEW 의 폴더는 '종류'입니다. 처음엔 네 가지를 깔아 둡니다(주인 요청).
   const 로 두지 않는 까닭 — arcFoldersOf 가 데이터가 오기 전에도 불리는데,
   그때 아래쪽 const 줄은 아직 실행 전이라 읽으면 터집니다. */
function reviewDefaultFolders(){
  return [['revmusical','MUSICAL'],['revplay','PLAY'],['revmovie','MOVIE'],['revnovel','NOVEL']]
    .map(([id, name])=> ({ id, name, secret:false, pwHash:'', blur:false }));
}
function arcFoldersOf(cat){
  const key = ARC_FOLDER_KEY[cat] || ARC_FOLDER_KEY.ooc;
  if(!Array.isArray(state[key]) || !state[key].length){
    state[key] = cat === 'review' ? reviewDefaultFolders() : normalizeArcFolders(null, ARC_DEFAULT_FOLDER_ID[cat]);
  }
  return state[key];
}
function setArcFolders(cat, list){ state[ARC_FOLDER_KEY[cat] || ARC_FOLDER_KEY.ooc] = list; }
function saveArcFolders(cat){ return storageSet(ARC_FOLDER_KEY[cat] || ARC_FOLDER_KEY.ooc, arcFoldersOf(cat)); }
function normalizeArcFolders(list, defaultId){
  const out = Array.isArray(list) ? list.slice() : [];
  if(!out.length){
    out.push({ id: defaultId || ARC_DEFAULT_FOLDER, name:'기본' });
  }
  out.forEach(f=>{
    if(f.secret == null) f.secret = false;
    if(f.pwHash == null) f.pwHash = '';
    if(f.blur   == null) f.blur   = false;
  });
  return out;
}
/* ---- PAIR · OC 폴더 ----
   PROMPT 폴더와 같은 모양이지만 '썸네일 흐리게'는 쓰지 않고 비밀 폴더만 씁니다.
   카테고리마다 다른 폴더를 가질 수 있어(아래 normalizeOcCats·normalizePairCats),
   이 목록은 전역이 아니라 카테고리 객체 하나(cat.folders)에 딸립니다.
   **기본 폴더의 id 는 곳마다 달라야 합니다** — 이번에 연 비밀 폴더를 기억하는
   unlockedFolders 가 폴더 id 하나로만 적혀 있어서, 같은 id 를 쓰면 PAIR 의 기본
   폴더를 푸는 순간 OC 의 기본 폴더까지 함께 풀립니다(ARCHIVE 가 카테고리마다
   다른 기본 id 를 쓰는 것과 같은 까닭입니다). */
const OC_DEFAULT_FOLDER = 'ocdefault';
const PAIR_DEFAULT_FOLDER = 'pairdefault';
function normalizeCatFolders(list, defaultId){
  const out = Array.isArray(list) ? list.slice() : [];
  if(!out.length){
    out.push({ id:defaultId, name:'기본' });
  }
  out.forEach(f=>{
    if(f.secret == null) f.secret = false;
    if(f.pwHash == null) f.pwHash = '';
    f.blur = false;
  });
  return out;
}
/* ---- 사이드바 세부 카테고리 (PAIR · OC 공용) ----
   `[{id, name}]` 목록이고, 글 쪽에는 그 id 가 `type` 으로 적힙니다.
   PAIR 은 맨 위에 '전체' 가 있어 — 카테고리를 지워도 그 안의 글은
   카테고리 없이 남아 '전체'에서만 보입니다(글 자체는 지우지 않습니다).
   PAIR 의 aichat/dream 은 이미 저장된 글이 가리키고 있는 id 라 그대로 둡니다.

   OC 도 '전체' 가 있지만, 폴더 목록이 카테고리에 딸려 있어서(cat.folders)
   카테고리 없는 글은 폴더를 찾지 못합니다. 그래서 카테고리가 최소 1개 있어야
   하고 — normalizeOcCats() 가 그 자리를 보장합니다 — 카테고리를 지울 때는
   그 안의 글을 남는 카테고리로 옮깁니다. 첫 도입 시점에는 그 하나의
   카테고리가 예전의 전역 OC 폴더 목록(legacyFolders)을 그대로 이어받습니다. */
const PAIR_DEFAULT_CATS = [{ id:'aichat', name:'Ai chat' }, { id:'dream', name:'Dream' }];
const OC_DEFAULT_CAT = 'occdefault';
function normalizeCats(list, fallback){
  if(!Array.isArray(list)) return (fallback||[]).map(c=>({ ...c }));
  return list.filter(c=> c && c.id).map(c=> ({ ...c, id:String(c.id), name: c.name || '이름 없음' }));
}
function normalizeOcCats(list, legacyFolders){
  const out = normalizeCats(list, []);
  if(!out.length){
    out.push({ id:OC_DEFAULT_CAT, name:'기본', folders: normalizeCatFolders(legacyFolders, OC_DEFAULT_FOLDER) });
  }
  out.forEach(c=>{ if(!Array.isArray(c.folders)) c.folders = normalizeCatFolders(null, OC_DEFAULT_FOLDER); });
  return out;
}
/* PAIR 도 카테고리마다 폴더를 갖습니다. OC 와 다른 점은 카테고리가 **하나도
   없어도 된다**는 것뿐입니다(PAIR 은 카테고리를 지우면 그 안의 글이 분류 없이
   남아 '전체'에서만 보입니다). 그런 글은 폴더도 없는 셈이라, 폴더로 가르는 일은
   카테고리를 고른 동안에만 일어납니다. */
function normalizePairCats(list){
  const out = normalizeCats(list, PAIR_DEFAULT_CATS);
  out.forEach(c=>{ if(!Array.isArray(c.folders)) c.folders = normalizeCatFolders(null, PAIR_DEFAULT_FOLDER); });
  return out;
}
/* 글이 가리키는 카테고리 이름. 지워진 카테고리를 가리키고 있으면 빈 문자열 */
function catName(list, id){
  const c = list.find(x=> x.id === id);
  return c ? c.name : '';
}
/* PAIR 은 카테고리가 0개일 수 있어(지울 수 있습니다) 없으면 null 입니다 —
   OC 처럼 첫 카테고리로 물러나면, 지워진 분류의 글이 엉뚱한 카테고리의 폴더에
   속한 것처럼 보입니다. */
function pairCatOf(id){
  return state.pairCats.find(c=>c.id===id) || null;
}
function pairFoldersOf(catId){
  const cat = pairCatOf(catId);
  if(!cat) return [];
  if(!Array.isArray(cat.folders)) cat.folders = normalizeCatFolders(null, PAIR_DEFAULT_FOLDER);
  return cat.folders;
}
/* 글이 든 폴더. 적혀 있지 않거나(예전 글) 지워진 폴더를 가리키면 그 카테고리의
   **첫 폴더**로 읽습니다 — 예전 글에 folderId 를 적어 넣지 않는 까닭이 이것입니다.
   적어 넣으면 글 하나하나가 '달라진 것'이 되어 전부 다시 저장됩니다. */
function pairFolderIdOf(p){
  const folders = pairFoldersOf(p.type);
  if(!folders.length) return '';
  const fallback = folders[0].id;
  const id = p.folderId || fallback;
  return folders.some(f=>f.id===id) ? id : fallback;
}
function ocCatOf(id){
  return state.ocCats.find(c=>c.id===id) || state.ocCats[0];
}
function ocFoldersOf(catId){
  const cat = ocCatOf(catId);
  if(!Array.isArray(cat.folders)) cat.folders = normalizeCatFolders(null, OC_DEFAULT_FOLDER);
  return cat.folders;
}
function ocFolderIdOf(item){
  const cat = ocCatOf(item.type);
  const folders = ocFoldersOf(cat.id);
  const fallback = folders[0] ? folders[0].id : OC_DEFAULT_FOLDER;
  const id = item.folderId || fallback;
  return folders.some(f=>f.id===id) ? id : fallback;
}

/* OC 글 한 건의 기본 모양을 채웁니다 (예전 데이터에 빠진 항목도 여기서 메꿉니다) */
function migrateOcPost(o){
  /* 이름·부제목은 비워 둡니다 — 입력칸의 안내 문구(placeholder)만 보이고,
     쓰는 사람이 예시 글자를 지울 필요가 없습니다. */
  if(o.title == null) o.title = '';
  if(o.subtitle == null) o.subtitle = '';
  o.headerImage = normalizeImg(o.headerImage);
  o.sideImage   = normalizeImg(o.sideImage);
  o.profile = o.profile || {};
  if(o.profile.name == null) o.profile.name = '';
  if(o.profile.subtitle == null) o.profile.subtitle = '';
  if(o.profile.intro == null) o.profile.intro = '';
  if(o.profile.metaHtml == null) o.profile.metaHtml = '';
  o.profile.image = normalizeImg(o.profile.image);
  if(o.quote == null) o.quote = '';
  migrateThemeSongs(o);
  if(!Array.isArray(o.keywords) || o.keywords.length !== 3) o.keywords = ['','',''];
  if(o.freeText == null) o.freeText = '';
  if(o.memo == null) o.memo = '';   // 오른쪽 넘김 칸의 메모 장
  /* 사이드바 세부 카테고리 — 실제로 존재하는 카테고리로 맞추는 일은
     loadState() 가 카테고리 목록을 다 읽은 뒤에 한 번에 합니다(아래 참고). */
  if(o.type == null) o.type = '';
  if(!o.folderId) o.folderId = OC_DEFAULT_FOLDER;
  o.log = o.log || [];
  migrateGalleryFolders(o);   // 갤러리 폴더 구조는 PAIR 과 똑같이 씁니다
  migrateLog(o);
  return o;
}

/* 로그인 상태는 데이터를 불러오기 전에 먼저 확정될 수 있고, 그때 applyEditMode 가
   renderArchive / renderOcPosts 를 부릅니다. 폴더·카테고리 목록이 비어 있으면
   찾지 못해 터지므로, 기본값을 미리 넣어둡니다. */
state.archiveFolders    = normalizeArcFolders(null, ARC_DEFAULT_FOLDER_ID.nai);
state.archiveFoldersOoc = normalizeArcFolders(null, ARC_DEFAULT_FOLDER_ID.ooc);
state.archiveFoldersEtc = normalizeArcFolders(null, ARC_DEFAULT_FOLDER_ID.etc);
state.archiveFoldersReview = reviewDefaultFolders();
state.ocCats = normalizeOcCats(null, null);

/* 글이 가리키는 폴더가 지워졌으면 그 글이 속한 카테고리의 첫 폴더로 봅니다 */
function arcFolderIdOf(item){
  const folders = arcFoldersOf(item.category || 'ooc');
  const fallback = folders[0] ? folders[0].id : ARC_DEFAULT_FOLDER;
  const id = item.folderId || fallback;
  return folders.some(f=>f.id===id) ? id : fallback;
}

function migrateCard(c){
  if(typeof c.image==='string' || !c.image) c.image = normalizeImg(c.image);
  return c;
}
function splitLegacyIntro(obj){
  // 라벨(meta-row)과 본문이 하나의 contenteditable에 뒤섞여 있던 구버전 데이터를
  // 라벨 컨테이너(metaHtml) / 본문(intro) 두 필드로 분리 마이그레이션
  if(obj.metaHtml !== undefined) return;
  const temp = document.createElement('div');
  temp.innerHTML = obj.intro || '';
  const metaDiv = document.createElement('div');
  let node = temp.firstChild;
  while(node && node.nodeType===1 && node.classList && node.classList.contains('meta-row')){
    const next = node.nextSibling;
    metaDiv.appendChild(node);
    node = next;
  }
  obj.metaHtml = metaDiv.innerHTML;
  obj.intro = temp.innerHTML;
}
function migratePost(old){
  if(old.char && old.persona) { // already new shape
    old.headerImage = normalizeImg(old.headerImage);
    old.char.image = normalizeImg(old.char.image);
    old.persona.image = normalizeImg(old.persona.image);
    old.char.keywords = old.char.keywords && old.char.keywords.length===3 ? old.char.keywords : defaultKw();
    old.persona.keywords = old.persona.keywords && old.persona.keywords.length===3 ? old.persona.keywords : defaultKw();
    [old.char, old.persona].forEach(side=>{
      side.keywords.forEach(kw=>{ if(kw.color===KW_COLOR_LEGACY) kw.color=KW_COLOR_DEFAULT; });
    });
    if(old.relLabelCharToPersona===undefined) old.relLabelCharToPersona='Relationship';
    if(old.relLabelPersonaToChar===undefined) old.relLabelPersonaToChar='Relationship';
    if(old.char.subtitle == null) old.char.subtitle = '';
    if(old.persona.subtitle == null) old.persona.subtitle = '';
    if(old.memo == null) old.memo = '';   // 가운데 넘김 칸의 메모 장
    old.sideImage = normalizeImg(old.sideImage);
    migrateThemeSongs(old);
    migrateMessages(old);
    splitLegacyIntro(old.char);
    splitLegacyIntro(old.persona);
    migrateGalleryFolders(old);
    migrateLog(old);
    return old;
  }
  const migrated = {
    id: old.id, type: old.type, title: old.title||'',
    headerImage: normalizeImg(old.thumb),
    char:{ name:'', subtitle:'', gender:'', age:'', height:'', keywords:defaultKw(), intro: old.charProfile||'', metaHtml:'', image: normalizeImg(old.charImg) },
    persona:{ name:'', subtitle:'', gender:'', age:'', height:'', keywords:defaultKw(), intro: old.personaProfile||'', metaHtml:'', image: normalizeImg(old.personaImg) },
    relCharToPersona:'', relPersonaToChar:'',
    relLabelCharToPersona:'', relLabelPersonaToChar:'', memo:'',
    log: old.log||[], gallery: old.gallery||[], timeline: old.timeline||[]
  };
  splitLegacyIntro(migrated.char);
  splitLegacyIntro(migrated.persona);
  migrateGalleryFolders(migrated);
  migrateLog(migrated);
  migrated.sideImage = normalizeImg(migrated.sideImage);
  migrateThemeSongs(migrated);
  migrateMessages(migrated);
  return migrated;
}
/* 테마곡 목록의 기본 모양 (PAIR·OC 공용) */
function migrateThemeSongs(obj){
  if(!Array.isArray(obj.themeSongs)) obj.themeSongs = [];
  obj.themeSongs.forEach(s=>{
    if(s.id==null) s.id = Date.now()+Math.floor(Math.random()*1000);
    if(s.title==null) s.title='';
    if(s.artist==null) s.artist='';
    if(s.lyrics==null) s.lyrics='';
    if(s.cover==null) s.cover='';
  });
}
/* 메시지(말풍선) 목록의 기본 모양 */
function migrateMessages(obj){
  if(!Array.isArray(obj.messages)) obj.messages = [];
  obj.messages.forEach(m=>{
    if(m.id==null) m.id = Date.now()+Math.floor(Math.random()*1000);
    if(m.side!=='persona') m.side='char';
    if(m.text==null) m.text='';
    if(!Array.isArray(m.images)) m.images=[];
    if(m.images.length>1) m.images = m.images.slice(0,1);   // 한 말풍선에 사진 한 장
    delete m.files;                                        // 파일 첨부는 쓰지 않습니다
  });
}
/* ---- LOG 폴더 ----
   갤러리 폴더와 같은 모양이고, 갤러리처럼 글 하나에 딸립니다(p.logFolders).
   담기는 것이 이미지가 아니라 글이라 '썸네일 흐리게'는 쓰지 않고,
   글 쪽에 folderId 를 적어둡니다. 기본 폴더 id 는 다른 폴더들과 겹치지
   않게 따로 씁니다 — 비밀 폴더 열람 기록(unlockedFolders)을 다 같이 쓰기 때문입니다. */
const LOG_DEFAULT_FOLDER = 'logdefault';
function migrateLog(p){
  let seed = Date.now();
  (p.log||[]).forEach(entry=>{ if(entry.id==null){ entry.id = seed++; } });
  if(!Array.isArray(p.logFolders) || p.logFolders.length===0){
    p.logFolders = [{ id:LOG_DEFAULT_FOLDER, name:'기본' }];
  }
  p.logFolders.forEach(f=>{
    if(f.secret == null) f.secret = false;
    if(f.pwHash == null) f.pwHash = '';
    f.blur = false;
  });
}
/* 글이 가리키는 폴더가 지워졌으면 남아 있는 첫 폴더로 봅니다 */
function logFolderIdOf(p, entry){
  const folders = p.logFolders || [];
  const fallback = folders[0] ? folders[0].id : LOG_DEFAULT_FOLDER;
  const id = entry.folderId || fallback;
  return folders.some(f=>f.id===id) ? id : fallback;
}
/* ---- 스택(사진 묶음) ----
   폴더의 images 배열 한 칸에는 사진 한 장(글자)이 들어가거나, 사진 여러 장을
   담은 스택({images:[...]})이 들어갑니다. 격자에서는 스택도 칸 하나만
   차지하므로 페이지 나눔·순서 바꾸기·삭제는 예전 그대로 동작합니다.
   낱장은 지금까지와 똑같은 글자 그대로라 예전 데이터는 손댈 것이 없습니다. */
function isStack(v){ return !!v && typeof v==='object' && Array.isArray(v.images); }
function stackImagesOf(v){ return isStack(v) ? v.images : [v]; }
function entryCount(v){ return isStack(v) ? v.images.length : 1; }
/* ---- 사진 한 장의 모양 ----
   사진 한 장은 주소(글자) 하나이거나, 제목이 붙었으면 {src, title} 입니다.
   **제목을 단 사진만** 덩어리가 되므로 예전 데이터는 한 글자도 달라지지
   않습니다. 스택 안의 낱장도 똑같이 제목을 가질 수 있습니다.
   주소를 읽는 자리는 전부 photoSrc 를 거치게 해 두었습니다 — 날것으로 읽으면
   제목 붙은 사진이 '[object Object]' 로 그려집니다. */
function photoSrc(v){
  if(typeof v === 'string') return v;
  return (v && typeof v === 'object' && typeof v.src === 'string') ? v.src : '';
}
function photoTitle(v){
  return (v && typeof v === 'object' && typeof v.title === 'string') ? v.title : '';
}
/* 제목을 붙이거나 뗍니다. 제목이 비면 다시 맨 글자로 돌려놓습니다 —
   빈 제목을 들고 있는 덩어리를 남겨 둘 이유가 없습니다. */
function withTitle(v, title){
  const src = photoSrc(v), t = (title||'').trim();
  return t ? { src, title:t } : src;
}
function entryCover(v){ return photoSrc(isStack(v) ? v.images[0] : v); }
/* 불러온 폴더의 칸 목록을 손질합니다.
   원래는 "글자가 아닌 것은 전부 버린다"였습니다 — 예전에 폴더로 끌어다 놓을
   때 생기던 빈 칸을 걷어내려던 것인데, 스택은 글자가 아니라 덩어리라
   그대로 두면 새로 만든 묶음이 새로고침할 때마다 통째로 사라집니다.
   그래서 '글자이거나, 제목이 붙은 사진이거나, 사진이 든 스택'만 남깁니다.
   한 장만 남은 스택은 묶여 있을 이유가 없으므로 낱장으로 되돌립니다.
   **칸의 새로운 모양을 만들면 반드시 여기부터 가르쳐야 합니다** — 여기서
   걸러지면 다음 로드에 사진이 사라지고 그대로 저장됩니다. */
function normalizeGalleryEntries(list){
  const out = [];
  list.forEach(v=>{
    if(typeof v === 'string'){ if(v) out.push(v); return; }
    if(isStack(v)){
      const imgs = v.images.filter(s=> !!photoSrc(s)).map(s=> withTitle(s, photoTitle(s)));
      if(imgs.length === 0) return;
      if(imgs.length === 1){ out.push(imgs[0]); return; }
      v.images = imgs;
      out.push(v);
      return;
    }
    /* 제목이 붙은 낱장. 이 갈래가 없으면 제목을 단 사진이 다음 로드에서
       통째로 버려지고 그 상태가 저장됩니다 — 위 설명의 지뢰가 바로 이것입니다. */
    if(photoSrc(v)) out.push(withTitle(v, photoTitle(v)));
  });
  return out;
}
function migrateGalleryFolders(p){
  if(!p.galleryFolders || p.galleryFolders.length===0){
    p.galleryFolders = [{ id:'default', name:'기본', images: p.gallery||[] }];
  }
  // 비밀 폴더 / 썸네일 흐리게 옵션은 나중에 추가된 항목이라 기본값을 채워둔다
  p.galleryFolders.forEach(f=>{
    if(f.secret == null) f.secret = false;
    if(f.pwHash == null) f.pwHash = '';
    if(f.blur   == null) f.blur   = false;
    if(!Array.isArray(f.images)) f.images = [];
    else f.images = normalizeGalleryEntries(f.images);
  });
}
/* 키워드 칩의 기본 색 — 사이트 바탕과 같은 계열의 주황입니다.
   KW_COLOR_LEGACY 는 칩이 화면에 나오기 전에 쓰이던 파랑입니다. 그때는 아무도
   고를 수 없던 색이라 남아 있는 것은 전부 '고르지 않은 기본값'입니다 —
   그것만 새 기본색으로 바꿉니다(직접 고른 색은 건드리지 않습니다). */
const KW_COLOR_DEFAULT = '#c1440e';
const KW_COLOR_LEGACY  = '#4b4bff';
/* 예시 글자는 값이 아니라 자리 표시로 둡니다 — 지우고 다시 쓸 필요가 없게 */
function defaultKw(){ return [0,0,0].map(()=>({ text:'', color:KW_COLOR_DEFAULT })); }
function migrateArchiveItem(item){
  if(item.title!==undefined && item.date!==undefined && item.kind===undefined){
    if(!item.category) item.category='ooc';
    return item;
  }
  let content = item.content||'';
  if(item.kind==='image'){ content = `<img src="${item.content}" />${item.caption?`<div>${escapeHtml(item.caption)}</div>`:''}`; }
  else if(item.kind==='html'){ content = `<pre><code>${escapeHtml(item.content)}</code></pre>`; }
  else if(item.kind==='text'){ content = escapeHtml(item.content).replace(/\n/g,'<br>'); }
  return { id:item.id, category:'ooc', title: item.kind ? `(${item.kind}) 이전 항목` : (item.title||'제목 없음'), content, date: item.date||'' };
}

async function loadState(){
  state.musicList = normalizeMusicList(await storageGet('musicList', []));
  state.stickers  = normalizeStickers(await storageGet('stickers', []));
  state.stickerShadow = !!(await storageGet('stickerShadow', false));
  state.profile   = await storageGet('profile', state.profile);
  state.siteName  = await storageGet('siteName', state.siteName);
  state.homeIntro = await storageGet('homeIntro', '');
  state.homeBanner= normalizeImg(await storageGet('homeBanner', null));
  state.cards     = (await storageGet('cards', [])).map(migrateCard);
  state.pairPosts = (await storageGet('pairPosts', [])).map(migratePost);
  state.archive   = (await storageGet('archive', [])).map(migrateArchiveItem);
  state.archiveFolders    = normalizeArcFolders(await storageGet('archiveFolders', null),    ARC_DEFAULT_FOLDER_ID.nai);
  state.archiveFoldersOoc = normalizeArcFolders(await storageGet('archiveFoldersOoc', null), ARC_DEFAULT_FOLDER_ID.ooc);
  state.archiveFoldersEtc = normalizeArcFolders(await storageGet('archiveFoldersEtc', null), ARC_DEFAULT_FOLDER_ID.etc);
  {
    /* 한 번도 저장한 적이 없으면 네 종류를 깝니다. 폴더를 다 지웠더라도 하나는
       남으므로(canDelete) 빈 목록이 저장될 일은 없습니다. */
    const rv = await storageGet('archiveFoldersReview', null);
    state.archiveFoldersReview = (Array.isArray(rv) && rv.length) ? normalizeArcFolders(rv, ARC_DEFAULT_FOLDER_ID.review) : reviewDefaultFolders();
  }
  /* 처음 열 때는 예전부터 있던 Ai chat / Dream 을 그대로 씁니다.
     OC 는 카테고리가 하나 있어야 하므로, 카테고리 개념이 생기기 전
     전역으로 저장돼 있던 OC 폴더 목록(ocFolders)을 그 첫 카테고리가 이어받습니다 —
     그래야 이미 만들어둔 폴더가 사라지지 않습니다. */
  state.pairCats = normalizePairCats(await storageGet('pairCats', null));
  state.portalLinks = normalizePortalLinks(await storageGet('portalLinks', null));
  { const u = await storageGet('portalUpdated', null); state.portalUpdated = typeof u === 'string' ? u : ''; }
  state.portalGroups = normalizePortalGroups(await storageGet('portalGroups', null));
  { const m = await storageGet('portalMadeBy', null); state.portalMadeBy = typeof m === 'string' ? m : ''; }
  { const h = await storageGet('homeHandle', null); state.homeHandle = typeof h === 'string' ? h : '@xngsuii'; }
  { const n = await storageGet('homeDockNote', null); state.homeDockNote = typeof n === 'string' ? n : ''; }
  state.widgets = normalizeWidgets(await storageGet('widgets', null));
  state.cursors = normalizeCursors(await storageGet('cursors', null));
  state.cursorFx = normalizeCursorFx(await storageGet('cursorFx', null));
  state.clickSound = normalizeClickSound(await storageGet('clickSound', null));
  state.navNames = normalizeNavNames(await storageGet('navNames', null));
  state.showStorage = (await storageGet('showStorage', true)) !== false;
  { const sp = await storageGet('secretPw', ''); state.secretPw = (typeof sp === 'string') ? sp : ''; }
  state.ddays = normalizeDdays(await storageGet('ddays', null));
  state.ddayCfg = normalizeDdayCfg(await storageGet('ddayCfg', null));
  state.dictWord = normalizeDictWords(await storageGet('dictWord', null));
  state.recentCfg = normalizeRecentCfg(await storageGet('recentCfg', null));
  state.changelog = normalizeChangelog(await storageGet('changelog', null));
  state.wgDesign = normalizeWgDesign(await storageGet('wgDesign', null));
  state.lookCfg = normalizeLookCfg(await storageGet('lookCfg', null));
  state.colorPresets = normalizeColorPresets(await storageGet('colorPresets', null));
  state.ocCats = normalizeOcCats(await storageGet('ocCats', null), await storageGet('ocFolders', null));
  state.ocPosts = (await storageGet('ocPosts', [])).map(migrateOcPost);
  /* 카테고리가 이제 필수라, 없어졌거나 유효하지 않은 카테고리를 가리키는 글은
     첫 카테고리로 보냅니다(글 자체는 그대로 둡니다). */
  {
    const ocCatIds = new Set(state.ocCats.map(c=>c.id));
    state.ocPosts.forEach(o=>{ if(!ocCatIds.has(o.type)) o.type = state.ocCats[0].id; });
  }
  state.archiveSeqCounter = await storageGet('archiveSeqCounter', 0);
  let maxSeq = 0;
  state.archive.forEach(item=>{ if(item.seq==null){ maxSeq++; item.seq = maxSeq; } else if(item.seq>maxSeq){ maxSeq=item.seq; } });
  if(state.archiveSeqCounter < maxSeq){
    state.archiveSeqCounter = maxSeq;
    await storageSet('archiveSeqCounter', state.archiveSeqCounter);
    await storageSet('archive', state.archive);
  }
  renderAll();
}

/* 브라우저 탭에 뜨는 이름을 HOME 의 사이트 이름과 맞춥니다.
   비어 있으면 index.html 의 <title> 그대로(홈)입니다 — 빈 탭 제목은
   브라우저가 주소를 대신 띄워서 보기 흉합니다.
   데이터가 오기 전에는 <title> 이 먼저 보이고, 불러오면 바뀝니다.
   (홈 화면 앱 아이콘 밑의 이름 apple-mobile-web-app-title 은 따로입니다 —
    그건 추가하는 순간 한 번 읽히고 끝이라 여기서 바꿔도 소용이 없습니다.) */
const DOC_TITLE_DEFAULT = document.title || '홈';
function syncDocTitle(name){
  const t = String(name == null ? state.siteName : name).trim();
  document.title = t || DOC_TITLE_DEFAULT;
}

function renderAll(){
  /* 사이드바의 이름/소개글 칸은 뮤직 위젯에 자리를 내주고 없어졌습니다.
     state.profile 은 그대로 두고 저장도 계속됩니다 — 화면에서만 뺀 것이라
     나중에 다시 쓰고 싶어지면 적어둔 내용이 그대로 남아 있습니다. */
  renderMusicWidget();
  document.getElementById('siteName').value = state.siteName;
  syncDocTitle();
  /* 소개글은 꾸밈(굵게·색 등)을 담으려고 HTML 로 저장합니다. 예전 글은 글자뿐이라
     logContentToHtml 이 줄바꿈을 <br> 로 바꿔 그대로 보여 줍니다. */
  { const hi = document.getElementById('homeIntro'); hi.innerHTML = logContentToHtml(state.homeIntro || ''); markHighlights(hi); }
  { const h = document.getElementById('homeHandle'); if(h) h.innerText = state.homeHandle || ''; }
  { const n = document.getElementById('homeDockNote'); if(n){ n.innerHTML = logContentToHtml(state.homeDockNote || ''); markHighlights(n); } }
  renderNavSubs();
  renderPortalSub();
  renderCards();
  renderPairPosts();
  renderOcPosts();
  renderArchive();
  renderStickers();
  /* 저장된 그림자 설정을 화면과 체크칸에 맞춥니다 (renderStickers 는 화면만 봅니다) */
  applyStickerShadow();
  safely('팝업 모양', applyWgDesign);   // 작게 한 단추를 모으는 자리가 이 값을 봅니다 — 위젯보다 먼저
  safely('디자인 칸', renderDesignPane);
  renderWidgets();
  applyCursors();
  applyCursorFx();
  applyNavNames();
  applyShowStorage();
  safely('겉모습', applyLookCfg);
  renderSettingPanes();
  renderBuiltinWidgets();
  applyEditMode();
}

/* ============================================================
   THUMBNAIL DOWNSCALE CACHE
   원본은 830~1800px인데 갤러리 썸네일 박스는 124px, 프로필은 144px이다.
   브라우저는 이런 큰 배율(5~7배)의 축소를 한 번에 처리하면서 단순 필터를 써
   계단 현상이 생긴다. 캔버스에서 2배씩 나눠 줄이면 픽셀이 평균화되어 매끄럽다.
   표시용으로만 쓰고 저장값(state)은 항상 원본을 유지한다.
   ============================================================ */
const thumbCache = new Map();   // src(원본 문자열 참조) -> Map(bucket -> 축소본)
const THUMB_BUCKET = 64;        // 캐시 항목이 무한정 늘지 않도록 목표 크기를 64px 단위로 묶는다

/* ---- 갤러리 단추의 두 얼굴 ----
   선택 단추는 평소 ✓, 선택 중에는 ✕ 입니다. 글자로 두었더니 넷(＋ ✓ ✕ 🗑)이
   서로 다른 서체에서 나와 — ＋ 만 Pretendard 에 있고 나머지는 기호 서체로
   넘어갑니다 — 크기도 높이도 제각각이었습니다. 같은 16x16 격자에 그린
   그림으로 바꾸면 넷이 저절로 같은 크기, 같은 자리에 앉습니다.
   (마크업 쪽 ＋ 와 🗑 도 같은 격자로 그려 두었습니다.) */
const GF_ICON_CHECK = '<svg class="gf-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.4 8.5 6.6 11.7 12.6 4.7"/></svg>';
const GF_ICON_CLOSE = '<svg class="gf-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.6 4.6 11.4 11.4M11.4 4.6 4.6 11.4"/></svg>';

function thumbRemember(src, bucket, val){
  if(thumbCache.size > 300) thumbCache.clear();   // 오래 보다가 무한정 쌓이는 것 방지
  let slot = thumbCache.get(src);
  if(!slot){ slot = new Map(); thumbCache.set(src, slot); }
  slot.set(bucket, val);   // null(=원본 사용)도 기억해야 확대/드래그 중 매번 다시 디코딩하지 않는다
  return val;
}

/* ---- 폰에서 썸네일이 까맣게 보이던 것 ----
   축소본은 캔버스에 그린 뒤 JPEG 로 굽습니다. **JPEG 에는 투명이 없어서, 아무것도
   안 그려진(전부 투명한) 캔버스를 구우면 새까만 그림이 나옵니다.**
   아이폰 사파리는 한 페이지가 쓸 수 있는 캔버스 메모리에 상한이 있고, 넘으면
   캔버스를 만들어 주긴 하되 그리기가 **조용히** 실패합니다(오류도 안 납니다).
   예전 코드는 절반씩 줄일 때마다 새 캔버스를 만들고 하나도 돌려주지 않아서
   (1800px 사진이면 첫 단계만 약 4MB), 갤러리 한 장에 사진 9~15장이 한꺼번에
   오면 금방 상한에 닿았습니다. 그렇게 나온 까만 축소본이 캐시에 남아 새로고침
   전까지 계속 까맣게 보였고, 누르면 뜨는 큰 사진은 원본이라 멀쩡했습니다.
   '보다 보면' 생기는 까닭도 이것입니다 — 메모리가 쌓여야 터집니다.

   고친 것 셋:
   1. 다 쓴 캔버스는 곧바로 돌려줍니다(freeCanvas — 폭·높이를 0 으로 두면 사파리가
      그 메모리를 즉시 놓습니다).
   2. 한 번에 두 장씩만 줄입니다(runThumbJob). 한꺼번에 살아 있는 캔버스 수가 줄어듭니다.
   3. 굽기 전에 **정말 그려졌는지 확인합니다**(thumbCanvasState). 비어 있으면 원본을
      쓰고, 그 실패는 캐시에 남기지 않아 다음에 다시 시도합니다. */
const THUMB_JOBS_MAX = 2;
let thumbJobsRunning = 0;
const thumbJobQueue = [];
function runThumbJob(job){
  return new Promise(resolve=>{
    thumbJobQueue.push({ job, resolve });
    pumpThumbJobs();
  });
}
function pumpThumbJobs(){
  while(thumbJobsRunning < THUMB_JOBS_MAX && thumbJobQueue.length){
    const next = thumbJobQueue.shift();
    thumbJobsRunning++;
    Promise.resolve().then(next.job).catch(()=> null).then(v=>{
      thumbJobsRunning--;
      next.resolve(v);
      pumpThumbJobs();
    });
  }
}
function freeCanvas(cv){ if(cv && cv.width !== undefined){ cv.width = 0; cv.height = 0; } }
/* 캔버스가 실제로 그려졌는지 봅니다. 사진은 어느 점이든 불투명(알파 255)입니다.
   · 'blank' — 전부 투명: 그리기가 조용히 실패한 것. 원본을 쓰고 기억하지 않습니다.
   · 'alpha' — 일부만 투명: 뚫린 그림(누끼 딴 그림 등). JPEG 로 구우면 뚫린 자리가
               까매지므로 원본을 씁니다(이건 매번 같으니 기억합니다).
   · 'ok'    — 굽습니다.
   16x16 으로 줄여 256 점만 봅니다. 불투명한 점끼리 섞으면 여전히 255 라,
   사진 가장자리 때문에 잘못 걸리는 일은 없습니다. */
function thumbCanvasState(cv){
  const probe = document.createElement('canvas');
  probe.width = 16; probe.height = 16;
  const pc = probe.getContext('2d');
  if(!pc){ freeCanvas(probe); return 'blank'; }
  let data;
  try{
    pc.drawImage(cv, 0, 0, 16, 16);
    data = pc.getImageData(0, 0, 16, 16).data;
  }catch(e){ freeCanvas(probe); return 'blank'; }
  freeCanvas(probe);
  let opaque = 0;
  for(let i = 3; i < data.length; i += 4){ if(data[i] === 255) opaque++; }
  if(opaque === 0) return 'blank';
  if(opaque < 256) return 'alpha';
  return 'ok';
}

/* ---- 화면에 그릴 축소본을 무엇으로 구울까 ----
   이 복사본은 **저장되지 않습니다** — 이번 방문 동안 메모리에만 있다가 사라지므로
   용량을 아낄 이유가 없고, 그만큼 화질을 넉넉히 줘도 저장 용량은 1바이트도 안 늘어납니다.
   WebP 가 되면 그쪽을 씁니다: 저장본이 이미 한 번 구워진 JPEG 이라 같은 자리에
   JPEG 를 한 번 더 겹치면 8x8 덩어리가 도드라집니다(연분홍처럼 색이 넓게 깔린
   그림에서 특히 — 주인이 '깨져 보인다'고 한 바로 그 자국입니다).
   WebP 를 못 굽는 브라우저에서만 예전처럼 JPEG 로 떨어집니다. */
let THUMB_MIME = null;
function thumbMime(){
  if(THUMB_MIME) return THUMB_MIME;
  try{
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    THUMB_MIME = c.toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
    freeCanvas(c);
  }catch(e){ THUMB_MIME = 'image/jpeg'; }
  return THUMB_MIME;
}
const THUMB_QUALITY = 0.94;

function downscaleThumb(src, wantPx){
  // 실제 필요한 픽셀 = 표시 폭 × 화면 배율, 여기에 창 크기 변화 대비 25% 여유
  const need = wantPx * (window.devicePixelRatio||1) * 1.25;
  const bucket = Math.max(THUMB_BUCKET, Math.ceil(need/THUMB_BUCKET)*THUMB_BUCKET);
  const per = thumbCache.get(src);
  if(per && per.has(bucket)) return Promise.resolve(per.get(bucket));
  return runThumbJob(()=> new Promise(resolve=>{
    /* 줄을 서 있는 사이에 같은 사진·같은 크기가 먼저 끝났을 수 있습니다 */
    const again = thumbCache.get(src);
    if(again && again.has(bucket)){ resolve(again.get(bucket)); return; }
    const img = new Image();
    const done = (v)=>{
      img.onload = img.onerror = null;
      img.removeAttribute('src');   // 풀어 둔 원본도 빨리 놓아 줍니다
      resolve(v);
    };
    img.onload = ()=>{
      let w = img.naturalWidth, h = img.naturalHeight;
      // 축소 폭이 크지 않으면 원본이 더 낫다
      if(Math.min(w,h) <= bucket*1.25){ done(thumbRemember(src, bucket, null)); return; }
      let cur = img, ok = true;
      const step = (tw,th)=>{
        const cv = document.createElement('canvas');
        cv.width = tw; cv.height = th;
        const cx = cv.getContext('2d');
        if(!cx){ freeCanvas(cv); ok = false; return; }
        cx.imageSmoothingEnabled = true;
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(cur, 0, 0, tw, th);
        if(cur !== img) freeCanvas(cur);   // 앞 단계 캔버스는 곧바로 돌려줍니다
        cur = cv; w = tw; h = th;
      };
      while(ok && Math.min(w,h)/2 >= bucket) step(Math.round(w/2), Math.round(h/2));
      const ratio = bucket/Math.min(w,h);
      if(ok && ratio < 1) step(Math.max(1,Math.round(w*ratio)), Math.max(1,Math.round(h*ratio)));
      /* remember 가 거짓이면 캐시에 남기지 않습니다 — 메모리가 모자라 실패한 것은
         나중에 다시 하면 되므로, 원본으로 한 번 넘기고 잊습니다. */
      const finish = (v, remember)=>{
        if(cur !== img) freeCanvas(cur);
        done(remember ? thumbRemember(src, bucket, v) : v);
      };
      if(!ok){ finish(null, false); return; }
      const state = thumbCanvasState(cur);
      if(state === 'blank'){ finish(null, false); return; }
      if(state === 'alpha'){ finish(null, true); return; }
      let out;
      try{ out = cur.toDataURL(thumbMime(), THUMB_QUALITY); }catch(e){ finish(null, true); return; }
      finish(out, true);
    };
    img.onerror = ()=> done(null);
    img.src = src;
  }));
}

/* 원본을 먼저 깔고, 축소본이 준비되면 교체한다(첫 렌더만 비동기, 이후 캐시 즉시 반영)
   boxPx를 생략하면 요소의 실제 폭을 재서 쓴다. 숨은 화면(다른 뷰/닫힌 모달)에서는
   폭이 0이라 판단할 수 없으므로 폭이 잡히는 시점까지만 짧게 다시 시도한다. */
let thumbToken = 0;
function applyThumbBg(el, src, boxPx){
  if(!src) return;
  /* 아직 안 받은 사진이면 자리만 두고, 도착하면 그때 칠한다 */
  const full = imgUrl(src);
  if(!full){ whenImgArrives(src, el, ()=> applyThumbBg(el, src, boxPx)); return; }
  /* 상자의 **긴 쪽**을 기준으로 재야 합니다. 배경이 background-size:cover 라
     서, 그림은 상자의 가로·세로 중 모자란 쪽을 채울 때까지 확대됩니다 —
     즉 실제로 필요한 픽셀은 폭이 아니라 '긴 변'만큼입니다.
     예전에는 폭(clientWidth)만 봤습니다. 칸이 가로로 길던 시절에는 그게 곧
     긴 변이라 문제가 없었는데, PROMPT 격자가 세로로 긴 칸(195x293)이 되면서
     195px 짜리 축소본을 293px 자리에 늘려 깔게 됐습니다. 정사각형·가로형
     원본만 흐릿하고 세로형은 멀쩡해 보이던 것이 이 때문입니다. */
  const px = boxPx || Math.max(el.clientWidth, el.clientHeight);
  if(!px){
    el._thumbTries = (el._thumbTries||0) + 1;
    if(el._thumbTries <= 20) setTimeout(()=>{ if(el.isConnected) applyThumbBg(el, src); }, 32);
    return;
  }
  el._thumbTries = 0;
  // dataset이 아니라 JS 속성 — data URL을 DOM 속성에 쓰면 안 된다
  el._thumbFor = full;
  const token = el._thumbToken = ++thumbToken;
  downscaleThumb(full, px).then(url=>{
    if(!el.isConnected) return;
    // 그 사이 다시 렌더/확대된 경우(늦게 도착한 이전 요청) 무시
    if(el._thumbFor !== full || el._thumbToken !== token) return;
    /* 축소본이 없으면(=원본이 이미 충분히 작으면) 원본을 그대로 깐다.
       예전에는 아무것도 하지 않아, 부르는 쪽이 미리 깔아두지 않은 자리는
       빈 칸으로 남았다 — 사진이 늦게 오는 지금은 그 경우가 실제로 생긴다. */
    el.style.backgroundImage = `url('${url || full}')`;
  });
}

/* ---- 목록 썸네일 위치 조정 (PAIR · OC · PROMPT 공용) ----
   선택 모드에서 ✥ 를 누르면 그 썸네일만 끌어서 보이는 자리를 옮깁니다.
   글 순서와는 상관없고, 저장되는 것은 item.thumbPos = {x,y} (% 단위)뿐입니다.
   갤러리 썸네일은 대상이 아닙니다. */
let panningThumbEl = null;
function thumbPosOf(item){
  if(!item.thumbPos || typeof item.thumbPos.x!=='number') item.thumbPos = { x:50, y:50 };
  return item.thumbPos;
}
function applyThumbPos(el, item){
  const pos = thumbPosOf(item);
  el.style.backgroundPosition = pos.x+'% '+pos.y+'%';
}
/* card: 카드 요소, imgEl: 배경을 그리는 요소, item: 글, save: 저장 함수 */
function addThumbPanControl(card, imgEl, item, save){
  if(!isLoggedIn || !imgEl) return;
  const btn=document.createElement('button');
  btn.type='button'; btn.className='thumb-pan-btn'; btn.title='이미지 위치 조정';
  btn.innerText='✥';
  btn.addEventListener('click', (e)=>{
    e.stopPropagation();
    const on = !card.classList.contains('thumb-panning');
    stopThumbPan();
    if(on){
      card.classList.add('thumb-panning');
      btn.classList.add('on');
      panningThumbEl = card;
    }
  });
  card.appendChild(btn);

  /* 조정 중에는 카드 클릭(선택 토글)이 아니라 끌기로 동작합니다 */
  let dragging=false, sx=0, sy=0, ox=50, oy=50;
  const down=(e)=>{
    if(!card.classList.contains('thumb-panning')) return;
    if(e.target.closest('.thumb-pan-btn')) return;
    e.preventDefault(); e.stopPropagation();
    const pos=thumbPosOf(item);
    dragging=true; sx=e.clientX; sy=e.clientY; ox=pos.x; oy=pos.y;
    try{ card.setPointerCapture(e.pointerId); }catch(_){}   // 캡처 실패는 무시(끌기는 그대로 동작)
  };
  const move=(e)=>{
    if(!dragging) return;
    const rect=imgEl.getBoundingClientRect();
    const pos=thumbPosOf(item);
    pos.x = clamp(ox - ((e.clientX-sx)/Math.max(1,rect.width))*100, 0, 100);
    pos.y = clamp(oy - ((e.clientY-sy)/Math.max(1,rect.height))*100, 0, 100);
    applyThumbPos(imgEl, item);
  };
  const up=async ()=>{ if(!dragging) return; dragging=false; await save(); };
  /* PROMPT 썸네일은 이미지 위에 '커서를 올리면 어두워지는 덮개'가 깔려 있어
     이미지 자체는 포인터를 받지 못합니다. 그래서 카드에 겁니다(거리 계산만
     이미지 칸 기준). PAIR·OC 도 같은 방식이라 동작이 통일됩니다. */
  card.addEventListener('pointerdown', down);
  card.addEventListener('pointermove', move);
  card.addEventListener('pointerup', up);
  card.addEventListener('pointercancel', up);
  /* 조정 중에는 카드 클릭이 선택 토글로 새지 않게 막습니다 */
  card.addEventListener('click', (e)=>{
    if(card.classList.contains('thumb-panning') && !e.target.closest('.thumb-pan-btn')){
      e.stopPropagation();
    }
  }, true);
}
function stopThumbPan(){
  document.querySelectorAll('.thumb-panning').forEach(el=> el.classList.remove('thumb-panning'));
  document.querySelectorAll('.thumb-pan-btn.on').forEach(el=> el.classList.remove('on'));
  panningThumbEl = null;
}

/* ============================================================
   REUSABLE ADJUSTABLE IMAGE COMPONENT
   ============================================================ */
/* 그림의 원래 가로세로 비를 기억해 둡니다 (칸을 꽉 채우는 배율 계산용) */
const imgRatioCache = new Map();
function imageRatio(src){
  if(!src) return Promise.resolve(null);
  if(imgRatioCache.has(src)) return Promise.resolve(imgRatioCache.get(src));
  return new Promise(res=>{
    const im=new Image();
    im.onload=()=>{ const r = im.naturalHeight ? im.naturalWidth/im.naturalHeight : null;
      imgRatioCache.set(src, r); res(r); };
    im.onerror=()=>{ imgRatioCache.set(src, null); res(null); };
    im.src=src;
  });
}
/* 확대 0(=100%)일 때 칸에 여백이 남지 않도록, 짧은 쪽을 기준으로 채우는 배율.
   background-size 를 '너비 %' 로 주고 있으므로 그 % 를 돌려줍니다. */
function coverPercent(container, src){
  const r = imgRatioCache.get(src);
  if(!r) return 100;
  const cw = container.clientWidth, ch = container.clientHeight;
  if(!cw || !ch) return 100;
  const boxRatio = cw/ch;
  return r > boxRatio ? (r/boxRatio)*100 : 100;
}

function createAdjustable(container, getObj, setObj, opts={}){
  /* **고칠 수 있는가**는 보통 '로그인했는가' 와 같지만, 위젯 안의 사진은
     WIDGET 화면을 보고 있을 때만 손뎀 수 있습니다(주인 지시). 그 판단을 부르는
     쪽이 넘겨 줍니다 — 안 넘기면 지금까지처럼 로그인 여부만 봅니다. */
  const canEdit = ()=> opts.canEdit ? !!opts.canEdit() : isLoggedIn;
  const layer = container.querySelector('.adj-layer');
  const emptyBtn = container.querySelector('.adj-empty');
  const changeBtn = container.querySelector('.adj-change');
  let dragging=false, startX,startY,startPX,startPY, panelEl=null;

  // 모달 안의 박스는 닫혀 있을 때 clientWidth가 0이라 어느 크기의 축소본이 필요한지 알 수 없다.
  // 폭이 잡히는 프레임까지만 짧게 다시 시도한다.
  // requestAnimationFrame은 탭이 백그라운드면 아예 실행되지 않으므로 setTimeout을 쓴다
  let thumbRetries = 0;
  function retryThumbWhenSized(){
    if(thumbRetries > 20) return;
    thumbRetries++;
    setTimeout(()=>{
      if(container.clientWidth) paint();
      else retryThumbWhenSized();
    }, 32);
  }

  function paint(){
    const o = getObj() || blankImg();
    /* 사진이 아직 안 왔으면 자리만 비워두고 기다립니다.
       확대·위치는 o 에 그대로 있으므로 도착하면 한 번에 제자리로 그려집니다. */
    const full = o.src ? imgUrl(o.src) : '';
    if(o.src && !full){
      layer.style.backgroundImage = '';
      layer.style.visibility = 'hidden';
      if(emptyBtn) emptyBtn.style.display='none';
      if(changeBtn) changeBtn.style.display = canEdit()?'flex':'none';
      whenImgArrives(o.src, container, paint);
      return;
    }
    if(o.src){
      layer.style.backgroundImage = `url(${full})`;
      /* 확대가 0(100%)일 때는 CSS 의 cover 에 맡깁니다 — % 로 계산하면
         칸 크기가 소수점일 때 1px 안팎이 모자라 한쪽에 흰 줄이 남습니다.
         확대한 뒤에만 '꽉 채우는 크기 x 배율' 로 키웁니다. */
      const scale = o.scale || 100;
      /* 사진을 넣을 때 적어둔 비율이 있으면 그대로 씁니다 —
         비율을 다시 재는 동안 확대 전 크기로 한 번 그려지는 것을 막습니다. */
      if(o.ratio && !imgRatioCache.has(full)) imgRatioCache.set(full, o.ratio);
      const known = imgRatioCache.has(full);
      if(!known){
        imageRatio(full).then(r=>{
          if(r && !o.ratio){ o.ratio = r; }   // 다음 번엔 기다리지 않도록 적어둡니다
          if(container.isConnected) paint();
        });
      }
      const cover = coverPercent(container, full);
      const useCover = (scale <= 100) || !known;
      const fill = cover * (scale/100);
      /* 확대해 둔 사진인데 비율을 아직 모르면, 잠깐 확대 안 된 크기로 그렸다가
         곧바로 커지는 것이 눈에 띕니다. 비율이 올 때까지 감춰 둡니다
         (사진은 이미 메모리에 있어 보통 한 프레임 안에 끝납니다). */
      layer.style.visibility = (scale > 100 && !known) ? 'hidden' : '';
      // background-size가 컨테이너 기준 %라서 축소본으로 바꿔도 확대/위치 값은 그대로 유효하다
      const needPx = (container.clientWidth||0) * (useCover ? cover/100 : fill/100);
      if(needPx){ thumbRetries = 0; applyThumbBg(layer, o.src, needPx); }
      else retryThumbWhenSized();
      layer.style.backgroundSize = useCover ? 'cover' : (fill.toFixed(2)+'% auto');
      layer.style.backgroundPosition = (o.x!=null?o.x:50)+'% '+(o.y!=null?o.y:50)+'%';
      if(emptyBtn) emptyBtn.style.display='none';
      if(changeBtn) changeBtn.style.display = canEdit()?'flex':'none';
    }else{
      layer.style.backgroundImage='';
      layer.style.visibility='';
      if(emptyBtn) emptyBtn.style.display = canEdit()?'flex':'none';
      if(changeBtn) changeBtn.style.display='none';
    }
  }

  function pickFile(autoAdjust){
    const input = document.createElement('input');
    input.type='file'; input.accept='image/*';
    input.onchange = async ()=>{
      const f = input.files[0]; if(!f) return;
      const url = await fileToDataUrl(f);
      // 비율을 미리 재 두면 다음에 열 때 확대 크기를 바로 잡을 수 있습니다
      const ratio = await imageRatio(url);
      const o = { src:url, scale:100, x:50, y:50, ratio: ratio || null };
      setObj(o); paint();
      if(autoAdjust) openPanel();
    };
    input.click();
  }

  function positionPanel(){
    if(!panelEl) return;
    const rect = container.getBoundingClientRect();
    panelEl.style.left = rect.left+'px';
    panelEl.style.top = (rect.bottom+6)+'px';
    panelEl.style.width = rect.width+'px';
  }

  function openPanel(){
    if(!canEdit()) return;
    const o = getObj();
    if(!o || !o.src) return;
    closePanel();
    container.classList.add('adjust-active');
    if(opts.onAdjustToggle) opts.onAdjustToggle(true);
    panelEl = document.createElement('div');
    panelEl.className='adj-panel adj-panel-floating';
    panelEl.innerHTML = `<input type="range" min="100" max="300" value="${o.scale||100}" class="adj-range"><button type="button" class="adj-done">완료</button>`;
    document.body.appendChild(panelEl);
    positionPanel();
    window.addEventListener('scroll', positionPanel, true);
    window.addEventListener('resize', positionPanel);
    panelEl.querySelector('.adj-range').addEventListener('input', (e)=>{
      const cur=getObj(); cur.scale=Number(e.target.value); setObj(cur); paint();
    });
    panelEl.querySelector('.adj-done').addEventListener('click',(e)=>{ e.stopPropagation(); closePanel(); });
  }
  function closePanel(){
    container.classList.remove('adjust-active');
    if(opts.onAdjustToggle) opts.onAdjustToggle(false);
    window.removeEventListener('scroll', positionPanel, true);
    window.removeEventListener('resize', positionPanel);
    if(panelEl){ panelEl.remove(); panelEl=null; }
  }

  container.addEventListener('dblclick', (e)=>{
    if(!canEdit()) return;
    e.stopPropagation(); e.preventDefault();
    if(container.classList.contains('adjust-active')) closePanel(); else openPanel();
  });
  layer.addEventListener('mousedown', (e)=>{
    if(!canEdit() || !container.classList.contains('adjust-active')) return;
    e.preventDefault(); dragging=true;
    const o=getObj(); startX=e.clientX; startY=e.clientY; startPX=o.x!=null?o.x:50; startPY=o.y!=null?o.y:50;
  });
  window.addEventListener('mousemove',(e)=>{
    if(!dragging) return;
    const rect = container.getBoundingClientRect();
    const dx=e.clientX-startX, dy=e.clientY-startY;
    const o=getObj();
    o.x = clamp(startPX-(dx/rect.width)*100,0,100);
    o.y = clamp(startPY-(dy/rect.height)*100,0,100);
    setObj(o); paint();
  });
  window.addEventListener('mouseup', ()=>{ dragging=false; });

  if(emptyBtn) emptyBtn.addEventListener('click',(e)=>{ e.stopPropagation(); pickFile(true); });
  if(changeBtn) changeBtn.addEventListener('click',(e)=>{ e.stopPropagation(); pickFile(true); });

  paint();
  return { paint };
}

/* ============================================================
   NAV
   ============================================================ */
/* 화면 올라오는 애니메이션 시간. style.css 의 .view.view-enter 와 같아야 합니다. */
const VIEW_ENTER_MS = 460;
let viewEnterTimer = null;
/* 메뉴를 옮길 때 화면을 바꾸는 유일한 통로입니다. 화면이 실제로 달라질 때만
   올라오는 애니메이션을 겁니다 — 같은 화면에서 카테고리만 고른 것까지 다시
   올리면 눈이 피곤합니다. */
/* ---- HOME 등장 (2026-12, 묶음 구성) ----
   순서(주인 지정): 낫표가 먼저 묶음을 두르고(PORTAL 과 같은 15px 간격) → 글자가 위에서
   아래로 쓸어내리듯 나타나고 → 배너 칸의 테두리가 그어지고 → 그 안에서 사진이 스르르
   나타나고 → 다 그려지면 낫표가 원래 자리(패널 모서리)로 돌아갑니다.
   글자·테두리·사진은 CSS(.hm.hm-intro)가 그리고, 여기서는 그 표시를 붙였다 떼고 낫표의
   목표(trimHoldEl)만 정합니다. HOME_INTRO_MS 는 CSS 의 마지막 지연 + 길이보다 조금 길게,
   HOME_TRIM_BACK_MS 는 그 뒤 낫표가 돌아가기 시작하는 때입니다. */
const HOME_INTRO_MS = 1600;
const HOME_TRIM_BACK_MS = 1650;
let homeIntroTimer = null, homeTrimTimer = null;
var trimHoldEl = null;   // var: syncTrimToPortal 이 이 줄보다 먼저 불려도 멈추지 않게
function endHomeIntro(){
  clearTimeout(homeIntroTimer); clearTimeout(homeTrimTimer);
  document.getElementById('homeBundle')?.classList.remove('hm-intro');
  document.querySelector('.trim-marks')?.classList.remove('tm-intro');
  if(trimHoldEl){ trimHoldEl = null; if(typeof syncTrimToPortal === 'function') syncTrimToPortal(false); }
}
/* boot 은 사이트를 처음 열 때만 true 입니다. 낫표가 묶음 곁에서 그어져 패널 모서리로
   펼쳐지는 것은 그때 한 번뿐이고, 다른 메뉴에서 HOME 으로 돌아올 때는 낫표가 제자리에
   그대로 있고 묶음만 다시 그려집니다(주인 요청). */
function restartHomeIntro(boot){
  const hm = document.getElementById('homeBundle');
  if(!hm) return;
  /* hm-hold 는 '아직 아무것도 없음' 표시 — 어떤 길로 들어오든 반드시 뗍니다 */
  hm.classList.remove('hm-hold');
  /* 오른쪽 기둥에 옮겨 둔 묶음은 HOME 에 없습니다 — 처음 열 때 한 번만 그려지고, HOME 으로
     돌아올 때는 다시 그리지 않습니다(낫표도 두르지 않습니다) */
  const docked = !!hm.closest('#dockSide');
  if(docked && !boot) return;
  clearTimeout(homeIntroTimer); clearTimeout(homeTrimTimer);
  hm.classList.remove('hm-intro');
  void hm.offsetWidth;          // 같은 애니메이션을 다시 걸려면 한 번 끊어야 합니다
  hm.classList.add('hm-intro');
  /* 낫표는 꼭짓점에서 뻗어 그어집니다(.trim-marks.tm-intro) — 처음 열 때만 */
  const tmk = boot ? document.querySelector('.trim-marks') : null;
  if(tmk){ tmk.classList.remove('tm-intro'); void tmk.offsetWidth; tmk.classList.add('tm-intro'); }
  homeIntroTimer = setTimeout(()=>{ hm.classList.remove('hm-intro'); tmk && tmk.classList.remove('tm-intro'); }, HOME_INTRO_MS);
  /* 수족관은 테두리가 다 그어질 무렵 파편이 흩어진 자리에서 모여들며 나타납니다(css 는 1.02s 에 드러냄) */
  clearTimeout(restartHomeIntro._burst);
  restartHomeIntro._burst = setTimeout(()=>{ if(window.HomeScene && HomeScene.burst) HomeScene.burst(); }, 960);
  /* 낫표는 PC 에서만 보입니다(폰은 감춤) */
  if(boot && !docked && !isMobileWidth() && typeof syncTrimToPortal === 'function'){
    trimHoldEl = hm;
    syncTrimToPortal(true);
    homeTrimTimer = setTimeout(()=>{ trimHoldEl = null; syncTrimToPortal(false); }, HOME_TRIM_BACK_MS);
  }
}

/* ---- HOME 에서 나갈 때 ----
   들어올 때의 순서를 거꾸로(사진이 흐려지고 → 테두리가 되감기고 → 글자가 아래에서부터
   걷힘, 낫표는 제외) 보여 준 뒤에 새 화면이 평소처럼 떠오릅니다(주인 요청).
   화면 전환 자체는 그 자리에서 일어나야 합니다 — 뒤따르는 코드(목록 그리기·줄 수
   재기·주소 쓰기)가 새 화면이 켜져 있다고 믿고 움직이기 때문입니다. 그래서 HOME 묶음의
   **복제본**을 .main 위 같은 자리에 띄워 그것만 되감고, 새 화면은 그동안 자리는 잡되
   보이지 않게(.view-wait) 둡니다. 복제본에서는 id 를 모두 지워 같은 이름이 둘이 되지 않게 합니다. */
const HOME_OUTRO_MS = 660;   // css .hm.hm-outro 의 마지막(.3s 지연 + .32s)보다 조금 길게
let homeOutroTimer = null, homeOutroGhost = null;
function clearHomeOutro(){
  clearTimeout(homeOutroTimer);
  if(homeOutroGhost){ homeOutroGhost.remove(); homeOutroGhost = null; }
  document.querySelectorAll('.view.view-wait').forEach(v=> v.classList.remove('view-wait'));
}
function makeHomeGhost(){
  const hm = document.getElementById('homeBundle');
  const main = document.querySelector('.main');
  if(!hm || !main || !hm.offsetWidth || hm.classList.contains('hm-hold')) return null;
  if(!hm.closest('#view-home')) return null;   // 오른쪽 기둥에 있으면 HOME 을 떠나도 그대로 보입니다
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  if(typeof rtBootUp === 'function' && rtBootUp()) return null;   // 주소로 바로 들어오는 중(막이 덮고 있음)
  const z = uiScale(), mr = main.getBoundingClientRect(), r = hm.getBoundingClientRect();
  const g = hm.cloneNode(true);
  g.removeAttribute('id');
  g.querySelectorAll('[id]').forEach(e=> e.removeAttribute('id'));
  g.querySelectorAll('.login-sheet, [data-editonly]').forEach(e=> e.remove());
  const ti = g.querySelector('.intro-sitename'), oi = hm.querySelector('.intro-sitename');
  if(ti && oi) ti.value = oi.value;     // 복제는 입력칸의 '지금 값'을 가져오지 않습니다
  /* 수족관 캔버스도 복제하면 빈 판이 됩니다 — 지금 그려진 그림을 옮겨 그립니다 */
  const oc = hm.querySelector('canvas.hm-aq'), gc = g.querySelector('canvas.hm-aq');
  if(oc && gc){ try{ gc.width = oc.width; gc.height = oc.height; gc.getContext('2d').drawImage(oc, 0, 0); }catch(_){} }
  g.classList.remove('hm-intro', 'hm-hold');
  g.classList.add('hm-ghost', 'hm-outro');
  g.style.cssText = 'position:absolute;margin:0;z-index:15;pointer-events:none;'
    + 'left:' + ((r.left - mr.left) / z + main.scrollLeft) + 'px;'
    + 'top:' + ((r.top - mr.top) / z + main.scrollTop) + 'px;'
    + 'width:' + (r.width / z) + 'px;';
  main.appendChild(g);
  return g;
}

/* ---- HOME 묶음 옮기기 (오른쪽 기둥, 2026-12-02) ----
   바코드 끝의 ↗(#homeDockBtn)를 누르면 묶음 전체가 창 오른쪽의 기둥(#dockSide)으로 옮겨
   가 사이드바처럼 모든 메뉴에서 보입니다. 같은 단추(↙ 로 돌아 있음)를 다시 누르면 돌아옵니다.
   방문자도 누를 수 있고 이 기기에만 기억됩니다(localStorage 'homeDock') — 파이어스토어에
   쓰지 않으므로 다른 사람의 화면은 바뀌지 않습니다. PC(1101px 이상)에서만 됩니다.
   순서(주인 지정): 옮길 때는 묶음이 오른쪽으로 미끄러지며 창이 왼쪽으로 물러나고(.6s),
   그다음 배너가 위아래로 늘어나 타이틀은 HOME 줄, 아래 글은 MENU 줄까지 갑니다(.5s).
   돌려놓을 때는 거꾸로 배너가 먼저 줄고 그다음 묶음이 돌아옵니다.
   묶음 이동은 FLIP 입니다: 기둥은 창과 함께 움직이므로, 창이 움직이기 '시작하는' 순간의
   기둥 속 자리에서 원래 자리까지의 차이를 transform 으로 주고 창과 같은 곡선·같은 시간에
   0 으로 풀면 화면 위에서는 원래 자리에서 새 자리로 곧게 갑니다.
   DOCK_MOVE_MS 는 css 의 .app-window / .trim-marks 전환 .6s 와 짝입니다. */
const DOCK_MOVE_MS = 600, DOCK_GROW_MS = 500;
const DOCK_EASE = 'cubic-bezier(.4,0,.2,1)';
const DOCK_MQ = '(min-width:1101px)';
let homeDockBusy = false;
function homeDockWanted(){ try{ return localStorage.getItem('homeDock') === '1'; }catch(_){ return false; } }
function homeDockAllowed(){ return matchMedia(DOCK_MQ).matches; }
function homeIsDocked(){ return !!document.getElementById('homeBundle')?.closest('#dockSide'); }
function syncHomeDockBtn(){
  const b = document.getElementById('homeDockBtn');
  if(!b) return;
  const on = homeIsDocked();
  b.title = on ? 'HOME 으로 돌려놓기' : '오른쪽으로 옮기기';
  b.setAttribute('aria-pressed', on ? 'true' : 'false');
}
/* 화살표 방향(↗ / ↙)은 단추의 .turned 로 돌립니다(css 가 .45s 동안 돌림).
   **묶음을 다른 자리로 옮긴(appendChild) 뒤에** 걸어야 합니다 — 요소를 옮기면 진행 중이던
   전환이 끊겨, 옮기기 전에 걸면 돌지 않고 띡 바뀝니다(주인 지적). */
function turnHomeDockArrow(on){
  const b = document.getElementById('homeDockBtn');
  if(!b) return;
  void b.offsetWidth;
  b.classList.toggle('turned', on);
}
/* 움직임 없이 바로 놓습니다 — 처음 열 때, 화면 폭이 기준선을 넘나들 때 */
function placeHomeDockNow(on){
  const hm = document.getElementById('homeBundle');
  const dock = document.getElementById('dockSide');
  const page = document.getElementById('home-intro-page');
  if(!hm || !dock || !page) return;
  const root = document.documentElement;
  root.classList.add('dock-instant');
  root.classList.toggle('hm-docked', on);
  hm.style.transform = ''; hm.style.transition = ''; hm.style.opacity = '';
  if(on){ dock.appendChild(hm); hm.classList.add('hm-full'); }
  else { page.appendChild(hm); hm.classList.remove('hm-full'); }
  document.getElementById('homeDockBtn')?.classList.toggle('turned', on);
  /* 가운데 글은 데이터가 온 뒤에만 보입니다(그 전에는 revealAfterLoad 가 엽니다) */
  if(!hm.classList.contains('hm-hold')) document.getElementById('homeDockNote')?.classList.remove('hdn-off');
  /* 처음 열 때는 설정(lookCfg)이 아직 준비되지 않았을 수 있어 실패해도 넘어갑니다 */
  try{ fitHomeBundle(); }catch(_){ hm.style.width = ''; }
  void hm.offsetWidth;
  root.classList.remove('dock-instant');
  syncHomeDockBtn();
}
/* 배너 칸의 높이만 늘이거나 줄입니다(가로폭은 그대로) */
function dockGrowFrame(hm, expand){
  return new Promise(res=>{
    const fr = hm.querySelector('.hm-frame');
    if(!fr){ hm.classList.toggle('hm-full', expand); res(); return; }
    const h0 = fr.offsetHeight;
    hm.classList.toggle('hm-full', expand);
    const h1 = fr.offsetHeight;
    fr.style.flex = 'none'; fr.style.aspectRatio = 'auto'; fr.style.height = h0 + 'px';
    void fr.offsetWidth;
    fr.style.transition = `height ${DOCK_GROW_MS}ms ${DOCK_EASE}`;
    fr.style.height = h1 + 'px';
    setTimeout(()=>{
      ['flex', 'aspectRatio', 'height', 'transition'].forEach(k=> fr.style[k] = '');
      res();
    }, DOCK_GROW_MS + 20);
  });
}
/* ---- 묶음 이동: 그림을 늘리지 않고 진짜 폭으로 ----
   처음에는 transform 의 scale 로 크기를 맞췄는데, 그러면 이동하는 동안 글자가 '그림'으로
   늘었다 줄었다 하다가 멈추는 순간 진짜 크기의 글자로 바뀌며 툭 튀었습니다(주인 지적).
   지금은 프레임마다 묶음의 **진짜 폭**(style.width)을 정하고 — 묶음 안 크기는 모두 폭 비례(cqw)라
   글자가 그 자리에서 제 크기로 다시 그려집니다 — 그 폭에서 묶음이 놓이는 자리를 잰 뒤,
   화면 위 목표 지점(출발 → 도착을 곧게 잇는 선)과의 차이만 translate 로 메웁니다.
   창은 CSS 전환(.6s)으로 움직이고 있어도 매번 재므로 상관없습니다.
   도착 자리(F)는 시작 전에 전환을 끈 채 최종 상태를 한 번 만들어 재고 되돌려서 얻습니다. */
function cubicBezier(x1, y1, x2, y2){
  return function(x){
    if(x <= 0) return 0;
    if(x >= 1) return 1;
    let t = x;
    for(let i = 0; i < 8; i++){
      const mt = 1 - t;
      const cx = 3 * x1 * t * mt * mt + 3 * x2 * t * t * mt + t * t * t - x;
      if(Math.abs(cx) < 1e-5) break;
      const d = 3 * x1 * mt * mt + 6 * (x2 - x1) * t * mt + 3 * (1 - x2) * t * t;
      t = Math.min(1, Math.max(0, t - cx / (d || 1e-6)));
    }
    const mt = 1 - t;
    return 3 * y1 * t * mt * mt + 3 * y2 * t * t * mt + t * t * t;
  };
}
const dockEase = cubicBezier(.4, 0, .2, 1);    // DOCK_EASE 와 같은 곡선
function dockGlide(hm, r0, F){
  return new Promise(res=>{
    const z = uiScale();
    const w0 = r0.width / z, w1 = F.width / z;
    const win = document.querySelector('.app-window');
    const t0 = performance.now();
    let done = false;
    hm.style.transition = 'none';
    hm.style.transformOrigin = '0 0';
    const place = (e)=>{
      hm.style.transform = 'none';
      hm.style.width = (w0 + (w1 - w0) * e).toFixed(2) + 'px';
      const nat = hm.getBoundingClientRect();
      const tx = r0.left + (F.left - r0.left) * e - nat.left;
      const ty = r0.top + (F.top - r0.top) * e - nat.top;
      hm.style.transform = `translate(${(tx / z).toFixed(2)}px, ${(ty / z).toFixed(2)}px)`;
    };
    const finish = ()=>{
      if(done) return;
      done = true;
      place(1);
      res();
    };
    const step = ()=>{
      if(done) return;
      const p = Math.min(1, (performance.now() - t0) / DOCK_MOVE_MS);
      place(dockEase(p));
      /* 창의 전환이 아직 남아 있으면 끝 자리에서 조금 더 붙잡아 둡니다(끝나자마자 놓으면 1px 튐) */
      if(p < 1 || (win && win.getAnimations().length && performance.now() - t0 < DOCK_MOVE_MS + 200)) requestAnimationFrame(step);
      else finish();
    };
    step();
    /* 배경 탭에서는 requestAnimationFrame 이 멈추므로 끝은 시계로도 보장합니다 */
    setTimeout(finish, DOCK_MOVE_MS + 260);
  });
}
/* 전환을 끈 채로 최종 상태를 만들어 재고(fn), 원래 상태로 되돌립니다(undo). 그사이 그려지지 않습니다. */
function dockMeasureEnd(fn, undo){
  const root = document.documentElement;
  root.classList.add('dock-instant');
  const r = fn();
  undo();
  void document.body.offsetWidth;
  root.classList.remove('dock-instant');
  void document.body.offsetWidth;
  return r;
}
/* 순서(주인 지정, 2026-12-03)
     옮길 때:    묶음 이동 → 배너 확장 → **빈 HOME 가운데 글**이 나타남
     돌려놓을 때: 가운데 글이 사라짐 → 배너 축소 → 제자리로 이동
   묶음 안의 글자(타이틀·소개글·로그인)는 내내 그대로 보입니다 — 한 번 그것까지 감췄다가
   주인이 '가운데 글'을 말한 것이었다고 바로잡았습니다. */
const DOCK_NOTE_MS = 280;      // css .hm-dock-note 의 opacity .28s 와 짝
function dockNote(show){
  const n = document.getElementById('homeDockNote');
  if(!n) return;
  void n.offsetWidth;
  n.classList.toggle('hdn-off', !show);
}
async function setHomeDock(on){
  if(homeDockBusy || on === homeIsDocked() || (on && !homeDockAllowed())) return;
  const hm = document.getElementById('homeBundle');
  const dock = document.getElementById('dockSide');
  const page = document.getElementById('home-intro-page');
  if(!hm || !dock || !page) return;
  try{ localStorage.setItem('homeDock', on ? '1' : '0'); }catch(_){}
  if(typeof endHomeIntro === 'function') endHomeIntro();
  closeLoginSheet(true);
  hidePfHmFmt();
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){ placeHomeDockNow(on); syncTrimToPortal(false); return; }
  homeDockBusy = true;
  const root = document.documentElement;
  const wait = ms=> new Promise(r=> setTimeout(r, ms));
  try{
    if(on){
      const r0 = hm.getBoundingClientRect();
      const onHome = !!hm.offsetWidth;
      document.getElementById('homeDockNote')?.classList.add('hdn-off');   // 확장이 끝난 뒤에 나타나도록 감춰 둡니다
      hm.classList.remove('hm-full');
      hm.style.width = '';
      dock.appendChild(hm);
      /* 도착 자리 — 창이 다 옮겨 간 뒤 기둥 안의 자리 */
      const F = dockMeasureEnd(()=>{ root.classList.add('hm-docked'); return hm.getBoundingClientRect(); },
                               ()=> root.classList.remove('hm-docked'));
      root.classList.add('hm-docked');      // 여기서 창이 움직이기 시작합니다
      turnHomeDockArrow(true);              // 1. 이동(화살표는 이동하며 돕니다)
      syncHomeDockBtn();
      if(onHome) await dockGlide(hm, r0, F);
      else{
        hm.style.opacity = '0'; void hm.offsetWidth;
        hm.style.transition = `opacity ${DOCK_MOVE_MS}ms ease`; hm.style.opacity = '';
        await wait(DOCK_MOVE_MS);
      }
      hm.style.transition = ''; hm.style.transform = ''; hm.style.width = '';
      await dockGrowFrame(hm, true);       // 2. 확장
      dockNote(true);                      // 3. 가운데 글 나타남
      await wait(DOCK_NOTE_MS + 20);
    }else{
      syncHomeDockBtn();
      turnHomeDockArrow(false);
      dockNote(false);                     // 1. 가운데 글 사라짐
      if(document.getElementById('view-home')?.classList.contains('active')) await wait(DOCK_NOTE_MS + 20);
      await dockGrowFrame(hm, false);      // 2. 축소
      /* 3. 제자리로. 돌아가는 동안에도 묶음은 **기둥 안에 둔 채** 날아갑니다 — 먼저 HOME 에 넣으면
         HOME 의 스크롤 상자(.main)가 상자 밖에 있는 동안 묶음을 잘라 내서 사라졌다 나타나 보였습니다.
         기둥은 .dock-leaving 으로 이동이 끝날 때까지 보이게 둡니다. 도착 자리는 묶음을 HOME 에
         넣고 창도 제자리로 돌린 최종 상태에서 잽니다. */
      const rD = hm.getBoundingClientRect();
      const F = dockMeasureEnd(()=>{
        root.classList.remove('hm-docked');
        page.appendChild(hm);
        fitHomeBundle();
        return hm.getBoundingClientRect();
      }, ()=>{
        dock.appendChild(hm);
        hm.style.width = '';
        root.classList.add('hm-docked');
      });
      root.classList.add('dock-leaving');
      root.classList.remove('hm-docked');   // 여기서 창이 돌아가기 시작합니다
      syncHomeDockBtn();
      if(F.width && rD.width) await dockGlide(hm, rD, F);
      else{
        /* 다른 메뉴에 있으면 HOME 이 안 보이므로 기둥에서 스르르 사라지고 HOME 에 놓입니다 */
        hm.style.transition = `opacity ${DOCK_MOVE_MS}ms ease`;
        hm.style.opacity = '0';
        await wait(DOCK_MOVE_MS);
      }
      hm.style.transition = 'none';
      page.appendChild(hm);
      hm.style.transform = ''; hm.style.opacity = ''; hm.style.width = '';
      root.classList.remove('dock-leaving');
      fitHomeBundle();
      void hm.offsetWidth;
      hm.style.transition = '';
    }
  }finally{
    homeDockBusy = false;
    syncHomeDockBtn();
    syncTrimToPortal(false);
  }
}
function hidePfHmFmt(){ document.getElementById('hmFmt')?.classList.remove('show'); }
(function initHomeDock(){
  const btn = document.getElementById('homeDockBtn');
  if(!btn) return;
  btn.addEventListener('click', e=>{ e.stopPropagation(); setHomeDock(!homeIsDocked()); });
  if(homeDockWanted() && homeDockAllowed()) placeHomeDockNow(true);
  syncHomeDockBtn();
  /* 화면 폭이 기준선을 넘나들면 움직임 없이 다시 놓습니다(좁은 화면에서는 늘 HOME 에) */
  matchMedia(DOCK_MQ).addEventListener('change', ()=>{
    if(homeDockBusy) return;
    const want = homeDockWanted() && homeDockAllowed();
    if(want !== homeIsDocked()) placeHomeDockNow(want);
  });
  /* 빈 HOME 의 짧은 글 — 줄바꿈 됨, Esc 는 되돌림, 떠날 때 저장(편집 모드만) */
  const note = document.getElementById('homeDockNote');
  if(note){
    note.addEventListener('keydown', e=>{
      if(e.key === 'Escape'){ note.innerHTML = logContentToHtml(state.homeDockNote || ''); note.blur(); }
    });
    /* 소개글처럼 꾸밈(굵게·색·형광펜)을 담으려고 HTML 로 저장합니다 — 꾸미기 막대(#hmFmt)를 함께 씁니다 */
    note.addEventListener('blur', ()=>{
      if(!isLoggedIn) return;
      const html = note.innerText.trim() ? note.innerHTML : '';
      if(!html) note.innerHTML = '';
      if(html === (state.homeDockNote || '')) return;
      state.homeDockNote = html;
      storageSet('homeDockNote', html);
    });
  }
})();

function activateView(view){
  const el = document.getElementById('view-' + view);
  if(!el) return;
  clearHomeOutro();
  const leavingHome = view !== 'home' && !!document.getElementById('view-home')?.classList.contains('active');
  const ghost = leavingHome ? makeHomeGhost() : null;
  clearScrollLive();   // 보이던 막대를 다음 화면까지 끌고 가지 않습니다
  /* 상세 화면에서 다른 곳으로 옮기면 '상세를 보고 있다' 표시를 지웁니다 —
     사이드바에서 PAIR 을 다시 누르는 것도 이 길로 들어옵니다. */
  if(view !== 'pair-detail' && view !== 'oc-detail'){
    delete document.body.dataset.detail;
    /* 상세 위에 얹혀 있던 LOG 글 화면도 같이 걷습니다 —
       그냥 두면 다음에 상세를 열 때 글이 펼쳐진 채로 나옵니다. */
    if(typeof logDetailOpen === 'function' && logDetailOpen()) closeLogDetail();
  }
  /* **화면을 옮기면 고치던 중이던 것은 반드시 끝냅니다.** 묻는 것은 아래
     '사이드바' 규칙이 이미 했고, 여기까지 왔다는 것은 나가도 좋다는 뜻입니다.
     이 두 줄이 없어서 생긴 일: ARCHIVE 글을 고치던 중에 사이드바로 카테고리를
     옮기면 .arcd-editing 이 화면에 그대로 붙어 있어서, 그 다음에 **다른 글을
     열면 새 글의 읽기 내용 위에 앞 글의 편집기가 그대로 보였습니다** —
     '고치던 글이 뜬다'는 것이 이것입니다. 게다가 editingArcId 가 아직 앞 글을
     가리켜서, 그 자리에서 게시를 누르면 엉뚱한 글에 저장될 수 있었습니다. */
  if(view !== 'archive-detail' && typeof arcEditing === 'function' && arcEditing()) endArcEditing();
  const changed = !el.classList.contains('active');
  document.querySelectorAll('.view').forEach(v=> v.classList.remove('active', 'view-enter', 'view-fade'));
  el.classList.add('active');
  if(!changed){ if(ghost) ghost.remove(); return; }
  /* 묶음을 오른쪽 기둥에 둔 동안의 HOME 은 가운데 글 하나뿐이라, 떠오르지 않고 제자리에서
     스르르 나타납니다(주인 요청) */
  const enterCls = (view === 'home' && typeof homeIsDocked === 'function' && homeIsDocked()) ? 'view-fade' : 'view-enter';
  const enter = ()=>{
    el.classList.add(enterCls);
    clearTimeout(viewEnterTimer);
    viewEnterTimer = setTimeout(()=> el.classList.remove(enterCls), VIEW_ENTER_MS);
  };
  if(ghost){
    homeOutroGhost = ghost;
    el.classList.add('view-wait');
    homeOutroTimer = setTimeout(()=>{
      clearHomeOutro();
      if(!el.classList.contains('active')) return;
      enter();
      /* 기다리는 동안 숨어서 지나가 버린 PORTAL 의 줄 떠오르기를 다시 겁니다 */
      if(view === 'portal' && typeof pfPlayEnter === 'function') pfPlayEnter();
    }, HOME_OUTRO_MS);
  }else enter();
  if(view === 'home') restartHomeIntro();
  else endHomeIntro();
}
/* 재단선은 화면이 바뀌는 모든 길(activateView)에서 맞춥니다 — PORTAL 이면 표로,
   아니면 제자리로. 함수가 뒤에 있어 typeof 로 확인합니다. */
const _activateViewBase = activateView;
activateView = function(view){
  const wasOn = !!document.getElementById('view-' + view)?.classList.contains('active');
  _activateViewBase(view);
  if(typeof syncTrimToPortal === 'function') syncTrimToPortal(false);
  /* PORTAL 에 새로 들어올 때만 성분표를 한 줄씩 떠올립니다(이미 보고 있으면 그대로) */
  if(view === 'portal' && !wasOn && typeof pfPlayEnter === 'function') pfPlayEnter();
};
/* ---- 성분표가 한 줄씩 떠오르기 ----
   표의 줄(제목·막대·사이트 줄·각주…)마다 --i 순번을 적고 .pf-enter 를 붙이면, CSS 가
   순번만큼 늦게 아래에서 떠오르게 합니다. 끝나면 timer 로 떼어 냅니다 — 다른 탭에서는
   animationend 가 오지 않을 수 있어서입니다. 줄이 많아도 전체가 너무 길어지지 않게
   간격을 줄여 끝을 약 0.9초 안에 맞춥니다. */
let pfEnterTimer = null;
function pfPlayEnter(){
  const box = document.getElementById('portalFacts');
  const inner = box && box.querySelector('.pf-in');
  if(!inner) return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const items = [];
  [...inner.children].forEach(el=>{
    if(el.classList.contains('pf-list')) [...el.children].forEach(r=>{ if(!r.classList.contains('pf-loose')) items.push(r); });
    else items.push(el);
  });
  const step = Math.min(45, 900 / Math.max(1, items.length));
  items.forEach((el, k)=> el.style.setProperty('--pf-d', Math.round(k * step) + 'ms'));
  box.classList.remove('pf-enter');
  void box.offsetWidth;
  box.classList.add('pf-enter');
  clearTimeout(pfEnterTimer);
  pfEnterTimer = setTimeout(()=> box.classList.remove('pf-enter'), Math.round(items.length * step) + 500);
}

const navItems = document.querySelectorAll('.nav-item');
const pairSub = document.getElementById('pairSub');
const ocSub = document.getElementById('ocSub');
const archiveSub = document.getElementById('archiveSub');
navItems.forEach(btn=>{
  btn.addEventListener('click', ()=>{
    if(!btn.dataset.view) return;
    navItems.forEach(b=>b.classList.remove('active')); btn.classList.add('active');
    activateView(btn.dataset.view);
    markCurrentView(btn.dataset.view);
    pairSub.classList.toggle('open', btn.dataset.view==='pair');
    ocSub.classList.toggle('open', btn.dataset.view==='oc');
    archiveSub.classList.toggle('open', btn.dataset.view==='archive');
    /* 큰 메뉴를 누르면 하위 카테고리는 늘 첫 항목으로 돌아갑니다 */
    if(btn.dataset.view==='pair'){
      currentPairFilter=defaultCatId(PAIR_CAT_NAV);
      pairPage=1;
      selectMode=false; selectedPairIds.clear();
      document.getElementById('selectPairBtn').innerText='선택';
      document.getElementById('pairSelectBar').style.display='none';
      PAIR_CAT_NAV.adding=false;
      PAIR_CAT_NAV.title(catTitle(PAIR_CAT_NAV, currentPairFilter));
      renderNavSub(PAIR_CAT_NAV);
      renderPairPosts();
    }
    if(btn.dataset.view==='oc'){
      currentOcFilter=defaultCatId(OC_CAT_NAV);
      ocPage=1; ocSelectMode=false; ocSelectedIds.clear();
      OC_CAT_NAV.adding=false;
      OC_CAT_NAV.title(catTitle(OC_CAT_NAV, currentOcFilter));
      renderNavSub(OC_CAT_NAV);
      renderOcPosts();
    }
    if(btn.dataset.view==='archive'){
      /* 큰 메뉴로 들어오면 SETTING › SIDEBAR 에서 고른 탭부터(기본 REVIEW) */
      currentArchiveCategory = archiveHomeCat();
      document.querySelectorAll('#archiveSub .nav-sub-item').forEach(b=>b.classList.toggle('active', b.dataset.archivesub===currentArchiveCategory));
      arcPage=1;
      arcUnblurred.clear();
      arcSelectedIds.clear();   // 카테고리를 옮기면 골라둔 것도 비웁니다
      renderArchive();
    }
  });
});

/* ------------------------------------------------------------
   PAIR · OC 세부 카테고리
   ------------------------------------------------------------
   사이드바의 '전체 / Ai chat / Dream' 같은 줄입니다. 편집 모드에서
   추가·이름 변경·삭제·순서 변경을 할 수 있어 고정 마크업이 아니라
   목록(state.pairCats / state.ocCats)을 보고 매번 그립니다.

   PAIR 와 OC 가 완전히 같은 코드를 쓰도록, 다른 점은 이 두 묶음에만
   모아 둡니다. 갤러리·LOG 를 host 로 공유하는 것과 같은 방식입니다.

   hasAll — 둘 다 맨 위에 '전체' 가 있습니다. OC 도 '전체' 를 갖게 되면서
   여러 카테고리·폴더의 글이 한 목록에 섞이므로, 잠긴 비밀 폴더의 글은
   가려서 보여줍니다(renderOcPosts 의 ocLockedFolderOf 참고).

   orphanOnCatDelete — 카테고리를 지울 때 그 안의 글을 카테고리 없이 남길지.
   PAIR 은 남깁니다('전체'에서 그대로 보이고, 같은 이름으로 다시 만들면
   되살아납니다). OC 는 안 됩니다 — 폴더 목록이 카테고리에 딸려 있어서
   (cat.folders) 카테고리 없는 글은 폴더를 못 찾습니다. 그래서 남는 카테고리
   하나로 옮기고, minCats:1 로 마지막 하나는 지울 수 없게 막습니다
   (catCtx() 의 canDelete 가 봅니다). */
const PAIR_CAT_NAV = {
  view: 'pair',
  hasAll: true,
  minCats: 0,
  orphanOnCatDelete: true,
  subEl: ()=> pairSub,
  cats: ()=> state.pairCats,
  setCats: (v)=>{ state.pairCats = v; },
  save: ()=> storageSet('pairCats', state.pairCats),
  posts: ()=> state.pairPosts,
  savePosts: ()=> storageSet('pairPosts', state.pairPosts),
  newId: ()=> 'pc'+Date.now(),
  newExtra: ()=> ({ folders: normalizeCatFolders(null, PAIR_DEFAULT_FOLDER) }),   // OC 와 같이 카테고리마다 폴더 목록
  /* 머리글의 앞머리는 **사이드바 이름과 같은 곳(navName)에서** 옵니다 — 글자를
     박아 두면 사이드바만 바뀌고 머리글은 그대로여서 둘이 어긋납니다. */
  title: (name)=>{ setTopTitle(document.getElementById('pairTitle'), navName('pair'), name); },
  get: ()=> currentPairFilter,
  set: (id)=>{ currentPairFilter = id; pairPage = 1; },
  moveBtns: ()=> document.getElementById('pairMoveBtns'),
  selected: ()=> selectedPairIds,
  rerender: ()=> renderPairPosts()
};
const OC_CAT_NAV = {
  view: 'oc',
  hasAll: true,
  minCats: 1,
  orphanOnCatDelete: false,
  subEl: ()=> ocSub,
  cats: ()=> state.ocCats,
  setCats: (v)=>{ state.ocCats = v; },
  save: ()=> storageSet('ocCats', state.ocCats),
  posts: ()=> state.ocPosts,
  savePosts: ()=> saveOc(),
  newId: ()=> 'occ'+Date.now(),
  newExtra: ()=> ({ folders: normalizeCatFolders(null, OC_DEFAULT_FOLDER) }),   // 카테고리마다 자기 폴더 목록을 갖습니다
  title: (name)=>{ setTopTitle(document.getElementById('ocTitle'), navName('oc'), name); },
  get: ()=> currentOcFilter,
  set: (id)=>{ currentOcFilter = id; ocPage = 1; },
  moveBtns: ()=> document.getElementById('ocMoveBtns'),
  selected: ()=> ocSelectedIds,
  rerender: ()=> renderOcPosts()
};

/* 모든 글을 보여주는 칸에 화면상 붙는 이름. 안쪽 id 는 'all' 그대로입니다 —
   저장된 글이 가리키는 값이 아니라 화면 표시용이라 여기만 바꾸면 됩니다. */
const ALL_CAT_LABEL = 'ALL';
function defaultCatId(nav){
  if(nav.hasAll) return 'all';
  return nav.cats()[0] ? nav.cats()[0].id : '';
}
/* 사이드바 제목·타이틀에 쓸 이름 */
function catTitle(nav, id){
  if(nav.hasAll && id==='all') return ALL_CAT_LABEL;
  return catName(nav.cats(), id) || (nav.hasAll ? ALL_CAT_LABEL : (nav.cats()[0] ? nav.cats()[0].name : ''));
}

let draggedCatId = null;

/* 지금 어느 큰 메뉴에 있는지 body 에 적어 둡니다.
   세부 카테고리의 '지금 여기' 표시(오렌지+굵게)는 이 값으로 걸립니다 —
   .active 클래스는 메뉴마다 따로 남아 있어서, 그것만으로 칠하면 다른 메뉴로
   옮긴 뒤에도 그 메뉴에서 마지막에 고른 카테고리가 계속 굵게 보입니다. */
function markCurrentView(view){
  document.body.dataset.view = view;
  /* 주소를 지금 화면에 맞춥니다. 화면을 바꾸는 길이 여럿이어도 body.dataset.view
     를 적는 자리는 여기 하나뿐이라, 주소도 여기 한 곳에서만 씁니다. */
  rtSync();
  /* 위젯은 WIDGET 화면에서만 고칠 수 있습니다 — 화면이 바뀐 지금 맞춥니다 */
  if(typeof syncWidgetEditing === 'function') syncWidgetEditing();
  /* 다른 메뉴로 옮기면 로그인 창은 접어 둡니다 — 돌아왔을 때 로그인 창이 아니라
     엽서가 보여야 합니다. 화면 밖에서 일어나는 일이라 되감기 없이 곧바로 닫습니다. */
  closeLoginSheet(true);
}

/* 화면만 그 메뉴로 전환합니다(고른 카테고리는 건드리지 않음) —
   '+' 로 새 카테고리를 추가하는 중에 다른 메뉴가 보이면 안 되므로 씁니다. */
function openNavSection(nav){
  navItems.forEach(b=>b.classList.remove('active'));
  document.querySelector(`.nav-item[data-view="${nav.view}"]`).classList.add('active');
  activateView(nav.view);
  markCurrentView(nav.view);
  [pairSub, ocSub, archiveSub].forEach(el=> el?.classList.toggle('open', el===nav.subEl()));
}

function renderNavSub(nav){
  const wrap = nav.subEl();
  if(!wrap) return;
  wrap.innerHTML = '';
  const cur = nav.get();

  const addItem = (id, name, fixed)=>{
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-sub-item' + (cur===id ? ' active' : '');
    btn.dataset.catid = id;
    btn.innerHTML = `<span class="ns-name">${escapeHtml(name)}</span>`
      + (fixed ? '' : `<span class="ns-edit" data-editonly title="이름 변경·삭제">✎</span>`);
    btn.addEventListener('click', (e)=>{
      e.stopPropagation();
      if(e.target.closest('.ns-edit')){
        if(!isLoggedIn) return;
        openFolderModal(catCtx(nav), nav.cats().find(c=>c.id===id));
        return;
      }
      selectNavSub(nav, id);
    });
    /* '전체'는 늘 맨 위에 있어야 하므로 끌 수 없습니다.
       draggable 만 켜두면 손가락 드래그는 initDragEngine 이 알아서 처리합니다. */
    if(!fixed && isLoggedIn){
      btn.draggable = true;
      btn.addEventListener('dragstart', ()=>{ draggedCatId = id; btn.classList.add('dragging'); });
      btn.addEventListener('dragend', async ()=>{
        btn.classList.remove('dragging');
        if(!draggedCatId) return;
        draggedCatId = null;
        await nav.save();
      });
      btn.addEventListener('dragover', (e)=>{
        if(!draggedCatId || draggedCatId===id) return;
        e.preventDefault();
        const list = nav.cats();
        const from = list.findIndex(c=>c.id===draggedCatId);
        const to   = list.findIndex(c=>c.id===id);
        if(from<0 || to<0) return;
        const play = flipByKey(wrap, '.nav-sub-item', 'catid');
        list.splice(to, 0, list.splice(from, 1)[0]);
        /* 지나가는 자리마다 실시간으로 밀려나게 합니다(갤러리와 같은 방식).
           다시 그리지 않고 요소만 옮기는 것이 중요합니다 — 끌고 있던 요소를
           지워버리면 dragend 가 오지 않아 순서가 저장되지 않습니다. */
        const dragEl = wrap.querySelector(`.nav-sub-item[data-catid="${draggedCatId}"]`);
        if(dragEl) wrap.insertBefore(dragEl, from < to ? btn.nextSibling : btn);
        play();
      });
    }
    wrap.appendChild(btn);
  };

  if(nav.hasAll) addItem('all', ALL_CAT_LABEL, true);
  nav.cats().forEach(c=> addItem(c.id, c.name, false));

  /* '+' 로 추가하는 중일 때만, 목록 맨 아래에 이름 입력 칸이 뜹니다.
     평소에는 아무 것도 없습니다 — 추가 버튼은 이제 PAIR/OC 메뉴 옆의 '＋' 뿐입니다. */
  if(nav.adding){
    const row = document.createElement('div');
    row.className = 'ns-add-row';
    row.setAttribute('data-editonly', '');
    row.innerHTML = `<input type="text" class="ns-add-input" placeholder="예: Ai chat">`
      + `<button type="button" class="ns-add-ok" title="추가">✓</button>`
      + `<button type="button" class="ns-add-cancel" title="취소">✕</button>`;
    const input = row.querySelector('.ns-add-input');
    const finishAdd = async ()=>{
      const name = input.value.trim();
      if(!name){ input.focus(); return; }
      const created = { id: nav.newId(), name, ...(nav.newExtra ? nav.newExtra() : {}) };
      nav.cats().push(created);
      nav.adding = false;
      await nav.save();
      nav.set(created.id);
      nav.title(created.name);
      renderNavSub(nav);
      nav.rerender();
    };
    const cancelAdd = ()=>{ nav.adding = false; renderNavSub(nav); };
    row.querySelector('.ns-add-ok').addEventListener('click', (e)=>{ e.stopPropagation(); finishAdd(); });
    row.querySelector('.ns-add-cancel').addEventListener('click', (e)=>{ e.stopPropagation(); cancelAdd(); });
    input.addEventListener('click', e=> e.stopPropagation());
    input.addEventListener('keydown', (e)=>{
      if(e.key==='Enter'){ e.preventDefault(); finishAdd(); }
      else if(e.key==='Escape'){ e.preventDefault(); cancelAdd(); }
    });
    wrap.appendChild(row);
  }

  renderMoveBtns(nav);
}
function renderNavSubs(){
  [PAIR_CAT_NAV, OC_CAT_NAV].forEach(nav=>{
    nav.title(catTitle(nav, nav.get()));
    renderNavSub(nav);
  });
}

/* PAIR/OC 라벨 옆 '＋' — 창을 띄우지 않고, 목록 하단에 입력 칸을 엽니다 */
function startAddCat(nav){
  if(!isLoggedIn) return;
  openNavSection(nav);
  nav.adding = true;
  renderNavSub(nav);
  setTimeout(()=>{ const inp = nav.subEl().querySelector('.ns-add-input'); if(inp) inp.focus(); }, 0);
}
/* [data-nav] 로 좁힙니다 — PORTAL 의 ＋ 도 같은 모양(.nav-cat-add)이지만
   카테고리가 아니라 사이트를 추가하므로 아래에서 따로 겁니다. */
document.querySelectorAll('.nav-cat-add[data-nav]').forEach(btn=>{
  btn.addEventListener('click', (e)=>{
    e.stopPropagation();
    startAddCat(btn.dataset.nav==='oc' ? OC_CAT_NAV : PAIR_CAT_NAV);
  });
});

/* ============================================================
   PORTAL — 다른 사이트로 나가는 문
   ------------------------------------------------------------
   사이드바 맨 아래 메뉴입니다. 다른 큰 메뉴와 **다른 점이 두 가지**입니다:
   화면을 바꾸지 않고(눌러도 보고 있던 화면 그대로, 목록만 펴집니다),
   항목을 누르면 새 탭으로 나갑니다. 편집 모드에서도 그대로 나갑니다 —
   새 탭이라 쓰던 글은 이 화면에 남아 있고, 그래서 '저장 안 됨' 도 묻지
   않습니다(위 .nav 가드에서 PORTAL 을 지나보냅니다).
   목록은 한 번에 하나만 펴 둡니다 — 사이드바가 길어져 스스로 스크롤이
   생기면 보기 나쁘기 때문입니다(주인 요청).
   저장은 SCALAR_KEYS 의 portalLinks 하나: [{id, name, url}].
   ============================================================ */
function normalizePortalLinks(list){
  if(!Array.isArray(list)) return [];
  return list.filter(x=> x && x.url).map(x=>({
    id: String(x.id || ('pl' + Date.now() + Math.random().toString(36).slice(2,6))),
    name: String(x.name || '').trim() || String(x.url),
    url: String(x.url),
    group: String(x.group || '')   // PORTAL 분류 id — 없으면 분류 밖
  }));
}
const portalRow = document.getElementById('portalRow');
let draggedPortalId = null;
let portalTarget = null;

function closeOtherNavSubs(){
  [pairSub, ocSub, archiveSub].forEach(el=> el?.classList.remove('open'));
}
/* 사이드바의 PORTAL 줄 + 성분표 — 이름은 예전 그대로 두어 부르는 곳(로드·편집 모드
   전환)을 건드리지 않습니다. 링크가 없으면 보는 사람에게는 빈 표일 뿐이라 줄째
   감춥니다. 편집 모드에서는 표 안의 ＋ 로 더해야 하므로 남깁니다. */
function renderPortalSub(){
  const links = state.portalLinks || [];
  if(portalRow) portalRow.style.display = (links.length > 0 || isLoggedIn) ? '' : 'none';
  renderPortalFacts();
}
/* 'Last updated' 에 적는 날 — 표의 다른 숫자처럼 짧게(26.11.29) */
function portalToday(){
  const d = new Date();
  const p2 = n=> String(n).padStart(2, '0');
  return p2(d.getFullYear() % 100) + '.' + p2(d.getMonth() + 1) + '.' + p2(d.getDate());
}
function savePortalLinks(){
  state.portalUpdated = portalToday();
  storageSet('portalUpdated', state.portalUpdated);
  return storageSet('portalLinks', state.portalLinks);
}

/* ============================================================
   PORTAL 성분표 — 영양성분표(Nutrition Facts)를 본뜬 목록
   ------------------------------------------------------------
   굵은 제목 → 1회 제공량 → 굵은 막대 → 'Amount Per Visit' / Sites 수 →
   중간 막대 → 'Link*' 머리 → 사이트 줄(이름 굵게 · ↗) → 굵은 막대 →
   Last updated → 각주. 테두리는 그리지 않습니다 — 재단선 넷이 꼭짓점을 잡습니다.
   편집 모드: 줄마다 ✎(이름·주소 창), 줄을 끌어 순서 바꾸기, 맨 아래 '＋ 사이트 추가'.
   ============================================================ */
const PF_ARROW = '<svg class="pf-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5"/></svg>';
const PF_PEN = '<svg class="pf-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M11.35 2.72a1.4 1.4 0 0 1 1.93 1.93l-8.33 8.33-2.67.73.73-2.67z"/></svg>';
const PF_X = '<svg class="pf-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
function normalizePortalGroups(list){
  if(!Array.isArray(list)) return [];
  return list.filter(g=> g && g.id).map(g=>({ id:String(g.id), name:String(g.name || '').trim() || 'GROUP' }));
}
function savePortalGroups(){ return storageSet('portalGroups', state.portalGroups); }
/* 분류가 없어진 사이트(지운 분류를 가리키던 것)는 분류 밖으로 읽습니다 */
function pfGroupOf(link){
  return (state.portalGroups || []).some(g=> g.id === link.group) ? link.group : '';
}
let draggedPortalGroupId = null;

/* ---- 성분표 그리기 ----
   분류(굵은 줄 + 오른쪽 사이트 수) 아래 그 분류의 사이트가 들여쓴 보통 굵기로 붙고,
   분류 없는 사이트는 맨 뒤에 굵은 한 줄로 섭니다(영양성분표의 'Protein' 처럼).
   편집 모드:
   · 사이트 줄을 끌어 다른 사이트 위에 놓으면 그 자리·그 분류로, 분류 줄 위에 놓으면
     그 분류의 맨 위로 갑니다. 끄는 동안 맨 아래에 '분류 밖으로' 칸이 나타납니다.
   · 분류 줄도 끌어 다른 분류 위에 놓으면 순서가 바뀝니다.
   · 'Link*' 줄 왼쪽의 ＋ 분류 로 새 분류, 분류 이름은 눌러서 바로 고칩니다, ✕ 는 분류만
     지우고 사이트는 분류 밖으로 내보냅니다.
   끄는 동안에는 상태를 바꾸고 다시 그립니다 — 끌기 엔진은 처음 잡은 요소에 dragend 를
   보내므로 그 요소가 문서에서 빠져도 처리기는 돕니다. 새로 그린 줄 가운데 끌고 있는 것은
   감춰(.pf-dragging) 빈자리로 보이게 합니다. */
function renderPortalFacts(){
  const box = document.getElementById('portalFacts');
  if(!box) return;
  const links = state.portalLinks || [];
  const groups = state.portalGroups || [];
  const n = links.length;
  box.innerHTML = `<div class="pf-in">
    <h2 class="pf-title">Portal Facts</h2>
    <div class="pf-line pf-serving"><span>Serving Size</span><b>1 click</b></div>
    <div class="pf-bar pf-bar-thick"></div>
    <div class="pf-line pf-small"><span>Amount Per Visit</span></div>
    <div class="pf-line pf-cal"><span><b>Sites</b> ${n}</span><span>Tabs per click 1</span></div>
    <div class="pf-bar pf-bar-mid"></div>
    <div class="pf-line pf-dv">${isLoggedIn ? '<button type="button" class="pf-gadd">＋ 분류</button>' : '<span></span>'}<b>Link*</b></div>
    <div class="pf-rule"></div>
    <div class="pf-list" id="pfList"></div>
    <div class="pf-bar pf-bar-thick"></div>
    <div class="pf-line pf-upd"><span>Made by</span><span class="pf-madeby"${isLoggedIn ? ' contenteditable="true" spellcheck="false"' : ''}>${escapeHtml(state.portalMadeBy || '@xngsuii')}</span></div>
    <div class="pf-rule"></div>
    <div class="pf-line pf-upd"><span>Last updated</span><span>${escapeHtml(state.portalUpdated || '—')}</span></div>
    <div class="pf-bar pf-bar-mid"></div>
    <p class="pf-note">*Links open in a new tab. Daily Values are based on a 2,000-click diet. Your daily values may be higher or lower depending on your curiosity.</p>
    <p class="pf-note">*Do we drift through the universe alone after we die?</p></div>`;
  /* Made by — 편집 모드에서 그 자리를 눌러 고칩니다(Enter 저장, Escape 되돌림) */
  const mb = box.querySelector('.pf-madeby');
  if(mb && isLoggedIn){
    mb.addEventListener('keydown', (e)=>{
      if(e.key === 'Enter'){ e.preventDefault(); mb.blur(); }
      if(e.key === 'Escape'){ mb.textContent = state.portalMadeBy || '@xngsuii'; mb.blur(); }
    });
    mb.addEventListener('blur', ()=>{
      const v = mb.textContent.trim();
      if(!v){ mb.textContent = state.portalMadeBy || '@xngsuii'; return; }
      if(v === (state.portalMadeBy || '@xngsuii')) return;
      state.portalMadeBy = v;
      storageSet('portalMadeBy', v);
    });
  }
  const list = box.querySelector('#pfList');

  const linkRow = (link, inGroup)=>{
    const row = document.createElement('div');
    row.className = 'pf-row' + (inGroup ? ' pf-sub' : '') + (link.id === draggedPortalId ? ' pf-dragging' : '');
    row.dataset.pfkey = 'l' + link.id;
    row.title = link.url;
    row.innerHTML = `<span class="pf-name">${escapeHtml(link.name)}</span>`
      + (isLoggedIn ? `<button type="button" class="pf-edit" title="이름·주소 수정">${PF_PEN}</button>` : '')
      + `<span class="pf-go">${PF_ARROW}</span>`;
    row.addEventListener('click', (e)=>{
      if(e.target.closest('.pf-edit')){ if(isLoggedIn) openPortalModal(link); return; }
      window.open(link.url, '_blank', 'noopener');   // noopener: 새 탭이 이 창을 못 건드리게
    });
    if(isLoggedIn){
      row.draggable = true;
      row.addEventListener('dragstart', ()=>{ draggedPortalId = link.id; draggedPortalGroupId = null; });
      row.addEventListener('dragend', pfDragEnd);
      row.addEventListener('dragover', (e)=>{
        if(!draggedPortalId || draggedPortalId === link.id) return;
        e.preventDefault();
        const r = row.getBoundingClientRect();
        pfMoveLink(pfGroupOf(link), link.id, (e.clientY - r.top) > r.height / 2);
      });
    }
    return row;
  };

  groups.forEach(g=>{
    const mine = links.filter(l=> pfGroupOf(l) === g.id);
    const head = document.createElement('div');
    head.className = 'pf-row pf-group' + (g.id === draggedPortalGroupId ? ' pf-dragging' : '');
    head.dataset.pfkey = 'g' + g.id;
    head.innerHTML = `<span class="pf-name pf-gname"${isLoggedIn ? ' contenteditable="true" spellcheck="false"' : ''}>${escapeHtml(g.name)}</span>`
      + `<span class="pf-count">${mine.length}</span>`
      + (isLoggedIn ? `<button type="button" class="pf-gdel" title="분류 지우기(사이트는 남습니다)">${PF_X}</button>` : '');
    if(isLoggedIn){
      const nm = head.querySelector('.pf-gname');
      nm.addEventListener('keydown', (e)=>{
        if(e.key === 'Enter'){ e.preventDefault(); nm.blur(); }
        if(e.key === 'Escape'){ nm.textContent = g.name; nm.blur(); }
      });
      nm.addEventListener('blur', ()=>{
        const v = nm.textContent.trim();
        if(!v){ nm.textContent = g.name; return; }
        if(v === g.name) return;
        g.name = v; savePortalGroups();
      });
      head.querySelector('.pf-gdel').addEventListener('click', async ()=>{
        state.portalGroups = state.portalGroups.filter(x=> x !== g);
        links.forEach(l=>{ if(l.group === g.id) l.group = ''; });
        savePortalGroups(); await savePortalLinks();
        renderPortalFacts();
      });
      /* 이름 칸에서 누른 것은 끌기가 아니라 글 고치기입니다 — 끌기 엔진은
         contenteditable 안의 누름을 지나보내므로 그대로 둡니다. */
      head.draggable = true;
      head.addEventListener('dragstart', ()=>{ draggedPortalGroupId = g.id; draggedPortalId = null; });
      head.addEventListener('dragend', pfDragEnd);
      head.addEventListener('dragover', (e)=>{
        if(draggedPortalId){ e.preventDefault(); pfMoveLink(g.id, null, false); return; }
        if(!draggedPortalGroupId || draggedPortalGroupId === g.id) return;
        e.preventDefault();
        const arr = state.portalGroups;
        const from = arr.findIndex(x=> x.id === draggedPortalGroupId);
        const to = arr.indexOf(g);
        if(from < 0 || to < 0) return;
        pfReorder(()=> arr.splice(to, 0, arr.splice(from, 1)[0]));
      });
    }
    list.appendChild(head);
    mine.forEach(l=> list.appendChild(linkRow(l, true)));
  });
  links.filter(l=> !pfGroupOf(l)).forEach(l=> list.appendChild(linkRow(l, false)));

  if(isLoggedIn){
    /* 끄는 동안에만 보이는 칸 — 분류 밖(맨 아래 굵은 줄)으로 꺼냅니다 */
    const loose = document.createElement('div');
    loose.className = 'pf-loose';
    loose.textContent = '여기에 놓으면 분류 밖으로';
    loose.addEventListener('dragover', (e)=>{
      if(!draggedPortalId) return;
      e.preventDefault();
      pfMoveLink('', null, true);
    });
    list.appendChild(loose);
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'pf-add';
    add.innerHTML = '<span>＋ 사이트 추가</span>';
    add.addEventListener('click', ()=> openPortalModal(null));
    list.appendChild(add);
    box.querySelector('.pf-gadd').addEventListener('click', ()=>{
      const g = { id:'pg' + Date.now(), name:'GROUP' };
      state.portalGroups.push(g);
      savePortalGroups();
      renderPortalFacts();
      /* 새 분류는 이름부터 고치게 이름 칸에 글자를 모두 골라 둡니다 */
      const nm = box.querySelector(`.pf-group[data-pfkey="g${g.id}"] .pf-gname`);
      if(nm){
        nm.focus({ preventScroll:true });
        const rg = document.createRange(); rg.selectNodeContents(nm);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(rg);
      }
    });
  }
  if(typeof syncTrimToPortal === 'function') syncTrimToPortal(false);
}
/* 순서·분류를 바꾸고 다시 그리면서 줄들이 제자리에서 미끄러지게 합니다(FLIP) */
function pfReorder(mutate){ pfLiveMove(mutate); }
/* 끌고 있는 사이트를 group 으로 옮기고, refId 가 있으면 그 줄의 앞(after 면 뒤)에,
   없으면 group 의 맨 위(after 면 맨 뒤)에 둡니다. 바뀐 게 없으면 그리지 않습니다. */
function pfMoveLink(group, refId, after){
  const arr = state.portalLinks;
  const cur = arr.find(x=> x.id === draggedPortalId);
  if(!cur) return;
  const rest = arr.filter(x=> x !== cur);
  let at;
  if(refId){
    at = rest.findIndex(x=> x.id === refId) + (after ? 1 : 0);
  }else{
    const members = rest.map((x, k)=> [x, k]).filter(([x])=> pfGroupOf(x) === group);
    if(members.length) at = after ? members[members.length - 1][1] + 1 : members[0][1];
    else at = after ? rest.length : 0;
  }
  const same = pfGroupOf(cur) === group && arr.indexOf(cur) === at;
  if(same) return;
  pfLiveMove(()=>{
    cur.group = group;
    rest.splice(at, 0, cur);
    state.portalLinks = rest;
  });
}
/* FLIP 을 다시 그리기와 함께 — 키(data-pfkey)가 같으면 새 요소로 이어 받습니다 */
function pfLiveMove(mutate){
  const list = document.getElementById('pfList');
  const before = new Map();
  if(list) list.querySelectorAll('.pf-row').forEach(el=> before.set(el.dataset.pfkey, el.getBoundingClientRect().top));
  mutate();
  renderPortalFacts();
  const list2 = document.getElementById('pfList');
  if(!list2) return;
  list2.querySelectorAll('.pf-row').forEach(el=>{
    const b = before.get(el.dataset.pfkey);
    if(b == null) return;
    const dy = b - el.getBoundingClientRect().top;
    if(!dy) return;
    el.style.transition = 'none';
    el.style.transform = `translateY(${dy}px)`;
    void el.offsetWidth;
    el.style.transition = 'transform .2s ease';
    el.style.transform = '';
  });
}
async function pfDragEnd(){
  const wasLink = !!draggedPortalId, wasGroup = !!draggedPortalGroupId;
  draggedPortalId = null; draggedPortalGroupId = null;
  if(wasGroup) savePortalGroups();
  if(wasLink || wasGroup){ await savePortalLinks(); }
  renderPortalFacts();
}

/* ---- 재단선(낫표)을 성분표 꼭짓점으로 ----
   PORTAL 화면에서는 표에 테두리가 없으므로, 패널 네 모서리의 재단선이 표의 네
   꼭짓점으로 미끄러져 와 붙습니다(ㄱ 의 꺾인 점 = 표의 꼭짓점). 떠나면 제자리로.
   움직임은 transform 으로만 줍니다 — left/right 를 섞어 쓰는 원래 자리를 건드리면
   전환이 걸리지 않습니다. 표 자리는 getBoundingClientRect 가 아니라 offset 으로
   잽니다: 화면이 들어올 때 20px 떠오르는 움직임(view-enter) 도중에 재면 그만큼
   어긋난 곳을 겨냥하기 때문입니다. 이동량은 정수로 반올림해 선이 번지지 않게 합니다. */
var PF_TRIM_GAP = 15;
var HM_TRIM_GAP = 26;   // HOME 묶음을 두를 때의 간격 — 성분표보다 넉넉하게(주인 요청)   // var: syncTrimToPortal 이 이 줄보다 먼저 불려도 TDZ 로 멈추지 않게
function syncTrimToPortal(instant){
  const marks = document.querySelectorAll('.trim-marks > i');
  if(!marks.length) return;
  /* HOME 등장 중에는 묶음(trimHoldEl)을, PORTAL 에서는 성분표를 두릅니다 */
  const holdEl = (typeof trimHoldEl !== 'undefined' && trimHoldEl && trimHoldEl.isConnected) ? trimHoldEl : null;
  const on = !isMobileWidth() && (!!holdEl || !!document.getElementById('view-portal')?.classList.contains('active'));
  const apply = (fn)=>{
    if(instant) marks.forEach(m=> m.style.transition = 'none');
    fn();
    if(instant){ void marks[0].offsetWidth; marks.forEach(m=> m.style.transition = ''); }
  };
  if(!on){ apply(()=> marks.forEach(m=> m.style.transform = '')); return; }
  const main = document.querySelector('.main');
  const view = document.getElementById('view-portal');
  const pf = holdEl || document.getElementById('portalFacts');
  if(!main || !view || !pf || !pf.offsetWidth) return;
  /* 표의 실제 자리(소수점까지) — 화면이 들어오며 떠오르는 중이면(view-enter) 그 이동만큼을
     빼서 멈춘 뒤의 자리를 겨냥합니다. offsetLeft 같은 정수 값은 반올림 때문에 좌우가
     1~2px 어긋나 쓰지 않습니다. */
  const pr = pf.getBoundingClientRect();
  let tx = 0, ty = 0;
  try{
    for(let el = pf; el && el !== main; el = el.parentElement){
      const t = getComputedStyle(el).transform;
      if(t && t !== 'none'){ const mx = new DOMMatrixReadOnly(t); tx += mx.m41; ty += mx.m42; }
    }
  }catch(_){}
  { const z = uiScale(); tx *= z; ty *= z; }   // 창이 zoom 으로 줄어 있으면 이동량도 그만큼 작게 보입니다
  const L = pr.left - tx, T = pr.top - ty;
  const R = pr.right - tx, B = pr.bottom - ty;
  /* 표와 낫표 사이 15px(30.5 는 너무 넓다는 주인 판단). */
  const G = holdEl ? HM_TRIM_GAP : PF_TRIM_GAP;
  /* 원래 자리는 transform 의 영향을 받지 않는 offset 으로 잽니다.
     예전에는 transform 을 잠깐 걷고 쟀다가 되돌렸는데, 그 '되돌림'이 전환을 끈 채로
     목표값을 다시 넣는 것이라 **움직이는 도중에 한 번 더 불리면 그 자리에서 목표로
     순간 이동**했습니다. 표를 그린 뒤·표 크기 관찰 등으로 들어오자마자 두세 번
     불리므로, 0.6초 움직임이 거의 보이지 않을 만큼 빨라 보였습니다(주인 지적).
     이제 목표가 같으면 아무것도 건드리지 않습니다. */
  const host = document.querySelector('.trim-marks').getBoundingClientRect();
  if(instant) marks.forEach(m=> m.style.transition = 'none');
  /* offsetLeft 는 정수로 반올림되어 양쪽이 1~2px 어긋났습니다 — 자리는 CSS 가 정한 대로
     (왼쪽 둘은 left 값, 오른쪽 둘은 상자 오른쪽 끝, 위·아래 끝) 소수점까지 다시 셉니다. */
  marks.forEach(m=>{
    const w = m.offsetWidth, h = m.offsetHeight;
    const isL = m.classList.contains('tm-tl') || m.classList.contains('tm-bl');
    const isT = m.classList.contains('tm-tl') || m.classList.contains('tm-tr');
    const left = isL ? host.left + parseFloat(getComputedStyle(m).left)
                     : host.right - (parseFloat(getComputedStyle(m).right) || 0) - w;   // 오른쪽 둘도 right 값을 따릅니다
    const top  = isT ? host.top : host.bottom - h;
    const r = { left, top, right: left + w, bottom: top + h };
    let dx, dy;
    if(m.classList.contains('tm-tl')){ dx = L - G - r.left;  dy = T - G - r.top; }
    else if(m.classList.contains('tm-tr')){ dx = R + G - r.right; dy = T - G - r.top; }
    else if(m.classList.contains('tm-bl')){ dx = L - G - r.left;  dy = B + G - r.bottom; }
    else { dx = R + G - r.right; dy = B + G - r.bottom; }
    const tf = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px)`;   // 반올림하면 양쪽 간격이 1px 씩 달라졌습니다
    if(m.style.transform !== tf) m.style.transform = tf;
  });
  if(instant){ void marks[0].offsetWidth; marks.forEach(m=> m.style.transition = ''); }
}
/* 표 높이는 이제 내용만큼이라(사이트를 더하거나 글꼴이 늦게 도착하면 달라집니다)
   표의 크기 변화도 지켜봅니다. */
if(window.ResizeObserver && document.getElementById('portalFacts')){
  new ResizeObserver(()=>{
    clearTimeout(syncTrimToPortal._r);
    syncTrimToPortal._r = setTimeout(()=> syncTrimToPortal(false), 30);
  }).observe(document.getElementById('portalFacts'));
}
window.addEventListener('resize', ()=>{
  clearTimeout(syncTrimToPortal._t);
  syncTrimToPortal._t = setTimeout(()=> syncTrimToPortal(true), 80);
});

function openPortalModal(link){
  portalTarget = link;
  document.getElementById('plHeading').innerText = link ? '사이트 수정' : '사이트 추가';
  document.getElementById('plName').value = link ? link.name : '';
  document.getElementById('plUrl').value  = link ? link.url  : '';
  document.getElementById('plError').style.display = 'none';
  document.getElementById('plDeleteBtn').style.display = link ? '' : 'none';
  openModal('modalPortal');
  setTimeout(()=>{ try{ document.getElementById('plName').focus(); }catch(_){} }, 30);
}
document.getElementById('plSaveBtn')?.addEventListener('click', async ()=>{
  if(!isLoggedIn) return;
  const name = document.getElementById('plName').value.trim();
  /* 주소 검사는 카드 링크와 같은 것을 씁니다 — http/https 만, 'naver.com' 처럼
     적으면 https:// 를 붙여 줍니다. */
  const url = normalizeCardLink(document.getElementById('plUrl').value);
  if(!url){ document.getElementById('plError').style.display = 'block'; return; }
  const link = portalTarget;
  portalTarget = null;
  closeModal('modalPortal');
  /* 창이 떠 있는 사이 지워졌으면 저장할 곳이 없습니다 */
  if(link && !state.portalLinks.includes(link)) return;
  if(link){ link.name = name || url; link.url = url; }
  else state.portalLinks.push({ id:'pl'+Date.now(), name: name || url, url, group:'' });
  const pr = savePortalLinks();
  renderPortalSub();
  await pr;
});
document.getElementById('plDeleteBtn')?.addEventListener('click', async ()=>{
  const link = portalTarget;
  portalTarget = null;
  closeModal('modalPortal');
  if(!link || !isLoggedIn) return;
  state.portalLinks = state.portalLinks.filter(x=> x!==link);
  const pr = savePortalLinks();
  renderPortalSub();
  await pr;
});
['plName','plUrl'].forEach(id=>{
  document.getElementById(id)?.addEventListener('keydown', (e)=>{
    if(e.key === 'Enter' && !e.isComposing){ e.preventDefault(); document.getElementById('plSaveBtn').click(); }
  });
});

/* 세부 카테고리를 골랐을 때 — 큰 메뉴를 눌러 들어온 것과 같은 모습이 되도록 맞춥니다 */
function selectNavSub(nav, id){
  nav.set(id);
  nav.title(catTitle(nav, id));
  openNavSection(nav);
  renderNavSub(nav);
  nav.rerender();
}

/* '○○로' / '○○으로' — 앞말 받침에 따라 조사를 고릅니다.
   분류 이름을 직접 지으실 수 있어서 문구를 고정해 둘 수가 없습니다.
   한글은 받침이 없거나 ㄹ 이면 '로', 그 밖에는 '으로'.
   영문·숫자는 소리 나는 대로 읽었을 때를 따릅니다(Dream→드림→'으로'). */
function particleRo(word){
  const ch = String(word||'').trim().slice(-1);
  if(!ch) return '로';
  const code = ch.charCodeAt(0);
  if(code >= 0xAC00 && code <= 0xD7A3){
    const jong = (code - 0xAC00) % 28;
    return (jong === 0 || jong === 8) ? '로' : '으로';   // 0 = 받침 없음, 8 = ㄹ
  }
  if(/[0-9]/.test(ch)) return '036'.includes(ch) ? '으로' : '로';   // 영·삼·육만 받침이 남습니다
  if(/[aeiouyrl]/i.test(ch)) return '로';
  return '으로';
}

/* 선택 줄의 '[ 분류 ]로 이동'
   예전에는 분류마다 단추를 하나씩 늘어놓았는데, 분류가 네댓 개만 되어도
   폰에서 두세 줄로 접혀 선택 줄이 통째로 부풀었습니다(주인 지적).
   고르개 하나에 모으고 '이동' 단추 하나로 옮깁니다.
   조사는 고른 이름에 맞춰 단추 글자가 '로 이동'/'으로 이동' 으로 바뀝니다. */
function renderMoveBtns(nav){
  const wrap = nav.moveBtns();
  if(!wrap) return;
  wrap.innerHTML = '';
  const move = async (toId)=>{
    const ids = nav.selected();
    if(ids.size===0) return;
    nav.posts().forEach(p=>{ if(ids.has(p.id)) p.type = toId; });
    await nav.savePosts();
    ids.clear();
    nav.rerender();
  };
  const opts = nav.cats().map(c=> ({ id:c.id, name:c.name }));
  /* PAIR 은 폴더가 카테고리에 딸려 있지 않아 글이 카테고리 없이 남을 수
     있습니다 — 그 자리로 되돌리는 항목도 목록에 넣습니다. */
  if(nav.orphanOnCatDelete && nav.cats().length) opts.push({ id:'', name:'카테고리 없음' });
  if(!opts.length) return;

  const sel = document.createElement('select');
  sel.className = 'pick-dd-src';
  sel.innerHTML = opts.map(o=>
    `<option value="${escapeHtml(o.id)}">${escapeHtml(o.name)}</option>`).join('');
  const go = document.createElement('button');
  go.type = 'button'; go.className = 'btn-ghost move-go';
  const syncGo = ()=>{
    const cur = opts.find(o=> o.id === sel.value);
    go.innerText = `${particleRo(cur ? cur.name : '')} 이동`;
  };
  sel.addEventListener('change', syncGo);
  go.addEventListener('click', ()=> move(sel.value));
  wrap.appendChild(sel);
  bindPickDD(sel);        // 숨은 <select> 바로 뒤에 우리 드롭다운을 그립니다
  wrap.appendChild(go);
  syncGo();
}

/* 카테고리 수정·삭제 창은 폴더 창을 그대로 씁니다 (비밀·흐림 항목만 숨김).
   추가는 이제 이 창을 쓰지 않으므로(목록 하단 입력 칸으로 대체) newFolder/onCreate 가 없습니다. */
function catCtx(nav){
  const countIn = (c)=> nav.posts().filter(p=> p.type===c.id).length;
  return {
    label: '카테고리',
    hideBlur: true,
    hideSecret: true,
    blurHint: '',
    getList: ()=> nav.cats(),
    canDelete: ()=> nav.cats().length > (nav.minCats || 0),
    deleteWarn: (c)=>{
      const n = countIn(c);
      if(nav.orphanOnCatDelete){
        return n>0
          ? `'${c.name}' 카테고리를 삭제합니다. 안에 있는 글 ${n}개는 지워지지 않고 카테고리 없이 남아 '${ALL_CAT_LABEL}'에서 볼 수 있습니다.`
          : `'${c.name}' 카테고리를 삭제합니다.`;
      }
      const fallback = nav.cats().find(x=>x.id!==c.id);
      return n>0
        ? `'${c.name}' 카테고리를 삭제합니다. 안에 있는 글 ${n}개는 '${fallback ? fallback.name : ''}' 카테고리로 옮겨집니다.`
        : `'${c.name}' 카테고리를 삭제합니다.`;
    },
    onDelete: async (c)=>{
      if(nav.orphanOnCatDelete){
        nav.setCats(nav.cats().filter(x=> x!==c));
        if(nav.get()===c.id) nav.set('all');
        /* 글의 type 은 일부러 지우지 않습니다 — 같은 이름으로 다시 만들 일이
           있어도 되살릴 수 있고, 지워진 id 를 가리키는 글은 '전체'에만 뜹니다. */
        return;
      }
      /* OC 는 폴더가 카테고리에 딸려 있어 글이 카테고리 없이 남으면 폴더를
         찾지 못하므로, 남는 카테고리 중 하나로 옮겨줍니다(폴더 삭제 때 '기본'
         폴더로 옮기는 것과 같은 방식). 그 카테고리의 폴더 목록도 함께
         사라지지만, 옮겨간 글은 ocFolderIdOf() 가 새 카테고리의 기본 폴더로
         알아서 되돌립니다. */
      const remaining = nav.cats().filter(x=> x!==c);
      const fallback = remaining[0];
      nav.posts().forEach(p=>{ if(p.type===c.id) p.type = fallback.id; });
      nav.setCats(remaining);
      if(nav.get()===c.id) nav.set(fallback.id);
      await nav.savePosts();
    },
    save: ()=> nav.save(),
    rerender: ()=>{
      nav.title(catTitle(nav, nav.get()));
      renderNavSub(nav);
      nav.rerender();
    }
  };
}
/* ARCHIVE 하위 분류를 고릅니다 — **목록 상태와 사이드바 표시만** 바꾸고 화면은
   옮기지 않습니다. 메뉴를 눌러 들어오는 길은 화면까지 옮겨야 하므로 그쪽에서
   따로 합니다. 글을 저장하면서 카테고리를 옮겼을 때도 이걸 불러, 뒤로 나갔을 때
   옮긴 쪽 목록이 보이게 합니다. */
function setArchiveCategory(cat){
  currentArchiveCategory = cat;
  arcPage = 1;
  arcUnblurred.clear();
  arcSelectedIds.clear();   // 카테고리를 옮기면 골라둔 것도 비웁니다
  document.querySelectorAll('#archiveSub .nav-sub-item').forEach(b=>
    b.classList.toggle('active', b.dataset.archivesub === cat));
}
/* 사이드바에서 ARCHIVE 하위 분류를 누른 것과 **똑같이** 그 분류로 들어갑니다 —
   목록 상태(setArchiveCategory)와 화면, 사이드바 표시까지 한 번에. ✦ MENU 의
   WRITE 도 이 길로 들어옵니다(다른 화면에서 눌러도 사이드바가 따라오도록). */
function openArchiveCategory(cat){
  setArchiveCategory(cat);
  navItems.forEach(b=>b.classList.remove('active'));
  document.querySelector('.nav-item[data-view="archive"]').classList.add('active');
  activateView('archive');
  markCurrentView('archive');
  // 고른 쪽만 열어둡니다 — 큰 메뉴를 눌러 들어왔을 때와 같은 모습이 되도록
  archiveSub.classList.add('open');
  pairSub.classList.remove('open');
  /* OC·PORTAL 도 함께 접습니다. 예전에는 PAIR 만 접어서, OC 에서 ARCHIVE 분류를
     누르면 OC 목록이 펼쳐진 채로 남아 있었습니다 — '한 번에 한 목록만'이라는
     큰 메뉴 쪽 규칙과 어긋났습니다. */
  ocSub.classList.remove('open');
  renderArchive();
}
document.querySelectorAll('#archiveSub .nav-sub-item').forEach(btn=>{
  btn.addEventListener('click', (e)=>{
    e.stopPropagation();
    openArchiveCategory(btn.dataset.archivesub);
  });
});

/* ------------------------------------------------------------
   ✦ MENU — 사이드바 맨 아래 줄
   ------------------------------------------------------------
   SETTING · WIDGET 은 낫표 안쪽 패널에 뜨는 **화면**이고(모달이 아닙니다 —
   PAIR 상세를 창에서 화면으로 옮긴 것과 같은 까닭), WRITE 는 화면이 아니라
   동작입니다. 그래서 세 항목이 한 줄에 나란히 있어도 하는 일이 다릅니다.

   줄은 **가로로** 펼칩니다. 위로 펼치면 바로 위의 저장 용량 게이지를 덮고,
   아래에는 펼칠 자리가 없습니다(여기가 사이드바 바닥입니다).

   펼친 채로 두는 쪽을 골랐습니다 — SETTING 과 WIDGET 을 오가는 일이 많고,
   지금 어느 쪽을 보고 있는지 이 줄이 색으로 알려 주기 때문입니다. 닫히는
   때는 네 가지뿐입니다: MENU 를 다시 누름 / Escape / 다른 메뉴로 나감 /
   WRITE(그 자리에서 글쓰기로 떠납니다). */
const sideMenu = document.getElementById('sideMenu');
const sideMenuBtn = document.getElementById('sideMenuBtn');
const sideMenuItems = document.getElementById('sideMenuItems');
function setSideMenuOpen(open){
  if(!sideMenu) return;
  sideMenu.classList.toggle('open', open);
  sideMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  if(!open){ sideMenuItems.style.width = ''; return; }
  /* 펼칠 폭은 **열 때마다 잽니다.** 못 박아 두면 안 되는 까닭 — 서체가 늦게
     오면 글자 폭이 달라지고, 폰과 데스크톱의 글자 크기도 다릅니다. 넉넉한
     값으로 두는 방법도 있지만, 그러면 애니메이션이 실제 글자보다 긴 거리를
     달려서 글자가 다 나온 뒤에도 한참 더 움직이는 것처럼 보입니다. */
  /* **굵어진 모습으로 잽니다.** 항목은 마우스를 올리면 굵어지고(사이드바 메뉴와
     같은 장치) 굵은 글자는 조금 넓어서, 쉬는 모습으로 잰 폭에서는 마지막 항목이
     1~2px 잘렸습니다. .measuring 이 셋을 다 굵게 하고 전환도 끕니다. */
  sideMenuItems.classList.add('measuring');
  sideMenuItems.style.width = 'auto';
  /* 창이 zoom(90%)으로 그려지면 getBoundingClientRect 는 줄어든 화면 크기를 돌려주는데
     style.width 는 창 안의 크기로 읽힙니다 — 그대로 넣으면 10% 모자라 마지막 글자가
     잘렸습니다(주인 지적). 배율로 나눠 창 안의 크기로 맞춥니다. */
  const zs = uiScale();
  let w = Math.ceil(sideMenuItems.getBoundingClientRect().width / zs);
  sideMenuItems.classList.remove('measuring');
  /* **남는 자리를 넘지 않게 자릅니다.** 지금은 데스크톱 9px·폰 6px 이 남지만, 서체가
     조금만 넓게 그려져도 모자랄 수 있습니다. 그대로 두면 사이드바가 가로로 넘쳐
     서랍에 가로 막대가 생기는데(.sidebar 가 overflow-y:auto 라 x 도 auto 가 됩니다)
     그건 눈에 띄게 망가진 모습입니다. 잘리면 마지막 글자 끝만 조금 가려집니다. */
  const sideBox = sideMenu.parentElement;
  if(sideBox){
    const cs = getComputedStyle(sideBox);
    const room = sideBox.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
               - sideMenuBtn.getBoundingClientRect().width / zs;
    if(room > 0) w = Math.min(w, Math.floor(room));
  }
  sideMenuItems.style.width = '0px';
  void sideMenuItems.offsetWidth;   // 0 에서 출발하도록 한 번 끊습니다 (스티커 data-play 와 같은 수)
  sideMenuItems.style.width = w + 'px';
}
/* SETTING·WIDGET 으로 옮깁니다. 이 둘은 사이드바 메뉴(.nav-item)가 아니므로
   '지금 여기' 표시를 받을 단추가 없습니다 — body[data-view] 를 보고 CSS 가
   ✦ MENU 줄의 해당 항목을 굵게 합니다. */
function openManageView(name){
  navItems.forEach(b=> b.classList.remove('active'));
  activateView(name);
  markCurrentView(name);
  [pairSub, ocSub, archiveSub].forEach(el=> el?.classList.remove('open'));
}
sideMenuBtn?.addEventListener('click', (e)=>{
  e.stopPropagation();
  setSideMenuOpen(!sideMenu.classList.contains('open'));
});
/* **거품을 막지 않습니다.** 폰에서는 서랍을 닫는 일을 #sidebar 에 걸린 처리기가
   맡고 있어서(initMobileDrawer), stopPropagation 을 하면 고른 뒤에도 서랍이 열린
   채로 남아 화면이 가려집니다. */
document.querySelectorAll('#sideMenuItems .smi').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    const which = btn.dataset.menu;
    if(which === 'preview'){
      setSideMenuOpen(false);
      setPreviewMode(true);
    }else{
      openManageView(which);
    }
  });
});
/* 다른 메뉴로 나가면 접습니다. 큰 메뉴는 단추가 고정이고, 하위 분류는 JS 가
   다시 그리므로 사이드바에 위임해서 받습니다. */
navItems.forEach(b=> b.addEventListener('click', ()=> setSideMenuOpen(false)));
document.getElementById('sidebar')?.addEventListener('click', (e)=>{
  if(e.target.closest('.nav-sub-item')) setSideMenuOpen(false);
});
document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape') setSideMenuOpen(false); });

/* ---- 관리 화면의 상단 선택기 ----
   한 벌로 둘을 다 봅니다 — 선택기(.mg-tabs[data-mgtabs])와 장 묶음
   (.mg-body[data-mgbody])을 같은 이름으로 짝지어 두었습니다. */
document.querySelectorAll('.mg-tabs').forEach(tabs=>{
  const body = document.querySelector('.mg-body[data-mgbody="' + tabs.dataset.mgtabs + '"]');
  tabs.querySelectorAll('.mg-tab').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      tabs.querySelectorAll('.mg-tab').forEach(b=> b.classList.remove('active'));
      btn.classList.add('active');
      if(!body) return;
      body.querySelectorAll('.mg-pane').forEach(pane=>
        pane.classList.toggle('active', pane.dataset.mgpane === btn.dataset.mgpane));
    });
  });
});

const homePagesWrap = document.getElementById('homePagesWrap');
const homeCardsPageEl = document.getElementById('home-cards-page');
/* 카드가 여섯 장을 넘으면 여러 장으로 나눠 담고 스크롤로 넘깁니다.
   LOVE INTEREST 줄은 그대로 있고 카드 칸만 밀려납니다. 점 표시는 두지 않습니다. */
/* 한 장에 네 칸(2열 × 2행). style.css 의 .card-grid 의 행·열 수와
   반드시 같아야 합니다 — 어긋나면 마지막 줄이 잘리거나 빈 칸이 남습니다.
   여섯이던 것을 넷으로 줄인 것은 사진 비율 때문입니다(.card-grid 설명 참고). */
const CARDS_PER_PAGE = 4;
let cardPageIdx = 0;
function cardPageCount(){
  return Math.max(1, Math.ceil((state.cards ? state.cards.length : 0)/CARDS_PER_PAGE));
}
function setCardPage(idx, animate){
  const wrap = document.getElementById('cardPages');
  if(!wrap) return;
  const pages = Array.from(wrap.querySelectorAll('.card-page'));
  if(!pages.length) return;
  cardPageIdx = clamp(idx, 0, pages.length-1);
  pages.forEach((el,n)=>{
    el.style.transition = (animate===false) ? 'none' : '';
    el.style.transform = `translateY(${(n-cardPageIdx)*100}%)`;
  });
  if(animate===false){
    void pages[0].offsetWidth;
    pages.forEach(el=>{ el.style.transition=''; });
  }
}
let cardWheelLock = 0;
/* LOVE INTEREST 장은 없앴습니다(주인 결정) — HOME 은 엽서 한 장입니다. 카드 데이터
   (state.cards)는 지우지 않고 그대로 두었고, 장도 CSS 로 감춰만 두었습니다. 그 장으로
   넘어가는 길(휠·쓸기)만 막습니다. */
const HOME_CARDS_OFF = true;
homePagesWrap.addEventListener('wheel', (e)=>{
  if(HOME_CARDS_OFF) return;
  // 로그인 상자가 열려 있으면 엽서 화면에 머뭅니다
  if(loginSheetOpen()) return;
  const showingCards = homePagesWrap.classList.contains('show-cards');
  if(!showingCards){
    if(e.deltaY>0){ homePagesWrap.classList.add('show-cards'); }
    return;
  }
  /* 카드 장이 여럿이면 먼저 그 안에서 넘깁니다.
     첫 장에서 더 올리면 그때 소개 화면으로 돌아갑니다. */
  const last = cardPageCount()-1;
  const now = Date.now();
  if(e.deltaY>0 && cardPageIdx < last){
    if(now < cardWheelLock) return;
    cardWheelLock = now + 500;
    setCardPage(cardPageIdx+1);
    return;
  }
  if(e.deltaY<0 && cardPageIdx > 0){
    if(now < cardWheelLock) return;
    cardWheelLock = now + 500;
    setCardPage(cardPageIdx-1);
    return;
  }
  if(e.deltaY<0 && homeCardsPageEl.scrollTop<=0){ homePagesWrap.classList.remove('show-cards'); }
}, {passive:true});

/* ============================================================
   누를 때 나는 소리
   ------------------------------------------------------------
   마우스 왼쪽 단추를 **누르는 순간**(pointerdown) 소리가 납니다. click 이 아니라
   누르는 순간인 까닭: click 은 손을 뗄 때 오므로, 딸깍 소리가 손가락보다
   늦게 들립니다.

   <audio> 가 아니라 Web Audio 로 냅니다. <audio> 는 누를 때마다 파일을 다시
   준비하느라 늦고, 빠르게 연달아 누르면 앞 소리를 끊어 버립니다. 여기서는
   한 번 풀어 둔 소리(clickBuf)를 매번 새로 틀기만 하므로 겹쳐도 됩니다.

   · 파일은 페이지를 열 때 받아만 두고(5KB), 소리를 푸는 것은 **처음 누를 때**
     합니다. 브라우저는 사용자가 누르기 전에 소리 장치(AudioContext)를 만들면
     콘솔에 경고를 남기고 멈춰 둡니다 — 누른 뒤에 만들면 그런 일이 없습니다.
     그래서 첫 번째 소리만 몇 ms 늦습니다.
   · 파일 앞 18ms 는 비어 있습니다(mp3 로 만들 때 붙는 여백). 그만큼 건너뛰고
     틉니다 — 파일은 그대로 두고 트는 자리만 옮기는 것입니다. 소리를 바꾸면
     CLICK_SOUND_SKIP 을 다시 재세요.
   · 폰(손가락)에서는 나지 않습니다 — pointerType 이 'mouse' 일 때만 틉니다.
   · 파일을 바꾸면 주소 뒤 ?v= 를 올리세요. 이 파일은 사이트 버전(?v=18x)과
     따로 움직입니다.
   ============================================================ */
const CLICK_SOUND_URL  = 'audio/click.mp3?v=1';
const CLICK_SOUND_SKIP = 0.018;   // 초 — **기본 소리의** 맨 앞 빈 구간(직접 잰 값)
/* 파일이 거의 최대 음량(0.99)으로 만들어져 있어 그대로는 컸습니다.
   0.4 는 약 -8dB — 들리되 거슬리지 않는 쪽으로 낮춘 값이고, 주인이 듣고 고릅니다.
   소리 크기는 곱하기라 0.5 가 '절반쯤 작게', 0.25 가 '확 작게' 로 들립니다. */
const CLICK_VOLUME     = 0.4;     // 1 = 파일 그대로
let clickCtx = null, clickBuf = null, clickDecoding = null;
/* 주인이 올린 소리의 바이트. 설정에서 바꾸면 여기에 들어오고, 기본으로 되돌리면
   비웁니다 — clickBuf 와 clickDecoding 도 같이 비워야 다음에 새로 풉니다. */
let clickUserBytes = null;
const clickBytes = fetch(CLICK_SOUND_URL).then(r=> r.ok ? r.arrayBuffer() : null).catch(()=> null);
/* 음량과 건너뛸 자리는 **설정에서 읽습니다.** 소리를 바꾸면 앞 빈 구간이 달라지는데,
   예전처럼 상수로 박아 두면 바꿀 때마다 손으로 다시 재야 했습니다. */
function clickVolume(){
  const v = (state.clickSound || {}).vol;
  return v == null ? CLICK_VOLUME : Math.max(0, Math.min(1, v));
}
function clickSkip(){
  const c = clickSoundCur();
  return c ? (Number(c.skip) || 0) : CLICK_SOUND_SKIP;
}
/* 설정의 소리를 쓸 수 있게 풉니다. 없으면 기본 소리로 돌아갑니다. */
function clickSourceBytes(){
  const c = clickSoundCur();
  if(!c) return clickBytes;
  if(clickUserBytes) return clickUserBytes;
  const u = imgUrl(c.src);             // 사진과 같은 창고에 있습니다
  if(!u) return clickBytes;            // 아직 안 왔으면 이번만 기본 소리로
  clickUserBytes = fetch(u).then(r=> r.ok ? r.arrayBuffer() : null).catch(()=> null);
  return clickUserBytes;
}
/* 고른 소리가 바뀌면 풀어 둔 것을 버립니다 — 안 버리면 앞 소리가 계속 납니다 */
function clickSoundReset(){ clickBuf = null; clickDecoding = null; clickUserBytes = null; }
function playClickSound(){
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) return;
  if(!clickCtx){ try{ clickCtx = new AC(); }catch(_){ return; } }
  if(clickCtx.state === 'suspended') clickCtx.resume().catch(()=>{});
  const fire = (buf)=>{
    try{
      const src = clickCtx.createBufferSource();
      src.buffer = buf;
      const gain = clickCtx.createGain();
      gain.gain.value = clickVolume();
      src.connect(gain).connect(clickCtx.destination);
      src.start(0, Math.min(clickSkip(), buf.duration));
    }catch(_){ /* 소리는 곁들이는 것이라 실패해도 조용히 넘어갑니다 */ }
  };
  if(clickBuf){ fire(clickBuf); return; }
  /* 푸는 것은 한 번만 — decodeAudioData 는 받은 바이트를 써 버려서 두 번 못 합니다 */
  if(!clickDecoding){
    clickDecoding = Promise.resolve(clickSourceBytes())
      .then(b=> b ? clickCtx.decodeAudioData(b.slice ? b.slice(0) : b) : null)
      .then(buf=>{ clickBuf = buf; return buf; })
      .catch(()=> null);
  }
  clickDecoding.then(buf=>{ if(buf) fire(buf); });
}
document.addEventListener('pointerdown', (e)=>{
  if(e.pointerType !== 'mouse' || e.button !== 0) return;
  playClickSound();
}, true);

/* ============================================================
   MODAL HELPERS
   ============================================================ */
/* 붙여넣은 글의 '서식'만 사이트 기준으로 맞춥니다 — 글 내용은 건드리지 않습니다.
   빈 줄을 지우거나 줄을 합치지 않는 것은 그래서입니다(그건 내용을 바꾸는 일입니다).
   눈에 안 보이지만 모양을 어긋나게 하는 두 가지만 고칩니다:
   줄바꿈 문자 종류(윈도우·맥), 그리고 웹에서 딸려오는 '줄바꿈 없는 공백'
   (겉보기엔 보통 공백이지만 그 자리에서 줄이 안 넘어가 문단 모양이 틀어집니다). */
function normalizePastedText(raw){
  return String(raw)
    .replace(/\r\n?/g, '\n')      // 윈도우·맥 줄바꿈을 하나로
    .replace(/ /g, ' ');     // 줄바꿈 없는 공백 → 보통 공백
}
document.addEventListener('paste', (e)=>{
  const target = e.target;
  if(target && target.isContentEditable){
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, normalizePastedText(text));
  }
});

function openModal(id){ document.getElementById(id).classList.add('open'); }
function closeModal(id){ document.getElementById(id).classList.remove('open'); }
document.querySelectorAll('[data-close]').forEach(el=>{ el.addEventListener('click', ()=> el.closest('.modal-overlay').classList.remove('open')); });
document.querySelectorAll('.modal-overlay').forEach(ov=>{ ov.addEventListener('click',(e)=>{ if(e.target===ov) ov.classList.remove('open'); }); });

/* 글쓰기 창(ARCHIVE·LOG)에서 저장하지 않은 변경사항이 있는 채로 바깥을
   클릭하거나 X(.modal-close) 버튼을 눌러 나가려 하면, 그래도 나갈지
   사이트 디자인에 맞춘 확인창(siteConfirm)으로 한 번 더 묻습니다.
   '취소'(.btn-ghost, 위의 [data-close] 로 이미 처리됨)는 그 자체가 버리겠다는
   뜻이라 다시 묻지 않습니다 — 그래서 여기서는 .modal-close 와 오버레이 바깥
   클릭만 가로챕니다. 위 두 줄의 일반 핸들러가 이미 등록돼 있으므로, 여기
   핸들러는 capture 단계에서 먼저 받아 필요할 때만 막습니다(stopPropagation).
   getSnapshot() 은 지금 입력 상태를 문자열로 돌려주는 함수 — 모달을 열 때
   armUnsavedGuard() 로 그 시점 값을 기준선으로 저장해 두고, 닫으려는 시점에
   다시 불러 값이 달라졌으면 '저장 안 됨'으로 봅니다. */
/* ============================================================
   사이드바 뮤직 위젯
   ------------------------------------------------------------
   곡은 두 가지입니다.
     · 유튜브 곡  {videoId} — 화면 구석에 투명하게 둔 유튜브 플레이어가 냅니다.
     · 음원 파일  {src}     — 사진과 똑같이 blob:// 로 조각내어 저장되고,
                              <audio> 가 냅니다. 광고가 없는 대신 용량을 씁니다.
   아래 재생 함수들은 지금 곡이 어느 쪽인지 보고 알아서 갈라 줍니다.

   음량은 기기마다 다른 취향이라 이 브라우저에만 남깁니다(Firestore 에 넣으면
   다른 기기에서 소리가 갑자기 바뀝니다).

   자동재생은 넣을 수 없습니다 — 브라우저가 소리 나는 자동재생을 막습니다.
   그래서 열면 첫 곡을 '물려만 두고' 멈춘 채 기다립니다.
   ============================================================ */
function normalizeMusicList(list){
  if(!Array.isArray(list)) return [];
  return list.filter(s=> s && typeof s==='object' && (s.videoId || s.src))
    .map(s=>{
      const o = { id: s.id || Date.now()+Math.random(),
                  title: s.title || '', artist: s.artist || '' };
      /* 앨범아트 — **여기서 옮겨 주지 않으면 불러올 때마다 지워지고, 그대로
         저장됩니다.** 이 함수는 아는 칸만 골라 새 물건을 만듭니다. */
      if(s.cover) o.cover = String(s.cover);
      /* 파일이 우선입니다 — 둘 다 들어 있을 일은 없지만, 있다면 광고 없는 쪽을 씁니다 */
      if(s.src) o.src = String(s.src);
      else o.videoId = String(s.videoId);
      return o;
    });
}
/* 음원 파일로 넣은 곡인지 */
function isFileSong(s){ return !!(s && s.src); }
function currentSong(){ const l = state.musicList||[]; return l[musicIndex] || null; }
/* 유튜브 주소에서 영상 번호만 뽑습니다. 짧은 주소·watch·embed·shorts 를 봅니다. */
function parseYouTubeId(url){
  const s = String(url||'').trim();
  if(/^[\w-]{11}$/.test(s)) return s;      // 번호만 붙여넣은 경우
  const m = s.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : '';
}
function fmtTime(sec){
  if(!isFinite(sec) || sec<0) sec = 0;
  const m = Math.floor(sec/60), r = Math.floor(sec%60);
  return m + ':' + String(r).padStart(2,'0');
}

let ytPlayer = null;         // 유튜브 플레이어 (API 가 준비된 뒤에 생깁니다)
let ytReady = false;         // 플레이어가 명령을 받을 수 있는 상태인지
let musicIndex = 0;          // 지금 곡 (state.musicList 의 자리)
let musicPlaying = false;
let musicTimer = null;
const MUSIC_VOL_KEY = 'siteMusicVol';

function musicVolume(){
  /* 저장된 것이 없으면 70 입니다. Number(null) 은 NaN 이 아니라 0 이라,
     '값이 있나'를 먼저 보지 않으면 처음 열 때 음량이 0 이 됩니다. */
  let raw = null;
  try{ raw = localStorage.getItem(MUSIC_VOL_KEY); }catch(e){}
  if(raw==null || raw==='') return 70;
  const v = Number(raw);
  return (isFinite(v) && v>=0 && v<=100) ? v : 70;
}

/* 유튜브 API 는 한 번만 불러옵니다. 준비되면 아래 전역 함수를 불러 줍니다. */
function loadYouTubeApi(){
  if(window.YT && window.YT.Player) { onYouTubeIframeAPIReady(); return; }
  if(document.getElementById('ytApiScript')) return;
  const s = document.createElement('script');
  s.id = 'ytApiScript'; s.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(s);
}
window.onYouTubeIframeAPIReady = function(){
  if(ytPlayer) return;
  /* 유튜브 곡이 하나도 없으면 플레이어를 만들지 않습니다 */
  const first = (state.musicList||[]).find(s=> !isFileSong(s));
  if(!first) return;
  ytPlayer = new YT.Player('ytHost', {
    height:'150', width:'200',
    videoId: first.videoId,
    playerVars:{ playsinline:1, controls:0, disablekb:1, rel:0 },
    events:{
      onReady: ()=>{
        ytReady = true;
        ytPlayer.setVolume(musicVolume());
        /* 지금 곡이 유튜브 곡이면 물려만 둡니다(소리 없음).
           바로 재생하려 들면 브라우저에 막혀 멈춘 것처럼 보입니다. */
        const s = currentSong();
        if(s && !isFileSong(s)) ytPlayer.cueVideoById(s.videoId);
        paintMusicState();
      },
      onStateChange: (e)=>{
        // 파일 곡을 듣는 중이면 유튜브 쪽 상태는 무시합니다
        if(isFileSong(currentSong())) return;
        if(e.data === YT.PlayerState.PLAYING){ musicPlaying = true; startMusicTimer(); }
        else if(e.data === YT.PlayerState.ENDED){ musicPlaying = false; stopMusicTimer(); stepMusic(1, true); }
        else { musicPlaying = false; stopMusicTimer(); }
        paintMusicState();
      },
      onError: ()=>{
        /* 삭제됐거나 퍼가기가 막힌 영상 — 멈추지 말고 다음 곡으로 넘어갑니다 */
        console.warn('이 곡을 재생할 수 없어 다음 곡으로 넘어갑니다.');
        stepMusic(1, musicPlaying);
      }
    }
  });
};

/* ---- 음원 파일용 <audio> ----
   유튜브와 달리 우리가 직접 만들고 상태 알림도 직접 받습니다. */
let audioEl = null;
function getAudioEl(){
  if(audioEl) return audioEl;
  audioEl = new Audio();
  audioEl.preload = 'metadata';
  audioEl.addEventListener('play',  ()=>{ musicPlaying = true;  startMusicTimer(); paintMusicState(); });
  audioEl.addEventListener('pause', ()=>{ musicPlaying = false; stopMusicTimer();  paintMusicState(); });
  audioEl.addEventListener('ended', ()=>{ musicPlaying = false; stopMusicTimer(); stepMusic(1, true); });
  audioEl.addEventListener('loadedmetadata', paintMusicTime);
  audioEl.addEventListener('error', ()=>{
    if(!audioEl.getAttribute('src')) return;   // 비워둔 상태는 오류가 아닙니다
    console.warn('이 음원을 재생할 수 없어 다음 곡으로 넘어갑니다.');
    stepMusic(1, musicPlaying);
  });
  return audioEl;
}

function startMusicTimer(){
  if(musicTimer) return;
  musicTimer = setInterval(paintMusicTime, 500);
}
function stopMusicTimer(){
  if(!musicTimer) return;
  clearInterval(musicTimer); musicTimer = null;
}
function paintMusicTime(){
  const el = document.getElementById('mbTime');
  if(!el) return;
  let cur = 0, dur = 0;
  if(isFileSong(currentSong())){
    if(audioEl){ cur = audioEl.currentTime || 0; dur = audioEl.duration || 0; }
  }else if(ytReady && ytPlayer && ytPlayer.getDuration){
    cur = ytPlayer.getCurrentTime(); dur = ytPlayer.getDuration();
  }
  el.innerText = fmtTime(cur) + ' / ' + fmtTime(dur);
}
/* LP 한가운데 라벨에 지금 곡의 앨범아트를 넣습니다. 없으면 비워 두어
   아래에 깔린 기본 라벨(바탕 + 점)이 보입니다.
   사진과 같은 blob:// 이라 아직 안 왔으면 자리만 비워 두고 도착하면 채웁니다. */
function paintLpArt(){
  const art = document.getElementById('mbArt');
  if(!art) return;
  const s = currentSong();
  const ref = s && s.cover;
  const url = ref ? imgUrl(ref) : '';
  if(url) art.setAttribute('href', url);
  else art.removeAttribute('href');
  if(ref && !url) whenImgArrives(ref, art, paintLpArt);
}
/* 재생/멈춤에 따라 달라지는 것만 칠합니다 (LP 회전, ▶/❚❚) */
function paintMusicState(){
  const lp = document.getElementById('mbLp');
  const play = document.getElementById('mbPlay');
  if(lp) lp.classList.toggle('spinning', musicPlaying);
  /* 글자(≪ ▶ ≫)와 그림을 둘 다 넣어 둡니다 — 지금은 세 모양 모두 그림만 보입니다.
     **innerText 로 덮으면 그림이 지워집니다.** */
  if(play){
    play.innerHTML = '<span class="mb-glyph">' + (musicPlaying ? '❚❚' : '▶') + '</span>' +
      (musicPlaying ? MB_ICO_PAUSE : MB_ICO_PLAY);
    play.title = musicPlaying ? '멈춤' : '재생';
  }
  paintMusicTime();
}
/* ---- 뮤직 모양 고르기 ----
   위젯 목록의 ⚙ 가 엽니다. 고르면 그 자리에서 바뀜 모양이 보입니다. */
const MB_LAYOUTS = [
  { key:'normal', name:'보통', hint:'레코드와 두 줄 글자' },
  { key:'mini',   name:'미니', hint:'한 줄로 짧게' },
  { key:'simple', name:'심플', hint:'레코드 없이 글자만' }
];
function mbLayoutKey(w){ return (w && MB_LAYOUTS.some(L=> L.key === w.layout)) ? w.layout : 'normal'; }
/* 심플 모양의 재생/멈춤 그림 (주인이 준 SVG, 색만 currentColor 로) */
var MB_ICO_PLAY  = '<svg class="mb-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="mb-ico-fill" d="M3.78 2.75L19.53 12L3.78 21.25Z"/></svg>';
var MB_ICO_PAUSE = '<svg class="mb-ico" viewBox="0 0 24 24" aria-hidden="true"><path class="mb-ico-fill" d="M4.75 3H9.75V21H4.75Z"/><path class="mb-ico-fill" d="M14.25 3H19.25V21H14.25Z"/></svg>';
function openMusicOpt(){
  renderMusicOpt();
  /* 같은 창에 노래 관리가 들어 있습니다 — 열 때마다 적던 칸을 비우고 목록을 다시 그립니다 */
  if(typeof clearMusicForm === 'function') safely('노래 칸', clearMusicForm);
  if(typeof renderMusicManageList === 'function') safely('노래 목록', renderMusicManageList);
  openModal('modalMusicOpt');
}
function renderMusicOpt(){
  const box = document.getElementById('mbLayoutPicks');
  if(!box) return;
  const w = wgFind('music');
  const cur = mbLayoutKey(w);
  box.innerHTML = '';
  MB_LAYOUTS.forEach(L=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fx-pick' + (cur === L.key ? ' active' : '');
    b.innerHTML = '<span class="fx-pick-name"></span><span class="fx-pick-hint"></span>';
    b.querySelector('.fx-pick-name').textContent = L.name;
    b.querySelector('.fx-pick-hint').textContent = L.hint;
    b.addEventListener('click', ()=>{
      const m = wgFind('music');
      if(!m) return;
      m.layout = L.key;
      renderWidgets();
      renderMusicOpt();
      if(isLoggedIn) saveWidgets();
    });
    box.appendChild(b);
  });
}

/* 지금 플레이어에 물려 있는 곡. 화면을 다시 그릴 때마다 곡을 다시 읽어
   처음부터 재생되는 일이 없도록 견줍니다. */
let musicLoadedId = null;

/* ---- 사이드바 위젯의 흐르는 이름 ----
   칸보다 긴 이름을 ... 로 자르지 않고 천천히 흘려보냅니다. 글자는 안쪽 <span>
   하나에 담고, 넘치는 만큼만 밀었다가 되돌아옵니다. */
function setMarqueeText(box, text){
  if(!box) return;
  let inner = box.querySelector('.mb-mq');
  if(!inner){
    box.textContent = '';
    inner = document.createElement('span');
    inner.className = 'mb-mq';
    box.appendChild(inner);
  }
  inner.textContent = text;
  box.title = text;
  applyMarquee(box);
  /* 서체가 늦게 도착하면 글자 폭이 달라지므로 한 번 더 재봅니다.
     (requestAnimationFrame 은 뒤에 있는 탭에서 아예 오지 않아 쓰지 않습니다) */
  setTimeout(()=> applyMarquee(box), 700);
}
function applyMarquee(box){
  const inner = box && box.querySelector('.mb-mq');
  if(!inner) return;
  const dist = inner.scrollWidth - box.clientWidth;
  if(dist > 1){
    inner.style.setProperty('--mq-dist', dist + 'px');
    /* 움직이는 구간은 전체의 76% 이고 속도는 초당 18px 남짓으로 잡습니다 */
    inner.style.animationDuration = Math.max(7, dist/6.8 + 2).toFixed(1) + 's';
    box.classList.add('scrolling');
  }else{
    box.classList.remove('scrolling');
    inner.style.removeProperty('--mq-dist');
    inner.style.animationDuration = '';
  }
}
/* 사이드바 폭은 고정이지만 창을 줄이면 바뀔 수 있습니다 */
window.addEventListener('resize', ()=>{
  if(typeof mbFitMini === 'function') mbFitMini();
  applyMarquee(document.getElementById('mbTitle'));
  applyMarquee(document.getElementById('mbArtist'));
});

function renderMusicWidget(){
  const list = state.musicList || [];
  const titleEl = document.getElementById('mbTitle');
  const artistEl = document.getElementById('mbArtist');
  if(!titleEl) return;
  if(musicIndex >= list.length) musicIndex = 0;
  const cur = list[musicIndex];
  /* 곡이 없을 때는 자리를 비워두지 않고 들어갈 모양을 그대로 보여줍니다.
     제목과 아티스트는 두 줄로 나뉘어 있습니다. */
  setMarqueeText(titleEl, list.length ? (cur.title || '(제목 없음)') : 'TITLE');
  if(artistEl) setMarqueeText(artistEl, list.length ? (cur.artist || '') : 'ARTIST');
  renderPlaylistPanel();
  const has = list.length > 0;
  ['mbPrev','mbPlay','mbNext'].forEach(id=>{
    const b = document.getElementById(id);
    if(b) b.disabled = !has;
  });
  const vol = document.getElementById('mbVol');
  if(vol) vol.value = musicVolume();
  paintMusicState();
  paintLpArt();
  if(!has){ musicLoadedId = null; return; }
  if(cur && cur.id !== musicLoadedId) loadCurrentSong(false);
}

/* 지금 곡을 알맞은 플레이어에 물립니다. play 가 참이면 이어서 재생합니다.
   두 플레이어가 동시에 소리를 내지 않도록 반대쪽은 반드시 멈춥니다. */
async function loadCurrentSong(play){
  const s = currentSong();
  if(!s) return;
  const already = (musicLoadedId === s.id);
  musicLoadedId = s.id;
  if(already && !play) return;    // 이미 물려 있고 재생하라는 것도 아니면 할 일이 없습니다

  if(isFileSong(s)){
    if(ytReady && ytPlayer){ try{ ytPlayer.pauseVideo(); }catch(e){} }
    const a = getAudioEl();
    /* 음원도 사진과 같은 방식으로 조각내어 저장돼 있어, 아직 안 왔으면 기다립니다.
       빈 주소를 넣으면 곧바로 오류가 나서 다음 곡으로 넘어가 버립니다. */
    let url = imgUrl(s.src);
    if(!url){
      prefetchImgs(s.src);
      await window.SiteStore.ensure(s.src, 30000);
      if(musicLoadedId !== s.id) return;      // 그 사이 다른 곡으로 옮겼으면 그만
      url = imgUrl(s.src);
      if(!url){ console.warn('음원을 받지 못했습니다.'); return; }
    }
    a.src = url;
    a.volume = musicVolume()/100;
    if(play) a.play().catch(()=>{});
    else paintMusicState();
    return;
  }

  // 유튜브 곡
  if(audioEl){ audioEl.pause(); }
  if(!ytReady || !ytPlayer){ loadYouTubeApi(); return; }
  if(play) ytPlayer.loadVideoById(s.videoId);
  else ytPlayer.cueVideoById(s.videoId);
}

/* dir 만큼 옮깁니다. play 가 참이면 옮긴 뒤 이어서 재생합니다. */
function stepMusic(dir, play){
  const list = state.musicList || [];
  if(!list.length) return;
  musicIndex = (musicIndex + dir + list.length) % list.length;
  /* 먼저 물리고 나서 그립니다. 반대로 하면 renderMusicWidget 이 '새 곡이네' 하고
     한 번 물려만 두고(cue), 뒤이은 재생 요청을 그 cue 가 덮어써 멈춘 채로 남습니다. */
  loadCurrentSong(play);
  renderMusicWidget();
}
function toggleMusic(){
  const s = currentSong();
  if(!s) return;
  if(isFileSong(s)){
    const a = getAudioEl();
    if(musicPlaying) a.pause();
    else if(a.getAttribute('src')) a.play().catch(()=>{});
    else loadCurrentSong(true);
    return;
  }
  if(!ytReady || !ytPlayer){ loadYouTubeApi(); return; }
  if(musicPlaying) ytPlayer.pauseVideo();
  else ytPlayer.playVideo();
}
bindOnce(document.getElementById('mbPlay'), toggleMusic);
bindOnce(document.getElementById('mbPrev'), ()=> stepMusic(-1, musicPlaying));
bindOnce(document.getElementById('mbNext'), ()=> stepMusic(1, musicPlaying));
/* 미니에서는 바가 단추 위로 떠오릅니다. 다른 곳을 누르면 접힙니다. */
(function(){
  const wrap = document.getElementById('mbVolWrap');
  const btn = document.getElementById('mbVolBtn');
  if(!wrap || !btn) return;
  /* 여는 쪽을 열기 직전에 한 번 재봅니다. 팝업 상자는 overflow:hidden 이라
     위로 떠우면 상단바에 잘립니다(주인 지적). 위에 자리가 모자라면 아래로 폴니다 —
     ARCHIVE 돋보기·고르개(.pick-up)가 쓰는 것과 같은 장치입니다. */
  const VOL_POP_H = 92;
  btn.addEventListener('click', (e)=>{
    e.stopPropagation();
    const open = !wrap.classList.contains('open');
    if(open){
      const r = btn.getBoundingClientRect();
      const box = wrap.closest('.wg-pop-body') || wrap.closest('.sidebar');
      const topLimit = box ? box.getBoundingClientRect().top : 0;
      wrap.classList.toggle('vol-down', (r.top - topLimit) < VOL_POP_H);
    }
    wrap.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  wrap.addEventListener('click', (e)=> e.stopPropagation());
  document.addEventListener('click', ()=>{
    wrap.classList.remove('open');
    btn.setAttribute('aria-expanded', 'false');
  });
})();
document.getElementById('mbVol').addEventListener('input', (e)=>{
  const v = Number(e.target.value);
  try{ localStorage.setItem(MUSIC_VOL_KEY, String(v)); }catch(err){}
  if(ytReady && ytPlayer) ytPlayer.setVolume(v);      // 유튜브는 0~100
  if(audioEl) audioEl.volume = v/100;                 // <audio> 는 0~1
});

/* ---- 재생 목록 (LP 를 누르면 열립니다) ----
   보는 전용입니다 — 순서 변경과 삭제는 노래 관리 창(＋)에서만 합니다.
   순서는 관리 창과 같고, 제목만 늘어놓습니다. */
function renderPlaylistPanel(){
  const wrap = document.getElementById('mbPlaylistList');
  if(!wrap) return;
  const list = state.musicList || [];
  wrap.innerHTML = '';
  if(!list.length){
    const e = document.createElement('div');
    e.className = 'mbp-empty'; e.innerText = '아직 추가한 노래가 없어요.';
    wrap.appendChild(e);
    return;
  }
  list.forEach((s, i)=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mbp-item' + (i===musicIndex ? ' active' : '');
    const no = document.createElement('span');
    no.className = 'mbp-no';
    no.innerText = String(i+1).padStart(2, '0');
    const t = document.createElement('span');
    t.className = 'mbp-t';
    t.innerText = s.title || '(제목 없음)';
    b.append(no, t);
    b.title = s.title || '';
    b.addEventListener('click', (e)=>{
      e.stopPropagation();
      if(i === musicIndex) return;
      musicIndex = i;
      /* 듣고 있던 중이면 고른 곡도 이어서 재생합니다.
         stepMusic 과 같은 순서 — 먼저 물리고 나서 그립니다. */
      loadCurrentSong(musicPlaying);
      renderMusicWidget();
    });
    wrap.appendChild(b);
  });
}
/* 목록은 위젯 아래에 자리를 차지하며 펼쳐집니다 — 떠 있는 창이 아니라
   아래 메뉴를 그만큼 밀어냅니다. 그래서 자리를 잡아주는 코드가 없습니다.
   다섯 칸까지 보이고 나머지는 목록 안에서 스크롤됩니다(높이는 CSS). */
function closeMusicPlaylist(){
  const panel = document.getElementById('mbPlaylist');
  if(panel) panel.classList.remove('open');
}
function toggleMusicPlaylist(){
  const panel = document.getElementById('mbPlaylist');
  if(!panel) return;
  if(panel.classList.contains('open')){ closeMusicPlaylist(); return; }
  renderPlaylistPanel();
  panel.classList.add('open');
}
/* 여닫는 것은 LP 와 Esc 뿐입니다 — 바깥을 눌렀다고 닫으면 메뉴를 고르는
   순간 목록이 접히면서 화면이 위로 튀어 오릅니다(떠 있던 창일 때와 다릅니다). */
/* 미니에서는 레코드가 재생/멈춤 단추입니다(주인 지시) — 미니에는 단추도 목록도 없습니다 */
bindOnce(document.getElementById('mbLp'), ()=>{
  const lp = document.getElementById('mbLp');
  if(lp && lp.closest('.music-block.mb-mini')) toggleMusic();
  else toggleMusicPlaylist();
});
/* 심플에는 레코드가 없어 곡 이름이 그 일을 맡습니다 — 팝업에서도 같습니다
   (보통·미니의 팝업은 목록이 늘 펼쳐 있지만, 심플은 닫힌 채로 시작합니다) */
(function(){
  const song = document.querySelector('.music-block .mb-song');
  if(!song) return;
  song.addEventListener('click', ()=>{
    const blk = song.closest('.music-block');
    if(blk && blk.classList.contains('mb-simple')) toggleMusicPlaylist();
  });
})();
document.addEventListener('keydown', (e)=>{ if(e.key==='Escape') closeMusicPlaylist(); });

/* ---- 노래 관리 창 (편집 모드) ---- */
function renderMusicManageList(){
  const wrap = document.getElementById('mmList');
  if(!wrap) return;
  const list = state.musicList || [];
  if(!list.length){ wrap.innerHTML = '<div class="empty-note" style="padding:10px 0;">아직 추가한 노래가 없어요.</div>'; return; }
  wrap.innerHTML = '';
  list.forEach((s)=>{
    const row = document.createElement('div');
    row.className = 'mm-row'; row.draggable = true; row.dataset.id = String(s.id);
    const k = document.createElement('span'); k.className='mm-kind';
    k.innerText = isFileSong(s) ? 'FILE' : 'YT';
    k.title = isFileSong(s) ? '음원 파일' : '유튜브';
    /* 이미 넣은 곡에도 앨범아트를 달 수 있게 줄마다 작은 칸을 둡니다 —
       없으면 파일 곡은 음원을 다시 올려야만 그림을 넣을 수 있습니다. */
    const cv = document.createElement('button'); cv.type='button'; cv.className='mm-cover';
    cv.title = s.cover ? '앨범아트 바꾸기' : '앨범아트 넣기';
    cv.innerText = '+';
    if(s.cover){ cv.classList.add('has-cover'); applyThumbBg(cv, s.cover, 20); }
    cv.addEventListener('click', (e)=>{
      e.stopPropagation();
      if(!isLoggedIn) return;
      pickCoverImage(async (dataUrl)=>{
        const song = state.musicList.find(x=> x.id === s.id);
        if(!song) return;
        song.cover = dataUrl;
        await storageSet('musicList', state.musicList);
        renderMusicManageList(); paintLpArt();
      });
    });
    const t = document.createElement('span'); t.className='mm-t'; t.innerText = s.title || '(제목 없음)';
    const a = document.createElement('span'); a.className='mm-a'; a.innerText = s.artist || '';
    const del = document.createElement('button'); del.type='button'; del.className='mm-del'; del.innerText='✕';
    /* 자리(i)가 아니라 곡의 id 로 찾습니다 — 끌어서 순서를 바꾸는 동안에는
       다시 그리지 않으므로 여기 갇혀 있는 자리 번호가 낡아버립니다. */
    del.addEventListener('click', async (e)=>{
      e.stopPropagation();
      const idx = state.musicList.findIndex(x=> x.id === s.id);
      if(idx < 0) return;
      state.musicList.splice(idx, 1);
      if(musicIndex >= state.musicList.length) musicIndex = 0;
      await storageSet('musicList', state.musicList);
      renderMusicManageList(); renderMusicWidget();
    });
    row.append(k, cv, t, a, del);
    /* 끄는 동안 줄이 실제로 밀려나 보이게 합니다(FLIP).
       사이드바 카테고리 순서 변경과 같은 방식으로, 다시 그리지 않고
       줄 하나만 옮깁니다 — 다시 그리면 끌고 있던 요소가 사라져
       dragend 가 오지 않고 순서가 저장되지 않습니다. */
    row.addEventListener('dragstart', ()=>{ draggedMusicId = String(s.id); row.classList.add('dragging'); });
    row.addEventListener('dragover', (e)=>{
      e.preventDefault();
      if(draggedMusicId == null || draggedMusicId === String(s.id)) return;
      const moving = wrap.querySelector('.mm-row.dragging');
      if(!moving || moving === row) return;
      const play = flipByKey(wrap, '.mm-row', 'id');
      const r = row.getBoundingClientRect();
      wrap.insertBefore(moving, (e.clientY - r.top > r.height/2) ? row.nextSibling : row);
      play();
    });
    row.addEventListener('dragend', async ()=>{
      row.classList.remove('dragging');
      draggedMusicId = null;
      const cur = currentSong();
      const order = Array.from(wrap.querySelectorAll('.mm-row')).map(r=> r.dataset.id);
      const next = order.map(id=> state.musicList.find(x=> String(x.id) === id)).filter(Boolean);
      if(next.length !== state.musicList.length){ renderMusicManageList(); return; }
      state.musicList = next;
      // 듣고 있던 곡은 자리가 바뀌어도 그대로 듣습니다
      if(cur){
        const at = state.musicList.findIndex(x=> x.id === cur.id);
        if(at >= 0) musicIndex = at;
      }
      await storageSet('musicList', state.musicList);
      renderMusicWidget();
    });
    wrap.appendChild(row);
  });
}
let draggedMusicId = null;
/* 고른 음원 파일 (아직 목록에 넣기 전) */
let pickedAudio = null;   // { dataUrl, name, bytes }
/* 고른 앨범아트 (아직 목록에 넣기 전) */
let pickedCover = null;   // dataUrl

/* 앨범아트 고르기. LP 라벨은 화면에서 23px 이라 크게 담을 이유가 없습니다 —
   원본 크기(최대 1800px)로 넣으면 노래 한 곡에 사진 한 장만큼 저장 공간을
   씁니다. 긴 변 320px · 약 80KB 로 줄입니다(라벨의 열 배가 넘어 선명합니다). */
const COVER_MAX_DIM = 320, COVER_TARGET_CHARS = 80000;
function pickCoverImage(onPicked){
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'image/*';
  input.addEventListener('change', async ()=>{
    const f = input.files[0];
    if(!f) return;
    try{
      const dataUrl = await window.SiteStore.compressImage(f, COVER_MAX_DIM, COVER_TARGET_CHARS);
      await onPicked(dataUrl);
    }catch(e){
      console.error(e);
      alert('그림을 읽지 못했어요.');
    }
  });
  input.click();
}
function paintPickedCover(){
  const b = document.getElementById('mmCoverBtn');
  if(!b) return;
  b.classList.toggle('has-cover', !!pickedCover);
  b.style.backgroundImage = pickedCover ? `url('${pickedCover}')` : '';
}

function clearMusicForm(){
  document.getElementById('mmUrl').value = '';
  document.getElementById('mmTitle').value = '';
  document.getElementById('mmArtist').value = '';
  pickedAudio = null;
  pickedCover = null;
  paintPickedCover();
  const n = document.getElementById('mmFileName');
  if(n) n.innerText = '선택된 파일 없음';
}
document.getElementById('mmCoverBtn')?.addEventListener('click', ()=>{
  if(!isLoggedIn) return;
  pickCoverImage((dataUrl)=>{ pickedCover = dataUrl; paintPickedCover(); });
});
/* 위젯에 따로 달려 있던 ＋ 단추는 없어졌습니다 — 노래 관리는 위젯 목록의
   ⚙ 창 안에 함께 들어 있습니다(openMusicOpt). */
/* 음원은 사진과 달리 줄이지 않고 그대로 넣습니다 —
   compressImage 는 그림용이라 소리 파일에 쓰면 안 됩니다. */
document.getElementById('mmFileBtn').addEventListener('click', ()=>{
  if(!isLoggedIn) return;
  const input = document.createElement('input');
  input.type = 'file'; input.accept = 'audio/*';
  input.addEventListener('change', async ()=>{
    const f = input.files[0];
    if(!f) return;
    const nameEl = document.getElementById('mmFileName');
    const mb = f.size/1048576;
    /* 글자로 바꿔 담느라 실제로는 3분의 1 쯤 더 커집니다. 저장 한도가 1GB 라
       큰 파일 몇 개면 사진 넣을 자리가 없어지므로 미리 알려줍니다. */
    const stored = mb*1.34;
    if(mb > 12 && !confirm(`이 파일은 ${mb.toFixed(1)}MB 입니다.\n저장하면 약 ${stored.toFixed(1)}MB 를 씁니다.\n계속할까요?`)){
      return;
    }
    nameEl.innerText = '읽는 중…';
    try{
      const dataUrl = await new Promise((res, rej)=>{
        const r = new FileReader();
        r.onload = ()=> res(r.result); r.onerror = rej;
        r.readAsDataURL(f);
      });
      pickedAudio = { dataUrl, name: f.name, bytes: f.size };
      nameEl.innerText = `${f.name} (${mb.toFixed(1)}MB → 약 ${stored.toFixed(1)}MB)`;
      // 제목이 비어 있으면 파일 이름을 넣어 둡니다 (확장자는 뗍니다)
      const titleEl = document.getElementById('mmTitle');
      if(!titleEl.value.trim()) titleEl.value = f.name.replace(/\.[^.]+$/, '');
    }catch(e){
      pickedAudio = null;
      nameEl.innerText = '파일을 읽지 못했습니다';
      console.error(e);
    }
  });
  input.click();
});
bindOnce(document.getElementById('mmAddBtn'), async ()=>{
  if(!isLoggedIn) return;
  const url = document.getElementById('mmUrl').value.trim();
  const title = document.getElementById('mmTitle').value.trim();
  const artist = document.getElementById('mmArtist').value.trim();
  if(!title){ alert('제목을 입력해주세요.'); return; }

  let song;
  if(pickedAudio){
    /* 파일이 우선입니다. dataUrl 은 저장할 때 blob:// 로 조각나 들어갑니다. */
    song = { id: Date.now(), src: pickedAudio.dataUrl, title, artist };
  }else{
    const videoId = parseYouTubeId(url);
    if(!videoId){
      alert('유튜브 주소를 넣거나 음원 파일을 골라주세요.\n예) https://youtu.be/dQw4w9WgXcQ');
      return;
    }
    song = { id: Date.now(), videoId, title, artist };
  }
  /* 앨범아트는 파일 곡·유튜브 곡 어느 쪽에도 붙습니다 */
  if(pickedCover) song.cover = pickedCover;
  state.musicList.push(song);
  await storageSet('musicList', state.musicList);
  clearMusicForm();
  renderMusicManageList(); renderMusicWidget();
});
document.getElementById('siteName').addEventListener('change', e=>{ if(!isLoggedIn)return; state.siteName=e.target.value; storageSet('siteName',state.siteName); syncDocTitle(); });
/* 저장은 칸을 벗어날 때(change) 하지만, 탭 제목은 치는 대로 따라가게 둡니다 */
document.getElementById('siteName').addEventListener('input', e=>{ if(isLoggedIn) syncDocTitle(e.target.value); });

document.getElementById('homeIntro').addEventListener('blur', e=>{
  if(!isLoggedIn) return;
  /* 비어 보이면(남은 <br> 하나 등) 빈 글로 — 그래야 '소개글을 입력하세요' 안내가 다시 뜹니다 */
  const html = e.target.innerText.trim() ? e.target.innerHTML : '';
  if(!html) e.target.innerHTML = '';
  if(html === (state.homeIntro || '')) return;
  state.homeIntro = html; storageSet('homeIntro', state.homeIntro);
});
/* ---- 소개글 꾸미기 막대 ----
   글을 고르면 고른 글 바로 위 가운데에 한 줄로 뜹니다. 몸통(body)에 붙어 있어
   창의 90% 축소를 받지 않습니다 — 자리는 화면 좌표로 잽니다. 단추를 누르는 동안
   고른 글이 풀리지 않게 mousedown 을 막고, 색 고르기 창이 열려 있는 동안은
   (HEX 칸에 커서가 들어가 선택이 바뀌어도) 닫지 않습니다. */
(function initHomeFmt(){
  const bar = document.getElementById('hmFmt');
  /* 소개글과 '옮겼을 때 HOME 가운데 글' 두 칸이 같은 막대를 씁니다 — 고른 글이 들어 있는 칸이 ed */
  const eds = ['homeIntro', 'homeDockNote'].map(id=> document.getElementById(id)).filter(Boolean);
  let ed = eds[0];
  if(!bar || !ed) return;
  const hide = ()=> bar.classList.remove('show');
  const place = ()=>{
    if(!isLoggedIn){ hide(); return; }
    if(bar.querySelector('.rt-cpick.open') || bar.contains(document.activeElement)) return;
    const sel = window.getSelection();
    if(!sel || !sel.rangeCount || sel.isCollapsed){ hide(); return; }
    const r = sel.getRangeAt(0);
    const hit = eds.find(x=> x.contains(r.commonAncestorContainer));
    if(!hit){ hide(); return; }
    ed = hit;
    const rect = r.getBoundingClientRect();
    if(!rect.width && !rect.height){ hide(); return; }
    bar.classList.add('show');
    const w = bar.offsetWidth, h = bar.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, rect.left + rect.width / 2 - w / 2));
    let top = rect.top - h - 8;
    if(top < 8) top = rect.bottom + 8;   // 위에 자리가 없으면 아래로
    bar.style.left = left + 'px'; bar.style.top = top + 'px';
  };
  document.addEventListener('selectionchange', ()=>{ clearTimeout(place._t); place._t = setTimeout(place, 30); });
  window.addEventListener('resize', hide);
  bar.addEventListener('mousedown', e=>{ if(!e.target.closest('.cp-hex')) e.preventDefault(); });
  bar.querySelectorAll('button[data-cmd]').forEach(b=>{
    b.addEventListener('click', ()=>{
      ed.focus({preventScroll:true});
      document.execCommand(b.dataset.cmd, false, null);
      place();
    });
  });
  document.getElementById('hmFmtColor')?.addEventListener('input', e=>{
    ed.focus({preventScroll:true});
    toggleForeColor(e.target.value);
  });
  document.getElementById('hmFmtHl')?.addEventListener('input', e=>{
    ed.focus({preventScroll:true});
    applyHighlight(e.target.value);
  });
  /* 바깥을 누르면 닫습니다(색 창 안은 예외) */
  document.addEventListener('mousedown', e=>{
    if(!bar.classList.contains('show')) return;
    if(e.target.closest('#hmFmt') || e.target.closest('#homeIntro') || e.target.closest('#homeDockNote')) return;
    hide();
  });
})();
/* HOME 아이디 — 한 줄짜리라 Enter 는 줄을 바꾸지 않고 마칩니다. Esc 는 되돌립니다. */
(function initHomeHandle(){
  const el = document.getElementById('homeHandle');
  if(!el) return;
  el.addEventListener('keydown', e=>{
    if(e.key === 'Enter'){ e.preventDefault(); el.blur(); }
    else if(e.key === 'Escape'){ el.innerText = state.homeHandle || ''; el.blur(); }
  });
  el.addEventListener('blur', ()=>{
    if(!isLoggedIn) return;
    const v = el.innerText.replace(/\s+/g, ' ').trim();
    el.innerText = v;
    if(v === (state.homeHandle || '')) return;
    state.homeHandle = v;
    storageSet('homeHandle', v);
  });
})();

const introBannerAdj = createAdjustable(
  document.getElementById('introBannerBox'),
  ()=> state.homeBanner,
  (o)=>{ state.homeBanner=o; storageSet('homeBanner', o); }
);

/* ============================================================
   HOME - CARDS (인라인 편집, 드래그 정렬)
   ============================================================ */
bindOnce(document.getElementById('addCardBtn'), async ()=>{
  if(!isLoggedIn) return;
  state.cards.push({ id:Date.now(), name:'', catch:'', genre:'', desc:'', image:blankImg() });
  await storageSet('cards', state.cards);
  renderCards();
});

/* ------------------------------------------------------------
   저장/추가 버튼 중복 실행 방지
   ------------------------------------------------------------
   저장은 await storageSet(...) 을 기다리는 비동기 처리라,
   그 사이에 버튼을 한 번 더 누르면 같은 항목이 두 번 만들어집니다.
   처리 중에는 버튼을 잠그고 한 번만 받습니다.
   ------------------------------------------------------------ */
function bindOnce(el, handler){
  if(!el) return;
  let busy = false;
  el.addEventListener('click', async (e)=>{
    if(busy) return;
    busy = true;
    const wasDisabled = el.disabled;
    el.disabled = true;
    try{ await handler(e); }
    finally{ busy = false; el.disabled = wasDisabled; }
  });
}

/* FLIP 기반 실시간 드래그 재정렬 유틸 */
/* 브라우저 기본 확인 창 대신 쓰는 사이트 모양의 확인 창.
   true/false 를 돌려주므로 confirm() 자리에 await 로 그대로 넣으면 됩니다. */
function siteConfirm(message, okText){
  const ov = document.getElementById('modalConfirm');
  if(!ov) return Promise.resolve(window.confirm(message));   // 옛 HTML 이면 기본 창으로
  return new Promise(res=>{
    const textEl = document.getElementById('confirmText');
    const ok = document.getElementById('confirmOk');
    const cancel = document.getElementById('confirmCancel');
    textEl.innerText = message;
    ok.innerText = okText || '삭제';
    const finish = (v)=>{
      ov.classList.remove('open');
      ok.onclick = null; cancel.onclick = null; ov.onclick = null;
      document.removeEventListener('keydown', onKey, true);
      res(v);
    };
    const onKey = (e)=>{
      if(e.key==='Escape'){ e.stopPropagation(); finish(false); }
      else if(e.key==='Enter'){ e.stopPropagation(); finish(true); }
    };
    ok.onclick = ()=> finish(true);
    cancel.onclick = ()=> finish(false);
    ov.onclick = (e)=>{ if(e.target===ov) finish(false); };
    document.addEventListener('keydown', onKey, true);
    ov.classList.add('open');
    setTimeout(()=>{ try{ ok.focus(); }catch(_){} }, 30);
  });
}

/* 같은 자리를 지키는 것이 아니라 '어떤 항목'인지로 짝을 맞추는 FLIP.
   목록을 통째로 다시 그린 뒤에도 밀려나는 움직임을 보여줄 수 있습니다. */
function flipByKey(container, itemSelector, keyName){
  const before = new Map();
  container.querySelectorAll(itemSelector).forEach(el=>{
    if(el.dataset[keyName]!=null) before.set(el.dataset[keyName], el.getBoundingClientRect());
  });
  return ()=>{
    container.querySelectorAll(itemSelector).forEach(el=>{
      const b = before.get(el.dataset[keyName]);
      if(!b) return;
      const a = el.getBoundingClientRect();
      const dy = b.top - a.top;
      if(!dy) return;
      el.style.transition = 'none';
      el.style.transform = `translateY(${dy}px)`;
      setTimeout(()=>{
        el.style.transition = 'transform .22s ease';
        el.style.transform = '';
      }, 16);
    });
  };
}

function flipCapture(container, itemSelector){
  return new Map(Array.from(container.querySelectorAll(itemSelector)).map(el=>[el, el.getBoundingClientRect()]));
}
function flipPlay(rectsBefore){
  rectsBefore.forEach((before, el)=>{
    const after = el.getBoundingClientRect();
    const dx = before.left - after.left, dy = before.top - after.top;
    if(dx || dy){
      el.style.transition='none';
      el.style.transform = `translate(${dx}px,${dy}px)`;
      requestAnimationFrame(()=>{
        el.style.transition='transform .22s ease';
        el.style.transform='';
      });
    }
  });
}
function reorderArrayByDomOrder(container, itemSelector, arr){
  const domIds = Array.from(container.querySelectorAll(itemSelector)).map(el=> el.dataset.id);
  arr.sort((a,b)=> domIds.indexOf(String(a.id)) - domIds.indexOf(String(b.id)));
}

let draggedCardEl=null;
const cardGridEl = document.getElementById('cardPages');
cardGridEl.addEventListener('dragover', (e)=>{
  e.preventDefault();
  if(!draggedCardEl) return;
  const target = e.target.closest('.dream-card');
  if(!target || target===draggedCardEl || target.parentNode!==draggedCardEl.parentNode) return;
  const rects = flipCapture(cardGridEl, '.dream-card');
  const rect = target.getBoundingClientRect();
  const before = (e.clientX - rect.left) < rect.width/2;
  target.parentNode.insertBefore(draggedCardEl, before?target:target.nextSibling);
  flipPlay(rects);
});
cardGridEl.addEventListener('drop', (e)=> e.preventDefault());

function renderCards(){
  const wrap=document.getElementById('cardPages');
  if(!wrap) return;
  wrap.innerHTML='';
  /* 여섯 장씩 끊어 담고, 마지막 장이 덜 차도 격자 높이는 그대로 둡니다 */
  const pageCount = Math.max(1, Math.ceil(state.cards.length/CARDS_PER_PAGE));
  const grids=[];
  for(let n=0;n<pageCount;n++){
    const page=document.createElement('div'); page.className='card-page';
    const g=document.createElement('div'); g.className='card-grid';
    page.appendChild(g); wrap.appendChild(page); grids.push(g);
  }
  state.cards.forEach((c, ci)=>{
    const grid = grids[Math.floor(ci/CARDS_PER_PAGE)];
    const el=document.createElement('div');
    el.className='dream-card' + (c.link ? ' has-link' : ''); el.draggable=isLoggedIn; el.dataset.id=c.id;
    el.innerHTML = `
      <div class="adjustable-img dc-adjustable"><div class="adj-layer"></div>
        <button class="adj-empty" data-editonly>＋ 사진 추가</button>
        <div class="dc-tools">
          <button class="dc-link${c.link ? ' on' : ''}" data-editonly title="${c.link ? '링크 수정' : '링크 추가'}">🔗</button>
          <button class="adj-change" data-editonly>📷</button>
        </div></div>
      <div class="dc-grad"></div>
      <span class="dc-drag" data-editonly>⠿</span>
      <button class="dc-del" data-editonly>✕</button>
      <div class="dc-content">
        <div class="dc-genre" contenteditable="${isLoggedIn}" data-f="genre">${escapeHtml(c.genre)}</div>
        <div class="dc-name" contenteditable="${isLoggedIn}" data-f="name">${escapeHtml(c.name)}</div>
        <div class="dc-catch" contenteditable="${isLoggedIn}" data-f="catch">${escapeHtml(c.catch)}</div>
        <div class="dc-desc" contenteditable="${isLoggedIn}" data-f="desc">${escapeHtml(c.desc)}</div>
      </div>`;

    el.querySelectorAll('[data-f]').forEach(fieldEl=>{
      fieldEl.addEventListener('blur', ()=>{
        if(!isLoggedIn) return;
        c[fieldEl.dataset.f] = fieldEl.innerText;
        storageSet('cards', state.cards);
      });
      fieldEl.addEventListener('mousedown', ev=> ev.stopPropagation());
    });

    el.querySelector('.dc-del').addEventListener('click', async (ev)=>{
      ev.stopPropagation(); if(!isLoggedIn) return;
      state.cards = state.cards.filter(x=>x.id!==c.id);
      await storageSet('cards', state.cards); renderCards();
    });

    /* 링크 — 편집 모드에서는 🔗 로 걸고, 보기 모드에서는 사진을 누르면 갑니다.
       편집 모드에서 사진을 눌러도 가지 않습니다(그때 사진은 끌어서 자리를 잡는
       자리입니다). 링크가 없으면 아무 일도 없습니다.
       c.link 는 누르는 순간에 읽습니다 — 링크를 바꿔도 카드를 다시 그릴 필요가
       없고, 모양(has-link / on)만 applyCardLinkLook 이 고칩니다. */
    el.querySelector('.dc-link').addEventListener('click', (ev)=>{
      ev.stopPropagation(); if(!isLoggedIn) return;
      openCardLinkModal(c);
    });
    el.querySelector('.dc-adjustable').addEventListener('click', ()=>{
      if(isLoggedIn || !c.link) return;
      window.open(c.link, '_blank', 'noopener');
    });

    createAdjustable(
      el.querySelector('.dc-adjustable'),
      ()=>c.image,
      (o)=>{ c.image=o; storageSet('cards', state.cards); },
      { onAdjustToggle:(active)=>{ el.draggable = isLoggedIn && !active; } }
    );

    el.addEventListener('dragstart', ()=>{ draggedCardEl=el; el.classList.add('dragging'); });
    el.addEventListener('dragend', async ()=>{
      el.classList.remove('dragging');
      if(draggedCardEl){
        reorderArrayByDomOrder(wrap, '.dream-card', state.cards);
        await storageSet('cards', state.cards);
      }
      draggedCardEl=null;
    });
    grid.appendChild(el);
  });
  // 장 수가 줄었을 수 있으니 현재 장을 범위 안으로 맞춰 다시 세웁니다
  setCardPage(Math.min(cardPageIdx, pageCount-1), false);
}

/* ---- 카드 링크 창 ----
   저장되는 것은 카드의 link 한 칸(문자열)입니다. 없던 칸이라 예전 카드에는
   아예 없고, 그것이 곧 '링크 없음'입니다(migrateCard 는 모르는 칸을 지우지
   않으므로 따로 손볼 것이 없습니다). 링크를 뗄 때 칸을 지우지 않고 ''
   로 두는 까닭: 저장 층이 칸 단위로 합쳐 쓰는 경우에도 확실히 비워집니다. */
let cardLinkTarget = null;
/* 적힌 주소를 걸 수 있는 모양으로 — 'naver.com' 처럼 앞을 빼고 적어도
   https:// 를 붙여 받아 줍니다. http·https 가 아니면(javascript: 같은 것)
   null 을 돌려 막습니다. */
function normalizeCardLink(raw){
  let v = String(raw || '').trim();
  if(!v) return '';
  if(!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
  try{
    const u = new URL(v);
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null;
  }catch(_){ return null; }
}
function applyCardLinkLook(c){
  const el = document.querySelector(`.dream-card[data-id="${c.id}"]`);
  if(!el) return;
  el.classList.toggle('has-link', !!c.link);
  const b = el.querySelector('.dc-link');
  if(b){ b.classList.toggle('on', !!c.link); b.title = c.link ? '링크 수정' : '링크 추가'; }
}
function openCardLinkModal(c){
  cardLinkTarget = c;
  const has = !!c.link;
  document.getElementById('clHeading').innerText = has ? '링크 수정' : '링크 추가';
  const input = document.getElementById('clUrl');
  input.value = c.link || '';
  document.getElementById('clError').style.display = 'none';
  document.getElementById('clDeleteBtn').style.display = has ? '' : 'none';
  openModal('modalCardLink');
  setTimeout(()=>{ try{ input.focus(); input.select(); }catch(_){} }, 30);
}
async function commitCardLink(link){
  const c = cardLinkTarget;
  cardLinkTarget = null;
  closeModal('modalCardLink');
  /* 창이 떠 있는 사이 카드가 지워졌으면 저장할 곳이 없습니다 */
  if(!c || !isLoggedIn || !state.cards.includes(c)) return;
  c.link = link || '';
  applyCardLinkLook(c);
  await storageSet('cards', state.cards);
}
document.getElementById('clSaveBtn')?.addEventListener('click', ()=>{
  const raw = document.getElementById('clUrl').value;
  const link = normalizeCardLink(raw);
  if(link === null){ document.getElementById('clError').style.display = 'block'; return; }
  commitCardLink(link);   // 비워서 저장하면 '' — 링크를 떼는 것과 같습니다
});
document.getElementById('clDeleteBtn')?.addEventListener('click', ()=> commitCardLink(''));
document.getElementById('clUrl')?.addEventListener('keydown', (e)=>{
  if(e.key === 'Enter' && !e.isComposing){ e.preventDefault(); document.getElementById('clSaveBtn').click(); }
});

/* ============================================================
   본문 링크 (ARCHIVE·LOG·메모·자유 서술 공용, 2026-12-06)
   ============================================================
   툴바의 🔗 하나로 합니다.
   - 글자를 골라 누르면 주소만 묻고 그 글자를 링크로 감쌉니다(안의 서식은 그대로).
   - 아무것도 고르지 않고 누르면 이름과 주소를 묻습니다. 이름을 비우면 주소가
     그대로 글자가 됩니다.
   - 이미 걸린 링크 안에서 누르면 그 링크를 고치거나 풀 수 있습니다.
   - 주소는 홈 카드 링크와 같은 검사(normalizeCardLink): http·https 만.
   - 링크 글자를 Backspace·Delete 로 한 글자라도 지우면 링크가 풀립니다
     (initLinkBreakKeys).
   창이 떠 있는 동안 편집기의 선택이 풀리므로, 누르는 순간의 구간을 복사해
   두었다가 창을 닫을 때 되돌립니다(사진·코드 삽입과 같은 방법). */
let plState = null;   // {editor, range, anchor, save, done}
function linkAround(node, editor){
  while(node && node !== editor){
    if(node.nodeType === 1 && node.tagName === 'A') return node;
    node = node.parentNode;
  }
  return null;
}
function linkInRange(range, editor){
  const a = linkAround(range.startContainer, editor) || linkAround(range.endContainer, editor);
  if(a) return a;
  return null;
}
function openPostLink(editorId, save){
  const editor = document.getElementById(editorId);
  if(!editor || !isLoggedIn) return;
  const sel = window.getSelection();
  let range = (sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer))
    ? sel.getRangeAt(0).cloneRange() : null;
  if(!range){ range = document.createRange(); range.selectNodeContents(editor); range.collapse(false); }
  /* 복사 칸·코드 안에는 걸지 않습니다 — 그대로 복사되어야 하는 글입니다 */
  const host = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentNode;
  if(host && host.closest && host.closest('.copy-box, .code-block, .code-embed, .html-embed')){
    return;
  }
  const anchor = linkInRange(range, editor);
  const picked = !range.collapsed && range.toString().trim() !== '';
  plState = { editor, range, anchor, save, done:false };
  const nameRow = document.getElementById('pkNameRow');
  const name = document.getElementById('pkName');
  const url = document.getElementById('pkUrl');
  document.getElementById('pkHeading').innerText = anchor ? '링크 수정' : '링크 걸기';
  document.getElementById('pkRemoveBtn').style.display = anchor ? '' : 'none';
  document.getElementById('pkError').style.display = 'none';
  /* 이름 칸: 고른 글자가 있으면 그 글자가 이름이라 숨깁니다 */
  const showName = anchor ? true : !picked;
  nameRow.classList.toggle('hide', !showName);
  name.value = anchor ? anchor.textContent : '';
  url.value = anchor ? (anchor.getAttribute('href') || '') : '';
  openModal('modalPostLink');
  setTimeout(()=>{
    try{ const f = (showName && !anchor) ? name : url; f.focus(); f.select(); }catch(_){}
  }, 30);
}
function bindLinkButton(btn, editorId){
  if(!btn) return;
  btn.addEventListener('mousedown', e=> e.preventDefault());
  btn.addEventListener('click', ()=> openPostLink(editorId, null));
}
function makeLinkEl(href){
  const a = document.createElement('a');
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}
function unwrapLink(a){
  const p = a.parentNode;
  if(!p) return;
  while(a.firstChild) p.insertBefore(a.firstChild, a);
  p.removeChild(a);
}
function plRestore(){
  const st = plState;
  if(!st) return null;
  st.editor.focus({preventScroll:true});
  const sel = window.getSelection();
  sel.removeAllRanges();
  try{ sel.addRange(st.range); }catch(_){}
  return st;
}
function plFinish(){
  const st = plState;
  if(!st) return;
  st.done = true;
  plState = null;
  if(st.save) st.save();
  /* 편집기의 저장 감지(arcEditSnapshot 등)가 바뀐 것을 알도록 */
  st.editor.dispatchEvent(new Event('input', {bubbles:true}));
}
function placeCaretAfter(node, filler){
  const sel = window.getSelection();
  const r = document.createRange();
  /* 새로 넣은 링크는 바로 뒤에 커서를 두면 이어 치는 글이 링크 안으로 들어가는
     일이 있어, 뒤에 빈칸 하나를 두고 그 뒤에 커서를 놓습니다. 이미 있던 글을
     감싸거나 고친 경우에는 글을 바꾸지 않도록 빈칸을 더하지 않습니다. */
  let next = node.nextSibling;
  if(!filler){ r.setStartAfter(node); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); return; }
  if(!(next && next.nodeType === 3 && /^[\s\u00a0]/.test(next.data))){
    next = document.createTextNode('\u00a0');
    node.parentNode.insertBefore(next, node.nextSibling);
  }
  r.setStart(next, 1); r.collapse(true);
  sel.removeAllRanges(); sel.addRange(r);
}
function commitPostLink(){
  const st = plState;
  if(!st) return;
  const href = normalizeCardLink(document.getElementById('pkUrl').value);
  if(!href){ document.getElementById('pkError').style.display = 'block'; return; }
  const nameShown = !document.getElementById('pkNameRow').classList.contains('hide');
  const nameVal = document.getElementById('pkName').value.trim();
  closeModal('modalPostLink');
  plRestore();
  if(st.anchor && st.anchor.isConnected){
    st.anchor.setAttribute('href', href);
    st.anchor.target = '_blank'; st.anchor.rel = 'noopener noreferrer';
    const want = nameVal || href;
    if(st.anchor.textContent !== want) st.anchor.textContent = want;
    placeCaretAfter(st.anchor, false);
  } else if(!st.range.collapsed && !nameShown){
    const a = makeLinkEl(href);
    /* 고른 구간 안에 이미 있던 링크는 풀고 새로 감쌉니다(링크 안의 링크 방지) */
    const frag = st.range.extractContents();
    frag.querySelectorAll && frag.querySelectorAll('a').forEach(unwrapLink);
    a.appendChild(frag);
    st.range.insertNode(a);
    placeCaretAfter(a, false);
  } else {
    if(!st.range.collapsed) st.range.deleteContents();
    const a = makeLinkEl(href);
    a.textContent = nameVal || href;
    st.range.insertNode(a);
    placeCaretAfter(a, true);
  }
  plFinish();
}
function removePostLink(){
  const st = plState;
  if(!st) return;
  closeModal('modalPostLink');
  plRestore();
  if(st.anchor && st.anchor.isConnected) unwrapLink(st.anchor);
  plFinish();
}
document.getElementById('pkSaveBtn')?.addEventListener('click', commitPostLink);
document.getElementById('pkRemoveBtn')?.addEventListener('click', removePostLink);
['pkUrl','pkName'].forEach(id=>{
  document.getElementById(id)?.addEventListener('keydown', (e)=>{
    if(e.key === 'Enter' && !e.isComposing){ e.preventDefault(); commitPostLink(); }
  });
});
/* ✕·취소·바깥 클릭·Escape 어느 것으로 닫혀도 커서를 원래 자리로 돌려 놓습니다 */
(function(){
  const ov = document.getElementById('modalPostLink');
  if(!ov) return;
  new MutationObserver(()=>{
    if(ov.classList.contains('open') || !plState || plState.done) return;
    plRestore();
    plState = null;
  }).observe(ov, {attributes:true, attributeFilter:['class']});
})();

/* ---- 링크 글자를 지우면 링크가 풀립니다 ----
   쓰는 중인 칸 어디서든: 커서가 링크 안에 있거나(Backspace 는 바로 뒤,
   Delete 는 바로 앞도) 고른 구간이 링크에 걸쳐 있을 때 Backspace·Delete 를
   누르면, 먼저 그 링크를 풀어 평범한 글자로 되돌린 뒤 지우기를 그대로 합니다. */
function linkBesideCaret(range, back){
  let n = range.startContainer, off = range.startOffset;
  if(n.nodeType === 3){
    if(back ? off > 0 : off < n.data.length) return null;
    let s = back ? n.previousSibling : n.nextSibling;
    return s && s.nodeType === 1 && s.tagName === 'A' ? s : null;
  }
  const s = n.childNodes[back ? off - 1 : off];
  return s && s.nodeType === 1 && s.tagName === 'A' ? s : null;
}
(function initLinkBreakKeys(){
  document.addEventListener('keydown', (e)=>{
    if(e.key !== 'Backspace' && e.key !== 'Delete') return;
    if(e.isComposing) return;
    const t = e.target;
    if(!(t instanceof Element) || !t.isContentEditable) return;
    const sel = window.getSelection();
    if(!sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    const editor = t.closest('[contenteditable="true"]') || t;
    const hit = new Set();
    const a1 = linkAround(r.startContainer, editor); if(a1) hit.add(a1);
    const a2 = linkAround(r.endContainer, editor); if(a2) hit.add(a2);
    if(r.collapsed){
      const b = linkBesideCaret(r, e.key === 'Backspace'); if(b) hit.add(b);
    } else {
      editor.querySelectorAll('a').forEach(a=>{ try{ if(r.intersectsNode(a)) hit.add(a); }catch(_){} });
    }
    if(!hit.size) return;
    let sc = r.startContainer, so = r.startOffset, ec = r.endContainer, eo = r.endOffset;
    /* 커서가 링크 요소 자체를 가리키면 풀린 뒤의 자리로 옮겨 둡니다 */
    const lift = (c, o)=> hit.has(c) ? [c.parentNode, Array.prototype.indexOf.call(c.parentNode.childNodes, c) + o] : [c, o];
    [sc, so] = lift(sc, so); [ec, eo] = lift(ec, eo);
    hit.forEach(unwrapLink);
    try{
      const nr = document.createRange();
      nr.setStart(sc, so); nr.setEnd(ec, eo);
      sel.removeAllRanges(); sel.addRange(nr);
    }catch(_){}
    /* 지우기는 브라우저 기본 동작에 맡깁니다 */
  }, true);
})();

/* ============================================================
   PAIR
   ============================================================ */
let currentPairFilter='all';
/* 지금 보고 있는 폴더. 카테고리를 옮기면 renderPairPosts 가 그 카테고리의 첫
   폴더로 스스로 고쳐 잡습니다(OC 와 같은 방식 — 폴더 기억은 카테고리별이 아닙니다). */
/* ---- '전체' 폴더 ----
   카테고리 안의 모든 폴더 내용을 한 번에 보는 자리입니다. 진짜 폴더가 아니라
   목록 맨 위에 끼워 넣는 **가짜 한 줄**이라 저장된 데이터에는 없습니다 —
   글의 folderId 는 늘 진짜 폴더를 가리킵니다. 그래서 이름 바꾸기·지우기·
   끌어다 놓기·순서 바꾸기가 모두 막혀 있습니다(renderFolderDropdown 의 f.all).
   기본값이기도 합니다: 고른 것이 없으면 목록의 첫 줄이 열리는데 그 첫 줄이
   이제 '전체'입니다. */
const ALL_FOLDER_ID = '__all';
const ALL_FOLDER_LABEL = '전체';
function withAllFolder(list){
  return [{ id:ALL_FOLDER_ID, name:ALL_FOLDER_LABEL, all:true }].concat(list || []);
}
function isAllFolderId(id){ return id === ALL_FOLDER_ID; }

let currentPairFolderId = ALL_FOLDER_ID;
let draggedPairId = null;
let currentOcFilter = 'all';        // PAIR 과 마찬가지로 '전체'부터 보여줍니다
let currentArchiveCategory='review';   // ARCHIVE 첫 진입은 REVIEW(주인 요청 — 예전엔 PROMPT)
let selectMode=false;
let selectedPairIds=new Set();

/* 만든 순서(새 글이 앞)로 늘어놓습니다 — PAIR·OC 목록이 함께 씁니다.
   저장된 배열 순서를 그대로 쓰면 안 됩니다. 새 글은 맨 앞에 넣지만, 그 뒤로
   폴더·카테고리를 옮기고 지우는 사이 순서가 섞여서 실제 데이터에서는 이미
   만든 날짜와 어긋나 있습니다(가장 최근 글이 세 번째에 있는 식).
   글 id 가 만든 시각(Date.now())이라 이걸로 다시 세웁니다.
   원본 배열은 건드리지 않습니다 — 순서를 바꾸면 저장까지 따라갑니다. */
function byNewest(list){
  return list.slice().sort((a,b)=> (Number(b.id)||0) - (Number(a.id)||0));
}

/* 새 글은 지금 보고 있는 분류로 들어갑니다.
   '전체'를 보고 있으면 맨 앞 분류로, 분류가 하나도 없으면 분류 없이. */
function newPostType(nav){
  const cur = nav.get();
  if(cur !== 'all') return cur;
  const first = nav.cats()[0];
  return first ? first.id : '';
}

bindOnce(document.getElementById('writePairBtn'), async ()=>{
  if(!isLoggedIn) return;
  /* 이름·부제목은 비워 둡니다 — 입력칸의 안내 문구(placeholder)만 보이고,
     쓰는 사람이 예시 글자를 지울 필요가 없습니다. */
  /* 새 글은 지금 보고 있는 분류의 **보고 있는 폴더**로 들어갑니다. '전체'를
     보고 있으면 고른 폴더가 없으므로 그 분류의 첫 폴더로 넣습니다(OC 와 같습니다). */
  const type = newPostType(PAIR_CAT_NAV);
  const folders = pairFoldersOf(type);
  const folderId = (currentPairFilter !== 'all' && folders.some(f=>f.id===currentPairFolderId))
    ? currentPairFolderId : (folders[0] ? folders[0].id : PAIR_DEFAULT_FOLDER);
  const post = migratePost({ id:Date.now(), type, title:'', folderId });
  // 새 글은 맨 앞에 쌓입니다 — 첫 페이지 왼쪽 위에서 바로 보입니다
  state.pairPosts.unshift(post);
  await storageSet('pairPosts', state.pairPosts);
  pairPage = 1;
  renderPairPosts();
  openPairDetail(post.id);
});

document.getElementById('selectPairBtn').addEventListener('click', ()=>{
  selectMode=!selectMode;
  selectedPairIds.clear();
  document.getElementById('selectPairBtn').innerText = selectMode ? '선택 취소' : '선택';
  document.getElementById('pairSelectBar').style.display = selectMode ? 'flex' : 'none';
  renderPairPosts();
});
function updateSelectCountLabel(){
  document.getElementById('selectCountLabel').innerText = `${selectedPairIds.size}개 선택됨`;
}
document.getElementById('deleteSelectedBtn').addEventListener('click', async ()=>{
  if(selectedPairIds.size===0) return;
  if(!await siteConfirm(`선택한 ${selectedPairIds.size}개 글을 삭제할까요?`)) return;
  state.pairPosts = state.pairPosts.filter(p=>!selectedPairIds.has(p.id));
  await storageSet('pairPosts', state.pairPosts);
  selectedPairIds.clear();
  renderPairPosts();
});
/* PC 는 4열 x 2행 = 8개, 모바일은 2열 x 2행 = 4개.
   CSS 의 .post-grid 열 수와 반드시 짝을 맞춰야 합니다.
   (isMobileWidth 는 갤러리 쪽과 같은 기준을 씁니다 — 아래 MOBILE_MQ 참고) */
function pairPerPage(){ return isMobileWidth() ? 4 : 8; }
let pairPage = 1;

/* ---- PAIR 폴더 ----
   OC 와 같은 모양입니다(폴더는 카테고리에 딸리고, 상단바 드롭다운으로 고릅니다).
   다른 점은 카테고리가 없을 수도 있다는 것 하나뿐이라, 그때는 빈 ctx 를
   돌려주고 드롭다운 자체를 그리지 않습니다. */
function pairFolderCtx(catId){
  const cat = pairCatOf(catId);
  if(!cat) return { getList:()=>[], hideBlur:true, canDelete:()=>false,
                    save:()=>Promise.resolve(), rerender:()=>renderPairPosts() };
  const countIn = (f)=> state.pairPosts.filter(x=> x.type===cat.id && pairFolderIdOf(x)===f.id).length;
  return {
    getList: ()=> pairFoldersOf(cat.id),
    hideBlur: true,          // PAIR 도 '썸네일 흐리게'는 쓰지 않습니다
    blurHint: '',
    canDelete: ()=> pairFoldersOf(cat.id).length>1,   // 마지막 폴더는 남겨둡니다
    deleteWarn: (f)=>{
      const n = countIn(f);
      if(n===0) return `'${f.name}' 폴더를 삭제합니다.`;
      const fallbackName = pairFoldersOf(cat.id).find(x=>x!==f).name;
      return `'${f.name}' 폴더를 삭제합니다. 안에 있는 글 ${n}개는 지워지지 않고 '${fallbackName}' 폴더로 옮겨집니다.`;
    },
    newFolder: (base)=> ({ ...base, id:'prf'+Date.now(), blur:false }),
    onCreate: (f)=>{ currentPairFolderId = f.id; pairPage = 1; },
    onDelete: async (f)=>{
      const remaining = pairFoldersOf(cat.id).filter(x=>x!==f);
      const fallback = remaining[0].id;
      state.pairPosts.forEach(x=>{ if(x.type===cat.id && x.folderId===f.id) x.folderId = fallback; });
      cat.folders = remaining;
      if(currentPairFolderId===f.id){ currentPairFolderId = fallback; pairPage = 1; }
      await savePair();
    },
    save: ()=> storageSet('pairCats', state.pairCats),
    rerender: ()=> renderPairPosts()
  };
}
const PAIR_FOLDER_DD = {
  rootId: 'pairFolderDD',
  bodyId: 'postGrid',        // 폴더를 바꿀 때 옆으로 미끄러지는 칸
  folders: ()=> withAllFolder(pairFoldersOf(currentPairFilter)),
  currentId: ()=> currentPairFolderId,
  ctx: ()=> pairFolderCtx(currentPairFilter),
  select: (f)=>{ currentPairFolderId=f.id; pairPage=1; selectedPairIds.clear(); renderPairPosts(); },
  draggedId: ()=> draggedPairId,
  onDrop: async (f)=>{
    const ids = new Set(selectedPairIds); ids.add(draggedPairId);
    state.pairPosts.forEach(x=>{ if(ids.has(x.id)) x.folderId = f.id; });
    draggedPairId=null; selectedPairIds.clear();
    updateSelectCountLabel();
    await savePair();
    renderPairPosts();
  }
};
function renderPairFolderBar(){ renderFolderDropdown(PAIR_FOLDER_DD); }

/* 이 글이 잠긴 비밀 폴더 안에 있으면 그 폴더를, 아니면 null 을 돌려줍니다.
   '전체' 목록은 카테고리를 가리지 않으므로 글마다 자기 카테고리의 폴더 목록에서
   찾아야 합니다(OC 의 ocLockedFolderOf 와 같습니다). */
function pairLockedFolderOf(p){
  const cat = pairCatOf(p.type);
  if(!cat) return null;
  const id = pairFolderIdOf(p);
  const folder = pairFoldersOf(cat.id).find(f=>f.id===id);
  return folder && folderLocked(folder) ? folder : null;
}

function renderPairPosts(){
  const grid=document.getElementById('postGrid'); grid.innerHTML='';
  const pagSlot=document.getElementById('pairPagination');
  if(pagSlot) pagSlot.innerHTML='';
  const lockedPanel=document.getElementById('pairLockedPanel');
  if(lockedPanel) lockedPanel.remove();

  /* 카테고리가 지워졌으면 '전체'로 되돌립니다(OC 와 같은 자기 치유) */
  if(currentPairFilter!=='all' && !state.pairCats.some(c=>c.id===currentPairFilter)){
    currentPairFilter = defaultCatId(PAIR_CAT_NAV);
  }
  /* 폴더는 카테고리마다 따로라 '전체'에서는 고를 수가 없습니다 — 단추째 감춥니다 */
  const isAll = currentPairFilter==='all';
  const folderDD = document.getElementById('pairFolderDD');
  if(folderDD) folderDD.style.display = isAll ? 'none' : '';

  let list;
  if(isAll){
    /* 카테고리·폴더를 가리지 않고 늘어놓습니다. 잠긴 비밀 폴더의 글도 목록에는
       나오되 아래에서 가려 그립니다(없는 척하면 '여기엔 아무것도 없다'가
       새어 나갑니다). */
    list = byNewest(state.pairPosts);
  }else if(isAllFolderId(currentPairFolderId)){
    /* '전체' 폴더 — 카테고리 안의 폴더를 가리지 않고 모읍니다. 잠긴 비밀
       폴더의 글도 목록에는 나오되 아래에서 가려 그립니다(카테고리 '전체'와
       같은 규칙이고, 카드를 그리는 쪽은 손대지 않아도 됩니다). */
    renderPairFolderBar();
    list = byNewest(state.pairPosts.filter(p=> p.type===currentPairFilter));
  }else{
    const folders = pairFoldersOf(currentPairFilter);
    const folder = folders.find(f=>f.id===currentPairFolderId) || folders[0];
    if(!folder){ grid.innerHTML='<div class="empty-note">아직 작성된 글이 없어요.</div>'; return; }
    currentPairFolderId = folder.id;
    renderPairFolderBar();

    /* 잠긴 비밀 폴더는 목록을 그리지 않습니다 */
    if(folderLocked(folder)){
      const panel=document.createElement('div');
      panel.className='gallery-locked'; panel.id='pairLockedPanel';
      panel.innerHTML='<div class="gl-icon">🔒</div><div class="gl-text">비밀 폴더입니다.</div>'
        + '<button type="button" class="btn-ghost">비밀번호 입력</button>';
      panel.querySelector('button').addEventListener('click', ()=> openFolderUnlock(folder, ()=> renderPairPosts()));
      document.querySelector('.pair-body').appendChild(panel);
      return;
    }
    list = byNewest(state.pairPosts.filter(p=>
      p.type===currentPairFilter && pairFolderIdOf(p)===folder.id));
  }
  if(list.length===0){ grid.innerHTML='<div class="empty-note">아직 작성된 글이 없어요.</div>'; return; }

  const perPage = pairPerPage();
  const totalPages = Math.max(1, Math.ceil(list.length/perPage));
  if(pairPage>totalPages) pairPage=totalPages;
  if(pairPage<1) pairPage=1;
  const start=(pairPage-1)*perPage;
  const pageItems = list.slice(start, start+perPage);

  pageItems.forEach(p=>{
    const el=document.createElement('div');
    /* 잠긴 비밀 폴더의 글은 '전체'에서만 마주칩니다 — 카테고리 안에서는 폴더째
       가려지고, 편집 모드에서는 folderLocked() 가 늘 false 이기 때문입니다.
       빈 줄 두 개(&nbsp;)는 지우면 안 됩니다 — 그 칸만 높이가 달라집니다. */
    const lockedFolder = pairLockedFolderOf(p);
    el.className='post-card'+(selectMode?' selectable':'')+(lockedFolder?' locked':'');
    el.dataset.id = p.id;
    const checked = selectedPairIds.has(p.id);
    el.innerHTML = `${selectMode?`<div class="post-check ${checked?'checked':''}">${checked?'✓':''}</div>`:''}
      <div class="post-thumb"></div>
      ${lockedFolder
        ? `<div class="post-info oc-lock-info"><div class="post-title">&nbsp;</div>
             <div class="post-catch">&nbsp;</div><span class="oc-lock-mark">LOCKED</span></div>`
        : `<div class="post-info"><div class="post-title">${escapeHtml(p.title)}</div>
             <div class="post-catch">${escapeHtml(p.subtitle||'')}</div></div>`}`;
    el.addEventListener('click', ()=>{
      if(selectMode){
        if(selectedPairIds.has(p.id)) selectedPairIds.delete(p.id); else selectedPairIds.add(p.id);
        updateSelectCountLabel();
        renderPairPosts();
      }else if(lockedFolder){
        /* 폴더를 직접 열 때와 같은 창입니다. 열어둔 기록은 사이트 전체가 함께
           쓰므로, 여기서 풀면 그 폴더도 함께 풀립니다. */
        openFolderUnlock(lockedFolder, ()=>{ renderPairPosts(); openPairDetail(p.id); });
      }else{
        openPairDetail(p.id);
      }
    });
    grid.appendChild(el);
    /* 선택 모드에서는 카드를 끌어 상단바의 폴더 단추 위로 가져가면 폴더를
       옮길 수 있습니다(OC·PROMPT 와 같습니다). */
    if(selectMode && isLoggedIn){
      el.draggable = true;
      el.addEventListener('dragstart', ()=>{ draggedPairId=p.id; el.classList.add('dragging'); });
      el.addEventListener('dragend', ()=>{ el.classList.remove('dragging'); draggedPairId=null; });
    }
    // 목록 썸네일도 표시용 축소본으로 (박스는 250px 안팎, 원본은 800px대).
    // 붙인 뒤에 호출해야 실제 폭을 잴 수 있다.
    /* 사진은 여기서만 칠합니다(OC 목록과 같습니다). 예전에는 위 마크업에 저장된
       값을 그대로 url() 로 넣었는데, 그 값은 사진 자체가 아니라 'blob://…' 이라는
       참조라서 브라우저가 읽지 못하고 콘솔에 오류를 남겼습니다. applyThumbBg 는
       참조를 풀고, 사진이 아직 안 왔으면 도착할 때 칠합니다. */
    const thumbSrc = p.headerImage && p.headerImage.src;
    const thumbEl = el.querySelector('.post-thumb');
    if(thumbSrc) applyThumbBg(thumbEl, thumbSrc);
    applyThumbPos(thumbEl, p);
    if(selectMode && thumbSrc) addThumbPanControl(el, thumbEl, p, savePair);
  });

  // 마지막 페이지가 덜 차도 격자 높이가 그대로 유지되도록 빈 자리를 채웁니다
  for(let i=pageItems.length;i<perPage;i++){
    const slot=document.createElement('div'); slot.className='post-slot';
    grid.appendChild(slot);
  }

  if(pagSlot && totalPages>1){
    const pag = pagerHtml(totalPages, pairPage);
    pagSlot.innerHTML = `<div class="log-pagination">${pag}</div>`;
    pagSlot.querySelectorAll('.log-pg-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        if(btn.dataset.pg==='prev') pairPage=Math.max(1,pairPage-1);
        else if(btn.dataset.pg==='next') pairPage=Math.min(totalPages,pairPage+1);
        else pairPage=Number(btn.dataset.pg);
        renderPairPosts();
      });
    });
  }
}

let currentPairPostId=null;
function getCurrentPost(){ return state.pairPosts.find(x=>x.id===currentPairPostId); }

function openPairDetail(id){
  currentPairPostId=id;
  const p=getCurrentPost();
  prefetchDetailImgs(p);   // 갤러리를 뺀 첫 화면 사진만
  /* 화면을 먼저 켜고 나서 그립니다 — 숨은 상태에서는 사진 칸의 폭·높이가 0 이라
     '꽉 채우는 배율'을 계산할 수 없어 확대가 안 된 크기로 한 번 그렸다가
     곧바로 확대되는 것이 눈에 보입니다. 같은 작업 안에서 이어 하므로
     화면이 중간 상태로 그려지지는 않습니다. */
  /* 창이 아니라 화면입니다 — HOME·PAIR·OC·ARCHIVE 를 오가는 그 통로를
     그대로 씁니다. 목록으로 돌아올 때 보던 쪽을 되살리려고 지금 쪽을
     적어 둡니다(뒤로 단추와 사이드바 메뉴 둘 다 여기서 읽습니다). */
  pairListPage = pairPage;
  openDetailView('pair-detail');
  fillPairDetail(p);
  // 혹시 폭이 아직 안 잡혔을 때를 대비한 한 번 더 (rAF는 백그라운드 탭에서 실행되지 않아 setTimeout)
  setTimeout(()=>{
    if(pdCharImgAdj) pdCharImgAdj.paint();
    if(pdPersonaImgAdj) pdPersonaImgAdj.paint();
    if(pdHeaderImgAdj) pdHeaderImgAdj.paint();
    if(pdSideImgAdj) pdSideImgAdj.paint();
  });
}

let pdCharImgAdj=null, pdPersonaImgAdj=null, pdHeaderImgAdj=null, pdSideImgAdj=null;
function initPairImageAdjusters(){
  pdSideImgAdj = createAdjustable(document.getElementById('pdSideImgBox'),
    ()=>{ const post=getCurrentPost(); return post ? post.sideImage : blankImg(); },
    (o)=>{ const post=getCurrentPost(); if(!post) return; post.sideImage=o; storageSet('pairPosts',state.pairPosts); });
  pdCharImgAdj = createAdjustable(document.getElementById('pdCharImgBox'),
    ()=>{ const post=getCurrentPost(); return post ? post.char.image : blankImg(); },
    (o)=>{ const post=getCurrentPost(); if(!post) return; post.char.image=o; storageSet('pairPosts',state.pairPosts); });
  pdPersonaImgAdj = createAdjustable(document.getElementById('pdPersonaImgBox'),
    ()=>{ const post=getCurrentPost(); return post ? post.persona.image : blankImg(); },
    (o)=>{ const post=getCurrentPost(); if(!post) return; post.persona.image=o; storageSet('pairPosts',state.pairPosts); });
  pdHeaderImgAdj = createAdjustable(document.getElementById('pdHeaderImgBox'),
    ()=>{ const post=getCurrentPost(); return post ? post.headerImage : blankImg(); },
    (o)=>{ const post=getCurrentPost(); if(!post) return; post.headerImage=o; storageSet('pairPosts',state.pairPosts); renderPairPosts(); });
}

function fillPairDetail(p){
  const titleInput=document.getElementById('pdTitleInput');
  titleInput.value=p.title; titleInput.readOnly=!isLoggedIn;
  titleInput.oninput=()=>{ if(!isLoggedIn)return; p.title=titleInput.value; storageSet('pairPosts',state.pairPosts); renderPairPosts(); };

  const subtitleInput=document.getElementById('pdSubtitleInput');
  if(p.subtitle==null) p.subtitle='';
  subtitleInput.value=p.subtitle; subtitleInput.readOnly=!isLoggedIn;
  subtitleInput.oninput=()=>{ if(!isLoggedIn)return; p.subtitle=subtitleInput.value; storageSet('pairPosts',state.pairPosts); };

  bindMeta('pdCharName','name',p.char);
  bindMeta('pdCharSub','subtitle',p.char);
  bindMeta('pdPersonaName','name',p.persona);
  bindMeta('pdPersonaSub','subtitle',p.persona);
  renderKeywords('pdCharKwRow', p.char);
  renderKeywords('pdPersonaKwRow', p.persona);

  bindMetaContainer('pdCharMeta', p.char);
  bindBodyText('pdCharIntro', p.char);
  bindMetaContainer('pdPersonaMeta', p.persona);
  bindBodyText('pdPersonaIntro', p.persona);

  /* 관계성 칸(.pd-relationship)은 없앴습니다 — 그 자리를 프로필 세 칸이
     나눠 가져 사진과 소개 칸이 커졌습니다. 저장돼 있던 값
     (relCharToPersona 등)은 지우지 않고 그냥 두었습니다. 읽지도 쓰지도
     않으므로 남아 있어도 아무 일도 하지 않습니다. */

  pdCharImgAdj.paint();
  pdPersonaImgAdj.paint();
  pdHeaderImgAdj.paint();
  if(pdSideImgAdj) pdSideImgAdj.paint();

  /* 오른쪽 칸 — 세로 이미지 / TIMELINE / 테마곡 / 메시지 */
  PAIR_THEME_HOST.idx = 0;
  renderThemeSongs(PAIR_THEME_HOST);
  renderMessages(p);
  fillMemoBox('pdMemo', p, 'memo', savePair);
  if(pdSidePager) pdSidePager.set(0, false);

  bindRichTextToolbars();
  /* 갤러리·로그 엔진을 PAIR 창 쪽으로 돌려놓습니다 */
  galleryHost = PAIR_GALLERY_HOST;
  logHost = PAIR_LOG_HOST;
  pdLogPage = 1;
  currentLogFolderId = p.logFolders[0].id;
  logSelectMode = false; logSelectedIds.clear();
  currentGalleryFolderId = p.galleryFolders[0].id;
  galleryPage = 1;
  gallerySelectMode = false;
  gallerySelectedIdx.clear();
  gq('.gallery-select-info').style.display='none';
  gq('.gallery-select-delete').style.display='none';
  if(gq('.gallery-select-stack')) gq('.gallery-select-stack').style.display='none';
  gq('.gallery-select-toggle').innerHTML=GF_ICON_CHECK;
  gq('.gallery-select-toggle').classList.remove('active');
  setPdPage(0, false);
  renderLogList(p); renderGallery(p); renderTimeline(p);
}

/* ---- PAIR 상세 창의 장 넘김 ----
   예전에는 창 왼쪽 바깥의 인덱스 탭을 눌러 INFO/GALLERY/LOG 를 오갔습니다.
   지금은 OC 창과 같이 스크롤·스와이프로 넘기고, 몇 번째 장인지는
   창 바깥 왼쪽의 점(#pdPageDots)이 알려줍니다 — 점은 표시용이라 눌리지 않습니다.
   그래서 갤러리도 OC 처럼 좌우로 넘깁니다(PAIR_GALLERY_HOST.horizontal):
   세로 방향은 이제 창의 장 넘김이 씁니다. */
let pdPageIdx = 0;
function setPdPage(idx, animate){
  const panes = Array.from(document.querySelectorAll('.pd-tab-content .pd-tab-pane'));
  if(!panes.length) return;
  pdPageIdx = clamp(idx, 0, panes.length-1);
  /* 넓게 보던 중에 다른 장으로 넘어가면 **배너를 먼저 되돌리고** 장은 그만큼
     늦게 밀어 줍니다 — 자세한 까닭은 leaveLogWide 에 적어 두었습니다. */
  const cur0 = panes[pdPageIdx];
  const lead = leaveLogWide(document.getElementById('view-pair-detail'),
                            !cur0 || cur0.dataset.pdpane !== 'log');
  const move = ()=>{
    panes.forEach((el,i)=>{
      el.style.transition = (animate===false) ? 'none' : '';
      el.style.transform = `translateY(${(i-pdPageIdx)*100}%)`;
      el.classList.toggle('active', i===pdPageIdx);
    });
    if(animate===false){
      // 다음 프레임부터 다시 애니메이션이 걸리도록 되돌립니다
      void panes[0].offsetWidth;
      panes.forEach(el=>{ el.style.transition=''; });
    }
  };
  if(lead && animate !== false) setTimeout(move, BANNER_LEAD_MS); else move();
  const dots = document.getElementById('pdPageDots');
  if(dots){
    dots.innerHTML = '';
    panes.forEach((_,i)=>{
      const d = document.createElement('span');
      d.className = 'oc-page-dot' + (i===pdPageIdx ? ' active' : '');
      dots.appendChild(d);
    });
  }
  relayoutLogCards();   // LOG 장이 이제 막 보이게 됐을 수 있습니다
}

/* ---- 상세 화면 열고 닫기 ----
   예전에는 떠 있는 창이었습니다(openModal/closeModal). 지금은 본 패널 안의
   한 화면이라, 다른 화면과 똑같이 activateView 로 켭니다 — 아래에서 올라오며
   나타나는 전환 효과도 그대로 물려받습니다.

   사이드바의 굵은 표시는 **목록 쪽에 그대로 둡니다**(markCurrentView 를 부르지
   않습니다). 상세는 그 목록에서 한 겹 들어간 자리이지 다른 메뉴가 아니고,
   여기서 body[data-view] 를 바꾸면 사이드바에서 PAIR 이 통째로 풀립니다.

   돌아갈 때 보던 쪽을 되살립니다 — 3쪽에서 글을 열었으면 3쪽으로 돌아옵니다. */
let pairListPage = 1, ocListPage = 1, arcListPage = 1;
/* 히스토리에 '상세를 보고 있음' 한 칸을 쌓습니다.
   안드로이드의 뒤로가기 단추와 아이폰 사파리의 왼쪽 모서리 스와이프는 둘 다
   '히스토리를 한 칸 되돌리는' 같은 동작이라, 한 번 쌓아 두면 둘 모두가 아래
   popstate 로 들어옵니다 — 따로 손댈 것이 없습니다.
   **주소도 함께 적습니다.** 예전에는 칸만 쌓고 주소는 그대로 두었습니다 —
   주소로 화면을 가리킬 수 없으니 새로고침했을 때 갈 곳이 없었기 때문입니다.
   지금은 아래 '주소로 글 가리키기' 가 그 길을 만들어 두었으므로, 주소가
   지금 보고 있는 글을 가리킵니다(= 주소창을 긁어도 그 글 링크입니다).
   rtWantHash 는 '지금 열려 있는 상세'를 읽으므로, 이 함수를 부르는 자리는
   모두 상세를 이미 열어 둔 뒤입니다(부르는 자리 넷 다 그렇습니다). */
function pushDetailHistory(name){
  const url = location.pathname + location.search + (rtWantHash() || '');
  try{ history.pushState({ ghDetail:name }, '', url); }catch(_){}
}
function openDetailView(name){
  /* 이미 상세를 보고 있으면 쌓지 않습니다 — ARCHIVE 는 읽기와 고치기가 같은
     화면이라(읽기 → 수정 → 게시 → 읽기) 그대로 두면 칸이 여러 개 쌓입니다. */
  const first = !document.body.dataset.detail;
  activateView(name);
  /* 창일 때는 바깥을 눌러 닫았습니다. 화면이 된 지금은 Escape 만 남깁니다. */
  document.body.dataset.detail = name;
  if(first) pushDetailHistory(name);
}
function closeDetailView(){
  delete document.body.dataset.detail;
}
/* ---- 목록으로 돌아올 때 위쪽 자리 되맞추기 (안전장치) ----
   홈 화면에 추가한 앱(아이폰)에서 글을 보고 나오면 가끔 목록의 제목 줄
   (SWEET · ALL)이 사라진다는 보고가 있었습니다. 재현은 못 했습니다.
   가장 그럴듯한 원인은 상세 화면에서 입력칸에 커서가 가거나 키보드가 뜰 때
   iOS 가 **바깥 문서나 창 상자 자체를 위로 굴려 두고** 되돌리지 않는 것입니다 —
   그러면 목록이 다시 그려져도 제목 줄이 화면 위로 밀려 있습니다.
   그래서 목록으로 돌아오는 세 길(PAIR·OC·ARCHIVE)에서 굴러간 자리를 0 으로
   되돌립니다. 지금 바로 한 번, iOS 가 키보드를 내리며 자리를 다시 잡는 뒤에
   한 번 더 합니다(rAF 는 백그라운드에서 안 돌므로 타이머). 이미 0 이면 아무 일도
   하지 않으니 데스크톱에서는 비용이 없습니다. 정말 고쳐졌는지는 확인하지
   못했습니다 — 다시 터지면 그 화면을 캡처해 받아 보기로 했습니다. */
function resetListScroll(){
  const fix = ()=>{
    const se = document.scrollingElement || document.documentElement;
    if(se && se.scrollTop) se.scrollTop = 0;
    if(window.scrollY) window.scrollTo(0, 0);
    document.querySelectorAll('.app-shell, .app-window, .main').forEach(el=>{
      if(el.scrollTop) el.scrollTop = 0;
    });
  };
  fix();
  setTimeout(fix, 350);
}
function backToPairList(){
  closeDetailView();
  pairPage = pairListPage;
  renderPairPosts();
  activateView('pair');
  resetListScroll();
  rtSync();
}
function backToOcList(){
  closeDetailView();
  ocPage = ocListPage;
  renderOcPosts();
  activateView('oc');
  resetListScroll();
  rtSync();
}
/* ARCHIVE 는 폴더까지 함께 돌아옵니다 — 폴더는 화면을 옮겨도 그대로 기억되므로
   (currentArcFolderIds) 여기서는 쪽만 되돌리면 됩니다.
   '저장 안 했는데 나갈래?' 를 묻는 것은 이 함수가 아니라 requestLeaveDetail
   입니다 — 나가는 길이 셋(← · Escape · 기기 뒤로가기)이라 물어보는 자리를
   한 군데로 모아 두어야 두 번 묻거나 건너뛰는 일이 없습니다. */
function backToArchiveList(){
  exitArcEdit();
  editingArcId = null;
  closeDetailView();
  arcPage = arcListPage;
  renderArchive();
  activateView('archive');
  resetListScroll();
  rtSync();
}
/* 실제로 화면을 닫는 일만 합니다 — 물어보는 것은 requestLeaveDetail 이 끝냈고,
   여기까지 왔다는 것은 나가도 좋다는 뜻입니다. */
function closeDetailNow(d){
  if(d === 'pair-detail') backToPairList();
  else if(d === 'oc-detail') backToOcList();
  else backToArchiveList();
}
/* 상세에서 나가려는 모든 길이 여기로 모입니다 — ← 단추, Escape, 그리고 기기의
   뒤로가기. 나가도 되는지 먼저 묻고, 괜찮으면 **히스토리를 한 칸 되돌립니다**.
   화면을 직접 닫지 않고 아래 popstate 에게 맡기는 까닭: 우리가 닫든 기기가
   닫든 길이 하나여야 쌓아둔 칸과 화면이 어긋나지 않습니다(직접 닫으면 칸이
   남아서, 그 다음 뒤로가기 한 번이 아무 일도 안 하는 것처럼 보입니다). */
async function requestLeaveDetail(){
  const d = document.body.dataset.detail;
  if(!d) return;
  /* LOG 글 화면은 상세 위에 한 겹 더 얹혀 있으므로 이쪽이 먼저 닫힙니다 */
  if(logDetailOpen()){
    if(!(await allowLeaveEditing())) return;
    if(history.state && history.state.ghDetail === 'log-detail') history.back();
    else closeLogDetail();
    return;
  }
  if(!(await allowLeaveEditing())) return;
  if(history.state && history.state.ghDetail) history.back();
  else closeDetailNow(d);
}
/* 고치던 중이면 물어봅니다. 나가겠다고 하면 수정 모드를 끄고 true 를,
   남겠다고 하면 false 를 돌려줍니다 — 부르는 쪽은 false 면 그냥 멈춥니다.
   requestLeaveDetail 안에 있던 두 줄을 그대로 꺼낸 것이라, 문구도 한 곳
   (leaveArcEdit / leaveLogEdit)에서만 나옵니다. */
async function allowLeaveEditing(){
  if(logEditing()) return await leaveLogEdit();
  if(arcEditing()) return await leaveArcEdit();
  return true;
}
/* ---- 상세에서 나가는 넷째 길: 사이드바 ----
   ← · Escape · 기기 뒤로가기는 requestLeaveDetail 로 모아 두었지만, 사이드바로
   다른 메뉴나 카테고리를 누르는 것도 상세에서 나가는 길입니다. 그 길만
   물어보지 않아서 고치던 내용이 조용히 사라졌고, 무엇보다 수정 모드가 화면에
   그대로 남았습니다(→ activateView 의 주석).

   원래 핸들러를 하나하나 고치지 않고 여기서 한 번에 막습니다. 나가는 문이
   넷입니다 — 큰 메뉴(.nav-item), PAIR·OC 세부 카테고리와 ARCHIVE 세부
   카테고리(.nav-sub-item), 그리고 카테고리 추가 ＋(.nav-cat-add).
   방법: 잡아채(capture) 물어보고, 나가겠다고 하면 같은 단추를 다시 누릅니다.
   두 번째에는 수정 모드가 이미 꺼져 있으니 그대로 통과합니다.
   capture 로 받는 것이 핵심입니다 — 단추 자신에게 걸린 핸들러보다 먼저 와야
   stopPropagation 으로 막을 수 있습니다. */
document.querySelector('.nav')?.addEventListener('click', async (e)=>{
  if(!(arcEditing() || logEditing())) return;         // 고치던 중이 아니면 그냥 흘려보냅니다
  const btn = e.target.closest('.nav-item, .nav-sub-item, .nav-cat-add');
  if(!btn) return;
  /* ✎ 는 이름 바꾸기·삭제 창을 여는 것이라 화면을 옮기지 않습니다.
     PORTAL 도 마찬가지입니다 — 목록을 펴거나 **새 탭**을 열 뿐이라 쓰던 글은
     이 화면에 그대로 남습니다. 물어볼 것이 없습니다. */
  if(e.target.closest('.ns-edit')) return;
  e.preventDefault(); e.stopPropagation();
  if(!(await allowLeaveEditing())) return;
  btn.click();
}, true);

document.getElementById('pdBackBtn')?.addEventListener('click', requestLeaveDetail);
document.getElementById('ocBackBtn')?.addEventListener('click', requestLeaveDetail);
document.getElementById('arcBackBtn')?.addEventListener('click', requestLeaveDetail);
/* 기기의 뒤로가기 — 안드로이드 뒤로가기 단추, 아이폰의 왼쪽 모서리 스와이프,
   그리고 우리가 부른 history.back() 이 모두 여기로 들어옵니다.
   뒤로가기는 되돌릴 수 없으므로, 고치던 글이 있어서 '남겠다'고 하면 칸을
   도로 쌓아 화면과 히스토리를 다시 맞춥니다. */
window.addEventListener('popstate', async ()=>{
  if(logDetailOpen()){
    if(logEditing() && !(await leaveLogEdit())){ pushDetailHistory('log-detail'); return; }
    closeLogDetail();
    return;
  }
  const d = document.body.dataset.detail;
  if(!d) return;
  if(arcEditing() && !(await leaveArcEdit())){ pushDetailHistory(d); return; }
  closeDetailNow(d);
});

/* ============================================================
   주소로 글 가리키기 (길잡이)
   ============================================================
   예전에는 주소가 아무것도 가리키지 않았습니다 — 어느 글을 열어도 주소창은
   늘 사이트 첫 주소였고, 뒤로가기만 pushDetailHistory 로 따로 배선했습니다.
   그래서 글 하나를 남에게 보낼 길이 아예 없었습니다.

   지금은 **지금 보고 있는 곳**이 주소에 적힙니다.

     #pair · #oc · #archive            큰 메뉴(목록)
     #pair=<글id> · #oc=<글id>          PAIR·OC 상세
     #arc=<글id>                        ARCHIVE 글
     #log=pair.<글id>.<칸id>            LOG 글 (pair 자리에 oc 도 옵니다)

   **쪽수·탭·폴더는 적지 않습니다.** 남에게 보내고 싶은 것은 글이지 '3쪽'이
   아니고, 거기까지 적기 시작하면 화면을 건드리는 모든 곳이 주소를 쓰게 되어
   품이 몇 배로 뜁니다(주인과 합의한 선입니다).

   GitHub Pages 는 정적이라 /log/123 같은 길은 404 입니다. 그래서 # 뒤에 씁니다.
   id 는 Date.now() 라 13자리인데 **줄이지 않습니다** — 길어도 해가 없고,
   눈으로 읽히는 편이 나중에 들여다볼 때 낫습니다(주인 지시).

   ---- 칸(히스토리)은 하나도 더 쌓지 않았습니다 ----
   이게 이 칸의 설계에서 가장 중요한 대목입니다. 칸을 쌓는 것은 예나 지금이나
   **상세를 열 때뿐**이고(pushDetailHistory), 메뉴 사이를 오가는 것은
   replaceState 로 주소만 갈아끼웁니다. 그래서 위 popstate 를 한 줄도 손대지
   않았고 뒤로가기 동작이 예전과 똑같습니다. 메뉴까지 pushState 로 쌓았다면
   '고치던 중이면 물어보기'(.nav 가로채기)와 엮여 길이 두 겹이 됐을 겁니다. */

/* 큰 메뉴인지. const 가 아니라 함수인 까닭: markCurrentView 는 이 칸보다 먼저
   불릴 수 있고(applyEditMode), 그때 const 를 만지면 TDZ 로 터집니다. */
function rtIsMenu(v){ return v === 'pair' || v === 'oc' || v === 'archive' || v === 'portal'; }
/* 예전 글의 id 가 글자일 수도 있어 느슨하게 견줍니다 */
function rtSameId(a, b){ return String(a) === String(b); }
/* var 입니다 — 위와 같은 까닭으로, 아직 안 만들어졌어도 undefined 로 읽혀
   rtSync 가 조용히 돌아갑니다. 이 값이 켜지기 전에는 주소를 건드리지 않으므로
   **링크로 들어온 주소가 화면이 그려지는 동안 지워지지 않습니다.** */
var rtReady = false;

/* 지금 열려 있는 상세의 주소. 상세가 아니면 빈 문자열입니다. */
function rtDetailHash(){
  if(typeof logDetailOpen === 'function' && logDetailOpen() && currentLogViewId != null){
    const host = ocDetailOpen() ? 'oc' : 'pair';
    const pid = host === 'oc' ? currentOcId : currentPairPostId;
    if(pid != null) return '#log=' + host + '.' + pid + '.' + currentLogViewId;
  }
  const d = document.body.dataset.detail;
  if(d === 'archive-detail' && currentArcViewId != null) return '#arc=' + currentArcViewId;
  if(d === 'pair-detail' && currentPairPostId != null) return '#pair=' + currentPairPostId;
  if(d === 'oc-detail' && currentOcId != null) return '#oc=' + currentOcId;
  return '';
}
/* 상세가 아닐 때 — 지금 보고 있는 큰 메뉴. HOME·SETTING·WIDGET 은 비웁니다
   (혼자 보는 화면이라 남에게 보낼 주소가 없습니다). */
function rtMenuHash(){
  const v = document.body.dataset.view;
  return rtIsMenu(v) ? '#' + v : '';
}
function rtWantHash(){ return rtDetailHash() || rtMenuHash(); }

/* 주소만 갈아끼웁니다 — 칸은 쌓지 않습니다. */
function rtReplace(hash){
  const want = location.pathname + location.search + (hash || '');
  const now  = location.pathname + location.search + (location.hash || '');
  if(want === now) return;
  try{ history.replaceState(history.state, '', want); }catch(_){}
}
function rtSync(){ if(!rtReady) return; rtReplace(rtWantHash()); }

/* 큰 메뉴로 갑니다 — 사이드바의 굵은 표시와 펼친 목록까지, 메뉴를 직접 누른
   것과 같은 모습으로 맞춥니다(위 navItems 처리기와 같은 줄들입니다).
   링크로 글에 바로 들어왔을 때 **그 글의 목록을 먼저 켜 두려고** 씁니다 —
   그래야 뒤로가기가 사이트를 떠나지 않고 목록으로 갑니다. */
function rtGoMenu(view){
  navItems.forEach(b=> b.classList.remove('active'));
  document.querySelector('.nav-item[data-view="' + view + '"]')?.classList.add('active');
  activateView(view);
  markCurrentView(view);
  pairSub.classList.toggle('open', view === 'pair');
  ocSub.classList.toggle('open', view === 'oc');
  archiveSub.classList.toggle('open', view === 'archive');
}

/* 주소를 뜯습니다. 모르는 모양이면 null — 부르는 쪽이 '없는 글'로 넘깁니다. */
function rtParse(hash){
  const h = String(hash || '').replace(/^#/, '');
  if(!h) return null;
  if(rtIsMenu(h)) return { kind:'menu', view:h };
  const eq = h.indexOf('=');
  if(eq < 1) return null;
  const key = h.slice(0, eq), val = h.slice(eq + 1);
  if(!val) return null;
  if(key === 'pair' || key === 'oc' || key === 'arc') return { kind:key, id:val };
  if(key === 'log'){
    const bits = val.split('.');
    if(bits.length !== 3) return null;
    return { kind:'log', host: bits[0] === 'oc' ? 'oc' : 'pair', postId:bits[1], id:bits[2] };
  }
  return null;
}

/* 비밀 폴더의 글이면 **비밀번호를 먼저 묻습니다.** 링크를 받았다는 것이
   자물쇠를 여는 열쇠가 되어서는 안 됩니다. 맞히면 글이 열리고, 그만두면
   목록만 남습니다 — 목록은 이 함수에 오기 전에 이미 켜 두었으니 창만 닫히면
   바로 그 자리입니다.
   SiteStore.isAdmin 을 함께 보는 까닭: 로그인 확정이 데이터 도착보다 늦을 수
   있어서, isLoggedIn 에 아직 옮겨지지 않은 그 틈에 주인이 자기 글 링크를 열면
   자기 비밀번호를 묻게 됩니다. */
/* 글이 든 **바깥 폴더**. PAIR·OC 글 자체가 비밀 폴더에 있으면 그 자물쇠가
   LOG 폴더보다 먼저입니다 — 사이트 안에서는 목록을 지나며 이미 풀고 들어오지만
   (renderPairPosts 의 잠긴 폴더 처리) 링크는 그 길을 건너뜁니다.
   이것을 빼먹어서, 잠긴 페어 폴더의 LOG 글이 링크로는 그냥 열렸습니다. */
function rtPostLock(post, host){
  const folders = host === 'oc' ? ocFoldersOf(post.type) : pairFoldersOf(post.type);
  const fid = host === 'oc' ? ocFolderIdOf(post) : pairFolderIdOf(post);
  const f = (folders || []).find(x=> x.id === fid);
  if(!f) return null;
  return { folder:f, label:(host === 'oc' ? 'OC' : 'PAIR') + ' 폴더 · ' + f.name };
}
function rtWithFolder(chain, show){
  const admin = !!(window.SiteStore && window.SiteStore.isAdmin);
  const list = fuRows(chain);
  if(admin || !list.length){ show(); return true; }
  openFolderUnlock(list, show);
  return true;
}

/* 찾아가는 자리. 글이 없으면 false 를 돌려줍니다(지워졌거나 옮겨진 링크). */
function rtOpen(t){
  if(!t) return false;
  if(t.kind === 'menu'){ rtGoMenu(t.view); return true; }

  if(t.kind === 'pair' || t.kind === 'oc'){
    const list = t.kind === 'oc' ? state.ocPosts : state.pairPosts;
    const post = (list || []).find(x=> rtSameId(x.id, t.id));
    if(!post) return false;
    rtGoMenu(t.kind);
    /* 글이 비밀 폴더에 있으면 여기서 먼저 묻습니다 — 목록은 이미 켜 두었으니
       그만두면 그 자리에 남습니다. */
    return rtWithFolder(rtPostLock(post, t.kind), ()=>{
      if(t.kind === 'oc') openOcDetail(post.id); else openPairDetail(post.id);
    });
  }

  if(t.kind === 'arc'){
    const item = (state.archive || []).find(x=> rtSameId(x.id, t.id));
    if(!item) return false;
    const cat = item.category || 'ooc';
    /* 폴더를 **먼저** 맞춥니다 — openArchiveCategory 가 목록을 그리므로,
       뒤에 맞추면 엉뚱한 폴더의 목록이 글 뒤에 남습니다. */
    const fid = arcFolderIdOf(item);
    setCurArcFolderId(fid, cat);
    openArchiveCategory(cat);
    const folder = arcFoldersOf(cat).find(f=> f.id === fid);
    /* ARCHIVE 글은 폴더가 한 겹뿐이라 칸도 하나입니다 */
    return rtWithFolder(folder, ()=> openArcView(item));
  }

  if(t.kind === 'log'){
    const posts = t.host === 'oc' ? state.ocPosts : state.pairPosts;
    const post = (posts || []).find(x=> rtSameId(x.id, t.postId));
    if(!post) return false;
    const entry = (post.log || []).find(e=> rtSameId(e.id, t.id));
    if(!entry) return false;
    /* 자물쇠는 **바깥부터**입니다 — 글이 든 PAIR·OC 폴더가 먼저이고
       LOG 폴더가 그 안입니다. 둘 다 걸려 있으면 창 하나에 칸 둘이 섭니다. */
    const lfid = logFolderIdOf(post, entry);
    const lf = (post.logFolders || []).find(f=> f.id === lfid);
    const chain = [];
    const outer = rtPostLock(post, t.host);
    if(outer) chain.push(outer);
    if(lf) chain.push({ folder:lf, label:'LOG 폴더 · ' + lf.name });
    rtGoMenu(t.host);
    /* 풀기 전에는 상세조차 열지 않습니다 — 잠긴 폴더의 글이 뒤에 깔려서는 안 됩니다 */
    return rtWithFolder(chain, ()=>{
      currentLogFolderId = lfid;                        // 목록을 그리기 전에
      if(t.host === 'oc') openOcDetail(post.id); else openPairDetail(post.id);
      /* 글 화면은 LOG 칸 위에 덮이므로 먼저 그 장으로 옮겨 둡니다 —
         최신글 위젯의 recentGo 와 같은 까닭입니다(뒤로 나왔을 때 LOG 가 보이도록). */
      try{ if(t.host === 'oc') setOcPage(2, false); else setPdPage(2, false); }catch(_){}
      openLogView(entry);
    });
  }
  return false;
}

/* 지워진 글의 링크. 조용히 홈에 남기면 링크가 제대로 열렸는지 알 수 없습니다.
   주소는 지웁니다 — 같은 주소로 새로고침해도 계속 이 화면만 보지 않도록. */
function rtNotFound(){
  rtReplace('');
  navItems.forEach(b=> b.classList.remove('active'));
  [pairSub, ocSub, archiveSub].forEach(el=> el && el.classList.remove('open'));
  activateView('notfound');
  markCurrentView('notfound');
}

function rtRoute(){
  const raw = location.hash;
  const t = rtParse(raw);
  rtReady = true;
  if(t){
    if(!rtOpen(t)){ rtNotFound(); return; }
    /* 비밀번호 창이 떠 있으면 주소를 **그 글 그대로** 둡니다.
       rtGoMenu 가 목록을 켜면서 주소도 목록으로 돌려놓는데, 그대로 두면
       그만두고 나왔을 때 받은 링크가 사라져 다시 시도할 수가 없습니다.
       창을 닫고 다른 데로 가면 markCurrentView 가 알아서 바로잡습니다. */
    if(fuTarget) rtReplace(raw);
    return;
  }
  /* 우리 모양으로 시작하는데 뜯지 못한 주소(#arc= 처럼 중간에 잘린 링크)도
     없는 글로 봅니다 — 그냥 두면 홈에 조용히 남아 링크가 깨진 줄도 모릅니다.
     그 밖의 아무 해시(#top 같은 것)는 우리 것이 아니므로 건드리지 않습니다. */
  if(/^#(pair|oc|archive|arc|log)=/.test(location.hash || '')) rtNotFound();
}

/* 주소를 직접 고쳐 넣거나 다른 링크를 같은 창에 붙여 넣었을 때.
   pushState·replaceState 는 이 사건을 일으키지 않으므로 되돌이는 없습니다. */
window.addEventListener('hashchange', ()=>{
  if(!rtReady) return;
  if((location.hash || '') === (rtWantHash() || '')) return;
  rtRoute();
});

/* ---- 링크 복사 ----
   글(LOG·ARCHIVE)에만 답니다 — PAIR·OC 상세는 글이라기보다 자료 묶음이라
   남에게 보낼 일이 없습니다(주인 판단). 주소에는 그래도 적히므로 주소창을
   긁으면 그 상세 링크가 나옵니다. */
function rtShareUrl(){
  const h = rtDetailHash();
  return h ? location.origin + location.pathname + h : '';
}
/* 알림 창을 띄우지 않고 단추 자신이 바뀝니다 — 글을 읽는 중에 창이 뜨는 것보다
   조용하고, 새 UI 를 만들지 않아도 됩니다. */
function rtFlashLink(btn, ok){
  if(!btn) return;
  if(btn._rtTimer) clearTimeout(btn._rtTimer);
  /* 단추 안은 그린 아이콘(SVG)이라 글자가 아니라 마크업째 기억했다 되돌립니다 */
  if(btn._rtGlyph == null) btn._rtGlyph = btn.innerHTML;
  btn.textContent = ok ? '✓' : '✕';
  btn.classList.add('rt-link-done');
  btn._rtTimer = setTimeout(()=>{
    btn.innerHTML = btn._rtGlyph;
    btn.classList.remove('rt-link-done');
  }, 1300);
}
async function rtCopyLink(btn){
  const url = rtShareUrl();
  if(!url){ rtFlashLink(btn, false); return; }
  /* copyText 는 아이폰에서 'OOC:' 가 주소로 읽히던 것까지 손본 함수입니다 —
     붙임판에 올리는 길은 그쪽 하나로만 둡니다. */
  rtFlashLink(btn, await copyText(url));
}
['logLinkBtn', 'arcLinkBtn'].forEach(id=>{
  const btn = document.getElementById(id);
  if(btn) btn.addEventListener('click', ()=> rtCopyLink(btn));
});
document.getElementById('rt404Home')?.addEventListener('click', ()=>{
  const btn = document.querySelector('.nav-item[data-view="home"]');
  if(btn){ btn.click(); return; }
  activateView('home');
  markCurrentView('home');
});
/* Escape 로도 목록으로. 글을 쓰는 중(입력칸에 커서)에는 가로채지 않습니다 —
   그때 Escape 는 그 칸의 것이고, 창(모달)이 떠 있으면 그쪽이 먼저입니다. */
document.addEventListener('keydown', (e)=>{
  if(e.key !== 'Escape') return;
  if(!document.body.dataset.detail) return;
  if(document.querySelector('.modal-overlay.open, .lightbox.open')) return;
  const t = e.target;
  if(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  requestLeaveDetail();
});

/* 상세 화면을 지금 보고 있는지. 예전에는 '창이 열려 있나'를
   .modal-overlay.open 으로 물었는데, 창이 아니라 화면이 된 지금은
   .view.active 로 묻습니다. 여러 곳에서 쓰므로 한 군데로 모읍니다. */
function pairDetailOpen(){ return document.getElementById('view-pair-detail')?.classList.contains('active'); }
function archiveDetailOpen(){ return document.getElementById('view-archive-detail')?.classList.contains('active'); }
function ocDetailOpen(){ return document.getElementById('view-oc-detail')?.classList.contains('active'); }

/* persist 를 넘기지 않으면 PAIR 글로 저장합니다 (OC 창은 자기 저장 함수를 넘깁니다) */
function bindMeta(elId, field, obj, persist){
  const save = persist || savePair;
  const el=document.getElementById(elId); el.value=obj[field]||''; el.readOnly=!isLoggedIn;
  el.oninput=()=>{ if(!isLoggedIn)return; obj[field]=el.value; save(); };
}
let draggedMetaRow = null;
function bindMetaContainer(elId, obj, persist, fixed){
  // 라벨(::라벨 값) 전용 컨테이너. 본문과 완전히 독립된 레이어로 동작.
  const el=document.getElementById(elId);
  el.innerHTML = obj.metaHtml || '';
  repairMetaRows(el);
  /* fixed = 칸 수 고정(OC 프로필 8칸). 끌기·지우기 단추를 떼고 모자란 칸을
     빈 줄로 채웁니다. 저장 모양(.meta-row > .meta-label + .meta-value)은 같아
     예전 글이 그대로 첫 칸부터 들어갑니다. */
  el.classList.toggle('meta-fixed', !!fixed);
  if(fixed){
    el.querySelectorAll('.meta-drag, .meta-del').forEach(x=> x.remove());
    let n = el.querySelectorAll('.meta-row').length;
    for(; n < fixed; n++){
      const row = document.createElement('div');
      row.className = 'meta-row';
      row.innerHTML = '<span class="meta-label"></span><span class="meta-value"></span>';
      el.appendChild(row);
    }
  }
  el.querySelectorAll('.meta-label,.meta-value').forEach(span=>{ span.contentEditable = isLoggedIn ? 'true' : 'false'; });
  const persistFn = persist || savePair;
  el._saveMeta = ()=>{ obj.metaHtml = cleanMetaHtml(el); persistFn(); };

  /* 조작은 이 요소에 딱 한 번만 겁니다.
     창을 열 때마다 다시 걸면 예전 글을 가리키는 저장 함수가 그대로 남아,
     다음 글의 라벨을 고칠 때 그 내용이 예전 글에도 덮어써집니다.
     저장은 언제나 지금 걸려 있는 el._saveMeta 로만 합니다. */
  if(el._metaBound) return;
  el._metaBound = true;

  el.addEventListener('focusout', (e)=>{
    if(!isLoggedIn) return;
    if(e.target.classList && (e.target.classList.contains('meta-label') || e.target.classList.contains('meta-value'))) el._saveMeta();
  });
  el.addEventListener('keydown', (e)=>{
    // 라벨/값은 한 줄 입력만 허용 (엔터 시 줄바꿈 대신 입력 확정)
    if(e.key==='Enter'){ e.preventDefault(); e.target.blur(); }
  });

  el.addEventListener('dragstart', (e)=>{
    const handle = e.target.closest('.meta-drag');
    if(!handle){ return; }
    const row = handle.closest('.meta-row');
    draggedMetaRow = row; row.classList.add('dragging-meta');
  });
  el.addEventListener('dragover', (e)=>{
    if(!draggedMetaRow) return;
    const row = e.target.closest ? e.target.closest('.meta-row') : null;
    if(!row || row===draggedMetaRow || row.parentNode!==el) return;
    e.preventDefault();
    const rects = flipCapture(el, '.meta-row');
    const rect = row.getBoundingClientRect();
    const before = (e.clientY - rect.top) < rect.height/2;
    el.insertBefore(draggedMetaRow, before?row:row.nextSibling);
    flipPlay(rects);
  });
  el.addEventListener('dragend', ()=>{
    if(draggedMetaRow){ draggedMetaRow.classList.remove('dragging-meta'); el._saveMeta(); }
    draggedMetaRow=null;
  });
  el.addEventListener('click', (e)=>{
    const delBtn = e.target.closest('.meta-del');
    if(delBtn){
      delBtn.closest('.meta-row').remove();
      el._saveMeta();
    }
  });
}
/* ---- 라벨 줄에 끌기 흔적이 저장되던 문제 ----
   라벨은 DOM 을 그대로(innerHTML) 저장합니다. 끌기 엔진은 들어올린 줄을
   visibility:hidden 으로 감춰 두는데, 놓는 순간의 dragend 에서 저장이 먼저 일어나
   **감춘 채로 저장**되었습니다 — 다시 열면 그 줄이 안 보이는 빈 칸으로 남고,
   새 라벨은 그 아래에 붙었습니다(주인 지적: 라벨이 간격을 두고 생김).
   저장할 때는 줄의 style(감춤·FLIP 의 transition)을 떼고, 불러올 때는 이미 그렇게
   저장된 줄을 고칩니다: 보이는 줄과 내용이 같은 숨은 줄은 지우고(끌다 생긴
   중복), 그 밖의 숨은 줄은 다시 보이게 합니다(내용을 잃지 않게). */
function cleanMetaHtml(el){
  const c = el.cloneNode(true);
  c.querySelectorAll('.meta-row').forEach(r=>{ r.removeAttribute('style'); r.classList.remove('dragging-meta'); });
  return c.innerHTML;
}
function repairMetaRows(el){
  const key = r=> (r.querySelector('.meta-label')?.textContent || '') + '\u0000' + (r.querySelector('.meta-value')?.textContent || '');
  const rows = [...el.querySelectorAll('.meta-row')];
  const hidden = r=> /visibility\s*:\s*hidden/.test(r.getAttribute('style') || '');
  const shown = new Set(rows.filter(r=> !hidden(r)).map(key));
  rows.forEach(r=>{
    if(hidden(r) && shown.has(key(r))){ r.remove(); return; }
    r.removeAttribute('style');
    r.classList.remove('dragging-meta');
  });
}
function bindBodyText(elId, obj, persist){
  // 본문 전용 영역. 라벨과 완전히 분리되어 일반적인 줄바꿈 동작만 수행.
  const el=document.getElementById(elId);
  /* 글을 다 지우면 contenteditable 이 <br> 하나를 남깁니다. 그대로 두면 칸이
     ':empty' 가 아니라서 보기 모드에 빈 줄과 여백이 남아 스크롤이 생겼습니다
     (4 · CAMILLE 캐릭터 쪽). 보이는 글이 없으면 빈 글로 다룹니다 — 그리기는
     저장값을 건드리지 않고, 다음 저장부터 '' 로 적힙니다. */
  const blank = h=> !/<(img|hr|iframe|video|table)\b/i.test(h || '') &&
    !(h || '').replace(/<br\s*\/?>|<\/?(div|p|span)[^>]*>|&nbsp;|\s/gi, '');
  el.innerHTML = blank(obj.intro) ? '' : obj.intro;
  el.contentEditable = isLoggedIn ? 'true' : 'false';
  const persistFn = persist || savePair;
  const save = ()=>{ obj.intro = blank(el.innerHTML) ? '' : el.innerHTML; persistFn(); };
  el.onblur=()=>{ if(!isLoggedIn)return; save(); };
  el._saveMeta = save;
}
function bindRelText(elId, field, p){
  const el=document.getElementById(elId);
  el.innerText = p[field]||'';
  el.contentEditable = isLoggedIn ? 'true' : 'false';
  el.onblur=()=>{ if(!isLoggedIn)return; p[field]=el.innerText; storageSet('pairPosts',state.pairPosts); };
}
function renderKeywords(rowId, obj){
  const row=document.getElementById(rowId); row.innerHTML='';
  obj.keywords.forEach((kw, idx)=>{
    const chip=document.createElement('span'); chip.className='kw-chip';
    chip.style.background = `color-mix(in srgb, ${kw.color} 16%, white)`;
    chip.style.color = kw.color;
    chip.innerHTML = `<span class="kw-text" contenteditable="${isLoggedIn}">${escapeHtml(kw.text)}</span><input type="color" class="kw-color" value="${kw.color}" data-editonly />`;
    chip.querySelector('.kw-text').addEventListener('blur', (e)=>{ if(!isLoggedIn)return; kw.text=e.target.innerText; storageSet('pairPosts',state.pairPosts); });
    chip.querySelector('.kw-color').addEventListener('input', (e)=>{
      kw.color=e.target.value; chip.style.background=`color-mix(in srgb, ${kw.color} 16%, white)`; chip.style.color=kw.color;
      storageSet('pairPosts',state.pairPosts);
    });
    row.appendChild(chip);
  });
}
function bindRichTextToolbars(){
  document.querySelectorAll('.rt-toolbar').forEach(tb=>{
    // 아카이브·LOG 에디터 툴바는 각자 전용 로직으로 바인딩됨
    if(tb.classList.contains('rt-toolbar-arc')) return;
    if(tb.classList.contains('rt-toolbar-log')) return;
    if(tb.classList.contains('rt-toolbar-ocfree')) return;
    if(tb.classList.contains('rt-toolbar-memo')) return;   // 메모 칸은 bindFreeToolbar 가 맡습니다
    const targetEl = document.getElementById(tb.dataset.target); // 본문 영역 (B/I/색상 적용 대상)
    const metaEl = document.getElementById(tb.dataset.metaTarget); // 라벨 컨테이너 (+ 버튼 대상)
    // 본문 없이 라벨만 다루는 툴바(OC)도 있으므로 각각 따로 겁니다
    if(targetEl){
      tb.querySelectorAll('button[data-cmd]').forEach(btn=>{
        btn.onmousedown = (e)=> e.preventDefault();
        btn.onclick = ()=>{ targetEl.focus(); document.execCommand(btn.dataset.cmd, false, null); };
      });
      const colorInput = tb.querySelector('.rt-color');
      if(colorInput) colorInput.oninput = (e)=>{ targetEl.focus(); document.execCommand('foreColor', false, e.target.value); };
      /* 글자 크기는 숫자 칸(.rt-size)이라 여기서 묶지 않습니다 — initSizeBoxes.
         저장은 B·I·색과 같이 커서가 칸을 빠져나갈 때 onblur 가 합니다(bindBodyText). */
    }
    const addRowBtn = tb.querySelector('.rt-add-row');
    if(addRowBtn && metaEl){
      const maxRows = Number(tb.dataset.maxRows) || 0;
      addRowBtn.onmousedown = (e)=> e.preventDefault();
      addRowBtn.onclick = ()=>{
        if(maxRows && metaEl.querySelectorAll('.meta-row').length >= maxRows){
          alert(`라벨은 최대 ${maxRows}개까지 넣을 수 있어요.`);
          return;
        }
        const row=document.createElement('div');
        row.className='meta-row';
        row.innerHTML = `<span class="meta-drag" contenteditable="false" draggable="true" data-editonly>::</span><span class="meta-label" contenteditable="true"></span><span class="meta-value" contenteditable="true"></span><button type="button" class="meta-del" contenteditable="false" data-editonly>✕</button>`;
        metaEl.appendChild(row);
        row.querySelector('.meta-label').focus();
        if(metaEl._saveMeta) metaEl._saveMeta();
      };
    }
  });
}

/* ------------------------------------------------------------
   LOG 본문 서식 처리
   ------------------------------------------------------------
   본문은 HTML로 저장합니다. 예전에 일반 텍스트로 저장된 글도
   그대로 읽을 수 있게 변환해서 다룹니다.
   ------------------------------------------------------------ */
const LOG_SUB_COLOR_DEFAULT   = '#c1440e';  // 게시글 추가 버튼 글자색
const LOG_PAREN_COLOR_DEFAULT = '#6b675e';  // 타임라인 내용 글자색
const LOG_HIGHLIGHT_DEFAULT   = '#f8ddbf';  // 형광펜 (연한 오렌지톤)

function looksLikeHtml(s){ return /<[a-z][\s\S]*>/i.test(s||''); }

/* ------------------------------------------------------------
   색 서식 껐다 켜기
   ------------------------------------------------------------
   볼드/이탤릭은 execCommand 가 알아서 토글하지만 색 명령은 그렇지 않습니다 —
   같은 색을 다시 넣어도 그대로 남습니다. 이미 그 색이 걸려 있으면
   기본값으로 되돌려서 한 번 더 누르면 풀리게 합니다.
   ------------------------------------------------------------ */
/* 본문 기본 글자색. 예전에는 '#1a1a1a' 를 그대로 적어 두었는데, 디자인을
   갈아엎으며 --text 가 순검정으로 바뀌자 이 값만 옛 색으로 남아 '색 지우기'가
   본문과 미묘하게 다른 검정을 칠했습니다. CSS 에서 직접 읽어 두 곳이 어긋날
   수 없게 합니다. 스타일이 아직 안 붙은 순간을 대비해 한 번 읽고 기억합니다. */
let logTextDefaultCache = '';
function logTextDefault(){
  if(logTextDefaultCache) return logTextDefaultCache;
  const v = getComputedStyle(document.documentElement).getPropertyValue('--text').trim();
  logTextDefaultCache = v || '#000000';
  return logTextDefaultCache;
}

/* '#c1440e' / 'rgb(193,68,14)' 처럼 표기가 달라도 비교할 수 있게
   브라우저가 계산한 값으로 통일합니다. */
function toRgb(color){
  if(!color) return '';
  const probe = document.createElement('span');
  probe.style.color = color;
  if(!probe.style.color) return '';      // 브라우저가 못 읽는 값
  probe.style.position = 'fixed';
  probe.style.visibility = 'hidden';
  document.body.appendChild(probe);
  const v = getComputedStyle(probe).color;
  probe.remove();
  return v;
}
function queryColor(cmd){
  try{ return document.queryCommandValue(cmd) || ''; }catch(e){ return ''; }
}
function toggleForeColor(color){
  const on = toRgb(queryColor('foreColor')) === toRgb(color);
  document.execCommand('foreColor', false, on ? logTextDefault() : color);
}
/* 형광펜은 queryCommandValue 로 판단할 수 없습니다 —
   크롬은 hiliteColor 에 빈 문자열을, backColor 에는 물려받은 페이지 배경색을
   돌려줘서 칠하지 않은 글자도 "배경이 있다"고 나옵니다.
   그래서 선택 위치에서 위로 올라가며 인라인 배경색이 걸린 요소를 직접 찾습니다. */
function highlightedWith(color){
  const sel = window.getSelection();
  if(!sel || !sel.rangeCount) return false;
  const range = sel.getRangeAt(0);
  let node = range.startContainer;
  // 선택 시작점이 요소면 그 자리의 자식부터 봅니다 (칸 전체를 선택한 경우)
  if(node.nodeType === 1) node = node.childNodes[range.startOffset] || node;
  if(node.nodeType === 3) node = node.parentNode;
  const want = toRgb(color);
  while(node && node.nodeType === 1){
    if(node.isContentEditable === false || node.classList.contains('log-editor')
       || node.classList.contains('arc-editor')) break;
    const bg = node.style && node.style.backgroundColor;
    if(bg) return toRgb(bg) === want;
    node = node.parentNode;
  }
  return false;
}
function toggleHighlight(color){
  const next = highlightedWith(color) ? 'transparent' : color;
  applyHighlight(next);
}
/* 형광펜을 그 색으로 칠합니다('transparent' 면 지웁니다). 색 고르기 창이 부릅니다 —
   창에서 색을 고른다는 것은 '이 색으로 칠하라'는 뜻이라 껐다 켜기를 하지 않습니다. */
function applyHighlight(color){
  if(!document.execCommand('hiliteColor', false, color)){
    document.execCommand('backColor', false, color);
  }
  /* 방금 칠한 것도 '밑줄형' 모양을 따르게 색을 옮겨 적습니다(markHighlights) */
  const ed = document.activeElement;
  if(ed && ed.isContentEditable) markHighlights(ed);
}

/* 구버전(일반 텍스트) 본문을 HTML로 */
function logContentToHtml(content){
  if(!content) return '';
  if(looksLikeHtml(content)) return content;
  return escapeHtml(content).replace(/\n/g,'<br>');
}

function htmlToPlainText(html){
  const d = document.createElement('div');
  d.innerHTML = logContentToHtml(html);
  return d.innerText || '';
}

/* ---- 한 줄 안의 서식 ----
   ***굵은기울임*** / **볼드** / *기울임* / "따옴표"(보조색) / (괄호)(괄호색).

   예전에는 글자 노드를 하나씩 따로 보고 그 안에서만 짝을 찾았습니다. 그래서
   이미 형광펜·글자색·볼드가 칠해진 글에 *…* 를 쓰면, 여는 별과 닫는 별이
   서로 다른 노드로 쪼개져 있어 짝을 못 찾고 별표가 그대로 보인 채 기울임도
   안 걸렸습니다("이탤릭에 다른 효과를 겹치면 * 가 그대로 보여요").
   지금은 코드 블록·마크다운과 똑같은 방식으로 본문 전체를 줄바꿈이 살아있는
   글자열로 펼쳐(flattenForFences) 짝을 찾은 다음, 그 구간의 DOM 을 통째로
   들어내(extractContents) 새 껍데기에 옮겨 담습니다 — 안에 있던 형광펜·색·
   볼드가 그대로 살아남고, 서식 경계를 가로질러도 짝이 맞습니다.
   겹쳐 쓴 마크다운(**볼드 *기울임* 끝**)은 껍데기를 씌운 뒤 그 안에서 한 번
   더 찾아 붙입니다. 표시를 떼어낸 만큼 글이 매번 짧아지므로 끝없이 돌지 않습니다. */
/* 갈래는 적힌 순서대로 시도됩니다 — 별 세 개, 두 개, 하나 순으로 적어야
   *** 를 기울임이 먼저 채가지 않습니다.
   볼드 안에는 홀별(기울임)을, 기울임 안에는 겹별(볼드)을 넣을 수 있게
   내용 쪽을 열어 두었고, 닫는 별 뒤에 별이 또 오면 닫는 별로 보지 않습니다
   (그래야 *기울임 **볼드** 끝* 에서 볼드의 첫 별을 닫는 별로 착각하지 않습니다). */
/* 따옴표는 **곧은 것과 둥근 것 둘 다** 잡습니다. 갈래를 따로 두는 까닭 — 하나로
   묶으면 `“곧은"` 처럼 종류가 다른 두 기호가 짝으로 잡힙니다.
   예전엔 곧은 따옴표만 있었습니다(주인 지적 — 직접 쓸 때는 둥근 쪽이 나오는데
   그쪽은 색이 안 입혀졌습니다). 갈래가 하나 늘었으므로 **afWrapper 의 묶음 번호도
   함께 밀립니다** — 괄호는 5 번에서 6 번이 됩니다. */
const AF_RE_FULL  = /\*\*\*([^*\n]+)\*\*\*|\*\*((?:[^*\n]|\*(?!\*))+?)\*\*|\*(?!\*)((?:[^*\n]|\*\*[^*\n]+\*\*)+?)\*(?!\*)|"([^"\n]*)"|“([^”\n]*)”|\(([^)\n]*)\)/g;
/* 따옴표·괄호 껍데기 안에서 다시 찾을 때 쓰는 것 — 따옴표·괄호 갈래를 빼야
   방금 만든 껍데기가 자기 자신을 또 감싸는 일이 없습니다. */
const AF_RE_STARS = /\*\*\*([^*\n]+)\*\*\*|\*\*((?:[^*\n]|\*(?!\*))+?)\*\*|\*(?!\*)((?:[^*\n]|\*\*[^*\n]+\*\*)+?)\*(?!\*)/g;
const AF_MAX_DEPTH = 5;

/* 들어낸 조각의 맨 앞(또는 맨 뒤)에서 표시 글자 n 개를 떼어냅니다.
   표시가 서식 안에 들어 있어도(<b>**</b>굵게) 그 글자 노드에서 지웁니다. */
function afCutEdge(frag, n, fromEnd){
  const walker = document.createTreeWalker(frag, NodeFilter.SHOW_TEXT, null);
  const nodes = [];
  let t;
  while((t = walker.nextNode())) nodes.push(t);
  if(fromEnd) nodes.reverse();
  for(const node of nodes){
    if(n <= 0) break;
    const len = node.data.length;
    if(!len) continue;
    const take = Math.min(n, len);
    node.data = fromEnd ? node.data.slice(0, len - take) : node.data.slice(take);
    n -= take;
  }
}
/* 어느 갈래인지 보고 껍데기를 만듭니다.
   cut 은 양 끝에서 떼어낼 표시 글자 수입니다 — 따옴표·괄호는 그대로 둡니다. */
function afWrapper(m, subColor, parenColor){
  if(m[1] !== undefined){                      // ***굵은기울임***
    const b = document.createElement('b'), i = document.createElement('i');
    i.className = 'af-i';                      // SETTING 에서 기울임을 끄면 이것만 바로 섭니다
    b.appendChild(i);
    return { outer:b, inner:i, cut:3, stars:true };
  }
  if(m[2] !== undefined){                      // **볼드**
    const b = document.createElement('b');
    return { outer:b, inner:b, cut:2, stars:true };
  }
  if(m[3] !== undefined){                      // *기울임*
    const i = document.createElement('i');
    i.className = 'af-i';
    return { outer:i, inner:i, cut:1, stars:true };
  }
  const s = document.createElement('span');    // "보조색" / “보조색” / (괄호색) — 기호는 유지
  const quoted = m[4] !== undefined || m[5] !== undefined;   // 4 곧은 따옴표, 5 둥근 따옴표
  s.style.color = quoted ? subColor : parenColor;
  return { outer:s, inner:s, cut:0, stars:false };
}
/* 짝을 지어도 되는 '한 상자' 인지 봅니다. 표의 칸(td·th)은 블록 태그 목록에
   없어서 펼친 글자열에서는 옆 칸과 그냥 이어져 보이는데, 실제로는 서로 다른
   상자라 그 둘을 가로질러 들어내면 표가 무너집니다. */
function afLineBox(point){
  let el = point.container.nodeType === 3 ? point.container.parentNode : point.container;
  while(el && el.nodeType === 1
        && !(BLOCK_TAGS.includes(el.tagName) || el.tagName === 'TD' || el.tagName === 'TH')){
    el = el.parentNode;
  }
  return el;
}
function applyAutoFormat(root, subColor, parenColor, opts){
  const depth    = (opts && opts.depth) || 0;
  const starsOnly = !!(opts && opts.starsOnly);
  if(depth >= AF_MAX_DEPTH) return;
  const re = starsOnly ? AF_RE_STARS : AF_RE_FULL;
  const { text, marks } = flattenForFences(root);
  if(!text) return;

  /* 짝은 먼저 전부 찾아 둡니다 — 아래에서 껍데기 안을 다시 훑을 때
     같은 정규식을 다시 쓰기 때문에, 찾는 중에 끼어들면 자리가 어긋납니다. */
  const hits = [];
  re.lastIndex = 0;
  let m;
  while((m = re.exec(text))) hits.push({ start:m.index, end:m.index + m[0].length, m:Array.from(m) });
  if(!hits.length) return;

  /* 뒤에서부터 바꿉니다 — marks 는 바꾸기 전 좌표라, 앞에서부터 손대면
     그 뒤 좌표가 전부 밀립니다 (코드 블록·마크다운과 같은 이유). */
  for(let k = hits.length - 1; k >= 0; k--){
    const h = hits[k];
    try{
      const s = resolveFenceOffset(marks, h.start);
      const e = resolveFenceOffset(marks, h.end);
      // 코드 블록 안은 적은 그대로 보여야 하므로 자동 서식을 걸지 않습니다
      if(mdInsideCode(s) || mdInsideCode(e)) continue;
      if(afLineBox(s) !== afLineBox(e)) continue;
      const range = document.createRange();
      range.setStart(s.container, s.offset);
      range.setEnd(e.container, e.offset);
      const frag = range.extractContents();
      const w = afWrapper(h.m, subColor, parenColor);
      if(w.cut){ afCutEdge(frag, w.cut, false); afCutEdge(frag, w.cut, true); }
      w.inner.appendChild(frag);
      range.insertNode(w.outer);
      /* 껍데기 안에 겹쳐 쓴 서식이 남아 있을 수 있습니다.
         따옴표·괄호는 기호를 그대로 두므로 별표 갈래만 다시 찾습니다. */
      applyAutoFormat(w.inner, subColor, parenColor,
        { depth: depth + 1, starsOnly: starsOnly || !w.stars });
    }catch(err){ /* 예상 밖의 DOM 모양이면 이 자리는 건드리지 않고 넘어갑니다 */ }
  }
}

/* ============================================================
   본문 공통 서식 — 코드 블록(```) / 접기(▸) / 복사 버튼
   ------------------------------------------------------------
   LOG 와 ARCHIVE 게시글에 함께 적용합니다.
   본문은 contenteditable 이 만든 HTML 이라 줄바꿈이 <br> 로 들어오기도,
   <div> 로 감싸지기도 합니다. ``` 가 어느 줄에 있는지 알아야 하므로
   최상위 자식들을 먼저 줄 단위로 묶은 뒤 처리합니다.
   ============================================================ */
const CODE_FENCE = '```';
/* 편집기는 연속된 공백을 줄바꿈 없는 공백(&nbsp;)으로 넣습니다.
   코드 들여쓰기가 깨지므로 평범한 공백으로 되돌립니다. */
const NBSP_RE = / /g;
const BLOCK_TAGS = ['DIV','P','LI','UL','OL','H1','H2','H3','H4','H5','H6',
                    'BLOCKQUOTE','PRE','HR','TABLE','FIGURE'];

/* 본문 전체를 줄바꿈이 살아있는 순수 텍스트로 펼치면서, 그 텍스트의 각 글자가
   원래 어느 DOM 위치(문자/자식 인덱스)에 있었는지도 함께 기록합니다.
   contenteditable 이 만드는 DOM 은 줄마다 모양이 들쭉날쭉해서(앞 내용과 아무
   경계 없이 이어 붙기도, <br> 하나로만 끊기기도, <div> 로 감싸이기도 합니다)
   최상위 자식만 보고 '줄'을 나누면 뒤쪽 코드 블록을 놓치는 경우가 있었습니다.
   이 좌표를 그대로 Range 경계로 써서 정확히 그 구간만 지우고 코드 블록을
   끼워 넣기 위한 것입니다. */
function flattenForFences(root){
  let text = '';
  const marks = [];   // { pos, container, offset } — Range 경계로 바로 쓸 수 있는 DOM 위치
  const mark = (container, offset)=> marks.push({ pos:text.length, container, offset });
  const childIndex = (node)=> Array.prototype.indexOf.call(node.parentNode.childNodes, node);

  /* 블록 여닫는 경계는 그 자체가 내용이 아니라 인접한 블록끼리 구분만
     지어주면 되는 표시라서, 실제 줄바꿈 글자는 앞이 이미 줄바꿈이면 새로
     더하지 않습니다(안 그러면 <div>A</div><div>B</div> 처럼 붙어 있는 두 줄
     사이에 그 경계가 두 번(닫힘+열림) 잡혀 없던 빈 줄이 생깁니다).
     그래도 마크 자체는 매번 남겨야 합니다 — 접기처럼 여러 단계 경계가 같은
     글자 자리에 겹칠 때(예: 제목 줄이 끝나고 곧바로 내용 칸이 시작하는 자리는
     'fold-head 가 끝나는 자리'이면서 동시에 'fold-body 가 시작하는 자리'),
     나중에 남긴(더 안쪽) 마크가 그 자리의 대표가 되어야 실제로 커서가 있는
     안쪽 위치로 정확히 찾아갑니다. <br> 와 텍스트 속 실제 줄바꿈 문자는
     사용자가 직접 넣은 내용이라 겹치더라도(빈 줄을 의도한 것일 수 있으니)
     글자 자체는 항상 더합니다. */
  const addBoundary = (container, offset)=>{
    if(text.length && !text.endsWith('\n')) text += '\n';
    mark(container, offset);
  };
  function walkText(node){
    const s = node.data;
    let start = 0;
    for(let i=0;i<s.length;i++){
      if(s[i] === '\n'){
        if(i > start){ mark(node, start); text += s.slice(start, i); }
        text += '\n';
        mark(node, i+1);
        start = i + 1;
      }
    }
    if(start < s.length){ mark(node, start); text += s.slice(start); }
  }
  function walk(node){
    if(node.nodeType === 3){ walkText(node); return; }
    if(node.nodeType !== 1) return;
    if(node.tagName === 'BR'){ text += '\n'; mark(node.parentNode, childIndex(node)+1); return; }
    /* 복사 칸 안은 들여다보지 않습니다. 안에 적힌 글자는 '적은 그대로'가
       전부라, 펼친 글에 넣지 않으면 백틱(applyCodeFences)도 마크다운
       (applyMarkdownBlocks)도 별표 서식(applyAutoFormat)도 그 안을 찾지
       못합니다 — 세 곳을 따로 막지 않고 여기 한 곳만 막는 까닭입니다.
       바깥에서 보면 글자 없는 블록 하나로 보입니다. */
    /* 목차 상자도 같은 대접입니다 — 안의 글자는 제목에서 베껴 온 것이라
       마크다운·별표 서식이 다시 손대면 안 됩니다. */
    const opaque = node.classList && (node.classList.contains('copy-box') || node.classList.contains('toc-box'));
    const isBlock = BLOCK_TAGS.includes(node.tagName) || opaque;
    if(isBlock) addBoundary(node.parentNode, childIndex(node));
    if(!opaque) Array.from(node.childNodes).forEach(walk);
    if(isBlock) addBoundary(node.parentNode, childIndex(node) + 1);
  }
  Array.from(root.childNodes).forEach(walk);
  addBoundary(root, root.childNodes.length);
  return { text: text.replace(NBSP_RE,' '), marks };   // 치환은 글자 수를 바꾸지 않아 좌표가 그대로 맞습니다
}
/* marks 는 위치(pos) 오름차순입니다. pos 이하인 마지막 마크를 찾아 그 마크가
   가리키는 DOM 위치에서 (pos - 마크.pos) 만큼 더한 지점이 실제 Range 경계입니다. */
function resolveFenceOffset(marks, pos){
  let best = marks[0];
  for(let i=0;i<marks.length;i++){
    if(marks[i].pos <= pos) best = marks[i]; else break;
  }
  return { container: best.container, offset: best.offset + (pos - best.pos) };
}
/* 한 줄을 끝맺는 것들 — <br> 뿐 아니라 사진·구분선·이미 만들어진 코드 상자처럼
   자기 줄을 차지하는(display:block) 것들도 줄을 나눕니다. 글자로는 아무것도
   내놓지 않아 펼친 텍스트에서는 앞줄과 같은 자리에 붙어 보이지만, 화면에서는
   분명히 다른 줄이고 무엇보다 지워지면 안 되는 내용입니다. */
function isLineSeparator(node){
  if(!node || node.nodeType !== 1) return false;
  if(node.tagName === 'BR' || node.tagName === 'IMG') return true;
  if(BLOCK_TAGS.includes(node.tagName)) return true;
  return node.classList && (node.classList.contains('code-block')
    || node.classList.contains('copy-box') || node.classList.contains('html-embed')
    || node.classList.contains('toc-box'));
}
/* 펜스 글자를 감싼 가장 가까운 블록 요소(el, 예: .fold-body) 안에서, 그 글자가
   속한 '줄'만 골라 경계를 찾습니다 — el 전체가 아닙니다. el 은 흔히 한 줄짜리
   그릇(접기 안에서 줄마다 따로 감싸인 <div> 하나)이지만, 줄을 <br> 로만 나눈
   경우엔 el 하나(예: .fold-body 자신) 안에 여러 줄이 형제로 같이 들어있을 수
   있습니다 — 그때 el 전체를 지우면 그 안의 다른 줄까지 함께 사라집니다.
   특히 `<div class="fold-body"><img>```</div>` 처럼 사진과 여는 펜스가 <br> 도
   없이 한 그릇에 들어있는 글이 실제로 저장돼 있어서(접기 안에 사진을 넣고 바로
   백틱을 친 경우), <br> 만 찾으면 그 사진까지 지워집니다. 그래서 사진·구분선
   같은 것도 줄 끝으로 봅니다(isLineSeparator).
   그 방향에 줄 끝이 하나도 없으면 el 자체가 통째로 한 줄이라는 뜻이므로,
   el 을 지울 단위로 보고 el 의 부모 안에서 el 의 위치를 씁니다.
   다만 인용구만은 예외입니다 — 아래 MD_KEEP_TAGS 참고. */
/* 인용구는 '줄을 감싼 껍데기'가 아니라 그 자체로 남아야 하는 상자입니다.
   줄 하나만 든 인용구를 통째로 바꿀 단위로 보면, 그 안의 # 제목이
   <h1><blockquote>제목</blockquote></h1> 처럼 인용구를 삼켜 버려 화면에는
   여전히 인용구로만 보였습니다("인용구 안에서 헤더 문법이 안 먹는다").
   이 태그 안에서는 경계를 바깥으로 넘기지 않고 상자 안쪽 끝을 씁니다. */
const MD_KEEP_TAGS = ['BLOCKQUOTE'];
function localLineBoundary(el, node, dir){
  let cur = node;
  while(cur.parentNode !== el) cur = cur.parentNode;
  let sib = dir < 0 ? cur.previousSibling : cur.nextSibling;
  while(sib){
    if(isLineSeparator(sib)){
      const idx = Array.prototype.indexOf.call(el.childNodes, sib);
      return { container: el, offset: dir < 0 ? idx + 1 : idx };
    }
    sib = dir < 0 ? sib.previousSibling : sib.nextSibling;
  }
  if(MD_KEEP_TAGS.includes(el.tagName)){
    return { container: el, offset: dir < 0 ? 0 : el.childNodes.length };
  }
  const parent = el.parentNode;
  const idx = Array.prototype.indexOf.call(parent.childNodes, el);
  return { container: parent, offset: dir < 0 ? idx : idx + 1 };
}
/* 펜스 글자가 있는 지점에서 그 글자를 감싼 '줄'의 시작 또는 끝 위치를 찾습니다.
   접기처럼 여러 단계로 중첩된 곳에서는 이 방법만 확실합니다 — 좌표(글자 수)
   기준으로는 '닫는 경계가 여러 겹 겹치는 자리'에서 가장 안쪽 경계인지 가장
   바깥쪽 경계인지 좌표만 보고는 구별할 수 없기 때문입니다(여는 경계는 안쪽이
   나중에 잡혀 항상 안쪽이 이기지만, 닫는 경계는 반대로 안쪽이 먼저 잡혀 좌표만
   보면 바깥쪽으로 밀려납니다). 감싸는 블록 요소가 없으면(문단 없이 편집기에
   바로 붙어 있는 글자) null 을 돌려주고, 부르는 쪽이 좌표 기반 좌표로 대신합니다. */
function fenceLineBoundary(root, point, after){
  let el = point.container.nodeType === 3 ? point.container.parentNode : point.container;
  while(el && el !== root && !BLOCK_TAGS.includes(el.tagName)) el = el.parentNode;
  if(!el || el === root) return null;
  return localLineBoundary(el, point.container, after ? 1 : -1);
}

function makeCodeBlock(code, fontSize){
  const box = document.createElement('div');
  box.className = 'code-block';
  box.setAttribute('contenteditable','false');
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'code-block-copy'; btn.innerText = '⧉';
  const pre = document.createElement('pre');
  pre.className = 'code-block-body';
  pre.textContent = code.replace(NBSP_RE,' ').replace(/^\n+|\n+$/g,'');
  if(fontSize) pre.style.fontSize = fontSize;
  box.appendChild(btn); box.appendChild(pre);
  return box;
}

/* 코드 상자는 글자만 담습니다 — 안에 든 서식은 코드로 보여야 하니까요. 그래서
   ˄ ˅ 로 줄여둔 글자 크기도 그릴 때 함께 사라집니다. 크기만은 챙겨서 상자에
   옮겨 답니다. 지울 구간 안에 걸린 크기를 먼저 보고, 없으면 구간 전체를 감싸고
   있는 바깥쪽(잘라낸 조각에는 안 들어오는 자리)을 글 칸까지 거슬러 봅니다. */
function fenceFontSize(root, range, point){
  const frag = range.cloneContents();
  const inner = frag.querySelector('[style*="font-size"]');
  if(inner && inner.style.fontSize) return inner.style.fontSize;
  let node = point.container.nodeType === 3 ? point.container.parentNode : point.container;
  while(node && node !== root && node.nodeType === 1){
    if(node.style && node.style.fontSize) return node.style.fontSize;
    node = node.parentNode;
  }
  return '';
}

/* ``` 로 감싼 구간을 코드 블록으로 바꿉니다.
   ``` 는 각각 자기 줄에 두는 것을 기준으로 하고(한 줄에서 열고 닫는 것도 됩니다),
   닫는 ``` 이 없으면 손대지 않고 원문 그대로 둡니다.
   여러 개가 있으면 문서 순서대로 (1,2)(3,4)(5,6)... 쌍을 짓고, 마지막에 짝이
   안 맞는 하나가 남으면 손대지 않습니다. */
function applyCodeFences(root){
  const { text, marks } = flattenForFences(root);
  const fenceLen = CODE_FENCE.length;
  const positions = [];
  let idx = text.indexOf(CODE_FENCE);
  while(idx >= 0){ positions.push(idx); idx = text.indexOf(CODE_FENCE, idx + fenceLen); }
  if(positions.length < 2) return;

  const pairs = [];
  for(let k=0; k+1 < positions.length; k+=2) pairs.push([positions[k], positions[k+1]]);

  /* 뒤에서부터 지웁니다 — marks 는 지우기 전 좌표 기준이라, 앞에서부터 지우면
     이미 지운 자리 뒤에 있던 좌표들이 다 밀려 어긋납니다.
     닫는 펜스와 다음 블록의 여는 펜스가 어쩌다 같은 줄에 놓이면(정상적인
     사용에서는 안 생기지만) 두 블록이 지울 범위가 겹칠 수 있습니다 — 이미
     처리한(뒤쪽) 블록이 차지한 자리와 겹치는 블록은 건드리지 않고 원문 그대로 둡니다. */
  let claimedFrom = text.length + 1;
  for(let p = pairs.length - 1; p >= 0; p--){
    const [openPos, closePos] = pairs[p];
    const nextNl = text.indexOf('\n', openPos + fenceLen);
    const sameLine = nextNl === -1 || nextNl >= closePos;   // 한 줄 안에서 열고 닫은 경우

    let code;
    if(sameLine){
      code = text.slice(openPos + fenceLen, closePos);
    }else{
      const codeStart = nextNl + 1;
      const closeLineStart = text.lastIndexOf('\n', closePos - 1) + 1;
      const codeEnd = Math.max(codeStart, closeLineStart > 0 ? closeLineStart - 1 : closeLineStart);
      code = text.slice(codeStart, codeEnd);
    }

    // 지울 범위(문자열 좌표) — 겹침 검사와, 감싸는 블록이 없을 때의 대체 계산에 씁니다
    const delStart = text.lastIndexOf('\n', openPos - 1) + 1;
    let delEnd = text.indexOf('\n', closePos + fenceLen);
    delEnd = delEnd < 0 ? text.length : delEnd + 1;
    if(delEnd > claimedFrom) continue;   // 뒤쪽 블록과 범위가 겹침

    try{
      /* 실제로 지울 DOM 범위는 펜스를 감싼 가장 가까운 블록 요소(줄) 기준으로
         잡습니다 — 접기처럼 여러 단계 중첩된 곳에서 좌표만으로는 '닫는 경계가
         겹치는 자리'가 안쪽인지 바깥쪽인지 구별할 수 없기 때문입니다
         (fenceLineBoundary 주석 참고). 감싸는 블록이 없는 경우에만 좌표 기반으로
         돌아갑니다. */
      const openPoint = resolveFenceOffset(marks, openPos);
      const closePoint = resolveFenceOffset(marks, closePos);
      const startPoint = fenceLineBoundary(root, openPoint, false) || resolveFenceOffset(marks, delStart);
      const endPoint = fenceLineBoundary(root, closePoint, true) || resolveFenceOffset(marks, delEnd);
      const range = document.createRange();
      range.setStart(startPoint.container, startPoint.offset);
      range.setEnd(endPoint.container, endPoint.offset);
      const size = fenceFontSize(root, range, openPoint);
      range.deleteContents();
      range.insertNode(makeCodeBlock(code, size));
      claimedFrom = delStart;
    }catch(e){ /* 예상 밖의 DOM 모양이면 이 블록은 건드리지 않고 넘어갑니다 */ }
  }
}

/* ============================================================
   마크다운 — 줄 단위 서식 (인용문 / 글머리 / 표)
   ------------------------------------------------------------
   코드 블록과 완전히 같은 방식으로 동작합니다: 본문을 줄바꿈이 살아있는
   글자열로 펼쳐(flattenForFences) 어느 줄이 무엇인지 정한 다음, 그 줄이
   차지한 DOM 범위만 골라 바꿔치웁니다. 최상위 자식만 훑어서는 안 되는
   이유도 같습니다(줄이 <div> 로 감싸이기도, <br> 로만 끊기기도 합니다).
   *기울임* 같은 한 줄 안의 서식은 여기가 아니라 applyAutoFormat 이 맡습니다.
   ============================================================ */
const MD_HEADING_RE = /^(#{1,6})\s+(\S.*)$/;
/* |---|---| 처럼 생긴 표의 구분줄. 칸이 둘 이상이어야 표로 봅니다 —
   글에서 그냥 쓴 --- 한 줄을 표로 잘못 읽지 않게. */
const MD_TABLE_SEP_RE = /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/;
/* | 로 감싼 한 줄을 칸으로 자릅니다 (양 끝의 | 는 있어도 없어도 됩니다) */
function mdTableCells(line){
  let s = line.trim();
  if(s.startsWith('|')) s = s.slice(1);
  if(s.endsWith('|'))   s = s.slice(0, -1);
  return s.split('|').map(c=> c.trim());
}
function mdBuildTable(rows){
  const table = document.createElement('table');
  table.className = 'md-table';
  const head = document.createElement('thead');
  const hr = document.createElement('tr');
  mdTableCells(rows[0]).forEach(c=>{
    const th = document.createElement('th'); th.textContent = c; hr.appendChild(th);
  });
  head.appendChild(hr); table.appendChild(head);
  const body = document.createElement('tbody');
  rows.slice(2).forEach(line=>{
    const tr = document.createElement('tr');
    mdTableCells(line).forEach(c=>{
      const td = document.createElement('td'); td.textContent = c; tr.appendChild(td);
    });
    body.appendChild(tr);
  });
  if(body.childNodes.length) table.appendChild(body);
  return table;
}
/* 인용문·글머리는 원래 글자만 새로 뽑아 다시 만들었습니다. 그래서 그 줄에
   칠해 둔 형광펜·글자색·볼드가 그릴 때 통째로 사라졌습니다("인용구 안에
   형광펜이 안 보인다"). 이제는 그 자리의 DOM 을 그대로 들어내(extractContents)
   새 그릇에 옮겨 담고, 줄 맨 앞의 표시 글자(> 또는 #)만 떼어냅니다.
   (표는 아직 글자만 옮깁니다 — | 로 칸을 나누려면 DOM 을 잘라야 해서 별개입니다) */
/* 띄어쓰기 자리에 &nbsp; 가 들어 있는 일이 흔해서 함께 봅니다 */
const MD_QUOTE_MARK_RE   = /^[ \t ]*>[ \t ]?/;
const MD_HEADING_MARK_RE = /^[ \t ]*#{1,6}[ \t ]+/;
/* 각 줄의 첫 글자 자리에서만 표시를 떼어냅니다. 줄이 어디서 시작하는지는
   flattenForFences 와 같은 기준(<br>·블록 요소·글자 속 \n)으로 셉니다 —
   표시가 <span style="background">> 인용</span> 처럼 서식 안에 들어 있어도
   그 안의 글자 노드에서 떼어내므로 서식은 그대로 남습니다. */
function stripLineMarks(root, re){
  let lineStart = true;
  const visit = (node)=>{
    if(node.nodeType === 3){
      const parts = node.data.split('\n');
      for(let i=0;i<parts.length;i++){
        if(i) lineStart = true;
        if(lineStart){
          const cut = parts[i].replace(re, '');
          if(cut !== parts[i]){ parts[i] = cut; lineStart = false; }
        }
        if(/\S/.test(parts[i])) lineStart = false;
      }
      node.data = parts.join('\n');
      return;
    }
    if(node.nodeType !== 1) return;
    if(node.tagName === 'BR'){ lineStart = true; return; }
    const isBlock = BLOCK_TAGS.includes(node.tagName);
    if(isBlock) lineStart = true;
    Array.from(node.childNodes).forEach(visit);
    if(isBlock) lineStart = true;
  };
  Array.from(root.childNodes).forEach(visit);
}
/* 들어낸 조각을 다듬습니다.
   · 끝에 딸려 온 줄바꿈은 상자 안에 빈 줄을 만드므로 뗍니다. 조각을 잘라내면
     끝에 빈 글자 노드가 남기도 해서, 그것도 함께 건너뛰며 봅니다.
   · 줄 하나가 통째로 <div> 에 감싸여 있던 경우에는 그 껍데기를 벗깁니다 —
     인용구/글머리 자체가 이미 한 줄짜리 상자라 한 겹 더 감쌀 이유가 없습니다. */
function tidyMdBlock(el){
  let n = el.lastChild;
  while(n){
    const prev = n.previousSibling;
    if(n.nodeType === 3 && !n.data.trim()){ n.remove(); n = prev; continue; }
    if(n.nodeType === 1 && n.tagName === 'BR'){ n.remove(); n = prev; continue; }
    break;
  }
  const only = el.childNodes.length === 1 ? el.firstChild : null;
  if(only && only.nodeType === 1 && only.tagName === 'DIV' && !only.attributes.length){
    while(only.firstChild) el.insertBefore(only.firstChild, only);
    only.remove();
  }
}
function mdBuildQuote(frag){
  const q = document.createElement('blockquote');
  q.className = 'md-quote';
  q.appendChild(frag);
  stripLineMarks(q, MD_QUOTE_MARK_RE);
  tidyMdBlock(q);
  return q;
}
function mdBuildHeading(frag, line){
  const m = line.trim().match(MD_HEADING_RE);
  const h = document.createElement('h' + m[1].length);
  h.className = 'md-h';
  h.appendChild(frag);
  stripLineMarks(h, MD_HEADING_MARK_RE);
  tidyMdBlock(h);
  return h;
}
/* 코드 블록 안의 글은 적은 그대로 보여야 하므로 건드리지 않습니다 */
function mdInsideCode(point){
  const el = point.container.nodeType === 3 ? point.container.parentNode : point.container;
  return !!(el && el.closest && el.closest('.code-block, .copy-box, .html-embed, .toc-box'));
}
function applyMarkdownBlocks(root){
  const { text, marks } = flattenForFences(root);
  if(!text) return;
  const lines = [];
  let pos = 0;
  text.split('\n').forEach(s=>{ lines.push({ s, start:pos, end:pos + s.length }); pos += s.length + 1; });

  /* 무엇을 무엇으로 바꿀지 먼저 다 정해 둡니다. 한 줄이 두 군데에 들어가는 일이
     없도록 묶음을 잡을 때마다 그만큼 건너뜁니다. */
  const groups = [];
  for(let i=0;i<lines.length;i++){
    const t = lines[i].s.trim();
    if(!t) continue;
    // 표 — 머리줄 바로 아래에 구분줄이 있어야 표입니다
    if(t.includes('|') && i+1 < lines.length && MD_TABLE_SEP_RE.test(lines[i+1].s.trim())){
      let j = i + 2;
      while(j < lines.length && lines[j].s.trim() && lines[j].s.includes('|')) j++;
      groups.push({ kind:'table', from:i, to:j-1 });
      i = j - 1; continue;
    }
    // 인용문 — 이어지는 > 줄들을 한 덩어리로 묶습니다
    if(t.startsWith('>')){
      let j = i;
      while(j < lines.length && lines[j].s.trim().startsWith('>')) j++;
      groups.push({ kind:'quote', from:i, to:j-1 });
      i = j - 1; continue;
    }
    if(MD_HEADING_RE.test(t)) groups.push({ kind:'heading', from:i, to:i });
  }
  if(!groups.length) return;

  /* 뒤에서부터 바꿉니다 — marks 는 바꾸기 전 좌표라, 앞에서부터 손대면
     그 뒤 좌표가 전부 밀립니다 (코드 블록과 같은 이유). */
  for(let g = groups.length - 1; g >= 0; g--){
    const grp = groups[g];
    const first = lines[grp.from], last = lines[grp.to];
    try{
      const startPoint = resolveFenceOffset(marks, first.start);
      const lastPoint  = resolveFenceOffset(marks, Math.max(first.start, last.end - 1));
      if(mdInsideCode(startPoint) || mdInsideCode(lastPoint)) continue;
      const s = fenceLineBoundary(root, startPoint, false) || startPoint;
      const e = fenceLineBoundary(root, lastPoint, true)
             || resolveFenceOffset(marks, Math.min(text.length, last.end + 1));
      const rows = [];
      for(let k=grp.from; k<=grp.to; k++) rows.push(lines[k].s);
      const range = document.createRange();
      range.setStart(s.container, s.offset);
      range.setEnd(e.container, e.offset);
      /* 인용문·글머리는 그 자리의 DOM 을 들어내 그대로 옮겨 담습니다
         (형광펜·색·볼드가 살아남는 이유). 표만 아직 글자로 다시 만듭니다. */
      let node;
      if(grp.kind === 'table'){
        range.deleteContents();
        node = mdBuildTable(rows);
      }else{
        const frag = range.extractContents();
        node = grp.kind === 'quote' ? mdBuildQuote(frag) : mdBuildHeading(frag, rows[0]);
      }
      range.insertNode(node);
    }catch(err){ /* 예상 밖의 DOM 모양이면 이 줄은 건드리지 않고 넘어갑니다 */ }
  }
}

/* 게시글 본문 한 번에 처리 — 코드 블록 + 줄 단위 마크다운.
   코드 블록을 먼저 만들어야 그 안의 # 이나 | 를 마크다운으로 잘못 읽지 않습니다. */
function decorateContent(el){
  applyCodeFences(el);
  applyMarkdownBlocks(el);
  applyHtmlEmbeds(el, false);
  buildTocs(el);        // 제목(.md-h)이 다 만들어진 뒤라야 목차를 셀 수 있습니다
  markHighlights(el);   // 형광펜 '밑줄형'이 쓸 색(--hl)을 옮겨 적습니다
  el.querySelectorAll('.copy-box').forEach(paintCbCount);   // 복사 칸 왼쪽 아래 글자 수
}
/* 복사 칸의 글자 수 — 버튼줄(오른쪽 아래)과 균형을 맞추려고 왼쪽 아래에 둡니다(주인 요청).
   복사되는 글(copyBoxText)을 그대로 세므로 SWITCH 로 바뀐 글이면 바뀐 글의 수입니다.
   줄바꿈은 세지 않고 띄어쓰기는 셉니다. 화면용이라 저장되지 않습니다(읽는 화면에서만 그림). */
function paintCbCount(box){
  let el = box.querySelector(':scope > .cb-count');
  if(!el){
    el = document.createElement('span');
    el.className = 'cb-count';
    el.setAttribute('contenteditable', 'false');
    box.appendChild(el);
  }
  /* 공백 뺀 글자 수 · 공백 포함 글자 수(줄바꿈은 둘 다 세지 않습니다) */
  const txt = copyBoxText(box).replace(/\n/g, '');
  const all = [...txt].length;
  const bare = [...txt.replace(/\s/g, '')].length;
  el.textContent = bare.toLocaleString('ko-KR') + '자 · 공백 포함 ' + all.toLocaleString('ko-KR') + '자';
}

/* ============================================================
   목차 (.toc-box)
   ------------------------------------------------------------
   글 맨 위에 # 제목들로 목차를 세웁니다(ARCHIVE·LOG 의 목차 단추).
   **저장되는 것은 빈 표시 하나뿐입니다** — <div class="toc-box" contenteditable="false">.
   안의 목록은 글을 그릴 때마다 그 글의 제목으로 새로 만듭니다. 목록째 저장하면
   제목을 고칠 때마다 목차가 낡아 버립니다(HTML 상자와 같은 방식 — 화면용으로
   만든 것은 editorHtml 이 저장 전에 비웁니다).

   번호: # 은 1. / ## 는 1.1. / ### 는 1.1.1. — 단, **건너뛴 단계는 세지 않습니다**
   (# 다음에 바로 ### 가 오면 1.1. 입니다 — 주인이 정한 규칙). 그래서 제목 단계를
   그대로 깊이로 쓰지 않고, 지금 열려 있는 단계들을 쌓아 두고 견줍니다:
     · 더 깊은 단계가 오면 한 칸 들어갑니다(몇 단계를 건너뛰었든 한 칸).
     · 같은 단계면 번호만 올립니다.
     · 얕은 단계가 오면 그보다 깊은 것을 닫고, 닫은 자리와 같은 깊이에 서면
       닫힌 것의 다음 번호를 이어 받습니다(# · ### · ## 이면 1. · 1.1. · 1.2.). */
function tocNumbers(levels){
  const open = [], counts = [];
  return levels.map(L=>{
    let popped = null;
    while(open.length && open[open.length - 1] > L){ open.pop(); popped = counts.pop(); }
    if(open.length && open[open.length - 1] === L){
      counts[counts.length - 1]++;
    }else{
      open.push(L);
      counts.push(popped != null ? popped + 1 : 1);
    }
    return { depth: open.length, num: counts.join('.') + '.' };
  });
}
function buildTocs(root){
  const boxes = root.querySelectorAll('.toc-box');
  if(!boxes.length) return;
  const heads = Array.from(root.querySelectorAll('.md-h')).filter(h=> !h.closest('.toc-box'));
  const nums = tocNumbers(heads.map(h=> Number(h.tagName.slice(1)) || 1));
  boxes.forEach(box=>{
    box.innerHTML = '';
    box.classList.toggle('toc-empty', !heads.length);
    if(!heads.length) return;
    const title = document.createElement('div');
    title.className = 'toc-title';
    title.textContent = '목차';
    box.appendChild(title);
    const list = document.createElement('div');
    list.className = 'toc-list';
    heads.forEach((h, i)=>{
      const a = document.createElement('button');
      a.type = 'button';
      a.className = 'toc-item';
      a.style.setProperty('--toc-depth', nums[i].depth - 1);
      a.innerHTML = '<span class="toc-num"></span><span class="toc-text"></span>';
      a.querySelector('.toc-num').textContent = nums[i].num;
      a.querySelector('.toc-text').textContent = (h.textContent || '').trim();
      a._tocTarget = h;
      list.appendChild(a);
    });
    box.appendChild(list);
  });
}
/* 글을 고치는 동안에는 무엇이 있는지만 보여 줍니다 — 목록은 게시해야 채워집니다
   (편집기에는 # 가 아직 제목으로 바뀌지 않은 글자로 들어 있습니다). */
/* 글을 쓰는 동안의 목차 — 편집기 안의 글자에서 # 줄을 직접 찾아 세웁니다(실시간
   미리보기, 주인 요청). 편집기에는 # 가 아직 제목으로 바뀌지 않은 글자로 들어
   있어서 .md-h 를 셀 수 없습니다. 게시한 뒤의 목차와 같은 규칙을 지킵니다:
     · 복사 칸·목차 상자 안은 보지 않습니다(flattenForFences 가 들여다보지 않음).
     · ``` 로 감싼 코드 안의 # 은 제목이 아닙니다.
     · 번호는 tocNumbers 로 — 건너뛴 단계는 한 칸. */
function editorTocHeads(root){
  const { text, marks } = flattenForFences(root);
  const out = [];
  let inFence = false;
  let at = 0;                       // 이 줄이 펼친 글자에서 시작하는 자리
  text.split('\n').forEach(line=>{
    const start = at;
    at += line.length + 1;
    const t = line.trim();
    const fences = (t.match(/```/g) || []).length;
    if(fences){ if(fences % 2) inFence = !inFence; return; }
    if(inFence) return;
    const m = t.match(MD_HEADING_RE);
    if(!m) return;
    const label = t.replace(/^#{1,6}\s*/, '').trim();
    /* pos — 그 줄의 # 자리. 쓰는 중의 목차를 눌렀을 때 커서를 보낼 곳입니다 */
    if(label) out.push({ level: m[1].length, text: label,
                         pos: start + (line.length - line.trimStart().length), marks });
  });
  return out;
}
function paintTocEditing(root){
  const boxes = root.querySelectorAll('.toc-box');
  if(!boxes.length) return;
  const heads = editorTocHeads(root);
  const nums = tocNumbers(heads.map(h=> h.level));
  boxes.forEach(box=>{
    box.classList.remove('toc-empty');
    let list = '';
    heads.forEach((h, i)=>{
      list += '<div class="toc-item toc-item-live" data-toc-i="' + i + '" style="--toc-depth:' + (nums[i].depth - 1) + '">'
        + '<span class="toc-num">' + escapeHtml(nums[i].num) + '</span>'
        + '<span class="toc-text">' + escapeHtml(h.text) + '</span></div>';
    });
    box.innerHTML = '<div class="toc-title">목차</div>'
      + (heads.length
          ? '<div class="toc-list">' + list + '</div>'
          : '<div class="toc-hint"># · ## · ### 로 제목을 쓰면 여기 번호와 함께 바로 채워져요.</div>')
      + '<button type="button" class="toc-del" title="목차 빼기">✕</button>';
  });
}
/* 쓰는 동안 목차를 따라 고칩니다 — 글자 하나마다가 아니라 손이 잠깐 멈출 때(250ms). */
function initEditorTocLive(editorId){
  const ed = document.getElementById(editorId);
  if(!ed || ed._tocLive) return;
  ed._tocLive = true;
  let t = 0;
  ed.addEventListener('input', ()=>{
    if(!ed.querySelector('.toc-box')) return;
    clearTimeout(t);
    t = setTimeout(()=> paintTocEditing(ed), 250);
  });
}
initEditorTocLive('arcContentEditor');
initEditorTocLive('logContent');
/* 목차 단추 — 글 **맨 위에** 넣습니다(주인 요청: 상단에 목차). 이미 있으면 하나 더
   만들지 않고 그 자리를 보여 줍니다. 커서가 어디 있든 같은 자리입니다. */
function insertToc(editorId){
  const ed = document.getElementById(editorId);
  if(!ed) return;
  let box = ed.querySelector('.toc-box');
  if(!box){
    box = document.createElement('div');
    box.className = 'toc-box';
    box.contentEditable = 'false';
    ed.insertBefore(box, ed.firstChild);
    paintTocEditing(ed);
  }
  box.scrollIntoView({ block:'nearest' });
  box.classList.remove('toc-flash'); void box.offsetWidth; box.classList.add('toc-flash');
  setTimeout(()=> box.classList.remove('toc-flash'), 700);
}
/* 쓰는 중의 목차 줄 — 그 # 줄로 화면을 옮기고 커서도 그 줄 앞에 놓습니다(주인 요청).
   편집기에는 아직 제목 요소가 없어서, 목록을 그릴 때와 **같은 계산을 지금 다시**
   해 몇 번째 제목인지로 자리를 찾습니다(그린 뒤에 글이 바뀌었을 수 있으니 미리
   쥐어 둔 자리를 믿지 않습니다). 펼친 글자의 자리는 resolveFenceOffset 이 실제
   글자 노드 위치로 돌려줍니다 — 코드 펜스가 쓰는 것과 같은 장치입니다. */
function tocJumpEditing(item){
  const ed = item.closest('[contenteditable="true"]');
  if(!ed) return;
  const h = editorTocHeads(ed)[Number(item.dataset.tocI)];
  if(!h || !h.marks || !h.marks.length) return;
  const p = resolveFenceOffset(h.marks, h.pos);
  const node = p.container;
  const max = node.nodeType === 3 ? node.length : node.childNodes.length;
  const off = Math.max(0, Math.min(p.offset, max));
  const el = node.nodeType === 3 ? node.parentElement : node;
  let f = el && el.closest('.fold-block');
  while(f){ if(!f.classList.contains('open')) setFoldOpen(f, true); f = f.parentElement && f.parentElement.closest('.fold-block'); }
  ed.focus({ preventScroll:true });
  const r = document.createRange();
  r.setStart(node, off); r.collapse(true);
  const sel = window.getSelection();
  sel.removeAllRanges(); sel.addRange(r);
  /* 글자 노드는 scrollIntoView 가 없어 감싼 요소로 옮깁니다. 줄이 편집기 자신에
     바로 들어 있으면(감싼 요소가 없으면) 커서 자리를 재서 스크롤을 직접 맞춥니다. */
  if(el && el !== ed){ el.scrollIntoView({ block:'start' }); return; }
  const rect = r.getBoundingClientRect();
  let sc = ed.parentElement;
  while(sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
  if(ed.scrollHeight > ed.clientHeight && /auto|scroll/.test(getComputedStyle(ed).overflowY)) sc = ed;
  if(sc && rect && rect.height) sc.scrollTop += rect.top - sc.getBoundingClientRect().top - 8;
}
/* 목차 줄을 누르면 그 제목으로 갑니다. 제목이 접기 안에 있으면 접기부터 엽니다 —
   닫힌 접기 안의 제목은 화면에 없어서 갈 곳이 없습니다.
   ✕(편집 중에만 있음)는 목차를 통째로 뺍니다. */
document.addEventListener('click', (e)=>{
  if(!(e.target instanceof Element)) return;
  const del = e.target.closest('.toc-del');
  if(del){
    e.preventDefault(); e.stopPropagation();
    const box = del.closest('.toc-box');
    if(box) box.remove();
    return;
  }
  const item = e.target.closest('.toc-item');
  if(item && item.classList.contains('toc-item-live')){ e.preventDefault(); tocJumpEditing(item); return; }
  if(!item || !item._tocTarget) return;
  e.preventDefault();
  const h = item._tocTarget;
  let f = h.closest('.fold-block');
  while(f){ if(!f.classList.contains('open')) setFoldOpen(f, true); f = f.parentElement && f.parentElement.closest('.fold-block'); }
  /* 이동만 합니다 — 도착한 제목을 색으로 반짝이던 효과는 뺐습니다(주인 요청) */
  h.scrollIntoView({ block:'start' });
});

/* ============================================================
   본문 HTML 상자 (.html-embed)
   ------------------------------------------------------------
   다른 곳에서 만든 HTML 조각(카드·표 같은 것)을 글 안에 그대로 넣습니다.
   사진으로 찍어 붙이던 것을 대신합니다 — 글자가 선명하고 고를 수 있고,
   용량도 사진의 몇십 분의 일입니다.

   **저장되는 것은 data-html 하나뿐입니다.** 화면에 보이는 틀(탭·미리보기
   칸·코드 칸)은 그릴 때마다 새로 만들고, 저장할 때 editorHtml 이 도로
   비웁니다. 그래서 저장된 글에는 적어 넣은 코드만 남습니다.

   ---- 왜 iframe 인가 ----
   남의 HTML 을 본문에 그냥 풀어 놓으면 그 안의 CSS 가 사이트 전체로
   번집니다(글꼴·색·여백이 통째로 흔들립니다). 격리된 칸에 넣으면 그 안에
   갇힙니다.

   ---- sandbox 값 ----
   'allow-scripts allow-popups' 입니다. **allow-same-origin 은 일부러 주지
   않습니다** — 그 둘을 함께 주면 칸 안의 스크립트가 바깥 문서(이 사이트와
   로그인 상태)에 손댈 수 있게 되어 격리가 통째로 풀립니다. 주지 않으면 칸은
   출처 없는 문서가 되어 바깥을 전혀 건드리지 못합니다.
   · allow-scripts: onclick 같은 것이 돌아야 하므로 필요합니다.
     (<details>·<summary> 는 스크립트 없이도 열립니다.)
   · allow-popups + <base target="_blank">: 칸 안의 링크는 새 탭으로 엽니다.
     없으면 링크가 칸 자신을 딴 사이트로 바꿔 버립니다.
   · 바깥을 못 보므로 **높이는 칸이 직접 알려 줍니다**(postMessage). 아래
     HE_REPORTER 가 그 일을 하고, 받는 쪽은 보낸 창(e.source)으로 짝을
     찾습니다 — 출처가 'null' 이라 출처로는 가릴 수 없습니다.
   ============================================================ */
/* 칸 안의 기본 서체는 사이트 본문과 같은 차례로 찾습니다 — 코드가 서체를
   따로 적지 않았을 때 사이트와 같은 얼굴이 되도록. */
const HE_FONT = "'Pretendard Variable','Pretendard','Segoe UI Symbol',system-ui,sans-serif";
/* 높이 알림이 — 다 그려진 뒤·<details> 를 여닫은 뒤·창이 바뀐 뒤에 보냅니다.
   늘 도는 타이머는 두지 않고 처음 몇 번만 더 보내 마무리합니다. */
/* **높이는 body 만 보고 재야 합니다.** documentElement 의 scrollHeight 는 칸의 현재
   높이보다 작아지지 않아서, 한번 키운 칸은 다시 줄이지 못합니다 — <details> 를
   닫으면 빈 자리만 남습니다. body 는 내용만큼이므로 줄어드는 쪽도 따라옵니다.
   (위 스타일의 body{display:flow-root} 은 이것과 한 쌍입니다 — 첫 자식의 위 여백이
   body 밖으로 빠져나가 높이에서 빠지는 것을 막습니다.) */
const HE_REPORTER = "(function(){var last=-1;"
  + "function send(){var b=document.body;if(!b)return;"
  + "var h=Math.max(b.scrollHeight,b.offsetHeight);"
  + "if(h!==last){last=h;try{parent.postMessage({__he:1,h:h},'*');}catch(e){}}}"
  + "if(window.ResizeObserver){var ro=new ResizeObserver(send);ro.observe(document.body);}"
  + "document.addEventListener('toggle',function(){setTimeout(send,0);},true);"
  + "document.addEventListener('click',function(){setTimeout(send,0);},true);"
  + "window.addEventListener('load',send);"
  + "[0,60,200,600,1500].forEach(function(t){setTimeout(send,t);});})()";

function htmlEmbedDoc(code){
  return '<!doctype html><html><head><meta charset="utf-8">'
    + '<meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<base target="_blank">'
    + '<style>html,body{margin:0;padding:0;background:transparent;}'
    + 'body{display:flow-root;font-family:' + HE_FONT + ';font-size:12.5px;line-height:1.6;'
    + 'color:#1b1b1f;overflow-x:auto;overflow-y:hidden;}'
    + 'img,video,canvas,table{max-width:100%;}</style></head><body>'
    + (code || '')
    + '<scr' + 'ipt>' + HE_REPORTER + '</scr' + 'ipt></body></html>';
}

/* 칸이 알려 온 높이를 그 칸에 씌웁니다 */
window.addEventListener('message', (e)=>{
  const d = e.data;
  if(!d || d.__he !== 1) return;
  const h = Math.max(20, Math.min(20000, Number(d.h) || 0));
  document.querySelectorAll('iframe.he-frame').forEach(f=>{
    if(f.contentWindow === e.source) f.style.height = h + 'px';
  });
});

/* 상자 하나를 (다시) 그립니다. editing 이면 탭과 코드 칸까지.

   ---- 미리보기 칸은 '보일 때' 새로 만듭니다 ----
   숨겨 둔(display:none) iframe 은 화면을 그리지 않으므로 제 높이를 0 으로 알려
   옵니다. 코드 탭에 있는 동안 그 일이 벌어지고, 다시 미리보기로 돌아왔을 때
   같은 칸을 그대로 두면 0 인 채로 남습니다(잰 값 20px — 받는 쪽의 최소값).
   그래서 미리보기로 돌아올 때마다 칸을 새로 만듭니다. 새 칸은 보이는 상태에서
   불러오므로 처음부터 제 높이를 알려 옵니다. */
function buildHtmlEmbed(block, editing){
  block.setAttribute('contenteditable', 'false');
  const showCode = editing && block.classList.contains('he-showcode');
  block.innerHTML = '';

  const stage = document.createElement('div');
  stage.className = 'he-stage';
  const paint = ()=>{
    stage.innerHTML = '';
    const frame = document.createElement('iframe');
    frame.className = 'he-frame';
    frame.setAttribute('sandbox', 'allow-scripts allow-popups');
    frame.setAttribute('scrolling', 'no');
    frame.setAttribute('title', 'HTML 상자');
    frame.srcdoc = htmlEmbedDoc(block.dataset.html || '');
    stage.appendChild(frame);
  };

  if(!editing){ block.appendChild(stage); paint(); return block; }

  const tabs = document.createElement('div');
  tabs.className = 'he-tabs';
  tabs.innerHTML = '<button type="button" class="he-tab" data-he="view">미리보기</button>'
    + '<button type="button" class="he-tab" data-he="code">코드</button>'
    + '<span class="he-hint">HTML 상자</span>';
  const ta = document.createElement('textarea');
  ta.className = 'he-code';
  ta.spellcheck = false;
  ta.value = block.dataset.html || '';
  ta.placeholder = '여기에 HTML 을 붙여넣으세요';
  block.appendChild(tabs);
  block.appendChild(stage);
  block.appendChild(ta);

  const markTab = ()=>{
    const code = block.classList.contains('he-showcode');
    tabs.querySelectorAll('.he-tab').forEach(b=>
      b.classList.toggle('active', (b.dataset.he === 'code') === code));
  };
  markTab();
  if(!showCode) paint();

  /* 적는 대로 data-html 에 옮겨 둡니다 — 저장은 이 값만 가져갑니다.
     미리보기는 손을 멈춘 뒤에 다시 그립니다(글자마다 다시 그리면 스크립트가
     든 코드에서 눈에 띄게 버벅입니다). 코드 탭에 있는 동안에는 그리지 않고,
     미리보기로 돌아올 때 어차피 새로 만듭니다. */
  let timer = 0;
  ta.addEventListener('input', ()=>{
    block.dataset.html = ta.value;
    if(block.classList.contains('he-showcode')) return;
    clearTimeout(timer);
    timer = setTimeout(paint, 400);
  });
  /* 이 칸의 키·붙여넣기를 바깥 편집기가 가로채면 안 됩니다 */
  ['keydown','keyup','keypress','paste','cut','input','drop'].forEach(ev=>
    ta.addEventListener(ev, (e)=> e.stopPropagation()));
  tabs.querySelectorAll('.he-tab').forEach(btn=>{
    btn.addEventListener('mousedown', e=> e.preventDefault());
    btn.addEventListener('click', (e)=>{
      e.preventDefault(); e.stopPropagation();
      const wantCode = btn.dataset.he === 'code';
      block.classList.toggle('he-showcode', wantCode);
      markTab();
      if(wantCode) setTimeout(()=>{ try{ ta.focus(); }catch(_){} }, 0);
      else paint();
    });
  });
  return block;
}

function applyHtmlEmbeds(root, editing){
  if(!root || !root.querySelectorAll) return;
  if(root.classList && root.classList.contains('html-embed')) buildHtmlEmbed(root, editing);
  root.querySelectorAll('.html-embed').forEach(b=> buildHtmlEmbed(b, editing));
}

/* 서식 줄의 단추 — 커서 자리에 빈 상자를 넣고 코드 쪽을 엽니다
   (접기·복사 칸을 넣는 방법과 같습니다) */
function insertHtmlEmbed(editorId){
  const editor = document.getElementById(editorId);
  if(!editor) return;
  editor.focus();
  const sel = window.getSelection();
  let range = (sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer))
    ? sel.getRangeAt(0) : null;
  if(!range){
    range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  range.deleteContents();
  const block = document.createElement('div');
  block.className = 'html-embed';
  block.dataset.html = '';
  const frag = document.createDocumentFragment();
  frag.appendChild(block);
  frag.appendChild(document.createElement('br'));
  range.insertNode(frag);
  block.classList.add('he-showcode');   // 새 상자는 코드 쪽부터 (buildHtmlEmbed 가 이 표시를 봅니다)
  buildHtmlEmbed(block, true);
  const ta = block.querySelector('.he-code');
  if(ta) setTimeout(()=>{ try{ ta.focus(); }catch(_){} }, 0);
}

/* ---- 아이폰에서 'OOC: …' 가 '%20RP%20%EC%A4%91…' 로 붙던 것 ----
   깨진 자리를 보면 띄어쓰기가 %20, 한글이 %EC%A4%91 입니다. 글자를 **주소(URL)로
   한 번 바꿨다가 도로 글자로 꺼낸 자국**입니다. 'OOC:' 의 'OOC' 가 주소의
   이름표(scheme — mailto:, tel: 의 그 자리)로 읽혀서, 아이폰이 붙임판에 주소
   항목을 함께 만들어 둡니다. X·엘린챗은 붙여넣을 때 글자 항목보다 주소 항목을
   먼저 봅니다(카카오톡·사파리 검색창은 글자 항목을 봐서 멀쩡했습니다).

   **고치는 자리는 순서입니다.** 같은 증상을 겪지 않는 다른 사이트를 뜯어보니
   textarea 를 만들어 고른 뒤 execCommand('copy') 를 **먼저** 쓰고, 실패할 때만
   navigator.clipboard 로 넘어가고 있었습니다(복사되는 글자는 한 글자도 손대지
   않습니다). 두 길이 붙임판에 올리는 방식이 다릅니다 — clipboard.writeText 쪽은
   글자를 통째로 건네주는 API 를 타는데 그 자리가 바로 아이폰이 내용을 훑어
   주소 항목을 덧붙이는 자리이고, 고른 영역을 execCommand 로 복사하면 편집기
   경로를 타서 그 훑기가 붙지 않습니다.
   예전에 writeText 를 ClipboardItem 으로 바꿔 봐도 그대로였던 것도 이것으로
   설명됩니다 — 둘은 같은 계열이라 같은 자리를 지났습니다.

   그래서 차례가 이렇습니다: textarea+execCommand → ClipboardItem → writeText.
   뒤의 둘은 execCommand 가 없거나 막힌 곳(오래된 웹뷰, 권한 설정)을 위한
   대비책으로 남겨 둡니다. */
async function copyText(text){
  if(copyViaTextarea(text)) return true;
  try{
    if(navigator.clipboard && window.isSecureContext && navigator.clipboard.write
       && typeof ClipboardItem !== 'undefined'){
      const item = new ClipboardItem({ 'text/plain': new Blob([text], { type:'text/plain' }) });
      await navigator.clipboard.write([item]);
      return true;
    }
  }catch(e){ /* 아래 writeText 로 넘어갑니다 */ }
  try{
    if(navigator.clipboard && window.isSecureContext){
      await navigator.clipboard.writeText(text);
      return true;
    }
  }catch(e){ /* 더 해볼 것이 없습니다 */ }
  return false;
}

/* 임시 textarea 를 만들어 그 안을 고른 뒤 복사합니다.
   · focus() 와 setSelectionRange() 는 아이폰에서 필요합니다. select() 만으로는
     고른 영역이 잡히지 않는 기기가 있습니다(참고한 사이트도 셋을 다 씁니다).
   · **고르기 전에 원래 커서 자리를 적어 두었다가 되돌립니다.** 편집 모드의
     메모·자유 글 칸은 커서가 빠지면(blur) 화면을 다시 그리는데, 여기서 커서를
     빼앗고 돌려주지 않으면 복사 단추 한 번에 쓰던 칸이 읽기 모양으로 되돌아
     갑니다. 다시 그려져서 적어 둔 자리가 사라졌을 수 있으므로 되돌리기는
     통째로 try 로 감쌉니다 — 실패해도 복사는 이미 끝난 뒤입니다.
   · 자리는 화면 밖(left:-9999px)입니다. position:fixed 라 페이지가 딸려
     굴러가지 않습니다. */
function copyViaTextarea(text){
  if(!document.execCommand) return false;
  const prevEl = document.activeElement;
  const sel = window.getSelection();
  const saved = [];
  try{ for(let i = 0; i < sel.rangeCount; i++) saved.push(sel.getRangeAt(i).cloneRange()); }catch(e){}
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('aria-hidden', 'true');
  ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
  document.body.appendChild(ta);
  let ok = false;
  try{
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    ok = document.execCommand('copy');
  }catch(e){ ok = false; }
  ta.remove();
  try{
    if(prevEl && prevEl !== document.body && prevEl.focus) prevEl.focus({ preventScroll:true });
    if(saved.length){
      sel.removeAllRanges();
      saved.forEach(r=> sel.addRange(r));
    }
  }catch(e){ /* 그 사이 다시 그려졌으면 되돌릴 자리가 없습니다 */ }
  return ok;
}

/* 복사 칸에 적힌 글자를 그대로 꺼냅니다.
   **한 상자 안에 내용 칸(.cb-body)이 여러 개일 수 있습니다.** 내용 칸에서
   엔터를 치거나 여러 줄을 붙여넣으면 브라우저가 그 <div> 를 커서 자리에서
   쪼개면서 같은 class 를 물려받은 형제를 만듭니다 — 화면에서는 이어진 줄로
   똑같이 보이지만(그래서 눈치채기 어렵습니다) 마크업으로는 칸이 줄마다
   따로입니다. 첫 칸만 가져가면 첫 줄에서 복사가 끊깁니다(실제로 그랬습니다).
   이미 저장된 글에도 그렇게 쪼개진 상자가 있으니, 저장된 글은 손대지 않고
   읽는 쪽에서 모읍니다.
   innerText 를 쓰지 않는 까닭: 접힌 접기 안에 든 상자는 화면에 그려지지 않아
   innerText 가 <br> 을 줄바꿈으로 세어 주지 못합니다(그때는 줄이 다 붙어
   나옵니다). 그래서 <br> 만 직접 줄바꿈으로 바꿔 가며 훑습니다. */
function cbNodeText(el){
  let out = '';
  el.childNodes.forEach(n=>{
    if(n.nodeType === 3) out += n.data;
    else if(n.nodeType === 1){
      if(n.classList.contains('cb-sw-n')) return;   // 치환 단어의 각주 숫자는 화면용 — 복사하지 않습니다
      out += (n.tagName === 'BR') ? '\n' : cbNodeText(n);
    }
  });
  return out;
}
function copyBoxText(box){
  const parts = [];
  box.querySelectorAll('.cb-body').forEach(b=>{
    let s = cbNodeText(b);
    /* 칸을 닫는 <br> 하나는 줄로 세지 않습니다 — 브라우저도 그것을 줄로
       그리지 않습니다(빈 칸의 <br> 은 '이 줄은 비어 있다'는 표시일 뿐입니다).
       칸과 칸 사이의 줄바꿈은 아래 join 이 이미 넣어 주므로, 빼지 않으면
       빈 줄 하나가 두 줄로 벌어집니다. */
    const last = Array.from(b.childNodes).reverse().find(n=> n.nodeType !== 3 || n.data);
    if(last && last.nodeName === 'BR') s = s.slice(0, -1);
    parts.push(s);
  });
  return parts.join('\n');
}

/* ---- 복사 칸 치환 (OOC) ----
   복사 칸마다 단어 쌍을 둘 수 있습니다(예: NPC ⇄ PC). ⇄ 를 누르면 그 칸 안에서 두 단어가
   서로 바뀌고, 다시 누르면 돌아옵니다. **저장된 글은 바뀌지 않습니다** — 보이는 글과
   복사되는 글만 바뀌고, 바꿔 둔 상태는 칸마다 이 기기에만 기억합니다(글 id + 몇 번째 칸).
   쌍은 칸 자신의 data-swap 속성(JSON [[a,b],…])에 저장되므로 칸을 옮기거나 지우면 함께
   따라갑니다. OOC 에서만 씁니다(주인 결정). */
var CB_SWAP_KEY = 'cbSwapOn';
var CB_SWAP_CATS = ['ooc', 'nai'];   // 치환을 쓰는 ARCHIVE 분류: OOC · PROMPT
var CB_SWAP_ICON = '<svg class="cb-sw-ico" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 5.5h11M10.5 2.5l3 3-3 3M13.5 10.5h-11M5.5 7.5l-3 3 3 3"/></svg>';
var CB_X_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
var CB_PLUS_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
function cbPairs(box){
  let a;
  try{ a = JSON.parse(box.getAttribute('data-swap') || '[]'); }catch(_){ a = []; }
  if(!Array.isArray(a)) return [];
  return a.filter(p=> Array.isArray(p) && p.length === 2 && typeof p[0] === 'string' && typeof p[1] === 'string')
    .map(p=> [p[0].trim(), p[1].trim()]).filter(p=> p[0] && p[1] && p[0] !== p[1]);
}
function cbSwapMap(pairs){
  const m = new Map();
  pairs.forEach(([a, b])=>{ if(!m.has(a)) m.set(a, b); if(!m.has(b)) m.set(b, a); });
  return m;
}
/* 긴 단어부터 — 'PC' 가 'NPC' 의 일부를 먼저 잡지 않게 */
function cbSwapRe(map){
  const ws = [...map.keys()].sort((x, y)=> y.length - x.length);
  if(!ws.length) return null;
  return new RegExp(ws.map(w=> w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
}
/* 한 번에 훑어 바꿉니다 — a→b 를 한 뒤 b→a 를 하면 전부 a 로 돌아옵니다 */
function swapText(str, pairs){
  const map = cbSwapMap(pairs), re = cbSwapRe(map);
  return re ? String(str).replace(re, m=> map.get(m)) : String(str);
}
function cbSwapStore(){ try{ return JSON.parse(localStorage.getItem(CB_SWAP_KEY) || '{}') || {}; }catch(_){ return {}; } }
function cbSwapIsOn(id, bi){ return !!cbSwapStore()[id + ':' + bi]; }
function cbSwapSet(id, bi, on){
  const st = cbSwapStore(), k = id + ':' + bi;
  if(on) st[k] = 1; else delete st[k];
  try{ localStorage.setItem(CB_SWAP_KEY, JSON.stringify(st)); }catch(_){}
}
function cbPairsText(pairs, on){
  return pairs.map(([a, b])=> on ? b + ' ⇄ ' + a : a + ' ⇄ ' + b).join(' · ');
}
/* 읽는 화면: 제목 아래에 'NPC ⇄ PC', 칸 아래 COPY 왼쪽에 ⇄ 단추. 칸 안의 일치하는
   단어에는 점선 밑줄을 긋습니다. 화면용으로만 만들고 저장된 글은 건드리지 않습니다. */
function decorateSwaps(root, item){
  if(!root || !item || !CB_SWAP_CATS.includes(item.category || 'ooc')) return;
  root.querySelectorAll('.copy-box').forEach((box, bi)=>{
    const pairs = cbPairs(box);
    if(!pairs.length) return;
    const map = cbSwapMap(pairs), re = cbSwapRe(map);
    /* 자리 번호 — 쌍마다 1·2, 3·4 … 본문의 단어에는 각주처럼 그 자리의 번호를 답니다.
       번호는 **자리**를 가리키므로 바꿔도 그대로이고, 위의 표시가 '1 PC ⇄ 2 NPC' 처럼
       지금 그 자리에 든 단어를 보여 줍니다. */
    const num = new Map();
    pairs.forEach(([a, b], i)=>{ if(!num.has(a)) num.set(a, 2 * i + 1); if(!num.has(b)) num.set(b, 2 * i + 2); });
    let on = cbSwapIsOn(item.id, bi);
    box.querySelectorAll('.cb-body').forEach(body=>{
      const tw = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      const nodes = []; let n;
      while((n = tw.nextNode())) nodes.push(n);
      nodes.forEach(t=>{
        const str = t.data;
        re.lastIndex = 0;
        if(!re.test(str)) return;
        re.lastIndex = 0;
        const frag = document.createDocumentFragment();
        let last = 0, m;
        while((m = re.exec(str))){
          if(m.index > last) frag.appendChild(document.createTextNode(str.slice(last, m.index)));
          const sp = document.createElement('span');
          sp.className = 'cb-sw';
          sp.dataset.a = m[0];
          sp.dataset.b = map.get(m[0]);
          sp.innerHTML = `<span class="cb-sw-t">${escapeHtml(m[0])}</span><sup class="cb-sw-n">${num.get(m[0])}</sup>`;
          frag.appendChild(sp);
          last = m.index + m[0].length;
        }
        if(last < str.length) frag.appendChild(document.createTextNode(str.slice(last)));
        t.parentNode.replaceChild(frag, t);
      });
    });
    const info = document.createElement('div');
    info.className = 'cb-swapinfo';
    const title = box.querySelector(':scope > .cb-title');
    if(title) title.after(info); else box.prepend(info);
    const acts = document.createElement('div');
    acts.className = 'cb-actions';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cb-swap';
    btn.innerHTML = '<span class="cb-swap-l">SWITCH</span>' + CB_SWAP_ICON;
    acts.appendChild(btn);
    const copy = box.querySelector(':scope > .cb-copy');
    if(copy) acts.appendChild(copy);
    box.appendChild(acts);
    const paint = ()=>{
      info.innerHTML = pairs.map(([a, b], i)=>{
        const x = on ? b : a, y = on ? a : b;
        return `<span class="cb-swi-n">${2 * i + 1}</span><span class="cb-swi-w">${escapeHtml(x)}</span>${CB_SWAP_ICON}`
          + `<span class="cb-swi-n">${2 * i + 2}</span><span class="cb-swi-w">${escapeHtml(y)}</span>`;
      }).join('<span class="cb-swi-sep">·</span>');
      btn.classList.toggle('on', on);
      btn.title = (on ? '원래대로 · ' : '바꾸기 · ') + cbPairsText(pairs, false);
      box.querySelectorAll('.cb-sw').forEach(sp=>{ sp.querySelector('.cb-sw-t').textContent = on ? sp.dataset.b : sp.dataset.a; });
      paintCbCount(box);
    };
    paint();
    btn.addEventListener('mousedown', (e)=> e.preventDefault());
    btn.addEventListener('click', (e)=>{
      e.preventDefault(); e.stopPropagation();
      on = !on;
      cbSwapSet(item.id, bi, on);
      paint();
    });
  });
}
/* 글쓰기 화면: 복사 칸 제목 아래에 단어 쌍 입력칸. contenteditable="false" 라 본문처럼
   지워지거나 쪼개지지 않고, editorHtml 이 저장 전에 통째로 버립니다(값은 적을 때마다
   칸의 data-swap 에 옮겨 둡니다 — HTML 상자의 data-html 과 같은 방식). */
function cbSwapEditRow(a, b){
  return `<div class="cbse-row"><input class="cbse-a" type="text" placeholder="단어 1" value="${escapeHtml(a)}">${CB_SWAP_ICON}`
    + `<input class="cbse-b" type="text" placeholder="단어 2" value="${escapeHtml(b)}">`
    + `<button type="button" class="cbse-del" title="이 쌍 지우기">${CB_X_ICON}</button></div>`;
}
function mountSwapEdits(editor){
  if(!editor) return;
  /* 붙여넣기 등으로 생긴 여분·떠돌이 입력줄은 버립니다 */
  editor.querySelectorAll('.cb-swapedit').forEach(w=>{
    const box = w.parentElement;
    if(!box || !box.classList.contains('copy-box') || box.querySelector(':scope > .cb-swapedit') !== w) w.remove();
  });
  editor.querySelectorAll('.copy-box').forEach(box=>{
    if(box.querySelector(':scope > .cb-swapedit')) return;
    const pairs = cbPairs(box);
    const w = document.createElement('div');
    w.className = 'cb-swapedit';
    w.setAttribute('contenteditable', 'false');
    w.innerHTML = `<span class="cbse-lab">치환</span><div class="cbse-rows">`
      + (pairs.length ? pairs : [['', '']]).map(pp=> cbSwapEditRow(pp[0], pp[1])).join('')
      + `</div><button type="button" class="cbse-add" title="쌍 추가">${CB_PLUS_ICON}</button>`;
    const title = box.querySelector(':scope > .cb-title');
    if(title) title.after(w); else box.prepend(w);
  });
}
function cbSwapEditSync(w){
  const box = w && w.closest('.copy-box');
  if(!box) return;
  const pairs = [...w.querySelectorAll('.cbse-row')]
    .map(r=> [r.querySelector('.cbse-a').value.trim(), r.querySelector('.cbse-b').value.trim()])
    .filter(pp=> pp[0] && pp[1] && pp[0] !== pp[1]);
  if(pairs.length) box.setAttribute('data-swap', JSON.stringify(pairs));
  else box.removeAttribute('data-swap');
}
/* 글쓰기 화면의 일치 표시 — CSS Custom Highlight 로 칠하므로 본문 DOM 은 건드리지
   않습니다(편집 중인 글에 span 을 넣으면 커서가 튀고 저장 글에 섞입니다).
   지원하지 않는 브라우저에서는 표시만 없습니다. */
function refreshSwapHighlights(editor){
  if(!(window.CSS && CSS.highlights && window.Highlight)) return;
  if(!editor || !editor.classList.contains('cb-swap-ed')){ CSS.highlights.delete('cb-swap'); return; }
  const ranges = [];
  editor.querySelectorAll('.copy-box').forEach(box=>{
    const pairs = cbPairs(box);
    if(!pairs.length) return;
    const re = cbSwapRe(cbSwapMap(pairs));
    box.querySelectorAll('.cb-body').forEach(body=>{
      const tw = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
      let t, m;
      while((t = tw.nextNode())){
        re.lastIndex = 0;
        while((m = re.exec(t.data))){
          const r = document.createRange();
          r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length);
          ranges.push(r);
        }
      }
    });
  });
  if(ranges.length) CSS.highlights.set('cb-swap', new Highlight(...ranges));
  else CSS.highlights.delete('cb-swap');
}
function syncSwapEditMode(){
  const ed = document.getElementById('arcContentEditor');
  const cat = document.getElementById('arcCategoryInput');
  if(!ed) return;
  const on = !!(cat && CB_SWAP_CATS.includes(cat.value)) && !!arcDetailEl()?.classList.contains('arcd-editing');
  ed.classList.toggle('cb-swap-ed', on);
  if(on) mountSwapEdits(ed);
  refreshSwapHighlights(ed);
}
(function initSwapEditor(){
  const ed = document.getElementById('arcContentEditor');
  if(!ed) return;
  const inW = (e)=> e.target instanceof Element && e.target.closest('.cb-swapedit');
  /* 입력칸의 키·입력은 본문 편집기의 처리(지우기·엔터·붙여넣기 정리…)로 가지 않게
     편집기에서 먼저(capture) 막습니다. 글자가 들어가는 기본 동작은 그대로입니다. */
  ['keydown', 'keypress', 'keyup', 'beforeinput', 'paste', 'cut', 'copy', 'drop', 'compositionstart', 'compositionend'].forEach(t=>{
    ed.addEventListener(t, (e)=>{
      if(!inW(e)) return;
      e.stopPropagation();
      if(t === 'keydown' && e.key === 'Enter') e.preventDefault();
    }, true);
  });
  ed.addEventListener('input', (e)=>{
    const w = inW(e);
    if(!w) return;
    e.stopPropagation();
    cbSwapEditSync(w);
    refreshSwapHighlights(ed);
  }, true);
  ed.addEventListener('mousedown', (e)=>{
    if(e.target instanceof Element && e.target.closest('.cbse-add, .cbse-del')) e.preventDefault();
  }, true);
  ed.addEventListener('click', (e)=>{
    const w = inW(e);
    if(!w) return;
    const add = e.target.closest('.cbse-add'), del = e.target.closest('.cbse-del');
    if(!add && !del) return;
    e.preventDefault(); e.stopPropagation();
    const rows = w.querySelector('.cbse-rows');
    if(add){
      rows.insertAdjacentHTML('beforeend', cbSwapEditRow('', ''));
      rows.lastElementChild.querySelector('input').focus({ preventScroll:true });
    }else{
      del.closest('.cbse-row').remove();
      if(!rows.querySelector('.cbse-row')) rows.insertAdjacentHTML('beforeend', cbSwapEditRow('', ''));
    }
    cbSwapEditSync(w);
    refreshSwapHighlights(ed);
  }, true);
  /* 본문 맨 앞의 Backspace / 제목 맨 끝의 Delete — 그 사이에 입력줄이 있어 브라우저가
     입력줄(편집 불가 덩어리)을 지워 버립니다. 대신 제목·본문 사이로 커서만 옮깁니다. */
  ed.addEventListener('keydown', (e)=>{
    if(e.key !== 'Backspace' && e.key !== 'Delete') return;
    const sel = window.getSelection();
    if(!sel.rangeCount || !sel.getRangeAt(0).collapsed) return;
    const range = sel.getRangeAt(0);
    const el = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
    const field = el && el.closest && el.closest(e.key === 'Backspace' ? '.cb-body' : '.cb-title');
    if(!field) return;
    const box = field.closest('.copy-box');
    if(!box || !box.querySelector(':scope > .cb-swapedit')) return;
    const probe = document.createRange();
    probe.selectNodeContents(field);
    if(e.key === 'Backspace'){
      if(field !== box.querySelector(':scope > .cb-body')) return;
      probe.setEnd(range.startContainer, range.startOffset);
    }else probe.setStart(range.startContainer, range.startOffset);
    if(probe.toString().length || probe.cloneContents().querySelector('img,hr,br')) return;
    e.preventDefault();
    const to = e.key === 'Backspace' ? box.querySelector(':scope > .cb-title') : box.querySelector(':scope > .cb-body');
    if(!to) return;
    const r2 = document.createRange();
    r2.selectNodeContents(to); r2.collapse(e.key !== 'Backspace');
    sel.removeAllRanges(); sel.addRange(r2);
  }, true);
  let tm = 0;
  ed.addEventListener('input', ()=>{
    clearTimeout(tm);
    tm = setTimeout(()=>{
      if(!ed.classList.contains('cb-swap-ed')) return;
      mountSwapEdits(ed);
      refreshSwapHighlights(ed);
    }, 150);
  });
  document.getElementById('arcCategoryInput')?.addEventListener('change', syncSwapEditMode);
})();

/* 본문은 열 때마다 새로 그려지므로 문서에 한 번만 걸어둡니다 */
function initContentBlocks(){
  /* ---- 복사 단추는 커서를 빼앗지 않습니다 ----
     메모 칸은 커서가 빠질 때(blur) 화면을 다시 그리고, 커서가 들어올 때
     (mousedown) 원문으로 되돌립니다. 그 사이에 단추 요소가 새로 만들어지므로,
     그냥 두면 mousedown 을 받은 단추가 click 이 오기 전에 사라져 **복사가 아무
     일도 하지 않습니다**(편집 모드에서 코드블록 복사 단추가 안 눌리던 것도
     같은 까닭입니다). mousedown 의 기본 동작을 막으면 커서가 그대로 있어
     다시 그릴 일이 없고, click 은 제대로 도착합니다.
     툴바 단추들이 고른 구간을 지키려고 쓰는 것과 같은 방법입니다. */
  document.addEventListener('mousedown', (e)=>{
    if(!(e.target instanceof Element)) return;
    if(e.target.closest('.cb-copy, .code-block-copy')) e.preventDefault();
  }, true);

  document.addEventListener('click', async (e)=>{
    if(!(e.target instanceof Element)) return;

    /* 복사 칸의 복사 단추 — 내용 칸의 글자만 가져갑니다(제목은 무엇인지
       알려주는 이름표라, 붙여넣을 곳에는 필요 없는 경우가 많습니다). */
    const cbBtn = e.target.closest('.cb-copy');
    if(cbBtn){
      e.preventDefault(); e.stopPropagation();
      const box = cbBtn.closest('.copy-box');
      const ok = await copyText(box ? copyBoxText(box) : '');
      /* 글자를 바꾸지 않고 class 만 바꿉니다 — 단추 글자는 저장된 글 안에
         '복사하기'로 들어 있고, 화면에 보이는 COPY / DONE 과 아이콘은 CSS 가
         그립니다(.cb-copy::before / ::after). innerText 를 건드리면 편집 중인
         글에 그 글자가 그대로 저장될 수 있습니다. */
      clearTimeout(cbBtn._doneTimer);
      cbBtn.classList.remove('done', 'fail');
      cbBtn.classList.add(ok ? 'done' : 'fail');
      cbBtn._doneTimer = setTimeout(()=> cbBtn.classList.remove('done', 'fail'), 1400);
      return;
    }

    const copyBtn = e.target.closest('.code-block-copy');
    if(copyBtn){
      e.preventDefault(); e.stopPropagation();
      const box = copyBtn.closest('.code-block');
      const body = box && box.querySelector('.code-block-body');
      const label = copyBtn.innerText;
      const ok = await copyText(body ? body.textContent : '');
      copyBtn.innerText = ok ? '✓' : '✕';
      setTimeout(()=>{ copyBtn.innerText = label; }, 1200);
      return;
    }

    /* 접기 — 편집 중에도 접었다 펼 수 있어야 하므로,
       글을 쓰는 중에는 화살표만 반응합니다(제목 줄을 누르면 커서가 가야 하니까).
       읽을 때는 제목 줄 아무 데나 눌러도 열립니다. */
    const arrow = e.target.closest('.fold-arrow');
    const head  = e.target.closest('.fold-head');
    const block = (arrow || head) && (arrow || head).closest('.fold-block');
    if(block){
      const editing = !!block.closest('[contenteditable="true"]');
      if(editing && !arrow) return;
      setFoldOpen(block, !block.classList.contains('open'));
    }
  });

  /* 화살표를 누를 때 편집기 커서가 튀지 않게 합니다 */
  document.addEventListener('mousedown', (e)=>{
    if(e.target instanceof Element && e.target.closest('.fold-arrow')) e.preventDefault();
  });
}

function setFoldOpen(block, open){
  block.classList.toggle('open', open);
  const a = block.querySelector('.fold-arrow');
  if(a) a.textContent = open ? '▾' : '▸';
}

/* 접기 블록을 편집기에 넣습니다 (ARCHIVE·LOG·OC 자유 텍스트가 함께 씁니다).
   타이틀·내용은 실제 글자가 아니라 안내 문구(CSS :empty:before, OC 자유 텍스트와
   같은 방식)라서 지울 필요 없이 바로 이어 쓸 수 있습니다. 넣자마자 펼친 상태로
   만들고, 저장할 때 editorHtml() 이 .open 을 떼어내 게시글에서는 접힌 채로
   시작합니다.
   execCommand 대신 Range.insertNode() 로 직접 넣습니다 — 커서가 이미 다른 접기의
   내용 칸 안에 있으면 그 자리에 그대로 끼워져 접기 안에 접기가 중첩됩니다. */
function insertFoldBlock(editorId){
  const editor = document.getElementById(editorId);
  if(!editor) return;
  editor.focus();
  const sel = window.getSelection();
  let range = (sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer))
    ? sel.getRangeAt(0) : null;
  if(!range){
    range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  range.deleteContents();

  const block = document.createElement('div');
  block.className = 'fold-block open';
  block.innerHTML =
    '<div class="fold-head"><span class="fold-arrow" contenteditable="false">▾</span>'
    + '<span class="fold-title"></span></div>'
    + '<div class="fold-body"></div>';
  const frag = document.createDocumentFragment();
  frag.appendChild(block);
  frag.appendChild(document.createElement('br'));
  range.insertNode(frag);

  const titleRange = document.createRange();
  titleRange.selectNodeContents(block.querySelector('.fold-title'));
  titleRange.collapse(true);
  sel.removeAllRanges();
  sel.addRange(titleRange);
}

/* 접기 안에서 엔터 — 타이틀과 내용 칸 두 자리를 다 다룹니다.

   타이틀: 접힌 상태(제목만 보임)면 이 접기를 벗어나 상위(중첩된 접기라면 그
   부모의 내용 칸, 아니면 최상위 본문)에 새 줄을 만들어 나가고, 펼친 상태
   (내용까지 보임)면 벗어나지 않고 내용 칸 맨 앞에 줄바꿈을 넣어 그리로
   들어갑니다. 두 경우 모두 '접기 블록 바로 뒤/안'에 <br> 하나만 끼워 넣는
   것이라, 중첩 깊이에 상관없이 같은 코드로 됩니다.

   내용 칸(.fold-body): 브라우저 기본 동작에 맡기면 안 됩니다 — Chrome 은 엔터로
   블록을 나눌 때 원래 요소의 class 를 그대로 물려받은 새 형제 <div class="fold-body">
   를 만들어버려서, 한 접기 안에 .fold-body 가 여러 개 나란히 남습니다. 그러면
   `.fold-block:not(.open) .fold-body{display:none}` 가 그 중 일부만(또는 전부를
   각각) 숨기게 되어, 그 사이에 백틱 코드블록이라도 끼어들면 접어도 안 사라지고
   접기 밖으로 빠져나온 것처럼 보입니다. 그래서 여기서는 항상 같은 칸 안에서
   <br> 로만 줄을 바꾸도록 가로챕니다. */
/* <br> 뒤에 커서를 두되, 그 br 이 칸의 마지막 자식이 되면(뒤에 실제 내용이
   없으면) 커서 위치가 불안정해집니다 — Chrome 의 execCommand('insertText')/
   실제 타이핑이 "그 다음에 올 글자"를 이 br 뒤가 아니라 앞(원래 텍스트 쪽)에
   붙여버리는 경우가 있습니다(자리는 정확히 "br 뒤"인데도). 그래서 항상 br
   뒤에 무언가(원래 있던 다음 형제, 없으면 채움용 <br> 하나)를 두고 그 앞에
   커서를 놓습니다 — "그 다음 형제 앞"은 안정적으로 해석됩니다. */
/* 커서가 칸 맨 끝 — 마지막 <br> **뒤**에 서 있으면 그 <br> 앞으로 옮깁니다.
   그 마지막 <br> 은 줄을 나누는 것이 아니라 **빈 줄이 보이게 하는 자리지키**입니다
   (placeCursorAfterBr 이 두고 갑니다). 그 뒤에서 엔터를 치면 <br> 이 하나 더 들어가고
   자리지키도 새로 붙어 **한 번에 두 줄**이 생겼습니다(주인 지적: "엔터가 두 번
   들어가요"). 쟰 값: 복사 칸 19.3 → 38.5 → 77px, 두 번째 엔터가 두 줄짜리였습니다.
   자리지키 앞으로 옮겨 두면 그 자리에 <br> 하나만 들어가고, 자리지키는 이미 있으므로
   더 만들지 않습니다. */
function caretBeforeTailBr(sel, range, box){
  const last = box.lastChild;
  if(!last || last.nodeType !== 1 || last.tagName !== 'BR') return range;
  if(!range.collapsed) return range;
  const c = range.startContainer, o = range.startOffset;
  let after = false;
  if(c === box) after = o >= box.childNodes.length;
  else if(c.nodeType === 3 && !c.data.trim()){
    /* 빈 글자 마디 하나만 남아 있는 자리도 같은 끝입니다 */
    let n = c;
    while(n && n !== last && n.previousSibling) n = n.previousSibling;
    after = (n === last);
  }
  if(!after) return range;
  const r = document.createRange();
  r.setStartBefore(last); r.collapse(true);
  sel.removeAllRanges(); sel.addRange(r);
  return r;
}
/* <br> 을 글자 마디 **끝**에 넣으면 insertNode 가 그 마디를 쪼개며 빈 글자 마디를
   하나 남깁니다. 예전에는 그 빈 마디만 보고 "뒤에 아무것도 없다"고 여겨 자리지키
   <br> 을 새로 붙였는데, 그 뒤에는 이미 자리지키가 있었습니다 — 둘째 줄부터
   글 끝에서 친 엔터가 **두 줄**이 된 까닭입니다(주인 지적, 2026-12-14. 쟰 값:
   'abc<br>d<br>' 의 d 끝에서 엔터 한 번 → 'abc<br>d<br><br><br>').
   빈 글자 마디는 모두 걷어 내고, 그 뒤에 진짜 마디가 없을 때만 새로 붙입니다. */
function placeCursorAfterBr(sel, br){
  let next = br.nextSibling;
  while(next && next.nodeType===3 && !next.data){ const n = next.nextSibling; next.remove(); next = n; }
  if(!next){
    next = document.createElement('br');
    br.parentNode.insertBefore(next, br.nextSibling);
  }
  const r = document.createRange();
  r.setStartBefore(next);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
}
/* ---- 복사 칸을 지우는 키 ----
   상자 바로 뒤에서 백스페이스를 치면 **상자 하나를 통째로** 지웁니다.
   그냥 두면 브라우저가 상자 안으로 들어가 마지막 자식(복사 단추)만 지우고
   커서를 안에 놓아 버립니다 — 단추만 사라지고 상자는 남아, 밖에서는 지울
   방법이 없어집니다(실제로 그렇게 됐습니다).
   앞뒤 양쪽에서 같은 일이 일어나므로 Delete 도 함께 받습니다.

   상자 **안쪽** 끝에서 누르는 것도 막습니다. 제목 맨 앞에서 백스페이스를
   치면 브라우저가 상자를 앞 문단에 합치려 들고, 내용 맨 끝에서 Delete 를
   치면 복사 단추를 지웁니다. 둘 다 상자를 깨뜨리는 길이라 아무 일도 하지
   않게 두고, 지우는 것은 바깥에서 하게 합니다. */
function cbSkipEmptyText(node, back){
  while(node && node.nodeType === 3 && !node.data) node = back ? node.previousSibling : node.nextSibling;
  return node;
}
/* 커서 바로 앞(back=true) 또는 바로 뒤에 있는 마디를 찾습니다.
   글자 한가운데면 null — 그때는 브라우저가 알아서 글자를 지웁니다. */
function cbAdjacentNode(range, root, back){
  const c = range.startContainer, o = range.startOffset;
  if(c.nodeType === 3){
    if(back ? o > 0 : o < c.data.length) return null;
  }else{
    const kids = c.childNodes;
    if(back){ if(o > 0) return cbSkipEmptyText(kids[o-1], true); }
    else    { if(o < kids.length) return cbSkipEmptyText(kids[o], false); }
  }
  /* 그릇의 끝이면 조상을 타고 올라가며 이웃을 찾습니다 */
  let n = c;
  while(n && n !== root){
    const sib = back ? n.previousSibling : n.nextSibling;
    if(sib) return cbSkipEmptyText(sib, back);
    n = n.parentNode;
  }
  return null;
}
function cbIsBox(node){
  return !!(node && node.nodeType === 1 && node.classList && node.classList.contains('copy-box'));
}
/* 커서 옆의 복사 칸을 찾되, **빈 줄은 건너뜁니다.**
   상자 앞에 줄을 하나 열어 둔 뒤(제목 맨 앞 엔터) 그 줄에서 지우려고 하면
   커서와 상자 사이에 <br> 이 끼어 있어서, 그냥 이웃만 보면 상자를 못 찾고
   빈 줄만 지워집니다 — 지우려던 것은 줄이 아니라 상자인데도요.
   건너뛴 끝에 상자가 없으면 null 을 돌려주므로, 평범한 <br> 지우기는
   예전 그대로 브라우저가 맡습니다. 상자를 지운 뒤 빈 줄은 남겨 둡니다 —
   커서가 지금 서 있는 줄이라 같이 없애면 커서가 튑니다. */
/* 위 설명은 예전 판단이고, 주인이 뒤집었습니다(2026-12-14): 상자와 커서 사이에
   빈 줄이 있으면 지우기는 **그 빈 줄**을 지워야 합니다. 빈 줄을 건너뛰어 상자를
   통째로 날리니 "줄 사이에 줄바꿈이 있는데 상자가 혼자 지워진다"는 지적이
   나왔습니다. 이제는 공백뿐인 글자 마디만 건너뛰고, <br> 을 만나면 손을 뗍니다
   — 빈 줄은 브라우저가 평범하게 지우고, 그다음 한 번 더 누르면 상자에 닿습니다. */
function cbBoxNear(range, root, back){
  let n = cbAdjacentNode(range, root, back);
  while(n && n.nodeType === 3 && !n.data.trim()) n = back ? n.previousSibling : n.nextSibling;
  return cbIsBox(n) ? n : null;
}
/* 칸 안에서 그 끝에 닿아 있는지 — 제목 맨 앞 / 내용 맨 끝 */
function cbAtEdgeInside(range, back){
  const el = range.startContainer.nodeType === 3 ? range.startContainer.parentElement : range.startContainer;
  const field = el && el.closest && el.closest(back ? '.cb-title' : '.cb-body');
  if(!field) return false;
  const probe = document.createRange();
  probe.selectNodeContents(field);
  if(back) probe.setEnd(range.startContainer, range.startOffset);
  else     probe.setStart(range.startContainer, range.startOffset);
  return probe.toString().length === 0 && !probe.cloneContents().querySelector('img,hr,br');
}
function initCopyBoxKeys(editorId){
  const editor = document.getElementById(editorId);
  if(!editor || editor._cbKeys) return;
  editor._cbKeys = true;
  /* ---- 지운 상자 되돌리기(Ctrl+Z) ----
     상자는 브라우저의 지우기 명령으로 지우면 껍데기(빈 제목 칸)가 남아 깨지므로
     직접 떼어 냅니다. 그 대신 브라우저의 되돌리기 기록에는 남지 않아, Ctrl+Z 로
     돌아오지 않았습니다(주인 지적). 떼어 낸 **바로 그 마디**와 자리를 기억해
     두었다가, 그 뒤 아무것도 고치지 않은 채 Ctrl+Z 를 누르면 제자리에 다시
     꽂습니다. 같은 마디를 같은 자리에 돌려놓으므로 DOM 이 지우기 전과 똑같아져서,
     그다음 Ctrl+Z 는 브라우저의 기록대로 이어집니다. 다른 편집(input)이 끼면
     기억은 버립니다 — 그 편집을 되돌리는 것이 먼저이기 때문입니다. */
  editor.addEventListener('input', ()=>{ editor._cbUndo = null; });
  editor.addEventListener('keydown', (e)=>{
    if(!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || (e.key !== 'z' && e.key !== 'Z')) return;
    const u = editor._cbUndo;
    if(!u) return;
    editor._cbUndo = null;
    if(!u.parent.isConnected || !editor.contains(u.parent)) return;
    e.preventDefault();
    u.parent.insertBefore(u.node, (u.next && u.next.parentNode === u.parent) ? u.next : null);
    const r = document.createRange();
    r.setStartAfter(u.node); r.collapse(true);
    const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
  });
  editor.addEventListener('keydown', (e)=>{
    if(e.key !== 'Backspace' && e.key !== 'Delete') return;
    const sel = window.getSelection();
    if(!sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if(!editor.contains(range.startContainer)) return;
    const back = e.key === 'Backspace';

    /* 상자 하나만 통째로 골라 둔 상태 — 그 상자를 지웁니다 */
    let node = null;
    if(!range.collapsed){
      const c = range.startContainer;
      if(c === range.endContainer && c.nodeType === 1 && range.endOffset - range.startOffset === 1
         && cbIsBox(c.childNodes[range.startOffset])) node = c.childNodes[range.startOffset];
      if(!node) return;                       // 그 밖에 골라 놓고 지우는 것은 그대로 둡니다
    }else{
      if(cbAtEdgeInside(range, back)){ e.preventDefault(); return; }
      const near = cbBoxNear(range, editor, back);
      if(!near) return;
      e.preventDefault();
      /* 상자 바로 다음 줄 맨 앞(Delete 는 바로 앞 줄 끝)에서 누를 때만 상자를
         지웁니다 — 사진·코드블록을 지우는 것과 같습니다. 빈 줄이 하나라도 끼어
         있으면 cbBoxNear 가 상자를 찾지 않아 그 빈 줄만 지워집니다. */
      node = near;
    }
    e.preventDefault();
    /* 지운 자리에 커서를 둡니다 */
    const parent = node.parentNode;
    const idx = Array.prototype.indexOf.call(parent.childNodes, node);
    editor._cbUndo = {node, parent, next:node.nextSibling};
    node.remove();
    const r2 = document.createRange();
    r2.setStart(parent, Math.min(idx, parent.childNodes.length));
    r2.collapse(true);
    sel.removeAllRanges(); sel.addRange(r2);
  });
}

/* ---- 접기 블록을 지우는 키 ----
   접기의 ▸ 는 contenteditable="false" 라 브라우저의 평범한 지우기로는
   블록이 없어지지 않습니다. 제목·내용 칸을 잘못 지워 .fold-body 가 사라진
   블록(실제로 저장된 글에 있습니다 — OC 자유 텍스트)은 그 상태로 굳어서
   **어떻게 해도 지워지지 않았습니다.** 그래서 지우기를 직접 받습니다:
   · 제목 맨 앞에서 백스페이스 → 블록이 통째로 사라집니다. 안에 글이 있으면
     글은 평범한 줄로 남기고(제목 줄 + 내용) 접기 틀만 걷어냅니다 — 글까지
     한 번에 날리면 되돌릴 길이 없습니다.
   · 내용 맨 앞에서 백스페이스 → 블록이 비어 있으면 통째로 지우고, 아니면
     커서를 제목 끝으로 올립니다(칸끼리 합쳐져 틀이 깨지는 것을 막습니다).
   · 블록 바로 뒤에서 백스페이스 / 바로 앞에서 Delete → 빈 블록은 지우고,
     글이 든 블록은 **먼저 통째로 골라** 줍니다. 한 번 더 누르면 지워집니다.
   · 제목 끝·내용 끝에서 Delete 는 칸이 합쳐지지 않게 막습니다. */
function foldIsEmpty(block){
  const parts = [...block.children].filter(c=> !c.classList.contains('fold-head'));
  const title = block.querySelector(':scope > .fold-head > .fold-title');
  const text = (title ? title.textContent : '') + parts.map(p=> p.textContent).join('');
  if(text.replace(/​/g, '').trim()) return false;
  return !parts.some(p=> p.querySelector('img,hr,iframe,.copy-box,.html-embed,.code-block,.code-embed,.img-pair'));
}
function foldAtEdge(range, field, back){
  const probe = document.createRange();
  probe.selectNodeContents(field);
  if(back) probe.setEnd(range.startContainer, range.startOffset);
  else     probe.setStart(range.startContainer, range.startOffset);
  const frag = probe.cloneContents();
  /* 칸 끝에 붙은 <br> 하나는 빈 칸의 자리 채움이라 글로 치지 않습니다 */
  return !probe.toString().replace(/​/g, '').length && !frag.querySelector('img,hr,iframe,.copy-box,.html-embed')
    && (back || frag.querySelectorAll('br').length <= 1);
}
function foldNear(range, root, back){
  let n = cbAdjacentNode(range, root, back);
  for(let hop = 0; n && hop <= 2; hop++){
    if(n.nodeType === 1 && n.classList && n.classList.contains('fold-block')) return n;
    const skippable = (n.nodeType === 1 && n.tagName === 'BR') || (n.nodeType === 3 && !n.data.trim());
    if(!skippable) return null;
    n = back ? n.previousSibling : n.nextSibling;
  }
  return null;
}
function foldRemove(block, sel, keepText){
  const parent = block.parentNode;
  let idx = Array.prototype.indexOf.call(parent.childNodes, block);
  let first = null;
  if(keepText && !foldIsEmpty(block)){
    const frag = document.createDocumentFragment();
    const title = block.querySelector(':scope > .fold-head > .fold-title');
    if(title && title.textContent.trim()){
      const d = document.createElement('div');
      while(title.firstChild) d.appendChild(title.firstChild);
      frag.appendChild(d);
    }
    [...block.children].forEach(c=>{
      if(c.classList.contains('fold-head')) return;
      if(c.classList.contains('fold-body')){
        if(!c.textContent.trim() && !c.querySelector('img,hr,iframe,.copy-box,.html-embed,.code-block,.code-embed,.img-pair')) return;
        const d = document.createElement('div');
        while(c.firstChild) d.appendChild(c.firstChild);
        frag.appendChild(d);
      }else frag.appendChild(c);
    });
    first = frag.firstChild;
    parent.replaceChild(frag, block);
  }else block.remove();
  const r = document.createRange();
  if(first && first.isConnected){ r.selectNodeContents(first); r.collapse(true); }
  else{ r.setStart(parent, Math.min(idx, parent.childNodes.length)); r.collapse(true); }
  sel.removeAllRanges(); sel.addRange(r);
}
function initFoldKeys(editorId){
  const editor = document.getElementById(editorId);
  if(!editor || editor._foldKeys) return;
  editor._foldKeys = true;
  editor.addEventListener('keydown', (e)=>{
    if(e.key !== 'Backspace' && e.key !== 'Delete') return;
    if(e.defaultPrevented) return;
    const sel = window.getSelection();
    if(!sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if(!editor.contains(range.startContainer)) return;
    const back = e.key === 'Backspace';

    /* 블록 하나를 통째로 골라 둔 상태 — 그 블록을 지웁니다 */
    if(!range.collapsed){
      const c = range.startContainer;
      if(c === range.endContainer && c.nodeType === 1 && range.endOffset - range.startOffset === 1){
        const n = c.childNodes[range.startOffset];
        if(n && n.classList && n.classList.contains('fold-block')){ e.preventDefault(); foldRemove(n, sel, false); }
      }
      return;
    }

    const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    if(!startEl) return;
    /* 더 안쪽의 복사 칸·인용구·HTML 칸이 임자입니다 */
    const inner = startEl.closest('.copy-box, blockquote, .html-embed');
    const title = startEl.closest('.fold-title');
    const body  = startEl.closest('.fold-body');
    const owner = title || body;
    if(inner && (!owner || owner.contains(inner))) return;

    if(title && editor.contains(title)){
      const block = title.closest('.fold-block');
      if(back && foldAtEdge(range, title, true)){ e.preventDefault(); foldRemove(block, sel, true); return; }
      if(!back && foldAtEdge(range, title, false)){ e.preventDefault(); return; }
      return;
    }
    if(body && editor.contains(body)){
      const block = body.closest('.fold-block');
      const firstBody = body.previousElementSibling && body.previousElementSibling.classList.contains('fold-head');
      if(back && firstBody && foldAtEdge(range, body, true)){
        e.preventDefault();
        if(foldIsEmpty(block)){ foldRemove(block, sel, false); return; }
        const t = block.querySelector(':scope > .fold-head > .fold-title');
        if(t){ const r = document.createRange(); r.selectNodeContents(t); r.collapse(false); sel.removeAllRanges(); sel.addRange(r); }
        return;
      }
      if(!back && !body.nextElementSibling && foldAtEdge(range, body, false)){ e.preventDefault(); return; }
      if(!back) return;
    }

    const near = foldNear(range, editor, back);
    if(!near) return;
    e.preventDefault();
    if(foldIsEmpty(near)){ foldRemove(near, sel, false); return; }
    const r = document.createRange();
    r.selectNode(near);
    sel.removeAllRanges(); sel.addRange(r);
  });
}

function initFoldEnter(editorId){
  const editor = document.getElementById(editorId);
  if(!editor) return;
  initFoldKeys(editorId);   // 접기가 있는 편집기는 지우기 키도 함께 받습니다
  editor.addEventListener('keydown', (e)=>{
    if(e.key !== 'Enter' || e.shiftKey) return;
    const sel = window.getSelection();
    if(!sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType===1 ? range.startContainer : range.startContainer.parentElement;

    /* 인용구 안이면 인용구 쪽 처리에 맡깁니다 — 접기 안에 인용구가 들어 있으면
       두 처리가 같은 엔터를 함께 받아버립니다(preventDefault 는 다른 리스너를
       막지 못합니다). 안쪽인 인용구가 임자입니다. */
    const inQuote = startEl && startEl.closest('blockquote');
    if(inQuote && editor.contains(inQuote)) return;

    /* 복사 칸 — 제목에서 엔터를 치면 내용 칸으로 내려가고, 내용 칸에서는
       <br> 만 넣습니다. 그냥 두면 크롬이 칸을 쪼개면서 같은 class 를 물려받은
       형제를 만들어(.fold-body 가 겪은 그 문제) 상자가 둘로 갈라집니다. */
    const cbTitle = startEl && startEl.closest('.cb-title');
    if(cbTitle && editor.contains(cbTitle)){
      e.preventDefault();
      const box = cbTitle.closest('.copy-box');
      /* 제목 **맨 앞**에서 친 엔터는 상자 앞에 줄을 하나 엽니다.
         상자가 글의 맨 처음에 있으면 그 앞에 커서를 둘 자리가 아예 없어서,
         앞에 글을 적을 방법이 없었습니다(상자를 지웠다 다시 넣는 수밖에).
         커서는 새 <br> **앞**에 둡니다 — 거기서 글자를 치면 새 첫 줄이 되고
         상자는 아래로 내려갑니다. ('마지막 마디 뒤'가 아니라 '어떤 마디 앞'이
         브라우저가 확실하게 다루는 자리입니다 — placeCursorAfterBr 주석 참고.) */
      if(cbAtEdgeInside(range, true)){
        const br = document.createElement('br');
        box.parentNode.insertBefore(br, box);
        const r0 = document.createRange();
        r0.setStartBefore(br); r0.collapse(true);
        sel.removeAllRanges(); sel.addRange(r0);
        return;
      }
      const body = box.querySelector('.cb-body');
      const r2 = document.createRange();
      r2.selectNodeContents(body); r2.collapse(true);
      sel.removeAllRanges(); sel.addRange(r2);
      return;
    }
    const cbBody = startEl && startEl.closest('.cb-body');
    if(cbBody && editor.contains(cbBody)){
      e.preventDefault();
      const r = caretBeforeTailBr(sel, range, cbBody);
      r.deleteContents();
      const br = document.createElement('br');
      r.insertNode(br);
      placeCursorAfterBr(sel, br);
      return;
    }

    const title = startEl && startEl.closest('.fold-title');
    if(title && editor.contains(title)){
      e.preventDefault();
      const block = title.closest('.fold-block');
      const br = document.createElement('br');
      if(block.classList.contains('open')){
        const body = block.querySelector(':scope > .fold-body');
        body.insertBefore(br, body.firstChild);
      }else{
        block.parentNode.insertBefore(br, block.nextSibling);
      }
      placeCursorAfterBr(sel, br);
      return;
    }

    const body = startEl && startEl.closest('.fold-body');
    if(body && editor.contains(body)){
      e.preventDefault();
      const r = caretBeforeTailBr(sel, range, body);
      r.deleteContents();
      const br = document.createElement('br');
      r.insertNode(br);
      placeCursorAfterBr(sel, br);
    }
  });
}

/* ---- 복사 칸 ----
   프롬프트처럼 '적은 그대로 가져다 쓰는 글'을 담는 상자입니다.
   백틱 코드블록과 겹쳐 보이지만 하는 일이 다릅니다 — 코드블록은 글을 쓰고
   나서 ``` 로 감싸면 **그릴 때** 상자로 바뀌는 것이고, 이 칸은 단추로 넣는
   **진짜 마크업**이라 제목 줄을 따로 가질 수 있고 안에 무엇을 적든(백틱을
   포함해서) 손대지 않습니다.

   구조는 접기(.fold-block)와 같습니다 — 껍데기는 그대로 편집 가능하게 두고
   복사 단추만 contenteditable="false" 로 막습니다. 껍데기까지 막으면 제목과
   내용에 커서가 들어가지 못합니다.

   저장되는 것은 이 마크업 그대로입니다(코드블록처럼 그릴 때 만들어내는 것이
   아닙니다). 그래서 editorHtml 이 따로 손볼 것이 없습니다. */
function insertCopyBox(editorId){
  const editor = document.getElementById(editorId);
  if(!editor) return;
  editor.focus();
  const sel = window.getSelection();
  let range = (sel.rangeCount && editor.contains(sel.getRangeAt(0).commonAncestorContainer))
    ? sel.getRangeAt(0) : null;
  if(!range){
    range = document.createRange();
    range.selectNodeContents(editor);
    range.collapse(false);
  }
  range.deleteContents();

  const box = document.createElement('div');
  box.className = 'copy-box';
  box.innerHTML = '<div class="cb-title"></div><div class="cb-body"></div>'
    + '<button type="button" class="cb-copy" contenteditable="false">복사하기</button>';
  const frag = document.createDocumentFragment();
  frag.appendChild(box);
  frag.appendChild(document.createElement('br'));
  range.insertNode(frag);

  /* 넣자마자 제목에 커서를 둡니다 */
  const t = box.querySelector('.cb-title');
  const r2 = document.createRange();
  r2.selectNodeContents(t); r2.collapse(true);
  sel.removeAllRanges(); sel.addRange(r2);
}

/* 인용구 삽입 (ARCHIVE·OC 자유 텍스트가 함께 씁니다).
   execCommand('formatBlock','blockquote') 는 커서가 들어 있는 가장 가까운
   블록 요소를 통째로 blockquote 로 바꿔치기합니다 — 접기 안에서 쓰면 그
   '가장 가까운 블록'이 .fold-body 자신이라, 접기 구조를 감싸버리고 맙니다
   (`<blockquote><div class="fold-body">...`). insertFoldBlock 과 같은 방식으로
   Range 에 직접 넣어서, 접기 안이든 밖이든 커서가 있는 자리에만 끼워 넣습니다. */
function insertBlockquote(editorId){
  const editor = document.getElementById(editorId);
  if(!editor) return;
  editor.focus();
  const sel = window.getSelection();
  if(!sel.rangeCount || !editor.contains(sel.getRangeAt(0).commonAncestorContainer)) return;
  const range = sel.getRangeAt(0);
  const collapsed = range.collapsed;
  const bq = document.createElement('blockquote');
  if(collapsed) bq.appendChild(document.createElement('br'));
  else bq.appendChild(range.extractContents());
  range.insertNode(bq);

  const r = document.createRange();
  r.selectNodeContents(bq);
  r.collapse(collapsed);
  sel.removeAllRanges();
  sel.addRange(r);
}

/* 인용구를 풀어 평범한 글로 되돌립니다 (안에 있던 내용은 그대로 둡니다) */
function unwrapBlockquote(bq, sel){
  const parent = bq.parentNode;
  if(!parent) return;
  const frag = document.createDocumentFragment();
  while(bq.firstChild) frag.appendChild(bq.firstChild);
  if(!frag.childNodes.length) frag.appendChild(document.createElement('br'));
  const first = frag.firstChild;
  parent.insertBefore(frag, bq);
  bq.remove();
  const r = document.createRange();
  r.setStartBefore(first);
  r.collapse(true);
  sel.removeAllRanges();
  sel.addRange(r);
}

/* 인용구 안에서의 키 — 인용구 단추가 있는 편집기가 모두 함께 씁니다.
   · 엔터 : 브라우저 기본 동작은 인용구를 하나 더 만들어버립니다. 커서 뒤에
            남은 내용(있다면)은 새 문단으로 옮기고 그 문단으로 나가서, 인용구는
            하나만 남고 이어서 평범하게 씁니다. Shift+엔터는 그대로 둬서
            인용구 안에서 줄바꿈하는 기본 동작(<br> 삽입)이 계속 됩니다.
   · 백스페이스 : 인용구 맨 앞에서 누르면 인용구를 풉니다. 글의 맨 처음에 있는
            인용구는 앞에 합쳐 넣을 곳이 없어 브라우저가 아무 일도 하지 않았고,
            그래서 지울 방법이 아예 없었습니다. */
function initBlockquoteKeys(editorId){
  const editor = document.getElementById(editorId);
  if(!editor) return;
  editor.addEventListener('keydown', (e)=>{
    if(e.shiftKey) return;
    if(e.key !== 'Enter' && e.key !== 'Backspace') return;
    const sel = window.getSelection();
    if(!sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const startEl = range.startContainer.nodeType===1 ? range.startContainer : range.startContainer.parentElement;
    const bq = startEl && startEl.closest('blockquote');
    if(!bq || !editor.contains(bq)) return;

    if(e.key === 'Backspace'){
      if(!range.collapsed) return;          // 골라서 지우는 것은 기본 동작 그대로
      const head = document.createRange();
      head.selectNodeContents(bq);
      head.setEnd(range.startContainer, range.startOffset);
      const before = head.cloneContents();
      // 커서 앞에 뭔가 있으면 맨 앞이 아니므로 평범하게 한 글자 지웁니다
      if(before.textContent.length || before.querySelector('img,hr')) return;
      e.preventDefault();
      unwrapBlockquote(bq, sel);
      return;
    }

    e.preventDefault();
    const afterRange = range.cloneRange();
    afterRange.selectNodeContents(bq);
    afterRange.setStart(range.endContainer, range.endOffset);
    const rest = afterRange.extractContents();
    const p = document.createElement('div');
    if(rest.textContent.trim() || rest.querySelector('img,hr')) p.appendChild(rest);
    else p.innerHTML = '<br>';
    bq.parentNode.insertBefore(p, bq.nextSibling);
    if(!bq.textContent.trim() && !bq.querySelector('img,hr')) bq.remove();
    const r = document.createRange();
    r.selectNodeContents(p); r.collapse(true);
    sel.removeAllRanges(); sel.addRange(r);
  });
}

/* 저장할 본문을 꺼냅니다 — 펼쳐둔 접기 블록은 접힌 상태로 되돌립니다 */
function editorHtml(editorId){
  const copy = document.getElementById(editorId).cloneNode(true);
  copy.querySelectorAll('.fold-block.open').forEach(b=> setFoldOpen(b, false));
  /* HTML 상자는 화면용으로 만들어 둔 것(탭·미리보기 틀·코드 칸)을 전부 버리고
     data-html 만 남깁니다. 코드는 적을 때마다 그 속성에 옮겨 두었으므로
     여기서 잃을 것이 없습니다. */
  copy.querySelectorAll('.html-embed').forEach(b=>{
    b.classList.remove('he-showcode');
    b.innerHTML = '';
  });
  /* 복사 칸 치환 입력줄 — 값은 이미 칸의 data-swap 에 있습니다 */
  copy.querySelectorAll('.cb-swapedit').forEach(w=> w.remove());
  /* 목차도 표시 하나만 남깁니다 — 목록은 그릴 때마다 새로 만듭니다(buildTocs) */
  copy.querySelectorAll('.toc-box').forEach(b=>{
    b.className = 'toc-box';
    b.innerHTML = '';
  });
  /* 형광펜 '밑줄형'용으로 옮겨 적은 색(--hl)은 화면용이라 저장하지 않습니다 */
  copy.querySelectorAll('[style*="--hl"]').forEach(el=>{
    el.style.removeProperty('--hl');
    if(!el.getAttribute('style')) el.removeAttribute('style');
  });
  return copy.innerHTML;
}

/* 저장된 본문을 화면에 그릴 때 쓰는 렌더러 */
function renderLogContentInto(el, entry){
  /* 본문 안에 박힌 사진도 아직 안 왔을 수 있습니다 — 오면 본문만 다시 그립니다 */
  const paintBody = ()=>{
    el.innerHTML = imgUrl(logContentToHtml(entry.content));
    decorateContent(el);
    applyAutoFormat(el,
      entry.subColor   || LOG_SUB_COLOR_DEFAULT,
      entry.parenColor || LOG_PAREN_COLOR_DEFAULT);
    /* 목차를 한 번 더 셉니다 — LOG 는 별표 서식(*기울임*)을 decorateContent 뒤에
       풀어서, 먼저 센 목차에는 제목의 * 가 그대로 남아 있었습니다. */
    buildTocs(el);
  };
  paintBody();
  whenImgArrives(entry.content, el, paintBody);
}

/* --- Log (작성 시각 자동, 15개씩 페이지네이션, 행 크기/폰트는 완전 고정) --- */
let pdLogPage = 1;
/* 지금 보고 있는 LOG 폴더 (창을 열 때 그 글의 첫 폴더로 맞춥니다) */
let currentLogFolderId = null;
let draggedLogId = null;
/* 선택 모드 — ARCHIVE 의 표 화면과 같은 방식입니다 */
let logSelectMode = false;
let logSelectedIds = new Set();
let logSearchTerm = '';
let logSearchField = 'title';
let logSearchDate = '';     // YYYY-MM-DD, 비우면 전체 기간

/* 게시일 문자열에서 날짜 부분만 뽑는다 (예: "2026-07-30 14:02" → "2026-07-30") */
function dateKeyOf(entry){
  const d = String(entry.date||'');
  const m = d.match(/\d{4}[-.\/]\d{1,2}[-.\/]\d{1,2}/);
  if(!m) return '';
  const [y,mo,da] = m[0].split(/[-.\/]/);
  return `${y}-${String(mo).padStart(2,'0')}-${String(da).padStart(2,'0')}`;
}

/* 검색은 보기 모드(LOCKED)에서만 적용합니다.
   게시일과 제목/내용은 각각 독립적으로 걸립니다(둘 다 있으면 AND).
   게시일을 비워두면 전체 기간이 대상입니다. */
function filterLogItems(items){
  /* 편집 모드에서도 거릅니다 — 검색줄이 두 모드에 다 나옵니다(주인 요청). */
  const q = logSearchTerm.trim().toLowerCase();
  const day = logSearchDate;
  if(!q && !day) return items;
  return items.filter(entry=>{
    if(day && dateKeyOf(entry) !== day) return false;
    if(!q) return true;
    if(logSearchField==='title') return (entry.title||'').toLowerCase().includes(q);
    // 내용은 서식 태그를 걷어내고 글자만 비교
    return htmlToPlainText(entry.content||'').toLowerCase().includes(q);
  });
}

/* ---- LOG 카드 목록 ----
   한 페이지에 열 장, 세 칸으로 벌여 놓습니다. 카드마다 길이가 달라서
   벽돌 쌓듯(가장 짧은 칸 아래로) 넣습니다 — 그래야 최신 글이 늘 왼쪽 위에
   오면서 가로로 읽힙니다. CSS 의 column-count 는 세로로 읽히는 배치라
   쓰지 않았습니다(1열을 끝까지 채운 뒤 2열로 넘어갑니다).
   사진이 든 카드는 사진이 도착해야 높이를 알 수 있으므로, 도착할 때마다
   다시 잽니다(위 renderLogList 의 load 처리). */
const LOG_PER_PAGE = 10;

/* ---- 폰에서 LOG 표의 한 페이지 줄 수 ----
   ARCHIVE 의 fitArchiveRows 와 같은 방식이고, 이유도 같습니다.
   PC 의 LOG 는 벽돌식 카드라 한 쪽에 열 장으로 못박아도 되지만(카드는 길이가
   제각각이고 칸 안에서 스크롤됩니다), 폰에서는 ARCHIVE 의 OOC·ETC 와 같은
   줄 목록이 됩니다. 줄 목록은 기기 높이에 따라 들어가는 줄 수가 달라지므로
   고정 값으로는 어떤 기기에선 스크롤이 생기고 어떤 기기에선 아래가 남습니다.
   ARCHIVE 를 화면으로 옮길 때 그쪽만 고치고 여기는 빠져 있었습니다.

   그린 뒤에 실제 줄 높이와 표 칸의 남은 높이를 재서 다시 그립니다. 표 칸
   (.log-table-scroll)의 높이는 내용과 무관하게 부모가 정해 주므로(flex:1)
   줄이 넘치든 모자라든 같은 값이 나옵니다 — 그래서 한 번에 수렴합니다. */
let logRowsPerPage = 0;      // 재서 얻은 줄 수 (0 = 아직 못 쟴)
let logRowsFitting = false;  // 다시 그리는 중 (한 번만 돌게)
function fitLogRows(){
  const root = logHost && logHost.root;
  const scroll = root && root.querySelector('.log-table-scroll');
  if(!scroll) return;
  const row = scroll.querySelector('tbody tr');
  if(!row) return;
  /* 줄·머리 높이는 배율(uiScale)로 나눠 칸 높이(clientHeight)와 같은 단위로 맞춥니다 —
     창이 90% 로 그려지며 getBoundingClientRect 만 줄어, 들어가는 줄 수를 10% 많게 셌고
     표에 스크롤이 생겼습니다(주인 지적). */
  const zs = uiScale();
  const rowH = row.getBoundingClientRect().height / zs;
  const boxH = scroll.clientHeight;
  if(rowH <= 0 || boxH <= 0) return;      // 아직 안 보이는 화면 — 잴 수 없습니다
  const head = scroll.querySelector('thead');
  const headH = head ? head.getBoundingClientRect().height / zs : 0;
  /* 소수점 높이가 반올림되며 1px 이 모자라 스크롤이 생기는 것을 막으려고
     0.5px 만 봐줍니다. 넘치는 쪽보다 한 줄 덜 넣는 쪽이 안전합니다. */
  const fit = Math.max(1, Math.floor((boxH - headH + 0.5) / rowH));
  if(fit === logRowsPerPage || logRowsFitting) return;
  logRowsPerPage = fit;
  logRowsFitting = true;
  const p = logPost();
  if(p) renderLogList(p);
  logRowsFitting = false;
}
const LOG_CARD_COLS = 3;
const LOG_CARD_GAP = 10;
const LOG_PREVIEW_LINES = 8;

/* 미리보기에 넣을 글 — 서식을 걷어내고 빈 줄을 정리합니다.
   줄 수 제한은 CSS(-webkit-line-clamp)가 맡습니다. 글자 수로 자르면
   글꼴·칸 너비에 따라 줄 수가 들쭉날쭉해집니다. */
function logPreviewText(content){
  return htmlToPlainText(content||'').replace(/\n{2,}/g,'\n').trim();
}

/* 지금 화면에 있는 LOG 목록을 전부 다시 잽니다.
   탭·장을 옮겨 이제 막 보이게 된 목록을 위한 것입니다 — 그 전까지는 폭이
   0 이라 칸을 나눌 수 없었습니다. 위 감시자(ResizeObserver)만으로는 모자랍니다:
   다른 탭에 가 있는 동안에는 화면을 그리지 않아 감시자가 울리지 않습니다. */
function relayoutLogCards(){
  document.querySelectorAll('.log-list').forEach(w=>{
    if(w.querySelector('.log-cards')) layoutLogCards(w);
  });
}

function layoutLogCards(wrap){
  const grid = wrap.querySelector('.log-cards');
  if(!grid) return;
  /* LOG 는 탭을 눌러야 보이는 자리라, 그릴 때는 대개 아직 숨어 있습니다.
     숨은 동안에는 폭이 0 이라 칸을 나눌 수 없습니다. 예전에는 짧게 스무 번쯤
     다시 재보고 포기했는데, 탭을 그보다 늦게 누르면 영영 포기한 채로 남아
     카드가 한 칸 폭으로 늘어나 있었습니다. 폭이 잡히는 순간 알려주도록
     감시자를 답니다(창 크기가 바뀔 때도 저절로 다시 잽니다).
     감시 대상은 다시 그려도 살아남는 바깥 칸(.log-list)입니다 — 이 칸은
     높이가 부모에 묶여 있어, 아래에서 격자 높이를 넣어도 되짚어 울리지 않습니다. */
  if(!wrap._logRO && window.ResizeObserver){
    wrap._logRO = new ResizeObserver(()=>{ layoutLogCards(wrap); });
    wrap._logRO.observe(wrap);
  }
  const cards = [...grid.querySelectorAll('.log-card')];
  if(!cards.length){ grid.style.height=''; return; }
  const total = grid.clientWidth;
  if(!total) return;                 // 아직 안 보임 — 위 감시자가 다시 부릅니다
  /* REVIEW 목록도 이 배치를 빌려 씁니다. 폰에서는 2열이라 칸 수를 겉 칸에 적어 넘깁니다 */
  const cols = Number(wrap.dataset.cols) || LOG_CARD_COLS;
  /* 내림하지 않습니다 — 내림하면 마지막 열이 최대 2px 모자라 카드 오른쪽 끝이 헤더보다
     안쪽에서 끝났습니다(주인 지적: 오른쪽이 들여져 있음). 소수 px 폭이면 끝이 딱 맞습니다. */
  /* 1px 을 남깁니다 — 꽉 채우면 마지막 카드의 오른쪽 테두리가 스크롤 칸의 경계에 소수점으로
     걸려 반쯤 잘려 보였습니다(주인 지적). */
  const w = (total - 1 - LOG_CARD_GAP*(cols-1)) / cols;
  const colH = new Array(cols).fill(0);
  /* data-order="row" 이면 가장 낮은 칸이 아니라 **차례대로** 왼쪽부터 놓습니다
     (REVIEW — 주인 요청: 넷째 카드는 왼쪽 아래에 와야 순서가 읽힙니다). */
  const byRow = wrap.dataset.order === 'row';
  cards.forEach((card, idx)=>{
    card.style.width = w + 'px';
    /* 가장 낮은 칸을 찾습니다. 같으면 왼쪽이 먼저라 첫 줄이 1·2·3 순이 됩니다. */
    let c = 0;
    if(byRow) c = idx % cols;
    else for(let i=1;i<cols;i++) if(colH[i] < colH[c] - 0.5) c = i;
    card.style.left = (c * (w + LOG_CARD_GAP)) + 'px';
    card.style.top  = colH[c] + 'px';
    colH[c] += card.offsetHeight + LOG_CARD_GAP;
  });
  /* 마지막 줄 아래에도 줄 간격만큼 남깁니다. 예전에는 그 간격을 빼서 가장 아래
     카드의 끝이 스크롤 칸의 끝과 정확히 붙었는데, 카드 높이는 소수점이 나오는데
     offsetHeight 는 정수라 그 차이만큼 마지막 카드가 잘려 보였습니다.
     올림까지 해서 모자라는 쪽으로는 절대 계산되지 않게 합니다. */
  grid.style.height = Math.ceil(Math.max(...colH)) + 'px';
}

function renderLogList(p){
  const wrap=lq('.log-list');
  /* 폴더가 하나뿐이면 보기 모드에서는 탭 줄을 아예 내보내지 않습니다 —
     고를 것이 없는 탭 하나가 목록 높이만 가져가기 때문입니다.
     탭 줄이 뜨는 보기 모드에서는 그 높이만큼(한 줄) 페이지 크기를 줄입니다 —
     보기 모드는 아래에 검색 줄까지 있어 15줄이 딱 맞게 들어차 있었습니다. */
  const showFolderBar = isLoggedIn || (p.logFolders||[]).length>1;
  /* 선택 단추 표시는 맨 먼저 맞춥니다 — 아래에는 '게시글이 없어요'·'잠긴 폴더'로
     일찍 빠져나가는 길이 셋 있는데, 이 줄이 그 뒤에만 있어서 빈 폴더에서 선택을
     끄면 모드는 꺼졌는데 '선택 취소'·삭제 단추가 그대로 남았습니다. */
  updateLogSelectBtns();
  /* 폰은 줄 목록이라 화면 높이에 맞춰 잰 값을 씁니다(fitLogRows).
     아직 못 잰 동안에는 10줄로 한 번 그리고, 그 그림을 재서 곧바로 다시 그립니다. */
  const perPage = isMobileWidth() ? (logRowsPerPage || LOG_PER_PAGE) : LOG_PER_PAGE;
  renderLogFolderBar(p, showFolderBar);
  /* 지금 고른 폴더의 글만 보여줍니다 (갤러리·PROMPT 와 같은 규칙) */
  const folder = (p.logFolders||[]).find(f=>f.id===currentLogFolderId) || (p.logFolders||[])[0];
  if(folder) currentLogFolderId = folder.id;
  /* 잠긴 비밀 폴더는 목록을 아예 그리지 않습니다 */
  if(folder && folderLocked(folder)){
    wrap.innerHTML = '<div class="gallery-locked log-locked"><div class="gl-icon">🔒</div>'
      + '<div class="gl-text">비밀 폴더입니다.</div>'
      + '<button type="button" class="btn-ghost log-unlock-btn">비밀번호 입력</button></div>';
    const ub = wrap.querySelector('.log-unlock-btn');
    if(ub) ub.addEventListener('click', ()=> openFolderUnlock(folder, ()=> renderLogList(p)));
    return;
  }
  const inFolder = folder ? p.log.filter(x=> logFolderIdOf(p,x)===folder.id) : p.log.slice();
  const all = inFolder.slice().reverse();
  const found = filterLogItems(all);
  /* 안내글은 목록 칸 한가운데에 놓습니다 (갤러리의 '이미지가 없어요' 와 같은 자리) */
  if(all.length===0){ wrap.innerHTML='<div class="empty-note log-empty-note">등록된 게시글이 없어요.</div>'; return; }
  if(found.length===0){ wrap.innerHTML='<div class="empty-note log-empty-note">검색 결과가 없어요.</div>'; return; }
  /* 고정한 글이 맨 위로 올라옵니다 (ARCHIVE 와 같은 방식, 최대 3개) */
  const items = [...found.filter(x=>x.pinned).slice(0,3), ...found.filter(x=>!x.pinned)];
  /* 화면에 보이는 No 는 이 폴더 안의 등록 순서로 매깁니다 —
     그래야 고정하거나 검색해도 같은 글의 번호가 바뀌지 않습니다. */
  const displayNo = new Map(inFolder.map((it,i)=>[it, i+1]));
  const totalPages = Math.max(1, Math.ceil(items.length/perPage));
  if(pdLogPage>totalPages) pdLogPage=totalPages;
  if(pdLogPage<1) pdLogPage=1;
  const start=(pdLogPage-1)*perPage;
  const pageItems = items.slice(start, start+perPage);

  /* 선택 모드에서는 카드 위에 체크 표시가 하나 더 붙습니다 (갤러리와 같은 모양) */
  const sel = isLoggedIn && logSelectMode;
  /* 폰에서는 벽돌식 카드 대신 예전의 줄 목록(표)으로 보여줍니다 — 좁은 화면에서
     세 칸으로 벌여 놓으면 카드 하나가 손톱만 해지고, 사진 미리보기가 화면을
     거의 다 먹습니다. 표는 ARCHIVE 의 OOC·ETC 와 같은 마크업(.log-table)이라
     스타일도 그대로 따라옵니다. 아래 그리기·묶기 두 군데만 갈라집니다. */
  const asRows = isMobileWidth();
  let pag='';
  if(totalPages>1){
    pag = pagerHtml(totalPages, pdLogPage);
  }
  const pagHtml = `<div class="log-pagination-slot">${totalPages>1?`<div class="log-pagination">${pag}</div>`:''}</div>`;

  if(asRows){
    let rows='';
    pageItems.forEach((entry, i)=>{
      const checked = logSelectedIds.has(entry.id);
      rows += `<tr data-abs="${start+i}"${checked?' class="selected"':''}>`
        + (sel?`<td class="arc-td-check"><div class="gallery-check${checked?' checked':''}">${checked?'✓':''}</div></td>`:'')
        + `<td>${displayNo.get(entry)||''}</td>`
        + `<td class="log-td-title">${entry.pinned?'<span class="arc-pin-tag">📌</span> ':''}${escapeHtml(entry.title)}</td>`
        + `<td>${entry.date||''}</td></tr>`;
    });
    wrap.innerHTML = `<div class="log-table-scroll"><table class="log-table"><thead><tr>`
      + `${sel?'<th class="arc-th-check"></th>':''}<th>No</th><th>Title</th><th>Date</th>`
      + `</tr></thead><tbody>${rows}</tbody></table></div>` + pagHtml;
  }else{
    let cards='';
    pageItems.forEach((entry, i)=>{
      const checked = logSelectedIds.has(entry.id);
      const thumb = extractFirstImage(entry.content);
      /* 사진이 있으면 글 대신 첫 사진을 미리 보여줍니다. 아직 안 받은 사진은
         imgUrl 이 '' 을 돌려주므로 자리만 잡아두고 아래에서 대기표를 답니다. */
      const body = thumb
        ? `<div class="lc-thumb" data-src="1"><img alt="" /></div>`
        : `<div class="lc-text">${escapeHtml(logPreviewText(entry.content))}</div>`;
      cards += `<article class="log-card${checked?' selected':''}${thumb?' has-img':''}" data-abs="${start+i}">`
        + (sel?`<div class="gallery-check lc-check${checked?' checked':''}">${checked?'✓':''}</div>`:'')
        + `<div class="lc-no">${String(displayNo.get(entry)||'').padStart(2,'0')}</div>`
        + `<h4 class="lc-title">${entry.pinned?'<span class="arc-pin-tag">📌</span> ':''}${escapeHtml(entry.title)}</h4>`
        /* 부제목은 있을 때만 줄을 만듭니다 — 빈 줄로 두면 제목과 본문 사이가
           이유 없이 벌어집니다 (ARCHIVE 상단바의 부제목과 같은 규칙). */
        + (String(entry.subtitle||'').trim()
            ? `<div class="lc-sub">${escapeHtml(entry.subtitle.trim())}</div>` : '')
        + body
        + `<div class="lc-foot"><span class="lc-date">${entry.date||''}</span><span class="lc-more">MORE →</span></div>`
        + `</article>`;
    });
    wrap.innerHTML = `<div class="log-cards-scroll"><div class="log-cards" id="pdLogCards">${cards}</div></div>` + pagHtml;
  }
  updateLogSelectBtns();
  /* 줄 목록일 때만 — 그린 뒤에 재서 줄 수가 다르면 한 번 다시 그립니다 */
  if(asRows) fitLogRows();

  /* 카드든 줄이든 누르고 끄는 동작은 같습니다 */
  const bindItem = (el, entry)=>{
    el.addEventListener('click', ()=>{
      if(sel){
        if(logSelectedIds.has(entry.id)) logSelectedIds.delete(entry.id);
        else logSelectedIds.add(entry.id);
        renderLogList(p);
        return;
      }
      openLogView(entry);
    });
    /* 편집 모드에서는 끌어다 폴더 탭에 놓아 옮길 수 있습니다 */
    if(isLoggedIn){
      el.setAttribute('draggable','true');
      el.addEventListener('dragstart', (e)=>{
        draggedLogId = entry.id;
        el.classList.add('dragging');
        if(e.dataTransfer){ e.dataTransfer.effectAllowed='move'; e.dataTransfer.setData('text/plain', String(entry.id)); }
      });
      el.addEventListener('dragend', ()=>{ el.classList.remove('dragging'); draggedLogId=null; });
    }
  };

  if(asRows){
    wrap.querySelectorAll('tr[data-abs]').forEach(tr=> bindItem(tr, items[Number(tr.dataset.abs)]));
  }else{
    wrap.querySelectorAll('.log-card[data-abs]').forEach(card=>{
      const entry = items[Number(card.dataset.abs)];
      /* 사진은 늦게 올 수 있습니다. 도착하면 그 칸만 다시 칠하고 배치를 다시 잽니다 */
      const im = card.querySelector('.lc-thumb img');
      if(im){
        const src = extractFirstImage(entry.content);
        /* 아직 안 온 사진에 빈 src 를 넣으면 곧바로 error 가 나서, 도착하기도 전에
           자리를 접어 버립니다. 주소가 생겼을 때만 넣고 그때까지는 비워 둡니다
           (src 가 없는 img 는 높이 0 이라 카드가 제목·날짜만큼만 차지합니다). */
        const draw = ()=>{ const u = imgUrl(src); if(u) im.src = u; };
        draw();
        whenImgArrives(src, im, draw);
        im.addEventListener('load', ()=> layoutLogCards(wrap));
        im.addEventListener('error', ()=>{
          // 정말 못 읽는 사진일 때만 자리를 접습니다
          const box = im.closest('.lc-thumb');
          if(box) box.remove();
          layoutLogCards(wrap);
        });
      }
      bindItem(card, entry);
    });
    layoutLogCards(wrap);
  }
  wrap.querySelectorAll('.log-pg-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      if(btn.dataset.pg==='prev') pdLogPage=Math.max(1,pdLogPage-1);
      else if(btn.dataset.pg==='next') pdLogPage=Math.min(totalPages,pdLogPage+1);
      else pdLogPage=Number(btn.dataset.pg);
      renderLogList(p);
    });
  });
}

/* 선택 모드 단추 두 개의 표시를 지금 상태에 맞춥니다.
   요소는 id 가 아니라 지금 열려 있는 창(logHost.root) 안에서 찾습니다 —
   PAIR·OC 두 벌이 동시에 화면에 있기 때문입니다. */
function updateLogSelectBtns(){
  const selBtn = lq('.log-select-btn');
  const delBtn = lq('.log-select-delete');
  if(selBtn){
    selBtn.innerText = logSelectMode ? '선택 취소' : '선택';
    selBtn.classList.toggle('active', logSelectMode);
  }
  if(delBtn) delBtn.style.display = logSelectMode ? '' : 'none';
}

/* ---- LOG 폴더 탭 줄 ----
   OC·ARCHIVE 는 폴더를 상단바 드롭다운에서 고르지만, LOG 는 갤러리와 마찬가지로
   상세 창 안이라 얹을 상단바가 없습니다 — 그래서 갤러리와 같은 탭 줄을 씁니다.
   다만 목록 높이를 뺏지 않도록 새 줄을 만들지 않고, 이미 있던 '＋ 게시글 추가'
   줄의 왼쪽 빈 자리에 넣습니다. */
function renderLogFolderBar(p, show){
  const bar = lq('.log-folder-bar');
  if(!bar) return;
  bar.innerHTML='';
  if(show===false) return;
  const folders = p.logFolders || [];
  folders.forEach(f=>{
    const btn=document.createElement('button');
    btn.type='button'; btn.className='gallery-folder-tab'+(f.id===currentLogFolderId?' active':'');
    const nameSpan=document.createElement('span');
    nameSpan.innerText=f.name;
    btn.appendChild(nameSpan);
    /* 자물쇠는 이름 뒤의 작은 선 그림 — 바깥 목록의 폴더 탭과 같은 모양 */
    if(f.secret){ btn.insertAdjacentHTML('beforeend', FTAB_LOCK); btn.title = '비밀 폴더'; }
    btn.addEventListener('click', (e)=>{
      if(e.target.closest('.gallery-folder-rename')) return;
      if(f.id===currentLogFolderId) return;
      const open = ()=>{
        const from = folders.findIndex(x=>x.id===currentLogFolderId);
        const dir = folders.indexOf(f) > from ? 1 : -1;
        const ink0 = bar.querySelector('.ftab-ink');
        bar._slide = ink0 ? { left: ink0.offsetLeft, width: ink0.offsetWidth } : null;
        const ghost = slideGhostOf(lq('.log-list'));
        currentLogFolderId=f.id; pdLogPage=1;
        logSelectedIds.clear();   // 폴더를 옮기면 골라둔 것도 비웁니다
        renderLogList(p);
        slideBodyIn(lq('.log-list'), ghost, dir);
      };
      if(folderLocked(f)) openFolderUnlock(f, open);
      else open();
    });
    if(isLoggedIn){
      const renameBtn=document.createElement('button');
      renameBtn.type='button'; renameBtn.className='gallery-folder-rename'; renameBtn.innerText='✎'; renameBtn.title='폴더 설정';
      renameBtn.addEventListener('click', (e)=>{
        e.stopPropagation();
        openFolderModal(logFolderCtx(p), f);
      });
      btn.appendChild(renameBtn);

      /* 글 줄을 끌어다 놓으면 그 폴더로 옮깁니다.
         탭끼리 끄는 '순서 바꾸기'와 한 탭에 같이 걸려 있으므로,
         각자 자기 표시(draggedLogId / draggedFolderId)가 있을 때만 움직입니다. */
      btn.addEventListener('dragover', (e)=>{
        if(draggedLogId==null) return;
        e.preventDefault();
        btn.classList.add('drop-target');
      });
      btn.addEventListener('dragleave', ()=> btn.classList.remove('drop-target'));
      btn.addEventListener('drop', async (e)=>{
        if(draggedLogId==null) return;
        e.preventDefault();
        btn.classList.remove('drop-target');
        // 골라둔 글이 있으면 함께, 없으면 끌던 글 하나만 옮깁니다
        const ids = new Set(logSelectedIds); ids.add(draggedLogId);
        draggedLogId=null;
        (p.log||[]).forEach(x=>{ if(ids.has(x.id)) x.folderId = f.id; });
        logSelectedIds.clear();
        await logHost.save();
        renderLogList(p);
      });

      bindFolderTabReorder(btn, f, logFolderCtx(p), bar);
    }
    bar.appendChild(btn);
  });
  if(isLoggedIn){
    const addBtn=document.createElement('button');
    addBtn.type='button'; addBtn.className='gallery-folder-add'; addBtn.title='폴더 추가';
    addBtn.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
    addBtn.addEventListener('click', ()=> openFolderModal(logFolderCtx(p), null));
    bar.appendChild(addBtn);
  }
  const slide = bar._slide; bar._slide = null;
  attachFtabInk(bar, bar.querySelector('.gallery-folder-tab.active'), slide);
}

/* ---- LOG 조각 하나에 조작을 붙입니다 (PAIR 상세 / OC 상세가 각각 한 번씩) ---- */
/* ---- 넓게 보기 ----
   표시는 상세 화면 뿌리(.detail-view)에 답니다 — 감출 것(배너)이 거기 있고,
   LOG 목록이든 게시글 화면이든 같은 표시 하나로 둘 다 걸립니다.
   단추 글자는 상태를 그대로 읽습니다(넓게 ↔ 좁게). */
/* 크게보기 / 작게보기 — 네 모서리 꺾쇠입니다(바깥을 보면 넓히기, 안을 보면
   되돌리기). 글자가 아니라 그림인 까닭은 주인 취향이고, 갤러리 ✓/✕ 와 같이
   innerHTML 로 갈아 끼웁니다(innerText 로는 그림이 들어가지 않습니다). */
const LW_ICON_OPEN  = '<svg class="lw-ico" viewBox="0 0 16 16" aria-hidden="true">'
  + '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/></svg>';
const LW_ICON_CLOSE = '<svg class="lw-ico" viewBox="0 0 16 16" aria-hidden="true">'
  + '<path d="M6 2.5V6H2.5M10 2.5V6h3.5M10 13.5V10h3.5M6 13.5V10H2.5"/></svg>';
function syncLogWideBtns(){
  document.querySelectorAll('.log-wide-btn').forEach(b=>{
    const view = b.closest('.detail-view');
    const on = !!(view && view.classList.contains('log-wide'));
    b.innerHTML = on ? LW_ICON_CLOSE : LW_ICON_OPEN;
    b.title = on ? '본문을 원래대로' : '본문을 넓게';
    b.classList.toggle('active', on);
  });
}
/* 장을 넘기느라 '넓게 보기'를 되돌릴 때 쓰는 길입니다(단추로 되돌릴 때와 다릅니다).
   · 단추로 되돌릴 때는 '나타남 → 넓어짐' 두 박자가 보기 좋습니다.
   · 장을 넘길 때는 장이 함께 미끄러지므로, 배너가 두 박자로 뒤늦게 따라오면
     따로 노는 것처럼 보입니다(주인 지적). banner-quick 을 붙여 지연을 없애
     **한 동작으로** 열고, 장 넘김은 BANNER_LEAD_MS 만큼 늦춥니다 — 배너가 먼저
     그려지고 그 뒤에 아래가 들어옵니다.
   되돌릴 것이 있었으면 true 를 돌려주어, 부르는 쪽이 장을 늦출지 판단합니다. */
/* 180 에서 20 씩 내려 가며 주인이 고른 값입니다. 크면 배너가 다 열린 뒤에
   장이 출발해 '멈췄다 간다'는 티가 나고, 이보다 작으면 둘이 같이 출발해
   '헤더가 먼저'라는 느낌 자체가 없어집니다. */
const BANNER_LEAD_MS = 100;
function leaveLogWide(view, leaving){
  if(!leaving || !view || !view.classList.contains('log-wide')) return false;
  view.classList.add('banner-quick');
  view.classList.remove('log-wide');
  syncLogWideBtns();
  afterBannerAnim();
  setTimeout(()=>{ view.classList.remove('banner-quick'); }, 500);
  return true;
}
/* 배너가 줄었다 늘었다 하는 동안 칸 높이가 계속 달라집니다. 카드 자리와 폰의
   표 줄 수는 **다 움직인 뒤에** 다시 재야 맞습니다 — 그 전에 재면 아직 옛
   높이입니다. 380 은 CSS 의 .34s 보다 조금 넉넉하게 잡은 값입니다. */
function afterBannerAnim(){
  relayoutLogCards();
  /* 높이 .34s + 어느 한쪽의 지연 .2~.3s 이 차례로 도니, 다 끝난 뒤에 다시 잽니다 */
  setTimeout(()=>{ relayoutLogCards(); fitLogRows(); }, 620);
}

function initLogRoot(host){
  const root = host.root;
  if(!root) return;
  const use = ()=>{ logHost = host; };

  const wideBtn = root.querySelector('.log-wide-btn');
  if(wideBtn) wideBtn.addEventListener('click', ()=>{
    use();
    const view = root.closest('.detail-view');
    if(!view) return;
    view.classList.toggle('log-wide');
    syncLogWideBtns();
    afterBannerAnim();
  });

  /* 새 글도 읽는 화면과 같은 자리에서 씁니다 — 빈 화면이 수정 모드로 열리고,
     게시를 눌러야 실제로 만들어집니다(ARCHIVE 와 같은 규칙). */
  const addBtn = root.querySelector('.log-add-btn');
  if(addBtn) addBtn.addEventListener('click', ()=>{
    use();
    if(!isLoggedIn) return;
    currentLogViewId = null;
    document.getElementById('logViewTitle').innerText = '';
    document.getElementById('logViewDate').innerText = '';
    document.getElementById('logViewContent').innerHTML = '';
    openLogDetail();
    enterLogEdit(null);
  });

  /* 선택 모드 — ARCHIVE 표 화면과 같은 규칙입니다 */
  const selBtn = root.querySelector('.log-select-btn');
  if(selBtn) selBtn.addEventListener('click', ()=>{
    use();
    if(!isLoggedIn) return;
    logSelectMode = !logSelectMode;
    logSelectedIds.clear();
    const p = logPost(); if(p) renderLogList(p);
  });
  const selDel = root.querySelector('.log-select-delete');
  if(selDel) selDel.addEventListener('click', async ()=>{
    use();
    if(!isLoggedIn) return;
    if(logSelectedIds.size===0){ alert('삭제할 글을 먼저 선택해주세요.'); return; }
    if(!await siteConfirm(`선택한 ${logSelectedIds.size}개 글을 삭제할까요? 되돌릴 수 없습니다.`)) return;
    const p = logPost(); if(!p) return;
    p.log = p.log.filter(x=> !logSelectedIds.has(x.id));
    logSelectedIds.clear();
    await logHost.save();
    renderLogList(p);
  });

  const input  = root.querySelector('.log-search-input');
  const field  = root.querySelector('.log-search-field');
  const clear  = root.querySelector('.log-search-clear');
  const dateEl = root.querySelector('.log-search-date');
  if(!input || !field || !clear) return;
  const rerender = ()=>{ use(); pdLogPage=1; const p=logPost(); if(p) renderLogList(p); };
  input.addEventListener('input', ()=>{ logSearchTerm = input.value; rerender(); });
  field.addEventListener('change', ()=>{ logSearchField = field.value; rerender(); });
  if(dateEl) dateEl.addEventListener('change', ()=>{ logSearchDate = dateEl.value; rerender(); });
  clear.addEventListener('click', ()=>{
    input.value=''; logSearchTerm='';
    if(dateEl){ dateEl.value=''; logSearchDate=''; }
    rerender();
  });
}

let editingLogId = null;
let currentLogViewId = null;
/* 편집 툴바 */
(function initLogToolbar(){
  const editor = document.getElementById('logContent');
  const toolbar = document.querySelector('.rt-toolbar-log');
  // 캐시 등으로 HTML이 옛 버전이면 요소가 없을 수 있습니다.
  // 여기서 예외가 나면 이후 스크립트가 통째로 멈추므로 조용히 건너뜁니다.
  if(!editor || !toolbar) return;
  // 버튼을 눌러도 본문 선택이 풀리지 않도록
  toolbar.querySelectorAll('button').forEach(b=> b.addEventListener('mousedown', e=> e.preventDefault()));
  toolbar.querySelectorAll('button[data-cmd]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      editor.focus();
      /* 인용구는 execCommand 에 없는 명령이라 ARCHIVE 와 같은 함수로 넣습니다
         (접기 안에서도 그 줄만 인용구가 되게 — insertBlockquote 의 설명) */
      if(btn.dataset.cmd === 'blockquote') insertBlockquote('logContent');
      else document.execCommand(btn.dataset.cmd, false, null);
    });
  });
  const subBtn = document.getElementById('logSubColorBtn');
  if(subBtn) subBtn.addEventListener('click', ()=>{
    editor.focus();
    toggleForeColor(document.getElementById('logSubColor').value);
  });
  /* 형광펜 — 색 고르기 창에서 색을 고르면 그 색으로 칠합니다(ARCHIVE 와 같음) */
  const hlInput = document.getElementById('logHighlightColor');
  if(hlInput) hlInput.addEventListener('input', ()=>{
    editor.focus();
    applyHighlight(hlInput.value);
  });
  const divBtn = document.getElementById('logDividerBtn');
  if(divBtn) divBtn.addEventListener('click', ()=>{
    editor.focus();
    document.execCommand('insertHTML', false, '<hr><br>');
  });
  const textColor = document.getElementById('logTextColor');
  if(textColor) textColor.addEventListener('input', (e)=>{
    editor.focus();
    document.execCommand('foreColor', false, e.target.value);
  });
  /* 접기 — ARCHIVE 편집기와 같은 블록을 넣습니다 */
  const cbBtn2 = document.getElementById('logCopyBoxBtn');
  if(cbBtn2) cbBtn2.addEventListener('click', ()=> insertCopyBox('logContent'));
  bindLinkButton(document.getElementById('logLinkInsBtn'), 'logContent');
  document.getElementById('logTocBtn')?.addEventListener('click', ()=> insertToc('logContent'));
  const foldBtn = document.getElementById('logFoldBtn');
  if(foldBtn) foldBtn.addEventListener('click', ()=> insertFoldBlock('logContent'));
  const heBtn = document.getElementById('logHtmlBtn');
  if(heBtn) heBtn.addEventListener('click', ()=> insertHtmlEmbed('logContent'));
  /* 글자 크기는 숫자 칸(.rt-size)입니다 — initSizeBoxes */
  initFoldEnter('logContent');
  initCopyBoxKeys('logContent');
  initBlockquoteKeys('logContent');   // 인용구 단추가 생겨서 Enter·Backspace 처리도 함께
  /* 사진 삽입 — ARCHIVE 편집기와 같은 방식(본문 안에 data URL 로 넣습니다).
     여러 장을 한 번에 고를 수 있습니다. */
  const imgBtn = document.getElementById('logInsertImageBtn');
  if(imgBtn) imgBtn.addEventListener('click', ()=>{
    const input=document.createElement('input');
    input.type='file'; input.accept='image/*'; input.multiple = true;
    input.addEventListener('change', ()=> insertEditorImages('logContent', input.files, null));
    input.click();
  });
})();

/* ---- LOG 글 화면 ----
   ARCHIVE 글 화면과 같은 구조입니다(arcDetailEl / enterArcEdit … 와 나란히
   읽어 보세요). 다른 점은 이 조각이 패널 전체가 아니라 PAIR·OC 상세의
   **장 칸 안**에 얹힌다는 것뿐입니다. */
function logDetailEl(){ return document.getElementById('logDetail'); }
function logDetailOpen(){ return !!logDetailEl()?.classList.contains('open'); }
function logEditing(){ return !!logDetailEl()?.classList.contains('arcd-editing'); }

/* 지금 열려 있는 상세의 장 칸. LOG 목록이 PAIR 상세에도 OC 상세에도 있어서
   글 화면 조각 하나를 둘이 나눠 씁니다 — 열 때마다 그쪽으로 옮깁니다. */
function logPaneHost(){
  if(pairDetailOpen()) return document.querySelector('#view-pair-detail .pd-tab-content');
  if(ocDetailOpen())   return document.querySelector('#view-oc-detail .oc-pages');
  return null;
}
function openLogDetail(){
  const el = logDetailEl(); if(!el) return;
  clearScrollLive();   // 글 화면도 '다른 화면' 입니다 (activateView 를 거치지 않습니다)
  const host = logPaneHost();
  if(host && el.parentNode !== host) host.appendChild(el);
  const first = !logDetailOpen();
  el.classList.add('open');
  /* 상세 안에서 한 겹 더 들어간 자리이므로 히스토리에도 한 칸 더 쌓습니다 —
     기기 뒤로가기를 누르면 목록이 아니라 LOG 목록으로 돌아옵니다.
     읽기 ↔ 수정을 오갈 때는 쌓지 않습니다(같은 화면입니다). */
  if(first) pushDetailHistory('log-detail');
}
function closeLogDetail(){
  const el = logDetailEl(); if(!el) return;
  clearScrollLive();   // 글에서 목록으로 나올 때도 같습니다
  exitLogEdit();
  el.classList.remove('open');
  currentLogViewId = null;
  editingLogId = null;
  /* 글에서 나오면 주소도 한 겹 물러납니다 — 아직 PAIR·OC 상세 안이므로
     그 상세의 주소가 됩니다(목록까지 나가는 것은 activateView 쪽입니다). */
  rtSync();
}

let logEditBaseline = null;
function logEditSnapshot(){
  return JSON.stringify([
    document.getElementById('logTitle').value,
    document.getElementById('logSubtitle').value,
    editorHtml('logContent'),   /* 화면 그대로가 아니라 저장될 모양으로 — 위 arcEditSnapshot 참고 */
    document.getElementById('logSubColor').value,
    document.getElementById('logParenColor').value,
    document.getElementById('logHighlightColor').value
  ]);
}
function logEditDirty(){ return logEditBaseline !== null && logEditSnapshot() !== logEditBaseline; }
function exitLogEdit(){
  clearImgSelection();   // ARCHIVE 쪽과 같은 이유 — 고른 표시가 남지 않게
  logEditBaseline = null;
  logDetailEl()?.classList.remove('arcd-editing');
}
async function leaveLogEdit(){
  if(logEditDirty() && !(await siteConfirm('저장하지 않은 내용이 있어요. 그래도 나갈까요?', '나가기'))) return false;
  exitLogEdit();
  return true;
}

/* 편집기는 값을 읽어서 도로 저장하는 자리라, 사진이 다 온 뒤에 채웁니다.
   안 온 사진을 빈 자리로 그려놓고 저장하면 그 사진이 지워집니다. */
async function enterLogEdit(entry){
  editingLogId = entry ? entry.id : null;
  document.getElementById('logTitle').value = entry ? entry.title : '';
  /* 부제목은 없어도 되는 칸입니다. 예전에 쓴 글에는 이 값 자체가 없으므로
     항상 || '' 로 받습니다 (ARCHIVE 와 같습니다). */
  document.getElementById('logSubtitle').value = (entry && entry.subtitle) || '';
  const ed = document.getElementById('logContent');
  ed.innerHTML = '';
  document.getElementById('logSubColor').value       = (entry && entry.subColor)       || LOG_SUB_COLOR_DEFAULT;
  document.getElementById('logParenColor').value     = (entry && entry.parenColor)     || LOG_PAREN_COLOR_DEFAULT;
  document.getElementById('logHighlightColor').value = (entry && entry.highlightColor) || LOG_HIGHLIGHT_DEFAULT;
  document.getElementById('logTextColor').value  = '#1a1a1a';
  logDetailEl().classList.add('arcd-editing');
  logEditBaseline = null;
  const body = logDetailEl().querySelector('.arc-detail-body');
  if(body) body.scrollTop = 0;
  if(entry && !(await window.SiteStore.ensure(entry.content))){
    /* 사진을 못 받았습니다. 이대로 채우면 그 자리가 빈 <img> 가 되고,
       저장하는 순간 사진이 영영 사라집니다. 고치기를 그만두는 편이 낫습니다. */
    exitLogEdit();
    alert('사진을 다 불러오지 못했어요. 이대로 수정하면 사진이 사라질 수 있어서 수정을 그만둡니다.\n인터넷 연결을 확인하고 다시 열어주세요.');
    return;
  }
  if(editingLogId !== (entry ? entry.id : null)) return;   // 그 사이 다른 글을 열었으면 그만
  ed.innerHTML = entry ? imgUrl(logContentToHtml(entry.content)) : '';
  applyHtmlEmbeds(ed, true);
  paintTocEditing(ed);
  markHighlights(ed);
  logEditBaseline = logEditSnapshot();
}

document.getElementById('logBackBtn')?.addEventListener('click', ()=> requestLeaveDetail());
/* 취소 — 고치던 글이 있으면 그 글을 읽는 자리로, 새 글이었으면 목록으로 */
document.getElementById('logCancelBtn')?.addEventListener('click', async ()=>{
  const id = editingLogId;
  if(!(await leaveLogEdit())) return;
  editingLogId = null;
  const p = logPost();
  const entry = (id && p) ? p.log.find(x=>x.id===id) : null;
  if(entry) openLogView(entry); else requestLeaveDetail();
});

bindOnce(document.getElementById('saveLogBtn'), async ()=>{
  const title=document.getElementById('logTitle').value.trim();
  if(!title){ alert('제목을 입력해주세요.'); return; }
  const p=logPost();
  const subtitle       = document.getElementById('logSubtitle').value.trim();
  const content        = editorHtml('logContent');
  const subColor       = document.getElementById('logSubColor').value;
  const parenColor     = document.getElementById('logParenColor').value;
  const highlightColor = document.getElementById('logHighlightColor').value;
  let savedId = editingLogId;
  if(editingLogId){
    const entry = p.log.find(x=>x.id===editingLogId);
    if(entry){ entry.title=title; entry.subtitle=subtitle; entry.content=content; entry.subColor=subColor; entry.parenColor=parenColor; entry.highlightColor=highlightColor; }
  }else{
    /* 새 글은 지금 보고 있는 폴더에 들어갑니다 (갤러리·PROMPT 와 같은 규칙) */
    const folderId = currentLogFolderId || (p.logFolders[0] && p.logFolders[0].id) || LOG_DEFAULT_FOLDER;
    savedId = Date.now();
    p.log.push({ id:savedId, title, subtitle, date:nowStamp(), content, subColor, parenColor, highlightColor, folderId });
    pdLogPage = 1;      // 새 글은 목록 첫 쪽에 있습니다. 고친 글은 보던 쪽 그대로.
  }
  await logHost.save();
  exitLogEdit();
  editingLogId = null;
  renderLogList(p);
  /* 고친 결과를 바로 읽는 자리로 (ARCHIVE 와 같습니다) */
  const saved = p.log.find(x=>x.id===savedId);
  if(saved) openLogView(saved); else requestLeaveDetail();
});
function openLogView(entry){
  /* ARCHIVE 와 같은 이유 — 읽는 자리는 언제나 읽는 모습으로 엽니다 */
  exitLogEdit();
  editingLogId = null;
  currentLogViewId = entry.id;
  document.getElementById('logViewTitle').innerText=entry.title;
  /* 부제목이 비면 줄과 가운뎃점을 함께 숨깁니다 — ARCHIVE 와 같은 규칙이고,
     남겨 두면 날짜 앞에 점 하나가 덩그러니 남습니다. */
  const lSub = document.getElementById('logViewSub');
  const lSubTx = String(entry.subtitle||'').trim();
  lSub.innerText = lSubTx;
  lSub.style.display = lSubTx ? '' : 'none';
  const lDot = document.getElementById('logViewMetaDot');
  if(lDot) lDot.style.display = lSubTx ? '' : 'none';
  document.getElementById('logViewDate').innerText=entry.date||'';
  renderLogContentInto(document.getElementById('logViewContent'), entry);
  updateLogPinBtn(entry);
  openLogDetail();
}
function updateLogPinBtn(entry){
  const btn=document.getElementById('logPinBtn');
  if(btn) btn.innerText = entry.pinned ? '해제' : '고정';
}
const logKebabBtn = document.getElementById('logKebabBtn');
const logKebabMenu = document.getElementById('logKebabMenu');
logKebabBtn.addEventListener('click', (e)=>{ e.stopPropagation(); logKebabMenu.classList.toggle('open'); });
document.addEventListener('click', (e)=>{
  if(!e.target.closest('#logKebabMenu') && !e.target.closest('#logKebabBtn')) logKebabMenu.classList.remove('open');
});
/* 고정 — ARCHIVE 와 같은 규칙입니다 (한 게시글 묶음당 최대 3개) */
const logPinBtnEl = document.getElementById('logPinBtn');
if(logPinBtnEl) logPinBtnEl.addEventListener('click', async ()=>{
  logKebabMenu.classList.remove('open');
  if(!isLoggedIn || currentLogViewId==null) return;
  const p=logPost(); if(!p) return;
  const entry = p.log.find(x=>x.id===currentLogViewId);
  if(!entry) return;
  if(!entry.pinned){
    if(p.log.filter(x=>x.pinned).length>=3){ alert('고정은 최대 3개까지 가능해요.'); return; }
    entry.pinned = true;
  }else{
    entry.pinned = false;
  }
  await logHost.save();
  updateLogPinBtn(entry);
  renderLogList(p);
});
document.getElementById('logEditBtn').addEventListener('click', async ()=>{
  logKebabMenu.classList.remove('open');
  if(!isLoggedIn || currentLogViewId==null) return;
  const p=logPost();
  const entry = p.log.find(x=>x.id===currentLogViewId);
  if(!entry) return;
  await enterLogEdit(entry);
});
document.getElementById('logDeleteBtn').addEventListener('click', async ()=>{
  logKebabMenu.classList.remove('open');
  if(!isLoggedIn || currentLogViewId==null) return;
  if(!await siteConfirm('이 게시글을 삭제할까요?')) return;
  const p=logPost();
  p.log = p.log.filter(x=>x.id!==currentLogViewId);
  await logHost.save();
  renderLogList(p);
  requestLeaveDetail();
});

/* ============================================================
   갤러리 / LOG 엔진 공용화
   ------------------------------------------------------------
   PAIR 상세와 OC 상세가 똑같은 코드를 나눠 씁니다. 두 창은
   어느 화면 조각 안에서 도는지(root), 어떤 글을 그리는지(getPost),
   어디에 저장하는지(save)만 다르므로 그것만 host 로 받습니다.
   요소는 id 가 아니라 root 안의 클래스로 찾습니다 —
   같은 id 를 두 창에 둘 수 없기 때문입니다.
   창은 한 번에 하나만 열리므로 아래 상태값들은 그대로 함께 씁니다.
   ============================================================ */
let galleryHost = null;   // { root, getPost, save, horizontal }
let logHost = null;       // { root, getPost, save }
function gq(sel){ return galleryHost ? galleryHost.root.querySelector(sel) : null; }
function galleryPost(){ return galleryHost ? galleryHost.getPost() : null; }
function gallerySave(){ return galleryHost ? galleryHost.save() : Promise.resolve(); }
function lq(sel){ return logHost ? logHost.root.querySelector(sel) : null; }
function logPost(){ return logHost ? logHost.getPost() : null; }

const savePair = ()=> storageSet('pairPosts', state.pairPosts);
/* PAIR 도 갤러리를 좌우로 넘깁니다 — 세로 방향은 창의 장 넘김(INFO/GALLERY/LOG)이 씁니다 */
const PAIR_GALLERY_HOST = { root: document.querySelector('.pd-tab-pane-gallery'),
  getPost: ()=> getCurrentPost(), save: savePair, horizontal:true };
const PAIR_LOG_HOST     = { root: document.querySelector('.pd-tab-pane-log'),
  getPost: ()=> getCurrentPost(), save: savePair };
/* OC 갤러리만 가로로 넘깁니다 — 세로 스크롤은 창 페이지 넘김이 씁니다 */
const OC_GALLERY_HOST   = { root: document.querySelector('.oc-page-gallery'),
  getPost: ()=> getCurrentOc(), save: ()=> saveOc(), horizontal:true };
const OC_LOG_HOST       = { root: document.querySelector('.oc-page-log'),
  getPost: ()=> getCurrentOc(), save: ()=> saveOc() };

/* --- Gallery (폴더 분류 + 다중 선택 + 이동) --- */
let currentGalleryFolderId = null;
let gallerySelectMode = false;
let gallerySelectedIdx = new Set(); // "folderId::imgIdx"

function getFolder(p, folderId){ return p.galleryFolders.find(f=>f.id===folderId); }

/* ---- 비밀 폴더 ----
   주의: Firestore 읽기는 공개이므로 이 비밀번호는 "실제 보안"이 아니다.
   이미지 자체도 공개적으로 읽을 수 있어, 화면에서 가리는 용도(소프트 잠금)일 뿐이다.
   그래도 평문 저장은 피하려고 SHA-256 해시만 저장한다.

   ---- 비밀번호는 사이트에 하나입니다 (전역 비밀번호) ----
   예전에는 폴더마다 비밀번호(folder.pwHash)를 따로 걸었습니다. 지금은 SETTING
   > LOCK 에서 정한 하나(state.secretPw)로 모든 비밀 폴더가 열리고, **한 번 맞히면
   그 방문 동안 모든 비밀 폴더가 함께 열립니다**(주인 결정). 폴더에 남아 있는
   예전 pwHash 는 더 읽지 않습니다 — 지우지는 않았습니다(데이터를 건드릴 까닭이
   없습니다).
   **전역 비밀번호가 아직 없어도 비밀 폴더는 잠겨 있습니다.** 그때는 아무 비밀번호로도
   열리지 않습니다. 반대로 하면(없으면 열어 둠) 이 바뀐 판이 올라가는 순간 주인이
   비밀번호를 정하기 전까지 비밀 폴더가 모두에게 열려 버립니다. */
let secretUnlocked = false;   // 이 방문에서 비밀번호를 맞혔는지 (새로고침하면 초기화)

async function hashPw(str){
  const buf = new TextEncoder().encode('gf:'+str);
  const h = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(h)).map(b=>b.toString(16).padStart(2,'0')).join('');
}
function folderLocked(f){
  if(!f || !f.secret) return false;
  // 관리자(편집 모드)는 폴더를 관리해야 하므로 잠금을 통과한다
  if(isLoggedIn) return false;
  return !secretUnlocked;
}

/* ---- 폴더 추가/수정 모달 ----
   PAIR_GALLERY 와 ARCHIVE_PROMPT 가 같은 창을 씁니다.
   두 곳은 폴더 목록이 어디에 붙어 있는지(글 안 / 사이트 전체)와
   안에 든 것이 무엇인지(이미지 / 글)만 다르므로, 그 차이만 ctx 로 받습니다. */
let gfTarget = null;   // { ctx, folder|null }

function galleryFolderCtx(post){
  return {
    getList: ()=> post.galleryFolders,
    blurHint: '썸네일이 흐리게 보이고, 커서를 올리면 선명해집니다.',
    canDelete: ()=> post.galleryFolders.length>1,   // 마지막 폴더는 남겨둡니다
    deleteWarn: (f)=> f.images.length>0
      ? `'${f.name}' 폴더와 안에 있는 이미지 ${f.images.length}장이 함께 삭제됩니다. 되돌릴 수 없습니다.`
      : `'${f.name}' 폴더를 삭제합니다.`,
    newFolder: (base)=> ({ ...base, id:'f'+Date.now(), images:[] }),
    onCreate: (f)=>{ currentGalleryFolderId = f.id; galleryPage = 1; },
    onDelete: async (f)=>{
      post.galleryFolders = post.galleryFolders.filter(x=>x!==f);
      if(currentGalleryFolderId===f.id){
        currentGalleryFolderId = post.galleryFolders[0].id;
        galleryPage = 1;
      }
    },
    save: ()=> storageSet('pairPosts', state.pairPosts),
    rerender: ()=> renderGallery(post)
  };
}

/* LOG 폴더 — 갤러리와 같은 탭 줄을 쓰지만, 담기는 것이 이미지가 아니라 글입니다.
   그래서 두 가지가 PROMPT 폴더와 같습니다: 폴더를 지워도 안의 글은 남겨서 다른
   폴더로 옮기고, '썸네일 흐리게'는 쓸 데가 없어 칸 자체를 감춥니다. */
function logFolderCtx(post){
  const countIn = (f)=> (post.log||[]).filter(x=> logFolderIdOf(post, x)===f.id).length;
  return {
    hideBlur: true,
    getList: ()=> post.logFolders,
    canDelete: ()=> post.logFolders.length>1,   // 마지막 폴더는 남겨둡니다
    deleteWarn: (f)=>{
      const n = countIn(f);
      if(n===0) return `'${f.name}' 폴더를 삭제합니다.`;
      const fallbackName = post.logFolders.find(x=>x!==f).name;
      return `'${f.name}' 폴더를 삭제합니다. 안에 있는 글 ${n}개는 지워지지 않고 '${fallbackName}' 폴더로 옮겨집니다.`;
    },
    newFolder: (base)=> ({ ...base, id:'lf'+Date.now() }),
    onCreate: (f)=>{ currentLogFolderId = f.id; pdLogPage = 1; },
    onDelete: async (f)=>{
      const remaining = post.logFolders.filter(x=>x!==f);
      const fallback = remaining[0].id;
      (post.log||[]).forEach(x=>{ if(x.folderId===f.id) x.folderId = fallback; });
      post.logFolders = remaining;
      if(currentLogFolderId===f.id){ currentLogFolderId = fallback; pdLogPage = 1; }
    },
    save: ()=> logHost ? logHost.save() : Promise.resolve(),
    rerender: ()=> renderLogList(post)
  };
}

/* cat 을 안 넘기면 지금 보고 있는 세부 카테고리(OOC·PROMPT·ETC)를 씁니다 */
function archiveFolderCtx(cat){
  const c = cat || currentArchiveCategory;
  const countIn = (f)=> state.archive.filter(x=>
    (x.category||'ooc')===c && arcFolderIdOf(x)===f.id).length;
  return {
    getList: ()=> arcFoldersOf(c),
    blurHint: '썸네일이 흐리게 보이고, 각 글 오른쪽 위의 👁 를 누르면 그 글만 선명해집니다.',
    /* 썸네일 격자로 보여주는 PROMPT 에서만 '흐리게'가 뜻이 있습니다 */
    hideBlur: c!=='nai',
    canDelete: ()=> arcFoldersOf(c).length>1,   // 마지막 폴더는 남겨둡니다
    /* 갤러리와 달리 안에 든 글은 지우지 않습니다 — 글은 이미지보다 되돌리기 어렵고,
       일괄 삭제는 선택 모드의 🗑 버튼으로 따로 할 수 있습니다. */
    deleteWarn: (f)=>{
      const n = countIn(f);
      if(n===0) return `'${f.name}' 폴더를 삭제합니다.`;
      const fallbackName = arcFoldersOf(c).find(x=>x!==f).name;
      return `'${f.name}' 폴더를 삭제합니다. 안에 있는 글 ${n}개는 지워지지 않고 '${fallbackName}' 폴더로 옮겨집니다.`;
    },
    newFolder: (base)=> ({ ...base, id:'af'+Date.now() }),
    onCreate: (f)=>{ setCurArcFolderId(f.id, c); arcPage = 1; },
    onDelete: async (f)=>{
      const remaining = arcFoldersOf(c).filter(x=>x!==f);
      const fallback = remaining[0].id;
      state.archive.forEach(x=>{ if((x.category||'ooc')===c && x.folderId===f.id) x.folderId = fallback; });
      setArcFolders(c, remaining);
      if(curArcFolderId(c)===f.id){ setCurArcFolderId(fallback, c); arcPage = 1; }
      await storageSet('archive', state.archive);
    },
    save: ()=> saveArcFolders(c),
    rerender: ()=> renderArchive()
  };
}

function openFolderModal(ctx, folder){
  gfTarget = { ctx, folder: folder||null };
  /* 사이드바 세부 분류도 이 창을 그대로 씁니다 — 부르는 쪽이 이름만 바꿔 넣습니다 */
  const label = ctx.label || '폴더';
  document.getElementById('gfModalTitle').innerText = label + (folder ? ' 수정' : ' 추가');
  const nameLabel = document.getElementById('gfNameLabel');
  if(nameLabel) nameLabel.innerText = label + ' 이름';
  const nameEl = document.getElementById('gfName');
  nameEl.placeholder = '새 ' + label + ' 이름';
  nameEl.value = folder ? folder.name : '';
  document.getElementById('gfSecret').checked = !!(folder && folder.secret);
  document.getElementById('gfBlur').checked   = !!(folder && folder.blur);
  document.getElementById('gfError').style.display='none';
  const blurHint = document.getElementById('gfBlurHint');
  if(blurHint) blurHint.innerText = ctx.blurHint;
  // OC 폴더는 '썸네일 흐리게'를 쓰지 않으므로 그 칸 자체를 숨깁니다
  const blurOpt = document.getElementById('gfBlur').closest('.gf-option');
  if(blurOpt) blurOpt.style.display = ctx.hideBlur ? 'none' : '';
  if(ctx.hideBlur) document.getElementById('gfBlur').checked = false;   // 앞서 연 폴더의 값이 남지 않게
  // 세부 분류에는 비밀번호를 걸지 않으므로 그 칸도 숨깁니다
  const secretOpt = document.getElementById('gfSecret').closest('.gf-option');
  if(secretOpt) secretOpt.style.display = ctx.hideSecret ? 'none' : '';
  if(ctx.hideSecret) document.getElementById('gfSecret').checked = false;
  syncGfPwMissing();
  // 삭제 버튼은 기존 폴더를 수정할 때만, 그리고 지울 수 있는 폴더일 때만
  const delBtn=document.getElementById('gfDeleteBtn');
  const warn=document.getElementById('gfDeleteWarn');
  if(delBtn){
    delBtn.style.display = (folder && ctx.canDelete(folder)) ? 'inline-flex' : 'none';
    delBtn.innerText=label+' 삭제';
    delBtn.dataset.confirm='';
  }
  if(warn) warn.style.display='none';
  document.getElementById('gfSaveBtn').disabled = false;
  openModal('modalGalleryFolder');
  setTimeout(()=> document.getElementById('gfName').focus(), 30);
}

/* 비밀 폴더를 켰는데 전역 비밀번호가 아직 없으면 그렇다고 알립니다 */
function syncGfPwMissing(){
  const el = document.getElementById('gfPwMissing');
  const secret = document.getElementById('gfSecret');
  if(el && secret) el.style.display = (secret.checked && !state.secretPw) ? 'block' : 'none';
}
function initFolderModal(){
  const secret=document.getElementById('gfSecret');
  const nameInput=document.getElementById('gfName'), err=document.getElementById('gfError');
  const saveBtn=document.getElementById('gfSaveBtn');
  if(!secret || !saveBtn) return;

  secret.addEventListener('change', syncGfPwMissing);

  const showErr=(msg)=>{ err.innerText=msg; err.style.display='block'; };

  /* 저장 버튼과 Enter 키가 같은 save() 를 부르므로,
     연달아 눌리면 폴더가 두 개 만들어질 수 있다. 진행 중에는 한 번만 받는다. */
  let saving = false;
  const save = async ()=>{
    if(!gfTarget || saving) return;
    const { ctx, folder } = gfTarget;
    const name = nameInput.value.trim();
    if(!name){ showErr((ctx.label||'폴더')+' 이름을 입력해주세요.'); nameInput.focus(); return; }
    const wantSecret = secret.checked;
    /* 비밀번호는 폴더가 아니라 사이트에 하나입니다(SETTING › LOCK).
       폴더의 pwHash 는 더 쓰지 않으므로 손대지 않습니다 — 새 폴더는 빈 값으로 둡니다. */

    saving = true;
    saveBtn.disabled = true;

    const wantBlur = document.getElementById('gfBlur').checked;
    if(folder){
      folder.name = name;
      folder.secret = wantSecret;
      folder.blur = wantBlur;
    }else{
      const created = ctx.newFolder({ name, secret:wantSecret, pwHash:'', blur:wantBlur });
      ctx.getList().push(created);
      ctx.onCreate(created);
    }
    await ctx.save();
    closeModal('modalGalleryFolder');
    ctx.rerender();
    saving = false;
    saveBtn.disabled = false;
  };

  saveBtn.addEventListener('click', save);
  nameInput.addEventListener('keydown', (e)=>{ if(e.key==='Enter') save(); });

  /* 폴더 삭제 — 안에 든 이미지가 함께 사라지므로 한 번 더 확인받는다.
     브라우저 기본 confirm 창 대신 모달 안에서 두 번 눌러 확인하는 방식. */
  const delBtn=document.getElementById('gfDeleteBtn');
  const warn=document.getElementById('gfDeleteWarn');
  if(delBtn) delBtn.addEventListener('click', async ()=>{
    if(!gfTarget || !gfTarget.folder) return;
    const { ctx, folder } = gfTarget;
    if(!ctx.canDelete(folder)) return;
    if(delBtn.dataset.confirm!=='1'){
      delBtn.dataset.confirm='1';
      delBtn.innerText='한 번 더 누르면 삭제';
      warn.innerText = ctx.deleteWarn(folder);
      warn.style.display='block';
      return;
    }
    await ctx.onDelete(folder);
    await ctx.save();
    closeModal('modalGalleryFolder');
    ctx.rerender();
  });
}

/* 비밀 폴더 열람
   첫 값은 폴더 하나이거나 **바깥부터 늘어놓은 목록**입니다. 목록의 각 칸은
   폴더 그 자체이거나 { folder, label } 입니다 — label 은 자물쇠가 둘일 때
   어느 쪽인지 알려 주는 말입니다(‘PAIR 폴더 · NSFW’ 처럼).

   둘인 경우: 링크를 받아 글로 바로 들어올 때입니다. 사이트 안에서 걸어 들어오면
   바깥 폴더를 지나며 이미 한 번 풀기 때문에 한 칸만 섭니다. 링크는 그 길을
   건너뛰므로 두 자물쇠를 한 창에서 함께 받습니다(주인 지시). */
let fuTarget = null;   // { rows:[{folder,label,input}], onOk }
function fuRows(v){
  return (Array.isArray(v) ? v : [v])
    .map(x => (x && x.folder) ? x : { folder:x, label:'' })
    .filter(x => x.folder && folderLocked(x.folder));
}
function openFolderUnlock(folder, onOk){
  const list = fuRows(folder);
  /* 풀 것이 없으면 묻지 않고 그대로 엽니다 — 관리자이거나 이미 푼 방문입니다 */
  if(!list.length){ if(onOk) onOk(); return; }
  /* 비밀번호가 하나라 칸도 하나입니다. 자물쇠가 둘 겹쳐 있으면(링크로 바로 들어온
     비밀 폴더 속 비밀 LOG 폴더) 안쪽 폴더 이름을 적습니다 — 보려던 것이 그쪽입니다. */
  const inner = list[list.length - 1];
  document.getElementById('fuFolderName').innerText = list.length > 1
    ? (inner.label || inner.folder.name) : inner.folder.name;
  document.getElementById('fuPw').value = '';
  fuTarget = { onOk };
  document.getElementById('fuError').style.display = 'none';
  openModal('modalFolderUnlock');
  setTimeout(()=> document.getElementById('fuPw').focus(), 30);
}
function initFolderUnlock(){
  const pw=document.getElementById('fuPw'), btn=document.getElementById('fuSubmitBtn'), err=document.getElementById('fuError');
  if(!pw || !btn) return;
  const submit = async ()=>{
    if(!fuTarget) return;
    /* 전역 비밀번호가 아직 없으면 어떤 값으로도 열리지 않습니다(위 folderLocked 설명) */
    const h = await hashPw(pw.value);
    if(!state.secretPw || h !== state.secretPw){
      err.innerText = '비밀번호가 일치하지 않습니다.';
      err.style.display = 'block';
      pw.select();
      return;
    }
    secretUnlocked = true;   // 이 방문 동안 모든 비밀 폴더가 열립니다
    const cb = fuTarget.onOk;
    closeModal('modalFolderUnlock');
    fuTarget = null;
    if(cb) cb();
  };
  btn.addEventListener('click', submit);
  pw.addEventListener('keydown', (e)=>{ if(e.key==='Enter') submit(); });
}

/* ---- 폴더 탭 순서 바꾸기 (갤러리 / PROMPT / OC 공용) ----
   탭을 끌어 다른 탭 위에 놓으면 그 자리로 들어갑니다.
   글·이미지를 폴더로 끌어다 놓는 기존 기능과 같은 버튼에 걸리므로,
   양쪽 모두 자기 쪽 표시(draggedFolderId / draggedGalleryKey ...)가
   있을 때만 반응하도록 해서 섞이지 않게 합니다. */
let draggedFolderId = null;
let draggedFolderBar = null;
/* ---- 폴더 순서 끌기 — 끄는 동안 자리가 실시간으로 바뀝니다 ----
   예전에는 놓는 순간 목록을 다시 그려서 폴더들이 한 번에 툭 바뀌었습니다.
   이제는 끄는 폴더가 다른 폴더 위를 지나면 그 자리로 **요소를 옮기고**
   (insertBefore), 밀려난 폴더들은 원래 자리에서 새 자리로 미끄러집니다(FLIP).
   다시 그리지 않는 까닭은 사이드바 카테고리·노래 목록과 같습니다 — 끄는 요소가
   부서지면 dragend 가 오지 않습니다. 순서는 dragend 에서 DOM 을 읽어 저장합니다.

   자리 판정은 대상의 **가운데선**입니다(가로 탭 줄은 x, 드롭다운 메뉴는 y).
   이렇게 해야 폭이 다른 두 탭이 서로 자리를 계속 맞바꾸며 떨지 않습니다.
   가운데선은 FLIP 이 걸어 둔 transform 을 뺀 '도착할 자리'로 잽니다 —
   미끄러지는 중의 위치로 재면 같은 문제가 생깁니다.
   움직임은 setTimeout 으로 겁니다(배경 탭에서는 requestAnimationFrame 이 멎습니다). */
let draggedFolderEl = null;
function folderFlipCapture(bar){
  const m = new Map();
  bar.querySelectorAll('[data-fid]').forEach(el=>{ if(el !== draggedFolderEl) m.set(el, el.getBoundingClientRect()); });
  return m;
}
function folderFlipPlay(before){
  before.forEach((b, el)=>{
    const a = el.getBoundingClientRect();
    const dx = b.left - a.left, dy = b.top - a.top;
    if(!dx && !dy) return;
    el.style.transition = 'none';
    el.style.transform = `translate(${dx}px,${dy}px)`;
    void el.offsetWidth;
    setTimeout(()=>{
      el.style.transition = 'transform .22s cubic-bezier(.2,0,.2,1)';
      el.style.transform = '';
    }, 16);
  });
}
function folderRestRect(el){
  const r = el.getBoundingClientRect();
  const t = getComputedStyle(el).transform;
  if(!t || t === 'none') return r;
  const m = new DOMMatrixReadOnly(t);
  return { left:r.left - m.e, right:r.right - m.e, top:r.top - m.f, bottom:r.bottom - m.f, width:r.width, height:r.height };
}
function bindFolderTabReorder(btn, folder, ctx, bar){
  // 속성으로 넣어야 우리 드래그 엔진(initDragEngine)이 같이 걸립니다
  btn.setAttribute('draggable','true');
  btn.dataset.fid = String(folder.id);
  btn.addEventListener('dragstart', (e)=>{
    draggedFolderId = folder.id;
    draggedFolderBar = bar;
    draggedFolderEl = btn;
    btn.classList.add('dragging');
    if(e.dataTransfer){
      e.dataTransfer.effectAllowed='move';
      e.dataTransfer.setData('text/plain', String(folder.id));
    }
  });
  btn.addEventListener('dragend', async ()=>{
    btn.classList.remove('dragging');
    const wasMine = draggedFolderBar === bar && draggedFolderEl === btn;
    draggedFolderId=null; draggedFolderBar=null; draggedFolderEl=null;
    bar.querySelectorAll('[data-fid]').forEach(el=>{ el.style.transition=''; el.style.transform=''; });
    if(!wasMine) return;
    /* DOM 의 순서대로 목록을 다시 세웁니다 — 같은 순서면 저장하지 않습니다 */
    const ids = [...bar.querySelectorAll('[data-fid]')].map(el=> el.dataset.fid);
    const list = ctx.getList();
    const before = list.map(x=> String(x.id)).join('\u0000');
    const pos = (x)=>{ const i = ids.indexOf(String(x.id)); return i < 0 ? 1e9 : i; };
    const next = list.slice().sort((a, b)=> pos(a) - pos(b));
    if(next.map(x=> String(x.id)).join('\u0000') === before) return;
    list.splice(0, list.length, ...next);
    await ctx.save();
    ctx.rerender();
  });
  btn.addEventListener('dragover', (e)=>{
    if(draggedFolderId==null || draggedFolderBar!==bar) return;
    e.preventDefault();
    const drag = draggedFolderEl;
    if(!drag || drag === btn || drag.parentNode !== btn.parentNode) return;
    const r = folderRestRect(btn);
    const vertical = getComputedStyle(btn.parentNode).flexDirection.startsWith('column')
                  || getComputedStyle(btn.parentNode).display === 'block';
    const p = vertical ? e.clientY : e.clientX;
    const mid = vertical ? (r.top + r.height / 2) : (r.left + r.width / 2);
    const dragIsBefore = !!(drag.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING);
    let ref;
    if(dragIsBefore){ if(p < mid) return; ref = btn.nextSibling; }
    else            { if(p > mid) return; ref = btn; }
    if(ref === drag || drag.nextSibling === ref) return;
    const snap = folderFlipCapture(bar);
    btn.parentNode.insertBefore(drag, ref);
    folderFlipPlay(snap);
  });
  btn.addEventListener('drop', (e)=>{
    if(draggedFolderId==null || draggedFolderBar!==bar) return;
    e.preventDefault();       // 순서는 이미 바뀌어 있고, dragend 가 저장합니다
  });
}

/* ---- 폴더 탭 밑줄 · 목록 밀어 넘기기 (바깥 목록 · 상세 GALLERY · 상세 LOG 공용) ----
   attachFtabInk: 밑줄 하나(.ftab-ink)를 고른 탭 아래 둡니다. from 이 있으면 그 자리에서
   미끄러져 옵니다. **보이지 않는 동안 그려진 줄(게시글을 보고 목록으로 돌아올 때 등)은
   탭 너비가 0 이라 밑줄도 0 이 됩니다** — 그래서 탭을 ResizeObserver 로 지켜보다가
   크기가 생기면 그 자리에 다시 놓습니다(주인 지적: 돌아오면 밑줄이 안 보임).
   이미 놓은 자리와 같으면 건드리지 않아, 미끄러지는 중의 움직임을 끊지 않습니다. */
function attachFtabInk(container, actTab, from){
  const ink = document.createElement('span');
  ink.className = 'ftab-ink';
  container.appendChild(ink);
  if(!actTab){ ink.style.width = '0px'; return ink; }
  let last = null;
  const place = (anim)=>{
    if(!actTab.isConnected) return;
    const w = actTab.offsetWidth, l = actTab.offsetLeft;
    if(!w) return;
    if(last && last.w === w && last.l === l) return;
    if(!anim) ink.style.transition = 'none';
    ink.style.left = l + 'px'; ink.style.width = w + 'px';
    if(!anim){ void ink.offsetWidth; ink.style.transition = ''; }
    last = { l, w };
  };
  if(from && from.width && actTab.offsetWidth){
    ink.style.transition = 'none';
    ink.style.left = from.left + 'px'; ink.style.width = from.width + 'px';
    void ink.offsetWidth;
    ink.style.transition = '';
    place(true);
  }else place(false);
  if(window.ResizeObserver){
    const ro = new ResizeObserver(()=>{
      if(!actTab.isConnected || !ink.isConnected){ ro.disconnect(); return; }
      place(false);
    });
    ro.observe(actTab);
  }
  return ink;
}
/* 지금 목록의 복제본 — 다시 그리기 전에 떠 둡니다 */
function slideGhostOf(body){
  if(!body || !body.isConnected || !body.offsetWidth) return null;
  const g = body.cloneNode(true);
  g.removeAttribute('id');
  g.querySelectorAll('[id]').forEach(n=> n.removeAttribute('id'));
  g._box = { w: body.offsetWidth, h: body.offsetHeight };
  return g;
}
/* 다시 그린 뒤: 옛 목록(복제본)은 반대쪽으로 밀려 나가고 새 목록이 이쪽에서 들어옵니다.
   흐려지지 않고, 두 장 사이에 SLIDE_GAP 틈을 둡니다(움직이는 동안에만 보임).
   밀리는 동안만 부모가 넘치는 것을 자릅니다. 자리는 부모 상자 안에서 rect 로 잽니다 —
   offsetLeft 는 부모가 static 이면 더 바깥을 기준으로 재서 55px 어긋났습니다. */
function slideBodyIn(body, ghost, dir){
  if(!ghost || !body || !body.animate || !dir) return;
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = body.parentElement;
  if(!box) return;
  const keep = { pos: box.style.position, ov: box.style.overflow };
  if(getComputedStyle(box).position === 'static') box.style.position = 'relative';
  box.style.overflow = 'hidden';
  const b = ghost._box;
  const br = body.getBoundingClientRect(), pr = box.getBoundingClientRect();
  const zk = (box.offsetWidth && pr.width) ? pr.width / box.offsetWidth : 1;   // 창 배율(zoom) 되돌리기
  const gl = (br.left - pr.left) / zk - box.clientLeft + box.scrollLeft;
  const gt = (br.top - pr.top) / zk - box.clientTop + box.scrollTop;
  ghost.style.cssText += ';position:absolute;margin:0;pointer-events:none;left:' + gl + 'px;top:' + gt + 'px;width:' + b.w + 'px;height:' + b.h + 'px;';
  box.appendChild(ghost);
  const opt = { duration:350, easing:'cubic-bezier(.4,0,.2,1)' };
  const SLIDE_GAP = 28;
  const sgn = dir > 0 ? '-' : '+', sgn2 = dir > 0 ? '+' : '-';
  ghost.animate([{ transform:'translateX(0)' }, { transform:'translateX(calc(' + (-dir * 100) + '% ' + sgn + ' ' + SLIDE_GAP + 'px))' }], Object.assign({ fill:'forwards' }, opt));
  body.animate([{ transform:'translateX(calc(' + (dir * 100) + '% ' + sgn2 + ' ' + SLIDE_GAP + 'px))' }, { transform:'translateX(0)' }], opt);
  setTimeout(()=>{ ghost.remove(); box.style.position = keep.pos; box.style.overflow = keep.ov; }, 380);
}

function renderGalleryFolderBar(p){
  const bar=gq('.gallery-folder-bar');
  bar.innerHTML='';
  p.galleryFolders.forEach(f=>{
    const btn=document.createElement('button');
    btn.type='button'; btn.className='gallery-folder-tab'+(f.id===currentGalleryFolderId?' active':'');
    const nameSpan=document.createElement('span');
    nameSpan.innerText=f.name;
    btn.appendChild(nameSpan);
    /* 자물쇠는 이름 뒤의 작은 선 그림 — 바깥 목록의 폴더 탭과 같은 모양 */
    if(f.secret){ btn.insertAdjacentHTML('beforeend', FTAB_LOCK); btn.title = '비밀 폴더'; }
    btn.addEventListener('click', (e)=>{
      if(e.target.closest('.gallery-folder-rename')) return;
      if(f.id===currentGalleryFolderId) return;
      const open = ()=>{
        /* 바깥 목록의 폴더 넘김과 같은 움직임 — 밑줄이 미끄러지고 사진판이 옆으로 밀립니다 */
        const list = p.galleryFolders, from = list.findIndex(x=>x.id===currentGalleryFolderId);
        const dir = list.indexOf(f) > from ? 1 : -1;
        const ink0 = bar.querySelector('.ftab-ink');
        bar._slide = ink0 ? { left: ink0.offsetLeft, width: ink0.offsetWidth } : null;
        const body0 = gq('.gallery-grid-wrap');
        const ghost = slideGhostOf(body0);
        currentGalleryFolderId=f.id; gallerySelectedIdx.clear(); galleryPage=1; renderGallery(p);
        slideBodyIn(gq('.gallery-grid-wrap'), ghost, dir);
      };
      if(folderLocked(f)) openFolderUnlock(f, open);
      else open();
    });
    if(isLoggedIn){
      const renameBtn=document.createElement('button');
      renameBtn.type='button'; renameBtn.className='gallery-folder-rename'; renameBtn.innerText='✎'; renameBtn.title='폴더 설정';
      renameBtn.addEventListener('click', (e)=>{
        e.stopPropagation();
        openFolderModal(galleryFolderCtx(p), f);
      });
      btn.appendChild(renameBtn);

      btn.addEventListener('dragover', (e)=>{
        if(!draggedGalleryKey) return;
        e.preventDefault();
        btn.classList.add('drop-target');
      });
      btn.addEventListener('dragleave', ()=> btn.classList.remove('drop-target'));
      btn.addEventListener('drop', async (e)=>{
        e.preventDefault();
        btn.classList.remove('drop-target');
        if(!draggedGalleryKey) return;
        // 곧 이어 올 dragend 의 '순서 바꾸기'가 끼어들지 않게 표시해 둡니다
        galleryDropHandled = true;
        const keys = gallerySelectedIdx.size>0 ? Array.from(gallerySelectedIdx) : [draggedGalleryKey];
        const targetFolder = f;
        const bySrc = [];
        keys.forEach(key=>{
          const [folderId, idxStr] = key.split('::');
          const srcFolder = getFolder(p, folderId);
          if(srcFolder) bySrc.push({ folder:srcFolder, idx:Number(idxStr) });
        });
        bySrc.sort((a,b)=> b.idx-a.idx);
        const movedSrcs=[];
        bySrc.forEach(({folder, idx})=>{
          const [removed] = folder.images.splice(idx,1);
          if(removed) movedSrcs.push(removed);
        });
        targetFolder.images.push(...movedSrcs);
        await gallerySave();
        gallerySelectedIdx.clear();
        draggedGalleryKey = null;
        renderGallery(p);
      });

      bindFolderTabReorder(btn, f, galleryFolderCtx(p), bar);
    }
    bar.appendChild(btn);
  });
  if(isLoggedIn){
    const addBtn=document.createElement('button');
    addBtn.type='button'; addBtn.className='gallery-folder-add'; addBtn.title='폴더 추가';
    addBtn.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
    addBtn.addEventListener('click', ()=> openFolderModal(galleryFolderCtx(p), null));
    bar.appendChild(addBtn);
  }
  const slide = bar._slide; bar._slide = null;
  attachFtabInk(bar, bar.querySelector('.gallery-folder-tab.active'), slide);
}

/* ---- 크게보기가 쓰는 두 가지 셈 ----
   화살표로 넘기는 것은 '낱장' 기준입니다 — 스택 안이든 밖이든 한 번 누르면
   사진 한 장이 넘어가고, 아래 순서 칩도 폴더의 사진 전체를 셉니다.
   반대로 아래 썸네일 줄은 '칸' 기준입니다 — 스택은 몇 장이 들었든 한 칸이고,
   그 칸에는 지금 보고 있는 장이 보입니다.
   그래서 셈이 둘 필요합니다: galleryLbFlat 이 낱장 목록이고 각 낱장이 어느
   칸(e)의 몇 번째(s)인지 들고 있습니다. galleryLbIndex 는 낱장 번호입니다. */
let galleryLbEntries=[];   // 폴더의 칸 목록 (사진 또는 스택)
let galleryLbFlat=[];      // [{src, e, s, len}] — 낱장 하나에 한 칸
let galleryLbImages=[];    // 위의 src 만 뽑은 것 (그리는 쪽이 그대로 씁니다)
let galleryLbIndex=0;      // 낱장 기준 번호
let galleryLbFolder=null;  // 스택을 고치려면 원본 폴더가 필요합니다 (없으면 편집 불가)
let lbAnimating=false;
function flattenEntries(entries){
  const flat = [];
  entries.forEach((v,e)=>{
    const imgs = stackImagesOf(v);
    /* src 는 여기서 한 번 벗겨 둡니다 — 크게보기의 본줄기(galleryLbImages)는
       늘 맨 주소만 다루게 되고, 제목은 title 로 따로 실려 옵니다. */
    imgs.forEach((v2,s)=> flat.push({ src:photoSrc(v2), title:photoTitle(v2), e, s, len:imgs.length }));
  });
  return flat;
}
/* 지금 보고 있는 낱장이 속한 칸 */
function lbCurEntryIdx(){
  const f = galleryLbFlat[galleryLbIndex];
  return f ? f.e : 0;
}
function lbCurEntry(){ return galleryLbEntries[lbCurEntryIdx()]; }
/* 썸네일 줄에 한 번에 보이는 칸 수와, 지금 줄 맨 앞에 있는 칸의 번호.
   보고 있는 칸이 줄 한가운데(다섯 번째)에 오도록 잡습니다. */
const LB_THUMB_WINDOW = 9;
let lbThumbStart = 0;
/* 앞뒤로 네 칸씩 보이는 자리를 잡되, 처음과 끝에서는 채울 것이 없으므로
   줄이 끝에 붙습니다 — 그래서 1~4번째 칸일 때는 그냥 앞에서부터 아홉 칸입니다. */
function lbThumbWindow(idx){
  const n = galleryLbEntries.length;
  if(n <= LB_THUMB_WINDOW) return 0;
  const half = Math.floor(LB_THUMB_WINDOW/2);
  return Math.max(0, Math.min(idx - half, n - LB_THUMB_WINDOW));
}
/* entries 는 폴더의 칸 목록, entryIdx 는 그중 몇 번째 칸을 열지,
   stackIdx 는 그 칸이 스택일 때 몇 번째 장부터 볼지입니다.
   folder 를 넘기면 그 안에서 스택을 고칠 수 있습니다(편집 모드에 한해). */
function openGalleryLightbox(entries, entryIdx, stackIdx, folder){
  galleryLbEntries = entries;
  galleryLbFolder = folder || null;
  galleryLbFlat = flattenEntries(entries);
  galleryLbImages = galleryLbFlat.map(f=> f.src);
  const at = galleryLbFlat.findIndex(f=> f.e===entryIdx && f.s===(stackIdx||0));
  galleryLbIndex = at<0 ? 0 : at;
  lbAnimating = false;    // 넘기는 중에 닫았다 다시 열어도 막히지 않게
  lbBackShown = 0;        // 스택으로 바로 열면 카드가 펼쳐지며 시작합니다
  cancelLbTitleEdit();    // 지난번에 고치던 중 닫았을 수 있습니다
  lbTitleShown = null;    // 다른 폴더를 열었는데 지난 제목이 남지 않게
  lbThumbStart = lbThumbWindow(entryIdx);
  prefetchLbWindow();
  renderGalleryLightbox();
  const lb = document.getElementById('lightbox');
  lb.classList.remove('zoomed');   // 확대는 매번 보통 크기에서 시작합니다
  lb.classList.add('open');
  /* 열린 뒤에야 줄의 크기를 잴 수 있습니다 — 위 centerLbThumb 설명 참고 */
  centerLbThumb();
}
/* 스택을 고친 뒤 다시 셈합니다. keep 은 계속 보고 싶은 낱장 번호입니다.
   폴더가 비면 크게보기를 닫습니다. */
function refreshGalleryLb(keep){
  galleryLbFlat = flattenEntries(galleryLbEntries);
  galleryLbImages = galleryLbFlat.map(f=> f.src);
  if(galleryLbFlat.length===0){
    document.getElementById('lightbox').classList.remove('open');
    closeStackEdit();
    return;
  }
  galleryLbIndex = Math.max(0, Math.min(keep, galleryLbFlat.length-1));
  lbThumbStart = lbThumbWindow(lbCurEntryIdx());
  renderGalleryLightbox();
}
/* 크게 보는 중에는 지금 장과 그 앞뒤 몇 장만 부릅니다.
   폴더 전체를 한꺼번에 부르면 사진 500장짜리 폴더를 한 번 여는 것만으로
   하루 읽기 한도의 상당 부분이 나갑니다. 넘길 때마다 창이 따라 움직여
   다음 장은 미리 와 있습니다. */
const LB_PREFETCH_BACK = 2, LB_PREFETCH_AHEAD = 5;
function prefetchLbWindow(){
  const a = Math.max(0, galleryLbIndex - LB_PREFETCH_BACK);
  const b = Math.min(galleryLbImages.length, galleryLbIndex + LB_PREFETCH_AHEAD + 1);
  prefetchImgs(galleryLbImages.slice(a, b));
}
/* 사진 한 장을 그립니다 (썸네일 줄은 그대로 두고 표시만 갱신) */
function paintGalleryLightbox(){
  const el = document.getElementById('lightboxImg');
  const src = galleryLbImages[galleryLbIndex];
  prefetchLbWindow();
  el.src = imgUrl(src);
  whenImgArrives(src, el, ()=>{
    // 그 사이 다른 사진으로 넘어갔으면 덮어쓰지 않는다
    if(galleryLbImages[galleryLbIndex] === src) el.src = imgUrl(src);
  });
  const many = galleryLbImages.length > 1;
  document.getElementById('lbPrev').style.visibility = galleryLbIndex>0 ? 'visible' : 'hidden';
  document.getElementById('lbNext').style.visibility = galleryLbIndex<galleryLbImages.length-1 ? 'visible' : 'hidden';
  /* 몇 번째인지 알려주는 칩 — 한 장뿐이면 알려줄 것이 없습니다 */
  const cnt = document.getElementById('lbCount');
  if(cnt){
    cnt.style.display = many ? '' : 'none';
    cnt.innerText = `${galleryLbIndex+1} / ${galleryLbImages.length}`;
  }
  paintLbStackBack();
  const seBtn = document.getElementById('lbStackEdit');
  if(seBtn) seBtn.style.display = (isLoggedIn && galleryLbFolder && isStack(lbCurEntry())) ? '' : 'none';
  /* 제목 고치기 — 편집 모드에서, 폴더를 알고 있을 때만. 폴더가 없는 크게보기
     (말풍선 사진)는 되돌려 적을 데가 없습니다. */
  const ttBtn = document.getElementById('lbTitleEdit');
  if(ttBtn) ttBtn.style.display = (isLoggedIn && galleryLbFolder) ? '' : 'none';
  paintLbCoverBtn();
  paintLbTitle();
  peekLbCount();
  markGalleryLbThumb();
}
/* ---- 대표사진 ----
   갤러리에서 보고 있는 사진을 그 글의 대표사진으로 정합니다. 대표사진은
   headerImage 한 칸이고, 상세 화면의 배너와 PAIR·OC 목록 썸네일이 둘 다 이것을
   씁니다(주인이 '배너까지 같이'를 골랐습니다). 예전에는 배너 칸에 파일을 따로
   올려야만 썸네일이 생겼습니다.

   · 사진은 새로 올리지 않습니다 — 갤러리에 이미 있는 blob:// 참조를 그대로
     가리키므로 저장 공간을 더 쓰지 않습니다.
   · 배너 위치·확대와 목록 썸네일 위치(thumbPos)는 가운데로 되돌립니다. 앞 사진에
     맞춰 옮겨 둔 값이라 새 사진에는 뜻이 없습니다. 필요하면 배너 위젯과 ✥ 로
     다시 맞춥니다.
   · **지금 배너 사진이 그 글의 다른 어디에도 없으면 먼저 묻습니다.** 아무도
     가리키지 않는 사진은 저장소 정리(collectGarbage)가 지우므로, 바꾸는 순간 그
     사진은 되돌릴 수 없게 사라집니다. 갤러리에서 올린 사진이 아니라 배너 칸에
     직접 올렸던 사진이 그 경우입니다.
   · 말풍선 사진처럼 폴더가 없는 크게보기에서는 단추를 숨깁니다(돌아가 적을 글을
     모릅니다). */
function lbCoverPost(){
  if(!isLoggedIn || !galleryLbFolder || !galleryHost || !galleryHost.getPost) return null;
  return galleryHost.getPost() || null;
}
function paintLbCoverBtn(){
  const btn = document.getElementById('lbCoverSet');
  if(!btn) return;
  const post = lbCoverPost();
  btn.style.display = post ? '' : 'none';
  if(!post) return;
  const on = !!(post.headerImage && post.headerImage.src && post.headerImage.src === galleryLbImages[galleryLbIndex]);
  btn.classList.toggle('on', on);
  btn.title = on ? '대표사진' : '대표사진으로';
}
/* 대표 칸(headerImage)을 뺀 나머지 글 안에 이 사진이 쓰이고 있는지.
   blob:// 참조는 사진 내용의 해시라 같은 사진이면 같은 글자라, 글을 통째로
   글자로 펼쳐 찾아보면 됩니다(데이터에는 data URL 이 아니라 참조만 들어 있어 짧습니다). */
function postUsesPhotoElsewhere(post, src){
  if(!src) return false;
  const rest = Object.assign({}, post, { headerImage: null });
  try{ return JSON.stringify(rest).includes(src); }catch(e){ return true; }
}
document.getElementById('lbCoverSet')?.addEventListener('click', async (e)=>{
  e.stopPropagation();
  const post = lbCoverPost();
  if(!post) return;
  const host = galleryHost;
  const src = galleryLbImages[galleryLbIndex];
  if(!src) return;
  const old = post.headerImage && post.headerImage.src;
  if(old === src) return;
  if(old && !postUsesPhotoElsewhere(post, old)){
    const ok = await siteConfirm('지금 배너 사진은 이 글의 갤러리에 없는 사진이에요.\n대표사진을 바꾸면 그 사진은 저장소에서 지워져 되돌릴 수 없어요. 바꿀까요?', '바꾸기');
    if(!ok) return;
  }
  /* 묻는 사이 다른 글로 옮겨 갔으면 그만둡니다 */
  if(host.getPost() !== post) return;
  post.headerImage = { src, scale:100, x:50, y:50 };
  post.thumbPos = { x:50, y:50 };
  paintLbCoverBtn();
  if(host === PAIR_GALLERY_HOST){ if(pdHeaderImgAdj) pdHeaderImgAdj.paint(); renderPairPosts(); }
  else { if(ocHeaderAdj) ocHeaderAdj.paint(); renderOcPosts(); }
  await host.save();
});

/* ---- 사진 제목 ----
   폴더 격자에는 제목을 내보내지 않습니다(썸네일이 작아 글자 자리가 없습니다).
   크게보기에서만, 사진 아래에 얇은 띠로 늘 띄웁니다 — 제목은 도구가 아니라
   주인이 적어 넣은 내용이라, 마우스를 올려야 보이면 있는 줄도 모르고 지나갑니다.
   제목이 없는 사진에는 띠가 아예 생기지 않으므로 화면이 어지러워지지 않습니다.
   '크게 보기'(.zoomed)에서는 CSS 가 접습니다 — 그때는 사진만 보자는 뜻이라. */
const LB_TITLE_MS = 240;      // CSS 의 .lb-title 전환 시간과 같아야 합니다
let lbTitleShown = null;      // 지금 띠에 적혀 있는 글 (null = 아직 안 그림)
let lbTitleTimer = null;
function paintLbTitle(){
  const box = document.getElementById('lbTitle');
  if(!box) return;
  if(box.classList.contains('editing')) return;   // 고치는 중에는 건드리지 않습니다
  const f = galleryLbFlat[galleryLbIndex];
  const want = f ? (f.title||'') : '';
  if(want === lbTitleShown) return;
  clearTimeout(lbTitleTimer);
  const swap = ()=>{
    box.innerText = want;
    box.classList.toggle('on', !!want);
    lbTitleShown = want;
  };
  /* 제목 → 다른 제목으로 넘어갈 때만 한 번 접었다 폅니다. 없다가 생기거나
     있다가 없어지는 경우는 opacity 전환이 이미 '스르륵'을 만들어 줍니다 —
     스택에서 뒤에 깔려 있던 장이 자기 차례가 되는 것이 바로 이 경우입니다. */
  if(lbTitleShown && want){
    box.classList.remove('on');
    lbTitleTimer = setTimeout(swap, LB_TITLE_MS);
  }else swap();
}
/* ---- 순서 칩을 잠깐 띄웁니다 ----
   칩은 사진 위에 마우스를 올렸을 때 뜨는데, 크게보기는 아래 썸네일 줄을 눌러
   여는 것이라 열자마자는 커서가 사진 위에 없습니다. 게다가 브라우저는 커서가
   멈춰 있으면 새로 뜬 창에 hover 를 다시 매기지 않습니다 — 그래서 열어도
   '3 / 10' 이 안 보이고, 화살표 키로 넘길 때(커서가 우연히 사진 위에 있을 때)만
   보이는 것처럼 느껴졌습니다. 열 때와 넘길 때 잠깐 띄워 두면 언제나 눈에 띕니다. */
const LB_PEEK_MS = 1400;
let lbPeekTimer = null;
function peekLbCount(){
  const lb = document.getElementById('lightbox');
  if(!lb) return;
  lb.classList.add('peek');
  clearTimeout(lbPeekTimer);
  lbPeekTimer = setTimeout(()=> lb.classList.remove('peek'), LB_PEEK_MS);
}
/* ---- 사진 뒤에 비스듬히 깔리는 다음 장들 ----
   스택을 보고 있을 때만, 그 스택에 '아직 남은' 장을 최대 세 장까지 깝니다.
   끝으로 갈수록 깔리는 장이 줄어들다 사라지고, 마지막 장에서는 아무것도
   깔리지 않습니다 — 화살표를 한 번 더 누르면 스택 밖 다음 칸으로 넘어갑니다.
   칸(.lb-stage)이 지금 사진 크기에 딱 맞춰져 있으므로, 뒤 카드는 그 칸을
   그대로 채우고(object-fit:cover) 기울기와 밀기만 다르게 줍니다 — 사진마다
   가로세로가 달라도 카드 뭉치처럼 같은 모양으로 겹칩니다. */
const LB_BACK_MAX = 3;
let lbBackShown = 0;          // 지난번에 깔려 있던 장수
/* 다음에 뒤 카드를 그릴 때 어떻게 움직일지.
   'fan'  : 사진 뒤에서 하나씩 펼쳐져 나옴 (스택에 처음 들어왔을 때)
   'up'   : 한 칸씩 앞으로 당겨짐 (▸ 로 넘겼을 때 — 2번이 1번 자리로)
   'down' : 한 칸씩 뒤로 밀림 (◂ 로 되감았을 때)
   null   : 그냥 그림
   paint 한 번에만 쓰이고 곧바로 비워집니다. */
let lbBackAnim = null;
const LB_FAN_MS = 260, LB_FAN_GAP = 70, LB_SHIFT_MS = 240;
/* CSS 의 .lb-back-1~3 변형과 **같은 값이어야 합니다**.
   여기서 다시 적는 것은, 카드를 붙이자마자 getComputedStyle 로 세 번 읽으면
   그때마다 화면 계산이 강제로 일어나 첫 프레임이 끊기기 때문입니다. */
const LB_BACK_CENTER = 'translate(-50%,-50%)';
const LB_BACK_OFFSET = {
  1:'translate(2.4%,-2.4%) rotate(3deg) scale(.985)',
  2:'translate(4.8%,-4.8%) rotate(6deg) scale(.97)',
  3:'translate(7.2%,-7.2%) rotate(9deg) scale(.955)'
};
const LB_BACK_DIM = { 0:1, 1:.86, 2:.72, 3:.6 };
/* d = 0 은 '사진이 있는 자리'입니다 — 맨 앞 카드가 앞으로 나오거나
   보던 사진이 뒤로 가라앉을 때의 끝점으로 씁니다. */
function lbBackTf(d){ return d<=0 ? LB_BACK_CENTER : LB_BACK_CENTER+' '+LB_BACK_OFFSET[d]; }
function lbBackDim(d){ return 'brightness('+(LB_BACK_DIM[Math.min(d,3)] || .6)+')'; }
function paintLbStackBack(){
  const wrap = document.getElementById('lbStackBack');
  const mode = lbBackAnim; lbBackAnim = null;
  if(!wrap) return;
  wrap.innerHTML = '';
  const cur = galleryLbFlat[galleryLbIndex];
  const entry = lbCurEntry();
  if(!cur || !isStack(entry)){ wrap.classList.remove('on'); lbBackShown = 0; return; }
  const rest = entry.images.length - 1 - cur.s;      // 이 스택에 남은 장수
  const depth = Math.min(LB_BACK_MAX, rest);
  wrap.classList.toggle('on', depth > 0);
  /* 넘기라는 지시가 따로 없으면, 없다가 생겼을 때만 펼칩니다 */
  const anim = mode || (depth > lbBackShown && lbBackShown === 0 ? 'fan' : null);
  lbBackShown = depth;
  if(depth <= 0) return;
  /* 먼 것부터 붙여야 가까운 카드가 위에 옵니다 (뒤에 붙은 것이 위) */
  const cards = [];
  for(let d=depth; d>=1; d--){
    const img = document.createElement('img');
    img.className = 'lb-back lb-back-'+d;
    const src = photoSrc(entry.images[cur.s + d]);
    img.src = imgUrl(src);
    whenImgArrives(src, img, ()=>{ img.src = imgUrl(src); });
    img.addEventListener('click', (e)=>{ e.stopPropagation(); stepGalleryLightbox(1); });
    wrap.appendChild(img);
    cards.push({ el:img, d });
  }
  if(!anim) return;
  /* 어느 자리에서 시작해 제자리로 갈지만 정해 주면 나머지는 같습니다.
     'up' 은 한 칸 뒤에서, 'down' 은 한 칸 앞에서 옵니다 — 카드 뭉치 전체가
     한 칸씩 미끄러지는 모양이 됩니다.
     펼치기(fan)는 사진과 같은 자리에서 시작해 하나씩 어긋나며 나오는데,
     **맨 앞장이 먼저** 나오도록 지연을 깊이로 줍니다(붙이는 순서와 반대).
     애니메이션이 시작되지 않는 상황(다른 탭)에서 첫 장면에 머물지 않도록
     시간이 지나면 무조건 걷어냅니다 — 끝 상태는 CSS 에 이미 있습니다. */
  const run = ()=>{
    cards.forEach(({el, d})=>{
      el.style.opacity = '';
      if(!el.animate) return;
      const from = anim==='up' ? d+1 : anim==='down' ? d-1 : 0;
      const ms = anim==='fan' ? LB_FAN_MS : LB_SHIFT_MS;
      const delay = anim==='fan' ? (d-1)*LB_FAN_GAP : 0;
      const a = el.animate(
        [{opacity: anim==='fan' ? 0 : 1, transform: lbBackTf(from), filter: lbBackDim(from)},
         {opacity: 1, transform: lbBackTf(d), filter: lbBackDim(d)}],
        {duration:ms, delay, easing:LB_EASE, fill:'backwards'});
      setTimeout(()=>{ a.cancel(); }, ms + delay + 60);
    });
  };
  /* 펼치기는 사진이 다 온 뒤에 시작합니다. 스택을 처음 열 때는 뒤 카드 사진이
     아직 도착하지 않은 경우가 있어서, 그냥 시작하면 도착하는 순서대로 하나씩
     튀어나와 따다닥 끊겨 보입니다. 그 사이에는 감춰 둡니다(끝 자리에 먼저
     보였다가 시작 자리로 되돌아가는 깜빡임도 이걸로 막힙니다).
     한 장이 끝내 안 와도 반 초 뒤에는 시작합니다. */
  if(anim === 'fan'){
    cards.forEach(({el})=> el.style.opacity = '0');
    let left = cards.length, done = false;
    const go = ()=>{ if(done) return; done = true; run(); };
    cards.forEach(({el})=>{
      if(el.complete && el.naturalWidth){ if(--left === 0) go(); return; }
      const on = ()=>{ el.removeEventListener('load', on); el.removeEventListener('error', on);
                       if(--left === 0) go(); };
      el.addEventListener('load', on); el.addEventListener('error', on);
    });
    setTimeout(go, 500);
  }else{
    run();
  }
}
/* 아래 썸네일 줄. lbThumbStart 부터 아홉 '칸'만 그립니다 (스택은 한 칸). */
function renderGalleryLbThumbs(){
  const bar = document.getElementById('lbThumbBar');
  const wrap = document.getElementById('lbThumbs');
  if(!bar || !wrap) return;
  const n = galleryLbEntries.length;
  /* 무엇을 그렸는지 적어 둡니다 — 아래 markGalleryLbThumb 이 '다시 그릴
     필요가 있나'를 판단할 때, 원하는 것과 화면에 실제로 있는 것을 견줍니다. */
  lbThumbShownStart = lbThumbStart;
  lbThumbShownFor = galleryLbEntries;
  lbThumbShownN = n;
  /* 인라인 style 대신 클래스로 감춥니다 — 확대 상태(.lightbox.zoomed)에서도
     썸네일 줄을 CSS 로 접어야 하는데, 인라인 style 은 CSS 로 덮을 수 없습니다.
     칸이 하나라도 그 안에 여러 장이 들었으면(스택) 줄을 띄웁니다. */
  bar.classList.toggle('hide', n < 2 && galleryLbFlat.length < 2);
  if(bar.classList.contains('hide')){ wrap.innerHTML=''; return; }
  const paged = n > LB_THUMB_WINDOW;   // 넘길 것이 있을 때만 양 끝 화살표를 씁니다
  bar.classList.toggle('paged', paged);
  const end = paged ? lbThumbStart + LB_THUMB_WINDOW : n;
  const curE = lbCurEntryIdx(), curS = galleryLbFlat[galleryLbIndex] ? galleryLbFlat[galleryLbIndex].s : 0;
  wrap.innerHTML='';
  for(let i=lbThumbStart; i<end; i++){
    const entry = galleryLbEntries[i];
    if(entry === undefined) continue;
    const t=document.createElement('div');
    const stack = isStack(entry);
    t.className='lb-thumb'+(i===curE?' active':'')+(stack?' stack':'');
    t.dataset.e = i;
    /* 보고 있는 스택 칸에는 지금 보는 장을, 그 밖에는 대표(첫 장)를 보여줍니다 */
    const shown = stack ? (i===curE ? entry.images[curS] : entry.images[0]) : entry;
    applyThumbBg(t, photoSrc(shown), 64);   // .lb-thumb 는 64x64 고정
    if(stack){
      const tag=document.createElement('span');
      tag.className='lb-thumb-count'; tag.innerText='+'+(entry.images.length-1);
      t.appendChild(tag);
    }
    /* 보고 있는 스택 칸을 누르면 그 안이 작게 펼쳐지고, 거기서 고르면 그
       장으로 갑니다 — 이 칸은 이미 보고 있는 칸이라 '이동'할 데가 없습니다.
       나머지 칸은 예전대로 눌러서 그 칸으로 갑니다. */
    if(stack && i===curE){
      t.appendChild(buildLbThumbPop(entry, i));
      bindLbThumbPop(t);
    }else{
      t.addEventListener('click', ()=>{
        const at = galleryLbFlat.findIndex(f=> f.e===i);
        if(at>=0) jumpGalleryLightbox(at);
      });
    }
    wrap.appendChild(t);
  }
  const prev=document.getElementById('lbThumbPrev'), next=document.getElementById('lbThumbNext');
  if(prev) prev.disabled = !paged || lbThumbStart <= 0;
  if(next) next.disabled = !paged || lbThumbStart >= n - LB_THUMB_WINDOW;
}
/* 작은 묶음 판은 position:fixed 라 자리를 직접 넣어 줘야 합니다
   (썸네일 줄의 overflow 에 잘리지 않으려면 fixed 여야 합니다 — CSS 설명 참고).
   썸네일 바로 위, 가운데를 맞추되 화면 밖으로 나가지 않게 좌우를 붙듭니다. */
function openLbPop(t){
  const pop = t.querySelector('.lb-thumb-pop');
  if(!pop) return;
  t.classList.add('pop-open');           // 재려면 먼저 보이게 해야 합니다
  const r = t.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  const left = Math.max(8, Math.min(r.left + r.width/2 - w/2, window.innerWidth - w - 8));
  pop.style.left = left + 'px';
  pop.style.top  = Math.max(8, r.top - h - 10) + 'px';
}
function closeAllLbPops(){
  document.querySelectorAll('.lb-thumb.pop-open').forEach(t=> t.classList.remove('pop-open'));
}
/* 눌러서 펴고, 다른 데를 누르면 닫습니다.
   마우스를 올리면 펴지는 방식이었는데, 판까지 마우스를 옮기는 사이 칸을
   벗어나 닫혀 버려서 누르기가 어려웠습니다. 마우스가 없는 기기에서도 같은
   방식이라 따로 나눌 것이 없습니다. */
function bindLbThumbPop(t){
  t.addEventListener('click', (e)=>{
    if(e.target.closest('.lb-thumb-pop')) return;   // 판 안쪽(작은 사진)은 제 할 일이 있습니다
    e.stopPropagation();                            // 이 누름이 '바깥 누름'으로 되돌아오지 않게
    if(t.classList.contains('pop-open')) closeAllLbPops();
    else { closeAllLbPops(); openLbPop(t); }
  });
}
/* 판 바깥을 누르면 닫습니다. 판이나 그 칸 안쪽은 빼고 봅니다. */
document.addEventListener('click', (e)=>{
  if(!document.querySelector('.lb-thumb.pop-open')) return;
  if(e.target.closest && e.target.closest('.lb-thumb.pop-open')) return;
  closeAllLbPops();
});
function buildLbThumbPop(entry, entryIdx){
  const pop=document.createElement('div'); pop.className='lb-thumb-pop';
  entry.images.forEach((src,s)=>{
    const m=document.createElement('div');
    m.className='lb-pop-thumb'+(galleryLbFlat[galleryLbIndex] && galleryLbFlat[galleryLbIndex].s===s ? ' active':'');
    applyThumbBg(m, photoSrc(src), 44);
    m.addEventListener('click', (e)=>{
      e.stopPropagation();
      const at = galleryLbFlat.findIndex(f=> f.e===entryIdx && f.s===s);
      if(at>=0) jumpGalleryLightbox(at);
    });
    pop.appendChild(m);
  });
  return pop;
}
/* 사진이 바뀌면 줄도 그 칸이 가운데 오도록 따라옵니다.
   스택 칸은 보여주는 장이 바뀌므로 같은 칸에 머물러도 다시 그립니다. */
let lbThumbShownE = -1;      // 줄을 마지막으로 그렸을 때 활성이던 칸
let lbThumbShownStart = -1;  // 그때 줄 맨 앞에 있던 칸
let lbThumbShownFor = null;  // 그때의 칸 목록 (어느 폴더의 것인지)
let lbThumbShownN = -1;      // 그때의 칸 수
function markGalleryLbThumb(){
  const e = lbCurEntryIdx();
  const want = lbThumbWindow(e);
  const wrap0 = document.getElementById('lbThumbs');
  /* 줄을 다시 그려야 하는 경우: 창이 움직였거나, 스택 칸이 얽혀 있을 때입니다.
     스택 칸은 보여주는 장이 바뀌고 그 위에 뜨는 작은 묶음도 따라가야 하므로,
     같은 칸에 머물러도 다시 그려야 합니다. 낱장끼리 옮겨 다닐 때는 표시만
     바꾸면 됩니다 — 매번 다시 그리면 아홉 장을 헛되이 다시 만듭니다.

     견주는 대상은 '지금 화면에 그려져 있는 줄'이지 lbThumbStart 가 아닙니다.
     openGalleryLightbox / refreshGalleryLb 가 부르기 전에 lbThumbStart 를
     미리 채워 두는 바람에, 여기 오면 want 와 lbThumbStart 가 늘 같아서 —
     즉 '줄이 움직였나'를 판단할 근거 자체가 지워진 채로 — 같은 폴더에서
     사진을 다시 열면 줄이 앞서 보던 자리에 그대로 멈춰 있었습니다.
     (27칸 폴더에서 15번째 칸을 보다 닫고 1번째 칸을 열면 줄은 10~18 그대로.)

     칸 목록도 함께 봅니다. 다른 인물의 첫 칸을 열면 줄 시작이 둘 다 0 이라
     시작만으로는 같아 보이는데, 목록은 폴더의 배열 그 자체라 폴더가 다르면
     다른 배열입니다. 스택을 묶거나 풀어 칸 수만 달라진 경우는 길이로 잡습니다. */
  const heavy = want !== lbThumbShownStart
             || lbThumbShownFor !== galleryLbEntries
             || lbThumbShownN !== galleryLbEntries.length
             || isStack(galleryLbEntries[e])
             || isStack(galleryLbEntries[lbThumbShownE])
             || !wrap0 || !wrap0.children.length;
  lbThumbStart = want;
  if(heavy){ lbThumbShownE = e; renderGalleryLbThumbs(); }
  else {
    lbThumbShownE = e;
    wrap0.querySelectorAll('.lb-thumb').forEach(t=> t.classList.toggle('active', Number(t.dataset.e)===e));
  }
  const wrap = document.getElementById('lbThumbs');
  if(!wrap) return;
  centerLbThumb();
}
/* 줄이 화면보다 넓은 좁은 기기(폰)에서 지금 보는 칸을 줄 가운데로 끌어옵니다.
   데스크톱은 아홉 칸이 다 들어가(644px 줄에 640px) 스크롤할 것이 없으므로
   아무 일도 일어나지 않습니다 — 그래서 이 문제는 폰에서만 보였습니다.

   **크게보기가 열린 뒤에 불러야 합니다.** 예전에는 scrollIntoView 를
   markGalleryLbThumb 안에서만 불렀는데, openGalleryLightbox 는 줄을 다 그린
   **다음에** .open 을 붙입니다. 그 순간 크게보기는 아직 display:none 이라
   레이아웃이 없고, 스크롤은 조용히 아무 일도 안 합니다. 줄이 맨 앞(scrollLeft 0)에
   남아서, 15번째 사진으로 열면 11~15번만 보이고 지금 사진은 오른쪽 끝에 붙어
   있었습니다(393px 에서 가운데보다 122px 오른쪽). 사진을 넘길 때는 이미 열려
   있으므로 제대로 됐습니다 — 문제는 열 때만이었습니다.

   scrollIntoView 대신 scrollLeft 를 직접 계산하는 까닭: scrollIntoView 는 줄뿐
   아니라 바깥의 스크롤 상자까지 함께 움직일 수 있고, 줄에만 쓰면 되는 일입니다.
   브라우저가 범위 밖 값은 알아서 잘라 주므로 처음·끝 칸도 그대로 맞습니다. */
function centerLbThumb(){
  const wrap = document.getElementById('lbThumbs');
  if(!wrap || !wrap.clientWidth) return;          // 닫혀 있으면(레이아웃 없음) 할 수 없습니다
  if(wrap.scrollWidth <= wrap.clientWidth) return; // 다 들어가면 옮길 것이 없습니다
  const cur = wrap.querySelector('.lb-thumb.active');
  if(!cur) return;
  const wr = wrap.getBoundingClientRect(), cr = cur.getBoundingClientRect();
  wrap.scrollLeft = wrap.scrollLeft + (cr.left - wr.left) - (wr.width - cr.width) / 2;
}
/* 양 끝 화살표 — 보고 있는 사진은 그대로 두고 썸네일 줄만 아홉 칸씩 넘깁니다.
   그래서 다음에 사진을 넘길 때까지는 줄이 가운데로 되돌아오지 않습니다. */
function stepGalleryLbThumbs(dir){
  const n = galleryLbEntries.length;
  if(n <= LB_THUMB_WINDOW) return;
  const want = Math.max(0, Math.min(lbThumbStart + dir*LB_THUMB_WINDOW, n - LB_THUMB_WINDOW));
  if(want === lbThumbStart) return;
  lbThumbStart = want;
  renderGalleryLbThumbs();
  /* 폰에서는 줄이 아홉 칸보다 좁아 옆으로 스크롤됩니다. 새 아홉 칸을 그려도
     스크롤 자리는 그 전 그대로라, 넘긴 줄의 가운데쯤부터 보였습니다.
     넘긴 줄은 첫 칸부터 보이게 되돌립니다(데스크톱은 스크롤이 없어 영향 없음). */
  const wrap = document.getElementById('lbThumbs');
  if(wrap) wrap.scrollLeft = 0;
}
/* 썸네일 줄은 paintGalleryLightbox 안의 markGalleryLbThumb 이 그리므로
   여기서 따로 부르지 않습니다 (부르면 두 번 그립니다). */
function renderGalleryLightbox(){
  paintGalleryLightbox();
}
/* 옆으로 밀리며 바뀝니다 — 나가는 방향과 들어오는 방향이 반대여야
   '넘어갔다'는 느낌이 납니다. 사진 크기가 장마다 다르므로 칸을 고정하지 않고
   사진 자체를 움직입니다(칸을 고정하면 작은 사진이 큰 빈칸 안에 뜹니다). */
const LB_SLIDE_PX = 56;
const LB_OUT_MS = 150, LB_IN_MS = 210;
const LB_EASE = 'cubic-bezier(.4,0,.2,1)';
function slideGalleryLightbox(dir, commit){
  const el = document.getElementById('lightboxImg');
  if(lbAnimating) return;
  if(!el || !el.animate){ commit(); paintGalleryLightbox(); return; }
  lbAnimating = true;
  const out = el.animate(
    [{transform:'translateX(0)', opacity:1},
     {transform:`translateX(${-dir*LB_SLIDE_PX}px)`, opacity:0}],
    {duration:LB_OUT_MS, easing:LB_EASE, fill:'forwards'});
  /* 사진 교체를 애니메이션의 finish 이벤트에 맡기면 안 됩니다 — 그 이벤트는
     화면을 다시 그릴 때 함께 보내지는 것이라, 다른 탭에 가 있는 동안에는
     오지 않습니다. 그러면 사진이 반쯤 사라진 채로 영영 멈추고 다음 넘김도
     막힙니다. 눈에 보이는 효과와 상관없이 시간으로 이어붙입니다. */
  setTimeout(()=>{
    commit();
    paintGalleryLightbox();
    out.cancel();          // fill:forwards 로 붙잡아 둔 위치를 놓아줍니다
    const back = el.animate(
      [{transform:`translateX(${dir*LB_SLIDE_PX}px)`, opacity:0},
       {transform:'translateX(0)', opacity:1}],
      {duration:LB_IN_MS, easing:LB_EASE});
    /* 새로 만든 애니메이션은 첫 화면 그리기 때 시작 시각이 정해지는데,
       다른 탭에 가 있으면 그 순간이 오지 않아 첫 장면(안 보이는 상태)에
       머뭅니다. 시간이 지나면 무조건 걷어내 사진이 제자리로 돌아오게 합니다. */
    setTimeout(()=>{ back.cancel(); lbAnimating = false; }, LB_IN_MS);
  }, LB_OUT_MS);
}
/* ---- 스택 안에서 넘길 때 ----
   ▸ 를 누르면 보던 장이 카드를 던지듯 **왼쪽으로** 빠지고, 뒤에 깔려 있던
   장이 그 자리로 올라옵니다. ◂ 를 누르면 그 움직임을 그대로 되감습니다 —
   던져 나갔던 카드가 왼쪽에서 되돌아 들어오고, 보던 장은 뒤로 가라앉아
   깔린 카드가 됩니다.
   교체 시점을 애니메이션의 finish 에 맡기지 않는 것은 옆으로 미는 쪽과 같은
   이유입니다 — 다른 탭에 가 있으면 그 이벤트가 오지 않아 반쯤 사라진 채
   멈춥니다. 시간으로 이어붙입니다. */
const LB_DEAL_MS = 240;
const LB_DEAL_AWAY = 'translate(-42%,-10%) rotate(-12deg)';
function dealGalleryLightbox(commit){
  const el = document.getElementById('lightboxImg');
  const front = document.querySelector('#lbStackBack .lb-back-1');
  if(lbAnimating) return;
  if(!el || !el.animate || !front){ commit(); paintGalleryLightbox(); return; }
  lbAnimating = true;
  const away = el.animate(
    [{transform:'none', opacity:1},
     {transform:LB_DEAL_AWAY, opacity:0}],
    {duration:LB_DEAL_MS, easing:LB_EASE, fill:'forwards'});
  /* 맨 앞 뒤 카드가 놓여 있던 자리에서 사진 자리로 올라옵니다 */
  const rise = front.animate(
    [{transform:lbBackTf(1), filter:lbBackDim(1)},
     {transform:lbBackTf(0), filter:lbBackDim(0)}],
    {duration:LB_DEAL_MS, easing:LB_EASE, fill:'forwards'});
  /* 뒤에 깔려 있는 동안의 크기 — 뒤 카드는 지금 사진 칸 안에 들어가는 만큼만
     줄여 놓기 때문에, 가로로 긴 사진은 꽤 작아져 있습니다. 그대로 자리를
     바꾸면 그 순간 확 커지므로, 바뀐 뒤에 그 크기에서 제 크기로 키웁니다. */
  const fromW = front.offsetWidth;
  setTimeout(()=>{
    commit();
    away.cancel(); rise.cancel();
    /* 남은 카드들은 한 칸씩 앞으로 당겨집니다 — 그냥 다시 그리면 2번 카드가
       1번 자리로 순간이동해 딱딱해 보입니다. */
    lbBackAnim = 'up';
    paintGalleryLightbox();
    growLightboxFrom(fromW);
    lbAnimating = false;
  }, LB_DEAL_MS);
}
/* 뒤 카드 크기(fromW)에서 지금 사진의 제 크기로 부드럽게 커집니다.
   사진이 바뀌면 크기는 바로 알 수 없으므로(브라우저가 새 사진을 읽어야 합니다)
   다 읽은 뒤에 잽니다. 차이가 거의 없으면 아무것도 하지 않습니다 —
   세로 사진처럼 뒤에서도 크기가 비슷했던 경우에 괜히 움찔거리지 않게. */
const LB_GROW_MS = 220;
function growLightboxFrom(fromW){
  const el = document.getElementById('lightboxImg');
  if(!el || !el.animate || !fromW) return;
  const run = ()=>{
    const to = el.offsetWidth;
    if(!to) return;
    const s = fromW / to;
    if(Math.abs(s-1) < 0.03) return;
    const a = el.animate(
      [{transform:'scale('+s+')'}, {transform:'none'}],
      {duration:LB_GROW_MS, easing:LB_EASE, fill:'backwards'});
    setTimeout(()=>{ a.cancel(); }, LB_GROW_MS + 60);
  };
  if(el.complete && el.naturalWidth) run();
  else el.addEventListener('load', run, {once:true});
}
/* 되감기 — 먼저 사진을 바꿔 놓고, 새로 온 사진을 던져 나갔던 자리에서
   제자리로 되돌립니다. 방금까지 보던 장은 그 사이 맨 앞 뒤 카드가 되어
   있으므로, 제자리에서 뒤 카드 자리로 가라앉힙니다. */
function dealBackGalleryLightbox(commit){
  const el = document.getElementById('lightboxImg');
  if(lbAnimating) return;
  if(!el || !el.animate){ commit(); paintGalleryLightbox(); return; }
  lbAnimating = true;
  commit();
  /* 카드 뭉치는 한 칸씩 뒤로 밀립니다. 맨 앞 카드(방금까지 보던 사진)는
     사진 자리(d=0)에서 시작하므로 '가라앉는' 움직임이 저절로 됩니다. */
  lbBackAnim = 'down';
  paintGalleryLightbox();
  const back = el.animate(
    [{transform:LB_DEAL_AWAY, opacity:0},
     {transform:'none', opacity:1}],
    {duration:LB_DEAL_MS, easing:LB_EASE, fill:'backwards'});
  setTimeout(()=>{
    back.cancel();
    lbAnimating = false;
  }, LB_DEAL_MS);
}
function stepGalleryLightbox(dir){
  const next = galleryLbIndex + dir;
  if(next<0 || next>=galleryLbFlat.length) return;
  const cur = galleryLbFlat[galleryLbIndex], nx = galleryLbFlat[next];
  const sameStack = cur && nx && cur.e===nx.e;   // 같은 스택 안에서의 이동
  if(sameStack && dir>0) dealGalleryLightbox(()=>{ galleryLbIndex = next; });
  else if(sameStack)     dealBackGalleryLightbox(()=>{ galleryLbIndex = next; });
  else slideGalleryLightbox(dir, ()=>{ galleryLbIndex = next; });
}
function jumpGalleryLightbox(i){
  if(i===galleryLbIndex || i<0 || i>=galleryLbFlat.length) return;
  slideGalleryLightbox(i>galleryLbIndex ? 1 : -1, ()=>{ galleryLbIndex = i; });
}

let galleryPage = 1;
let draggedGalleryKey = null;
let draggedGalleryEl = null;
let galleryTransitioning = false;
/* 페이지 전환: HOME 페이지와 동일하게 두 페이지가 "동시에" 세로로 밀립니다.
   (사라진 뒤 나타나는 2단계 방식은 끊겨 보여서 한 번에 움직이도록 함) */
const GALLERY_EASE = 'cubic-bezier(.4,0,.2,1)';
const GALLERY_SLIDE_MS = 450;
/* PC 는 5열 x 3행 = 15장, 모바일은 3열 x 3행 = 9장.
   (CSS 의 .gallery-grid 열 개수와 반드시 짝을 맞춰야 합니다)
   iPhone SE 처럼 세로가 짧은 기기는 3행이 잘리므로 2행 = 6장으로 줄입니다.
   행 수는 CSS 에서 지정하지 않고 자동으로 늘어나므로 여기만 바꾸면 됩니다. */
const MOBILE_MQ = '(max-width:768px)';
const SHORT_MQ  = '(max-height:720px)';
function isMobileWidth(){ return window.matchMedia(MOBILE_MQ).matches; }

/* ---- 스크롤 막대를 잠깐만 보이게 ----
   막대는 CSS 에서 투명하게 두고, 지금 쓰고 있는 칸에만 .scroll-live 를 붙입니다.
   붙는 때는 두 가지 — 그 칸 위로 마우스가 들어왔을 때, 그리고 그 칸이 굴러갔을 때.
   붙일 때마다 5초 타이머를 다시 겁니다. 그래서 올려놓고 있는 동안에는 계속 보이고,
   떠난 뒤 5초가 지나면 사라집니다.

   **한 번에 한 칸만** 켭니다 — 칸이 겹쳐 있을 때 바깥 칸의 막대까지 같이 뜨면
   무엇을 굴리고 있는지 알 수 없습니다.
   scroll 은 거품이 일지 않으므로 캡처로 받습니다. */
const SCROLL_LIVE_MS = 5000;
/* 막대가 그려지는 띠의 폭 — 막대 자체는 6px 이고, 거기에 겨냥할 여유를 더했습니다.
   **칸 전체가 아니라 이 띠 안에 들어왔을 때만** 켭니다. 처음에는 칸 어디든 마우스가
   들어오면 켰는데, .main 은 패널 거의 전체라 패널 안에서 마우스를 움직이는 내내
   타이머가 다시 걸려 "5초보다 훨씬 오래 떠 있고, 막대에 올리지도 않았는데 보인다"가
   됐습니다(주인 지적). */
const SCROLL_EDGE_PX = 18;
let scrollLiveEl = null, scrollLiveTimer = 0;
/* 커서 아래에서 **실제로 굴러가는** 칸을 찾습니다 — 넘치지도 않는데 켜 두면
   있지도 않은 막대를 기다리게 됩니다. */
function scrollableFrom(node){
  let el = (node && node.nodeType === 3) ? node.parentElement : node;
  while(el && el.nodeType === 1){
    const overY = el.scrollHeight > el.clientHeight + 1;
    const overX = el.scrollWidth  > el.clientWidth  + 1;
    if(overY || overX){
      const cs = getComputedStyle(el);
      if((overY && /auto|scroll/.test(cs.overflowY)) || (overX && /auto|scroll/.test(cs.overflowX))) return el;
    }
    el = el.parentElement;
  }
  return null;
}
/* 화면을 옮기면 바로 끕니다. 그러지 않으면 막대가 보이는 채로 다른 글에
   들어갔을 때 남은 5초를 그 글에서 마저 세어, 올리지도 않은 막대가 떠 있습니다
   (주인 지적). .main 은 화면이 바뀌어도 같은 요소라 저절로 꺼지지 않습니다. */
function clearScrollLive(){
  clearTimeout(scrollLiveTimer);
  if(scrollLiveEl) scrollLiveEl.classList.remove('scroll-live');
  scrollLiveEl = null;
}
function markScrollLive(el){
  if(!el || !el.classList) return;
  if(scrollLiveEl && scrollLiveEl !== el) scrollLiveEl.classList.remove('scroll-live');
  scrollLiveEl = el;
  el.classList.add('scroll-live');
  clearTimeout(scrollLiveTimer);
  scrollLiveTimer = setTimeout(()=>{
    if(scrollLiveEl) scrollLiveEl.classList.remove('scroll-live');
    scrollLiveEl = null;
  }, SCROLL_LIVE_MS);
}
/* 커서가 그 칸의 막대 띠 위에 있는가 — 세로 막대는 오른쪽 가장자리, 가로 막대는
   아래 가장자리입니다. 막대는 DOM 마디가 아니라서 좌표로 볼 수밖에 없습니다. */
function overScrollEdge(el, x, y){
  const r = el.getBoundingClientRect();
  if(x < r.left || x > r.right || y < r.top || y > r.bottom) return false;
  const cs = getComputedStyle(el);
  if(el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(cs.overflowY)
     && x >= r.right - SCROLL_EDGE_PX) return true;
  if(el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(cs.overflowX)
     && y >= r.bottom - SCROLL_EDGE_PX) return true;
  return false;
}
/* pointerover 는 마디를 넘을 때만 오므로 띠 안인지 알 수 없습니다 — pointermove 를
   씁니다. 자주 오는 사건이라, 이미 켜져 있는 칸에 그대로 머무를 때는 타이머만
   다시 걸고 끝냅니다(그래야 올려놓고 있는 동안 계속 보입니다). */
document.addEventListener('pointermove', (e)=>{
  const el = scrollableFrom(e.target);
  if(el && overScrollEdge(el, e.clientX, e.clientY)) markScrollLive(el);
}, { passive: true });
/* **굴러갈 때는 켜지 않습니다.** 한때 scroll 을 캡처로 받아 함께 켰는데, 주인이
   "띠에 올렸을 때만" 으로 정리했습니다. 막대를 잡아 끄는 동안에도 커서는 띠 위에
   있으므로 pointermove 쪽이 계속 살려 둡니다 — 끌면서 커서를 띠에서 멀리 떼어
   놓으면 5초 뒤 사라지지만, 그 전에 손을 떼는 것이 보통입니다. */

/* ---- 쪽 번호 ----
   네 군데(PAIR 목록 · PAIR 안의 LOG · OC 목록 · ARCHIVE 목록)가 같은 줄을
   그리므로 한 함수로 모읍니다.

   좁은 화면에서는 번호를 다섯 개까지만 그리고, 지금 쪽을 가운데 두는 창을
   씌워 그 언저리만 보여 줍니다 — 스무 쪽짜리 목록이면 번호 스무 개가 한 줄에
   들어가지 않아 줄이 접히고 그 아래 내용이 통째로 밀려납니다.
   창은 양 끝에서 끝에 붙습니다(1~5 / 16~20), 그래서 개수는 늘 같습니다.
   PC 도 같은 창을 씁니다 — 열 개까지만. 글이 쌓일수록 번호가 끝도 없이
   늘어나서(주인 지적: ARCHIVE 가 스무두 쪽), 쪽 줄 하나가 본문만큼 길어졌습니다.
   열은 넣어도 PC 폭에서 줄이 접히지 않는 개수입니다. */
const PAGER_MAX_MOBILE = 5;
const PAGER_MAX_DESKTOP = 10;
function pagerRange(total, cur){
  const max = isMobileWidth() ? PAGER_MAX_MOBILE : PAGER_MAX_DESKTOP;
  if(total <= max) return [1, total];
  const half = Math.floor(max / 2);
  const from = Math.min(Math.max(cur - half, 1), total - max + 1);
  return [from, from + max - 1];
}
function pagerHtml(total, cur){
  const [from, to] = pagerRange(total, cur);
  let h = `<button class="log-pg-btn" data-pg="prev" ${cur===1?'disabled':''}>&lt;</button>`;
  for(let i=from;i<=to;i++){
    h += `<button class="log-pg-btn ${i===cur?'active':''}" data-pg="${i}">${i}</button>`;
  }
  h += `<button class="log-pg-btn" data-pg="next" ${cur===total?'disabled':''}>&gt;</button>`;
  return h;
}
function galleryPerPage(){
  if(!isMobileWidth()) return 15;
  return window.matchMedia(SHORT_MQ).matches ? 6 : 9;
}
function galleryTotalPages(folder){
  return Math.max(1, Math.ceil(folder.images.length / galleryPerPage()));
}
function animateGalleryPageChange(direction, applyChange){
  if(galleryTransitioning) return;
  galleryTransitioning = true;
  const grid = gq('.gallery-grid');
  const wrap = gq('.gallery-grid-wrap');

  // 나가는 페이지를 복제해 같은 자리에 겹쳐 둡니다
  const gridRect = grid.getBoundingClientRect();
  const wrapRect = wrap.getBoundingClientRect();
  const ghost = grid.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.className = 'gallery-grid gallery-grid-ghost';
  /* 90% 확대(.app-window zoom) 안이라 화면 px 를 uiScale 로 나눠 씁니다 — 안 나누면
     나가는 쪽이 90% 로 작아졌다가 사라졌습니다(주인 지적). */
  const zk = (typeof uiScale === 'function' ? uiScale() : 1) || 1;
  ghost.style.left  = (gridRect.left - wrapRect.left) / zk + 'px';
  ghost.style.top   = (gridRect.top  - wrapRect.top) / zk + 'px';
  /* **높이도 함께 못박아야 합니다.** 상세 화면의 격자는 줄을 1fr 세 개로
     나누고 남는 높이를 flex 로 받는데, 복제본은 position:absolute 라
     flex 도 1fr 도 기댈 곳이 없습니다. 폭만 주면 줄 높이가 내용까지
     쪼그라들어, 넘어가는 동안 나가는 쪽이 납작하게 눌려 보였습니다. */
  ghost.style.height = gridRect.height / zk + 'px';
  ghost.style.width = gridRect.width / zk + 'px';
  wrap.appendChild(ghost);

  applyChange();  // 새 페이지를 실제 그리드에 렌더

  /* PAIR 는 위아래로, OC 는 좌우로 밀립니다 —
     OC 창은 세로 스크롤을 프로필/갤러리/로그 페이지 넘김에 쓰기 때문입니다. */
  const horiz = !!(galleryHost && galleryHost.horizontal);
  const axis = horiz ? 'X' : 'Y';
  const dist = horiz
    ? Math.max(120, wrap.clientWidth  || gridRect.width / zk || 320)
    : Math.max(120, wrap.clientHeight || gridRect.height / zk || 320);
  grid.style.transition  = 'none';
  grid.style.transform   = `translate${axis}(${direction*dist}px)`;
  ghost.style.transition = 'none';
  ghost.style.transform  = `translate${axis}(0)`;
  void wrap.offsetWidth;  // 강제 리플로우로 트랜지션 재적용

  /* 넘어가는 두 장 사이에 틈을 둡니다(목록 폴더 넘김과 같은 28px) — 붙어 지나가면 사진이
     겹쳐 보였습니다. 움직이는 동안에만 드러나고, 멈춘 자리는 그대로입니다. */
  const GAP = 28;
  grid.style.transition  = 'none';
  grid.style.transform   = `translate${axis}(${direction*(dist+GAP)}px)`;
  void wrap.offsetWidth;
  const tr = `transform ${GALLERY_SLIDE_MS}ms ${GALLERY_EASE}`;
  grid.style.willChange  = 'transform';
  ghost.style.willChange = 'transform';
  grid.style.transition  = tr;
  ghost.style.transition = tr;
  grid.style.transform   = `translate${axis}(0)`;
  ghost.style.transform  = `translate${axis}(${direction*-(dist+GAP)}px)`;

  setTimeout(()=>{
    ghost.remove();
    grid.style.transition = '';
    grid.style.transform  = '';
    grid.style.willChange = '';   // 레이어를 풀어 이미지 선명도 회복
    galleryTransitioning = false;
  }, GALLERY_SLIDE_MS);
}
function renderGallery(p){
  if(!currentGalleryFolderId) currentGalleryFolderId = p.galleryFolders[0].id;
  renderGalleryFolderBar(p);

  const grid=gq('.gallery-grid'); grid.innerHTML='';
  const hint = gq('.gallery-scroll-hint:not(.up)');
  const hintUp = gq('.gallery-scroll-hint.up');
  const emptyMsg = gq('.gallery-empty-msg');
  const folder = getFolder(p, currentGalleryFolderId);

  /* 이미지 수와 무관하게 격자 크기를 일정하게 유지하는 빈 자리.
     덕분에 첫 이미지는 항상 좌상단 같은 위치에서 시작합니다. */
  const fillSlots = (count)=>{
    for(let i=0;i<count;i++){
      const slot=document.createElement('div');
      slot.className='gallery-slot';
      grid.appendChild(slot);
    }
  };

  /* 잠긴 비밀 폴더는 썸네일을 아예 그리지 않는다.
     (폴더 탭을 거치지 않고 들어오는 경로가 있어 여기서도 막는다) */
  const locked = gq('.gallery-locked');
  if(folderLocked(folder)){
    fillSlots(galleryPerPage());
    if(emptyMsg) emptyMsg.style.display='none';
    if(locked) locked.style.display='flex';
    setGalleryHint(hint, false);
    setGalleryHint(hintUp, false);
    return;
  }
  if(locked) locked.style.display='none';

  if(!folder || folder.images.length===0){
    fillSlots(galleryPerPage());
    if(emptyMsg) emptyMsg.style.display='block';
    setGalleryHint(hint, false);
    setGalleryHint(hintUp, false);
    return;
  }
  if(emptyMsg) emptyMsg.style.display='none';

  const perPage=galleryPerPage();
  const totalPages=galleryTotalPages(folder);
  if(galleryPage>totalPages) galleryPage=totalPages;
  if(galleryPage<1) galleryPage=1;
  const start=(galleryPage-1)*perPage;
  const pageImages = folder.images.slice(start, start+perPage);

  pageImages.forEach((entry, i)=>{
    const idx = start+i;
    const key = folder.id+'::'+idx;
    const src = entryCover(entry);
    const el=document.createElement('div');
    /* 흐림 폴더라도 **고르는 동안에는 선명하게** 둡니다 — 뭐가 뭔지 보이지
       않으면 고를 수가 없습니다(주인 지적). 선택 모드를 켜고 끌 때
       renderGallery 가 다시 불리므로, 끌 때 저절로 다시 흐려집니다. */
    const blurNow = folder.blur && !gallerySelectMode;
    el.className='gallery-thumb'+(blurNow?' blurred':'')+(isStack(entry)?' stacked':'');
    // 이미지는 안쪽 레이어에 — 블러가 보더까지 번지지 않게, 선택 체크 표시도 선명하게 유지
    const img=document.createElement('div');
    img.className='gt-img';
    img.style.backgroundImage=`url('${imgUrl(src)}')`;
    applyThumbBg(img, src, 128);   // 실측 박스 123.6px
    el.appendChild(img);
    /* 몇 장이 더 있는지 — 흐림 폴더에서도 이 숫자는 선명하게 둡니다.
       흐림은 안쪽 .gt-img 에만 걸려 있어서 형제로 두면 저절로 그렇게 됩니다. */
    if(isStack(entry)){
      const tag=document.createElement('span');
      tag.className='gt-stack-count';
      tag.innerText='+'+(entry.images.length-1);
      el.appendChild(tag);
    }
    el.dataset.key = key;
    if(gallerySelectMode){
      const checked = gallerySelectedIdx.has(key);
      const chk=document.createElement('div'); chk.className='gallery-check'+(checked?' checked':''); chk.innerText=checked?'✓':'';
      el.appendChild(chk);
      el.addEventListener('click', ()=>{
        if(gallerySelectedIdx.has(key)) gallerySelectedIdx.delete(key); else gallerySelectedIdx.add(key);
        /* 고른 개수를 여기서 갱신합니다. 예전에는 선택 모드를 켜고 끌 때만
           불러서, 사진을 골라도 '몇 개 선택됨'이 뜨지 않았습니다.
           묶기 단추를 누를 수 있는지도 이 개수로 정해집니다. */
        updateGallerySelectCount();
        renderGallery(p);
      });
      if(isLoggedIn){
        el.draggable = true;
        el.addEventListener('dragstart', ()=>{
          draggedGalleryKey = key; draggedGalleryEl = el; el.classList.add('dragging');
          galleryDragPageMoved = false;
          galleryDropHandled = false;
          // 여러 장을 선택해 둔 경우 함께 옮긴다 (드래그 시작 시점으로 고정)
          galleryDragSrcKeys = gallerySelectedIdx.size>0 ? Array.from(gallerySelectedIdx) : [key];
          // 드래그 중에만 화살표가 드롭을 받도록(평소에는 pointer-events:none)
          document.body.classList.add('gallery-dragging');
        });
        el.addEventListener('dragend', async ()=>{
          el.classList.remove('dragging');
          document.body.classList.remove('gallery-dragging');
          document.querySelectorAll('.gallery-scroll-hint.drop-target')
            .forEach(h=> h.classList.remove('drop-target'));
          /* 화살표로 다른 페이지를 거쳐 왔으면, 화면(DOM)에 놓인 자리를 그대로 반영한다 */
          if(galleryDragPageMoved){ await finishGalleryDrag(); return; }
          /* 폴더 탭에 놓아 이미 다른 폴더로 옮겨간 경우에는 여기서 손대면 안 된다.
             drop 이 dragend 보다 먼저 오지만 저장을 기다리는 중이라 화면은 아직
             옛 배치 그대로다. 그걸 순서 바꾸기로 착각해 되쓰면 옮겨간 자리에
             undefined 가 채워져 빈 썸네일이 남는다. */
          if(galleryDropHandled){
            galleryDropHandled=false;
            galleryDragSrcKeys=null;
            draggedGalleryKey=null; draggedGalleryEl=null;
            return;
          }
          galleryDragSrcKeys=null;
          if(draggedGalleryEl){
            /* 화면에는 현재 페이지 몫만 그려져 있습니다.
               전체 배열을 DOM 순서로 덮어쓰면 다른 페이지 이미지가 사라지므로,
               현재 페이지가 차지하는 구간만 잘라서 그 안에서만 순서를 바꿉니다. */
            const domKeys = Array.from(grid.querySelectorAll('.gallery-thumb')).map(x=>x.dataset.key);
            const stillSameFolder = domKeys.every(k=> k.split('::')[0]===folder.id);
            const pageIdx = domKeys.map(k=> Number(k.split('::')[1]));
            const sameSet = pageIdx.length === pageImages.length
              && pageIdx.every(i=> i>=start && i<start+pageImages.length);
            const reordered = pageIdx.map(i=> folder.images[i]);
            /* 배열이 그새 줄어들어 빈 칸이 섞였으면 되쓰지 않는다.
               스택(덩어리)과 제목 붙은 사진도 정상적인 칸이므로 '글자인지'가
               아니라 '빈 칸이 아닌지'로 가립니다 — 예전 검사대로 두면 그런 칸이
               낀 페이지는 순서를 바꿔도 조용히 저장되지 않습니다. */
            if(stillSameFolder && sameSet && reordered.every(v=> isStack(v) || !!photoSrc(v))){
              folder.images.splice(start, reordered.length, ...reordered);
              await gallerySave();
            }
          }
          draggedGalleryKey=null; draggedGalleryEl=null;
          renderGallery(p);
        });
      }
    }else{
      el.addEventListener('click', ()=>{
        /* 터치 기기에는 hover 가 없습니다. 흐린 폴더는 첫 탭에서 선명해지고
           두 번째 탭에서 원본이 열립니다 — 마우스로 올려보고 누르던 흐름과 같습니다. */
        if(folder.blur && !el.classList.contains('revealed')
           && !window.matchMedia('(hover:hover)').matches){
          el.classList.add('revealed');
          return;
        }
        /* 폴더의 칸 목록을 그대로(복사하지 않고) 넘깁니다 —
           스택 편집이 이 배열을 직접 고쳐야 하기 때문입니다. */
        openGalleryLightbox(folder.images, idx, 0, folder);
      });
    }
    grid.appendChild(el);
  });

  grid.querySelectorAll('.gallery-thumb').forEach(el=>{
    el.addEventListener('dragover', (e)=>{
      e.preventDefault();
      if(!draggedGalleryEl || draggedGalleryEl===el) return;
      const rects = flipCapture(grid, '.gallery-thumb');
      const rect = el.getBoundingClientRect();
      const before = (e.clientX - rect.left) < rect.width/2;
      grid.insertBefore(draggedGalleryEl, before?el:el.nextSibling);
      flipPlay(rects);
    });
  });

  // 마지막 페이지처럼 이미지가 덜 찬 경우에도 격자 높이를 유지
  fillSlots(perPage - pageImages.length);

  // 화살표는 항상 두고, 넘길 페이지가 없는 방향만 비활성(회색·애니메이션 없음)으로
  setGalleryHint(hint,   totalPages>1 && galleryPage<totalPages);
  setGalleryHint(hintUp, totalPages>1 && galleryPage>1);
}
function setGalleryHint(el, active){
  if(!el) return;
  el.style.display='block';
  el.classList.toggle('disabled', !active);
}

/* ------------------------------------------------------------
   선택 모드에서 이미지를 화살표로 끌고 가 다른 페이지로 옮기기
   ------------------------------------------------------------
   화살표 위에 잠깐 머무르면 그 방향 페이지로 "화면만" 넘깁니다.
   데이터는 그대로 두고, 끌고 있던 이미지를 새 페이지 격자에 끼워 넣어
   같은 페이지에서 순서를 바꾸는 것과 똑같이 원하는 자리에 놓을 수 있습니다.
   실제 배열 변경은 드롭이 끝나는 시점(dragend)에 한 번만 합니다.
   ------------------------------------------------------------ */
let galleryDragSrcKeys = null;   // 드래그 시작 시점의 이동 대상 키들
let galleryDragPageMoved = false;
/* 폴더 탭이 드롭을 처리했는지 — dragend 의 순서 바꾸기가 겹치지 않게 */
let galleryDropHandled = false;
const HINT_DWELL_MS = 450;

/* 화면만 목표 페이지로 넘기고, 끌고 있던 이미지를 그 격자에 넣어준다 */
function flipGalleryPageDuringDrag(dir){
  if(!draggedGalleryKey) return false;
  if(galleryTransitioning) return false;
  const p = galleryPost(); if(!p) return false;
  const folder = getFolder(p, currentGalleryFolderId); if(!folder) return false;
  const targetPage = galleryPage + dir;
  if(targetPage < 1 || targetPage > galleryTotalPages(folder)) return false;

  // 휠로 넘길 때와 똑같은 세로 스와이프 효과로 넘긴다
  animateGalleryPageChange(dir, ()=>{
    galleryPage = targetPage;
    galleryDragPageMoved = true;
    renderGallery(p);                  // 데이터는 건드리지 않음
    attachDraggedThumbToGrid(folder);
  });
  return true;
}

/* 끌고 있던 썸네일을 현재 격자에 다시 만들어 붙인다(이동 중 표시용) */
function attachDraggedThumbToGrid(folder){
  const grid = gq('.gallery-grid');
  if(!grid || !draggedGalleryKey) return;
  const idx = Number(draggedGalleryKey.split('::')[1]);
  const entry = folder.images[idx];
  if(entry === undefined) return;
  /* 대표 사진을 씁니다 — 칸이 스택이거나 제목이 붙어 있으면 칸 자체는
     덩어리라 그대로 주소로 쓸 수 없습니다. */
  const src = entryCover(entry);

  // 빈 자리를 하나 빼서 격자 높이가 그대로 유지되게 한다
  const slot = grid.querySelector('.gallery-slot');
  if(slot) slot.remove();

  const el = document.createElement('div');
  el.className = 'gallery-thumb dragging' + ((folder.blur && !gallerySelectMode) ? ' blurred' : '');
  el.dataset.key = draggedGalleryKey;
  const img = document.createElement('div');
  img.className = 'gt-img';
  img.style.backgroundImage = `url('${imgUrl(src)}')`;
  applyThumbBg(img, src, 128);
  el.appendChild(img);
  // 원본 썸네일은 페이지가 넘어가면서 사라지므로, 이 대역 요소에도 종료 처리를 붙여둔다
  el.addEventListener('dragend', ()=> finishGalleryDrag());
  grid.appendChild(el);
  draggedGalleryEl = el;
}

/* 드래그 종료 처리 — drop / dragend 중 먼저 오는 쪽에서 한 번만 확정한다.
   (페이지를 넘기면 원본 요소가 DOM 에서 사라져 dragend 가 오지 않을 수 있다) */
let galleryDragCommitting = false;
async function finishGalleryDrag(){
  if(galleryDragCommitting || !galleryDragPageMoved) return;
  galleryDragCommitting = true;
  const p = galleryPost();
  const folder = p ? getFolder(p, currentGalleryFolderId) : null;
  try{
    if(p && folder) await commitCrossPageDrag(p, folder);
  }finally{
    galleryDragPageMoved = false;
    galleryDragSrcKeys = null;
    gallerySelectedIdx.clear();
    draggedGalleryKey = null; draggedGalleryEl = null;
    document.body.classList.remove('gallery-dragging');
    document.querySelectorAll('.gallery-scroll-hint.drop-target')
      .forEach(h=> h.classList.remove('drop-target'));
    galleryDragCommitting = false;
    if(p) renderGallery(p);
  }
}

/* 드롭이 끝났을 때: 화면(DOM) 순서를 그대로 배열에 반영한다.
   다른 페이지에서 끌고 온 이미지는 DOM 에 놓인 그 자리에 들어간다. */
async function commitCrossPageDrag(p, folder){
  const grid = gq('.gallery-grid');
  const perPage = galleryPerPage();
  const order = Array.from(grid.querySelectorAll('.gallery-thumb')).map(el=> el.dataset.key);

  const movingKeys = new Set(galleryDragSrcKeys || [draggedGalleryKey]);
  const movingIdx = [...new Set(
    [...movingKeys].map(k=> String(k).split('::')).filter(([fid])=> fid===folder.id).map(([,i])=> Number(i))
  )].filter(i=> Number.isInteger(i) && i>=0 && i<folder.images.length).sort((a,b)=> a-b);
  if(!movingIdx.length) return false;

  const movingImgs = movingIdx.map(i=> folder.images[i]);
  const movingSet = new Set(movingIdx);

  // 화면에 보이는 페이지를 DOM 순서대로 다시 구성 (이동 대상은 그 자리에 통째로)
  const pageImgs = [];
  let placed = false;
  order.forEach(k=>{
    if(movingKeys.has(k)){
      if(!placed){ pageImgs.push(...movingImgs); placed = true; }
      return;
    }
    const i = Number(String(k).split('::')[1]);
    if(!movingSet.has(i) && folder.images[i] !== undefined) pageImgs.push(folder.images[i]);
  });
  if(!placed) pageImgs.push(...movingImgs);   // 화살표만 누르고 놓은 경우 등

  const rest = folder.images.filter((_,i)=> !movingSet.has(i));
  const pageStart = (galleryPage-1)*perPage;
  const movedBefore = movingIdx.filter(i=> i < pageStart).length;
  const startRest = Math.max(0, Math.min(rest.length, pageStart - movedBefore));
  const existingCount = pageImgs.length - movingImgs.length;

  rest.splice(startRest, existingCount, ...pageImgs);
  folder.images = rest;

  await gallerySave();
  return true;
}

function initGalleryPageDrop(host){
  const root = host.root;
  const bind = (el, dir)=>{
    if(!el) return;
    const use = ()=>{ galleryHost = host; };
    let dwell = null;
    const clear = ()=>{ if(dwell){ clearTimeout(dwell); dwell=null; } el.classList.remove('drop-target'); };
    el.addEventListener('dragover', (e)=>{
      if(!draggedGalleryKey || el.classList.contains('disabled')) return;
      e.preventDefault();
      use();
      el.classList.add('drop-target');
      if(!dwell) dwell = setTimeout(()=>{ dwell=null; clear(); flipGalleryPageDuringDrag(dir); }, HINT_DWELL_MS);
    });
    el.addEventListener('dragleave', clear);
    // 화살표 위에서 그냥 놓으면 페이지만 넘기고, 위치는 사용자가 이어서 정한다
    el.addEventListener('drop', (e)=>{
      if(!draggedGalleryKey || el.classList.contains('disabled')) return;
      e.preventDefault();
      use();
      clear();
      flipGalleryPageDuringDrag(dir);
    });
  };
  bind(root.querySelector('.gallery-scroll-hint:not(.up)'), 1);
  bind(root.querySelector('.gallery-scroll-hint.up'), -1);

  /* 격자 안에서 놓았을 때 확정 — 원본 요소가 사라져 dragend 가 오지 않는 경우를 대비 */
  const wrap = root.querySelector('.gallery-grid-wrap');
  if(wrap) wrap.addEventListener('drop', (e)=>{
    if(!galleryDragPageMoved) return;
    e.preventDefault();
    galleryHost = host;
    finishGalleryDrag();
  });
}
/* 고른 칸에 든 사진이 모두 몇 장인지 — 스택은 칸 하나라도 안에 든 만큼 셉니다.
   지우기 확인 문구와 '몇 개 선택됨'이 이 셈을 씁니다(낱장 하나 + 세 장짜리
   스택 하나를 골랐으면 4장). */
function selectedPhotoCount(){
  const p = galleryPost();
  if(!p) return gallerySelectedIdx.size;
  let n = 0;
  gallerySelectedIdx.forEach(key=>{
    const [folderId, idxStr] = key.split('::');
    const folder = getFolder(p, folderId);
    const entry = folder && folder.images[Number(idxStr)];
    n += entry === undefined ? 0 : entryCount(entry);
  });
  return n;
}
function updateGallerySelectCount(){
  const info=gq('.gallery-select-info');
  if(gallerySelectedIdx.size>0){ info.style.display='block'; info.innerText=`${selectedPhotoCount()}개 선택됨`; }
  else{ info.style.display='none'; }
  /* 묶을 것이 두 칸은 돼야 누를 수 있습니다 */
  const stackBtn = gq('.gallery-select-stack');
  if(stackBtn) stackBtn.disabled = gallerySelectedIdx.size < 2;
}
/* ---- 갤러리 조각 하나에 조작을 붙입니다 (PAIR 상세 / OC 상세가 각각 한 번씩) ---- */
function initGalleryRoot(host){
  const root = host.root;
  if(!root) return;
  const use = ()=>{ galleryHost = host; };   // 어느 창인지 확정하고 시작

  const selBtn = root.querySelector('.gallery-select-toggle');
  const delBtn = root.querySelector('.gallery-select-delete');
  const stackBtn = root.querySelector('.gallery-select-stack');
  const addBtn = root.querySelector('.gallery-add');
  const unlockBtn = root.querySelector('.gallery-unlock-btn');

  if(selBtn) selBtn.addEventListener('click', ()=>{
    use();
    gallerySelectMode = !gallerySelectMode;
    gallerySelectedIdx.clear();
    selBtn.innerHTML = gallerySelectMode ? GF_ICON_CLOSE : GF_ICON_CHECK;
    selBtn.classList.toggle('active', gallerySelectMode);
    const on = (gallerySelectMode && isLoggedIn) ? 'flex' : 'none';
    if(delBtn) delBtn.style.display = on;
    if(stackBtn) stackBtn.style.display = on;
    updateGallerySelectCount();
    renderGallery(galleryPost());
  });

  /* ---- 묶기 ----
     고른 칸들을 스택 하나로 만듭니다. 폴더를 옮기면 고른 것이 지워지므로
     여기 모인 칸은 언제나 같은 폴더입니다.
     이미 스택인 칸이 섞여 있으면 그 안의 사진이 먼저, 낱장이 그 뒤에 붙습니다
     — '있던 스택 맨 뒤에 낱장을 넣는다'가 그대로 됩니다. 스택 여러 개를 고르면
     앞 칸의 스택부터 차례로 이어 붙습니다. 스택 안에 스택은 만들지 않습니다.
     새 스택은 고른 것 중 맨 앞 칸 자리에 놓입니다. */
  if(stackBtn) stackBtn.addEventListener('click', async ()=>{
    use();
    if(gallerySelectedIdx.size < 2) return;
    const p = galleryPost();
    const keys = Array.from(gallerySelectedIdx);
    const folder = getFolder(p, keys[0].split('::')[0]);
    if(!folder) return;
    const idxs = keys.map(k=> Number(k.split('::')[1]))
                     .filter(i=> folder.images[i] !== undefined)
                     .sort((a,b)=> a-b);
    if(idxs.length < 2) return;
    const stacked = [], loose = [];
    idxs.forEach(i=>{
      const v = folder.images[i];
      if(isStack(v)) stacked.push(...v.images); else loose.push(v);
    });
    const at = idxs[0];
    for(let n=idxs.length-1; n>=0; n--) folder.images.splice(idxs[n], 1);
    folder.images.splice(at, 0, { images: stacked.concat(loose) });
    await gallerySave();
    gallerySelectedIdx.clear();
    updateGallerySelectCount();
    renderGallery(p);
  });

  if(delBtn) delBtn.addEventListener('click', async ()=>{
    use();
    if(gallerySelectedIdx.size===0) return;
    if(!await siteConfirm(`선택한 ${selectedPhotoCount()}장의 이미지를 삭제할까요?`)) return;
    const p = galleryPost();
    const bySrc = [];
    gallerySelectedIdx.forEach(key=>{
      const [folderId, idxStr] = key.split('::');
      const folder = getFolder(p, folderId);
      if(folder) bySrc.push({ folder, idx:Number(idxStr) });
    });
    bySrc.sort((a,b)=> b.idx-a.idx);
    bySrc.forEach(({folder, idx})=>{ folder.images.splice(idx,1); });
    await gallerySave();
    gallerySelectedIdx.clear();
    updateGallerySelectCount();
    renderGallery(p);
  });

  /* + 버튼과 바깥에서 끌어다 놓기가 같은 방식으로 이미지를 추가합니다 */
  const addGalleryFiles = async (fileList)=>{
    const files = Array.from(fileList||[]).filter(f=> f.type.startsWith('image/'));
    if(!files.length) return;
    const p=galleryPost();
    const folder = getFolder(p, currentGalleryFolderId) || p.galleryFolders[0];
    // 고른 순서대로 넣습니다 (한 장씩 줄여 담아야 메모리가 덜 튑니다)
    for(const f of files){
      const url=await fileToDataUrl(f);
      folder.images.push(url);
    }
    await gallerySave(); renderGallery(p);
  };

  if(addBtn) addBtn.addEventListener('click', ()=>{
    use();
    if(!isLoggedIn) return;
    const input=document.createElement('input');
    input.type='file'; input.accept='image/*'; input.multiple = true;
    input.addEventListener('change', ()=> addGalleryFiles(input.files));
    input.click();
  });

  if(unlockBtn) unlockBtn.addEventListener('click', ()=>{
    use();
    const p=galleryPost(); if(!p) return;
    const f=getFolder(p, currentGalleryFolderId); if(!f) return;
    openFolderUnlock(f, ()=> renderGallery(p));
  });

  /* 페이지 넘기기.
     PAIR 는 세로(휠/위아래 스와이프), OC 는 가로입니다 —
     OC 창은 세로 스크롤을 프로필/갤러리/로그 페이지 넘김에 쓰기 때문입니다. */
  const wrap = root.querySelector('.gallery-grid-wrap');
  const next = root.querySelector('.gallery-scroll-hint:not(.up)');
  const prev = root.querySelector('.gallery-scroll-hint.up');

  const step = (dir)=>{ use(); galleryStepPage(dir); };
  if(next) next.addEventListener('click', ()=>{ if(!next.classList.contains('disabled')) step(1); });
  if(prev) prev.addEventListener('click', ()=>{ if(!prev.classList.contains('disabled')) step(-1); });

  /* 다른 창(탐색기 등)에서 이미지를 끌어다 놓아도 + 버튼과 같이 추가됩니다.
     이미지 순서 바꾸기 드래그(내부, dataTransfer 에 파일이 없음)와는
     dataTransfer.types 로 구분합니다 — 놓지 않으면 브라우저가 파일을
     새 페이지로 열어버리므로 dragover 에서도 preventDefault 가 필요합니다. */
  if(wrap){
    const isFileDrag = (e)=> e.dataTransfer && Array.from(e.dataTransfer.types||[]).includes('Files');
    wrap.addEventListener('dragover', (e)=>{
      if(!isLoggedIn || !isFileDrag(e)) return;
      e.preventDefault();
      wrap.classList.add('gallery-file-dragover');
    });
    wrap.addEventListener('dragleave', (e)=>{
      if(e.target===wrap) wrap.classList.remove('gallery-file-dragover');
    });
    wrap.addEventListener('drop', (e)=>{
      if(!isLoggedIn || !isFileDrag(e)) return;
      e.preventDefault();
      wrap.classList.remove('gallery-file-dragover');
      use();
      addGalleryFiles(e.dataTransfer.files);
    });
  }

  if(wrap){
    /* 세로 휠은 PAIR 갤러리에서만 씁니다 — OC 창은 세로를 장 넘김에 쓰거든요.
       가로 휠(트랙패드 좌우 / 마우스는 Shift+휠)은 양쪽 다 받습니다. */
    wrap.addEventListener('wheel', (e)=>{
      const dx = wheelDeltaX(e);
      if(dx){ markOcHandled(e); step(dx>0 ? 1 : -1); return; }
      if(!host.horizontal && Math.abs(e.deltaY) >= 4) step(e.deltaY>0 ? 1 : -1);
    }, {passive:true});
  }

  /* 손가락 스와이프 — 넘기는 방향에 맞춰 가로/세로를 봅니다 */
  if(wrap){
    let x0=null, y0=0;
    wrap.addEventListener('touchstart', (e)=>{
      if(e.touches.length!==1 || document.body.classList.contains('dragging-now')){ x0=null; return; }
      x0=e.touches[0].clientX; y0=e.touches[0].clientY;
    }, {passive:true});
    wrap.addEventListener('touchend', (e)=>{
      if(x0===null) return;
      const dx=e.changedTouches[0].clientX-x0, dy=e.changedTouches[0].clientY-y0;
      x0=null;
      if(document.body.classList.contains('dragging-now')) return;
      if(host.horizontal){
        if(Math.abs(dx)<45 || Math.abs(dx)<Math.abs(dy)) return;
        step(dx<0 ? 1 : -1);
      }else{
        if(Math.abs(dy)<45 || Math.abs(dy)<Math.abs(dx)) return;
        step(dy<0 ? 1 : -1);
      }
    }, {passive:true});
  }

  initGalleryPageDrop(host);
}
/* 바깥(검은 바탕)이나 사진 줄의 빈 자리를 누르면 닫습니다 —
   썸네일·화살표·사진 자체는 각자 할 일이 있으므로 제외합니다. */
document.getElementById('lightbox').addEventListener('click', (e)=>{
  if(e.target.id==='lightbox' || e.target.id==='lbStage' || e.target.classList.contains('lb-row')){
    document.getElementById('lightbox').classList.remove('open');
    closeStackEdit();   // 크게보기를 닫으면 그 위의 스택 편집 판도 함께 닫습니다
  }
});
document.getElementById('lbPrev').addEventListener('click', (e)=>{ e.stopPropagation(); stepGalleryLightbox(-1); });
document.getElementById('lbNext').addEventListener('click', (e)=>{ e.stopPropagation(); stepGalleryLightbox(1); });
/* 확대 — 썸네일 줄을 접고 사진이 화면을 꽉 채웁니다. 한 번 더 누르면 돌아옵니다. */
document.getElementById('lbZoom').addEventListener('click', (e)=>{
  e.stopPropagation();
  const lb = document.getElementById('lightbox');
  const on = lb.classList.toggle('zoomed');
  e.currentTarget.title = on ? '원래 크기' : '확대';
});
document.getElementById('lbThumbPrev').addEventListener('click', (e)=>{ e.stopPropagation(); stepGalleryLbThumbs(-1); });
document.getElementById('lbThumbNext').addEventListener('click', (e)=>{ e.stopPropagation(); stepGalleryLbThumbs(1); });

/* ============================================================
   스택 편집 (편집 모드 전용)
   ------------------------------------------------------------
   크게보기 위에 덮이는 판입니다. 스택 안의 사진을 정사각 격자로 늘어놓고
   끌어서 순서를 바꾸며, 한 장씩 빼거나 묶음을 통째로 풀 수 있습니다.
   순서를 바꾸면 첫 장이 바뀌므로 격자의 대표 사진도 함께 바뀝니다.
   끌기는 여느 자리와 같은 HTML5 방식이라 손가락으로도 (길게 눌러) 됩니다.
   ============================================================ */
let seDragEl = null;
function stackEditTarget(){
  if(!isLoggedIn || !galleryLbFolder) return null;
  const e = lbCurEntryIdx();
  const entry = galleryLbEntries[e];
  return isStack(entry) ? { e, entry } : null;
}
function openStackEdit(){
  if(!stackEditTarget()) return;
  document.getElementById('stackEdit').classList.add('open');
  renderStackEdit();
}
function closeStackEdit(){
  const el = document.getElementById('stackEdit');
  if(!el) return;
  el.classList.remove('open');
  const grid = document.getElementById('seGrid');
  if(grid) grid.innerHTML='';   // 닫힌 판에 지난 스택이 남아 있지 않게
}
function renderStackEdit(){
  const grid = document.getElementById('seGrid');
  const t = stackEditTarget();
  if(!grid) return;
  if(!t){ closeStackEdit(); return; }
  grid.innerHTML='';
  t.entry.images.forEach((src, s)=>{
    const cell=document.createElement('div');
    cell.className='se-cell';
    cell.draggable = true;
    cell.dataset.s = s;
    /* 이 칸이 들고 있는 사진 자체를 붙여 둡니다. 순서를 저장할 때 자리 번호가
       아니라 이것을 읽습니다 — 번호로 맞추면 그 사이 판이 다시 그려졌을 때
       같은 번호가 두 번 나와 사진이 복제됩니다. */
    cell._src = src;
    const img=document.createElement('div');
    img.className='se-img';
    applyThumbBg(img, photoSrc(src), 96);
    cell.appendChild(img);
    const x=document.createElement('div'); x.className='se-x'; x.innerText='✕';
    cell.appendChild(x);
    cell.addEventListener('click', ()=> removeFromStack(Number(cell.dataset.s)));
    cell.addEventListener('dragstart', ()=>{ seDragEl=cell; cell.classList.add('dragging'); });
    cell.addEventListener('dragover', (e)=>{
      e.preventDefault();
      if(!seDragEl || seDragEl===cell) return;
      /* 끌던 칸이 그새 판이 다시 그려지며 떨어져 나갔으면 손을 뗍니다.
         그대로 insertBefore 하면 떨어져 나간 낡은 칸이 되살아나 붙어서
         칸이 한 개 늘고, 그 상태로 저장하면 사진이 복제됩니다. */
      if(seDragEl.parentNode !== grid) return;
      const rects = flipCapture(grid, '.se-cell');
      const r = cell.getBoundingClientRect();
      const before = (e.clientX - r.left) < r.width/2;
      grid.insertBefore(seDragEl, before?cell:cell.nextSibling);
      flipPlay(rects);
    });
    cell.addEventListener('dragend', async ()=>{
      cell.classList.remove('dragging');
      if(!seDragEl){ return; }
      seDragEl = null;
      /* 끌어 놓은 뒤의 화면 순서를 그대로 스택에 옮겨 적습니다.
         원본 배열을 직접 고치므로 대표 사진(첫 장)도 함께 바뀝니다.
         자리 번호가 아니라 칸이 들고 있는 사진(_src)을 읽습니다. */
      const cur = stackEditTarget();
      if(!cur) return;
      const before = cur.entry.images;
      const moved = Array.from(grid.querySelectorAll('.se-cell')).map(c=> c._src);
      /* 자리만 바뀐 것이 맞는지 확인하고 저장합니다 — 장수가 다르거나 사진이
         하나라도 늘거나 빠졌으면 순서 변경이 아니므로 손대지 않고 다시 그립니다.
         (저장이 끝나기 전에 다음 끌기가 시작되면 이런 상태가 나올 수 있습니다.) */
      /* 견주는 열쇠는 사진 주소로 만듭니다 — 제목이 붙은 사진은 덩어리라
         그냥 sort 하면 전부 '[object Object]' 가 되어 서로 구별되지 않습니다.
         가르는 글자는 NUL 입니다 — 사진 주소에는 절대 들어갈 수 없습니다.
         (예전에는 이 자리에 NUL 을 그대로 박아 두어 화면에는 공백처럼 보였고,
          그래서 이 줄만 문자열 검색으로 찾히지 않았습니다.) */
      const key = (a)=> a.map(photoSrc).sort().join('\u0000');
      const ok = moved.length === before.length
        && moved.every(v=> !!photoSrc(v))
        && key(moved) === key(before);
      if(!ok){ renderStackEdit(); return; }
      /* 보고 있던 장이 어디로 갔는지 따라갑니다 (자리를 바꾸기 전에 읽어둡니다) */
      const flat = galleryLbFlat[galleryLbIndex];
      const wasSrc = flat ? before[flat.s] : null;
      cur.entry.images = moved;
      await gallerySave();
      const nowS = Math.max(0, moved.indexOf(wasSrc));
      refreshGalleryLb(galleryLbFlat.findIndex(f=> f.e===cur.e && f.s===nowS));
      renderStackEdit();
      renderGallery(galleryPost());
    });
    grid.appendChild(cell);
  });
  /* 끌기와 누르기가 한 칸에 같이 붙어 있어도 엇갈리지 않습니다 — 마우스로
     끌면 브라우저가 뒤이어 click 을 보내지 않고, 손가락은 initDragEngine 이
     끌고 난 뒤의 click 한 번을 막아 줍니다. */
}
/* 스택에서 한 장 빼기 — **사진을 지우는 것이 아닙니다.** 묶음에서만 빠져서
   스택 바로 뒤에 낱장으로 놓입니다(폴더에는 그대로 남습니다).
   두 장짜리에서 한 장을 빼면 남은 한 장도 묶여 있을 이유가 없으므로 함께
   낱장이 되고 판을 닫습니다. */
async function removeFromStack(s){
  /* 사진이 없어지는 것이 아니라 묶음에서만 빠지는 것이라 따로 묻지 않습니다.
     되돌리고 싶으면 다시 골라 묶으면 됩니다. */
  const cur = stackEditTarget();
  if(!cur || !cur.entry.images[s]) return;
  const folder = galleryLbFolder;
  const wasS = galleryLbFlat[galleryLbIndex] ? galleryLbFlat[galleryLbIndex].s : 0;
  const taken = cur.entry.images.splice(s, 1)[0];
  /* 뺀 사진을 스택 바로 뒤에 놓습니다. 한 장만 남은 스택은 그 자리에서
     낱장으로 풀리므로, 두 장이 나란히 남습니다. */
  if(cur.entry.images.length === 1) folder.images.splice(cur.e, 1, cur.entry.images[0], taken);
  else if(cur.entry.images.length === 0) folder.images.splice(cur.e, 1, taken);
  else folder.images.splice(cur.e + 1, 0, taken);
  await gallerySave();
  /* 지운 장이 보고 있던 장보다 앞이면 번호가 하나 당겨집니다.
     범위를 벗어나면 refreshGalleryLb 가 알아서 끝으로 맞춥니다. */
  refreshGalleryLb(galleryLbIndex - (s <= wasS ? 1 : 0));
  if(stackEditTarget()) renderStackEdit(); else closeStackEdit();
  renderGallery(galleryPost());
}
/* 풀기 — 스택이 있던 자리에 그 안의 사진을 순서대로 늘어놓습니다.
   낱장 목록에서의 자리는 그대로라 보고 있던 사진이 그대로 남습니다. */
async function unstackCurrent(){
  const t = stackEditTarget();
  if(!t) return;
  if(!await siteConfirm('스택을 해제할까요?', '해제')) return;
  const cur = stackEditTarget();
  if(!cur) return;
  const keep = galleryLbIndex;
  galleryLbFolder.images.splice(cur.e, 1, ...cur.entry.images);
  await gallerySave();
  galleryLbEntries = galleryLbFolder.images;
  closeStackEdit();
  refreshGalleryLb(keep);
  renderGallery(galleryPost());
}
/* ============================================================
   사진 제목 고치기
   연필 단추를 누르면 아래 띠가 그대로 입력칸이 됩니다 — 창을 따로 띄우지
   않는 것은, 제목을 붙일지 말지가 사진을 보면서 정하는 일이기 때문입니다.
   Enter 로 저장, Esc 로 취소, 다른 데를 누르면 저장합니다.
   화살표 키가 사진을 넘기지 않는 것은 initLightboxKeys 가 글을 쓰는 중인
   요소에서는 손을 떼기 때문입니다 — 따로 막을 것이 없습니다.
   ============================================================ */
let lbTitleEditing = false;
function startLbTitleEdit(){
  const box = document.getElementById('lbTitle');
  const f = galleryLbFlat[galleryLbIndex];
  if(!box || !f || !isLoggedIn || !galleryLbFolder) return;
  clearTimeout(lbTitleTimer);
  lbTitleEditing = true;
  box.innerText = f.title || '';
  box.classList.add('on', 'editing');   // 제목이 없던 사진도 적을 자리가 보여야 합니다
  box.contentEditable = 'true';
  box.focus();
  /* 캐럿을 글 끝에 둡니다 — 기본값은 맨 앞이라 이어 쓰기가 어색합니다 */
  const sel = window.getSelection(), r = document.createRange();
  r.selectNodeContents(box); r.collapse(false);
  sel.removeAllRanges(); sel.addRange(r);
}
function cancelLbTitleEdit(){
  const box = document.getElementById('lbTitle');
  if(!box || !lbTitleEditing) return;
  lbTitleEditing = false;
  box.contentEditable = 'false';
  box.classList.remove('editing');
  lbTitleShown = null;      // 원래 제목으로 다시 그리게 합니다
  paintLbTitle();
}
async function commitLbTitleEdit(){
  const box = document.getElementById('lbTitle');
  if(!box || !lbTitleEditing) return;
  const text = (box.innerText||'').replace(/\s+/g,' ').trim();
  lbTitleEditing = false;
  box.contentEditable = 'false';
  box.classList.remove('editing');
  const f = galleryLbFlat[galleryLbIndex];
  if(!f || !galleryLbFolder){ lbTitleShown = null; paintLbTitle(); return; }
  /* 폴더의 진짜 칸에 되적습니다. 스택이면 그 안의 낱장에, 아니면 칸 자체에.
     galleryLbEntries 는 폴더의 살아 있는 배열이라 이대로 저장하면 됩니다. */
  const entry = galleryLbEntries[f.e];
  if(isStack(entry)) entry.images[f.s] = withTitle(entry.images[f.s], text);
  else galleryLbEntries[f.e] = withTitle(entry, text);
  await gallerySave();
  /* 칸의 모양이 바뀌었으니 낱장 목록을 다시 폅니다 (주소는 그대로라 번호는
     움직이지 않습니다). 격자는 제목을 안 그리므로 다시 그릴 것이 없습니다. */
  galleryLbFlat = flattenEntries(galleryLbEntries);
  galleryLbImages = galleryLbFlat.map(f2=> f2.src);
  lbTitleShown = null;
  paintLbTitle();
}
document.getElementById('lbTitleEdit').addEventListener('click', (e)=>{
  e.stopPropagation();
  if(lbTitleEditing) commitLbTitleEdit(); else startLbTitleEdit();
});
document.getElementById('lbTitle').addEventListener('keydown', (e)=>{
  if(!lbTitleEditing) return;
  if(e.key === 'Enter'){ e.preventDefault(); commitLbTitleEdit(); }
  else if(e.key === 'Escape'){ e.preventDefault(); cancelLbTitleEdit(); }
});
document.getElementById('lbTitle').addEventListener('blur', ()=>{ if(lbTitleEditing) commitLbTitleEdit(); });
/* 띠를 눌러도 고칠 수 있게 — 편집 모드에서만. 이 누름이 크게보기를 닫는
   바깥 누름으로 되돌아가지 않게 막습니다. */
document.getElementById('lbTitle').addEventListener('click', (e)=>{
  e.stopPropagation();
  if(!lbTitleEditing && isLoggedIn && galleryLbFolder) startLbTitleEdit();
});
document.getElementById('lbStackEdit').addEventListener('click', (e)=>{ e.stopPropagation(); openStackEdit(); });
document.getElementById('seClose').addEventListener('click', (e)=>{ e.stopPropagation(); closeStackEdit(); });
document.getElementById('seUnstack').addEventListener('click', (e)=>{ e.stopPropagation(); unstackCurrent(); });
// 판 바깥(어두운 바탕)을 누르면 닫습니다
document.getElementById('stackEdit').addEventListener('click', (e)=>{
  if(e.target.id==='stackEdit') closeStackEdit();
});

/* --- Timeline (원형 마커 + 연결선 + 볼드 타이틀 구조)
   편집 모드(UNLOCKED)에서는 프로필 칸처럼 목록에서 바로 수정합니다.
   별도 입력 모달 없이 추가 버튼이 즉시 항목을 만들어요. --- */
function renderTimeline(p){
  const wrap=document.getElementById('timelineList'); wrap.innerHTML='';
  if(p.timeline.length===0){ wrap.innerHTML='<div class="empty-note">등록된 타임라인이 없어요.</div>'; return; }
  p.timeline.forEach((t, i)=>{
    const el=document.createElement('div'); el.className='tl-item';
    el.innerHTML = `
      <div class="tl-marker"><div class="tl-dot"></div><div class="tl-line"></div></div>
      <div class="tl-body">
        <div class="tl-title" data-tlfield="title" contenteditable="false"></div>
        <div class="tl-content" data-tlfield="text" contenteditable="false"></div>
      </div>
      <button class="tl-del" data-editonly title="삭제">✕</button>`;
    if(i===p.timeline.length-1) el.classList.add('last');

    const titleEl = el.querySelector('[data-tlfield="title"]');
    const textEl  = el.querySelector('[data-tlfield="text"]');
    titleEl.innerText = t.title || '';
    textEl.innerText  = t.text || '';

    [titleEl, textEl].forEach(node=>{
      node.contentEditable = isLoggedIn ? 'true' : 'false';
      node.addEventListener('blur', async ()=>{
        if(!isLoggedIn) return;
        const field = node.dataset.tlfield;
        const val = node.innerText;
        if(t[field] === val) return;
        t[field] = val;
        await storageSet('pairPosts', state.pairPosts);
      });
      // 줄바꿈 대신 편집 종료 (타이틀만)
      if(node === titleEl){
        node.addEventListener('keydown', (e)=>{
          if(e.key==='Enter'){ e.preventDefault(); node.blur(); }
        });
      }
    });

    el.querySelector('.tl-del').addEventListener('click', async ()=>{
      if(!isLoggedIn) return;
      if(!await siteConfirm('이 타임라인을 삭제할까요?')) return;
      p.timeline.splice(i,1);
      await storageSet('pairPosts', state.pairPosts);
      renderTimeline(p);
    });

    wrap.appendChild(el);
  });
}
document.getElementById('addTimelineBtn').addEventListener('click', async ()=>{
  if(!isLoggedIn) return;
  const p=getCurrentPost(); if(!p) return;
  p.timeline.push({ title:'', text:'' });
  await storageSet('pairPosts', state.pairPosts);
  renderTimeline(p);
  // 새로 만든 항목의 타이틀에 바로 커서를 둡니다
  const items = document.getElementById('timelineList').querySelectorAll('.tl-item');
  const last = items[items.length-1];
  if(last){
    const t = last.querySelector('[data-tlfield="title"]');
    if(t){ t.focus(); document.getSelection().selectAllChildren(t); }
  }
});

/* ============================================================
   OC
   ------------------------------------------------------------
   목록은 PAIR 과 같은 4열 x 2행 격자 + 폴더 탭(PROMPT 방식),
   상세 창은 인덱스 탭 없이 프로필 / 갤러리 / 로그 세 장이
   위아래로 넘어갑니다. 갤러리·로그는 PAIR 상세와 같은 코드를 씁니다.
   ============================================================ */
/* PAIR 목록과 같은 규칙 — PC 8개, 모바일 4개 */
function ocPerPage(){ return isMobileWidth() ? 4 : 8; }
let ocPage = 1;
let currentOcFolderId = ALL_FOLDER_ID;
let ocSelectMode = false;
let ocSelectedIds = new Set();
let draggedOcId = null;
let currentOcId = null;

function getCurrentOc(){ return state.ocPosts.find(x=>x.id===currentOcId); }
function saveOc(){ return storageSet('ocPosts', state.ocPosts); }

/* 폴더는 카테고리마다 따로입니다 — catId 로 어느 카테고리의 폴더인지 받습니다.
   (전에는 state.ocFolders 하나를 OC 전체가 공유해서, 1번 카테고리에서 만든
   폴더가 2번 카테고리 목록에도 그대로 보였습니다.) */
function ocFolderCtx(catId){
  const cat = ocCatOf(catId);
  const countIn = (f)=> state.ocPosts.filter(x=> x.type===cat.id && ocFolderIdOf(x)===f.id).length;
  return {
    getList: ()=> ocFoldersOf(cat.id),
    hideBlur: true,          // OC 는 '썸네일 흐리게'를 쓰지 않습니다
    blurHint: '',
    canDelete: ()=> ocFoldersOf(cat.id).length>1,   // 마지막 폴더는 남겨둡니다
    deleteWarn: (f)=>{
      const n = countIn(f);
      if(n===0) return `'${f.name}' 폴더를 삭제합니다.`;
      const fallbackName = ocFoldersOf(cat.id).find(x=>x!==f).name;
      return `'${f.name}' 폴더를 삭제합니다. 안에 있는 글 ${n}개는 지워지지 않고 '${fallbackName}' 폴더로 옮겨집니다.`;
    },
    newFolder: (base)=> ({ ...base, id:'ocf'+Date.now(), blur:false }),
    onCreate: (f)=>{ currentOcFolderId = f.id; ocPage = 1; },
    onDelete: async (f)=>{
      const remaining = ocFoldersOf(cat.id).filter(x=>x!==f);
      const fallback = remaining[0].id;
      state.ocPosts.forEach(x=>{ if(x.type===cat.id && x.folderId===f.id) x.folderId = fallback; });
      cat.folders = remaining;
      if(currentOcFolderId===f.id){ currentOcFolderId = fallback; ocPage = 1; }
      await saveOc();
    },
    save: ()=> storageSet('ocCats', state.ocCats),
    rerender: ()=> renderOcPosts()
  };
}

/* ---- 폴더 고르기 드롭다운 (OC · ARCHIVE 공용) ----
   예전에는 목록 위에 폴더 탭이 한 줄 깔려 있었지만, 그 줄이 차지하던 높이를
   글 목록에 돌려주려고 상단바 오른쪽 끝의 드롭다운으로 옮겼습니다(갤러리는
   창 안이라 예전 탭 그대로입니다). 두 곳이 다른 점은 host 로만 받습니다 —
   갤러리·LOG 를 host 로 공유하는 것과 같은 방식입니다. */
/* 폴더 줄 — 상단바 **아래**에 탭으로 한 줄 늘어놓습니다(주인 요청). 예전에는 상단바
   오른쪽 끝의 드롭다운이었습니다. 이름(renderFolderDropdown)과 host 모양은 그대로 둬서
   부르는 쪽은 바뀐 것이 없습니다.
   · 상자(#…FolderDD)는 처음 그릴 때 상단바 안에서 꺼내 상단바 바로 뒤로 옮깁니다 —
     '전체' 카테고리에서 상자째 감추는 코드(style.display)가 그대로 먹게.
   · 탭이 넘치면 줄 안에서 가로로 밀어 넘깁니다(폰). 맨 오른쪽 ＋ 는 편집 모드에서만.
   · 글을 탭에 끌어다 놓으면 그 폴더로, 탭끼리 끌면 순서가 바뀝니다(예전과 같음).
   · 폴더 설정(✎)은 **지금 고른 탭에만** 붙습니다 — 모든 탭에 달면 줄이 지저분합니다. */
const FTAB_LOCK = '<svg class="ftab-lock" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="7" width="9" height="6.5" rx="1"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/></svg>';
function renderFolderDropdown(host){
  const root = document.getElementById(host.rootId);
  if(!root) return;
  const bar = root.closest('.topbar');
  if(bar){ bar.after(root); }
  root.classList.add('ftab-row');
  const folders = host.folders();
  const cur = folders.find(f=>f.id===host.currentId()) || folders[0];
  if(!cur) return;
  const keep = root.querySelector('.ftab-scroll');
  const keepX = keep ? keep.scrollLeft : 0;
  root.innerHTML = '';
  const strip = document.createElement('div');
  strip.className = 'ftab-scroll';
  root.appendChild(strip);

  folders.forEach(f=>{
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'ftab' + (f.id===cur.id ? ' active' : '');
    const label = document.createElement('span'); label.className = 'ftab-name'; label.innerText = f.name;
    tab.appendChild(label);
    if(f.secret){ tab.insertAdjacentHTML('beforeend', FTAB_LOCK); tab.title = '비밀 폴더'; }
    tab.addEventListener('click', (e)=>{
      if(e.target.closest('.gallery-folder-rename')) return;
      if(f.id === cur.id) return;
      const open = ()=>{
        /* 옮겨 가는 방향(오른쪽 탭이면 +1)과 지금 밑줄 자리를 남겨 두면, 다시 그린 뒤
           밑줄은 그 자리에서 새 탭으로 미끄러지고 아래 목록은 같은 방향에서 들어옵니다. */
        const ink = strip.querySelector('.ftab-ink');
        /* 지금 목록을 복제해 두면, 다시 그린 뒤 옛 목록이 밀려 나가고 새 목록이 밀려
           들어옵니다 — 상세 화면 옆 칸(사진·타임라인…)이 넘어가는 것과 같은 움직임. */
        const ghost = slideGhostOf(host.bodyId && document.getElementById(host.bodyId));
        root._slide = { dir: folders.indexOf(f) > folders.indexOf(cur) ? 1 : -1,
                        left: ink ? ink.offsetLeft : null, width: ink ? ink.offsetWidth : null, ghost };
        host.select(f);
      };
      if(folderLocked(f)) openFolderUnlock(f, open); else open();
    });
    if(isLoggedIn && !f.all){
      if(f.id===cur.id){
        const renameBtn = document.createElement('span');
        renameBtn.className = 'gallery-folder-rename ftab-edit';
        renameBtn.setAttribute('role', 'button');
        renameBtn.innerText = '✎'; renameBtn.title = '폴더 설정';
        renameBtn.addEventListener('click', (e)=>{ e.stopPropagation(); openFolderModal(host.ctx(), f); });
        tab.appendChild(renameBtn);
      }
      tab.addEventListener('dragover', (e)=>{
        if(host.draggedId()==null) return;
        e.preventDefault(); tab.classList.add('drop-target');
      });
      tab.addEventListener('dragleave', ()=> tab.classList.remove('drop-target'));
      tab.addEventListener('drop', async (e)=>{
        if(host.draggedId()==null) return;
        e.preventDefault(); tab.classList.remove('drop-target');
        await host.onDrop(f);
      });
      bindFolderTabReorder(tab, f, host.ctx(), strip);
    }
    strip.appendChild(tab);
  });
  strip.scrollLeft = keepX;
  /* 밑줄 — 탭마다 그리지 않고 하나를 두어, 폴더를 바꾸면 옆으로 미끄러지게 합니다 */
  const slide = root._slide; root._slide = null;
  attachFtabInk(strip, strip.querySelector('.ftab.active'), slide);
  /* 아래 목록 — 옛 목록은 밀려 나가고 새 목록이 이쪽에서 들어옵니다(slideBodyIn) */
  if(slide) slideBodyIn(host.bodyId && document.getElementById(host.bodyId), slide.ghost, slide.dir);
  /* 고른 탭이 줄 밖에 있으면 보이는 곳까지 밀어 줍니다(폰에서 폴더가 많을 때) */
  const act = strip.querySelector('.ftab.active');
  if(act && (act.offsetLeft < strip.scrollLeft || act.offsetLeft + act.offsetWidth > strip.scrollLeft + strip.clientWidth)){
    strip.scrollLeft = Math.max(0, act.offsetLeft - 16);
  }

  if(isLoggedIn){
    const addBtn = document.createElement('button');
    addBtn.type = 'button'; addBtn.className = 'ftab-add'; addBtn.title = '폴더 추가';
    addBtn.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
    addBtn.addEventListener('click', (e)=>{ e.stopPropagation(); openFolderModal(host.ctx(), null); });
    root.appendChild(addBtn);
  }
}
/* 바깥을 누르면 닫습니다 */
document.addEventListener('click', (e)=>{
  document.querySelectorAll('.folder-dd.open').forEach(dd=>{
    if(!dd.contains(e.target)) dd.classList.remove('open');
  });
});
document.addEventListener('keydown', (e)=>{
  if(e.key==='Escape') document.querySelectorAll('.folder-dd.open').forEach(dd=> dd.classList.remove('open'));
});

const OC_FOLDER_DD = {
  rootId: 'ocFolderDD',
  bodyId: 'ocGrid',
  folders: ()=> withAllFolder(ocFoldersOf(currentOcFilter)),
  currentId: ()=> currentOcFolderId,
  ctx: ()=> ocFolderCtx(currentOcFilter),
  select: (f)=>{ currentOcFolderId=f.id; ocPage=1; ocSelectedIds.clear(); renderOcPosts(); },
  draggedId: ()=> draggedOcId,
  onDrop: async (f)=>{
    const ids = new Set(ocSelectedIds); ids.add(draggedOcId);
    state.ocPosts.forEach(x=>{ if(ids.has(x.id)) x.folderId = f.id; });
    draggedOcId=null; ocSelectedIds.clear();
    await saveOc();
    renderOcPosts();
  }
};
function renderOcFolderBar(){ renderFolderDropdown(OC_FOLDER_DD); }

/* 이 글이 잠긴 비밀 폴더 안에 있으면 그 폴더를, 아니면 null 을 돌려줍니다.
   '전체' 목록은 카테고리를 가리지 않으므로, 글마다 자기 카테고리의 폴더
   목록에서 찾아야 합니다(폴더는 카테고리에 딸려 있습니다). */
function ocLockedFolderOf(o){
  const cat = ocCatOf(o.type);
  if(!cat) return null;
  const id = ocFolderIdOf(o);
  const folder = ocFoldersOf(cat.id).find(f=>f.id===id);
  return folder && folderLocked(folder) ? folder : null;
}

function renderOcPosts(){
  const grid=document.getElementById('ocGrid');
  if(!grid) return;
  grid.innerHTML='';
  const pagSlot=document.getElementById('ocPagination');
  if(pagSlot) pagSlot.innerHTML='';
  const locked=document.getElementById('ocLockedPanel');
  if(locked) locked.remove();

  const selBtn=document.getElementById('ocSelectBtn');
  if(selBtn){ selBtn.innerText = ocSelectMode ? '선택 취소' : '선택'; selBtn.classList.toggle('active', ocSelectMode); }
  const selBar=document.getElementById('ocSelectBar');
  if(selBar) selBar.style.display = ocSelectMode ? 'flex' : 'none';
  updateOcSelectCountLabel();

  /* 카테고리가 지워졌거나 아직 유효한 값이 아니면(첫 렌더 등) '전체'로 되돌립니다 —
     폴더 쪽 자기 치유(바로 아래)와 같은 방식입니다. */
  const isAll = currentOcFilter === 'all';
  if(!isAll && !state.ocCats.some(c=>c.id===currentOcFilter)) currentOcFilter = defaultCatId(OC_CAT_NAV);

  /* 폴더는 카테고리마다 따로라서 '전체'에서는 고를 수가 없습니다 — 단추째 감춥니다 */
  const folderDD = document.getElementById('ocFolderDD');
  if(folderDD) folderDD.style.display = isAll ? 'none' : '';

  let list;
  if(isAll){
    /* 카테고리·폴더를 가리지 않고 늘어놓습니다.
       잠긴 비밀 폴더의 글도 목록에는 나오되 아래에서 가려 그립니다. */
    list = byNewest(state.ocPosts);
  }else if(isAllFolderId(currentOcFolderId)){
    /* '전체' 폴더 — PAIR 과 같은 규칙입니다(잠긴 폴더의 글도 잠긴 카드로 나옵니다) */
    renderOcFolderBar(currentOcFilter);
    list = byNewest(state.ocPosts.filter(x=> x.type===currentOcFilter));
  }else{
    const folders = ocFoldersOf(currentOcFilter);
    const folder = folders.find(f=>f.id===currentOcFolderId) || folders[0];
    currentOcFolderId = folder.id;
    renderOcFolderBar(currentOcFilter);

    /* 잠긴 비밀 폴더는 목록을 그리지 않습니다 */
    if(folderLocked(folder)){
      const panel=document.createElement('div');
      panel.className='gallery-locked'; panel.id='ocLockedPanel';
      panel.innerHTML='<div class="gl-icon">🔒</div><div class="gl-text">비밀 폴더입니다.</div>'
        + '<button type="button" class="btn-ghost">비밀번호 입력</button>';
      panel.querySelector('button').addEventListener('click', ()=> openFolderUnlock(folder, ()=> renderOcPosts()));
      document.querySelector('.oc-body').appendChild(panel);
      return;
    }

    list = byNewest(state.ocPosts.filter(x=>
      x.type===currentOcFilter && ocFolderIdOf(x)===folder.id));
  }
  if(list.length===0){ grid.innerHTML='<div class="empty-note">아직 만들어진 캐릭터가 없어요.</div>'; return; }

  const perPage = ocPerPage();
  const totalPages = Math.max(1, Math.ceil(list.length/perPage));
  if(ocPage>totalPages) ocPage=totalPages;
  if(ocPage<1) ocPage=1;
  const start=(ocPage-1)*perPage;
  const pageItems = list.slice(start, start+perPage);

  pageItems.forEach(o=>{
    const el=document.createElement('div');
    /* 잠긴 비밀 폴더의 글은 '전체'에서만 마주칩니다 — 카테고리 안에서는 폴더째
       가려지고, 편집 모드에서는 folderLocked() 가 늘 false 이기 때문입니다. */
    const lockedFolder = ocLockedFolderOf(o);
    el.className='post-card oc-card'+(ocSelectMode?' selectable':'')+(lockedFolder?' locked':'');
    el.dataset.id = o.id;
    const checked = ocSelectedIds.has(o.id);
    /* PAIR 카드와 같은 모양이되 분류 줄(AI CHAT/DREAM)은 빼고 제목만 둡니다.
       잠긴 글은 제목·캐치프레이즈를 빈 줄로 두고 그 위에 자물쇠를 겹칩니다 —
       줄을 지워버리면 그 칸만 높이가 달라져 격자가 어긋납니다. */
    el.innerHTML = `${ocSelectMode?`<div class="post-check ${checked?'checked':''}">${checked?'✓':''}</div>`:''}
      <div class="post-thumb"></div>
      ${lockedFolder
        ? `<div class="post-info oc-lock-info"><div class="post-title">&nbsp;</div>
             <div class="post-catch">&nbsp;</div><span class="oc-lock-mark">LOCKED</span></div>`
        : `<div class="post-info"><div class="post-title">${escapeHtml(o.title)}</div>
             <div class="post-catch">${escapeHtml(o.subtitle||'')}</div></div>`}`;
    el.addEventListener('click', ()=>{
      if(ocSelectMode){
        if(ocSelectedIds.has(o.id)) ocSelectedIds.delete(o.id); else ocSelectedIds.add(o.id);
        renderOcPosts();
      }else if(lockedFolder){
        /* 폴더를 직접 열 때와 같은 창입니다. 열어둔 기록(unlockedFolders)은
           사이트 전체가 함께 쓰므로, 여기서 풀면 그 폴더도 함께 풀립니다. */
        openFolderUnlock(lockedFolder, ()=>{ renderOcPosts(); openOcDetail(o.id); });
      }else{
        openOcDetail(o.id);
      }
    });
    if(ocSelectMode && isLoggedIn){
      el.draggable = true;
      el.addEventListener('dragstart', ()=>{ draggedOcId=o.id; el.classList.add('dragging'); });
      el.addEventListener('dragend', ()=>{ el.classList.remove('dragging'); draggedOcId=null; });
    }
    grid.appendChild(el);
    const src = o.headerImage && o.headerImage.src;
    const thumb = el.querySelector('.post-thumb');
    if(src){
      thumb.style.backgroundImage = `url('${imgUrl(src)}')`;
      applyThumbBg(thumb, src);
    }
    applyThumbPos(thumb, o);
    if(ocSelectMode && src) addThumbPanControl(el, thumb, o, saveOc);
  });

  // 마지막 페이지가 덜 차도 격자 높이가 유지되도록
  for(let i=pageItems.length;i<perPage;i++){
    const slot=document.createElement('div'); slot.className='post-slot';
    grid.appendChild(slot);
  }

  if(pagSlot && totalPages>1){
    const pag = pagerHtml(totalPages, ocPage);
    pagSlot.innerHTML = `<div class="log-pagination">${pag}</div>`;
    pagSlot.querySelectorAll('.log-pg-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        if(btn.dataset.pg==='prev') ocPage=Math.max(1,ocPage-1);
        else if(btn.dataset.pg==='next') ocPage=Math.min(totalPages,ocPage+1);
        else ocPage=Number(btn.dataset.pg);
        renderOcPosts();
      });
    });
  }
}

/* ---- OC 상세 창 ---- */
let ocHeaderAdj=null, ocProfileAdj=null, ocSideAdj=null;
let ocPageIdx = 0;

function setOcPage(idx, animate){
  const pages = Array.from(document.querySelectorAll('#ocPages .oc-page'));
  if(!pages.length) return;
  ocPageIdx = clamp(idx, 0, pages.length-1);
  const cur0 = pages[ocPageIdx];
  const lead = leaveLogWide(document.getElementById('view-oc-detail'),
                            !cur0 || cur0.dataset.ocpage !== 'log');
  const move = ()=>{
    pages.forEach((el,i)=>{
      el.style.transition = (animate===false) ? 'none' : '';
      el.style.transform = `translateY(${(i-ocPageIdx)*100}%)`;
      el.classList.toggle('active', i===ocPageIdx);
    });
    if(animate===false){
      // 다음 프레임부터 다시 애니메이션이 걸리도록 되돌립니다
      void pages[0].offsetWidth;
      pages.forEach(el=>{ el.style.transition=''; });
    }
  };
  if(lead && animate !== false) setTimeout(move, BANNER_LEAD_MS); else move();
  // 지금 몇 번째 장인지 점으로 알려줍니다 (인덱스 탭이 없으므로).
  // 넘기는 것은 스크롤 / 스와이프로만 합니다 — 점은 표시용입니다.
  const dots=document.getElementById('ocPageDots');
  if(dots){
    dots.innerHTML='';
    pages.forEach((_,i)=>{
      const d=document.createElement('span');
      d.className='oc-page-dot'+(i===ocPageIdx?' active':'');
      dots.appendChild(d);
    });
  }
  relayoutLogCards();   // LOG 장이 이제 막 보이게 됐을 수 있습니다
}

function renderOcKeywords(o){
  const row=document.getElementById('ocKwRow');
  if(!row) return;
  row.innerHTML='';
  o.keywords.forEach((kw,i)=>{
    const cell=document.createElement('div');
    cell.className='oc-kw';
    cell.contentEditable = isLoggedIn ? 'true' : 'false';
    cell.innerText = kw || '';
    cell.addEventListener('blur', ()=>{
      if(!isLoggedIn) return;
      if(o.keywords[i] === cell.innerText) return;
      o.keywords[i] = cell.innerText;
      saveOc();
    });
    cell.addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ e.preventDefault(); cell.blur(); } });
    row.appendChild(cell);
  });
}

/* ---- 가로 휠 ----
   트랙패드는 좌우로 밀면 deltaX 가 오지만, 휠 마우스는 Shift 를 누르고
   굴려도 브라우저에 따라 deltaY 로만 옵니다. 둘 다 가로로 봐줍니다.
   가로로 처리한 휠은 표시해 두어 OC 창의 장 넘김(세로)이 겹쳐 돌지 않게 합니다. */
function wheelDeltaX(e){
  if(Math.abs(e.deltaX) >= 4) return e.deltaX;
  if(e.shiftKey && Math.abs(e.deltaY) >= 4) return e.deltaY;
  return 0;
}
function markOcHandled(e){ try{ e.__ocHandled = true; }catch(_){} }

/* ---- 오른쪽 칸 넘기기 ----
   OC 는 [세로 이미지 · 테마곡] 두 장, PAIR 은 [세로 이미지 · TIMELINE ·
   테마곡 · 메시지] 네 장입니다. 옆으로 미는 동작으로 넘깁니다 —
   창 자체의 장 넘김은 위아래라 서로 겹치지 않습니다. */
function makeSidePager(pagesEl, dotsEl){
  if(!pagesEl) return { set(){}, get(){ return 0; } };
  let idx = 0;
  function set(i, animate){
    const pages = Array.from(pagesEl.querySelectorAll('.side-page'));
    if(!pages.length) return;
    idx = clamp(i, 0, pages.length-1);
    pages.forEach((el,n)=>{
      el.style.transition = (animate===false) ? 'none' : '';
      /* 장끼리 28px 씩 띄웁니다 — 딱 붙여두면 옆 장의 가장자리(버튼 등)가
         1px 씩 삐져나와 보이고, 넘어가는 동안 두 장이 겹쳐 보입니다(목록 폴더
         넘김·갤러리와 같은 28px). */
      el.style.transform = `translateX(calc(${(n-idx)*100}% + ${(n-idx)*28}px))`;
      el.classList.toggle('active', n===idx);
    });
    if(animate===false){
      void pages[0].offsetWidth;
      pages.forEach(el=>{ el.style.transition=''; });
    }
    if(dotsEl){
      dotsEl.innerHTML='';
      pages.forEach((_,n)=>{
        const d=document.createElement('span');
        d.className='side-dot'+(n===idx?' active':'');
        d.addEventListener('click', ()=> set(n));
        dotsEl.appendChild(d);
      });
    }
  }
  /* 이 칸은 overflow:hidden 이지만 그래도 '굴릴 수는' 있습니다 — 안쪽 글 칸에
     커서가 가거나 글자를 고르면 브라우저가 그 자리를 보이게 하려고 몰래 굴립니다.
     막대가 없어 되돌릴 방법이 없고, 한 번 굴러가면 장 전체가 어긋난 채 남으므로
     굴러가는 즉시 제자리로 돌려놓습니다. */
  pagesEl.addEventListener('scroll', ()=>{
    if(pagesEl.scrollLeft) pagesEl.scrollLeft = 0;
    if(pagesEl.scrollTop)  pagesEl.scrollTop  = 0;
  });

  /* 가로 휠(트랙패드 좌우, 마우스는 Shift+휠) */
  let lock=0;
  pagesEl.addEventListener('wheel', (e)=>{
    const dx = wheelDeltaX(e);
    if(!dx) return;
    markOcHandled(e);
    const now=Date.now();
    if(now < lock) return;
    lock = now + 500;
    set(idx + (dx>0 ? 1 : -1));
  }, {passive:true});
  /* 휠(가운데) 버튼을 누른 채 좌우로 끌어도 넘어갑니다.
     크롬의 오토스크롤은 스크롤될 곳이 있어야 뜨는데 이 칸은 높이가 고정이라
     아무 일도 일어나지 않으므로, 그 동작을 대신합니다. */
  let mx=null, moved=false;
  pagesEl.addEventListener('pointerdown', (e)=>{
    if(e.button!==1) return;
    e.preventDefault();
    mx=e.clientX; moved=false;
    try{ pagesEl.setPointerCapture(e.pointerId); }catch(_){}
  });
  pagesEl.addEventListener('pointermove', (e)=>{
    if(mx===null) return;
    const dx=e.clientX-mx;
    if(Math.abs(dx) < 60 || moved) return;
    moved=true;
    set(idx + (dx<0 ? 1 : -1));
  });
  const endMiddle=()=>{ mx=null; };
  pagesEl.addEventListener('pointerup', endMiddle);
  pagesEl.addEventListener('pointercancel', endMiddle);
  // 가운데 버튼의 기본 동작(오토스크롤 원 표시)은 막아둡니다
  pagesEl.addEventListener('auxclick', (e)=>{ if(e.button===1) e.preventDefault(); });

  /* 손가락으로 옆으로 밀기 */
  let x0=null, y0=0;
  pagesEl.addEventListener('touchstart', (e)=>{
    if(e.touches.length!==1){ x0=null; return; }
    x0=e.touches[0].clientX; y0=e.touches[0].clientY;
  }, {passive:true});
  pagesEl.addEventListener('touchend', (e)=>{
    if(x0===null) return;
    const dx=e.changedTouches[0].clientX-x0, dy=e.changedTouches[0].clientY-y0;
    x0=null;
    if(Math.abs(dx)<40 || Math.abs(dx)<=Math.abs(dy)) return;
    set(idx + (dx<0 ? 1 : -1));
  }, {passive:true});
  set(0, false);
  return { set, get(){ return idx; } };
}
let ocSidePager = null, pdSidePager = null;
/* ---- 폰에서 INFO 를 두 장으로 ----
   프로필과 넘김 칸(이미지·메모·타임라인·테마곡)을 위아래로 쌓으면 폰 한 화면에
   들어가지 않아 긴 스크롤이 생깁니다. 옆으로 넘겨 보게 하면 각각이 한 화면에
   딱 들어갑니다. PC 에서는 아무 일도 하지 않습니다 — 거기서는 세 칸이 한
   화면에 나란히 있으니 넘길 것이 없습니다.

   넘김 칸 안에는 이미 좌우 넘김(makeSidePager)이 있어 두 겹이 됩니다.
   부딪히지 않도록 규칙을 나눕니다.
     · 프로필 장에서 **왼쪽**으로 밀면 → 넘김 칸으로
     · 넘김 칸에서 **오른쪽**으로 밀되, 그 안이 첫 장(이미지)일 때만 → 프로필로
   안쪽이 첫 장인지는 손가락을 **뗄 때가 아니라 댈 때** 봅니다. 안쪽 넘김이
   더 안에 있어 먼저 처리되므로, 뗄 때 보면 이미 0 으로 바뀐 뒤라 한 번에
   두 칸이 움직여 버립니다. */
function makeInfoPager(gridEl, innerPager){
  if(!gridEl) return { set(){}, get(){ return 0; } };
  const slides = ()=> Array.from(gridEl.children).filter(el=> el.nodeType===1);
  let idx = 0;
  function set(i, animate){
    const els = slides();
    if(!els.length) return;
    if(!isMobileWidth()){
      /* PC 로 돌아오면 인라인으로 걸어둔 자리를 지웁니다 — 안 그러면 격자
         칸들이 옆으로 밀린 채 남습니다. */
      idx = 0;
      els.forEach(el=>{ el.style.transition=''; el.style.transform=''; });
      return;
    }
    idx = clamp(i, 0, els.length-1);
    els.forEach((el,n)=>{
      el.style.transition = (animate===false) ? 'none' : '';
      /* 장끼리 16px 씩 띄웁니다 (makeSidePager 와 같은 이유) */
      el.style.transform = `translateX(calc(${(n-idx)*100}% + ${(n-idx)*16}px))`;
    });
    if(animate===false){
      void els[0].offsetWidth;
      els.forEach(el=>{ el.style.transition=''; });
    }
  }
  let x0=null, y0=0, innerAtStart=0;
  gridEl.addEventListener('touchstart', (e)=>{
    if(e.touches.length!==1){ x0=null; return; }
    x0=e.touches[0].clientX; y0=e.touches[0].clientY;
    innerAtStart = innerPager ? innerPager.get() : 0;
  }, {passive:true});
  gridEl.addEventListener('touchend', (e)=>{
    if(x0===null) return;
    const dx=e.changedTouches[0].clientX-x0, dy=e.changedTouches[0].clientY-y0;
    x0=null;
    if(!isMobileWidth()) return;
    if(Math.abs(dx)<40 || Math.abs(dx)<=Math.abs(dy)) return;   // 세로로 민 것은 장 넘김 몫
    if(idx===0 && dx<0) set(1);
    else if(idx===1 && dx>0 && innerAtStart===0) set(0);
  }, {passive:true});
  set(0, false);
  return { set, get(){ return idx; } };
}

let ocInfoPager = null, pdInfoPager = null;
function initSidePagers(){
  ocSidePager = makeSidePager(document.getElementById('ocSidePages'), document.getElementById('ocSideDots'));
  pdSidePager = makeSidePager(document.getElementById('pdSidePages'), document.getElementById('pdSideDots'));
  ocInfoPager = makeInfoPager(document.querySelector('#view-oc-detail .oc-info-grid'), ocSidePager);
  pdInfoPager = makeInfoPager(document.querySelector('#view-pair-detail .pd-info-grid'), pdSidePager);
}

/* ---- 테마곡 ----
   곡을 누르면 위 칸(NOW PLAYING)으로 올라오고 그 곡의 가사가 펼쳐집니다.
   사이트가 직접 소리를 내지는 않습니다 — 음원 파일을 Firestore 에 통째로
   넣으면 너무 무거워지기 때문입니다.
   PAIR 과 OC 가 같은 코드를 나눠 쓰므로 요소는 id 가 아니라
   host.root 안의 클래스로 찾습니다 (갤러리·LOG 와 같은 방식). */
const OC_THEME_HOST   = { root: document.querySelector('#ocSidePages .oc-theme'),
  getPost: ()=> getCurrentOc(), save: ()=> saveOc(), idx: 0 };
const PAIR_THEME_HOST = { root: document.querySelector('#pdSidePages .oc-theme'),
  getPost: ()=> getCurrentPost(), save: ()=> savePair(), idx: 0 };

let draggedSongRow = null;
/* ---- 테마곡을 바꿀 때의 움직임 ----
   줄을 누르면 세 가지가 동시에 일어납니다: 위 칸의 그림이 옆으로 밀리고,
   흰 막대가 차오르고, 고른 줄의 가사가 열립니다.

   **목록을 다시 그리지 않는 것이 핵심입니다.** 예전에는 줄을 누를 때마다
   renderThemeSongs 가 list.innerHTML 을 비우고 다시 만들었는데, 그러면 모든 요소가
   새 요소라 전환이 걸릴 틈이 없습니다(‘띄 하고’ 바뀜습니다). setThemeIdx 는
   지금 있는 줄의 .current 만 옮기고 위 칸만 다시 칠합니다.
   곡을 더하거나 지우는 것은 목록 자체가 바뀜므로 전처럼 renderThemeSongs 입니다. */
const THEME_SWIPE_MS = 420;    // CSS .oc-theme-now-art 의 .42s
const THEME_OPEN_MS  = 300;    // CSS .oc-theme-lyrics 의 .3s
const THEME_LYRICS_MAX = 120;  // CSS .lyr-done 의 max-height

/* 가사 칸을 여닫습니다. animate===false 면 그 자리에서 바로 모양만 맞춥니다
   (목록을 처음 그릴 때 — 열리는 장면을 보여 줄 일이 아닙니다).
   다 열린 뒤에는 height 를 auto 로 풀어 둡니다 — px 로 못박아 두면 가사를 더 적을 때
   칸이 따라 커지지 않습니다. */
function setLyricsOpen(el, open, animate){
  if(!el) return;
  clearTimeout(el._lyrT);
  open = !!open;
  if(animate === false){
    el.style.transition = 'none';
    el.style.height = open ? 'auto' : '0px';
    el.classList.toggle('lyr-done', open);
    void el.offsetHeight;
    el.style.transition = '';
    el._lyrOpen = open;
    return;
  }
  if(!!el._lyrOpen === open) return;
  el._lyrOpen = open;
  /* 지금 높이를 먼저 px 로 못박습니다 — auto 에서는 전환이 시작되지 않습니다 */
  el.classList.remove('lyr-done');
  el.style.height = el.offsetHeight + 'px';   // offset: 창이 zoom 으로 그려져도 창 안의 크기
  void el.offsetHeight;
  el.style.height = (open ? Math.min(el.scrollHeight, THEME_LYRICS_MAX) : 0) + 'px';
  el._lyrT = setTimeout(()=>{
    if(el._lyrOpen){ el.style.height = 'auto'; el.classList.add('lyr-done'); }
    else el.style.height = '0px';
  }, THEME_OPEN_MS + 40);
}

/* 위 칸(NOW PLAYING)을 다시 칠합니다.
   dir 이 0 이면 그냥 바꿔 놓고, +1 이면 오른쪽에서, -1 이면 왼쪽에서 밀려 들어옵니다. */
function paintThemeNow(host, dir){
  const root = host && host.root; if(!root) return;
  const post = host.getPost(); if(!post) return;
  const songs = Array.isArray(post.themeSongs) ? post.themeSongs : [];
  const now = songs[host.idx] || null;

  const t = root.querySelector('.oc-theme-now-title');
  if(t) t.innerText = now ? (now.title || '제목 없음') : '테마곡';
  const a = root.querySelector('.oc-theme-now-artist');
  if(a) a.innerText = now ? (now.artist || '') : '';

  /* 막대는 몇 번째 곡인지를 나타냅니다 — 세 곡 중 첫 곡이면 1/3, 다섯 중 넷이면 4/5.
     곡을 바꿀 때만 차오르게 하고, 창을 새로 열 때는 전환을 꺼 둡니다 —
     열자마자 CSS 기본값 45% 에서 미끄러지는 것은 움직임이 아니라 사고로 보입니다. */
  const bar = root.querySelector('.oc-theme-bar span');
  if(bar){
    const w = (now && songs.length) ? (((host.idx + 1) / songs.length) * 100).toFixed(2) + '%' : '0%';
    if(!dir){
      bar.style.transition = 'none';
      bar.style.width = w;
      void bar.offsetWidth;
      bar.style.transition = '';
    }else bar.style.width = w;
  }

  const stage = root.querySelector('.oc-theme-now');
  if(!stage) return;
  /* 빠르게 연달아 누르면 그림이 여러 장 쌓일 수 있습니다 — 마지막 한 장만 남깁니다 */
  const arts = Array.from(stage.querySelectorAll('.oc-theme-now-art'));
  arts.slice(0, -1).forEach(n=> n.remove());
  const cur = arts[arts.length - 1];
  if(!cur) return;

  const fill = (el, song)=>{
    const cover = (song && song.cover) ? imgUrl(song.cover) : '';
    el.style.backgroundImage = cover ? `url('${cover}')` : 'none';
    if(song && song.cover) whenImgArrives(song.cover, el, ()=>{
      el.style.backgroundImage = `url('${imgUrl(song.cover)}')`;
    });
  };
  if(!dir){ cur.style.transform = ''; fill(cur, now); return; }

  const next = cur.cloneNode(false);
  fill(next, now);
  next.style.transition = 'none';
  next.style.transform = 'translateX(' + (dir > 0 ? 100 : -100) + '%)';
  stage.insertBefore(next, cur.nextSibling);
  /* 시작 자리가 한 번 그려진 뒤에야 밀 수 있습니다. requestAnimationFrame 은
     배경 탭에서 아예 오지 않으므로 사이트의 다른 움직임처럼 타이머를 씁니다. */
  setTimeout(()=>{
    next.style.transition = '';
    next.style.transform = 'translateX(0)';
    cur.style.transform = 'translateX(' + (dir > 0 ? -100 : 100) + '%)';
  }, 20);
  setTimeout(()=>{
    if(cur.parentNode) cur.remove();
    next.style.transform = '';
  }, THEME_SWIPE_MS + 80);
}

/* 고른 곡을 바꿉니다 — 목록은 그대로 두고 모양만 옮깁니다 */
function setThemeIdx(host, i){
  const root = host && host.root; if(!root) return;
  const post = host.getPost(); if(!post) return;
  const songs = Array.isArray(post.themeSongs) ? post.themeSongs : [];
  if(i < 0 || i >= songs.length || i === host.idx) return;
  const dir = i > host.idx ? 1 : -1;   // 뒤쪽 곡이면 오른쪽에서, 앞쪽 곡이면 왼쪽에서
  host.idx = i;
  paintThemeNow(host, dir);
  root.querySelectorAll('.oc-theme-row').forEach((r, n)=>{
    const on = (n === i);
    r.classList.toggle('current', on);
    setLyricsOpen(r.querySelector('.oc-theme-lyrics'), on, true);
  });
}

function renderThemeSongs(host){
  const root = host && host.root;
  if(!root) return;
  const post = host.getPost();
  if(!post) return;
  if(!Array.isArray(post.themeSongs)) post.themeSongs = [];
  const songs = post.themeSongs;
  const list = root.querySelector('.oc-theme-list');
  if(!list) return;
  if(host.idx >= songs.length) host.idx = 0;

  paintThemeNow(host, 0);

  list.innerHTML='';
  /* 끌고 지나가는 줄이 실시간으로 자리를 내주도록 — 목록 하나에 한 번만 겁니다 */
  if(!list._songDragBound){
    list._songDragBound = true;
    list.addEventListener('dragover', (e)=>{
      if(!draggedSongRow) return;
      e.preventDefault();
      const over = e.target.closest ? e.target.closest('.oc-theme-row') : null;
      if(!over || over===draggedSongRow || over.parentNode!==list) return;
      const rects = flipCapture(list, '.oc-theme-row');
      const rect = over.getBoundingClientRect();
      const before = (e.clientY - rect.top) < rect.height/2;
      list.insertBefore(draggedSongRow, before ? over : over.nextSibling);
      flipPlay(rects);
    });
    list.addEventListener('drop', (e)=>{ if(draggedSongRow) e.preventDefault(); });
  }
  /* ＋ 곡 추가는 목록 안, 마지막 곡 아래에 붙입니다 */
  const addBtn=document.createElement('button');
  addBtn.type='button'; addBtn.className='oc-theme-add'; addBtn.setAttribute('data-editonly','');
  addBtn.innerText='＋ 곡 추가';
  addBtn.addEventListener('click', async ()=>{
    if(!isLoggedIn) return;
    songs.push({ id:Date.now(), cover:'', title:'', artist:'', lyrics:'' });
    await host.save();
    renderThemeSongs(host);
  });

  if(!songs.length){
    // 곡이 없을 때는 추가 버튼이 칸 맨 위에 옵니다
    list.appendChild(addBtn);
    const empty=document.createElement('div');
    empty.className='oc-theme-empty';
    empty.innerText = isLoggedIn ? '아직 넣은 곡이 없어요.' : '등록된 곡이 없어요.';
    list.appendChild(empty);
    return;
  }
  songs.forEach((s, i)=>{
    const row=document.createElement('div');
    row.className='oc-theme-row'+(i===host.idx?' current':'');
    row.dataset.songId = String(s.id);   // 순서를 바꿀 때 밀려나는 움직임을 짝지어 주는 표시
    row.innerHTML =
      `<span class="oc-theme-grip" draggable="true" title="끌어서 순서 변경">::</span>`
      + `<div class="oc-theme-art"></div>`
      + `<div class="oc-theme-meta">`
      +   `<div class="oc-theme-title" contenteditable="${isLoggedIn}">${escapeHtml(s.title)}</div>`
      +   `<div class="oc-theme-artist" contenteditable="${isLoggedIn}">${escapeHtml(s.artist)}</div>`
      + `</div>`
      + `<button type="button" class="oc-theme-mini oc-theme-del" data-editonly>삭제</button>`
      /* 가사는 고른 곡에서만 펼쳐집니다 */
      + `<div class="oc-theme-lyrics" contenteditable="${isLoggedIn}">${escapeHtml(s.lyrics||'')}</div>`;

    const artEl=row.querySelector('.oc-theme-art');
    if(s.cover) applyThumbBg(artEl, s.cover, 32);
    else artEl.classList.add('no-cover');
    artEl.addEventListener('click', (e)=>{
      if(!isLoggedIn) return;
      e.stopPropagation();
      const input=document.createElement('input'); input.type='file'; input.accept='image/*';
      input.addEventListener('change', async ()=>{
        const f=input.files[0]; if(!f) return;
        s.cover = await fileToDataUrl(f);
        await host.save(); renderThemeSongs(host);
      });
      input.click();
    });

    const bindText=(sel, field)=>{
      const el=row.querySelector(sel);
      el.addEventListener('blur', ()=>{
        if(!isLoggedIn) return;
        if(s[field]===el.innerText) return;
        s[field]=el.innerText;
        host.save(); renderThemeSongs(host);
      });
      el.addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ e.preventDefault(); el.blur(); } });
    };
    bindText('.oc-theme-title','title');
    bindText('.oc-theme-artist','artist');
    /* 가사는 줄바꿈을 그대로 쓰므로 innerText 로 주고받습니다 */
    const lyr=row.querySelector('.oc-theme-lyrics');
    lyr.addEventListener('click', (e)=> e.stopPropagation());
    lyr.addEventListener('blur', ()=>{
      if(!isLoggedIn) return;
      if(s.lyrics===lyr.innerText) return;
      s.lyrics=lyr.innerText;
      host.save();
    });

    row.querySelector('.oc-theme-del').addEventListener('click', async (e)=>{
      e.stopPropagation();
      if(!isLoggedIn) return;
      if(!await siteConfirm(`'${s.title||'이 곡'}' 을 목록에서 뺄까요?`)) return;
      songs.splice(i,1);
      if(host.idx>=songs.length) host.idx=0;
      await host.save(); renderThemeSongs(host);
    });
    /* 줄을 누르면 위 칸으로 올라오고 가사가 펼쳐집니다 */
    row.addEventListener('click', ()=> setThemeIdx(host, i));
    /* 처음 그릴 때는 열리는 장면 없이 제 모양으로 둡니다 */
    setLyricsOpen(row.querySelector('.oc-theme-lyrics'), i === host.idx, false);

    /* 손잡이(::)를 끌어 순서를 바꿉니다. 제목·아티스트가 글자 편집 칸이라
       줄 전체를 끌게 하면 글자 선택이 안 되므로 손잡이만 draggable 입니다. */
    /* 잡고 움직이는 동안 다른 줄이 실시간으로 밀려납니다 (갤러리와 같은 방식).
       놓는 순간에 한꺼번에 바뀌는 게 아니라, 지나가는 자리마다 자리를 내줍니다. */
    const grip=row.querySelector('.oc-theme-grip');
    if(grip && isLoggedIn){
      grip.addEventListener('dragstart', (e)=>{
        draggedSongRow = row;
        row.classList.add('dragging');
        if(e.dataTransfer){ e.dataTransfer.effectAllowed='move'; e.dataTransfer.setData('text/plain','song'); }
      });
      grip.addEventListener('dragend', async ()=>{
        row.classList.remove('dragging');
        if(!draggedSongRow){ return; }
        draggedSongRow = null;
        /* 화면에 놓인 순서를 그대로 목록에 옮겨 담습니다 */
        const order = Array.from(list.querySelectorAll('.oc-theme-row')).map(el=> el.dataset.songId);
        const playing = songs[host.idx];          // 듣던 곡은 그대로 따라가게
        songs.sort((a,b)=> order.indexOf(String(a.id)) - order.indexOf(String(b.id)));
        const back = songs.indexOf(playing);
        host.idx = back<0 ? 0 : back;
        renderThemeSongs(host);
        await host.save();
      });
    }
    list.appendChild(row);
  });
  list.appendChild(addBtn);
}

/* ---- 메시지 (PAIR) ----
   카톡처럼 주고받는 화면입니다. 캐릭터(상대)는 왼쪽, 페르소나(나)는 오른쪽.
   사진과 파일은 말풍선 안에 배열로 따로 담습니다 — 본문 HTML 안에 넣으면
   저장할 때 큰 파일이 문서에 그대로 들어가 용량 제한에 걸립니다.
   (배열에 담긴 data URL 은 firebase-store 가 알아서 따로 떼어 저장합니다) */
function renderMessages(p){
  const list=document.getElementById('pdMsgList');
  if(!list) return;
  if(!Array.isArray(p.messages)) p.messages = [];
  const msgs = p.messages;
  const save = ()=> savePair();
  list.innerHTML='';

  if(!msgs.length){
    const empty=document.createElement('div');
    empty.className='msg-empty';
    empty.innerText = isLoggedIn ? '아직 주고받은 말이 없어요.' : '등록된 메시지가 없어요.';
    list.appendChild(empty);
  }

  msgs.forEach((m, i)=>{
    const row=document.createElement('div');
    row.className='msg-row '+(m.side==='persona'?'persona':'char');
    /* 페르소나는 오른쪽에서 시작하므로 삭제 버튼이 말풍선 왼쪽에 옵니다 */
    const delBtn = `<button type="button" class="msg-del" title="삭제">✕</button>`;
    /* 보기 모드에서 내용이 없으면 글자 칸을 아예 그리지 않습니다 —
       그래야 사진만 있는 말풍선이 사진에 딱 맞게 붙습니다. */
    const showText = isLoggedIn || !!(m.text||'').trim();
    const bubble =
      `<div class="msg-bubble">`
      /* data-editonly 를 쓰지 않습니다 — 그 전역 규칙이 아래 .editing 규칙을
         눌러버려서 항상 보이게 됩니다. 편집 모드 여부는 .editing 쪽에서 봅니다. */
      +   `<div class="msg-tools">`
      +     `<button type="button" class="msg-tool msg-img">사진</button>`
      /* 사진을 누르면 크게 보기가 열리므로 지우기는 여기 버튼으로 합니다 */
      +     ((m.images||[])[0] ? `<button type="button" class="msg-tool msg-img-del">사진 삭제</button>` : '')
      +   `</div>`
      +   `<div class="msg-imgs"></div>`
      +   (showText ? `<div class="msg-text" contenteditable="${isLoggedIn}"></div>` : '')
      + `</div>`;
    row.innerHTML = (m.side==='persona') ? (delBtn + bubble) : (bubble + delBtn);

    const textEl=row.querySelector('.msg-text');
    if(textEl){
      textEl.innerText = m.text || '';
      textEl.addEventListener('blur', ()=>{
        if(!isLoggedIn) return;
        if(m.text===textEl.innerText) return;
        m.text=textEl.innerText;
        save();
      });
    }

    /* 사진 — 한 말풍선에 한 장만 들어갑니다 */
    const imgs=row.querySelector('.msg-imgs');
    const shot = (m.images||[])[0];
    if(shot){
      const im=document.createElement('img');
      im.src=imgUrl(shot);
      whenImgArrives(shot, im, ()=>{ im.src = imgUrl(shot); });
      im.addEventListener('click', ()=> openGalleryLightbox([shot], 0));
      imgs.appendChild(im);
    }

    /* 사진 버튼은 이 말풍선을 고치는 동안에만 위에 뜹니다 */
    row.querySelectorAll('.msg-tool').forEach(b=> b.addEventListener('mousedown', e=> e.preventDefault()));
    row.addEventListener('focusin', ()=> setEditingMsgRow(row));
    row.addEventListener('click', (e)=>{ if(isLoggedIn && !e.target.closest('.msg-del')) setEditingMsgRow(row); });

    row.querySelector('.msg-img').addEventListener('click', ()=>{
      if(!isLoggedIn) return;
      const input=document.createElement('input');
      input.type='file'; input.accept='image/*';
      input.addEventListener('change', async ()=>{
        const f=input.files[0]; if(!f) return;
        m.images=[ await fileToDataUrl(f) ];   // 있던 사진은 갈아 끼웁니다
        await save(); renderMessages(p);
      });
      input.click();
    });
    const imgDel=row.querySelector('.msg-img-del');
    if(imgDel) imgDel.addEventListener('click', async ()=>{
      if(!isLoggedIn) return;
      m.images=[];
      await save(); renderMessages(p);
    });

    /* 말풍선 자체를 지우는 ✕ (파일 줄의 ✕ 는 위에서 따로 걸었습니다) */
    const rowDel = (m.side==='persona') ? row.firstElementChild : row.lastElementChild;
    if(rowDel && rowDel.classList.contains('msg-del')){
      rowDel.addEventListener('click', async (e)=>{
        e.stopPropagation();
        if(!isLoggedIn) return;
        if(!await siteConfirm('이 말풍선을 지울까요?')) return;
        msgs.splice(i,1);
        await save(); renderMessages(p);
      });
    }
    list.appendChild(row);
  });

  /* 목록 끝의 추가 버튼 두 개 */
  const addRow=document.createElement('div');
  addRow.className='msg-add-row';
  const mk=(side, label)=>{
    const b=document.createElement('button');
    b.type='button'; b.className='msg-add'; b.innerText=label;
    b.addEventListener('click', async ()=>{
      if(!isLoggedIn) return;
      msgs.push({ id:Date.now(), side, text:'', images:[] });
      await save();
      renderMessages(p);
      const rows=list.querySelectorAll('.msg-row');
      const last=rows[rows.length-1];
      if(last){ setEditingMsgRow(last); last.querySelector('.msg-text').focus(); }
      list.scrollTop = list.scrollHeight;
    });
    return b;
  };
  addRow.appendChild(mk('char',    '＋ ' + ((p.char && p.char.name) || '상대')));
  addRow.appendChild(mk('persona', '＋ ' + ((p.persona && p.persona.name) || '나')));
  list.appendChild(addRow);
}
/* 지금 고치는 중인 말풍선 하나에만 표시를 남깁니다 */
function setEditingMsgRow(row){
  document.querySelectorAll('.msg-row.editing').forEach(r=>{ if(r!==row) r.classList.remove('editing'); });
  if(row) row.classList.add('editing');
}
document.addEventListener('click', (e)=>{
  if(e.target.closest && e.target.closest('.msg-row')) return;
  document.querySelectorAll('.msg-row.editing').forEach(r=> r.classList.remove('editing'));
});

/* ---- OC 자유 텍스트 서식 ---- */
function saveOcFree(){
  const o=getCurrentOc();
  const el=document.getElementById('ocFree');
  if(!o || !el || !isLoggedIn) return;
  const html=editorHtml('ocFree');
  if(o.freeText===html) return;
  o.freeText=html;
  saveOc();
}
/* 지금 커서(선택 시작점)에 실제로 걸려 있는 글자 크기 */
function selectionFontSize(editor){
  const sel=window.getSelection();
  if(!sel || !sel.rangeCount) return null;
  const range=sel.getRangeAt(0);
  let node=range.startContainer;
  // selectNodeContents 로 잡으면 startContainer 가 요소입니다 — 안으로 한 칸 들어갑니다
  if(node.nodeType===1) node=node.childNodes[range.startOffset] || node;
  if(node && node.nodeType===3) node=node.parentNode;
  if(!node || !editor.contains(node)) node=editor;
  return parseFloat(getComputedStyle(node).fontSize) || null;
}

/* 글자 크기를 1px 씩 올리고 내립니다.
   execCommand('fontSize') 는 1~7 단계뿐이라 px 을 직접 못 넣습니다. 그래서
   7 로 한 번 감싸 브라우저가 선택 영역을 알아서 잘라주게 한 뒤,
   그 껍데기를 실제 크기를 적은 span 으로 바꿔 답니다.
   기준 크기는 execCommand 를 부르기 *전에* 재둬야 합니다 —
   크롬이 이미 걸려 있던 span 을 <font> 로 통째로 바꿔버리기 때문입니다. */
/* 글자 크기는 이제 숫자 칸 하나로 고칩니다(.rt-size — 아래 initSizeBoxes).
   pick 은 지금 크기를 받아 새 크기를 돌려주는 함수입니다 — 숫자를 적으면
   ()=>그 숫자, ↑↓ 는 b=>b±1. 골라 둔 글이 없으면 아무것도 하지 않고 false. */
function stepFontSize(editorId, delta){ return applyFontSize(editorId, b=> b + delta); }
function applyFontSize(editorId, pick){
  const editor=document.getElementById(editorId);
  if(!editor) return false;
  const sel=window.getSelection();
  if(!sel || !sel.rangeCount || sel.isCollapsed) return false;
  if(!editor.contains(sel.getRangeAt(0).commonAncestorContainer)) return false;
  const base=selectionFontSize(editor) || 12.5;
  const next=clamp(Math.round(pick(base) * 10) / 10, SIZE_MIN, SIZE_MAX);
  if(!isFinite(next)) return false;
  document.execCommand('styleWithCSS', false, false);
  document.execCommand('fontSize', false, '7');
  const made=[];
  editor.querySelectorAll('font[size="7"]').forEach(f=>{
    const span=document.createElement('span');
    span.style.fontSize=next+'px';
    while(f.firstChild) span.appendChild(f.firstChild);
    // 안쪽에 따로 지정돼 있던 크기는 걷어냅니다 —
    // 겹겹이 쌓이면 다음에 누를 때 기준이 흔들립니다
    span.querySelectorAll('[style*="font-size"]').forEach(el=>{
      el.style.fontSize='';
      if(!el.getAttribute('style')) el.removeAttribute('style');
    });
    f.replaceWith(span);
    made.push(span);
  });
  // 이어서 한 번 더 누를 수 있게 방금 바꾼 자리를 다시 선택해 둡니다
  if(made.length){
    const r=document.createRange();
    r.setStartBefore(made[0]);
    r.setEndAfter(made[made.length-1]);
    sel.removeAllRanges();
    sel.addRange(r);
  }
  return made.length > 0;
}

/* ---- 글자 크기 숫자 칸 (.rt-size) ----
   ˄ ˅ 단추 둘을 숫자 칸 하나로 바꿨습니다 — 1px 씩 눌러 올리는 것은 직관적이지
   않아서 불편했습니다(주인 요청). 서식 줄 일곱 벌(ARCHIVE·LOG·OC 자유 글·메모 둘·
   PAIR 프로필 둘)이 모두 이 함수 하나로 묶입니다. 어느 글 칸인지는 data-size-for.

   · 글을 고르면 그 글의 지금 크기가 칸에 뜹니다(selectionchange).
   · 칸에 숫자를 적고 Enter → 고른 글에 그 크기. 칸 안에서 ↑↓ → 1px 씩.
   · **고른 구간은 칸이 기억해 둡니다.** 숫자 칸에 커서가 가는 순간 글 칸의
     선택이 풀리기 때문에, 선택이 글 칸 안에서 바뀔 때마다 복사해 두었다가
     적용할 때 되돌려 놓습니다. 단추는 mousedown 을 막아 선택을 지켰지만,
     입력칸은 커서를 받아야 하므로 그 방법을 쓸 수 없습니다.
   · 메모 칸은 커서가 빠질 때 화면을 새로 그려서(코드 블록 꾸미기) 기억한 구간이
     사라집니다 — 그래서 커서가 이 칸으로 올 때만은 다시 그리지 않습니다
     (fillMemoBox 의 onblur). */
const SIZE_MIN = 8, SIZE_MAX = 40;
function initSizeBoxes(){
  const boxes = [...document.querySelectorAll('.rt-size[data-size-for]')];
  if(!boxes.length) return;
  const fmt = (px)=> px ? String(Math.round(px * 10) / 10) : '';
  document.addEventListener('selectionchange', ()=>{
    const sel = window.getSelection();
    if(!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0);
    boxes.forEach(box=>{
      const ed = document.getElementById(box.dataset.sizeFor);
      if(!ed || !ed.contains(r.commonAncestorContainer)) return;
      box._range = r.cloneRange();
      if(document.activeElement !== box) box.value = fmt(selectionFontSize(ed));
    });
  });
  boxes.forEach(box=>{
    const id = box.dataset.sizeFor;
    /* 기억해 둔 구간을 글 칸에 되돌립니다. 그 사이 글 칸이 다시 그려졌으면
       (구간이 떨어져 나갔으면) 되돌릴 수 없으니 false. */
    const restore = ()=>{
      const ed = document.getElementById(id);
      const r = box._range;
      if(!ed || !r || r.collapsed || !ed.contains(r.commonAncestorContainer)) return false;
      ed.focus({preventScroll:true});
      const sel = window.getSelection();
      sel.removeAllRanges(); sel.addRange(r);
      return true;
    };
    const apply = (pick)=>{
      if(!restore()) return false;
      const ok = applyFontSize(id, pick);
      const sel = window.getSelection();
      if(sel && sel.rangeCount) box._range = sel.getRangeAt(0).cloneRange();
      box.value = fmt(selectionFontSize(document.getElementById(id)));
      return ok;
    };
    /* 숫자 칸에 커서가 가면 글 칸의 선택 표시가 사라져, 고른 것이 풀린 것처럼
       보였습니다(주인 지적 — 실제로는 기억하고 있었습니다). 칸에 있는 동안
       기억한 구간을 선택과 같은 색으로 칠해 둡니다(::highlight(rt-size-keep)). */
    const keepOn = ()=>{
      try{
        const ed = document.getElementById(id);
        const r = box._range;
        if(window.CSS && CSS.highlights && r && !r.collapsed && ed && ed.contains(r.commonAncestorContainer))
          CSS.highlights.set('rt-size-keep', new Highlight(r));
      }catch(_){}
    };
    const keepOff = ()=>{ try{ if(window.CSS && CSS.highlights) CSS.highlights.delete('rt-size-keep'); }catch(_){} };
    box._keepOn = keepOn;
    box.addEventListener('focus', ()=>{ box.select(); keepOn(); });
    box.addEventListener('blur', keepOff);
    /* 테두리 상자 안의 'px' 나 빈 자리를 눌러도 숫자 칸으로 갑니다. mousedown 을
       막고 직접 옮기는 까닭: 그냥 두면 상자를 누른 순간 글 칸에서 커서가 빠지고
       (어디로 가는지 모르는 채로) 메모 칸이 다시 그려져 기억한 구간이 사라집니다. */
    const wrap = box.closest('.rt-size-box');
    if(wrap) wrap.addEventListener('mousedown', (e)=>{
      if(e.target === box) return;
      e.preventDefault();
      box.focus();
    });
    box.addEventListener('keydown', (e)=>{
      e.stopPropagation();   // 화면 단축키(Escape 로 나가기 등)가 받지 않게
      if(e.key === 'Enter'){
        e.preventDefault();
        const v = parseFloat(String(box.value).replace(',', '.'));
        if(!isFinite(v)) return;
        apply(()=> v);         // 커서는 글 칸으로 돌아가 바뀐 글이 골라진 채로 남습니다
      }else if(e.key === 'ArrowUp' || e.key === 'ArrowDown'){
        e.preventDefault();
        const d = e.key === 'ArrowUp' ? 1 : -1;
        if(apply(b=> b + d)){ box.focus({preventScroll:true}); box.select(); keepOn(); }
      }else if(e.key === 'Escape'){
        e.preventDefault();
        restore();             // 바꾸지 않고 글 칸으로 돌아갑니다
      }
    });
    /* 칸을 떠날 때 글 칸으로 돌아가는 것이 아니면, 메모 칸이 건너뛴 다시 그리기를
       해 둡니다(코드 블록이 원문 ``` 그대로 남지 않게). */
    box.addEventListener('blur', (e)=>{
      const ed = document.getElementById(id);
      if(ed && ed._paint && e.relatedTarget !== ed) ed._paint();
    });
  });
}
/* 자유 글 서식 툴바 — OC 자유 텍스트 칸과 메모 칸이 함께 씁니다.
   툴바가 세 벌(OC 자유 글, OC 메모, PAIR 메모)이라 버튼을 id 로 찾을 수 없어,
   무슨 버튼인지는 data-rt 로 적어둡니다(B·I·U·S 는 예전처럼 data-cmd). */
function bindFreeToolbar(toolbar, editorId, save){
  const editor = toolbar && document.getElementById(editorId);
  if(!toolbar || !editor) return;
  /* 어느 단추를 누르든 글 칸을 먼저 '고쳐 쓸 수 있는 상태'로 만듭니다.
     메모 칸은 보여줄 때 ``` 을 코드 블록으로 바꿔두므로, 그 상태에서 고치면
     저장할 원문이 아니게 됩니다(_toRaw 가 원문으로 되돌립니다).
     이미 커서가 있으면 focus() 는 아무 일도 하지 않아 골라둔 구간이 그대로입니다. */
  /* preventScroll 이 꼭 필요합니다 — 메모 칸은 옆으로 밀어 넘기는 칸 안에 있어서,
     아직 화면 밖에 있는 장의 글 칸에 커서를 주면 브라우저가 그 칸을 보이게
     하려고 바깥 상자를 몰래 굴립니다. 그 상자는 overflow:hidden 이라 굴러간
     만큼 되돌아오지 않고 칸 전체가 어긋난 채 남습니다. */
  const enter = ()=>{ if(editor._toRaw) editor._toRaw(); editor.focus({preventScroll:true}); };
  // 버튼을 눌러도 본문 선택이 풀리지 않도록
  toolbar.querySelectorAll('button').forEach(b=> b.addEventListener('mousedown', e=> e.preventDefault()));
  toolbar.querySelectorAll('button[data-cmd]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      enter();
      if(btn.dataset.cmd==='blockquote') insertBlockquote(editorId);
      else document.execCommand(btn.dataset.cmd, false, null);
      save();
    });
  });
  const color = toolbar.querySelector('.rt-color');
  if(color) color.addEventListener('input', (e)=>{
    enter();
    document.execCommand('foreColor', false, e.target.value);
    save();
  });
  const on = (key, fn)=>{
    const btn = toolbar.querySelector('[data-rt="'+key+'"]');
    if(btn) btn.addEventListener('click', ()=>{ enter(); fn(); save(); });
  };
  /* 글자 크기는 숫자 칸(.rt-size)이라 여기서 묶지 않습니다 — initSizeBoxes */
  on('fold',     ()=> insertFoldBlock(editorId));
  on('copybox',  ()=> insertCopyBox(editorId));
  const lnk = toolbar.querySelector('[data-rt="link"]');
  if(lnk) lnk.addEventListener('click', ()=>{ enter(); openPostLink(editorId, save); });
  on('divider',  ()=>{ editor.focus(); document.execCommand('insertHTML', false, '<hr><br>'); });
  initFoldEnter(editorId);
  initCopyBoxKeys(editorId);
  initBlockquoteKeys(editorId);
}

/* ---- 메모 칸 (OC·PAIR 공용) ----
   오른쪽(가운데) 넘김 칸의 한 장입니다. 저장은 적은 그대로 두고, 보여줄 때만
   ``` 을 코드 블록으로 바꿉니다. 고쳐 쓸 때는 원문이 다시 보여야 하므로
   커서가 들어오면 되돌립니다 — 되돌리는 시점이 focus 가 아니라 mousedown 인
   것은, 커서가 놓이기 *전에* 글이 바뀌어야 누른 자리에 커서가 남기 때문입니다.
   그래서 편집 모드에서는 코드 블록의 복사 단추를 누를 수 없습니다(누르는 순간
   원문으로 돌아갑니다). 복사는 보기 모드에서 하는 것이라 그대로 둡니다. */
function fillMemoBox(editorId, obj, field, persist){
  const el = document.getElementById(editorId);
  if(!el) return;
  /* 지금 화면이 꾸며진 상태인지는 따로 표시해 두지 않고 화면을 직접 봅니다 —
     표시로 두면 focus 가 안 뜨는 경우(이미 커서가 있던 칸을 다시 그릴 때)에
     실제 화면과 어긋납니다. */
  const isDecorated = ()=> !!el.querySelector('.code-block');
  const showRaw = ()=>{ el.innerHTML = obj[field] || ''; };
  const paint   = ()=>{ showRaw(); applyCodeFences(el); markHighlights(el); };
  paint();
  el.contentEditable = isLoggedIn ? 'true' : 'false';
  el._toRaw = ()=>{ if(isLoggedIn && isDecorated()) showRaw(); };
  /* 복사 단추를 누른 것이면 그대로 둡니다 — 되돌리면 그 단추가 사라져
     복사가 되지 않습니다(위 initContentBlocks 의 설명과 한 쌍입니다). */
  el.onmousedown = (e)=>{
    if(e && e.target instanceof Element && e.target.closest('.cb-copy, .code-block-copy')) return;
    el._toRaw();
  };
  el.onfocus = el._toRaw;
  /* 저장은 언제나 이 함수로만 합니다 — 꾸며진(코드 블록이 만들어진) 화면을
     그대로 저장하면 원문의 ``` 이 사라져 다시는 고칠 수 없게 됩니다. */
  el._save = ()=>{
    if(!isLoggedIn || isDecorated()) return;
    const html = editorHtml(editorId);
    if(obj[field] === html) return;
    obj[field] = html;
    persist();
  };
  el._paint = ()=>{ if(document.activeElement !== el) paint(); };
  /* 글자 크기 숫자 칸으로 커서가 옮겨 갈 때는 다시 그리지 않습니다 — 다시 그리면
     그 칸이 기억해 둔 구간이 사라져 크기를 적용할 수 없습니다(initSizeBoxes).
     저장은 그대로 합니다. 숫자 칸을 떠날 때 다시 그려 줍니다(_paint). */
  el.onblur = (e)=>{
    el._save();
    const to = e && e.relatedTarget;
    if(to && to.classList && to.classList.contains('rt-size') && to.dataset.sizeFor === editorId) return;
    /* 색 고르기 창의 HEX 칸으로 갈 때도 마찬가지입니다 — 창이 기억해 둔 구간을 지킵니다 */
    if(to && to.closest && to.closest('.rt-cpick')) return;
    /* 링크 창으로 갈 때도 다시 그리지 않습니다 — 기억해 둔 구간이 사라집니다 */
    if(to && to.closest && to.closest('#modalPostLink')) return;
    paint();
  };
}
function saveMemoBox(editorId){
  const el = document.getElementById(editorId);
  if(el && el._save) el._save();
}

(function initFreeToolbars(){
  bindFreeToolbar(document.querySelector('.rt-toolbar-ocfree'), 'ocFree', saveOcFree);
  bindFreeToolbar(document.querySelector('#ocSidePages .rt-toolbar-memo'), 'ocMemo',
    ()=> saveMemoBox('ocMemo'));
  bindFreeToolbar(document.querySelector('#pdSidePages .rt-toolbar-memo'), 'pdMemo',
    ()=> saveMemoBox('pdMemo'));
})();

function fillOcDetail(o){
  const title=document.getElementById('ocTitleInput');
  title.value=o.title; title.readOnly=!isLoggedIn;
  title.oninput=()=>{ if(!isLoggedIn)return; o.title=title.value; saveOc(); renderOcPosts(); };

  const sub=document.getElementById('ocSubtitleInput');
  sub.value=o.subtitle; sub.readOnly=!isLoggedIn;
  // 캐치프레이즈는 목록 카드에도 나오므로 함께 다시 그립니다
  sub.oninput=()=>{ if(!isLoggedIn)return; o.subtitle=sub.value; saveOc(); renderOcPosts(); };

  /* 대사 한 줄 — 보기 모드에서 비어 있으면 따옴표만 남으므로 줄째로 감춥니다 */
  const quote=document.getElementById('ocQuote');
  if(quote){
    quote.innerText = o.quote || '';
    quote.contentEditable = isLoggedIn ? 'true' : 'false';
    quote.onblur=()=>{ if(!isLoggedIn) return; if(o.quote===quote.innerText) return; o.quote=quote.innerText; saveOc(); };
    quote.onkeydown=(e)=>{ if(e.key==='Enter'){ e.preventDefault(); quote.blur(); } };
    const row=quote.closest('.oc-quote');
    if(row) row.style.display = (!isLoggedIn && !(o.quote||'').trim()) ? 'none' : '';
  }

  bindMeta('ocProfileName','name',o.profile, saveOc);
  bindMeta('ocProfileSub','subtitle',o.profile, saveOc);
  bindMetaContainer('ocMeta', o.profile, saveOc, 8);
  renderOcKeywords(o);
  OC_THEME_HOST.idx = 0;
  renderThemeSongs(OC_THEME_HOST);
  fillMemoBox('ocMemo', o, 'memo', saveOc);
  if(ocSidePager) ocSidePager.set(0, false);   // 오른쪽 칸은 언제나 세로 이미지부터

  const free=document.getElementById('ocFree');
  free.innerHTML = o.freeText || '';
  markHighlights(free);
  free.contentEditable = isLoggedIn ? 'true' : 'false';
  // 접기 블록이 들어갈 수 있으므로 editorHtml 로 꺼냅니다 (펼친 상태는 떼고 저장)
  free.onblur=()=> saveOcFree();

  if(ocHeaderAdj) ocHeaderAdj.paint();
  if(ocProfileAdj) ocProfileAdj.paint();
  if(ocSideAdj) ocSideAdj.paint();
  bindRichTextToolbars();

  /* 갤러리·로그 엔진을 OC 창 쪽으로 돌려놓습니다 */
  galleryHost = OC_GALLERY_HOST;
  logHost = OC_LOG_HOST;
  pdLogPage = 1;
  currentLogFolderId = o.logFolders[0].id;
  logSelectMode = false; logSelectedIds.clear();
  currentGalleryFolderId = o.galleryFolders[0].id;
  galleryPage = 1;
  gallerySelectMode = false;
  gallerySelectedIdx.clear();
  const g = OC_GALLERY_HOST.root;
  if(g){
    g.querySelector('.gallery-select-info').style.display='none';
    g.querySelector('.gallery-select-delete').style.display='none';
    const st=g.querySelector('.gallery-select-toggle');
    st.innerHTML=GF_ICON_CHECK; st.classList.remove('active');
  }
  setOcPage(0, false);
  renderLogList(o);
  renderGallery(o);
}

function openOcDetail(id){
  currentOcId = id;
  const o = getCurrentOc();
  if(!o) return;
  prefetchDetailImgs(o);   // 갤러리를 뺀 첫 화면 사진만
  /* 화면을 먼저 켜고 나서 그립니다 (PAIR 과 같은 이유 — 위 주석 참고) */
  ocListPage = ocPage;
  openDetailView('oc-detail');
  fillOcDetail(o);
  // 혹시 폭이 아직 안 잡혔을 때를 대비한 한 번 더
  setTimeout(()=>{
    if(ocProfileAdj) ocProfileAdj.paint();
    if(ocSideAdj) ocSideAdj.paint();
    if(ocHeaderAdj) ocHeaderAdj.paint();
  });
}

function initOcDetail(){
  ocHeaderAdj = createAdjustable(document.getElementById('ocHeaderImgBox'),
    ()=>{ const o=getCurrentOc(); return o ? o.headerImage : blankImg(); },
    (v)=>{ const o=getCurrentOc(); if(!o) return; o.headerImage=v; saveOc(); renderOcPosts(); });
  ocProfileAdj = createAdjustable(document.getElementById('ocProfileImgBox'),
    ()=>{ const o=getCurrentOc(); return o ? o.profile.image : blankImg(); },
    (v)=>{ const o=getCurrentOc(); if(!o) return; o.profile.image=v; saveOc(); });
  ocSideAdj = createAdjustable(document.getElementById('ocSideImgBox'),
    ()=>{ const o=getCurrentOc(); return o ? o.sideImage : blankImg(); },
    (v)=>{ const o=getCurrentOc(); if(!o) return; o.sideImage=v; saveOc(); });

  bindPageGestures(document.getElementById('ocPages'),
    (d)=> setOcPage(ocPageIdx + d), '.oc-page');
}

/* ---- 상세 창의 장 넘김 제스처 (OC · PAIR 공용) ----
   세로 휠 / 휠(가운데) 버튼 끌기 / 세로 스와이프로 한 장씩 넘깁니다.
   step(+1|-1) 하나만 넘기면 되고, paneSel 은 좁은 화면에서 장 자체가
   스크롤될 때 그 스크롤을 먼저 쓰도록 하기 위한 선택자입니다. */
function bindPageGestures(el, step0, paneSel){
  if(!el) return;
  /* LOG 글 화면이 장 칸을 덮고 있는 동안에는 장을 넘기지 않습니다 —
     글을 읽으려고 굴린 것이 뒤에 깔린 장을 넘겨 버립니다. */
  const step = (d)=>{ if(logDetailOpen()) return; step0(d); };

  /* 테마곡 목록은 다릅니다 — 스크롤이 생겨 있으면 위아래 끝에 닿아도
     장을 넘기지 않고 그 칸에서만 스크롤합니다. 곡을 훑어보다가 창이
     넘어가버리면 곤란하기 때문입니다. 스크롤이 없으면 그냥 넘어갑니다. */
  const lockedByThemeList = (target)=>{
    if(!target || !target.closest) return false;
    const box = target.closest('.oc-theme-list');
    if(!box) return false;
    return box.scrollHeight > box.clientHeight + 1;
  };

  /* 안에서 따로 스크롤되는 칸(자유 텍스트 / LOG 카드 목록 / 소개글 / TIMELINE /
     메시지) 위에서는 그 칸이 끝까지 내려간 뒤에야 장을 넘깁니다.
     .log-cards-scroll 은 LOG 가 표에서 카드로 바뀌며 생긴 칸입니다 — 카드는
     길이가 제각각이라 스크롤이 생기므로 여기 없으면 목록을 내리는 도중
     장이 같이 넘어가 버립니다. 목록에 없는 칸은 스크롤이 없어 그냥 지나갑니다. */
  const INNER = '.oc-free-box, .side-memo-box, .log-table-scroll, .log-cards-scroll, '
              + '.pd-desc-box, .timeline-list, .msg-list, '
              /* 폰의 INFO 두 장 — 각각 제 안에서 굴러갑니다(makeInfoPager) */
              + '.pd-info-main, .pd-info-side, .oc-info-main, .oc-info-side, ' + paneSel;
  const consumedByInnerScroll = (target, down)=>{
    if(!target || !target.closest) return false;
    const box = target.closest(INNER);
    if(!box) return false;
    if(box.scrollHeight <= box.clientHeight + 1) return false;
    const atTop = box.scrollTop <= 0;
    const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
    return down ? !atBottom : !atTop;
  };

  let wheelLock = 0;
  el.addEventListener('wheel', (e)=>{
    // 안쪽에서 가로로 이미 처리한 휠(오른쪽 칸 / 갤러리)은 장 넘김에 쓰지 않습니다
    if(e.__ocHandled || wheelDeltaX(e)) return;
    if(Math.abs(e.deltaY) < 4) return;
    if(lockedByThemeList(e.target)) return;
    if(consumedByInnerScroll(e.target, e.deltaY>0)) return;
    const now = Date.now();
    if(now < wheelLock) return;
    wheelLock = now + 600;      // 한 번 굴릴 때 한 장만 넘어가게
    step(e.deltaY>0 ? 1 : -1);
  }, {passive:true});

  /* 휠(가운데) 버튼을 누른 채 위아래로 끌면 장이 넘어갑니다.
     높이가 고정이라 크롬의 오토스크롤이 뜨지 않으므로 대신 붙였습니다.
     좌우로 끄는 것은 오른쪽 칸(makeSidePager)이 따로 받습니다. */
  let my=null, midMoved=false;
  el.addEventListener('pointerdown', (e)=>{
    if(e.button!==1) return;
    e.preventDefault();
    my=e.clientY; midMoved=false;
    try{ el.setPointerCapture(e.pointerId); }catch(_){}
  });
  el.addEventListener('pointermove', (e)=>{
    if(my===null) return;
    const dy=e.clientY-my;
    if(Math.abs(dy) < 60 || midMoved) return;
    midMoved=true;
    step(dy<0 ? 1 : -1);
  });
  const endMid=()=>{ my=null; };
  el.addEventListener('pointerup', endMid);
  el.addEventListener('pointercancel', endMid);
  el.addEventListener('auxclick', (e)=>{ if(e.button===1) e.preventDefault(); });

  /* 손가락 위아래 스와이프. 갤러리의 좌우 스와이프와는 방향으로 구분됩니다. */
  let y0=null, x0=0, startTarget=null;
  el.addEventListener('touchstart', (e)=>{
    if(e.touches.length!==1 || document.body.classList.contains('dragging-now')){ y0=null; return; }
    y0=e.touches[0].clientY; x0=e.touches[0].clientX; startTarget=e.target;
  }, {passive:true});
  el.addEventListener('touchend', (e)=>{
    if(y0===null) return;
    const dy=e.changedTouches[0].clientY-y0, dx=e.changedTouches[0].clientX-x0;
    y0=null;
    if(document.body.classList.contains('dragging-now')) return;
    if(Math.abs(dy)<50 || Math.abs(dy)<Math.abs(dx)) return;
    // 안에서 아직 더 스크롤될 곳이 남았으면 장을 넘기지 않습니다
    if(lockedByThemeList(startTarget)) return;
    if(consumedByInnerScroll(startTarget, dy<0)) return;
    step(dy<0 ? 1 : -1);
  }, {passive:true});
}

/* ---- OC 목록 버튼 ---- */
bindOnce(document.getElementById('ocWriteBtn'), async ()=>{
  if(!isLoggedIn) return;
  /* 카테고리 안에서 쓰면 지금 보고 있는 폴더에, '전체'에서 쓰면 잠금 여부와
     상관없이 맨 앞 카테고리의 맨 앞 폴더에 넣습니다 — '전체'에서는 폴더를
     고르는 단추 자체가 없으므로 남아 있던 폴더 id 를 쓰면 안 됩니다. */
  const type = newPostType(OC_CAT_NAV);
  const folders = ocFoldersOf(type);
  const folderId = (currentOcFilter !== 'all' && folders.some(f=>f.id===currentOcFolderId))
    ? currentOcFolderId : folders[0].id;
  const post = migrateOcPost({ id:Date.now(), folderId, type });
  state.ocPosts.unshift(post);     // 새 글은 맨 앞에
  await saveOc();
  ocPage = 1;
  renderOcPosts();
  openOcDetail(post.id);
});
const ocSelectBtnEl = document.getElementById('ocSelectBtn');
if(ocSelectBtnEl) ocSelectBtnEl.addEventListener('click', ()=>{
  ocSelectMode = !ocSelectMode;
  ocSelectedIds.clear();
  renderOcPosts();
});
function updateOcSelectCountLabel(){
  const el=document.getElementById('ocSelectCountLabel');
  if(el) el.innerText = `${ocSelectedIds.size}개 선택됨`;
}
const ocSelectDeleteBtnEl = document.getElementById('ocSelectDeleteBtn');
if(ocSelectDeleteBtnEl) ocSelectDeleteBtnEl.addEventListener('click', async ()=>{
  if(!isLoggedIn) return;
  if(ocSelectedIds.size===0){ alert('삭제할 글을 먼저 선택해주세요.'); return; }
  if(!await siteConfirm(`선택한 ${ocSelectedIds.size}개 글을 삭제할까요? 되돌릴 수 없습니다.`)) return;
  state.ocPosts = state.ocPosts.filter(x=> !ocSelectedIds.has(x.id));
  ocSelectedIds.clear();
  await saveOc();
  renderOcPosts();
});

/* ============================================================
   ARCHIVE
   ============================================================ */
let editingArcId = null;
let arcAttachments = [];

/* ---- 수정 모드 ----
   창을 띄우지 않고 지금 보고 있는 화면을 그대로 고치는 자리로 바꿉니다.
   갈리는 것은 <section> 에 붙는 .arcd-editing 하나뿐입니다 — 제목·부제목이
   입력칸으로, 본문이 편집기로, ⋮ 가 취소·게시로 바뀝니다.
   자리는 그대로이므로 무엇이 달라졌는지 눈으로 좇을 수 있습니다. */
function arcDetailEl(){ return document.getElementById('view-archive-detail'); }
function arcEditing(){ return !!arcDetailEl()?.classList.contains('arcd-editing'); }

/* 저장하지 않고 나가려 할 때 물어보기 위한 기준선.
   창일 때는 ✕ 와 바깥 클릭만 지키면 됐지만 화면에는 그 둘이 없으므로,
   취소·뒤로·Escape 세 곳이 모두 이 함수를 지나가게 했습니다.
   (LOG 글 화면도 같은 방식입니다 — logEditSnapshot / leaveLogEdit) */
let arcEditBaseline = null;
/* 견주는 값은 **저장될 모양**(editorHtml)이어야 합니다. 화면에 있는 그대로
   (innerHTML)를 쓰면, 글쓴이가 아무것도 건드리지 않아도 화면이 저 혼자 달라지는
   것들 때문에 '고친 것이 있다'로 잡힙니다 — HTML 상자의 미리보기 칸이 제 높이를
   알려 와 style="height:81px" 가 붙는 것이 그런 경우입니다(주인 지적: 아무것도
   안 건드렸는데 나갈 때 경고창이 떴습니다). editorHtml 은 저장할 때와 똑같이
   상자 속을 비우고 접기를 닫으므로, 접기를 펴 보기만 한 것도 이제 '고침'이
   아닙니다. */
function arcEditSnapshot(){
  return JSON.stringify([
    document.getElementById('arcTitleInput').value,
    document.getElementById('arcSubtitleInput').value,
    tagsText(parseTagInput(document.getElementById('arcTagsInput').value)),
    document.getElementById('arcCategoryInput').value,
    document.getElementById('arcFolderInput').value,
    editorHtml('arcContentEditor'),
    arcAttachments
  ]);
}
function arcEditDirty(){ return arcEditBaseline !== null && arcEditSnapshot() !== arcEditBaseline; }
function exitArcEdit(){
  clearImgSelection();   // 고른 사진 표시와 단추줄이 남지 않게
  arcEditBaseline = null;
  arcDetailEl()?.classList.remove('arcd-editing');
  if(typeof syncSwapEditMode === 'function') syncSwapEditMode();
}
/* 화면을 옮길 때 부르는 '완전 종료' — 수정 모드를 끄는 것에 더해 무엇을
   고치던 중이었는지도 잊습니다. exitArcEdit 만으로는 editingArcId 가 남아,
   다음에 그 화면에서 게시를 누르면 엉뚱한 글에 저장됩니다.
   editingArcId 를 여기서 건드리는 까닭: 그 변수가 선언된 자리 가까이에
   두어야 activateView(파일 앞쪽)에서 불러도 안전합니다. */
function endArcEditing(){
  exitArcEdit();
  editingArcId = null;
}
/* 나가도 되는지 묻고, 되면 수정 모드를 끕니다. 취소·뒤로·Escape 공용. */
async function leaveArcEdit(){
  if(arcEditDirty() && !(await siteConfirm('저장하지 않은 내용이 있어요. 그래도 나갈까요?', '나가기'))) return false;
  exitArcEdit();
  return true;
}

/* ---- 글쓰기 화면의 폴더 고르개 ----
   카테고리 고르개 왼쪽에 섭니다. 폴더는 카테고리마다 따로라서, 카테고리를
   바꾸면 그쪽 폴더로 목록을 다시 채웁니다(바꾼 카테고리에 같은 폴더가 없으면
   그 카테고리의 첫 폴더로 갑니다).
   비밀 폴더도 그대로 보여줍니다 — 글을 쓰는 사람은 주인뿐이고, 주인에게는
   folderLocked() 가 늘 false 입니다. 자물쇠는 어느 쪽이 비밀인지 알아볼 수
   있게 이름 뒤에 붙입니다. */
function fillArcFolderSelect(wantId){
  const sel = document.getElementById('arcFolderInput');
  const catSel = document.getElementById('arcCategoryInput');
  if(!sel || !catSel) return;
  const folders = arcFoldersOf(catSel.value);
  sel.innerHTML = folders.map(f=>
    `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}${f.secret?' 🔒':''}</option>`).join('');
  sel.value = folders.some(f=>f.id===wantId) ? wantId : folders[0].id;
  syncPickDDs();   // 화면에 보이는 드롭다운도 새 목록으로 맞춥니다
  if(typeof paintArcCrumb === 'function') paintArcCrumb();
}
document.getElementById('arcCategoryInput')?.addEventListener('change', ()=> fillArcFolderSelect(''));

/* ---- 고르개를 사이트 모양으로 ----
   브라우저 기본 <select> 는 기기마다 생김새가 달라 이 화면에서만 튀었습니다.
   상단바의 폴더 단추와 같은 모양으로 직접 그리되, **값은 그대로 <select> 가
   들고 있게** 둡니다(화면에서만 숨김). 그래서 저장·비교(arcEditSnapshot)·
   목록 채우기(fillArcFolderSelect)는 한 줄도 바뀌지 않았습니다.
   고른 값을 넣은 뒤에는 change 를 직접 울려 줍니다 — 사람이 고른 것과
   똑같이 보이게 해야 카테고리를 바꿨을 때 폴더 목록이 따라옵니다. */
const PICK_DDS = [];
function bindPickDD(sel){
  if(!sel || sel._pdd) return;
  const wrap = document.createElement('div');
  wrap.className = 'pick-dd';
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'pick-dd-btn';
  btn.innerHTML = '<span class="pdd-name"></span><span class="pdd-caret">▾</span>';
  const menu = document.createElement('div');
  menu.className = 'pick-dd-menu';
  wrap.appendChild(btn); wrap.appendChild(menu);
  sel.after(wrap);
  const sync = ()=>{
    const cur = sel.options[sel.selectedIndex];
    btn.querySelector('.pdd-name').innerText = cur ? cur.text : '';
    btn.title = cur ? cur.text : '';
    menu.innerHTML = '';
    Array.from(sel.options).forEach((op, i)=>{
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'pick-dd-item' + (i === sel.selectedIndex ? ' active' : '');
      item.innerText = op.text;
      item.addEventListener('click', (e)=>{
        e.stopPropagation();
        wrap.classList.remove('open');
        if(sel.value === op.value) return;
        sel.value = op.value;
        sel.dispatchEvent(new Event('change', { bubbles:true }));
        sync();
      });
      menu.appendChild(item);
    });
  };
  btn.addEventListener('click', (e)=>{
    e.stopPropagation();
    document.querySelectorAll('.pick-dd.open').forEach(o=>{ if(o!==wrap) o.classList.remove('open'); });
    /* 아래에 자리가 모자라면 위로 펼칩니다 — 창 안에서는 목록이 창 아래끝에
       걸려 잘립니다(주인 지적). 열기 직전에 한 번만 재면 됩니다. */
    if(!wrap.classList.contains('open')){
      const r = wrap.getBoundingClientRect();
      const menu = wrap.querySelector('.pick-dd-menu');
      const need = menu ? Math.min(menu.scrollHeight + 8, window.innerHeight * 0.5) : 0;
      wrap.classList.toggle('pick-up', (window.innerHeight - r.bottom) < need && r.top > need);
    }
    wrap.classList.toggle('open');
  });
  sel._pdd = { sync };
  PICK_DDS.push(sel);
  sync();
}
/* 화면에서 떨어져 나간 것은 목록에서 걷어냅니다 — 선택 줄의 고르개는
   분류가 바뀔 때마다 새로 그려지므로, 안 그러면 지난 것들이 계속 쌓입니다. */
function syncPickDDs(){
  for(let i = PICK_DDS.length - 1; i >= 0; i--){
    const sel = PICK_DDS[i];
    if(!sel.isConnected){ PICK_DDS.splice(i, 1); continue; }
    if(sel._pdd) sel._pdd.sync();
  }
}
/* 바깥을 누르거나 Escape 로 닫습니다 (폴더 드롭다운과 같은 방식) */
document.addEventListener('click', ()=>{
  document.querySelectorAll('.pick-dd.open').forEach(o=> o.classList.remove('open'));
});
document.addEventListener('keydown', (e)=>{
  if(e.key === 'Escape') document.querySelectorAll('.pick-dd.open').forEach(o=> o.classList.remove('open'));
});
/* 글쓰기 분류 · 폴더 고르개 — 제목 위 한 줄(arcCrumb)과 두 칸짜리 창(주인 요청).
   예전의 두 드롭다운(bindPickDD)을 대신합니다. 값은 숨긴 select 가 그대로 들고,
   고르면 change 를 직접 울려 카테고리 → 폴더 다시 채우기가 예전처럼 돕니다. */
let arcPopCat = null;     // 창 왼쪽에서 보고 있는 카테고리(아직 고르기 전)
function paintArcCrumb(){
  const btn = document.getElementById('arcCrumb');
  const cat = document.getElementById('arcCategoryInput');
  const fol = document.getElementById('arcFolderInput');
  if(!btn || !cat || !fol) return;
  const f = arcFoldersOf(cat.value).find(x=> x.id === fol.value);
  btn.innerHTML = '<span class="arcd-crumb-a">' + escapeHtml(navName('archive')) + '</span>'
    + '<span class="tb-dot">·</span><span class="arcd-crumb-a">' + escapeHtml(arcCatLabel(cat.value)) + '</span>'
    + '<span class="tb-dot">·</span><span class="arcd-crumb-f">' + escapeHtml(f ? f.name : '') + '</span>'
    + '<span class="arcd-crumb-caret" aria-hidden="true">▾</span>';
}
function paintArcPop(){
  const cat = document.getElementById('arcCategoryInput');
  const fol = document.getElementById('arcFolderInput');
  const cats = document.getElementById('arcPopCats');
  const folders = document.getElementById('arcPopFolders');
  if(!cat || !cats || !folders) return;
  const view = arcPopCat || cat.value;
  cats.innerHTML = '';
  Array.from(cat.options).forEach(op=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'arcd-pop-item' + (op.value === view ? ' on' : '');
    b.textContent = arcCatLabel(op.value);
    const show = ()=>{ if(arcPopCat !== op.value){ arcPopCat = op.value; paintArcPop(); } };
    b.addEventListener('mouseenter', show);
    b.addEventListener('click', (e)=>{ e.stopPropagation(); show(); });
    cats.appendChild(b);
  });
  folders.innerHTML = '';
  arcFoldersOf(view).forEach(f=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'arcd-pop-item' + ((view === cat.value && f.id === fol.value) ? ' on' : '');
    b.innerHTML = escapeHtml(f.name) + (f.secret ? FTAB_LOCK : '');
    b.addEventListener('click', (e)=>{
      e.stopPropagation();
      if(cat.value !== view){
        cat.value = view;
        cat.dispatchEvent(new Event('change', { bubbles:true }));   // 폴더 목록을 다시 채웁니다
      }
      fol.value = f.id;
      fol.dispatchEvent(new Event('change', { bubbles:true }));
      paintArcCrumb();
      setArcPop(false);
    });
    folders.appendChild(b);
  });
}
function setArcPop(open){
  const wrap = document.getElementById('arcCrumbWrap');
  if(!wrap) return;
  if(open){ arcPopCat = null; paintArcPop(); }   // 열 때는 지금 고른 카테고리부터
  wrap.classList.toggle('open', !!open);
}
(function initArcCrumb(){
  const btn = document.getElementById('arcCrumb');
  const wrap = document.getElementById('arcCrumbWrap');
  if(!btn || !wrap) return;
  btn.addEventListener('click', (e)=>{ e.stopPropagation(); setArcPop(!wrap.classList.contains('open')); });
  document.addEventListener('click', (e)=>{ if(!wrap.contains(e.target)) setArcPop(false); });
  document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape' && wrap.classList.contains('open')){ e.stopPropagation(); setArcPop(false); } }, true);
})();

/* enterLogEdit 과 같은 이유로, 사진·첨부가 다 온 뒤에 채웁니다 */
async function enterArcEdit(existingItem){
  editingArcId = existingItem ? existingItem.id : null;
  document.getElementById('arcCategoryInput').value = existingItem ? (existingItem.category||'ooc') : currentArchiveCategory;
  /* 고치던 글은 그 글이 든 폴더, 새 글은 지금 보고 있는 폴더에서 시작합니다 */
  fillArcFolderSelect(existingItem ? arcFolderIdOf(existingItem) : curArcFolderId(currentArchiveCategory));
  document.getElementById('arcTitleInput').value = existingItem ? existingItem.title : '';
  /* 부제목은 없어도 되는 칸입니다. 예전에 쓴 글에는 이 값 자체가 없으므로
     항상 || '' 로 받습니다. */
  document.getElementById('arcSubtitleInput').value = (existingItem && existingItem.subtitle) || '';
  document.getElementById('arcTagsInput').value = existingItem ? tagsText(existingItem.tags) : '';
  if(arcTagBoxPaint) arcTagBoxPaint();
  const editorEl = document.getElementById('arcContentEditor');
  editorEl.innerHTML = '';
  arcAttachments = [];
  renderArcAttachList();
  arcDetailEl().classList.add('arcd-editing');
  arcEditBaseline = null;
  document.getElementById('arcDetailBody').scrollTop = 0;
  if(existingItem && !(await window.SiteStore.ensure([existingItem.content, existingItem.files || []]))){
    /* enterLogEdit 과 같은 이유 — 빈 자리로 채운 뒤 저장하면 사진이 사라집니다 */
    exitArcEdit();
    alert('사진을 다 불러오지 못했어요. 이대로 수정하면 사진이 사라질 수 있어서 수정을 그만둡니다.\n인터넷 연결을 확인하고 다시 열어주세요.');
    return;
  }
  if(editingArcId !== (existingItem ? existingItem.id : null)) return;   // 그 사이 다른 글을 열었으면 그만
  editorEl.innerHTML = existingItem ? imgUrl(existingItem.content) : '';
  applyHtmlEmbeds(editorEl, true);   /* 저장된 HTML 상자에 탭·코드 칸을 세웁니다 */
  paintTocEditing(editorEl);         /* 목차 표시에 '게시하면 채워져요' 안내를 세웁니다 */
  markHighlights(editorEl);
  syncSwapEditMode();                /* OOC 글이면 복사 칸마다 치환 입력줄 */
  arcAttachments = existingItem && existingItem.files ? existingItem.files.slice() : [];
  renderArcAttachList();
  arcEditBaseline = arcEditSnapshot();
}

/* 새 글도 같은 화면에서 씁니다. 빈 글 화면이 수정 모드로 열리고, 게시를
   눌러야 실제로 만들어집니다 — 취소하면 아무것도 남지 않습니다. */
/* cat 을 주면 **그 분류로 먼저 들어간 뒤** 글쓰기를 엽니다 — ✦ MENU 의 WRITE 는
   HOME·PAIR 등 어디서나 누를 수 있으므로, 그래야 취소하고 나왔을 때 보이는
   목록과 사이드바 표시가 서로 맞습니다(backToArchiveList 는 화면만 켜고
   사이드바는 손대지 않습니다). 분류를 옮기면 새 글의 분류도 따라옵니다 —
   enterArcEdit 이 currentArchiveCategory 에서 시작하기 때문입니다.
   ARCHIVE 안의 '＋ 글쓰기' 는 cat 없이 불러 지금 보고 있는 분류에 씁니다. */
function openArcWrite(cat){
  if(!isLoggedIn) return;
  if(cat) openArchiveCategory(cat);
  if(currentArchiveCategory === 'review'){ openReviewCard(null); return; }
  arcListPage = arcPage;
  openDetailView('archive-detail');
  document.getElementById('arcViewTitle').innerText = '';
  document.getElementById('arcViewSub').innerText = '';
  document.getElementById('arcViewDate').innerText = '';
  document.getElementById('arcViewTags').innerHTML = '';
  document.getElementById('arcViewContent').innerHTML = '';
  document.getElementById('arcViewAttachSection').style.display = 'none';
  enterArcEdit(null);
}
document.getElementById('addArchiveBtn').addEventListener('click', ()=> openArcWrite());

/* 취소 — 고치던 글이 있으면 그 글을 읽는 자리로, 새 글이었으면 목록으로 */
/* 취소 단추는 없앴습니다(주인 결정 — ← 가 같은 일을 합니다). 옛 HTML 대비로만 남깁니다. */
document.getElementById('arcCancelBtn')?.addEventListener('click', async ()=>{
  const id = editingArcId;
  if(!(await leaveArcEdit())) return;
  editingArcId = null;
  const item = id ? state.archive.find(x=>x.id===id) : null;
  if(item) openArcView(item); else requestLeaveDetail();
});

document.querySelectorAll('.rt-toolbar-arc button[data-cmd]').forEach(btn=>{
  btn.addEventListener('mousedown', e=> e.preventDefault());
  btn.addEventListener('click', ()=>{
    const editor=document.getElementById('arcContentEditor');
    editor.focus();
    if(btn.dataset.cmd==='blockquote'){
      insertBlockquote('arcContentEditor');
    }else{
      document.execCommand(btn.dataset.cmd, false, null);
    }
  });
});
document.getElementById('arcColorInput').addEventListener('input', (e)=>{
  const editor=document.getElementById('arcContentEditor');
  editor.focus();
  document.execCommand('foreColor', false, e.target.value);
});
/* 형광펜 — 일반 글쓰기에는 없었습니다(주인 지적). LOG 와 같은 칠하기 함수입니다. */
document.getElementById('arcHlColor')?.addEventListener('input', (e)=>{
  document.getElementById('arcContentEditor').focus();
  applyHighlight(e.target.value);
});

initBlockquoteKeys('arcContentEditor');
/* 구분선 삽입 (LOG 편집기와 같은 방식) */
document.getElementById('arcCopyBoxBtn')?.addEventListener('click', ()=>{ insertCopyBox('arcContentEditor'); syncSwapEditMode(); });
bindLinkButton(document.getElementById('arcLinkInsBtn'), 'arcContentEditor');
document.getElementById('arcTocBtn')?.addEventListener('click', ()=> insertToc('arcContentEditor'));
const arcHtmlBtn = document.getElementById('arcHtmlBtn');
if(arcHtmlBtn){
  arcHtmlBtn.addEventListener('mousedown', e=> e.preventDefault());
  arcHtmlBtn.addEventListener('click', ()=> insertHtmlEmbed('arcContentEditor'));
}
const arcDividerBtn = document.getElementById('arcDividerBtn');
if(arcDividerBtn){
  arcDividerBtn.addEventListener('mousedown', e=> e.preventDefault());
  arcDividerBtn.addEventListener('click', ()=>{
    const editor=document.getElementById('arcContentEditor');
    editor.focus();
    document.execCommand('insertHTML', false, '<hr><br>');
  });
}

/* 글자 크기는 숫자 칸(.rt-size)입니다 — initSizeBoxes */
const arcFoldBtn = document.getElementById('arcFoldBtn');
if(arcFoldBtn){
  arcFoldBtn.addEventListener('mousedown', e=> e.preventDefault());
  arcFoldBtn.addEventListener('click', ()=> insertFoldBlock('arcContentEditor'));
}
initFoldEnter('arcContentEditor');
initCopyBoxKeys('arcContentEditor');

/* 이미지 삽입 + 삽입 후 삭제/이동 툴바 */
document.getElementById('arcInsertImageBtn').addEventListener('click', ()=>{
  /* 파일 선택창이 뜨는 동안 포커스가 옮겨가 선택이 풀리므로, 여는 시점의
     커서 위치를 기억해 뒀다가 넣기 직전에 되돌립니다 — 안 그러면 접기
     안에 있던 커서가 접기 밖으로 빠져나가 사진이 엉뚱한 자리에 들어갑니다. */
  const editorAtOpen = document.getElementById('arcContentEditor');
  const selAtOpen = window.getSelection();
  const rangeAtOpen = (selAtOpen.rangeCount && editorAtOpen.contains(selAtOpen.getRangeAt(0).commonAncestorContainer))
    ? selAtOpen.getRangeAt(0).cloneRange() : null;
  const input=document.createElement('input');
  input.type='file'; input.accept='image/*'; input.multiple = true;
  input.addEventListener('change', ()=> insertEditorImages('arcContentEditor', input.files, rangeAtOpen));
  input.click();
});
/* ============================================================
   본문 사진 — 툴바와 '가로 두 칸' 블록
   ------------------------------------------------------------
   사진 위에 커서를 올리면 위/아래로 옮기고 지우는 작은 줄이 뜹니다.
   사진을 다른 사진 위로 끌어다 놓으면 둘이 나란히 들어가는 두 칸짜리
   블록(.img-pair)이 만들어지고, 그 다음부터는 같은 줄의 단추로
   각 칸의 사진을 바꾸거나 좌우를 맞바꿉니다.
   블록은 통째로 하나의 덩어리라 contenteditable=false 로 둡니다 —
   그래야 편집기가 안쪽 칸 사이에 커서를 끼워 넣거나 칸을 쪼개지 않습니다.
   ============================================================ */
function removeImgToolbar(){ const t=document.querySelector('.img-toolbar'); if(t) t.remove(); }
/* ---- 지금 고른 사진 ----
   단추줄은 예전에 **사진 위에 커서를 올리면** 떴습니다. 그런데 단추는 사진
   바깥(위쪽)에 뜨다 보니, 손이 느리면 사진을 벗어나는 순간 줄이 사라져 누르기
   어려웠습니다(주인 지적). 이제 **누르면** 뜨고, 그 사진에 주황 테두리를
   둘러 어느 것의 단추줄인지 보이게 합니다. 다른 곳을 누르면 풀립니다. */
let selectedEditorImg = null;
function clearImgSelection(){
  if(selectedEditorImg) selectedEditorImg.classList.remove('img-selected');
  selectedEditorImg = null;
  removeImgToolbar();
}
function selectEditorImg(img){
  clearImgSelection();
  selectedEditorImg = img;
  img.classList.add('img-selected');
  showImgToolbar(img);
}

/* 고른 사진을 본문에 넣습니다 — ARCHIVE 글쓰기와 LOG 글쓰기가 함께 씁니다.

   **한 번에 여러 장**을 고를 수 있습니다. 줄이는 것은 한 장씩 차례로 합니다
   (갤러리의 여러 장 넣기와 같은 이유 — 한꺼번에 다 올리면 메모리가 튀니다).
   그러고 **다 줄인 뒤에 한 번만 끼워 넣습니다** — 한 장씩 끼우면 줄이는
   동안 커서가 어디에 있을지 보장할 수 없어 순서가 엉해집니다.
   savedRange 는 파일 선택창이 뜨기 전의 커서 자리입니다(ARCHIVE 쪽 설명 참고). */
async function insertEditorImages(editorId, fileList, savedRange){
  const files = Array.from(fileList || []).filter(f=> !f.type || f.type.startsWith('image/'));
  if(!files.length) return;
  const urls = [];
  for(const f of files){
    const url = await fileToDataUrl(f);
    if(url) urls.push(url);
  }
  if(!urls.length) return;
  const editor = document.getElementById(editorId);
  if(!editor) return;
  editor.focus();
  if(savedRange){
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(savedRange);
  }
  document.execCommand('insertHTML', false, urls.map(u=> `<img src="${u}" /><br>`).join(''));
}

/* 사진 하나를 고르게 하고 data URL 로 돌려줍니다 (툴바의 '변경' 이 씁니다) */
function pickImageFile(){
  return new Promise(resolve=>{
    const input=document.createElement('input'); input.type='file'; input.accept='image/*';
    input.addEventListener('change', async ()=>{
      const f=input.files[0];
      resolve(f ? await fileToDataUrl(f) : null);
    });
    input.click();
  });
}

/* 사진 하나 뒤에 붙어 있는 줄바꿈까지 같이 걷어냅니다 —
   사진만 빼내면 빈 줄이 남습니다. */
function removeImgWithBreak(img){
  const next = img.nextSibling;
  if(next && next.nodeType===1 && next.tagName==='BR') next.remove();
  img.remove();
}

/* 두 칸 블록을 만들어 target 자리에 놓습니다 (왼쪽=target, 오른쪽=source) */
function makeImagePair(targetImg, sourceImg){
  const block=document.createElement('div');
  block.className='img-pair';
  block.setAttribute('contenteditable','false');
  [targetImg.getAttribute('src'), sourceImg.getAttribute('src')].forEach(src=>{
    const cell=document.createElement('div');
    cell.className='img-pair-cell';
    const im=document.createElement('img');
    im.setAttribute('src', src);
    cell.appendChild(im);
    block.appendChild(cell);
  });
  targetImg.parentNode.insertBefore(block, targetImg);
  const br=document.createElement('br');
  block.parentNode.insertBefore(br, block.nextSibling);
  removeImgWithBreak(targetImg);
  removeImgWithBreak(sourceImg);
  return block;
}

/* 두 칸 블록을 풀어 사진 한 장만 남깁니다 (칸 하나를 지웠을 때) */
function unwrapImagePair(block, keepSrc){
  const im=document.createElement('img');
  im.setAttribute('src', keepSrc);
  block.parentNode.insertBefore(im, block);
  block.remove();
}

/* ---- 이 사진이 '실제로 보이는' 네모 ----
   화면(뷰포트)에서 시작해, 조상 가운데 넘치는 것을 잘라내는 상자
   (overflow 가 visible 이 아닌 것 — ARCHIVE 는 .arc-detail-body, LOG 글은
   .log-editor)의 네모와 차례로 겹쳐 나갑니다. 사진이 굴러 올라가 이 범위를
   벗어나면 단추줄도 같이 사라져야 합니다 — 단추줄은 화면 고정(fixed)이라
   가만두면 글 쓰는 줄이나 아래 여백 위에 혼자 떠 있습니다(주인 지적). */
function visibleClipRect(el){
  let top = 0, left = 0, right = window.innerWidth, bottom = window.innerHeight;
  let n = el.parentElement;
  while(n && n.nodeType === 1){
    const cs = getComputedStyle(n);
    if(cs.overflow !== 'visible' || cs.overflowY !== 'visible' || cs.overflowX !== 'visible'){
      const b = n.getBoundingClientRect();
      top = Math.max(top, b.top); left = Math.max(left, b.left);
      right = Math.min(right, b.right); bottom = Math.min(bottom, b.bottom);
    }
    n = n.parentElement;
  }
  return { top, left, right, bottom };
}
function showImgToolbar(img){
  removeImgToolbar();
  const cell = img.parentElement && img.parentElement.classList.contains('img-pair-cell')
    ? img.parentElement : null;
  const block = cell ? cell.parentElement : null;
  /* 위/아래로 옮기고 지우는 대상은, 두 칸 블록 안의 사진이면 블록 전체입니다 */
  const unit = block || img;
  const rect = (cell || img).getBoundingClientRect();
  const toolbar=document.createElement('div');
  toolbar.className='img-toolbar';
  /* '변경'은 두 칸 블록 안이든 한 장짜리든 똑같이 씁니다 — 사진을 바꾸는 데
     블록을 만들었다 풀 이유가 없습니다(주인 요청). 고르는 파일은 같은 길
     (pickImageFile → fileToDataUrl)을 지나므로 크기 줄이기·blob 추출도 그대로입니다.
     ⇄(좌우 바꾸기)만 두 칸일 때의 것입니다. */
  toolbar.innerHTML =
      `<button type="button" data-act="swap-img" title="${cell?'이 칸 사진 변경':'사진 변경'}">변경</button>`
    + (cell ? `<button type="button" data-act="flip" title="좌우 바꾸기">⇄</button>` : '')
    + `<button type="button" data-act="up" title="위로">↑</button>`
    + `<button type="button" data-act="down" title="아래로">↓</button>`
    + `<button type="button" data-act="del" title="${cell?'이 칸 사진 삭제':'삭제'}">✕</button>`;
  document.body.appendChild(toolbar);
  /* 자리는 언제나 사진 위 28px 입니다 — 옮기지 않습니다.
     보이는 범위(visibleClipRect)를 벗어나면 그냥 감춥니다. */
  const clip = visibleClipRect(cell || img);
  const TB_H = 26;                                   // 단추 24px + 테두리 2px
  const top = rect.top - 28;
  const hidden = top < clip.top || top + TB_H > clip.bottom
              || rect.bottom <= clip.top || rect.top >= clip.bottom
              || rect.right <= clip.left || rect.left >= clip.right;
  toolbar.style.display = hidden ? 'none' : '';
  toolbar.style.left = rect.left+'px';
  toolbar.style.top = top+'px';
  toolbar.addEventListener('mousedown', e=> e.preventDefault());
  const act = (name, fn)=>{
    const btn = toolbar.querySelector(`[data-act="${name}"]`);
    if(btn) btn.addEventListener('click', (e)=>{ e.stopPropagation(); fn(); });
  };
  act('del', ()=>{
    /* 두 칸 중 하나를 지우면 남은 한 장은 그대로 두고 블록만 풉니다 —
       한 칸짜리 두 칸 블록은 뜻이 없기 때문입니다. */
    if(cell){
      const other = Array.from(block.children).find(c=>c!==cell);
      const keep = other ? other.querySelector('img') : null;
      if(keep) unwrapImagePair(block, keep.getAttribute('src'));
      else block.remove();
    }else{
      img.remove();
    }
    clearImgSelection();
  });
  /* 옮기고 나서도 **고른 채로 두고 단추줄만 새 자리에 다시 답니다** —
     ↑ 를 여러 번 눌러 한 칸씩 올리는 것이 자연스러운 쓰임이기 때문입니다. */
  act('up', ()=>{
    const prev=unit.previousElementSibling;
    if(prev) unit.parentNode.insertBefore(unit, prev);
    showImgToolbar(img);
  });
  act('down', ()=>{
    const next=unit.nextElementSibling;
    if(next) unit.parentNode.insertBefore(next, unit);
    showImgToolbar(img);
  });
  act('flip', ()=>{
    const cells = Array.from(block.children);
    if(cells.length===2) block.insertBefore(cells[1], cells[0]);
    showImgToolbar(img);
  });
  act('swap-img', async ()=>{
    removeImgToolbar();
    const url = await pickImageFile();
    if(!url){ if(selectedEditorImg===img) showImgToolbar(img); return; }
    img.setAttribute('src', url);
    /* 새 사진은 크기가 다를 수 있으니, 다 그려진 뒤에 단추줄을 다시 답니다 */
    img.addEventListener('load', ()=>{ if(selectedEditorImg===img) showImgToolbar(img); }, { once:true });
  });
}

/* ---- 편집기 하나에 사진 조작을 붙입니다 (ARCHIVE 글쓰기 / LOG 글쓰기) ---- */
let draggedEditorImg = null;
function initEditorImageTools(editorId){
  const editor = document.getElementById(editorId);
  if(!editor) return;
  /* 사진을 누르면 고릅니다. **같은 사진을 다시 누르면 풀립니다**(껐다 켜기).
     편집기 안의 다른 곳을 눌러도 풀립니다. */
  editor.addEventListener('click', (e)=>{
    const img = e.target.closest ? e.target.closest('img') : null;
    if(img && editor.contains(img)){
      if(selectedEditorImg === img) clearImgSelection();
      else selectEditorImg(img);
    }else{
      clearImgSelection();
    }
  });

  /* 사진을 다른 사진 위로 끌어다 놓으면 두 칸 블록이 됩니다.
     이미 두 칸 블록 안에 든 사진은 끌지도, 받지도 않습니다 — 그쪽 사진을
     바꾸는 길은 툴바의 '변경' 하나로만 둬서, 끌다 놓쳐 한 장이 사라지는
     일이 없게 합니다. */
  const plainImg = (el)=>{
    const img = el && el.closest ? el.closest('img') : null;
    if(!img || !editor.contains(img)) return null;
    return img.closest('.img-pair') ? null : img;
  };
  editor.addEventListener('dragstart', (e)=>{
    const img = plainImg(e.target);
    if(!img) return;
    draggedEditorImg = img;
    img.classList.add('img-dragging');
    if(e.dataTransfer) e.dataTransfer.effectAllowed='move';
  });
  editor.addEventListener('dragover', (e)=>{
    if(!draggedEditorImg) return;
    const img = plainImg(e.target);
    if(!img || img===draggedEditorImg) return;
    e.preventDefault();
    editor.querySelectorAll('.img-drop-target').forEach(el=> el.classList.remove('img-drop-target'));
    img.classList.add('img-drop-target');
  });
  editor.addEventListener('dragleave', (e)=>{
    const img = plainImg(e.target);
    if(img) img.classList.remove('img-drop-target');
  });
  editor.addEventListener('drop', (e)=>{
    if(!draggedEditorImg) return;
    const target = plainImg(e.target);
    if(!target || target===draggedEditorImg) return;
    /* 막지 않으면 편집기가 자기 방식대로 사진을 옮겨 놓습니다 */
    e.preventDefault();
    e.stopPropagation();
    target.classList.remove('img-drop-target');
    removeImgToolbar();
    makeImagePair(target, draggedEditorImg);
    draggedEditorImg = null;
  });
  editor.addEventListener('dragend', ()=>{
    if(draggedEditorImg) draggedEditorImg.classList.remove('img-dragging');
    editor.querySelectorAll('.img-drop-target').forEach(el=> el.classList.remove('img-drop-target'));
    draggedEditorImg = null;
  });

  /* ---- 바깥에서 사진 파일을 끌어다 놓기 ----
     위의 '사진끼리 끌기'와는 **끌고 온 것이 파일인지**로 갈립니다
     (dataTransfer.types 에 'Files' — 갤러리의 파일 드롭과 같은 기준).
     반드시 가로채야 합니다: 그냥 두면 브라우저가 그 파일로 페이지를 떠나거나,
     편집기가 제멋대로 blob: 주소의 사진을 꽂아 넣습니다. blob: 는 이 탭에서만
     사는 주소라 새로고침하면 끊기고, 저장해도 사진이 따라오지 않습니다.
     그래서 파일 고르기 단추(🖼)와 똑같이 fileToDataUrl 을 지나게 합니다 —
     거기서 크기를 줄이고, 저장할 때 blob:// 참조로 빠집니다.
     떨어뜨린 자리에 넣습니다(caretRangeFromPoint). 여러 장을 한 번에 끌어다
     놓으면 놓은 자리부터 차례로 들어갑니다. */
  /* **사진끼리 끄는 중이면 파일 끌기로 보지 않습니다.** 크롬은 페이지 안의
     <img> 를 끌 때도 dataTransfer.types 에 'Files' 를 함께 담아 줍니다(바탕화면
     으로 끌어내 저장할 수 있게). 그래서 이 조건이 없으면 아래 dragover 가
     dropEffect 를 'copy' 로 바꾸는데, 사진끼리 끄는 쪽은 effectAllowed 가
     'move' 라 둘이 맞지 않아 **브라우저가 드롭을 통째로 취소합니다** —
     나란히 합치기가 조용히 안 되던 원인이 이것이었습니다. */
  const dropHasFiles = (e)=> !draggedEditorImg
    && !!(e.dataTransfer && Array.from(e.dataTransfer.types||[]).includes('Files'));
  editor.addEventListener('dragover', (e)=>{
    if(!dropHasFiles(e)) return;
    e.preventDefault();
    if(e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    editor.classList.add('img-file-dragover');
  });
  editor.addEventListener('dragleave', (e)=>{
    /* 안쪽 요소를 지날 때도 dragleave 가 오므로, 편집기 자신을 떠날 때만 끕니다 */
    if(e.target === editor) editor.classList.remove('img-file-dragover');
  });
  editor.addEventListener('drop', async (e)=>{
    /* 위의 '사진끼리 합치기'가 이미 가져간 드롭이면 손대지 않습니다. 그 쪽은
       처리할 때 preventDefault 를 부르므로 그것으로 알 수 있습니다 — 같은
       요소에 걸린 처리기라 stopPropagation 으로는 막을 수 없고, 그 쪽이
       draggedEditorImg 를 먼저 비우기 때문에 아래 dropHasFiles 만으로는
       한발 늦습니다(합치면서 사진이 한 장 더 붙던 문제). */
    if(e.defaultPrevented) return;
    if(!dropHasFiles(e)) return;
    e.preventDefault(); e.stopPropagation();
    editor.classList.remove('img-file-dragover');
    const files = Array.from((e.dataTransfer && e.dataTransfer.files) || [])
      .filter(f=> f.type && f.type.indexOf('image/') === 0);
    if(!files.length) return;
    let range = caretRangeAtPoint(e.clientX, e.clientY);
    if(!range || !editor.contains(range.commonAncestorContainer)){
      /* 글자가 없는 자리에 놓았으면 맨 끝에 붙입니다 */
      range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
    }else{
      /* 두 칸 블록·코드 상자처럼 **고칠 수 없는 덩어리**(contenteditable="false")
         위에 떨어뜨렸으면 그 안에는 넣을 수 없습니다 — 커서 자리는 잡히는데
         insertHTML 이 조용히 아무 일도 안 해서 사진이 사라진 것처럼 보였습니다.
         그 덩어리 **바로 뒤**에 넣습니다(놓은 자리에서 가장 가까운 자리). */
      const at = range.startContainer;
      const el = at.nodeType === 1 ? at : at.parentElement;
      const locked = el && el.closest ? el.closest('[contenteditable="false"]') : null;
      if(locked && editor.contains(locked) && locked !== editor){
        range = document.createRange();
        range.setStartAfter(locked);
        range.collapse(true);
      }
    }
    for(const f of files){
      const url = await fileToDataUrl(f);
      if(!url) continue;
      /* 읽어 오는 사이에 커서가 움직일 수 있으므로, 첫 장은 기억해 둔 자리에
         꽂고 그 다음부터는 방금 넣은 사진 뒤에서 이어갑니다. */
      editor.focus({preventScroll:true});
      if(range){
        const sel = window.getSelection();
        sel.removeAllRanges(); sel.addRange(range);
        range = null;
      }
      document.execCommand('insertHTML', false, `<img src="${url}" /><br>`);
    }
  });
}
/* 화면 좌표를 그 자리의 커서 위치로 바꿉니다. 표준 이름이 둘이라 둘 다 봅니다
   (크롬·사파리는 caretRangeFromPoint, 파이어폭스는 caretPositionFromPoint). */
function caretRangeAtPoint(x, y){
  if(document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
  if(document.caretPositionFromPoint){
    const pos = document.caretPositionFromPoint(x, y);
    if(!pos) return null;
    const r = document.createRange();
    r.setStart(pos.offsetNode, pos.offset);
    r.collapse(true);
    return r;
  }
  return null;
}
const arcEditorEl = document.getElementById('arcContentEditor');
initEditorImageTools('arcContentEditor');
initEditorImageTools('logContent');
/* 편집기 바깥을 눌러도 풀립니다. 단추줄 자신과 **방금 고른 그 사진**은
   지나보냅니다 — 클릭은 사진에서 문서까지 올라오므로, 그러지 않으면 고르는
   바로 그 클릭이 곧바로 풀어 버립니다. */
document.addEventListener('click', (e)=>{
  if(!selectedEditorImg) return;
  const t = e.target;
  if(t && t.closest && (t.closest('.img-toolbar') || t.closest('img') === selectedEditorImg)) return;
  clearImgSelection();
});
/* 단추줄은 화면 좌표에 고정(position:fixed)이라, 글을 굴리면 사진만 움직이고
   줄은 제자리에 남습니다. 굴릴 때마다 다시 답니다 — 고른 사진이 없으면 아무
   일도 하지 않고, 지워진 사진이면 그때 풉니다.
   capture 로 듣는 까닭: 굴러가는 것은 window 가 아니라 안쪽 상자(.arc-detail-body)라
   그 scroll 이벤트는 위로 올라오지 않습니다. */
document.addEventListener('scroll', ()=>{
  if(!selectedEditorImg) return;
  if(selectedEditorImg.isConnected) showImgToolbar(selectedEditorImg);
  else clearImgSelection();
}, true);
/* 글 쓰는 중에는 누르는 것이 '고르기'이므로, 크게보기는 **두 번 누르기**로
   옮겼습니다. 읽는 화면(#arcViewContent)은 예전처럼 한 번 누르면 뜹니다. */
arcEditorEl.addEventListener('dblclick', (e)=>{
  const img = e.target.closest('img');
  if(img) openArcLightbox(arcEditorEl, img);
});
document.getElementById('arcViewContent').addEventListener('click', (e)=>{
  const img = e.target.closest('img');
  if(img) openArcLightbox(document.getElementById('arcViewContent'), img);
});
/* LOG 글을 읽을 때도 사진을 누르면 크게 봅니다(주인 요청) — ARCHIVE 와 같은 창입니다 */
document.getElementById('logViewContent')?.addEventListener('click', (e)=>{
  const img = e.target.closest('img');
  if(img) openArcLightbox(document.getElementById('logViewContent'), img);
});

/* --- Archive 이미지 라이트박스 (화살표 이동 + 우측 썸네일) --- */
let arcLbImages=[]; let arcLbIndex=0;
function openArcLightbox(containerEl, clickedImg){
  /* 아직 안 받은 사진은 src 가 비어 있습니다 — 그대로 넣으면 im.src 가
     페이지 주소로 읽혀 라이트박스에 엉뚱한 것이 뜹니다. */
  const imgs = Array.from(containerEl.querySelectorAll('img'))
    .filter(im=> im.getAttribute('src'));
  if(imgs.length===0) return;
  arcLbImages = imgs.map(im=>im.src);
  arcLbIndex = Math.max(0, imgs.indexOf(clickedImg));
  arcLbAnimating = false;   // 넘기는 중에 닫았다 다시 열어도 막히지 않게
  document.getElementById('arcLightbox').classList.remove('zoomed');   // 확대는 매번 꺼진 채로 엽니다
  renderArcLightbox();
  document.getElementById('arcLightbox').classList.add('open');
}
/* 사진만 갈아끼웁니다 — 넘길 때마다 썸네일 줄까지 다시 만들면
   넘어가는 동안 줄이 통째로 깜빡입니다. */
function paintArcLightbox(){
  document.getElementById('arcLbMain').src = arcLbImages[arcLbIndex];
  /* 왼쪽 위 순서 칩 — 갤러리 크게보기와 같은 'n / 전체' */
  const cnt = document.getElementById('arcLbCount');
  if(cnt){ cnt.textContent = (arcLbIndex + 1) + ' / ' + arcLbImages.length; cnt.style.display = arcLbImages.length > 1 ? '' : 'none'; }
  document.getElementById('arcLbThumbs').querySelectorAll('.arc-lb-thumb')
    .forEach((t,i)=> t.classList.toggle('active', i===arcLbIndex));
}
function renderArcLightbox(){
  const nav = arcLbImages.length>1;
  document.getElementById('arcLbPrev').style.display = nav?'flex':'none';
  document.getElementById('arcLbNext').style.display = nav?'flex':'none';
  const thumbs = document.getElementById('arcLbThumbs');
  thumbs.style.display = nav ? 'flex' : 'none';
  thumbs.innerHTML='';
  arcLbImages.forEach((src,i)=>{
    const t=document.createElement('div');
    t.className='arc-lb-thumb';
    t.style.backgroundImage=`url('${src}')`;
    applyThumbBg(t, src, 64);   // .arc-lb-thumb 는 64x64 고정
    t.addEventListener('click', ()=> jumpArcLightbox(i));
    thumbs.appendChild(t);
  });
  paintArcLightbox();
}
/* 넘어갈 때 옆으로 밀립니다 — 갤러리 크게보기와 똑같은 움직임이라
   거리·시간·곡선(LB_SLIDE_PX / LB_OUT_MS / LB_IN_MS / LB_EASE)을 함께 씁니다.
   따로 두면 한쪽만 손댔을 때 두 곳의 느낌이 어긋납니다.
   사진 교체를 애니메이션의 finish 이벤트가 아니라 시간에 맡기는 이유는
   slideGalleryLightbox 의 주석과 같습니다(다른 탭에서는 그 이벤트가 오지 않아
   사진이 반쯤 사라진 채 멈춥니다). */
let arcLbAnimating = false;
function slideArcLightbox(dir, commit){
  const el = document.getElementById('arcLbMain');
  if(arcLbAnimating) return;
  if(!el || !el.animate){ commit(); paintArcLightbox(); return; }
  arcLbAnimating = true;
  const out = el.animate(
    [{transform:'translateX(0)', opacity:1},
     {transform:`translateX(${-dir*LB_SLIDE_PX}px)`, opacity:0}],
    {duration:LB_OUT_MS, easing:LB_EASE, fill:'forwards'});
  setTimeout(()=>{
    commit();
    paintArcLightbox();
    out.cancel();          // fill:forwards 로 붙잡아 둔 자리를 놓아줍니다
    const back = el.animate(
      [{transform:`translateX(${dir*LB_SLIDE_PX}px)`, opacity:0},
       {transform:'translateX(0)', opacity:1}],
      {duration:LB_IN_MS, easing:LB_EASE});
    setTimeout(()=>{ back.cancel(); arcLbAnimating = false; }, LB_IN_MS);
  }, LB_OUT_MS);
}
/* 끝에서 반대쪽으로 돌아갑니다(예전 동작 그대로). 미는 방향은 누른 화살표를
   따르므로, 마지막에서 ▸ 를 누르면 첫 장이 오른쪽에서 들어옵니다. */
function stepArcLightbox(dir){
  const n = arcLbImages.length;
  if(n < 2) return;
  slideArcLightbox(dir, ()=>{ arcLbIndex = (arcLbIndex + dir + n) % n; });
}
function jumpArcLightbox(i){
  if(i===arcLbIndex || i<0 || i>=arcLbImages.length) return;
  slideArcLightbox(i>arcLbIndex ? 1 : -1, ()=>{ arcLbIndex = i; });
}
document.getElementById('arcLbPrev').addEventListener('click', ()=> stepArcLightbox(-1));
/* 오른쪽 위 확대 — 썸네일 줄을 접고 사진을 화면 가득(갤러리 크게보기의 .zoomed 와 같은 뜻) */
document.getElementById('arcLbZoom')?.addEventListener('click', (e)=>{
  e.stopPropagation();
  const lb = document.getElementById('arcLightbox');
  const on = lb.classList.toggle('zoomed');
  e.currentTarget.title = on ? '원래 크기' : '확대';
});
document.getElementById('arcLbNext').addEventListener('click', ()=> stepArcLightbox(1));
document.getElementById('arcLbClose').addEventListener('click', ()=> document.getElementById('arcLightbox').classList.remove('open'));
document.getElementById('arcLightbox').addEventListener('click', (e)=>{
  if(e.target.id==='arcLightbox') document.getElementById('arcLightbox').classList.remove('open');
});

/* 파일 첨부: 본문에 넣지 않고 별도 첨부 목록으로 관리 */
document.getElementById('arcInsertFileBtn').addEventListener('click', ()=>{
  const input=document.createElement('input'); input.type='file';
  input.addEventListener('change', async ()=>{
    const f=input.files[0]; if(!f) return;
    const url=await fileToDataUrl(f);
    arcAttachments.push({ name:f.name, src:url });
    renderArcAttachList();
  });
  input.click();
});
function renderArcAttachList(){
  const wrap=document.getElementById('arcAttachList');
  /* 첨부가 하나도 없으면 칸째 감춥니다 — '첨부된 파일이 없어요' 한 줄을 위해
     칸을 늘 세워 두면 편집기 아래가 비어 보였습니다(주인 요청). 📎 로 하나를
     넣으면 다시 그려지며 칸이 나타납니다. */
  document.getElementById('arcEditAttachSection')?.classList.toggle('empty', arcAttachments.length===0);
  if(arcAttachments.length===0){ wrap.innerHTML=''; return; }
  wrap.innerHTML='';
  arcAttachments.forEach((f, idx)=>{
    const el=document.createElement('div'); el.className='arc-attach-item';
    el.innerHTML = `<a href="${imgUrl(f.src)}" download="${escapeHtml(f.name)}">📎 ${escapeHtml(f.name)}</a><button type="button" class="arc-attach-del" data-idx="${idx}">삭제</button>`;
    el.querySelector('.arc-attach-del').addEventListener('click', ()=>{ arcAttachments.splice(idx,1); renderArcAttachList(); });
    wrap.appendChild(el);
  });
}


function arcEditorHtml(){ return editorHtml('arcContentEditor').trim(); }

bindOnce(document.getElementById('saveArcBtn'), async ()=>{
  const title=document.getElementById('arcTitleInput').value.trim();
  const subtitle=document.getElementById('arcSubtitleInput').value.trim();
  const category=document.getElementById('arcCategoryInput').value;
  const content=arcEditorHtml();
  if(!title){ alert('제목을 입력해주세요.'); return; }
  if(arcTagFlush) arcTagFlush();   // 칸에 써 두고 Enter 를 안 누른 태그도 넣습니다
  const tags = parseTagInput(document.getElementById('arcTagsInput').value);
  if(tags.length > ARC_TAG_MAX){ alert('태그는 ' + ARC_TAG_MAX + '개까지 달 수 있어요.'); return; }
  /* 폴더는 위 고르개에서 고른 그대로입니다. 고르개가 없거나(옛 화면) 그 사이에
     폴더가 지워졌으면, 예전처럼 지금 보고 있는 폴더 → 그 카테고리의 첫 폴더
     순으로 물러납니다. */
  const catFolders = arcFoldersOf(category);
  const folderSel = document.getElementById('arcFolderInput');
  const picked = folderSel && catFolders.some(f=>f.id===folderSel.value) ? folderSel.value : '';
  const folderId = picked
    || ((category===currentArchiveCategory && curArcFolderId(category)) || catFolders[0].id);
  if(editingArcId){
    const item = state.archive.find(x=>x.id===editingArcId);
    if(item){
      item.title=title; item.subtitle=subtitle; item.category=category; item.content=content; item.files=arcAttachments.slice();
      if(tags.length) item.tags = tags; else delete item.tags;
      /* 고르개로 고른 폴더를 그대로 씁니다 — 고치면서 폴더를 옮길 수 있습니다.
         (예전에는 폴더가 비어 있을 때만 채워 넣어, 글을 고쳐도 옮길 수 없었습니다.) */
      item.folderId = folderId;
    }
  }else{
    state.archiveSeqCounter = (state.archiveSeqCounter||0) + 1;
    const fresh = { id:Date.now(), seq:state.archiveSeqCounter, category, title, subtitle, content, date:nowStamp(), files:arcAttachments.slice(), pinned:false, folderId };
    if(tags.length) fresh.tags = tags;
    state.archive.push(fresh);
    await storageSet('archiveSeqCounter', state.archiveSeqCounter);
  }
  await storageSet('archive', state.archive);
  /* 방금 저장한 글이 있는 자리를 목록이 보게 해 둡니다 — 폴더를 옮겼든
     카테고리를 옮겼든, 뒤로 나갔을 때 '글이 사라졌다'로 보이지 않게.
     예전에는 폴더만 따라갔습니다. **글 자체는 그때도 제대로 옮겨졌고**
     (item.category 를 그대로 씁니다), 따라오지 않던 것은 보고 있던 목록
     쪽이었습니다 — 사이드바의 하위 메뉴까지 옮겨야 해서 미뤄 둔 것인데,
     주인 지적대로 옮긴 쪽을 보는 게 맞습니다. */
  if(category !== currentArchiveCategory) setArchiveCategory(category);
  if(curArcFolderId(category) !== folderId) setCurArcFolderId(folderId, category);
  /* 새 글은 목록 첫 쪽으로 (맨 앞에 옵니다). 고친 글은 보던 쪽 그대로 둡니다. */
  if(!editingArcId) arcPage = 1;
  const savedId = editingArcId || state.archive[state.archive.length-1].id;
  exitArcEdit();
  editingArcId = null;
  renderArchive();
  /* 고친 결과를 바로 읽는 자리로 — 창을 닫고 목록으로 튕겨 나가던 예전과
     달리, 방금 무엇이 달라졌는지 그 자리에서 보입니다. */
  const saved = state.archive.find(x=>x.id===savedId);
  if(saved) openArcView(saved); else backToArchiveList();
});

const arcKebabBtn = document.getElementById('arcKebabBtn');
const arcKebabMenu = document.getElementById('arcKebabMenu');
arcKebabBtn.addEventListener('click', (e)=>{
  e.stopPropagation();
  arcKebabMenu.classList.toggle('open');
});
document.addEventListener('click', (e)=>{
  if(!e.target.closest('#arcKebabMenu') && !e.target.closest('#arcKebabBtn')) arcKebabMenu.classList.remove('open');
});

document.getElementById('arcEditBtn').addEventListener('click', ()=>{
  arcKebabMenu.classList.remove('open');
  if(!isLoggedIn || !currentArcViewId) return;
  const item = state.archive.find(x=>x.id===currentArcViewId);
  if(!item) return;
  enterArcEdit(item);
});
document.getElementById('arcPinBtn').addEventListener('click', async ()=>{
  arcKebabMenu.classList.remove('open');
  if(!isLoggedIn || !currentArcViewId) return;
  const item = state.archive.find(x=>x.id===currentArcViewId);
  if(!item) return;
  if(!item.pinned){
    /* 세는 범위는 **지금 이 글이 들어 있는 폴더 하나**입니다.
       예전에는 state.archive 전체를 셌습니다 — 그러면 OOC 의 어느 폴더에서
       세 개를 고정한 순간 PROMPT 에서도 더는 고정할 수 없었습니다.
       목록을 그릴 때(renderArchive)도 폴더로 걸러낸 뒤에 고정 글을 앞으로
       빼내므로, 세는 쪽도 폴더로 맞춰야 둘이 어긋나지 않습니다.
       PAIR·OC 의 고정(logPinBtn)은 게시글 한 묶음 안에서 세고 있어 그대로 둡니다. */
    const cat = item.category || 'ooc';
    const fid = arcFolderIdOf(item);
    const pinnedCount = state.archive.filter(x=>
      x.pinned && (x.category||'ooc')===cat && arcFolderIdOf(x)===fid).length;
    if(pinnedCount>=3){ alert('이 폴더에는 이미 3개를 고정해두었어요.'); return; }
    item.pinned = true;
  }else{
    item.pinned = false;
  }
  await storageSet('archive', state.archive);
  updateArcPinBtn(item);
  renderArchive();
});
function updateArcPinBtn(item){
  const btn=document.getElementById('arcPinBtn');
  btn.innerText = item.pinned ? '해제' : '고정';
}
document.getElementById('arcDeleteBtn').addEventListener('click', async ()=>{
  arcKebabMenu.classList.remove('open');
  if(!isLoggedIn || !currentArcViewId) return;
  if(!await siteConfirm('이 게시글을 삭제할까요?')) return;
  state.archive = state.archive.filter(x=>x.id!==currentArcViewId);
  await storageSet('archive', state.archive);
  requestLeaveDetail();
});

let arcPage=1;
let currentArcViewId=null;
/* 지금 보고 있는 폴더는 세부 카테고리마다 따로 기억합니다 —
   OOC 를 보다 ETC 로 갔다 돌아와도 아까 보던 폴더가 그대로 열립니다. */
const currentArcFolderIds = { ooc:null, nai:null, etc:null };
/* 이 글이 잠긴 비밀 폴더에 있나 — 있으면 그 폴더를 돌려줍니다.
   '전체' 폴더에서 한 줄씩 가려 그릴 때 씁니다(ocLockedFolderOf 와 같은 짝). */
function arcLockedFolderOf(item){
  const cat = item.category || 'ooc';
  const f = arcFoldersOf(cat).find(x=> x.id === arcFolderIdOf(item));
  return (f && folderLocked(f)) ? f : null;
}
/* 이 글의 폴더가 '흐리게'인가. '전체'는 진짜 폴더가 아니라 blur 가 없으므로,
   '전체'에서는 글마다 자기 폴더를 찾아 물어봐야 합니다 — 그러지 않아서
   흐림 폴더의 글이 '전체'에서는 선명하게 보였습니다. */
function arcBlurFolderOf(item){
  const cat = item.category || 'ooc';
  const f = arcFoldersOf(cat).find(x=> x.id === arcFolderIdOf(item));
  return !!(f && f.blur);
}
function curArcFolderId(cat){
  const id = currentArcFolderIds[cat || currentArchiveCategory];
  /* **null 도 '고른 적 없음'입니다** — 이 표는 { ooc:null, nai:null, etc:null } 로
     시작합니다. undefined 만 보고 넘기면 목록 단추는 '전체'를 가리키는데(첫 줄이라)
     거르는 쪽은 첫 폴더를 쓰는, 화면과 속이 어긋난 상태가 됩니다. */
  return id == null ? ALL_FOLDER_ID : id;
}
function setCurArcFolderId(id, cat){ currentArcFolderIds[cat || currentArchiveCategory] = id; }
/* PROMPT 전용 상태 */
let arcSelectMode = false;
let arcSelectedIds = new Set();
/* 👁 로 잠깐 선명하게 본 글. 페이지·폴더를 옮기면 다시 흐려지도록 비웁니다. */
let arcUnblurred = new Set();
let draggedArcId = null;
function openArcView(item){
  /* REVIEW 글은 글 화면이 아니라 목록의 뒤집힌 카드로 보여줍니다 — 최신글 위젯·주소 링크처럼
     밖에서 들어오는 길도 모두 여기를 지나므로 한 군데서 갈라 줍니다. */
  if(item && item.category === 'review'){ rvShowItem(item); return; }
  /* 읽으려고 여는 자리이므로 수정 모드는 무조건 끕니다. 위의 두 장치가
     이미 막고 있지만, 이 한 줄이 '글을 열면 글이 보인다'를 이 함수 안에서
     스스로 보장합니다 — 나가는 길이 하나 더 생겨도 여기서 걸립니다. */
  endArcEditing();
  currentArcViewId = item.id;
  document.getElementById('arcViewTitle').innerText=item.title;
  /* 부제목은 비어 있으면 줄 자체를 없앱니다 — 빈 칸으로 두면 제목과 날짜
     사이가 이유 없이 벌어집니다. */
  const subEl = document.getElementById('arcViewSub');
  const subTx = (item.subtitle||'').trim();
  subEl.innerText = subTx;
  subEl.style.display = subTx ? '' : 'none';
  /* 부제목이 없으면 가운뎃점도 함께 숨깁니다 — 안 그러면 날짜 앞에
     점 하나가 덩그러니 남습니다. */
  const dot = document.getElementById('arcViewMetaDot');
  if(dot) dot.style.display = subTx ? '' : 'none';
  document.getElementById('arcViewDate').innerText=item.date||'';
  const tagEl = document.getElementById('arcViewTags');
  if(tagEl){
    tagEl.innerHTML = normTags(item.tags).map(t=>`<button type="button" class="arcd-tag" data-tag="${escapeHtml(t)}" title="이 태그로 찾기">#${escapeHtml(t)}</button>`).join('');
    tagEl.onclick = (e)=>{ const b = e.target.closest('.arcd-tag'); if(b) searchArcTag(b.dataset.tag, item.category || 'ooc'); };
  }
  const viewEl = document.getElementById('arcViewContent');
  const paintBody = ()=>{ viewEl.innerHTML = imgUrl(item.content); decorateContent(viewEl); decorateSwaps(viewEl, item); };
  paintBody();
  whenImgArrives(item.content, viewEl, paintBody);
  updateArcPinBtn(item);
  const attachSection = document.getElementById('arcViewAttachSection');
  const attachList = document.getElementById('arcViewAttachList');
  if(item.files && item.files.length>0){
    attachSection.style.display='block';
    attachList.innerHTML='';
    item.files.forEach(f=>{
      const el=document.createElement('div'); el.className='arc-attach-item';
      const draw = ()=>{ el.innerHTML = `<a href="${imgUrl(f.src)}" download="${escapeHtml(f.name)}">📎 ${escapeHtml(f.name)}</a>`; };
      draw();
      whenImgArrives(f.src, el, draw);
      attachList.appendChild(el);
    });
  }else{
    attachSection.style.display='none';
  }
  arcListPage = arcPage;
  openDetailView('archive-detail');
  /* 긴 글을 읽다 나갔다 다른 글로 들어오면 스크롤이 그대로 남아 있습니다 */
  const body = document.getElementById('arcDetailBody');
  if(body) body.scrollTop = 0;
}
function extractFirstImage(html){
  const m = (html||'').match(/<img[^>]+src="([^"]*)"/i);
  return m ? m[1] : '';
}
/* 사이드바 세부 카테고리 키 → 상단 표기 */
const ARCHIVE_CAT_LABEL = { ooc:'OOC', nai:'PROMPT', etc:'ETC', review:'REVIEW' };

/* --- ARCHIVE 검색 (보기·편집 두 모드, LOG 와 같은 방식) --- */
let arcSearchTerm = '';
let arcSearchField = 'title';
let arcSearchDate = '';
/* ---- 태그 ----
   ARCHIVE 글 하나에 최대 네 개(처음엔 세 개였다가 주인 요청으로 늘림). 저장은 '#' 없이 글자만(item.tags = ['로맨스', …]),
   보일 때만 '#' 을 붙입니다. 예전 글에는 이 값이 없으므로 항상 normTags 로 받습니다. */
var ARC_TAG_MAX = 4;
var arcTagBoxPaint = null, arcTagFlush = null;   // initArcTagBox 가 채웁니다
/* 한 분류에서 쓰인 태그를 많이 쓴 순으로 — 검색 말풍선과 글쓰기 칸의 목록이 함께 씁니다.
   방문자에게는 잠긴 폴더의 글을 세지 않습니다. */
function arcTagCounts(cat){
  const count = new Map(), name = new Map();
  state.archive.forEach(item=>{
    if((item.category || 'ooc') !== cat) return;
    if(!isLoggedIn && arcLockedFolderOf(item)) return;
    normTags(item.tags).forEach(t=>{
      const k = t.toLowerCase();
      count.set(k, (count.get(k) || 0) + 1);
      if(!name.has(k)) name.set(k, t);
    });
  });
  return [...count.keys()].sort((a,b)=> (count.get(b) - count.get(a)) || a.localeCompare(b, 'ko'))
    .map(k=>({ name:name.get(k), n:count.get(k) }));
}
function normTags(v){
  const out = [], seen = new Set();
  (Array.isArray(v) ? v : []).forEach(t=>{
    const s = String(t == null ? '' : t).replace(/^#+/, '').trim();
    const k = s.toLowerCase();
    if(s && !seen.has(k)){ seen.add(k); out.push(s); }
  });
  return out;
}
function parseTagInput(s){ return normTags(String(s || '').split(/[\s,]+/)); }
function tagsText(tags){ return normTags(tags).map(t=>'#' + t).join(' '); }
/* 목록(PROMPT 칸·OOC 카드)에 거는 태그 — 하나씩 눌리도록 따로 감쌉니다 */
function tagLinksHtml(tags){
  return normTags(tags).map(t=>`<span class="arc-tag-link" data-tag="${escapeHtml(t)}">#${escapeHtml(t)}</span>`).join(' ');
}
/* 검색어가 '#' 으로 시작하면 분류 고르개와 상관없이 태그로 찾습니다.
   '#로맨스 #질투' 처럼 여럿이면 모두 가진 글만 남깁니다. */
function arcTagQuery(){
  const raw = arcSearchTerm.trim();
  if(!raw) return null;
  if(raw.startsWith('#')) return raw.split(/\s+/).map(s=>s.replace(/^#+/, '').toLowerCase()).filter(Boolean);
  if(arcSearchField === 'tag') return [raw.replace(/^#+/, '').toLowerCase()];
  return null;
}
function filterArchiveItems(items){
  /* 편집 모드에서도 거릅니다 — 검색줄이 두 모드에 다 나옵니다(주인 요청). */
  const q = arcSearchTerm.trim().toLowerCase();
  const day = arcSearchDate;
  if(!q && !day) return items;
  const tagQ = arcTagQuery();
  return items.filter(item=>{
    if(day && dateKeyOf(item) !== day) return false;
    if(!q) return true;
    if(tagQ){
      /* '#' 만 적으면 태그가 하나도 없는 글을 찾습니다(주인 요청) */
      if(!tagQ.length) return !normTags(item.tags).length;
      const tg = normTags(item.tags).map(t=>t.toLowerCase());
      return tagQ.every(w=>tg.some(t=>t.includes(w)));
    }
    if(arcSearchField==='title') return (item.title||'').toLowerCase().includes(q);
    return htmlToPlainText(item.content||'').toLowerCase().includes(q);
  });
}
(function initArcSearch(){
  const input=document.getElementById('arcSearchInput');
  const field=document.getElementById('arcSearchField');
  const clear=document.getElementById('arcSearchClear');
  const dateEl=document.getElementById('arcSearchDate');
  if(!input || !field || !clear) return;
  const rerender=()=>{ arcPage=1; renderArchive(); };
  input.addEventListener('input', ()=>{ arcSearchTerm=input.value; rerender(); });
  field.addEventListener('change', ()=>{ arcSearchField=field.value; rerender(); });
  if(dateEl) dateEl.addEventListener('change', ()=>{ arcSearchDate=dateEl.value; rerender(); });
  clear.addEventListener('click', ()=>{
    input.value=''; arcSearchTerm='';
    if(dateEl){ dateEl.value=''; arcSearchDate=''; }
    rerender();
  });
  /* 태그 말풍선 — 지금 분류의 글에 달린 태그를 많이 쓴 순으로 모읍니다.
     방문자에게는 잠긴 폴더의 글은 세지 않습니다(태그로 비밀 글의 내용이 새지 않게). */
  const tagBtn = document.getElementById('arcTagBtn');
  const pop = document.getElementById('arcTagPop');
  if(!tagBtn || !pop) return;
  /* 닫을 때 안의 그림(말풍선 SVG)까지 비웁니다 — 폰(사파리)에서 display:none 만으로는
     drop-shadow 필터가 화면에 남아 그림자만 떠 있었습니다(주인 지적). 열 때 paint() 가
     처음부터 다시 그립니다. */
  const close = ()=>{ pop.classList.remove('open'); tagBtn.classList.remove('on'); pop.innerHTML = ''; };
  /* 말풍선은 상자와 꼬리를 **한 줄의 SVG 경로**로 그립니다. 상자 선(CSS border)에 꼬리를
     따로 붙이면 배율(125% 등)에 따라 두 도형의 이음매가 반 픽셀씩 어긋나 틈이 보였습니다
     (주인 지적). 경로 하나면 이음매가 없습니다. 크기는 열 때마다 재서 그리므로 태그가 많아
     세로로 늘어나도 그대로 따라갑니다. 꼬리 끝은 # 단추의 실제 가운데를 재서 맞춥니다.
     폰에서는 위로 열리므로 꼬리가 아래쪽에 붙습니다. */
  const TAIL_W = 7, TAIL_H = 7;   // 꼬리 밑변의 절반, 높이
  const drawShape = ()=>{
    const svg = pop.querySelector('.sf-tag-shape');
    if(!svg || !pop.classList.contains('open')) return;
    const z0 = uiScale(), r0 = pop.getBoundingClientRect();
    const w = r0.width / z0, h = r0.height / z0;   // offsetHeight 는 정수로 잘려 아랫선이 어긋납니다
    const z = uiScale();
    const pr = pop.getBoundingClientRect(), br = tagBtn.getBoundingClientRect();
    let cx = ((br.left + br.right) / 2 - pr.left) / z;
    cx = Math.max(TAIL_W + 2, Math.min(w - TAIL_W - 2, cx));
    /* 꼬리 방향은 실제 자리로 정합니다 — 말풍선이 단추보다 위에 있으면(폰) 꼬리는 아래로.
       화면 폭으로 짐작하지 않으므로, 어느 기기에서든 단추 쪽을 가리킵니다. */
    const up = pr.top + pr.height / 2 < (br.top + br.bottom) / 2;
    const L = .5, R = w - .5, T = .5, B = h - .5;
    const d = up
      ? `M${L} ${T} H${R} V${B} H${cx + TAIL_W} L${cx} ${B + TAIL_H} L${cx - TAIL_W} ${B} H${L} Z`
      : `M${L} ${T} H${cx - TAIL_W} L${cx} ${T - TAIL_H} L${cx + TAIL_W} ${T} H${R} V${B} H${L} Z`;
    svg.setAttribute('width', w); svg.setAttribute('height', h);
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.querySelectorAll('path').forEach(pa=> pa.setAttribute('d', d));
  };
  const paint = ()=>{
    const list = arcTagCounts(currentArchiveCategory);
    const cur = arcTagQuery() || [];
    /* 목록은 안쪽 칸이 스크롤합니다 — 말풍선 자체가 스크롤 상자면 꼬리가 잘립니다.
       꼬리는 SVG 입니다: 바탕색으로 칠한 삼각형이 상자의 윗선을 1px 넘게 덮고, 두 빗변만
       선을 긋습니다. 예전의 45° 돌린 네모는 90% 배율에서 반 픽셀 자리에 놓여 상자 선과
       꼬리 사이에 틈이 보였습니다(주인 지적). */
    /* 그림자는 필터가 아니라 같은 모양을 한 번 더(옅게, 조금 아래로) 그린 것입니다 —
       폰 사파리에서 drop-shadow 필터는 말풍선을 닫아도 화면에 남았습니다(주인 지적 두 번). */
    pop.innerHTML = '<svg class="sf-tag-shape" aria-hidden="true"><path class="sf-sh2"/><path class="sf-sh"/><path class="sf-fg"/></svg>'
      + '<div class="sf-tag-list">' + (list.length
      ? list.map(o=>`<button type="button" class="sf-tag${cur.includes(o.name.toLowerCase())?' on':''}" data-tag="${escapeHtml(o.name)}">#${escapeHtml(o.name)}</button>`).join('')
      : '<div class="sf-tag-empty">아직 태그가 없어요</div>') + '</div>';
  };
  tagBtn.addEventListener('click', (e)=>{
    e.stopPropagation();
    if(pop.classList.contains('open')){ close(); return; }
    paint();
    pop.classList.add('open'); tagBtn.classList.add('on');
    drawShape();
  });
  pop.addEventListener('click', (e)=>{
    const b = e.target.closest('.sf-tag');
    if(!b) return;
    const t = '#' + b.dataset.tag;
    /* 같은 태그를 다시 누르면 검색을 풉니다 */
    const same = arcSearchTerm.trim().toLowerCase() === t.toLowerCase();
    input.value = same ? '' : t;
    arcSearchTerm = input.value;
    close();
    rerender();
  });
  document.addEventListener('click', (e)=>{
    if(!pop.classList.contains('open')) return;
    if(e.target.closest('#arcTagPop') || e.target.closest('#arcTagBtn')) return;
    close();
  });
  document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape' && pop.classList.contains('open')) close(); });
})();
/* ---- 글쓰기 화면의 태그 칸 (노션식) ----
   단 태그는 칩으로 앞에 서고, 뒤 칸에 쓰는 동안 아래에 목록이 뜹니다: 이 분류에서 이미
   쓰인 태그(쓴 글자로 걸러짐)와, 없는 이름이면 맨 아래 '새 태그'. Enter·쉼표·띄어쓰기로
   넣고, 빈 칸에서 Backspace 는 마지막 칩을 뺍니다. 세 개가 차면 입력칸이 사라집니다. */
(function initArcTagBox(){
  const hid = document.getElementById('arcTagsInput');
  const entry = document.getElementById('arcTagEntry');
  const chips = document.getElementById('arcTagChips');
  const sug = document.getElementById('arcTagSug');
  const box = document.getElementById('arcTagBox');
  if(!hid || !entry || !chips || !sug || !box) return;
  let opts = [], hi = -1;
  const cur = ()=> parseTagInput(hid.value);
  const text = ()=> entry.value.replace(/^#+/, '').trim();
  const closeSug = ()=>{ sug.classList.remove('open'); opts = []; hi = -1; };
  const paintSug = ()=>{
    sug.innerHTML = opts.map((o,i)=>`<button type="button" class="ats-item${i===hi?' on':''}${o.isNew?' ats-new':''}" data-i="${i}">`
      + (o.isNew ? `<span class="ats-label">새 태그</span>#${escapeHtml(o.name)}`
                 : `#${escapeHtml(o.name)}<span class="ats-n">${o.n}</span>`)
      + `</button>`).join('');
    sug.classList.toggle('open', opts.length > 0);
  };
  const openSug = ()=>{
    if(cur().length >= ARC_TAG_MAX || document.activeElement !== entry){ closeSug(); return; }
    const q = text(), ql = q.toLowerCase();
    const have = new Set(cur().map(x=>x.toLowerCase()));
    const cat = document.getElementById('arcCategoryInput').value || currentArchiveCategory;
    const all = arcTagCounts(cat);
    opts = all.filter(o=> !have.has(o.name.toLowerCase()) && (!ql || o.name.toLowerCase().includes(ql))).slice(0, 30);
    const exact = all.some(o=> o.name.toLowerCase() === ql);
    if(q && !exact && !have.has(ql)) opts.push({ name:q, isNew:true });
    /* Enter 가 고르는 것: 똑같은 이름 → 글자가 겹치는 있는 태그 중 맨 위 → 없으면 새 태그.
       있는 태그를 먼저 고르게 해 비슷한 태그가 여러 벌 생기지 않게 합니다(새로 만들려면 ↓). */
    hi = q ? opts.findIndex(o=> !o.isNew && o.name.toLowerCase() === ql) : -1;
    if(q && hi < 0) hi = opts.length && !opts[0].isNew ? 0 : opts.findIndex(o=> o.isNew);
    paintSug();
  };
  function paint(){
    const t = cur();
    chips.innerHTML = t.map((x,i)=>`<span class="arcd-chip">#${escapeHtml(x)}<button type="button" class="arcd-chip-x" data-i="${i}" title="빼기" aria-label="태그 빼기">×</button></span>`).join('');
    const full = t.length >= ARC_TAG_MAX;
    entry.style.display = full ? 'none' : '';
    entry.placeholder = t.length ? '' : '태그 추가 (최대 ' + ARC_TAG_MAX + '개)';
    if(full) closeSug();
  }
  const set = arr=>{ hid.value = tagsText(arr); paint(); };
  const add = name=>{
    name = String(name || '').replace(/^#+/, '').replace(/[\s,]+/g, '');
    entry.value = '';
    if(!name){ openSug(); return; }
    const t = cur();
    if(t.length >= ARC_TAG_MAX || t.some(x=> x.toLowerCase() === name.toLowerCase())){ openSug(); return; }
    t.push(name); set(t);
    if(t.length < ARC_TAG_MAX) openSug();
  };
  arcTagBoxPaint = ()=>{ entry.value = ''; closeSug(); paint(); };
  arcTagFlush = ()=>{ if(text()) add(text()); closeSug(); };
  entry.addEventListener('input', openSug);
  entry.addEventListener('focus', openSug);
  entry.addEventListener('blur', ()=> setTimeout(closeSug, 120));
  entry.addEventListener('keydown', e=>{
    if(e.isComposing || e.keyCode === 229) return;   // 한글 조합 중의 Enter 는 글자를 끝내는 것
    if(e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      if(!opts.length) return;
      e.preventDefault();
      hi = (hi + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
      paintSug(); return;
    }
    if(e.key === 'Enter'){
      e.preventDefault();
      if(hi >= 0 && opts[hi]) add(opts[hi].name); else add(text());
      return;
    }
    if(e.key === ',' || e.key === ' '){
      if(text()){ e.preventDefault(); add(text()); }
      else e.preventDefault();
      return;
    }
    if(e.key === 'Backspace' && !entry.value){
      const t = cur(); if(t.length){ e.preventDefault(); t.pop(); set(t); openSug(); }
      return;
    }
    if(e.key === 'Escape' && sug.classList.contains('open')){ e.stopPropagation(); closeSug(); }
  });
  /* 목록을 누르는 동안 입력칸이 포커스를 잃지 않게 */
  sug.addEventListener('mousedown', e=> e.preventDefault());
  sug.addEventListener('click', e=>{
    const b = e.target.closest('.ats-item'); if(!b) return;
    const o = opts[Number(b.dataset.i)]; if(o) add(o.name);
    entry.focus();
  });
  chips.addEventListener('mousedown', e=>{ if(e.target.closest('.arcd-chip-x')) e.preventDefault(); });
  chips.addEventListener('click', e=>{
    const x = e.target.closest('.arcd-chip-x'); if(!x) return;
    const t = cur(); t.splice(Number(x.dataset.i), 1); set(t);
    entry.focus();
  });
  box.addEventListener('mousedown', e=>{
    if(e.target === box || e.target === chips){ e.preventDefault(); entry.focus(); }
  });
  paint();
})();

/* 목록의 태그를 누르면 그 자리에서 바로 태그 검색 — 카드·칸이 글을 여는 클릭보다 먼저
   받도록 #archiveBody 에서 capture 로 가로챕니다. 선택 모드에서는 고르기가 우선이고,
   PROMPT 칸의 글씨가 아직 안 보일 때(폰에서 첫 탭으로 펼치기 전)는 칸의 동작을 그대로 둡니다. */
(function initArcTagLinks(){
  const body = document.getElementById('archiveBody');
  if(!body) return;
  body.addEventListener('click', (e)=>{
    const t = e.target.closest('.arc-tag-link');
    if(!t || arcSelectMode) return;
    const cap = t.closest('.arc-nai-cap');
    /* 마우스면 누르는 순간 이미 올려 둔 것이라 보이고, 터치면 첫 탭으로 펼친(.revealed) 뒤에만 */
    if(cap && !matchMedia('(hover:hover)').matches && !t.closest('.revealed')) return;
    e.preventDefault(); e.stopPropagation();
    const inp = document.getElementById('arcSearchInput');
    const q = '#' + t.dataset.tag;
    /* 이미 그 태그로 찾는 중이면 검색을 풉니다 */
    arcSearchTerm = arcSearchTerm.trim().toLowerCase() === q.toLowerCase() ? '' : q;
    if(inp) inp.value = arcSearchTerm;
    arcPage = 1;
    renderArchive();
  }, true);
})();

/* 글 화면의 태그를 누르면 — 그 글의 분류 목록으로 돌아가 그 태그로 검색합니다 */
function searchArcTag(tag, cat){
  if(cat && cat !== currentArchiveCategory) setArchiveCategory(cat);
  const inp = document.getElementById('arcSearchInput');
  arcSearchTerm = '#' + tag;
  if(inp) inp.value = arcSearchTerm;
  arcListPage = 1;
  requestLeaveDetail();
}

/* ---- 검색 분류 고르개 ----
   브라우저가 그리는 <select> 의 **펼쳐진 목록**은 CSS 로 손댈 수 없습니다.
   파란 띠와 시스템 서체가 그대로 나와 이 화면에서만 유독 이질적이었습니다.
   그래서 사이드바 메뉴와 같은 방식(고르면 오렌지로 변하며 굵어지는)으로
   목록을 직접 그립니다.

   진짜 <select> 는 지우지 않고 **값만 들고 있는 채로 숨깁니다**(.sf-pick-native).
   고를 때 그 값을 바꾸고 change 를 직접 일으키므로, 값을 읽어 쓰는 쪽
   (initArcSearch / initLogSearch)은 한 줄도 고칠 필요가 없습니다.

   .log-search 안의 모든 select 를 한 번에 바꿉니다 — ARCHIVE 하나와
   PAIR·OC 상세창의 LOG 검색 둘, 모두 셋입니다.

   목록은 **위로** 펼칩니다. 검색줄이 화면 맨 아래에 있어서 아래로 펼치면
   창 밖으로 나갑니다. */
(function initSearchFieldDropdowns(){
  document.querySelectorAll('.log-search select').forEach(sel=>{
    if(sel.dataset.enhanced) return;
    sel.dataset.enhanced = '1';

    const wrap = document.createElement('div');
    wrap.className = 'sf-pick' + (sel.classList.contains('sf-more') ? ' sf-more' : '');
    sel.classList.remove('sf-more');          // 접었다 펴는 일은 이제 감싼 칸이 맡습니다
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    sel.classList.add('sf-pick-native');

    const btn  = document.createElement('button');
    btn.type = 'button'; btn.className = 'sf-pick-btn';
    const name = document.createElement('span'); name.className = 'sf-pick-name';
    const caret = document.createElement('span');
    caret.className = 'sf-pick-caret'; caret.setAttribute('aria-hidden','true'); caret.textContent = '▾';
    btn.append(name, caret);

    const menu = document.createElement('div');
    menu.className = 'sf-pick-menu';
    Array.from(sel.options).forEach(op=>{
      const it = document.createElement('button');
      it.type = 'button'; it.className = 'sf-pick-item';
      it.dataset.v = op.value; it.textContent = op.text;
      menu.appendChild(it);
    });
    wrap.append(btn, menu);

    const paint = ()=>{
      const op = Array.from(sel.options).find(o=> o.value === sel.value);
      name.textContent = op ? op.text : '';
      menu.querySelectorAll('.sf-pick-item').forEach(it=>
        it.classList.toggle('on', it.dataset.v === sel.value));
    };
    paint();

    const close = ()=> wrap.classList.remove('open');
    btn.addEventListener('click', (e)=>{ e.stopPropagation(); wrap.classList.toggle('open'); });
    menu.addEventListener('click', (e)=>{
      const it = e.target.closest('.sf-pick-item');
      if(!it) return;
      sel.value = it.dataset.v;
      paint();
      close();
      /* 값을 코드로 바꾸면 change 가 저절로 나지 않으므로 직접 일으킵니다 —
         이 신호를 initArcSearch / initLogSearch 가 듣고 다시 그립니다. */
      sel.dispatchEvent(new Event('change', { bubbles:true }));
    });
    document.addEventListener('click', (e)=>{ if(!wrap.contains(e.target)) close(); });
    document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape') close(); });
  });
})();

/* ---- 색 고르기 창 (글자색 · 형광펜 · LOG 보조색/괄호색) ----
   단추를 누르면 작은 창이 열립니다(주인이 보낸 그림을 따랐습니다):
     [색 견본] [HEX 입력칸]
     자주 쓰는 색 네모들 … [＋]
     기본값(글자색) / 형광펜 지우기(형광펜)
   · 견본을 누르면 운영체제의 자세한 고르개가 열립니다(예전의 '직접 고르기').
   · HEX 칸에 #rrggbb 를 적고 Enter 면 그 색으로.
   · 자주 쓰는 색은 ＋ 로 지금 색을 넣고, 올리면 나오는 ✕ 로 뺍니다.
     **글자색과 형광펜이 따로**입니다(주인 결정). 사이트 데이터(colorPresets)에
     저장되어 다른 기기에서도 같습니다. LOG 의 보조색·괄호색은 글자색 목록을 씁니다.

   진짜 <input type=color> 는 지우지 않고 값 그릇으로 둡니다(.rt-cpick-native) —
   색을 실제로 칠하는 코드(각 편집기의 'input' 듣기)는 그대로이고, 여기서는 그
   input 의 값을 바꾸고 input 을 직접 일으킬 뿐입니다.
   종류는 data-cpick-kind 로 정합니다: text(기본) · hl(형광펜) · set(값만 정함,
   글에 칠하지 않음 — LOG 의 보조색·괄호색).

   **골라 둔 글을 지킵니다.** HEX 칸에 커서가 가는 순간 글의 선택이 풀리므로,
   창을 열 때 선택을 복사해 두었다가 칠하기 직전에 되돌립니다(글자 크기 칸과
   같은 방법). 메모 칸은 커서가 빠질 때 화면을 다시 그리므로, 커서가 이 창으로
   올 때는 다시 그리지 않게 해 두었습니다(fillMemoBox 의 onblur). */
const CP_MAX = 12;
function normalizeColorPresets(v){
  const list = (a)=> (Array.isArray(a) ? a : [])
    .map(c=> String(c || '').toLowerCase()).filter(c=> /^#[0-9a-f]{6}$/.test(c))
    .filter((c, i, arr)=> arr.indexOf(c) === i).slice(0, CP_MAX);
  /* **여기 적지 않은 항목은 불러올 때마다 지워집니다** — normalize* 공통 지뢰 */
  return { text: list(v && v.text), hl: list(v && v.hl) };
}
function colorPresets(){
  if(!state.colorPresets) state.colorPresets = normalizeColorPresets(null);
  return state.colorPresets;
}
function cpKindList(kind){ return colorPresets()[kind === 'hl' ? 'hl' : 'text']; }
function cpSavePresets(){ if(isLoggedIn) storageSet('colorPresets', state.colorPresets); }
const CP_ICON_HL = '<span class="cp-hl-ico" aria-hidden="true">✎</span>';

(function initTextColorPickers(){
  document.querySelectorAll('input.rt-color').forEach(input=>{
    if(input.dataset.cpick) return;
    input.dataset.cpick = '1';
    const kind = input.dataset.cpickKind || 'text';

    const wrap = document.createElement('span');
    wrap.className = 'rt-cpick rt-cpick-' + kind;
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    input.classList.add('rt-cpick-native');
    input.tabIndex = -1;

    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'rt-cpick-btn';
    btn.title = input.title || '글자색';
    /* 단추 모양: 글자색은 색 네모, 형광펜은 ✎ 아래 색 띠(LOG 에서 쓰던 그림),
       보조색·괄호색은 색 네모 + 짧은 이름 */
    btn.innerHTML = kind === 'hl'
      ? CP_ICON_HL + '<span class="rt-cpick-bar"></span>'
      : '<span class="rt-cpick-dot"></span>'
        + (input.dataset.cpickLabel ? '<span class="rt-cpick-name"></span>' : '');
    if(input.dataset.cpickLabel) btn.querySelector('.rt-cpick-name').textContent = input.dataset.cpickLabel;

    const menu = document.createElement('div');
    menu.className = 'rt-cpick-menu cp-pop';
    wrap.append(btn, menu);

    const paintBtn = ()=>{
      const el = btn.querySelector('.rt-cpick-dot, .rt-cpick-bar');
      if(el) el.style.background = input.value;
    };
    paintBtn();

    /* 폰에서는 단추줄이 좌우로 구르는 칸이라 절대 위치 창이 잘립니다 —
       열 때만 화면 기준(fixed)으로 바꿔 답니다(예전과 같습니다). */
    const placeMenu = ()=>{
      if(!isMobileWidth()){ menu.style.position=''; menu.style.top=''; menu.style.left=''; return; }
      const r = btn.getBoundingClientRect();
      menu.style.position = 'fixed';
      menu.style.top  = (r.bottom + 5) + 'px';
      menu.style.left = Math.max(6, Math.min(r.left, window.innerWidth - 226)) + 'px';
    };

    /* ---- 골라 둔 글 지키기 ---- */
    let saved = null;
    const editableOf = (node)=>{
      const el = node && (node.nodeType === 1 ? node : node.parentNode);
      return el && el.closest ? el.closest('[contenteditable="true"]') : null;
    };
    const remember = ()=>{
      const sel = window.getSelection();
      saved = null;
      if(sel && sel.rangeCount){
        const r = sel.getRangeAt(0);
        if(editableOf(r.commonAncestorContainer)) saved = r.cloneRange();
      }
    };
    const restore = ()=>{
      if(!saved) return;
      const ed = editableOf(saved.commonAncestorContainer);
      if(!ed || !ed.isConnected) return;
      ed.focus({ preventScroll:true });
      const sel = window.getSelection();
      sel.removeAllRanges(); sel.addRange(saved);
    };

    const close = (refocus)=>{
      if(!wrap.classList.contains('open')) return;
      wrap.classList.remove('open');
      menu.style.position = ''; menu.style.top = ''; menu.style.left = '';
      if(refocus) restore();
      else{
        /* 메모 칸이 건너뛴 다시 그리기를 해 둡니다(글 칸으로 돌아가지 않은 경우) */
        const ed = saved && editableOf(saved.commonAncestorContainer);
        if(ed && ed._paint && document.activeElement !== ed) ed._paint();
      }
    };

    /* 색을 고릅니다 — 값 그릇에 넣고, 사람이 고른 것처럼 input 을 일으킵니다.
       칠하는 종류(text·hl)는 일으키기 전에 골라 둔 글을 되돌려 둡니다. */
    const apply = (hex)=>{
      input.value = hex;
      if(kind !== 'set') restore();
      input.dispatchEvent(new Event('input', { bubbles:true }));
      paintBtn();
      close(false);
    };

    const isHex = (v)=> /^#?[0-9a-f]{6}$/i.test(String(v || '').trim());
    const normHex = (v)=>{ let h = String(v || '').trim().toLowerCase(); if(h[0] !== '#') h = '#' + h; return h; };

    const draw = ()=>{
      const list = cpKindList(kind);
      const cur = String(input.value || '').toLowerCase();
      const extra = kind === 'hl'
        ? '<button type="button" class="rt-cpick-item cp-act" data-act="clear">형광펜 지우기</button>'
        : kind === 'text'
          ? '<button type="button" class="rt-cpick-item cp-act" data-act="default">기본값</button>'
          : '';
      menu.innerHTML =
        '<div class="cp-label">색상 (HEX)</div>'
        + '<div class="cp-row">'
        +   '<button type="button" class="cp-thumb" title="자세히 고르기"></button>'
        +   '<input type="text" class="cp-hex" maxlength="7" spellcheck="false" autocomplete="off" />'
        + '</div>'
        + '<div class="cp-presets">'
        +   list.map(c=> '<span class="cp-sw-wrap"><button type="button" class="cp-sw" data-hex="' + c + '" title="' + c + '"'
                + (c === cur ? ' aria-current="true"' : '') + '></button>'
                + '<button type="button" class="cp-sw-del" data-hex="' + c + '" title="목록에서 빼기">✕</button></span>').join('')
        +   (list.length < CP_MAX ? '<button type="button" class="cp-add" title="지금 색을 자주 쓰는 색에 넣기">＋</button>' : '')
        + '</div>'
        + extra;
      menu.querySelector('.cp-thumb').style.background = input.value;
      menu.querySelector('.cp-hex').value = cur.toUpperCase();
      menu.querySelectorAll('.cp-sw').forEach(b=>{ b.style.background = b.dataset.hex; });
      const hexEl = menu.querySelector('.cp-hex');
      hexEl.addEventListener('input', ()=>{
        if(isHex(hexEl.value)) menu.querySelector('.cp-thumb').style.background = normHex(hexEl.value);
      });
      hexEl.addEventListener('keydown', (e)=>{
        e.stopPropagation();
        if(e.key === 'Enter'){
          e.preventDefault();
          if(isHex(hexEl.value)) apply(normHex(hexEl.value));
          else hexEl.select();
        }else if(e.key === 'Escape'){ e.preventDefault(); close(true); }
      });
    };

    /* 운영체제 고르개로 고른 경우에도 단추 색을 맞춥니다 */
    input.addEventListener('input', paintBtn);

    /* 글에서 골라 둔 자리가 풀리지 않게 mousedown 을 막습니다 — HEX 칸만 예외
       (거기에는 커서가 들어가야 합니다). */
    btn.addEventListener('mousedown', e=> e.preventDefault());
    menu.addEventListener('mousedown', (e)=>{ if(!e.target.closest('.cp-hex')) e.preventDefault(); });

    btn.addEventListener('click', (e)=>{
      e.stopPropagation();
      if(wrap.classList.contains('open')){ close(true); return; }
      document.querySelectorAll('.rt-cpick.open').forEach(w=>{ if(w !== wrap) w.classList.remove('open'); });
      remember();
      draw();
      wrap.classList.add('open');
      placeMenu();
    });
    menu.addEventListener('click', (e)=>{
      e.stopPropagation();
      const del = e.target.closest('.cp-sw-del');
      if(del){
        const list = cpKindList(kind);
        const i = list.indexOf(del.dataset.hex);
        if(i >= 0){ list.splice(i, 1); cpSavePresets(); }
        draw(); return;
      }
      const sw = e.target.closest('.cp-sw');
      if(sw){ apply(sw.dataset.hex); return; }
      if(e.target.closest('.cp-add')){
        const hexEl = menu.querySelector('.cp-hex');
        const h = isHex(hexEl.value) ? normHex(hexEl.value) : String(input.value).toLowerCase();
        const list = cpKindList(kind);
        if(!list.includes(h) && list.length < CP_MAX){ list.push(h); cpSavePresets(); }
        draw(); return;
      }
      if(e.target.closest('.cp-thumb')){
        /* 자세히 고르기 — 숨겨 둔 진짜 input 의 고르개를 엽니다. 그 고르개가 보내는
           input 이 곧바로 칠하므로, 먼저 글의 선택을 되돌려 둡니다. */
        if(kind !== 'set') restore();
        close(false);
        try{ input.showPicker(); }catch(e2){ input.click(); }
        return;
      }
      const act = e.target.closest('.cp-act');
      if(act){
        if(act.dataset.act === 'default') apply(logTextDefault());
        else if(act.dataset.act === 'clear'){
          /* 형광펜 지우기 — 값 그릇의 색은 그대로 두고(다음에 다시 쓸 색) 글에서만 걷어냅니다 */
          restore();
          applyHighlight('transparent');
          close(false);
        }
      }
    });
    document.addEventListener('click', (e)=>{ if(!wrap.contains(e.target)) close(false); });
    document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape') close(true); });
  });
})();

/* ARCHIVE 폴더 — OC 와 같은 상단바 드롭다운을 씁니다(renderFolderDropdown).
   세부 카테고리(OOC·PROMPT·ETC)마다 목록이 다르므로 지금 보고 있는 것을 따라갑니다. */
const ARC_FOLDER_DD = {
  rootId: 'arcFolderDD',
  bodyId: 'archiveBody',
  folders: ()=> withAllFolder(arcFoldersOf(currentArchiveCategory)),
  currentId: ()=> curArcFolderId(),
  ctx: ()=> archiveFolderCtx(),
  select: (f)=>{
    setCurArcFolderId(f.id); arcPage=1;
    arcUnblurred.clear(); arcSelectedIds.clear();
    renderArchive();
  },
  draggedId: ()=> draggedArcId,
  onDrop: async (f)=>{
    // 선택해 둔 글이 있으면 함께, 없으면 끌던 글 하나만 옮깁니다
    const ids = new Set(arcSelectedIds); ids.add(draggedArcId);
    state.archive.forEach(x=>{ if(ids.has(x.id)) x.folderId = f.id; });
    draggedArcId=null; arcSelectedIds.clear(); arcUnblurred.clear();
    await storageSet('archive', state.archive);
    renderArchive();
  }
};
function renderArcFolderBar(){ renderFolderDropdown(ARC_FOLDER_DD); }

/* ---- 폰에서 OOC·ETC 표의 한 페이지 줄 수 ----
   PC 는 창 높이가 16:9 로 못 박혀 있어 15줄(읽을 때 14줄)이 딱 맞습니다.
   폰은 기기마다 화면 높이가 제각각이라 고정 값(예전엔 10줄)으로는 어떤 기기에선
   스크롤이 생기고 어떤 기기에선 아래가 휑하게 남았습니다. 그래서 그린 뒤에
   실제 줄 높이와 표 칸의 남은 높이를 재서 몇 줄이 들어가는지 계산하고,
   지금 쓰는 값과 다르면 그 수로 한 번만 다시 그립니다.
   표 칸(.archive-table-scroll)의 높이는 내용과 무관하게 부모가 정해 주므로
   (flex:1) 줄이 넘치든 모자라든 같은 값이 나옵니다 — 그래서 한 번에 수렴합니다. */
let arcRowsPerPage = 0;    // 재서 얻은 줄 수 (0 = 아직 못 쟴 — 그동안은 10줄)
let arcRowsFitting = false;  // 다시 그리는 중 (한 번만 돌게)
const ARC_ROWS_FALLBACK = 10;
/* 폰의 ARCHIVE 목록(OOC·ETC 표)은 남는 자리 없이 꽉 채웁니다(주인 요청 — 검색줄이
   들어오며 줄 수가 줄었는데 아래가 비어 보였습니다). 줄 높이를 잰 뒤
     · 한 줄을 더 넣을 때 줄마다 12% 이하로만 줄면 → 한 줄 더 넣고 줄을 살짝 줄입니다
     · 아니면 → 그 줄 수 그대로 줄을 살짝 늘려 남는 자리를 나눠 가집니다
   줄 높이는 칸의 위아래 안쪽 여백(--arc-td-pad)으로만 바꿉니다 — 글자 크기는 그대로.
   값은 #archiveBody 에 답니다(그 안의 표는 그릴 때마다 새로 만들어지므로).
   PROMPT 격자와 LOG 표는 손대지 않습니다(주인 결정). PC 에서는 하지 않습니다. */
const ARC_FILL_SHRINK = 0.88;
function arcFillPhone(scroll, row, headH){
  const body = document.getElementById('archiveBody');
  if(!body) return 0;
  if(!isMobileWidth()){ body.style.removeProperty('--arc-td-pad'); return 0; }
  body.style.removeProperty('--arc-td-pad');          // 원래 높이부터 잽니다
  const natural = row.getBoundingClientRect().height;
  const td = row.querySelector('td:not(.arc-td-check)');
  const pad0 = td ? parseFloat(getComputedStyle(td).paddingTop) || 0 : 0;
  /* 1.5px 를 남깁니다 — 0.5 로는 소수점 줄 높이가 정수로 반올림되며 1px 넘쳐 표에 스크롤이 생겼습니다 */
  const avail = scroll.clientHeight - headH - 1.5;
  if(natural <= 0 || avail <= 0) return 0;
  let n = Math.max(1, Math.floor(avail / natural));
  if(avail / (n + 1) >= natural * ARC_FILL_SHRINK) n += 1;
  const pad = Math.max(3, pad0 + (avail / n - natural) / 2);
  body.style.setProperty('--arc-td-pad', pad.toFixed(2) + 'px');
  return n;
}
function fitArchiveRows(){
  if(currentArchiveCategory === 'review') return;   // 카드 목록 — 잴 줄이 없습니다
  const scroll = document.querySelector('#archiveBody .archive-table-scroll');
  if(!scroll) return;
  const row = scroll.querySelector('tbody tr');
  if(!row) return;
  /* 줄·머리 높이는 배율(uiScale)로 나눠 칸 높이(clientHeight)와 같은 단위로 맞춥니다 —
     창이 90% 로 그려지며 getBoundingClientRect 만 줄어, 들어가는 줄 수를 10% 많게 셌고
     표에 스크롤이 생겼습니다(주인 지적). */
  const zs = uiScale();
  const rowH = row.getBoundingClientRect().height / zs;
  const boxH = scroll.clientHeight;
  if(rowH <= 0 || boxH <= 0) return;      // 아직 안 보이는 화면 — 잴 수 없습니다
  const head = scroll.querySelector('thead');
  const headH = head ? head.getBoundingClientRect().height / zs : 0;
  /* 소수점 높이가 정수로 반올림되며 1px 이 모자라 스크롤이 생기는 것을 막으려고
     0.5px 만 봐줍니다. 넘치는 쪽보다 한 줄 덜 넣는 쪽이 안전합니다. */
  const phoneFit = arcFillPhone(scroll, row, headH);
  const fit = phoneFit || Math.max(1, Math.floor((boxH - headH + 0.5) / rowH));
  if(fit === arcRowsPerPage || arcRowsFitting) return;
  arcRowsPerPage = fit;
  arcRowsFitting = true;
  renderArchive();
  arcRowsFitting = false;
}

/* ============================================================
   OOC 카드 보기 (주인 요청, 2026-11-30)
   ------------------------------------------------------------
   OOC 는 AI 채팅에 쓰는 지시문을 모아 두는 곳이라, 글을 열지 않고 내용을 보고 바로
   복사할 수 있게 카드로도 볼 수 있습니다. **저장된 글은 하나도 바꾸지 않습니다** —
   그릴 때 글 안의 복사 칸(.copy-box)을 꺼내 카드에 보여 줄 뿐입니다.
     · 복사 칸이 여러 개면 카드 안에서 ‹ 1 / 3 › 으로 넘기고, 복사는 지금 보이는 장.
     · 복사 칸이 없으면 ``` 코드 블록을 칸처럼 꺼내고, 그것도 없으면 본문 전체.
   카드를 누르면 예전처럼 글이 열립니다. 줄 목록 / 카드는 상단바의 두 단추로 고르고,
   고른 것은 기기마다 따로 기억합니다(localStorage 'arcOocView').
   카드 크기는 고정이고, 한 쪽에 들어가는 장수는 그린 뒤 재서 맞춥니다(fitOocCards).
   ============================================================ */
var OOC_VIEW_KEY = 'arcOocView';
function oocView(){
  try{ const v = localStorage.getItem(OOC_VIEW_KEY); return v === 'list' ? 'list' : 'card'; }catch(_){ return 'card'; }
}
function setOocView(v){
  try{ localStorage.setItem(OOC_VIEW_KEY, v); }catch(_){}
  arcPage = 1;
  renderArchive();
}
function oocCardMode(){ return currentArchiveCategory === 'ooc' && oocView() === 'card'; }
var oocCardsPerPage = 0;
var oocCardsFitting = false;
var oocSegIdx = new Map();   // 카드마다 지금 보고 있는 장(세션 동안만)
var oocSegCache = new Map();
/* 본문 글자 — 줄(<div>, <p>, <br> …)마다 줄바꿈을 넣어 읽습니다 */
var OOC_BLOCK = /^(DIV|P|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE|TR|TABLE|SECTION)$/;
function oocPlainText(el){
  let out = '';
  const nl = ()=>{ if(out && !out.endsWith('\n')) out += '\n'; };
  const walk = (node)=>{
    node.childNodes.forEach(n=>{
      if(n.nodeType === 3){ out += n.data; return; }
      if(n.nodeType !== 1) return;
      if(n.tagName === 'BR'){ out += '\n'; return; }
      if(n.matches && n.matches('.cb-copy, .code-block-copy, script, style, button')) return;
      const block = OOC_BLOCK.test(n.tagName);
      if(block) nl();
      walk(n);
      if(block) nl();
    });
  };
  walk(el);
  return out.replace(/\n{3,}/g, '\n\n').trim();
}
/* 카드에 보일 장들: [{title, text}] */
/* 카드 미리보기 글 — 줄바꿈을 빼고 한 줄로 이어 보여줍니다(LOG 카드와 같은 방식, 주인 요청).
   복사는 원문 그대로입니다. */
function oocPreview(t){ return String(t || '').replace(/\s*\n\s*/g, ' ').trim(); }
/* 카드에 보일/복사할 글 — 그 칸을 바꿔 둔 상태면 바뀐 글 */
function oocSegOn(item, seg){ return !!(seg.pairs && seg.pairs.length && cbSwapIsOn(item.id, seg.bi)); }
function oocSegText(item, seg){ return oocSegOn(item, seg) ? swapText(seg.text, seg.pairs) : seg.text; }
function oocSegments(item){
  const html = item.content || '';
  const key = item.id + ':' + html.length + ':' + html.slice(-40);
  if(oocSegCache.has(key)) return oocSegCache.get(key);
  /* template 안에서 읽습니다 — 보통 div 에 넣으면 문서 밖이어도 브라우저가 안의 사진을
     불러오려 해서 blob:// 주소마다 오류가 찍혔습니다. template 은 아무것도 불러오지 않습니다. */
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const d = tpl.content;
  let segs = [...d.querySelectorAll('.copy-box')].map((b, bi)=>({
    title: (b.querySelector('.cb-title')?.textContent || '').trim(),
    text: copyBoxText(b),
    pairs: cbPairs(b), bi
  })).filter(s=> s.text.trim() || s.title);
  if(!segs.length){
    const t = oocPlainText(d);
    const re = /```[^\n]*\n?([\s\S]*?)```/g;
    let m;
    while((m = re.exec(t))) if(m[1].trim()) segs.push({ title:'', text:m[1].replace(/\n$/, ''), pairs:[] });
    if(!segs.length && t) segs = [{ title:'', text:t, pairs:[] }];
  }
  if(!segs.length) segs = [{ title:'', text:'', pairs:[] }];
  oocSegCache.set(key, segs);
  return segs;
}
var OOC_ICON_CARD = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="4.6" height="4.6" rx=".8"/><rect x="8.9" y="2.5" width="4.6" height="4.6" rx=".8"/><rect x="2.5" y="8.9" width="4.6" height="4.6" rx=".8"/><rect x="8.9" y="8.9" width="4.6" height="4.6" rx=".8"/></svg>';
var OOC_ICON_LIST = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4h7.5M6 8h7.5M6 12h7.5"/><circle cx="3" cy="4" r=".9"/><circle cx="3" cy="8" r=".9"/><circle cx="3" cy="12" r=".9"/></svg>';
/* 상단바의 보기 전환 단추 — OOC 에서만 보입니다 */
function paintOocViewToggle(){
  if(!OOC_ICON_CARD) return;   // 아이콘 줄이 아직 실행 전(맨 처음 그리기) — 다음 그리기에서 만듭니다
  let t = document.getElementById('oocViewToggle');
  if(!t){
    const acts = document.querySelector('#view-archive > .topbar .topbar-actions');
    if(!acts) return;
    t = document.createElement('div');
    t.id = 'oocViewToggle';
    t.className = 'ooc-view-toggle';
    t.innerHTML = `<button type="button" data-v="card" title="카드로 보기">${OOC_ICON_CARD}</button>`
      + `<button type="button" data-v="list" title="줄 목록으로 보기">${OOC_ICON_LIST}</button>`;
    t.addEventListener('click', (e)=>{
      const b = e.target.closest('button[data-v]');
      if(!b || b.dataset.v === oocView()) return;
      setOocView(b.dataset.v);
    });
    acts.appendChild(t);
  }
  t.style.display = currentArchiveCategory === 'ooc' ? '' : 'none';
  const v = oocView();
  t.querySelectorAll('button[data-v]').forEach(b=> b.classList.toggle('on', b.dataset.v === v));
}
function renderOocCards(wrap, items, pageItems, start, displayNo, allFolder, totalPages, pag){
  let html = '';
  pageItems.forEach((item, i)=>{
    const lockedF = allFolder ? arcLockedFolderOf(item) : null;
    const checked = arcSelectedIds.has(item.id);
    const segs = lockedF ? [{ title:'', text:'', pairs:[] }] : oocSegments(item);
    const hasSwap = !lockedF && segs.some(sg=> sg.pairs && sg.pairs.length);
    const k = Math.min(oocSegIdx.get(item.id) || 0, segs.length - 1);
    const seg = segs[k];
    /* 부제목이 없으면 그 줄을 비워 두지 않고 내용이 한 줄 더(4줄) 보입니다(주인 요청) */
    const noSub = !(item.subtitle || '').trim();
    html += `<article class="oocd-card${checked?' selected':''}${lockedF?' locked':''}${noSub?' no-sub':''}" data-abs="${start+i}">`
      + `<div class="oocd-hd"><span class="oocd-t">${lockedF?'<span class="arc-lk-mark">🔒</span>':''}${item.pinned&&!lockedF?'<span class="arc-pin-tag">📌</span> ':''}<span class="${lockedF?'arc-lk-txt':''}">${escapeHtml(item.title || '')}</span></span>`
      + (arcSelectMode && !lockedF
          ? `<div class="gallery-check${checked?' checked':''}">${checked?'✓':''}</div>`
          : `<span class="oocd-no">${displayNo.get(item) || ''}</span>`)
      + `</div>`
      /* 줄 사이의 빈 칸(.oocd-sp) — 카드가 칸을 채우려 커질 때 남는 높이를 세 곳에
         나눠 받습니다(CSS 의 flex 비율). 한 곳에만 몰려 휑해지지 않게 합니다. */
      + `<i class="oocd-sp oocd-sp1"></i>`
      + `<div class="oocd-sub">${escapeHtml(item.subtitle || '')}</div>`
      + `<i class="oocd-sp oocd-sp2"></i>`
      + `<div class="oocd-body">${lockedF ? '' : (seg.title ? `<b class="oocd-bt">${escapeHtml(seg.title)}</b>` : '') + escapeHtml(oocPreview(oocSegText(item, seg)))}</div>`
      + `<i class="oocd-sp oocd-sp3"></i>`
      + `<div class="oocd-ft"><span class="oocd-date">${escapeHtml(item.date || '')}</span>`
      + `<span class="oocd-tags">${lockedF ? '' : tagLinksHtml(item.tags)}</span>`
      + (segs.length > 1 ? `<span class="oocd-pg"><button type="button" class="oocd-pbtn" data-d="-1" aria-label="이전">‹</button><span class="oocd-pn">${k+1} / ${segs.length}</span><button type="button" class="oocd-pbtn" data-d="1" aria-label="다음">›</button></span>` : '')
      + (hasSwap ? `<button type="button" class="oocd-swap${oocSegOn(item, seg)?' on':''}"${seg.pairs && seg.pairs.length ? '' : ' style="display:none"'} title="${escapeHtml(seg.pairs && seg.pairs.length ? cbPairsText(seg.pairs, false) : '')}">${CB_SWAP_ICON}</button>` : '')
      + (lockedF ? '' : `<button type="button" class="oocd-copy" title="복사"></button>`)
      + `</div></article>`;
  });
  wrap.innerHTML = `<div class="oocd-scroll"><div class="oocd-grid">${html}</div></div>`
    + `<div class="log-pagination-slot">${totalPages>1?`<div class="log-pagination">${pag}</div>`:''}</div>`;
  renderArcFolderBar();
  wrap.querySelectorAll('.oocd-card[data-abs]').forEach(card=>{
    const item = items[Number(card.dataset.abs)];
    const paint = ()=>{
      const segs = oocSegments(item);
      const k = Math.min(oocSegIdx.get(item.id) || 0, segs.length - 1);
      const seg = segs[k];
      const body = card.querySelector('.oocd-body');
      if(body) body.innerHTML = (seg.title ? `<b class="oocd-bt">${escapeHtml(seg.title)}</b>` : '') + escapeHtml(oocPreview(oocSegText(item, seg)));
      const sw = card.querySelector('.oocd-swap');
      if(sw){
        const has = !!(seg.pairs && seg.pairs.length);
        sw.style.display = has ? '' : 'none';
        sw.classList.toggle('on', oocSegOn(item, seg));
        sw.title = has ? cbPairsText(seg.pairs, false) : '';
      }
      const pn = card.querySelector('.oocd-pn');
      if(pn) pn.textContent = (k + 1) + ' / ' + segs.length;
    };
    const step = (d)=>{
      const n = oocSegments(item).length;
      if(n < 2) return false;
      oocSegIdx.set(item.id, ((oocSegIdx.get(item.id) || 0) + d + n) % n);
      paint();
      return true;
    };
    /* 본문 위에서 가로 휠(트랙패드, 또는 Shift+휠)이나 옆으로 쓸기로도 장을 넘깁니다
       (갤러리 사진 넘기기와 같은 동작, 주인 요청). 한 번 굴림에 한 장 — 트랙패드는 한 번
       쓸 때 휠 사건이 여러 번 오므로 잠깐 잠급니다. 넘길 장이 없으면 가로채지 않습니다. */
    const bodyEl = card.querySelector('.oocd-body');
    if(bodyEl && oocSegments(item).length > 1){
      let wheelLock = 0;
      bodyEl.addEventListener('wheel', (e)=>{
        const dx = wheelDeltaX(e);
        if(!dx) return;
        e.preventDefault();
        const now = Date.now();
        if(now < wheelLock) return;
        wheelLock = now + 450;
        step(dx > 0 ? 1 : -1);
      }, { passive:false });
      let sx = 0, sy = 0, swiping = false;
      bodyEl.addEventListener('touchstart', (e)=>{
        const t = e.touches[0]; sx = t.clientX; sy = t.clientY; swiping = true;
      }, { passive:true });
      bodyEl.addEventListener('touchend', (e)=>{
        if(!swiping) return;
        swiping = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - sx, dy = t.clientY - sy;
        if(Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        step(dx < 0 ? 1 : -1);
        /* 쓸고 난 뒤 따라오는 click 이 글을 열지 않게 한 번 막습니다 */
        card._swallowClick = Date.now() + 400;
      }, { passive:true });
    }
    card.addEventListener('click', async (e)=>{
      if(card._swallowClick && Date.now() < card._swallowClick){ e.stopPropagation(); return; }
      const pb = e.target.closest('.oocd-pbtn');
      if(pb){
        e.stopPropagation();
        step(Number(pb.dataset.d));
        return;
      }
      const swb = e.target.closest('.oocd-swap');
      if(swb){
        e.stopPropagation();
        const segs = oocSegments(item);
        const seg = segs[Math.min(oocSegIdx.get(item.id) || 0, segs.length - 1)];
        if(seg.pairs && seg.pairs.length){ cbSwapSet(item.id, seg.bi, !oocSegOn(item, seg)); paint(); }
        return;
      }
      const cp = e.target.closest('.oocd-copy');
      if(cp){
        e.stopPropagation();
        const segs = oocSegments(item);
        const seg = segs[Math.min(oocSegIdx.get(item.id) || 0, segs.length - 1)];
        const ok = await copyText(oocSegText(item, seg));
        clearTimeout(cp._t);
        cp.classList.remove('done', 'fail');
        cp.classList.add(ok ? 'done' : 'fail');
        cp._t = setTimeout(()=> cp.classList.remove('done', 'fail'), 1400);
        return;
      }
      const lk0 = allFolder ? arcLockedFolderOf(item) : null;
      if(lk0){ openFolderUnlock(lk0, ()=> renderArchive()); return; }
      if(arcSelectMode){
        if(arcSelectedIds.has(item.id)) arcSelectedIds.delete(item.id);
        else arcSelectedIds.add(item.id);
        renderArchive();
        return;
      }
      openArcView(item);
    });
    if(isLoggedIn){
      card.setAttribute('draggable', 'true');
      card.addEventListener('dragstart', ()=>{ draggedArcId = item.id; card.classList.add('dragging'); });
      card.addEventListener('dragend', ()=>{ card.classList.remove('dragging'); draggedArcId = null; });
    }
  });
}
/* 한 쪽에 들어가는 카드 수 = 열 수 × 들어가는 줄 수. 카드 높이는 CSS 가 고정하므로
   그린 카드 하나와 칸 높이를 재면 됩니다. 높이는 offset/client 로만 잽니다 —
   창이 zoom(90%)으로 그려질 때 getBoundingClientRect 는 줄어든 화면 크기를 돌려줘
   칸 높이(clientHeight)와 단위가 어긋납니다. */
function fitOocCards(){
  if(!oocCardMode()) return;
  const scroll = document.querySelector('#archiveBody .oocd-scroll');
  const grid = scroll && scroll.querySelector('.oocd-grid');
  if(!grid || !grid.querySelector('.oocd-card')) return;
  const boxH = scroll.clientHeight;
  if(boxH <= 0) return;
  const cs = getComputedStyle(grid);
  const cols = Math.max(1, cs.gridTemplateColumns.split(' ').filter(Boolean).length);
  /* 간격은 가로세로 모두 12px 로 같게 두고(주인 원칙), 남는 높이는 카드 높이를 조금씩
     늘려 채웁니다 — 모든 카드가 같은 크기라 '고정'은 그대로입니다. 줄 수는 카드의
     최소 높이(OOC_CARD_MIN)로 셉니다. 덜 찬 마지막 쪽도 같은 높이라 쪽마다 흔들리지 않습니다. */
  const gap = OOC_CARD_GAP;
  const rows = Math.max(1, Math.floor((boxH + gap + 0.5) / (OOC_CARD_MIN + gap)));
  const h = Math.floor(((boxH - (rows - 1) * gap) / rows) * 10) / 10;
  const body = document.getElementById('archiveBody');
  if(body) body.style.setProperty('--oocd-card-h', h + 'px');
  const fit = cols * rows;
  if(fit === oocCardsPerPage || oocCardsFitting) return;
  oocCardsPerPage = fit;
  oocCardsFitting = true;
  renderArchive();
  oocCardsFitting = false;
}
var OOC_CARD_MIN = 160, OOC_CARD_GAP = 12;   // var: 이 줄보다 먼저 불려도 TDZ 로 멈추지 않게

function renderArchive(){
  const wrap=document.getElementById('archiveBody');
  // PAIR 처럼 상단에 현재 카테고리를 함께 표기
  const titleEl=document.getElementById('archiveTitle');
  setTopTitle(titleEl, navName('archive'), arcCatLabel(currentArchiveCategory));
  const isGallery = currentArchiveCategory==='nai';

  /* 선택 / 일괄 삭제는 세 카테고리 모두에서 씁니다.
     PROMPT 는 썸네일 위에 체크가 뜨고, OOC·ETC 는 표 맨 앞에 체크 칸이 생깁니다. */
  const selBtn=document.getElementById('arcSelectBtn');
  const selDelBtn=document.getElementById('arcSelectDeleteBtn');
  if(selBtn){
    selBtn.style.display = 'inline-flex';
    selBtn.innerText = arcSelectMode ? '선택 취소' : '선택';
    selBtn.classList.toggle('active', arcSelectMode);
  }
  if(selDelBtn) selDelBtn.style.display = arcSelectMode ? 'inline-flex' : 'none';

  // PROMPT 는 4열 x 2행 = 8개, 모바일은 2열 x 2행 = 4개,
  /* OOC/ETC 의 줄 수는 **화면 높이에 맞춰 잽니다**(fitArchiveRows).
     예전에는 데스크톱만 상수(편집 15줄 / 보기 14줄)로 박아 두었는데,
     글자 크기나 줄 여백을 조금만 건드려도 마지막 줄이 넘쳐 표에만 가로대가
     생겼습니다. 재는 쪽이면 그럴 일이 없고, 창 크기가 달라져도 알아서
     맞습니다 — 보기 모드에서 한 줄 덜 들어가는 것(아래 검색 줄이 자리를
     차지하므로)도 따로 적어 둘 필요 없이 저절로 나옵니다.
     아직 못 잰 동안에는 ARC_ROWS_FALLBACK(10줄)로 한 번 그리고, 그 그림을
     재서 곧바로 다시 그립니다.
     (PROMPT 의 숫자는 CSS .arc-nai-grid 의 열 x 행과 반드시 같아야 합니다.) */
  const cardMode = oocCardMode();
  paintOocViewToggle();
  const perPage = isGallery
    ? (isMobileWidth() ? 4 : 8)
    : cardMode ? (oocCardsPerPage || 6)
    : (arcRowsPerPage || ARC_ROWS_FALLBACK);

  /* 세부 카테고리(OOC·PROMPT·ETC) 안에서 폴더로 한 번 더 걸러 보여줍니다.
     폴더 고르기는 목록 위 탭이 아니라 상단바 드롭다운입니다. */
  const folderBarHtml = '';
  const folderDD = document.getElementById('arcFolderDD');
  if(folderDD) folderDD.style.display = '';
  const folders = arcFoldersOf(currentArchiveCategory);
  /* 고른 폴더가 없으면 맨 위 폴더를 봅니다. 여기서 그 결과를 기억해두면 안 됩니다 —
     이 화면은 데이터가 오기 전에도 한 번 그려지는데, 그때 폴더 목록은 임시로 만든
     '기본' 한 개뿐입니다. 그 id 를 기억해버리면 진짜 목록이 온 뒤에도 그 폴더가
     골라진 것으로 남아, 맨 위가 아닌 폴더가 늘 먼저 열렸습니다.
     기억은 사람이 직접 고를 때(ARC_FOLDER_DD.select)만 합니다. */
  /* '전체' 폴더에서는 폴더로 거르지 않습니다. 잠긴 비밀 폴더의 글도 목록에
     나오되 제목을 흐리고 자물쇠를 답니다(PAIR·OC 가 잠긴 카드로 보여주는 것과
     같은 뜻입니다 — 없는 척하면 '여기엔 아무것도 없다'가 새어 나갑니다). */
  const allFolder = isAllFolderId(curArcFolderId());
  const folder = allFolder ? null : (folders.find(f=>f.id===curArcFolderId()) || folders[0]);
  let catItems = state.archive.filter(x=>
    (x.category||'ooc')===currentArchiveCategory
    && (allFolder || arcFolderIdOf(x)===folder.id));

  /* 잠긴 비밀 폴더는 내용을 아예 그리지 않습니다 */
  if(folder && folderLocked(folder)){
    wrap.innerHTML = folderBarHtml
      + (isGallery ? `<div class="arc-nai-grid">${'<div class="arc-nai-slot"></div>'.repeat(perPage)}</div>` : '')
      + '<div class="gallery-locked"><div class="gl-icon">🔒</div>'
      + '<div class="gl-text">비밀 폴더입니다.</div>'
      + '<button type="button" class="btn-ghost" id="arcUnlockBtn">비밀번호 입력</button></div>'
      + '<div class="log-pagination-slot"></div>';
    renderArcFolderBar();
    const ub = document.getElementById('arcUnlockBtn');
    if(ub) ub.addEventListener('click', ()=> openFolderUnlock(folder, ()=> renderArchive()));
    return;
  }

  if(catItems.length===0){
    wrap.innerHTML = folderBarHtml + '<div class="empty-note">' + (currentArchiveCategory === 'review' ? '아직 기록이 없어요.' : '아직 백업된 항목이 없어요.') + '</div>';
    renderArcFolderBar();
    return;
  }
  const found = filterArchiveItems(catItems);
  if(found.length===0){
    wrap.innerHTML = folderBarHtml + '<div class="empty-note">검색 결과가 없어요.</div>';
    renderArcFolderBar();
    return;
  }
  /* REVIEW 는 표·격자 대신 티켓 목록입니다 */
  if(currentArchiveCategory === 'review'){ renderReviewList(wrap, found, allFolder); return; }
  const pinned = found.filter(x=>x.pinned).slice(0,3).sort((a,b)=>(a.seq||0)-(b.seq||0));
  const rest = found.filter(x=>!x.pinned).slice().sort((a,b)=>(b.seq||0)-(a.seq||0));
  const items = [...pinned, ...rest];

  /* 화면에 보이는 No 는 저장된 seq(누적 카운터)가 아니라
     카테고리 안의 등록 순서로 1부터 다시 매긴다.
     seq 를 그대로 쓰면 글을 모두 지운 뒤 새로 써도 번호가 계속 커진다.
     등록 순서를 기준으로 하므로 고정(📌)해도 번호는 바뀌지 않는다. */
  const chrono = catItems.slice().sort((a,b)=> (a.seq||0)-(b.seq||0) || (a.id||0)-(b.id||0));
  const displayNo = new Map(chrono.map((it,i)=> [it, i+1]));

  const totalPages=Math.max(1, Math.ceil(items.length/perPage));
  if(arcPage>totalPages) arcPage=totalPages;
  if(arcPage<1) arcPage=1;
  const start=(arcPage-1)*perPage;
  const pageItems=items.slice(start, start+perPage);

  let pag='';
  if(totalPages>1){
    pag = pagerHtml(totalPages, arcPage);
  }

  if(cardMode){
    renderOocCards(wrap, items, pageItems, start, displayNo, allFolder, totalPages, pag);
  }else if(isGallery){
    const folderBlur = !!(folder && folder.blur);
    let cells='';
    pageItems.forEach((item,i)=>{
      const thumb = extractFirstImage(item.content);
      /* '전체'에서 마주치는 잠긴 폴더의 글 — 흐리게 덮고 LOCKED 만 보입니다.
         흐림 해제(👁)는 달지 않습니다. 그건 '흐리게' 폴더를 잠깐 들여다보는
         장치이지 비밀 폴더를 여는 열쇠가 아닙니다. */
      const lockedF = allFolder ? arcLockedFolderOf(item) : null;
      const itemBlur = allFolder ? arcBlurFolderOf(item) : folderBlur;
      const blurred = !lockedF && itemBlur && !arcUnblurred.has(item.id);
      const checked = arcSelectedIds.has(item.id);
      /* 이미지는 안쪽 레이어에 깝니다 — 흐림 효과가 제목/버튼까지 번지지 않게 */
      cells += `<div class="arc-nai-thumb${blurred?' blurred':''}${lockedF?' blurred arc-nai-locked':''}" data-abs="${start+i}">
        <div class="an-img"${thumb?` style="background-image:url('${imgUrl(thumb)}')"`:''}></div>
        ${(item.pinned && !arcSelectMode && !lockedF)?'<span class="arc-nai-pin">📌︎</span>':''}
        ${(itemBlur && !lockedF)?'<button type="button" class="an-eye" title="흐림 해제">👁︎</button>':''}
        ${(arcSelectMode && !lockedF)?`<div class="gallery-check${checked?' checked':''}">${checked?'✓':''}</div>`:''}
        ${lockedF?'<span class="oc-lock-mark">LOCKED</span>':''}
        <div class="arc-nai-overlay ${thumb?'':'arc-nai-overlay-static'}"><div class="arc-nai-cap">
          ${lockedF?'' :`<div class="arc-nai-no">${displayNo.get(item)||''}</div>
          <div class="arc-nai-title">${escapeHtml(item.title)}</div>
          ${(item.subtitle||'').trim()?`<div class="arc-nai-sub">${escapeHtml(item.subtitle)}</div>`:''}
          ${normTags(item.tags).length?`<div class="arc-nai-tags">${tagLinksHtml(item.tags)}</div>`:''}
          ${item.date?`<div class="arc-nai-date">${escapeHtml(item.date)}</div>`:''}`}
        </div></div>
      </div>`;
    });
    /* 페이지 버튼 자리는 항상 비워두고(하단 중앙 고정),
       다음 페이지가 있을 때만 버튼을 그린다 — 격자 높이가 흔들리지 않게 */
    wrap.innerHTML = folderBarHtml + `<div class="arc-nai-grid">${cells}</div>`
      + `<div class="log-pagination-slot">${totalPages>1?`<div class="log-pagination">${pag}</div>`:''}</div>`;
    renderArcFolderBar();
    wrap.querySelectorAll('.arc-nai-thumb[data-abs]').forEach(el=>{
      const item = items[Number(el.dataset.abs)];

      /* 사진은 나중에 옵니다. 이 격자는 문자열로 한 번에 찍어내느라 대기표를
         못 달고 있었는데, 예전에는 어차피 사이트의 사진을 전부 미리 받았기
         때문에 티가 안 났습니다. 지금은 부른 것만 받으므로 여기서 부르지
         않으면 이 칸은 영영 빈 채로 남습니다. */
      const anImg = el.querySelector('.an-img');
      const anSrc = extractFirstImage(item.content);
      if(anSrc && anImg) whenImgArrives(anSrc, anImg, ()=>{
        anImg.style.backgroundImage = `url('${imgUrl(anSrc)}')`;
      });

      /* 👁 — 이 글만 잠깐 선명하게. 페이지나 폴더를 옮기면 다시 흐려집니다. */
      const eye = el.querySelector('.an-eye');
      if(eye) eye.addEventListener('click', (e)=>{
        e.stopPropagation();
        if(arcUnblurred.has(item.id)) arcUnblurred.delete(item.id);
        else arcUnblurred.add(item.id);
        el.classList.toggle('blurred', !arcUnblurred.has(item.id));
      });

      el.addEventListener('click', ()=>{
        /* '전체'에서 마주친 잠긴 폴더의 글 — 글 대신 비밀번호 창을 엽니다
           (폴더를 직접 열 때와 같은 창이라, 여기서 풀면 그 폴더가 함께 풀립니다) */
        const lk0 = allFolder ? arcLockedFolderOf(item) : null;
        if(lk0){ openFolderUnlock(lk0, ()=> renderArchive()); return; }
        if(arcSelectMode){
          if(arcSelectedIds.has(item.id)) arcSelectedIds.delete(item.id);
          else arcSelectedIds.add(item.id);
          renderArchive();
          return;
        }
        /* 터치 기기에는 hover 가 없습니다. 사진이 있는 칸은 첫 탭에서 반투명
           레이어와 제목이 뜨고, 두 번째 탭에서 글이 열립니다 — 마우스를 올려
           제목을 확인하고 누르던 흐름과 같습니다.
           사진이 없는 칸(.arc-nai-overlay-static)은 이미 제목이 보이므로 바로 엽니다. */
        const hasImage = !el.querySelector('.arc-nai-overlay-static');
        if(hasImage && !el.classList.contains('revealed')
           && !window.matchMedia('(hover:hover)').matches){
          // 한 번에 하나만 드러나게 (마우스를 옮기는 느낌과 같게)
          wrap.querySelectorAll('.arc-nai-thumb.revealed').forEach(o=> o.classList.remove('revealed'));
          el.classList.add('revealed');
          return;
        }
        openArcView(item);
      });

      /* 선택 모드에서는 폴더 탭으로 끌어다 옮길 수 있습니다.
         순서 바꾸기는 하지 않으므로 칸끼리는 서로 받지 않습니다. */
      if(arcSelectMode && isLoggedIn){
        el.draggable = true;
        el.addEventListener('dragstart', ()=>{ draggedArcId=item.id; el.classList.add('dragging'); });
        el.addEventListener('dragend', ()=>{ el.classList.remove('dragging'); draggedArcId=null; });
      }

      // 4열 격자라 칸이 작은데 원본은 800px대다 — 표시용 축소본으로 교체
      const src = extractFirstImage(item.content);
      const imgEl = el.querySelector('.an-img');
      if(src) applyThumbBg(imgEl, src);
      applyThumbPos(imgEl, item);
      if(arcSelectMode && src){
        addThumbPanControl(el, imgEl, item, ()=> storageSet('archive', state.archive));
      }
    });
  }else{
    /* 선택 모드에서는 표 맨 앞에 체크 칸이 한 줄 더 생깁니다
       (PROMPT 썸네일 위에 뜨는 체크와 같은 모양) */
    let rows='';
    pageItems.forEach((item,i)=>{
      const checked = arcSelectedIds.has(item.id);
      rows += `<tr data-abs="${start+i}"${checked?' class="selected"':''}>`
        + (arcSelectMode?`<td class="arc-td-check"><div class="gallery-check${checked?' checked':''}">${checked?'✓':''}</div></td>`:'')
        + `<td>${displayNo.get(item)||''}</td>`
        + `<td class="log-td-title">${(allFolder && arcLockedFolderOf(item))
              ? `<span class="arc-lk-mark" title="비밀 폴더">🔒</span><span class="arc-lk-txt">${escapeHtml(item.title)}</span>`
              : `${item.pinned?'<span class="arc-pin-tag">📌</span> ':''}${escapeHtml(item.title)}`}</td>`
        + `<td>${item.date||''}</td></tr>`;
    });
    wrap.innerHTML = `<div class="archive-table-scroll"><table class="log-table"><thead><tr>${arcSelectMode?'<th class="arc-th-check"></th>':''}<th>No</th><th>Title</th><th>Date</th></tr></thead><tbody>${rows}</tbody></table></div>`
      + `<div class="log-pagination-slot">${totalPages>1?`<div class="log-pagination">${pag}</div>`:''}</div>`;
    renderArcFolderBar();
    wrap.querySelectorAll('tr[data-abs]').forEach(tr=>{
      const item = items[Number(tr.dataset.abs)];
      tr.addEventListener('click', ()=>{
        const lk0 = allFolder ? arcLockedFolderOf(item) : null;
        if(lk0){ openFolderUnlock(lk0, ()=> renderArchive()); return; }
        if(arcSelectMode){
          if(arcSelectedIds.has(item.id)) arcSelectedIds.delete(item.id);
          else arcSelectedIds.add(item.id);
          renderArchive();
          return;
        }
        openArcView(item);
      });
      /* 편집 모드에서는 줄을 끌어 폴더 단추 위로 가져가면 메뉴가 펼쳐지고,
         항목에 놓으면 그 폴더로 옮겨집니다 (PROMPT 썸네일과 같은 방식). */
      if(isLoggedIn){
        tr.setAttribute('draggable','true');
        tr.addEventListener('dragstart', (e)=>{
          draggedArcId=item.id; tr.classList.add('dragging');
          if(e.dataTransfer){ e.dataTransfer.effectAllowed='move'; e.dataTransfer.setData('text/plain', String(item.id)); }
        });
        tr.addEventListener('dragend', ()=>{ tr.classList.remove('dragging'); draggedArcId=null; });
      }
    });
  }
  wrap.querySelectorAll('.log-pg-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      if(btn.dataset.pg==='prev') arcPage=Math.max(1,arcPage-1);
      else if(btn.dataset.pg==='next') arcPage=Math.min(totalPages,arcPage+1);
      else arcPage=Number(btn.dataset.pg);
      arcUnblurred.clear();   // 페이지를 옮기면 흐림 상태로 되돌립니다
      renderArchive();
    });
  });
  /* 폰의 OOC·ETC 표만 — 다 그린 뒤에 실제 높이를 재서 줄 수를 맞춥니다.
     맨 끝에서 부르는 것이 중요합니다: 안에서 renderArchive 를 다시 부르므로
     중간에서 부르면 이 호출이 새로 그려진 화면에 단추를 한 번 더 묶습니다. */
  if(cardMode) fitOocCards();
  else if(!isGallery) fitArchiveRows();
}


/* ============================================================
   REVIEW — ARCHIVE 의 네 번째 분류. 본 공연·영화·읽은 책을 적어 둡니다.
   ------------------------------------------------------------
   글은 다른 ARCHIVE 글과 **같은 state.archive** 에 category:'review' 로 들어갑니다.
   그래야 폴더(=종류), 선택·일괄 삭제, 끌어서 폴더 옮기기, 검색, 최신글 위젯을
   새로 만들지 않고 그대로 씁니다.

   한 작품 = 글 하나. 관람일(viewDate, 'YYYY-MM-DD')과 시간(viewTime, 'HH:MM', 없어도 됨)
   만 적습니다 — 회차 목록도, 관람 횟수도 주인 결정으로 뺐습니다.
   예전 모양(views:[{date}])으로 저장된 글은 읽을 때 거기서 셉니다.
   목록 순서와 번호는 첫 관람일 기준(주인 결정): 최근에 처음 본 것이 위,
   번호는 처음 본 순서대로 1 부터. item.date 에는 첫 관람일을 'YYYY.MM.DD' 로
   적어 둡니다 — 날짜 검색(dateKeyOf)이 그 칸을 읽습니다. 별점은 0.5 단위.

   목록은 LOG 카드 모양이고, 보이는 쪽은 포스터, 카드를 누르면 **그 자리에서
   뒤집혀** 글(후기까지)이 보입니다(주인 요청 — 처음엔 카드 창이었고, 앞뒤를 한 번 바꿨다가 되돌렸습니다). 고치기만 창에서 합니다.
   ============================================================ */
function rvOldViews(item){ return Array.isArray(item && item.views) ? item.views : []; }
function rvFirstDate(item){
  if(item && item.viewDate) return item.viewDate;
  return rvOldViews(item).map(v=> v.date).filter(Boolean).sort()[0] || '';
}
/* 같은 날 본 것끼리는 시간으로 가립니다 */
function rvSortKey(item){ const d = rvFirstDate(item); return d ? d + ' ' + (item.viewTime || '') : ''; }
function rvFmtDate(d){ return d ? String(d).replace(/-/g, '.') : ''; }
/* 카드에 보이는 날짜 — '2026.11.25 WED 20:00'(주인 요청). 시간은 적었을 때만 */
const RV_WD = ['SUN','MON','TUE','WED','THU','FRI','SAT'];
function rvDateLine(item){
  const d = rvFirstDate(item);
  if(!d) return '';
  const m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const wd = m ? RV_WD[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] : '';
  return [rvFmtDate(d), wd, item.viewTime || ''].filter(Boolean).join(' ');
}
function rvToday(){
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
/* 첫 관람일이 늦은 것이 위. 날짜가 없는 것은 맨 아래 */
function rvSorted(items){
  return items.slice().sort((x, y)=>{
    const a = rvSortKey(x), b = rvSortKey(y);
    if(a !== b){ if(!a) return 1; if(!b) return -1; return a < b ? 1 : -1; }
    return (y.seq||0) - (x.seq||0);
  });
}
/* 번호는 REVIEW 전체에서 처음 본 순서 — 폴더(종류)를 바꿔 봐도 같은 번호입니다 */
function rvNoMap(){
  const all = state.archive.filter(x=> x.category === 'review');
  all.sort((x, y)=>{
    const a = rvSortKey(x) || '9999', b = rvSortKey(y) || '9999';
    return a < b ? -1 : a > b ? 1 : (x.seq||0) - (y.seq||0);
  });
  return new Map(all.map((it, i)=> [it.id, i + 1]));
}
function rvKindName(item){
  const f = arcFoldersOf('review').find(x=> x.id === arcFolderIdOf(item));
  return f ? f.name : '';
}

/* 별 — 서체 기호(★)는 Pretendard 에 없어 기기마다 모양이 달라지므로 직접 그립니다.
   빈 별 줄 위에 같은 줄을 한 번 더 얹고, 위쪽만 점수만큼 잘라 보입니다.
   별 다섯 개가 빈틈없이 16 씩 붙어 있어서 4.5 → 90% 가 정확히 다섯째 별의 반입니다. */
const RV_STAR = 'M8 1.4 9.85 5.6l4.55.42-3.45 3.02 1.03 4.46L8 11.15 4.02 13.5l1.03-4.46L1.6 6.02l4.55-.42z';
function rvStarRow(){
  let s = '';
  for(let i = 0; i < 5; i++) s += '<path transform="translate(' + (i*16) + ' 0)" d="' + RV_STAR + '"/>';
  return '<svg viewBox="0 0 80 16" aria-hidden="true">' + s + '</svg>';
}
function rvStarsHtml(r){
  const v = Math.max(0, Math.min(5, Number(r) || 0));
  return '<span class="rv-stars" title="' + v + ' / 5"><span class="rv-st-bg">' + rvStarRow()
    + '</span><span class="rv-st-fg" style="width:' + (v / 5 * 100) + '%">' + rvStarRow() + '</span></span>';
}

/* ---- 목록 ----
   LOG 의 카드 목록과 **같은 장치**로 그립니다. 마크업이 .log-list > .log-cards-scroll
   > .log-cards > .log-card 그대로라 layoutLogCards 가 가장 낮은 칸에 하나씩 얹어
   쌓아 줍니다. 한 페이지 12장, PC 3열 / 폰 2열(data-cols). 4열도 해 봤다가 되돌렸습니다.

   카드 하나에 앞면·뒷면 두 장이 겹쳐 있습니다. 앞면은 흐름 안에 있어 카드 높이를
   정하고, 뒷면은 그 위에 absolute 로 겹친 채 Y 축으로 180° 돌아가 있습니다.
   뒤집은 카드는 rvFlipped 에 기억해서 다시 그려도(저장·페이지 이동) 뒤집힌 채
   남습니다. 페이지를 새로 열면 다 앞면입니다. */
const REVIEW_PER_PAGE = 12;
const rvFlipped = new Set();
function renderReviewList(wrap, found, allFolder){
  const items = rvSorted(found);
  const no = rvNoMap();
  const per = REVIEW_PER_PAGE;
  const total = Math.max(1, Math.ceil(items.length / per));
  if(arcPage > total) arcPage = total;
  if(arcPage < 1) arcPage = 1;
  const start = (arcPage - 1) * per;
  const page = items.slice(start, start + per);
  let cards = '';
  page.forEach((it, i)=>{
    const lk = allFolder ? arcLockedFolderOf(it) : null;
    const checked = arcSelectedIds.has(it.id);
    const flipped = !lk && !arcSelectMode && rvFlipped.has(it.id);
    const title = (it.title || '').trim();
    const titleHtml = lk
      ? '<span class="arc-lk-mark" title="비밀 폴더">🔒</span><span class="arc-lk-txt">' + escapeHtml(title || '제목 없음') + '</span>'
      : (title ? escapeHtml(title) : '<span class="rv-untitled">제목 없음</span>');
    /* 번호는 카드 오른쪽 위 구석(주인 요청), 종류는 왼쪽 위 */
    const head = '<span class="rv-lc-no">' + String(no.get(it.id) || '').padStart(2, '0') + '</span>'
      + '<div class="lc-no"><span class="rv-lc-kind">' + escapeHtml(rvKindName(it)) + '</span></div>'
      + '<h4 class="lc-title">' + titleHtml + '</h4>'
      + '<div class="rv-lc-date">' + escapeHtml(rvDateLine(it)) + '</div>'
      + '<div class="rv-lc-rate">' + rvStarsHtml(it.rating) + '</div>';
    cards += '<article class="log-card rv-card-item' + (checked ? ' selected' : '') + (flipped ? ' flipped rv-flat' : '') + (lk ? ' locked' : '') + '" data-abs="' + (start + i) + '">'
      + ((arcSelectMode && !lk) ? '<div class="gallery-check lc-check' + (checked ? ' checked' : '') + '">' + (checked ? '✓' : '') + '</div>' : '')
      /* 두 면을 한 겹(.rv-flip)에 담아 그 겹을 통째로 돌립니다 — 면을 하나씩 따로
         돌리면 가운데쯤에서 카드가 사라졌다 나타나는 것처럼 보였습니다(주인 지적). */
      + '<div class="rv-flip">'
      /* 앞면이 글(종류·제목·날짜·별점·후기), 뒷면이 포스터 한 장입니다(주인 결정 —
         포스터를 앞에 두니 카드가 너무 길었습니다). **카드 크기는 포스터가 정합니다** —
         뒷면 포스터가 흐름 안에 있고 앞면 글이 그 위에 같은 크기로 겹칩니다(주인 요청).
         포스터가 없으면 2:3 빈 칸이 그 노릇을 합니다. */
      + '<div class="rv-face rv-front">' + head
      + (lk ? '' : '<div class="rv-rule"></div><div class="rv-body profile-view-text"></div>'
      +   '<div class="lc-foot rv-edit-foot"><button type="button" class="rv-back-edit">수정</button></div>')
      + '</div>'
      + (lk ? '' : '<div class="rv-face rv-back rv-back-poster' + (it.poster ? '' : ' empty') + '">'
      +   (it.poster ? '<img alt="" />' : '<span class="rv-back-title">' + escapeHtml(title || '제목 없음') + '</span>') + '</div>')
      + '</div></article>';
  });
  wrap.innerHTML = '<div class="log-list rv-cards" data-order="row" data-cols="' + (isMobileWidth() ? 2 : 3) + '">'
    + '<div class="log-cards-scroll"><div class="log-cards">' + cards + '</div></div></div>'
    + '<div class="log-pagination-slot">' + (total > 1 ? '<div class="log-pagination">' + pagerHtml(total, arcPage) + '</div>' : '') + '</div>';
  renderArcFolderBar();
  const list = wrap.querySelector('.rv-cards');
  wrap.querySelectorAll('.log-card[data-abs]').forEach(el=>{
    const it = items[Number(el.dataset.abs)];
    const lk = allFolder ? arcLockedFolderOf(it) : null;
    el.dataset.rvid = it.id;
    const im = el.querySelector('.rv-back-poster img');
    if(im){
      /* 빈 주소를 넣으면 곧바로 error 가 나므로 받은 뒤에만 넣습니다(LOG 와 같은 규칙).
         사진이 들어오면 카드 높이가 바뀌므로 배치를 다시 잽니다. */
      const draw = ()=>{ const u = imgUrl(it.poster); if(u) im.src = u; };
      draw();
      whenImgArrives(it.poster, im, draw);
      im.addEventListener('load', ()=> layoutLogCards(list));
      im.addEventListener('error', ()=>{ const b = im.closest('.rv-back-poster'); if(b) b.classList.add('empty'); im.remove(); layoutLogCards(list); });
    }
    const back = el.querySelector('.rv-body');
    if(back){
      if(htmlToPlainText(it.content || '').trim()) back.innerHTML = it.content;
      else back.innerHTML = '<span class="rv-untitled">아직 후기가 없어요.</span>';
    }
    const ed = el.querySelector('.rv-back-edit');
    if(ed) ed.addEventListener('click', (e)=>{ e.stopPropagation(); openReviewCard(it); });
    el.addEventListener('click', (e)=>{
      if(lk){ openFolderUnlock(lk, ()=> renderArchive()); return; }
      if(arcSelectMode){
        if(arcSelectedIds.has(it.id)) arcSelectedIds.delete(it.id);
        else arcSelectedIds.add(it.id);
        renderArchive();
        return;
      }
      /* 뒷면 후기를 드래그해 고르는 중이면 뒤집지 않습니다 */
      const sel = window.getSelection && window.getSelection();
      if(sel && !sel.isCollapsed && back && back.contains(sel.anchorNode)) return;
      if(e.target.closest('a')) return;
      rvFlip(el, !el.classList.contains('flipped'));
      if(el.classList.contains('flipped')) rvFlipped.add(it.id); else rvFlipped.delete(it.id);
    });
    /* 편집 모드에서는 끌어서 폴더(종류) 단추에 놓으면 그 종류로 옮겨집니다 */
    if(isLoggedIn && !lk){
      el.setAttribute('draggable', 'true');
      el.addEventListener('dragstart', ()=>{ draggedArcId = it.id; el.classList.add('dragging'); });
      el.addEventListener('dragend', ()=>{ el.classList.remove('dragging'); draggedArcId = null; });
    }
  });
  layoutLogCards(list);
  wrap.querySelectorAll('.log-pg-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      if(btn.dataset.pg === 'prev') arcPage = Math.max(1, arcPage - 1);
      else if(btn.dataset.pg === 'next') arcPage = Math.min(total, arcPage + 1);
      else arcPage = Number(btn.dataset.pg);
      rvFlipped.clear();
      renderArchive();
    });
  });
}
/* 뒤집기. 다 돌고 나면 3D 를 걷어 평평한 글 면만 남깁니다(.rv-flat) — 3D 로 돌아간
   상자 안의 스크롤은 폰(특히 iOS)에서 손가락을 받지 못해 후기가 내려가지 않았습니다
   (주인 지적). 되돌릴 때는 전환을 잠깐 끄고 3D 를 되살린 뒤에 돌립니다. */
const RV_FLIP_MS = 600;       // .rv-flip 의 transition(.6s)과 같아야 합니다
function rvFlip(el, on){
  clearTimeout(el._rvFlat);
  if(on){
    el.classList.add('flipped');
    /* 평평하게 만들 때도 전환을 꺼야 합니다 — .rv-flip 의 transform 이 180° → none 으로
       바뀌는 것이 그대로 애니메이션돼서, 후기 면으로 뒤집을 때만 한 바퀴 더 돌았습니다
       (주인 지적: '두 번 뒤집힌다'). */
    el._rvFlat = setTimeout(()=>{
      if(!el.classList.contains('flipped')) return;
      el.classList.add('rv-noanim');
      el.classList.add('rv-flat');
      void el.offsetWidth;
      el.classList.remove('rv-noanim');
    }, RV_FLIP_MS);
    return;
  }
  if(el.classList.contains('rv-flat')){
    el.classList.add('rv-noanim');
    el.classList.remove('rv-flat');
    void el.offsetWidth;
    el.classList.remove('rv-noanim');
    void el.offsetWidth;
  }
  el.classList.remove('flipped');
}
/* 밖(최신글 위젯·#arc= 주소)에서 REVIEW 글을 열면 — REVIEW 목록으로 가서 그 글이
   있는 페이지를 펴고 카드를 뒤집어 둡니다. 비밀 폴더면 목록만 엽니다. */
function rvShowItem(item){
  openArchiveCategory('review');
  const cur = curArcFolderId('review');
  if(!isAllFolderId(cur) && arcFolderIdOf(item) !== cur){ setCurArcFolderId(ALL_FOLDER_ID, 'review'); }
  arcSearchTerm = ''; arcSearchDate = '';
  const inp = document.getElementById('arcSearchInput'); if(inp) inp.value = '';
  const allF = isAllFolderId(curArcFolderId('review'));
  const pool = state.archive.filter(x=> x.category === 'review' && (allF || arcFolderIdOf(x) === arcFolderIdOf(item)));
  const idx = rvSorted(pool).indexOf(item);
  arcPage = idx < 0 ? 1 : Math.floor(idx / REVIEW_PER_PAGE) + 1;
  if(!arcLockedFolderOf(item)) rvFlipped.add(item.id);
  renderArchive();
  const el = document.querySelector('#archiveBody .log-card[data-rvid="' + item.id + '"]');
  if(el) setTimeout(()=> el.scrollIntoView({ block:'nearest' }), 60);
}

/* ---- 고치기 창 ----
   목록이 읽기를 맡으므로 이 창은 쓰고 고치는 데만 씁니다. rvDraft 라는 사본만
   만지고 저장을 눌러야 글에 옮겨 적습니다 — 취소하면 아무것도 남지 않습니다.
   저장 안 한 채로 닫으려 하면 한 번 묻습니다. */
let rvItem = null;       // 고치는 글 (새 글이면 null)
let rvDraft = null;
let rvBase = '';

function rvOverlay(){ return document.getElementById('modalReview'); }
function rvCardEl(){ return document.getElementById('rvCard'); }
function rvDirty(){ return !!rvDraft && JSON.stringify(rvDraft) !== rvBase; }

function openReviewCard(item){
  if(!isLoggedIn) return;
  const ov = rvOverlay();
  if(!ov) return;
  rvItem = item || null;
  let src = item;
  if(!item){
    const cur = curArcFolderId('review');
    const folders = arcFoldersOf('review');
    const fid = (!isAllFolderId(cur) && folders.some(f=> f.id === cur)) ? cur : (folders[0] ? folders[0].id : '');
    src = { title:'', poster:'', rating:0, folderId:fid, content:'', viewDate:rvToday(), viewTime:'' };
  }
  rvDraft = {
    title: src.title || '', poster: src.poster || '', rating: Number(src.rating) || 0,
    folderId: src.id ? arcFolderIdOf(src) : (src.folderId || ''), content: src.content || '',
    viewDate: rvFirstDate(src), viewTime: src.viewTime || ''
  };
  rvBase = JSON.stringify(rvDraft);
  rvCardEl().classList.toggle('rv-new', !item);
  rvPaintPoster(rvDraft.poster);
  const sel = document.getElementById('rvKindSel');
  sel.innerHTML = arcFoldersOf('review').map(f=>
    '<option value="' + escapeHtml(f.id) + '">' + escapeHtml(f.name) + (f.secret ? ' 🔒' : '') + '</option>').join('');
  sel.value = rvDraft.folderId;
  bindPickDD(sel);
  syncPickDDs();
  document.getElementById('rvNo').innerText = item ? ('No.' + (rvNoMap().get(item.id) || '')) : 'NEW';
  document.getElementById('rvTitleIn').value = rvDraft.title;
  document.getElementById('rvDateIn').value = rvDraft.viewDate;
  document.getElementById('rvTimeIn').value = rvDraft.viewTime;
  rvPaintStarsEdit();
  document.getElementById('rvBody').innerHTML = rvDraft.content;
  ov.classList.add('open');
  ov.querySelector('.modal').scrollTop = 0;
}
function closeReviewCardNow(){
  const ov = rvOverlay();
  if(ov) ov.classList.remove('open');
  rvDraft = null; rvItem = null;
}
async function requestCloseReview(){
  if(rvDirty() && !(await siteConfirm('저장하지 않은 내용이 있어요. 그래도 닫을까요?', '닫기'))) return;
  closeReviewCardNow();
}
function rvPaintPoster(src){
  const p = document.getElementById('rvPoster');
  p.style.backgroundImage = '';
  p.classList.toggle('empty', !src);
  if(src) applyThumbBg(p, src);
}
function rvPaintStarsEdit(preview){
  const v = preview != null ? preview : rvDraft.rating;
  document.getElementById('rvStars').innerHTML = rvStarsHtml(v)
    + '<span class="rv-score">' + v.toFixed(1) + '</span>';
}
/* 별을 누른 자리 → 0.5 단위 점수. 반 개보다 왼쪽을 누르면 0.5 */
function rvRatingAt(e){
  const st = document.querySelector('#rvStars .rv-stars');
  if(!st) return null;
  const r = st.getBoundingClientRect();
  if(e.clientX < r.left - 4 || e.clientX > r.right + 4) return null;
  const x = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  return Math.max(0.5, Math.ceil(x * 10) / 2);
}
async function rvSave(){
  const d = rvDraft;
  d.title = document.getElementById('rvTitleIn').value.trim();
  d.content = document.getElementById('rvBody').innerHTML;
  if(!htmlToPlainText(d.content).trim()) d.content = '';
  if(!d.title){ alert('제목을 적어주세요.'); return; }
  const fields = { title:d.title, poster:d.poster, rating:d.rating, folderId:d.folderId,
                   content:d.content, viewDate:d.viewDate || '', viewTime:d.viewTime || '',
                   date: rvFmtDate(d.viewDate || '') };
  let item = rvItem;
  if(item){
    Object.assign(item, fields);
    delete item.views;            // 예전 회차 목록 — 첫 관람일로 옮겨 적었습니다
    delete item.count;            // 관람 횟수 — 주인 결정으로 뺐습니다
  }else{
    state.archiveSeqCounter = (state.archiveSeqCounter||0) + 1;
    item = Object.assign({ id:Date.now(), seq:state.archiveSeqCounter, category:'review',
                           subtitle:'', files:[], pinned:false }, fields);
    state.archive.push(item);
    await storageSet('archiveSeqCounter', state.archiveSeqCounter);
  }
  await storageSet('archive', state.archive);
  closeReviewCardNow();
  if(currentArchiveCategory === 'review') renderArchive();
}
async function rvDelete(){
  if(!rvItem) return;
  if(!await siteConfirm('이 기록을 삭제할까요? 되돌릴 수 없습니다.')) return;
  const id = rvItem.id;
  state.archive = state.archive.filter(x=> x.id !== id);
  rvFlipped.delete(id);
  await storageSet('archive', state.archive);
  closeReviewCardNow();
  if(currentArchiveCategory === 'review') renderArchive();
}
(function initReviewCard(){
  const ov = rvOverlay();
  if(!ov) return;
  /* 바깥을 누르면 닫습니다 — 고치던 중이면 먼저 묻습니다. 모든 창에 걸린
     '바깥 누르면 닫기'보다 먼저 받아서 그쪽은 막습니다. */
  ov.addEventListener('click', (e)=>{
    if(e.target !== ov) return;
    e.stopImmediatePropagation();
    requestCloseReview();
  }, true);
  document.getElementById('rvClose').addEventListener('click', requestCloseReview);
  document.addEventListener('keydown', (e)=>{
    if(e.key !== 'Escape' || !ov.classList.contains('open')) return;
    if(document.querySelector('#modalConfirm.open')) return;
    if(document.querySelector('.pick-dd.open')) return;
    e.preventDefault();
    requestCloseReview();
  });
  document.getElementById('rvSaveBtn').addEventListener('click', rvSave);
  document.getElementById('rvCancelBtn')?.addEventListener('click', requestCloseReview);
  document.getElementById('rvDeleteBtn').addEventListener('click', rvDelete);
  document.getElementById('rvPoster').addEventListener('click', async ()=>{
    if(!rvDraft) return;
    const url = await pickImageFile();
    if(!url || !rvDraft) return;
    rvDraft.poster = url;
    rvPaintPoster(url);
  });
  document.getElementById('rvKindSel').addEventListener('change', (e)=>{ if(rvDraft) rvDraft.folderId = e.target.value; });
  document.getElementById('rvTitleIn').addEventListener('input', (e)=>{ if(rvDraft) rvDraft.title = e.target.value; });
  document.getElementById('rvTitleIn').addEventListener('keydown', (e)=>{ if(e.key === 'Enter'){ e.preventDefault(); document.getElementById('rvBody').focus(); } });
  document.getElementById('rvDateIn').addEventListener('input', (e)=>{ if(rvDraft) rvDraft.viewDate = e.target.value; });
  document.getElementById('rvTimeIn').addEventListener('input', (e)=>{ if(rvDraft) rvDraft.viewTime = e.target.value; });
  document.getElementById('rvBody').addEventListener('input', (e)=>{ if(rvDraft) rvDraft.content = e.currentTarget.innerHTML; });
  const stars = document.getElementById('rvStars');
  stars.addEventListener('pointermove', (e)=>{ if(!rvDraft) return; const v = rvRatingAt(e); if(v != null) rvPaintStarsEdit(v); });
  stars.addEventListener('pointerleave', ()=>{ if(rvDraft) rvPaintStarsEdit(); });
  stars.addEventListener('click', (e)=>{
    if(!rvDraft) return;
    const v = rvRatingAt(e);
    if(v == null) return;
    rvDraft.rating = (v === rvDraft.rating) ? 0 : v;   // 같은 자리를 또 누르면 0
    rvPaintStarsEdit();
  });
})();

/* ---- 선택 모드 (세 카테고리 공용) ---- */
const arcSelectBtnEl = document.getElementById('arcSelectBtn');
if(arcSelectBtnEl) arcSelectBtnEl.addEventListener('click', ()=>{
  arcSelectMode = !arcSelectMode;
  arcSelectedIds.clear();
  renderArchive();
});
const arcSelectDeleteBtnEl = document.getElementById('arcSelectDeleteBtn');
if(arcSelectDeleteBtnEl) arcSelectDeleteBtnEl.addEventListener('click', async ()=>{
  if(!isLoggedIn) return;
  if(arcSelectedIds.size===0){ alert('삭제할 글을 먼저 선택해주세요.'); return; }
  if(!await siteConfirm(`선택한 ${arcSelectedIds.size}개 글을 삭제할까요? 되돌릴 수 없습니다.`)) return;
  state.archive = state.archive.filter(x=> !arcSelectedIds.has(x.id));
  arcSelectedIds.clear();
  await storageSet('archive', state.archive);
  renderArchive();
});

/* ============================================================
   위젯
   ------------------------------------------------------------
   스티커 서랍과 뮤직 플레이어는 '붙박이 위젯 두 칸' 입니다. 켜고 끄고, 순서를
   바꾸고, 사이드바에 둘지 화면에 띄울지 고를 수 있습니다. 직접 만든 위젯
   (HTML·CSS)도 같은 목록에 들어갑니다.

   **위젯 하나에 요소 하나.** 사이드바용과 팝업용을 따로 만들지 않습니다 —
   두 벌이면 한쪽만 고치다 어긋납니다. 자리를 바꾸면 **그 요소를 옮기고**
   data-place 를 고쳐 다는 것이 전부이고, 생김새 차이는 CSS 가 가릅니다
   (사이드바: 접힌 게 기본·테두리 없음 / 팝업: 펼쳐진 게 기본·제목줄 있음).
   요소를 옮겨도 붙여둔 처리기는 따라갑니다.
   ============================================================ */

/* 아이콘은 전부 **직접 그립니다**(16 격자). ♪·≡·✕ 같은 기호는 Pretendard 에
   없어서 기기마다 다른 서체로 넘어가고, 넘어간 서체의 글자 높이를 크롬이 정수
   픽셀로 반올림해 배율에 따라 위아래로 흔들립니다(✦ 에서 겪은 그대로입니다). */
const WG_ICONS = {
  /* 음표 — 채워 그립니다 */
  note:   '<path d="M6 11.3V3.4l6-1.3v7.4" fill="none"/><circle cx="4.4" cy="11.9" r="1.9"/><circle cx="10.4" cy="10.4" r="1.9"/>',
  /* 모서리 말린 동그라미 — 스티커 */
  peel:   '<path d="M14 8a6 6 0 1 0-4.1 5.7" fill="none"/><path d="M14 8c0 1.9-2 2.3-3 3.1-.9.7-1.1 1.9-1.1 2.6" fill="none"/>',
  star:   '<path d="M8 2.2 9.7 6l4.1.4-3.1 2.7.9 4-3.6-2.1-3.6 2.1.9-4L2.2 6.4 6.3 6z" fill="none"/>',
  heart:  '<path d="M8 13.3S2.6 10 2.6 6.3A2.9 2.9 0 0 1 8 4.8a2.9 2.9 0 0 1 5.4 1.5c0 3.7-5.4 7-5.4 7z" fill="none"/>',
  box:    '<rect x="2.6" y="2.6" width="10.8" height="10.8" rx="1.4" fill="none"/>',
  dot:    '<circle cx="8" cy="8" r="4.6" fill="none"/>',
  moon:   '<path d="M12.6 9.8A5.4 5.4 0 0 1 6.2 3.4a5.4 5.4 0 1 0 6.4 6.4z" fill="none"/>',
  cloud:  '<path d="M4.6 12a2.8 2.8 0 0 1 .3-5.6 3.6 3.6 0 0 1 6.9.6 2.5 2.5 0 0 1-.3 5z" fill="none"/>',
  /* 비스듬한 연필 — 길게 누운 몸과 촉 줄 하나. 촉 줄이 없으면 그냥 막대로 보입니다. */
  pen:    '<path d="M3.2 12.8h2.3l7.2-7.2a1.63 1.63 0 0 0-2.3-2.3L3.2 10.5z" fill="none"/>'
        + '<path d="M9.6 4.5l1.9 1.9" fill="none"/>',
  /* 마름모 */
  gem:    '<path d="M8 2.3 13.7 8 8 13.7 2.3 8z" fill="none"/>',
  /* 체크 */
  check:  '<path d="M3.1 8.5 6.3 11.7 12.9 4.7" fill="none"/>'
};
const WG_ICON_ORDER = ['note','peel','star','heart','box','dot','moon','cloud','pen','gem','check'];
function wgIconSvg(name, cls){
  const body = WG_ICONS[name] || WG_ICONS.box;
  return '<svg class="' + (cls || 'wg-ico') + '" viewBox="0 0 16 16" aria-hidden="true">' + body + '</svg>';
}
/* 제목줄의 세 표식도 같은 격자로 */
const WG_MARK_GRIP  = '<svg class="wg-mk" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5h10M3 8h10M3 11h10"/></svg>';
const WG_MARK_MIN   = '<svg class="wg-mk" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 8h8"/></svg>';
const WG_MARK_CLOSE = '<svg class="wg-mk" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.4 4.4l7.2 7.2M11.6 4.4l-7.2 7.2"/></svg>';

/* 붙박이 두 칸. id 는 저장된 값과 짝이므로 **바꾸면 안 됩니다**. */
/* noPhone: 폰에서는 아예 둘 수 없는 위젯. 스티커 서랍이 그렇습니다 — 폰에서
   스티커를 쓰지 않기로 한 것은 위젯보다 앞선 결정이고, CSS 도 .sticker-drawer 와
   .sticker-layer 를 통째로 숨깁니다. 그 결정을 위젯 쪽에서도 그대로 따라야
   '폰 보임' 을 켜 두었는데 안 보이는' 거짓말이 생기지 않습니다. */
const WG_GEAR_SVG = '<svg class="wg-gear" viewBox="0 0 24 24" aria-hidden="true"><mask id="wgGearHole"><rect width="24" height="24" fill="#fff"/><circle cx="12" cy="12" r="3" fill="none" stroke="#000" stroke-width="1.5"/></mask><path mask="url(#wgGearHole)" d="M10.19 5.24L10.55 2.86L13.45 2.86L13.81 5.24L16.95 7.05L19.19 6.18L20.64 8.69L18.76 10.19L18.76 13.81L20.64 15.31L19.19 17.82L16.95 16.95L13.81 18.76L13.45 21.14L10.55 21.14L10.19 18.76L7.05 16.95L4.81 17.82L3.36 15.31L5.24 13.81L5.24 10.19L3.36 8.69L4.81 6.18L7.05 7.05L10.19 5.24Z"/></svg>';
/* opt: 줄 오른쪽 ⚙ 를 누르면 열리는 설정 창. **예전에는 위젯 안에 들어 있었습니다**
   (배너 위의 ✎, LATEST 옆의 ✎). 그러면 글을 읽는 동안에도 고칠 수 있는 표시가
   사이드바에 떠 있게 되어, 위젯을 손보는 자리로 모았습니다(주인 판단).
   단어사전처럼 **내용**을 적는 위젯은 여기에 넣지 않습니다 — 그건 설정이 아니라 글이고,
   창 안에 칸을 늘어놓으면 된 모양을 보면서 고칠 수 없게 됩니다. */
const WG_BUILTIN = [
  { id:'sticker', name:'스티커', icon:'peel', noPhone:true,
    el:()=> document.getElementById('stickerDrawer') },
  { id:'music',   name:'뮤직',   icon:'note',
    el:()=> document.querySelector('.music-block'),
    opt:()=> openMusicOpt() },
  { id:'dday',    name:'디데이', icon:'heart',
    el:()=> document.getElementById('ddayWidget'),
    opt:()=> openDdayManage() },
  { id:'recent',  name:'최신글', icon:'box',
    el:()=> document.getElementById('recentWidget'),
    opt:()=> openRecentOpt() },
  { id:'changelog', name:'변경 기록', icon:'pen',
    el:()=> document.getElementById('changelogWidget'),
    opt:()=> openChangelogOpt() },
  { id:'dict',    name:'단어사전', icon:'star',
    el:()=> document.getElementById('dictWidget'),
    /* 설정은 '장마다 사진 보이기' 하나뿐입니다. 단어·뜻은 내용이라 계속 위젯
       안에서 그 자리에 적습니다(위 설명) — 사진을 보일지는 모양이라 여기 둡니다. */
    opt:()=> openDictOpt() }
];
function wgOptOf(id){ const b = wgBuiltin(id); return (b && b.opt) || null; }
function wgNoPhone(id){ const b = wgBuiltin(id); return !!(b && b.noPhone); }
const WG_BUILTIN_IDS = WG_BUILTIN.map(w=> w.id);
function wgBuiltin(id){ return WG_BUILTIN.find(w=> w.id === id) || null; }
function wgIsBuiltin(id){ return WG_BUILTIN_IDS.includes(id); }

const WG_POP_W = 236;      // 팝업 기본 폭 — 사이드바 안쪽 폭(256)보다 조금 좁게
const WG_MINI_PX = 38;     // 최소화했을 때 아이콘 크기
const WG_EDGE = 6;         // 화면 가장자리에서 이만큼은 남깁니다

/* **저장된 값을 다시 짓습니다.** 여기 적지 않은 항목은 다음에 불러올 때 사라지고
   그 사라짐이 저장됩니다 — normalizeStickers·normalizeGalleryEntries 와 같은
   지뢰입니다. 새 항목을 더하면 반드시 여기에도 더하세요. */
function normalizeWidgets(list){
  const out = [];
  const seen = new Set();
  (Array.isArray(list) ? list : []).forEach(x=>{
    if(!x || !x.id) return;
    const id = String(x.id);
    if(seen.has(id)) return;
    seen.add(id);
    const builtin = wgBuiltin(id);
    /* 붙박이가 아니면서 그릴 것도 없는 줄은 버립니다 */
    if(!builtin && !x.html && !x.css) return;
    out.push({
      id,
      name: String(x.name || (builtin ? builtin.name : '위젯')).slice(0, 24),
      on: x.on !== false,
      /* **직접 만든 위젯은 늘 'page'** — 티스토리 위젯 같은 남의 코드는 스크립트를
         걷어내는 사이드바에서도, 격리된 팝업 칸에서도 제대로 돌지 않아서 두 자리를
         없앴습니다(주인 결정). 사이드바·팝업은 붙박이만 씁니다. */
      where: builtin ? (x.where === 'popup' ? 'popup' : 'sidebar') : 'page',
      mobile: x.mobile !== false,
      icon: WG_ICONS[x.icon] ? x.icon : (builtin ? builtin.icon : 'box'),
      x: Number.isFinite(+x.x) ? +x.x : null,
      y: Number.isFinite(+x.y) ? +x.y : null,
      min: !!x.min,
      /* 뮤직의 보통/미니. **여기서 옮겨 주지 않으면 불러올 때마다 지워집니다**
         — 이 파일의 normalize* 들이 모두 빠뜨리는 지뢰입니다. */
      layout: mbLayoutKey(x),
      html: builtin ? '' : String(x.html || ''),
      css:  builtin ? '' : String(x.css  || '')
    });
  });
  /* 붙박이는 저장된 적이 없어도 늘 있습니다 (처음 여는 사람 포함) */
  WG_BUILTIN.forEach(b=>{
    if(seen.has(b.id)) return;
    out.push({ id:b.id, name:b.name, on:true, where:'sidebar', mobile:true,
               icon:b.icon, x:null, y:null, min:false, layout:'normal', html:'', css:'' });
  });
  /* 순서는 배열 차례로 둡니다 — order 를 따로 저장하면 둘이 어긋납니다 */
  return out;
}
function saveWidgets(){ return storageSet('widgets', state.widgets); }
function wgFind(id){ return (state.widgets || []).find(w=> w.id === id) || null; }

/* 위젯의 알맹이 요소. 붙박이는 이미 문서에 있고, 직접 만든 것은 없으면 짓습니다.
   **한 번 지은 요소는 다시 짓지 않습니다** — 다시 지으면 사이드바↔팝업을 오갈
   때마다 안의 상태(스크롤 위치, 입력 중인 글)가 날아갑니다. */
const wgCustomEls = new Map();
function wgElement(w){
  /* **찾은 요소는 반드시 쥐고 있습니다.** 붙박이는 처음엔 문서 안에 있지만, 끄면
     문서에서 떼어 둡니다(숨기는 것이 아니라 — 꺼둔 뮤직 위젯이 안 보이는 채로
     소리를 내면 안 되니까요). 그러면 getElementById 는 **null** 을 돌려주고,
     다시 켤 방법이 영영 없어집니다. 실제로 그렇게 한 번 만들었다가 '껐다 켜면
     돌아오지 않는다' 로 잡혔습니다. */
  let el = wgCustomEls.get(w.id);
  if(el) return el;
  const builtin = wgBuiltin(w.id);
  if(builtin){
    el = builtin.el();
    if(el) wgCustomEls.set(w.id, el);
    return el;
  }
  el = document.createElement('div');
  el.className = 'wg-custom';
  el.id = 'wg-' + w.id;
  el.dataset.widget = w.id;
  wgCustomEls.set(w.id, el);
  return el;
}
/* 직접 만든 위젯의 알맹이를 채웁니다.
   **사이드바에 놓을 때는 격리 칸을 쓸 수 없습니다**(iframe 은 제 높이를 모르고,
   사이드바는 내용만큼 늘어나야 합니다). 대신 CSS 선택자 앞에 #wg-<id> 를 붙여
   그 위젯 안쪽만 칠하게 가둡니다. 팝업은 상자 크기가 정해져 있으므로 격리 칸을
   써서 바깥 쪽에 아무 영향도 못 주게 합니다. */
/* 붙박이가 가진 제 모양. 지금은 뮤직 하나뿐입니다 — 보통/미니.
   레코드의 viewBox 는 CSS 로 못 바꿉니다. 미니에서는 판만 남기고 톤암을 접어야
   하는데, 톤암은 그림판 오른쪽 끝에 그려져 있어 감추기만 하면 빈 자리가 남습니다.
   그래서 판이 들어안 네모만큼으로 viewBox 를 줄입니다(판은 29,32 중심 반지름 28). */
function wgPaintBuiltin(w, el){
  if(w.id !== 'music') return;
  const mini = w.layout === 'mini';
  el.classList.toggle('mb-mini', mini);
  el.classList.toggle('mb-simple', w.layout === 'simple');
  const svg = el.querySelector('.mb-lp svg');
  if(svg) svg.setAttribute('viewBox', mini ? '1 4 56 56' : '0 0 72 64');
  /* 모양이 바뀜면 제목 칸 폭이 달라져 흐르는 글자를 다시 재야 합니다 */
  setTimeout(()=>{ mbFitMini(el); applyMarquee(document.getElementById('mbTitle')); }, 40);
}
/* 한 줄에 다섯이 다 들어가는지는 **재 봐야 압니다** — 같은 위젯이 사이드바에도
   팝업에도 놀 수 있고, 팝업은 끌어 키울 수도 있어 폭이 한 가지가 아닙니다.
   좁으면 NOW PLAYING 을 접습니다 — 제목이 먼저입니다.
   **재기 전에 반드시 접었던 것을 펴니다.** 그러지 않으면 접은 덕에 자리가 남아
   다시 펼치고, 펼쳐서 모자라 다시 접는 일을 끝없이 되풀이합니다. */
function mbFitMini(el){
  el = el || document.querySelector('.music-block');
  if(!el || !el.classList.contains('mb-mini')) return;
  el.classList.remove('mb-mini-tight');
  const title = el.querySelector('.mb-title');
  if(!title) return;
  if(title.clientWidth < 76) el.classList.add('mb-mini-tight');
}
function wgPaintCustom(w, el){
  if(wgIsBuiltin(w.id)) return;
  const sig = w.where + '\u0000' + w.html + '\u0000' + w.css;
  if(el._wgSig === sig) return;      // 안 바뀌었으면 그대로 둡니다
  el._wgSig = sig;
  el.innerHTML = '';
  el._wgRun = null;
  if(w.where === 'page'){
    /* **페이지에 그대로** — 티스토리 스킨에 붙여 넣는 것과 똑같이, 가두지도 격리하지도
       않습니다. CSS 는 사이트 전체에 걸리고, 스크립트는 이 페이지의 권한으로 돕니다.
       (그래서 고를 때 한 번 묻습니다 — wgSetWhere.) innerHTML 로 넣은 <script> 는
       돌지 않으므로 지금은 걸어만 두고, 문서에 붙인 뒤 wgRunScripts 가 새로 지어 돌립니다. */
    if(w.css){
      const st = document.createElement('style');
      st.textContent = w.css;
      el.appendChild(st);
    }
    const body = document.createElement('div');
    body.className = 'wg-custom-body';
    body.innerHTML = w.html || '';
    el.appendChild(body);
    el._wgRun = Array.from(body.querySelectorAll('script'));
    return;
  }
  if(w.where === 'popup'){
    const f = document.createElement('iframe');
    f.className = 'wg-frame';
    /* allow-same-origin 을 주지 않습니다 — 주면 격리가 통째로 풀려서 로그인된
       세션(Firestore 쓰기 권한)에 손이 닿습니다. HTML 상자(.html-embed)와 같은 규칙. */
    f.setAttribute('sandbox', 'allow-scripts allow-popups');
    f.srcdoc = '<!doctype html><meta charset="utf-8"><base target="_blank">'
             + '<style>html,body{margin:0;padding:0;background:transparent;'
             + 'font-family:' + WG_FRAME_FONT + ';font-size:12px;color:#1c1c1c;}'
             + (w.css || '') + '</style>' + (w.html || '');
    el.appendChild(f);
  }else{
    if(w.css){
      const st = document.createElement('style');
      st.textContent = wgScopeCss(w.css, '#wg-' + w.id);
      el.appendChild(st);
    }
    const body = document.createElement('div');
    body.className = 'wg-custom-body';
    body.innerHTML = w.html || '';
    /* 사이드바는 격리 칸이 아니므로 스크립트는 통째로 걷어냅니다 */
    body.querySelectorAll('script').forEach(n=> n.remove());
    el.appendChild(body);
  }
}
const WG_FRAME_FONT = "'Pretendard Variable', Pretendard, system-ui, sans-serif";
/* 걸어 둔 스크립트를 차례대로 돌립니다. 바깥 파일(src)은 async=false 로 붙여야
   적어 둔 순서대로 돕니다. **한 번 돈 스크립트는 되돌릴 수 없습니다** — 끄면 화면에서
   빠지지만, 걸어 둔 처리기·타이머는 새로고침해야 완전히 사라집니다. */
function wgRunScripts(el){
  const list = el._wgRun;
  if(!list || !el.isConnected) return;
  el._wgRun = null;
  list.forEach(old=>{
    if(!old.parentNode) return;
    const s = document.createElement('script');
    Array.from(old.attributes).forEach(a=> s.setAttribute(a.name, a.value));
    if(old.src) s.async = false;
    s.textContent = old.textContent;
    old.parentNode.replaceChild(s, old);
  });
}
function wgPageHost(){
  let h = document.getElementById('widgetPage');
  if(!h){
    h = document.createElement('div');
    h.id = 'widgetPage';
    document.body.appendChild(h);
  }
  return h;
}
/* 선택자 앞에 가둘 이름을 붙입니다. @규칙(@media 등)은 안쪽 선택자에 붙도록
   덩어리째 들여다보지 않고 통과시키고, 중괄호 깊이를 세어 **맨 바깥 선택자**만
   고칩니다. 완전한 CSS 파서는 아니지만, 바깥으로 새는 것을 막는 데는 충분합니다. */
function wgScopeCss(css, scope){
  let out = '', buf = '', depth = 0, i = 0;
  const flushSel = ()=>{
    const sel = buf.trim();
    buf = '';
    if(!sel) return '';
    if(sel.startsWith('@')) return sel + ' ';
    return sel.split(',').map(one=>{
      const t = one.trim();
      if(!t) return '';
      /* :root 나 html/body 를 적었으면 그 위젯 자신을 가리키게 바꿉니다 */
      if(/^(:root|html|body)\b/.test(t)) return scope + t.replace(/^(:root|html|body)/, '');
      return scope + ' ' + t;
    }).filter(Boolean).join(', ') + ' ';
  };
  while(i < css.length){
    const ch = css[i];
    if(ch === '{'){
      out += (depth === 0 ? flushSel() : buf) + '{';
      buf = ''; depth++; i++; continue;
    }
    if(ch === '}'){
      out += buf + '}'; buf = ''; depth = Math.max(0, depth - 1); i++; continue;
    }
    if(depth > 0){ out += ch; i++; continue; }   // 선언부는 그대로
    buf += ch; i++;
  }
  return out + buf;
}

/* ---- 그리기 ----
   목록 차례대로 제자리에 놓습니다. 끈 위젯은 문서에서 **떼어 둡니다**(숨기는
   것이 아니라) — 꺼둔 뮤직 위젯이 보이지 않는 채로 소리를 내면 안 되니까요.
   (유튜브 플레이어는 #ytHost 라 따로 멈춥니다. 아래 wgSyncMusic 참고) */
let wgPopDragging = false;
function renderWidgets(){
  const host = document.getElementById('sideWidgets');
  const pops = document.getElementById('widgetPops');
  if(!host || !pops) return;
  if(wgPopDragging) return;      // 끄는 중에 다시 그리면 끌던 요소가 사라집니다
  const phone = isMobileWidth();

  /* 이번에 살아남을 팝업 상자만 남기고 나머지는 걷어냅니다 */
  const keep = new Set();
  (state.widgets || []).forEach(w=>{
    const el = wgElement(w);
    if(!el) return;
    const popup = w.where === 'popup';
    /* 폰: 팝업은 통째로 숨기고(계획대로), 사이드바 위젯은 mobile 이 꺼져 있으면 뺍니다 */
    const show = w.on && (phone ? (!popup && w.mobile && !wgNoPhone(w.id)) : true);
    if(!show){ el.remove(); return; }
    wgPaintCustom(w, el);
    wgPaintBuiltin(w, el);
    el.dataset.place = popup ? 'popup' : w.where;
    if(w.where === 'page'){
      const ph = wgPageHost();
      if(el.parentNode !== ph) ph.appendChild(el);
      safely('페이지 위젯', ()=> wgRunScripts(el));
    }else if(popup){
      keep.add(w.id);
      wgPlacePopup(w, el, pops);
    }else{
      host.appendChild(el);        // 목록 차례대로 — 같은 부모여도 뒤로 옮겨 순서를 맞춥니다
    }
  });
  /* 남은 팝업 껍데기 치우기 */
  Array.from(pops.children).forEach(box=>{
    const id = box.dataset.wgpop || box.dataset.wgmini;
    if(!keep.has(id)) box.remove();
  });
  /* **자리를 옮긴 뒤 스티커 서랍을 다시 그립니다.** 사진 대기표(whenImgArrives)는
     요소가 문서에서 떨어지는 순간 버려집니다(flushPendingPaints 의 isConnected 검사).
     위젯을 끄거나 팝업으로 옮기는 동안 그 일이 일어나면 스티커 그림은 **영영**
     오지 않고, 테두리만 남아 줄처럼 보입니다 — 주인이 팝업에서 본 그 모습입니다.
     사이드바에서는 서랍이 평소 닫혀 있어 눈에 안 띄었을 뿐 같은 일이었습니다.
     다시 그리면 지금 문서에 붙어 있는 단추로 대기표를 새로 겁니다. */
  if(typeof renderStickerDrawer === 'function') safely('스티커 서랍', renderStickerDrawer);
  /* **켜자마자 내용이 보이도록** 붙박이 위젯을 전부 다시 그립니다. 꺼 둔 동안에는
     문서에서 떨어져 있어 사진 대기표가 버려지고 그린 것도 없으므로, 다시 붙이기만
     해서는 빈 칸이 나옵니다 — 새로고침해야 보이던 까닭입니다(주인 지적). */
  if(typeof renderBuiltinWidgets === 'function') safely('내장 위젯', renderBuiltinWidgets);
  /* 스티커 위젯을 끄면 **꺼내 둔 스티커도 함께 감춥니다** — 서랍만 사라지고
     화면의 스티커가 남아 있으면 치울 길이 없습니다(주인 지적). */
  if(typeof renderStickers === 'function') safely('스티커', renderStickers);
  wgSyncMusic();
  renderWidgetManage();
}

/* ---- 팝업 상자 ---- */
function wgPlacePopup(w, el, pops){
  let box = pops.querySelector('.wg-pop[data-wgpop="' + w.id + '"]');
  let mini = pops.querySelector('.wg-mini[data-wgmini="' + w.id + '"]');
  if(w.min){
    if(box) box.remove();
    if(!mini){
      mini = document.createElement('button');
      mini.type = 'button';
      mini.className = 'wg-mini';
      mini.dataset.wgmini = w.id;
      pops.appendChild(mini);
      wgBindDrag(mini, w.id, mini);
    }
    mini.innerHTML = wgIconSvg(w.icon, 'wg-ico wg-mini-ico');
    mini.title = w.name + ' — 누르면 다시 펼쳐집니다';
    wgMoveTo(mini, w);
    /* 펼쳐 둔 알맹이는 어디에도 붙지 않게 떼어 둡니다(상태는 남습니다) */
    el.remove();
    return;
  }
  if(mini) mini.remove();
  if(!box){
    box = document.createElement('div');
    box.className = 'wg-pop';
    box.dataset.wgpop = w.id;
    box.innerHTML =
      '<div class="wg-pop-bar">' +
        '<button class="wg-pop-btn wg-pop-home" type="button" title="사이드바로 되돌리기">'
          + WG_MARK_GRIP + '</button>' +
        '<span class="wg-pop-name"></span>' +
        '<button class="wg-pop-btn wg-pop-min" type="button" title="작게">' + WG_MARK_MIN + '</button>' +
        '<button class="wg-pop-btn wg-pop-off" type="button" title="끄기">' + WG_MARK_CLOSE + '</button>' +
      '</div><div class="wg-pop-body"></div>';
    pops.appendChild(box);
    /* 줄 전체가 손잡이입니다 — 단추 위에서는 끌리지 않게 bindDrag 가 가려냅니다 */
    wgBindDrag(box, w.id, box.querySelector('.wg-pop-bar'));
    /* ☰ 는 사이드바로 되돌립니다. 줄 전체가 끌기 손잡이지만 이 단추는
       wgBindDrag 가 가려내므로(.wg-pop-btn) 눌러도 끌리지 않습니다. */
    box.querySelector('.wg-pop-home').addEventListener('click', (e)=>{
      e.stopPropagation(); wgSetWhere(w.id, 'sidebar');
    });
    box.querySelector('.wg-pop-min').addEventListener('click', (e)=>{
      e.stopPropagation(); wgSetMin(w.id, true);
    });
    box.querySelector('.wg-pop-off').addEventListener('click', (e)=>{
      e.stopPropagation(); wgSetOn(w.id, false);
    });
  }
  box.querySelector('.wg-pop-name').textContent = w.name;
  const body = box.querySelector('.wg-pop-body');
  if(el.parentElement !== body) body.appendChild(el);
  wgMoveTo(box, w);
}

/* ============================================================
   팝업 겉모습 (WIDGET › DESIGN)
   ------------------------------------------------------------
   **팝업 전부에 같이 걸립니다** — 위젯마다 다르게 두면 화면에 뜬 상자들이 서로
   딴 사이트처럼 보입니다. 값은 CSS 변수로 :root 에 적고 CSS 가 그 변수를 씁니다
   (.wg-pop / .wg-mini / DESIGN 장의 미리보기가 같은 규칙을 봅니다).
     border    외곽선                      true / false
     borderStyle 외곽선 모양               solid 실선 / dotted 점선
     shadow    그림자                      true / false
     shadowAmt 그림자 농도 0~100            35 = 예전 값(투명도 .14)
     barBg     상단바 바탕색  '' = 없음(상자와 같은 흰색)
     barFg     상단바 글자색  '' = 기본 회색
     bar       상단바 모양   line 선 있음 / plain 선 없음
     barHover  올릴 때만     true / false — 모양과 따로 켜고 끕니다. 예전에는 bar 의
               셋째 값('hover')이었고, 그 값은 불러올 때 line + barHover 로 옮깁니다
               (그때 선이 늘 보였으므로).
     dock      작게 한 단추   false 제자리(끌어 옮김) / true 오른쪽 아래에 모으기
   **여기 적지 않은 항목은 불러올 때마다 지워집니다** — normalize* 공통 지뢰. */
const WG_BAR_STYLES = [
  { key:'line',  name:'선 있음' },
  { key:'plain', name:'선 없음' }
];
/* 외곽선 — 실선/점선/없음 하나를 고릅니다. '없음' 은 border:false 로 적습니다 */
const WG_BORDER_STYLES = [
  { key:'solid',  name:'실선' },
  { key:'dotted', name:'점선' },
  { key:'none',   name:'없음' }
];
const WG_DOCK_MODES = [
  { key:'free', name:'제자리' },
  { key:'dock', name:'오른쪽 아래에 모으기' }
];
function normalizeWgDesign(v){
  const col = (x)=> /^#[0-9a-fA-F]{6}$/.test(String(x || '')) ? String(x).toLowerCase() : '';
  const amt = parseInt(v && v.shadowAmt, 10);
  return {
    border:    !(v && v.border === false),
    borderStyle: (v && v.borderStyle === 'dotted') ? 'dotted' : 'solid',
    /* 외곽선 색 — '' 이면 사이트 기본 선 색(--border, #000000) */
    borderCol: col(v && v.borderCol),
    shadow:    !(v && v.shadow === false),
    shadowAmt: Number.isFinite(amt) ? clamp(amt, 0, 100) : 35,
    barBg:     col(v && v.barBg),
    barFg:     col(v && v.barFg),
    bar:       WG_BAR_STYLES.some(s=> s.key === (v && v.bar)) ? v.bar : 'line',
    barHover:  !!(v && (v.barHover || v.bar === 'hover')),
    dock:      !!(v && v.dock)
  };
}
function wgDesign(){
  if(!state.wgDesign) state.wgDesign = normalizeWgDesign(null);
  return state.wgDesign;
}
function saveWgDesign(){ return storageSet('wgDesign', state.wgDesign); }
/* 농도 35 가 예전 그림자(.14)와 같도록 250 으로 나눕니다. 100 이면 .4 */
function applyWgDesign(){
  const d = wgDesign();
  const root = document.documentElement;
  const a = (d.shadowAmt / 250).toFixed(3);
  /* 외곽선을 끌 때 선을 없애지 않고 투명하게 둡니다 — 1px 이 빠지면 상자 안쪽
     폭이 2px 늘어 디데이 배너처럼 꽉 채우는 위젯의 비율이 달라집니다. */
  root.style.setProperty('--wp-border', d.border ? (d.borderCol || 'var(--border)') : 'transparent');
  root.style.setProperty('--wp-shadow', d.shadow ? '0 6px 20px rgba(0,0,0,' + a + ')' : 'none');
  root.style.setProperty('--wp-mini-shadow', d.shadow ? '0 4px 12px rgba(0,0,0,' + a + ')' : 'none');
  root.style.setProperty('--wp-bar-bg', d.barBg || 'transparent');
  /* '올릴 때만' 은 글 위에 겹쳐 뜨므로 바탕이 비어 있으면 흰 바탕을 깝니다 */
  root.style.setProperty('--wp-bar-solid', d.barBg || 'var(--bg)');
  root.style.setProperty('--wp-bar-fg', d.barFg || 'var(--text-muted)');
  root.style.setProperty('--wp-border-style', d.borderStyle);
  root.dataset.wpBar = d.bar;
  root.dataset.wpHover = d.barHover ? '1' : '';
  root.dataset.wpFg = d.barFg ? '1' : '';
  root.dataset.wpDock = d.dock ? '1' : '';
}
/* ---- DESIGN 장 ----
   바꾸는 즉시 진짜 팝업과 견본이 함께 바뀝니다(둘 다 :root 변수를 봅니다).
   '작게 한 단추' 만은 자리가 JS 몫이라 위젯을 다시 그려 줍니다. */
const WGD_FG_DEFAULT = '#767676';   // --text-muted 와 같은 값 — 색 고르개가 빈 값을 못 받아서 보여 주기용
const WGD_BG_DEFAULT = '#ffffff';   // --bg
const WGD_BORDER_DEFAULT = '#000000';   // --border
function renderDesignPane(){
  const d = wgDesign();
  const chip = (id, on, onText, offText)=>{
    const el = document.getElementById(id);
    if(!el) return;
    el.textContent = on ? onText : offText;
    el.classList.toggle('wg-chip-on', on);
  };
  const bc = document.getElementById('wgdBorderCol');
  if(bc){ bc.value = d.borderCol || WGD_BORDER_DEFAULT; bc.disabled = !d.border; }
  chip('wgdShadow', d.shadow, '켬', '끔');
  const amt = document.getElementById('wgdShadowAmt');
  if(amt){ amt.value = d.shadowAmt; amt.disabled = !d.shadow; }
  const n = document.getElementById('wgdShadowN');
  if(n) n.textContent = d.shadow ? d.shadowAmt : '–';
  const bg = document.getElementById('wgdBarBg');
  if(bg) bg.value = d.barBg || WGD_BG_DEFAULT;
  const fg = document.getElementById('wgdBarFg');
  if(fg) fg.value = d.barFg || WGD_FG_DEFAULT;
  const reset = document.getElementById('wgdColReset');
  if(reset) reset.disabled = !d.barBg && !d.barFg;
  const picks = (boxId, list, cur, set)=>{
    const box = document.getElementById(boxId);
    if(!box) return;
    box.innerHTML = '';
    list.forEach(o=>{
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt-pick' + (cur === o.key ? ' active' : '');
      b.textContent = o.name;
      b.addEventListener('click', ()=>{ set(o.key); });
      box.appendChild(b);
    });
  };
  picks('wgdBarPicks', WG_BAR_STYLES, d.bar, (k)=>{ wgDesign().bar = k; wgdCommit(); });
  picks('wgdBorderPicks', WG_BORDER_STYLES, d.border ? d.borderStyle : 'none', (k)=>{
    const g = wgDesign();
    g.border = (k !== 'none');
    if(k !== 'none') g.borderStyle = k;
    wgdCommit();
  });
  const hv = document.getElementById('wgdBarHover');
  if(hv) hv.setAttribute('aria-checked', d.barHover ? 'true' : 'false');
  picks('wgdDockPicks', WG_DOCK_MODES, d.dock ? 'dock' : 'free',
    (k)=>{ wgDesign().dock = (k === 'dock'); wgdCommit(true); });
  const mini = document.getElementById('wgdMini');
  if(mini && !mini.firstChild) mini.innerHTML = wgIconSvg('note', 'wg-ico wg-mini-ico');
}
/* relayout: 작게 한 단추의 자리가 바뀌는 값이면 위젯을 다시 놓습니다 */
function wgdCommit(relayout){
  applyWgDesign();
  renderDesignPane();
  if(relayout) renderWidgets();
  if(isLoggedIn) saveWgDesign();
}
function initDesignPane(){
  const on = (id, ev, fn)=>{ const el = document.getElementById(id); if(el) el.addEventListener(ev, fn); };
  on('wgdBarHover', 'click', ()=>{ wgDesign().barHover = !wgDesign().barHover; wgdCommit(); });
  on('wgdShadow', 'click', ()=>{ wgDesign().shadow = !wgDesign().shadow; wgdCommit(); });
  /* 끄는 동안에는 화면만 바꾸고, 손을 떼면 저장합니다 */
  on('wgdShadowAmt', 'input', (e)=>{
    wgDesign().shadowAmt = clamp(parseInt(e.target.value, 10) || 0, 0, 100);
    applyWgDesign();
    const n = document.getElementById('wgdShadowN'); if(n) n.textContent = wgDesign().shadowAmt;
  });
  on('wgdShadowAmt', 'change', ()=> wgdCommit());
  /* 색 — 고르는 동안(input)은 보여 주기만, 닫을 때(change) 저장합니다 */
  on('wgdBarBg', 'input', (e)=>{ wgDesign().barBg = e.target.value; applyWgDesign(); });
  on('wgdBarBg', 'change', ()=> wgdCommit());
  on('wgdBarFg', 'input', (e)=>{ wgDesign().barFg = e.target.value; applyWgDesign(); });
  on('wgdBarFg', 'change', ()=> wgdCommit());
  on('wgdColReset', 'click', ()=>{ wgDesign().barBg = ''; wgDesign().barFg = ''; wgdCommit(); });
  /* 외곽선 색 — 고르는 동안은 보여 주기만, 닫을 때 저장(위 상단바 색과 같은 방식) */
  on('wgdBorderCol', 'input', (e)=>{ wgDesign().borderCol = e.target.value; applyWgDesign(); });
  on('wgdBorderCol', 'change', ()=> wgdCommit());
}
initDesignPane();

/* 오른쪽 아래에 모을 때의 자리 — 위젯 목록 차례대로 아래에서 위로 쌓습니다.
   최소화한 차례가 아니라 목록 차례인 까닭: 누를 때마다 자리가 바뀌면 손이
   기억할 수가 없습니다. */
const WG_DOCK_GAP = 8, WG_DOCK_EDGE = 16;
function wgDockPos(w){
  const vw = window.innerWidth, vh = window.innerHeight;
  const docked = (state.widgets || []).filter(o=> o.where === 'popup' && o.on && o.min);
  const i = Math.max(0, docked.indexOf(w));
  return { x: vw - WG_DOCK_EDGE - WG_MINI_PX,
           y: vh - WG_DOCK_EDGE - WG_MINI_PX - i * (WG_MINI_PX + WG_DOCK_GAP) };
}
function wgDocked(box){ return !!(box && box.classList.contains('wg-mini') && wgDesign().dock); }

/* 화면 안에 가둔 채로 자리를 잡습니다. 자리를 정한 적이 없으면 오른쪽 위에서
   차례로 비껴 놓습니다 — 셋을 띄워도 완전히 겹치지 않게.
   오른쪽 아래에 모으기를 켜 두었으면 작은 단추는 저장된 자리 대신 모으는 자리에
   섭니다(저장된 x/y 는 그대로 두어, 다시 펼치면 팝업이 원래 자리에 열립니다). */
function wgMoveTo(box, w){
  const vw = window.innerWidth, vh = window.innerHeight;
  if(wgDocked(box)){
    const p = wgDockPos(w);
    box.style.left = Math.round(p.x) + 'px';
    box.style.top  = Math.round(p.y) + 'px';
    return;
  }
  const bw = box.offsetWidth  || (w.min ? WG_MINI_PX : WG_POP_W);
  const bh = box.offsetHeight || (w.min ? WG_MINI_PX : 160);
  let x = w.x, y = w.y;
  if(x == null || y == null){
    const n = (state.widgets || []).filter(o=> o.where === 'popup').indexOf(w);
    x = vw - bw - 28 - Math.max(0, n) * 18;
    y = 96 + Math.max(0, n) * 18;
  }
  x = clamp(x, WG_EDGE, Math.max(WG_EDGE, vw - bw - WG_EDGE));
  y = clamp(y, WG_EDGE, Math.max(WG_EDGE, vh - bh - WG_EDGE));
  box.style.left = Math.round(x) + 'px';
  box.style.top  = Math.round(y) + 'px';
}

/* 끌기 — 스티커와 같은 포인터 방식입니다. 브라우저 기본 드래그는 끌리는 그림이
   반투명해지고 손댈 수가 없어서 쓰지 않습니다(이 저장소의 공통 규칙). */
function wgBindDrag(box, id, handle){
  handle.addEventListener('pointerdown', (e)=>{
    if(e.button !== 0) return;
    if(e.target.closest('.wg-pop-btn')) return;     // 단추는 눌리는 자리입니다
    const w = wgFind(id); if(!w) return;
    const r = box.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    /* 오른쪽 아래에 모아 둔 단추는 끌리지 않습니다 — 누르면 펼쳐질 뿐입니다.
       끌어서 옮기게 두면 '모으기' 가 깨지고, 놓는 순간 저장된 팝업 자리까지
       모으는 자리로 덮어씁니다. */
    const docked = wgDocked(box);
    let moved = false;
    wgPopDragging = true;
    box.classList.add('wg-dragging');
    const move = (ev)=>{
      if(ev.pointerId !== e.pointerId) return;   // 창에서 받으므로 다른 손가락은 거릅니다
      if(Math.abs(ev.clientX - e.clientX) + Math.abs(ev.clientY - e.clientY) > 3) moved = true;
      if(docked) return;
      w.x = ev.clientX - dx;
      w.y = ev.clientY - dy;
      wgMoveTo(box, w);
    };
    const up = ()=>{
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      box.classList.remove('wg-dragging');
      wgPopDragging = false;
      if(docked){
        if(!moved) wgSetMin(id, false);
        return;
      }
      /* 가둔 뒤의 값을 저장합니다 — 화면 밖으로 끌어다 놓고 새로고침하면
         영영 안 보이는 일을 막습니다. */
      const r2 = box.getBoundingClientRect();
      w.x = r2.left; w.y = r2.top;
      if(moved && isLoggedIn) saveWidgets();
      /* 작은 아이콘은 '끌지 않았으면 누른 것' — 스티커와 같은 규칙 */
      if(!moved && box.classList.contains('wg-mini')) wgSetMin(id, false);
    };
    /* **창에서 받습니다.** 손잡이에 달았더니, 손이 조금만 빨라 손잡이 밖으로
       나가면 pointerup 이 거기로 가서 영영 안 왔습니다 — 끌리지도 않고 잠금
       (wgPopDragging)도 안 풀려서 **새로고침 전까지 위젯 칸이 통째로 먹통**이
       됐습니다(주인 지적). setPointerCapture 로도 되지만, 실패하면 똑같이 죽는
       한 줄이 되어 버립니다. 창에서 받으면 어디서 떼든 반드시 옵니다. */
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
  });
}

/* ---- 바꾸기 ----
   보기 모드에서도 켜고 끄고 옮길 수 있지만 **저장은 편집 모드에서만** 합니다 —
   스티커와 같은 규칙입니다(손님은 Firestore 에 쓸 수 없어서, 써봐야 실패합니다). */
function wgCommit(){ if(isLoggedIn) saveWidgets(); }
function wgSetOn(id, on){
  const w = wgFind(id); if(!w) return;
  w.on = !!on; wgCommit(); renderWidgets();
}
function wgSetMin(id, min){
  const w = wgFind(id); if(!w) return;
  w.min = !!min; wgCommit(); renderWidgets();
}
function wgSetWhere(id, where){
  const w = wgFind(id); if(!w) return;
  if(!wgIsBuiltin(id)) return;       // 직접 만든 위젯은 늘 페이지에 붙습니다
  w.where = where === 'popup' ? 'popup' : 'sidebar';
  /* 사이드바로 돌아가면 '작게' 는 뜻이 없습니다 */
  if(w.where === 'sidebar') w.min = false;
  wgCommit(); renderWidgets();
}
function wgSetMobile(id, v){
  const w = wgFind(id); if(!w) return;
  w.mobile = !!v; wgCommit(); renderWidgets();
}
function wgSetIcon(id, icon){
  const w = wgFind(id); if(!w || !WG_ICONS[icon]) return;
  w.icon = icon; wgCommit(); renderWidgets();
}
function wgMove(id, toIdx){
  const list = state.widgets;
  const from = list.findIndex(w=> w.id === id);
  if(from < 0) return;
  const [w] = list.splice(from, 1);
  list.splice(clamp(toIdx, 0, list.length), 0, w);
  wgCommit(); renderWidgets();
}

/* 뮤직 위젯이 화면에서 빠졌으면 소리도 멈춥니다 — 요소를 떼는 것만으로는
   유튜브 플레이어(#ytHost 안)도 <audio> 도 계속 돕니다. 둘 다 위젯 바깥에
   살아 있기 때문입니다. */
function wgSyncMusic(){
  const w = wgFind('music');
  const phone = isMobileWidth();
  const live = !!(w && w.on && (phone ? (w.where !== 'popup' && w.mobile) : true));
  if(live) return;
  try{ if(audioEl) audioEl.pause(); }catch(e){}
  try{ if(ytReady && ytPlayer) ytPlayer.pauseVideo(); }catch(e){}
}

/* ---- 끌어서 순서 바꾸기 ----
   사이드바에서도 관리 탭에서도 씁니다. **끄는 동안 다시 그리지 않습니다** —
   다시 그리면 끌던 요소가 사라져 손을 떼도 아무 일도 일어나지 않습니다
   (사이드바 분류·갤러리에서 이미 겪은 덫입니다). 대신 지금 있는 요소를
   insertBefore 로 옮겨 두고, 손을 뗄 때 그 차례를 읽어 저장합니다. */
function wgBindReorder(handle, box, container, itemSel){
  handle.addEventListener('pointerdown', (e)=>{
    if(e.button !== 0) return;
    e.preventDefault();
    const startY = e.clientY;
    let moved = false;
    wgPopDragging = true;                 // renderWidgets 를 잠급니다
    box.classList.add('wg-reordering');
    const move = (ev)=>{
      if(ev.pointerId !== e.pointerId) return;   // 창에서 받으므로 다른 손가락은 거릅니다
      if(!moved && Math.abs(ev.clientY - startY) < 4) return;
      moved = true;
      const sibs = Array.from(container.querySelectorAll(itemSel)).filter(n=> n !== box);
      let before = null;
      for(const n of sibs){
        const r = n.getBoundingClientRect();
        if(ev.clientY < r.top + r.height / 2){ before = n; break; }
      }
      if(before) container.insertBefore(box, before);
      else container.appendChild(box);
    };
    const up = ()=>{
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      box.classList.remove('wg-reordering');
      wgPopDragging = false;
      if(moved){
        /* 화면에 보이는 차례를 그대로 목록의 차례로 삼습니다. 화면에 없는
           위젯(꺼둔 것, 팝업으로 보낸 것)은 원래 자리를 지킵니다. */
        const shown = Array.from(container.querySelectorAll(itemSel))
          .map(n=> n.dataset.widget || n.dataset.wgrow).filter(Boolean);
        const rest = state.widgets.filter(w=> !shown.includes(w.id));
        const moved2 = shown.map(id=> wgFind(id)).filter(Boolean);
        state.widgets = [...moved2, ...rest];
        wgCommit();
      }
      renderWidgets();
    };
    /* 팝업 끌기와 같은 까닭으로 창에서 받습니다 — 손잡이는 18px 밖에 안 돼서
       손이 거기 머무를 수가 없습니다. */
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
  });
}

/* **사이드바에서 바로 끌어 옮기는 손잡이는 없앴습니다.** 한때 위젯 위에 작은
   `::` 를 얹었는데, 순서를 바꾸려면 어차피 WIDGET 화면을 열어야 해서 쓸모가 없는
   데다 위젯 내용 위에 표식이 하나 더 얹히는 값만 치렀습니다(주인 판단).
   순서는 관리 목록에서만 바꿉니다. */

/* ---- 관리 탭 ---- */
function renderWidgetManage(){
  const box = document.getElementById('wgList');
  if(!box) return;
  box.innerHTML = '';
  (state.widgets || []).forEach(w=>{
    const row = document.createElement('div');
    row.className = 'wg-row' + (w.on ? '' : ' wg-off-row');
    row.dataset.wgrow = w.id;
    /* 단추가 너무 많아 헷갈리길래 정리했습니다(주인 지시).
       · 아이콘은 **제목 왼쪽의 그 아이콘을 눌러** 바꿉니다 — '아이콘' 단추는 없악니다.
       · 이름은 제목 오른쪽 펜 단추로 — '이름' 단추도 없악니다.
       · 켜고끕은 맨 오른쪽 스위치로 — '켜짐/꺼짐' 글자는 눌러야 바뀜다는 것이
         전혀 드러나지 않았습니다.
       · ⚙ 는 단추 중 맨 앞. */
    row.innerHTML =
      '<button class="wg-grip" type="button" title="끌어서 순서 바꾸기"><span aria-hidden="true">::</span></button>' +
      '<button class="wg-row-ico" type="button" title="아이콘 바꾸기">' + wgIconSvg(w.icon) + '</button>' +
      '<span class="wg-row-id">' +
        '<span class="wg-row-name"></span>' +
        '<button class="wg-c-rename" type="button" title="이름 바꾸기">' + wgIconSvg('pen', 'wg-pen') + '</button>' +
      '</span>' +
      '<span class="wg-row-ctl">' +
        /* 톱니는 그림입니다(주인이 준 SVG) — ⚙ 글자는 기기마다 다른 서체로 그려졌습니다.
           가운데 고리는 mask 로 뚫어서 칩 바탕이 비쳐 보입니다(배경색을 몰라도 됩니다). */
        (wgOptOf(w.id) ? '<button class="wg-chip wg-c-opt" type="button" title="설정">' + WG_GEAR_SVG + '</button>' : '') +
        '<button class="wg-chip wg-c-where" type="button"></button>' +
        '<button class="wg-chip wg-c-mob" type="button"></button>' +
        (wgIsBuiltin(w.id) ? '' :
          '<button class="wg-chip wg-c-edit" type="button">고치기</button>' +
          '<button class="wg-chip wg-c-del" type="button">삭제</button>') +
        '<button class="wg-sw wg-c-on" type="button" role="switch" title="켜고끕">' +
          '<span class="wg-sw-k" aria-hidden="true"></span></button>' +
      '</span>';
    row.querySelector('.wg-row-name').textContent = w.name;
    const on = row.querySelector('.wg-c-on');
    on.setAttribute('aria-checked', w.on ? 'true' : 'false');
    const where = row.querySelector('.wg-c-where');
    where.textContent = w.where === 'popup' ? '팝업' : (w.where === 'page' ? '페이지' : '사이드바');
    if(wgIsBuiltin(w.id)) where.title = '누르면 바뀌어요: 사이드바 ↔ 팝업';
    else{
      where.disabled = true;
      where.title = '직접 추가한 위젯은 티스토리처럼 페이지에 그대로 붙어요. 자리는 그 코드가 정해요.';
    }
    const mob = row.querySelector('.wg-c-mob');
    mob.textContent = w.mobile ? '폰 보임' : '폰 숨김';
    mob.classList.toggle('wg-chip-on', w.mobile);
    /* 팝업은 폰에서 어차피 숨기기로 했고, 스티커는 폰에서 쓰지 않기로 한 것이
       위젯보다 앞선 결정입니다 — 둘 다 켜 봐야 소용없으므로 잠급니다. */
    if(wgNoPhone(w.id)){
      mob.disabled = true;
      mob.textContent = '폰 없음';
      mob.classList.remove('wg-chip-on');
      mob.title = '스티커는 폰에서 쓰지 않습니다';
    }else if(w.where === 'popup'){
      mob.disabled = true;
      mob.title = '팝업 위젯은 폰에서 늘 숨깁니다';
    }

    on.addEventListener('click', ()=> wgSetOn(w.id, !w.on));
    where.addEventListener('click', ()=>{
      if(!where.disabled) wgSetWhere(w.id, w.where === 'popup' ? 'sidebar' : 'popup');
    });
    mob.addEventListener('click', ()=>{ if(!mob.disabled) wgSetMobile(w.id, !w.mobile); });
    const optBtn = row.querySelector('.wg-c-opt');
    if(optBtn) optBtn.addEventListener('click', (e)=>{
      e.stopPropagation();
      const fn = wgOptOf(w.id);
      if(fn) fn();
    });
    row.querySelector('.wg-row-ico').addEventListener('click', (e)=>{
      e.stopPropagation(); wgOpenIconPick(w.id, row);
    });
    row.querySelector('.wg-c-rename').addEventListener('click', (e)=>{
      e.stopPropagation(); wgStartRename(w.id, row);
    });
    const ed = row.querySelector('.wg-c-edit');
    if(ed) ed.addEventListener('click', ()=> wgEditCustom(w.id));
    const del = row.querySelector('.wg-c-del');
    if(del) del.addEventListener('click', ()=> wgDeleteCustom(w.id));
    wgBindReorder(row.querySelector('.wg-grip'), row, box, '.wg-row');
    /* 줄을 누르면 **두 모습을 나란히** 펼칩니다 — 켜 두지 않아도, 지금 자리가
       어느 쪽이든 사이드바와 팝업을 한눈에 견줄 수 있게. 손잡이·단추를 누른
       것은 제외합니다(그건 그 단추의 일입니다). */
    row.addEventListener('click', (e)=>{
      if(e.target.closest('.wg-chip, .wg-sw, .wg-grip, .wg-row-ico, .wg-c-rename, '
                        + '.wg-iconpick, .wg-prev, .wg-name-input')) return;
      wgTogglePreview(w.id, row);
    });
    box.appendChild(row);
    if(wgOpenPreview === w.id) wgBuildPreview(w, row);
  });
}

/* ---- 미리보기 ----
   **진짜 위젯을 가져다 쓰지 않습니다.** 위젯은 요소가 하나뿐이라, 미리보기로
   끌어오면 원래 자리에서 사라집니다. 붙박이는 복제해서 보여 주고(복제본은 처리기가
   없지만 보는 데는 상관없습니다), 직접 만든 위젯은 미리보기 전용 이름으로 새로
   그립니다 — 같은 id 가 둘이 되지 않도록. */
let wgOpenPreview = null;
function wgTogglePreview(id, row){
  const open = (wgOpenPreview === id);
  document.querySelectorAll('.wg-prev').forEach(n=> n.remove());
  document.querySelectorAll('.wg-row').forEach(n=> n.classList.remove('wg-row-open'));
  wgOpenPreview = open ? null : id;
  if(!open){
    const w = wgFind(id);
    if(w) wgBuildPreview(w, row);
  }
}
function wgBuildPreview(w, row){
  row.classList.add('wg-row-open');
  const wrap = document.createElement('div');
  wrap.className = 'wg-prev';
  if(!wgIsBuiltin(w.id)){
    /* 페이지에 붙는 위젯은 스크립트가 돌아야 제 모습이 나오므로 견본을 그릴 수 없습니다 */
    wrap.innerHTML = '<p class="wg-prev-none">페이지에 그대로 붙는 위젯이라 미리보기는 없어요. 켜 두면 실제 화면에서 바로 보여요.</p>';
    row.appendChild(wrap);
    return;
  }
  wrap.innerHTML =
    '<div class="wg-prev-cell"><span class="wg-prev-tag">사이드바</span>' +
      '<div class="wg-prev-side"></div></div>' +
    '<div class="wg-prev-cell"><span class="wg-prev-tag">팝업</span>' +
      '<div class="wg-pop wg-pop-demo">' +
        '<div class="wg-pop-bar">' +
          '<span class="wg-pop-grip" aria-hidden="true">' + WG_MARK_GRIP + '</span>' +
          '<span class="wg-pop-name"></span>' +
          '<span class="wg-pop-btn">' + WG_MARK_MIN + '</span>' +
          '<span class="wg-pop-btn">' + WG_MARK_CLOSE + '</span>' +
        '</div><div class="wg-pop-body"></div>' +
      '</div></div>';
  wrap.querySelector('.wg-pop-name').textContent = w.name;
  wgPreviewInto(w, 'sidebar', wrap.querySelector('.wg-prev-side'));
  wgPreviewInto(w, 'popup',   wrap.querySelector('.wg-pop-demo .wg-pop-body'));
  row.appendChild(wrap);
}
function wgPreviewInto(w, place, holder){
  holder.innerHTML = '';
  if(wgIsBuiltin(w.id)){
    const live = wgElement(w);
    if(!live) return;
    const c = live.cloneNode(true);
    /* id 가 둘이 되면 getElementById 가 엉뚱한 쪽을 집습니다 — 복제본에서 전부 뗍니다 */
    c.removeAttribute('id');
    c.querySelectorAll('[id]').forEach(n=> n.removeAttribute('id'));
    c.dataset.place = place;
    c.classList.remove('open', 'closing');
    c.setAttribute('aria-hidden', 'true');
    /* 미리보기는 보는 것만 합니다 — 눌러도 아무 일도 일어나지 않게 */
    c.querySelectorAll('button, input, select, textarea').forEach(n=>{
      n.disabled = true; n.tabIndex = -1;
    });
    holder.appendChild(c);
  }else{
    const d = document.createElement('div');
    d.className = 'wg-custom';
    d.dataset.place = place;
    const pid = 'wgprev-' + w.id + '-' + place;
    d.id = pid;
    if(place === 'popup'){
      const f = document.createElement('iframe');
      f.className = 'wg-frame';
      f.setAttribute('sandbox', 'allow-scripts allow-popups');
      f.srcdoc = '<!doctype html><meta charset="utf-8"><base target="_blank">'
               + '<style>html,body{margin:0;padding:0;background:transparent;'
               + 'font-family:' + WG_FRAME_FONT + ';font-size:12px;color:#1c1c1c;}'
               + (w.css || '') + '</style>' + (w.html || '');
      d.appendChild(f);
    }else{
      if(w.css){
        const st = document.createElement('style');
        st.textContent = wgScopeCss(w.css, '#' + pid);
        d.appendChild(st);
      }
      const body = document.createElement('div');
      body.className = 'wg-custom-body';
      body.innerHTML = w.html || '';
      body.querySelectorAll('script').forEach(n=> n.remove());
      d.appendChild(body);
    }
    holder.appendChild(d);
  }
}

/* 이름 바꾸기 — 그 자리에서 칸으로 바뀝니다(창을 띄울 만한 일이 아닙니다).
   **이름은 한 군데서만 옵니다**: 목록의 이름, 팝업 제목줄, 작은 아이콘의 설명이
   모두 w.name 을 읽으므로 여기서 고치면 전부 따라옵니다. */
function wgStartRename(id, row){
  const w = wgFind(id); if(!w) return;
  const cell = row.querySelector('.wg-row-name');
  if(!cell || cell.querySelector('input')) return;
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.className = 'wg-name-input';
  inp.maxLength = 24;
  inp.value = w.name;
  cell.textContent = '';
  cell.appendChild(inp);
  inp.focus();
  inp.select();
  let done = false;
  const finish = (save)=>{
    if(done) return;
    done = true;
    const v = (inp.value || '').trim().slice(0, 24);
    if(save && v && v !== w.name){ w.name = v; wgCommit(); }
    renderWidgets();           // 목록·팝업 제목줄이 함께 새 이름을 받습니다
  };
  inp.addEventListener('keydown', (e)=>{
    e.stopPropagation();                       // Escape 가 다른 곳까지 닫지 않게
    if(e.key === 'Enter'){ e.preventDefault(); finish(true); }
    else if(e.key === 'Escape'){ e.preventDefault(); finish(false); }
  });
  inp.addEventListener('blur', ()=> finish(true));
  inp.addEventListener('click', (e)=> e.stopPropagation());
}

/* 아이콘 고르기 — 줄 아래에 조그맣게 펼칩니다(창을 띄울 만한 일이 아닙니다) */
function wgOpenIconPick(id, row){
  /* **다시 누르면 닫힙니다.** 열기만 하고 닫는 길이 바깥뿐이면,
     마음을 바꾸고 돌아설 사람은 엉뙡곣을 눌러야 합니다(주인 지적). */
  const already = row.querySelector('.wg-iconpick');
  document.querySelectorAll('.wg-iconpick').forEach(n=> n.remove());
  if(already) return;
  const pick = document.createElement('div');
  pick.className = 'wg-iconpick';
  WG_ICON_ORDER.forEach(name=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wg-ipick' + (wgFind(id) && wgFind(id).icon === name ? ' active' : '');
    b.innerHTML = wgIconSvg(name);
    b.addEventListener('click', ()=>{ wgSetIcon(id, name); });
    pick.appendChild(b);
  });
  row.appendChild(pick);
  /* **자리는 아이콘을 재서 정합니다.** CSS 의 top:100% 는 '줄 전체의 아래'라,
     미리보기를 펼쳐 줄이 길어지면 고르개가 그 밑까지 내려갑니다(주인 지적).
     줄이 position:relative 이므로 단추의 offset 이 곧 줄 안에서의 자리입니다 —
     펼쳐져 있건 아니건 아이콘 바로 아래로 가서 서게 됩니다. */
  const btn = row.querySelector('.wg-row-ico');
  if(btn){
    pick.style.left = btn.offsetLeft + 'px';
    pick.style.top = (btn.offsetTop + btn.offsetHeight + 5) + 'px';
  }
}
document.addEventListener('click', (e)=>{
  if(e.target.closest('.wg-iconpick') || e.target.closest('.wg-row-ico')) return;
  document.querySelectorAll('.wg-iconpick').forEach(n=> n.remove());
});

/* ---- 직접 만든 위젯 ---- */
let wgEditingId = null;
function wgAddEls(){
  return {
    name: document.getElementById('wgNewName'),
    html: document.getElementById('wgNewHtml'),
    css:  document.getElementById('wgNewCss'),
    save: document.getElementById('wgNewSave'),
    cancel: document.getElementById('wgNewCancel'),
    warn: document.getElementById('wgEditWarn')
  };
}
function wgResetAddForm(){
  const f = wgAddEls();
  if(!f.name) return;
  wgEditingId = null;
  f.name.value = ''; f.html.value = ''; f.css.value = '';
  f.save.textContent = '추가';
  f.cancel.style.display = 'none';
  f.warn.textContent = '';
}
function wgEditCustom(id){
  const w = wgFind(id); if(!w) return;
  const f = wgAddEls(); if(!f.name) return;
  wgEditingId = id;
  f.name.value = w.name; f.html.value = w.html || ''; f.css.value = w.css || '';
  f.save.textContent = '저장';
  f.cancel.style.display = '';
  f.warn.textContent = '';
  /* 고치기는 '추가' 장에서 합니다 — 같은 칸을 두 벌 만들지 않으려고. */
  const tabs = document.querySelector('.mg-tabs[data-mgtabs="widget"]');
  tabs?.querySelector('.mg-tab[data-mgpane="add"]')?.click();
  f.name.focus();
}
async function wgDeleteCustom(id){
  const w = wgFind(id); if(!w || wgIsBuiltin(id)) return;
  if(!(await siteConfirm('‘' + w.name + '’ 위젯을 삭제할까요?\n내용(HTML·CSS)도 함께 지워집니다.'))) return;
  state.widgets = state.widgets.filter(x=> x.id !== id);
  wgCustomEls.get(id)?.remove();
  wgCustomEls.delete(id);
  if(wgEditingId === id) wgResetAddForm();
  wgCommit(); renderWidgets();
}
function wgBindAddForm(){
  const f = wgAddEls();
  if(!f.save) return;
  /* 파일은 **글자만** 읽어 칸에 넣습니다 — 올려서 보관하는 것이 아니라,
     가져온 뒤에도 그 자리에서 고칠 수 있고 저장 용량도 글자만큼만 씁니다.
     고르개 하나를 둘이 나눠 쓰고, 누가 눌렀는지만 기억해 둡니다. */
  const pick = document.getElementById('wgFilePick');
  let pickTarget = null;
  const askFile = (which)=>{
    pickTarget = which;
    pick.value = '';          // 같은 파일을 다시 골라도 change 가 오도록
    pick.click();
  };
  document.getElementById('wgHtmlFile')?.addEventListener('click', ()=> askFile('html'));
  document.getElementById('wgCssFile')?.addEventListener('click',  ()=> askFile('css'));
  pick?.addEventListener('change', ()=>{
    const file = pick.files && pick.files[0];
    if(!file || !pickTarget) return;
    if(file.size > 300000){ f.warn.textContent = '파일이 너무 커요 (300KB 까지).'; return; }
    const r = new FileReader();
    r.onload = ()=>{
      const box = pickTarget === 'css' ? f.css : f.html;
      box.value = String(r.result || '');
      f.warn.textContent = file.name + ' 을(를) 가져왔어요.';
      box.focus();
    };
    r.onerror = ()=>{ f.warn.textContent = '파일을 읽지 못했어요.'; };
    r.readAsText(file);
  });
  f.cancel.addEventListener('click', ()=>{ wgResetAddForm(); });
  f.save.addEventListener('click', ()=>{
    if(!isLoggedIn) return;
    const name = (f.name.value || '').trim();
    const html = f.html.value || '';
    const css  = f.css.value  || '';
    if(!name){ f.warn.textContent = '이름을 적어주세요.'; f.name.focus(); return; }
    if(!html.trim() && !css.trim()){ f.warn.textContent = 'HTML 이나 CSS 중 하나는 있어야 해요.'; return; }
    if(wgEditingId){
      const w = wgFind(wgEditingId);
      if(w){ w.name = name.slice(0,24); w.html = html; w.css = css;
             const el = wgCustomEls.get(w.id); if(el) el._wgSig = null; }   // 다시 그리게
    }else{
      state.widgets.push({
        id: 'wg' + Date.now().toString(36) + Math.random().toString(36).slice(2,5),
        name: name.slice(0,24), on:true, where:'page', mobile:true,
        icon:'box', x:null, y:null, min:false, html, css
      });
    }
    wgResetAddForm();
    wgCommit(); renderWidgets();
    document.querySelector('.mg-tabs[data-mgtabs="widget"] .mg-tab[data-mgpane="list"]')?.click();
  });
}
wgBindAddForm();

/* 창 크기가 바뀌면 팝업이 화면 밖에 남지 않게 다시 가둡니다 */
let wgResizeTimer = 0;
window.addEventListener('resize', ()=>{
  clearTimeout(wgResizeTimer);
  wgResizeTimer = setTimeout(()=>{
    if(wgPopDragging) return;
    const pops = document.getElementById('widgetPops');
    if(!pops) return;
    (state.widgets || []).forEach(w=>{
      if(w.where !== 'popup' || !w.on) return;
      const box = pops.querySelector('.wg-pop[data-wgpop="' + w.id + '"]')
               || pops.querySelector('.wg-mini[data-wgmini="' + w.id + '"]');
      if(box) wgMoveTo(box, w);
    });
  }, 120);
});

/* ============================================================
   설정 — 커서 · 이펙트 · 효과음 · 사이드바
   ============================================================ */

/* ---- 커서 모양 ----
   네 자리뿐인 까닭: CSS 가 실제로 가려낼 수 있는 상태가 이것들입니다.
   '누르고 있는 동안' 은 CSS 에 그런 상태가 없어서 뺐습니다.

   **폴백 키워드는 반드시 붙입니다.** `cursor:url(..)` 만 쓰면 그림을 못 받았을 때
   선언 자체가 무효가 되어 커서가 사라진 것처럼 보입니다. 뒤에 `, pointer` 처럼
   붙여 두면 어떤 경우에도 돌아갈 곳이 있습니다 — ANI 를 올렸을 때 깨지지 않고
   기본 커서로 보이는 것도 이 덕분입니다.

   선택자는 **사이트가 이미 cursor 를 적어 둔 곳들을 이겨야 하므로** !important 로
   둡니다. 중요도가 같을 때는 구체성이 이기므로, 아래 네 묶음은 적어둔 차례대로
   점점 좁아져서 입력칸 안에서는 글자 커서가, 단추 위에서는 손가락이 이깁니다. */
const CURSOR_SLOTS = [
  { key:'default', name:'기본',            fallback:'auto',    hint:'아무 데나' },
  { key:'pointer', name:'누를 수 있는 것', fallback:'pointer', hint:'단추·메뉴 위' },
  { key:'text',    name:'글자',            fallback:'text',    hint:'글 쓰는 칸 안' },
  { key:'grab',    name:'끌기',            fallback:'grab',    hint:'끌 수 있는 것 위' }
];
const CURSOR_SEL = {
  default: 'html, body',
  pointer: 'a, button, summary, label, select, [role="button"], ' +
           'input[type="button"], input[type="submit"], input[type="reset"], ' +
           'input[type="checkbox"], input[type="radio"], input[type="file"], ' +
           '.nav-item, .nav-sub-item, .smi, .mg-tab, .wg-chip, .post-card, .dream-card',
  text:    'input:not([type]), input[type="text"], input[type="search"], input[type="email"], ' +
           'input[type="password"], input[type="number"], input[type="url"], ' +
           'textarea, [contenteditable="true"], [contenteditable=""]',
  grab:    '[draggable="true"], .wg-grip, .sticker, .adj-layer, .meta-drag'
};
const CURSOR_MAX = 32;        // 크롬은 128px 이 넘으면 통째로 무시합니다
let cursorStyleEl = null;

function normalizeCursors(v){
  const out = {};
  CURSOR_SLOTS.forEach(sl=>{
    const o = (v && v[sl.key]) || null;
    if(!o || !o.src){ out[sl.key] = null; return; }
    out[sl.key] = {
      src: String(o.src),
      x: Math.max(0, Math.min(CURSOR_MAX, Number(o.x) || 0)),
      y: Math.max(0, Math.min(CURSOR_MAX, Number(o.y) || 0)),
      name: String(o.name || '')
    };
  });
  return out;
}
function saveCursors(){ return storageSet('cursors', state.cursors); }

/* 올린 파일을 쓸 수 있는 모양으로 바꿉니다.
   · PNG·GIF 는 캔버스로 32px 까지 줄이고 **PNG 로** 내보냅니다(JPEG 는 투명을
     못 담아 커서 뒤에 흰 네모가 생깁니다).
   · CUR·ANI 는 브라우저가 <img> 로 그려주지 않아 캔버스에 올릴 수 없습니다 —
     줄이지 않고 그대로 담습니다. 크기는 원래 작게 만들어진 형식이라 괜찮습니다. */
function cursorFromFile(file){
  return new Promise((resolve, reject)=>{
    const name = (file.name || '').toLowerCase();
    const raw = /\.(cur|ani|ico)$/.test(name);
    const fr = new FileReader();
    fr.onerror = ()=> reject(new Error('읽지 못했어요'));
    fr.onload = ()=>{
      let url = String(fr.result || '');
      if(raw){
        /* **MIME 을 바로잡습니다.** .cur / .ani 는 운영체제가 종류를 모르는 일이
           많아 FileReader 가 `data:application/octet-stream;…` 로 만들어 주는데,
           그 주소를 cursor:url() 에 넣으면 브라우저가 그림으로 보지 않아 그냥
           무시합니다 — 올렸는데 아무 일도 안 일어나는 것처럼 보입니다.
           .cur 는 아이콘 꼴이라 image/x-icon 으로 바꿔 주면 크롬·엣지 모두
           그려 줍니다. .ani 는 제 MIME 을 붙여도 **그려 주지 않습니다**(아래 참고). */
        const cur = /\.(cur|ico)$/.test(name);
        url = url.replace(/^data:[^;]*;/, cur ? 'data:image/x-icon;'
                                              : 'data:application/x-navi-animation;');
        resolve({ src:url, name:file.name, animated:/\.ani$/.test(name) });
        return;
      }
      const im = new Image();
      im.onload = ()=>{
        const k = Math.min(1, CURSOR_MAX / Math.max(im.width, im.height, 1));
        const w = Math.max(1, Math.round(im.width * k));
        const h = Math.max(1, Math.round(im.height * k));
        const cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        const cx = cv.getContext('2d');
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(im, 0, 0, w, h);
        let outUrl;
        try{ outUrl = cv.toDataURL('image/png'); }catch(_){ outUrl = url; }
        cv.width = cv.height = 0;      // 아이폰 캔버스 한도 — 쓰고 바로 놓습니다
        resolve({ src:outUrl, name:file.name, animated:/\.gif$/.test(name) });
      };
      im.onerror = ()=> reject(new Error('그림으로 읽지 못했어요'));
      im.src = url;
    };
    fr.readAsDataURL(file);
  });
}

/* 커서 규칙을 한 장에 몰아 씁니다. 그림이 아직 안 왔으면(imgUrl 이 빈 글자)
   그 줄은 아예 쓰지 않습니다 — 빈 주소를 넣으면 선언이 무효가 됩니다. */
function applyCursors(){
  if(!cursorStyleEl){
    cursorStyleEl = document.createElement('style');
    cursorStyleEl.id = 'cursorStyle';
    document.head.appendChild(cursorStyleEl);
  }
  const cur = state.cursors || {};
  const lines = [];
  CURSOR_SLOTS.forEach(sl=>{
    const c = cur[sl.key];
    if(!c || !c.src) return;
    const u = imgUrl(c.src);
    if(!u) return;
    lines.push(CURSOR_SEL[sl.key] + '{cursor:url("' + u + '") ' + (c.x|0) + ' ' + (c.y|0)
               + ', ' + sl.fallback + ' !important;}');
  });
  cursorStyleEl.textContent = lines.join('\n');
}

function renderCursorPane(){
  const box = document.getElementById('curList');
  if(!box) return;
  box.innerHTML = '';
  const cur = state.cursors || {};
  CURSOR_SLOTS.forEach(sl=>{
    const c = cur[sl.key];
    const row = document.createElement('div');
    row.className = 'cur-row';
    row.innerHTML =
      '<span class="cur-prev"></span>' +
      '<span class="cur-txt"><span class="cur-name"></span><span class="cur-hint"></span></span>' +
      '<span class="cur-hot"><span class="wg-f-label">잡는 점</span>' +
        '<input type="number" class="cur-x" min="0" max="' + CURSOR_MAX + '" />' +
        '<input type="number" class="cur-y" min="0" max="' + CURSOR_MAX + '" /></span>' +
      '<span class="wg-row-ctl">' +
        '<button class="wg-chip cur-pick" type="button">파일</button>' +
        '<button class="wg-chip cur-code" type="button">코드</button>' +
        '<button class="wg-chip wg-c-del cur-clr" type="button">지우기</button>' +
      '</span>';
    row.querySelector('.cur-name').textContent = sl.name;
    row.querySelector('.cur-hint').textContent = sl.hint;
    const prev = row.querySelector('.cur-prev');
    if(c && c.src){
      const u = imgUrl(c.src);
      if(u){
        const im = document.createElement('img');
        im.src = u; im.alt = '';
        prev.appendChild(im);
      }
      whenImgArrives(c.src, prev, ()=>{ renderCursorPane(); applyCursors(); });
    }else{
      prev.classList.add('cur-prev-empty');
      prev.textContent = '없음';
    }
    const xs = row.querySelector('.cur-x'), ys = row.querySelector('.cur-y');
    xs.value = c ? (c.x | 0) : 0;
    ys.value = c ? (c.y | 0) : 0;
    xs.disabled = ys.disabled = !c;
    const hot = ()=>{
      const o = (state.cursors || {})[sl.key];
      if(!o) return;
      o.x = Math.max(0, Math.min(CURSOR_MAX, Number(xs.value) || 0));
      o.y = Math.max(0, Math.min(CURSOR_MAX, Number(ys.value) || 0));
      applyCursors();
      if(isLoggedIn) saveCursors();
    };
    xs.addEventListener('change', hot);
    ys.addEventListener('change', hot);
    row.querySelector('.cur-pick').addEventListener('click', ()=> cursorAsk(sl.key));
    row.querySelector('.cur-code').addEventListener('click', ()=> cursorToggleCode(sl.key, row));
    row.querySelector('.cur-clr').addEventListener('click', ()=>{
      if(!state.cursors) state.cursors = normalizeCursors(null);
      state.cursors[sl.key] = null;
      applyCursors(); renderCursorPane();
      if(isLoggedIn) saveCursors();
    });
    box.appendChild(row);
    if(cursorCodeOpen === sl.key) cursorBuildCode(sl.key, row);
  });
}

/* ---- 코드로 넣기 ----
   돌아다니는 커서 코드는 거의 다 이런 모양입니다:
       <style> body, a:hover { cursor: url('…png'), auto; } </style>
   그래서 **붙여넣은 글에서 `cursor:url(…)` 을 찾아** 그 주소와 잡는 점을 이 자리에
   담습니다. CSS 를 통째로 끼워 넣지 않는 까닭: 그러면 남의 선택자와 이 사이트의
   네 자리 규칙이 서로를 덮어써서, 어느 쪽이 이겼는지 알 수 없게 됩니다.
   주소만 적어 넣어도 받습니다(한 줄짜리 그림 주소). */
let cursorCodeOpen = null;
function cursorToggleCode(key, row){
  const open = (cursorCodeOpen === key);
  document.querySelectorAll('.cur-code-box').forEach(n=> n.remove());
  document.querySelectorAll('.cur-row').forEach(n=> n.classList.remove('cur-row-open'));
  cursorCodeOpen = open ? null : key;
  if(!open) cursorBuildCode(key, row);
}
function cursorBuildCode(key, row){
  row.classList.add('cur-row-open');
  const box = document.createElement('div');
  box.className = 'cur-code-box';
  box.innerHTML =
    '<div class="wg-f"><span class="wg-f-label">HTML</span>' +
      '<textarea class="cur-html" rows="4" spellcheck="false" ' +
      'placeholder="&lt;style&gt; body{ cursor:url(\'…png\'), auto; } &lt;/style&gt;"></textarea></div>' +
    '<div class="wg-f"><span class="wg-f-label">CSS</span>' +
      '<textarea class="cur-css" rows="4" spellcheck="false" ' +
      'placeholder="cursor: url(\'https://…/cursor.png\') 0 0, auto;"></textarea></div>' +
    '<p class="cur-code-warn"></p>' +
    '<div class="wg-add-row">' +
      '<button class="btn-ghost" type="button" data-cc="cancel">닫기</button>' +
      '<button class="btn-primary" type="button" data-cc="save">적용</button>' +
    '</div>';
  const warn = box.querySelector('.cur-code-warn');
  box.querySelectorAll('textarea').forEach(t=>{
    t.addEventListener('click', (e)=> e.stopPropagation());
    t.addEventListener('keydown', (e)=> e.stopPropagation());
  });
  box.addEventListener('click', (e)=> e.stopPropagation());
  box.querySelector('[data-cc="cancel"]').addEventListener('click', ()=>{
    cursorCodeOpen = null; renderCursorPane();
  });
  box.querySelector('[data-cc="save"]').addEventListener('click', ()=>{
    const code = (box.querySelector('.cur-html').value || '') + '\n'
               + (box.querySelector('.cur-css').value || '');
    const got = cursorFromCode(code);
    if(!got){
      warn.textContent = '그림 주소를 못 찾았어요. cursor:url(…) 이 들어간 코드나 그림 주소를 넣어주세요.';
      return;
    }
    if(!state.cursors) state.cursors = normalizeCursors(null);
    state.cursors[key] = { src:got.src, x:got.x, y:got.y, name:got.name };
    cursorCodeOpen = null;
    applyCursors(); renderCursorPane();
    if(isLoggedIn) saveCursors();
  });
  row.appendChild(box);
}
/* 붙여넣은 글에서 그림 주소와 잡는 점을 꺼냅니다.
   `cursor: url("x.png") 4 2, auto` 와 맨 주소 한 줄, 둘 다 받습니다. */
function cursorFromCode(code){
  const txt = String(code || '');
  let m = /cursor\s*:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)(?:\s+(-?\d+)\s+(-?\d+))?/i.exec(txt);
  if(m){
    return {
      src: m[1].trim(),
      x: Math.max(0, Math.min(CURSOR_MAX, parseInt(m[2] || '0', 10) || 0)),
      y: Math.max(0, Math.min(CURSOR_MAX, parseInt(m[3] || '0', 10) || 0)),
      name: '코드'
    };
  }
  m = /(https?:\/\/[^\s'"<>()]+\.(?:png|gif|cur|ico|svg|webp))/i.exec(txt);
  if(m) return { src:m[1], x:0, y:0, name:'코드' };
  m = /(data:image\/[a-z.+-]+;base64,[A-Za-z0-9+/=]+)/i.exec(txt);
  if(m) return { src:m[1], x:0, y:0, name:'코드' };
  return null;
}

let cursorPickSlot = null;
function cursorAsk(slot){
  const pick = document.getElementById('curFilePick');
  if(!pick) return;
  cursorPickSlot = slot;
  pick.value = '';
  pick.click();
}
function initCursorPane(){
  const pick = document.getElementById('curFilePick');
  if(!pick) return;
  pick.addEventListener('change', async ()=>{
    const file = pick.files && pick.files[0];
    if(!file || !cursorPickSlot) return;
    const note = document.querySelector('.mg-pane[data-mgpane="cursor"] .mg-note');
    try{
      const got = await cursorFromFile(file);
      if(!state.cursors) state.cursors = normalizeCursors(null);
      state.cursors[cursorPickSlot] = { src:got.src, x:0, y:0, name:got.name };
      applyCursors(); renderCursorPane();
      if(isLoggedIn) saveCursors();
      if(got.animated && note){
        note.textContent = got.name + ' — 움직이는 커서는 크롬이 그려주지 않아서 기본 커서로 보여요.';
      }
    }catch(e){
      if(note) note.textContent = '그 파일은 쓰지 못했어요: ' + e.message;
    }
    cursorPickSlot = null;
  });
}

/* ---- 커서 이펙트 ----
   고르는 것 셋은 이 파일 안에서 그립니다. 직접 넣는 코드는 **격리된 칸**에서
   돌립니다 — 돌아다니는 스크립트들은 전부 `<script>` 라서, 페이지 안에서 그냥
   돌리면 로그인된 Firestore 쓰기 권한을 그대로 쥐게 됩니다. 투명한 전체화면
   iframe 에 넣고 마우스 자리만 넘겨 주면, 코드는 손대지 않고도 돌면서 바깥은
   건드리지 못합니다(HTML 상자와 같은 규칙: allow-same-origin 을 주지 않습니다). */
const FX_PRESETS = [
  { key:'none',    name:'없음',      hint:'기본' },
  { key:'trail',   name:'꼬리',      hint:'따라오는 점' },
  { key:'ripple',  name:'클릭 파동', hint:'누르면 퍼짐' },
  { key:'sparkle', name:'반짝이',    hint:'움직이면 반짝' }
];
const FX_KEYS = FX_PRESETS.map(f=> f.key);
function normalizeCursorFx(v){
  return {
    preset: FX_KEYS.includes(v && v.preset) ? v.preset : 'none',
    code: String((v && v.code) || '')
  };
}
function saveCursorFx(){ return storageSet('cursorFx', state.cursorFx); }

/* **폰에서는 이펙트를 아예 돌리지 않습니다.** 만들어 넣은 코드가 도는 거리(.fx-frame)는
   화면을 덮는 칸이라, 폰에서 스크롤 바로 굴리는 칸이 아예 움직이지 않았습니다
   (주인 지적). 어차피 이펙트는 마우스 자리를 따라가는 장식이니, 만지는 기기에서는
   생기지도 않게 말립니다 — 네모도, 거리도. 줄었다 다시 늘리면(onChange) 다시 컵니다. */
function fxAllowed(){
  return !isMobileWidth() && window.matchMedia('(hover:hover)').matches;
}

let fxLayer = null, fxCtx = null, fxBits = [], fxTimer = 0, fxFrame = null;
function fxCanvas(){
  if(fxLayer) return fxLayer;
  fxLayer = document.createElement('canvas');
  fxLayer.className = 'fx-layer';
  document.body.appendChild(fxLayer);
  fxCtx = fxLayer.getContext('2d');
  const fit = ()=>{
    const r = Math.min(window.devicePixelRatio || 1, 2);
    fxLayer.width = Math.round(window.innerWidth * r);
    fxLayer.height = Math.round(window.innerHeight * r);
    fxCtx.setTransform(r, 0, 0, r, 0, 0);
  };
  fit();
  window.addEventListener('resize', fit);
  return fxLayer;
}
function fxStop(){
  clearTimeout(fxTimer); fxTimer = 0;
  fxBits = [];
  if(fxCtx && fxLayer) fxCtx.clearRect(0, 0, fxLayer.width, fxLayer.height);
  if(fxLayer) fxLayer.style.display = 'none';
}
/* **requestAnimationFrame 을 쓰지 않습니다** — 배경 탭에서는 한 장도 그리지 않아
   점이 화면에 박힌 채 남습니다. setTimeout 은 느려질 뿐 반드시 옵니다. */
function fxTick(){
  if(!fxBits.length){ fxTimer = 0; if(fxCtx && fxLayer) fxCtx.clearRect(0,0,fxLayer.width,fxLayer.height); return; }
  const w = window.innerWidth, h = window.innerHeight;
  fxCtx.clearRect(0, 0, w, h);
  const now = Date.now();
  for(let i = fxBits.length - 1; i >= 0; i--){
    const b = fxBits[i];
    const t = (now - b.t0) / b.life;
    if(t >= 1){ fxBits.splice(i, 1); continue; }
    fxCtx.globalAlpha = Math.max(0, 1 - t);
    if(b.kind === 'ripple'){
      fxCtx.beginPath();
      fxCtx.arc(b.x, b.y, 6 + t * 26, 0, Math.PI * 2);
      fxCtx.strokeStyle = b.c; fxCtx.lineWidth = 2;
      fxCtx.stroke();
    }else if(b.kind === 'sparkle'){
      const r = 5 * (1 - t);
      fxCtx.fillStyle = b.c;
      fxCtx.beginPath();
      fxCtx.moveTo(b.x, b.y - r * 2); fxCtx.lineTo(b.x + r * .6, b.y - r * .6);
      fxCtx.lineTo(b.x + r * 2, b.y);  fxCtx.lineTo(b.x + r * .6, b.y + r * .6);
      fxCtx.lineTo(b.x, b.y + r * 2);  fxCtx.lineTo(b.x - r * .6, b.y + r * .6);
      fxCtx.lineTo(b.x - r * 2, b.y);  fxCtx.lineTo(b.x - r * .6, b.y - r * .6);
      fxCtx.closePath(); fxCtx.fill();
    }else{
      fxCtx.fillStyle = b.c;
      fxCtx.beginPath();
      fxCtx.arc(b.x, b.y + t * 10, 4 * (1 - t) + 1, 0, Math.PI * 2);
      fxCtx.fill();
    }
  }
  fxCtx.globalAlpha = 1;
  fxTimer = setTimeout(fxTick, 24);
}
function fxAdd(kind, x, y){
  if(!fxAllowed()) return;
  fxCanvas().style.display = 'block';
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ef3921';
  fxBits.push({ kind, x, y, t0:Date.now(), life: kind === 'ripple' ? 520 : 620, c:accent });
  if(fxBits.length > 90) fxBits.splice(0, fxBits.length - 90);
  if(!fxTimer) fxTimer = setTimeout(fxTick, 16);
}
let fxLastMove = 0;
document.addEventListener('pointermove', (e)=>{
  const p = (state.cursorFx || {}).preset;
  if(p !== 'trail' && p !== 'sparkle') return;
  if(e.pointerType !== 'mouse') return;
  const now = Date.now();
  if(now - fxLastMove < (p === 'sparkle' ? 70 : 28)) return;
  fxLastMove = now;
  fxAdd(p === 'sparkle' ? 'sparkle' : 'trail', e.clientX, e.clientY);
}, { passive:true });
document.addEventListener('pointerdown', (e)=>{
  if((state.cursorFx || {}).preset !== 'ripple') return;
  if(e.pointerType !== 'mouse') return;
  fxAdd('ripple', e.clientX, e.clientY);
}, { passive:true, capture:true });

/* 직접 넣은 코드가 도는 격리 칸. 투명한 전체화면이고 마우스를 가로채지 않습니다
   (pointer-events:none). 바깥에서 자리를 postMessage 로 보내고, 프레임 안에서
   그 자리로 가짜 mousemove 를 다시 쏩니다 — 티스토리용 스크립트들이 보통
   document 의 mousemove 를 듣기 때문입니다. */
let fxFrameEl = null;
function fxCodeStop(){
  if(fxFrameEl){ fxFrameEl.remove(); fxFrameEl = null; }
}
function fxCodeStart(code){
  fxCodeStop();
  if(!code || !code.trim()) return;
  const body = code.replace(/<\/?script[^>]*>/gi, '');
  const f = document.createElement('iframe');
  f.className = 'fx-frame';
  f.setAttribute('sandbox', 'allow-scripts');     // allow-same-origin 은 주지 않습니다
  f.srcdoc = '<!doctype html><meta charset="utf-8">'
    + '<style>html,body{margin:0;height:100%;overflow:hidden;background:transparent;}</style>'
    + '<body><scr' + 'ipt>'
    + 'window.addEventListener("message",function(e){var d=e.data;'
    + 'if(!d||d.__fx!==1)return;'
    + 'var t=d.t==="down"?"mousedown":d.t==="up"?"mouseup":"mousemove";'
    + 'var ev=new MouseEvent(t,{clientX:d.x,clientY:d.y,bubbles:true,cancelable:true,view:window});'
    + 'document.dispatchEvent(ev);if(document.body)document.body.dispatchEvent(ev);});'
    + '<\/scr' + 'ipt><scr' + 'ipt>' + body + '<\/scr' + 'ipt>';
  document.body.appendChild(f);
  fxFrameEl = f;
}
function fxSend(t, x, y){
  if(!fxFrameEl || !fxFrameEl.contentWindow) return;
  if(!fxAllowed()) return;
  try{ fxFrameEl.contentWindow.postMessage({ __fx:1, t, x, y }, '*'); }catch(_){}
}
document.addEventListener('pointermove', (e)=> fxSend('move', e.clientX, e.clientY), { passive:true });
document.addEventListener('pointerdown', (e)=> fxSend('down', e.clientX, e.clientY), { passive:true, capture:true });
document.addEventListener('pointerup',   (e)=> fxSend('up',   e.clientX, e.clientY), { passive:true, capture:true });

function applyCursorFx(){
  const fx = state.cursorFx || { preset:'none', code:'' };
  const on = fxAllowed();
  if(fx.preset === 'none' || !on) fxStop();
  else fxCanvas().style.display = 'block';
  fxCodeStart(on ? fx.code : '');   /* 빈 코드는 거리를 거듬니다 */
}
function renderFxPane(){
  const box = document.getElementById('fxPicks');
  if(!box) return;
  const fx = state.cursorFx || { preset:'none', code:'' };
  box.innerHTML = '';
  FX_PRESETS.forEach(f=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fx-pick' + (fx.preset === f.key ? ' active' : '');
    b.innerHTML = '<span class="fx-pick-name"></span><span class="fx-pick-hint"></span>';
    b.querySelector('.fx-pick-name').textContent = f.name;
    b.querySelector('.fx-pick-hint').textContent = f.hint;
    b.addEventListener('click', ()=>{
      state.cursorFx = normalizeCursorFx({ preset:f.key, code:fx.code });
      applyCursorFx(); renderFxPane();
      if(isLoggedIn) saveCursorFx();
    });
    box.appendChild(b);
  });
  const ta = document.getElementById('fxCode');
  if(ta && document.activeElement !== ta) ta.value = fx.code || '';
}
function initFxPane(){
  const ta = document.getElementById('fxCode');
  const save = document.getElementById('fxCodeSave');
  const clr = document.getElementById('fxCodeClear');
  const pick = document.getElementById('fxFilePick');
  if(!save) return;
  save.addEventListener('click', ()=>{
    state.cursorFx = normalizeCursorFx({ preset:(state.cursorFx||{}).preset, code: ta.value || '' });
    applyCursorFx(); renderFxPane();
    if(isLoggedIn) saveCursorFx();
  });
  clr.addEventListener('click', ()=>{
    ta.value = '';
    state.cursorFx = normalizeCursorFx({ preset:(state.cursorFx||{}).preset, code:'' });
    applyCursorFx(); renderFxPane();
    if(isLoggedIn) saveCursorFx();
  });
  document.getElementById('fxCodeFile')?.addEventListener('click', ()=>{ pick.value = ''; pick.click(); });
  pick?.addEventListener('change', ()=>{
    const file = pick.files && pick.files[0];
    if(!file) return;
    if(file.size > 300000) return;
    const r = new FileReader();
    r.onload = ()=>{ ta.value = String(r.result || ''); ta.focus(); };
    r.readAsText(file);
  });
}

/* ---- 클릭 효과음 ----
   파일 앞의 빈 구간은 **올릴 때 자동으로 잽니다** — mp3 로 만들면 맨 앞에 여백이
   붙는데, 그만큼 건너뛰고 틀어야 손가락과 소리가 맞습니다. 예전에는 18ms 를
   손으로 박아 두었고, 소리를 바꾸면 다시 재야 했습니다. */
/* **모아 두고 고릅니다.** 예전에는 소리 하나만 담아서, 새로 올리면 앞 것이
   사라져 되돌릴 수가 없었습니다(주인 지시로 목록이 됐습니다).
   `cur` 가 비어 있으면 사이트에 딸린 기본 소리입니다 — 그 기본은 목록에 담지
   않습니다(파일이 저장소가 아니라 사이트에 있으니까요).
   **예전 모양(그냥 {src,skip,name})도 받아 줍니다** — 이미 올려 둔 소리가
   목록이 되면서 사라지면 안 되니, 첫 줄로 옮겨 담고 그것을 고른 것으로 둡니다. */
function normalizeClickSound(v){
  const vol = Math.max(0, Math.min(1, v && v.vol != null ? Number(v.vol) : 0.4));
  const list = [];
  const seen = new Set();
  const push = (o)=>{
    if(!o || !o.src) return null;
    const id = String(o.id || ('cs' + Date.now().toString(36) + Math.random().toString(36).slice(2,5)));
    if(seen.has(id)) return null;
    seen.add(id);
    list.push({
      id,
      name: String(o.name || '소리').slice(0, 40),
      src: String(o.src),
      skip: Math.max(0, Math.min(1, Number(o.skip) || 0))
    });
    return id;
  };
  let cur = '';
  if(v && Array.isArray(v.list)){
    v.list.forEach(push);
    cur = String(v.cur || '');
  }else if(v && v.src){
    cur = push({ src:v.src, name:v.name, skip:v.skip }) || '';
  }
  if(cur && !seen.has(cur)) cur = '';
  return { vol, cur, list };
}
function clickSoundCur(){
  const cs = state.clickSound || {};
  return (cs.list || []).find(x=> x.id === cs.cur) || null;
}
function saveClickSound(){ return storageSet('clickSound', state.clickSound); }
/* 첫 소리가 나기 시작하는 자리 — 봉우리의 2% 를 넘는 첫 표본입니다. */
function measureLeadSilence(buf){
  const ch = buf.getChannelData(0);
  let peak = 0;
  for(let i = 0; i < ch.length; i++){ const a = Math.abs(ch[i]); if(a > peak) peak = a; }
  if(peak <= 0) return 0;
  const gate = peak * 0.02;
  for(let i = 0; i < ch.length; i++){
    if(Math.abs(ch[i]) >= gate) return Math.max(0, i / buf.sampleRate - 0.002);
  }
  return 0;
}
function renderSoundPane(){
  const box = document.getElementById('sndList');
  if(!box) return;
  const cs = state.clickSound || normalizeClickSound(null);
  box.innerHTML = '';
  /* 기본 소리는 늘 첫 줄이고 지울 수 없습니다 */
  const rows = [{ id:'', name:'기본 소리', fixed:true }].concat(cs.list || []);
  rows.forEach(r=>{
    const on = (cs.cur || '') === r.id;
    const row = document.createElement('div');
    row.className = 'snd-row' + (on ? ' snd-on' : '');
    row.dataset.sndid = r.id;
    row.innerHTML =
      '<span class="snd-mark" aria-hidden="true"></span>' +
      '<span class="snd-name"></span>' +
      '<span class="snd-skip"></span>' +
      '<span class="wg-row-ctl">' +
        '<button class="wg-chip snd-try" type="button">들어보기</button>' +
        (on ? '<button class="wg-chip wg-chip-on" type="button" disabled>고름</button>'
            : '<button class="wg-chip snd-use" type="button">고르기</button>') +
        (r.fixed ? '' : '<button class="wg-chip wg-c-del snd-del" type="button">삭제</button>') +
      '</span>';
    row.querySelector('.snd-name').textContent = r.name;
    row.querySelector('.snd-skip').textContent = r.fixed
      ? '' : '앞 ' + Math.round((r.skip || 0) * 1000) + 'ms 건너뜀';
    row.querySelector('.snd-try').addEventListener('click', ()=> sndPreview(r.id));
    const use = row.querySelector('.snd-use');
    if(use) use.addEventListener('click', ()=>{
      state.clickSound.cur = r.id;
      clickSoundReset();
      renderSoundPane();
      if(isLoggedIn) saveClickSound();
    });
    const del = row.querySelector('.snd-del');
    if(del) del.addEventListener('click', async ()=>{
      if(!(await siteConfirm('‘' + r.name + '’ 소리를 목록에서 지울까요?'))) return;
      state.clickSound.list = (state.clickSound.list || []).filter(x=> x.id !== r.id);
      if(state.clickSound.cur === r.id) state.clickSound.cur = '';
      clickSoundReset();
      renderSoundPane();
      if(isLoggedIn) saveClickSound();
    });
    box.appendChild(row);
  });
  const vol = document.getElementById('sndVol');
  const n = document.getElementById('sndVolN');
  if(vol){ vol.value = Math.round(cs.vol * 100); n.textContent = String(Math.round(cs.vol * 100)); }
}

/* 고르지 않은 소리도 들어볼 수 있어야 고를 수 있습니다.
   **고른 것을 잠깐 바꿔치웠다 되돌리는 방법은 쓰지 않습니다** — 처음엔 그렇게
   했는데, 되돌리기 전(0.9초) 사이에 다른 걸 누르거나 칸을 다시 그리면 들어보기만
   했는데 고른 것이 바뀐 채로 남습니다. 여기서는 상태를 건드리지 않고 그 소리만
   따로 풀어서 한 번 틉니다. */
function sndPreview(id){
  const cs = state.clickSound || {};
  const item = id ? (cs.list || []).find(x=> x.id === id) : null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if(!AC) return;
  if(!clickCtx){ try{ clickCtx = new AC(); }catch(_){ return; } }
  if(clickCtx.state === 'suspended') clickCtx.resume().catch(()=>{});
  const skip = item ? (Number(item.skip) || 0) : CLICK_SOUND_SKIP;
  let bytes;
  if(item){
    const u = imgUrl(item.src);
    bytes = u ? fetch(u).then(r=> r.ok ? r.arrayBuffer() : null).catch(()=> null)
              : Promise.resolve(null);
  }else{
    bytes = clickBytes;
  }
  Promise.resolve(bytes)
    /* decodeAudioData 는 받은 바이트를 써 버립니다 — 늘 복사본을 줍니다 */
    .then(b=> b ? clickCtx.decodeAudioData(b.slice(0)) : null)
    .then(buf=>{
      if(!buf) return;
      const src = clickCtx.createBufferSource();
      src.buffer = buf;
      const gain = clickCtx.createGain();
      gain.gain.value = clickVolume();
      src.connect(gain).connect(clickCtx.destination);
      src.start(0, Math.min(skip, buf.duration));
    })
    .catch(()=>{});
}

function initSoundPane(){
  const pick = document.getElementById('sndFilePick');
  if(!pick) return;
  document.getElementById('sndPick').addEventListener('click', ()=>{ pick.value = ''; pick.click(); });
  const vol = document.getElementById('sndVol');
  vol.addEventListener('input', ()=>{
    const v = Number(vol.value) / 100;
    state.clickSound.vol = v;
    document.getElementById('sndVolN').textContent = String(Math.round(v * 100));
  });
  vol.addEventListener('change', ()=>{ if(isLoggedIn) saveClickSound(); });
  pick.addEventListener('change', async ()=>{
    const file = pick.files && pick.files[0];
    const note = document.getElementById('sndNote');
    if(!file) return;
    if(file.size > 400000){ if(note) note.textContent = '소리가 너무 커요 (400KB 까지).'; return; }
    try{
      const raw = await file.arrayBuffer();
      const AC = window.AudioContext || window.webkitAudioContext;
      const ctx = clickCtx || new AC();
      const decoded = await ctx.decodeAudioData(raw.slice(0));
      const skip = measureLeadSilence(decoded);
      const url = await new Promise((res, rej)=>{
        const fr = new FileReader();
        fr.onload = ()=> res(String(fr.result || ''));
        fr.onerror = ()=> rej(new Error('읽지 못했어요'));
        fr.readAsDataURL(file);
      });
      const id = 'cs' + Date.now().toString(36) + Math.random().toString(36).slice(2,5);
      if(!state.clickSound.list) state.clickSound.list = [];
      state.clickSound.list.push({ id, name:file.name, src:url, skip });
      state.clickSound.cur = id;              // 방금 더한 것을 바로 씁니다
      clickSoundReset();
      renderSoundPane();
      if(note) note.textContent = file.name + ' — 앞 빈 구간 ' + Math.round(skip * 1000) + 'ms 를 재서 건너뜁니다.';
      if(isLoggedIn) saveClickSound();
    }catch(e){
      if(note) note.textContent = '소리로 읽지 못했어요.';
    }
  });
}

/* ---- 사이드바 ---- */
const NAV_NAME_SLOTS = [
  { key:'home',    def:'Home'    },
  { key:'pair',    def:'Pair'    },
  { key:'oc',      def:'OC'      },
  { key:'archive', def:'Archive' },
  /* ARCHIVE 안쪽 탭 이름 — 사이드바 이름과 같은 자리(SETTING › SIDEBAR)에서 고칩니다
     (주인 결정: 추가는 필요 없고 이름만). sub 는 그 탭의 카테고리 id 입니다.
     목록에서 Archive 바로 아래에 한 단 들여 놓이도록 이 자리에 둡니다. */
  { key:'arc_review', def:'REVIEW', sub:'review' },
  { key:'arc_nai',    def:'PROMPT', sub:'nai' },
  { key:'arc_ooc',    def:'OOC',    sub:'ooc' },
  { key:'arc_etc',    def:'ETC',    sub:'etc' },
  { key:'portal',  def:'Portal'  }
];
const ARC_CAT_IDS = ['review', 'nai', 'ooc', 'etc'];
function normalizeNavNames(v){
  const out = {};
  NAV_NAME_SLOTS.forEach(sl=>{
    const t = String((v && v[sl.key]) || '').trim().slice(0, 16);
    out[sl.key] = t;          // 빈 글자 = 원래 이름을 씁니다
  });
  /* ARCHIVE 를 누르면 처음 보이는 탭 — 비어 있으면 REVIEW */
  out.archiveHome = (v && ARC_CAT_IDS.includes(v.archiveHome)) ? v.archiveHome : '';
  return out;
}
/* ARCHIVE 탭의 보이는 이름 — 바꾼 이름이 있으면 그것, 없으면 원래 이름 */
function arcCatLabel(cat){
  if(ARC_CAT_IDS.includes(cat)) return navName('arc_' + cat);
  return cat;   // (ARCHIVE_CAT_LABEL 은 더 아래 const 라 여기서 읽으면 TDZ 로 터질 수 있습니다)
}
function archiveHomeCat(){ return ((state.navNames || {}).archiveHome) || 'review'; }
function saveNavNames(){ return storageSet('navNames', state.navNames); }
/* 상단바 머리글 '메뉴 · 분류' — 가운뎃점 양옆을 넓게 띄웁니다(주인 요청: '—  ·  ETC').
   글자 사이의 빈칸으로는 폭을 고를 수 없어 점을 span 으로 두고 여백으로 띄웁니다. */
function setTopTitle(el, a, b){
  if(!el) return;
  el.innerHTML = escapeHtml(a) + '<span class="tb-dot">·</span>' + escapeHtml(b);
}
function navName(key){
  const sl = NAV_NAME_SLOTS.find(x=> x.key === key);
  if(!sl) return '';
  return ((state.navNames || {})[key] || '').trim() || sl.def;
}
/* 이름은 사이드바 단추와 각 화면의 머리글 양쪽에 쓰입니다 — 한 군데(navName)에서
   읽으므로 여기서 다시 그리면 둘 다 따라옵니다. */
function applyNavNames(){
  const set = (sel, text)=>{ const el = document.querySelector(sel); if(el) el.innerText = text; };
  set('.nav-item[data-view="home"]', navName('home'));
  set('.nav-item[data-view="pair"]', navName('pair'));
  set('.nav-item[data-view="oc"]', navName('oc'));
  set('.nav-item[data-view="archive"]', navName('archive'));
  set('#portalBtn', navName('portal'));
  ARC_CAT_IDS.forEach(c=>{
    set('#archiveSub .nav-sub-item[data-archivesub="' + c + '"]', arcCatLabel(c));
    const op = document.querySelector('#arcCategoryInput option[value="' + c + '"]');
    if(op) op.textContent = arcCatLabel(c);
  });
  if(typeof paintArcCrumb === 'function') safely('글쓰기 분류', paintArcCrumb);
  safely('PAIR 머리글', ()=> PAIR_CAT_NAV.title(catTitle(PAIR_CAT_NAV, currentPairFilter)));
  safely('OC 머리글', ()=> OC_CAT_NAV.title(catTitle(OC_CAT_NAV, currentOcFilter)));
  const at = document.getElementById('archiveTitle');
  setTopTitle(at, navName('archive'), arcCatLabel(currentArchiveCategory));
}
function renderSidebarPane(){
  const box = document.getElementById('navNameList');
  if(!box) return;
  box.innerHTML = '';
  NAV_NAME_SLOTS.forEach(sl=>{
    const row = document.createElement('div');
    /* ARCHIVE 안쪽 탭은 Archive 줄 아래 한 단 들여서 놓고, '처음' 단추로 ARCHIVE 를
       눌렀을 때 먼저 보일 탭을 고릅니다(주인 요청). */
    row.className = 'wg-row sb-row' + (sl.sub ? ' sb-sub' : '');
    row.innerHTML =
      '<span class="wg-row-name"></span>' +
      '<span class="wg-row-ctl">' +
        (sl.sub ? '<button type="button" class="wg-chip sb-home" title="ARCHIVE 를 누르면 이 탭부터">처음</button>' : '') +
        '<input type="text" class="wg-name-input sb-name" maxlength="16" /></span>';
    if(sl.sub){
      const home = row.querySelector('.sb-home');
      home.classList.toggle('wg-chip-on', archiveHomeCat() === sl.sub);
      home.addEventListener('click', ()=>{
        if(!state.navNames) state.navNames = normalizeNavNames(null);
        state.navNames.archiveHome = sl.sub;
        renderSidebarPane();
        if(isLoggedIn) saveNavNames();
      });
    }
    row.querySelector('.wg-row-name').textContent = sl.def;
    const inp = row.querySelector('.sb-name');
    inp.value = (state.navNames || {})[sl.key] || '';
    inp.placeholder = sl.def;
    const commit = ()=>{
      if(!state.navNames) state.navNames = normalizeNavNames(null);
      state.navNames[sl.key] = (inp.value || '').trim().slice(0, 16);
      applyNavNames();
      if(isLoggedIn) saveNavNames();
    };
    inp.addEventListener('change', commit);
    inp.addEventListener('keydown', (e)=>{
      e.stopPropagation();
      if(e.key === 'Enter'){ e.preventDefault(); inp.blur(); }
    });
    box.appendChild(row);
  });
  const btn = document.getElementById('sbStorage');
  if(btn){
    const on = state.showStorage !== false;
    btn.textContent = on ? '보임' : '숨김';
    btn.classList.toggle('wg-chip-on', on);
  }
}
function applyShowStorage(){
  document.body.classList.toggle('no-storage-meter', state.showStorage === false);
}
function initSidebarPane(){
  const btn = document.getElementById('sbStorage');
  if(!btn) return;
  btn.addEventListener('click', ()=>{
    state.showStorage = (state.showStorage === false);
    applyShowStorage(); renderSidebarPane();
    if(isLoggedIn) storageSet('showStorage', state.showStorage);
  });
}

/* ---- LOCK: 비밀 폴더 전역 비밀번호 ----
   저장되는 것은 hashPw 의 결과(해시)뿐입니다. 폴더마다 걸던 예전 방식과 같은
   해시 함수라, 예전 비밀번호를 그대로 다시 적으면 같은 값이 됩니다. */
function renderLockPane(){
  const st = document.getElementById('lockState');
  if(st){
    st.textContent = state.secretPw ? '정해져 있음' : '아직 없음';
    st.classList.toggle('on', !!state.secretPw);
  }
}
function initLockPane(){
  const p1 = document.getElementById('lockPw'), p2 = document.getElementById('lockPw2');
  const btn = document.getElementById('lockSave'), msg = document.getElementById('lockMsg');
  if(!p1 || !p2 || !btn || !msg) return;
  const say = (text, err)=>{ msg.textContent = text; msg.classList.toggle('err', !!err); };
  const save = async ()=>{
    if(!isLoggedIn) return;
    const a = p1.value, b = p2.value;
    if(!a){ say('새 비밀번호를 적어 주세요.', true); p1.focus(); return; }
    if(a !== b){ say('두 칸이 서로 달라요.', true); p2.select(); return; }
    btn.disabled = true;
    state.secretPw = await hashPw(a);
    await storageSet('secretPw', state.secretPw);
    btn.disabled = false;
    p1.value = ''; p2.value = '';
    renderLockPane();
    say('저장했어요. 이제 모든 비밀 폴더가 이 비밀번호로 열려요.');
  };
  btn.addEventListener('click', save);
  [p1, p2].forEach(el=> el.addEventListener('keydown', (e)=>{
    e.stopPropagation();
    if(e.key === 'Enter'){ e.preventDefault(); save(); }
  }));
}

/* ---- LOOK: 사이트 겉모습 ----
   목록 사진을 흑백으로 두었다가 마우스를 올리면 제 색이 드러나게 합니다 — HOME 의
   LOVE INTEREST 카드가 이미 그렇게 합니다. PAIR · OC · PROMPT 를 **따로** 켭니다
   (주인 요청: PAIR·OC 만 켜고 PROMPT 는 끄는 식). 마우스가 없는 기기(폰)에서는
   색을 되돌릴 방법이 없으므로 CSS 가 (hover:hover) 일 때만 겁니다.
   **여기 적지 않은 항목은 불러올 때마다 지워집니다** — normalize* 공통 지뢰. */
const LOOK_GRAY_KEYS = ['pair', 'oc', 'prompt', 'review'];
/* 글 본문의 줄간격(배수)·자간(px)·문단 간격(px). 기본값은 지금까지의 값 그대로라
   한 번도 건드리지 않으면 아무것도 달라지지 않습니다. 범위는 화면의 막대와 같습니다. */
const TEXT_DEFAULT = { lh:1.6, ls:0, gap:4, justify:false, hl:'fill', starItalic:true, cbFont:'pixel' };
const HL_STYLES = [ { key:'fill', name:'칠하기' }, { key:'under', name:'밑줄형' } ];
const TEXT_RANGE   = { lh:[1.2, 2.4], ls:[-1, 2], gap:[0, 20] };
function normalizeLookCfg(v){
  const g = (v && v.gray) || {};
  const gray = {};
  LOOK_GRAY_KEYS.forEach(k=>{ gray[k] = !!g[k]; });
  const t = (v && v.text) || {};
  const num = (x, key)=>{
    const n = parseFloat(x);
    return Number.isFinite(n) ? clamp(n, TEXT_RANGE[key][0], TEXT_RANGE[key][1]) : TEXT_DEFAULT[key];
  };
  /* **여기 적지 않은 항목은 불러올 때마다 지워집니다** — normalize* 공통 지뢰 */
  return { gray, text:{ lh:num(t.lh, 'lh'), ls:num(t.ls, 'ls'), gap:num(t.gap, 'gap'),
                        /* 양쪽 정렬 — 끈 것이 기본(지금까지처럼 왼쪽 맞춤) */
                        justify: !!t.justify,
                        /* 형광펜 모양 — fill 칠하기(기본) / under 글자 아래 절반만 */
                        hl: t.hl === 'under' ? 'under' : 'fill',
                        /* *글자* 를 기울일지 — 끄면 별표만 사라지고 글자는 바로 섭니다 */
                        starItalic: t.starItalic !== false,
                        /* 복사 칸 글꼴 — pixel 도트(Galmuri11, 기본) / plain 본문과 같은 Pretendard */
                        cbFont: t.cbFont === 'plain' ? 'plain' : 'pixel' },
           /* HOME 배너 — 장면(aquarium 수족관 / photo 사진), 그리기(ascii / halftone),
              배경 무늬(none / grid / scan). 처음엔 수족관 · 아스키 · 무늬 없음. */
           home: normalizeHomeScene(v && v.home) };
}
var HOME_SCENES = [ { key:'aquarium', name:'수족관' }, { key:'blackhole', name:'블랙홀' }, { key:'iris', name:'붓꽃' }, { key:'astronaut', name:'우주인' }, { key:'photo', name:'사진' } ];
/* 툰은 Three.js 로 그리는 3D — 지금은 수족관만 그 길이 있고, 다른 장면은 아스키로 그립니다 */
var HOME_STYLES = [ { key:'ascii', name:'아스키' }, { key:'halftone', name:'하프톤' }, { key:'toon', name:'툰' } ];
var HOME_BGS    = [ { key:'none', name:'없음' }, { key:'grid', name:'격자' }, { key:'scan', name:'스캔라인' } ];
/* 배너 비율 — 가로형(2.6:1) / 정방형(1:1, 위아래로 늘어남). 사진에도 적용됩니다. */
var HOME_SHAPES = [ { key:'wide', name:'가로형' }, { key:'square', name:'정방형' } ];
function normalizeHomeScene(h){
  h = h || {};
  const pick = (list, v)=> list.some(o=> o.key === v) ? v : list[0].key;
  return { scene: pick(HOME_SCENES, h.scene), style: pick(HOME_STYLES, h.style), bg: pick(HOME_BGS, h.bg),
           shape: pick(HOME_SHAPES, h.shape) };
}
/* 정방형이면 묶음이 세로로 길어져 패널을 넘을 수 있습니다. 넘을 때만 묶음 폭을 줄여
   높이에 맞추고(낫표가 두를 간격 HM_TRIM_GAP 까지 남겨서), 넘지 않으면 그대로 둡니다.
   묶음 안의 크기는 거의 다 폭 비례(cqw)라 높이도 폭에 비례하므로, 비율대로 한 번 줄이고
   남은 오차를 한 번 더 잡습니다. HOME 이 숨어 있으면(높이 0) 재지 않고, 보이게 될 때
   ResizeObserver 가 다시 부릅니다. */
function fitHomeBundle(){
  const hm = document.getElementById('homeBundle');
  if(!hm) return;
  const sq = lookCfg().home.shape === 'square';
  hm.classList.toggle('hm-square', sq);
  const page = hm.parentElement;
  if(page && !page._fitRo && window.ResizeObserver){
    page._fitRo = new ResizeObserver(()=> fitHomeBundle());
    page._fitRo.observe(page);
  }
  if(hm.style.width) hm.style.width = '';
  if(hm.closest('#dockSide')) return;          // 기둥 안에서는 기둥 폭을 그대로 씁니다
  if(!sq || !page || !page.clientHeight) return;
  const ps = getComputedStyle(page);
  const avail = page.clientHeight - parseFloat(ps.paddingTop) - parseFloat(ps.paddingBottom)
              - 2 * HM_TRIM_GAP / uiScale() - 4;
  if(avail <= 0) return;
  let h = hm.offsetHeight;
  if(h <= avail) return;
  let w = hm.offsetWidth * avail / h;
  hm.style.width = w.toFixed(1) + 'px';
  h = hm.offsetHeight;
  if(h > avail) hm.style.width = (w * avail / h).toFixed(1) + 'px';
}
/* SETTING › DISPLAY 의 'HOME 배너' 세 줄 — 형광펜 모양과 같은 고르개(.opt-pick) */
function renderHomeScenePicks(){
  const rows = [ ['dispHomeScene', 'scene', HOME_SCENES], ['dispHomeShape', 'shape', HOME_SHAPES],
                 ['dispHomeStyle', 'style', HOME_STYLES], ['dispHomeBg', 'bg', HOME_BGS] ];
  const cur = lookCfg().home;
  rows.forEach(([id, key, list])=>{
    const box = document.getElementById(id);
    if(!box) return;
    box.innerHTML = '';
    list.forEach(o=>{
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt-pick' + (cur[key] === o.key ? ' active' : '');
      b.textContent = o.name;
      b.addEventListener('click', ()=>{
        lookCfg().home[key] = o.key;
        applyLookCfg(); renderHomeScenePicks();
        if(isLoggedIn) storageSet('lookCfg', state.lookCfg);
      });
      box.appendChild(b);
    });
  });
  /* 사진을 고르면 그리기·배경 무늬는 쓰이지 않으므로 흐리게 둡니다 */
  document.querySelectorAll('.home-scene-sub').forEach(el=> el.classList.toggle('is-off', cur.scene === 'photo'));
  paintHomeScenePreview();
}
/* 오른쪽 미리보기 — 수족관은 고른 방식·무늬로 그린 한 장면, 사진은 지금 배너 사진.
   설정 장이 숨어 있을 때는 크기가 0 이라 그릴 수 없으므로, 보이게 되는 순간
   ResizeObserver 가 다시 부릅니다. */
function paintHomeScenePreview(){
  const box = document.querySelector('.home-scene-prev');
  if(!box) return;
  const cur = lookCfg().home;
  const cv = box.querySelector('.hsp-canvas'), ph = box.querySelector('.hsp-photo');
  box.classList.toggle('is-photo', cur.scene === 'photo');
  box.classList.toggle('is-square', cur.shape === 'square');
  if(cur.scene === 'photo'){
    const src = document.querySelector('#introBannerBox .adj-layer');
    const cs = src ? getComputedStyle(src) : null;
    ph.style.backgroundImage = cs ? cs.backgroundImage : '';
    ph.style.backgroundSize = cs ? cs.backgroundSize : 'cover';
    ph.style.backgroundPosition = cs ? cs.backgroundPosition : 'center';
  }else if(window.HomeScene && HomeScene.snapshot){
    HomeScene.snapshot(cv, cur);
  }
  if(!box._ro && window.ResizeObserver){
    box._ro = new ResizeObserver(()=> paintHomeScenePreview());
    box._ro.observe(box);
  }
}
function lookCfg(){
  if(!state.lookCfg) state.lookCfg = normalizeLookCfg(null);
  return state.lookCfg;
}
function applyLookCfg(){
  const g = lookCfg().gray;
  LOOK_GRAY_KEYS.forEach(k=> document.body.classList.toggle('gs-' + k, !!g[k]));
  /* 본문 간격은 CSS 변수 셋으로 넘깁니다 — 규칙 쪽은 var(--body-lh, 1.6) 처럼
     기본값을 품고 있어서 이 값이 아직 없어도 예전과 똑같이 보입니다. */
  const t = lookCfg().text;
  const root = document.documentElement;
  root.style.setProperty('--body-lh', String(t.lh));
  root.style.setProperty('--body-ls', t.ls + 'px');
  root.style.setProperty('--body-gap', t.gap + 'px');
  root.style.setProperty('--body-align', t.justify ? 'justify' : 'start');
  document.body.classList.toggle('hl-under', t.hl === 'under');
  document.body.classList.toggle('no-star-italic', t.starItalic === false);
  document.body.classList.toggle('cb-plain', t.cbFont === 'plain');
  fitHomeBundle();
  if(window.HomeScene && window.HomeScene.configure) window.HomeScene.configure(lookCfg().home);
}
/* ---- 형광펜 모양 ----
   저장된 형광펜은 <span style="background-color:…"> 입니다. '밑줄형'은 그 색을 글자
   아래 절반에만 깔아야 하는데, CSS 는 인라인 style 안의 색을 꺼내 쓸 수 없습니다.
   그래서 그릴 때 그 색을 --hl 변수로 옮겨 적어 두고(markHighlights), CSS 가 그
   변수로 아래 절반 띠를 그립니다. 저장된 글은 건드리지 않습니다 — 편집기에서
   꺼낼 때(editorHtml) 이 변수는 다시 지웁니다. 이미 칠해 둔 형광펜도 그대로
   새 모양을 따릅니다. */
function markHighlights(root){
  if(!root) return;
  root.querySelectorAll('[style*="background-color"]').forEach(el=>{
    const c = el.style.backgroundColor;
    if(c) el.style.setProperty('--hl', c);
  });
}
function renderHlPicks(){
  const box = document.getElementById('dispHlPicks');
  if(!box) return;
  const cur = lookCfg().text.hl;
  box.innerHTML = '';
  HL_STYLES.forEach(o=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opt-pick' + (cur === o.key ? ' active' : '');
    b.textContent = o.name;
    b.addEventListener('click', ()=>{
      lookCfg().text.hl = o.key;
      applyLookCfg(); renderHlPicks();
      if(isLoggedIn) storageSet('lookCfg', state.lookCfg);
    });
    box.appendChild(b);
  });
}
const fmtLh = (n)=> (Math.round(n * 100) / 100).toFixed(2).replace(/0$/, '');
function paintDispNums(){
  const t = lookCfg().text;
  const set = (id, s)=>{ const el = document.getElementById(id); if(el) el.textContent = s; };
  set('dispLhN', fmtLh(t.lh));
  set('dispLsN', (Math.round(t.ls * 10) / 10) + 'px');
  set('dispGapN', t.gap + 'px');
  const j = document.getElementById('dispJustify');
  if(j){
    j.textContent = t.justify ? '켬' : '끔';
    j.classList.toggle('wg-chip-on', !!t.justify);
  }
  const si = document.getElementById('dispStarItalic');
  if(si){
    si.textContent = t.starItalic !== false ? '켬' : '끔';
    si.classList.toggle('wg-chip-on', t.starItalic !== false);
  }
  const cf = document.getElementById('dispCbFont');
  if(cf) cf.textContent = t.cbFont === 'plain' ? '기본' : '도트';
}
function renderDispText(){
  const t = lookCfg().text;
  const v = (id, x)=>{ const el = document.getElementById(id); if(el) el.value = x; };
  v('dispLh', t.lh); v('dispLs', t.ls); v('dispGap', t.gap);
  paintDispNums();
  renderHlPicks();
  markHighlights(document.querySelector('.disp-prev'));
  const cbPrev = document.querySelector('.disp-prev-cb .copy-box');
  if(cbPrev) paintCbCount(cbPrev);   // 복사 칸 미리보기에도 글자 수
}
/* 막대를 미는 동안에는 화면만 바꾸고(input), 손을 떼면 저장합니다(change) —
   위젯 DESIGN 의 그림자 농도와 같은 방식입니다. */
function initDispText(){
  [['dispLh', 'lh'], ['dispLs', 'ls'], ['dispGap', 'gap']].forEach(([id, key])=>{
    const el = document.getElementById(id);
    if(!el) return;
    el.addEventListener('input', ()=>{
      lookCfg().text[key] = clamp(parseFloat(el.value) || 0, TEXT_RANGE[key][0], TEXT_RANGE[key][1]);
      applyLookCfg(); paintDispNums();
    });
    el.addEventListener('change', ()=>{ if(isLoggedIn) storageSet('lookCfg', state.lookCfg); });
  });
  document.getElementById('dispJustify')?.addEventListener('click', ()=>{
    lookCfg().text.justify = !lookCfg().text.justify;
    applyLookCfg(); paintDispNums();
    if(isLoggedIn) storageSet('lookCfg', state.lookCfg);
  });
  document.getElementById('dispStarItalic')?.addEventListener('click', ()=>{
    lookCfg().text.starItalic = lookCfg().text.starItalic === false;
    applyLookCfg(); paintDispNums();
    if(isLoggedIn) storageSet('lookCfg', state.lookCfg);
  });
  document.getElementById('dispCbFont')?.addEventListener('click', ()=>{
    lookCfg().text.cbFont = lookCfg().text.cbFont === 'plain' ? 'pixel' : 'plain';
    applyLookCfg(); paintDispNums();
    if(isLoggedIn) storageSet('lookCfg', state.lookCfg);
  });
  document.getElementById('dispReset')?.addEventListener('click', ()=>{
    /* 형광펜 모양·별표 기울임은 간격이 아니라서 '기본으로'가 건드리지 않습니다 */
    const hl = lookCfg().text.hl, starItalic = lookCfg().text.starItalic, cbFont = lookCfg().text.cbFont;
    lookCfg().text = Object.assign({}, TEXT_DEFAULT, { hl, starItalic, cbFont });
    applyLookCfg(); renderDispText();
    if(isLoggedIn) storageSet('lookCfg', state.lookCfg);
  });
}
initDispText();
function renderLookPane(){
  const box = document.getElementById('lookGray');
  if(!box) return;
  box.innerHTML = '';
  const label = { pair: navName('pair'), oc: navName('oc'), prompt: 'PROMPT', review: 'REVIEW' };
  LOOK_GRAY_KEYS.forEach(k=>{
    const on = !!lookCfg().gray[k];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wg-chip' + (on ? ' wg-chip-on' : '');
    b.textContent = label[k] + (on ? ' 흑백' : ' 컬러');
    b.title = on ? '마우스를 올리기 전에는 흑백' : '늘 제 색';
    b.addEventListener('click', ()=>{
      lookCfg().gray[k] = !lookCfg().gray[k];
      applyLookCfg(); renderLookPane();
      if(isLoggedIn) storageSet('lookCfg', state.lookCfg);
    });
    box.appendChild(b);
  });
  renderDispText();
  renderHomeScenePicks();
}

/* 설정 화면을 켤 때 장들을 한꺼번에 맞춥니다 */
function renderSettingPanes(){
  safely('커서 칸', renderCursorPane);
  safely('이펙트 칸', renderFxPane);
  safely('소리 칸', renderSoundPane);
  safely('사이드바 칸', renderSidebarPane);
  safely('잠금 칸', renderLockPane);
  safely('겉모습 칸', renderLookPane);
}
initCursorPane();
initFxPane();
initSoundPane();
initSidebarPane();
initLockPane();

/* ============================================================
   내장 위젯 — 디데이 · 최신글 · 단어사전
   ------------------------------------------------------------
   셋 다 위젯 목록(state.widgets)의 붙박이 칸이라 켜고 끄고, 순서를 바꾸고,
   팝업으로 띄울 수 있습니다. 내용은 저마다 제 저장 키에 담깁니다 —
   위젯 줄(widgets)에 같이 담으면 켜고 끌 때마다 사진까지 다시 쓰게 됩니다.
   ============================================================ */

/* ---- 디데이 ---- */
function normalizeDdays(list){
  if(!Array.isArray(list)) return [];
  return list.filter(x=> x && (x.date || x.name)).map(x=>({
    id: String(x.id || ('dd' + Date.now().toString(36) + Math.random().toString(36).slice(2,5))),
    name: String(x.name || '').slice(0, 30),
    date: String(x.date || '').slice(0, 10),     // YYYY-MM-DD
    note: String(x.note || '').slice(0, 60),
    /* 사진은 자리·배율까지 담습니다 — 글자 하나였던 예전 모양도 그대로 받습니다
       (normalizeImg 이 문자열을 {src,scale:100,x:50,y:50} 로 바꿔 줍니다). */
    photo: normalizeImg(x.photo)
  }));
}
function saveDdays(){ return storageSet('ddays', state.ddays); }

/* ---- 배너 겹모습 ----
   **담긴 디데이 전부에 같이 걸립니다**(주인 결정) — 옆으로 넘겨도 생김새가
   바뀜지 않아야 배너가 한 덩어리로 보입니다. 그래서 항목이 아니라 따로 둡니다.
     template  base 가운데 / t1 문장·날짜 왼위 + 디데이 오른아래 / t2 단색 바탕 + 동그라미 사진
     theme     dark 어두운 막·흰 글자 / light 흰 막·검은 글자 / free 직접 고릅니다
     showDate  시작 날짜(2026.05.21) 보이기. 템플릿1 은 항상 켭니다. */
const DD_TEMPLATES = [
  { key:'base', name:'기본' },
  { key:'t1',   name:'템플릿1' },
  { key:'t2',   name:'템플릿2' }
];
const DD_THEMES = [
  { key:'dark',  name:'어두움' },
  { key:'light', name:'밝음' },
  { key:'free',  name:'자유' }
];
function normalizeDdayCfg(v){
  const t = (v && String(v.template)) || 'base';
  const th = (v && String(v.theme)) || 'dark';
  const col = (x, dflt)=> /^#[0-9a-fA-F]{6}$/.test(String(x || '')) ? String(x).toLowerCase() : dflt;
  return {
    template: DD_TEMPLATES.some(x=> x.key === t) ? t : 'base',
    theme:    DD_THEMES.some(x=> x.key === th) ? th : 'dark',
    scrim:    col(v && v.scrim, '#000000'),
    text:     col(v && v.text,  '#ffffff'),
    bg:       col(v && v.bg,    '#f1f0ee'),
    showDate: !!(v && v.showDate)
  };
}
function saveDdayCfg(){ return storageSet('ddayCfg', state.ddayCfg); }
function ddayCfg(){
  if(!state.ddayCfg) state.ddayCfg = normalizeDdayCfg(null);
  return state.ddayCfg;
}
/* #rrggbb 를 rgba() 로. 색 고르개는 투명도를 못 주므로 짙은 정도는 여기서 정합니다 —
   어두움·밝음·자유가 같은 비율로 비칠어야 골라 가면서 눈에 뒤후려지지 않습니다. */
function ddHexRgba(hex, a){
  const n = parseInt(String(hex).slice(1), 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
const DD_SCRIM_A = .34;
/* 밝기 — 0(검정)~1(흰색). 사람 눈이 느끼는 밝기라 녹색에 가장 큰 못을 줍니다. */
function ddLum(hex){
  const n = parseInt(String(hex).slice(1), 16);
  return (0.299*((n>>16)&255) + 0.587*((n>>8)&255) + 0.114*(n&255)) / 255;
}
function ddLook(){
  const c = ddayCfg();
  /* **템플릿2 는 막이 없습니다** — 글자가 단색 바탕 위에 바로 않습니다. 그래서
     어두움/밝음 을 그대로 따르면 밝은 바탕에 흰 글자가 올라와 안 보입니다(실제로 그러였습니다).
     골라 둔 바탕의 밝기를 재서 검은 글자와 흰 글자 중 읽힐 쪽을 골라 줍니다.
     '자유'는 주인이 직접 고른 색이므로 손대지 않습니다. */
  if(c.template === 't2' && c.theme !== 'free'){
    return { scrim:'rgba(0,0,0,0)', text: ddLum(c.bg) > .62 ? '#1c1c1c' : '#ffffff',
             shadow:'none' };
  }
  if(c.template === 't2') return { scrim:'rgba(0,0,0,0)', text:c.text, shadow:'none' };
  if(c.theme === 'light') return { scrim:'rgba(255,255,255,.58)', text:'#1c1c1c',
                                   shadow:'0 1px 2px rgba(255,255,255,.55)' };
  if(c.theme === 'free')  return { scrim:ddHexRgba(c.scrim, DD_SCRIM_A), text:c.text,
                                   shadow:'0 1px 3px rgba(0,0,0,.35)' };
  return { scrim:'rgba(0,0,0,.34)', text:'#ffffff', shadow:'0 1px 3px rgba(0,0,0,.45)' };
}
/* 날짜는 2026-05-21 로 담겨 있고 2026.05.21 로 보여 줍니다 */
function ddDateText(v){
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
  return m ? (m[1] + '.' + m[2] + '.' + m[3]) : '';
}
function applyDdayCfg(){
  const wrap = document.getElementById('ddayWidget');
  if(!wrap) return;
  const c = ddayCfg();
  const look = ddLook();
  DD_TEMPLATES.forEach(t=> wrap.classList.toggle('dd-t-' + (t.key === 'base' ? 'base' : t.key.slice(1)),
                                                 c.template === t.key));
  /* 템플릿1 은 날짜가 줄의 일부라 항상 켭니다(주인 지시) */
  wrap.classList.toggle('dd-no-date', !(c.showDate || c.template === 't1'));
  const banner = document.getElementById('ddayBanner');
  if(!banner) return;
  banner.style.setProperty('--dd-scrim', look.scrim);
  banner.style.setProperty('--dd-text', look.text);
  banner.style.setProperty('--dd-shadow', look.shadow);
  banner.style.setProperty('--dd-bg', c.bg);
}
let ddayIdx = 0;      // 지금 보고 있는 것 — 기기마다 달라도 되는 값이라 담지 않습니다

/* 시작한 날을 1일로 셉니다(기념일 세는 방식). 앞날이면 D-n 입니다. */
function ddayText(dateStr){
  const t = Date.parse(dateStr + 'T00:00:00');
  if(!isFinite(t)) return '';
  const today = new Date();
  const d0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const diff = Math.round((d0 - t) / 86400000);
  if(diff >= 0) return 'D+' + (diff + 1);
  return 'D' + diff;
}
/* 사진 칸은 **한 번만** 세웁니다. 보고 있는 것이 바뀌면 getObj 가 다른 항목을
   돌려주고 paint() 가 다시 그립니다 — 칸을 매번 새로 만들면 두 번 눌러 맞추던
   중에 손에서 사라집니다. */
let ddayAdj = null;
function ddayCur(){ return (state.ddays || [])[ddayIdx] || null; }
function ensureDdayAdj(){
  if(ddayAdj) return ddayAdj;
  const box = document.getElementById('ddayPhoto');
  if(!box) return null;
  ddayAdj = createAdjustable(box,
    ()=> (ddayCur() ? ddayCur().photo : blankImg()),
    (v)=>{
      const it = ddayCur();
      if(!it) return;
      it.photo = v;
      if(isLoggedIn) saveDdays();
    },
    { canEdit: wgEditable });
  return ddayAdj;
}
function renderDday(){
  const wrap = document.getElementById('ddayWidget');
  if(!wrap) return;
  const list = state.ddays || [];
  wrap.classList.toggle('dday-empty', !list.length);
  if(ddayIdx >= list.length) ddayIdx = 0;
  const it = list[ddayIdx] || null;
  const cnt = document.getElementById('ddayCount');
  const note = document.getElementById('ddayNote');
  const dateEl = document.getElementById('ddayDate');
  applyDdayCfg();
  if(dateEl) dateEl.innerText = it ? ddDateText(it.date) : '';
  if(!it){
    cnt.innerText = isLoggedIn ? '디데이 없음' : '';
    note.innerText = isLoggedIn ? '위젯 목록의 ⚙ 에서 추가하세요' : '';
  }else{
    cnt.innerText = ddayText(it.date) || it.name || '';
    note.innerText = it.note || '';
  }
  const adj = ensureDdayAdj();
  if(adj) adj.paint();
  /* 하나뿐이면 넘길 곳이 없으니 화살표를 숨깁니다 */
  wrap.classList.toggle('dday-one', list.length <= 1);
}
/* 넘길 때 **이어 붙은 것처럼 미끄러집니다.** 나가는 장면과 들어오는 장면이 서로
   맞닿아 함께 움직이고, 투명해지는 일은 없습니다(주인 요청 — 한 겹만 썼을 때는
   빈 배경이 비쳐서 흐려졌다 생기는 것처럼 보였습니다).

   나가는 쪽은 **복제본**입니다. 진짜 칸에는 사진을 두 번 눌러 맞추는 장치가
   붙어 있어서, 그쪽을 복제하면 장치가 엉뚱한 복사본에 남습니다. 복제본은 보여
   주기만 하고 끝나면 치웁니다(테마곡 앨범아트가 넘어가는 방식과 같습니다).

   **setTimeout 으로 잇습니다** — 배경 탭에서는 animationend 가 오지 않아 장면이
   밖으로 나간 채 멈춥니다(이 저장소의 공통 규칙). */
const DDAY_SWIPE_MS = 330;
const DDAY_SWIPE_EASE = 'cubic-bezier(.22,1,.36,1)';
let ddaySwiping = false;
function ddayStep(d){
  const n = (state.ddays || []).length;
  if(n <= 1 || ddaySwiping) return;
  const banner = document.getElementById('ddayBanner');
  const slide = document.getElementById('ddaySlide');
  if(!banner || !slide){ ddayIdx = (ddayIdx + d + n) % n; renderDday(); return; }

  /* 지금 보이는 장면을 그대로 복제해 둡니다 — 이 복제본이 밖으로 나갑니다 */
  const ghost = slide.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.classList.add('dday-ghost');
  ghost.querySelectorAll('[id]').forEach(el=> el.removeAttribute('id'));
  banner.insertBefore(ghost, slide.nextSibling);

  ddaySwiping = true;
  ddayIdx = (ddayIdx + d + n) % n;
  renderDday();                       // 진짜 칸은 이미 다음 장면입니다

  /* 진짜 칸을 맞닿는 자리(바로 옆)에 세워 두고, 둘을 같은 거리만큼 함께 밉니다 */
  const from = d > 0 ? 100 : -100;
  slide.style.transition = 'none';
  slide.style.transform = 'translateX(' + from + '%)';
  void slide.offsetWidth;             // 그 자리에서 출발하도록 한 번 끊습니다
  const move = 'transform ' + DDAY_SWIPE_MS + 'ms ' + DDAY_SWIPE_EASE;
  slide.style.transition = move;
  ghost.style.transition = move;
  slide.style.transform = 'translateX(0)';
  ghost.style.transform = 'translateX(' + (-from) + '%)';

  setTimeout(()=>{
    ghost.remove();
    slide.style.transition = '';
    slide.style.transform = '';
    ddaySwiping = false;
  }, DDAY_SWIPE_MS + 30);
}
function renderDdayManage(){
  const box = document.getElementById('ddList');
  if(!box) return;
  box.innerHTML = '';
  (state.ddays || []).forEach(it=>{
    const row = document.createElement('div');
    row.className = 'dd-row';
    row.dataset.ddid = it.id;
    row.innerHTML =
      /* 순서 바꾸기 손잡이 — 위젯 목록의 :: 와 같은 모양·같은 방식(포인터로 끌기) */
      '<button class="wg-grip dd-grip" type="button" title="끌어서 순서 바꾸기"><span aria-hidden="true">::</span></button>' +
      /* 썸네일이 곧 사진 단추입니다(올리면 ＋) — 사진 단추를 따로 두지 않습니다 */
      '<button class="dd-thumb" type="button" title="사진 추가·변경"></button>' +
      '<span class="dd-fields">' +
        '<input type="text" class="dd-name" placeholder="이름" maxlength="30" />' +
        '<input type="date" class="dd-date" />' +
        '<button class="wg-chip wg-c-del dd-del" type="button">삭제</button>' +
        '<input type="text" class="dd-note" placeholder="한 줄" maxlength="60" />' +
      '</span>';
    const th = row.querySelector('.dd-thumb');
    const u = (it.photo && it.photo.src) ? imgUrl(it.photo.src) : '';
    if(u) th.style.backgroundImage = 'url("' + u + '")';
    const nm = row.querySelector('.dd-name'); nm.value = it.name;
    const dt = row.querySelector('.dd-date'); dt.value = it.date;
    const nt = row.querySelector('.dd-note'); nt.value = it.note;
    const commit = ()=>{
      it.name = nm.value.trim().slice(0, 30);
      it.date = dt.value;
      it.note = nt.value.trim().slice(0, 60);
      renderDday();
      if(isLoggedIn) saveDdays();
    };
    [nm, dt, nt].forEach(el=>{
      el.addEventListener('change', commit);
      el.addEventListener('keydown', (e)=> e.stopPropagation());
    });
    th.addEventListener('click', ()=> ddayPickPhoto(it));
    row.querySelector('.dd-del').addEventListener('click', async ()=>{
      if(!(await siteConfirm('이 디데이를 지울까요?'))) return;
      state.ddays = (state.ddays || []).filter(x=> x !== it);
      renderDdayManage(); renderDday();
      if(isLoggedIn) saveDdays();
    });
    ddBindReorder(row.querySelector('.dd-grip'), row, box);
    box.appendChild(row);
  });
  if(!(state.ddays || []).length){
    const n = document.createElement('p');
    n.className = 'mg-note';
    n.textContent = '아직 없어요. ＋ 추가로 만들어 주세요.';
    box.appendChild(n);
  }
}
/* 디데이 순서 바꾸기 — 위젯 목록(wgBindReorder)과 같은 포인터 방식입니다.
   끄는 동안에는 줄 하나만 옮기고(다시 그리지 않음), 놓을 때 화면의 차례를 그대로
   목록의 차례로 삼습니다. 배너가 넘기는 차례도 이 순서를 따릅니다.
   보고 있던 디데이는 자리가 바뀌어도 그대로 보이게 ddayIdx 를 따라 옮깁니다. */
function ddBindReorder(handle, row, box){
  if(!handle) return;
  handle.addEventListener('pointerdown', (e)=>{
    if(e.button !== 0) return;
    e.preventDefault();
    const startY = e.clientY;
    let moved = false;
    row.classList.add('dd-reordering');
    const move = (ev)=>{
      if(ev.pointerId !== e.pointerId) return;
      if(!moved && Math.abs(ev.clientY - startY) < 4) return;
      moved = true;
      const sibs = Array.from(box.querySelectorAll('.dd-row')).filter(n=> n !== row);
      let before = null;
      for(const n of sibs){
        const r = n.getBoundingClientRect();
        if(ev.clientY < r.top + r.height / 2){ before = n; break; }
      }
      const play = flipByKey(box, '.dd-row', 'ddid');
      if(before) box.insertBefore(row, before); else box.appendChild(row);
      play();
    };
    const up = ()=>{
      window.removeEventListener('pointermove', move, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      row.classList.remove('dd-reordering');
      if(!moved) return;
      const order = Array.from(box.querySelectorAll('.dd-row')).map(n=> n.dataset.ddid);
      const list = state.ddays || [];
      const next = order.map(id=> list.find(x=> x.id === id)).filter(Boolean);
      if(next.length !== list.length){ renderDdayManage(); return; }
      const cur = list[ddayIdx];
      state.ddays = next;
      const at = cur ? next.indexOf(cur) : -1;
      if(at >= 0) ddayIdx = at;
      renderDday();
      if(isLoggedIn) saveDdays();
    };
    window.addEventListener('pointermove', move, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
  });
}
async function ddayPickPhoto(it){
  /* pickImageFile 은 고른 그림의 주소를 돌려줍니다(부르는 쪽에 넘기지 않습니다) */
  const url = await pickImageFile();
  if(!url) return;
  it.photo = normalizeImg(url);
  renderDdayManage(); renderDday();
  if(isLoggedIn) saveDdays();
}
/* 위젯 목록의 ⚙ 가 부릅니다 — 예전에는 배너 위의 ✎ 였습니다 */
function openDdayManage(){
  renderDdayCfgPane();
  renderDdayManage();
  openModal('modalDday');
}
/* 겹모습 칸 — 템플릿·색·날짜. 쓸데가 없는 줄은 감춥니다
   (자유 색은 '자유'일 때만, 배경색은 템플릿2 일 때만 — 단색 바탕은 그때뿐입니다). */
function renderDdayCfgPane(){
  const tplBox = document.getElementById('ddTplPicks');
  if(!tplBox) return;
  const c = ddayCfg();
  const commit = ()=>{
    renderDday(); renderDdayCfgPane();
    if(isLoggedIn) saveDdayCfg();
  };
  const picks = (box, list, cur, set)=>{
    box.innerHTML = '';
    list.forEach(o=>{
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt-pick' + (cur === o.key ? ' active' : '');
      b.textContent = o.name;
      b.addEventListener('click', ()=>{ set(o.key); commit(); });
      box.appendChild(b);
    });
  };
  /* 템플릿은 **모양을 그려 보입니다** — 이름만 써 두면 눌러 보기 전에는 무엇이 어디 놓이는지
     알 길이 없습니다(주인 지시). 진짜 위젯을 복제하지 않고 선과 네모로만 짓는 것은,
     사진과 글자가 들어가면 정작 비교해야 할 '자리'가 안 보이기 때문입니다. */
  tplBox.className = 'dd-tpls';
  tplBox.innerHTML = '';
  DD_TEMPLATES.forEach(t=>{
    const key = (t.key === 'base') ? 'base' : t.key.slice(1);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dd-tpl' + (c.template === t.key ? ' active' : '');
    b.innerHTML =
      '<span class="dd-tpl-box dd-tpl-' + key + '">' +
        '<span class="dd-tpl-d">D+00</span>' +
        '<span class="dd-tpl-n"></span>' +
        '<span class="dd-tpl-t"></span>' +
        (t.key === 't2' ? '<span class="dd-tpl-c"></span>' : '') +
      '</span><span class="dd-tpl-name"></span>';
    b.querySelector('.dd-tpl-name').textContent = t.name;
    b.addEventListener('click', ()=>{ c.template = t.key; commit(); });
    tplBox.appendChild(b);
  });
  picks(document.getElementById('ddThemePicks'), DD_THEMES, c.theme, (k)=>{ c.theme = k; });

  document.getElementById('ddFreeRow').classList.toggle('dd-hide', c.theme !== 'free');
  document.getElementById('ddBgRow').classList.toggle('dd-hide', c.template !== 't2');

  const bind = (id, get, set)=>{
    const el = document.getElementById(id);
    if(!el) return;
    el.value = get();
    if(el._ddBound) return;
    el._ddBound = true;
    el.addEventListener('input', ()=>{ set(el.value); renderDday(); });
    el.addEventListener('change', ()=>{ set(el.value); commit(); });
  };
  bind('ddScrimCol', ()=> c.scrim, (v)=>{ ddayCfg().scrim = v; });
  bind('ddTextCol',  ()=> c.text,  (v)=>{ ddayCfg().text  = v; });
  bind('ddBgCol',    ()=> c.bg,    (v)=>{ ddayCfg().bg    = v; });

  const chip = document.getElementById('ddDateChip');
  const forced = (c.template === 't1');
  chip.textContent = (c.showDate || forced) ? '보임' : '숨김';
  chip.classList.toggle('wg-chip-on', c.showDate || forced);
  chip.disabled = forced;
  chip.title = forced ? '템플릿1 은 날짜가 줄의 일부입니다' : '';
  if(!chip._ddBound){
    chip._ddBound = true;
    chip.addEventListener('click', ()=>{
      if(chip.disabled) return;
      ddayCfg().showDate = !ddayCfg().showDate;
      commit();
    });
  }
}
function initDday(){
  const prev = document.getElementById('ddayPrev');
  if(!prev) return;
  prev.addEventListener('click', (e)=>{ e.stopPropagation(); ddayStep(-1); });
  document.getElementById('ddayNext').addEventListener('click', (e)=>{ e.stopPropagation(); ddayStep(1); });
  document.getElementById('ddAdd').addEventListener('click', ()=>{
    const d = new Date();
    const iso = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    if(!state.ddays) state.ddays = [];
    state.ddays.push({ id:'dd' + Date.now().toString(36), name:'', date:iso, note:'', photo:blankImg() });
    renderDdayManage(); renderDday();
    if(isLoggedIn) saveDdays();
  });
}

/* ---- 최신글 ----
   어느 목록에서 가져올지 고릅니다. PAIR 의 LOG 도 하나의 갈래입니다 —
   LOG 글은 PAIR·OC 글 **안에** 들어 있어서, 누를 때 그 글을 먼저 열고
   그 위에 LOG 글을 띄웁니다. */
const RECENT_SOURCES = [
  { key:'all',     name:'전체' },
  { key:'pair',    name:'PAIR' },
  { key:'oc',      name:'OC' },
  { key:'archive', name:'ARCHIVE' },
  { key:'log',     name:'LOG' }
];
/* 제목 앞에 붙일 수 있는 표시. 첫 것이 기본입니다. */
const RECENT_BULLETS = ['▪', '✦', '♥', '❥', '•', '◦', '▸', '◈', '⋄'];
const RECENT_ROWS = [
  { key:'two', name:'두 줄로' },
  { key:'one', name:'한 줄로' }
];
function normalizeRecentCfg(v){
  const key = RECENT_SOURCES.some(s=> s.key === (v && v.source)) ? v.source : 'all';
  const n = Math.max(1, Math.min(20, parseInt((v && v.count) || 5, 10) || 5));
  /* **여기서 옮겨 주지 않으면 불러올 때마다 지워집니다** — 이 파일의 normalize* 공통 지뢰. */
  return {
    source: key,
    count: n,
    rows: (v && v.rows === 'one') ? 'one' : 'two',
    bulletOn: !!(v && v.bulletOn),
    bullet: RECENT_BULLETS.includes(v && v.bullet) ? v.bullet : RECENT_BULLETS[0]
  };
}
function saveRecentCfg(){ return storageSet('recentCfg', state.recentCfg); }

/* 한 줄로 쓸 수 있게 갈래마다 같은 모양으로 모읍니다 */
function recentItems(){
  const out = [];
  const cfg = state.recentCfg || normalizeRecentCfg(null);
  const want = cfg.source;
  const add = (o)=> out.push(o);
  if(want === 'all' || want === 'pair'){
    (state.pairPosts || []).forEach(p=> add({
      kind:'pair', id:p.id, title:(p.title || '').trim() || '새 페어',
      sub:navName('pair'), when:Number(p.id) || 0
    }));
  }
  if(want === 'all' || want === 'oc'){
    (state.ocPosts || []).forEach(o=> add({
      kind:'oc', id:o.id, title:(o.title || '').trim() || '새 캐릭터',
      sub:navName('oc'), when:Number(o.id) || 0
    }));
  }
  if(want === 'all' || want === 'archive'){
    (state.archive || []).forEach(a=> add({
      kind:'archive', id:a.id, title:(a.title || '').trim() || '제목 없음',
      /* 하위 분류까지 적습니다 — ARCHIVE 한 덩어리로만 보이면 어느 쪽 글인지
         알 수 없습니다(주인 지적). 폴더까지는 내려가지 않습니다. */
      sub: navName('archive') + ' · ' + arcCatLabel(a.category || ''),
      when:Number(a.id) || 0
    }));
  }
  if(want === 'all' || want === 'log'){
    const sweep = (posts, host)=>{
      (posts || []).forEach(p=>{
        (p.log || []).forEach(e=> add({
          kind:'log', id:e.id, postId:p.id, host,
          title:(e.title || '').trim() || '제목 없음',
          sub:'LOG · ' + ((p.title || '').trim() || '이름 없음'),
          when:Number(e.id) || 0
        }));
      });
    };
    sweep(state.pairPosts, 'pair');
    sweep(state.ocPosts, 'oc');
  }
  /* id 가 만든 때(Date.now)라 그것이 곧 '새 것' 입니다 — 담긴 차례는
     옮기고 다시 쓰면서 흐트러져 있어 믿을 수 없습니다(byNewest 와 같은 까닭). */
  out.sort((a, b)=> b.when - a.when);
  return out.slice(0, cfg.count);
}
function recentGo(it){
  if(it.kind === 'archive'){
    const item = (state.archive || []).find(x=> x.id === it.id);
    if(!item) return;
    openArchiveCategory(item.category || 'ooc');
    openArcView(item);
    return;
  }
  if(it.kind === 'pair'){ openPairDetail(it.id); return; }
  if(it.kind === 'oc'){ openOcDetail(it.id); return; }
  if(it.kind === 'log'){
    const posts = it.host === 'oc' ? state.ocPosts : state.pairPosts;
    const post = (posts || []).find(x=> x.id === it.postId);
    if(!post) return;
    if(it.host === 'oc') openOcDetail(it.postId); else openPairDetail(it.postId);
    const entry = (post.log || []).find(e=> e.id === it.id);
    if(!entry) return;
    /* 글 화면은 LOG 칸 위에 덮이므로, 뒤로 나왔을 때 LOG 장이 보이도록
       먼저 그 장으로 옮겨 둡니다. */
    try{ if(it.host === 'oc') setOcPage(2, false); else setPdPage(2, false); }catch(_){}
    openLogView(entry);
  }
}
function renderRecent(){
  const box = document.getElementById('rcList');
  if(!box) return;
  const items = recentItems();
  box.innerHTML = '';
  if(!items.length){
    const n = document.createElement('div');
    n.className = 'rc-none';
    n.textContent = '아직 글이 없어요.';
    box.appendChild(n);
    return;
  }
  const cfg = state.recentCfg || normalizeRecentCfg(null);
  items.forEach(it=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rc-item' + (cfg.rows === 'one' ? ' rc-one' : '');
    b.innerHTML = '<span class="rc-line">'
      + (cfg.bulletOn ? '<span class="rc-bul"></span>' : '')
      + '<span class="rc-item-title"></span></span>'
      + '<span class="rc-item-sub"></span>';
    if(cfg.bulletOn) b.querySelector('.rc-bul').textContent = cfg.bullet;
    b.querySelector('.rc-item-title').textContent = it.title;
    b.querySelector('.rc-item-sub').textContent = it.sub;
    b.addEventListener('click', ()=> recentGo(it));
    box.appendChild(b);
  });
}
/* 위젯 목록의 ⚙ 가 부릅니다 */
function openRecentOpt(){
  const sel = document.getElementById('rcSource');
  if(!sel) return;
  const cfg = state.recentCfg || normalizeRecentCfg(null);
  sel.value = cfg.source;
  if(sel._pdd) sel._pdd.sync();
  document.getElementById('rcCount').value = cfg.count;
  renderRecentOpt();
  openModal('modalRecent');
}
/* 보기(한 줄/두 줄)와 앞머리 — 고르면 그 자리에서 위젯이 바뀝니다 */
function renderRecentOpt(){
  const rowsBox = document.getElementById('rcRowsPicks');
  if(!rowsBox) return;
  const cfg = state.recentCfg || normalizeRecentCfg(null);
  state.recentCfg = cfg;
  const commit = ()=>{
    renderRecent(); renderRecentOpt();
    if(isLoggedIn) saveRecentCfg();
  };
  rowsBox.innerHTML = '';
  RECENT_ROWS.forEach(o=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opt-pick' + (cfg.rows === o.key ? ' active' : '');
    b.textContent = o.name;
    b.addEventListener('click', ()=>{ cfg.rows = o.key; commit(); });
    rowsBox.appendChild(b);
  });

  const chip = document.getElementById('rcBulChip');
  chip.textContent = cfg.bulletOn ? '켬' : '끔';
  chip.classList.toggle('wg-chip-on', cfg.bulletOn);
  if(!chip._rcBound){
    chip._rcBound = true;
    chip.addEventListener('click', ()=>{
      state.recentCfg.bulletOn = !state.recentCfg.bulletOn;
      commit();
    });
  }
  const bulBox = document.getElementById('rcBulPicks');
  bulBox.innerHTML = '';
  RECENT_BULLETS.forEach(mk=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'opt-pick' + (cfg.bullet === mk ? ' active' : '');
    b.textContent = mk;
    b.disabled = !cfg.bulletOn;
    b.addEventListener('click', ()=>{ state.recentCfg.bullet = mk; commit(); });
    bulBox.appendChild(b);
  });
  bulBox.style.opacity = cfg.bulletOn ? '' : '.4';
}
function initRecent(){
  const sel = document.getElementById('rcSource');
  if(!sel) return;
  RECENT_SOURCES.forEach(s=>{
    const o = document.createElement('option');
    o.value = s.key; o.textContent = s.name;
    sel.appendChild(o);
  });
  /* **그려서 달아야 보입니다.** .pick-dd-src 는 `display:none` 이라, 이 한 줄이
     없으면 '어디서' 라벨만 있고 고르개가 통째로 안 보입니다 — 만들다 만 것처럼
     보였던 까닭입니다(주인 지적). 사이트의 다른 고르개와 같은 장치입니다. */
  bindPickDD(sel);
  /* **지금 담긴 것 위에 고친 둘만 엊습니다.** 예전에는 source 와 count 만 담아
     새로 만들었는데, 그러면 normalizeRecentCfg 가 나머지를 기본값으로 채워
     보기(한 줄/두 줄)와 앞머리가 통째로 되돌려졌습니다 — 글 수만 바꿨는데
     줄이 두 줄로 돌아가고 앞머리가 꺼졌던 까닭입니다(주인 지적).
     **normalize* 를 부를 때는 항상 전체를 넘길 것** — 이 파일의 공통 지뢰입니다. */
  const commit = ()=>{
    state.recentCfg = normalizeRecentCfg(Object.assign({}, state.recentCfg, {
      source: sel.value,
      count: document.getElementById('rcCount').value
    }));
    renderRecent();
    if(typeof renderRecentOpt === 'function') renderRecentOpt();
    if(isLoggedIn) saveRecentCfg();
  };
  sel.addEventListener('change', commit);
  document.getElementById('rcCount').addEventListener('change', commit);
}

/* ---- 단어사전 ----
   사전 한 쪽의 모양을 그대로 씁니다. 편집 모드에서는 글자 자리가 그 자리에서
   고쳐 쓰는 칸이 됩니다(창을 띄우지 않습니다) — 사이트의 다른 글자들과 같은
   방식입니다. 담는 것은 글자뿐이고, 사진만 창고로 빠져나갑니다. */
const DICT_POS = ['명사', '대명사', '수사', '동사', '형용사', '관형사', '부사', '조사', '감탄사'];
function normalizeDictWord(v){
  const means = Array.isArray(v && v.means)
    ? v.means.map(x=> String(x || '').slice(0, 300)).filter(x=> x !== null)
    : [];
  return {
    word:  String((v && v.word)  || '').slice(0, 40),
    hanja: String((v && v.hanja) || '').slice(0, 40),
    pron:  String((v && v.pron)  || '').slice(0, 40),
    pos:   Array.isArray(v && v.pos) ? v.pos.filter(x=> DICT_POS.includes(x)) : [],
    means: means.length ? means : [''],
    ex:    String((v && v.ex)    || '').slice(0, 300),
    photo: normalizeImg(v && v.photo),
    /* 이 장의 사진을 감출지 — 위젯 목록의 ⚙ 에서 장마다 고릅니다(주인 요청).
       감춰도 사진은 지우지 않습니다. **여기서 옮겨 주지 않으면 불러올 때마다
       지워집니다** — normalize* 공통 지뢰. */
    hidePhoto: !!(v && v.hidePhoto)
  };
}
/* **여러 장입니다.** 예전에는 한 장만 담겨 났습니다 — 그때 써 둔 것은 객체 하나라,
   올려둔 것이 객체면 한 장으로 감싸서 들입니다. 주인의 사전은 그렇게 그대로
   1장이 됩니다(올려둔 것은 손대지 않습니다). */
function normalizeDictWords(v){
  const arr = Array.isArray(v) ? v : ((v && typeof v === 'object') ? [v] : []);
  const out = arr.map(normalizeDictWord);
  return out.length ? out : [normalizeDictWord(null)];
}
function saveDictWord(){ return storageSet('dictWord', state.dictWord); }
let dictIdx = 0;
function dictPages(){
  if(!Array.isArray(state.dictWord)) state.dictWord = normalizeDictWords(state.dictWord);
  return state.dictWord;
}
function dictCur(){
  const pages = dictPages();
  if(dictIdx >= pages.length) dictIdx = pages.length - 1;
  if(dictIdx < 0) dictIdx = 0;
  return pages[dictIdx];
}
/* 아무것도 적히지 않은 장 — 사진까지 없어야 빈 장입니다 */
function dictPageEmpty(d){
  if(!d) return true;
  if(d.word || d.hanja || d.pron || d.ex) return false;
  if((d.pos || []).length) return false;
  if(d.photo && d.photo.src) return false;
  return !(d.means || []).some(m=> String(m || '').trim());
}
/* 빈 장을 걸러냅니다 — **지금 보고 있는 장만 빼고**. 마지막 장에서 › 를
   눌렀을 때 막 만든 빈 장이 그 자리에서 지워지면 알 수가 없으니까요.
   거기에 아무것도 적지 않고 떠나면 그때 사라집니다(주인이 말한 '내용 전부
   삭제하면 그 장은 없어지게'와 같은 규칙입니다). 줄었으면 true. */
function dictPrune(){
  const pages = dictPages();
  const cur = pages[dictIdx];
  const kept = pages.filter((d, i)=> i === dictIdx || !dictPageEmpty(d));
  if(!kept.length) kept.push(normalizeDictWord(null));
  const changed = kept.length !== pages.length;
  state.dictWord = kept;
  dictIdx = Math.max(0, kept.indexOf(cur));
  return changed;
}

/* **위젯은 WIDGET 화면을 보고 있을 때만 고칠 수 있습니다.** 다른 화면에서는 로그인해
   있어도 읽는 모습 그대로입니다. 처음엔 단어사전에만 둔 규칙이었는데 — 글을 읽다가
   사전 글자에 커서가 들어가 엉뚱하게 고쳐지는 일을 막으려고 — 글을 쓰려면 보통 편집
   모드로 사이트를 보게 되므로 같은 일이 모든 위젯에서 일어납니다. 그래서 위젯 전체로
   넓혔습니다(주인 판단). 눈에 보이는 표시는 CSS 가 body.wg-editing 을 보고 감추고,
   손짓으로 일어나는 일(사진 두 번 누르기 등)은 이 함수를 보고 갈라줍니다. */
function wgEditable(){ return isLoggedIn && document.body.dataset.view === 'widget'; }
function dictEditable(){ return wgEditable(); }
/* 화면이나 로그인 상태가 바뀜 때 한 번에 맞춥니다 */
function syncWidgetEditing(){
  document.body.classList.toggle('wg-editing', wgEditable());
  if(typeof renderDict === 'function') safely('단어사전', renderDict);
  if(typeof renderDday === 'function') safely('디데이', renderDday);
}

/* 고쳐 쓸 수 있는 글자 자리를 하나 만듭니다. 편집 모드에서만 칸이 되고,
   비어 있을 때는 안내 글이 보입니다(CSS 의 :empty:before). */
function dictField(el, value, placeholder, onSave, multi){
  if(!el) return;
  el.textContent = value || '';
  el.dataset.ph = placeholder || '';
  el.contentEditable = dictEditable() ? 'true' : 'false';
  el.classList.toggle('dict-edit', dictEditable());
  if(el._dictBound) { el._dictSave = onSave; return; }
  el._dictBound = true;
  el._dictSave = onSave;
  el.addEventListener('blur', ()=>{ el._dictSave(el.textContent.trim()); });
  el.addEventListener('keydown', (e)=>{
    e.stopPropagation();
    if(e.key === 'Enter' && !multi){ e.preventDefault(); el.blur(); }
    if(e.key === 'Escape'){ e.preventDefault(); renderDict(); }
  });
  /* 붙여넣기는 여기서 따로 받지 않습니다. document 에 모든 고칠 수 있는 자리를
     돌바는 처리가 이미 있어(normalizePastedText) 서식은 그 잊에서 벗긜니다.
     여기에 똑같은 처리를 한 번 더 달았더니 글자가 **두 번 웃혔습니다**
     (promise 를 붙이면 promisepromise) — 이 처리가 글자를 가진 뒤 거품을
     막지 않고 올려보내, document 처리가 같은 글자를 다시 가진 것입니다.
     같은 일을 하는 처리는 한 지분에 하나여야 합니다. */
}
/* 넘기기 — 디데이 배너와 같은 장치입니다(나가는 쪽은 복제본, 이음은 setTimeout).
   다른 점 하나: 디데이는 돌려가며 도는 띄우개지만, 사전은 **끝이 있습니다** —
   마지막 장 다음은 빈 장을 만드는 자리라 돌려세우면 알 수가 없습니다. */
const DICT_SWIPE_MS = 330;
let dictSwiping = false;
function dictStep(dir){
  if(dictSwiping) return;
  const pages = dictPages();
  let target = dictIdx + dir;
  if(target < 0) return;
  if(target >= pages.length){
    if(!dictEditable()) return;            // 보기 모습에서는 갈 장이 없으면 그만입니다
    pages.push(normalizeDictWord(null));   // 목록 안에서는 빈 장을 한 장 열어 줍니다
  }
  const stage = document.getElementById('dictStage');
  const slide = document.getElementById('dictSlide');
  const move = ()=>{
    dictIdx = target;
    const changed = dictPrune();
    renderDict();
    if(changed && isLoggedIn) saveDictWord();
  };
  if(!stage || !slide){ move(); return; }

  /* 지금 모습을 복제해 두고, 그 복제본을 밖으로 보냅니다.
     진짜 칸에는 사진 조정 장치와 글자 칸이 달려 있어 복제하면 엉뚱한 쪽에 남습니다. */
  const ghost = slide.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.classList.add('dict-ghost');
  ghost.querySelectorAll('[id]').forEach(el=> el.removeAttribute('id'));
  /* 화살표는 단어 줄 안에 있어 복제본에도 따라갑니다 — 떼어내지 않으면
     넘기는 동안 화살표가 두 벌로 보입니다. */
  ghost.querySelectorAll('.dict-nav-pair').forEach(el=> el.remove());
  ghost.style.height = slide.offsetHeight + 'px';
  stage.insertBefore(ghost, slide.nextSibling);

  dictSwiping = true;
  move();

  const from = dir > 0 ? 100 : -100;
  slide.style.transition = 'none';
  slide.style.transform = 'translateX(' + from + '%)';
  void slide.offsetWidth;
  const anim = 'transform ' + DICT_SWIPE_MS + 'ms ' + DDAY_SWIPE_EASE;
  slide.style.transition = anim;
  ghost.style.transition = anim;
  slide.style.transform = 'translateX(0)';
  ghost.style.transform = 'translateX(' + (-from) + '%)';

  setTimeout(()=>{
    ghost.remove();
    slide.style.transition = '';
    slide.style.transform = '';
    dictSwiping = false;
  }, DICT_SWIPE_MS + 30);
}

function renderDict(){
  const wrap = document.getElementById('dictWidget');
  if(!wrap) return;
  const pages = dictPages();
  const d = dictCur();
  /* 편집 단추들(＋뜻·사진)은 CSS 가 이 표시를 보고 켭니다 */
  wrap.classList.toggle('dict-can-edit', dictEditable());
  const commit = ()=>{ if(isLoggedIn) saveDictWord(); };

  /* 사진 — 배너·카드와 같은 조정 칸입니다(두 번 누르면 자리를 맞춥니다) */
  const ph = document.getElementById('dictPhoto');
  ph.classList.toggle('dict-photo-empty', !d.photo || !d.photo.src);
  /* ⚙ 에서 이 장의 사진을 감춰 두었으면 편집 화면에서도 감춥니다 — 감춘 장을
     고칠 때 사진 칸이 다시 나타나면 '감춘 것' 이 무엇인지 헷갈립니다. */
  ph.classList.toggle('dict-photo-hidden', !!d.hidePhoto);
  const adj = ensureDictAdj();
  if(adj) adj.paint();

  dictField(document.getElementById('dictWord'), d.word, '단어',
    (v)=>{ d.word = v.slice(0, 40); commit(); });
  dictField(document.getElementById('dictHanja'), d.hanja, '(漢字)',
    (v)=>{ d.hanja = v.slice(0, 40); commit(); });
  dictField(document.getElementById('dictPron'), d.pron, '[표준 발음]',
    (v)=>{ d.pron = v.slice(0, 40); commit(); });

  /* 품사 알약 — 편집 모드에서는 고를 수 있는 단추가 되고, 보기 모드에서는
     고른 것만 남습니다. */
  const pos = document.getElementById('dictPos');
  pos.innerHTML = '';
  const show = dictEditable() ? DICT_POS : d.pos;
  show.forEach(name=>{
    const on = d.pos.includes(name);
    const b = document.createElement(dictEditable() ? 'button' : 'span');
    b.className = 'dict-pill' + (on ? ' on' : '');
    b.textContent = name;
    if(dictEditable()){
      b.type = 'button';
      /* **지금 담긴 것을 보고 판단합니다.** 그릴 때의 on 을 가둬 쓰면, 누른 뒤
         다시 그려진 알약과 손에 든 알약이 서로 다른 답을 들고 있게 됩니다. */
      b.addEventListener('click', ()=>{
        const cur = dictCur();
        cur.pos = cur.pos.includes(name)
          ? cur.pos.filter(x=> x !== name)
          : cur.pos.concat(name);
        renderDict(); commit();
      });
    }
    pos.appendChild(b);
  });
  pos.classList.toggle('dict-pos-pick', dictEditable());

  /* 뜻 — 둘 이상이면 번호가 붙습니다(ol 이라 CSS 가 셉니다) */
  const ol = document.getElementById('dictMeans');
  ol.innerHTML = '';
  ol.classList.toggle('dict-means-one', d.means.length <= 1);
  d.means.forEach((m, i)=>{
    const li = document.createElement('li');
    li.className = 'dict-mean';
    const tx = document.createElement('span');
    tx.className = 'dict-mean-tx';
    dictField(tx, m, '뜻을 적어주세요', (v)=>{ d.means[i] = v.slice(0, 300); commit(); }, true);
    li.appendChild(tx);
    if(dictEditable() && d.means.length > 1){
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'dict-mean-del';
      del.title = '이 뜻 지우기';
      del.textContent = '✕';
      del.addEventListener('click', ()=>{
        d.means.splice(i, 1);
        if(!d.means.length) d.means = [''];
        renderDict(); commit();
      });
      li.appendChild(del);
    }
    ol.appendChild(li);
  });

  dictField(document.getElementById('dictEx'), d.ex, '예문을 적어주세요',
    (v)=>{ d.ex = v.slice(0, 300); commit(); }, true);
  /* 보기 모드에서 예문이 비면 인용 틀만 남으므로 통째로 숨깁니다 */
  wrap.querySelector('.dict-ex-wrap').style.display =
    (!d.ex && !dictEditable()) ? 'none' : '';

  /* 화살표 — 앞으로는 첫 장에서 갈 곳이 없습니다. 뒤로는 보기 모습에서만
     막히고, 위젯 목록 안에서는 '새 장 만들기'라 마지막 장에서도 남아 있습니다. */
  wrap.classList.toggle('dict-no-prev', dictIdx <= 0);
  wrap.classList.toggle('dict-no-next', !dictEditable() && dictIdx >= pages.length - 1);
}
/* ---- 단어사전 ⚙ — 장마다 사진 보이기/감추기 ----
   줄마다 [번호] [작은 사진] [단어] [보임/숨김]. 바꾸면 바로 위젯에 반영됩니다.
   빈 장(막 만든 장)도 줄로 나옵니다 — 지우는 것은 여기서 하지 않습니다(내용을
   다 지우면 넘길 때 사라지는 기존 규칙을 그대로 둡니다). */
function renderDictOpt(){
  const box = document.getElementById('dictOptList');
  if(!box) return;
  box.innerHTML = '';
  dictPages().forEach((d, i)=>{
    const row = document.createElement('div');
    row.className = 'wg-row sb-row dict-opt-row';
    row.innerHTML =
      '<span class="dict-opt-no"></span>' +
      '<span class="dd-thumb dict-opt-thumb"></span>' +
      '<span class="wg-row-name dict-opt-word"></span>' +
      '<span class="wg-row-ctl"><button class="wg-chip" type="button"></button></span>';
    row.querySelector('.dict-opt-no').textContent = String(i + 1).padStart(2, '0');
    const word = (d.word || '').trim();
    const w = row.querySelector('.dict-opt-word');
    w.textContent = word || '(빈 장)';
    w.classList.toggle('dict-opt-empty', !word);
    const th = row.querySelector('.dict-opt-thumb');
    const src = d.photo && d.photo.src;
    if(src){
      const u = imgUrl(src);
      if(u) th.style.backgroundImage = 'url("' + u + '")';
      whenImgArrives(src, th, ()=>{ th.style.backgroundImage = 'url("' + imgUrl(src) + '")'; });
    }
    const chip = row.querySelector('.wg-chip');
    const on = !d.hidePhoto;
    chip.textContent = !src ? '사진 없음' : (on ? '사진 보임' : '사진 숨김');
    chip.classList.toggle('wg-chip-on', !!src && on);
    chip.disabled = !src;
    chip.addEventListener('click', ()=>{
      d.hidePhoto = !d.hidePhoto;
      renderDictOpt(); renderDict();
      if(isLoggedIn) saveDictWord();
    });
    box.appendChild(row);
  });
}
function openDictOpt(){
  renderDictOpt();
  openModal('modalDictOpt');
}
let dictAdj = null;
function ensureDictAdj(){
  if(dictAdj) return dictAdj;
  const box = document.getElementById('dictPhoto');
  if(!box) return null;
  dictAdj = createAdjustable(box,
    ()=> (dictCur().photo || blankImg()),
    (v)=>{
      dictCur().photo = v;
      document.getElementById('dictPhoto')
        .classList.toggle('dict-photo-empty', !v || !v.src);
      if(isLoggedIn) saveDictWord();
    },
    { canEdit: wgEditable });
  return dictAdj;
}
function initDict(){
  const add = document.getElementById('dictAddMean');
  if(!add) return;
  add.addEventListener('click', ()=>{
    dictCur().means.push('');
    renderDict();
    if(isLoggedIn) saveDictWord();
  });
  document.getElementById('dictPrev').addEventListener('click', (e)=>{
    e.stopPropagation(); dictStep(-1);
  });
  document.getElementById('dictNext').addEventListener('click', (e)=>{
    e.stopPropagation(); dictStep(1);
  });
  /* 넣기·바꾸기는 조정 칸이 가진 ＋사진 / 사진 단추가 맡습니다(createAdjustable).
     여기서는 지우기만 답니다. */
  document.getElementById('dictPhotoDel').addEventListener('click', (e)=>{
    e.stopPropagation();
    dictCur().photo = blankImg();
    renderDict();
    if(isLoggedIn) saveDictWord();
  });
}

/* ============================================================
   변경 기록 위젯
   ------------------------------------------------------------
   [{id, date, title, body}]. date 는 '261124'(연월일 두 자리씩) 글자 그대로
   적고 보입니다 — 날짜 고르개를 쓰지 않는 것은 보이는 꼴과 적는 꼴을 같게 두려는
   것입니다. 보일 때는 날짜가 늦은 것부터(같은 날이면 나중에 적은 것부터).
   **저장한 적이 한 번도 없으면(null) CHANGELOG_SEED 를 씁니다** — git 기록을
   보고 채운 첫 내용입니다. 한 번이라도 고치면 그때부터는 저장된 목록이 전부이고,
   다 지워 빈 목록([])이 되어도 씨앗은 다시 돌아오지 않습니다.
   사이드바에서는 CL_SIDEBAR_N(5) 개만, 팝업에서는 전부(목록 안에서 스크롤).
   ============================================================ */
const CL_SIDEBAR_N = 5;
const CHANGELOG_SEED = [
  {
  "id": "cl26112100",
  "date": "261121",
  "title": "접기 블록 지우기",
  "body": "본문이 깨진 접기 블록도 백스페이스로 통째로 지워져요.\n폰에서 자유 텍스트 서식 줄이 한 줄로, 옆으로 넘겨 써요."
  },
  {
  "id": "cl26112001",
  "date": "261120",
  "title": "서식 줄 정리",
  "body": "서식 줄 테두리를 없애고 LOG 글쓰기를 일반 글쓰기와 맞췄어요.\n형광펜(밑줄형 포함)과 새 색 고르기 창(자주 쓰는 색)을 더했어요.\n목차가 쓰는 동안 바로 바뀌어요."
  },
  {
  "id": "cl26111902",
  "date": "261119",
  "title": "SETTING › DISPLAY",
  "body": "목록 사진 흑백, 본문 줄간격·자간·문단 간격·양쪽 정렬을 미리보며 고를 수 있어요.\n목차, 글자 크기 px, 위젯 외곽선 색, 탭 순서."
  },
  {
  "id": "cl26111703",
  "date": "261117",
  "title": "큰 글 나눠 저장",
  "body": "글이 아주 커져 LOG 저장이 계속 실패하던 것을 고쳤어요. 큰 글은 조각으로 나눠 저장해요."
  },
  {
  "id": "cl26111504",
  "date": "261115",
  "title": "위젯 DESIGN · 비밀번호 하나로",
  "body": "팝업 위젯의 외곽선·그림자·상단바를 DESIGN 탭에서 골라요. 디데이 순서 끌기, 단어장 장마다 사진.\n비밀 폴더 비밀번호를 하나로 — 한 번 열면 그 방문 동안 전부 열려요.\n글자 크기 숫자 칸, 편집 모드 검색, 버그 몇 가지."
  },
  {
  "id": "cl26100705",
  "date": "261007",
  "title": "위젯 · SETTING 화면",
  "body": "✦ MENU 줄과 SETTING · WIDGET 화면이 생겼어요.\n스티커·뮤직을 위젯으로, 팝업 위젯과 직접 만드는 위젯. 디데이·최신글·단어사전.\n커서·이펙트·효과음 설정, 글 링크 복사."
  },
  {
  "id": "cl26100606",
  "date": "261006",
  "title": "스크롤 막대 · 따옴표",
  "body": "스크롤 막대는 띠에 올렸을 때만 보여요.\n따옴표 두 종류 색칠, ARCHIVE 카테고리 따라가기, 스티커 움직임 고르기."
  },
  {
  "id": "cl26100207",
  "date": "261002",
  "title": "사진 여러 장 넣기",
  "body": "본문에 사진을 한 번에 여러 장 넣어요. 페어 설명칸 글자 크기, 쪽 번호 열 개."
  },
  {
  "id": "cl26092908",
  "date": "260929",
  "title": "본문 HTML 상자 · 폴더 전체",
  "body": "본문에 HTML 상자를 넣을 수 있어요. LOG 넓게 보기.\n폴더 목록 맨 위에 전체."
  },
  {
  "id": "cl26092709",
  "date": "260927",
  "title": "아이폰 복사 고침",
  "body": "아이폰에서 'OOC: …' 가 이상한 글자로 붙던 것을 고쳤어요."
  },
  {
  "id": "cl26092610",
  "date": "260926",
  "title": "폰 단추 크기 통일",
  "body": "폰 단추 크기 통일, 넓은 화면 프로필 비율, 배너 덮개, 썸네일 화질."
  },
  {
  "id": "cl26092411",
  "date": "260924",
  "title": "사진 나란히 합치기 고침",
  "body": "본문 사진끼리 끌어 나란히 합치기가 다시 돼요."
  },
  {
  "id": "cl26092312",
  "date": "260923",
  "title": "PAIR 폴더 · PORTAL",
  "body": "PAIR 에도 폴더가 생겼어요. PORTAL 메뉴, 글쓰기에서 폴더 고르기, 본문 사진 다루기."
  },
  {
  "id": "cl26091913",
  "date": "260919",
  "title": "복사 칸 · 제목 잘림",
  "body": "메모·자유 글 칸에도 복사 칸. OOC·ETC 제목 잘림 고침."
  },
  {
  "id": "cl26091614",
  "date": "260916",
  "title": "대표사진 지정",
  "body": "갤러리에서 대표사진을 고르면 배너와 목록 썸네일이 한 번에 바뀌어요.\n폰 상단바 정리, ARCHIVE 검색창 자리."
  },
  {
  "id": "cl26091515",
  "date": "260915",
  "title": "폰 썸네일 까맣게 보이던 것",
  "body": "폰에서 갤러리 썸네일이 까맣게 보이던 것, 라이트박스 썸네일 줄 가운데 맞추기."
  },
  {
  "id": "cl26091416",
  "date": "260914",
  "title": "복사 칸 아이폰",
  "body": "복사 칸이 아이폰에서 주소처럼 붙던 것을 고쳤어요."
  },
  {
  "id": "cl26091217",
  "date": "260912",
  "title": "턴테이블 · 앨범아트",
  "body": "뮤직 위젯이 턴테이블이 됐어요 — 앨범아트가 레코드 라벨로.\nPAIR/OC 썸네일 확대 효과."
  },
  {
  "id": "cl26091118",
  "date": "260911",
  "title": "클릭 소리 · 카드 링크",
  "body": "클릭 소리, 탭 제목이 사이트 이름을 따라가요. LOVE INTEREST 카드에 링크."
  },
  {
  "id": "cl26091019",
  "date": "260910",
  "title": "SIGN IN · 스티커 그림자",
  "body": "SIGN IN / SIGN OUT 단추, 스티커 그림자, 복사 칸 전부 복사."
  },
  {
  "id": "cl26090920",
  "date": "260909",
  "title": "글을 화면 안에서",
  "body": "ARCHIVE · LOG 글을 창이 아니라 화면 안에서 읽고 써요. 복사 칸.\nHOME 등장 선 긋기, LOG 부제목."
  },
  {
  "id": "cl26090821",
  "date": "260908",
  "title": "디자인 전면 교체",
  "body": "새 디자인 — 스위스 타이포그래피 · 브루탈리즘.\nPAIR · OC 상세를 창에서 지면으로."
  },
  {
  "id": "cl26082922",
  "date": "260829",
  "title": "파비콘",
  "body": "탭에 사이트 마크가 생겼어요."
  },
  {
  "id": "cl26082623",
  "date": "260826",
  "title": "홈 화면 앱 아이콘",
  "body": "iOS 홈 화면에 추가하면 앱 아이콘으로."
  },
  {
  "id": "cl26082124",
  "date": "260821",
  "title": "갤러리 사진 제목",
  "body": "크게 보기에서 사진마다 제목을 달 수 있어요."
  },
  {
  "id": "cl26081625",
  "date": "260816",
  "title": "마크다운 중첩",
  "body": "마크다운 중첩, 인용구 안 헤더, 순백 바탕, 폰 LOG 줄 목록."
  },
  {
  "id": "cl26081526",
  "date": "260815",
  "title": "스티커 좌우반전 · 저장 용량",
  "body": "스티커 좌우반전, 저장 용량 게이지, 본문 행간."
  },
  {
  "id": "cl26081427",
  "date": "260814",
  "title": "스티커",
  "body": "화면 어디에나 붙이는 스티커. 투명 PNG 그대로."
  },
  {
  "id": "cl26081228",
  "date": "260812",
  "title": "뮤직 위젯 · 엽서 로그인",
  "body": "사이드바 뮤직 위젯과 재생 목록. 로그인이 엽서 자리로.\n음원 파일 재생, PAIR 상세를 스크롤로 넘기기."
  },
  {
  "id": "cl26081129",
  "date": "260811",
  "title": "사진 빨리 불러오기",
  "body": "사진은 볼 때만 받고, 한 번 받은 것은 브라우저에 남겨 다음엔 바로 떠요."
  },
  {
  "id": "cl26081030",
  "date": "260810",
  "title": "갤러리 스택",
  "body": "사진 여러 장을 한 칸으로 묶는 스택. 목록 순서 저장."
  },
  {
  "id": "cl26080831",
  "date": "260808",
  "title": "OC 전체 카테고리",
  "body": "OC 전체 카테고리, 잠긴 글 가리기."
  },
  {
  "id": "cl26080732",
  "date": "260807",
  "title": "메모 칸 · 키워드 칩",
  "body": "메모 칸, PAIR 소개·키워드 칩."
  },
  {
  "id": "cl26080633",
  "date": "260806",
  "title": "크게보기 개선",
  "body": "크게보기 확대·키보드·썸네일 줄, PAIR INFO 3단 구성."
  },
  {
  "id": "cl26080534",
  "date": "260805",
  "title": "LOG 폴더 · 사진 두 칸",
  "body": "LOG 폴더, 사진 두 칸 블록, 마크다운 일부."
  },
  {
  "id": "cl26080435",
  "date": "260804",
  "title": "폴더 드롭다운",
  "body": "폴더를 상단바 드롭다운으로."
  },
  {
  "id": "cl26080336",
  "date": "260803",
  "title": "카테고리 · 접기 블록",
  "body": "PAIR·OC 카테고리, 접기 블록 정비, 나가기 확인창."
  },
  {
  "id": "cl26080237",
  "date": "260802",
  "title": "PAIR INFO 오른쪽 칸",
  "body": "이미지·TIMELINE·메시지·테마곡 네 장. HOME 카드 페이지."
  },
  {
  "id": "cl26080138",
  "date": "260801",
  "title": "OC 메뉴",
  "body": "OC 메뉴, 코드블록·접기, PROMPT 폴더, LOG 고정."
  },
  {
  "id": "cl26073139",
  "date": "260731",
  "title": "모바일 손질",
  "body": "모바일 글자 크기, INFO 가로 배치. LOVE INTEREST 아이콘 칸."
  },
  {
  "id": "cl26073040",
  "date": "260730",
  "title": "모바일 반응형 · 시작",
  "body": "폰에서도 볼 수 있게 — 서랍 메뉴, 터치 드래그.\n사이트를 Firestore 로 옮겨 어디서나 같은 내용이 보여요."
  }
  ];
function normalizeChangelog(v){
  if(!Array.isArray(v)) return CHANGELOG_SEED.map(e=> Object.assign({}, e));
  return v.filter(e=> e && typeof e === 'object').map((e, i)=>({
    id: String(e.id || ('cl' + Date.now() + i)),
    date: String(e.date || '').replace(/\D/g, '').slice(0, 6),
    title: String(e.title || ''),
    body: String(e.body || '')
  }));
}
function saveChangelog(){ return storageSet('changelog', state.changelog); }
function clToday(){
  const d = new Date();
  const p = (n)=> String(n).padStart(2, '0');
  return p(d.getFullYear() % 100) + p(d.getMonth() + 1) + p(d.getDate());
}
/* 늦은 날짜가 위로. 같은 날이면 목록에서 앞에 있던 것(나중에 적은 것)이 위 */
function clSorted(){
  const list = (state.changelog || []).map((e, i)=> ({ e, i }));
  list.sort((a, b)=> (b.e.date || '').localeCompare(a.e.date || '') || a.i - b.i);
  return list.map(x=> x.e);
}
/* 펼친 줄 — 다시 그려도 열린 채로 남게 id 로 기억합니다(세션 동안만) */
const clOpen = new Set();
function renderChangelog(){
  const box = document.getElementById('clList');
  if(!box) return;
  const wg = document.getElementById('changelogWidget');
  const inPop = !!(wg && wg.closest('.wg-pop-body'));
  const all = clSorted();
  const items = inPop ? all : all.slice(0, CL_SIDEBAR_N);
  box.innerHTML = '';
  if(!items.length){
    const n = document.createElement('div');
    n.className = 'rc-none';
    n.textContent = '아직 기록이 없어요.';
    box.appendChild(n);
    return;
  }
  items.forEach(e=>{
    const it = document.createElement('div');
    it.className = 'cl-item' + (clOpen.has(e.id) ? ' open' : '');
    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'cl-head';
    head.innerHTML = '<span class="cl-date"></span><span class="cl-title"></span>';
    head.querySelector('.cl-date').textContent = e.date;
    head.querySelector('.cl-title').textContent = e.title || '제목 없음';
    it.appendChild(head);
    if(e.body){
      const body = document.createElement('div');
      body.className = 'cl-body';
      body.textContent = e.body;
      it.appendChild(body);
      head.addEventListener('click', ()=>{
        if(clOpen.has(e.id)) clOpen.delete(e.id); else clOpen.add(e.id);
        it.classList.toggle('open', clOpen.has(e.id));
      });
    } else {
      head.classList.add('cl-nobody');
    }
    box.appendChild(it);
  });
}
/* ---- 관리 창 (위젯 목록의 ⚙) ----
   줄마다 날짜 · 제목 · 내용 칸과 ✕. 칸을 떠날 때(change) 저장합니다.
   새 기록은 오늘 날짜로 맨 위에 생깁니다. */
function openChangelogOpt(){
  renderChangelogEdit();
  openModal('modalChangelog');
}
function clCommit(){
  renderChangelog();
  if(isLoggedIn) saveChangelog();
}
function renderChangelogEdit(){
  const box = document.getElementById('clEditList');
  if(!box) return;
  box.innerHTML = '';
  clSorted().forEach(e=>{
    const row = document.createElement('div');
    row.className = 'cl-edit-row';
    row.innerHTML =
        '<div class="cl-edit-top">'
      +   '<input type="text" class="cl-e-date" inputmode="numeric" maxlength="6" placeholder="261124" />'
      +   '<input type="text" class="cl-e-title" placeholder="제목" />'
      +   '<button type="button" class="cl-e-del" title="지우기">✕</button>'
      + '</div>'
      + '<textarea class="cl-e-body" rows="3" placeholder="자세한 내용"></textarea>';
    const date = row.querySelector('.cl-e-date');
    const title = row.querySelector('.cl-e-title');
    const body = row.querySelector('.cl-e-body');
    date.value = e.date; title.value = e.title; body.value = e.body;
    date.addEventListener('change', ()=>{
      e.date = date.value.replace(/\D/g, '').slice(0, 6);
      date.value = e.date;
      clCommit();
      renderChangelogEdit();          // 날짜가 바뀌면 자리가 바뀝니다
    });
    title.addEventListener('change', ()=>{ e.title = title.value.trim(); clCommit(); });
    body.addEventListener('change', ()=>{ e.body = body.value.replace(/\s+$/, ''); clCommit(); });
    row.querySelector('.cl-e-del').addEventListener('click', async ()=>{
      const ok = await siteConfirm('이 기록을 지울까요?\n' + (e.date || '') + ' ' + (e.title || ''));
      if(!ok) return;
      state.changelog = (state.changelog || []).filter(x=> x !== e);
      clOpen.delete(e.id);
      clCommit();
      renderChangelogEdit();
    });
    box.appendChild(row);
  });
}
function initChangelog(){
  const add = document.getElementById('clAddBtn');
  if(add) add.addEventListener('click', ()=>{
    const e = { id: 'cl' + Date.now(), date: clToday(), title: '', body: '' };
    state.changelog = [e].concat(state.changelog || []);
    clCommit();
    renderChangelogEdit();
    const first = document.querySelector('#clEditList .cl-e-title');
    if(first) first.focus();
  });
}

/* 셋을 한꺼번에 — renderAll 과 applyEditMode 가 부릅니다 */
function renderBuiltinWidgets(){
  safely('디데이', renderDday);
  safely('최신글', renderRecent);
  safely('변경 기록', renderChangelog);
  safely('단어사전', renderDict);
}
initDday();
initRecent();
initDict();
initChangelog();

/* ============================================================
   INIT
   ------------------------------------------------------------
   Firestore에서 데이터를 받아온 뒤 화면을 그립니다.
   로그인 상태가 바뀌면 편집 모드도 따라서 갱신됩니다.
   ============================================================ */
/* ============================================================
   모바일 / 터치
   ------------------------------------------------------------
   PC 동작은 그대로 두고, 마우스가 없어서 못 쓰는 조작만 채웁니다.
   ============================================================ */

/* ---- 햄버거 서랍 ---- */
function initMobileDrawer(){
  const btn = document.getElementById('mobileMenuBtn');
  const backdrop = document.getElementById('drawerBackdrop');
  const sidebar = document.getElementById('sidebar');
  if(!btn || !backdrop || !sidebar) return;

  const setOpen = (open)=>{
    sidebar.classList.toggle('open', open);
    backdrop.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  btn.addEventListener('click', ()=> setOpen(!sidebar.classList.contains('open')));
  backdrop.addEventListener('click', ()=> setOpen(false));
  document.addEventListener('keydown', (e)=>{ if(e.key === 'Escape') setOpen(false); });

  /* HOME 은 하위 메뉴가 없으니 바로 닫고,
     PAIR/ARCHIVE 는 이어서 하위 항목을 고를 수 있게 열어 둡니다. */
  document.querySelectorAll('.nav-item').forEach(b=>{
    b.addEventListener('click', ()=>{ if(b.dataset.view === 'home') setOpen(false); });
  });
  /* PAIR·OC 의 하위 항목은 JS 가 다시 그리므로 위임해서 받습니다.
     ＋(분류 추가)와 ✎(이름 변경)은 창이 뜨는 동안 서랍이 열려 있어야 하므로 제외합니다.
     ✦ MENU 의 세 항목(.smi)도 여기서 닫습니다 — 고르면 패널에 화면이 뜨는데,
     서랍이 그대로 열려 있으면 그 화면을 덮습니다. MENU 단추 자체는 해당하지
     않으므로(선택자에 없습니다) 펼치려고 누른 것만으로는 닫히지 않습니다. */
  sidebar.addEventListener('click', (e)=>{
    const item = e.target.closest('.nav-sub-item, .smi');
    if(!item || e.target.closest('.ns-edit')) return;
    setOpen(false);
  });

  // 창이 넓어져 PC 레이아웃으로 돌아가면 서랍 흔적을 지웁니다
  window.matchMedia(MOBILE_MQ).addEventListener('change', (e)=>{ if(!e.matches) setOpen(false); });
}

/* ---- HOME 페이지 전환 (휠 대체) ----
   화살표 단추(︾ ︽)는 걷어냈습니다 — 스크롤(위아래 쓸기)만으로 오갈 수 있어
   단추가 없어도 된다는 주인 판단입니다. */
function initHomeTouchNav(){
  if(HOME_CARDS_OFF) return;        // LOVE INTEREST 장을 없앴습니다
  const wrap = document.getElementById('homePagesWrap');
  const cards = document.getElementById('home-cards-page');
  if(!wrap || !cards) return;

  let y0 = null, t0 = 0;
  wrap.addEventListener('touchstart', (e)=>{
    if(e.touches.length !== 1){ y0 = null; return; }
    y0 = e.touches[0].clientY; t0 = Date.now();
  }, {passive:true});
  wrap.addEventListener('touchend', (e)=>{
    if(y0 === null) return;
    const dy = e.changedTouches[0].clientY - y0;
    y0 = null;
    if(loginSheetOpen()) return;           // 로그인 상자가 열려 있으면 머뭅니다
    if(Date.now() - t0 > 700) return;      // 천천히 끈 것은 스크롤로 봅니다
    if(Math.abs(dy) < 50) return;
    const showing = wrap.classList.contains('show-cards');
    if(!showing && dy < 0) wrap.classList.add('show-cards');
    else if(showing && dy > 0 && cards.scrollTop <= 0) wrap.classList.remove('show-cards');
  }, {passive:true});
}

/* ---- 갤러리 페이지 전환 (휠 대체) ---- */
function galleryStepPage(dir){
  if(galleryTransitioning) return;
  const p = galleryPost(); if(!p) return;
  const folder = getFolder(p, currentGalleryFolderId); if(!folder) return;
  const total = galleryTotalPages(folder);
  if(dir > 0 && galleryPage < total){
    animateGalleryPageChange(1, ()=>{ galleryPage++; renderGallery(p); });
  }else if(dir < 0 && galleryPage > 1){
    animateGalleryPageChange(-1, ()=>{ galleryPage--; renderGallery(p); });
  }
}
/* ---- 브라우저 드래그는 쓰지 않습니다 --------------------------
   끌기가 시작되면 브라우저는 원본을 찍어 제 그림을 만들어 손에 붙이는데,
   그 그림은 **반투명하고 CSS 로 손댈 수 없습니다**(크로미움 전체가 그렇습니다 —
   크롬이든 엣지든 같습니다). 화면에 남은 원본의 opacity 를 1 로 되돌려도
   소용이 없는 까닭입니다. 둘은 서로 다른 그림입니다.
   setDragImage 로 우리가 만든 그림을 건네줘도 투명도는 브라우저가 다시
   덧씌웁니다 — 내용만 바꿀 수 있고 투명도는 못 바꿉니다.

   그래서 **끄는 일 자체를 우리가 합니다**(아래 initDragEngine). 스티커가
   이미 그렇게 돌아가고 있었고, 같은 이유였습니다.
   여기서는 그 앞을 막습니다 — 우리가 맡은 요소([draggable="true"])에서는
   브라우저 드래그를 시작조차 하지 않게 하고, 요소 자신의 dragstart 도
   여기서 끊습니다(뒤에서 우리가 같은 이름의 이벤트를 다시 쏩니다).

   맡지 않는 것 하나: 글 쓰는 칸 안의 사진입니다. 그 안에서는 글자 선택과
   엉키므로 브라우저에 맡기고, 대신 그림만 복제본으로 갈아끼워 둘레에 붙는
   테를 없앱니다. */
document.addEventListener('dragstart', (e)=>{
  /* 우리가 쏜 가짜 이벤트(MouseEvent)는 그냥 지나갑니다 — 진짜만 DragEvent 입니다 */
  if(!(window.DragEvent && e instanceof DragEvent)) return;
  /* 우리가 맡은 것 — 브라우저 드래그를 켜지 않습니다 */
  if(e.target && e.target.closest && e.target.closest('[draggable="true"]')){
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  const dt = e.dataTransfer;
  if(!dt || typeof dt.setDragImage !== 'function') return;
  /* 여기까지 온 것은 글 칸 안의 사진뿐입니다. dragstart 는 끌기의 출발
     요소에서 나므로 e.target 이 곧 브라우저가 찍을 대상입니다. */
  const src = e.target;
  if(!src || src.nodeType !== 1) return;
  /* 글자를 골라서 끄는 것은 브라우저에 맡깁니다 — 그때 찍어야 할 것은
     '고른 글자'이지 그것이 들어 있는 칸 전체가 아닙니다. */
  const sel = window.getSelection();
  if(sel && !sel.isCollapsed && src.closest && src.closest('[contenteditable="true"]')) return;
  const rect = src.getBoundingClientRect();
  if(rect.width < 1 || rect.height < 1) return;
  /* 화면보다 큰 것은 그대로 둡니다 — 복제해 봐야 그림이 잘립니다 */
  if(rect.width > window.innerWidth || rect.height > window.innerHeight) return;

  const clone = src.cloneNode(true);
  /* 복제본에는 '끌고 있음' 표시가 붙으면 안 됩니다 — 그림은 원래 모습이어야
     합니다(지금은 그 표시가 모양을 바꾸지 않지만, 나중에 바뀌어도 안전하게). */
  clone.classList.remove('dragging', 'dragging-meta', 'img-dragging');

  let node = clone;
  if(src.tagName === 'TR'){
    const srcTable = src.closest('table');
    const table = document.createElement('table');
    table.className = srcTable ? srcTable.className : '';
    table.style.tableLayout = 'fixed';
    const tb = document.createElement('tbody');
    tb.appendChild(clone);
    table.appendChild(tb);
    /* 칸 너비도 원본 그대로 옮깁니다 — 표에서 떼어내면 스스로 정할 수가 없습니다 */
    const srcCells = src.children, newCells = clone.children;
    for(let i = 0; i < srcCells.length; i++){
      if(newCells[i]) newCells[i].style.width = (srcCells[i].getBoundingClientRect().width / uiScale()) + 'px';   // 그림자도 창과 같은 배율
    }
    node = table;
  }
  /* 복제본이 문서에 잠깐 들어가므로 id 는 전부 떼어냅니다 — 같은 id 가 둘이면
     그 한 틱 동안 getElementById 가 복제본을 집어갈 수 있습니다. */
  if(node.removeAttribute) node.removeAttribute('id');
  node.querySelectorAll('[id]').forEach(x=> x.removeAttribute('id'));
  node.style.position = 'fixed';
  node.style.left   = rect.left + 'px';
  node.style.top    = rect.top + 'px';
  node.style.width  = rect.width + 'px';
  node.style.height = rect.height + 'px';
  node.style.margin = '0';
  node.style.opacity = '1';
  node.style.pointerEvents = 'none';
  node.style.zIndex = '2147483646';
  document.body.appendChild(node);
  try{ dt.setDragImage(node, e.clientX - rect.left, e.clientY - rect.top); }catch(_){}
  /* 그림은 이 순간 이미 떠 갔습니다 — 복제본은 더 둘 이유가 없습니다 */
  setTimeout(()=> node.remove(), 0);
}, true);

/* ---- 끄는 일은 여기서 다 합니다 --------------------------------
   손가락도 마우스도 이 한 곳을 지나갑니다. 브라우저의 드래그앤드롭은
   쓰지 않습니다 — 터치에서는 아예 동작하지 않고, 마우스에서는 손에 붙는
   그림이 반투명한데 그것을 바꿀 방법이 없기 때문입니다(위 dragstart 설명).

   기존 dragstart/dragover/dragleave/drop/dragend 핸들러들은 전부 평범한
   리스너라서, 같은 이름의 MouseEvent 를 만들어 쏘면 그대로 실행됩니다.
   덕분에 끄는 자리 열세 곳의 코드를 한 줄도 고치지 않고 방식만 갈아끼웠습니다.
   (갤러리 화살표 위에 얹고 있으면 페이지가 넘어가는 것도 그대로)

   손가락과 마우스가 다른 점은 **언제 시작하는가** 하나뿐입니다.
   · 손가락 — 0.4초 누르고 있어야 시작합니다. 그 전에 움직이면 스크롤입니다.
   · 마우스 — 누른 채 4px 만 움직이면 바로 시작합니다. 기다리게 하면
     고장난 것처럼 느껴지고, 마우스에는 '스크롤하려던 것'이 없습니다. */
/* 창 전체 배율(css --ui-scale, 넓은 화면에서 .9). 창 밖(body)에 붙여 창 안의 것과
   같은 크기로 그려야 하는 것(끌기 그림자 등)이 씁니다. */
function uiScale(){
  const aw = document.querySelector('.app-window');
  const z = aw ? parseFloat(getComputedStyle(aw).zoom) : 1;
  return (z > 0 && isFinite(z)) ? z : 1;
}
let ghostZ = 1;
function initDragEngine(){
  const HOLD_MS = 400;        // 손가락: 이만큼 누르고 있어야 시작
  const MOVE_TOLERANCE = 8;   // 손가락: 그 전에 이만큼 움직이면 스크롤로 봅니다
  const MOUSE_START_PX = 4;   // 마우스: 이만큼 움직이면 시작

  let timer = null, src = null, ghost = null, active = false;
  let startX = 0, startY = 0, offX = 0, offY = 0, lastTarget = null;
  let visualEl = null, byMouse = false;

  const fire = (el, type, x, y)=>{
    if(!el) return;
    el.dispatchEvent(new MouseEvent(type, {
      bubbles:true, cancelable:true, clientX:x, clientY:y, view:window
    }));
  };

  /* 손에 붙는 복사본을 만듭니다.
     표의 줄(<tr>)만 특별합니다 — 표에서 떼어내면 칸이라는 개념이 없어져
     글자가 한 줄로 쏟아집니다(실제로 그렇게 보였습니다). 같은 클래스의 표로
     감싸고 칸 너비도 원본에서 옮겨 와야 모양이 유지됩니다. */
  const makeGhost = (visual)=>{
    const clone = visual.cloneNode(true);
    /* 복제본이 문서에 들어가므로 id 는 떼어냅니다 — 같은 id 가 둘이면
       끄는 동안 getElementById 가 복제본을 집어갑니다. */
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(x=> x.removeAttribute('id'));
    if(visual.tagName !== 'TR') return clone;

    const srcTable = visual.closest('table');
    const table = document.createElement('table');
    table.className = srcTable ? srcTable.className : '';
    table.style.tableLayout = 'fixed';
    table.style.borderCollapse = 'collapse';
    const tb = document.createElement('tbody');
    tb.appendChild(clone);
    table.appendChild(tb);
    /* 칸 너비는 표가 정해 주던 것이라 원본에서 재어 옮깁니다 */
    const from = visual.children, to = clone.children;
    for(let i = 0; i < from.length; i++){
      if(to[i]) to[i].style.width = (from[i].getBoundingClientRect().width / uiScale()) + 'px';   // 그림자도 창과 같은 배율
    }
    return table;
  };

  const cleanup = ()=>{
    if(timer){ clearTimeout(timer); timer = null; }
    if(ghost){ ghost.remove(); ghost = null; }
    /* 감춰 둔 원본을 되돌립니다. 그 사이 목록이 다시 그려져 이 요소가 사라졌어도
       (drop 뒤에 흔히 그렇습니다) 문서에서 떨어져 나간 것에 쓰는 것뿐이라
       아무 일도 일어나지 않습니다. */
    if(visualEl) visualEl.style.visibility = '';
    document.body.classList.remove('dragging-now');
    src = null; visualEl = null; active = false; lastTarget = null; byMouse = false;
  };

  const begin = (visual)=>{
    active = true;
    /* 진동은 손가락일 때만 — 마우스로 끌 때 울리면 이상합니다 */
    if(!byMouse && navigator.vibrate) navigator.vibrate(15);   // 안드로이드만 반응, iOS 는 무시
    document.body.classList.add('dragging-now');
    /* 길게 누르는 사이 브라우저가 이미 글자를 선택했을 수 있습니다.
       CSS 의 user-select:none 은 새 선택만 막으므로 여기서 한 번 지웁니다. */
    const sel = window.getSelection && window.getSelection();
    if(sel && sel.rangeCount) sel.removeAllRanges();

    const r = visual.getBoundingClientRect();
    offX = startX - r.left;
    offY = startY - r.top;
    ghost = makeGhost(visual);
    ghost.classList.add('drag-ghost');
    /* 창(.app-window)이 zoom 으로 작게 그려지는 동안, body 에 붙는 그림자도 같은 배율로
       그립니다 — 안 그러면 글자는 원래 크기인 채 상자만 작아집니다. zoom 이 걸린 요소의
       left/top 도 같은 배율로 곱해지므로 자리는 배율로 나눠 넣습니다. */
    ghostZ = (visual.closest && visual.closest('.app-window')) ? uiScale() : 1;
    ghost.style.zoom = ghostZ;
    ghost.style.left = (r.left / ghostZ) + 'px';
    ghost.style.top = (r.top / ghostZ) + 'px';
    ghost.style.width = (r.width / ghostZ) + 'px';
    ghost.style.height = (r.height / ghostZ) + 'px';
    ghost.style.margin = '0';
    document.body.appendChild(ghost);
    /* **들어올린 것은 제자리에서 사라집니다.** 손에 하나, 자리에 하나 —
       같은 것이 둘로 보이면 무엇을 들고 있는지 알 수 없습니다.
       display 가 아니라 visibility 로 감추는 까닭: 자리(빈 칸)는 남겨 두어야
       어디에 놓이는지 보이고, 목록이 갑자기 한 칸 줄어들며 튀지도 않습니다.
       (dragover 가 이 요소를 목록 안에서 옮기므로, 그 빈 칸이 곧 놓일 자리를
        미리 보여 줍니다.) */
    visual.style.visibility = 'hidden';

    fire(src, 'dragstart', startX, startY);
  };

  /* 화면 스크롤을 실제로 막는 것은 touchmove 의 preventDefault 뿐입니다.
     - pointermove 에서 preventDefault 해봐야 스크롤에는 아무 영향이 없습니다.
     - touch-action 은 손가락이 닿는 순간 값이 정해지므로, 드래그가 시작된
       뒤에 body 에 붙여도 이미 진행 중인 제스처에는 적용되지 않습니다.
     드래그는 손가락을 움직이지 않고 0.4초를 기다려야 시작되므로, 그 시점엔
     아직 스크롤이 시작되지 않아 첫 touchmove 를 막으면 위아래로 자유롭게
     끌 수 있습니다. */
  document.addEventListener('touchmove', (e)=>{
    if(active && e.cancelable) e.preventDefault();
  }, {passive:false});

  document.addEventListener('pointerdown', (e)=>{
    if(e.pointerType === 'mouse' && e.button !== 0) return;   // 왼쪽 단추만
    const t = e.target;
    if(!(t instanceof Element)) return;
    /* 글을 쓰는 칸 안은 건드리지 않습니다 — 글자 선택(과 iOS 의 돋보기)과
       엉킵니다. 그 안의 사진은 브라우저 드래그에 맡깁니다. */
    if(t.closest('[contenteditable="true"]')) return;
    const handle = t.closest('[draggable="true"]');
    if(!handle) return;

    cleanup();
    src = handle;
    byMouse = (e.pointerType === 'mouse');
    startX = e.clientX; startY = e.clientY;
    // 손잡이(::)만 draggable 인 정보행은 행 전체를 들어올려야 자연스럽습니다
    visualEl = handle.closest('.meta-row') || handle;
    /* 마우스는 기다리지 않습니다 — 움직이는 순간 시작합니다(pointermove) */
    if(!byMouse) timer = setTimeout(()=> begin(visualEl), HOLD_MS);
  }, {passive:true});

  document.addEventListener('pointermove', (e)=>{
    if(!src) return;
    if(!active){
      const moved = Math.hypot(e.clientX - startX, e.clientY - startY);
      /* 마우스는 조금만 움직이면 시작, 손가락은 같은 움직임이 '스크롤하려던 것' */
      if(byMouse){ if(moved > MOUSE_START_PX) begin(visualEl); }
      else if(moved > MOVE_TOLERANCE) cleanup();
      if(!active) return;
    }
    e.preventDefault();
    ghost.style.left = ((e.clientX - offX) / ghostZ) + 'px';
    ghost.style.top  = ((e.clientY - offY) / ghostZ) + 'px';

    // 고스트 자신이 잡히지 않게 잠깐 숨기고 아래 요소를 찾습니다
    ghost.style.display = 'none';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    ghost.style.display = '';

    if(under !== lastTarget){
      if(lastTarget) fire(lastTarget, 'dragleave', e.clientX, e.clientY);
      lastTarget = under;
    }
    if(under) fire(under, 'dragover', e.clientX, e.clientY);
  }, {passive:false});

  const finish = (e)=>{
    if(!src) return;
    if(!active){ cleanup(); return; }
    const source = src;
    ghost.style.display = 'none';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if(under) fire(under, 'drop', e.clientX, e.clientY);
    /* 감춘 원본을 dragend **전에** 되돌립니다 — dragend 에서 DOM 을 그대로 저장하는
       곳(라벨 줄)이 감춘 상태까지 저장했습니다. */
    if(visualEl) visualEl.style.visibility = '';
    fire(source, 'dragend', e.clientX, e.clientY);

    /* 손을 떼면 브라우저가 click 을 한 번 더 보냅니다.
       그대로 두면 방금 옮긴 썸네일의 선택이 토글되므로 한 번만 막습니다. */
    const block = (ev)=>{ ev.stopPropagation(); ev.preventDefault(); };
    document.addEventListener('click', block, {capture:true, once:true});
    setTimeout(()=> document.removeEventListener('click', block, {capture:true}), 400);

    cleanup();
  };
  document.addEventListener('pointerup', finish);
  document.addEventListener('pointercancel', ()=> cleanup());
  /* 창 밖에서 손을 떼면 pointerup 이 오지 않습니다 — 그대로 두면 복제본이
     화면에 붙은 채 남습니다. */
  window.addEventListener('blur', ()=> cleanup());
}

/* ---- 라이트박스 좌우 스와이프 ---- */
function initLightboxSwipe(){
  const bind = (id, onStep)=>{
    const el = document.getElementById(id);
    if(!el) return;
    let x0 = null, y0 = 0;
    el.addEventListener('touchstart', (e)=>{
      if(e.touches.length !== 1){ x0 = null; return; }
      x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
    }, {passive:true});
    el.addEventListener('touchend', (e)=>{
      if(x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      const dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if(Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
      onStep(dx < 0 ? 1 : -1);     // 왼쪽으로 밀면 다음 장
    }, {passive:true});
  };
  bind('lightbox', (d)=> stepGalleryLightbox(d));
  bind('arcLightbox', (d)=> stepArcLightbox(d));
}
/* stepArcLightbox 는 첨부 크게보기 쪽(openArcLightbox 근처)에 있습니다.
   여기에도 같은 이름의 함수가 하나 더 있었는데, 함수 선언은 뒤에 있는 것이
   이겨서 화살표·스와이프·키보드가 전부 이쪽 — 애니메이션 없이 곧바로
   갈아끼우는 쪽 — 을 쓰고 있었습니다. 갤러리와 같은 밀림 효과를 넣으면서
   지웠습니다. 같은 이름을 다시 만들지 마세요. */
/* ---- 라이트박스 키보드 좌우 ---- */
function initLightboxKeys(){
  document.addEventListener('keydown', (e)=>{
    if(e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    /* 글을 쓰는 중이면 화살표는 글자 사이를 옮기는 키입니다 — 가로채면 안 됩니다.
       (크게보기가 열려 있는 동안에도 뒤에서 편집 중일 수 있습니다) */
    const t = e.target;
    if(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    /* 첨부 크게보기가 갤러리 크게보기보다 위에 뜨므로(z-index 700 대 200)
       둘 다 열려 있으면 위에 있는 쪽이 먼저입니다. */
    if(document.getElementById('arcLightbox').classList.contains('open')){
      e.preventDefault(); stepArcLightbox(dir); return;
    }
    if(document.getElementById('lightbox').classList.contains('open')){
      e.preventDefault(); stepGalleryLightbox(dir);
    }
  });
}

/* ---- 화면 크기가 바뀌면 한 페이지 장수가 달라지므로 다시 그립니다 ---- */
/* ---- ARCHIVE 검색줄의 자리 ----
   데스크톱: 머리줄의 폴더 고르개 왼쪽(마크업 그대로).
   폰: 목록 아래, 쪽 번호 밑 — #archiveBody 의 **바로 뒤 형제**로 옮깁니다.
   #archiveBody 안은 renderArchive 가 통째로 다시 쓰므로 거기 넣으면 사라집니다.
   요소를 옮기기만 하므로 걸어 둔 이벤트(검색·분류 고르개)는 그대로 따라갑니다.
   화면 폭이 바뀔 때마다 initResponsiveWatch 가 다시 부릅니다. */
function placeArcSearch(){
  const bar = document.getElementById('arcSearchBar');
  const view = document.getElementById('view-archive');
  const body = document.getElementById('archiveBody');
  /* 폴더 고르개가 상단바 아래 탭 줄로 나가면서, PC 에서는 검색줄을 상단바의 단추
     묶음 안으로 돌려놓습니다(예전엔 폴더 단추 앞이 자리였습니다). */
  const actions = view.querySelector('.topbar .topbar-actions');
  if(!bar || !view || !body || !actions) return;
  if(isMobileWidth()){
    if(bar.previousElementSibling !== body) body.after(bar);
  }else if(bar.parentElement !== actions){
    actions.insertBefore(bar, actions.firstChild);
  }
}
placeArcSearch();

/* ---- LOG 검색줄의 자리 (PAIR·OC 두 벌) ----
   데스크톱: 도구줄 안, 선택·추가 단추의 **왼쪽**. 펼쳐지며 늘어나는 폭이 왼쪽
   (폴더 탭 쪽)으로만 자라서 단추가 움직이지 않습니다.
   폰: 목록 아래(쪽 번호 밑) — .log-list 의 바로 뒤 형제로 옮깁니다. 도구줄에는
   폴더 탭·선택·추가가 이미 꽉 차 있어서 편집 모드에 검색까지 넣을 자리가 없고,
   ARCHIVE 와 같은 자리로 맞춥니다. .log-list 안은 다시 그릴 때마다 지워지므로
   그 안에는 넣지 않습니다. 요소를 옮기기만 하므로 이벤트는 그대로 따라갑니다
   (initLogRoot 는 host.root 안에서 class 로 찾습니다). */
function placeLogSearch(){
  [PAIR_LOG_HOST, OC_LOG_HOST].forEach(host=>{
    const root = host && host.root;
    if(!root) return;
    const bar  = root.querySelector('.log-search');
    const list = root.querySelector('.log-list');
    const btns = root.querySelector('.log-pane-toolbar .log-tool-btns');
    if(!bar || !list || !btns) return;
    if(isMobileWidth()){
      if(bar.previousElementSibling !== list) list.after(bar);
    }else if(bar.nextElementSibling !== btns){
      btns.before(bar);
    }
  });
}
placeLogSearch();

function initResponsiveWatch(){
  const onChange = ()=>{
    placeArcSearch();
    placeLogSearch();
    /* 위젯은 폰과 PC 에서 보이는 것이 다릅니다 — 팝업은 폰에서 숨기고,
       사이드바 위젯은 '폰 숨김' 을 켜둔 것만 빠집니다. */
    renderWidgets();
    galleryPage = 1;
    /* LOG 는 폰에서 줄 목록, PC 에서 카드로 아예 다르게 그리므로 함께 다시 그립니다.
       (host 는 지금 열려 있는 창 기준으로 이미 맞춰져 있습니다 — 창은 한 번에 하나뿐) */
    const p = getCurrentPost();
    if(p && pairDetailOpen()){ renderGallery(p); renderLogList(p); }
    const o = getCurrentOc();
    if(o && ocDetailOpen()){ renderGallery(o); renderLogList(o); }
    /* ARCHIVE 도 PROMPT 가 8 ↔ 4 로 달라지므로 첫 페이지로 되돌립니다.
       OOC·ETC 줄 수는 화면 높이에 맞춰 잰 값이라 다시 재게 지워 둡니다. */
    arcPage = 1;
    arcRowsPerPage = 0;
    oocCardsPerPage = 0;
    /* LOG 표의 줄 수도 같은 이유로 다시 재게 지웁니다 (위 renderLogList 가
       이미 불렸으므로, 다음에 그릴 때 새로 잽니다) */
    logRowsPerPage = 0;
    if(document.getElementById('view-archive').classList.contains('active')) renderArchive();
    /* PAIR·OC 목록도 한 페이지 개수가 달라지므로(8 ↔ 4) 첫 페이지로 되돌리고 다시 그립니다 */
    /* INFO 를 옆으로 넘겨 둔 채 PC 로 돌아오면 칸이 밀린 채 남습니다 */
    pdInfoPager?.set(0, false);
    ocInfoPager?.set(0, false);
    pairPage = 1; ocPage = 1;
    if(document.getElementById('view-pair').classList.contains('active')) renderPairPosts();
    if(document.getElementById('view-oc').classList.contains('active')) renderOcPosts();
    /* PC ↔ 폰 사이에서 '나와있음'을 읽는 곳이 달라지므로(stickerOut) 다시 그리고,
       클립이 붙는 자리도 창 모양을 따라 달라집니다 */
    renderStickers();
    positionStickerDrawer();
    /* 커서 이펙트는 폰에서 도는 일이 없으니, 경계를 넘을 때 켜고 끔니다 */
    applyCursorFx();
  };
  window.matchMedia(MOBILE_MQ).addEventListener('change', onChange);
  window.matchMedia(SHORT_MQ).addEventListener('change', onChange);

  /* ---- 중단점을 넘지 않는 크기 변화 ----
     위 두 줄은 폰↔PC 처럼 **경계를 넘을 때만** 울립니다. 창을 작게 연 채
     ARCHIVE 에 들어갔다가 크게 늘리면 경계를 넘지 않는 한 아무 일도 일어나지
     않아, 화면에 자리가 남는데도 한 쪽에 담기는 글 수가 그대로였습니다
     (다른 카테고리에 갔다 오면 새로 그리면서 저절로 고쳐졌습니다).
     fitArchiveRows/fitLogRows 는 **이미 그려진 표를 재서 달라졌을 때만** 다시
     그리므로 여기서는 부르기만 하면 됩니다 — 줄 수가 같으면 아무 일도
     일어나지 않고, 볼 수 없는 화면(높이 0)이면 스스로 물러납니다.
     PROMPT 와 PAIR·OC 격자는 한 쪽 개수가 CSS 의 행×열로 고정이라
     경계를 넘을 때만 달라집니다 — 여기서 할 일이 없습니다.
     연달아 오는 resize 는 120ms 로 모읍니다(끌어서 늘리는 동안 매 프레임
     다시 그리지 않게). */
  let refitTimer = 0;
  window.addEventListener('resize', ()=>{
    clearTimeout(refitTimer);
    refitTimer = setTimeout(()=>{
      if(document.getElementById('view-archive')?.classList.contains('active')){ if(oocCardMode()) fitOocCards(); else fitArchiveRows(); }
      fitLogRows();   // 열려 있는 상세 화면의 LOG 표(폰) — 없으면 그냥 돌아옵니다
    }, 120);
  });
}

/* ============================================================
   스티커
   ------------------------------------------------------------
   화면에 붙여 두는 그림입니다. 창(.app-window)과 빨간 배경 위, 창(모달)보다는
   아래(z-index 30)에 뜹니다.
   · 서랍에서 꺼내기 / 넣기, 끌어서 옮기기, 모서리로 크기 바꾸기 — 보기 모드에서도 됩니다
   · 추가 / 제거 / 문구 편집 — 편집 모드에서만
   저장은 편집 모드일 때만 합니다. 보기 모드에서 옮긴 자리는 그 자리에서만
   기억되고 새로고침하면 원래 자리로 돌아옵니다(쓸 권한이 서버에 없습니다).

   폰(768px 이하)에서는 스티커를 쓰지 않습니다. 창 옆에 여백이 없어 클립이
   상단바 위에 어정쩡하게 떠 있었기 때문입니다(주인 요청). 서랍과 스티커 칸을
   CSS 에서 숨기고, positionStickerDrawer 는 열려 있던 서랍을 닫고 물러납니다.
   아래 stickerOut / stickerLocal 의 폰 갈래는 그대로 둡니다 — 폰에서는 저장된
   '나와있음'을 무시하므로 꺼낼 방법이 없어진 지금은 늘 빈 칸이 되고,
   화면 폭이 오가는 동안에도 저장값이 폰 쪽에서 더럽혀지지 않습니다.
   ============================================================ */
const STICKER_BUBBLE_MS = 3400;
const STICKER_DEFAULT_W = 130;
/* style.css 의 .sticker.dropping / .sticker.squishing 규칙과 같아야 합니다 */
const STICKER_DROP_MS = 580;
/* 눌렀을 때의 움직임 — 스티커마다 고릅니다(s.anim).
   **시간은 CSS 의 .sticker[data-play=…] 와 쌍입니다** — 한쪽만 고치면 표시를
   떼는 시점이 어긋나 움직임이 끝나기 전에 끊기거나 다음 누름이 안 먹습니다. */
const STICKER_ANIMS = {
  squish: { label: '말랑',     ms: 460 },
  bounce: { label: '통통',     ms: 620 },
  wobble: { label: '도리도리', ms: 600 },
  press:  { label: '꾹',       ms: 300 },
  tilt:   { label: '갸웃',     ms: 550 }
};
const STICKER_ANIM_DEFAULT = 'squish';
function stickerAnimOf(s){
  return (s && STICKER_ANIMS[s.anim]) ? s.anim : STICKER_ANIM_DEFAULT;
}
let stickerRemoveMode = false;
/* 폰 전용, 저장하지 않습니다 */
const stickerLocal = { out:new Set(), pos:new Map() };
let stickerEditId = null;     // 편집 중인 스티커 id (추가면 null)
let stickerDraftSrc = '';     // 창에서 고른 이미지
let stickerDraftLines = [];   // 창에서 '추가'로 담은 문구들
let stickerDraftFlip = false; // 창에서 켜 둔 좌우반전
let stickerDraftAnim = STICKER_ANIM_DEFAULT;  // 창에서 고른 효과
/* 방금 서랍에서 꺼낸 스티커 — 이번에 그릴 때만 떨어지는 움직임을 줍니다.
   그리는 함수는 여러 이유로 불리므로(로그인 상태 바뀜 등), 표시가 남아 있으면
   가만히 있던 스티커까지 다시 떨어집니다. */
const stickerDropIds = new Set();

function normalizeStickers(list){
  if(!Array.isArray(list)) return [];
  return list.filter(s=> s && s.src).map(s=>({
    id: s.id || (Date.now() + Math.floor(Math.random()*1000)),
    src: s.src,
    lines: Array.isArray(s.lines) ? s.lines.filter(t=> typeof t === 'string') : [],
    w: Number(s.w) > 0 ? Number(s.w) : STICKER_DEFAULT_W,
    x: Number.isFinite(s.x) ? s.x : 50,
    y: Number.isFinite(s.y) ? s.y : 50,
    flip: !!s.flip,
    /* 모르는 이름이 저장돼 있으면 기본으로 돌려놓습니다.
       이 줄을 빼면 anim 이 다음 불러올 때 통째로 지워지고 그게 저장됩니다. */
    anim: STICKER_ANIMS[s.anim] ? s.anim : STICKER_ANIM_DEFAULT,
    out: !!s.out
  }));
}
function saveStickers(){ return storageSet('stickers', state.stickers); }
/* 폰에서는 저장된 out 을 무시하고 이 화면에서 꺼낸 것만 봅니다 */
function stickerOut(s){ return isMobileWidth() ? stickerLocal.out.has(s.id) : !!s.out; }
function stickerPos(s){
  const p = isMobileWidth() ? stickerLocal.pos.get(s.id) : null;
  return p || { x:s.x, y:s.y };
}
/* 꺼낼 때마다 새 자리에 나옵니다. 스티커 크기를 감안해 가장자리는 비워 둡니다. */
function randomStickerPos(){ return { x: 8 + Math.random()*60, y: 10 + Math.random()*60 }; }

/* 그림자 켜기/끄기 — 화면과 체크칸을 한 번에 맞춥니다.
   그리는 것은 CSS(.sticker-layer.st-shadow)가 하고, 여기서는 표시만 붙입니다. */
function applyStickerShadow(){
  const layer = document.getElementById('stickerLayer');
  if(layer) layer.classList.toggle('st-shadow', !!state.stickerShadow);
  const chk = document.getElementById('sdShadowChk');
  if(chk) chk.checked = !!state.stickerShadow;
}
document.getElementById('sdShadowChk')?.addEventListener('change', (e)=>{
  if(!isLoggedIn){ e.target.checked = !!state.stickerShadow; return; }
  state.stickerShadow = e.target.checked;
  applyStickerShadow();
  storageSet('stickerShadow', state.stickerShadow);
});

/* 스티커 위젯이 켜져 있고 이 화면에 놓일 수 있는가 — 꺼져 있으면 꺼내 둔
   스티커도 보이지 않아야 합니다(서랍이 없으면 도로 넣을 길이 없습니다). */
function stickerWidgetLive(){
  if(typeof wgFind !== 'function') return true;        // 위젯 체계가 아직 없으면 예전대로
  const w = wgFind('sticker');
  if(!w) return true;
  if(!w.on) return false;
  if(isMobileWidth()) return false;                    // 폰에서는 원래 스티커를 쓰지 않습니다
  return true;
}
function renderStickers(){
  const layer = document.getElementById('stickerLayer');
  if(!layer) return;
  if(!stickerWidgetLive()){ layer.innerHTML = ''; return; }
  const removing = stickerRemoveMode && isLoggedIn;
  layer.classList.toggle('removing', removing);
  layer.classList.toggle('st-shadow', !!state.stickerShadow);
  layer.innerHTML = '';
  state.stickers.forEach(s=>{
    if(!stickerOut(s)) return;
    const el = document.createElement('div');
    el.className = 'sticker' + (s.flip ? ' flipped' : '');
    el.dataset.id = s.id;
    const pos = stickerPos(s);
    el.style.left  = pos.x + '%';
    el.style.top   = pos.y + '%';
    el.style.width = (s.w || STICKER_DEFAULT_W) + 'px';

    const img = document.createElement('img');
    img.alt = ''; img.draggable = false;
    const url = imgUrl(s.src);
    if(url) img.src = url;                     // 빈 문자열은 넣지 않습니다 (error 가 즉시 납니다)
    whenImgArrives(s.src, el, ()=>{ const u = imgUrl(s.src); if(u) img.src = u; });
    el.appendChild(img);

    const size = document.createElement('button');
    size.type = 'button'; size.className = 'sticker-size'; size.title = '크기 조절';
    el.appendChild(size);

    const del = document.createElement('button');
    del.type = 'button'; del.className = 'sticker-del'; del.title = '스티커 지우기';
    del.innerText = '✕';
    del.addEventListener('click', (e)=>{ e.stopPropagation(); deleteSticker(s); });
    el.appendChild(del);

    /* 떨어지고 나면 클래스를 반드시 떼야 합니다. 붙은 채로 두면, 나중에 눌러서
       .squishing 이 붙었다 떨어질 때 animation-name 이 st-drop 으로 되돌아가면서
       가만히 있던 스티커가 다시 떨어집니다("넣자마자 누르면 두 움직임이 겹친다").
       animationend 대신 타이머를 쓰는 것은, 화면이 안 보이는 탭에서는
       애니메이션이 돌지 않아 그 사건이 영영 오지 않기 때문입니다. */
    if(stickerDropIds.has(s.id)) playSticker(el, 'drop');
    bindStickerDrag(el, s);
    bindStickerResize(size, el, s);
    layer.appendChild(el);
  });
  stickerDropIds.clear();
  renderStickerDrawer();
}

/* 끌어서 옮기기. HTML5 드래그가 아니라 포인터 이벤트라서 브라우저가 만드는
   반투명 고스트가 없습니다 — 불투명도를 유지한 채 그대로 따라옵니다.
   움직이지 않고 뗐으면 '누른 것'으로 보고 말풍선을 띄웁니다. */
function bindStickerDrag(el, s){
  let sx=0, sy=0, ox=0, oy=0, moved=false, dragging=false;
  el.addEventListener('pointerdown', (e)=>{
    if(e.button != null && e.button !== 0) return;
    if(e.target.closest('.sticker-del, .sticker-size')) return;
    const r = el.getBoundingClientRect();
    dragging = true; moved = false;
    sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
    el.classList.add('dragging');
    try{ el.setPointerCapture(e.pointerId); }catch(_){}
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e)=>{
    if(!dragging) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if(!moved && Math.abs(dx) + Math.abs(dy) < 5) return;   // 손떨림은 누름으로 봅니다
    moved = true;
    setStickerPos(el, s, ox + dx, oy + dy);
  });
  const end = (e)=>{
    if(!dragging) return;
    dragging = false;
    el.classList.remove('dragging');
    try{ el.releasePointerCapture(e.pointerId); }catch(_){}
    if(moved){ commitStickerChange(); return; }
    playSticker(el, stickerAnimOf(s));   // 눌린 것은 스티커 자신이 반응합니다 (모양은 골라 둘 수 있습니다)
    speakSticker(el, s);        // 말풍선은 움직임 없이 그냥 뜹니다
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
/* 자리는 화면 크기에 대한 %로 둡니다 — 창 크기가 달라져도 같은 자리에 옵니다.
   최소 30px 은 화면 안에 남겨 두어 끌어다 잃어버리는 일이 없게 합니다. */
function setStickerPos(el, s, left, top){
  const w = el.offsetWidth, h = el.offsetHeight;
  const vw = window.innerWidth || 1, vh = window.innerHeight || 1;
  const x = clamp(left, -w + 30, vw - 30) / vw * 100;
  const y = clamp(top,  -h + 30, vh - 30) / vh * 100;
  el.style.left = x + '%';
  el.style.top  = y + '%';
  if(isMobileWidth()) stickerLocal.pos.set(s.id, { x, y });
  else { s.x = x; s.y = y; }
}
/* 폰에서 옮긴 자리는 저장하지 않습니다(위 주석 참고).
   보기 모드에서는 쓸 권한이 없으므로 화면에만 남습니다. */
function commitStickerChange(){
  if(isMobileWidth() || !isLoggedIn) return;
  saveStickers();
}
/* 가로만 바꾸고 세로는 img 의 height:auto 가 따라오므로 원본 비율이 유지됩니다 */
function bindStickerResize(handle, el, s){
  let sw=0, sx=0, active=false;
  handle.addEventListener('pointerdown', (e)=>{
    active = true; sx = e.clientX; sw = el.offsetWidth;
    try{ handle.setPointerCapture(e.pointerId); }catch(_){}
    e.preventDefault(); e.stopPropagation();
  });
  handle.addEventListener('pointermove', (e)=>{
    if(!active) return;
    const w = clamp(Math.round(sw + (e.clientX - sx)), 40, 640);
    el.style.width = w + 'px';
    s.w = w;
  });
  const end = (e)=>{
    if(!active) return;
    active = false;
    try{ handle.releasePointerCapture(e.pointerId); }catch(_){}
    if(isLoggedIn) saveStickers();
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}
/* 눌렀을 때 스티커가 말랑하게 눌렸다 늘어납니다.
   연달아 눌러도 다시 돌도록, 클래스를 뗀 뒤 한 번 강제로 계산시키고 다시 붙입니다 —
   껐다 켜기를 한 흐름에 하면 크롬은 '바뀐 게 없다'고 보고 아무 것도 하지 않습니다. */
function playSticker(el, name){
  /* **클래스 여러 개가 아니라 data-play 하나로** 가르는 까닭: 예전에는
     .dropping 과 .squishing 이 같은 힘의 규칙 둘로 animation 을 다퉈서,
     한쪽을 떼면 animation-name 이 다른 쪽으로 되살아나 가만히 있던 스티커가
     다시 떨어졌습니다. 표시가 하나뿐이면 다툴 자식이 없습니다. */
  if(!el) return;
  el.removeAttribute('data-play');
  void el.offsetWidth;
  el.setAttribute('data-play', name);
  clearTimeout(el._playTimer);
  const ms = (name === 'drop') ? STICKER_DROP_MS
           : (STICKER_ANIMS[name] ? STICKER_ANIMS[name].ms : STICKER_ANIMS[STICKER_ANIM_DEFAULT].ms);
  el._playTimer = setTimeout(()=> el.removeAttribute('data-play'), ms + 40);
}
/* 문구가 여러 개면 누를 때마다 무작위로 하나. 바로 앞에 나온 것은 피합니다 */
function speakSticker(el, s){
  const lines = (s.lines || []).filter(t=> t && t.trim());
  if(!lines.length) return;
  let i = Math.floor(Math.random() * lines.length);
  if(lines.length > 1 && i === el._lastLine) i = (i + 1) % lines.length;
  el._lastLine = i;
  el.querySelectorAll('.sticker-bubble').forEach(b=> b.remove());
  const b = document.createElement('div');
  b.className = 'sticker-bubble';
  b.innerText = lines[i];
  el.appendChild(b);
  clearTimeout(el._bubbleTimer);
  el._bubbleTimer = setTimeout(()=> b.remove(), STICKER_BUBBLE_MS);
}

/* ---- 서랍 ---- */
function renderStickerDrawer(){
  const list = document.getElementById('sdList');
  if(!list) return;
  const drawer = document.getElementById('stickerDrawer');
  drawer.classList.toggle('removing', stickerRemoveMode && isLoggedIn);
  list.innerHTML = '';
  if(!state.stickers.length){
    const n = document.createElement('div');
    n.className = 'sd-empty';
    n.innerText = isLoggedIn ? '아직 스티커가 없어요. ＋ 추가로 만들어 주세요.' : '아직 스티커가 없어요.';
    list.appendChild(n);
  }
  state.stickers.forEach(s=>{
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sd-item'; b.dataset.id = s.id;
    b.title = stickerOut(s) ? '서랍에 넣기' : '꺼내기';
    b.classList.toggle('out', stickerOut(s));
    b.classList.toggle('flipped', !!s.flip);
    const im = document.createElement('img');
    im.alt = ''; im.draggable = false;
    const u = imgUrl(s.src);
    if(u) im.src = u;
    whenImgArrives(s.src, b, ()=>{ const v = imgUrl(s.src); if(v) im.src = v; });
    b.appendChild(im);
    if(isLoggedIn){
      const ed = document.createElement('span');
      ed.className = 'sd-edit'; ed.innerText = '✎'; ed.title = '이미지·문구 고치기';
      b.appendChild(ed);
      const del = document.createElement('span');
      del.className = 'sticker-del'; del.innerText = '✕'; del.title = '스티커 지우기';
      b.appendChild(del);
    }
    b.addEventListener('click', (e)=>{
      if(e.target.closest('.sticker-del')){ deleteSticker(s); return; }
      if(e.target.closest('.sd-edit')){ openStickerModal(s); return; }
      toggleStickerOut(s);
    });
    list.appendChild(b);
  });
  const rm = document.getElementById('sdRemoveBtn');
  if(rm) rm.classList.toggle('on', stickerRemoveMode);
}
function toggleStickerOut(s){
  if(isMobileWidth()){
    if(stickerLocal.out.has(s.id)) stickerLocal.out.delete(s.id);
    else{
      stickerLocal.out.add(s.id);
      stickerLocal.pos.set(s.id, randomStickerPos());
      stickerDropIds.add(s.id);
    }
  }else{
    s.out = !s.out;
    if(s.out){
      const p = randomStickerPos(); s.x = p.x; s.y = p.y;
      stickerDropIds.add(s.id);
    }
    if(isLoggedIn) saveStickers();
  }
  renderStickers();
}
async function deleteSticker(s){
  if(!isLoggedIn) return;
  if(!await siteConfirm('이 스티커를 지울까요? 서랍에서도 사라집니다.')) return;
  state.stickers = state.stickers.filter(x=> x.id !== s.id);
  stickerLocal.out.delete(s.id); stickerLocal.pos.delete(s.id);
  await saveStickers();
  renderStickers();
}

/* ---- 추가 / 편집 창 ---- */
function paintStickerPreview(){
  const box = document.getElementById('stPreview');
  if(!box) return;
  box.innerHTML = '';
  box.classList.toggle('flipped', stickerDraftFlip);
  const fb = document.getElementById('stFlipBtn');
  if(fb) fb.classList.toggle('on', stickerDraftFlip);
  if(!stickerDraftSrc){
    const t = document.createElement('span'); t.innerText = '없음';
    box.appendChild(t); return;
  }
  const im = document.createElement('img');
  im.alt = '';
  const u = imgUrl(stickerDraftSrc);
  if(u) im.src = u;
  box.appendChild(im);
}
/* 문구는 '추가'로 하나씩 담습니다 — 엔터를 구분자로 쓰면 여러 줄짜리 문구를
   아예 넣을 수 없기 때문입니다. 담긴 것은 아래에 줄바꿈까지 그대로 보여줍니다. */
/* 효과 고르개. 누르면 바로 위 미리보기에서 그 움직임을 돌려 보여 줍니다 —
   이름만 보고 고르는 것보다 한 번 보는 쪽이 빠릅니다. */
function renderStickerAnimRow(){
  const row = document.getElementById('stAnimRow');
  if(!row) return;
  row.innerHTML = '';
  Object.keys(STICKER_ANIMS).forEach(name=>{
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn-ghost' + (name === stickerDraftAnim ? ' on' : '');
    b.innerText = STICKER_ANIMS[name].label;
    b.addEventListener('click', ()=>{
      stickerDraftAnim = name;
      row.querySelectorAll('.btn-ghost').forEach(x=> x.classList.remove('on'));
      b.classList.add('on');
      playSticker(document.getElementById('stPreview'), name);
    });
    row.appendChild(b);
  });
}
function renderStickerLines(){
  const box = document.getElementById('stLineList');
  if(!box) return;
  box.innerHTML = '';
  stickerDraftLines.forEach((t, i)=>{
    const row = document.createElement('div');
    row.className = 'st-line-row';
    const no = document.createElement('span');
    no.className = 'st-line-no';
    no.innerText = String(i + 1).padStart(2, '0');
    const txt = document.createElement('div');
    txt.className = 'st-line-text';
    txt.innerText = t;
    const del = document.createElement('button');
    del.type = 'button'; del.className = 'st-line-del'; del.title = '이 문구 빼기';
    del.innerText = '✕';
    del.addEventListener('click', ()=>{ stickerDraftLines.splice(i, 1); renderStickerLines(); });
    row.appendChild(no); row.appendChild(txt); row.appendChild(del);
    box.appendChild(row);
  });
}
function addStickerLine(){
  const input = document.getElementById('stLineInput');
  /* 줄바꿈은 살리고 각 줄의 앞뒤 공백과 위아래 빈 줄만 다듬습니다 —
     말풍선은 가운데 정렬이라 앞에 붙은 공백이 그대로 밀림으로 보입니다. */
  const t = input.value.split('\n').map(l=> l.trim()).join('\n').replace(/^\n+|\n+$/g, '');
  if(!t.trim()) return;
  stickerDraftLines.push(t);
  input.value = '';
  input.focus();
  renderStickerLines();
}
function openStickerModal(s){
  if(!isLoggedIn) return;
  stickerEditId = s ? s.id : null;
  stickerDraftSrc = s ? s.src : '';
  stickerDraftLines = s ? (s.lines || []).slice() : [];
  stickerDraftFlip = s ? !!s.flip : false;
  stickerDraftAnim = stickerAnimOf(s);
  renderStickerAnimRow();
  document.getElementById('stickerModalHeading').innerText = s ? '스티커 편집' : '스티커 추가';
  document.getElementById('stLineInput').value = '';
  document.getElementById('stError').innerText = '';
  renderStickerLines();
  paintStickerPreview();
  openModal('modalSticker');
}
/* ---- 서랍 자리 ----
   서랍은 이제 사이드바 흐름 안(뮤직 위젯 바로 위)에 그냥 놓입니다. 자리를
   잡아 줄 일이 없어 이 함수는 **폰에서 열린 서랍을 닫는 일만** 합니다.

   예전에는 창(.app-window) 오른쪽 펀치 구멍 줄에 끼워진 종이집게였고,
   창이 화면 가운데에 놓이고 크기가 뷰포트에 따라 달라져서 CSS 로는 그 자리를
   짚을 수 없었습니다. 그래서 창을 재서 left/top 을 직접 넣어 주었습니다.
   펀치 줄을 걷어내면서 그 장치도 함께 사라졌습니다. */
function positionStickerDrawer(){
  const d = document.getElementById('stickerDrawer');
  if(!d) return;
  /* 폰에서는 서랍을 쓰지 않습니다(CSS 에서 숨김). 화면이 좁아지는 순간
     열려 있던 서랍은 닫아 둡니다 — 다시 넓어졌을 때 열린 채로 튀어나오지
     않게 하려는 것입니다. */
  if(isMobileWidth()){
    clearTimeout(sdCloseTimer);
    d.classList.remove('open','closing');
  }
}

/* 서랍 닫기 — 떠오르던 움직임을 거꾸로 돌립니다.
   style.css 의 .sticker-drawer.closing 규칙(.26s)과 같아야 합니다. */
const SD_CLOSE_MS = 280;
let sdCloseTimer = null;
function openStickerDrawer(){
  const drawer = document.getElementById('stickerDrawer');
  if(!drawer) return;
  clearTimeout(sdCloseTimer);
  drawer.classList.remove('closing');
  drawer.classList.add('open');
  renderStickerDrawer();
}
function closeStickerDrawer(){
  const drawer = document.getElementById('stickerDrawer');
  if(!drawer || !drawer.classList.contains('open')) return;
  if(drawer.classList.contains('closing')) return;   // 판정을 타이머 지우기보다 먼저
  clearTimeout(sdCloseTimer);
  drawer.classList.add('closing');
  sdCloseTimer = setTimeout(()=> drawer.classList.remove('open','closing'), SD_CLOSE_MS);
  /* 서랍을 닫으면 제거 모드도 함께 풉니다 — ✕ 만 남아 있으면 무섭습니다 */
  if(stickerRemoveMode){ stickerRemoveMode = false; renderStickers(); }
}
function initStickers(){
  const drawer = document.getElementById('stickerDrawer');
  if(!drawer) return;
  /* 서랍은 사이드바 흐름 안에 있어 자리를 잡아 줄 일이 없습니다.
     크기가 바뀔 때 부르는 것은 폰 폭으로 좁아지면 열린 서랍을 닫기
     위해서입니다(positionStickerDrawer 설명 참고). */
  positionStickerDrawer();
  window.addEventListener('resize', positionStickerDrawer);
  document.getElementById('stickerHandle').addEventListener('click', ()=>{
    if(drawer.classList.contains('open') && !drawer.classList.contains('closing')) closeStickerDrawer();
    else openStickerDrawer();
  });
  document.addEventListener('keydown', (e)=>{
    if(e.key !== 'Escape') return;
    if(document.querySelector('.modal-overlay.open')) return;   // 창이 열려 있으면 그쪽이 임자
    closeStickerDrawer();
  });

  document.getElementById('stLineAddBtn').addEventListener('click', addStickerLine);
  document.getElementById('sdAddBtn').addEventListener('click', ()=> openStickerModal(null));
  document.getElementById('sdRemoveBtn').addEventListener('click', ()=>{
    stickerRemoveMode = !stickerRemoveMode;
    renderStickers();
  });

  /* 미리보기 칸이 곧 '이미지 고르기' 단추입니다 (올리면 ＋) */
  const stPrevBox = document.getElementById('stPreview');
  stPrevBox.addEventListener('keydown', e=>{
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); stPrevBox.click(); }
  });
  stPrevBox.addEventListener('click', ()=>{
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*';
    input.onchange = async ()=>{
      const f = input.files[0]; if(!f) return;
      stickerDraftSrc = await fileToDataUrl(f);
      document.getElementById('stError').innerText = '';
      paintStickerPreview();
    };
    input.click();
  });

  /* 좌우반전 — 그림 자체는 그대로 두고 그리기만 뒤집습니다(CSS scaleX(-1)).
     미리보기에도 바로 반영해 어느 쪽인지 보고 저장할 수 있게 합니다. */
  document.getElementById('stFlipBtn').addEventListener('click', ()=>{
    stickerDraftFlip = !stickerDraftFlip;
    paintStickerPreview();
  });

  bindOnce(document.getElementById('stSaveBtn'), async ()=>{
    if(!stickerDraftSrc){
      document.getElementById('stError').innerText = '이미지를 먼저 골라주세요.';
      return;
    }
    /* 창을 닫지 않고 저장을 누른 경우를 위해, 적다 만 문구도 함께 담아 줍니다 */
    addStickerLine();
    const lines = stickerDraftLines.slice();
    const cur = stickerEditId ? state.stickers.find(x=> x.id === stickerEditId) : null;
    if(cur){
      cur.src = stickerDraftSrc;
      cur.lines = lines;
      cur.flip = stickerDraftFlip;
      cur.anim = stickerDraftAnim;
    }else{
      const p = randomStickerPos();
      const made = { id: Date.now(), src: stickerDraftSrc, lines, flip: stickerDraftFlip,
                     anim: stickerDraftAnim,
                     w: STICKER_DEFAULT_W, x: p.x, y: p.y, out: true };
      state.stickers.push(made);
      stickerDropIds.add(made.id);          // 만들자마자 툭 떨어지며 나옵니다
      if(isMobileWidth()){
        /* 폰에서 만든 것은 그 화면에서 바로 보이게 하되 저장값은 건드리지 않습니다 */
        made.out = false;
        stickerLocal.out.add(made.id);
        stickerLocal.pos.set(made.id, p);
      }
    }
    await saveStickers();
    closeModal('modalSticker');
    renderStickers();
  });
}

async function boot(){
  initStickers();
  initPairImageAdjusters();
  initSaveIndicator();
  /* 용량 게이지 — 불러오기·저장·미사용 사진 정리가 끝날 때마다 다시 그립니다 */
  window.SiteStore.onStorageChange(renderStorageMeter);
  renderStorageMeter();
  initFolderModal();
  initFolderUnlock();
  /* 갤러리·LOG 는 PAIR 상세와 OC 상세 두 곳에서 같은 코드로 돕니다 */
  initGalleryRoot(PAIR_GALLERY_HOST);
  initGalleryRoot(OC_GALLERY_HOST);
  initLogRoot(PAIR_LOG_HOST);
  initLogRoot(OC_LOG_HOST);
  syncLogWideBtns();   // 단추 글자는 상태에서 읽으므로 처음 한 번 채워 둡니다
  initOcDetail();
  /* PAIR 상세도 OC 와 같은 방식으로 장을 넘깁니다 */
  bindPageGestures(document.querySelector('#view-pair-detail .pd-tab-content'),
    (d)=> setPdPage(pdPageIdx + d), '.pd-tab-pane');
  initSidePagers();
  initMobileDrawer();
  initHomeTouchNav();
  initLightboxSwipe();
  initLightboxKeys();
  initDragEngine();
  initResponsiveWatch();
  initContentBlocks();
  initSizeBoxes();

  window.SiteStore.onAuthChange((admin)=>{
    if(!admin) previewMode = false;          // 정말 로그아웃하면 미리보기도 끝납니다
    isLoggedIn = admin && !previewMode;
    syncPreviewBadge();
    // 로그인/로그아웃 시 비밀 폴더 열람 기록을 비운다.
    // (편집 모드에서 열어둔 폴더가 보기 모드로 돌아온 뒤에도 열려 있으면 안 된다)
    secretUnlocked = false;
    applyEditMode();
    const post = getCurrentPost();
    if(post && pairDetailOpen()) renderGallery(post);
    const oc = getCurrentOc();
    if(oc && ocDetailOpen()) renderGallery(oc);
  });

  /* 사진이 도착할 때마다 그 자리만 다시 칠합니다 */
  window.SiteStore.onBlobs(flushPendingPaints);
  initPhotoIndicator();

  try{
    await window.SiteStore.load();
  }catch(e){
    console.error('데이터를 불러오지 못했습니다.', e);
    showLoadError();
    return;
  }
  await loadState();

  /* 첫 화면(HOME)에 보이는 사진을 대기열 맨 앞으로 — renderAll 이
     안 보이는 목록까지 전부 그리면서 순서를 밀어냈을 수 있습니다. */
  prefetchImgs([state.profile, state.homeBanner, state.cards]);

  /* 기다리던 자리를 이제 엽니다 — 사이드바는 어느 화면에서든 보이므로
     HOME 이 켜져 있는지와 상관없이 부릅니다. */
  revealAfterLoad();
  /* 링크로 들어왔으면 이제 그 글로 갑니다 — 글을 찾으려면 데이터가 있어야
     하므로 여기가 가장 이른 자리입니다(그 전까지는 로딩 막이 덮고 있습니다). */
  safely('주소 길잡이', rtRoute);
  rtBootDone();
  /* HOME 들어오는 움직임은 여기서 처음 겁니다. 첫 화면은 index.html 에서
     .active 로 켜져 있어 activateView 를 지나가지 않고, 데이터가 오기 전에
     걸면 빈 배너와 빈 이름이 들어왔다가 나중에 채워집니다. */
  if(document.getElementById('view-home')?.classList.contains('active')) restartHomeIntro(true);
}

/* ------------------------------------------------------------
   저장 상태 표시
   ------------------------------------------------------------
   저장은 자동(입력 후 약 1초)이라 성공/실패가 보이지 않으면
   저장된 줄 알고 창을 닫게 됩니다. 상태를 항상 보여줍니다.
   ------------------------------------------------------------ */
/* ---- PREVIEW (로그인 유지한 채 보기 모드로 보기) ----
   들어가는 길은 ✦ MENU 의 PREVIEW(예전 WRITE 자리 — 주인 결정), 나오는 길은
   오른쪽 아래의 표시. 들어가면 ✦ MENU 가 편집 전용이라 사라지므로 나오는
   단추를 따로 둡니다. 이 표시는 진짜 관리자일 때만 뜹니다. */
function syncPreviewBadge(){
  let el = document.getElementById('previewBadge');
  if(!el){
    el = document.createElement('button');
    el.type = 'button';
    el.id = 'previewBadge';
    el.innerHTML = '<span class="pvb-tag">PREVIEW</span><span class="pvb-act">편집 모드로</span>';
    el.title = '미리보기를 끝내고 편집 모드로 돌아갑니다';
    el.addEventListener('click', ()=> setPreviewMode(false));
    document.body.appendChild(el);
  }
  el.classList.toggle('on', previewMode);
  document.body.classList.toggle('previewing', previewMode);
}
function setPreviewMode(on){
  const admin = !!(window.SiteStore && window.SiteStore.isAdmin);
  if(on && !admin) return;
  previewMode = !!on;
  isLoggedIn = admin && !previewMode;
  secretUnlocked = false;
  if(typeof unlockedFolders !== 'undefined' && unlockedFolders.clear) unlockedFolders.clear();
  syncPreviewBadge();
  applyEditMode();
}

function initSaveIndicator(){
  const el = document.createElement('div');
  el.id = 'saveIndicator';
  el.style.cssText = 'position:fixed;right:14px;bottom:14px;z-index:9998;font-family:inherit;'
    + 'font-size:11px;padding:7px 12px;border:1px solid var(--border);background:var(--bg);'
    + 'color:var(--text);opacity:0;transition:opacity .25s;pointer-events:none;max-width:60vw;';
  document.body.appendChild(el);

  let hideTimer = null;
  const show = (text, sticky, bg, fg)=>{
    el.innerText = text;
    el.style.background = bg || 'var(--bg)';
    el.style.color = fg || 'var(--text)';
    el.style.opacity = '1';
    if(hideTimer) clearTimeout(hideTimer);
    if(!sticky) hideTimer = setTimeout(()=>{ el.style.opacity='0'; }, 1800);
  };

  window.SiteStore.onSaveState((s)=>{
    if(s==='saving') show('저장 중…', true);
    else if(s==='saved') show('저장됨 ✓', false);
    else if(s==='error') show('저장 실패 — 다시 시도 중입니다. 창을 닫지 마세요.', true, '#c1440e', '#fff');
  });

  // 저장되지 않은 변경분이 남은 채로 창을 닫으려 하면 경고
  window.addEventListener('beforeunload', (e)=>{
    if(window.SiteStore.hasUnsaved){ e.preventDefault(); e.returnValue = ''; }
  });
}

/* ------------------------------------------------------------
   저장 용량 게이지 (사이드바 맨 아래, 편집 모드 전용)
   ------------------------------------------------------------
   Firestore 무료 한도는 1 GiB 이고, 이 사이트가 쓰는 용량은 사실상 전부
   사진입니다. 숫자는 firebase-store.js 의 storageStats() 가 냅니다 —
   서버에 다시 묻지 않고 이미 받아 둔 표와 마지막으로 저장한 JSON 만 셉니다.
   ------------------------------------------------------------ */
const SM_WARN_AT = 0.8;
function fmtBytes(n){
  /* 한도(1 GB)가 '1.00 GB' 로 나오지 않게 뒤의 0 은 떼어냅니다 */
  if(n >= 1024*1024*1024) return (n/1024/1024/1024).toFixed(2).replace(/\.?0+$/, '') + ' GB';
  if(n >= 1024*1024)      return (n/1024/1024).toFixed(1) + ' MB';
  if(n >= 1024)           return Math.round(n/1024) + ' KB';
  return n + ' B';
}
function renderStorageMeter(){
  const box = document.getElementById('storageMeter');
  if(!box || !window.SiteStore || !window.SiteStore.storageStats) return;
  const s = window.SiteStore.storageStats();
  const fill = document.getElementById('smFill');
  const pct  = document.getElementById('smPct');
  const sub  = document.getElementById('smSub');
  if(!s.ready && !s.bytes){
    /* 사진 크기 표가 아직 없습니다 — 관리자로 열면 한 번만 만들어집니다 */
    pct.innerText = '—';
    fill.style.width = '0%';
    sub.innerText = '계산 중…';
    box.classList.remove('warn');
    return;
  }
  const ratio = Math.min(1, s.bytes / s.quota);
  /* 아주 조금 찼을 때도 막대가 보이도록 최소 두께를 줍니다 */
  fill.style.width = (ratio > 0 ? Math.max(1.5, ratio*100) : 0) + '%';
  pct.innerText = (ratio*100).toFixed(1) + '%';
  sub.innerText = fmtBytes(s.bytes) + ' / ' + fmtBytes(s.quota)
    + ' · 사진 ' + s.blobs + '장';
  box.classList.toggle('warn', ratio >= SM_WARN_AT);
}

/* ------------------------------------------------------------
   사진 받는 중 표시
   ------------------------------------------------------------
   글은 바로 뜨지만 사진은 뒤에서 계속 들어옵니다. 아무 표시가 없으면
   빈 사진 칸을 보고 고장난 줄 알게 되므로, 다 받을 때까지만
   왼쪽 아래에 조용히 진행 상황을 보여줍니다.
   ------------------------------------------------------------ */
function initPhotoIndicator(){
  const el = document.createElement('div');
  el.id = 'photoIndicator';
  el.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:9998;font-family:inherit;'
    + 'font-size:11px;padding:7px 12px;border:1px solid var(--border);background:var(--bg);'
    + 'color:var(--text);opacity:0;transition:opacity .25s;pointer-events:none;';
  document.body.appendChild(el);

  let doneTimer = null;
  const tick = ()=>{
    const { done, total } = window.SiteStore.blobStats();
    if(!total) return;                       // 아직 아무것도 부르지 않았을 때
    if(done >= total){
      if(doneTimer) return;
      doneTimer = setTimeout(()=>{ el.style.opacity='0'; doneTimer = null; }, 600);
      return;
    }
    /* 다 받은 줄 알고 걸어둔 숨김 예약을 취소합니다. 사진을 미리 다 받지 않게
       된 뒤로는 다른 화면으로 넘어갈 때마다 새로 받을 것이 생기므로, 이 표시는
       한 번 사라졌다가 다시 떠야 합니다. 예약을 안 지우면 두 번째부터
       '다 받았다'는 판단이 위에서 막혀 표시가 켜진 채로 남았습니다. */
    if(doneTimer){ clearTimeout(doneTimer); doneTimer = null; }
    el.innerText = `사진 불러오는 중… ${done}/${total}`;
    el.style.opacity = '1';
  };
  window.SiteStore.onBlobs(tick);
  // 부르기 시작한 것이 화면에 뜨기 전에도 보이도록 잠깐 살펴봅니다
  const warmup = setInterval(tick, 300);
  setTimeout(()=> clearInterval(warmup), 15000);
}

/* 불러오기 실패를 화면 위에 조용히 알립니다 (동작을 막지 않도록) */
/* 데이터가 오기 전까지 '아직 아무것도 없음'으로 기다리는 자리가 둘 있습니다 —
   HOME 격자(.hg-hold)와 사이드바 뮤직 위젯(.mb-hold). 어느 길로 들어오든
   **반드시 떼야** 하므로(안 떼면 그 자리가 영영 빈 채로 남습니다) 한 곳에
   모아 두고, 실패했을 때와 아예 끝나지 않았을 때까지 세 군데서 부릅니다. */
function revealAfterLoad(){
  document.getElementById('homeBundle')?.classList.remove('hm-hold');
  /* HOME 가운데 글도 데이터가 온 뒤에 스르르 — 그 전에 보이면 빈 칸 안내('옮겼을 때 …')가 번쩍입니다 */
  document.getElementById('homeDockNote')?.classList.remove('hdn-off');
  document.querySelector('.music-block')?.classList.remove('mb-hold');
  /* 위젯은 칸째 기다립니다 — 뮤직 하나만 가려도 그 옆에서 빈 배너와 빈 목록이
     같이 떠 있었습니다. loadState 가 renderWidgets·renderBuiltinWidgets 를 마친 뒤에
     이 함수가 불리므로, 여는 시점은 이미 다 그려진 뒤입니다. */
  document.getElementById('sideWidgets')?.classList.remove('wg-hold');
  /* **떠 있는 위젯만 막이 걷힌 뒤에 엽니다.** 로딩 막은 낫표 안쪽 패널만 덮는데
     팝업으로 빼둔 위젯(.wg-pop)은 패널 바깥까지 걸쳐 있어서, 막보다 먼저 켜지면
     막의 왼쪽 모서리에서 **반쯤 잘린 채** 나타납니다(실제로 그렇게 보였습니다).
     사이드바 쪽 위젯은 막과 겹치지 않으므로 곧바로 엽니다 — 링크로 들어온
     사람도 왼쪽 열은 보통 방문과 똑같이 보게 됩니다. */
  if(rtBootUp()){ rtPopsPending = true; }
  else rtRevealPops();
}
/* 어떤 이유로든 boot 이 끝나지 않는 경우를 위한 안전줄 */
setTimeout(()=>{ revealAfterLoad(); rtBootDone(); }, 8000);

function showLoadError(){
  revealAfterLoad();
  rtBootDone();   // 막이 덮고 있으면 이 알림조차 안 보입니다
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:9999;background:#c1440e;color:#fff;'
    + 'font-size:12px;padding:8px 12px;text-align:center;font-family:inherit;';
  bar.innerText = '데이터를 불러오지 못했습니다. 인터넷 연결을 확인한 뒤 새로고침 해주세요.';
  document.body.appendChild(bar);
}

if(window.SiteStore) boot();
else window.addEventListener('store-ready', boot, { once:true });
