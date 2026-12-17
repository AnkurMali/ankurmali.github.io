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
    document.querySelector('#count').textContent=n?n+' of '+records.length+' works':'No matches. Try another term or clear the filters.';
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
