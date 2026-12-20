/* v4.0 首页主视觉「今晨的店」：纯程序化 SVG 静物，不引用任何外部图片。
   两套构图：宽屏（1200×900，横构图）与竖屏（620×1000，手机），由 CSS 切换。
   关键：两套 SVG 的渐变 / 滤镜 / 图案 id 必须各自加前缀，否则同页重复 id 会互相抢占。
   只用 SVG 形状与渐变，随包发布，无外链、无水印。 */

function defs(p){
  return `<defs>
    <linearGradient id="${p}-wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2E2419"/><stop offset=".5" stop-color="#1C1610"/><stop offset="1" stop-color="#110D09"/>
    </linearGradient>
    <radialGradient id="${p}-lamp" cx=".2" cy=".06" r=".6">
      <stop offset="0" stop-color="#F7DDA8" stop-opacity=".38"/><stop offset=".5" stop-color="#D9A85E" stop-opacity=".12"/><stop offset="1" stop-color="#D9A85E" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${p}-beam" x1="0" y1="0" x2=".7" y2="1">
      <stop offset="0" stop-color="#F7E3BC" stop-opacity=".26"/><stop offset="1" stop-color="#F7E3BC" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${p}-counter" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7A5530"/><stop offset=".08" stop-color="#5E4023"/><stop offset="1" stop-color="#291C11"/>
    </linearGradient>
    <linearGradient id="${p}-board" x1="0" y1="0" x2=".4" y2="1">
      <stop offset="0" stop-color="#C08C57"/><stop offset=".5" stop-color="#A47441"/><stop offset="1" stop-color="#7A4F27"/>
    </linearGradient>
    <linearGradient id="${p}-basket" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#A87B41"/><stop offset=".5" stop-color="#8A5F2E"/><stop offset="1" stop-color="#573818"/>
    </linearGradient>
    <radialGradient id="${p}-tomato" cx=".36" cy=".30" r=".78">
      <stop offset="0" stop-color="#F0805F"/><stop offset=".55" stop-color="#D2503A"/><stop offset="1" stop-color="#8B2D1B"/>
    </radialGradient>
    <radialGradient id="${p}-apple" cx=".34" cy=".28" r=".82">
      <stop offset="0" stop-color="#EC705A"/><stop offset=".55" stop-color="#C9453A"/><stop offset="1" stop-color="#78231A"/>
    </radialGradient>
    <radialGradient id="${p}-pear" cx=".36" cy=".28" r=".8">
      <stop offset="0" stop-color="#E7D683"/><stop offset=".6" stop-color="#C9AE4C"/><stop offset="1" stop-color="#87701F"/>
    </radialGradient>
    <radialGradient id="${p}-leaf" cx=".3" cy=".25" r=".85">
      <stop offset="0" stop-color="#96D2A6"/><stop offset=".6" stop-color="#4E9B6C"/><stop offset="1" stop-color="#286447"/>
    </radialGradient>
    <linearGradient id="${p}-tag" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FCF7E9"/><stop offset="1" stop-color="#E6DBC2"/>
    </linearGradient>
    <linearGradient id="${p}-board2" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#33402F"/><stop offset="1" stop-color="#232C22"/>
    </linearGradient>
    <radialGradient id="${p}-vig" cx=".5" cy=".44" r=".8">
      <stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".66"/>
    </radialGradient>
    <pattern id="${p}-weave" width="30" height="24" patternUnits="userSpaceOnUse">
      <path d="M0 6h30M0 18h30" stroke="#543716" stroke-opacity=".55" stroke-width="3"/>
      <path d="M7.5 0v24M22.5 0v24" stroke="#C09353" stroke-opacity=".4" stroke-width="3"/>
    </pattern>
    <filter id="${p}-soft" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="16"/></filter>
    <filter id="${p}-blur" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="5"/></filter>
  </defs>`;
}

/* 一套货与筐：以「筐中心 x、筐口 y、缩放 s」为锚点，两套构图共用 */
function basket(p, cx, rimY, s){
  return `<g transform="translate(${cx} ${rimY}) scale(${s})">
    <ellipse cx="0" cy="196" rx="228" ry="44" fill="#000" opacity=".4" filter="url(#${p}-soft)"/>
    <path d="M-206 0h412l-46 176c-4 16-20 26-38 26H-122c-18 0-34-10-38-26z" fill="url(#${p}-basket)"/>
    <path d="M-206 0h412l-46 176c-4 16-20 26-38 26H-122c-18 0-34-10-38-26z" fill="url(#${p}-weave)"/>
    <path d="M-206 0h412l-8 28H-198z" fill="#C09353" opacity=".45"/>
    <ellipse cx="0" cy="0" rx="206" ry="42" fill="#492F16"/>
    <ellipse cx="0" cy="-4" rx="192" ry="34" fill="#2C1C0D"/>
    <g>
      <path d="M-152-10c-40-20-58-54-44-86 34-2 62 20 72 54z" fill="url(#${p}-leaf)"/>
      <path d="M-112-24c-18-46 2-84 42-98 20 40 4 80-26 100z" fill="url(#${p}-leaf)"/>
      <path d="M134-16c34-26 42-60 22-88-32 8-54 34-56 68z" fill="url(#${p}-leaf)"/>
      <path d="M48-32c-8-46 16-78 54-86 14 40-6 76-36 92z" fill="url(#${p}-leaf)"/>
      <circle cx="-66" cy="-32" r="42" fill="url(#${p}-tomato)"/>
      <circle cx="20" cy="-42" r="46" fill="url(#${p}-apple)"/>
      <circle cx="102" cy="-26" r="38" fill="url(#${p}-pear)"/>
      <circle cx="-28" cy="-62" r="30" fill="url(#${p}-pear)"/>
      <path d="M20-86c11-8 23-8 30-2-6 8-16 10-26 8z" fill="#3D7B4E"/>
      <path d="M-66-70c-8 4-12 12-11 19 5-4 10-5 15-5s10 1 15 5c1-7-3-15-11-19z" fill="#3D7B4E"/>
      <g fill="#9BD6AA" opacity=".5">
        <ellipse cx="-128" cy="-50" rx="17" ry="7" transform="rotate(-32 -128 -50)"/>
        <ellipse cx="-12" cy="-4" rx="15" ry="6" transform="rotate(18 -12 -4)"/>
        <ellipse cx="144" cy="-46" rx="16" ry="6" transform="rotate(-14 144 -46)"/>
      </g>
    </g>
    <ellipse cx="0" cy="4" rx="200" ry="16" fill="none" stroke="#C9A46A" stroke-opacity=".32" stroke-width="3"/>
  </g>`;
}

/* 案板 + 案上的货 */
function board(p, x, y, w, s, rot){
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <rect x="-12" y="12" width="${w}" height="262" rx="20" fill="#000" opacity=".38" filter="url(#${p}-soft)"/>
    <rect x="0" y="0" width="${w}" height="262" rx="20" fill="url(#${p}-board)"/>
    <rect x="0" y="0" width="${w}" height="262" rx="20" fill="none" stroke="#6B4520" stroke-opacity=".5" stroke-width="3"/>
    <g stroke="#6B4520" stroke-opacity=".24" stroke-width="2" fill="none">
      <path d="M46 52c90-18 210-12 300 6s180 20 220 6"/>
      <path d="M36 112c120-14 240-6 320 12s170 10 210-4"/>
      <path d="M46 172c110-16 230-4 310 10s160 8 200-2"/>
      <path d="M56 226c100-10 210 0 290 8"/>
    </g>
    <circle cx="${w - 30}" cy="46" r="13" fill="#5E3D1B" opacity=".85"/>
    <circle cx="${w - 30}" cy="46" r="7" fill="#3A2410"/>
    <g transform="translate(96 100)">
      <circle cx="0" cy="0" r="52" fill="url(#${p}-tomato)"/>
      <path d="M0-46c-9 4-14 12-13 21 5-4 11-6 17-6s12 2 17 6c1-9-4-17-13-21z" fill="#3D7B4E"/>
      <path d="M0-46v-12" stroke="#3D7B4E" stroke-width="6" stroke-linecap="round"/>
      <ellipse cx="-22" cy="-20" rx="13" ry="8" fill="#FFD9C9" opacity=".32" transform="rotate(-28 -22 -20)"/>
    </g>
    <g transform="translate(226 86)">
      <path d="M0-30c-11-14-38-15-51 1-12 15-9 38 6 50 9 8 18 11 24 11h11c6 0 15-3 24-11 15-12 18-35 6-50-13-16-40-14-51-1z" fill="url(#${p}-apple)"/>
      <rect x="-3" y="-46" width="6" height="22" rx="3" fill="#5E3D1B"/>
      <path d="M4-38c11-10 24-11 32-5-7 8-18 11-29 9z" fill="#3D7B4E"/>
      <ellipse cx="-26" cy="0" rx="12" ry="18" fill="#FFD9C9" opacity=".26" transform="rotate(-18 -26 0)"/>
    </g>
    <g transform="translate(342 96) rotate(-8) scale(.92)">
      <path d="M0 0c-26 6-44 26-46 50 26 4 48-12 56-38z" fill="url(#${p}-leaf)"/>
      <path d="M0 0c-20 10-34 26-40 46 18-2 34-14 44-34z" fill="#96D2A6" opacity=".3"/>
      <path d="M26-4c22 4 38 20 42 42-22 6-42-8-50-30z" fill="url(#${p}-leaf)"/>
      <path d="M-18-18c-8-22 2-42 22-50 12 20 6 42-12 54z" fill="url(#${p}-leaf)"/>
      <g stroke="#286447" stroke-opacity=".5" stroke-width="2" fill="none">
        <path d="M-4 4c-12 12-22 24-28 38M30 4c12 10 22 22 28 32M-14-20c-2-14 2-26 10-36"/>
      </g>
    </g>
  </g>`;
}

/* 纸签 */
function tag(p, x, y, rot, s){
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <path d="M24-36c-18 14-26 34-24 56" stroke="#B9A98B" stroke-width="2" fill="none" opacity=".7"/>
    <rect x="0" y="0" width="128" height="80" rx="5" fill="url(#${p}-tag)"/>
    <rect x="0" y="0" width="128" height="80" rx="5" fill="none" stroke="#C6B48F" stroke-width="2"/>
    <circle cx="24" cy="16" r="4" fill="#C6B48F"/>
    <text x="64" y="42" text-anchor="middle" font-family="Noto Serif SC,Songti SC,serif" font-size="26" font-weight="700" fill="#5E3D1B">今晨</text>
    <text x="64" y="64" text-anchor="middle" font-family="Noto Serif SC,Songti SC,serif" font-size="14" fill="#8A6B42">当天的货</text>
  </g>`;
}

/* 吊灯：灯罩要看得见轮廓，灯泡只留一小点亮 */
function pendant(x, y, drop, s){
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <path d="M0 0v${drop}" stroke="#3A2A1C" stroke-width="3"/>
    <path d="M-46 ${drop}h92l-24 42h-44z" fill="#6B4E32"/>
    <path d="M-46 ${drop}h92" stroke="#8E6C45" stroke-width="3"/>
    <path d="M-34 ${drop + 6}h68l-18 30h-32z" fill="#8A6440" opacity=".55"/>
    <circle cx="0" cy="${drop + 34}" r="9" fill="#FFE7B8"/>
    <ellipse cx="0" cy="${drop + 52}" rx="64" ry="44" fill="#F7DDA8" opacity=".12"/>
  </g>`;
}

/* 挂在墙上的干货：一辫蒜、两串辣椒，给右上方一点生活痕迹 */
function hangingHerbs(x, y, s){
  return `<g transform="translate(${x} ${y}) scale(${s})" opacity=".9">
    <path d="M0 0v58" stroke="#3A2A1C" stroke-width="3"/>
    <g fill="#E8DCC0">
      <ellipse cx="-6" cy="72" rx="13" ry="16"/><ellipse cx="8" cy="82" rx="12" ry="15"/>
      <ellipse cx="-2" cy="96" rx="11" ry="14"/>
      <path d="M-6 58c-8 2-12 8-10 14 4-4 8-6 12-6z" fill="#8A8C5A"/>
    </g>
    <path d="M32 0v40" stroke="#3A2A1C" stroke-width="2.4"/>
    <g fill="#B2553A">
      <path d="M28 44c8-2 14 2 14 10s-6 14-14 14-14-6-14-14 6-12 14-10z"/>
      <path d="M28 70c7-1 12 3 12 9s-5 12-12 12-12-5-12-12 5-10 12-9z"/>
      <path d="M30 30c-4 8-4 14 0 18" stroke="#6E7B45" stroke-width="3" fill="none"/>
    </g>
    <path d="M56 0v26" stroke="#3A2A1C" stroke-width="2"/>
    <g fill="#A24A31">
      <path d="M54 30c6-1 10 3 10 8s-4 10-10 10-10-4-10-10 4-9 10-8z"/>
    </g>
  </g>`;
}

/* 后墙上的小黑板 */
function chalkboard(p, x, y, s){
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <rect x="-4" y="-4" width="248" height="152" rx="8" fill="#3A2A1A"/>
    <rect x="0" y="0" width="240" height="144" rx="5" fill="url(#${p}-board2)"/>
    <text x="20" y="42" font-family="Noto Serif SC,Songti SC,serif" font-size="22" fill="#E6EEDD" opacity=".92">今晨到货</text>
    <path d="M20 56h120" stroke="#E6EEDD" stroke-opacity=".3" stroke-width="2"/>
    <text x="20" y="86" font-family="Noto Serif SC,Songti SC,serif" font-size="15" fill="#D2DEC9" opacity=".8">青菜 · 番茄 · 苹果</text>
    <text x="20" y="112" font-family="Noto Serif SC,Songti SC,serif" font-size="15" fill="#D2DEC9" opacity=".62">看清楚了再下手</text>
    <rect x="196" y="104" width="26" height="8" rx="4" fill="#E4D9BE" opacity=".5"/>
  </g>`;
}

/* ---------- 宽屏：1600×900（16:9，1920/1280 等比铺满不裁切；1440×900 只裁左右各 5%） ---------- */
function heroArt(){
  const p = "w";
  return `<svg class="hero-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="清晨的菜店：木案板上摆着番茄、苹果与青菜，旁边是一只装满货的竹筐">
  ${defs(p)}
  <rect width="1600" height="900" fill="url(#${p}-wall)"/>
  <g stroke="#F6F0E1" stroke-opacity=".045">
    <path d="M170 0v560M370 0v560M570 0v560M770 0v560M970 0v560M1170 0v560M1370 0v560M1570 0v560"/>
  </g>
  <rect x="0" y="250" width="1600" height="9" fill="#3A2A1C"/>
  <g opacity=".5">
    <rect x="1180" y="150" width="56" height="96" rx="9" fill="#2E2418"/><rect x="1180" y="150" width="56" height="16" rx="8" fill="#4A3826"/>
    <rect x="1252" y="172" width="42" height="74" rx="7" fill="#33281B"/><rect x="1252" y="172" width="42" height="13" rx="6" fill="#54402B"/>
  </g>
  ${chalkboard(p, 120, 96, .9)}
  ${pendant(480, 0, 100, .9)}
  ${hangingHerbs(1400, 120, 1)}
  <rect width="1600" height="900" fill="url(#${p}-lamp)"/>
  <path d="M420 0h380L1340 640H540z" fill="url(#${p}-beam)"/>

  <rect x="0" y="556" width="1600" height="344" fill="url(#${p}-counter)"/>
  <path d="M0 556h1600v9H0z" fill="#A87B45" opacity=".5"/>
  <g stroke="#170F07" stroke-opacity=".32"><path d="M0 650h1600M0 744h1600M0 838h1600"/></g>
  <g stroke="#C89A62" stroke-opacity=".09"><path d="M120 565v335M300 565v335M520 565v335M760 565v335M980 565v335M1200 565v335M1420 565v335"/></g>
  <g opacity=".55">
    <rect x="40" y="690" width="190" height="120" rx="8" fill="#3C2A18"/><rect x="40" y="690" width="190" height="14" rx="5" fill="#5A4128"/>
    <rect x="240" y="720" width="160" height="96" rx="7" fill="#362617"/>
  </g>
  <g opacity=".85">
    <rect x="1360" y="470" width="150" height="104" rx="7" fill="#4A3320"/>
    <rect x="1360" y="470" width="150" height="12" rx="4" fill="#6B4A2A"/>
    <path d="M1366 500h138M1366 526h138M1366 552h138" stroke="#2E1F12" stroke-opacity=".55" stroke-width="4"/>
  </g>

  ${board(p, 520, 560, 560, .9, -4)}
  ${basket(p, 1060, 600, .72)}
  ${tag(p, 986, 700, -6, .8)}
  <g fill="#F7E3BC">
    <circle cx="420" cy="200" r="2.2" opacity=".32"/><circle cx="520" cy="268" r="1.6" opacity=".26"/>
    <circle cx="600" cy="176" r="1.8" opacity=".28"/><circle cx="680" cy="316" r="2.4" opacity=".2"/>
    <circle cx="760" cy="228" r="1.5" opacity=".24"/><circle cx="840" cy="352" r="2" opacity=".18"/>
  </g>
  <rect width="1600" height="900" fill="url(#${p}-vig)"/>
</svg>`;
}

/* ---------- 竖屏：620×1000 ---------- */
function heroTall(){
  const p = "t";
  return `<svg class="hero-svg" viewBox="0 0 620 1000" preserveAspectRatio="xMidYMid slice" role="img" aria-label="清晨的菜店：木案板上摆着番茄、苹果与青菜，旁边是一只装满货的竹筐">
  ${defs(p)}
  <rect width="620" height="1000" fill="url(#${p}-wall)"/>
  <g stroke="#F6F0E1" stroke-opacity=".04"><path d="M90 0v620M210 0v620M330 0v620M450 0v620M570 0v620"/></g>
  <rect x="0" y="300" width="620" height="8" fill="#3A2A1C"/>
  ${pendant(150, 0, 84, .72)}
  ${chalkboard(p, 384, 92, .58)}
  <rect width="620" height="1000" fill="url(#${p}-lamp)"/>
  <path d="M170 0h180L580 620H320z" fill="url(#${p}-beam)"/>

  <rect x="0" y="470" width="620" height="530" fill="url(#${p}-counter)"/>
  <path d="M0 470h620v8H0z" fill="#A87B45" opacity=".5"/>
  <g stroke="#170F07" stroke-opacity=".3"><path d="M0 566h620M0 670h620M0 774h620M0 878h620"/></g>

  ${board(p, 26, 404, 430, .9, -3)}
  ${basket(p, 414, 512, .56)}
  ${tag(p, 282, 646, -5, .82)}
  <g fill="#F7E3BC">
    <circle cx="220" cy="250" r="2" opacity=".3"/><circle cx="286" cy="330" r="1.6" opacity=".24"/>
    <circle cx="340" cy="220" r="1.8" opacity=".26"/><circle cx="410" cy="380" r="2" opacity=".18"/>
  </g>
  <rect width="620" height="1000" fill="url(#${p}-vig)"/>
</svg>`;
}

export { heroArt, heroTall };
