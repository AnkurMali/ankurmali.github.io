document.querySelectorAll('nav a').forEach(a=>{
  if(a.pathname===location.pathname) a.setAttribute('aria-current','page');
});
const filters=document.querySelector('.filters');
if(filters){
  filters.hidden=false;
  const records=[...document.querySelectorAll('article')];
  const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  function filter(){
    const [search,year,type]=filters.children;
    const terms=normalize(search.value).trim().split(/\s+/);
    let n=0;
    for(const paper of records){
      paper.hidden=!!((year.value && paper.dataset.year!==year.value) ||
        (type.value && paper.dataset.type!==type.value) ||
        !terms.every(t=>normalize(paper.textContent).includes(t)));
      if(!paper.hidden)n++;
    }
    document.querySelector('#count').textContent=n?n+' of '+records.length+' works':'No matches. Try another term or clear the filters.';
  }
  filters.addEventListener('input',filter);
  filter();
}
