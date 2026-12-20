import {readFile,mkdir,writeFile} from 'node:fs/promises';
const [template,css,profiles,app,api]=await Promise.all(['web/index.html','web/style.css','web/voice-profiles.js','web/app.js','worker/api.js'].map(p=>readFile(p,'utf8')));
function patch(s,from,to){if(!s.includes(from))throw Error('Missing Pages build marker: '+from.slice(0,80));return s.replace(from,()=>to)}
let html=patch(template,'<style>\n/*STYLE*/\n</style>','<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'; style-src \'self\'; connect-src https://generativelanguage.googleapis.com; img-src \'self\' data:; object-src \'none\'; base-uri \'none\'; form-action \'none\'"><link rel="stylesheet" href="./style.css">');
html=patch(html,'<script>\n/*SCRIPT*/\n</script>','<script type="module" src="./app.js"></script>');
html=patch(html,'Private workspace','Browser-local workspace');
html=patch(html,'<label>Model<select id="model">','<label>Gemini API key<input id="pagesKey" type="password" autocomplete="off" spellcheck="false" placeholder="Enter your own API key"></label><p class="note">Get a key from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>. It is kept in this tab’s memory only and sent directly to Google. Use a dedicated, restricted key and never share it.</p><button type="button" id="forgetKey">Forget API key</button><label>Model<select id="model">');
html=patch(html,'Your key stays on the server. Chat history and preferences stay in this browser. Attachments are sent to Gemini during your request.','This GitHub Pages edition contacts Google Gemini directly. Your messages and attachments are sent to Google when you submit a request. Chat history and non-secret preferences stay in your browser. A new tab or reload requires entering the key again.');
let js=patch(app,"let prefs={","let pagesKey='';\nlet prefs={");
js=patch(js,"if(busy){controller?.abort();stopSpeak();return}t=t.trim();if(!t&&!pending.length)return;","if(busy){controller?.abort();stopSpeak();return}t=t.trim();if(!t&&!pending.length)return;if(!pagesKey){$('#input').value=t;hands=false;stopListen();openSettings();toast('Enter your own Gemini API key in Preferences.');return;}");
js=patch(js,"const r=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,model:prefs.model,search:prefs.search,nickname:prefs.nickname,history:context,message:user.text,attachments}),signal:controller.signal});","const signal=controller.signal;const r=await handleChat(new Request(location.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode,model:prefs.model,search:prefs.search,nickname:prefs.nickname,history:context,message:user.text,attachments})}),{GEMINI_API_KEY:pagesKey},(url,opts)=>fetch(url,{...opts,signal:AbortSignal.any([signal,opts.signal])}));if(signal.aborted)throw new DOMException('Request stopped','AbortError');");
js=patch(js,"function openSettings(){","function openSettings(){\n  $('#pagesKey').value=pagesKey;");
js=patch(js,"$('#saveSettings').onclick=()=>{prefs.model=","$('#forgetKey').onclick=()=>{pagesKey='';$('#pagesKey').value='';controller?.abort();toast('API key forgotten')};\n$('#saveSettings').onclick=()=>{pagesKey=$('#pagesKey').value.trim();$('#pagesKey').value='';prefs.model=");
js=patch(js,"$('#settings').addEventListener('close',()=>{if(!busy)stopSpeak()});","$('#settings').addEventListener('close',()=>{$('#pagesKey').value='';if(!busy)stopSpeak()});");
js=patch(js,"render();renderFiles();\n","render();renderFiles();\n"); // Preserve application initialization.
const browserApi=api.replace('Gemini API key is not configured on the server.','Enter your Gemini API key in Preferences.').replace('Gemini rejected the server API key.','Gemini rejected your API key.');
await mkdir('docs',{recursive:true});
await Promise.all([
  writeFile('docs/index.html',html),
  writeFile('docs/style.css',css),
  writeFile('docs/app.js',"import {handleChat} from './api.js';\n"+profiles+'\n'+js),
  writeFile('docs/api.js',browserApi),
  writeFile('docs/.nojekyll','')
]);
console.log('GitHub Pages built in docs/. No credential embedded.');
