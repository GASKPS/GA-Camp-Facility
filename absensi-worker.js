/* Local worker: the original files never go to Supabase. */
'use strict';
importScripts('vendor/xlsx.full.min.js','absensi-domain.js?v=35.8.1');
let running=false;
self.onmessage=async e=>{
 if(running)return;
 running=true;
 try{
  if(e.data.action==='template'){
   const wb=self.AbsensiDomain.template(e.data.kind,e.data.month,self.XLSX);
   const bytes=self.XLSX.write(wb,{bookType:'xlsx',type:'array'});
   self.postMessage({type:'result',result:bytes},[bytes]);return;
  }
  const result=await self.AbsensiDomain.inspect(e.data.files,e.data.settings,self.XLSX,message=>self.postMessage({type:'progress',message}));
  self.postMessage({type:'result',result});
 }catch(err){self.postMessage({type:'error',message:err.message||'File belum dapat diproses.'});}
 finally{running=false;}
};
