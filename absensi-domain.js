/* Portal GA 35.8: roster and scan processing. No network or storage here. */
(function(g){
'use strict';
const maxCells=50000, maxRows=1048576, maxBytes=40*1024*1024, maxExpanded=360*1024*1024;
const cfg=Object.freeze({day:7*3600+60,night:13*3600,breakStart:13*3600,breakEnd:13*3600+30*60,breakLast:17*3600});
const isBreakScan=t=>t!=null&&t>=cfg.breakStart&&t<=cfg.breakLast;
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
 if(['OFF','OFFDAY','OFF DAY','L','O','LIBUR','C','CR','CT','CE','COS','CS','S','SL','I','IK','NR','AL','LV','IZIN','SAKIT','-'].includes(x))return 'off';
 return 'unknown';
}
function flags(row,batasD=cfg.day,batasN=cfg.night){
 if(!row.diperiksa||!row.kode)return 0;
 const type=kindOf(row.kode);
 if(type==='unknown')return 32;if(type==='off'||!type)return 0;
 const limit=row.batas_masuk??(type==='D'?batasD:batasN);
 let n=0;
 if(row.masuk==null)n|=2;else if(row.masuk>limit)n|=1;
 if(row.pulang==null)n|=4;
 if(type==='D'){
  if(!isBreakScan(row.finger))n|=16;
  else if(row.finger>cfg.breakEnd)n|=8;
 }
 return n;
}
function notes(r){
 if(!r.diperiksa)return ['Tanggal ini belum diperiksa.'];
 if(kindOf(r.kode)==='off')return ['Tidak dijadwalkan kerja sesuai roster.'];
 if(!r.kode)return ['Kode roster kosong.'];
 const f=r.flags??flags(r),out=[];
 if(f&32)out.push('Kode roster belum dikenal. Periksa jadwal sebelum menilai kehadiran.');
 if(f&1)out.push('Terlambat masuk '+duration(r.masuk-r.batas_masuk)+'.');
 if((f&6)===6)out.push('Live Attendance masuk dan pulang kosong.');
 else if(f&2)out.push('Live Attendance masuk kosong.');
 else if(f&4)out.push('Live Attendance pulang kosong.');
 if(f&8)out.push('Terlambat kembali istirahat '+duration(r.finger-cfg.breakEnd)+'.');
 if(f&16)out.push('Tidak ada finger istirahat yang dihitung dalam rentang 13.00 sampai 17.00 WIT.');
 return out.length?out:['Tidak ada temuan pada data yang diperiksa.'];
}
function validateSettings(s){
 const dates=monthDays(s.month);
 if(!dates.includes(s.from)||!dates.includes(s.to)||s.from>s.to||s.to>today())throw new Error('Tanggal pemeriksaan harus dalam bulan yang dipilih, tidak melewati hari ini.');
 if(!Number.isInteger(s.batasD)||s.batasD<0||s.batasD>=86400||!Number.isInteger(s.batasN)||s.batasN<0||s.batasN>=86400)throw new Error('Isi batas jam masuk shift D dan N.');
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
 const machineMap=(preferred,fallback,label)=>{const out=new Map();for(const nik of people.keys()){const id=preferred.get(nik)||fallback.get(nik)||nik;if(out.has(id)&&out.get(id)!==nik)throw new Error('Roster: '+label+' dipakai oleh lebih dari satu NIK. Periksa ID mesin sebelum melanjutkan.');out.set(id,nik);}return out;};
 return {data,people,liveMap:machineMap(liveIds,fingerIds,'ID Live Attendance'),fingerMap:machineMap(fingerIds,liveIds,'ID Finger')};
}
const direction=v=>{
 const s=normalize(v);
 if(['in','i','masuk','checkin','clockin','timein','entry'].includes(s))return 'masuk';
 if(['out','o','pulang','checkout','clockout','timeout','exit'].includes(s))return 'pulang';
 return '';
};
function readScan(book,XLSX,settings,roster,type){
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
   if(!nik)continue;
   try{
    nikValue(raw);const dateCell=cell(ws,r,m.date>=0?m.date:m.dt);
    const d=toDate(value(dateCell),date1904);
    if(!d)throw new Error('Tanggal scan tidak valid.');
    if(d<settings.from||d>settings.to)continue;
    const row=roster.data.get(nik+'\u001f'+d),shift=kindOf(row?.kode);
    if(!row||(shift!=='D'&&(isLive?shift!=='N':true)))continue;
    matched++;days.add(d);
    const time=(c,label)=>{
     const v=value(c);if(v===null||String(v).trim()==='')return null;
     const t=toTime(v);if(t===null)throw new Error(label+' tidak valid. Gunakan jam seperti 07:01 atau 13:30.');
     return t;
    };
    const add=(k,t)=>{
     if(t===null)return;
     if(k==='finger'&&!isBreakScan(t))return;
     valid++;
     row[k]=row[k]===null?t:k==='pulang'?Math.max(row[k],t):Math.min(row[k],t);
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
 const rows=[...roster.data.values()].sort((a,b)=>a.nik.localeCompare(b.nik,'id')||a.tgl.localeCompare(b.tgl));
 const work=rows.filter(r=>r.tgl>=s.from&&r.tgl<=s.to&&['D','N'].includes(kindOf(r.kode)));
 return {rows,people:roster.people.size,workDays:work.length,dayShift:work.filter(r=>kindOf(r.kode)==='D').length,live,finger};
}
function template(type,month,XLSX){
 const days=monthDays(month).map(x=>Number(x.slice(8)));
 const data=type==='roster'?[['NIK','Nama','ID Live Attendance (opsional)','ID Finger (opsional)',...days]]:type==='live'?[['Employee No.','Date','Time','In/Out']]:[['Employee No.','Date','Time']];
 const wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(data);
 ws['!cols']=data[0].map((x,i)=>({wch:i===1&&type==='roster'?28:i===0?20:Math.max(6,String(x).length+2)}));
 XLSX.utils.book_append_sheet(wb,ws,type==='roster'?'Roster':type==='live'?'Live Attendance':'Finger Istirahat');
 return wb;
}
g.AbsensiDomain=Object.freeze({cfg,maxCells,monthDays,monthNames,today,toDate,toTime,timeText,dateText,duration,kindOf,flags,notes,validateSettings,parseRoster,readScan,inspect,template});
})(typeof self!=='undefined'?self:globalThis);
