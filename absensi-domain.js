/* Portal GA 35.8: roster and scan processing. No network or storage here. */
(function(g){
'use strict';
const maxCells=50000, maxRows=1048576, maxBytes=40*1024*1024, maxExpanded=360*1024*1024, maxPeriodScans=250000;
const cfg=Object.freeze({day:7*3600+60,night:13*3600,breakStart:13*3600,breakEnd:13*3600+30*60,breakLast:17*3600});
const dayBreak=Object.freeze({start:cfg.breakStart,end:cfg.breakEnd,last:cfg.breakLast});
const nightBreak=Object.freeze({start:18*3600,end:18*3600+30*60,last:21*3600});
const breakWindow=(kind='D')=>kind==='N'?nightBreak:dayBreak;
function isBreakScan(t,kind){
 const {start,last}=breakWindow(kind);
 return t!=null&&t>=start&&t<=last;
}
const validFingerLimit=(t,kind='D')=>Number.isInteger(t)&&isBreakScan(t,kind);
const fingerLimit=(t,kind='D')=>validFingerLimit(t,kind)?t:breakWindow(kind).end;
const offCodes=Object.freeze([
 'OFF','OFFDAY','OFF DAY','OS','L','O','LIBUR','C','CR','CT','CE','COS','CS','T','S','SL','A','I','IS','IK',
 'CM','DL','CI','TRV','R','KL','TT','KS','NR','AL','LV','IZIN','SAKIT','-'
]);
const monthNames=['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
const normalize=s=>String(s??'').trim().toLowerCase().replace(/[^a-z0-9]/g,'');
const pad=n=>String(n).padStart(2,'0');
const problem=(kind,sheet,row,why)=>new Error(kind+' · '+sheet+' · baris '+(row+1)+': '+why);
function iso(y,m,d){
 if(!Number.isInteger(y)||y<1900||y>2100||m<1||m>12||d<1||d>31)return null;
 const x=new Date(Date.UTC(y,m-1,d));
 return x.getUTCFullYear()===y&&x.getUTCMonth()===m-1&&x.getUTCDate()===d?y+'-'+pad(m)+'-'+pad(d):null;
}
function monthDays(month){
 if(!/^\d{4}-\d{2}$/.test(month||''))throw new Error('Pilih bulan pemeriksaan.');
 const [y,m]=month.split('-').map(Number);
 if(!iso(y,m,1))throw new Error('Bulan pemeriksaan tidak valid.');
 const last=new Date(Date.UTC(y,m,0)).getUTCDate();
 return Array.from({length:last},(_,i)=>month+'-'+pad(i+1));
}
function today(now=new Date()){
 const f=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jayapura',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 return ['year','month','day'].map(k=>f.find(p=>p.type===k).value).join('-');
}
function toDate(v,date1904=false){
 if(v instanceof Date)return Number.isFinite(v.valueOf())?iso(v.getUTCFullYear(),v.getUTCMonth()+1,v.getUTCDate()):null;
 if(typeof v==='number'){
  const n=Math.floor(v);
  if(!Number.isFinite(n)||n<1||(!date1904&&n===60)||n>80000)return null;
  const base=date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,n<60?31:30);
  const d=new Date(base+n*86400000);
  return iso(d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate());
 }
 const s=String(v??'').trim();
 if(!s)return null;
 // An explicit ISO offset is interpreted as an instant, converted to WIT.
 if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(s)){
  const n=Date.parse(s);return Number.isFinite(n)?today(new Date(n)):null;
 }
 let m=/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[ T])/.exec(s);
 if(m)return iso(+m[1],+m[2],+m[3]);
 m=/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:$|[ T])/.exec(s);
 if(m)return iso(+m[3],+m[2],+m[1]);
 m=/^(\d{1,2})[-\s]([A-Za-z]{3,})[-\s](\d{4}|\d{2})(?:$|\s)/.exec(s);
 if(m){
  const mo=['jan','feb','mar','apr','mei|may','jun','jul','agu|aug','sep','okt|oct','nov','des|dec'].findIndex(x=>x.split('|').includes(m[2].slice(0,3).toLowerCase()))+1;
  return iso(m[3].length===2?2000+Number(m[3]):Number(m[3]),mo,+m[1]);
 }
 return null;
}
function toTime(v){
 if(v instanceof Date)return Number.isFinite(v.valueOf())?v.getUTCHours()*3600+v.getUTCMinutes()*60+v.getUTCSeconds():null;
 if(typeof v==='number'){
  if(!Number.isFinite(v)||v<0||(v>=1&&v<61)||v>80001)return null;
  return Math.min(86399,Math.round((v-Math.floor(v))*86400));
 }
 const s=String(v??'').trim();
 if(!s)return null;
 if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(s)){
  const n=Date.parse(s);if(!Number.isFinite(n))return null;
  const d=new Date(n+9*3600000);return d.getUTCHours()*3600+d.getUTCMinutes()*60+d.getUTCSeconds();
 }
 const m=/(?:^|[ T])(\d{1,2})[:.](\d{2})(?:[:.](\d{2})(?:[.,]\d+)?)?\s*(AM|PM)?$/i.exec(s);
 if(!m)return null;
 let h=+m[1];const mi=+m[2],se=+(m[3]||0);
 if(m[4]){
  if(h<1||h>12)return null;
  h=(h%12)+(m[4].toUpperCase()==='PM'?12:0);
 }
 return h<=23&&mi<=59&&se<=59?h*3600+mi*60+se:null;
}
function timeText(v,seconds=false){
 if(v===null||v===undefined||!Number.isInteger(v)||v<0||v>=86400)return '—';
 return pad(Math.floor(v/3600))+':'+pad(Math.floor(v/60)%60)+(seconds||v%60?':'+pad(v%60):'');
}
function duration(v){
 const mins=Math.floor(Math.max(0,v)/60),sec=Math.max(0,v)%60;
 return (mins?mins+' menit':'')+(sec?(mins?' ':'')+sec+' detik':mins?'':'0 menit');
}
function dateText(t){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(t||''))return '—';
 return Number(t.slice(8))+' '+monthNames[Number(t.slice(5,7))-1]+' '+t.slice(0,4);
}
function kindOf(code){
 const x=String(code??'').trim().toUpperCase();
 if(!x)return '';
 if(/^D[0-9]{0,2}$/.test(x))return 'D';
 if(/^N[0-9]{0,2}$/.test(x))return 'N';
 if(offCodes.includes(x))return 'off';
 return 'unknown';
}
const arrivalLimit=(row,type,batasD=cfg.day,batasN=cfg.night)=>row.batas_masuk??(type==='D'?batasD:batasN);
function flags(row,batasD=cfg.day,batasN=cfg.night){
 if(!row.diperiksa||!row.kode)return 0;
 const type=kindOf(row.kode);
 if(type==='unknown')return 32;if(type==='off'||!type)return 0;
 const limit=arrivalLimit(row,type,batasD,batasN);
 let n=0;
 if(row.live_covered!==false){
  if(row.masuk==null)n|=2;else if(row.masuk>limit)n|=1;
  if(row.pulang==null)n|=4;
 }
 if(row.finger_covered??(type==='D')){
  if(!isBreakScan(row.finger,type))n|=16;
  else if(row.finger>fingerLimit(row.batas_finger,type))n|=8;
 }
 return n;
}
function notes(r){
 const type=kindOf(r.kode);
 if(type==='off')return ['Tidak dijadwalkan kerja sesuai roster.'];
 if(!r.diperiksa)return ['Tanggal ini belum diperiksa.'];
 if(!r.kode)return ['Kode roster kosong.'];
 const f=r.flags??flags(r),out=[];
 if(f&32)out.push('Kode roster belum dikenal. Periksa jadwal sebelum menilai kehadiran.');
 if(f&1)out.push('Terlambat masuk '+duration(r.masuk-arrivalLimit(r,type))+'.');
 if((f&6)===6)out.push('Live Attendance masuk dan pulang kosong.');
 else if(f&2)out.push('Live Attendance masuk kosong.');
 else if(f&4)out.push('Live Attendance pulang kosong.');
 if(f&8)out.push('Terlambat kembali istirahat '+duration(r.finger-fingerLimit(r.batas_finger,type))+'.');
 if(f&16){
  const {start,last}=breakWindow(type);
  out.push('Tidak ada finger istirahat yang dihitung dalam rentang '+timeText(start).replace(':','.')+' sampai '+timeText(last).replace(':','.')+' WIT.');
 }
 if(type==='D'||type==='N'){
  if(r.live_covered===false)out.push('Tanggal ini belum tercakup di Live Attendance.');
  if(r.finger_covered===false)out.push('Tanggal ini belum tercakup di Finger istirahat.');
 }
 return out.length?out:['Tidak ada temuan pada data yang diperiksa.'];
}
function reviewFingerprint(row){
 if(!row)return null;
 const type=kindOf(row.kode),observed=row.diperiksa&&type!=='off'?(row.flags??flags(row)):0;
 const absent=type==='D'&&row.briefing==='absent';
 if(!observed&&!absent)return null;
 const material=[
  String(row.kode??'').trim().toUpperCase(),observed,
  observed&7?[row.masuk??null,row.pulang??null,observed&1?arrivalLimit(row,type):null]:null,
  observed&8?[row.finger??null,fingerLimit(row.batas_finger,type)]:null,
  absent?String(row.briefingNote??'').trim().normalize('NFC'):null
 ];
 if(Number.isInteger(row.versi_kode)&&row.versi_kode>0)material.push(row.versi_kode);
 const evidence=JSON.stringify(material);
 // FNV-1a on UTF-16LE bytes creates a stable change token without an asynchronous digest.
 let hash=14695981039346656037n;
 for(let i=0;i<evidence.length;i++){
  const unit=evidence.charCodeAt(i);
  hash=BigInt.asUintN(64,(hash^BigInt(unit&255))*1099511628211n);
  hash=BigInt.asUintN(64,(hash^BigInt(unit>>8))*1099511628211n);
 }
 return 'v1:'+hash.toString(16).padStart(16,'0');
}
function checkFingerLimit(limit,kind){
 if(validFingerLimit(limit,kind))return;
 const {start,last}=breakWindow(kind),display=t=>timeText(t,true).replace(/:/g,'.');
 throw new Error('Batas finger shift '+kind+' harus antara '+display(start)+' dan '+display(last)+' WIT.');
}
function validateSettings(s){
 const dates=monthDays(s.month);
 if(!dates.includes(s.from)||!dates.includes(s.to)||s.from>s.to||s.to>today())throw new Error('Tanggal pemeriksaan harus dalam bulan yang dipilih, tidak melewati hari ini.');
 if(!Number.isInteger(s.batasD)||s.batasD<0||s.batasD>=86400||!Number.isInteger(s.batasN)||s.batasN<0||s.batasN>=86400)throw new Error('Isi batas jam masuk shift D dan N.');
 if(s.batasFinger!=null)checkFingerLimit(s.batasFinger,'D');
 if(s.batasFingerN!=null)checkFingerLimit(s.batasFingerN,'N');
 return s;
}
const alias={
 nik:['nik','employeeno','employeenumber','employeeid','idkaryawan','nomorkaryawan','nopegawai','nip','nikkaryawan','noinduk','pin','pinid'],
 liveId:['idliveattendance','idliveattendanceopsional','liveattendanceid','idattendance'],
 fingerId:['idfinger','idfingeropsional','nomorfinger','idmesin','employeenomesin','pin','pinid'],
 scanNik:['nik','nikkaryawan'],
 scanId:['employeeno','employeenumber','employeeid','idliveattendance','idfinger','idmesin','pin','pinid','idkaryawan','nomorkaryawan','nopegawai','nip'],
 nama:['nama','namakaryawan','employeename','fullname','name','namalengkap'],
 tanggal:['tanggal kerja','workdate','attendancedate','tanggal','date','tgl','tanggalabsensi','tanggalfinger','scandate','tanggalscan'],
 kode:['koderoster','roster','shift','kode','jadwalkerja','jadwal','shiftcode'],
 time:['time','jam','waktu','jamfinger','jamabsen','waktuscan','waktufinger','scantime','attendancetime','finger','jamscan'],
 dt:['datetime','dateandtime','timestamp','scandatetime','tanggaljam','tanggalwaktu','tanggaljamfinger','tanggalwaktuscan','punchdatetime','attendance datetime'],
 arah:['inout','checktype','direction','punchtype','status','type','jenis','jenisabsen','masukpulang','keterangan'],
 masuk:['in','clockin','checkin','masuk','jammasuk','waktumasuk','timein','scanin','firstin','attendancein'],
 pulang:['out','clockout','checkout','pulang','jampulang','waktupulang','timeout','scanout','lastout','attendanceout']
};
for(const k of Object.keys(alias))alias[k]=alias[k].map(normalize);
const find=(h,name)=>{
 for(const a of alias[name]){const i=h.indexOf(a);if(i!==-1)return i;}
 return -1;
};
function cell(ws,r,c){
 if(c<0)return null;
 if(ws['!data'])return ws['!data'][r]?.[c]||null;
 if(Array.isArray(ws))return ws[r]?.[c]||null;
 let s='',n=c+1;
 for(;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;
 return ws[s+(r+1)]||null;
}
const present=c=>!!c&&(c.f!=null||c.v!==undefined&&c.v!==null&&String(c.v).trim()!=='');
function value(c){
 if(c?.f!=null)throw new Error('Sel berisi rumus. Salin sebagai nilai (Paste Values) terlebih dahulu.');
 if(c?.t==='e')throw new Error('Sel Excel berisi error.');
 return c?.v??null;
}
const idText=c=>String(typeof c?.v==='number'&&/^\d+$/.test(c.w||'')?c.w:c?.v??'').trim().toUpperCase();
function nikValue(c){
 const val=value(c);if(val===null||String(val).trim()==='')return '';
 if(typeof val==='number'&&(!Number.isSafeInteger(val)||val<0||val>=1e15))throw new Error('NIK angka terlalu panjang/tidak utuh. Simpan kolom NIK sebagai teks.');
 const n=idText(c);
 if(!/^[A-Z0-9][A-Z0-9._/-]{0,63}$/.test(n))throw new Error('Format NIK tidak valid. Simpan NIK sebagai teks.');
 return n;
}
const bounded=(v,max,what)=>{
 const str=String(v??'').trim();
 if(str.length>max||/[\u0000-\u001f\u007f]/.test(str))throw new Error(what+' terlalu panjang atau berisi karakter tidak valid.');
 return str;
};
function zipLimit(bytes){
 const v=new DataView(bytes),size=v.byteLength;
 if(size<22||v.getUint32(0,true)!==0x04034b50)throw new Error('File bukan Excel .xlsx yang valid.');
 let end=size-22;
 while(end>=Math.max(0,size-65557)&&(v.getUint32(end,true)!==0x06054b50||end+22+v.getUint16(end+20,true)!==size))end--;
 if(end<Math.max(0,size-65557))throw new Error('File Excel rusak.');
 const count=v.getUint16(end+10,true);
 if(!count||count>1500||v.getUint16(end+4,true)||v.getUint16(end+6,true)||v.getUint16(end+8,true)!==count)throw new Error('Struktur Excel tidak didukung.');
 let pos=v.getUint32(end+16,true),expanded=0;
 const expectedEnd=pos+v.getUint32(end+12,true);
 if(expectedEnd>end)throw new Error('Struktur Excel rusak.');
 for(let i=0;i<count;i++){
  if(pos+46>expectedEnd||v.getUint32(pos,true)!==0x02014b50)throw new Error('Struktur Excel rusak.');
  if(v.getUint16(pos+8,true)&1)throw new Error('File Excel terkunci. Simpan salinan tanpa kata sandi.');
  expanded+=v.getUint32(pos+24,true);
  if(expanded>maxExpanded)throw new Error('Isi Excel terlalu besar. Gunakan ekspor yang dibatasi pada bulan atau tim yang diperiksa.');
  pos+=46+v.getUint16(pos+28,true)+v.getUint16(pos+30,true)+v.getUint16(pos+32,true);
 }
 if(pos!==expectedEnd)throw new Error('Struktur Excel tidak dapat dibaca.');
}
async function readFile(file,XLSX){
 if(!file||!/\.(xlsx|csv)$/i.test(file.name)||!file.size||file.size>maxBytes)throw new Error('Pilih .xlsx atau .csv, maksimal 40 MB per file.');
 const bytes=await file.arrayBuffer();
 if(bytes.byteLength!==file.size||bytes.byteLength>maxBytes)throw new Error('File belum dapat dibaca secara utuh.');
 if(/\.xlsx$/i.test(file.name))zipLimit(bytes);
 else if(bytes.byteLength>=4&&new DataView(bytes).getUint32(0,true)===0x04034b50)throw new Error('Ekstensi file tidak sesuai. Gunakan .xlsx.');
 return XLSX.read(bytes,{type:'array',dense:true,raw:true,cellFormula:true,cellDates:false});
}
function dayHeader(v,month,date1904){
 if(/^\d{1,2}$/.test(String(v??'').trim())){
  const day=Number(v);return monthDays(month)[day-1]||null;
 }
 const d=toDate(v,date1904);return d?.slice(0,7)===month?d:null;
}
function headers(book,XLSX,type,month){
 if(book.SheetNames.length>60)throw new Error('Workbook terlalu banyak sheet. Pilih salinan data yang diperlukan.');
 let rowCount=0;const found=[],date1904=!!book.Workbook?.WBProps?.date1904;
 for(const name of book.SheetNames){
  const ws=book.Sheets[name];if(!ws?.['!ref'])continue;
  const range=XLSX.utils.decode_range(ws['!ref']);
  if(range.e.r>=maxRows||range.e.c>=256)throw new Error('Rentang Excel terlalu besar. Hapus kolom/baris kosong yang diformat di luar data.');
  let map=null;
  for(let r=range.s.r;r<=Math.min(range.e.r,range.s.r+79);r++){
   const raw=Array.from({length:range.e.c+1},(_,c)=>cell(ws,r,c)?.v);
   const h=raw.map(normalize),nik=find(h,type==='Roster'?'nik':'scanId'),scanNik=type==='Roster'?-1:find(h,'scanNik');
   if(nik<0&&scanNik<0)continue;
   if(type==='Roster'){
    const nama=find(h,'nama'),date=find(h,'tanggal'),kode=find(h,'kode'),liveId=find(h,'liveId'),fingerId=find(h,'fingerId');
    if(date>=0&&kode>=0){map={r,nik,nama,date,kode,liveId,fingerId};break;}
    const days=[];
    for(let c=0;c<raw.length;c++){const d=dayHeader(raw[c],month,date1904);if(d)days.push({c,d});}
    if(days.length){
     if(new Set(days.map(x=>x.d)).size!==days.length)throw new Error('Roster · '+name+': kolom tanggal ganda pada bulan yang dipilih.');
     map={r,nik,nama,days,liveId,fingerId};break;
    }
   }else{
    const date=find(h,'tanggal'),dt=find(h,'dt'),time=find(h,'time'),arah=find(h,'arah'),masuk=find(h,'masuk'),pulang=find(h,'pulang');
    if(date<0&&dt<0)continue;
    if(type==='Live Attendance'){
     if(date>=0&&masuk>=0&&pulang>=0&&masuk!==pulang){map={r,nik,scanNik,date,masuk,pulang};break;}
     if(arah>=0&&(time>=0||dt>=0)){map={r,nik,scanNik,date,dt,time,arah};break;}
    }else if(time>=0||dt>=0||masuk>=0){map={r,nik,scanNik,date,dt,time:time>=0?time:masuk};break;}
   }
  }
  if(map){rowCount+=range.e.r-map.r;if(rowCount>maxRows)throw new Error(type+': jumlah baris melebihi kapasitas file.');found.push({name,ws,end:range.e.r,map,date1904});}
 }
 if(!found.length)throw new Error(type+': judul kolom tidak ditemukan atau tidak sesuai bulan. Lihat contoh format unggahan.');
 return found;
}
function parseRoster(book,XLSX,settings){
 const data=new Map(),people=new Map(),liveIds=new Map(),fingerIds=new Map();
 for(const {name,ws,end,map:m,date1904} of headers(book,XLSX,'Roster',settings.month)){
  for(let r=m.r+1;r<=end;r++){
   try{
    const raw=cell(ws,r,m.nik);
    if(!present(raw)){
     const any=present(cell(ws,r,m.nama))||(m.days?m.days.some(x=>present(cell(ws,r,x.c))):present(cell(ws,r,m.kode)));
     if(any)throw new Error('NIK kosong pada baris roster yang berisi data.');
     continue;
    }
    if(alias.nik.includes(normalize(raw.v)))continue;
    const nik=nikValue(raw),nama=bounded(value(cell(ws,r,m.nama)),140,'Nama');
    for(const [ids,col] of [[liveIds,m.liveId],[fingerIds,m.fingerId]]){const id=nikValue(cell(ws,r,col));if(id){if(ids.has(nik)&&ids.get(nik)!==id)throw new Error('Satu NIK mempunyai dua ID mesin berbeda.');ids.set(nik,id);}}
    const set=(d,c)=>{
     if(d.slice(0,7)!==settings.month)return;
     const kode=bounded(value(c),24,'Kode roster'),key=nik+'\u001f'+d,prev=data.get(key);
     if(prev&&prev.kode!==kode)throw new Error('NIK dan tanggal yang sama mempunyai kode roster berbeda.');
     if(people.has(nik)&&nama&&people.get(nik)&&people.get(nik)!==nama)throw new Error('Satu NIK mempunyai dua nama berbeda.');
     if(!people.get(nik))people.set(nik,nama);
     data.set(key,{nik,nama:people.get(nik)||nik,tgl:d,kode,masuk:null,pulang:null,finger:null});
     if(data.size>maxCells)throw new Error('Roster melebihi 50.000 sel. Batasi pada tim yang ingin diperiksa.');
    };
    if(m.days)for(const x of m.days)set(x.d,cell(ws,r,x.c));
    else{
     const date=toDate(value(cell(ws,r,m.date)),date1904);
     if(!date)throw new Error('Tanggal roster tidak valid.');
     set(date,cell(ws,r,m.kode));
    }
   }catch(e){throw problem('Roster',name,r,e.message);}
  }
 }
 if(!data.size||![...data.values()].some(x=>x.kode))throw new Error('Roster tidak berisi kode untuk bulan yang dipilih.');
 for(const row of data.values())row.nama=people.get(row.nik)||row.nik;
 return {data,people,liveIds,fingerIds,...machineMaps(people,liveIds,fingerIds)};
}
function machineMaps(people,liveIds,fingerIds){
 const index=(preferred,fallback,label)=>{
  const out=new Map();
  for(const nik of people.keys()){
   const id=preferred.get(nik)||fallback.get(nik)||nik;
   if(out.has(id))throw new Error('Roster: '+label+' dipakai oleh lebih dari satu NIK. Periksa ID mesin sebelum melanjutkan.');
   out.set(id,nik);
  }
  return out;
 };
 return {liveMap:index(liveIds,fingerIds,'ID Live Attendance'),fingerMap:index(fingerIds,liveIds,'ID Finger')};
}
const direction=v=>{
 const s=normalize(v);
 if(['in','i','masuk','checkin','clockin','timein','entry'].includes(s))return 'masuk';
 if(['out','o','pulang','checkout','clockout','timeout','exit'].includes(s))return 'pulang';
 return '';
};
function readScan(book,XLSX,settings,roster,type,receive,observeDate){
 const isLive=type==='Live Attendance';let matched=0,valid=0;
 const days=new Set(),machineIds=isLive?roster.liveMap:roster.fingerMap;
 for(const {name,ws,end,map:m,date1904} of headers(book,XLSX,type,settings.month)){
  for(let r=m.r+1;r<=end;r++){
   const direct=cell(ws,r,m.scanNik),directNik=present(direct);
   const raw=directNik?direct:cell(ws,r,m.nik);
   if(!present(raw)||alias.nik.includes(normalize(raw.v)))continue;
   // Match the roster before reading dates or times in company-wide exports.
   const apparent=idText(raw);
   const nik=directNik?(roster.people.has(apparent)?apparent:null):machineIds.get(apparent);
   if(!nik){
    if(observeDate){
     // A foreign scan can establish a date in the export without retaining its identity or time.
     const dateCell=cell(ws,r,m.date>=0?m.date:m.dt);
     const d=dateCell?.f==null&&dateCell?.t!=='e'?toDate(dateCell?.v,date1904):null;
     if(d&&d>=settings.from&&d<=settings.to)observeDate(d);
    }
    continue;
   }
   try{
    nikValue(raw);const dateCell=cell(ws,r,m.date>=0?m.date:m.dt);
    const d=toDate(value(dateCell),date1904);
    if(!d)throw new Error('Tanggal scan tidak valid.');
    if(d<settings.from||d>settings.to)continue;
    observeDate?.(d);
    const row=roster.data?.get(nik+'\u001f'+d),shift=kindOf(row?.kode);
    if(!receive&&(!row||(shift!=='D'&&shift!=='N')))continue;
    matched++;days.add(d);
    const time=(c,label)=>{
     const v=value(c);if(v===null||String(v).trim()==='')return null;
     const t=toTime(v);if(t===null)throw new Error(label+' tidak valid. Gunakan jam seperti 07:01 atau 13:30.');
     return t;
    };
    const add=(k,t)=>{
     if(t===null)return;
     if(k==='finger'){
      const eligible=receive?isBreakScan(t,'D')||isBreakScan(t,'N'):isBreakScan(t,shift);
      if(!eligible)return;
     }
     valid++;
     if(receive)receive(k,nik,d,t);
     else row[k]=row[k]===null?t:k==='pulang'?Math.max(row[k],t):Math.min(row[k],t);
    };
    if(isLive&&m.masuk!==undefined){
     add('masuk',time(cell(ws,r,m.masuk),'Jam masuk'));add('pulang',time(cell(ws,r,m.pulang),'Jam pulang'));
    }else{
     const t=time(cell(ws,r,m.time>=0?m.time:m.dt),'Jam scan');
     if(isLive&&t!==null){
      const dir=direction(value(cell(ws,r,m.arah)));
      if(!dir)throw new Error('Kolom In/Out harus berisi IN atau OUT.');
      add(dir,t);
     }else if(!isLive)add('finger',t);
    }
   }catch(e){throw problem(type,name,r,e.message);}
  }
 }
 return {matched,valid,days:[...days].sort()};
}
async function inspect(files,s,XLSX,progress=()=>{}){
 validateSettings(s);
 progress('Membaca roster…');
 const roster=parseRoster(await readFile(files.roster,XLSX),XLSX,s);
 progress('Mencocokkan Live Attendance…');
 const live=readScan(await readFile(files.live,XLSX),XLSX,s,roster,'Live Attendance');
 progress('Memeriksa finger selesai istirahat…');
 const finger=readScan(await readFile(files.finger,XLSX),XLSX,s,roster,'Finger istirahat');
 const rows=[...roster.data.values()].sort(byNikDate).map(row=>{
  const kind=kindOf(row.kode),working=kind==='D'||kind==='N';
  const finger_covered=working&&row.tgl>=s.from&&row.tgl<=s.to;
  const batas_finger=working?fingerLimit(kind==='N'?s.batasFingerN:s.batasFinger,kind):null;
  return {...row,finger_covered,batas_finger};
 });
 const work=rows.filter(r=>r.tgl>=s.from&&r.tgl<=s.to&&['D','N'].includes(kindOf(r.kode)));
 return {rows,people:roster.people.size,workDays:work.length,dayShift:work.filter(r=>kindOf(r.kode)==='D').length,live,finger};
}
const periodSources={live:'Live Attendance',finger:'Finger istirahat'};
const rowKey=(nik,date)=>nik+'\u001f'+date;
const scanKey=scan=>rowKey(scan.nik,scan.tgl)+'\u001f'+(scan.arah||'')+'\u001f'+scan.waktu;
const byNikDate=(a,b)=>a.nik.localeCompare(b.nik,'id')||a.tgl.localeCompare(b.tgl);
const effectiveCode=(row,overrides)=>overrides.get(rowKey(row.nik,row.tgl))??row.kode;

function evaluatePeriod(period,overrides=new Map()){
 const days=monthDays(period.month),liveDays=new Set(period.coverage.live);
 const fingerDays=new Set(period.coverage.finger),fingerNightDays=new Set(period.coverage.fingerN);
 const batasFinger=fingerLimit(period.settings.batasFinger);
 const batasFingerN=fingerLimit(period.settings.batasFingerN,'N');
 const rows=period.roster.rows.map(roster=>{
  const {kode:kode_roster,tgl}=roster,kode=effectiveCode(roster,overrides);
  const type=kindOf(kode),working=type==='D'||type==='N';
  const live=liveDays.has(tgl),finger=fingerDays.has(tgl),fingerN=fingerNightDays.has(tgl);
  const live_covered=working&&live,finger_covered=type==='N'?fingerN:type==='D'&&finger;
  const diperiksa=!!type&&(working?live_covered||finger_covered:live||finger||fingerN);
  const batas_masuk=type==='D'?period.settings.batasD:type==='N'?period.settings.batasN:null;
  const batas_finger=type==='D'?batasFinger:type==='N'?batasFingerN:null;
  return {...roster,kode_roster,kode,masuk:null,pulang:null,finger:null,live_covered,finger_covered,diperiksa,batas_masuk,batas_finger,flags:0};
 });
 const byKey=new Map(rows.map(row=>[rowKey(row.nik,row.tgl),row]));
 for(const scan of period.scans.live){
  const row=byKey.get(rowKey(scan.nik,scan.tgl));
  if(!row?.live_covered)continue;
  if(scan.arah==='masuk'&&(row.masuk===null||scan.waktu<row.masuk))row.masuk=scan.waktu;
  if(scan.arah==='pulang'&&(row.pulang===null||scan.waktu>row.pulang))row.pulang=scan.waktu;
 }
 for(const scan of period.scans.finger){
  const row=byKey.get(rowKey(scan.nik,scan.tgl));
  if(row?.finger_covered&&isBreakScan(scan.waktu,kindOf(row.kode))&&(row.finger===null||scan.waktu<row.finger))row.finger=scan.waktu;
 }
 for(const row of rows)row.flags=flags(row,period.settings.batasD,period.settings.batasN);
 return {rows,days};
}

function briefingEligible(period,date,overrides=new Map()){
 return (period?.roster?.rows||[]).filter(row=>row.tgl===date).map(row=>({nik:row.nik,nama:row.nama,kode:effectiveCode(row,overrides)})).filter(row=>kindOf(row.kode)==='D');
}

function restrictBriefing(briefing,roster){
 const dates=new Map(Object.keys(briefing).map(date=>[date,new Set()]));
 for(const row of roster.rows)dates.get(row.tgl)?.add(row.nik);
 const retained={};
 for(const [date,eligible] of dates){
  if(!eligible.size)continue;
  const entry=briefing[date];
  retained[date]={
   absent:entry.absent.filter(nik=>eligible.has(nik)),
   notes:Object.fromEntries(Object.entries(entry.notes).filter(([nik])=>eligible.has(nik)))
  };
 }
 return retained;
}

function packPeriodRoster(parsed){
 const rows=[...parsed.data.values()].map(({nik,nama,tgl,kode})=>({nik,nama,tgl,kode})).sort(byNikDate);
 const people=[...parsed.people].map(([nik,nama])=>({nik,nama:nama||nik,liveId:parsed.liveIds.get(nik)||null,fingerId:parsed.fingerIds.get(nik)||null}));
 people.sort((a,b)=>a.nik.localeCompare(b.nik,'id'));
 return {rows,people};
}

function periodRange(settings,source,days,now){
 const range=settings.coverage?.[source];
 if(!range?.from&&!range?.to)return null;
 if(!days.includes(range.from)||!days.includes(range.to)||range.from>range.to||range.to>now){
  throw new Error(periodSources[source]+': pilih tanggal awal dan akhir cakupan dalam bulan roster sampai hari ini (WIT).');
 }
 return range;
}

async function inspectPeriod(files,settings,previous,XLSX,progress=()=>{}){
 const {month}=settings,days=monthDays(month),now=today();
 if(previous&&(previous.version!==1||previous.month!==month))throw new Error('Data tersimpan tidak sesuai dengan bulan roster yang dipilih.');
 const batasD=settings.batasD??previous?.settings?.batasD??cfg.day,batasN=settings.batasN??previous?.settings?.batasN??cfg.night;
 if([batasD,batasN].some(value=>!Number.isInteger(value)||value<0||value>=86400))throw new Error('Isi batas jam masuk shift D dan N.');
 const batasFinger=settings.batasFinger??previous?.settings?.batasFinger??cfg.breakEnd;
 const batasFingerN=settings.batasFingerN??previous?.settings?.batasFingerN??nightBreak.end;
 checkFingerLimit(batasFinger,'D');checkFingerLimit(batasFingerN,'N');
 let roster=previous?.roster||{rows:[],people:[]};
 if(files?.roster){
  progress('Membaca roster bulanan…');
  roster=packPeriodRoster(parseRoster(await readFile(files.roster,XLSX),XLSX,{month}));
 }
 const people=new Map(roster.people.map(entry=>[entry.nik,entry.nama]));
 if((files?.live||files?.finger)&&!people.size)throw new Error('Unggah roster bulanan sebelum mengimpor scan.');
 const liveIds=new Map(roster.people.map(entry=>[entry.nik,entry.liveId]));
 const fingerIds=new Map(roster.people.map(entry=>[entry.nik,entry.fingerId]));
 const matchRoster={people,...machineMaps(people,liveIds,fingerIds)};
 const priorBriefing=previous?.briefing||{},briefing=files?.roster?restrictBriefing(priorBriefing,roster):priorBriefing;
 const period={version:1,month,roster,settings:{batasD,batasN,batasFinger,batasFingerN},coverage:{},scans:{},briefing};
 const stats={live:null,finger:null},scans={},fingerNightDays=new Set(previous?.coverage.fingerN||[]);
 for(const source of Object.keys(periodSources)){
  const sourceDays=new Set(previous?.coverage[source]||[]);
  period.coverage[source]=sourceDays;
  const covered=scan=>source==='finger'&&isBreakScan(scan.waktu,'N')?fingerNightDays.has(scan.tgl):sourceDays.has(scan.tgl);
  scans[source]=new Map((previous?.scans[source]||[]).filter(scan=>people.has(scan.nik)&&covered(scan)).map(scan=>[scanKey(scan),scan]));
 }
 let scanCount=scans.live.size+scans.finger.size;
 for(const [source,label] of Object.entries(periodSources)){
  if(files?.[source]){
   const range=periodRange(settings,source,days,now);
   const scanThrough=days.at(-1)<now?days.at(-1):now;
   if(scanThrough<days[0])throw new Error(label+': bulan roster belum dimulai (WIT).');
   progress('Mencocokkan '+label+'…');
   let added=0,duplicates=0;
   const observedDays=new Set();
   const receive=(direction,nik,tgl,waktu)=>{
    const scan=source==='live'?{nik,tgl,arah:direction,waktu}:{nik,tgl,waktu};
    const key=scanKey(scan);
    if(scans[source].has(key)){duplicates++;return;}
    if(scanCount>=maxPeriodScans)throw new Error('Data scan bulanan melebihi 250.000 catatan unik.');
    scans[source].set(key,scan);scanCount++;added++;
   };
   const book=await readFile(files[source],XLSX);
   const info=readScan(book,XLSX,{month,from:days[0],to:scanThrough},matchRoster,label,receive,date=>observedDays.add(date));
   if(!range&&!observedDays.size)throw new Error(label+': tidak ada tanggal untuk bulan ini di file. Isi cakupan awal dan akhir untuk mencatat tanggal tanpa scan.');
   stats[source]={...info,added,duplicates,observedDays:[...observedDays].sort()};
   for(const date of days)if(observedDays.has(date)||(range&&date>=range.from&&date<=range.to)){
    period.coverage[source].add(date);
    if(source==='finger')fingerNightDays.add(date);
   }
  }
  period.coverage[source]=[...period.coverage[source]].sort();
  period.scans[source]=[...scans[source].values()].sort((a,b)=>byNikDate(a,b)||a.waktu-b.waktu||(a.arah||'').localeCompare(b.arah||''));
 }
 period.coverage.fingerN=[...fingerNightDays].sort();
 return {period,...evaluatePeriod(period),stats};
}

function template(type,month,XLSX){
 const days=monthDays(month).map(x=>Number(x.slice(8)));
 const data=type==='roster'?[['NIK','Nama','ID Live Attendance (opsional)','ID Finger (opsional)',...days]]:type==='live'?[['Employee No.','Date','Time','In/Out']]:[['Employee No.','Date','Time']];
 const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(data);
 ws['!cols']=data[0].map((x,i)=>({wch:i===1&&type==='roster'?28:i===0?20:Math.max(6,String(x).length+2)}));
 XLSX.utils.book_append_sheet(wb,ws,type==='roster'?'Roster':type==='live'?'Live Attendance':'Finger Istirahat');
 return wb;
}
g.AbsensiDomain=Object.freeze({cfg,offCodes,maxCells,monthDays,monthNames,today,toDate,toTime,timeText,dateText,duration,kindOf,flags,notes,reviewFingerprint,breakWindow,validFingerLimit,fingerLimit,validateSettings,parseRoster,readScan,inspect,inspectPeriod,evaluatePeriod,briefingEligible,template});
})(typeof self!=='undefined'?self:globalThis);
