/* Attendance transport. Original files are read locally. */
(function(g){
'use strict';
const A=g.Akses;
const interrupted=()=>Object.assign(new Error('Pemeriksaan dihentikan saat halaman atau akses berubah.'),{stale:true});
function reader(message,onProgress=()=>{}){
 let worker,settled=false,finish;
 const promise=new Promise((resolve,reject)=>{
  finish=(err,data)=>{if(settled)return;settled=true;worker?.terminate();err?reject(err):resolve(data);};
  try{
   worker=new Worker('absensi-worker.js?v=35.8.10');
   worker.onmessage=e=>{const m=e.data;if(m.type==='progress')onProgress(m.message);else if(m.type==='result')finish(null,m.result);else if(m.type==='error')finish(new Error(m.message));};
   worker.onerror=()=>finish(new Error('Pembaca Excel belum dapat dimuat. Periksa berkas Portal GA 35.8.10.'));
   worker.onmessageerror=()=>finish(new Error('Hasil pembacaan Excel tidak dapat diterima.'));
   worker.postMessage(message);
  }catch(e){finish(new Error('Pembaca Excel belum tersedia di browser ini. Gunakan browser terbaru melalui HTTPS.'));}
 });
 return {promise,cancel:()=>finish(interrupted())};
}
const openPeriod=(office,month)=>A.rpc('absensi3584_buka',{p_office:office,p_bulan:month+'-01'});
async function updatePeriod(office,month,active,mutate){
 const check=()=>{if(!active())throw interrupted();};
 for(let attempt=0;attempt<3;attempt++){
  check();
  const previous=await openPeriod(office,month);
  check();
  const data=await mutate(previous.data);
  check();
  try{
   const updated=await A.rpc('absensi3584_simpan',{p_office:office,p_bulan:month+'-01',p_revision:previous.revision,p_data:data},true);
   check();
   return updated;
  }catch(err){
   if(err.code!=='PT409'||attempt===2)throw err;
  }
 }
}
const calendar=(office,month)=>A.rpc('absensi358_halaman',{p_office:office,p_bulan:month+'-01',p_filter:'semua',p_q:'',p_halaman:0});
const reviews=(office,month)=>A.rpc('absensi3589_buka_tinjauan',{p_office:office,p_bulan:month+'-01'});
const markReview=(office,date,nik,fingerprint)=>A.rpc('absensi3589_catat_tinjauan',{p_office:office,p_tgl:date,p_nik:nik,p_sidik:fingerprint},true);
const codes=(office,month)=>A.rpc('absensi35810_buka_kode',{p_office:office,p_bulan:month+'-01'});
const codeHistory=(office,date,nik)=>A.rpc('absensi35810_riwayat_kode',{p_office:office,p_tgl:date,p_nik:nik});
const changeCode=(office,date,nik,code,version,rosterCode)=>A.rpc('absensi35810_ubah_kode',{
 p_office:office,p_tgl:date,p_nik:nik,p_kode:code,p_versi:version,p_kode_roster:rosterCode
},true);
g.AbsensiStore=Object.freeze({reader,openPeriod,updatePeriod,calendar,reviews,markReview,codes,codeHistory,changeCode});
})(window);
