(function(g){
'use strict';
const A=g.Akses, host=document.getElementById('detail-archive'), dialog=document.getElementById('detail-dialog');
if(!host||!dialog)return;
const icons={
 drive:'<path d="m4 5-2 10v3a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-3L20 5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2Z"/><path d="M2 14h20M6 17h.01M9 17h.01"/>',
 folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
 link:'<path d="M10 14a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-5.7-5.7L12 7m2 3a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 5.7 5.7L12 17"/>',
 external:'<path d="M13 5h6v6m0-6-8 8m6 0v6H5V7h6"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1"/>'
};
function svg(name){
 const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'18',height:'18',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':'true'}))el.setAttribute(k,v);
 el.innerHTML=icons[name];return el;
}
const driveUrl=/^https:\/\/drive\.google\.com\/(?:file\/d\/[A-Za-z0-9_-]+(?:\/(?:view|edit|preview))?\/?(?:\?[A-Za-z0-9_=&%.-]+)?|drive\/(?:u\/[0-9]+\/)?folders\/[A-Za-z0-9_-]+\/?(?:\?[A-Za-z0-9_=&%.-]+)?|open\?id=[A-Za-z0-9_-]+(?:&[A-Za-z0-9_=&%.-]+)?)$/;
function proof(value){
 const url=value.trim();
 if(url&&(url.length>2048||!driveUrl.test(url)))throw new Error('Tempel tautan berbagi file atau folder dari drive.google.com.');
 return url;
}
function locationParts(value){
 let path=value.trim();
 if(path.startsWith('"')&&path.endsWith('"')&&path.length>1)path=path.slice(1,-1);
 if(!path)return {path:'',parts:[]};
 let root,tail;
 if(/^[a-z]:\\/i.test(path)){
  root=path.slice(0,3);tail=path.slice(3);
 }else if(path.startsWith('\\\\')){
  const segments=path.slice(2).split('\\');
  const server=segments.shift(),share=segments.shift();
  if(server&&share&&validPart(server)&&validPart(share)){root='\\\\'+server;tail=[share,...segments].join('\\');}
 }
 if(root&&tail.endsWith('\\'))tail=tail.slice(0,-1);
 const parts=tail?tail.split('\\'):[];
 if(!root||path.length>1024||/[\x00-\x1f\x7f]/.test(path)||parts.some(s=>!validPart(s)))throw new Error('Masukkan lokasi folder Windows, misalnya T:\\GA-SERVICE\\Arsip atau \\\\server\\Share\\Arsip.');
 return {path:root+(parts.length?(root.endsWith('\\')?'':'\\')+parts.join('\\'):''),parts:[root,...parts]};
}
function validPart(s){return !!s&&s!=='.'&&s!=='..'&&!/[<>:"/|?*\x00-\x1f\x7f]/.test(s);}
function node(tag,className,text){
 const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;
}
function button(label,className='button button-secondary'){
 const result=node('button',className,label);result.type='button';return result;
}
function group(name,icon){
 const section=node('div','document-archive-group');
 const label=node('h4','document-archive-label',name);label.prepend(svg(icon));section.append(label);return section;
}
function makeTree(parts){
 const tree=node('ol','document-archive-tree');tree.setAttribute('aria-label','Urutan folder arsip');
 parts.forEach((part,i)=>{
  const row=node('li','document-archive-node');
  row.dataset.depth=String(Math.min(i,4));
  if(i===parts.length-1)row.classList.add('is-target');
  row.append(svg(i===0?'drive':'folder'),node('span',null,part));tree.append(row);
 });
 return tree;
}
function canEdit(doc){
 const p=A.profile;
 if(p?.aktif!==true||doc.statusTerakhir!=='Selesai')return false;
 return p.peran==='administrator'||(p.peran==='super_admin'&&!!p.office_id&&p.office_id===doc.officeId);
}
const account=()=>{const p=A.profile;return p?.aktif?[p.id,p.peran,p.office_id,p.akses_portal].join('|'):'';};
let context=null;
function current(c){return context===c&&!!c.key&&c.key===account()&&g.location.hash==='#tracking'&&dialog.open;}
function reset(){
 const form=host.querySelector('form');if(form)g.FormGuard?.clean(form);
 context=null;host.hidden=true;host.replaceChildren();
}
function skeleton(){
 const card=node('section','document-archive');card.setAttribute('aria-labelledby','document-archive-title');
 const head=node('div','document-archive-head'),title=node('h3',null,'Arsip dokumen');title.id='document-archive-title';
 head.append(title);card.append(head);host.replaceChildren(card);return {card,head};
}
function checkError(error){
 return ['PGRST202','42P01','42883'].includes(error?.code)?'Arsip belum tersedia. Hubungi pengelola Portal GA.':(error?.message||'Arsip belum dapat dimuat.');
}
function draw(c,{focus=false,message=''}={}){
 if(!current(c))return;
 const {card,head}=skeleton();
 const data=c.data, values=node('div','document-archive-values');
 const evidence=group('Bukti serah terima','link');
 const archive=group('Lokasi arsip','folder');
 let safeProof='', place=null;
 try{safeProof=proof(data.link_bukti||'');}catch{}
 try{place=locationParts(data.lokasi_arsip||'');}catch{}
 if(safeProof){
  const a=node('a','button button-secondary document-archive-link','Buka Bukti');
  a.href=safeProof;a.target='_blank';a.rel='noopener noreferrer';a.append(svg('external'));evidence.append(a);
 }else evidence.append(node('p','document-archive-muted','Belum ada tautan.'));
 if(place?.path){
  archive.append(makeTree(place.parts));
  const actions=node('div','document-archive-copy-row'), copy=button('Salin Lokasi'), result=node('p','document-archive-muted');
  copy.prepend(svg('copy'));result.setAttribute('role','status');
  actions.append(copy,result);archive.append(actions);
  const manual=node('input','document-archive-manual');
  manual.value=place.path;manual.readOnly=true;manual.hidden=true;manual.setAttribute('aria-label','Lokasi lengkap untuk disalin');
  archive.append(manual);
  copy.addEventListener('click',async()=>{
   try{
    await g.navigator.clipboard.writeText(place.path);
    if(!current(c)||!manual.isConnected)return;
    manual.hidden=true;result.textContent='Lokasi disalin.';
   }catch{
    if(!current(c)||!manual.isConnected)return;
    manual.hidden=false;manual.focus();manual.select();result.textContent='Tekan Ctrl+C untuk menyalin.';
   }
  });
 }else archive.append(node('p','document-archive-muted','Belum ada lokasi.'));
 values.append(evidence,archive);card.append(values);
 if(canEdit(c.doc)){
  const edit=button(safeProof||place?.path?'Edit arsip':'Tambah arsip');
  edit.addEventListener('click',()=>editArchive(c));head.append(edit);
  if(focus)edit.focus();
 }
 if(message){
  const status=node('p','document-archive-success',message);status.setAttribute('role','status');card.append(status);
 }
}
function editArchive(c){
 if(!current(c)||!canEdit(c.doc))return;
 const {card}=skeleton(), form=node('form','document-archive-form');
 function field(name,id,placeholder,help,maxLength,value,type='text'){
  const row=node('div','field'),label=node('label',null,name+' ');
  label.htmlFor=id;label.append(node('span','optional','opsional'));
  const input=node('input');input.id=id;input.name=id;input.type=type;input.maxLength=maxLength;
  input.placeholder=placeholder;input.autocomplete='off';input.value=value;input.defaultValue=value;
  const hint=node('small',null,help);hint.id=id+'-help';input.setAttribute('aria-describedby',hint.id);
  row.append(label,input,hint);form.append(row);return input;
 }
 const link=field('Bukti serah terima','archive-proof','https://drive.google.com/…','Gunakan tautan berbagi dari Google Drive.',2048,c.data.link_bukti||'','url');
 const path=field('Lokasi arsip','archive-path','T:\\GA-SERVICE\\Arsip','Tempel alamat folder dari File Explorer.',1024,c.data.lokasi_arsip||'');
 const actions=node('div','document-archive-actions'), cancel=button('Batal'), save=button('Simpan arsip','button button-primary');
 save.type='submit';
 const error=node('p','form-error');error.hidden=true;error.setAttribute('role','alert');
 actions.append(cancel,save);form.append(error,actions);card.append(form);g.FormGuard?.clean(form);
 cancel.addEventListener('click',()=>{if(!current(c)||busy||g.FormGuard?.leave(form)===false)return;draw(c,{focus:true});});
 let busy=false,mustReopen=false;
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();if(busy||mustReopen||!current(c)||!canEdit(c.doc))return;
  error.hidden=true;let linkValue,pathValue;
  try{linkValue=proof(link.value);pathValue=locationParts(path.value).path;}
  catch(err){error.textContent=err.message;error.hidden=false;(!linkValue&&linkValue!==''?link:path).focus();return;}
  if(linkValue===(c.data.link_bukti||'')&&pathValue===(c.data.lokasi_arsip||'')){draw(c,{focus:true});return;}
  busy=true;save.disabled=cancel.disabled=true;link.readOnly=path.readOnly=true;save.textContent='Menyimpan…';
  try{
   const data=await A.rpc('arsip35_7_simpan',{p_dokumen:c.doc.id,p_link:linkValue,p_lokasi:pathValue,p_versi:c.data.versi},true);
   if(!current(c))return;
   c.data=data;g.FormGuard?.clean(form);draw(c,{focus:true,message:'Arsip dokumen disimpan.'});
  }catch(err){
   if(!current(c))return;
   mustReopen=['40001','RPC_TIMEOUT'].includes(err?.code);
   error.hidden=false;
   error.textContent=err?.code==='40001'?'Arsip ini sudah diperbarui. Salin perubahan Anda, lalu buka kembali detail dokumen.':err?.code==='RPC_TIMEOUT'?'Belum ada konfirmasi dari server. Buka kembali detail dokumen untuk memeriksa hasilnya.':checkError(err);
  }finally{busy=false;save.disabled=mustReopen;cancel.disabled=false;link.readOnly=path.readOnly=false;save.textContent='Simpan arsip';}
 });
 link.focus();
}
async function show(doc){
 reset();
 if(doc.statusTerakhir!=='Selesai'||!account())return;
 const c=context={key:account(),doc,data:null};
 host.hidden=false;
 const {card}=skeleton(), status=node('p','document-archive-muted','Memuat arsip…');
 status.setAttribute('role','status');card.append(status);
 try{
  // The parent opens the dialog after rendering its document detail.
  c.data=await A.rpc('arsip35_7_detail',{p_dokumen:doc.id});
  if(current(c))draw(c);
 }catch(error){
  if(!current(c))return;
  status.textContent=checkError(error);
  const retry=button('Coba lagi');retry.addEventListener('click',()=>show(doc));card.append(retry);
 }
}
dialog.addEventListener('close',()=>{if(!dialog.open)reset();});
g.addEventListener('hashchange',()=>{if(g.location.hash!=='#tracking')reset();});
document.addEventListener('akses:berubah',()=>{if(context&&context.key!==account())reset();});
g.TrackingArsip=Object.freeze({show});
})(window);
