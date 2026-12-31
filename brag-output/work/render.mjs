import {createRequire} from 'module';const {chromium}=createRequire('/Users/jn/Projects/CRF-Fleet-management/package.json')('@playwright/test');import fs from 'fs';
const [,,mode,...a]=process.argv;const b=await chromium.launch();
const mk=async()=>{const p=await b.newPage({viewport:{width:1920,height:1080}});p.on('pageerror',e=>console.log('ERR',e.message));await p.goto('http://localhost:3988/stage.html');await p.waitForLoadState('load');const i=await p.evaluate(()=>init());return [p,i]};
if(mode==='still'){const [p,i]=await mk();console.log(i);fs.mkdirSync('st',{recursive:true});for(const t of a){await p.evaluate(t=>seek(t),+t);await p.screenshot({path:`st/${t}.png`})}}
else{const N=660,k=5;fs.mkdirSync('fr',{recursive:true});await Promise.all([...Array(k)].map(async(_,w)=>{const [p]=await mk();for(let f=Math.floor(N*w/k);f<Math.floor(N*(w+1)/k);f++){await p.evaluate(t=>seek(t),f/30);await p.screenshot({path:`fr/${String(f).padStart(4,'0')}.png`})}}))}
await b.close();
