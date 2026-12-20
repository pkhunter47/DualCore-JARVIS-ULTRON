import test from 'node:test';import assert from 'node:assert/strict';import {handleChat,makeWorker} from '../worker/api.js';
const req=(body,origin='https://app.test')=>new Request('https://app.test/api/chat',{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)});
test('server rejects missing key and cross-origin posts',async()=>{assert.equal((await handleChat(req({message:'Hi'}),{})).status,503);assert.equal((await handleChat(req({message:'Hi'},'https://evil.test'),{GEMINI_API_KEY:'test'})).status,403)});
test('chat uses API key on server, supports persona attachment and grounding',async()=>{const mock=async(url,opt)=>{assert.match(url,/generativelanguage\.googleapis\.com/);assert.equal(opt.headers['x-goog-api-key'],'test');const b=JSON.parse(opt.body);assert.match(b.systemInstruction.parts[0].text,/ULTRON/);assert.equal(b.tools.length,1);assert.equal(b.contents[0].parts[2].inline_data.mime_type,'application/pdf');return Response.json({candidates:[{content:{parts:[{text:'answer'}]},groundingMetadata:{groundingChunks:[{web:{title:'Google',uri:'https://google.com'}}]}}]})};let r=await handleChat(req({mode:'ultron',message:'Analyze',search:true,attachments:[{name:'test.pdf',mime:'application/pdf',data:'YWJj'}]}),{GEMINI_API_KEY:'test'},mock);let j=await r.json();assert.equal(j.text,'answer');assert.equal(j.sources.length,1)});
test('reject incorrect file type and blank message',async()=>{assert.equal((await handleChat(req({message:' '}),{GEMINI_API_KEY:'test'})).status,400);assert.equal((await handleChat(req({message:'x',attachments:[{name:'x',mime:'text/html',data:'abc'}]}),{GEMINI_API_KEY:'test'})).status,400)});
test('search failure uses text fallback and flags it',async()=>{const mock=async(_,opt)=>JSON.parse(opt.body).tools?Response.json({error:{message:'Tool unavailable'}},{status:400}):Response.json({candidates:[{content:{parts:[{text:'answer'}]}}]});const r=await handleChat(req({message:'Hi',search:true}),{GEMINI_API_KEY:'test'},mock);assert.match((await r.json()).warning,/Search/);});
test('health gives configuration flag only',async()=>{let r=await makeWorker('test').fetch(new Request('https://app.test/api/health'),{GEMINI_API_KEY:'secret'});assert.deepEqual(await r.json(),{configured:true})});

import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const VP=vm.runInNewContext(readFileSync(new URL('../web/voice-profiles.js',import.meta.url),'utf8')+'\nVoiceProfiles');
const voice=(name,lang)=>({name,lang});
const available=[voice('Microsoft Sonia Online (Natural)','en-GB'),voice('Microsoft Guy Online (Natural)','en-US'),voice('Microsoft Ryan Online (Natural)','en-GB'),voice('Microsoft Jenny Online (Natural)','en-US'),voice('Microsoft Nabanita Online (Natural)','bn-BD')];
test('automatic persona voices prefer Ryan and Guy independently',()=>{
  assert.equal(VP.choose(available,'jarvis','en-GB').name,available[2].name);
  assert.equal(VP.choose(available,'ultron','en-US').name,available[1].name);
  assert.equal(VP.profile('jarvis').pitch,0.85);
  assert.equal(VP.profile('ultron').pitch,0.65);
});
test('a manual choice overrides only the requested voice; missing names fall back',()=>{
  assert.equal(VP.choose(available,'jarvis','en-GB',available[0].name).name,available[0].name);
  assert.equal(VP.choose(available,'ultron','en-US','Missing').name,available[1].name);
});
test('fallback voices and missing matching languages are handled',()=>{
  let fallback=[voice('Google UK English Male','en-GB'),voice('Microsoft David','en-US')];
  assert.equal(VP.choose(fallback,'jarvis','en-GB').name,fallback[0].name);
  assert.equal(VP.choose(fallback,'ultron','en-US').name,fallback[1].name);
  assert.equal(VP.choose([], 'jarvis','en-GB'),null);
  assert.equal(VP.choose(fallback,'jarvis','bn-BD'),null);
});
test('Bangla and Hindi output uses corresponding languages',()=>{
  assert.equal(VP.language('আপনি কেমন আছেন?','jarvis'),'bn-BD');
  assert.equal(VP.language('नमस्ते','ultron'),'hi-IN');
  assert.equal(VP.choose(available,'jarvis','bn-BD',available[2].name).name,available[4].name);
});
