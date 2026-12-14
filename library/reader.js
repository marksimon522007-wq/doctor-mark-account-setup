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

function validParts(item){
  if(!item||!Array.isArray(item.parts)||item.parts.length!==4||!Number.isSafeInteger(item.bytes)||item.bytes<=0||item.bytes>10000000||!(/^[a-f0-9]{64}$/).test(item.sha256||'')||!(/^(14-homeostasis|15-control-coordination)-qa\.pdf$/).test(item.filename||''))return null;
  const base=item.filename.slice(0,-4);
  try{
    return item.parts.map((value,i)=>{
      const url=new URL(value,location.href);
      const expected=new URL('./pdfs/a2/'+base+'.part'+(i+1)+'.bin',location.href);
      if(url.protocol!=='https:'||url.href!==expected.href)throw Error('Invalid PDF part');
      return url.href;
    });
  }catch{return null;}
}
async function resolvePdf(item){
  if(item.locked)throw Error('This resource has not been released for free access.');
  const direct=allowedPdf(item.url);
  if(direct)return {href:direct.href,filename:direct.pathname.split('/').pop()};
  const parts=validParts(item);if(!parts)throw Error('This PDF is not available from the website.');
  const buffers=await Promise.all(parts.map(async part=>{
    const res=await fetch(part,{credentials:'omit',cache:'no-store'});if(!res.ok)throw Error('Unable to load the PDF. Please try again.');
    return new Uint8Array(await res.arrayBuffer());
  }));
  const length=buffers.reduce((sum,b)=>sum+b.length,0);
  if(length!==item.bytes)throw Error('Incomplete PDF download. Please try again.');
  const bytes=new Uint8Array(length);let offset=0;for(const b of buffers){bytes.set(b,offset);offset+=b.length;}
  if(String.fromCharCode(...bytes.slice(0,5))!=='%PDF-')throw Error('Invalid PDF file.');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  const checksum=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
  if(checksum!==item.sha256)throw Error('PDF integrity check failed. Please try again.');
  return {href:URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),filename:item.filename};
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
    const url=await resolvePdf(item);
    $('reader-back').href='./#igcse-'+level.toLowerCase();
    $('reader-level').textContent=labels[level]+' · '+item.subject;
    $('reader-title').textContent=item.title;
    $('reader-details').textContent=[item.pages?item.pages+' pages':null,item.size,'Original PDF quality'].filter(Boolean).join(' · ');
    document.title=item.title+' | DR Mark';
    $('reader-open').href=url.href;
    $('reader-download').href=url.href;
    $('reader-download').download=url.filename;
    $('pdf-frame').src=url.href+'#toolbar=1&navpanes=0&view=FitH';
    $('reader-status').hidden=true;
    $('reader-actions').hidden=false;
    $('reader-viewport').hidden=false;
    $('reader-help').hidden=false;
  }catch(e){fail(e.message||'The PDF could not be opened.');}
}
load();