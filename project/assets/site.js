/* ============================================================
   la sombra en el sendero — engine
   continuous palette + live sky rail + draggable walker
   All motion is scroll/event driven (reliable in any renderer).
   ============================================================ */
(function(){
  const root=document.documentElement;
  const lerp=(a,b,t)=>a+(b-a)*t;
  const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
  const band=(p,a,b,c,d)=>{if(p<=a||p>=d)return 0;if(p<b)return (p-a)/(b-a);if(p<=c)return 1;return (d-p)/(d-c);};
  const h2r=h=>{h=h.replace('#','');return[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)];};
  const r2h=r=>'#'+r.map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
  const mix=(a,b,t)=>{const A=h2r(a),B=h2r(b);return r2h([lerp(A[0],B[0],t),lerp(A[1],B[1],t),lerp(A[2],B[2],t)]);};
  function sample(stops,p){
    let i=0;while(i<stops.length-1 && p>stops[i+1].at)i++;
    const a=stops[i],b=stops[Math.min(i+1,stops.length-1)];
    const t=b.at===a.at?0:clamp((p-a.at)/(b.at-a.at));
    const out={};
    for(const k in a.v){
      const va=a.v[k],vb=b.v[k];
      out[k]=(typeof va==='string'&&va[0]==='#')?mix(va,vb,t):lerp(va,vb,t);
    }
    return out;
  }

  /* ---- palette: desert day → forest/rain → dusk → night/snow ---- */
  const PAGE=[
    {at:0.00,v:{paper:'#efe9dc',ink:'#241f18',ink2:'#6f6557',accent:'#b06a32',line:0.16,panel:'#e7e0d1'}},
    {at:0.40,v:{paper:'#e2e4d6',ink:'#222a20',ink2:'#5f6755',accent:'#5d7d40',line:0.16,panel:'#d8dbc8'}},
    {at:0.66,v:{paper:'#cdd2d1',ink:'#222b2f',ink2:'#586268',accent:'#4f7286',line:0.18,panel:'#c0c7c8'}},
    {at:0.80,v:{paper:'#1b2531',ink:'#e8eef5',ink2:'#9db0c0',accent:'#7eb2d2',line:0.16,panel:'#243140'}},
    {at:1.00,v:{paper:'#101723',ink:'#eef4fa',ink2:'#9fb3c4',accent:'#9cc6dd',line:0.15,panel:'#1a2436'}}
  ];
  /* ---- atmosphere (rail sky) ---- */
  const ATMO=[
    {at:0.00,v:{skyT:'#9fc4de',skyB:'#edc89a',orb:'#ffe0a0',glow:'#fff3d4',orbY:14,orbHide:0,cloud:0.04,rain:0,snow:0,star:0,roadStroke:1}},
    {at:0.40,v:{skyT:'#8a9a92',skyB:'#c2bf9a',orb:'#ffd089',glow:'#f3dcb4',orbY:42,orbHide:0.55,cloud:0.45,rain:0.7,snow:0,star:0,roadStroke:1}},
    {at:0.66,v:{skyT:'#5d6273',skyB:'#b08664',orb:'#ff9f6e',glow:'#e6a07e',orbY:66,orbHide:0.35,cloud:0.36,rain:0.2,snow:0.18,star:0.12,roadStroke:1}},
    {at:0.82,v:{skyT:'#23304a',skyB:'#5a4f63',orb:'#dfe6f2',glow:'#b9c6e2',orbY:30,orbHide:0,cloud:0.28,rain:0,snow:0.65,star:0.7,roadStroke:1}},
    {at:1.00,v:{skyT:'#0c1322',skyB:'#2b3a57',orb:'#d4ddee',glow:'#aebfe0',orbY:20,orbHide:0,cloud:0.2,rain:0,snow:1,star:1,roadStroke:1}}
  ];

  /* ---- rail elements ---- */
  const rail=document.querySelector('.trail-layer');
  const sky=document.querySelector('.atmo-sky');
  const orb=document.querySelector('.atmo-orb');
  const clouds=document.querySelector('.atmo-clouds');
  const rainC=document.querySelector('.atmo-rain');
  const snowC=document.querySelector('.atmo-snow');
  const starsC=document.querySelector('.atmo-stars');
  const ridge=document.getElementById('ridge');
  const SCENES=[
    {at:0.00,y:[306,300,311,301,313,303,309,297,305,301,311,301,307,299,309,303]},
    {at:0.30,y:[335,335,212,212,335,335,172,172,335,335,246,246,335,206,206,335]},
    {at:0.58,y:[305,276,259,273,296,301,279,259,267,289,301,283,263,279,297,305]},
    {at:1.00,y:[300,150,265,110,256,130,250,100,260,140,250,120,258,160,250,300]}
  ];
  function ridgePath(p){
    let i=0;while(i<SCENES.length-1 && p>SCENES[i+1].at)i++;
    const a=SCENES[i],b=SCENES[Math.min(i+1,SCENES.length-1)];
    const t=b.at===a.at?0:clamp((p-a.at)/(b.at-a.at));
    const step=1440/15;
    let d='M0,400 L0,'+lerp(a.y[0],b.y[0],t).toFixed(1);
    for(let k=1;k<16;k++)d+=' L'+(k*step).toFixed(1)+','+lerp(a.y[k],b.y[k],t).toFixed(1);
    return d+' L1440,400 Z';
  }
  const road=document.getElementById('railRoad');
  const roadDone=document.getElementById('railRoadDone');
  const walker=document.querySelector('.walker');
  const walkerHint=document.querySelector('.walker-hint');
  const nodesWrap=document.querySelector('.rail-nodes');
  const svg=document.querySelector('.rail-svg');
  const mobar=document.querySelector('.mobar i');

  const VBW=200,VBH=1000;
  let pathLen=road?road.getTotalLength():0;
  if(roadDone){roadDone.style.strokeDasharray=pathLen;roadDone.style.strokeDashoffset=pathLen;}

  /* particles (decorative; animate in real browsers) */
  function spawn(container,n,make){if(!container)return;container.innerHTML='';for(let i=0;i<n;i++)container.appendChild(make(i));}
  spawn(starsC,46,()=>{const s=document.createElement('span');s.className='star';
    s.style.left=(Math.random()*100)+'%';s.style.top=(Math.random()*68)+'%';
    s.style.opacity=(0.4+Math.random()*0.6).toFixed(2);
    s.style.transform='scale('+(0.6+Math.random()*1.3).toFixed(2)+')';return s;});
  spawn(rainC,34,()=>{const d=document.createElement('span');d.className='drop';
    d.style.left=(Math.random()*100)+'%';d.style.top=(-10+Math.random()*30)+'%';
    d.style.animationDuration=(0.5+Math.random()*0.5).toFixed(2)+'s';
    d.style.animationDelay=(-Math.random()*1).toFixed(2)+'s';return d;});
  spawn(snowC,40,()=>{const f=document.createElement('span');f.className='flake';
    f.style.left=(Math.random()*100)+'%';f.style.top=(-10+Math.random()*20)+'%';
    const sc=(0.5+Math.random()*1).toFixed(2);f.style.transform='scale('+sc+')';
    f.style.opacity=(0.5+Math.random()*0.5).toFixed(2);
    f.style.animationDuration=(3+Math.random()*4).toFixed(2)+'s';
    f.style.animationDelay=(-Math.random()*5).toFixed(2)+'s';return f;});
  /* a few soft clouds */
  if(clouds){clouds.innerHTML='';const cl=[[18,'30%',90,46],[60,'24%',120,60],[35,'52%',70,38],[70,'58%',96,50]];
    cl.forEach(([l,t,w,h])=>{const c=document.createElement('span');c.className='cloud';
      c.style.left=l+'%';c.style.top=t;c.style.width=w+'px';c.style.height=h+'px';clouds.appendChild(c);});}

  /* nodes along the path */
  const NODES=[
    {t:0.00,es:'México',en:'Mexico'},
    {t:0.34,co:'38.5°N'},
    {t:0.64,co:'43.9°N'},
    {t:1.00,es:'Canadá',en:'Canada'}
  ];
  function railPx(){const r=rail.getBoundingClientRect();return {w:r.width,h:r.height};}
  function ptAt(p){const pt=road.getPointAtLength(pathLen*clamp(p));const {w,h}=railPx();
    return {x:(pt.x/VBW)*w,y:(pt.y/VBH)*h};}
  let nodeEls=[];
  function buildNodes(){
    if(!nodesWrap)return;nodesWrap.innerHTML='';nodeEls=[];
    NODES.forEach(n=>{const pt=ptAt(n.t);const el=document.createElement('div');el.className='rail-node';
      el.style.left=pt.x+'px';el.style.top=pt.y+'px';el.style.opacity='0';
      el.innerHTML=`<span class="pip"></span><span>${n.co||(root.lang==='en'?n.en:n.es)}</span>`;
      nodesWrap.appendChild(el);nodeEls.push({el,t:n.t});});
  }

  /* ---- apply everything for a given progress p (0..1) ---- */
  function applyProgress(p){
    p=clamp(p);
    const pg=sample(PAGE,p);
    root.style.setProperty('--paper',pg.paper);
    root.style.setProperty('--ink',pg.ink);
    root.style.setProperty('--ink-2',pg.ink2);
    root.style.setProperty('--accent',pg.accent);
    root.style.setProperty('--panel',pg.panel);
    root.style.setProperty('--line',`rgba(${root.lang==='en'?'':''}${lineRGB(pg)} ,${pg.line})`);

    const a=sample(ATMO,p);
    if(sky)sky.style.background=`linear-gradient(180deg,${a.skyT} 0%,${a.skyB} 100%)`;
    if(orb){const {w,h}=railPx();
      orb.style.top=a.orbY+'%';
      orb.style.background=`radial-gradient(circle at 50% 50%,#fff8ea 0%,${a.orb} 40%,rgba(255,255,255,0) 72%)`;
      orb.style.opacity=String(1-a.orbHide*0.7);}
    if(clouds)clouds.style.opacity=a.cloud.toFixed(2);
    if(rainC)rainC.style.opacity=a.rain.toFixed(2);
    if(snowC)snowC.style.opacity=a.snow.toFixed(2);
    if(starsC)starsC.style.opacity=a.star.toFixed(2);
    if(roadDone){roadDone.style.strokeDashoffset=pathLen*(1-p);}
    if(walker){const pt=ptAt(p);walker.style.left=pt.x+'px';walker.style.top=pt.y+'px';}
    if(rail)rail.style.opacity=clamp((p-0.01)/0.05).toFixed(3);
    for(const nd of nodeEls)nd.el.style.opacity=clamp((p-nd.t+0.10)/0.06).toFixed(3);
    if(ridge)ridge.setAttribute('d',ridgePath(p));
    if(mobar)mobar.style.width=(p*100)+'%';
  }
  function lineRGB(pg){
    // line color follows ink so borders read on any paper
    const c=h2r(pg.ink);return `${c[0]},${c[1]},${c[2]}`;
  }
  window.__setP=applyProgress; // verification hook

  /* ---- scroll → progress (begins when "Empieza la línea" passes mid-screen) ---- */
  const journey=document.querySelector('.journey');
  const startMarker=document.querySelector('.scrolltag');
  function absTop(el){let y=0;while(el){y+=el.offsetTop;el=el.offsetParent;}return y;}
  function journeyMetrics(){
    const start=absTop(startMarker)-window.innerHeight*0.5;            // "Empieza la línea" crosses the middle
    const end=absTop(journey)+journey.offsetHeight-window.innerHeight; // p=1 at journey bottom
    return {start:Math.max(0,start),end:Math.max(end,start+1)};
  }
  let manual=false;
  function progressFromScroll(){
    const {start,end}=journeyMetrics();
    return clamp((window.scrollY-start)/(end-start));
  }
  let ticking=false;
  function frame(){
    const m=journeyMetrics();
    const past=window.scrollY>m.end;
    let pp,s=0;
    if(!past)pp=progressFromScroll();                                   // journey: day→night
    else {s=clamp((window.scrollY-m.end)/(window.innerHeight*0.6));pp=1-s;} // blog/rest
    applyProgress(pp);
    if(past&&s>0){                                                      // settle the blog into a whiter day
      root.style.setProperty('--paper',mix('#101723','#faf9f5',s));
      root.style.setProperty('--ink',mix('#eef4fa','#221d16',s));
      root.style.setProperty('--ink-2',mix('#9fb3c4','#6a6052',s));
      root.style.setProperty('--accent',mix('#9cc6dd','#b06a32',s));
      root.style.setProperty('--panel',mix('#1a2436','#f1ede4',s));
    }
    if(rail){
      if(past){rail.style.opacity='0';rail.style.pointerEvents='none';}
      else rail.style.pointerEvents=(pp>0.05)?'auto':'none';
    }
    ticking=false;
  }
  function onScroll(){if(!ticking){requestAnimationFrame(frame);ticking=true;}}
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',()=>{pathLen=road?road.getTotalLength():0;
    if(roadDone)roadDone.style.strokeDasharray=pathLen;buildNodes();frame();});

  /* ---- draggable walker → scrubs the journey ---- */
  let dragging=false;
  function setFromClientY(clientY){
    const r=rail.getBoundingClientRect();
    // map pointer Y over the path's vertical span to progress
    const top=(road.getPointAtLength(0).y/VBH)*r.height+r.top;
    const bot=(road.getPointAtLength(pathLen).y/VBH)*r.height+r.top;
    const p=clamp((clientY-top)/(bot-top));
    const {start,end}=journeyMetrics();
    window.scrollTo({top:start+p*(end-start),behavior:'auto'});
    applyProgress(p);
  }
  if(walker){
    walker.addEventListener('pointerdown',e=>{dragging=true;walker.classList.add('drag');
      walker.setPointerCapture(e.pointerId);if(walkerHint)walkerHint.style.opacity='0';e.preventDefault();});
    walker.addEventListener('pointermove',e=>{if(dragging)setFromClientY(e.clientY);});
    walker.addEventListener('pointerup',e=>{dragging=false;walker.classList.remove('drag');});
    walker.addEventListener('pointercancel',()=>{dragging=false;walker.classList.remove('drag');});
    // also let clicking anywhere on the rail jump the walker
    rail.addEventListener('pointerdown',e=>{if(e.target===walker)return;setFromClientY(e.clientY);});
  }

  /* ---- language ---- */
  const langBtn=document.getElementById('lang');
  const lspan=langBtn?langBtn.querySelectorAll('span'):[];
  function setLang(l){
    root.lang=l;
    if(l==='en'){document.body.setAttribute('lang-en','');lspan[0]&&lspan[0].classList.remove('on');lspan[2]&&lspan[2].classList.add('on');}
    else{document.body.removeAttribute('lang-en');lspan[0]&&lspan[0].classList.add('on');lspan[2]&&lspan[2].classList.remove('on');}
    localStorage.setItem('lse_lang',l);buildNodes();
  }
  if(langBtn)langBtn.addEventListener('click',()=>setLang(root.lang==='en'?'es':'en'));

  /* ---- init ---- */
  function init(){
    pathLen=road?road.getTotalLength():0;
    if(roadDone)roadDone.style.strokeDasharray=pathLen;
    const usEl=document.getElementById('usOutline'),cdtEl=document.getElementById('cdtPath');
    if(usEl)usEl.style.setProperty('--ul',usEl.getTotalLength());
    if(cdtEl)cdtEl.style.setProperty('--cl',cdtEl.getTotalLength());
    setLang(localStorage.getItem('lse_lang')||'es');
    buildNodes();
    applyProgress(progressFromScroll());
    frame();
    // toast hint
    const toast=document.querySelector('.toast');
    if(toast){toast.textContent=root.lang==='en'?'Drag the dot · or just scroll — the world turns day to night':'Arrastra el punto · o haz scroll — el mundo pasa de día a noche';
      toast.style.opacity='1';setTimeout(()=>toast.style.opacity='0',4200);}
  }
  if(document.readyState!=='loading')init();else document.addEventListener('DOMContentLoaded',init);
  window.addEventListener('load',()=>{pathLen=road?road.getTotalLength():0;buildNodes();frame();});
})();
