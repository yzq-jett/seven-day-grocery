import fs from "node:fs";
import path from "node:path";
import { launch, connect, makeRecorder, setup, viewport, goto, clearStorage, BASE, OUT, sleep, waitFor } from "/tmp/audit7/audit_lib.mjs";
const OLD = JSON.parse(fs.readFileSync("/workspace/seven-day-grocery-ofsnqpqw/acceptance_20261222_v420/teacher.json", "utf8")).receipts;
const { proc, wsUrl } = await launch(["--window-size=320,568"]);
const page = await connect(wsUrl); await setup(page); makeRecorder(page);
try{
  await viewport(page, 320, 568);
  await goto(page, BASE + "?lesson=result", 1600); await clearStorage(page); await goto(page, BASE + "?lesson=result", 1600);
  await waitFor(page, `!!document.getElementById("fcReport")`, 8000); await sleep(400);
  await page.evaluate(`(() => { const t = document.getElementById("fcImportText"); t.value = ${JSON.stringify(OLD.join("\n"))}; t.dispatchEvent(new Event("input", { bubbles: true })); document.getElementById("fcImportCheck").click(); })()`); await sleep(600);
  await page.evaluate(`document.getElementById("fcImportConfirm")?.click()`); await sleep(800);
  const info = await page.evaluate(`(() => {
    const two=document.querySelector(".fc-two-col");
    const probe=(el)=>{ const c=el.cloneNode(true); c.style.cssText="position:absolute;visibility:hidden;left:-9999px;top:0;width:min-content;"; document.body.appendChild(c); const w=Math.round(c.getBoundingClientRect().width); c.remove(); return w; };
    const kids=[...two.children].map((d,i)=>{ const mc=probe(d); const row=d.querySelector(".fc-dumb-row"); const rowMc=row?probe(row):null; const wrap=d.querySelector(".fc-table-wrap"); const wrapMc=wrap?probe(wrap):null; const table=d.querySelector(".fc-table"); const tblMc=table?probe(table):null; const cap=d.querySelector("caption"); return { i, minContent:mc, rowMc, wrapMc, tblMc, h3:d.querySelector("h3")?.innerText, capText:cap?cap.innerText.slice(0,40):null }; });
    const old=two.style.gridTemplateColumns; two.style.gridTemplateColumns="minmax(0,1fr)"; const after={ twoW:Math.round(two.getBoundingClientRect().width), kidW:Math.round(two.children[0].getBoundingClientRect().width), docSW:document.documentElement.scrollWidth, innerW:innerWidth }; two.style.gridTemplateColumns=old;
    return { kids, after };
  })()`);
  fs.writeFileSync(path.join(OUT,"probe-mincontent.json"), JSON.stringify(info,null,2)); console.log(JSON.stringify(info,null,1));
}catch(e){ console.error("FATAL", e.stack||e); }
finally{ page.close(); proc.kill(); }
