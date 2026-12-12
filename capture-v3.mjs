import {spawn} from 'node:child_process';
import {writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {connect} from './tests/socket.mjs';
import assert from 'node:assert/strict';
import {chromePath} from './chrome-path.mjs';
const deadline=setTimeout(()=>{console.error('Chrome acceptance exceeded 110 seconds');process.exit(1);},110000);
const child=spawn(chromePath(),[
  ...(process.platform==='linux'?['--no-sandbox']:[]),
  '--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
  '--remote-debugging-port=9341','--user-data-dir='+mkdtempSync(tmpdir()+'/radar-v3-'),'about:blank'
],{windowsHide:true,stdio:'ignore'});
let targets;
for(let i=0;i<60;i++){
  try{targets=await(await fetch('http://127.0.0.1:9341/json')).json();break;}
  catch{await new Promise(r=>setTimeout(r,250));}
}
const version=await(await fetch('http://127.0.0.1:9341/json/version')).json();
let seq=0;const pending=new Map();
const ws=await connect(version.webSocketDebuggerUrl,e=>{const m=JSON.parse(e.data);if(m.id){pending.get(m.id)?.(m);pending.delete(m.id);}});
let sessionId;
const call=(method,params={})=>new Promise((res,rej)=>{const id=++seq;pending.set(id,m=>m.error?rej(Error(JSON.stringify(m.error))):res(m.result));ws.send(JSON.stringify({id,method,params,sessionId}));});
const evaluate=expression=>call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
async function check(expression,message){
  const result=await evaluate(expression);
  assert.equal(result.result?.value,true,message+' '+JSON.stringify(result.exceptionDetails||''));
}
try{
  const target=await call('Target.createTarget',{url:'about:blank'});
  sessionId=(await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
  await call('Page.enable');
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1200,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:pathToFileURL(resolve('output/dashboard/index.html')).href});
  let state;
  for(let i=0;i<100;i++){
    await new Promise(r=>setTimeout(r,500));
    state=await evaluate('document.getElementById("check")?.textContent');
    if(state.result.value?.startsWith('✓'))break;
  }
  if(!state.result.value?.startsWith('✓'))throw Error(JSON.stringify(state));
  await check('RadarUI.compareRows(RECALCULATED.rows,rows)','browser point and interval agreement');
  await check('!RadarUI.compareRows(RECALCULATED.rows,rows.map((p,i)=>i? p:{...p,implied_value_usd:p.implied_value_usd+1}))','self-check detects corruption');
  await check('document.querySelectorAll(".forest svg g").length===15','fifteen forest intervals');
  for(const id of ['category','chain','watch']){
    await evaluate(`document.getElementById('${id}').selectedIndex=1;document.getElementById('${id}').dispatchEvent(new Event('input'))`);
    const predicate=id==='category'?"p.category===document.getElementById('category').value":id==='chain'?"p.chains.includes(document.getElementById('chain').value)":"p.watch===(document.getElementById('watch').value==='Watchlist')";
    await check(`shown.length===rows.filter(p=>${predicate}).length && shown.every(p=>${predicate})`,id+' exact filter');
    await evaluate(`document.getElementById('${id}').value='';document.getElementById('${id}').dispatchEvent(new Event('input'))`);
  }
  await evaluate("document.querySelectorAll('th')[9].click()");
  await check('shown.every((p,i)=>!i||shown[i-1].farm.per_hour>=p.farm.per_hour)','column sorting');
  await evaluate("document.getElementById('capital').value='10000';document.getElementById('capital').dispatchEvent(new Event('input'))");
  await check('shown.every(p=>p.farm.capital===10000)','capital recomputation');
  await evaluate("window.testBlobs=[];URL.createObjectURL=b=>{testBlobs.push(b);return 'blob:test'};URL.revokeObjectURL=()=>{};HTMLAnchorElement.prototype.click=function(){};document.getElementById('json').click()");
  await check('(async()=>JSON.parse(await testBlobs.at(-1).text()).every(p=>p.farm.capital===10000))()','JSON actual Blob and selected capital');
  await evaluate("document.getElementById('csv').click()");
  await check("(async()=>{const s=await testBlobs.at(-1).text();return s.split('\\n').length===shown.length+1&&s.includes('10000')})()",'CSV actual Blob');
  await check("RadarUI.csvCell('=1+1').startsWith(\"\\\"'\")",'CSV formula escaping');
  await evaluate("document.getElementById('capital').value='5000';document.getElementById('sort').value='implied_value_usd';render()");
  mkdirSync('screenshots-v3',{recursive:true});
  const shot=async name=>{const s=await call('Page.captureScreenshot',{format:'jpeg',quality:85,captureBeyondViewport:false});const b=Buffer.from(s.data,'base64');writeFileSync('screenshots-v3/'+name,b);console.log(name,b.length);};
  const tenth=await evaluate('document.querySelectorAll("tbody tr")[9].getBoundingClientRect().bottom');
  if(tenth.result.value>1200)throw Error('Ten rows do not fit: '+tenth.result.value);
  await shot('1-board.jpg');
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height:1440,deviceScaleFactor:1,mobile:false});
  await evaluate('detail(rows[0].slug)');
  await check('document.querySelector(".grid section:first-child").getBoundingClientRect().bottom<1440','complete peer evidence visible');
  await shot('2-detail.jpg');
  await check('document.querySelectorAll(".fit-curve").length===1','detail fitted curve');
  await evaluate('tab="board";document.getElementById("verdict").value="FARM";document.getElementById("sort").value="per_hour";render()');
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await shot('3-filtered.jpg');
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await evaluate('tab="model";document.getElementById("verdict").value="";render()');await shot('4-model.jpg');
  console.log('PASS Chrome recomputation; ten complete rows; four JPEG captures');
}finally{clearTimeout(deadline);ws.close();child.kill();}
