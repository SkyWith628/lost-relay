// Browser check of a desk's pickup window (request_pickup), without a model.
// Needs the local sites running (README "Run it") and Playwright. Run: node tests/e2e/pickup-window.e2e.cjs
const { chromium } = require('playwright');
async function open(b, args){
  const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(String(e)));
  await p.goto('http://127.0.0.1:8101/links.json');
  await p.evaluate(()=>{document.documentElement.innerHTML='<head></head><body></body>';});
  await p.evaluate((a)=>{window.__r=import('/bridge/write-window.js').then(m=>m.WriteWindow.start(a,{callerOrigin:'http://localhost:8080'}));}, args);
  await p.waitForTimeout(500); return {p,errs};
}
async function fill(p, d){ await p.fill('#write-ownerDetail',d); await p.fill('#write-name','Test Owner'); await p.fill('#write-phone','010-1234-5678'); await p.click('button[type=submit]'); await p.waitForTimeout(300); }
(async()=>{
 const b=await chromium.launch(); const next=new Date(Date.now()+9*3600e3); do { next.setUTCDate(next.getUTCDate()+1); } while ([0,6].includes(next.getUTCDay())); const args={itemId:'m900',visitDate:next.toISOString().slice(0,10)};
 // 1 right answer in Korean
 let {p,errs}=await open(b,args);
 const intro=await p.textContent('main').catch(()=>'' ); console.log('form shown:', intro.slice(0,80));
 await fill(p,'노트북이 들어 있어요'); console.log('korean ->', JSON.stringify(await p.evaluate(()=>window.__r)).slice(0,200));
 await p.screenshot({path:'/tmp/ww-ok.png'}); console.log('errors',errs); await p.close();
 // 2 three wrong answers
 ({p,errs}=await open(b,args));
 for (const w of ['umbrella','gloves','scarf']) await fill(p,w);
 console.log('3 wrong ->', JSON.stringify(await p.evaluate(()=>window.__r)).slice(0,200)); await p.close();
 // 3 cancel
 ({p}=await open(b,args)); await p.click('button.secondary'); console.log('cancel ->', JSON.stringify(await p.evaluate(()=>window.__r))); await p.close();
 // 4 bad date / bad id
 ({p}=await open(b,{itemId:'m900',visitDate:'2099-03-02'})); console.log('far date ->', JSON.stringify(await p.evaluate(()=>window.__r))); await p.close();
 // 5 form validation: bad phone
 ({p}=await open(b,args)); await p.fill('#write-ownerDetail','laptop'); await p.fill('#write-name','A'); await p.fill('#write-phone','12'); await p.click('button[type=submit]'); await p.waitForTimeout(200);
 console.log('bad phone msg:', await p.textContent('#'+(await p.getAttribute('#write-phone','aria-describedby'))));
 await b.close();
})();
