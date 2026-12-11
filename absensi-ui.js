(function(g){
'use strict';
const A=g.Akses,D=g.AbsensiDomain,S=g.AbsensiStore,U=g.PortalUI,P=g.Paginasi,e=U.escape,$=id=>document.getElementById(id);
const root=$('absensi-page');
if(!root)return;
const icon=n=>n==='upload'||n==='chevron-down'?`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${n==='upload'?'M12 16V3M7 8l5-5 5 5M4 16v5h16v-5':'m6 9 6 6 6-6'}"/></svg>`:U.icon(n);
const fileKinds=[['roster','Roster','NIK, nama, kode roster, ID mesin (opsional)'],['live','Live Attendance','Employee No., Date, Time, In/Out'],['finger','Finger selesai istirahat','Employee No., Date, Time']];
const weekdayNames=['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const weekday=date=>new Date(date+'T00:00:00Z').getUTCDay();
const legendItems=[
 ['late','Terlambat masuk'],['one-missing','Satu catatan LA kosong'],['missing','IN dan OUT kosong'],['break','Terlambat kembali istirahat'],
 ['review','Perlu dicek'],['normal','Sesuai roster'],['unexamined','Belum diperiksa'],['saved','Tersimpan']
];
const filterFlags={perlu:48,terlambat:1,kosong:6,istirahat:24};
const filterLegend={perlu:['review'],terlambat:['late'],kosong:['one-missing','missing'],istirahat:['break','review'],tersimpan:['saved']};
function legend(view){
 const visible=filterLegend[view];
 return legendItems.filter(([tone])=>!visible||visible.includes(tone)||tone==='unexamined').map(([tone,label])=>{
  const name=view==='istirahat'&&tone==='review'?'Finger istirahat kosong':label;
  return `<span><i class="abs-dot abs-${tone}" aria-hidden="true"></i>${name}</span>`;
 }).join('');
}
root.innerHTML=`
 <div class="page-heading abs-heading"><div><p class="page-kicker">KEHADIRAN KARYAWAN</p><h1>Absensi</h1><p class="page-description">Periksa roster, Live Attendance, dan waktu kembali istirahat.</p></div><div class="abs-timezone">${icon('clock')} Waktu Indonesia Timur (WIT)</div></div>
 <p class="abs-notice" id="abs-access" hidden role="status"></p>
 <div id="abs-workspace" hidden>
 <section class="abs-panel abs-import" aria-labelledby="abs-import-title">
  <div class="abs-panel-head"><div><h2 id="abs-import-title">Pemeriksaan absensi</h2><p>Pilih periode dan tiga file untuk memeriksa kehadiran.</p></div><button type="button" class="abs-link" id="abs-toggle-upload" aria-expanded="true" aria-controls="abs-import-body">Ringkas ${icon('chevron-down')}</button></div>
  <div id="abs-import-body">
   <div class="abs-settings">
    <div class="field abs-office-field"><label for="abs-office">Office</label><select id="abs-office"><option value="">Pilih office</option></select></div>
    <div class="field"><label for="abs-month">Bulan roster</label><input type="month" id="abs-month" required min="1900-01" max="2100-12"></div>
    <div class="field"><label for="abs-from">Periksa dari</label><input type="date" id="abs-from" required></div>
    <div class="field"><label for="abs-to">Sampai</label><input type="date" id="abs-to" required></div>
   </div>
   <div class="abs-rules"><div class="abs-rule-title"><strong>Batas jam masuk</strong><small>Lewat dari jam ini = terlambat</small></div><label><span>Shift D</span><input id="abs-time-d" type="time" required value="07:01"></label><label><span>Shift N</span><input id="abs-time-n" type="time" required value="13:00"></label><div class="abs-rule-break"><strong>Finger istirahat · Shift D</strong><span>13.00–13.30 tepat waktu · scan di luar 13.00–17.00 diabaikan</span></div></div>
   <div class="abs-files">${fileKinds.map(([key,title,desc],i)=>`<article class="abs-file"><div class="abs-file-head"><span class="abs-step">${i+1}</span><div><h3>${title}</h3><p>${desc}</p></div><button type="button" class="abs-link abs-template" data-abs-template="${key}" title="Unduh template ${title}" aria-label="Unduh template ${title}">${icon('download')}<span>Template</span></button></div><label class="abs-file-pick" for="abs-file-${key}"><span data-icon="upload">${icon('upload')}</span><span id="abs-filename-${key}">Pilih file .xlsx / .csv</span><input type="file" id="abs-file-${key}" accept=".xlsx,.csv" aria-label="Pilih file ${title}"></label></article>`).join('')}</div>
   <div class="abs-import-actions"><div><p>File dibaca di perangkat Anda. Hasil sementara berlaku 7 hari.</p><small>Format .xlsx / .csv, maksimal 40 MB setiap file.</small></div><button type="button" id="abs-start" class="button button-primary">${icon('search')} Periksa absensi</button><button type="button" id="abs-confirm" class="button button-primary" hidden>Catat hasil sementara</button><button type="button" id="abs-resume" class="button button-primary" hidden>Periksa penyimpanan</button><button type="button" id="abs-cancel" class="button button-secondary" hidden>Batalkan kiriman</button></div>
   <p id="abs-progress" class="abs-notice" role="status" aria-live="polite" hidden></p>
  </div>
 </section>
 <section class="abs-panel abs-calendar" aria-labelledby="abs-calendar-title">
  <div class="abs-panel-head abs-calendar-head"><div><h2 id="abs-calendar-title">Kalender hasil</h2><p id="abs-period">Pilih periode pemeriksaan</p></div><div id="abs-updated" class="abs-meta"></div></div>
  <div class="abs-stats" id="abs-stats"></div>
  <div class="abs-toolbar"><div class="abs-filters" role="group" aria-label="Filter hasil"><button type="button" data-abs-filter="semua" aria-pressed="true">Semua</button><button type="button" data-abs-filter="perlu" aria-pressed="false">Perlu dicek</button><button type="button" data-abs-filter="terlambat" aria-pressed="false">Terlambat</button><button type="button" data-abs-filter="kosong" aria-pressed="false">LA kosong</button><button type="button" data-abs-filter="istirahat" aria-pressed="false">Finger</button><button type="button" data-abs-filter="tersimpan" aria-pressed="false">Tersimpan</button></div><label class="abs-search">${icon('search')}<input type="search" id="abs-search" maxlength="150" placeholder="Cari nama atau NIK" aria-label="Cari nama atau NIK"></label></div>
  <div id="abs-calendar-legend" class="abs-legend" role="group" aria-label="Legenda kalender">${legend('semua')}<span class="abs-legend-help">Titik menandai temuan tambahan.</span></div>
  <div id="abs-calendar-content" aria-live="polite"><div class="abs-empty">Belum ada hasil pemeriksaan.</div></div>
 </section>
 </div>`;
const dialog=document.createElement('dialog');dialog.id='abs-detail-dialog';dialog.className='form-dialog abs-detail-dialog';dialog.setAttribute('aria-labelledby','abs-detail-title');
dialog.innerHTML=`<div class="dialog-heading"><div><p class="dialog-kicker">ABSENSI</p><h2 id="abs-detail-title">Detail absensi</h2><p id="abs-detail-subtitle" class="abs-meta"></p></div><button type="button" class="icon-button" data-abs-close aria-label="Tutup detail absensi">${icon('close')}</button></div><div class="form-body" id="abs-detail-body"></div><div class="dialog-actions"><button type="button" id="abs-detail-back" class="button button-secondary" hidden>Kembali</button><button type="button" data-abs-close class="button button-secondary">Tutup</button><button type="button" id="abs-detail-save" class="button button-primary" hidden>Simpan</button></div>`;
document.body.append(dialog);
let key='',epoch=0,listRequest=0,officeRequest=0,filter='semua',result=null,offices=[],busy=false,pending=null,prepared=null,reader=null,searchTimer=null,detail=null,detailSeq=0,initialized=false;
const identity=()=>{const p=A.profile;return p?JSON.stringify([p.id,p.peran,p.office_id,p.aktif,p.akses_portal,A.preview]):'';};
const allowed=()=>!!A.profile&&A.canWrite()&&!A.preview;
const routeActive=()=>location.hash==='#absensi'&&allowed();
const current=(seq)=>seq===epoch&&key===identity()&&routeActive();
const selectedOffice=()=>$('abs-office').value;
const month=()=>$('abs-month').value;
const selectedOfficeActive=()=>offices.some(o=>o.id===selectedOffice()&&o.aktif!==false);
const formatNumber=n=>Number(n||0).toLocaleString('id-ID');
const dateTime=v=>{if(!v)return '—';const d=new Date(v);return Number.isFinite(d.valueOf())?new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jayapura',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d)+' WIT':'—';};
const periodText=()=>{const m=month();return /^\d{4}-\d{2}$/.test(m)?D.monthNames[Number(m.slice(5))-1]+' '+m.slice(0,4):'Pilih bulan';};
const message=(text='',tone='info')=>{const n=$('abs-progress');n.textContent=text;n.hidden=!text;n.dataset.tone=tone;};
function accessMessage(text){const n=$('abs-access');n.textContent=text;n.hidden=!text;}
function dates(reset=false){
 const m=month();if(!m)return;
 const all=D.monthDays(m),today=D.today(),last=all.at(-1)<today?all.at(-1):today;
 if(last<all[0])return;
 for(const id of ['abs-from','abs-to']){const n=$(id);n.min=all[0];n.max=last;}
 if(reset||!all.includes($('abs-from').value)||$('abs-from').value>last)$('abs-from').value=all[0];
 if(reset||!all.includes($('abs-to').value)||$('abs-to').value>last){const prev=new Date(today+'T00:00:00Z');prev.setUTCDate(prev.getUTCDate()-1);$('abs-to').value=last===today?[all[0],prev.toISOString().slice(0,10)].sort().at(-1):last;}
 $('abs-period').textContent=periodText()+' · Gunakan filter untuk melihat temuan';
}
function setFilesEmpty(){for(const [k] of fileKinds){$('abs-file-'+k).value='';$('abs-filename-'+k).textContent='Pilih file .xlsx / .csv';}}
function layoutControls(){
 const locked=busy||!!pending||!!prepared,readonly=!allowed();
 for(const id of ['abs-office','abs-month','abs-from','abs-to','abs-time-d','abs-time-n'])$(id).disabled=locked||readonly||(id==='abs-office'&&!A.administrator());
 for(const [k] of fileKinds)$('abs-file-'+k).disabled=locked||readonly;
 root.querySelectorAll('[data-abs-template]').forEach(b=>b.disabled=busy||readonly);
 $('abs-start').hidden=!!pending||!!prepared;
 $('abs-start').disabled=busy||readonly||!selectedOfficeActive()||!fileKinds.every(([k])=>$('abs-file-'+k).files?.length);
 $('abs-confirm').hidden=!prepared||!!pending;$('abs-confirm').disabled=busy;
 $('abs-resume').hidden=!pending;$('abs-resume').disabled=busy;
 $('abs-cancel').hidden=!pending&&!prepared;$('abs-cancel').disabled=busy;
}
function resetCalendar(text='Belum ada hasil pemeriksaan.'){
 result=null;
 const wrap=$('abs-calendar-content');
 wrap.removeAttribute('aria-busy');
 wrap.innerHTML='<div class="abs-empty">'+e(text)+'</div>';
 $('abs-updated').textContent='';renderStats({});
}
function setFilter(view){
 filter=view;
 root.querySelectorAll('[data-abs-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.absFilter===view)));
 $('abs-calendar-legend').innerHTML=legend(view)+(view==='semua'?'<span class="abs-legend-help">Titik menandai temuan tambahan.</span>':'');
}
function clearSensitive(){
 epoch++;listRequest++;officeRequest++;clearTimeout(searchTimer);reader?.cancel();reader=null;busy=false;pending=null;prepared=null;offices=[];initialized=false;
 if(dialog.open)dialog.close();detail=null;
 $('abs-office').innerHTML='<option value="">Pilih office</option>';$('abs-search').value='';setFilesEmpty();resetCalendar();message();
 setFilter('semua');
 document.querySelectorAll('[data-abs-history]').forEach(n=>n.remove());
}
async function startPage(){
 if(!routeActive())return;
 $('abs-workspace').hidden=false;accessMessage('');
 if(!initialized){const today=D.today();$('abs-month').max=today.slice(0,7);$('abs-month').value=today.slice(0,7);$('abs-time-d').value='07:01';$('abs-time-n').value='13:00';dates(true);initialized=true;}
 const seq=++officeRequest,k=key,prior=selectedOffice();
 try{
  const rows=await g.OfficeStore.list();if(seq!==officeRequest||k!==key||!routeActive())return;
  offices=A.administrator()?rows:rows.filter(o=>o.id===A.profile.office_id);
  const office=$('abs-office');office.innerHTML='<option value="">Pilih office</option>'+offices.map(o=>`<option value="${e(o.id)}">${e(o.nama)}${o.aktif===false?' (nonaktif)':''}</option>`).join('');
  office.value=offices.some(o=>o.id===prior)?prior:offices.some(o=>o.id===A.profile.office_id)?A.profile.office_id:'';
  if(!office.value&&offices.length===1)office.value=offices[0].id;
  if(!office.value){message('Pilih office yang akan diperiksa.');resetCalendar('Pilih office untuk menampilkan hasil.');}
  else if(pending)message('Ada kiriman yang belum dikonfirmasi. Gunakan Periksa penyimpanan.','warning');
  else if(!selectedOfficeActive())message('Office nonaktif. Riwayat masih dapat dilihat.');
  layoutControls();await loadCalendar();
 }catch(err){if(seq===officeRequest&&k===key&&routeActive()){message(err.message,'error');resetCalendar('Daftar office belum dapat dimuat. Buka kembali menu Absensi.');}}
}
function sync(){
 const k=identity(),changed=k!==key;
 if(changed){key=k;clearSensitive();}
 if(location.hash!=='#absensi')return;
 if(!allowed()){$('abs-workspace').hidden=true;accessMessage(A.preview?'Hubungkan database dan masuk untuk menggunakan pemeriksaan absensi.':'Menu Absensi tersedia untuk Administrator, Super Admin, dan Admin.');return;}
 if(changed||!offices.length||$('abs-workspace').hidden)startPage();
}
function handleRoute(){
 if(location.hash==='#absensi'){sync();if(routeActive()&&offices.length){if(pending)message('Ada kiriman yang belum dikonfirmasi. Gunakan Periksa penyimpanan.','warning');layoutControls();loadCalendar();}return;}
 epoch++;listRequest++;officeRequest++;clearTimeout(searchTimer);reader?.cancel();reader=null;busy=false;prepared=null;
 if(dialog.open&&(detail?.source==='calendar'||location.hash!=='#karyawan'))dialog.close();
 setFilesEmpty();resetCalendar();message();layoutControls();
}
function renderStats(s){
 const items=[['Karyawan',s.karyawan,''],['Terlambat masuk',s.terlambat,'late'],['LA kosong',s.kosong,'missing'],['Terlambat istirahat',s.istirahat,'break'],['Pengecekan lainnya',s.perlu_dicek,'review']];
 $('abs-stats').innerHTML=items.map(([label,n,tone])=>`<div class="abs-stat ${tone?'abs-stat-'+tone:''}"><span>${label}</span><strong>${formatNumber(n)}</strong></div>`).join('');
}
function statusTones(row,view){
 if(view==='tersimpan'&&row?.sudah_disimpan)return ['saved'];
 if(!row?.diperiksa)return ['unexamined'];
 const flags=view==='semua'?row.flags||0:row.flags&filterFlags[view],tones=[];
 if(flags&1)tones.push('late');
 if(flags&8)tones.push('break');
 if(flags&6)tones.push((flags&6)===6?'missing':'one-missing');
 if(flags&48)tones.push('review');
 if(tones.length)return tones;
 if(view!=='semua')return ['neutral'];
 return [D.kindOf(row.kode)==='off'?'off':'normal'];
}
function dayStatus(row,view){
 const [primary,...other]=statusTones(row,view);
 const showSaved=view==='semua'&&row?.sudah_disimpan;
 if(showSaved)other.push('saved');
 return {
  primary,
  markers:other.length?`<span class="abs-markers" aria-hidden="true">${other.map(tone=>`<span class="abs-marker abs-${tone}"></span>`).join('')}</span>`:'',
  saved:showSaved?' is-saved':''
 };
}
function dayLabel(date,row){
 return [D.dateText(date),row?.kode||'Kode roster kosong',...D.notes(row||{diperiksa:false}),row?.sudah_disimpan?'Tersimpan':''].filter(Boolean).join(' · ');
}
function renderCalendar(keepScroll){
 const data=result?.data||[],s=result?.ringkasan||{};renderStats(s);
 $('abs-updated').textContent=s.terakhir?'Pemeriksaan terakhir '+dateTime(s.terakhir):'';
 $('abs-period').textContent=periodText()+' · '+formatNumber(s.diperiksa)+' hari karyawan diperiksa';
 const wrap=$('abs-calendar-content');
 const priorTable=keepScroll?wrap.querySelector('.abs-table-scroll'):null;
 const scrollTop=priorTable?.scrollTop??0,scrollLeft=priorTable?.scrollLeft??0;
 if(!data.length){wrap.innerHTML='<div class="abs-empty"><strong>'+e(s.karyawan?'Tidak ada hasil pada filter ini.':'Belum ada hasil pemeriksaan.')+'</strong><span>'+e(s.karyawan?'Ubah filter atau kata pencarian.':'Unggah tiga file untuk mengisi kalender.')+'</span></div>';}else{
  const days=D.monthDays(month());
  const head=days.map(d=>`<th scope="col"${weekday(d)===0?' class="abs-weekend"':''}><strong>${Number(d.slice(8))}</strong><small>${weekdayNames[weekday(d)]}</small></th>`).join('');
  const body=data.map((person,index)=>{
   const byDate=new Map((person.hari||[]).map(row=>[row.tgl,row]));
   const cells=days.map(date=>{
    const row=byDate.get(date);
    if(!row)return '<td><span class="abs-day abs-unexamined" title="Belum diperiksa"><span class="abs-empty-cell">—</span></span></td>';
    const {primary,markers,saved}=dayStatus(row,filter),label=e(dayLabel(date,row));
    return `<td><button type="button" class="abs-day abs-${primary}${saved}" data-abs-person-row="${index}" data-abs-day="${e(date)}" aria-label="${label}" title="${label}">${e(row.kode||'—')}${markers}</button></td>`;
   }).join('');
   return `<tr><th scope="row"><button type="button" class="abs-person" data-abs-person="${index}" aria-haspopup="dialog"><strong>${e(person.nama)}</strong><span>${e(person.nik)}${person.terdaftar?'':' · Belum cocok master'}${person.temuan?` <b class="abs-count">${formatNumber(person.temuan)}</b>`:''}</span></button></th>${cells}</tr>`;
  }).join('');
  wrap.innerHTML=`<div class="abs-table-scroll" tabindex="0" aria-label="Kalender hasil dapat digulir"><table class="abs-table"><thead><tr><th scope="col"><strong>Karyawan</strong><small>Nama · NIK</small></th>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
  if(priorTable){
   const scroll=wrap.querySelector('.abs-table-scroll');
   scroll.scrollTop=scrollTop;
   scroll.scrollLeft=scrollLeft;
  }
 }
}
async function loadCalendar(keepScroll=false){
 if(!routeActive()||!selectedOffice()||!month())return;
 const seq=++listRequest,k=key,office=selectedOffice(),m=month(),f=filter,q=$('abs-search').value.trim();
 const active=()=>seq===listRequest&&k===key&&routeActive()&&office===selectedOffice()&&m===month()&&f===filter&&q===$('abs-search').value.trim();
 $('abs-calendar-content').setAttribute('aria-busy','true');
 try{
  const loaded=await S.calendar(office,m,f,q);
  if(active()){
   if(f==='perlu'){
    const data=(loaded.data||[]).filter(person=>person.hari?.some(row=>row.diperiksa&&(row.flags&filterFlags.perlu)));
    result={...loaded,data};
   }else result=loaded;
   renderCalendar(keepScroll);
  }
 }catch(err){
  if(active())resetCalendar(
   err.code==='PGRST202'?'Pasang SQL Absensi 35.8 terlebih dahulu.':
   err.message==='Filter kalender tidak valid.'?'Jalankan 10_batas_finger.sql untuk memuat kalender satu halaman.':err.message
  );
 }
 finally{if(seq===listRequest)$('abs-calendar-content').removeAttribute('aria-busy');}
}
function getSettings(){return D.validateSettings({month:month(),from:$('abs-from').value,to:$('abs-to').value,batasD:D.toTime($('abs-time-d').value),batasN:D.toTime($('abs-time-n').value)});}
async function begin(){
 if(!routeActive()||busy||pending||prepared||!selectedOfficeActive())return;
 const seq=epoch;
 try{
  const settings=getSettings(),files=Object.fromEntries(fileKinds.map(([k])=>[k,$('abs-file-'+k).files?.[0]]));
  if(Object.values(files).some(f=>!f))throw new Error('Pilih ketiga file terlebih dahulu.');
  busy=true;layoutControls();message('Membuka file pemeriksaan…');
  reader=S.reader({action:'inspect',files,settings},s=>{if(current(seq))message(s);});
  const parsed=await reader.promise;reader=null;if(!current(seq))return;
  prepared={settings,rows:parsed.rows,office:selectedOffice(),parsed};
  const warnings=[];
  if(parsed.workDays&&!parsed.live.valid)warnings.push('Tidak ada scan Live Attendance yang cocok dan valid pada shift kerja dalam periode tersebut.');
  if(parsed.dayShift&&!parsed.finger.valid)warnings.push('Tidak ada finger shift D yang dihitung pada pukul 13.00–17.00 WIT.');
  if(parsed.live.days&&parsed.live.valid){const available=new Set(parsed.live.days),workDates=[...new Set(parsed.rows.filter(r=>r.tgl>=settings.from&&r.tgl<=settings.to&&['D','N'].includes(D.kindOf(r.kode))).map(r=>r.tgl))].filter(d=>!available.has(d));if(workDates.length)warnings.push('Live Attendance tidak memuat scan yang cocok pada '+workDates.map(d=>Number(d.slice(8))).join(', ')+' '+periodText()+'.');}
  if(parsed.finger.days&&parsed.finger.valid){const available=new Set(parsed.finger.days),workDates=[...new Set(parsed.rows.filter(r=>r.tgl>=settings.from&&r.tgl<=settings.to&&D.kindOf(r.kode)==='D').map(r=>r.tgl))].filter(d=>!available.has(d));if(workDates.length)warnings.push('Finger shift D tidak memuat baris yang cocok pada tanggal '+workDates.map(d=>Number(d.slice(8))).join(', ')+'.');}
  if(warnings.length){busy=false;message(warnings.join(' ')+' Pastikan NIK, tanggal, dan file sudah benar. Anda tetap dapat mencatat hasil kosong.','warning');layoutControls();return;}
  await publishPrepared(seq);
 }catch(err){if(current(seq)&&!err.stale){message(err.message,'error');}}
 finally{if(current(seq)){reader=null;busy=false;layoutControls();}}
}
async function publishPrepared(seq=epoch){
 if(!current(seq)||!prepared||pending)return;
 try{pending=S.createJob(prepared.office,prepared.settings,prepared.rows);prepared=null;await publish(seq);}
 catch(err){if(current(seq))message(err.message,'error');}
 finally{if(current(seq)){busy=false;layoutControls();}}
}
async function publish(seq=epoch){
 if(!pending||!current(seq))return;
 const job=pending;busy=true;layoutControls();
 try{await S.send(job,()=>current(seq)&&pending===job,s=>{if(current(seq))message(s);});if(!current(seq)||pending!==job)return;
  pending=null;setFilesEmpty();setFilter('semua');$('abs-search').value='';
  message('Pemeriksaan berhasil. Hasil sementara dicatat selama 7 hari. Klik nama atau kode roster untuk menyimpan.','success');await loadCalendar();
 }catch(err){if(current(seq)&&!err.stale){message(err.message+(/lebih baru|kedaluwarsa|tidak cocok|tanggal ganda/.test(err.message)?' Batalkan kiriman, lalu periksa file kembali.':' Gunakan Periksa penyimpanan untuk melanjutkan tanpa mengirim ulang bagian yang sudah diterima.'),'error');}}
 finally{if(current(seq)){busy=false;layoutControls();}}
}
async function downloadTemplate(kind){
 if(!routeActive()||busy)return;const seq=epoch;
 try{D.monthDays(month());busy=true;layoutControls();reader=S.reader({action:'template',kind,month:month()});const bytes=await reader.promise;if(!current(seq))return;const blob=new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Template_'+kind+'_'+month()+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
 catch(err){if(current(seq)&&!err.stale)message(err.message,'error');}
 finally{if(current(seq)){reader=null;busy=false;layoutControls();}}
}
function detailValid(d){return !!d&&d.key===identity()&&allowed()&&(d.source==='calendar'?routeActive()&&d.office===selectedOffice()&&d.month===month():location.hash==='#karyawan'&&d.host?.isConnected&&$('employee-detail-dialog').open);}
function openPerson(person){
 detail={source:'calendar',key,office:selectedOffice(),month:month(),person,view:filter};detailSeq++;renderPerson();if(!dialog.open)U.openDialog(dialog.id);
}
function renderPerson(focusDate){
 if(!detailValid(detail))return;
 const p=detail.person,dates=D.monthDays(detail.month),byDate=new Map((p.hari||[]).map(r=>[r.tgl,r]));
 const headings=weekdayNames.slice(1).concat(weekdayNames[0]).map(name=>`<span class="abs-weekday">${name}</span>`).join('');
 const spacers='<span class="abs-month-spacer" aria-hidden="true"></span>'.repeat((weekday(dates[0])+6)%7);
 const cells=dates.map(date=>{
  const row=byDate.get(date),{primary,markers,saved}=dayStatus(row,detail.view),label=e(dayLabel(date,row));
  const style=`class="abs-month-day abs-${primary}${saved}" aria-label="${label}" title="${label}"`;
  const content=`<span class="abs-month-date">${Number(date.slice(8))}</span><strong class="abs-month-code">${e(row?.kode||'—')}</strong>${markers}`;
  return row?`<button type="button" ${style} data-abs-month-day="${e(date)}">${content}</button>`:
   `<div role="img" ${style}>${content}</div>`;
 }).join('');
 $('abs-detail-title').textContent=p.nama;$('abs-detail-subtitle').textContent=p.nik+' · '+periodText();
 $('abs-detail-back').hidden=true;$('abs-detail-save').hidden=true;
 $('abs-detail-body').innerHTML=`<div class="abs-month-calendar"><div class="abs-month-grid">${headings}${spacers}${cells}</div><div class="abs-legend abs-month-legend" role="group" aria-label="Legenda kalender">${legend(detail.view)}</div></div>`;
 if(focusDate)[...dialog.querySelectorAll('[data-abs-month-day]')].find(b=>b.dataset.absMonthDay===focusDate)?.focus();
}
function openDay(person,row,source='calendar',options={}){
 detail={source,key:identity(),office:options.office||selectedOffice(),month:month(),person,row,back:!!options.back,view:options.view,host:options.host,onSave:options.onSave};detailSeq++;renderDay();
 if(!dialog.open)U.openDialog(dialog.id);else if(options.back)$('abs-detail-back').focus();
}
function noteTones(flags){
 const tones=[];
 if(flags&32)tones.push('review');
 if(flags&1)tones.push('late');
 if(flags&6)tones.push((flags&6)===6?'missing':'one-missing');
 if(flags&8)tones.push('break');
 if(flags&16)tones.push('review');
 return tones;
}
function renderDay(){
 const d=detail;if(!detailValid(d)||!d.row)return;
 const r=d.row,typ=D.kindOf(r.kode),saved=r.simpan||r.sudah_disimpan;
 $('abs-detail-title').textContent=d.person.nama;$('abs-detail-subtitle').textContent=d.person.nik+' · '+D.dateText(r.tgl);
 const showTimes=r.diperiksa&&['D','N'].includes(typ);
 const tones=noteTones(r.flags||0);
 $('abs-detail-body').innerHTML=`<div class="abs-detail-head"><div><span class="abs-meta">Kode roster</span><strong class="abs-code">${e(r.kode||'—')}</strong></div><span class="abs-pill ${saved?'abs-pill-saved':''}">${saved?(r.beda?'Catatan lama tersimpan':'Tersimpan'):r.diperiksa?'Sementara':'Belum diperiksa'}</span></div>
 ${showTimes?`<dl class="abs-detail-times"><div><dt>Live masuk</dt><dd>${D.timeText(r.masuk,true)}</dd><small>Batas ${D.timeText(r.batas_masuk)}</small></div><div><dt>Live pulang</dt><dd>${D.timeText(r.pulang,true)}</dd><small>Scan terakhir</small></div><div><dt>Finger istirahat</dt><dd>${typ==='D'?D.timeText(r.finger,true):'—'}</dd><small>${typ==='D'?'13.00–13.30 tepat waktu':'Khusus shift D'}</small></div></dl>`:''}
 <div class="abs-detail-notes"><h3>Hasil pemeriksaan</h3><ul>${D.notes(r).map((s,i)=>`<li class="abs-note-${tones[i]||'default'}">${e(s)}</li>`).join('')}</ul></div>
 <div class="abs-retention">${r.beda?'Hasil terbaru berbeda dari catatan tersimpan. Riwayat tersimpan tetap utuh.':r.simpan?'Disimpan pada '+e(dateTime(r.disimpan_pada))+'.':saved?'Catatan ini sudah disimpan di Riwayat Absensi.':r.diperiksa?'Kedaluwarsa '+e(dateTime(r.habis_pada))+'. Pilih Simpan agar catatan tetap ada di Data Karyawan.':'Tanggal ini belum termasuk pemeriksaan.'}</div><p id="abs-save-message" class="abs-notice" hidden role="status"></p>`;
 $('abs-detail-back').hidden=!d.back;$('abs-detail-save').hidden=saved||!r.diperiksa;$('abs-detail-save').disabled=false;
}
async function saveDetail(){
 const d=detail,seq=detailSeq,b=$('abs-detail-save');if(!detailValid(d)||!d.row||b.disabled||b.hidden)return;
 b.disabled=true;b.textContent='Menyimpan…';
 try{
  const r=await S.save(d.office,d.person.nik,d.row);if(r?.status!=='tersimpan')throw new Error('Status penyimpanan belum dapat dipastikan.');if(seq!==detailSeq||!detailValid(d)||!dialog.open)return;
  d.row.sudah_disimpan=true;d.row.beda=r.sumber_id!==d.row.sumber_id;renderDay();U.showToast(d.row.beda?'Catatan sebelumnya sudah tersimpan.':'Riwayat absensi disimpan.');d.onSave?.();if(routeActive())loadCalendar(true);
 }catch(err){if(seq===detailSeq&&detailValid(d)&&dialog.open){const n=$('abs-save-message');n.textContent=err.message;n.dataset.tone='error';n.hidden=false;}}
 finally{if(seq===detailSeq){b.disabled=false;b.textContent='Simpan';}}
}
function mountHistory(host,person,{expanded=false}={}){
 host.querySelector('[data-abs-history]')?.remove();if(!allowed())return;
 const k=identity(),section=document.createElement('section');section.className=expanded?'abs-history abs-history-inline':'abs-history';section.dataset.absHistory='true';
 const heading=expanded?'':`<div class="abs-history-head"><div><h3>Riwayat Absensi</h3><p>Hasil sementara dan catatan yang disimpan.</p></div><button type="button" class="button button-secondary" data-abs-history-toggle aria-expanded="false">Lihat riwayat</button></div>`;
 section.innerHTML=`${heading}<div data-abs-history-body${expanded?'':' hidden'}><div class="abs-history-filters"><label><span>Bulan (opsional)</span><input type="month" data-abs-history-month max="${e(D.today().slice(0,7))}"></label><label><span>Status</span><select data-abs-history-filter><option value="semua">Semua</option><option value="perlu">Perlu dicek</option><option value="tersimpan">Tersimpan</option><option value="sementara">Sementara</option></select></label></div><div data-abs-history-rows aria-live="polite"></div><div class="pagination" data-abs-history-pages hidden></div></div>`;
 host.append(section);
 const get=s=>section.querySelector(s),valid=()=>section.isConnected&&k===identity()&&allowed()&&location.hash==='#karyawan'&&$('employee-detail-dialog').open;
 let req=0,n=1,records=[];
 async function refresh(){
  if(!valid())return;const seq=++req,target=get('[data-abs-history-rows]');target.innerHTML='<p class="abs-meta">Memuat riwayat…</p>';
  try{const r=await S.history(person.id,get('[data-abs-history-month]').value,get('[data-abs-history-filter]').value,n);if(!valid()||seq!==req)return;records=r.data||[];n=r.halaman;
   target.innerHTML=records.length?`<ul class="abs-history-list">${records.map((x,i)=>`<li><div><strong>${e(D.dateText(x.tgl))} <span class="abs-history-code">${e(x.kode)}</span></strong><small>${e(x.office_nama)} · ${e(D.notes(x).join(' '))}</small><span class="abs-meta">${x.simpan?'Tersimpan':x.beda?'Sementara · Ada catatan tersimpan':'Sementara sampai '+e(dateTime(x.habis_pada))}</span></div><button class="abs-link" type="button" data-abs-history-day="${i}">Detail ›</button></li>`).join('')}</ul>`:'<p class="abs-empty">Belum ada riwayat pada pilihan ini.</p>';
   P.render(get('[data-abs-history-pages]'),P.range(r.jumlah,r.halaman,25),p=>{n=p;refresh();});
  }catch(err){if(valid()&&seq===req){target.innerHTML='<p class="abs-notice" data-tone="error">'+e(err.code==='PGRST202'?'Pasang SQL Absensi 35.8 terlebih dahulu.':err.message)+'</p>';get('[data-abs-history-pages]').hidden=true;}}
 }
 section.addEventListener('click',event=>{
  const b=event.target.closest('button');if(!b||!valid())return;
  if(b.hasAttribute('data-abs-history-toggle')){const body=get('[data-abs-history-body]');body.hidden=!body.hidden;b.textContent=body.hidden?'Lihat riwayat':'Tutup riwayat';b.setAttribute('aria-expanded',String(!body.hidden));if(!body.hidden){n=1;refresh();}else req++;}
  else if(b.hasAttribute('data-abs-history-day')){const r=records[Number(b.dataset.absHistoryDay)];if(r)openDay({nama:person.nama,nik:r.nik},r,'history',{office:r.office_id,host:section,onSave:refresh});}
 });
 section.addEventListener('change',event=>{if(event.target.matches('[data-abs-history-month],[data-abs-history-filter]')){n=1;refresh();}});
 if(expanded)refresh();
}
root.addEventListener('click',event=>{
 const b=event.target.closest('button');if(!b||b.disabled||!routeActive())return;
 if(b.hasAttribute('data-abs-template'))downloadTemplate(b.dataset.absTemplate);
 else if(b.hasAttribute('data-abs-filter')){setFilter(b.dataset.absFilter);loadCalendar();}
 else if(b.hasAttribute('data-abs-person')){const p=result?.data?.[Number(b.dataset.absPerson)];if(p)openPerson(p);}
 else if(b.hasAttribute('data-abs-day')){const p=result?.data?.[Number(b.dataset.absPersonRow)],r=p?.hari?.find(x=>x.tgl===b.dataset.absDay);if(p&&r)openDay(p,r);}
 else if(b.id==='abs-toggle-upload'){const body=$('abs-import-body');body.hidden=!body.hidden;b.innerHTML=(body.hidden?'Tampilkan':'Ringkas')+' '+icon('chevron-down');b.setAttribute('aria-expanded',String(!body.hidden));}
 else if(b.id==='abs-start')begin();else if(b.id==='abs-confirm')publishPrepared();else if(b.id==='abs-resume')publish();
 else if(b.id==='abs-cancel'){if(pending&&!g.confirm('Hentikan kiriman ini? Bagian yang belum terbit akan dibersihkan otomatis. Jika server sudah menerbitkan, hasilnya tetap ada.'))return;pending=null;prepared=null;setFilesEmpty();message('Kiriman dibatalkan.');layoutControls();loadCalendar();}
});
for(const [k] of fileKinds)$('abs-file-'+k).addEventListener('change',event=>{$('abs-filename-'+k).textContent=event.target.files?.[0]?.name||'Pilih file .xlsx / .csv';layoutControls();});
$('abs-office').addEventListener('change',()=>{if(!busy&&!pending){setFilesEmpty();message();resetCalendar();layoutControls();loadCalendar();}});
$('abs-month').addEventListener('change',()=>{if(!busy&&!pending){try{dates(true);resetCalendar();message();loadCalendar();}catch(err){message(err.message,'error');}}});
$('abs-search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>loadCalendar(),300);});
dialog.addEventListener('click',event=>{
 const b=event.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-abs-close'))dialog.close();
 else if(b.id==='abs-detail-save')saveDetail();
 else if(detailValid(detail)){
  if(b.id==='abs-detail-back'){
   const date=detail.row?.tgl;delete detail.row;detailSeq++;renderPerson(date);
  }else if(b.hasAttribute('data-abs-month-day')){
   const row=detail.person.hari.find(x=>x.tgl===b.dataset.absMonthDay);
   if(row)openDay(detail.person,row,'calendar',{back:true,view:detail.view});
  }
 }
});
dialog.addEventListener('close',()=>{detail=null;detailSeq++;$('abs-detail-save').textContent='Simpan';});
document.addEventListener('akses:berubah',sync);g.addEventListener('hashchange',handleRoute);A.ready.then(sync).catch(()=>{});
g.AbsensiUI=Object.freeze({canViewHistory:allowed,mountHistory});
})(window);
