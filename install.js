// 홈 화면 추가 도우미
// - 안드로이드 크롬: 시스템 설치 창을 바로 띄움
// - 아이폰: 공유 → 홈 화면에 추가 순서를 화면에 안내
// - 카카오톡 등 앱 안 브라우저: 사파리/크롬으로 넘겨줌
// - 주소에 ?install=1 이 붙어 있으면(QR로 들어온 경우) 안내를 바로 띄움
(function(){
  var ua=navigator.userAgent||'';
  var isIOS=/iPhone|iPad|iPod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  var isAndroid=/Android/i.test(ua);
  var isKakao=/KAKAOTALK/i.test(ua);
  var isInApp=isKakao||/Instagram|FBAN|FBAV|Line\/|NAVER\(inapp|DaumApps|everytimeApp|Whale\/.*inapp/i.test(ua);
  var isIOSChrome=/CriOS/i.test(ua);
  var isSamsung=/SamsungBrowser/i.test(ua);
  var standalone=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true;
  var deferred=null, bar=null, ov=null;
  var base=location.origin+location.pathname;

  window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferred=e});
  window.addEventListener('appinstalled',function(){hideBar();closeGuide();});

  function get(k){try{return localStorage.getItem(k)}catch(e){return null}}
  function set(k,v){try{localStorage.setItem(k,v)}catch(e){}}

  var css='#ib{position:fixed;left:0;right:0;bottom:0;z-index:50;background:#111;color:#fff;display:flex;align-items:center;gap:12px;'
   +'padding:12px max(16px,env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));box-shadow:0 -2px 12px #0003;font:15px/1.4 "Noto Sans KR",system-ui,sans-serif}'
   +'#ib img{width:40px;height:40px;border-radius:10px;flex:none}#ib p{margin:0;flex:1;min-width:0}#ib b{display:block}'
   +'#ib .go{background:#fff;color:#111;border:0;border-radius:8px;padding:10px 14px;font-weight:700;min-height:44px;white-space:nowrap;font:inherit;font-weight:700}'
   +'#ib .x{background:transparent;border:0;color:#fff;font-size:22px;width:36px;height:44px;opacity:.7}'
   +'#io{position:fixed;inset:0;z-index:60;background:#000b;display:flex;align-items:flex-end;justify-content:center;font:16px/1.6 "Noto Sans KR",system-ui,sans-serif}'
   +'#io .card{background:#fff;color:#111;width:100%;max-width:520px;border-radius:18px 18px 0 0;padding:22px max(20px,env(safe-area-inset-left)) calc(22px + env(safe-area-inset-bottom))}'
   +'#io h2{margin:0 0 4px;font-size:21px}#io .s{margin:0 0 14px;color:#555;font-size:14px}'
   +'#io ol{margin:0;padding:0;list-style:none;counter-reset:n}#io li{counter-increment:n;display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid #eee}'
   +'#io li:before{content:counter(n);flex:none;width:28px;height:28px;border-radius:50%;background:#111;color:#fff;display:grid;place-items:center;font-weight:700;font-size:14px}'
   +'#io .k{display:inline-flex;align-items:center;gap:4px;border:1px solid #ccc;border-radius:6px;padding:0 6px;font-weight:700;white-space:nowrap}'
   +'#io .row{display:flex;gap:8px;margin-top:16px}#io button{flex:1;min-height:48px;border-radius:10px;font:inherit;font-weight:700}'
   +'#io .p{background:#111;color:#fff;border:0}#io .g{background:#fff;color:#111;border:1px solid #ccc}'
   +'#io .arrow{position:fixed;left:50%;bottom:calc(8px + env(safe-area-inset-bottom));transform:translateX(-50%);color:#fff;font:700 15px/1.3 "Noto Sans KR",sans-serif;text-align:center;animation:b 1s ease-in-out infinite}#io .arrow i{display:block;font-style:normal;font-size:44px;line-height:1}'
   +'@keyframes b{50%{transform:translate(-50%,8px)}}@media(prefers-reduced-motion:reduce){#io .arrow{animation:none}}';
  var SHARE='<span class="k">공유 <svg width="14" height="16" viewBox="0 0 14 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 1v9M3.5 4.5 7 1l3.5 3.5M2 7v8h10V7"/></svg></span>';

  function showBar(){
    if(bar||standalone)return;
    bar=document.createElement('div');bar.id='ib';
    bar.innerHTML='<img src="'+(get('icon')==='"light"'?'icon-l-192.png':'icon-192.png')+'" alt=""><p><b>홈 화면에 추가하기</b>앱처럼 바로 열 수 있어요</p><button class="go" type="button">추가하기</button><button class="x" type="button" aria-label="닫기">×</button>';
    document.body.appendChild(bar);document.body.style.paddingBottom='76px';
    bar.querySelector('.go').onclick=act;
    bar.querySelector('.x').onclick=function(){set('ibHide',String(Date.now()));hideBar()};
  }
  function hideBar(){if(bar){bar.remove();bar=null;document.body.style.paddingBottom=''}}

  function act(){
    if(isInApp){
      if(isAndroid){location.href='intent://'+location.host+location.pathname+'?install=1#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url='+encodeURIComponent(base+'?install=1')+';end';return}
      if(isIOS&&isKakao){location.href='kakaotalk://web/openExternal?url='+encodeURIComponent(base+'?install=1');return}
      return openGuide();
    }
    if(deferred){
      deferred.prompt();
      deferred.userChoice.then(function(c){deferred=null;if(c&&c.outcome==='accepted'){hideBar();closeGuide()}}).catch(function(){});
      return;
    }
    openGuide();
  }

  function steps(){
    if(isInApp)return {t:'사파리나 크롬에서 열어 주세요',s:'카카오톡 같은 앱 안에서는 홈 화면에 추가할 수 없습니다.',
      l:['화면 '+(isIOS?'오른쪽 아래':'오른쪽 위')+'의 <span class="k">⋯</span> 또는 <span class="k">⋮</span> 메뉴를 누르세요.',
         '<b>'+(isIOS?'Safari로 열기':'다른 브라우저로 열기')+'</b>를 누르세요.','열린 화면에서 아래 <b>추가하기</b>를 다시 누르세요.']};
    if(isIOS&&isIOSChrome)return {t:'홈 화면에 추가하기',s:'세 번만 누르면 됩니다.',
      l:['주소창 오른쪽의 '+SHARE+' 버튼을 누르세요.','목록에서 <b>홈 화면에 추가</b>를 누르세요.','오른쪽 위 <b>추가</b>를 누르면 끝입니다.']};
    if(isIOS)return {t:'홈 화면에 추가하기',s:'세 번만 누르면 됩니다.',arrow:true,
      l:['화면 아래쪽의 '+SHARE+' 버튼을 누르세요. 보이지 않으면 오른쪽 아래 <span class="k">⋯</span>를 누른 뒤 <b>공유</b>를 누르세요.',
         '목록을 위로 올려 <b>홈 화면에 추가</b>를 누르세요.','오른쪽 위 <b>추가</b>를 누르면 끝입니다.']};
    if(isSamsung)return {t:'홈 화면에 추가하기',s:'삼성 인터넷 기준입니다.',
      l:['화면 아래 <span class="k">≡</span> 메뉴를 누르세요.','<b>현재 페이지 추가</b>를 누른 뒤 <b>홈 화면</b>을 고르세요.','<b>추가</b>를 누르면 끝입니다.']};
    return {t:'홈 화면에 추가하기',s:'크롬 기준입니다.',
      l:['오른쪽 위 <span class="k">⋮</span> 메뉴를 누르세요.','<b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 누르세요.','<b>추가</b> 또는 <b>설치</b>를 누르면 끝입니다.']};
  }
  function openGuide(){
    closeGuide();var g=steps();
    ov=document.createElement('div');ov.id='io';
    ov.innerHTML='<div class="card" role="dialog" aria-modal="true"><h2></h2><p class="s"></p><ol>'+g.l.map(function(x){return '<li><span>'+x+'</span></li>'}).join('')+'</ol>'
      +'<div class="row">'+(isInApp&&!isAndroid&&!(isIOS&&isKakao)?'':(isInApp?'<button class="p" type="button" data-go>브라우저로 열기</button>':''))+'<button class="g" type="button" data-close>닫기</button></div></div>'+(g.arrow?'<div class="arrow" aria-hidden="true">여기 공유 버튼<i>↓</i></div>':'');
    ov.querySelector('h2').textContent=g.t;ov.querySelector('.s').textContent=g.s;
    if(g.arrow){ov.style.alignItems='flex-start';var c=ov.querySelector('.card');c.style.borderRadius='0 0 18px 18px';c.style.paddingTop='calc(22px + env(safe-area-inset-top))';c.style.paddingBottom='22px'}
    document.body.appendChild(ov);if(bar)bar.style.visibility='hidden';
    ov.querySelector('[data-close]').onclick=closeGuide;
    var go=ov.querySelector('[data-go]');if(go)go.onclick=act;
    ov.onclick=function(e){if(e.target===ov)closeGuide()};
  }
  function closeGuide(){if(ov){ov.remove();ov=null}if(bar)bar.style.visibility=''}

  function init(){
    if(standalone)return;
    var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    var hidAt=+get('ibHide')||0, fromQR=/[?&]install=1/.test(location.search);
    if(fromQR||Date.now()-hidAt>3*24*3600*1000)showBar();
    if(fromQR&&!isAndroid)openGuide();
    if(fromQR&&isAndroid&&!isInApp)setTimeout(function(){if(!deferred)openGuide()},2500);
  }
  window.TFTYInstall={open:act};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
