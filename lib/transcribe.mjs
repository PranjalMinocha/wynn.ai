import { allow } from './chat.mjs';
const TYPES={'audio/webm':'webm','audio/mp4':'mp4','audio/ogg':'ogg','audio/wav':'wav','audio/x-wav':'wav'};
export function decodeAudio(body){
 if(!body||typeof body.audio!=='string'||body.audio.length>2_800_000||!body.audio.length||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.audio))throw Error('Record a short audio message and retry.');
 const mime=String(body.mime||'').split(';')[0];if(!TYPES[mime])throw Error('Unsupported audio format. Please use a supported browser.');
 const bytes=Buffer.from(body.audio,'base64');if(bytes.length<32||bytes.length>2_000_000)throw Error('Audio must be under 2 MB. Please record a shorter message.');
 return {bytes,mime,extension:TYPES[mime]};
}
export function createTranscriber({fetcher=fetch,env=process.env,admit=allow,now=Date.now}={}){return async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'Use POST to transcribe audio.'});}
 if(req.headers.origin){try{if(new URL(req.headers.origin).host!==req.headers.host)throw Error();}catch{return res.status(403).json({error:'Record from the demo page.'});}}
 if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Send JSON audio data.'});
 let audio;try{audio=decodeAudio(typeof req.body==='string'?JSON.parse(req.body):req.body);}catch(e){return res.status(400).json({error:e instanceof SyntaxError?'Invalid audio request.':e.message});}
 if(!env.GROQ_API_KEY)return res.status(503).json({error:'Voice transcription is not configured yet.'});
 if(!admit(req,now())){res.setHeader('Retry-After','60');return res.status(429).json({error:'Please wait a minute before recording another message.'});}
 const form=new FormData();form.append('file',new File([audio.bytes],`recording.${audio.extension}`,{type:audio.mime}));form.append('model','whisper-large-v3-turbo');form.append('response_format','json');form.append('temperature','0');
 try{const response=await fetcher('https://api.groq.com/openai/v1/audio/transcriptions',{method:'POST',headers:{Authorization:`Bearer ${env.GROQ_API_KEY}`},body:form,signal:AbortSignal.timeout(20_000)});
  if(!response.ok)return res.status(response.status===429?429:502).json({error:response.status===429?'The voice service usage limit is reached. Please try later or type your message.':'The voice service could not transcribe this recording. Retry or type your message.'});
  const result=await response.json();if(typeof result.text!=='string'||!result.text.trim())return res.status(422).json({error:'No speech was recognized. Please record again or type your message.'});
  return res.status(200).json({text:result.text.trim().slice(0,2000)});
 }catch{return res.status(504).json({error:'Voice transcription timed out. Retry or type your message.'});}
};}
