(function(g){
 'use strict';
 const A=g.Akses,D=g.TrackingInputDomain,S=g.TrackingInputStore,U=g.PortalUI,$=id=>document.getElementById(id),e=U.escape;
 const dialog=document.createElement('dialog');dialog.id='tracking-excel-dialog';dialog.className='ti-dialog';dialog.setAttribute('aria-labelledby','ti-title');dialog.setAttribute('aria-describedby','ti-description');
 dialog.innerHTML=`<div class="ti-heading"><div><p class="dialog-kicker">TRACKING DOKUMEN <span class="ti-mode-tag">EXCEL</span></p><h2 id="ti-title">Input dokumen</h2><p id="ti-description">Isi beberapa dokumen sekaligus. Dokumen yang sudah berjalan dapat langsung dicatat pada posisi saat ini.</p></div><button type="button" class="icon-button" id="ti-close" aria-label="Tutup input dokumen">${U.icon('close')}</button></div>
 <form id="tracking-excel-form" novalidate autocomplete="off"><div class="ti-toolbar"><div class="ti-toolbar-left"><button type="button" class="button button-secondary" id="ti-add">${U.icon('plus')}Tambah 5 baris</button><span class="ti-office" id="ti-office"></span><label class="ti-initial-toggle ti-initial-toggle-compact"><input type="checkbox" id="ti-initial-enabled" aria-controls="ti-frame" aria-expanded="false"><span>Dokumen sudah berjalan</span></label></div><button type="button" class="ti-help-toggle" id="ti-help-toggle" aria-expanded="false" aria-controls="ti-help">Cara tempel data ${U.icon('info')}</button></div>
 <div class="ti-help" id="ti-help" hidden><p>Salin sel dari Excel, lalu tempel pada sel awal di tabel ini. Judul kolom boleh ikut disalin.</p><p><strong>Urutan kolom:</strong> Nama dokumen · Tanggal masuk · BU · Jenis dokumen · Nomor dokumen · Office · Catatan<span id="ti-help-initial" hidden> · Posisi saat ini · Sejak tanggal · Status saat ini</span>.</p><p>Tanggal: DD/MM/YYYY atau YYYY-MM-DD. Jenis: FORM, EM, IM, atau tulis nama jenis lainnya. Maksimal 100 baris. ${'Office mengikuti akun untuk selain Administrator. Untuk dokumen yang sudah berjalan, isi tiga kolom kondisi awal di kanan; ketiganya boleh kosong jika baru diterima.'}</p></div>
 <div class="ti-message" id="ti-message" role="status" aria-live="polite" hidden></div><div class="ti-frame" id="ti-frame" tabindex="0" role="region" aria-label="Tabel input dokumen, geser untuk melihat seluruh kolom"><table class="ti-table"><caption class="sr-only">Input dokumen baru. Nama, tanggal, BU, jenis, dan office wajib diisi.</caption><colgroup id="ti-cols"></colgroup><thead><tr><th scope="col">No.</th>${D.columns.map((col,index)=>`<th scope="col" ${index>=7?'data-ti-initial=""':''}>${e(col.label)}${[0,1,2,3,5].includes(index)?'<span class="ti-required" aria-hidden="true"> *</span>':''}</th>`).join('')}<th scope="col">Pemeriksaan</th><th scope="col">Ada nama karyawan</th><th scope="col" data-ti-employee-col hidden>Nama Karyawan</th><th scope="col"><span class="sr-only">Hapus baris</span></th></tr></thead><tbody id="ti-rows"></tbody></table></div>
 <datalist id="ti-types"><option value="FORM"></option><option value="EM"></option><option value="IM"></option></datalist>
 <div class="ti-bottom"><span class="ti-keyboard">Tab pindah sel · Enter pindah baris</span><span class="ti-count" id="ti-count" role="status" aria-live="polite"></span></div>
 <div class="ti-actions"><span class="ti-save-note" id="ti-save-note">Baris kosong tidak disimpan.</span><div><button type="button" class="button button-secondary" id="ti-cancel">Tutup</button><button type="button" class="button button-secondary" id="ti-check">Periksa data</button><button type="button" class="button button-secondary" id="ti-retry" hidden>Kirim ulang</button><button type="button" class="button button-secondary" id="ti-new" hidden>Input baru</button><button type="submit" class="button button-primary" id="ti-save">Simpan semua</button></div></div></form>`;
 document.body.append(dialog);
 const form=$('tracking-excel-form');
 let rows=[],context=null,identity='',initialVisible=false,stage='draft',busy=false,opening=false,issues=new Map(),checked=new Set(),entries=[],receipt=null,revision=0;
 const profileKey=()=>{const p=A.profile;return p?[p.id,p.peran,p.office_id,p.aktif,p.akses_portal].join('|'):'';};
 const allowed=()=>A.canWrite()&&!!A.profile&&identity===profileKey();
 const editable=()=>allowed()&&!busy&&stage==='draft';
 const cellId=(row,col)=>`ti-cell-${row}-${col}`;
 const employeeCell=index=>$('ti-employee-cell-'+index);
 const employeeToggle=index=>$('ti-employee-toggle-'+index);
 const employeeSearch=index=>$('ti-employee-search-'+index);
 const employeeResults=index=>$('ti-employee-results-'+index);
 const employeeDateId=(index,id)=>`ti-employee-date-${index}-${id}`;
 function message(text,tone='info'){$('ti-message').textContent=text;$('ti-message').hidden=!text;$('ti-message').setAttribute('data-tone',tone);}
 function dirty(){if(rows.some(row=>!D.empty(row,context)))g.FormGuard?.touch(form);else g.FormGuard?.clean(form);}
 function selectOptions(options,value,label='BU'){return '<option value="">Pilih '+label+'</option>'+(!options.includes(value)&&value?`<option value="${e(value)}">${e(value)} (periksa)</option>`:'')+options.map(x=>`<option value="${e(x)}">${e(x)}</option>`).join('');}
 function officeOptions(value){const offices=context.offices.filter(o=>o.aktif||o.id===context.officeId);return '<option value="">Pilih office</option>'+(!offices.some(o=>o.id===value)&&value?`<option value="${e(value)}">${e(value)} (periksa)</option>`:'')+offices.map(o=>`<option value="${e(o.id)}">${e(o.nama)}${o.aktif?'':' (nonaktif)'}</option>`).join('');}
 function syncEmployeeColumn(){
  const visible=rows.some(row=>row.employeeEnabled);
  $('ti-cols').innerHTML=['no','name','date','bu','type','number','office','note',...(initialVisible?['initial-position','date','initial-status']:[]),'status','employee-toggle',...(visible?['employee-name']:[]),'delete'].map(name=>`<col class="ti-${name}-col">`).join('');
  dialog.classList.toggle('ti-show-employees',visible);
  dialog.querySelectorAll('[data-ti-employee-col]').forEach(el=>{el.hidden=!visible;});
 }
 function renderEmployeeCell(index){
  const row=rows[index],cell=employeeCell(index);
  if(!row.employeeEnabled){cell.replaceChildren();return;}
  const scroll=cell.querySelector('.ti-employee-selected')?.scrollTop||0;
  const selected=row.employeeIds.map(id=>{
   const name=context.employeeNames.get(id),dateId=employeeDateId(index,id);
   return `<li><span>${e(name)}</span><input id="${e(dateId)}" class="ti-employee-date" type="text" data-ti-employee-date="${e(id)}" aria-label="Tanggal opsional ${e(name)}, baris ${index+1}" aria-describedby="${e(dateId)}-error" value="${e(row.employeeDates?.[id]||'')}" maxlength="10" autocomplete="off" placeholder="DD/MM/YYYY"><button type="button" data-ti-employee-remove="${e(id)}" aria-label="Hapus ${e(name)} dari baris ${index+1}">×</button><p id="${e(dateId)}-error" class="ti-employee-date-error" hidden></p></li>`;
  }).join('');
  let picker='';
  if(context.employeeState==='error')picker='<p class="ti-employee-message" role="alert">Daftar nama belum dapat dimuat.</p><button class="button button-secondary" type="button" data-ti-employee-retry>Coba lagi</button>';
  else if(context.employeeState!=='ready')picker='<p class="ti-employee-message" role="status">Memuat nama karyawan…</p>';
  else if(!context.employeeNames.size)picker='<p class="ti-employee-message">Belum ada karyawan aktif.</p>';
  else if(row.employeeIds.length<D.maxEmployeeNames)picker=`<input id="ti-employee-search-${index}" class="ti-employee-search" type="search" data-ti-employee-search="${index}" data-guard-ignore maxlength="150" aria-label="Cari nama karyawan untuk baris ${index+1}" aria-controls="ti-employee-results-${index}" aria-describedby="ti-employee-error-${index}" placeholder="Cari nama karyawan…" autocomplete="off"><div class="ti-employee-results" id="ti-employee-results-${index}" hidden></div>`;
  else picker=`<p class="ti-employee-message" role="status">Maksimal ${D.maxEmployeeNames} nama. Hapus nama untuk memilih yang lain.</p>`;
  cell.innerHTML=`${picker}${selected?`<p class="ti-employee-caption">${row.employeeIds.length}/${D.maxEmployeeNames} nama · Tanggal opsional</p><ul class="ti-employee-selected" aria-label="Nama karyawan terpilih">${selected}</ul>`:''}<span class="ti-cell-error" id="ti-employee-error-${index}" hidden></span>`;
  if(selected){
   cell.querySelector('.ti-employee-selected').scrollTop=scroll;
   cell.querySelectorAll('[data-ti-employee-date]').forEach(input=>g.TanggalInput.mount(input));
  }
 }
 async function loadEmployeeNames(){
  if(!editable()||!context||!['idle','error'].includes(context.employeeState))return;
  const target=context;
  target.employeeState='loading';
  rows.forEach((row,index)=>{if(row.employeeEnabled)renderEmployeeCell(index);});
  try{
   const records=await A.all('karyawan','id,nama',{aktif:true},'nama');
   if(context!==target||!allowed()||!dialog.open)return;
   for(const {id,nama} of records){
    const label=String(nama??'').trim();
    if(id&&label)target.employeeNames.set(id,label);
   }
   target.employeeState='ready';
  }catch(error){
   if(context!==target||!allowed()||!dialog.open)return;
   target.employeeState='error';
  }
  rows.forEach((row,index)=>{if(row.employeeEnabled)renderEmployeeCell(index);});
  update();
 }
 function showEmployeeResults(control){
  const index=Number(control.dataset.tiEmployeeSearch),results=employeeResults(index);
  if(!editable()||!results)return;
  const query=control.value.trim().normalize('NFC').toLocaleLowerCase('id-ID');
  results.hidden=!query;
  if(!query){results.replaceChildren();return;}
  const matches=[];
  for(const [id,name] of context.employeeNames){
   if(rows[index].employeeIds.includes(id)||!name.normalize('NFC').toLocaleLowerCase('id-ID').includes(query))continue;
   matches.push([id,name]);
   if(matches.length===6)break;
  }
  results.innerHTML=matches.length?matches.map(([id,name])=>`<button type="button" data-ti-employee-option="${e(id)}">${e(name)}</button>`).join(''):'<p class="ti-employee-message" role="status">Nama tidak ditemukan.</p>';
 }
 function focusEmployeeControl(index,id){
  const control=(id&&$(employeeDateId(index,id)))||employeeSearch(index)||employeeCell(index).querySelector('li:last-child [data-ti-employee-date]')||employeeToggle(index);
  control.focus({preventScroll:true});
  control.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function renderRows(){
  g.TanggalInput.close(false);
  dialog.classList.toggle('ti-show-initial',initialVisible);$('ti-help-initial').hidden=!initialVisible;$('ti-initial-enabled').checked=initialVisible;$('ti-initial-enabled').setAttribute('aria-expanded',String(initialVisible));
  $('ti-rows').innerHTML=rows.map((row,index)=>`<tr id="ti-row-${index}"><th scope="row" class="ti-row-number">${index+1}</th>${D.columns.map((col,number)=>{
   const attrs=`id="${cellId(index,number)}" name="r${index}_${col.key}" data-ti-cell="" data-row="${index}" data-column="${number}" aria-label="Baris ${index+1}, ${e(col.label)}" aria-describedby="ti-error-${index}-${number}"`;
   const control=col.options?`<select ${attrs}>${selectOptions(col.options,row[col.key],col.key==='bu'?'BU':'status')}</select>`:col.key==='officeId'?`<select ${attrs}>${officeOptions(row[col.key])}</select>`:col.key==='noteDokumen'?`<textarea ${attrs} rows="1" placeholder="Opsional">${e(row[col.key])}</textarea>`:`<input ${attrs} type="text" value="${e(row[col.key])}" ${col.key==='jenis'?'list="ti-types"':''} ${['tanggalMasuk','tanggalPosisiAwal'].includes(col.key)?'inputmode="numeric"':''} placeholder="${{namaDokumen:'Nama / perihal dokumen',tanggalMasuk:'DD/MM/YYYY',jenis:'FORM, EM, IM, lainnya',nomorDokumen:'Opsional',posisiAwal:'Contoh: Finance',tanggalPosisiAwal:'DD/MM/YYYY'}[col.key]||''}">`;
   return `<td ${number>=7?'data-ti-initial':''}>${control}<span class="ti-cell-error" id="ti-error-${index}-${number}" hidden></span></td>`;
  }).join('')}<td class="ti-status-cell"><span id="ti-status-${index}" class="ti-row-status"></span></td><td class="ti-employee-toggle-cell"><input id="ti-employee-toggle-${index}" class="ti-employee-toggle" type="checkbox" data-ti-employee-toggle="${index}" aria-label="Ada nama karyawan, baris ${index+1}"${row.employeeEnabled?' checked':''}></td><td id="ti-employee-cell-${index}" class="ti-employee-cell" data-ti-employee-col data-ti-employee-row="${index}" hidden></td><td class="ti-delete-cell"><button type="button" class="ti-delete icon-button" data-ti-delete="${index}" aria-label="Hapus baris ${index+1}" title="Hapus baris">${U.icon('close')}</button></td></tr>`).join('');
  rows.forEach((row,index)=>D.columns.forEach((col,number)=>{const control=$(cellId(index,number));control.value=row[col.key]||'';if(['tanggalMasuk','tanggalPosisiAwal'].includes(col.key))g.TanggalInput.mount(control,col.key==='tanggalPosisiAwal'?{min:()=>rows[index].tanggalMasuk,max:()=>g.TrackingDomain.today()}:{});}));
  dialog.querySelectorAll('[data-ti-initial]').forEach(el=>{el.hidden=!initialVisible;});
  rows.forEach((row,index)=>{if(row.employeeEnabled)renderEmployeeCell(index);});
  syncEmployeeColumn();update();
 }
 function update(){
  if(!context)return;
  const filled=rows.filter(row=>!D.empty(row,context)).length,locked=busy||stage!=='draft';
  $('ti-count').textContent=stage==='saved'?`${receipt.jumlah} dokumen tersimpan`:`${filled} dokumen · ${rows.length}/${D.maxRows} baris`;
  $('ti-add').disabled=locked||rows.length>=D.maxRows;$('ti-initial-enabled').disabled=locked;
  $('ti-save').disabled=locked||!filled;$('ti-save').hidden=stage==='pending'||stage==='saved';$('ti-save').textContent=busy&&stage==='draft'?'Menyimpan…':'Simpan semua';
  $('ti-check').hidden=stage==='saved';$('ti-check').disabled=busy;$('ti-check').textContent=stage==='pending'?(busy?'Memeriksa…':'Periksa penyimpanan'):'Periksa data';
  $('ti-retry').hidden=stage!=='pending'||!S.pending?.canRetry;$('ti-retry').disabled=busy;
  $('ti-new').hidden=stage!=='saved';$('ti-close').disabled=busy;$('ti-cancel').disabled=busy;
  $('ti-frame').hidden=stage==='pending'&&!entries.length;
  $('ti-save-note').textContent=stage==='saved'?'Dokumen sudah masuk ke daftar Aktif.':stage==='pending'?'Periksa hasil sebelum mengirim data baru.':'Baris kosong tidak disimpan.';
  rows.forEach((row,index)=>{
   const errors=issues.get(index)||{};
   D.columns.forEach((col,number)=>{const control=$(cellId(index,number)),hint=$(`ti-error-${index}-${number}`),error=errors[col.key];control.disabled=locked||(!initialVisible&&number>=7)||(col.key==='officeId'&&!context.administrator);g.TanggalInput.sync(control);control.setAttribute('aria-invalid',error?'true':'false');hint.textContent=error||'';hint.hidden=!error;});
   employeeToggle(index).disabled=locked;
   if(row.employeeEnabled){
    const hint=$('ti-employee-error-'+index),control=employeeSearch(index),results=employeeResults(index);
    hint.textContent=errors.employeeIds||'';hint.hidden=!errors.employeeIds;
    if(control){control.disabled=locked;control.setAttribute('aria-invalid',String(!!errors.employeeIds));}
    if(locked&&results)results.hidden=true;
    employeeCell(index).querySelectorAll('button').forEach(button=>{button.disabled=locked;});
    employeeCell(index).querySelectorAll('[data-ti-employee-date]').forEach(input=>{
     const text=input.value.trim(), error=errors.employeeDates?.[input.dataset.tiEmployeeDate]||(text&&!g.TanggalInput.parse(text)?'Isi tanggal yang valid dengan format DD/MM/YYYY.':'');
     const dateHint=$(input.id+'-error');
     input.disabled=locked;g.TanggalInput.sync(input);input.setCustomValidity(error);
     input.setAttribute('aria-invalid',String(!!error));dateHint.hidden=!error;dateHint.textContent=error;
    });
   }
   const status=$('ti-status-'+index),doc=stage==='saved'?receipt.dokumen[entries.findIndex(entry=>entry.index===index)]:null;
   status.textContent=doc?(doc.kode||'Tersimpan'):Object.keys(errors).length?'Perlu diperbaiki':checked.has(index)?'Siap':D.empty(row,context)?'—':'Belum diperiksa';
   status.setAttribute('data-state',doc?'saved':Object.keys(errors).length?'error':checked.has(index)?'ready':'draft');
  });
  dialog.querySelectorAll('[data-ti-delete]').forEach(button=>{button.disabled=locked;});
  form.setAttribute('aria-busy',busy?'true':'false');
 }
 function focusCell(row,col){const control=$(cellId(row,col));if(control&&!control.disabled){control.focus({preventScroll:true});control.scrollIntoView({block:'nearest',inline:'nearest'});}}
 function clearRow(index){issues.delete(index);checked.delete(index);}
 function inspect(){
  const result=D.validate(rows.map(row=>initialVisible?row:{...row,posisiAwal:'',tanggalPosisiAwal:'',statusAwal:''}),context);issues=new Map(result.issues.map(item=>[item.index,item.errors]));checked=new Set(result.entries.filter(entry=>!issues.has(entry.index)).map(entry=>entry.index));entries=result.entries;update();
  if(!entries.length){message('Isi minimal satu dokumen terlebih dahulu.');focusCell(0,0);return false;}
  if(issues.size){
   message(`${issues.size} baris perlu diperbaiki. Periksa sel yang ditandai.`,'error');
   const [index,errors]=issues.entries().next().value,col=D.columns.findIndex(column=>Object.hasOwn(errors,column.key));
   if(col>=0)focusCell(index,col);else focusEmployeeControl(index,Object.keys(errors.employeeDates||{})[0]);
   return false;
  }
  message(`${entries.length} dokumen siap disimpan.`, 'success');return true;
 }
 function reset(){initialVisible=false;rows=Array.from({length:5},()=>D.blank(context));issues=new Map();checked=new Set();entries=[];receipt=null;stage='draft';message('');renderRows();g.FormGuard?.clean(form);focusCell(0,0);}
 function confirmed(value){receipt=value;stage='saved';issues.clear();checked.clear();message(`${value.jumlah} dokumen berhasil disimpan.`,'success');update();g.FormGuard?.clean(form);document.dispatchEvent(new CustomEvent('tracking:batch-saved',{detail:{jumlah:value.jumlah}}));$('ti-cancel').focus();}
 async function submit(action){
  if(!allowed()||busy)return;
  if(action==='save'&&(!editable()||!inspect()))return;
  const seq=revision;busy=true;message(action==='check'?'Memeriksa penyimpanan terakhir…':`Menyimpan ${S.pending?.count||entries.length} dokumen…`);update();
  try{
   const value=action==='check'?await S.check():action==='retry'?await S.retry():await S.save(entries.map(entry=>entry.data));
   if(seq!==revision||!allowed())return;
   busy=false;
   if(value)confirmed(value);
   else{stage='draft';message('Kiriman sebelumnya tidak tersimpan. Data dapat diperbaiki dan dikirim kembali.');update();dirty();}
  }catch(error){
   if(seq!==revision||!allowed()||error.stale)return;
   busy=false;stage=S.pending?'pending':'draft';
   message(stage==='pending'?`Hasil penyimpanan belum dikonfirmasi. ${error.message||'Koneksi terputus.'} Gunakan Periksa penyimpanan; kirim ulang memakai kiriman yang sama.`:(error.message||'Dokumen belum tersimpan.'),'error');update();dirty();
  }finally{if(seq===revision){busy=false;update();}}
 }
 async function open(){
  if(opening||dialog.open){if(dialog.open)dialog.focus();return;}opening=true;
  try{
   await A.ready;if(!A.profile||!A.canWrite())throw new Error('Akun tidak memiliki akses mencatat dokumen.');
   const key=profileKey(),offices=await g.OfficeStore.list();if(key!==profileKey()||!A.canWrite())throw new Error('Akun berubah. Buka kembali input dokumen.');
   if(!A.administrator()&&!A.profile.office_id)throw new Error('Office akun belum ditetapkan. Hubungi Administrator.');
   const keep=identity===key&&S.pending&&rows.length,previous=context;
   identity=key;revision++;context={today:g.TrackingDomain.today(),officeId:A.profile.office_id||'',administrator:A.administrator(),offices,employeeNames:keep&&previous?previous.employeeNames:new Map(),employeeState:keep&&previous?.employeeState==='ready'?'ready':'idle'};busy=false;
   if(!keep){initialVisible=false;rows=Array.from({length:5},()=>D.blank(context));issues=new Map();checked=new Set();entries=[];receipt=null;}
   stage=S.pending?'pending':'draft';
   $('ti-office').textContent=context.administrator?'Office dapat dipilih per baris':`Office: ${g.OfficeStore.name(context.officeId)||'Office akun'}`;
   message(stage==='pending'?`Ada kiriman ${S.pending.count} dokumen yang belum dikonfirmasi. Periksa penyimpanan sebelum melanjutkan.`:'');
   renderRows();
   const blankName=stage==='draft'?rows.findIndex(row=>!row.namaDokumen.trim()):-1;
   const firstName=$(cellId(blankName,0));
   if(firstName)firstName.autofocus=true;
   dialog.showModal();
   g.FormGuard?.clean(form);
   if(firstName&&document.activeElement!==firstName)focusCell(blankName,0);
   if(stage==='pending')await submit('check');
  }finally{opening=false;}
 }
 function close(){if(!busy)dialog.close();}
 $('ti-close').addEventListener('click',close);$('ti-cancel').addEventListener('click',close);
 dialog.addEventListener('cancel',event=>{if(busy){event.preventDefault();event.stopImmediatePropagation();}});
 dialog.addEventListener('close',()=>{g.TanggalInput.close(false);if(!S.pending){rows=[];entries=[];context=null;$('ti-rows').replaceChildren();} $('tracking-add-document').focus();});
 $('ti-help-toggle').addEventListener('click',()=>{const hidden=!$('ti-help').hidden;$('ti-help').hidden=hidden;$('ti-help-toggle').setAttribute('aria-expanded',String(!hidden));});
 $('ti-add').addEventListener('click',()=>{if(!editable())return;const start=rows.length;while(rows.length<Math.min(start+5,D.maxRows))rows.push(D.blank(context));renderRows();dirty();focusCell(start,0);});
 $('ti-initial-enabled').addEventListener('change',()=>{if(!editable())return;const enabled=$('ti-initial-enabled').checked;if(!enabled&&rows.some(row=>['posisiAwal','tanggalPosisiAwal','statusAwal'].some(k=>String(row[k]||'').trim()))&&!g.confirm('Sembunyikan dan hapus isian kondisi awal pada semua baris? Data dokumen lainnya tetap ada.')){$('ti-initial-enabled').checked=true;return;}initialVisible=enabled;if(!enabled)rows.forEach(row=>Object.assign(row,{posisiAwal:'',tanggalPosisiAwal:'',statusAwal:''}));issues.clear();checked.clear();renderRows();dirty();});
 $('ti-new').addEventListener('click',()=>{if(allowed()&&!busy&&!S.pending)reset();});
 $('ti-check').addEventListener('click',()=>{if(!allowed()||busy)return;if(stage==='pending')submit('check');else inspect();});
 $('ti-retry').addEventListener('click',()=>submit('retry'));
 form.addEventListener('submit',event=>{event.preventDefault();submit('save');});
 function input(event){
  if(!editable())return;
  const search=event.target.closest('[data-ti-employee-search]');if(search){if(event.type==='input')showEmployeeResults(search);return;}
  const date=event.target.closest('[data-ti-employee-date]');
  if(date){
   const index=Number(date.closest('[data-ti-employee-row]').dataset.tiEmployeeRow),row=rows[index];
   row.employeeDates={...row.employeeDates,[date.dataset.tiEmployeeDate]:date.value};
   clearRow(index);message('');update();dirty();return;
  }
  const control=event.target.closest('[data-ti-cell]');if(!control)return;const row=Number(control.dataset.row),col=Number(control.dataset.column);if(!initialVisible&&col>=7)return;rows[row][D.columns[col].key]=control.value;clearRow(row);message('');update();
 }
 form.addEventListener('input',input);form.addEventListener('change',input);
 form.addEventListener('change',event=>{
  const toggle=event.target.closest('[data-ti-employee-toggle]');if(!toggle||!editable())return;
  const index=Number(toggle.dataset.tiEmployeeToggle),row=rows[index];
  row.employeeEnabled=toggle.checked;
  if(!row.employeeEnabled){row.employeeIds=[];row.employeeDates={};}
  clearRow(index);message('');renderEmployeeCell(index);syncEmployeeColumn();update();dirty();
  if(row.employeeEnabled)loadEmployeeNames();
 });
 form.addEventListener('click',event=>{
  if(!editable())return;
  const button=event.target.closest('[data-ti-employee-option],[data-ti-employee-remove],[data-ti-employee-retry]');
  if(!button)return;
  const index=Number(button.closest('[data-ti-employee-row]').dataset.tiEmployeeRow),row=rows[index];
  if(!row?.employeeEnabled)return;
  if(button.hasAttribute('data-ti-employee-retry')){loadEmployeeNames();return;}
  const removed=button.dataset.tiEmployeeRemove;
  if(removed){
   row.employeeIds=row.employeeIds.filter(id=>id!==removed);
   row.employeeDates={...row.employeeDates};delete row.employeeDates[removed];
  }
  else{
   const id=button.dataset.tiEmployeeOption;
   if(!context.employeeNames.has(id)||row.employeeIds.includes(id)||row.employeeIds.length>=D.maxEmployeeNames)return;
   row.employeeIds=[...row.employeeIds,id];
  }
  clearRow(index);message('');renderEmployeeCell(index);update();dirty();
  if(!removed){const list=employeeCell(index).querySelector('.ti-employee-selected');list.scrollTop=list.scrollHeight;}
  focusEmployeeControl(index);
 });
 form.addEventListener('focusin',event=>{if(event.target.matches('[data-ti-employee-search]'))showEmployeeResults(event.target);});
 form.addEventListener('focusout',event=>{
  const cell=event.target.closest('[data-ti-employee-row]');
  if(!cell||cell.contains(event.relatedTarget))return;
  const results=employeeResults(cell.dataset.tiEmployeeRow);if(results)results.hidden=true;
 });
 form.addEventListener('click',event=>{const button=event.target.closest('[data-ti-delete]');if(!button||!editable())return;const index=Number(button.dataset.tiDelete);if(!D.empty(rows[index],context)&&!g.confirm(`Hapus isi baris ${index+1}?`))return;rows.splice(index,1);if(!rows.length)rows.push(D.blank(context));issues.clear();checked.clear();message('');renderRows();dirty();focusCell(Math.min(index,rows.length-1),0);});
 form.addEventListener('paste',event=>{
  const control=event.target.closest('[data-ti-cell]');if(!control||!editable())return;const text=event.clipboardData?.getData('text/plain');if(!text)return;
  if(!text.includes('\t')&&!text.includes('\n')&&!text.includes('\r')&&control.tagName!=='SELECT')return;
  if(D.columns[Number(control.dataset.column)].key==='noteDokumen'&&!text.includes('\t'))return;
  event.preventDefault();try{const row=Number(control.dataset.row),col=Number(control.dataset.column),result=D.paste(rows,text,row,col,context);if(!initialVisible&&result.rows.some(r=>['posisiAwal','tanggalPosisiAwal','statusAwal'].some(k=>String(r[k]||'').trim())))throw new Error('Tempelan berisi kondisi awal. Centang Dokumen sudah berjalan, lalu tempel kembali.');rows=result.rows;issues.clear();checked.clear();message(`${result.count} baris ditempel. Periksa data sebelum menyimpan.`);renderRows();dirty();focusCell(row,col);}catch(error){message(error.message,'error');}
 });
 form.addEventListener('keydown',event=>{
  const employee=event.target.closest('[data-ti-employee-row]');
  if(employee&&!event.isComposing){
   const index=employee.dataset.tiEmployeeRow,search=employeeSearch(index),results=employeeResults(index);
   if(event.key==='Escape'&&results&&!results.hidden){event.preventDefault();event.stopPropagation();search.focus();results.hidden=true;return;}
   if(event.target===search&&['Enter','ArrowDown'].includes(event.key)){
    event.preventDefault();
    const choice=results&&!results.hidden&&results.querySelector('[data-ti-employee-option]');
    if(choice){if(event.key==='Enter')choice.click();else choice.focus();}
    return;
   }
   if(event.target.matches('[data-ti-employee-date]')&&event.key==='Enter'){
    event.preventDefault();
    const dates=[...employee.querySelectorAll('[data-ti-employee-date]')];
    const next=dates[dates.indexOf(event.target)+(event.shiftKey?-1:1)];
    if(next)next.focus();else if(search)search.focus();
    return;
   }
  }
  const control=event.target.closest('[data-ti-cell]');if(!control||!editable()||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||!['Tab','Enter'].includes(event.key))return;
  const row=Number(control.dataset.row),col=Number(control.dataset.column);if(event.key==='Enter'&&event.shiftKey&&D.columns[col].key==='noteDokumen')return;
  if(event.key==='Tab'&&(event.shiftKey?col===0:col===(initialVisible?D.columns.length-1:6)))return;
  let nextRow=row,nextCol=col;
  if(event.key==='Enter')nextRow+=event.shiftKey?-1:1;
  else{const direction=event.shiftKey?-1:1;do{nextCol+=direction;if(nextCol<0){nextRow--;nextCol=D.columns.length-1;}if(nextCol>=D.columns.length){nextRow++;nextCol=0;}}while(nextRow>=0&&nextRow<D.maxRows&&((D.columns[nextCol].key==='officeId'&&!context.administrator)||(!initialVisible&&nextCol>=7)));}
  if(nextRow<0||nextRow>=D.maxRows){if(event.key==='Enter')event.preventDefault();return;}event.preventDefault();if(nextRow>=rows.length){rows.push(D.blank(context));renderRows();dirty();}focusCell(nextRow,nextCol);
 });
 function modeControls(){const mode=S.mode;['form','excel'].forEach(value=>{$('tracking-mode-'+value).setAttribute('aria-pressed',String(value===mode));});$('tracking-add-document').innerHTML=mode==='excel'?`${U.icon('plus')}<span>Tambah Dokumen</span>`:`${U.icon('plus')}<span>Tambah Dokumen</span>`;}
 ['form','excel'].forEach(value=>$('tracking-mode-'+value).addEventListener('click',async()=>{
  if(!A.canWrite()||S.mode===value||g.TrackingSheetUI?.leave()===false)return;['form','excel'].forEach(v=>{$('tracking-mode-'+v).disabled=true;});
  try{await S.setMode(value);modeControls();}catch(error){if(!error.stale)U.showToast(`${error.message} Pastikan SQL pembaruan 29 sudah dipasang.`);}finally{['form','excel'].forEach(v=>{$('tracking-mode-'+v).disabled=false;});}
 }));
 document.addEventListener('tracking:input-mode',modeControls);
 document.addEventListener('akses:berubah',()=>{if(identity&&identity!==profileKey()){revision++;busy=false;rows=[];entries=[];context=null;identity='';g.FormGuard?.clean(form);if(dialog.open)dialog.close();$('ti-rows').replaceChildren();}modeControls();});
 g.TrackingInputUI=Object.freeze({open,get mode(){return S.mode;}});modeControls();
})(window);
