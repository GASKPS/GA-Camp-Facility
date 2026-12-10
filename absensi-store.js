/* Attendance transport. Idempotent chunks; no polling, automatic retries or raw-file uploads. */
(function(g){
'use strict';
const A=g.Akses,chunkSize=400;
const interrupted=()=>Object.assign(new Error('Pemeriksaan dihentikan saat halaman atau akses berubah.'),{stale:true});
function reader(message,onProgress=()=>{}){
 let worker,settled=false,finish;
 const promise=new Promise((resolve,reject)=>{
  finish=(err,data)=>{if(settled)return;settled=true;worker?.terminate();err?reject(err):resolve(data);};
  try{
   worker=new Worker('absensi-worker.js?v=35.8');
   worker.onmessage=e=>{const m=e.data;if(m.type==='progress')onProgress(m.message);else if(m.type==='result')finish(null,m.result);else if(m.type==='error')finish(new Error(m.message));};
   worker.onerror=()=>finish(new Error('Pembaca Excel belum dapat dimuat. Periksa semua file Portal GA 35.8.'));
   worker.onmessageerror=()=>finish(new Error('Hasil pembacaan Excel tidak dapat diterima.'));
   worker.postMessage(message);
  }catch(e){finish(new Error('Pembaca Excel belum tersedia di browser ini. Gunakan browser terbaru melalui HTTPS.'));}
 });
 return {promise,cancel:()=>finish(interrupted())};
}
function createJob(office,settings,rows){
 if(!g.crypto?.randomUUID)throw new Error('Buka Portal GA melalui koneksi HTTPS.');
 return {id:g.crypto.randomUUID(),office,settings,rows};
}
async function send(job,active,onProgress=()=>{}){
 const {id,office,settings:s,rows}=job;
 const call=async(name,args)=>{if(!active())throw interrupted();const r=await A.rpc(name,args,true);if(!active())throw interrupted();return r;};
 onProgress('Memeriksa status penyimpanan…');
 let status=await call('absensi358_status',{p_id:id});
 if(status?.status==='published')return status;
 if(status?.status==='belum')status=await call('absensi358_mulai',{p_office:office,p_id:id,p_mulai:s.from,p_sampai:s.to,p_batas_d:s.batasD,p_batas_n:s.batasN,p_jumlah:rows.length});
 if(status?.status==='published')return status;
 if(status?.status!=='staging')throw new Error('Status kiriman belum dapat dipastikan.');
 const parts=Math.ceil(rows.length/chunkSize),sent=new Set(status.bagian||[]);
 for(let i=1;i<=parts;i++){
  if(sent.has(i))continue;
  onProgress('Menyimpan bagian '+i+' dari '+parts+'…');
  status=await call('absensi358_isi',{p_id:id,p_no:i,p_data:rows.slice((i-1)*chunkSize,i*chunkSize)});
  if(status?.status==='published')return status;
  if(status?.status!=='staging')throw new Error('Status bagian belum dapat dipastikan.');
 }
 onProgress('Menerbitkan kalender dan riwayat…');
 status=await call('absensi358_terbitkan',{p_id:id});
 if(status?.status!=='published')throw new Error('Hasil belum dikonfirmasi. Periksa penyimpanan.');
 return status;
}
const calendar=(office,month,filter,q,page)=>A.rpc('absensi358_halaman',{p_office:office,p_bulan:month+'-01',p_filter:filter,p_q:q,p_halaman:page});
const history=(employee,month,filter,page)=>A.rpc('absensi358_riwayat',{p_karyawan:employee,p_bulan:month?month+'-01':null,p_filter:filter,p_halaman:page});
const save=(office,nik,row)=>A.rpc('absensi358_simpan',{p_office:office,p_nik:nik,p_tgl:row.tgl,p_sumber:row.sumber_id},true);
g.AbsensiStore=Object.freeze({reader,createJob,send,calendar,history,save});
})(window);
