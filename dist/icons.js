const strokes={
 external:'M13 4h7v7 M20 4 10 14 M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5',
 terminal:'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2 M6 9l3 3-3 3 M12 15h5',
 grid:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z',
 stack:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5',
 box:'M4 5h16l2 10v5H2v-5z M3 14h5l2 3h4l2-3h5 M12 2v9m-3-3 3 3 3-3',
 star:'M12 2.7l3 6 6.7 1-4.85 4.7 1.15 6.65-6-3.15-6 3.15 1.15-6.65L2.3 9.7 9 8.7z',
 panel:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1 M9 4v16',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0 M9.5 9a2.6 2.6 0 1 1 4 2.2Q12 12 12 14 M12 17h.01',
 down:'M6 9l6 6 6-6', right:'M9 6l6 6-6 6', left:'M15 6l-6 6 6 6',
 download:'M12 3v12m-5-5 5 5 5-5 M4 15v5h16v-5',plus:'M5 12h14M12 5v14',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0M16 16l5 5',
 rotate:'M3 11a9 9 0 1 1 2 7 M3 4v7h7',
 db:'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0M3 6v12a9 3.5 0 0 0 18 0V6 M3 12a9 3.5 0 0 0 18 0',
 copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2 M15 5q0-2-2-2H5q-2 0-2 2v8q0 2 2 2',
 x:'M6 6l12 12M6 18 18 6', tick:'M4 12l5 5L20 6',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
 folder:'M2 7V5q0-1 2-1h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2Z M2 10h20',
 list:'M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1',
 settings:'M3 6h5m4 0h9 M3 12h11m4 0h3M3 18h3m4 0h11 M12 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M10 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
};
function icon(name,size=18,fill=false){return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${strokes[name]}"/></svg>`}
const brand=`<svg width="38" height="38" viewBox="0 0 40 40" fill="none" aria-hidden="true"><rect width="40" height="40" rx="12" fill="#6654EF"/><path d="M6 27L13 12Q15 8 18 12L21 18 16 28 14 22 11 29H7Q5 29 6 27" fill="#C9C4FF"/><path d="M14 29L23 11Q25 8 27 12L34 27Q35 29 33 29H28L25 20 21 29Z" fill="white"/></svg>`;
// Small original vector illustrations for the library counters.
function art(n){
 const [a,b,c]=[['#dbd6ff','#9985ff','#5e4ce0'],['#c2ddff','#75b1ff','#3682f3'],['#a9f4e5','#47d4bc','#15ab97'],['#ffe9a1','#ffca54','#ed9227']][n];
 const g='url(#tone'+n+')',h='url(#shine'+n+')';
 const tile='<path d="M17 36Q13 33 18 30L46 16Q50 14 55 16L83 30Q88 33 84 36L55 51Q50 53 45 51Z"/>';
 const star='M51 9 Q54 7 57 13L64 26 80 29Q87 30 82 37L71 49 73 65Q74 72 67 69L52 62 37 69Q29 72 31 63L33 48 21 36Q17 30 24 29L40 26 47 12Q49 9 51 9';
 const obj=[
 `<g fill="${c}" transform="translate(0 22)">${tile}</g><g fill="${g}" transform="translate(0 18)">${tile}</g><g fill="${c}" transform="translate(0 10)">${tile}</g><g fill="${h}" transform="translate(0 6)">${tile}</g><g fill="${c}" transform="translate(0 -2)">${tile}</g><g fill="${g}" stroke="white" stroke-opacity=".57" transform="translate(0 -6)">${tile}</g><path d="m36 25 17-8m-9 12 17-8" stroke="white" stroke-width="3" opacity=".9" stroke-linecap="round"/>`,
 `<g transform="rotate(-10 50 42)"><path fill="${g}" d="M18 24Q18 17 25 17H41L49 25H75Q82 25 82 31V60H18Z"/><rect x="24" y="26" width="53" height="36" rx="4" fill="#fff"/><rect x="25" y="31" width="54" height="32" rx="4" fill="${a}"/><path d="M18 36H84Q90 36 88 44L82 64Q81 69 74 69H23Q17 69 17 62Z" fill="${g}" stroke="${a}"/><path d="M57 49h17" stroke="#fff" stroke-linecap="round" stroke-width="4"/></g>`,
 `<g transform="rotate(10 50 40)"><rect x="25" y="12" width="50" height="61" rx="9" fill="${c}"/><rect x="21" y="10" width="51" height="61" rx="8" fill="${g}"/><rect x="28" y="18" width="37" height="44" rx="4" fill="white" opacity=".94"/><rect x="35" y="7" width="23" height="12" rx="5" fill="${c}"/><path d="M36 31h19m-19 9h12" stroke="${b}" stroke-width="4" stroke-linecap="round"/></g><circle cx="68" cy="55" r="18" fill="${g}" stroke="#fff" stroke-width="2"/><path d="m60 55 6 6 10-12" stroke="white" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
 `<g transform="rotate(11 50 40)"><path d="${star}" fill="${c}" transform="translate(4 3)"/><path d="${star}" fill="${g}" stroke="${a}"/><path d="m33 35 12-2 7-13" stroke="white" opacity=".65" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" fill="none"/></g>`][n];
 return `<svg class="art" viewBox="0 0 104 88" aria-hidden="true"><defs><linearGradient id="tone${n}" x2=".76" y2="1"><stop stop-color="${a}"/><stop offset=".54" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient><linearGradient id="shine${n}" x2=".65" y2="1"><stop stop-color="white"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><circle cx="53" cy="44" r="39" fill="${a}" opacity=".26"/><ellipse cx="52" cy="77" rx="28" ry="3" fill="${b}" opacity=".16"/><path fill="${b}" d="M12 11l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM90 56l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z"/><circle cx="86" cy="15" r="3" fill="${a}"/>${obj}</svg>`;
}
Object.assign(strokes,{
 photo:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2M3 17l5-5 3 3 5-6 5 6M10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
 film:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M10 9l5 3-5 3z',
 book:'M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-6-2-10 1v14',
 bot:'M12 3v4M10 3h4M6 7h12q3 0 3 3v7q0 3-3 3H6q-3 0-3-3v-7q0-3 3-3M8 12v2m8-2v2M1 12v3m22-3v3',
 pen:'M15 5l4 4M4 20l5-1L21 7q1-1 0-2l-2-2q-1-1-2 0L5 15z',
 spark:'M10 4Q10 12 2 13Q10 14 10 22Q11 14 19 13Q11 12 10 4M19 2v6m-3-3h6',
 home:'M3 10l9-7 9 7v10H3zM9 20v-7h6v7', person:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2q0-5 8-5t8 5v2',
 cal:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4m10-4v4M3 10h18M8 15h1m5 0h1',
});
const mascot=`<svg viewBox="0 0 320 220" class="mascot" aria-hidden="true"><defs>
<linearGradient id="vio" x1="0" y1="0" x2=".65" y2="1"><stop stop-color="#a8c3ff"/><stop offset=".55" stop-color="#8573ff"/><stop offset="1" stop-color="#5141d9"/></linearGradient>
<linearGradient id="pearl" x2=".6" y2="1"><stop stop-color="#fff"/><stop offset=".41" stop-color="#f8fbff"/><stop offset=".83" stop-color="#d2dbff"/><stop offset="1" stop-color="#a8a4ed"/></linearGradient>
<linearGradient id="screen" x2=".44" y2="1"><stop stop-color="#5662bf"/><stop offset=".4" stop-color="#272963"/><stop offset="1" stop-color="#181b4c"/></linearGradient>
<radialGradient id="shadow"><stop stop-color="#6654da" stop-opacity=".24"/><stop offset="1" stop-color="#9474ff" stop-opacity="0"/></radialGradient></defs>
<g fill="none" stroke="white" opacity=".65"><ellipse cx="150" cy="132" rx="158" ry="47" transform="rotate(-19 150 132)"/><ellipse cx="154" cy="134" rx="148" ry="40" transform="rotate(-19 154 134)"/></g>
<ellipse cx="168" cy="207" rx="99" ry="14" fill="url(#shadow)"/>
<g transform="rotate(8 168 113)"><path d="M174 58l14-28" stroke="#7371eb" stroke-width="6"/><circle cx="189" cy="27" r="10" fill="url(#vio)"/><circle cx="186" cy="23" r="3" fill="white"/>
<rect x="110" y="124" width="111" height="69" rx="34" fill="url(#pearl)" stroke="#f1f6ff" stroke-width="2"/>
<path d="M137 167l7-12 6 8 5-8 8 12" fill="none" stroke="#7665f4" stroke-width="6"/>
<rect x="79" y="84" width="38" height="50" rx="19" fill="url(#vio)"/>
<rect x="87" y="46" width="157" height="103" rx="48" fill="url(#pearl)" stroke="white" stroke-width="2"/>
<rect x="92" y="63" width="125" height="73" rx="36" fill="url(#screen)" stroke="#b6bdfa" stroke-width="3"/>
<path d="M106 93Q112 72 139 72" stroke="white" stroke-opacity=".3" stroke-width="4" fill="none" stroke-linecap="round"/>
<g stroke="#86efff" stroke-linecap="round" fill="none"><path d="M126 96v9m48-9v9" stroke-width="10"/><path d="M143 109q7 7 14 0" stroke-width="3"/></g>
<rect x="227" y="76" width="26" height="48" rx="13" fill="url(#vio)"/>
<ellipse cx="99" cy="163" rx="13" ry="23" transform="rotate(29 99 163)" fill="url(#pearl)"/><ellipse cx="233" cy="149" rx="16" ry="28" transform="rotate(32 233 149)" fill="url(#pearl)" stroke="white" stroke-width="2"/></g>
<g transform="rotate(-17 53 85)"><rect x="22" y="57" width="53" height="47" rx="12" fill="url(#vio)"/><path d="M30 94l14-15 8 9 8-6 9 12" fill="white"/><circle cx="59" cy="70" r="5" fill="white"/></g>
<g transform="rotate(17 270 54)"><rect x="254" y="34" width="51" height="44" rx="12" fill="#ffa378" stroke="#ffbf9c" stroke-width="2"/><path d="M274 45l16 11-16 10" fill="white"/></g>
<path d="M58 139Q61 156 77 158Q61 160 58 179Q55 160 40 158Q55 156 58 139" fill="#ffc05a"/><path d="M104 14Q106 26 118 29Q106 30 104 44Q102 30 90 29Q102 26 104 14" fill="#9885ff"/></svg>`;
