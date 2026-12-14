(function(g){
'use strict';
const A=g.Akses,D=g.AbsensiDomain,S=g.AbsensiStore,U=g.PortalUI,e=U.escape,$=id=>document.getElementById(id);
const root=$('absensi-page');
if(!root)return;
const icon=n=>n==='upload'||n==='chevron-down'?'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+(n==='upload'?'M12 16V3M7 8l5-5 5 5M4 16v5h16v-5':'m6 9 6 6 6-6')+'"/></svg>':U.icon(n);
const fileKinds=[['roster','Roster','NIK, nama, kode roster, ID mesin (opsional)'],['live','Live Attendance','Employee No., Date, Time, In/Out'],['finger','Finger istirahat','Employee No., Date, Time']];
const sources=['live','finger'];
const timeLimits=[
 ['batasD','abs-time-d',D.cfg.day],['batasN','abs-time-n',D.cfg.night],
 ['batasFinger','abs-time-finger',D.breakWindow('D').end],['batasFingerN','abs-time-finger-n',D.breakWindow('N').end]
];
const manualCodeChoices=['D','N',...D.offCodes];
const weekdays=['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const weekday=date=>new Date(date+'T00:00:00Z').getUTCDay();
const filterFlags={perlu:48,terlambat:1,kosong:6,istirahat:24};
const legendItems=[
 ['late','Terlambat masuk'],['one-missing','Satu catatan Live Attendance kosong'],['missing','IN dan OUT kosong'],['break','Terlambat kembali istirahat'],
 ['review','Perlu dicek'],['normal','Sesuai roster'],['unexamined','Belum diperiksa']
];
const filterLegend={
 perlu:[['highlight-alert','Perlu dicek']],terlambat:[['late','Terlambat masuk']],
 kosong:[['highlight-alert','Live Attendance kosong']],
 istirahat:[['late','Terlambat kembali istirahat'],['highlight-alert','Finger istirahat kosong']]
};
const highlights={
 late:{label:'Terlambat masuk',source:'live',matches:flags=>!!(flags&1)},
 'one-missing':{label:'Satu catatan Live Attendance kosong',source:'live',matches:flags=>(flags&6)===2||(flags&6)===4},
 missing:{label:'IN dan OUT kosong',source:'live',matches:flags=>(flags&6)===6},
 break:{label:'Terlambat kembali istirahat',source:'finger',matches:flags=>!!(flags&24)},
 briefing:{label:'Tidak ikut briefing',source:'briefing',matches:(flags,briefing)=>briefing==='absent'}
};
const nikKey=nik=>String(nik??'').trim().toUpperCase();
const monthText=m=>/^\d{4}-\d{2}$/.test(m)?D.monthNames[Number(m.slice(5))-1]+' '+m.slice(0,4):'Pilih bulan';
const minMonth=today=>{
 const [year,month]=today.split('-').map(Number);
 return new Date(Date.UTC(year,month-3,1)).toISOString().slice(0,7);
};
const num=n=>Number(n||0).toLocaleString('id-ID');
const fileRange=(kind,title)=>kind==='roster'?'':`<div class="abs-file-range" id="abs-${kind}-range" hidden>
  <label><span>Dari tanggal</span><input id="abs-${kind}-from" type="date" aria-label="Awal cakupan ${title}"></label>
  <label><span>Sampai tanggal</span><input id="abs-${kind}-to" type="date" aria-label="Akhir cakupan ${title}"></label>
 </div>`;
function legend(view,selected){
 const dot=(tone,label,marker=false)=>`<span><i class="abs-dot${marker?' abs-legend-marker':''} abs-${tone}" aria-hidden="true"></i>${label}</span>`;
 const briefingLabel='<span><b class="abs-briefing-mark" aria-hidden="true">B</b>Tidak ikut briefing</span>';
 if(selected.length){
  const active=selected.flatMap(choice=>choice==='break'
   ?[dot('highlight-alert','Finger istirahat kosong'),dot('late','Terlambat kembali istirahat')]
   :[dot('highlight-alert',highlights[choice].label)]);
  return active.join('')+dot('unexamined','Data terkait belum diperiksa')+dot('neutral','Tanggal lain')+briefingLabel;
 }
 if(view==='semua'){
  return dot('highlight-alert','Ada temuan')+legendItems.map(([tone,label])=>dot(tone,label,true)).join('')+briefingLabel;
 }
 const base=[['normal','Sesuai roster'],['unexamined','Belum diperiksa'],['neutral','Status lain']];
 return filterLegend[view].concat(base).map(([tone,label])=>dot(tone,label)).join('')+briefingLabel;
}
function fingerRule(kind,id){
 const {start,end,last}=D.breakWindow(kind),label='Batas kembali istirahat · Shift '+kind;
 return `<div class="abs-rule-break"><label><span>${label}</span><input id="${id}" type="time" step="1" min="${D.timeText(start,true)}" max="${D.timeText(last,true)}" required value="${D.timeText(end,true)}" aria-describedby="${id}-window"></label><small id="${id}-window">Rentang scan ${D.timeText(start,true)}–${D.timeText(last,true)} WIT</small></div>`;
}
root.innerHTML=`
 <p class="abs-notice" id="abs-access" hidden role="status"></p>
 <div id="abs-workspace" hidden>
 <section class="abs-panel abs-import" aria-labelledby="abs-import-title">
  <div class="abs-panel-head abs-import-head">
   <h2 id="abs-import-title">Pemeriksaan absensi</h2>
   <div class="abs-period-fields">
    <label><span>Office</span><select id="abs-office"><option value="">Pilih office</option></select></label>
    <label><span>Bulan roster</span><input type="month" id="abs-month" required></label>
   </div>
   <button type="button" class="button button-secondary abs-toggle" id="abs-toggle-upload" aria-expanded="false" aria-controls="abs-import-body">${icon('upload')} Unggah file ${icon('chevron-down')}</button>
  </div>
  <div id="abs-import-body" hidden>
   <div class="abs-rules"><div class="abs-rule-title"><strong>Batas jam masuk</strong><small>Lewat dari jam ini = terlambat</small></div><label><span>Shift D</span><input id="abs-time-d" type="time" step="1" required value="07:01:00"></label><label><span>Shift N</span><input id="abs-time-n" type="time" step="1" required value="13:00:00"></label>${fingerRule('D','abs-time-finger')}${fingerRule('N','abs-time-finger-n')}</div>
   <div class="abs-files">${fileKinds.map(([kind,title,desc])=>`<article class="abs-file"><div class="abs-file-head"><div><h3>${title}</h3><p>${desc}</p></div><button type="button" class="abs-link abs-template" data-abs-template="${kind}" aria-label="Unduh template ${title}">${icon('download')}<span>Template</span></button></div><label class="abs-file-pick" for="abs-file-${kind}">${icon('upload')}<span id="abs-filename-${kind}">Pilih file .xlsx / .csv</span><input type="file" id="abs-file-${kind}" accept=".xlsx,.csv" aria-label="Pilih file ${title}"></label>${fileRange(kind,title)}</article>`).join('')}</div>
   <div class="abs-import-actions"><div><p>Unggah roster untuk memulai. Live Attendance dan Finger bisa diunggah bertahap.</p><small>Isi cakupan jika file juga mencakup tanggal tanpa scan, atau kosongkan untuk memakai tanggal yang terbaca. Maksimal 40 MB per file.</small></div><button type="button" id="abs-start" class="button button-primary">${icon('search')} Periksa absensi</button></div>
  </div>
  <p id="abs-progress" class="abs-notice" role="status" aria-live="polite" hidden></p>
 </section>
 <section class="abs-panel abs-calendar" aria-labelledby="abs-calendar-title">
  <div class="abs-panel-head abs-calendar-head">
   <div><h2 id="abs-calendar-title">Kalender hasil</h2><p id="abs-period">Pilih periode pemeriksaan</p></div>
   <div class="abs-calendar-actions">
    <button type="button" id="abs-toggle-stats" class="button button-secondary abs-toggle" aria-expanded="false" aria-controls="abs-stats">Ringkasan ${icon('chevron-down')}</button>
    <button type="button" id="abs-briefing" class="button button-secondary" aria-haspopup="dialog" disabled>Catat Briefing</button>
    <button type="button" id="abs-pdf" class="button button-secondary" aria-describedby="abs-pdf-hint" disabled>${icon('download')} Unduh PDF</button>
    <button type="button" id="abs-export" class="button button-primary" disabled>${icon('download')} Unduh Excel</button>
   </div>
  </div>
  <div class="abs-stats" id="abs-stats" hidden></div>
  <div class="abs-toolbar">
   <div class="abs-filters" role="group" aria-label="Filter hasil">
    <button type="button" data-abs-filter="semua" aria-pressed="true">Semua</button>
    <button type="button" data-abs-filter="perlu" aria-pressed="false">Perlu dicek</button>
    <button type="button" data-abs-filter="terlambat" aria-pressed="false">Terlambat</button>
    <button type="button" data-abs-filter="kosong" aria-pressed="false">LA kosong</button>
    <button type="button" data-abs-filter="istirahat" aria-pressed="false">Finger</button>
    <details class="abs-highlight" id="abs-highlight">
     <summary id="abs-highlight-toggle" aria-controls="abs-highlight-options">Sorot status <span id="abs-highlight-count" aria-hidden="true" hidden></span>${icon('chevron-down')}</summary>
     <fieldset class="abs-highlight-options" id="abs-highlight-options"><legend class="sr-only">Status yang disorot</legend>
      ${Object.entries(highlights).map(([value,item])=>`<div data-abs-highlight-row><input id="abs-highlight-${value}" type="checkbox" data-abs-highlight-choice="${value}" aria-labelledby="abs-highlight-label-${value}"><span id="abs-highlight-label-${value}">${item.label}</span></div>`).join('')}
      <button type="button" id="abs-highlight-clear" disabled>Hapus pilihan</button>
     </fieldset>
    </details>
   </div>
   <label class="abs-search">${icon('search')}<input type="search" id="abs-search" maxlength="150" placeholder="Cari nama atau NIK" aria-label="Cari nama atau NIK"></label>
  </div>
  <p id="abs-pdf-hint" class="sr-only">Pilih kategori di Sorot status, lalu klik Unduh PDF.</p>
  <div id="abs-calendar-legend" class="abs-legend" role="group" aria-label="Legenda kalender"></div>
  <div id="abs-calendar-content" aria-live="polite"><div class="abs-empty">Belum ada hasil pemeriksaan.</div></div>
 </section>
 </div>`;
const dialog=document.createElement('dialog');
dialog.id='abs-detail-dialog';
dialog.className='form-dialog abs-detail-dialog';
dialog.setAttribute('aria-labelledby','abs-detail-title');
dialog.innerHTML=`<div class="dialog-heading"><div><p class="dialog-kicker">ABSENSI</p><h2 id="abs-detail-title">Detail absensi</h2><p id="abs-detail-subtitle" class="abs-meta"></p></div><button type="button" class="icon-button" data-abs-close aria-label="Tutup detail absensi">${icon('close')}</button></div><div class="form-body" id="abs-detail-body"></div><div class="dialog-actions"><button type="button" id="abs-detail-back" class="button button-secondary" hidden>Kembali</button><button type="button" data-abs-close class="button button-secondary">Tutup</button><button type="button" id="abs-detail-review" class="button button-primary" hidden>Tandai sudah ditinjau</button></div>`;
document.body.append(dialog);
const briefingDialog=document.createElement('dialog');
briefingDialog.id='abs-briefing-dialog';
briefingDialog.className='form-dialog abs-briefing-dialog';
briefingDialog.setAttribute('aria-labelledby','abs-briefing-title');
briefingDialog.innerHTML=`
 <div class="dialog-heading"><div><h2 id="abs-briefing-title">Catat Briefing</h2><p class="abs-meta" id="abs-briefing-office"></p></div><button type="button" class="icon-button" data-abs-briefing-close aria-label="Tutup catatan briefing">${icon('close')}</button></div>
 <div class="form-body">
  <div class="field"><label for="abs-briefing-date">Tanggal briefing</label><input id="abs-briefing-date" type="date" required></div>
  <p class="abs-meta" id="abs-briefing-status" role="status"></p>
  <div class="field"><label for="abs-briefing-query">Karyawan yang tidak ikut</label><input id="abs-briefing-query" type="search" placeholder="Ketik nama atau NIK" autocomplete="off" maxlength="150" aria-controls="abs-briefing-matches"></div>
  <div class="abs-briefing-matches" id="abs-briefing-matches"></div>
  <div class="abs-briefing-selected" id="abs-briefing-selected"></div>
  <p class="abs-notice" id="abs-briefing-error" hidden role="alert" data-tone="error"></p>
 </div>
 <div class="dialog-actions"><button type="button" class="button button-secondary" id="abs-briefing-all">Semua ikut</button><button type="button" class="button button-primary" id="abs-briefing-absent">Tandai tidak ikut</button></div>`;
document.body.append(briefingDialog);

let key='',epoch=0,listRequest=0,officeRequest=0,filter='semua',selectedHighlights=[],offices=[],initialized=false;
let busy=false,loaded=false,reviewReady=false,codesReady=false,reader=null,period=null,legacy=null,people=[],visible=[],detail=null,briefing=null;
const reviews=new Map(),codeRows=new Map();
const reviewKey=(nik,date)=>JSON.stringify([nikKey(nik),date]);
const rosterKey=(nik,date)=>nikKey(nik)+'\u001f'+date;
const activeCodes=(entries=codeRows.values())=>new Map([...entries].filter(entry=>entry.kode!==null).map(entry=>[rosterKey(entry.nik,entry.tgl),entry.kode]));
const optionalSchema=err=>{if(err.code==='PGRST202')return null;throw err;};
function setCodes(entries){
 codeRows.clear();
 codesReady=entries!==null;
 for(const entry of entries||[])codeRows.set(rosterKey(entry.nik,entry.tgl),entry);
}
const identity=()=>{const p=A.profile;return p?JSON.stringify([p.id,p.peran,p.office_id,p.aktif,p.akses_portal,A.preview]):'';};
const allowed=()=>!!A.profile&&A.canWrite()&&!A.preview;
const routeActive=()=>location.hash==='#absensi'&&allowed();
const current=seq=>seq===epoch&&key===identity()&&routeActive();
const office=()=>$('abs-office').value;
const month=()=>$('abs-month').value;
const officeRow=()=>offices.find(row=>row.id===office());
const writable=()=>officeRow()&&officeRow().aktif!==false;
const showNotice=(n,text='',tone='info')=>{n.textContent=text;n.hidden=!text;n.dataset.tone=tone;};
const message=(text,tone)=>showNotice($('abs-progress'),text,tone);
const accessMessage=text=>showNotice($('abs-access'),text);
const empty=text=>`<div class="abs-empty">${e(text)}</div>`;
const missingMigration=err=>err.code==='PGRST202'?'Pasang SQL Absensi 35.8.4 terlebih dahulu.':err.message;
const partialMessage=err=>err.code==='RPC_TIMEOUT'?'Konfirmasi server belum diterima. Buka ulang periode untuk memeriksa datanya sebelum mencoba lagi.':missingMigration(err);
function toggle(button,open){
 $(button.getAttribute('aria-controls')).hidden=!open;
 button.setAttribute('aria-expanded',String(open));
}
let lastBrowserMonth='';
function setMonthBounds(today,first,last){
 const field=$('abs-month');
 field.min=first?.slice(0,7)||minMonth(today);
 field.max=last?.slice(0,7)||today.slice(0,7);
}
function refreshMonthBounds(repair=true){
 const today=D.today(),browserMonth=today.slice(0,7),field=$('abs-month');
 if(browserMonth!==lastBrowserMonth){
  lastBrowserMonth=browserMonth;
  setMonthBounds(today);
 }
 if(repair&&(!field.value||field.value<field.min||field.value>field.max)){
  field.value=field.max;
  setFilesEmpty();
  return true;
 }
 return false;
}
function dates(today=D.today()){
 const all=D.monthDays(month()),last=all.at(-1)<today?all.at(-1):today;
 for(const source of sources)for(const end of ['from','to']){
  const field=$('abs-'+source+'-'+end);
  field.min=all[0];field.max=last;
 }
}
function setFilesEmpty(){
 for(const [kind] of fileKinds){
  $('abs-file-'+kind).value='';
  $('abs-filename-'+kind).textContent='Pilih file .xlsx / .csv';
 }
 for(const source of sources){
  $('abs-'+source+'-from').value='';
  $('abs-'+source+'-to').value='';
  $('abs-'+source+'-range').hidden=true;
 }
}
function useLimits(settings){
 for(const [name,id,fallback] of timeLimits)$(id).value=D.timeText(settings?.[name]??fallback,true);
}
function readLimits(){
 return Object.fromEntries(timeLimits.map(([name,id])=>[name,D.toTime($(id).value)]));
}
function changedLimits(values){
 return Object.fromEntries(timeLimits.filter(([name,,fallback])=>values[name]!== (period?.settings?.[name]??fallback)).map(([name])=>[name,values[name]]));
}
function layoutControls(){
 const locked=busy||!allowed(),uploadLocked=locked||!loaded||!writable();
 $('abs-office').disabled=locked||!A.administrator();
 $('abs-month').disabled=locked;
 for(const source of sources)for(const end of ['from','to'])$('abs-'+source+'-'+end).disabled=uploadLocked;
 for(const [,id] of timeLimits)$(id).disabled=uploadLocked;
 for(const [kind] of fileKinds)$('abs-file-'+kind).disabled=uploadLocked;
 root.querySelectorAll('[data-abs-template]').forEach(b=>b.disabled=locked||!month());
 const rosterSelected=!!$('abs-file-roster').files?.length;
 const scanSelected=sources.some(kind=>$('abs-file-'+kind).files?.length);
 $('abs-start').disabled=uploadLocked||!(rosterSelected||(period?.roster&&(scanSelected||Object.keys(changedLimits(readLimits())).length)));
 $('abs-briefing').disabled=uploadLocked||!period?.roster;
 $('abs-export').disabled=locked||!loaded||!people.length;
 $('abs-pdf').disabled=locked||!loaded||!people.length||!selectedHighlights.length;
 if(detail?.row&&dialog.open)dialog.querySelectorAll('#abs-detail-review,#abs-code-edit,#abs-code-form button,#abs-code-form input')
  .forEach(control=>control.disabled=locked);
}
function resetCalendar(text='Belum ada hasil pemeriksaan.'){
 period=null;legacy=null;people=[];visible=[];loaded=false;reviewReady=false;reviews.clear();setCodes(null);
 const wrap=$('abs-calendar-content');
 wrap.removeAttribute('aria-busy');
 wrap.innerHTML=empty(text);
 $('abs-period').textContent=monthText(month());
 renderStats();
 layoutControls();
}
function setFilter(view,choices=[]){
 filter=view;
 selectedHighlights=choices;
 const count=$('abs-highlight-count');
 count.hidden=!choices.length;count.textContent=choices.length;
 $('abs-highlight-toggle').setAttribute('aria-label',choices.length?'Sorot status, '+choices.length+' dipilih':'Sorot status');
 $('abs-highlight-clear').disabled=!choices.length;
 root.querySelectorAll('[data-abs-highlight-choice]').forEach(b=>b.checked=choices.includes(b.dataset.absHighlightChoice));
 root.querySelectorAll('[data-abs-filter]').forEach(b=>b.setAttribute('aria-pressed',String(!choices.length&&b.dataset.absFilter===view)));
 const showHelp=view==='semua'&&!choices.length;
 layoutControls();
 $('abs-calendar-legend').innerHTML=legend(view,choices)+(showHelp?'<span class="abs-legend-help">Titik menunjukkan jenis temuan.</span>':'');
}
function chooseHighlights(choices){
 setFilter('semua',choices);
 if(loaded)renderCalendar(true);
}
function clearTransient(){
 epoch++;listRequest++;officeRequest++;reader?.cancel();reader=null;busy=false;
 if(dialog.open)dialog.close();
 if(briefingDialog.open)briefingDialog.close();
 $('abs-highlight').open=false;
 detail=null;briefing=null;
 setFilesEmpty();resetCalendar();message();
}
function clearSensitive(){
 clearTransient();
 offices=[];initialized=false;
 $('abs-office').innerHTML='<option value="">Pilih office</option>';
 $('abs-search').value='';
 for(const id of ['abs-toggle-stats','abs-toggle-upload'])toggle($(id),false);
 setFilter('semua');
}
async function startPage(){
 if(!routeActive())return;
 $('abs-workspace').hidden=false;accessMessage('');
 if(!initialized){
  lastBrowserMonth='';$('abs-month').value='';
  refreshMonthBounds();useLimits();dates();initialized=true;
 }
 const seq=++officeRequest,k=key,prior=office();
 try{
  const rows=await g.OfficeStore.list();
  if(seq!==officeRequest||k!==key||!routeActive())return;
  offices=A.administrator()?rows:rows.filter(o=>o.id===A.profile.office_id);
  const select=$('abs-office');
  select.innerHTML='<option value="">Pilih office</option>'+offices.map(o=>`<option value="${e(o.id)}">${e(o.nama)}${o.aktif===false?' (nonaktif)':''}</option>`).join('');
  select.value=offices.some(o=>o.id===prior)?prior:offices.some(o=>o.id===A.profile.office_id)?A.profile.office_id:'';
  if(!select.value&&offices.length===1)select.value=offices[0].id;
  if(!select.value)resetCalendar('Pilih office untuk menampilkan hasil.');
  else {
   if(!writable())message('Office nonaktif. Kalender dan laporan tersedia untuk ditinjau.');
   await loadCalendar();
  }
 }catch(err){
  if(seq!==officeRequest||k!==key||!routeActive())return;
  message(err.message,'error');resetCalendar('Daftar office belum dapat dimuat.');
 }
}
function sync(){
 const k=identity(),changed=k!==key;
 if(changed){key=k;clearSensitive();}
 if(location.hash!=='#absensi')return;
 if(!allowed()){
  $('abs-workspace').hidden=true;
  accessMessage(A.preview?'Hubungkan database dan masuk untuk menggunakan pemeriksaan absensi.':'Menu Absensi tersedia untuk Administrator, Super Admin, dan Admin.');
  return;
 }
 if(changed||!offices.length||$('abs-workspace').hidden)startPage();
}
function handleRoute(){
 if(location.hash==='#absensi'){
  if(!offices.length||!allowed()||$('abs-workspace').hidden)sync();
  else loadCalendar();
  return;
 }
 clearTransient();
 for(const id of ['abs-toggle-stats','abs-toggle-upload'])toggle($(id),false);
}
function legacyDay(old,nik){
 const originalKind=D.kindOf(old.kode),kode=codeRows.get(rosterKey(nik,old.tgl))?.kode??old.kode;
 const kind=D.kindOf(kode),working=kind==='D'||kind==='N',sourceWorking=originalKind==='D'||originalKind==='N';
 const live_covered=working&&sourceWorking&&!!old.diperiksa;
 const finger_covered=kind==='D'&&originalKind==='D'&&!!old.diperiksa;
 const legacyRow={...old,kode,kode_roster:old.kode,live_covered,finger_covered,
  diperiksa:working?live_covered||finger_covered:old.diperiksa,
  masuk:live_covered?old.masuk:null,pulang:live_covered?old.pulang:null,finger:finger_covered?old.finger:null,
  batas_masuk:working?(kind===originalKind?old.batas_masuk:kind==='D'?D.cfg.day:D.cfg.night):null,
  batas_finger:working?D.fingerLimit(null,kind):null};
 return {...legacyRow,flags:D.flags(legacyRow)};
}
function combineRow(row,old){
 const kind=D.kindOf(row.kode),originalKind=D.kindOf(old?.kode);
 if(!old?.diperiksa||nikKey(row.kode_roster)!==nikKey(old.kode)||(kind!=='D'&&kind!=='N')||(originalKind!=='D'&&originalKind!=='N'))return row;
 const earliest=(a,b)=>a==null?b:b==null?a:Math.min(a,b);
 const latest=(a,b)=>a==null?b:b==null?a:Math.max(a,b);
 const legacyFinger=kind==='D'&&originalKind==='D';
 const combined={...row,diperiksa:true,live_covered:true,finger_covered:row.finger_covered||legacyFinger,
  masuk:earliest(row.masuk,old.masuk),pulang:latest(row.pulang,old.pulang),finger:legacyFinger?earliest(row.finger,old.finger):row.finger,
  batas_masuk:row.batas_masuk??old.batas_masuk};
 combined.flags=D.flags(combined);
 return combined;
}
function briefingFor(row){
 if(D.kindOf(row?.kode)!=='D')return null;
 return row.briefing||'unrecorded';
}
function markBriefing(row,dataset){
 if(D.kindOf(row.kode)!=='D')return row;
 const saved=dataset?.briefing?.[row.tgl],nik=nikKey(row.nik);
 return {
  ...row,
  briefing:saved?(saved.absent.includes(nik)?'absent':'present'):'unrecorded',
  briefingNote:saved?.notes?.[nik]||''
 };
}
function applyReview(row,nik){
 const versi_kode=codeRows.get(rosterKey(nik,row.tgl))?.versi;
 if(versi_kode)row={...row,versi_kode};
 const fingerprint=D.reviewFingerprint(row);
 return {...row,ditinjau:!!fingerprint&&reviews.get(reviewKey(nik,row.tgl))===fingerprint};
}
function buildPeople(){
 const oldPeople=legacy?.data||[];
 if(!period?.roster)return oldPeople.map(person=>{
  const hari=person.hari.map(row=>applyReview(legacyDay(row,person.nik),person.nik));
  return {...person,hari,temuan:hari.filter(day=>day.flags).length};
 });
 const previous=new Map(oldPeople.map(p=>[nikKey(p.nik),{...p,days:new Map(p.hari.map(row=>[row.tgl,row]))}]));
 const {rows}=D.evaluatePeriod(period,activeCodes()),byNik=new Map();
 for(const person of period.roster.people){
  const nik=nikKey(person.nik),old=previous.get(nik);
  byNik.set(nik,{...person,nama:person.nama||old?.nama||nik,hari:[],temuan:0});
 }
 for(const row of rows){
  const nik=nikKey(row.nik),person=byNik.get(nik);
  if(!person)continue;
  const day=applyReview(markBriefing(combineRow(row,previous.get(nik)?.days.get(row.tgl)),period),nik);
  person.hari.push(day);
  if(day.flags)person.temuan++;
 }
 return [...byNik.values()].sort((a,b)=>a.nama.localeCompare(b.nama,'id')||a.nik.localeCompare(b.nik,'id'));
}
function showCalendar(payload,keepScroll=false){
 period=payload.data;
 const today=payload.hari_ini||D.today();
 setMonthBounds(today,payload.bulan_awal,payload.bulan_akhir);
 dates(today);
 useLimits(period?.settings);
 people=buildPeople();
 loaded=true;
 renderCalendar(keepScroll);
 layoutControls();
}
async function loadCalendar(keepScroll=false){
 if(!routeActive())return;
 if(!busy)refreshMonthBounds();
 if(!office()||!month()){resetCalendar('Pilih office dan bulan untuk menampilkan hasil.');return;}
 const seq=++listRequest,k=key,selectedOffice=office(),selectedMonth=month();
 const active=()=>seq===listRequest&&k===key&&routeActive()&&office()===selectedOffice&&month()===selectedMonth;
 loaded=false;layoutControls();
 $('abs-calendar-content').setAttribute('aria-busy','true');
 try{
  const [opened,old,readReviews,readCodes]=await Promise.all([
   S.openPeriod(selectedOffice,selectedMonth),S.calendar(selectedOffice,selectedMonth),
   S.reviews(selectedOffice,selectedMonth).catch(optionalSchema),
   S.codes(selectedOffice,selectedMonth).catch(optionalSchema)
  ]);
  if(!active())return;
  legacy=old;
  reviews.clear();
  reviewReady=readReviews!==null;
  for(const receipt of readReviews||[])reviews.set(reviewKey(receipt.nik,receipt.tgl),receipt.sidik);
  setCodes(readCodes);
  showCalendar(opened,keepScroll);
  if(!codesReady)message('Jalankan SQL Absensi bagian 14 untuk mengubah kode roster.','warning');
  else if(!reviewReady)message('Jalankan SQL Absensi bagian 13 untuk menandai hasil yang sudah ditinjau.','warning');
 }catch(err){
  if(active())resetCalendar(missingMigration(err));
 }finally{
  if(active())$('abs-calendar-content').removeAttribute('aria-busy');
 }
}
function renderStats(){
 const rows=people.flatMap(person=>person.hari);
 const sum=mask=>rows.filter(row=>row.flags&mask).length;
 const items=[['Karyawan',people.length,''],['Terlambat masuk',sum(1),'late'],['LA kosong',sum(6),'missing'],['Terlambat istirahat',sum(8),'break'],['Pengecekan lainnya',sum(48),'review'],['Tidak ikut briefing',rows.filter(row=>row.briefing==='absent').length,'review']];
 $('abs-stats').innerHTML=items.map(([label,n,tone])=>`<div class="abs-stat ${tone?'abs-stat-'+tone:''}"><span>${label}</span><strong>${num(n)}</strong></div>`).join('');
}
function pendingSources(row){
 const kind=D.kindOf(row?.kode);
 const pending=[];
 if((kind==='D'||kind==='N')&&row.live_covered===false)pending.push('Live Attendance belum diperiksa.');
 if((kind==='D'||kind==='N')&&row.finger_covered===false)pending.push('Finger belum diperiksa.');
 return pending;
}
function flagEntries(flags){
 const items=[];
 if(flags&32)items.push('review');
 if(flags&1)items.push('late');
 if(flags&6)items.push((flags&6)===6?'missing':'one-missing');
 if(flags&8)items.push('break');
 if(flags&16)items.push('review');
 return items;
}
function briefingText(row){
 const state=briefingFor(row);
 if(state==='absent')return ['Tidak ikut briefing.'+(row.briefingNote?' '+row.briefingNote:'')];
 if(state==='present')return ['Ikut briefing.'];
 if(state==='unrecorded')return ['Briefing belum dicatat.'];
 return [];
}
function attendanceNotes(row){
 if(!row)return ['Belum diperiksa.'];
 const pending=pendingSources(row);
 if(pending.length&&(!row.diperiksa||!row.flags))return pending;
 return D.notes(row);
}
function dayLabel(date,row){
 return [D.dateText(date),row?.kode||'Kode roster kosong',...attendanceNotes(row),...briefingText(row),row?.ditinjau?'Sudah ditinjau':''].filter(Boolean).join(' · ');
}
function missingSource(row,source,briefing){
 const kind=D.kindOf(row?.kode);
 if(source==='live')return (kind==='D'||kind==='N')&&row.live_covered===false;
 if(source==='finger')return (kind==='D'||kind==='N')&&row.finger_covered===false;
 return briefing==='unrecorded';
}
function selectedFindings(row,choices){
 const flags=row?.diperiksa?row.flags||0:0,briefing=briefingFor(row);
 const matches=choices.filter(choice=>highlights[choice].matches(flags,briefing));
 const red=matches.some(choice=>choice!=='break'||(flags&16));
 return {flags,briefing,matches,red};
}
function dayPresentation(row,view='semua',choices=[]){
 const {flags,briefing,matches,red}=selectedFindings(row,choices);
 if(choices.length){
  const pending=choices.some(choice=>missingSource(row,highlights[choice].source,briefing));
  const tone=row?.ditinjau?'neutral':red?'highlight-alert':matches.length?'late':pending?'unexamined':'neutral';
  return {tone,markers:[],matches,briefing};
 }
 const hasFinding=!!flags||briefing==='absent';
 const ordinary=D.kindOf(row?.kode)==='off'?'off':!row?.diperiksa||pendingSources(row).length?'unexamined':'normal';
 if(view==='semua'){
  const markers=flagEntries(flags);
  if(row&&(!markers.length||ordinary==='unexamined'))markers.push(ordinary==='off'?'normal':ordinary);
  return {tone:row?.ditinjau?'neutral':hasFinding?'highlight-alert':ordinary,markers,matches,briefing};
 }
 const subset=flags&(filterFlags[view]||0);
 const alert=subset&(filterFlags.kosong|filterFlags.perlu),orange=subset&(1|8);
 const tone=row?.ditinjau?'neutral':alert?'highlight-alert':orange?'late':hasFinding&&ordinary!=='unexamined'?'neutral':ordinary;
 return {tone,markers:[],matches,briefing};
}
function dayContent(row,view,choices){
 const {tone:primary,markers:categoryDots,matches,briefing}=dayPresentation(row,view,choices);
 const markers=categoryDots.length?`<span class="abs-markers" aria-hidden="true">${categoryDots.map(tone=>`<span class="abs-marker abs-${tone}"></span>`).join('')}</span>`:'';
 const briefingMark=briefing==='absent'?'<span class="abs-briefing-mark" aria-hidden="true">B</span>':'';
 const matchAttr=matches.length?` data-abs-highlight="${matches.join(' ')}"`:'';
 return {primary,markers,briefingMark,matchAttr};
}
function renderCalendar(keepScroll=false){
 renderStats();
 const query=$('abs-search').value.trim().toLocaleLowerCase('id');
 visible=people.filter(person=>{
  const matches=person.nama.toLocaleLowerCase('id').includes(query)||person.nik.toLocaleLowerCase('id').includes(query);
  return matches&&(filter==='semua'||person.hari.some(row=>row.flags&filterFlags[filter]));
 });
 const examined=people.reduce((n,person)=>n+person.hari.filter(row=>row.diperiksa).length,0);
 $('abs-period').textContent=monthText(month())+(people.length?' · '+num(examined)+' hari karyawan diperiksa':'');
 const wrap=$('abs-calendar-content'),prior=keepScroll?wrap.querySelector('.abs-table-scroll'):null;
 const scrollTop=prior?.scrollTop??0,scrollLeft=prior?.scrollLeft??0;
 if(!visible.length){
  wrap.innerHTML=empty(people.length?'Tidak ada hasil pada filter ini.':'Unggah roster bulanan untuk mengisi kalender.');
  return;
 }
 const days=D.monthDays(month());
 const emptyTone=dayPresentation(null,filter,selectedHighlights).tone;
 const head=days.map(date=>`<th scope="col"${weekday(date)===0?' class="abs-weekend"':''}><strong>${Number(date.slice(8))}</strong><small>${weekdays[weekday(date)]}</small></th>`).join('');
 const body=visible.map((person,index)=>{
  const byDate=new Map(person.hari.map(row=>[row.tgl,row]));
  const cells=days.map(date=>{
   const row=byDate.get(date);
   if(!row)return `<td><span class="abs-day abs-${emptyTone}" title="Belum diperiksa">—</span></td>`;
   const {primary,markers,briefingMark,matchAttr}=dayContent(row,filter,selectedHighlights),label=e(dayLabel(date,row));
   return `<td><button type="button" class="abs-day abs-${primary}" data-abs-person-row="${index}" data-abs-day="${e(date)}"${matchAttr} aria-label="${label}" title="${label}"><span class="abs-day-code">${e(row.kode||'—')}${briefingMark}</span>${markers}</button></td>`;
  }).join('');
  return `<tr><th scope="row"><button type="button" class="abs-person" data-abs-person="${index}" aria-haspopup="dialog"><strong>${e(person.nama)}</strong><span>${e(person.nik)}${person.temuan?` <b class="abs-count">${num(person.temuan)}</b>`:''}</span></button></th>${cells}</tr>`;
 }).join('');
 wrap.innerHTML=`<div class="abs-table-scroll" tabindex="0" aria-label="Kalender hasil dapat digulir"><table class="abs-table"><thead><tr><th scope="col"><strong>Karyawan</strong><small>Nama · NIK</small></th>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
 if(prior){
  const scroll=wrap.querySelector('.abs-table-scroll');
  scroll.scrollTop=scrollTop;scroll.scrollLeft=scrollLeft;
 }
}
function uploadSettings(files){
 const limits=readLimits();
 if(limits.batasD===null||limits.batasN===null)throw new Error('Isi batas jam masuk shift D dan N.');
 if(!D.validFingerLimit(limits.batasFinger,'D'))throw new Error('Batas kembali istirahat Shift D harus antara 13:00:00 dan 17:00:00 WIT.');
 if(!D.validFingerLimit(limits.batasFingerN,'N'))throw new Error('Batas kembali istirahat Shift N harus antara 18:00:00 dan 21:00:00 WIT.');
 const coverage={};
 for(const source of sources){
  if(!files[source])continue;
  const from=$('abs-'+source+'-from').value,to=$('abs-'+source+'-to').value;
  if(from||to)coverage[source]={from,to};
 }
 return {month:month(),coverage,...changedLimits(limits)};
}
async function runUpload(){
 if(!routeActive()||$('abs-start').disabled)return;
 const seq=epoch,selectedOffice=office(),selectedMonth=month();
 const active=()=>current(seq)&&office()===selectedOffice&&month()===selectedMonth;
 const files=Object.fromEntries(fileKinds.map(([kind])=>[kind,$('abs-file-'+kind).files?.[0]]).filter(([,file])=>file));
 busy=true;layoutControls();
 try{
  const settings=uploadSettings(files);
  let stats={};
  const opened=await S.updatePeriod(selectedOffice,selectedMonth,active,async previous=>{
   message('Membaca file pemeriksaan…');
   reader=S.reader({action:'period',files,settings,previous},text=>{if(active())message(text);});
   const parsed=await reader.promise;
   stats=parsed.stats;
   reader=null;
   message('Memperbarui kalender…');
   return parsed.period;
  });
  if(!active())return;
  const readCodes=await S.codes(selectedOffice,selectedMonth).catch(err=>err.code==='PGRST202'?null:undefined);
  if(!active())return;
  if(readCodes!==undefined)setCodes(readCodes);
  showCalendar(opened,true);
  setFilesEmpty();
  const additions=sources.map(source=>stats?.[source]).filter(Boolean);
  const added=additions.reduce((sum,item)=>sum+item.added,0);
  const duplicates=additions.reduce((sum,item)=>sum+item.duplicates,0);
  const detail=additions.length?' '+num(added)+' scan baru'+(duplicates?', '+num(duplicates)+' scan sudah ada':'')+'.':'';
  const reloadHint=readCodes===undefined?' Muat ulang kalender untuk memeriksa perubahan kode terbaru.':'';
  message('Kalender diperbarui.'+detail+reloadHint,reloadHint?'warning':'success');
 }catch(err){
  if(active()&&!err.stale){
   if(err.code==='RPC_TIMEOUT')await loadCalendar();
   if(active())message(partialMessage(err),'error');
  }
 }finally{
  if(active()){reader=null;busy=false;layoutControls();}
 }
}
function download(bytes,filename){
 const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
 const url=URL.createObjectURL(blob),anchor=document.createElement('a');
 anchor.href=url;anchor.download=filename;anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
}
async function downloadTemplate(kind){
 if(!routeActive()||busy)return;
 const seq=epoch;
 busy=true;layoutControls();
 try{
  D.monthDays(month());
  reader=S.reader({action:'template',kind,month:month()});
  const bytes=await reader.promise;
  if(current(seq))download(bytes,'Template_'+kind+'_'+month()+'.xlsx');
 }catch(err){
  if(current(seq)&&!err.stale)message(err.message,'error');
 }finally{
  if(current(seq)){reader=null;busy=false;layoutControls();}
 }
}
async function downloadPeriod(){
 if(!routeActive()||$('abs-export').disabled)return;
 const seq=epoch;
 busy=true;layoutControls();
 try{
  const workbook=await g.AbsensiExcel.build({
   month:month(),officeName:officeRow()?.nama,days:D.monthDays(month()),people,
   describeDay:row=>{
    const {tone,markers,briefing}=dayPresentation(row?{...row,ditinjau:false}:row);
    return {tone,markers,briefing,notes:[...attendanceNotes(row),...(row?.briefingNote?[row.briefingNote]:[])]};
   }
  });
  if(current(seq))download(workbook.bytes,workbook.filename);
 }catch(err){
  if(current(seq))message(err.message,'error');
 }finally{
  if(current(seq)){busy=false;layoutControls();}
 }
}
function describeReportDay(row,choices){
 const {flags,briefing,matches}=selectedFindings(row,choices);
 const lateEntries=[];
 if(matches.includes('late')&&row.masuk!=null)lateEntries.push({type:'Terlambat masuk',time:D.timeText(row.masuk,true)});
 if(matches.includes('break')&&(flags&8)&&row.finger!=null)lateEntries.push({type:'Terlambat kembali istirahat',time:D.timeText(row.finger,true)});
 const red=matches.some(choice=>choice!=='late'&&(choice!=='break'||(flags&16)));
 return {tone:red?'red':lateEntries.length?'yellow':'neutral',matches:!!matches.length,briefing:briefing==='absent'&&matches.includes('briefing'),lateEntries};
}
async function downloadReport(){
 if(!routeActive()||$('abs-pdf').disabled)return;
 const seq=epoch,selectedOffice=office(),selectedMonth=month(),choices=[...selectedHighlights];
 const active=()=>current(seq)&&office()===selectedOffice&&month()===selectedMonth;
 busy=true;layoutControls();
 try{
  const {doc,filename}=await g.AbsensiPDF.build({
   month:selectedMonth,officeName:officeRow()?.nama,days:D.monthDays(selectedMonth),people,choices,
   describeDay:row=>describeReportDay(row,choices)
  });
  if(active())await doc.save(filename,{returnPromise:true});
 }catch(err){
  if(active())U.showToast(err.message||'PDF absensi belum dapat diunduh.');
 }finally{
  if(active()){busy=false;layoutControls();}
 }
}
function briefingInput(){
 const date=$('abs-briefing-date').value;
 const eligible=date<=D.today()&&date.startsWith(month()+'-')?D.briefingEligible(period,date,activeCodes()):[];
 const record=period?.briefing?.[date]||null;
 const selected=new Map(eligible.filter(row=>record?.absent.includes(row.nik)).map(row=>[row.nik,record?.notes?.[row.nik]||'']));
 briefing={date,eligible,selected,record};
 $('abs-briefing-query').value='';
 showNotice($('abs-briefing-error'),'','error');
 renderBriefing();
}
function openBriefing(){
 const days=D.monthDays(month()),today=D.today(),last=days.at(-1)<today?days.at(-1):today;
 const date=$('abs-briefing-date');
 date.min=days[0];date.max=last;date.value=last;
 $('abs-briefing-office').textContent=officeRow()?.nama||'';
 briefingInput();
 U.openDialog(briefingDialog.id);
 $('abs-briefing-query').focus();
}
function renderBriefing(){
 if(!briefing)return;
 const {eligible,selected,record}=briefing;
 const query=$('abs-briefing-query'),search=query.value.trim().toLocaleLowerCase('id');
 const matches=search?eligible.filter(row=>!selected.has(row.nik)&&(row.nama.toLocaleLowerCase('id').includes(search)||row.nik.toLocaleLowerCase('id').includes(search))).slice(0,8):[];
 const status=$('abs-briefing-status');
 status.textContent=eligible.length
  ?num(eligible.length)+' karyawan masuk pagi · '+(record?(record.absent.length?num(record.absent.length)+' tercatat tidak ikut':'Semua tercatat ikut'):'Briefing belum dicatat')
  :'Tidak ada karyawan shift pagi pada tanggal ini.';
 query.disabled=busy||!eligible.length;
 $('abs-briefing-date').disabled=busy;
 $('abs-briefing-matches').innerHTML=matches.map(row=>`<button type="button" data-abs-briefing-pick="${e(row.nik)}"><strong>${e(row.nama)}</strong><span>${e(row.nik)} · ${e(row.kode)}</span></button>`).join('');
 const none=search&&!matches.length&&eligible.length;
 if(none)$('abs-briefing-matches').innerHTML='<p class="abs-meta">Nama atau NIK belum ditemukan di shift pagi.</p>';
 $('abs-briefing-selected').innerHTML=eligible.filter(row=>selected.has(row.nik)).map(row=>`<div class="abs-briefing-person"><div><strong>${e(row.nama)}</strong><button type="button" class="abs-link" data-abs-briefing-remove="${e(row.nik)}" aria-label="Keluarkan ${e(row.nama)}">${icon('close')}</button></div><input type="text" maxlength="200" data-abs-briefing-note="${e(row.nik)}" value="${e(selected.get(row.nik))}" placeholder="Catatan (opsional)" aria-label="Catatan untuk ${e(row.nama)}"></div>`).join('');
 briefingDialog.querySelectorAll('[data-abs-briefing-close],[data-abs-briefing-pick],[data-abs-briefing-remove],[data-abs-briefing-note]').forEach(control=>control.disabled=busy);
 $('abs-briefing-all').disabled=busy||!eligible.length;
 $('abs-briefing-absent').disabled=busy||!selected.size;
}
function selectBriefing(nik){
 briefing.selected.set(nik,'');
 $('abs-briefing-query').value='';
 renderBriefing();
 $('abs-briefing-query').focus();
}
async function submitBriefing(all){
 if(!briefing||busy||!routeActive()||!writable()||!briefing.eligible.length||(!all&&!briefing.selected.size))return;
 const seq=epoch,edit=briefing,selectedOffice=office(),selectedMonth=month();
 const active=()=>current(seq)&&briefingDialog.open&&briefing===edit;
 const absent=all?[]:[...edit.selected.keys()];
 const notes=Object.fromEntries(absent.map(nik=>[nik,edit.selected.get(nik).trim()]).filter(([,note])=>note));
 busy=true;layoutControls();renderBriefing();
 showNotice($('abs-briefing-error'),'','error');
 try{
  const opened=await S.updatePeriod(selectedOffice,selectedMonth,active,async previous=>{
   const freshCodes=await S.codes(selectedOffice,selectedMonth).catch(optionalSchema);
   const eligible=new Set(D.briefingEligible(previous,edit.date,activeCodes(freshCodes||[])).map(row=>row.nik));
   if(!eligible.size||absent.some(nik=>!eligible.has(nik)))throw Object.assign(new Error('Roster berubah. Pilih kembali karyawan shift pagi.'),{code:'BRIEFING_CHANGED'});
   if(JSON.stringify(previous?.briefing?.[edit.date]||null)!==JSON.stringify(edit.record))throw Object.assign(new Error('Briefing tanggal ini sudah diperbarui. Periksa catatan terbaru.'),{code:'BRIEFING_CHANGED'});
   return {...previous,briefing:{...previous.briefing,[edit.date]:{absent,notes}}};
  });
  if(!active())return;
  showCalendar(opened,true);
  briefingDialog.close();
  U.showToast('Briefing '+D.dateText(edit.date)+' dicatat.');
 }catch(err){
  if(active()&&!err.stale){
   if(err.code==='BRIEFING_CHANGED'||err.code==='RPC_TIMEOUT'){
    await loadCalendar();
    if(active())briefingInput();
   }
   if(current(seq)&&briefingDialog.open)showNotice($('abs-briefing-error'),partialMessage(err),'error');
  }
 }finally{
  if(current(seq)){busy=false;layoutControls();renderBriefing();}
 }
}
function detailValid(){
 return !!detail&&detail.key===identity()&&routeActive()&&detail.office===office()&&detail.month===month();
}
function openPerson(person){
 detail={key,office:office(),month:month(),person,view:filter,choices:selectedHighlights};
 renderPerson();
 U.openDialog(dialog.id);
}
function renderPerson(focusDate){
 if(!detailValid())return;
 const {person,month:shownMonth,view,choices}=detail,days=D.monthDays(shownMonth),byDate=new Map(person.hari.map(row=>[row.tgl,row]));
 const headings=weekdays.slice(1).concat(weekdays[0]).map(name=>`<span class="abs-weekday">${name}</span>`).join('');
 const spacers='<span class="abs-month-spacer" aria-hidden="true"></span>'.repeat((weekday(days[0])+6)%7);
 const cells=days.map(date=>{
  const row=byDate.get(date),{primary,markers,briefingMark,matchAttr}=dayContent(row,view,choices),label=e(dayLabel(date,row));
  const style=`class="abs-month-day abs-${primary}"${matchAttr} aria-label="${label}" title="${label}"`;
  const content=`<span class="abs-month-date">${Number(date.slice(8))}</span><strong class="abs-month-code abs-day-code">${e(row?.kode||'—')}${briefingMark}</strong>${markers}`;
  return row?`<button type="button" ${style} data-abs-month-day="${e(date)}">${content}</button>`:`<div role="img" ${style}>${content}</div>`;
 }).join('');
 $('abs-detail-title').textContent=person.nama;
 $('abs-detail-subtitle').textContent=person.nik+' · '+monthText(shownMonth);
 $('abs-detail-back').hidden=true;
 $('abs-detail-review').hidden=true;
 $('abs-detail-body').innerHTML=`<div class="abs-month-calendar"><div class="abs-month-grid">${headings}${spacers}${cells}</div><div class="abs-legend abs-month-legend" role="group" aria-label="Legenda kalender">${legend(view,choices)}</div></div>`;
 if(focusDate)[...dialog.querySelectorAll('[data-abs-month-day]')].find(b=>b.dataset.absMonthDay===focusDate)?.focus();
}
function openDay(person,row,options={}){
 detail={key:identity(),office:office(),month:row.tgl.slice(0,7),person,row,back:!!options.back,view:options.view,choices:options.choices,
  editing:false,historyOpen:false,historyLoading:false,historyEntries:null,historyError:''};
 renderDay();
 if(!dialog.open)U.openDialog(dialog.id);
 else if(options.back)$('abs-detail-back').focus();
}
function codeControls(){
 if(!codesReady)return '';
 const {person,row,editing,historyOpen}=detail;
 const overridden=codeRows.get(rosterKey(person.nik,row.tgl))?.kode!=null;
 return `<div class="abs-code-tools">
  ${writable()?`<button type="button" id="abs-code-edit" class="button button-secondary" aria-expanded="${editing}" aria-controls="abs-code-form"${busy?' disabled':''}>Ubah kode roster</button>`:''}
  <button type="button" id="abs-code-history-toggle" class="button button-secondary" aria-expanded="${historyOpen}" aria-controls="abs-code-history">Riwayat perubahan kode</button>
 </div>
 ${overridden?`<p class="abs-meta abs-code-original">Kode dari roster: ${e(row.kode_roster||'—')}</p>`:''}
 ${writable()?`<form id="abs-code-form" class="abs-code-form"${editing?'':' hidden'}>
  <div class="field"><label for="abs-code-value">Kode pengganti</label><input id="abs-code-value" list="abs-code-options" maxlength="24" autocomplete="off" spellcheck="false" required value="${e(row.kode)}"${busy?' disabled':''}>
   <datalist id="abs-code-options">${[...new Set([row.kode,...manualCodeChoices])].filter(code=>code&&D.kindOf(code)!=='unknown').map(code=>`<option value="${e(code)}"></option>`).join('')}</datalist>
  </div>
  <button type="submit" id="abs-code-save" class="button button-primary"${busy?' disabled':''}>Simpan kode</button>
  ${overridden?`<button type="button" id="abs-code-restore" class="button button-secondary"${busy?' disabled':''}>Gunakan kode roster</button>`:''}
 </form>`:''}
 <p id="abs-code-feedback" class="abs-notice" role="status" hidden></p>
 <section id="abs-code-history" class="abs-code-history" aria-labelledby="abs-code-history-toggle"${historyOpen?'':' hidden'}></section>`;
}
const historyTime=new Intl.DateTimeFormat('en-GB',{
 timeZone:'Asia/Jayapura',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'
});
function historyTimeText(value){
 const time=new Date(value);
 if(!value||!Number.isFinite(time.valueOf()))return '—';
 const parts=Object.fromEntries(historyTime.formatToParts(time).map(part=>[part.type,part.value]));
 return parts.day+'/'+parts.month+'/'+parts.year+' · '+parts.hour+':'+parts.minute+':'+parts.second+' WIT';
}
function renderCodeHistory(){
 const list=$('abs-code-history');
 if(!list||!detail?.historyOpen)return;
 const {historyLoading,historyError,historyEntries}=detail;
 list.setAttribute('aria-busy',String(historyLoading));
 if(historyLoading)list.innerHTML='<p class="abs-meta" role="status">Memuat riwayat…</p>';
 else if(historyError)list.innerHTML=`<p class="abs-meta" role="status">${e(historyError)}</p><button id="abs-code-history-retry" type="button" class="abs-link">Coba lagi</button>`;
 else if(!historyEntries?.length)list.innerHTML='<p class="abs-meta">Belum ada perubahan kode untuk tanggal ini.</p>';
 else list.innerHTML=`<ol>${historyEntries.map(item=>`<li><strong>${e(item.kode_lama||'—')} → ${e(item.kode_baru||'—')}</strong><span>${e(item.akun||'Akun Portal')} · ${e(historyTimeText(item.waktu))}</span>${item.aksi==='pulihkan'?'<small>Menggunakan kode roster</small>':''}</li>`).join('')}</ol>`;
}
async function loadCodeHistory(opened){
 if(opened.historyLoading||!detailValid()||detail!==opened)return;
 opened.historyLoading=true;opened.historyError='';
 renderCodeHistory();
 try{
  opened.historyEntries=await S.codeHistory(opened.office,opened.row.tgl,nikKey(opened.person.nik));
 }catch(err){
  opened.historyError=err.message||'Riwayat perubahan kode belum dapat dimuat.';
 }finally{
  opened.historyLoading=false;
  if(detail===opened&&dialog.open&&detailValid())renderCodeHistory();
 }
}
function toggleCodeHistory(){
 detail.historyOpen=!detail.historyOpen;
 $('abs-code-history-toggle').setAttribute('aria-expanded',String(detail.historyOpen));
 $('abs-code-history').hidden=!detail.historyOpen;
 if(!detail.historyOpen)return;
 if(detail.historyEntries===null)loadCodeHistory(detail);
 else renderCodeHistory();
}
function toggleCodeEditor(){
 if(busy||!writable())return;
 detail.editing=!detail.editing;
 $('abs-code-form').hidden=!detail.editing;
 $('abs-code-edit').setAttribute('aria-expanded',String(detail.editing));
 showNotice($('abs-code-feedback'));
 if(detail.editing){$('abs-code-value').focus();$('abs-code-value').select();}
}
function renderDay(){
 if(!detailValid()||!detail.row)return;
 const {row,person,back}=detail,kind=D.kindOf(row.kode);
 const working=kind==='D'||kind==='N';
 const pending=pendingSources(row);
 const status=kind==='off'?'Sesuai roster':!row.diperiksa||pending.length?'Belum lengkap':'Diperiksa';
 const notes=attendanceNotes(row),tones=flagEntries(row.flags||0);
 const briefingNotes=briefingText(row);
 $('abs-detail-title').textContent=person.nama;
 $('abs-detail-subtitle').textContent=person.nik+' · '+D.dateText(row.tgl);
 $('abs-detail-back').hidden=!back;
 $('abs-detail-review').hidden=!!row.ditinjau||!reviewReady||!writable()||!D.reviewFingerprint(row);
 $('abs-detail-review').disabled=busy;
 $('abs-detail-body').innerHTML=`
  <div class="abs-detail-head"><div><span class="abs-meta">Kode roster</span><strong class="abs-code">${e(row.kode||'—')}</strong></div><div class="abs-detail-state"><span class="abs-pill">${status}</span><span id="abs-detail-reviewed" class="abs-pill abs-pill-saved"${row.ditinjau?'':' hidden'}>Sudah ditinjau</span></div></div>
  ${codeControls()}
  ${working?`<dl class="abs-detail-times"><div><dt>Live masuk</dt><dd>${D.timeText(row.masuk,true)}</dd><small>${row.live_covered===false?'Belum diperiksa':'Batas '+D.timeText(row.batas_masuk,true)}</small></div><div><dt>Live pulang</dt><dd>${D.timeText(row.pulang,true)}</dd><small>${row.live_covered===false?'Belum diperiksa':'Scan terakhir'}</small></div><div><dt>Finger istirahat</dt><dd>${D.timeText(row.finger,true)}</dd><small>${row.finger_covered===false?'Belum diperiksa':'Batas '+D.timeText(D.fingerLimit(row.batas_finger,kind),true)}</small></div></dl>`:''}
  <div class="abs-detail-notes"><h3>Hasil pemeriksaan</h3><ul>${notes.map((note,index)=>`<li class="abs-note-${tones[index]||'default'}">${e(note)}</li>`).join('')}</ul></div>
  ${briefingNotes.length?`<div class="abs-detail-notes"><h3>Briefing</h3><ul><li class="${row.briefing==='absent'?'abs-note-review':''}">${e(briefingNotes[0])}</li></ul></div>`:''}
  <p id="abs-detail-review-error" class="abs-notice" role="status" hidden></p>`;
 renderCodeHistory();
}
function refreshDay(opened,nik,date){
 if(!dialog.open||detail!==opened||!detailValid())return;
 const person=people.find(item=>nikKey(item.nik)===nik),row=person?.hari.find(day=>day.tgl===date);
 if(!row){dialog.close();return;}
 const refreshed={...opened,person,row,editing:false,historyLoading:false,historyEntries:null,historyError:''};
 detail=refreshed;renderDay();
 if(refreshed.historyOpen)loadCodeHistory(refreshed);
 $('abs-code-edit')?.focus();
}
async function saveCode(restore=false){
 if(busy||!codesReady||!writable()||!detailValid()||!detail.row||!detail.editing)return;
 const opened=detail,{row,person}=opened,nik=nikKey(person.nik),date=row.tgl;
 const keyCode=rosterKey(nik,date),version=codeRows.get(keyCode)?.versi||0;
 const rosterCode=row.kode_roster??row.kode;
 const code=restore?null:$('abs-code-value').value.trim().toUpperCase();
 if(!restore&&(!code||D.kindOf(code)==='unknown')){
  showNotice($('abs-code-feedback'),'Pilih atau isi kode roster yang dikenal.','error');
  $('abs-code-value').focus();return;
 }
 const seq=epoch,active=()=>current(seq)&&office()===opened.office&&month()===opened.month;
 busy=true;layoutControls();
 showNotice($('abs-code-feedback'));
 try{
  const saved=await S.changeCode(opened.office,date,nik,code,version,rosterCode);
  if(!active())return;
  if(nikKey(saved?.nik)!==nik||saved.tgl!==date||!Number.isInteger(saved.versi)||saved.versi<version)throw new Error('Perubahan kode belum terkonfirmasi.');
  if(saved.versi>version){
   codeRows.set(keyCode,saved);
   reviews.delete(reviewKey(nik,date));
  }
  people=buildPeople();renderCalendar(true);
  busy=false;refreshDay(opened,nik,date);
  U.showToast(saved.versi===version?'Kode tanggal ini sudah sesuai.':restore?'Kode tanggal ini kembali mengikuti roster.':'Kode roster diperbarui.');
 }catch(err){
  if(!active())return;
  busy=false;
  if(err.code==='PT409'||err.code==='RPC_TIMEOUT'){
   await loadCalendar(true);
   if(active())refreshDay(opened,nik,date);
  }
  if(active()&&dialog.open&&detailValid()&&$('abs-code-feedback'))showNotice($('abs-code-feedback'),partialMessage(err),'error');
 }finally{
  if(active()){busy=false;layoutControls();}
 }
}
async function reviewDay(){
 if(busy||!reviewReady||!writable()||!detailValid()||!detail.row||detail.row.ditinjau)return;
 const opened=detail,{row,person}=opened,nik=nikKey(person.nik),sidik=D.reviewFingerprint(row);
 if(!sidik)return;
 const seq=epoch,active=()=>current(seq)&&office()===opened.office&&month()===opened.month;
 busy=true;layoutControls();renderDay();
 try{
  const saved=await S.markReview(opened.office,row.tgl,nik,sidik);
  if(!active())return;
  if(nikKey(saved?.nik)!==nik||saved.tgl!==row.tgl||saved.sidik!==sidik)throw new Error('Tinjauan belum terkonfirmasi. Muat ulang kalender dan coba lagi.');
  reviews.set(reviewKey(nik,row.tgl),sidik);
  row.ditinjau=true;
  renderCalendar(true);
  if(dialog.open&&detail===opened&&detail.row===row){
   renderDay();
   dialog.querySelector('.dialog-actions [data-abs-close]').focus();
  }else if(dialog.open&&detailValid()&&detail.person===person&&!detail.row)renderPerson();
  U.showToast('Hasil absensi sudah ditinjau.');
 }catch(err){
  if(active()&&dialog.open&&detail===opened&&detail.row===row)showNotice($('abs-detail-review-error'),partialMessage(err),'error');
 }finally{
  if(active()){
   busy=false;layoutControls();
  }
 }
}
root.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button||button.disabled||!routeActive())return;
 if(button.hasAttribute('data-abs-template'))downloadTemplate(button.dataset.absTemplate);
 else if(button.hasAttribute('data-abs-filter')){
  $('abs-highlight').open=false;
  setFilter(button.dataset.absFilter);
  if(loaded)renderCalendar(true);
 }else if(button.id==='abs-highlight-clear'){
  chooseHighlights([]);
  $('abs-highlight').open=false;
  $('abs-highlight-toggle').focus();
 }
 else if(button.hasAttribute('data-abs-person')){
  const person=visible[Number(button.dataset.absPerson)];
  if(person)openPerson(person);
 }else if(button.hasAttribute('data-abs-day')){
  const person=visible[Number(button.dataset.absPersonRow)],row=person?.hari.find(day=>day.tgl===button.dataset.absDay);
  if(row)openDay(person,row,{view:filter,choices:selectedHighlights});
 }else if(button.classList.contains('abs-toggle'))toggle(button,button.getAttribute('aria-expanded')==='false');
 else if(button.id==='abs-start')runUpload();
 else if(button.id==='abs-briefing')openBriefing();
 else if(button.id==='abs-export')downloadPeriod();
 else if(button.id==='abs-pdf')downloadReport();
});
for(const [kind] of fileKinds)$('abs-file-'+kind).addEventListener('change',event=>{
 const name=event.target.files?.[0]?.name;
 $('abs-filename-'+kind).textContent=name||'Pilih file .xlsx / .csv';
 if(kind!=='roster')$('abs-'+kind+'-range').hidden=!name;
 layoutControls();
});
for(const [,id] of timeLimits)$(id).addEventListener('input',layoutControls);
function changeScope(){
 if(busy||!routeActive())return;
 refreshMonthBounds(false);
 listRequest++;
 setFilesEmpty();message();resetCalendar();
 if(!month()||!$('abs-month').checkValidity()){
  resetCalendar('Pilih bulan berjalan atau dua bulan sebelumnya.');
  return;
 }
 dates();loadCalendar();
}
$('abs-office').addEventListener('change',changeScope);
$('abs-month').addEventListener('change',changeScope);
$('abs-search').addEventListener('input',()=>{if(loaded)renderCalendar(true);});
function applyHighlightChoices(){
 const choices=[...$('abs-highlight-options').querySelectorAll('[data-abs-highlight-choice]:checked')].map(input=>input.dataset.absHighlightChoice);
 chooseHighlights(choices);
}
$('abs-highlight-options').addEventListener('mousedown',event=>{
 if(event.target.closest('[data-abs-highlight-row]')&&!event.target.matches('input'))event.preventDefault();
});
$('abs-highlight-options').addEventListener('click',event=>{
 const row=event.target.closest('[data-abs-highlight-row]');
 const choice=row?.querySelector('[data-abs-highlight-choice]');
 if(!choice||choice===event.target||choice.disabled||!routeActive())return;
 choice.checked=!choice.checked;
 applyHighlightChoices();
});
$('abs-highlight').addEventListener('change',event=>{
 if(!routeActive()||!event.target.matches('[data-abs-highlight-choice]'))return;
 applyHighlightChoices();
});
$('abs-highlight').addEventListener('keydown',event=>{
 if(event.key!=='Escape'||!$('abs-highlight').open)return;
 event.preventDefault();event.stopPropagation();
 $('abs-highlight').open=false;
 $('abs-highlight-toggle').focus();
});
$('abs-highlight').addEventListener('focusout',event=>{
 if(event.relatedTarget&&!event.currentTarget.contains(event.relatedTarget))event.currentTarget.open=false;
});
document.addEventListener('click',event=>{
 const control=$('abs-highlight');
 if(control.open&&!control.contains(event.target))control.open=false;
});
dialog.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button||button.disabled)return;
 if(button.hasAttribute('data-abs-close'))dialog.close();
 else if(detailValid()){
  if(button.id==='abs-detail-back'){
   const date=detail.row?.tgl;
   delete detail.row;renderPerson(date);
  }else if(button.id==='abs-detail-review')reviewDay();
  else if(button.id==='abs-code-edit')toggleCodeEditor();
  else if(button.id==='abs-code-history-toggle')toggleCodeHistory();
  else if(button.id==='abs-code-history-retry')loadCodeHistory(detail);
  else if(button.id==='abs-code-restore')saveCode(true);
  else if(button.hasAttribute('data-abs-month-day')){
   const row=detail.person.hari.find(day=>day.tgl===button.dataset.absMonthDay);
   if(row)openDay(detail.person,row,{back:true,view:detail.view,choices:detail.choices});
  }
 }
});
dialog.addEventListener('submit',event=>{
 if(event.target.id!=='abs-code-form')return;
 event.preventDefault();saveCode();
});
dialog.addEventListener('close',()=>{detail=null;});
$('abs-briefing-date').addEventListener('change',briefingInput);
$('abs-briefing-query').addEventListener('input',renderBriefing);
$('abs-briefing-query').addEventListener('keydown',event=>{
 const match=$('abs-briefing-matches').querySelectorAll('button');
 if(event.key==='Enter'&&match.length===1){event.preventDefault();selectBriefing(match[0].dataset.absBriefingPick);}
});
briefingDialog.addEventListener('input',event=>{
 const nik=event.target.dataset.absBriefingNote;
 if(nik&&briefing?.selected.has(nik))briefing.selected.set(nik,event.target.value);
});
briefingDialog.addEventListener('click',event=>{
 const button=event.target.closest('button');
 if(!button||button.disabled||busy||!briefing)return;
 if(button.hasAttribute('data-abs-briefing-close'))briefingDialog.close();
 else if(button.hasAttribute('data-abs-briefing-pick'))selectBriefing(button.dataset.absBriefingPick);
 else if(button.hasAttribute('data-abs-briefing-remove')){
  briefing.selected.delete(button.dataset.absBriefingRemove);renderBriefing();$('abs-briefing-query').focus();
 }else if(button.id==='abs-briefing-all')submitBriefing(true);
 else if(button.id==='abs-briefing-absent')submitBriefing(false);
});
briefingDialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
briefingDialog.addEventListener('close',()=>{briefing=null;});
document.addEventListener('akses:berubah',sync);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden||!routeActive()||busy)return;
 if(refreshMonthBounds()){
  message();resetCalendar();loadCalendar();
 }else if(month())dates();
});
g.addEventListener('hashchange',handleRoute);
A.ready.then(sync).catch(()=>{});
})(window);
