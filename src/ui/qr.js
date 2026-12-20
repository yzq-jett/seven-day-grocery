/* v4.2 本地二维码：不调任何外部接口、不引入依赖。
   只实现分享链接需要的最小集合：字节模式、纠错等级 L、版本 1–5、单块、掩码 0。
   版本 5-L 可容纳 106 字节，足够放下带日期种子的分享链接（约 60–80 字节）。
   矩阵生成与 segno 1.6.6 在相同版本/纠错/掩码下逐模块比对过（见 tools 验收记录）。 */

const CAP = [
  null,
  { version:1, size:21, data:19, ec:7 },
  { version:2, size:25, data:34, ec:10 },
  { version:3, size:29, data:55, ec:15 },
  { version:4, size:33, data:80, ec:20 },
  { version:5, size:37, data:108, ec:26 }
];
const ALIGN = { 1:[], 2:[6,18], 3:[6,22], 4:[6,26], 5:[6,30] };

const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
(function(){
  let x = 1;
  for(let i = 0; i < 255; i++){
    EXP[i] = x; LOG[x] = i;
    x <<= 1;
    if(x & 0x100) x ^= 0x11d;
  }
  for(let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();
function gfMul(a, b){ return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]]; }
function genPoly(n){
  let poly = [1];
  for(let i = 0; i < n; i++){
    const next = new Array(poly.length + 1).fill(0);
    for(let j = 0; j < poly.length; j++){
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}
function ecBytes(data, ecLen){
  const poly = genPoly(ecLen);
  const res = data.concat(new Array(ecLen).fill(0));
  for(let i = 0; i < data.length; i++){
    const c = res[i];
    if(!c) continue;
    for(let j = 0; j < poly.length; j++) res[i + j] ^= gfMul(poly[j], c);
  }
  return res.slice(data.length);
}
function utf8(text){
  if(typeof TextEncoder !== "undefined") return new TextEncoder().encode(text);
  const out = [];
  for(let i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 0xff);
  return out;
}
function encodeData(text, cap){
  const bytes = utf8(text);
  if(bytes.length > cap.data - 2) return null;
  const bits = [];
  const push = (val, len) => { for(let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(4, 4);                 // 字节模式
  push(bytes.length, 8);      // 版本 1–9：8 位长度
  for(let i = 0; i < bytes.length; i++) push(bytes[i], 8);
  const capBits = cap.data * 8;
  const term = Math.min(4, capBits - bits.length);
  for(let i = 0; i < term; i++) bits.push(0);
  while(bits.length % 8) bits.push(0);
  const out = [];
  for(let i = 0; i < bits.length; i += 8){
    let v = 0;
    for(let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    out.push(v);
  }
  const pads = [0xec, 0x11];
  let k = 0;
  while(out.length < cap.data) out.push(pads[k++ % 2]);
  return out;
}

/* 15 位格式信息：L 级 + 掩码 0，BCH(15,5) 后与 0x5412 异或 */
function formatBits(){
  const data = (1 << 3) | 0;  // ECC L = 01，掩码 0
  let d = data << 10;
  const len = v => { let n = 0; while(v){ n++; v >>>= 1; } return n; };
  while(len(d) >= 11) d ^= 0x537 << (len(d) - 11);
  return ((data << 10) | d) ^ 0x5412;
}
const FORMAT = formatBits();

function makeQR(text){
  const bytes = utf8(text);
  let cap = null;
  for(let v = 1; v <= 5; v++){
    if(bytes.length <= CAP[v].data - 2){ cap = CAP[v]; break; }
  }
  if(!cap) return null;
  const data = encodeData(text, cap);
  if(!data) return null;
  const content = data.concat(ecBytes(data, cap.ec));
  const size = cap.size;
  const modules = [];
  const reserved = [];
  for(let r = 0; r < size; r++){
    modules.push(new Uint8Array(size));
    reserved.push(new Uint8Array(size));
  }
  const set = (r, c, dark) => { modules[r][c] = dark ? 1 : 0; reserved[r][c] = 1; };
  /* 定位图形 + 分隔符 */
  [[0, 0], [0, size - 7], [size - 7, 0]].forEach(([br, bc]) => {
    for(let dr = -1; dr <= 7; dr++){
      for(let dc = -1; dc <= 7; dc++){
        const r = br + dr, c = bc + dc;
        if(r < 0 || c < 0 || r >= size || c >= size) continue;
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inside && ((dr === 0 || dr === 6 || dc === 0 || dc === 6) ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        set(r, c, dark);
      }
    }
  });
  /* 定时图形 */
  for(let i = 8; i < size - 8; i++){
    if(!reserved[6][i]) set(6, i, i % 2 === 0);
    if(!reserved[i][6]) set(i, 6, i % 2 === 0);
  }
  /* 对齐图形 */
  const centers = ALIGN[cap.version] || [];
  centers.forEach(r => centers.forEach(c => {
    if((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) return;
    for(let dr = -2; dr <= 2; dr++){
      for(let dc = -2; dc <= 2; dc++){
        const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
        set(r + dr, c + dc, dark);
      }
    }
  }));
  /* 格式信息区 + 固定暗模块 */
  for(let i = 0; i < 9; i++){ reserved[8][i] = 1; reserved[i][8] = 1; }
  for(let i = 0; i < 8; i++){ reserved[8][size - 1 - i] = 1; reserved[size - 1 - i][8] = 1; }
  set(size - 8, 8, true);

  /* 数据 zigzag 填充（跳过功能区），掩码 0 */
  let row = size - 1, inc = -1, byteIndex = 0, bitIndex = 7;
  for(let col = size - 1; col > 0; col -= 2){
    if(col === 6) col--;
    while(true){
      for(let k = 0; k < 2; k++){
        const c = col - k;
        if(!reserved[row][c]){
          let dark = 0;
          if(byteIndex < content.length) dark = (content[byteIndex] >>> bitIndex) & 1;
          if(((row + c) & 1) === 0) dark ^= 1;   // 掩码 0
          modules[row][c] = dark;
          bitIndex--;
          if(bitIndex < 0){ byteIndex++; bitIndex = 7; }
        }
      }
      row += inc;
      if(row < 0 || row >= size){ row -= inc; inc = -inc; break; }
    }
  }
  /* 写入格式信息（两份） */
  for(let i = 0; i < 15; i++){
    const dark = ((FORMAT >>> i) & 1) === 1;
    if(i < 6) modules[i][8] = dark ? 1 : 0;
    else if(i < 8) modules[i + 1][8] = dark ? 1 : 0;
    else modules[size - 15 + i][8] = dark ? 1 : 0;

    if(i < 8) modules[8][size - 1 - i] = dark ? 1 : 0;
    else if(i < 9) modules[8][15 - i] = dark ? 1 : 0;
    else modules[8][14 - i] = dark ? 1 : 0;
  }
  return { size, modules, version:cap.version, bytes:bytes.length, content };
}

/* 画到 canvas 右下角：米白底 + 深墨模块，四周留白保证可扫 */
function drawQR(g, text, x, y, size){
  const qr = makeQR(text);
  if(!qr) return false;
  const pad = Math.max(6, Math.round(size * 0.075));
  const cell = Math.floor((size - pad * 2) / qr.size);
  if(cell < 1) return false;
  const total = cell * qr.size;
  const ox = x + Math.round((size - total) / 2);
  const oy = y + Math.round((size - total) / 2);
  g.save();
  g.fillStyle = "#FFFDF7";
  g.fillRect(x, y, size, size);
  g.strokeStyle = "rgba(228,181,105,.35)";
  g.lineWidth = 2;
  g.strokeRect(x + 1, y + 1, size - 2, size - 2);
  g.fillStyle = "#241D15";
  for(let r = 0; r < qr.size; r++){
    for(let c = 0; c < qr.size; c++){
      if(qr.modules[r][c]) g.fillRect(ox + c * cell, oy + r * cell, cell, cell);
    }
  }
  g.restore();
  return true;
}

export { CAP, makeQR, drawQR, formatBits };
