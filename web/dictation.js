/* Microphone lifecycle is independent of browser speech-recognition services. */
(function(root){
'use strict';
function createDictation({onState,onText,onError,getMedia=()=>navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false}),Recorder=window.MediaRecorder,fetcher=fetch,encode=async blob=>{const bytes=new Uint8Array(await blob.arrayBuffer());let text='';for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(text);},schedule=setTimeout,unschedule=clearTimeout}={}){
 let state='idle',stream=null,recorder=null,parts=[],generation=0,timer=null,abort=null;
 const set=s=>{state=s;onState(s);};
 function release(){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;}
 function cancel(){generation++;if(timer)unschedule(timer);timer=null;abort?.abort();abort=null;if(recorder){recorder.onstop=null;if(recorder.state!=='inactive')recorder.stop();recorder=null;}parts=[];release();set('idle');}
 function finish(){if(state==='recording'&&recorder?.state!=='inactive')recorder.stop();}
 async function start(){
  if(state!=='idle')return;const id=++generation;set('permission');
  try{
   if(!Recorder)throw Error('Audio recording is unavailable in this browser. Please type your message.');
   timer=schedule(()=>{if(id!==generation)return;cancel();onError('Microphone permission timed out. Allow microphone access and retry, or type instead.');},20_000);
   const acquired=await getMedia();if(id!==generation){acquired.getTracks().forEach(t=>t.stop());return;}if(timer)unschedule(timer);stream=acquired;
   const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(m=>Recorder.isTypeSupported(m));
   recorder=new Recorder(stream,mime?{mimeType:mime,audioBitsPerSecond:64000}:{audioBitsPerSecond:64000});parts=[];
   recorder.ondataavailable=e=>{if(id===generation&&e.data.size)parts.push(e.data);};
   recorder.onerror=()=>{if(id!==generation)return;cancel();onError('The microphone recording failed. Please retry or type your message.');};
   recorder.onstop=async()=>{
    if(id!==generation)return;if(timer)unschedule(timer);timer=null;const actualMime=recorder.mimeType||mime||'audio/webm',blob=new Blob(parts,{type:actualMime});recorder=null;parts=[];release();set('transcribing');
    try{
     if(blob.size<32)throw Error('The recording was empty. Speak for a moment, then stop recording.');if(blob.size>2_000_000)throw Error('The recording is too large. Please record a shorter message.');
     const audio=await encode(blob);if(id!==generation)return;abort=new AbortController();timer=schedule(()=>abort?.abort(),25_000);
     const response=await fetcher('/api/transcribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({audio,mime:actualMime}),signal:abort.signal});const data=await response.json();if(id!==generation)return;if(!response.ok)throw Error(data.error||'Voice transcription failed. Please retry.');if(typeof data.text!=='string'||!data.text.trim())throw Error('No speech was recognized. Please retry.');onText(data.text);
    }catch(e){if(id===generation)onError(e.name==='AbortError'?'Voice transcription timed out. Please retry or type instead.':e.message);}finally{if(id===generation){if(timer)unschedule(timer);timer=null;abort=null;set('idle');}}
   };
   recorder.start();set('recording');timer=schedule(finish,30_000);
  }catch(e){if(id!==generation)return;cancel();onError(e.name==='NotAllowedError'?'Microphone permission was denied. Allow it in browser settings or type your message.':e.name==='NotFoundError'?'No microphone was found. You can type your message instead.':e.message||'The microphone could not start.');}
 }
 return {start,finish,cancel,get state(){return state;}};
}
if(typeof module!=='undefined')module.exports={createDictation};else root.WynnDictation={createDictation};
})(typeof window==='undefined'?globalThis:window);
