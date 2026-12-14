'use strict';
// This library deliberately never reads, modifies or signs out the portal session.
// Medicine access uses a separate login and an in-memory token only.
const PROJECT='https://jmheltndxoiyymglewxn.supabase.co';
const PUBLIC_KEY='sb_publishable_VSZUKxCNe42zmka9OFJePA_9T8CiACv';
const MEDICINE_BUCKET='drmark-medicine-library';
const LEVELS={OL:'O Level',AS:'AS Level',A2:'A2 Level'};
const $=id=>document.getElementById(id);
let currentRoute='home',currentLevel=null,catalog=null,catalogRequest=null,medicineSession=null,medicineGeneration=0,publicRenderGeneration=0;
function setNotice(node,message,type=''){node.textContent=message;node.hidden=!message;node.className='notice'+(type?' '+type:'');}
function routeFromHash(hash){const raw=String(hash||'').replace(/^#/,'').toLowerCase();return ['home','igcse','igcse-ol','igcse-as','igcse-a2','medicine'].includes(raw)?raw:'home';}
function medicineCodeToEmail(code){const normalized=String(code||'').trim().toUpperCase();if(!/^MED-[A-Z0-9]{6,20}$/.test(normalized))throw Error('Enter a valid Medicine access code.');return normalized.toLowerCase()+'@medicine.drmark.local';}
function validPublicUrl(value){
  try{
    if(typeof value!=='string'||!value.trim())return null;
    const url=new URL(value,location.href);
    if(url.protocol!=='https:'||url.origin!==location.origin)return null;
    if(!url.pathname.startsWith(new URL('./pdfs/',location.href).pathname)||!url.pathname.toLowerCase().endsWith('.pdf')||url.search)return null;
    return url.href;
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
function createLockedCard(item){
  const card=document.createElement('article');card.className='pdf-card locked-card'+(item.premium?' premium-card':'');
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','0 0 24 24');icon.setAttribute('aria-hidden','true');icon.setAttribute('class','resource-lock');icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','1.7');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');
  const body=document.createElementNS('http://www.w3.org/2000/svg','rect');body.setAttribute('x','4');body.setAttribute('y','10');body.setAttribute('width','16');body.setAttribute('height','11');body.setAttribute('rx','2');icon.append(body);
  const shackle=document.createElementNS('http://www.w3.org/2000/svg','path');shackle.setAttribute('d','M8 10V7a4 4 0 0 1 8 0v3M12 14v3');icon.append(shackle);
  const content=document.createElement('div');content.className='locked-resource-info';
  const label=document.createElement('span');label.className='pdf-type';label.textContent=item.premium?'PREMIUM NOTES · LOCKED':'FREE Q&A · NOT YET RELEASED';
  const title=document.createElement('h3');title.textContent=item.title;
  const description=document.createElement('p');description.textContent=item.description;
  content.append(label,title,description);card.append(icon,content);
  if(item.premium){
    const enquiry=document.createElement('a');enquiry.className='button secondary premium-enquiry';enquiry.href='https://wa.me/201212017329?text='+encodeURIComponent('Hello Dr Mark, I would like to enquire about pricing and access to the A2 Biology notes: '+item.title+'.');enquiry.target='_blank';enquiry.rel='noopener noreferrer';enquiry.textContent='Enquire on WhatsApp';card.append(enquiry);
  }else{
    const status=document.createElement('span');status.className='locked-status';status.textContent='Locked';card.append(status);
  }
  return card;
}
function createPdfCard(item,privateMode=false){
  if(!privateMode&&item.locked)return createLockedCard(item);
  const card=document.createElement('article');card.className='pdf-card';
  const info=document.createElement('div');const label=document.createElement('span');label.className='pdf-type';label.textContent='PDF'+(item.module||item.subject?' · '+(item.module||item.subject):'')+(!privateMode&&item.free?' · FREE':'');
  const title=document.createElement('h3');title.textContent=item.title;
  info.append(label,title);if(item.description){const desc=document.createElement('p');desc.textContent=item.description;info.append(desc);}
  if(item.size){const size=document.createElement('p');size.textContent=String(item.size);info.append(size);}
  card.append(info);
  if(privateMode){
    const button=document.createElement('button');button.type='button';button.className='button secondary';button.textContent='Download PDF';button.addEventListener('click',()=>downloadMedicine(item,button));card.append(button);
  }else{
    const url=validPublicUrl(item.url);if((!url&&!validParts(item))||!item.id)return null;const link=document.createElement('a');link.className='button secondary';link.textContent='Read PDF →';link.href='./reader.html?doc='+encodeURIComponent(item.id);card.append(link);
  }
  return card;
}
async function loadCatalog(){
  if(catalog)return catalog;
  if(!catalogRequest)catalogRequest=fetch('./public-pdfs.json',{cache:'no-store',credentials:'omit'}).then(async res=>{
    if(!res.ok)throw Error('Library catalogue could not be loaded.');
    const data=await res.json();const clean={OL:[],AS:[],A2:[]};
    for(const level of Object.keys(clean)){if(!Array.isArray(data[level]))throw Error('Invalid library catalogue.');clean[level]=data[level].filter(x=>x&&typeof x.title==='string'&&x.title.trim()&&typeof x.id==='string'&&/^[a-z0-9-]+$/.test(x.id)&&((level==='A2'&&x.locked===true&&((x.premium===true&&x.subject==='Chapter notes')||(x.free===true&&x.subject==='Question & Answer'))&&!x.url&&!x.parts)||(!x.locked&&(validPublicUrl(x.url)||(level==='A2'&&validParts(x))))));}
    catalog=clean;return catalog;
  }).catch(e=>{catalogRequest=null;throw e;});
  return catalogRequest;
}
async function renderPublic(){
  const level=currentLevel,generation=++publicRenderGeneration;if(!level)return;
  const node=$('public-list');node.replaceChildren();$('level-heading').textContent=LEVELS[level]+' PDFs';
  setNotice($('public-status'),'Loading resources...');
  try{
    const data=await loadCatalog();if(level!==currentLevel||generation!==publicRenderGeneration)return;
    const term=$('public-search').value.trim().toLowerCase();
    const entries=data[level].filter(x=>[x.title,x.description,x.subject].some(v=>String(v||'').toLowerCase().includes(term)));
    for(const group of ['Chapter notes','Question & Answer']){const items=entries.filter(item=>item.subject===group);if(!items.length)continue;const heading=document.createElement('h3');heading.className='resource-group-heading';heading.textContent=level==='A2'?group+' ('+items.filter(x=>!x.locked).length+' available · '+items.filter(x=>x.locked).length+(group==='Chapter notes'?' premium)':' locked)'):group+' ('+items.length+')';node.append(heading);for(const item of items){const card=createPdfCard(item);if(card)node.append(card);}}
    const available=entries.filter(x=>!x.locked).length,locked=entries.length-available;
    setNotice($('public-status'),entries.length?(level==='A2'?available+' PDFs available · '+locked+' locked. Question & Answer resources are free. Premium chapter notes are available by enquiry.':available+' PDF resource'+(available===1?'':'s')+' available.'):data[level].length?'No PDFs match your search.':'No PDFs have been added to this level yet. Check back for new resources.');
  }catch(e){if(level===currentLevel&&generation===publicRenderGeneration)setNotice($('public-status'),'Unable to load this section. Refresh the page and try again.','error');}
}
function lockMedicine(message='Access is provided only to approved Medicine accounts.',error=false){
  medicineGeneration++;medicineSession=null;$('medicine-list').replaceChildren();$('medicine-content').hidden=true;$('medicine-login').hidden=false;
  $('medicine-password').value='';$('medicine-submit').disabled=false;setNotice($('medicine-message'),message,error?'error':'');
}
function authHeaders(token){
  const headers={apikey:PUBLIC_KEY,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  return headers;
}
async function hasMembership(token){
  const response=await fetch(PROJECT+'/rest/v1/drmark_medicine_members?select=user_id&active=eq.true&limit=1',{headers:authHeaders(token),cache:'no-store',credentials:'omit'});
  if(!response.ok)throw Error('Access could not be verified.');
  const rows=await response.json();return Array.isArray(rows)&&rows.length===1;
}
async function getMedicineDocuments(token){
  const response=await fetch(PROJECT+'/rest/v1/drmark_medicine_documents?select=id,title,module,description,object_path&published=eq.true&order=created_at.desc',{headers:authHeaders(token),cache:'no-store',credentials:'omit'});
  if(!response.ok)throw Error('Unable to load the private Medicine library.');
  const docs=await response.json();if(!Array.isArray(docs))throw Error('Invalid private library response.');return docs;
}
async function loginMedicine(event){
  event.preventDefault();
  const submit=$('medicine-submit'),passwordField=$('medicine-password'),message=$('medicine-message');
  if(submit.disabled)return;submit.disabled=true;const generation=++medicineGeneration;
  try{
    const email=medicineCodeToEmail($('medicine-code').value),password=passwordField.value;
    if(!password)throw Error('Enter your Medicine password.');
    setNotice(message,'Verifying access...');
    const response=await fetch(PROJECT+'/auth/v1/token?grant_type=password',{method:'POST',headers:authHeaders(),body:JSON.stringify({email,password}),cache:'no-store',credentials:'omit'});
    const result=await response.json().catch(()=>({}));
    if(generation!==medicineGeneration)return;
    if(!response.ok||typeof result.access_token!=='string')throw Error('Invalid code or password, or access has not been enabled.');
    const token=result.access_token;
    if(!await hasMembership(token))throw Error('This account is not approved for the Medicine library.');
    const documents=await getMedicineDocuments(token);
    if(generation!==medicineGeneration||currentRoute!=='medicine')return;
    medicineSession={token,expiresAt:Date.now()+(Number(result.expires_in)||3600)*1000};
    $('medicine-login').hidden=true;$('medicine-content').hidden=false;$('medicine-list').replaceChildren();
    setNotice($('medicine-content-status'),documents.length?documents.length+' private PDF resource'+(documents.length===1?'':'s')+' available.':'Access granted. No Medicine PDFs have been published yet.','success');
    for(const doc of documents){const card=createPdfCard(doc,true);if(card)$('medicine-list').append(card);}
  }catch(e){if(generation===medicineGeneration)setNotice(message,e.message||'Sign-in failed. Please try again.','error');}
  finally{passwordField.value='';submit.disabled=false;}
}
function encodedStoragePath(path){
  if(typeof path!=='string'||!path.endsWith('.pdf')||path.includes('..')||path.startsWith('/'))throw Error('Invalid PDF path.');
  return path.split('/').map(encodeURIComponent).join('/');
}
async function downloadMedicine(item,button){
  const session=medicineSession;if(!session||Date.now()>=session.expiresAt){lockMedicine('Your Medicine session expired. Please sign in again.',true);return;}
  button.disabled=true;button.textContent='Downloading...';
  try{
    if(!await hasMembership(session.token)){lockMedicine('Medicine access is no longer available.',true);return;}
    if(medicineSession!==session)return;
    const res=await fetch(PROJECT+'/storage/v1/object/authenticated/'+MEDICINE_BUCKET+'/'+encodedStoragePath(item.object_path),{headers:{apikey:PUBLIC_KEY,Authorization:'Bearer '+session.token},cache:'no-store',credentials:'omit'});
    if(!res.ok)throw Error('The PDF is unavailable or access has expired.');
    const blob=await res.blob();if(medicineSession!==session)return;
    const objectUrl=URL.createObjectURL(blob);const link=document.createElement('a');link.href=objectUrl;link.download=item.object_path.split('/').pop();document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
  }catch(e){setNotice($('medicine-content-status'),e.message||'PDF download failed.','error');}
  finally{button.disabled=false;button.textContent='Download PDF';}
}
function renderRoute(){
  const next=routeFromHash(location.hash);if(currentRoute==='medicine'&&next!=='medicine')lockMedicine();
  currentRoute=next;const publicPage=next.startsWith('igcse');$('home').hidden=next!=='home';$('igcse').hidden=!publicPage;$('medicine').hidden=next!=='medicine';
  const oldLevel=currentLevel;currentLevel=publicPage&&next!=='igcse'?next.slice(6).toUpperCase():null;
  $('public-resources').hidden=!currentLevel;$('igcse-choose').hidden=!!currentLevel;
  for(const link of document.querySelectorAll('[data-level]')){const active=link.dataset.level===currentLevel;link.classList.toggle('active',active);if(active)link.setAttribute('aria-current','page');else link.removeAttribute('aria-current');}
  if(currentLevel){if(oldLevel!==currentLevel)$('public-search').value='';void renderPublic();}
}
$('medicine-form').addEventListener('submit',loginMedicine);
$('medicine-signout').addEventListener('click',()=>lockMedicine('Medicine library locked.'));
$('public-search').addEventListener('input',()=>{void renderPublic();});
$('medicine-submit').disabled=false;
window.addEventListener('hashchange',renderRoute);
window.addEventListener('pagehide',()=>{medicineSession=null;});
window.addEventListener('pageshow',event=>{if(event.persisted){lockMedicine();renderRoute();}});
renderRoute();