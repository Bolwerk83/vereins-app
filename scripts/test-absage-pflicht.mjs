// E2E-Test: Nach einer Absage ist nichts mehr Pflicht.
// Gemeldet: „Wenn ich mich zum Beispiel abmelde vom Spiel und die
// Mitfahrgelegenheits-Auswahl ist Pflicht, macht das bei einer Absage
// natürlich keinen Sinn."
//   1. Vor der Antwort steht die Fahrgemeinschaft als PFLICHT da.
//   2. Mit einer Zusage bleibt sie Pflicht – der Termin ist noch nicht fertig.
//   3. Nach einer Absage ist sie „freiwillig“ und nichts steht mehr offen.
//   4. Eine Zusatzliste verhält sich genauso.
//   5. Die Fahrgemeinschaft bleibt sichtbar – wer trotzdem fahren will, kann.
//   6. „Doch dabei“ macht die Pflicht wieder scharf.
// Aufruf: npm run build && node scripts/test-absage-pflicht.mjs
import { chromium } from "playwright-core";
import http from "http"; import fs from "fs"; import path from "path";
const dist = path.resolve("dist");
const srv = http.createServer((req,res)=>{ let p=path.join(dist,req.url.split("?")[0]); if(!fs.existsSync(p)||fs.statSync(p).isDirectory()) p=path.join(dist,"index.html"); res.setHeader("content-type",{".html":"text/html",".js":"text/javascript",".css":"text/css"}[path.extname(p)]||"text/plain"); res.end(fs.readFileSync(p)); }).listen(4361);
const exe=(()=>{ if(process.env.PLAYWRIGHT_CHROMIUM) return process.env.PLAYWRIGHT_CHROMIUM;
  const basis=process.env.PLAYWRIGHT_BROWSERS_PATH||"/opt/pw-browsers";
  const kand=[`${basis}/chromium`, ...fs.existsSync(basis)
    ? fs.readdirSync(basis).filter(d=>d.startsWith("chromium-")).sort().reverse()
        .flatMap(d=>["chrome-linux64/chrome","chrome-linux/chrome"].map(x=>`${basis}/${d}/${x}`))
    : []];
  for(const p of kand){ try{ if(fs.existsSync(p)) return p; }catch{} }
  return `${basis}/chromium`; })();
const browser = await chromium.launch({ executablePath:exe, args:["--no-sandbox"] });
const page = await browser.newPage({ viewport:{ width:390, height:900 } });
page.setDefaultTimeout(10000);
const errors=[]; const fails=[];
page.on("pageerror", e=>errors.push(e.message));
page.on("dialog", d=>d.accept());
const fail=m=>{ fails.push(m); console.log("FEHLGESCHLAGEN:", m); };
const ok=m=>console.log("OK:", m);
const body=()=>page.evaluate(()=>document.body.innerText);
const kurz=t=>String(t).slice(0,300).replace(/\n/g," | ");
const dismiss=async()=>{ for(let k=0;k<12;k++){ const done=await page.evaluate(()=>{
  const fx=[...document.querySelectorAll("div")].filter(d=>getComputedStyle(d).position==="fixed"&&d.querySelector("button")&&d.innerText.length>30);
  for(const f of fx){ const b=[...f.querySelectorAll("button")].find(x=>/geht|Los|Verstanden|Alles klar|Fertig|Jetzt nicht|Weiter →|Überspringen|Start/i.test(x.innerText)); if(b){ b.click(); return false; } }
  return true; }); await page.waitForTimeout(400); if(done) break; } };
// Die Antwort-Kacheln der Eltern sind keine <button>, sondern klickbare
// Kaestchen - deshalb ueber den Text und die Maus-Form suchen.
const klick=(txt)=>page.evaluate(t=>{
  const e=[...document.querySelectorAll("div,button,span")]
    .filter(x=>getComputedStyle(x).cursor==="pointer" && (x.innerText||"").trim()===t)
    .sort((a,b)=>a.children.length-b.children.length)[0];
  if(!e) return false; e.click(); return true; }, txt);
// Der aufgeklappte Termin als Text
const karte=()=>page.evaluate(()=>{
  const a=[...document.querySelectorAll("div")].filter(x=>/Spiel MIT MITFAHRT/.test(x.innerText||"")&&/Fahrgemeinschaft/.test(x.innerText||""));
  return a.sort((p,q)=>(p.innerText||"").length-(q.innerText||"").length)[0]?.innerText||""; });

await page.addInitScript(()=>{
  if(!localStorage.getItem("vereinsapp_config")) localStorage.setItem("vereinsapp_config", JSON.stringify({url:"https://127.0.0.1:1/x", key:"test"}));
  if(localStorage.getItem("va_simple")===null)  localStorage.setItem("va_simple","0");
  if(localStorage.getItem("va_tsimple")===null) localStorage.setItem("va_tsimple","0");
});
await page.goto("http://127.0.0.1:4361/", { waitUntil:"networkidle" }); await page.waitForTimeout(2500);
await page.evaluate(()=>{ sessionStorage.setItem("vereinsapp_v12_session", JSON.stringify({role:"trainer",cid:"demo",tids:["demo_f1"],name:"Demo Trainer",id:"demo_tr1"})); });
await page.reload({waitUntil:"networkidle"}); await page.waitForTimeout(2600); await dismiss();
await page.evaluate(()=>{ const b=[...document.querySelectorAll("button")].find(x=>/Bin dabei/.test(x.innerText)); b&&b.click(); });
await page.waitForTimeout(1300);

// Ein Spiel mit Pflicht-Fahrgemeinschaft und Pflicht-Liste
const setup=await page.evaluate(()=>{
  const d=JSON.parse(localStorage.getItem("vereinsapp_v14")||"null");
  const z=x=>String(x).padStart(2,"0");
  const x=new Date(); x.setHours(12,0,0,0); x.setDate(x.getDate()+4);
  const vorlage=(d.events||[]).filter(e=>e.cid==="demo"&&e.tid==="demo_f1")[0];
  const kind=(d.playerProfiles||[]).filter(p=>p.mainTid==="demo_f1"&&!p.archived)[0];
  d.events=[...(d.events||[]).filter(e=>e.cid!=="demo"),
    {...vorlage, id:"ev_pf", tid:"demo_f1", cid:"demo", title:"Spiel MIT MITFAHRT", type:"auswarts",
     pt:"att", date:`${x.getFullYear()}-${z(x.getMonth()+1)}-${z(x.getDate())}`, time:"11:00", endTime:"12:30",
     loc:"Auswärtsplatz", deadline:null, votes:{}, present:{}, carpool:{}, lineup:null, lineups:null,
     carpoolExtra:true, carpoolOpt:false, sollPlayers:0,
     extraPolls:[{id:"li1",title:"Kuchen",selType:"multi",items:["Blech","Muffins"],votes:{}}]}];
  localStorage.setItem("vereinsapp_v14", JSON.stringify(d));
  return { kind:kind.name };
});
if(setup) ok(`Ausgangslage: Auswärtsspiel mit Pflicht-Fahrgemeinschaft und Pflicht-Liste (${setup.kind})`);
else { fail("Testdaten nicht gesetzt"); process.exit(1); }

// Als Eltern anmelden und den Termin aufklappen
const alsEltern=async()=>{
  await page.evaluate(k=>{ sessionStorage.setItem("vereinsapp_v12_session",
    JSON.stringify({role:"user",cid:"demo",tid:"demo_f1",user:k,name:k})); }, setup.kind);
  await page.reload({waitUntil:"networkidle"}); await page.waitForTimeout(2800); await dismiss();
  // Die Kopfzeile der Terminkarte klappt sie auf - echter Klick, damit er
  // dort landet, wo der Nutzer auch tippt.
  await page.getByText("Spiel MIT MITFAHRT").first().click({timeout:8000}).catch(()=>{});
  await page.waitForTimeout(1200);
  // Falls noch zu: ueber das Pfeil-Zeichen aufklappen.
  if(!/Fahrgemeinschaft/.test(await page.evaluate(()=>document.body.innerText))){
    await page.evaluate(()=>{ const p=[...document.querySelectorAll("*")]
      .filter(e=>(e.textContent||"").trim()==="▾" && e.children.length===0)[0];
      let n=p; for(let i=0;i<6&&n;i++){ n=n.parentElement; if(n&&getComputedStyle(n).cursor==="pointer"){ n.click(); break; } } });
    await page.waitForTimeout(1300);
  }
};
await alsEltern();
let k=await karte();
if(/Fahrgemeinschaft/.test(k)) ok("Der Termin ist aufgeklappt und zeigt die Fahrgemeinschaft");
else { const b0=await body(); fail("Termin nicht aufgeklappt: "+String(b0).slice(0,900).replace(/\n/g," | ")); process.exit(1); }

// ===== 1) Ohne Antwort: Pflicht =====
if(/PFLICHT/.test(k)) ok("Vor der Antwort steht die Fahrgemeinschaft als PFLICHT da");
else fail("Keine Pflicht-Kennzeichnung: "+kurz(k));

// ===== 2) Zusage: bleibt Pflicht =====
if(await klick("Mein Kind ist dabei")) ok("Zusagen ist möglich"); else fail("Kein Zusage-Knopf");
await page.waitForTimeout(1300);
k=await karte();
{ const b=await body();
  if(/Noch zu beantworten/.test(b)&&/Fahrgemeinschaft/.test(b)) ok("Mit der Zusage steht die Fahrgemeinschaft weiter offen");
  else fail("Kein Hinweis auf die offene Pflicht: "+kurz(b)); }
if((k.match(/PFLICHT/g)||[]).length>=2) ok("Fahrgemeinschaft und Liste sind beide Pflicht");
else fail("Nicht beide als Pflicht markiert: "+(k.match(/PFLICHT|freiwillig/g)||[]).join(","));

// ===== 3) Absage: nichts mehr Pflicht =====
if(await klick("Leider nicht dabei")) ok("Absagen ist möglich"); else fail("Kein Absage-Knopf");
await page.waitForTimeout(900);
// Danach fragt die App nach dem Grund - ohne Angabe ist erlaubt.
await klick("Ohne Angabe"); await page.waitForTimeout(500);
await klick("Absagen"); await page.waitForTimeout(1600);
k=await karte();
{ const b=await body();
  if(!/Noch zu beantworten/.test(b)) ok("Nach der Absage steht nichts mehr offen");
  else fail("Trotz Absage noch Pflicht offen: "+kurz(b)); }
if(!/PFLICHT/.test(k)&&/freiwillig/.test(k)) ok("Fahrgemeinschaft und Liste stehen als „freiwillig“ da");
else fail("Noch als Pflicht markiert: "+(k.match(/PFLICHT|freiwillig/g)||[]).join(","));

// ===== 5) Sichtbar bleibt sie =====
if(/Fahrgemeinschaft/.test(k)) ok("Die Fahrgemeinschaft bleibt sichtbar – wer trotzdem fahren will, kann");
else fail("Fahrgemeinschaft verschwunden: "+kurz(k));
if(/Du hast abgesagt/.test(k)) ok("Mit einem Hinweis, dass hier nichts mehr nötig ist");
else fail("Kein erklärender Hinweis: "+kurz(k));

// ===== 6) Doch dabei: wieder Pflicht =====
if(await klick("Mein Kind ist dabei")) ok("Man kann wieder zusagen"); else fail("Kein Zusage-Knopf mehr");
await page.waitForTimeout(1400);
k=await karte();
if(/PFLICHT/.test(k)) ok("Dann ist die Fahrgemeinschaft wieder Pflicht");
else fail("Pflicht kommt nicht zurück: "+(k.match(/PFLICHT|freiwillig/g)||[]).join(","));

if(errors.length){ console.log("JS-FEHLER:"); [...new Set(errors)].forEach(e=>console.log(" -",e.slice(0,150))); }
console.log(errors.length||fails.length?`ERGEBNIS: ${fails.length} Fehlschläge, ${errors.length} JS-Fehler`:"ERGEBNIS: ALLES OK");
await browser.close(); srv.close();
process.exit(errors.length||fails.length?1:0);
