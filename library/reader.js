'use strict';
// Public reader: no authentication, no cookies, no portal storage access.
const $=id=>document.getElementById(id);
const labels={OL:'O Level Biology',AS:'AS Biology',A2:'A2 Biology'};
function allowedPdf(value){
  if(typeof value!=='string')return null;
  try{
    const u=new URL(value,location.href);
    const prefix=new URL('./pdfs/',location.href).pathname;
    if(u.origin!==location.origin||u.protocol!=='https:'||!u.pathname.startsWith(prefix)||!u.pathname.toLowerCase().endsWith('.pdf')||u.search||u.hash)return null;
    return u;
  }catch{return null;}
}
function fail(msg){$('reader-title').textContent='PDF unavailable';$('reader-details').textContent='';$('reader-status').textContent=msg;$('reader-status').className='notice error';$('reader-status').hidden=false;$('reader-actions').hidden=true;$('reader-viewport').hidden=true;$('reader-help').hidden=true;}
async function load(){
  const id=new URLSearchParams(location.search).get('doc')||'';
  if(!/^[a-z0-9-]{1,100}$/.test(id)){fail('Choose a document from the library.');return;}
  try{
    const response=await fetch('./public-pdfs.json',{cache:'no-store',credentials:'omit'});
    if(!response.ok)throw Error('Unable to load the catalogue.');
    const data=await response.json();
    let item,level;
    for(const key of Object.keys(labels)){
      const match=Array.isArray(data[key])&&data[key].find(x=>x&&x.id===id);
      if(match){item=match;level=key;break;}
    }
    if(!item)throw Error('This resource is not in the free library.');
    const url=allowedPdf(item.url);if(!url)throw Error('This PDF is not available from the website.');
    $('reader-back').href='./#igcse-'+level.toLowerCase();
    $('reader-level').textContent=labels[level]+' · '+item.subject;
    $('reader-title').textContent=item.title;
    $('reader-details').textContent=[item.pages?item.pages+' pages':null,item.size,'Original PDF quality'].filter(Boolean).join(' · ');
    document.title=item.title+' | DR Mark';
    $('reader-open').href=url.href;
    $('reader-download').href=url.href;
    $('reader-download').download=url.pathname.split('/').pop();
    $('pdf-frame').src=url.href+'#toolbar=1&navpanes=0&view=FitH';
    $('reader-status').hidden=true;
    $('reader-actions').hidden=false;
    $('reader-viewport').hidden=false;
    $('reader-help').hidden=false;
  }catch(e){fail(e.message||'The PDF could not be opened.');}
}
load();