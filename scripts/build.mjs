import {readFile,mkdir,writeFile,copyFile} from 'node:fs/promises';
const read=p=>readFile(p,'utf8');
const [template,css,profiles,script,api]=await Promise.all(['web/index.html','web/style.css','web/voice-profiles.js','web/app.js','worker/api.js'].map(read));
const html=template.replace('/*STYLE*/',()=>css).replace('/*SCRIPT*/',()=>(profiles+'\n'+script).replace(/<\/script/gi,'<\\/script'));
await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});
await writeFile('dist/server/index.js',api+'\nexport default makeWorker('+JSON.stringify(html)+');\n');
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
console.log('Worker built.');
