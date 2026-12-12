(function(g){
'use strict';
const A=g.Akses;
const STATUS=['Dititipkan','Menunggu Approval','Sedang Diproses','Perlu Revisi','Siap Diambil','Sudah Diambil','Selesai','Dibatalkan'];
const FINAL=['Sudah Diambil','Selesai','Dibatalkan'];
const today=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jayapura',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function dayNumber(v){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(v||''))throw new Error('Tanggal tidak valid.');
 const [y,m,d]=v.split('-').map(Number),dt=new Date(Date.UTC(y,m-1,d));
 if(y<1000||dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)throw new Error('Tanggal tidak valid.');
 return dt.getTime()/86400000;
}
const isFinal=s=>FINAL.includes(s);
const typeText=d=>d.jenisDokumen==='Lainnya'?d.jenisDokumenLainnya||'Lainnya':d.jenisDokumen;
function employeeFields(names,dates){
 const namaKaryawan=[],tanggalKaryawan=[];
 const dateList=Array.isArray(dates)?dates:[];
 if(Array.isArray(names))names.forEach((name,index)=>{
  if(typeof name!=='string'||!name.trim())return;
  namaKaryawan.push(name.trim());
  tanggalKaryawan.push(typeof dateList[index]==='string'?dateList[index]:null);
 });
 return {namaKaryawan,tanggalKaryawan};
}
function employeeLabels(doc){
 if(!Array.isArray(doc.namaKaryawan))return [];
 return doc.namaKaryawan.map((name,index)=>{
  const date=doc.tanggalKaryawan?.[index];
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return name;
  const [year,month,day]=date.split('-');
  return `${name} · ${day}/${month}/${year}`;
 });
}
function employeePreview(doc){
 const labels=employeeLabels(doc),rest=labels.length-2;
 return labels.slice(0,2).join(', ')+(rest>0?' +'+rest:'');
}
function filterDocuments(records,{query='',bu='',status='',office='',dateFrom='',dateTo=''}={},final=false){
 if(dateFrom)dayNumber(dateFrom);if(dateTo)dayNumber(dateTo);
 if(dateFrom&&dateTo&&dateFrom>dateTo)throw new Error('Tanggal awal tidak boleh setelah tanggal akhir.');
 const q=query.trim().toLocaleLowerCase('id-ID');
 return records.filter(d=>isFinal(d.statusTerakhir)===final&&(!office||d.officeId===office||d.asalDokumen===office)&&(!dateFrom||d.tanggalMasuk>=dateFrom)&&(!dateTo||d.tanggalMasuk<=dateTo)&&(!bu||d.bu===bu)&&(!status||d.statusTerakhir===status)&&(!q||[d.kode,d.namaDokumen,d.nomorDokumen,typeText(d),d.bu,d.posisiSekarang,d.asalDokumen,d.noteDokumen].join(' ').toLocaleLowerCase('id-ID').includes(q)));
}
const holdDays=(d,t=today())=>isFinal(d.statusTerakhir)?null:Math.max(0,dayNumber(t)-dayNumber(d.perpindahanTerakhir||d.tanggalMasuk));
function map(d){return {id:d.id,kode:d.kode,namaDokumen:d.nama_dokumen,...employeeFields(d.nama_karyawan,d.tanggal_karyawan),tanggalMasuk:d.tanggal_masuk,jenisDokumen:d.jenis_dokumen,jenisDokumenLainnya:d.jenis_lainnya,nomorDokumen:d.nomor_dokumen,bu:d.bu,officeId:d.office_id,asalDokumen:d.office_asal||'',noteDokumen:d.catatan,notePerpindahanTerakhir:d.catatan_perpindahan_terakhir,statusTerakhir:d.status_terakhir,posisiSekarang:d.posisi_sekarang,perpindahanTerakhir:d.perpindahan_terakhir,revision:d.versi,namaPembuat:d.nama_pembuat,dibuatPada:d.dibuat_pada,jumlahPerpindahan:d.jumlah_perpindahan,history:[]};}
async function readEmployees(ids,rpc){
 if(!ids.length)return [];
 try{return await A.rpc(rpc,{p_ids:ids});}
 catch(err){if(err.code==='PGRST202')return null;throw err;}
}
async function withEmployeeNames(rows){
 const missingNames=rows.filter(row=>!Array.isArray(row.nama_karyawan));
 const incomplete=rows.filter(row=>!Array.isArray(row.nama_karyawan)||(row.nama_karyawan.length&&!Array.isArray(row.tanggal_karyawan)));
 const ids=documents=>[...new Set(documents.map(row=>row.id))];
 if(!incomplete.length)return rows;
 const snapshots=await readEmployees(ids(incomplete),'nama_karyawan_dokumen3586')
  ??await readEmployees(ids(missingNames),'nama_karyawan_dokumen3585')??[];
 const byId=new Map(snapshots.map(row=>[row.id,row]));
 return rows.map(row=>{
  const snapshot=byId.get(row.id);
  return snapshot?{...row,nama_karyawan:snapshot.nama_karyawan,tanggal_karyawan:snapshot.tanggal_karyawan??row.tanggal_karyawan}:row;
 });
}
async function mapResults(rows){return (await withEmployeeNames(rows)).map(map);}
function fields(f){return {nama_dokumen:f.namaDokumen,tanggal_masuk:f.tanggalMasuk,jenis_dokumen:f.jenisDokumen,jenis_lainnya:f.jenisDokumenLainnya,nomor_dokumen:f.nomorDokumen,bu:f.bu,office_id:A.administrator()?f.officeId:A.profile?.office_id,catatan:f.noteDokumen};}
const mapEvent=v=>({id:v.id,tanggalPerpindahan:v.tanggal_perpindahan,dari:v.nama_petugas,posisiSebelum:v.posisi_sebelum,kepada:v.tujuan,status:v.status,notePerpindahan:v.catatan,namaPetugas:v.nama_petugas,dicatatPada:v.dicatat_pada});
async function historyPage(id,page=1){const v=await A.rpc('halaman_riwayat',{p_jenis:'dokumen',p_id:id,p_halaman:page});return {history:v.data.map(mapEvent),historyTotal:v.total,historyPage:v.halaman,tanggalPerpindahanPertama:v.tanggal_pertama};}
async function get(id){const [doc,events]=await Promise.all([A.one('dokumen',id),historyPage(id)]);return {...map(doc),...events};}
g.TrackingDomain=Object.freeze({STATUS,FINAL,today,dayNumber,isFinal,holdDays,typeText,employeeFields,employeeLabels,employeePreview,filterDocuments});
g.TrackingStore=Object.freeze({
 historyPage,withEmployeeNames,
 async page(filter={},final=false,page=1){const v=await A.rpc(final?'halaman_dokumen_selesai32':'halaman_dokumen',{p_filter:{...filter,selesai:final},p_halaman:page});return {...v,data:await mapResults(v.data)};},
 async pdfList(filter={}){return mapResults(await A.rpc('dokumen_untuk_pdf',{p_filter:filter}));},
 async list(){return (await A.all('dokumen','*,catatan_perpindahan_terakhir',{},'dibuat_pada')).map(map).reverse();},get,
 async create(f){return map(await A.rpc('simpan_dokumen',{p_data:fields(f)},true));},
 async update(id,f){await A.rpc('simpan_dokumen',{p_id:id,p_versi:f.expectedRevision,p_data:fields(f)},true);return get(id);},
 async move(id,f){await A.rpc('catat_perpindahan_dokumen',{p_id:id,p_versi:f.expectedRevision,p_data:{tanggal_perpindahan:f.tanggalPerpindahan,tujuan:f.kepada,status:f.status,catatan:f.notePerpindahan}},true);return get(id);}
});
})(window);
