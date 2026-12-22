// 팝업: 묵상 앱 관리 화면의 '홈페이지 팝업'에서 넣은 소식을 보여 줍니다. (config/popups, 포스터는 config/popup_{id})
{
const DB='https://firestore.googleapis.com/v1/projects/tfty-sunday-to-everyday/databases/(default)/documents/config/';
const val=v=>v.arrayValue?(v.arrayValue.values||[]).map(val):v.mapValue?Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,val(x)])):v.stringValue??v.booleanValue??'';
const get=async n=>{const r=await fetch(DB+n);return r.ok?val({mapValue:await r.json()}):{}};
const KEY='1tfty-popup-hide', d=new Date(), today=[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x)e.textContent=x;return e};
const hidden=()=>{try{return localStorage.getItem(KEY)===today}catch{return false}};
const safe=u=>/^(https?:\/\/|#)/.test(u||'');
const open=list=>{
  const dlg=el('dialog','pop'),bar=el('div','pbar'),dots=el('div','pdots'),row=el('div','prow');
  dlg.setAttribute('aria-label','1청년함대 소식');row.tabIndex=0;row.setAttribute('aria-label','소식 목록');
  const chk=(id,t,on)=>{const l=el('label'),i=el('input');i.type='checkbox';i.id=id;i.checked=on;l.append(i,t);return [l,i]};
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const [autoL,auto]=chk('pauto','자동으로 넘기기',!calm),[dayL,day]=chk('pday','하루 동안 열지 않기',false);
  const x=el('button','px','×');x.setAttribute('aria-label','팝업 닫기');
  bar.append(autoL,dayL,x);
  list.forEach(p=>{const a=el('article');
    if(p.image){const i=el('img');i.src=p.image;i.alt=p.title||'행사 포스터';a.append(i)}
    if(p.title)a.append(el('h3','',p.title));if(p.text)a.append(el('p','',p.text));
    if(safe(p.link)){const b=el('a','btn',p.button||'자세히 보기');b.href=p.link;if(p.link[0]==='#')b.onclick=()=>dlg.close();a.append(b)}
    row.append(a)});
  const step=()=>row.children[1]?row.children[1].offsetLeft-row.children[0].offsetLeft:row.clientWidth;
  const pages=()=>Math.round((row.scrollWidth-row.clientWidth)/step())+1,at=()=>Math.round(row.scrollLeft/step());
  const go=n=>{const m=pages();row.scrollTo({left:((n+m)%m)*step(),behavior:calm?'auto':'smooth'})};
  const nav=(c,t,n)=>{const b=el('button',c);b.setAttribute('aria-label',t);b.onclick=()=>{auto.checked=false;go(at()+n)};return b};
  const prev=nav('pn pl','이전 소식',-1),next=nav('pn pr','다음 소식',1);
  const draw=()=>{const m=pages(),n=at();if(dots.children.length!==m)dots.replaceChildren(...Array.from({length:m},(_,i)=>{const b=el('button');b.setAttribute('aria-label',(i+1)+'번째 소식');b.onclick=()=>{auto.checked=false;go(i)};return b}));
    [...dots.children].forEach((b,i)=>b.setAttribute('aria-current',i===n));
    const one=m<2;dots.hidden=prev.hidden=next.hidden=autoL.hidden=one};
  dlg.append(bar,dots,row,prev,next);dlg.tabIndex=-1;document.body.append(dlg);dlg.showModal();dlg.focus();document.documentElement.classList.add('popped');draw();
  row.addEventListener('scroll',draw,{passive:true});addEventListener('resize',draw);
  row.addEventListener('pointerdown',()=>{auto.checked=false});
  const t=setInterval(()=>{if(auto.checked&&!document.hidden)go(at()+1)},5000);
  day.onchange=()=>{try{day.checked?localStorage.setItem(KEY,today):localStorage.removeItem(KEY)}catch{}};
  x.onclick=()=>dlg.close();dlg.onclick=e=>{if(e.target===dlg)dlg.close()};
  dlg.onclose=()=>{clearInterval(t);removeEventListener('resize',draw);document.documentElement.classList.remove('popped');dlg.remove()};
};
if(!hidden()&&!location.hash)(async()=>{
  const l=((await get('popups')).items||[]).filter(p=>(!p.start||p.start<=today)&&(!p.end||today<=p.end));
  await Promise.all(l.map(async p=>{if(p.img){const d=(await get('popup_'+p.id).catch(()=>({}))).data;if(/^data:image\//.test(d||''))p.image=d}}));
  const show=l.filter(p=>p.title||p.image);
  if(show.length&&!document.documentElement.classList.contains('open'))open(show);
})().catch(()=>{});
}
