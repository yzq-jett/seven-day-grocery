import fs from "node:fs";
import path from "node:path";
import { BASE, OUT, SHOTS, sleep, launch, connect, setup, viewport, goto, clearStorage } from "./audit_lib.mjs";
const { proc, wsUrl } = await launch();
const page = await connect(wsUrl);
await setup(page);
await goto(page, BASE, 1500); await clearStorage(page); await goto(page, BASE, 1600); await sleep(400);
const out = {};
for(const [w,h] of [[320,568],[360,640],[390,844],[414,896],[768,1024],[1440,900]]){
  await viewport(page, w, h); await goto(page, BASE, 1400); await sleep(350);
  out[`${w}x${h}`] = await page.evaluate(`(() => {
    const r = s => { const e=document.querySelector(s); if(!e) return null; const b=e.getBoundingClientRect(); return { l:Math.round(b.left), r:Math.round(b.right), t:Math.round(b.top), b:Math.round(b.bottom), w:Math.round(b.width), h:Math.round(b.height) }; };
    const bar = document.querySelector(".hero-bar");
    return { vw:innerWidth, bar:r(".hero-bar"), barSW:bar.scrollWidth, barCW:bar.clientWidth, menu:r("#homeMenuBtn"), ai:r("#aiManagerBtn"), brand:r(".brand"), ver:r(".brand .ver"), clippedRight: Math.max(0, Math.round(document.querySelector(".brand .ver").getBoundingClientRect().right - innerWidth)), docOverflow: document.documentElement.scrollWidth > innerWidth + 1, homeOverflow: document.querySelector(".home").scrollWidth > document.querySelector(".home").clientWidth + 1 };
  })()`);
  if(w===320){
    await page.send("Page.captureScreenshot", { format:"png", clip:{ x:0, y:0, width:320, height:64, scale:2 } }).then(r => fs.writeFileSync(path.join(SHOTS,"home-320x568-topbar-crop.png"), Buffer.from(r.data,"base64")));
  }
}
fs.writeFileSync(path.join(OUT,"home-topbar.json"), JSON.stringify(out,null,2));
console.log(JSON.stringify(out,null,1));
proc.kill("SIGKILL"); process.exit(0);
