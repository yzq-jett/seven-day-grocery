/* v4.2 声音层：全部用 WebAudio 现场合成，不引入任何音频文件。
   约束：
   - 首次用户手势（pointerdown / keydown / touchstart）之后才创建 AudioContext；
     在此之前任何 sfx 调用都直接返回，浏览器不会因为“自动播放”报警。
   - 环境底噪、开箱、切菜、纸签、结算各一条；音量层级克制，不盖过阅读。
   - 静音开关写入 localStorage（qcr_mute），刷新后保持。
   - prefers-reduced-motion 不影响声音；声音本身没有弹跳或炫技。 */
import { getRaw, setRaw } from "./storage.js";

let ac = null, master = null, ambient = null;
let MUTED = false;
try{ MUTED = getRaw("qcr_mute") === "1"; }catch(e){}
let UNLOCKED = false;

function acInit(){
  if(!UNLOCKED) return false;              // 手势之前不创建、不播放
  try{
    if(!ac){
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if(!Ctx) return false;
      ac = new Ctx();
      master = ac.createGain();
      master.gain.value = MUTED ? 0 : 0.72;  // 总音量留出余量，避免盖过人声/阅读
      master.connect(ac.destination);
    }
    if(ac.state === "suspended") ac.resume();
    return true;
  }catch(e){ return false; }
}

/* 环境底噪：极低音量的滤波噪声，像后厨的冰箱与街面。
   只在手势解锁后启动；静音时停止，取消静音再恢复。 */
function startAmbient(){
  if(!acInit() || MUTED || ambient) return;
  try{
    const len = Math.floor(ac.sampleRate * 2);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for(let i = 0; i < len; i++){
      const fade = Math.min(1, i / 1200, (len - i) / 1200);
      d[i] = (Math.random() * 2 - 1) * fade;
    }
    const src = ac.createBufferSource();
    src.buffer = buf; src.loop = true;
    const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 420; lp.Q.value = 0.4;
    const hp = ac.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 80;
    const g = ac.createGain(); g.gain.value = 0.013;
    src.connect(lp); lp.connect(hp); hp.connect(g); g.connect(master);
    src.start();
    ambient = { src, g };
  }catch(e){ ambient = null; }
}
function stopAmbient(){
  if(!ambient) return;
  try{ ambient.src.stop(); }catch(e){}
  try{ ambient.g.disconnect(); }catch(e){}
  ambient = null;
}

/* 在 window 的捕获阶段监听：pointerdown 早于 click，
   所以用户第一次点按钮时，音效已经解锁，不会“第一下没声”。 */
function installAudioUnlock(){
  if(UNLOCKED) return;
  const unlock = () => {
    if(UNLOCKED) return;
    UNLOCKED = true;
    ["pointerdown", "keydown", "touchstart"].forEach(t => window.removeEventListener(t, unlock, true));
    acInit();
    startAmbient();
  };
  ["pointerdown", "keydown", "touchstart"].forEach(t => window.addEventListener(t, unlock, true));
}

function setMute(m){
  MUTED = !!m;
  try{ setRaw("qcr_mute", MUTED ? "1" : "0"); }catch(e){}
  if(master) master.gain.value = MUTED ? 0 : 0.72;
  if(MUTED) stopAmbient();
  else startAmbient();
}
function audioState(){
  return { unlocked:UNLOCKED, ctx:!!ac, state:ac ? ac.state : "none", muted:MUTED, ambient:!!ambient };
}

function tone(freq, dur, type, gain, delay, slideTo){
  if(!acInit()) return;
  const t0 = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || "sine";
  o.frequency.setValueAtTime(freq, t0);
  if(slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain || .05, t0 + .012);
  g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + .03);
}
function noise(dur, gain, hz, delay, type){
  if(!acInit()) return;
  const t0 = ac.currentTime + (delay || 0);
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for(let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = type || "lowpass"; f.frequency.value = hz || 1400;
  const g = ac.createGain(); g.gain.value = gain || .08;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0);
}

/* ---------- 五条基础音效 ---------- */
/* 开箱：纸箱被扯开的一声，低频闷响 + 短促的纸板摩擦 */
function sfxUnbox(){
  noise(.12, .05, 900, 0, "bandpass");
  noise(.2, .04, 420, .05, "bandpass");
  tone(150, .12, "sine", .02, 0, 110);
}
/* 切菜：刀落砧板，两下，干净不拖尾 */
function sfxChop(){
  noise(.09, .11, 2600);
  noise(.08, .08, 1700, .07);
  tone(160, .06, "sine", .02, .01, 120);
}
/* 纸签：翻手册 / 抽便条，干脆的一声纸响 */
function sfxPaper(){
  noise(.09, .045, 4200, 0, "highpass");
  noise(.06, .03, 2400, .06, "bandpass");
  tone(2100, .03, "sine", .009, .02);
}
/* 结算：打烊的钟声 + 一声很轻的低音垫 */
function sfxSettle(){
  tone(1046, .35, "sine", .032);
  tone(784, .5, "sine", .026, .12);
  tone(523, .8, "sine", .018, .24);
  tone(130, 1.1, "sine", .014, .05, 120);
}
function sfxTap(){ tone(880,.05,"sine",.026); }
function sfxSell(){ tone(660,.09,"triangle",.05); tone(990,.09,"triangle",.045,.08); tone(1320,.16,"sine",.04,.16); }
function sfxTrash(){ noise(.28,.15,700); tone(110,.32,"sine",.045,0,70); }
function sfxRight(){ tone(523,.12,"sine",.05); tone(784,.2,"sine",.048,.1); }
function sfxWrong(){ tone(196,.18,"triangle",.05); tone(147,.3,"triangle",.042,.11); }
function sfxBad(){ tone(330,.16,"sawtooth",.028); tone(220,.3,"sawtooth",.026,.12); }
function sfxPage(){ noise(.13,.06,3800); tone(2200,.03,"sine",.01,.02); }
function sfxTest(){ tone(1200,.05,"square",.018); tone(1200,.05,"square",.018,.16); tone(1800,.12,"sine",.028,.32); }
function sfxRing(){ tone(450,.32,"sine",.026); tone(450,.32,"sine",.026,.5); }
function sfxDoor(){ tone(1046,.16,"sine",.048); tone(784,.3,"sine",.042,.17); }
function sfxNight(){
  noise(.9,.032,900);
  tone(196,.5,"sine",.02,0,185);
  tone(392,.9,"sine",.011,.2,378);
}
function sfxAlarm(){ tone(880,.16,"square",.026); tone(660,.16,"square",.026,.2); tone(880,.3,"square",.026,.4); }
function sfxTaunt(){
  const steps = [[0, 620, 210], [0.15, 560, 180], [0.3, 500, 150], [0.46, 430, 96]];
  steps.forEach(function(s){
    tone(s[1], 0.17, "sawtooth", .09, s[0], s[2]);
    tone(s[1] * 1.5, 0.15, "triangle", .04, s[0], s[2] * 1.4);
    noise(0.07, .045, 2400, s[0]);
  });
}
function sfxGrade(g){
  const seq = g === "✕" ? [392,330,262,196] : (g === "S+" || g === "S") ? [523,659,784,1046,1318] : [523,659,784,1046];
  seq.forEach((f, i) => tone(f,.22,"sine",.045,i * .1));
}
function sfxResult(){ tone(1046,.12,"sine",.04); tone(1568,.24,"sine",.03,.1); }

export {
  MUTED, setMute, acInit, audioState, installAudioUnlock, startAmbient, stopAmbient,
  sfxTap, sfxSell, sfxChop, sfxTrash, sfxRight, sfxWrong, sfxBad, sfxPage, sfxPaper,
  sfxUnbox, sfxSettle, sfxTest, sfxRing, sfxDoor, sfxNight, sfxAlarm, sfxTaunt, sfxGrade, sfxResult
};
