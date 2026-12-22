'use strict';
document.querySelectorAll('.mast nav a').forEach(a=>{
  if(!a.hash && a.pathname===location.pathname) a.setAttribute('aria-current','page');
});

// All records stay visible when scripting is unavailable.
const filters=document.querySelector('.filters');
if(filters){
  filters.hidden=false;
  const records=[...document.querySelectorAll('article[data-year]')];
  const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  function filter(){
    const [search,year,type]=filters.children;
    const terms=normalize(search.value).trim().split(/\s+/);
    let n=0;
    for(const paper of records){
      paper.hidden=!!((year.value && paper.dataset.year!==year.value) ||
        (type.value && paper.dataset.type!==type.value) ||
        !terms.every(t=>normalize(paper.textContent+' '+(paper.dataset.keywords||'')).includes(t)));
      if(!paper.hidden)n++;
    }
    document.querySelector('#count').textContent=n?n+' of '+records.length+' works':'No matching publications.';
  }
  filters.addEventListener('input',filter);
  filter();
}

const reader=document.querySelector('#reader');
if(reader){
  const canvas=reader.querySelector('.canvas');
  const enlarged=canvas.querySelector('img');
  const zoom=reader.querySelector('.zoom');
  function magnify(on){
    canvas.classList.toggle('enlarged',on);
    zoom.textContent=on?'Fit figure':'Zoom in';
    zoom.setAttribute('aria-pressed',String(on));
    canvas.scrollTo(0,0);
  }
  zoom.addEventListener('click',()=>magnify(!canvas.classList.contains('enlarged')));
  reader.addEventListener('click',e=>{
    if(e.target!==reader) return;
    const r=reader.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) reader.close();
  });
  document.querySelectorAll('.gallery').forEach(gallery=>{
    const tabs=gallery.querySelector('.switch');
    const figures=[...gallery.querySelectorAll('figure')];
    if(tabs){
      tabs.hidden=false;
      function select(index){
        figures.forEach((fig,i)=>{
          fig.hidden=i!==index;
          tabs.children[i].setAttribute('aria-pressed',String(i===index));
        });
      }
      Array.from(tabs.children).forEach((button,i)=>{
        button.addEventListener('click',()=>select(i));
      });
      select(0);
    }
    figures.forEach(figure=>{
      const open=figure.querySelector('.expand');
      const img=figure.querySelector('img');
      open.addEventListener('click',()=>{
        reader.querySelector('h3').textContent=gallery.closest('.study').querySelector('h3').textContent;
        enlarged.src=img.src;
        enlarged.alt=img.alt;
        reader.querySelector('p').textContent=img.alt;
        reader.querySelector('.source').replaceChildren(...Array.from(figure.querySelectorAll('figcaption a'),a=>a.cloneNode(true)));
        magnify(false);
        reader.showModal();
        reader.scrollTop=0;
      });
    });
  });
}

// Overview panels are independent of the full galleries and of each other.
document.querySelectorAll('.research-column').forEach(column=>{
  const controls=column.querySelector('.plot-chooser');
  const buttons=[...controls.children];
  function display(selected){
    buttons.forEach(b=>{
      b.setAttribute('aria-pressed',String(b===selected));
      document.getElementById(b.getAttribute('aria-controls')).hidden=b!==selected;
    });
  }
  buttons.forEach(button=>button.addEventListener('click',()=>display(button)));
  controls.hidden=false;
  column.querySelectorAll('[data-view-figure]').forEach(trigger=>{
    const figure=document.getElementById(trigger.dataset.viewFigure);
    const source=figure?.querySelector('.expand');
    if(!source||!reader)return;
    trigger.hidden=false;
    trigger.addEventListener('click',()=>source.click());
  });
});

// Each research view has its own link so it can be shared or bookmarked.
const showVisits=prepareVisits();
const explore=document.querySelector('.explore');
if(explore){
  const views=['research','word-map','citation-map'];
  if(showVisits)views.push('visitor-map');
  function chooseView(){
    const [id='research',selection]=location.hash.slice(1).split('/');
    if(!views.includes(id||'research'))return;
    const name=id||'research';
    if(name==='citation-map'&&scope.value!==(selection||'all'))chooseScope(selection||'all');
    explore.querySelectorAll('.modes a').forEach(a=>{
      if(a.hash==='#'+name)a.setAttribute('aria-current','true');
      else a.removeAttribute('aria-current');
    });
    explore.querySelectorAll('.mode').forEach(panel=>{
      panel.hidden=panel.id!==(name==='research'?'overview':name);
    });
    if(name==='visitor-map')showVisits();
    if(location.hash) requestAnimationFrame(()=>explore.scrollIntoView({block:'start'}));
  }
  explore.querySelectorAll('.modes a').forEach(link=>{
    link.addEventListener('click',e=>{
      if(link.hash!==location.hash || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)return;
      e.preventDefault();
      chooseView();
    });
  });
  window.addEventListener('hashchange',chooseView);
  const terms=explore.querySelectorAll('.term');
  const reading=explore.querySelector('.reading');
  function chooseTerm(selected){
    terms.forEach(t=>{
      const active=t===selected;
      t.setAttribute('aria-pressed',String(active));
      document.getElementById(t.getAttribute('aria-controls')).hidden=!active;
    });
    reading.scrollTop=0;
  }
  terms.forEach(t=>t.addEventListener('click',()=>{
    chooseTerm(t);
    if(matchMedia('(max-width: 760px)').matches && reading.getBoundingClientRect().top>innerHeight-140){
      reading.scrollIntoView({block:'nearest'});
    }
  }));
  chooseTerm(explore.querySelector('.term[aria-pressed=true]'));

  const map=explore.querySelector('.earth');
  const scope=document.querySelector('#map-scope');
  const rows=[...explore.querySelectorAll('.ranking button')];
  const ranking=explore.querySelector('.ranking');
  const search=document.querySelector('#country-query');
  const details=explore.querySelector('.citations-read');
  const clearPlace=document.querySelector('#clear-place');
  const filterText=document.querySelector('#citing-search');
  const list=document.querySelector('#ref-list');
  const prev=document.querySelector('#prev-cites');
  const next=document.querySelector('#next-cites');
  const status=document.querySelector('#geo-place');
  const pin=map.querySelector('.pin');
  const note=document.querySelector('#scope-note');
  const paths=new Map([...map.querySelectorAll('[data-place]')].map(p=>[p.dataset.place,p]));
  const labels=new Map(rows.map(b=>[b.dataset.country,b.querySelector('span').textContent]));
  const publications=[...scope.querySelectorAll('[data-indexed]')];
  // OpenAlex ID, year, title, institutional locations and cited publication numbers.
  const records=JSON.parse(document.querySelector('#citing-data').textContent);
  const format=n=>n.toLocaleString('en-US');
  const tally=(n,one,many=one+'s')=>format(n)+' '+(n===1?one:many);
  let subset=[], selected='', page=0;
  const perPage=7;
  function showReferences(reset=true){
    if(reset)page=0;
    const located=selected ? subset.filter(r=>r[3].includes(selected)) : subset;
    const here=selected ? ' · '+labels.get(selected) : '';
    document.querySelector('#list-count').textContent='('+format(located.length)+')'+here;
    clearPlace.hidden=!selected;
    if(!details.open)return;
    const q=filterText.value.toLowerCase().trim();
    const found=located.filter(r=>!q||(r[1]+' '+r[2]).toLowerCase().includes(q));
    const start=page*perPage;
    list.replaceChildren();
    list.start=start+1;
    for(const [id,year,title,codes] of found.slice(start,start+perPage)){
      const li=document.createElement('li');
      const link=document.createElement('a');
      link.href='https://openalex.org/'+id;
      link.textContent=title;
      const info=document.createElement('span');
      info.textContent=year+' · '+(codes.length?codes.map(c=>labels.get(c)).join(', '):'Affiliation location unavailable');
      li.append(link,info);
      list.append(li);
    }
    document.querySelector('#ref-count').textContent=found.length
      ? (start+1)+'–'+Math.min(start+perPage,found.length)+' of '+format(found.length)+here
      : 'No matching works.';
    prev.disabled=page===0;
    next.disabled=start+perPage>=found.length;
    prev.parentElement.hidden=found.length<=perPage;
  }
  details.addEventListener('toggle',()=>showReferences());
  filterText.addEventListener('input',()=>showReferences());
  function turnPage(delta){
    page+=delta;
    showReferences(false);
    details.scrollIntoView({block:'start'});
  }
  prev.addEventListener('click',()=>turnPage(-1));
  next.addEventListener('click',()=>turnPage(1));
  function describe(code){
    const b=rows.find(r=>r.dataset.country===code);
    return b ? labels.get(code)+' · '+tally(Number(b.querySelector('b').textContent),'citing work') : 'Select a location';
  }
  function highlight(code){
    selected=code;
    const path=paths.get(code);
    map.querySelector('.chosen')?.classList.remove('chosen');
    rows.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.country===code)));
    status.textContent=describe(code);
    pin.setAttribute('visibility',path?'visible':'hidden');
    if(path){
      path.classList.add('chosen');
      pin.setAttribute('transform','translate('+path.dataset.x+' '+path.dataset.y+')');
    }
    showReferences();
  }
  function filterPlaces(){
    const q=search.value.trim().toLowerCase();
    const exact=rows.find(b=>b.dataset.country.toLowerCase()===q);
    for(const b of rows){
      const code=b.dataset.country;
      b.hidden=b.dataset.available!=='1'||(exact?b!==exact:!labels.get(code).toLowerCase().includes(q));
    }
    const first=ranking.querySelector('button:not([hidden])');
    explore.querySelector('.empty').hidden=!!first;
    ranking.scrollTop=0;
    highlight(q&&first?first.dataset.country:'');
  }
  for(const row of rows){
    row.addEventListener('click',()=>highlight(row.dataset.country));
    row.addEventListener('focus',()=>highlight(row.dataset.country));
  }
  for(const [code,path] of paths){
    path.addEventListener('pointerenter',e=>{
      if(e.pointerType==='mouse'&&path.dataset.available==='1')status.textContent=describe(code);
    });
    path.addEventListener('pointerleave',()=>status.textContent=describe(selected));
    path.addEventListener('click',()=>{
      if(path.dataset.available!=='1')return;
      search.value='';
      filterPlaces();
      highlight(code);
      ranking.scrollTop=rows.find(b=>b.dataset.country===code).offsetTop;
    });
  }
  search.addEventListener('input',filterPlaces);
  clearPlace.addEventListener('click',()=>{
    search.value='';
    filterPlaces();
    filterText.focus();
  });
  function chooseScope(value){
    scope.value=value;
    if(!scope.value)scope.value='all';
    const options=publications.filter(o=>scope.value==='all'||o.value===scope.value||
      (scope.value==='scholar'&&o.dataset.scholar==='1'));
    const sourceIds=new Set(options.filter(o=>o.dataset.indexed==='1').map(o=>Number(o.value.slice(1))));
    subset=records.filter(r=>r[4].some(i=>sourceIds.has(i)));
    const totals=new Map();
    for(const r of subset)for(const code of r[3])totals.set(code,(totals.get(code)||0)+1);
    const located=subset.filter(r=>r[3].length).length;
    const summary=options.length>1 ? 'OpenAlex coverage · '+sourceIds.size+' of '+options.length+' works · ' : '';
    const desc=options.length===1 ? options[0].textContent+' — ' : '';
    note.textContent=desc+summary+(!sourceIds.size
      ? 'No corresponding OpenAlex record.'
      : !subset.length ? 'No citations indexed in OpenAlex as of December 2026.'
      : tally(subset.length,'citing record')+' · '+format(located)+' with affiliation data · '+
        tally(totals.size,'country or territory','countries and territories'));
    if(options.length===1){
      const find=document.createElement('a');
      find.textContent='Google Scholar';
      find.href='https://scholar.google.com/scholar?q='+encodeURIComponent(options[0].textContent);
      note.append(' ',find);
    }
    explore.querySelector('#citation-map .geo').hidden=!located;
    details.hidden=!subset.length;
    for(const b of rows){
      const code=b.dataset.country, n=totals.get(code)||0;
      const path=paths.get(code);
      b.querySelector('b').textContent=n;
      b.dataset.available=path.dataset.available=n?'1':'0';
      path.setAttribute('class','level'+[1,5,20,50,100].filter(c=>n>=c).length);
    }
    rows.sort((a,b)=>(totals.get(b.dataset.country)||0)-(totals.get(a.dataset.country)||0)||
      labels.get(a.dataset.country).localeCompare(labels.get(b.dataset.country),'en'));
    ranking.replaceChildren(...rows);
    filterText.value=search.value='';
    filterPlaces();
  }
  explore.querySelector('.scope-line').hidden=false;
  scope.addEventListener('change',()=>{
    const hash='#citation-map'+(scope.value==='all'?'':'/'+scope.value);
    chooseScope(scope.value);
    if(location.hash!==hash)location.hash=hash;
  });
  chooseScope(location.hash.startsWith('#citation-map/')?location.hash.split('/')[1]:'all');
  chooseView();
}


// Record one visible visit per active tab. The timestamp stays in the tab.
function prepareVisits(){
  const endpoint=document.body.dataset.visits||'';
  const preview=document.querySelector('#visitor-example');
  const live=location.origin==='https://ankurmali.github.io' &&
    /^https:\/\/ankurmali-profile-visits\.[a-z0-9-]+\.workers\.dev$/.test(endpoint);
  if(!live&&!preview)return null;
  const send=(path,method)=>fetch(endpoint+path,{
    method,credentials:'omit',cache:'no-store',redirect:'error',
    referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)
  });
  let recording=Promise.resolve();
  if(live&&!navigator.globalPrivacyControl&&navigator.doNotTrack!=='1'&&window.doNotTrack!=='1'){
    function count(){
      if(document.visibilityState!=='visible')return;
      document.removeEventListener('visibilitychange',count);
      try{
        const key='am-last-activity',now=Date.now(),last=Number(sessionStorage.getItem(key));
        sessionStorage.setItem(key,String(now));
        if(last>0&&last<=now&&now-last<1800000)return;
        recording=send('/visit','POST').catch(()=>{});
      }catch{/* Storage may be blocked. Never fall back to fingerprinting. */}
    }
    document.addEventListener('visibilitychange',count);
    count();
  }
  document.querySelector('.foot-visits').hidden=false;
  const root=document.getElementById('visitor-map');
  if(!root)return null;
  const find=selector=>root.querySelector(selector);
  const link=document.querySelector('.modes a[href="#visitor-map"]');
  link.hidden=false;
  const summary=find('#visit-summary'), place=find('#visit-place'), caption=find('#visit-period');
  const filter=find('#visit-filter'), list=find('.visit-list'), message=find('#visit-message');
  const retry=find('#visit-retry'), banner=find('#visit-preview');
  const periods=[...root.querySelectorAll('[data-period]')];
  const labels=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['en'],{type:'region'}):null;
  const regions=new Map(), buttons=new Map();
  const land=find('.land'), islands=find('.islands'), ring=find('.focus-ring');
  const format=n=>n.toLocaleString('en-US');
  const name=code=>labels?.of(code)||code;
  const visits=n=>format(n)+(n===1?' visit':' visits');
  let data=null, period='all', selected='', loading=false, ready=false;

  // Copy geometry alone. Citation selections and counts never enter this view.
  function drawBase(){
    function add(node,code,x,y){
      if(!code)return;
      regions.set(code,{node,x,y});
      node.addEventListener('pointerenter',e=>{
        if(e.pointerType==='mouse'&&buttons.has(code))place.textContent=description(code);
      });
      node.addEventListener('pointerleave',()=>{place.textContent=description(selected);});
      node.addEventListener('click',()=>{
        if(!buttons.has(code))return;
        filter.value='';
        search();
        select(code);
        list.scrollTop=buttons.get(code).offsetTop;
      });
    }
    for(const shape of document.querySelectorAll('#citation-map .earth path')){
      const path=document.createElementNS(land.namespaceURI,'path');
      path.setAttribute('d',shape.getAttribute('d'));
      land.append(path);
      add(path,shape.dataset.region,shape.dataset.x,shape.dataset.y);
    }
    // Small territories at the map scale are represented by centroid markers.
    const small=JSON.parse(find('#visit-centroids').textContent);
    for(const [code,x,y] of small){
      const dot=document.createElementNS(land.namespaceURI,'circle');
      dot.setAttribute('cx',x);
      dot.setAttribute('cy',y);
      dot.setAttribute('r',4);
      dot.style.display='none';
      islands.append(dot);
      add(dot,code,x,y);
    }
    ready=true;
  }
  function description(code){
    return code?name(code)+' · '+visits(data[period].countries[code]):'Select a location';
  }
  function select(code){
    selected=code;
    for(const [key,button] of buttons){
      button.setAttribute('aria-pressed',String(key===code));
      regions.get(key)?.node.classList.toggle('selected',key===code);
    }
    const mark=regions.get(code);
    ring.setAttribute('visibility',mark?'visible':'hidden');
    if(mark)ring.setAttribute('transform','translate('+mark.x+' '+mark.y+')');
    place.textContent=description(code);
  }
  function search(){
    const q=filter.value.toLowerCase().trim();
    const exact=buttons.has(q.toUpperCase());
    let first='';
    for(const [code,b] of buttons){
      b.hidden=exact?code!==q.toUpperCase():!name(code).toLowerCase().includes(q);
      if(!first&&!b.hidden)first=code;
    }
    if(buttons.size)message.textContent=first?'':'No matching location.';
    list.scrollTop=0;
    select(q?first:'');
  }
  function render(){
    const {total,countries}=data[period];
    const rows=Object.entries(countries).filter(([c,n])=>/^[A-Z]{2}$/.test(c)&&Number.isSafeInteger(n)&&n>=3);
    rows.sort(([a,x],[b,y])=>y-x||name(a).localeCompare(name(b),'en'));
    summary.textContent=visits(total)+' · '+format(rows.length)+(rows.length===1?' location shown':' locations shown');
    caption.textContent=preview?'Example data':period==='month'?'Last 30 days · UTC':
      data.since?'Since '+new Date(data.since+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'All time';
    for(const b of periods)b.setAttribute('aria-pressed',String(b.dataset.period===period));
    buttons.clear();
    list.replaceChildren();
    for(const {node} of regions.values()){
      node.removeAttribute('class');
      node.removeAttribute('data-visible');
      if(node.parentNode===islands)node.style.display='none';
    }
    for(const [code,n] of rows){
      const level='level'+[3,10,25,50,100].filter(t=>n>=t).length;
      const shape=regions.get(code)?.node;
      if(shape){
        shape.setAttribute('class',level);
        shape.setAttribute('data-visible','');
        if(shape.parentNode===islands)shape.style.display='';
      }
      const b=document.createElement('button');
      b.type='button';
      const label=document.createElement('span'), dot=document.createElement('i');
      dot.className=level;
      label.append(dot,name(code));
      const amount=document.createElement('b');
      amount.textContent=format(n);
      b.append(label,amount);
      b.addEventListener('click',()=>select(code));
      b.addEventListener('focus',()=>select(code));
      list.append(b);
      buttons.set(code,b);
    }
    filter.value='';
    filter.disabled=!rows.length;
    message.textContent=rows.length?'':total?'No location has reached three visits for this period.':preview?'No live data in this preview.':'No visits recorded for this period.';
    if(preview&&!total){
      summary.textContent='Offline preview · No recorded visits';
      caption.textContent='';
    }
    search();
  }
  periods.forEach(b=>b.addEventListener('click',()=>{
    if(!data)return;
    period=b.dataset.period;
    render();
  }));
  filter.addEventListener('input',search);
  if(preview){
    banner.hidden=false;
    const example=JSON.parse(preview.textContent);
    data=example;
    const toggle=find('#visit-preview button');
    toggle.addEventListener('click',()=>{
      const empty={total:0,countries:{}};
      data=data===example?{all:empty,month:empty}:example;
      toggle.textContent=data===example?'Hide examples':'Show examples';
      render();
    });
  }
  async function open(){
    if(!ready)drawBase();
    if(data){render();return;}
    if(loading)return;
    loading=true;
    retry.hidden=true;
    summary.textContent='Loading visits…';
    try{
      await recording;
      const response=await send('/stats','GET');
      if(!response.ok)throw Error();
      const result=await response.json();
      if(![result.all,result.month].every(p=>Number.isSafeInteger(p?.total)&&p.total>=0&&
          p.countries&&typeof p.countries==='object'&&!Array.isArray(p.countries)))throw Error();
      data=result;
      render();
    }catch{
      data=null;
      summary.textContent='Visitor statistics are temporarily unavailable.';
      retry.hidden=false;
    }finally{loading=false;}
  }
  retry.addEventListener('click',open);
  return open;
}
