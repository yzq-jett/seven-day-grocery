const SCENES = {
  strawberry: () => `
    <path d="M150 58c-27-6-49 13-49 39 0 31 27 60 49 70 22-10 49-39 49-70 0-26-22-45-49-39z" fill="#D9483B"/>
    <path d="M150 58c-27-6-49 13-49 39 0 5 1 10 3 15 10-21 27-32 46-32s36 11 46 32c1-5 3-10 3-15 0-26-22-45-49-39z" fill="#E8645A" opacity=".5"/>
    <g fill="#F6D79E">
      <circle cx="126" cy="104" r="2.4"/><circle cx="146" cy="98" r="2.4"/><circle cx="166" cy="104" r="2.4"/>
      <circle cx="118" cy="124" r="2.4"/><circle cx="138" cy="120" r="2.4"/><circle cx="158" cy="120" r="2.4"/><circle cx="178" cy="126" r="2.4"/>
      <circle cx="130" cy="142" r="2.4"/><circle cx="150" cy="140" r="2.4"/><circle cx="170" cy="144" r="2.4"/>
      <circle cx="142" cy="158" r="2.2"/><circle cx="158" cy="158" r="2.2"/>
    </g>
    <path d="M150 56c-16-15-33-17-44-9 9 9 18 15 29 17-13 2-22 9-29 18 14 4 29 1 44-10 15 11 30 14 44 10-7-9-16-16-29-18 11-2 20-8 29-17-11-8-28-6-44 9z" fill="#3D7B4E"/>
    <g fill="#FFFFFF" opacity=".92">
      <circle cx="168" cy="74" r="3"/><circle cx="176" cy="80" r="2.4"/><circle cx="161" cy="83" r="2.2"/>
      <circle cx="183" cy="72" r="2"/><circle cx="172" cy="90" r="2.2"/><circle cx="186" cy="86" r="1.8"/>
    </g>
    <g stroke="#FFFFFF" stroke-width="1.2" opacity=".6" stroke-linecap="round">
      <line x1="168" y1="74" x2="171" y2="68"/><line x1="176" y1="80" x2="181" y2="76"/>
      <line x1="161" y1="83" x2="157" y2="78"/><line x1="186" y1="86" x2="191" y2="83"/>
    </g>`,
  "apple-bruise": () => `
    <path d="M150 72c-9-13-33-15-47-1-16 16-14 48 2 66 10 12 21 17 29 17h16c8 0 19-5 29-17 16-18 18-50 2-66-14-14-38-12-47 1z" fill="#CF4638"/>
    <path d="M150 72c-4-6-12-10-20-11 8 12 11 28 9 45-2 16 0 30 5 41 3 5 5 6 6 7h1c-4-9-5-19-4-29 2-21 3-37-2-53z" fill="#DE5B4C" opacity=".55"/>
    <rect x="147" y="52" width="5" height="22" rx="2.5" fill="#6B4A2B"/>
    <path d="M152 58c9-9 20-10 27-5-6 7-15 10-25 8z" fill="#3D7B4E"/>
    <ellipse cx="116" cy="112" rx="17" ry="21" fill="#8A5A2F" opacity=".45"/>
    <ellipse cx="116" cy="112" rx="12" ry="16" fill="#7A4C26" opacity=".35"/>
    <ellipse cx="150" cy="150" rx="88" ry="10" fill="#000" opacity=".05"/>`,
  "apple-good": () => `
    <path d="M150 72c-9-13-33-15-47-1-16 16-14 48 2 66 10 12 21 17 29 17h16c8 0 19-5 29-17 16-18 18-50 2-66-14-14-38-12-47 1z" fill="#D9483B"/>
    <path d="M150 72c-4-6-12-10-20-11 8 12 11 28 9 45-2 16 0 30 5 41 3 5 5 6 6 7h1c-4-9-5-19-4-29 2-21 3-37-2-53z" fill="#E8645A" opacity=".5"/>
    <ellipse cx="122" cy="100" rx="10" ry="16" fill="#F2A196" opacity=".45" transform="rotate(-18 122 100)"/>
    <rect x="147" y="52" width="5" height="22" rx="2.5" fill="#6B4A2B"/>
    <path d="M152 58c9-9 20-10 27-5-6 7-15 10-25 8z" fill="#3D7B4E"/>
    <ellipse cx="150" cy="150" rx="88" ry="10" fill="#000" opacity=".05"/>`,
  "apple-rot": () => `
    <path d="M150 72c-9-13-33-15-47-1-16 16-14 48 2 66 10 12 21 17 29 17h16c8 0 19-5 29-17 16-18 18-50 2-66-14-14-38-12-47 1z" fill="#C9453A"/>
    <path d="M107 90c10-10 22-13 31-9-6 20-4 44 6 62-12 2-26-6-34-20-8-14-9-24-3-33z" fill="#6E4A22"/>
    <path d="M107 90c7-7 15-10 22-9-4 18-2 38 5 54-10-2-20-10-26-21-5-11-6-17-1-24z" fill="#4E3216"/>
    <g fill="#7FA46B" opacity=".85">
      <circle cx="112" cy="86" r="3.2"/><circle cx="120" cy="80" r="2.6"/><circle cx="106" cy="94" r="2.4"/>
      <circle cx="116" cy="96" r="2"/><circle cx="124" cy="88" r="1.8"/>
    </g>
    <rect x="147" y="52" width="5" height="22" rx="2.5" fill="#6B4A2B"/>
    <path d="M152 58c9-9 20-10 27-5-6 7-15 10-25 8z" fill="#3D7B4E"/>
    <ellipse cx="118" cy="150" rx="9" ry="3" fill="#8A5A2F" opacity=".35"/>
    <ellipse cx="150" cy="152" rx="88" ry="9" fill="#000" opacity=".05"/>`,
  potato: () => `
    <ellipse cx="150" cy="122" rx="63" ry="43" fill="#C99A5E"/>
    <path d="M150 79c-24 0-45 12-54 30 8 6 20 10 32 10 20 0 34-10 44-10 12 0 20 6 26 12 9-18-4-42-48-42z" fill="#8FA85A" opacity=".38"/>
    <g fill="#A87E4A" opacity=".55">
      <ellipse cx="120" cy="112" rx="6" ry="4"/><ellipse cx="168" cy="134" rx="5" ry="3.5"/>
      <ellipse cx="142" cy="146" rx="4" ry="3"/><ellipse cx="186" cy="112" rx="4" ry="3"/>
    </g>
    <g stroke="#6E9B4A" stroke-width="3.4" fill="none" stroke-linecap="round">
      <path d="M132 84c-4-12 2-20 10-24"/><path d="M124 90c-10-6-14-14-12-22"/>
      <path d="M176 96c6-10 14-14 22-12"/><path d="M170 88c2-10 8-16 16-18"/>
    </g>
    <g fill="#8BBE63">
      <ellipse cx="142" cy="57" rx="7" ry="4" transform="rotate(-30 142 57)"/>
      <ellipse cx="110" cy="67" rx="7" ry="4" transform="rotate(20 110 67)"/>
      <ellipse cx="198" cy="83" rx="7" ry="4" transform="rotate(10 198 83)"/>
      <ellipse cx="187" cy="69" rx="6" ry="3.6" transform="rotate(-20 187 69)"/>
    </g>
    <ellipse cx="150" cy="168" rx="72" ry="9" fill="#000" opacity=".05"/>`,
  garlic: () => `
    <path d="M150 86c-8 10-30 18-36 42-6 24 12 40 36 40s42-16 36-40c-6-24-28-32-36-42z" fill="#F4EFE4" stroke="#E2D9C7" stroke-width="1.5"/>
    <g stroke="#E2D9C7" stroke-width="1.4" fill="none">
      <path d="M150 92v74"/><path d="M150 96c-10 16-18 38-16 62"/><path d="M150 96c10 16 18 38 16 62"/>
    </g>
    <path d="M144 88c-4-14-2-22 6-26 8 4 10 12 6 26z" fill="#8FBE6A"/>
    <path d="M124 96c-10-10-16-16-14-24 8 2 16 8 22 18z" fill="#7FAE5C"/>
    <path d="M176 96c10-10 16-16 14-24-8 2-16 8-22 18z" fill="#7FAE5C"/>
    <ellipse cx="150" cy="168" rx="48" ry="9" fill="#000" opacity=".05"/>`,
  "orange-bag": () => `
    <path d="M96 96c-6 26 6 46 30 52 20 5 40 5 58-4 16-8 22-24 16-46" fill="none" stroke="#C3CCC5" stroke-width="2.4"/>
    <g stroke="#C3CCC5" stroke-width="1.4" fill="none" opacity=".9">
      <path d="M104 100c8 12 14 30 16 48"/><path d="M124 96c4 16 8 36 8 54"/>
      <path d="M176 96c-4 16-10 36-14 52"/><path d="M196 100c-8 12-16 28-20 44"/>
      <path d="M98 118c26 8 52 8 78 0"/><path d="M100 142c26 8 52 8 76 0"/>
    </g>
    <circle cx="126" cy="122" r="21" fill="#E8963F"/><circle cx="122" cy="116" r="7" fill="#F0AE63" opacity=".6"/>
    <circle cx="170" cy="128" r="21" fill="#E08A34"/><circle cx="166" cy="122" r="6" fill="#EDA75C" opacity=".55"/>
    <circle cx="146" cy="146" r="19" fill="#EB9A45"/>
    <circle cx="196" cy="106" r="17" fill="#7E9A5E"/>
    <g fill="#5F7F45" opacity=".9">
      <circle cx="192" cy="100" r="4"/><circle cx="202" cy="104" r="3.4"/><circle cx="196" cy="112" r="3"/>
      <circle cx="188" cy="110" r="2.4"/><circle cx="204" cy="114" r="2"/>
    </g>
    <g stroke="#6E8F50" stroke-width="1.2" opacity=".8" stroke-linecap="round">
      <line x1="192" y1="100" x2="189" y2="94"/><line x1="202" y1="104" x2="207" y2="100"/>
      <line x1="196" y1="112" x2="196" y2="118"/>
    </g>
    <ellipse cx="150" cy="170" rx="60" ry="8" fill="#000" opacity=".05"/>`,
  tomato: () => `
    <circle cx="150" cy="120" r="50" fill="#D3412F"/>
    <path d="M150 71c-14 0-26 5-35 14 8 9 21 15 35 15s27-6 35-15c-9-9-21-14-35-14z" fill="#E35C48" opacity=".5"/>
    <g fill="#3D7B4E">
      <path d="M150 68l-16 10 16 8 16-8z"/>
      <path d="M150 68c-9-6-19-6-25-1 7 3 14 5 20 6z"/>
      <path d="M150 68c9-6 19-6 25-1-7 3-14 5-20 6z"/>
      <path d="M150 68c-4-8-2-16 3-20 3 8 3 15-1 21z"/>
    </g>
    <path d="M150 74c-6 20-10 40-6 60 3 14 8 24 12 30" fill="none" stroke="#7E2318" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M172 96c-6 4-9 10-8 16 1 5 4 8 8 9" fill="none" stroke="#7E2318" stroke-width="2" stroke-linecap="round" opacity=".7"/>
    <ellipse cx="132" cy="104" rx="12" ry="8" fill="#E8705C" opacity=".45" transform="rotate(-25 132 104)"/>
    <ellipse cx="150" cy="172" rx="52" ry="8" fill="#000" opacity=".05"/>`,
  watermelon: () => `
    <path d="M92 118a58 58 0 0 0 116 0z" fill="#D9463F"/>
    <path d="M100 118a50 50 0 0 0 100 0z" fill="#E2574D" opacity=".55"/>
    <path d="M88 118a62 62 0 0 0 124 0" fill="none" stroke="#3D7B4E" stroke-width="9"/>
    <path d="M92 118a58 58 0 0 0 116 0" fill="none" stroke="#C9E3B8" stroke-width="4"/>
    <g fill="#2E2A24">
      <ellipse cx="126" cy="132" rx="3.4" ry="4.6"/><ellipse cx="150" cy="140" rx="3.4" ry="4.6"/>
      <ellipse cx="174" cy="132" rx="3.4" ry="4.6"/><ellipse cx="138" cy="152" rx="3.2" ry="4.2"/>
      <ellipse cx="162" cy="152" rx="3.2" ry="4.2"/><ellipse cx="150" cy="120" rx="3.2" ry="4.2"/>
    </g>
    <path d="M88 118h124v4H88z" fill="#E9C9A8" opacity=".85"/>
    <g stroke="#D8B58F" stroke-width="1" opacity=".8">
      <line x1="104" y1="120" x2="106" y2="132"/><line x1="130" y1="120" x2="132" y2="136"/>
      <line x1="168" y1="120" x2="170" y2="134"/><line x1="194" y1="120" x2="196" y2="130"/>
    </g>
    <ellipse cx="150" cy="176" rx="66" ry="8" fill="#000" opacity=".05"/>`,
  "rice-bag": () => `
    <path d="M112 62h76l10 100h-96z" fill="#EADFC8"/>
    <path d="M112 62h76l2 18h-80z" fill="#DCCFB2"/>
    <path d="M118 84h64l8 74h-80z" fill="#F2E9D6"/>
    <g fill="#C9B892">
      <ellipse cx="132" cy="104" rx="4" ry="3"/><ellipse cx="150" cy="110" rx="4" ry="3"/>
      <ellipse cx="168" cy="104" rx="4" ry="3"/><ellipse cx="140" cy="124" rx="4" ry="3"/>
      <ellipse cx="160" cy="126" rx="4" ry="3"/><ellipse cx="128" cy="140" rx="4" ry="3"/>
      <ellipse cx="150" cy="144" rx="4" ry="3"/><ellipse cx="172" cy="140" rx="4" ry="3"/>
    </g>
    <path d="M112 62c10-8 66-8 76 0-10 6-66 6-76 0z" fill="#D6C7A6"/>
    <g fill="#A9C7B4" opacity=".55">
      <circle cx="120" cy="96" r="5"/><circle cx="128" cy="112" r="4"/><circle cx="118" cy="126" r="3.4"/>
    </g>
    <ellipse cx="150" cy="170" rx="52" ry="8" fill="#000" opacity=".05"/>`,
  peanut: () => `
    <path d="M120 100c-17 0-27 15-25 31 2 19 16 32 34 32 11 0 19-6 21-14 2 8 10 14 21 14 18 0 32-13 34-32 2-16-8-31-25-31-10 0-18 5-22 12-4-7-12-12-22-12z" fill="#D9B87A"/>
    <g stroke="#B99A62" stroke-width="1.3" fill="none" opacity=".8">
      <path d="M104 118c10-4 22-2 28 6"/><path d="M100 136c11-2 22 3 27 10"/>
      <path d="M198 118c-10-4-22-2-28 6"/><path d="M202 136c-11-2-22 3-27 10"/>
    </g>
    <g fill="#6B4A28" opacity=".75">
      <ellipse cx="116" cy="126" rx="7" ry="5" transform="rotate(-20 116 126)"/>
      <ellipse cx="184" cy="120" rx="6" ry="4.4" transform="rotate(15 184 120)"/>
      <ellipse cx="150" cy="112" rx="5" ry="3.6"/>
      <ellipse cx="128" cy="146" rx="4.4" ry="3.2"/>
    </g>
    <g fill="#8FA46B" opacity=".7">
      <circle cx="120" cy="122" r="2.2"/><circle cx="188" cy="124" r="2"/>
    </g>
    <ellipse cx="150" cy="172" rx="56" ry="8" fill="#000" opacity=".05"/>`,
  flour: () => `
    <path d="M116 64h68l9 98h-86z" fill="#EFE7D6"/>
    <path d="M116 64h68l1 16h-70z" fill="#E0D6C0"/>
    <path d="M124 86h52l6 70h-64z" fill="#F7F1E3"/>
    <g fill="#DCD0B7">
      <ellipse cx="140" cy="108" rx="12" ry="8"/><ellipse cx="160" cy="126" rx="10" ry="7"/>
      <ellipse cx="138" cy="140" rx="8" ry="6"/>
    </g>
    <g fill="#9DB08A" opacity=".8">
      <circle cx="176" cy="100" r="3"/><circle cx="182" cy="108" r="2.4"/><circle cx="172" cy="112" r="2"/>
      <circle cx="150" cy="96" r="2.2"/><circle cx="128" cy="118" r="2"/>
    </g>
    <path d="M116 64c9-7 59-7 68 0-9 5-59 5-68 0z" fill="#D8CDB4"/>
    <ellipse cx="150" cy="170" rx="48" ry="8" fill="#000" opacity=".05"/>`,
  tremella: () => `
    <g fill="#FBF6EE" stroke="#E8DFCD" stroke-width="1.4">
      <ellipse cx="150" cy="118" rx="42" ry="34"/>
      <ellipse cx="116" cy="106" rx="30" ry="26"/>
      <ellipse cx="184" cy="106" rx="30" ry="26"/>
      <ellipse cx="128" cy="140" rx="26" ry="20"/>
      <ellipse cx="174" cy="140" rx="26" ry="20"/>
    </g>
    <g fill="#F1E8D8" opacity=".85">
      <ellipse cx="150" cy="108" rx="22" ry="17"/><ellipse cx="126" cy="128" rx="14" ry="11"/>
      <ellipse cx="176" cy="128" rx="14" ry="11"/>
    </g>
    <g stroke="#E4D9C4" stroke-width="1" fill="none" opacity=".9">
      <path d="M150 84c-6 12-8 24-6 36"/><path d="M120 88c4 12 8 24 12 34"/>
      <path d="M180 88c-4 12-8 24-12 34"/>
    </g>
    <path d="M96 148c18 8 90 8 108 0 6 14-12 22-54 22s-60-8-54-22z" fill="#DDE8E1"/>
    <path d="M100 152c20 6 80 6 100 0" fill="none" stroke="#C6D6CB" stroke-width="2"/>
    <ellipse cx="150" cy="176" rx="62" ry="7" fill="#000" opacity=".05"/>`,
  corn: () => `
    <path d="M96 116h108l-14 46H110z" fill="#F0E6D2"/>
    <path d="M96 116h108l-2 8H98z" fill="#E0D4BA"/>
    <g fill="#E8B94A">
      <ellipse cx="118" cy="134" rx="4" ry="3.2"/><ellipse cx="132" cy="140" rx="4" ry="3.2"/>
      <ellipse cx="148" cy="134" rx="4" ry="3.2"/><ellipse cx="164" cy="140" rx="4" ry="3.2"/>
      <ellipse cx="180" cy="134" rx="4" ry="3.2"/><ellipse cx="124" cy="150" rx="4" ry="3.2"/>
      <ellipse cx="142" cy="152" rx="4" ry="3.2"/><ellipse cx="160" cy="152" rx="4" ry="3.2"/>
      <ellipse cx="176" cy="150" rx="4" ry="3.2"/>
    </g>
    <g fill="#C79A32" opacity=".6">
      <ellipse cx="138" cy="128" rx="3" ry="2.4"/><ellipse cx="172" cy="128" rx="3" ry="2.4"/>
    </g>
    <ellipse cx="150" cy="168" rx="58" ry="7" fill="#000" opacity=".06"/>`,
  sugarcane: () => `
    <g transform="rotate(-11 150 110)">
      <rect x="112" y="30" width="28" height="132" rx="13" fill="#8B6B3E"/>
      <rect x="140" y="40" width="22" height="122" rx="11" fill="#A8844E"/>
      <g stroke="#6B4E2A" stroke-width="3" stroke-linecap="round">
        <path d="M112 62h28"/><path d="M112 94h28"/><path d="M112 126h28"/><path d="M112 154h28"/>
        <path d="M140 72h22"/><path d="M140 104h22"/><path d="M140 136h22"/>
      </g>
      <path d="M112 30c9-11 21-11 28 0" fill="none" stroke="#6B4E2A" stroke-width="3"/>
      <path d="M152 38c10-8 20-10 28-6-6 10-16 15-28 15z" fill="#7FAE5C"/>
    </g>
    <ellipse cx="208" cy="150" rx="38" ry="24" fill="#E9C9A8"/>
    <ellipse cx="208" cy="150" rx="27" ry="15" fill="#C4482F"/>
    <g fill="#E8B94A"><circle cx="199" cy="145" r="2"/><circle cx="215" cy="147" r="2"/><circle cx="206" cy="154" r="2"/></g>
    <ellipse cx="150" cy="174" rx="76" ry="8" fill="#000" opacity=".05"/>`,
  sweetpotato: () => `
    <path d="M72 128c-8-26 12-50 42-57 30-7 62 3 82 22 16 15 12 37-8 49-25 15-58 17-84 9-15-4-27-11-32-23z" fill="#B46A4E"/>
    <path d="M112 78c-15 7-25 22-24 39 1 12 8 21 20 25-8-14-8-30 0-44 6-11 16-18 28-21-8-1-16-1-24 1z" fill="#C97E5F" opacity=".65"/>
    <g fill="#5B3A2E" opacity=".85">
      <ellipse cx="128" cy="100" rx="10" ry="7" transform="rotate(-18 128 100)"/>
      <ellipse cx="172" cy="120" rx="12" ry="8" transform="rotate(12 172 120)"/>
      <ellipse cx="104" cy="132" rx="8" ry="6" transform="rotate(-10 104 132)"/>
    </g>
    <g fill="#7A4A38" opacity=".55"><ellipse cx="151" cy="91" rx="4" ry="3"/><ellipse cx="192" cy="107" rx="3" ry="2.4"/></g>
    <path d="M214 96c9-7 18-10 26-8-6 9-15 14-25 14z" fill="#7FAE5C"/>
    <ellipse cx="150" cy="172" rx="76" ry="8" fill="#000" opacity=".05"/>`,
  ginger: () => `
    <path d="M92 124c-11-11-8-28 5-36 10-6 22-4 30 2 4-16 20-26 36-22 13 3 21 14 21 26 14-2 26 8 26 21 0 13-11 23-25 23-4 12-16 19-29 17-8-1-15-6-19-13-10 9-26 8-35-2-4-4-7-10-10-16z" fill="#D8B26A"/>
    <path d="M96 122c-5-9-1-20 9-25 7-4 15-2 21 3-1-12 8-23 20-25 9-2 17 2 21 9-16 2-27 13-29 27 10 2 18 10 20 20 8-2 16 0 21 6-7 10-20 14-30 8-6-4-9-10-10-16-8 8-22 9-30 2-5-4-10-5-13-9z" fill="#E5C783" opacity=".7"/>
    <path d="M184 142c9 3 18 3 25-2 2 7-2 14-9 17-8 3-16-1-19-8 1-3 2-5 3-7z" fill="#8A5A2F" opacity=".55"/>
    <ellipse cx="150" cy="172" rx="62" ry="8" fill="#000" opacity=".05"/>`,
  almond: () => `
    <path d="M150 54c-25 10-42 32-42 56 0 27 18 46 42 46 23 0 40-18 42-42 2-27-16-50-42-60z" fill="#C89A6A"/>
    <path d="M148 61c-18 11-30 30-30 49 0 19 12 34 30 37-9-12-14-27-14-42 0-17 5-33 14-44z" fill="#DDBA8C" opacity=".7"/>
    <path d="M108 132c-7-19 2-39 18-49" fill="none" stroke="#8A5A2F" stroke-width="2.2" opacity=".45"/>
    <path d="M142 61c7-11 18-17 29-14-3 13-12 23-25 26z" fill="#7FAE5C"/>
    <g fill="#A47A4E" opacity=".55"><ellipse cx="130" cy="120" rx="3" ry="5"/><ellipse cx="154" cy="138" rx="3" ry="5"/></g>
    <ellipse cx="150" cy="172" rx="50" ry="7" fill="#000" opacity=".05"/>`,
  chocolate: () => `
    <rect x="84" y="60" width="132" height="98" rx="10" fill="#5B3A2A"/>
    <rect x="93" y="69" width="114" height="80" rx="7" fill="#6E4633"/>
    <g fill="#4A2C20"><rect x="121" y="69" width="6" height="80"/><rect x="156" y="69" width="6" height="80"/><rect x="93" y="106" width="114" height="6"/></g>
    <g fill="#C9A98A" opacity=".5">
      <ellipse cx="108" cy="88" rx="10" ry="6"/><ellipse cx="140" cy="128" rx="12" ry="7"/>
      <ellipse cx="176" cy="91" rx="8" ry="5"/><ellipse cx="119" cy="142" rx="7" ry="4"/>
    </g>
    <g fill="#E4D2BA" opacity=".45"><circle cx="101" cy="80" r="2"/><circle cx="186" cy="136" r="2"/><circle cx="166" cy="77" r="1.6"/></g>
    <path d="M84 72c12-14 120-14 132 0" fill="none" stroke="#3E2418" stroke-width="2" opacity=".5"/>
    <ellipse cx="150" cy="172" rx="60" ry="8" fill="#000" opacity=".05"/>`,
  banana: () => `
    <path d="M96 84c4 42 28 72 64 80 21 5 40-2 48-15-24 5-46-5-60-23-13-16-17-34-17-44-11-5-24-4-35 2z" fill="#E9C542"/>
    <path d="M96 84c3 30 16 55 38 69-14-18-21-40-20-64-6-4-12-6-18-5z" fill="#F2D96E" opacity=".7"/>
    <g fill="#4A3B15">
      <ellipse cx="152" cy="122" rx="4" ry="3"/><ellipse cx="168" cy="140" rx="4.6" ry="3.4"/>
      <ellipse cx="132" cy="106" rx="3.6" ry="2.8"/><ellipse cx="186" cy="148" rx="4" ry="3"/>
      <ellipse cx="142" cy="136" rx="3" ry="2.4"/><ellipse cx="176" cy="128" rx="3.2" ry="2.6"/>
    </g>
    <path d="M204 148c3-6 2-11-3-14 1 6-1 10-5 13z" fill="#8A7235"/>
    <path d="M96 84c-4-4-10-5-14-2 4 4 9 6 14 5z" fill="#7E8C46"/>
    <ellipse cx="150" cy="174" rx="60" ry="7" fill="#000" opacity=".05"/>`,
  greens: () => `
    <g stroke="#4E8A5C" stroke-width="3" fill="none" stroke-linecap="round">
      <path d="M150 166c-2-28-8-48-20-64"/>
      <path d="M152 166c2-26 6-44 14-60"/>
      <path d="M150 168c-10-18-22-30-36-38"/>
    </g>
    <g fill="#5C9E68">
      <path d="M130 102c-16-14-34-14-44-4 10 14 28 22 44 20 3-6 3-11 0-16z"/>
      <path d="M166 106c14-16 32-18 44-9-8 16-26 26-42 25-4-6-4-11-2-16z"/>
      <path d="M150 166c-14-14-32-20-48-18 8 16 26 26 46 26 2-3 3-6 2-8z"/>
    </g>
    <g fill="#7CB986" opacity=".85">
      <path d="M132 106c-8-6-17-9-24-8 6 8 15 13 24 14z"/>
      <path d="M166 112c8-8 17-11 25-10-5 9-15 15-24 16z"/>
    </g>
    <g stroke="#C9A57A" stroke-width="1.6" fill="none" opacity=".8" stroke-linecap="round">
      <path d="M118 92c-4 3-6 6-7 10"/><path d="M186 96c4 3 7 7 8 11"/>
    </g>
    <ellipse cx="150" cy="172" rx="50" ry="7" fill="#000" opacity=".06"/>`,
  "wheat-rain": () => `
    <rect x="0" y="0" width="300" height="200" fill="#DDE6EE"/>
    <g stroke="#8FA9C0" stroke-width="2" stroke-linecap="round" opacity=".8">
      <line x1="60" y1="30" x2="52" y2="56"/><line x1="96" y1="18" x2="88" y2="44"/>
      <line x1="132" y1="34" x2="124" y2="60"/><line x1="170" y1="20" x2="162" y2="46"/>
      <line x1="206" y1="36" x2="198" y2="62"/><line x1="240" y1="24" x2="232" y2="50"/>
      <line x1="78" y1="62" x2="70" y2="88"/><line x1="150" y1="64" x2="142" y2="90"/>
      <line x1="222" y1="66" x2="214" y2="92"/>
    </g>
    <g stroke="#B9A24E" stroke-width="3" stroke-linecap="round" fill="none">
      <path d="M110 180v-58"/><path d="M150 182v-66"/><path d="M190 180v-58"/>
    </g>
    <g fill="#D9C266">
      <ellipse cx="110" cy="112" rx="7" ry="13"/><ellipse cx="150" cy="104" rx="8" ry="15"/>
      <ellipse cx="190" cy="112" rx="7" ry="13"/>
    </g>
    <g fill="#B98A3E" opacity=".8">
      <circle cx="110" cy="116" r="3"/><circle cx="150" cy="110" r="3.4"/><circle cx="190" cy="116" r="3"/>
    </g>
    <rect x="0" y="176" width="300" height="24" fill="#C6B98E"/>`,
  "wheat-grain": () => `
    <rect x="0" y="0" width="300" height="200" fill="#F4EEE1"/>
    <g fill="#D9C266">
      <ellipse cx="92" cy="120" rx="9" ry="17"/><ellipse cx="118" cy="112" rx="9" ry="17"/>
      <ellipse cx="146" cy="120" rx="9" ry="17"/><ellipse cx="172" cy="110" rx="9" ry="17"/>
      <ellipse cx="200" cy="120" rx="9" ry="17"/>
    </g>
    <g fill="#9C7B4A" opacity=".85">
      <ellipse cx="150" cy="140" rx="10" ry="18"/><ellipse cx="176" cy="146" rx="9" ry="17"/>
      <ellipse cx="124" cy="148" rx="9" ry="17"/>
    </g>
    <path d="M60 96c40-14 130-14 172 0" fill="none" stroke="#C9B98F" stroke-width="2" stroke-dasharray="5 6"/>
    <rect x="0" y="172" width="300" height="28" fill="#E6DCC4"/>`,
  "wheat-bun": () => `
    <rect x="0" y="0" width="300" height="200" fill="#F6F1E6"/>
    <ellipse cx="150" cy="128" rx="60" ry="46" fill="#F7EEDC" stroke="#E3D6BC" stroke-width="2"/>
    <ellipse cx="150" cy="118" rx="46" ry="34" fill="#FBF5E8"/>
    <path d="M126 104c10-10 38-10 48 0" fill="none" stroke="#E3D6BC" stroke-width="2.4"/>
    <g fill="#9DB08A" opacity=".9">
      <circle cx="168" cy="126" r="3.4"/><circle cx="176" cy="134" r="2.6"/><circle cx="160" cy="134" r="2.2"/>
    </g>
    <ellipse cx="150" cy="176" rx="66" ry="8" fill="#000" opacity=".05"/>`,
  jar: () => `
    <ellipse cx="150" cy="172" rx="52" ry="8" fill="#000" opacity=".05"/>
    <path d="M126 74h48v70c0 13-11 20-24 20s-24-7-24-20z" fill="#F7F2E6"/>
    <path d="M131 104h38v40c0 10-9 16-19 16s-19-6-19-16z" fill="#E8C98A"/>
    <ellipse cx="150" cy="104" rx="19" ry="4.6" fill="#F1D8A4"/>
    <path d="M126 74h48v70c0 13-11 20-24 20s-24-7-24-20z" fill="none" stroke="#DFD7C6" stroke-width="2"/>
    <rect x="121" y="64" width="58" height="14" rx="4" fill="#C9BCA2"/>
    <rect x="125" y="58" width="50" height="7" rx="3.5" fill="#D8CCB4"/>
    <g stroke="#B6A88C" stroke-width="1.2" opacity=".8">
      <line x1="136" y1="65" x2="136" y2="77"/><line x1="150" y1="65" x2="150" y2="77"/>
      <line x1="164" y1="65" x2="164" y2="77"/>
    </g>
    <rect x="134" y="112" width="32" height="24" rx="2" fill="#FFFFFF"/>
    <g stroke="#D8CFBE" stroke-width="1.6" stroke-linecap="round">
      <line x1="140" y1="119" x2="160" y2="119"/><line x1="140" y1="125" x2="155" y2="125"/>
      <line x1="140" y1="131" x2="158" y2="131"/>
    </g>
    <ellipse cx="133" cy="90" rx="4.5" ry="11" fill="#FFFFFF" opacity=".55"/>`,
  carton: () => `
    <ellipse cx="150" cy="170" rx="44" ry="8" fill="#000" opacity=".05"/>
    <path d="M118 84h64v68h-64z" fill="#FBF8EF" stroke="#E2DBCA" stroke-width="1.6"/>
    <path d="M118 84l32-24 32 24z" fill="#F2ECDF" stroke="#E2DBCA" stroke-width="1.6"/>
    <path d="M150 60v24" fill="none" stroke="#E2DBCA" stroke-width="1.4"/>
    <path d="M152 62l14 9-14 9z" fill="#E7D2B4" opacity=".95"/>
    <rect x="118" y="98" width="64" height="13" fill="#6E9B58"/>
    <rect x="118" y="111" width="64" height="4" fill="#94BA78" opacity=".9"/>
    <g stroke="#D9D1BF" stroke-width="2" stroke-linecap="round">
      <line x1="130" y1="126" x2="170" y2="126"/><line x1="130" y1="134" x2="158" y2="134"/>
    </g>
    <g fill="#8FB874" opacity=".85">
      <circle cx="132" cy="144" r="2.6"/><circle cx="140" cy="144" r="2.6"/><circle cx="148" cy="144" r="2.6"/>
    </g>
    <path d="M118 84h64" fill="none" stroke="#E2DBCA" stroke-width="1.6"/>`,
  crab: () => `
    <ellipse cx="150" cy="174" rx="62" ry="8" fill="#000" opacity=".05"/>
    <path d="M100 116 L70 96 M100 128 L62 122 M102 140 L68 152 M108 150 L82 168" stroke="#C9553F" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M200 116 L230 96 M200 128 L238 122 M198 140 L232 152 M192 150 L218 168" stroke="#C9553F" stroke-width="5" stroke-linecap="round" fill="none"/>
    <path d="M96 104 q-24 -20 -36 -4 q-10 13 5 21 q13 6 21 -2" fill="#E0705A" stroke="#C9553F" stroke-width="2" stroke-linejoin="round"/>
    <path d="M204 104 q24 -20 36 -4 q10 13 -5 21 q-13 6 -21 -2" fill="#E0705A" stroke="#C9553F" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="150" cy="124" rx="58" ry="41" fill="#E0705A"/>
    <ellipse cx="150" cy="112" rx="40" ry="20" fill="#EE8A72" opacity=".55"/>
    <path d="M150 96 v22" stroke="#C9553F" stroke-width="2" opacity=".45"/>
    <circle cx="134" cy="96" r="5.4" fill="#2A1A16"/>
    <circle cx="166" cy="96" r="5.4" fill="#2A1A16"/>
    <circle cx="132" cy="94" r="1.7" fill="#fff"/>
    <circle cx="164" cy="94" r="1.7" fill="#fff"/>
  `,
  egg: () => `
    <ellipse cx="150" cy="168" rx="56" ry="8" fill="#000" opacity=".05"/>
    <ellipse cx="114" cy="124" rx="33" ry="43" fill="#FCF5E6" stroke="#EDE2CD" stroke-width="1.6"/>
    <ellipse cx="104" cy="106" rx="9" ry="14" fill="#FFFFFF" opacity=".7" transform="rotate(-16 104 106)"/>
    <ellipse cx="190" cy="126" rx="33" ry="43" fill="#FCF5E6" stroke="#EDE2CD" stroke-width="1.6"/>
    <ellipse cx="190" cy="136" rx="26" ry="31" fill="#FDF8EC"/>
    <ellipse cx="190" cy="140" rx="17" ry="20" fill="#F0A32F"/>
    <ellipse cx="190" cy="142" rx="11" ry="13" fill="#F7C24A" opacity=".95"/>
    <ellipse cx="185" cy="133" rx="4" ry="5" fill="#FFE6AE" opacity=".85"/>
    <path d="M164 108c6 8 9 18 8 28" fill="none" stroke="#EDE2CD" stroke-width="1.6" stroke-linecap="round"/>
    <ellipse cx="178" cy="104" rx="8" ry="12" fill="#FFFFFF" opacity=".6" transform="rotate(-14 178 104)"/>`,
  /* ---------- v4.2 新增场景（与既有场景同一套纸感 / 暖色 / 平涂语言） ---------- */
  grape: () => `
    <ellipse cx="150" cy="176" rx="64" ry="8" fill="#000" opacity=".05"/>
    <g fill="#6E4B8E">
      <circle cx="118" cy="92" r="17"/><circle cx="150" cy="86" r="18"/><circle cx="182" cy="94" r="17"/>
      <circle cx="130" cy="118" r="18"/><circle cx="164" cy="116" r="18"/>
      <circle cx="112" cy="142" r="17"/><circle cx="146" cy="144" r="18"/><circle cx="180" cy="140" r="17"/>
      <circle cx="132" cy="166" r="15"/><circle cx="166" cy="164" r="15"/>
    </g>
    <g fill="#8E6BAE" opacity=".55">
      <circle cx="112" cy="86" r="6"/><circle cx="144" cy="80" r="6"/><circle cx="176" cy="88" r="5"/>
      <circle cx="124" cy="112" r="5"/><circle cx="158" cy="110" r="5"/><circle cx="138" cy="160" r="5"/>
    </g>
    <g fill="#FFFFFF" opacity=".4">
      <circle cx="106" cy="136" r="2"/><circle cx="152" cy="136" r="2"/><circle cx="176" cy="156" r="2"/>
      <circle cx="120" cy="100" r="1.8"/><circle cx="170" cy="74" r="1.8"/>
    </g>
    <path d="M150 68c-2-18 6-30 20-34 2 16-6 28-20 34z" fill="#4E8A5C"/>
    <path d="M150 68c-8-14-20-20-34-18 4 15 18 24 34 22z" fill="#5C9E68"/>
    <path d="M150 68v-16" stroke="#6B4A2B" stroke-width="3" stroke-linecap="round"/>`,
  peach: () => `
    <ellipse cx="150" cy="174" rx="68" ry="8" fill="#000" opacity=".05"/>
    <path d="M150 70c-30-10-62 2-70 30-8 28 10 54 38 60 14 3 24 0 32-6 8 6 18 9 32 6 28-6 46-32 38-60-8-28-40-40-70-30z" fill="#F2A05B"/>
    <path d="M150 70c-26 6-44 26-46 50-1 16 6 30 18 38-6-18-4-38 6-54 8-14 20-24 32-28-3-3-7-5-10-6z" fill="#F7B97E" opacity=".7"/>
    <ellipse cx="196" cy="128" rx="15" ry="18" fill="#8A5A2F" opacity=".3"/>
    <g fill="#6B5A44" opacity=".7"><circle cx="192" cy="122" r="2"/><circle cx="200" cy="131" r="1.8"/><circle cx="194" cy="139" r="1.6"/></g>
    <path d="M150 70c-1-14 4-24 14-28 1 12-4 22-14 28z" fill="#4E8A5C"/>
    <path d="M150 70c-8-10-18-14-28-12 4 11 15 17 28 16z" fill="#5C9E68"/>
    <path d="M150 74v-12" stroke="#6B4A2B" stroke-width="2.6" stroke-linecap="round"/>`,
  cucumber: () => `
    <ellipse cx="150" cy="172" rx="72" ry="8" fill="#000" opacity=".05"/>
    <path d="M70 128c-8-20 2-42 24-52 22-10 50-4 68 14 16 16 22 38 12 52-10 14-34 18-58 10-20-7-38-14-46-24z" fill="#5C9E5A"/>
    <path d="M74 122c-4-16 4-32 20-40 18-9 40-5 56 8-18-2-36 4-48 18-9 11-16 20-28 14z" fill="#7CB86E" opacity=".7"/>
    <g fill="#3F7B45" opacity=".55">
      <circle cx="108" cy="102" r="2.6"/><circle cx="132" cy="94" r="2.4"/><circle cx="160" cy="102" r="2.6"/>
      <circle cx="120" cy="126" r="2.4"/><circle cx="148" cy="120" r="2.6"/><circle cx="176" cy="118" r="2.4"/>
      <circle cx="134" cy="146" r="2.2"/><circle cx="162" cy="140" r="2.4"/>
    </g>
    <ellipse cx="200" cy="92" rx="17" ry="21" fill="#8FBF74" transform="rotate(24 200 92)"/>
    <ellipse cx="200" cy="92" rx="11" ry="14" fill="#D8E9B8" transform="rotate(24 200 92)"/>
    <g fill="#A9C98C"><circle cx="197" cy="87" r="1.8"/><circle cx="204" cy="95" r="1.8"/><circle cx="198" cy="99" r="1.6"/></g>`,
  mushroom: () => `
    <ellipse cx="150" cy="174" rx="70" ry="8" fill="#000" opacity=".05"/>
    <rect x="82" y="150" width="136" height="14" rx="6" fill="#D8CCB4"/>
    <g stroke="#F3EAD6" stroke-width="6" stroke-linecap="round">
      <path d="M104 152v-44"/><path d="M120 154v-52"/><path d="M136 152v-46"/>
      <path d="M152 154v-54"/><path d="M168 152v-44"/><path d="M184 154v-50"/><path d="M198 152v-38"/>
    </g>
    <g fill="#E8D9B8">
      <circle cx="104" cy="104" r="9"/><circle cx="120" cy="98" r="9"/><circle cx="136" cy="102" r="9"/>
      <circle cx="152" cy="96" r="10"/><circle cx="168" cy="104" r="9"/><circle cx="184" cy="100" r="9"/><circle cx="198" cy="110" r="8"/>
    </g>
    <g fill="#C9B48A" opacity=".65">
      <circle cx="101" cy="101" r="2"/><circle cx="117" cy="95" r="2"/><circle cx="149" cy="92" r="2.2"/><circle cx="181" cy="97" r="2"/>
    </g>
    <path d="M84 150c22-12 110-12 132 0" fill="none" stroke="#C6B89C" stroke-width="2" opacity=".7"/>`,
  lotus: () => `
    <ellipse cx="150" cy="176" rx="76" ry="8" fill="#000" opacity=".05"/>
    <rect x="56" y="150" width="188" height="16" rx="6" fill="#C9A57A"/>
    <ellipse cx="104" cy="120" rx="40" ry="30" fill="#FBF3E2" stroke="#E3D6BC" stroke-width="2"/>
    <g fill="#DCCBAE"><circle cx="92" cy="112" r="5"/><circle cx="108" cy="106" r="5"/><circle cx="120" cy="116" r="4.4"/><circle cx="102" cy="128" r="4.6"/><circle cx="118" cy="132" r="4"/><circle cx="86" cy="128" r="4"/></g>
    <ellipse cx="186" cy="116" rx="42" ry="31" fill="#FBF3E2" stroke="#E3D6BC" stroke-width="2"/>
    <g fill="#DCCBAE"><circle cx="174" cy="106" r="5"/><circle cx="190" cy="102" r="5"/><circle cx="202" cy="112" r="4.4"/><circle cx="184" cy="124" r="4.6"/><circle cx="200" cy="128" r="4"/><circle cx="168" cy="120" r="4"/><circle cx="192" cy="136" r="3.4"/></g>
    <g fill="#EAF3D8" opacity=".8"><circle cx="82" cy="108" r="2"/><circle cx="208" cy="108" r="2"/></g>`,
  lychee: () => `
    <ellipse cx="150" cy="174" rx="66" ry="8" fill="#000" opacity=".05"/>
    <circle cx="112" cy="118" r="34" fill="#C9453A"/>
    <circle cx="152" cy="100" r="35" fill="#D9584A"/>
    <circle cx="188" cy="126" r="33" fill="#C9453A"/>
    <circle cx="146" cy="144" r="34" fill="#D9584A"/>
    <g fill="#A8322C" opacity=".55">
      <circle cx="98" cy="108" r="2"/><circle cx="108" cy="128" r="2"/><circle cx="120" cy="100" r="1.8"/>
      <circle cx="144" cy="88" r="2"/><circle cx="160" cy="108" r="1.8"/><circle cx="136" cy="116" r="2"/>
      <circle cx="178" cy="116" r="2"/><circle cx="196" cy="134" r="1.8"/><circle cx="136" cy="136" r="2"/>
      <circle cx="156" cy="156" r="1.8"/>
    </g>
    <g fill="#F3E4CF" opacity=".65">
      <circle cx="104" cy="102" r="1.4"/><circle cx="150" cy="92" r="1.4"/><circle cx="186" cy="120" r="1.4"/>
      <circle cx="146" cy="138" r="1.4"/>
    </g>
    <path d="M152 74c-2-12 4-20 14-24 2 11-4 19-14 24z" fill="#4E8A5C"/>
    <path d="M152 74c-8-8-17-10-26-7 5 9 15 13 26 11z" fill="#5C9E68"/>
    <path d="M152 76v-12" stroke="#6B4A2B" stroke-width="2.6" stroke-linecap="round"/>`,
  chicken: () => `
    <ellipse cx="150" cy="176" rx="82" ry="9" fill="#000" opacity=".06"/>
    <rect x="54" y="92" width="192" height="76" rx="12" fill="#F3EEE2" stroke="#DDD3C0" stroke-width="2"/>
    <path d="M92 104c16-8 40-8 58 2 16 9 20 30 6 42-16 13-44 13-62 2-14-9-16-37-2-46z" fill="#E8A192"/>
    <path d="M160 104c16-6 36-2 46 10 8 10 4 26-8 33-14 9-34 7-44-4-8-10-6-30 6-39z" fill="#F0B2A3"/>
    <g stroke="#D98C7C" stroke-width="2" opacity=".55" fill="none" stroke-linecap="round">
      <path d="M104 120c10-4 20-2 28 4"/><path d="M100 136c12-3 24 0 32 6"/><path d="M170 118c10-2 22 2 30 8"/>
    </g>
    <path d="M54 78c40-16 152-16 192 0" fill="none" stroke="#E3D6BC" stroke-width="2" opacity=".8"/>
    <rect x="118" y="72" width="64" height="7" rx="3.5" fill="#D8CCB4"/>
    <g fill="#FFFFFF" opacity=".45"><ellipse cx="84" cy="100" rx="14" ry="4"/><ellipse cx="210" cy="160" rx="18" ry="4"/></g>`,
  "rice-bowl": () => `
    <ellipse cx="150" cy="176" rx="66" ry="8" fill="#000" opacity=".05"/>
    <path d="M76 108h148c0 40-30 62-74 62s-74-22-74-62z" fill="#F3EEE2" stroke="#DDD3C0" stroke-width="2"/>
    <path d="M86 108c14 18 50 28 64 28s50-10 64-28z" fill="#FFFFFF" opacity=".85"/>
    <g fill="#E8DCC4">
      <ellipse cx="118" cy="100" rx="13" ry="7"/><ellipse cx="146" cy="94" rx="14" ry="7"/><ellipse cx="176" cy="100" rx="13" ry="7"/>
      <ellipse cx="132" cy="108" rx="12" ry="6"/><ellipse cx="162" cy="108" rx="12" ry="6"/>
    </g>
    <g fill="#C9B48A" opacity=".5"><circle cx="124" cy="98" r="1.6"/><circle cx="152" cy="94" r="1.6"/><circle cx="170" cy="102" r="1.4"/></g>
    <path d="M196 62l-30 46" stroke="#8A5A2F" stroke-width="4" stroke-linecap="round"/>
    <path d="M208 66l-30 46" stroke="#A87E4A" stroke-width="4" stroke-linecap="round"/>
    <rect x="72" y="170" width="156" height="6" rx="3" fill="#D8CCB4"/>`,
  salad: () => `
    <ellipse cx="150" cy="176" rx="70" ry="8" fill="#000" opacity=".05"/>
    <path d="M70 112h160c-4 38-34 60-80 60s-76-22-80-60z" fill="#F3EEE2" stroke="#DDD3C0" stroke-width="2"/>
    <path d="M92 106c10-18 26-20 34-6 6 12-8 22-20 18-8-3-14-7-14-12z" fill="#5C9E68"/>
    <path d="M124 96c12-14 28-12 32 2 4 12-12 18-22 12-6-4-10-9-10-14z" fill="#7CB86E"/>
    <path d="M158 98c10-16 28-16 34-2 4 12-10 20-20 14-7-4-13-8-14-12z" fill="#4E8A5C"/>
    <path d="M186 108c8-12 22-12 26 0 4 10-8 16-16 10-5-4-9-7-10-10z" fill="#8FBF74"/>
    <path d="M110 112c10-10 24-8 28 4 4 10-10 16-18 10-5-4-9-9-10-14z" fill="#E8C26A"/>
    <path d="M148 108c10-10 24-8 28 4 4 10-10 16-18 10-5-4-9-9-10-14z" fill="#E8A192"/>
    <g fill="#D9C9A8" opacity=".8"><circle cx="104" cy="124" r="2"/><circle cx="140" cy="128" r="2"/><circle cx="176" cy="124" r="2"/><circle cx="120" cy="138" r="1.8"/><circle cx="160" cy="140" r="1.8"/></g>
    <path d="M64 112h172" stroke="#C9BCA2" stroke-width="3" stroke-linecap="round"/>`,
  persimmon: () => `
    <ellipse cx="150" cy="174" rx="62" ry="8" fill="#000" opacity=".05"/>
    <path d="M150 78c-34-6-62 12-66 40-4 28 20 46 50 46h32c30 0 54-18 50-46-4-28-32-46-66-40z" fill="#EE9436"/>
    <path d="M150 78c-28 2-50 18-56 40-4 18 4 32 18 40-6-18-2-36 10-50 8-9 18-14 28-16z" fill="#F5AE5A" opacity=".7"/>
    <ellipse cx="126" cy="104" rx="9" ry="14" fill="#FBD3A0" opacity=".55" transform="rotate(-20 126 104)"/>
    <path d="M150 78c-16-2-28-10-32-20 14-2 26 4 32 14 6-10 18-16 32-14-4 10-16 18-32 20z" fill="#4E8A5C"/>
    <path d="M150 78v-14" stroke="#6B4A2B" stroke-width="3" stroke-linecap="round"/>
    <g fill="#D97A28" opacity=".55"><circle cx="112" cy="128" r="2"/><circle cx="184" cy="120" r="2"/><circle cx="164" cy="146" r="1.8"/><circle cx="132" cy="150" r="1.6"/></g>`,
  ginkgo: () => `
    <ellipse cx="150" cy="176" rx="64" ry="8" fill="#000" opacity=".05"/>
    <g fill="#E8C26A">
      <ellipse cx="112" cy="132" rx="24" ry="20"/><ellipse cx="152" cy="146" rx="22" ry="19" fill="#DDB456"/>
      <ellipse cx="184" cy="124" rx="21" ry="18"/>
    </g>
    <g fill="#C99A3E" opacity=".55">
      <ellipse cx="106" cy="128" rx="3" ry="4"/><ellipse cx="118" cy="138" rx="2.4" ry="3.4"/>
      <ellipse cx="148" cy="142" rx="3" ry="4"/><ellipse cx="158" cy="150" rx="2.4" ry="3.2"/>
      <ellipse cx="180" cy="120" rx="2.6" ry="3.4"/><ellipse cx="190" cy="128" rx="2" ry="2.8"/>
    </g>
    <path d="M96 84c18 2 32 14 38 32-18-2-32-14-38-32z" fill="#7CB86E"/>
    <path d="M96 84c-2 18-12 32-28 40 0-18 10-32 28-40z" fill="#5C9E68"/>
    <path d="M96 84v-14" stroke="#6B4A2B" stroke-width="2.6" stroke-linecap="round"/>
    <g stroke="#F3E4CF" stroke-width="1.4" opacity=".7"><line x1="104" y1="134" x2="116" y2="134"/><line x1="144" y1="148" x2="158" y2="148"/></g>`,
  sprout: () => `
    <ellipse cx="150" cy="176" rx="66" ry="8" fill="#000" opacity=".05"/>
    <g stroke="#F3EAD6" stroke-width="5" stroke-linecap="round">
      <path d="M100 168c-6-28-2-50 8-68"/><path d="M118 170c-2-30 4-56 14-74"/>
      <path d="M138 168c2-26 10-48 22-64"/><path d="M160 170c2-30 12-52 24-66"/>
      <path d="M182 168c0-26 8-46 20-58"/><path d="M196 170c-2-22 2-40 12-52"/>
    </g>
    <g fill="#E8C26A">
      <ellipse cx="108" cy="96" rx="8" ry="6"/><ellipse cx="132" cy="92" rx="8" ry="6"/>
      <ellipse cx="160" cy="102" rx="8" ry="6"/><ellipse cx="184" cy="98" rx="8" ry="6"/>
      <ellipse cx="206" cy="112" rx="7" ry="5.4"/>
    </g>
    <g fill="#F6E2A8" opacity=".8">
      <ellipse cx="105" cy="94" rx="3" ry="2.2"/><ellipse cx="129" cy="90" rx="3" ry="2.2"/><ellipse cx="157" cy="100" rx="3" ry="2.2"/>
    </g>
    <g fill="#5C9E68">
      <path d="M112 122c8-6 16-6 22 0-8 6-16 6-22 0z"/><path d="M152 118c8-6 16-6 22 0-8 6-16 6-22 0z"/>
    </g>
    <rect x="74" y="166" width="152" height="10" rx="5" fill="#D8CCB4"/>`,
};

const SCENE_ART = {
  "apple-bruise":"./art/scenes/apple-bruise.svg",
  "strawberry":"./art/scenes/strawberry.svg",
  "banana":"./art/scenes/banana.svg",
  "potato":"./art/scenes/potato.svg",
  "flour":"./art/scenes/flour.svg",
  "peanut":"./art/scenes/peanut.svg",
  "tremella":"./art/scenes/tremella.svg",
  "sugarcane":"./art/scenes/sugarcane.svg",
  "tomato":"./art/scenes/tomato.svg",
  "crab":"./art/scenes/crab.svg"
};

export { SCENES, SCENE_ART };
