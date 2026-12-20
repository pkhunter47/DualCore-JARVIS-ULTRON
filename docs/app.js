import {handleChat} from './api.js';
'use strict';
// Browser-native voice selection. No external TTS credentials or services are required by the app.
const VoiceProfiles = (() => {
  const profiles = {
    jarvis: { lang: 'en-GB', pitch: 0.85, rate: 1.0, names: [
      /microsoft.*ryan.*natural/i, /\bryan\b/i, /google uk english male/i,
      /\b(george|daniel|oliver|james|arthur)\b/i, /\bmale\b/i
    ] },
    ultron: { lang: 'en-US', pitch: 0.65, rate: 0.90, names: [
      /microsoft.*guy.*natural/i, /\b(christopher|davis|eric)\b.*natural/i,
      /\bguy\b/i, /\b(david|mark|alex|christopher|davis|eric|fred)\b/i, /\bmale\b/i
    ] }
  };
  const profile = mode => profiles[mode] || profiles.jarvis;
  const normalize = lang => String(lang || '').toLowerCase().replace(/_/g, '-');
  const base = lang => normalize(lang).split('-')[0];
  const language = (text, mode) => {
    const bn = (text.match(/[\u0980-\u09ff]/g) || []).length;
    const hi = (text.match(/[\u0900-\u097f]/g) || []).length;
    if (bn || hi) return bn >= hi ? 'bn-BD' : 'hi-IN';
    return profile(mode).lang;
  };
  function choose(voices, mode, lang, override = '') {
    const p = profile(mode), list = Array.from(voices || []);
    const matching = list.filter(v => base(v.lang) === base(lang));
    const manual = matching.find(v => v.name === override);
    if (manual) return manual;
    if (!matching.length) return null;
    const exact = matching.filter(v => normalize(v.lang) === normalize(lang));
    if (base(lang) === 'en') {
      for (const pool of [exact, matching]) {
        for (const pattern of p.names) {
          const v = pool.find(voice => pattern.test(voice.name));
          if (v) return v;
        }
      }
    }
    return exact.find(v => /natural|neural/i.test(v.name))
      || exact[0] || matching.find(v => /natural|neural/i.test(v.name)) || matching[0];
  }
  return { profile, language, choose };
})();


'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem('dualcore:'+k))??d}catch{return d}};
const write=(k,v)=>{try{localStorage.setItem('dualcore:'+k,JSON.stringify(v));return true}catch{toast('Browser storage is full. Export the chat to keep it.');return false}};
let pagesKey='';
let prefs={model:'gemini-flash-latest',lang:'en-US',nickname:'',search:true,speak:true,...read('prefs',{})};
let chats=read('chats',[]),tasks=read('tasks',[]),mode=read('mode','jarvis'),active=read('active',null),pending=[],busy=false,hands=false,recognition=null,listening=false,speaking=false,stoppedSpeech=null,controller=null;
if(!['jarvis','ultron'].includes(mode))mode='jarvis';if(!Array.isArray(chats))chats=[];if(!Array.isArray(tasks))tasks=[];
if(!prefs.voices || typeof prefs.voices!=='object' || Array.isArray(prefs.voices))prefs.voices={jarvis:'',ultron:''};
for(const persona of ['jarvis','ultron'])if(typeof prefs.voices[persona]!=='string')prefs.voices[persona]='';
// Old single-voice overrides are deliberately reset to independent automatic profiles.
delete prefs.voice;
const id=()=>crypto.randomUUID(), current=()=>chats.find(c=>c.id===active&&c.mode===mode);
let timer;
function toast(s){$('#toast').textContent=s;$('#toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('#toast').hidden=true,3800)}
function status(s){$('#status').textContent=s;const o=$('.orb');if(o)o.dataset.state=s}
function save(){write('chats',chats);write('active',active);write('mode',mode)}
function sync(){document.body.dataset.mode=mode;$('#activeName').textContent=mode.toUpperCase();$('#desc').textContent=mode==='jarvis'?'Calm, capable and at your service':'Direct, decisive and analytical';$('#input').placeholder='Ask '+mode.toUpperCase()+' anything...';$('#mobileMode').value=mode;$$('.mode-picker button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));$('#search').setAttribute('aria-pressed',prefs.search);$('#voice').setAttribute('aria-pressed',prefs.speak);$('#voice').innerHTML=prefs.speak?'◖)) <span>Voice on</span>':'◖× <span>Voice off</span>';$('#hands').setAttribute('aria-pressed',hands);$('#mic').setAttribute('aria-pressed',listening);$('#send').innerHTML=busy?'Stop':'Send <span>↑</span>';$('#taskCount').textContent=tasks.filter(t=>!t.done).length}
function changeMode(m){if(busy){toast('Stop the current request before switching.');return}stopSpeak();stopListen();hands=false;mode=m;active=chats.find(c=>c.mode===m)?.id??null;pending=[];save();render();renderFiles()}
function newChat(){if(busy){toast('Stop the current request first.');return}active=null;pending=[];save();render();renderFiles();$('#input').focus()}
function renderHistory(){let list=$('#chats');list.replaceChildren();chats.filter(c=>c.mode===mode).forEach(c=>{const b=document.createElement('button');b.textContent=c.title||'New conversation';b.className=c.id===active?'active':'';b.onclick=()=>{if(busy)return toast('Stop the current request first.');active=c.id;save();render()};list.append(b)})}
function empty(){const el=document.createElement('div');el.className='empty';el.innerHTML='<button class="orb" aria-label="Tap to talk"><i></i><i></i><i></i><b></b></button><h1></h1><p></p><div class="suggestions"></div>';el.querySelector('.orb').onclick=toggleMic;el.querySelector('h1').textContent=mode==='jarvis'?'At your service.':'Systems online.';el.querySelector('p').textContent=mode==='jarvis'?'What shall we work on today? Speak or type anything.':'Give me a problem. I will help you solve it.';[['Research','Find recent papers and cite verified links'],['Plan','Build a practical plan for my next project'],['Write','Draft a professional email for me'],['Analyze','Help me understand a document or dataset']].forEach(([cat,q])=>{const b=document.createElement('button'),sp=document.createElement('span');sp.textContent=cat;b.append(sp,document.createTextNode(q));b.onclick=()=>{$('#input').value=q;$('#input').focus()};el.querySelector('.suggestions').append(b)});return el}
function safeURL(u){try{const x=new URL(u);return ['https:','http:'].includes(x.protocol)?x.href:null}catch{return null}}
function linkText(el,t){const re=/https?:\/\/[^\s<>"']+/g;let at=0;for(const m of t.matchAll(re)){el.append(document.createTextNode(t.slice(at,m.index)));const u=m[0].replace(/[),.;!?]+$/,'');const href=safeURL(u);if(href){const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=u;el.append(a,document.createTextNode(m[0].slice(u.length)))}else el.append(document.createTextNode(m[0]));at=m.index+m[0].length}el.append(document.createTextNode(t.slice(at)))}
function format(el,t){const chunks=t.split(/(```[\s\S]*?```)/g);for(const c of chunks){if(c.startsWith('```')){const pre=document.createElement('pre'),code=document.createElement('code');code.textContent=c.replace(/^```[^\n]*\n?/,'').replace(/```$/,'');pre.append(code);el.append(pre)}else{for(const x of c.split(/(\*\*[^*\n]+\*\*)/g)){if(x.startsWith('**')&&x.endsWith('**')){const b=document.createElement('strong');linkText(b,x.slice(2,-2));el.append(b)}else linkText(el,x)}}}}
function download(name,data,type='text/plain'){const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function action(parent,label,cb){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=cb;parent.append(b)}
function drawMessage(m){const root=document.createElement('article');root.className='message '+m.role;const who=document.createElement('div');who.className='who';who.textContent=m.role==='user'?'YOU':mode.toUpperCase();const bubble=document.createElement('div');bubble.className='bubble'+(m.error?' error':'');if(m.role==='model')format(bubble,m.text);else bubble.textContent=m.text;if(m.files?.length){const f=document.createElement('div');f.className='note';f.textContent='Attached: '+m.files.join(', ');bubble.append(f)}root.append(who,bubble);
if(m.role==='model'&&!m.error&&!m.pending){if(m.sources?.length){const s=document.createElement('div');s.className='sources';m.sources.forEach(x=>{const u=safeURL(x.url);if(!u)return;const a=document.createElement('a');a.href=u;a.rel='noopener noreferrer';a.target='_blank';a.textContent=x.title||'Source';s.append(a)});root.append(s)}const a=document.createElement('div');a.className='actions';action(a,'Copy',async()=>{try{await navigator.clipboard.writeText(m.text);toast('Copied')}catch{toast('Copy unavailable')}});action(a,'Read aloud',()=>speaking?stopSpeak():speak(m.text,true));action(a,'Download',()=>download(mode+'-answer.md',m.text,'text/markdown'));action(a,'Add to tasks',()=>{addTask(m.text.slice(0,400));toast('Added to your tasks')});root.append(a)}return root}
function render(){sync();renderHistory();const log=$('#log');log.replaceChildren();let c=current();if(!c?.messages.length)log.append(empty());else c.messages.forEach(m=>log.append(drawMessage(m)));log.scrollTop=log.scrollHeight}
function renderFiles(){const wrap=$('#attachments');wrap.replaceChildren();pending.forEach((file,i)=>{const d=document.createElement('div');d.className='file-chip';d.textContent=file.name+' · '+Math.ceil(file.size/1024)+' KB';action(d,'×',()=>{pending.splice(i,1);renderFiles()});wrap.append(d)})}
const textExt=/\.(txt|md|csv|json|py|js|jsx|ts|tsx|html|css|tex|bib|xml|log|sql|yaml|yml|r|ipynb)$/i;
const mimetypes={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4'};
function b64(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(',')[1]);r.onerror=reject;r.readAsDataURL(file)})}
// Extract plain text from Office Open XML ZIPs locally. No macros or scripts are executed.
async function officeText(file){const bytes=new Uint8Array(await file.arrayBuffer()),v=new DataView(bytes.buffer);let end=-1;for(let k=bytes.length-22;k>=Math.max(0,bytes.length-65557);k--){if(v.getUint32(k,true)===0x06054b50){end=k;break}}if(end<0)throw Error('Invalid Office file');let p=v.getUint32(end+16,true),count=v.getUint16(end+10,true),out=[];const decoder=new TextDecoder();for(let i=0;i<count;i++){if(p+46>bytes.length||v.getUint32(p,true)!==0x02014b50)throw Error('Invalid ZIP directory');const method=v.getUint16(p+10,true),compressed=v.getUint32(p+20,true),size=v.getUint32(p+24,true),n=v.getUint16(p+28,true),x=v.getUint16(p+30,true),comment=v.getUint16(p+32,true),offset=v.getUint32(p+42,true),name=decoder.decode(bytes.slice(p+46,p+46+n));p+=46+n+x+comment;if(!(/^word\/document\.xml$|^word\/(header|footer)\d+\.xml$|^xl\/sharedStrings\.xml$|^xl\/worksheets\/sheet\d+\.xml$/.test(name)))continue;if(size>3000000||offset+30>bytes.length)throw Error('Office document is too large');const start=offset+30+v.getUint16(offset+26,true)+v.getUint16(offset+28,true);const data=bytes.slice(start,start+compressed);const raw=method===0?decoder.decode(data):method===8?await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text():'';const doc=new DOMParser().parseFromString(raw,'application/xml');if(doc.querySelector('parsererror'))continue;if(name.startsWith('word/'))out.push([...doc.getElementsByTagNameNS('*','p')].map(n=>[...n.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('')).join('\n'));else out.push(name+'\n'+doc.documentElement.textContent);if(out.join('\n').length>400000)break}if(!out.length)throw Error('No readable text in Office file');return out.join('\n').slice(0,400000)}
async function filePart(file){let ext=file.name.split('.').pop().toLowerCase();if(textExt.test(file.name))return {name:file.name,text:(await file.text()).slice(0,400000)};if(['docx','xlsx'].includes(ext))return {name:file.name,text:await officeText(file)};let mime=mimetypes[ext];if(!mime)throw Error('Unsupported attachment: '+file.name);return {name:file.name,mime,data:await b64(file)}}
function stopSpeak(){
  const finish=stoppedSpeech;
  if(finish)finish();
  if('speechSynthesis'in window)speechSynthesis.cancel();
}
function speak(text,force=false,options={}){
  return new Promise(resolve=>{
    if(!prefs.speak&&!force)return resolve();
    if(!('speechSynthesis'in window)){if(force)toast('Speech synthesis is unavailable in this browser.');return resolve()}
    stopSpeak();
    const persona=options.persona||mode, profile=VoiceProfiles.profile(persona);
    const clean=text.replace(/\x60\x60\x60[\s\S]*?\x60\x60\x60/g,'Code is on screen.').replace(/https?:\/\/\S+/g,'link').replace(/[*#_\x60]/g,'').replace(/\s+/g,' ').trim();
    if(!clean)return resolve();
    const lang=VoiceProfiles.language(clean,persona);
    const voice=VoiceProfiles.choose(speechSynthesis.getVoices(),persona,lang,options.voice??prefs.voices[persona]);
    const chunks=clean.match(/.{1,190}(?:\s|$)|.{1,190}/gs)||[];
    let i=0,done=false;
    speaking=true;status('Speaking');
    const finish=()=>{
      if(done)return;
      done=true;
      if(stoppedSpeech===finish){speaking=false;stoppedSpeech=null;if(!busy&&!listening)status('Ready')}
      resolve();
    };
    stoppedSpeech=finish;
    const next=()=>{
      if(done||stoppedSpeech!==finish)return;
      if(i>=chunks.length)return finish();
      const u=new SpeechSynthesisUtterance(chunks[i++]);
      u.lang=voice?.lang||lang;
      if(voice)u.voice=voice;
      u.pitch=profile.pitch;u.rate=profile.rate;
      u.onend=next;u.onerror=e=>{if(!done&&!['canceled','interrupted'].includes(e.error))toast('Voice playback failed. Try another voice in Preferences.');finish()};
      try{speechSynthesis.speak(u)}catch(e){toast('Voice playback unavailable. Try another voice in Preferences.');finish()}
    };
    next();
  });
}
function stopListen(){if(recognition){recognition.onend=null;try{recognition.abort()}catch{}}listening=false;sync()}
function listen(){const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){hands=false;sync();toast('Speech input is supported in compatible browsers such as Chrome or Edge.');return}if(busy||listening)return;stopSpeak();recognition=new SR();recognition.lang=prefs.lang;recognition.interimResults=true;let final='',failed=false;recognition.onstart=()=>{listening=true;status('Listening');sync()};recognition.onresult=e=>{let t='';for(let r of e.results)t+=r[0].transcript;$('#input').value=t;if(e.results[e.results.length-1].isFinal)final=t};recognition.onerror=e=>{hands=false;failed=true;toast('Microphone: '+e.error)};recognition.onend=()=>{listening=false;sync();status('Ready');if(final.trim())send(final);else if(hands&&!failed)setTimeout(listen,350)};try{recognition.start()}catch(e){toast('Could not start microphone')}}
function toggleMic(){if(listening){hands=false;stopListen();status('Ready')}else if(speaking){stopSpeak();status('Ready')}else listen()}
async function send(t){if(busy){controller?.abort();stopSpeak();return}t=t.trim();if(!t&&!pending.length)return;if(!pagesKey){$('#input').value=t;hands=false;stopListen();openSettings();toast('Enter your own Gemini API key in Preferences.');return;}stopSpeak();stopListen();busy=true;sync();status('Thinking');let c=current();if(!c){c={id:id(),mode,title:t.slice(0,55)||pending[0].name,messages:[]};chats.unshift(c);active=c.id}const files=pending.slice();const user={role:'user',text:t||'Analyze these attachments.',files:files.map(f=>f.name)};const context=c.messages.filter(m=>!m.error&&!m.pending).slice(-30).map(m=>({role:m.role,text:m.text+(m.files?.length?'\n[Previously attached: '+m.files.join(', ')+']':'' )}));c.messages.push(user);const reply={role:'model',text:'Thinking…',pending:true};c.messages.push(reply);$('#input').value='';pending=[];renderFiles();render();status('Thinking');controller=new AbortController();try{const attachments=await Promise.all(files.map(filePart));const signal=controller.signal;const r=await handleChat(new Request(location.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,model:prefs.model,search:prefs.search,nickname:prefs.nickname,history:context,message:user.text,attachments})}),{GEMINI_API_KEY:pagesKey},(url,opts)=>fetch(url,{...opts,signal:AbortSignal.any([signal,opts.signal])}));if(signal.aborted)throw new DOMException('Request stopped','AbortError');const j=await r.json();if(!r.ok)throw Error(j.error||'Request failed');reply.text=j.text;reply.sources=j.sources;if(j.warning)toast(j.warning);delete reply.pending;save();render();if(prefs.speak)await speak(reply.text)}catch(e){reply.text=e.name==='AbortError'?'Request stopped.':e.message;reply.error=true;delete reply.pending;save();render()}finally{busy=false;controller=null;status('Ready');sync();if(hands)setTimeout(listen,400)}}
function addTask(text){if(!text.trim())return;tasks.unshift({id:id(),text:text.trim(),done:false});write('tasks',tasks);renderTasks();sync()}
function renderTasks(){const l=$('#taskList');l.replaceChildren();for(const t of tasks){const li=document.createElement('li'),c=document.createElement('input'),s=document.createElement('span');c.type='checkbox';c.checked=t.done;c.setAttribute('aria-label','Mark task complete');c.onchange=()=>{t.done=c.checked;write('tasks',tasks);renderTasks();sync()};s.textContent=t.text;li.className=t.done?'done':'';li.append(c,s);action(li,'Delete',()=>{tasks=tasks.filter(x=>x.id!==t.id);write('tasks',tasks);renderTasks();sync()});l.append(li)}}
function refreshVoiceOptions(preserve=false){
  const voices='speechSynthesis'in window?speechSynthesis.getVoices():[];
  for(const persona of ['jarvis','ultron']){
    const select=$('#'+persona+'Voice'), selected=preserve?select.value:prefs.voices[persona];
    const preferred=VoiceProfiles.choose(voices,persona,VoiceProfiles.profile(persona).lang);
    select.replaceChildren(new Option(preferred?'Automatic — '+preferred.name:'Automatic — '+(persona==='jarvis'?'British English':'American English'),''));
    for(const voice of voices)select.add(new Option(voice.name+' ('+voice.lang+')',voice.name));
    if(selected&&!voices.some(voice=>voice.name===selected))select.add(new Option(selected+' (unavailable on this device)',selected));
    select.value=selected||'';
  }
}
function openSettings(){
  $('#pagesKey').value=pagesKey;
  $('#model').value=prefs.model;$('#language').value=prefs.lang;$('#nickname').value=prefs.nickname;
  refreshVoiceOptions();
  $('#settings').showModal();
}
function previewVoice(persona){
  if(busy)return toast('Stop the current request before testing a voice.');
  hands=false;stopListen();sync();
  const sample=persona==='jarvis'?'Good evening, sir. All systems are operational. How may I assist you?':'Systems online. I am ready. Tell me what you need, and I will find a solution.';
  speak(sample,true,{persona,voice:$('#'+persona+'Voice').value});
}
$('#testJarvisVoice').onclick=()=>previewVoice('jarvis');
$('#testUltronVoice').onclick=()=>previewVoice('ultron');
$('#settings').addEventListener('close',()=>{$('#pagesKey').value='';if(!busy)stopSpeak()});
if('speechSynthesis'in window){
  speechSynthesis.getVoices();
  speechSynthesis.addEventListener('voiceschanged',()=>{if($('#settings').open)refreshVoiceOptions(true)});
}
$$('.mode-picker button').forEach(b=>b.onclick=()=>changeMode(b.dataset.mode));$('#mobileMode').onchange=e=>changeMode(e.target.value);$('#new').onclick=$('#mobileNew').onclick=newChat;$('#settingsBtn').onclick=$('#mobileSettings').onclick=openSettings;$('#tasksBtn').onclick=$('#mobileTasks').onclick=()=>{renderTasks();$('#tasks').showModal()};$$('[data-close]').forEach(b=>b.onclick=()=>$('#'+b.dataset.close).close());$('#forgetKey').onclick=()=>{pagesKey='';$('#pagesKey').value='';controller?.abort();toast('API key forgotten')};
$('#saveSettings').onclick=()=>{pagesKey=$('#pagesKey').value.trim();$('#pagesKey').value='';prefs.model=$('#model').value;prefs.lang=$('#language').value;prefs.voices={jarvis:$('#jarvisVoice').value,ultron:$('#ultronVoice').value};prefs.nickname=$('#nickname').value;write('prefs',prefs);$('#settings').close();toast('Preferences saved')};$('#clearChats').onclick=()=>{if(!busy&&confirm('Delete all conversations in this browser?')){chats=[];active=null;save();render()}};$('#voice').onclick=()=>{prefs.speak=!prefs.speak;if(!prefs.speak)stopSpeak();write('prefs',prefs);sync()};$('#search').onclick=()=>{prefs.search=!prefs.search;write('prefs',prefs);sync()};$('#hands').onclick=()=>{hands=!hands;if(hands)listen();else{stopListen();status('Ready')}sync()};$('#mic').onclick=toggleMic;$('#attach').onclick=()=>$('#files').click();$('#files').onchange=e=>{for(const file of e.target.files){if(pending.length>=5){toast('Maximum five attachments per request.');break}if(file.size>8*1024*1024||pending.reduce((s,f)=>s+f.size,0)+file.size>10*1024*1024){toast('Maximum 8 MB per file, 10 MB total.');continue}pending.push(file)}e.target.value='';renderFiles()};$('#composer').onsubmit=e=>{e.preventDefault();send($('#input').value)};$('#input').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();send($('#input').value)}};$('#input').oninput=e=>{e.target.style.height='auto';e.target.style.height=Math.min(e.target.scrollHeight,170)+'px'};$('#taskForm').onsubmit=e=>{e.preventDefault();addTask($('#taskInput').value);$('#taskInput').value=''};$('#export').onclick=()=>{const c=current();if(!c)return toast('No conversation to export.');download(mode+'-chat.md',c.messages.filter(m=>!m.pending).map(m=>'## '+m.role+'\n\n'+m.text+(m.sources?.length?'\n\nSources:\n'+m.sources.map(s=>'- '+s.title+': '+s.url).join('\n'):'')).join('\n\n'),'text/markdown')};window.addEventListener('beforeunload',()=>stopSpeak());render();renderFiles();

