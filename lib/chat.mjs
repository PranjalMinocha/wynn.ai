import { createHash } from 'node:crypto';
const SYSTEM = 'You are Wynn, a conversational virtual assistant project demo. Be helpful, concise and clear. You can explain, draft, brainstorm and answer questions. You have no browsing, device control, accounts or external tools. Do not claim to have taken actions or accessed live information. Acknowledge uncertainty. Prefer short plain-text replies suitable for reading aloud.';
const windows = new Map();
export function allow(req, now) {
 const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || 'unknown').split(',')[0];
 const key = createHash('sha256').update(ip).digest('hex');
 for (const [k,v] of windows) if(now-v.start>60_000)windows.delete(k);
 const entry=windows.get(key)||{start:now,count:0};entry.count++;windows.set(key,entry);
 if(windows.size>2000)windows.delete(windows.keys().next().value);
 return entry.count<=8;
}
export function validate(body) {
 if(!body||!Array.isArray(body.messages)||body.messages.length<1||body.messages.length>16)throw Error('Send between 1 and 16 conversation messages.');
 let total=0;const messages=body.messages.map(m=>{if(!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>2000)throw Error('Each message must be user or assistant text, up to 2,000 characters.');total+=m.content.length;return{role:m.role,content:m.content.trim()};});
 if(total>12000)throw Error('The conversation is too long. Start a new chat.');
 if(messages.at(-1).role!=='user')throw Error('The last message must be from you.');
 return messages;
}
export function createHandler({fetcher=fetch,env=process.env,now=Date.now,admit=allow}={}) {
 return async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
  const model=env.GROQ_MODEL||'openai/gpt-oss-20b';
  if(req.method==='GET')return res.status(200).json({configured:Boolean(env.GROQ_API_KEY),provider:'Groq',model});
  if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return res.status(405).json({error:'Use POST to send a message.'});}
  const origin=req.headers.origin;
  if(origin){try{if(new URL(origin).host!==req.headers.host)return res.status(403).json({error:'Send messages from the demo page.'});}catch{return res.status(403).json({error:'Invalid request origin.'});}}
  if(!String(req.headers['content-type']||'').startsWith('application/json'))return res.status(415).json({error:'Send JSON conversation data.'});
  let messages;try{const body=typeof req.body==='string'?JSON.parse(req.body):req.body;messages=validate(body);}catch(e){return res.status(400).json({error:e instanceof SyntaxError?'Invalid JSON.':e.message});}
  if(!env.GROQ_API_KEY)return res.status(503).json({error:'Live chat is not configured yet. Please try again later.'});
  if(!admit(req,now())){res.setHeader('Retry-After','60');return res.status(429).json({error:'Too many messages. Please wait a minute before trying again.'});}
  try{
   const upstream=await fetcher('https://api.groq.com/openai/v1/chat/completions',{method:'POST',signal:AbortSignal.timeout(20_000),headers:{Authorization:`Bearer ${env.GROQ_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({model,messages:[{role:'system',content:SYSTEM},...messages],max_completion_tokens:1024,reasoning_effort:'low',stream:false})});
   if(!upstream.ok){if(upstream.status===429){res.setHeader('Retry-After','60');return res.status(429).json({error:'The model’s free usage limit is currently reached. Please try again later.'});}return res.status(502).json({error:[401,403].includes(upstream.status)?'The model connection needs attention. Please try again later.':'The model service could not answer. Please retry shortly.'});}
   const data=await upstream.json(),reply=data.choices?.[0]?.message?.content;
   if(typeof reply!=='string'||!reply.trim())return res.status(502).json({error:'The model returned no reply. Please retry with a shorter question.'});
   return res.status(200).json({reply:reply.trim(),model,provider:'Groq'});
  }catch{return res.status(504).json({error:'The model did not respond in time. Please retry.'});}
 };
}
