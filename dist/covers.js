// Exportable SVG art direction. Text stays editable in the downloaded SVG.
const palettes=[
 ['#ffe7e9','#ffb5c3','#ae204b','#f04c75','甜蜜粉'],
 ['#27282f','#080b11','#ffe1a5','#c79243','曜石金'],
 ['#1c4693','#599eed','#ffffff','#ffb335','赛道蓝'],
 ['#fc5942','#b20b23','#fff2bd','#ffbf63','新春红'],
 ['#ebe5ff','#ae9cfa','#44239a','#8062e6','镜像紫'],
 ['#f8ead2','#d5b28a','#613a1a','#b88752','牛皮纸'],
 ['#15544d','#032b27','#f4d591','#e3b660','球桌绿'],
 ['#ffe1a4','#fd9651','#742d23','#f86243','日历橙']
];
function cover(w){
 if(w.layout)return canvasMarkup(w);
 const n=w.theme||0,[a,b,c,d]=palettes[n],id='c'+w.id;
 const g=name=>'url(#'+id+name+')';
 const gradient=(name,v,z,extra='')=>`<linearGradient id="${id+name}" x2="0.8" y2="1"><stop stop-color="${v}"/>${extra}<stop offset="1" stop-color="${z}"/></linearGradient>`;
 const repeat=(num,fn)=>Array.from({length:num},(_,k)=>fn(k)).join('');
 const decor=[
 `<g transform="translate(493 205) rotate(13)"><rect x="-93" y="-51" width="180" height="116" rx="9" fill="#ffc4ca"/><path d="M-93 -50L0 23 87 -50" fill="#fff3eb"/><path d="M-93 64L-7 -12 87 64" fill="#ffe5df"/><path d="M-7 29C-100 -28 -16 -62 -7 -27C12 -65 83 -27 -7 29" fill="${g('pop')}"/></g><g fill="#fff6ee">${[ [56,64],[433,102],[562,48],[385,251] ].map(([x,y])=>`<path transform="translate(${x} ${y})" d="M0 -20Q2 -2 16 0Q2 2 0 20Q-2 2 -16 0Q-2 -2 0 -20"/>`).join('')}</g>`,
 `<g transform="rotate(-23 520 250)" fill="none" stroke="${d}">${repeat(23,k=>`<ellipse cx="521" cy="214" rx="${98+8*k}" ry="${200+2*k}" transform="rotate(${k*3} 521 214)" opacity="${.68-k*.022}" stroke-width="1.6"/>`)}</g><path d="M489 63h70m-35-35v70" stroke="#fff0c1" stroke-width="2"/><circle cx="524" cy="63" r="6" fill="#fff6c1"/>`,
 `<path fill="#7fbbf7" d="M0 266L240 205 340 237 484 153 600 195V330H0Z"/><path fill="#244996" d="M0 305L342 242 555 196 600 234V330H0Z"/><path fill="#ff7047" d="M112 330Q425 193 600 247V330"/>${repeat(5,k=>`<path fill="none" stroke="white" stroke-width="2.8" d="M${148+114*k} 330 Q${442+17*k} 206 600 ${248+7*k}"/>`)}<circle cx="503" cy="89" r="52" fill="#ffcc66"/><g fill="none" stroke="#162b65" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"><circle cx="482" cy="128" r="15" fill="#162b65"/><path d="M457 151L419 163 398 194M456 151L475 187 519 153M456 151L421 218 377 266 331 244M421 218L479 212 491 268"/><path stroke-width="30" d="M452 162L425 208"/></g>`,
 `<g transform="translate(486 96)" stroke="#ffda92">${repeat(28,k=>`<path transform="rotate(${k*360/28})" d="M0 21V${k%2?98:70}" stroke-width="3" stroke-dasharray="28 5 6 7"/>`)}</g><g transform="translate(493 224) rotate(-11)"><path d="M0 20V109" stroke="#ffc456" stroke-width="18"/><ellipse rx="85" ry="63" fill="${g('pop')}"/>${repeat(4,k=>`<ellipse rx="${20+k*17}" ry="63" fill="none" stroke="#ffc16a" stroke-width="2"/>`)}<path d="M-29 -62H29M-29 62H29" stroke="#ffce76" stroke-width="14"/></g>`,
 `<g transform="translate(472 169)" stroke="${c}" fill="none">${repeat(13,k=>`<rect x="-98" y="-98" width="196" height="196" stroke-width="4" rx="36" opacity=".55" transform="scale(${1.3-.08*k}) rotate(${k*8})"/>`)}</g>`,
 `<g transform="translate(490 186) rotate(8)"><path d="M-92 -44L8 -94 98 -51 0 7Z" fill="#fee4bc"/><path d="M-92 -44L0 7V118L-92 62Z" fill="#bd8a5b"/><path d="M0 7L98 -51V58L0 118Z" fill="#936038"/><path d="M-50 -65L43 -18V13" fill="none" stroke="#e0ba88" stroke-width="22"/><path d="M-77 8L-21 39V77L-77 43Z" fill="#fff2d8"/>${repeat(9,k=>`<path d="M${-70+5*k} ${18+2.8*k}v24" stroke="#42291c" stroke-width="${k%3+1}"/>`)}</g>`,
 `<path d="M200 346L575 0" stroke="#ba8e5f" stroke-width="11"/><g>${[[431,192,'#c50719'],[524,104,'#171719'],[522,235,'#fff9d9']].map(([x,y,col])=>`<circle cx="${x}" cy="${y+10}" r="53" fill="#002920"/><circle cx="${x}" cy="${y}" r="52" fill="${col}"/><circle cx="${x}" cy="${y}" r="52" fill="${g('ball')}"/>`).join('')}</g>`,
 `<g transform="translate(469 186) rotate(12)"><rect x="-87" y="-85" width="179" height="182" rx="14" fill="#ac472a"/><rect x="-91" y="-95" width="179" height="180" rx="14" fill="#fff6e7"/><path d="M-91 -52V-84Q-91 -95 -80 -95H78Q88 -95 88 -85V-52" fill="#ef503f"/>${repeat(4,k=>`<rect x="${-65+40*k}" y="-114" height="42" width="12" rx="6" fill="#863222"/>`)}<text y="49" text-anchor="middle" font-size="98" font-weight="bold" fill="#ea5430">29</text></g>`
 ][n];
 const value=esc(w.big), fs=Math.min(116,Math.floor(322/Math.max(Array.from(w.big).reduce((tot,ch)=>tot+(/[ -~]/.test(ch)?.57:1),0),1)));
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 330" width="1500" height="825" role="img" aria-label="${esc(w.line)}"><defs>${gradient('bg',a,b)}${gradient('pop',n===3?'#ffab49':'#ff849a',n===3?'#e00e18':'#e62458')}${gradient('text',n===1?'#ffecb6':c,n===1?'#e3b271':c,n===1?'<stop offset=".45" stop-color="#fff3cd"/><stop offset=".63" stop-color="#c28940"/>':'')}<radialGradient id="${id}ball" cx=".32" cy=".24" r=".8"><stop stop-color="white" stop-opacity=".84"/><stop offset=".24" stop-color="white" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient></defs><rect width="600" height="330" fill="${g('bg')}"/>${decor}<g font-family="Arial,Microsoft YaHei,PingFang SC,sans-serif" fill="${g('text')}"><text x="39" y="177" font-size="${fs}" font-weight="800" letter-spacing="-2">${value}</text><text x="43" y="234" font-size="${Math.min(36,Math.floor(330/w.line.length))}" font-weight="700">${esc(w.line)}</text><text x="43" y="295" font-size="17" letter-spacing="3">美号网  /  MEIHAO</text></g></svg>`;
}
