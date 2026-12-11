/**
 * Art for the decoration catalogue (V2). Plain SVG strings, flat-shaded in
 * the same warm palette as the house: wood #9C7552 / #B98D60 / #8A6648,
 * cream #FFF7EA, and soft accents. Each piece stands on the bottom edge of
 * its viewBox (the floor, the table top, or the hook it hangs from is
 * handled by the slot), so a piece can be dropped into any slot of its kind.
 *
 * None of these go through the room's theme recolouring, so the colours
 * here are free to repeat the room palette.
 */

const sh = (cx: number, cy: number, rx: number, ry = rx * 0.1, o = 0.16) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry.toFixed(1)}" fill="#5B4632" opacity="${o}"/>`;

// ------------------------------------------------------------------ floor

export const ART_RECORD = `<svg viewBox="0 0 120 180">
${sh(60, 174, 52, 6)}
<rect x="18" y="96" width="84" height="76" rx="6" fill="#8A6648"/>
<rect x="25" y="104" width="70" height="29" rx="4" fill="#B98D60"/><rect x="25" y="138" width="70" height="28" rx="4" fill="#B98D60"/>
<circle cx="60" cy="118" r="3.2" fill="#F2D287"/><circle cx="60" cy="152" r="3.2" fill="#F2D287"/>
<rect x="13" y="88" width="94" height="11" rx="4" fill="#6E5139"/>
<ellipse cx="48" cy="87" rx="30" ry="6.5" fill="#2E2A2A"/><ellipse cx="48" cy="86" rx="20" ry="4" fill="none" stroke="#4A4444" stroke-width="1.4"/><ellipse cx="48" cy="86" rx="7" ry="2" fill="#E88A74"/>
<path d="M88 86V66" stroke="#B48A44" stroke-width="5" stroke-linecap="round"/>
<path d="M86 68Q66 40 36 24Q64 2 106 8Q118 40 92 68Z" fill="#D9A84E"/>
<path d="M88 66Q74 40 56 22Q80 10 102 12Q110 40 92 66Z" fill="#F2CF7A" opacity=".75"/>
<ellipse cx="70" cy="15" rx="36" ry="9" transform="rotate(-10 70 15)" fill="#8A5E2A"/><ellipse cx="70" cy="15" rx="28" ry="5.5" transform="rotate(-10 70 15)" fill="#5E3E1C"/>
<path d="M30 86L70 80" stroke="#C9C1B4" stroke-width="2.4" stroke-linecap="round"/>
</svg>`;

export const ART_PIANO = `<svg viewBox="0 0 200 196">
${sh(100, 189, 94, 7)}
<rect x="14" y="16" width="172" height="160" rx="8" fill="#4A3426"/>
<rect x="10" y="10" width="180" height="12" rx="5" fill="#3A281D"/>
<rect x="24" y="28" width="152" height="56" rx="5" fill="#5E4433"/>
<path d="M44 40H156M44 72H156" stroke="#7A5A3F" stroke-width="2.2"/>
<rect x="78" y="44" width="44" height="32" rx="2" fill="#FFF8EA"/>
${[52, 58, 64, 70].map((y) => `<path d="M83 ${y}H117" stroke="#B9AFA0" stroke-width="1.2"/>`).join('')}
<circle cx="94" cy="58" r="2" fill="#5E4433"/><circle cx="106" cy="64" r="2" fill="#5E4433"/>
<rect x="6" y="90" width="188" height="12" rx="3" fill="#2E2018"/>
<rect x="14" y="101" width="172" height="17" fill="#FBF7EE"/>
${Array.from({ length: 20 }, (_, i) => `<path d="M${14 + (i + 1) * 8.6} 101V118" stroke="#D8D0C4" stroke-width="1"/>`).join('')}
${[0, 1, 3, 4, 5, 7, 8, 10, 11, 12, 14, 15, 17, 18].map((i) => `<rect x="${19 + i * 8.6}" y="101" width="5" height="10" rx="1" fill="#2E2A2A"/>`).join('')}
<rect x="22" y="122" width="156" height="46" rx="4" fill="#5E4433"/>
<rect x="30" y="130" width="64" height="30" rx="3" fill="#4A3426"/><rect x="106" y="130" width="64" height="30" rx="3" fill="#4A3426"/>
<rect x="24" y="168" width="16" height="14" rx="3" fill="#2E2018"/><rect x="160" y="168" width="16" height="14" rx="3" fill="#2E2018"/>
<path d="M14 52H2V44" stroke="#C9A24E" stroke-width="3" fill="none"/><rect x="-1" y="30" width="6" height="14" rx="2" fill="#FFF4D8"/><path d="M2 24Q5 28 2 30Q-1 28 2 24Z" fill="#F7B955"/>
<path d="M186 52H198V44" stroke="#C9A24E" stroke-width="3" fill="none"/><rect x="195" y="30" width="6" height="14" rx="2" fill="#FFF4D8"/><path d="M198 24Q201 28 198 30Q195 28 198 24Z" fill="#F7B955"/>
<path d="M30 18H90" stroke="#FFFFFF" stroke-width="2" opacity=".18"/>
</svg>`;

export const ART_EASEL = `<svg viewBox="0 0 130 214">
${sh(65, 207, 50, 6)}
<path d="M30 206L58 18M100 206L72 18" stroke="#9C7552" stroke-width="7" stroke-linecap="round"/>
<path d="M65 30L92 206" stroke="#8A6648" stroke-width="6" stroke-linecap="round"/>
<rect x="18" y="128" width="94" height="9" rx="3" fill="#8A6648"/>
<rect x="20" y="36" width="90" height="92" rx="3" fill="#FFFDF6"/>
<rect x="26" y="42" width="78" height="80" fill="#CFE6EE"/>
<circle cx="86" cy="60" r="9" fill="#F7DB98"/>
<path d="M26 98Q50 78 70 92Q86 82 104 90V122H26Z" fill="#9CC48A"/>
<path d="M26 108Q60 98 104 110V122H26Z" fill="#7DAA69"/>
<path d="M40 100L44 84L48 100Z" fill="#5E8F57"/>
<path d="M60 62Q70 58 78 66" stroke="#FFFFFF" stroke-width="3" fill="none" opacity=".8"/>
<path d="M14 140Q20 132 34 136Q40 144 30 148Q18 150 14 140Z" fill="#E9DCC6"/>
${[['#E88A74', 20, 140], ['#7FB0D8', 26, 136], ['#F7DB98', 30, 143]].map(([c, x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${c}"/>`).join('')}
<path d="M98 126L112 106" stroke="#C9A66B" stroke-width="3" stroke-linecap="round"/><path d="M112 106L115 101" stroke="#E88A74" stroke-width="4" stroke-linecap="round"/>
</svg>`;

export const ART_AQUARIUM = `<svg viewBox="0 0 160 176">
${sh(80, 170, 70, 6)}
<rect x="18" y="104" width="124" height="62" rx="5" fill="#8A6648"/>
<rect x="26" y="112" width="52" height="46" rx="3" fill="#B98D60"/><rect x="82" y="112" width="52" height="46" rx="3" fill="#B98D60"/>
<circle cx="72" cy="135" r="2.6" fill="#F2D287"/><circle cx="88" cy="135" r="2.6" fill="#F2D287"/>
<rect x="14" y="98" width="132" height="8" rx="3" fill="#6E5139"/>
<rect x="20" y="20" width="120" height="78" rx="4" fill="#9ED3E0" opacity=".9"/>
<rect x="20" y="34" width="120" height="64" fill="#6FB6CC" opacity=".55"/>
<path d="M20 90Q50 84 80 90Q110 96 140 88V98H20Z" fill="#E9D3A0"/>
<path d="M36 92Q30 70 38 54Q42 72 40 92Z" fill="#5E9A6A"/><path d="M42 92Q46 66 56 58Q50 76 48 92Z" fill="#7DBA82"/>
<path d="M118 92Q114 74 124 62Q126 78 124 92Z" fill="#5E9A6A"/>
<path d="M70 58Q80 50 90 58Q80 66 70 58Z" fill="#F28C5A"/><path d="M90 58L98 52V64Z" fill="#F28C5A"/><circle cx="75" cy="57" r="1.3" fill="#2E2A2A"/>
<path d="M98 76Q105 71 112 76Q105 81 98 76Z" fill="#F7DB98"/><path d="M98 76L92 72V80Z" fill="#F7DB98"/>
${[[60, 46, 2.6], [63, 36, 2], [58, 28, 1.6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#FFFFFF" stroke-width="1.2" opacity=".85"/>`).join('')}
<path d="M26 26L44 26L26 52Z" fill="#FFFFFF" opacity=".35"/>
<rect x="16" y="14" width="128" height="9" rx="3" fill="#4E6E7A"/>
<rect x="20" y="20" width="120" height="78" rx="4" fill="none" stroke="#B9D9E2" stroke-width="3"/>
</svg>`;

export const ART_ARMCHAIR = `<svg viewBox="0 0 170 150">
${sh(85, 143, 78, 7)}
<rect x="30" y="132" width="10" height="12" rx="3" fill="#6E5139"/><rect x="130" y="132" width="10" height="12" rx="3" fill="#6E5139"/>
<path d="M36 20Q85 6 134 20Q142 60 138 92H32Q28 60 36 20Z" fill="#D98C7A"/>
<path d="M85 13Q112 12 134 20Q142 60 138 92H100Z" fill="#C2766A" opacity=".5"/>
${[[60, 40], [85, 34], [110, 40], [72, 64], [98, 64]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3" fill="#B0645A"/>`).join('')}
<rect x="22" y="86" width="126" height="40" rx="14" fill="#E7A391"/>
<rect x="34" y="82" width="102" height="18" rx="9" fill="#F2B8A6"/>
<path d="M8 70Q8 56 24 56Q36 56 36 70V128H12Q8 128 8 120Z" fill="#D98C7A"/>
<path d="M162 70Q162 56 146 56Q134 56 134 70V128H158Q162 128 162 120Z" fill="#C2766A"/>
<path d="M12 62Q22 56 32 62" stroke="#F2B8A6" stroke-width="4" fill="none" stroke-linecap="round"/>
<path d="M98 44Q120 40 132 50L136 108Q118 112 104 104Z" fill="#F3E3C3"/>
${[54, 66, 78, 90, 100].map((y) => `<path d="M${100 + (y - 44) * 0.08} ${y}L${134 + (y - 44) * 0.05} ${y - 2}" stroke="#E4CDA0" stroke-width="3"/>`).join('')}
</svg>`;

export const ART_HAMMOCK = `<svg viewBox="0 0 240 156">
${sh(120, 150, 110, 6)}
<path d="M20 150L32 20M220 150L208 20" stroke="#9C7552" stroke-width="9" stroke-linecap="round"/>
<path d="M14 150H48M192 150H226" stroke="#8A6648" stroke-width="7" stroke-linecap="round"/>
<path d="M32 36L60 70M208 36L180 70" stroke="#E9DCC6" stroke-width="2.4"/>
<path d="M32 36L64 78M208 36L176 78" stroke="#E9DCC6" stroke-width="2.4"/>
<path d="M58 68Q120 130 182 68L176 82Q120 140 64 82Z" fill="#7FB0C8"/>
<path d="M58 68Q120 118 182 68" fill="none" stroke="#A9D0E0" stroke-width="5"/>
${[78, 100, 122, 144, 166].map((x, i) => `<path d="M${x} ${82 + Math.sin((x - 58) / 124 * Math.PI) * 26 - 8}v14" stroke="#F7F1E4" stroke-width="5" opacity="${i % 2 ? 0.6 : 0.9}"/>`).join('')}
<ellipse cx="78" cy="86" rx="16" ry="9" fill="#FFF7EA" transform="rotate(20 78 86)"/>
</svg>`;

export const ART_ROCKING = `<svg viewBox="0 0 130 170">
${sh(65, 164, 58, 5)}
<path d="M8 150Q65 172 124 150" stroke="#8A6648" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="M30 158L36 100M100 158L94 100" stroke="#9C7552" stroke-width="7" stroke-linecap="round"/>
<path d="M28 18Q65 4 102 18L98 100H32Z" fill="#B98D60"/>
${[44, 58, 72, 86].map((x) => `<path d="M${x} 16V98" stroke="#9C7552" stroke-width="5"/>`).join('')}
<path d="M28 18Q65 4 102 18" stroke="#8A6648" stroke-width="8" fill="none" stroke-linecap="round"/>
<rect x="18" y="96" width="94" height="14" rx="5" fill="#9C7552"/>
<rect x="24" y="86" width="82" height="14" rx="7" fill="#A3C6AC"/>
<path d="M14 82Q20 72 30 76L32 110H18Z" fill="#8A6648"/><path d="M116 82Q110 72 100 76L98 110H112Z" fill="#8A6648"/>
<path d="M52 34Q74 30 92 40L96 120Q74 128 58 118Z" fill="#E7C9A0"/>
${[46, 60, 74, 88, 102].map((y, i) => `<path d="M${55 + i} ${y}L${93 + i * 0.6} ${y - 3}" stroke="${i % 2 ? '#D98C7A' : '#F2E3C7'}" stroke-width="5"/>`).join('')}
</svg>`;

export const ART_CATTOWER = `<svg viewBox="0 0 140 236">
${sh(70, 230, 62, 6)}
<rect x="12" y="212" width="116" height="18" rx="6" fill="#C9B8A0"/><rect x="12" y="212" width="116" height="7" rx="3" fill="#DCCDB6"/>
<rect x="30" y="120" width="18" height="94" fill="#D9C39A"/><rect x="94" y="56" width="18" height="158" fill="#D9C39A"/>
${Array.from({ length: 12 }, (_, i) => `<path d="M30 ${126 + i * 7.5}H48M94 ${62 + i * 7.5}H112" stroke="#BFA77C" stroke-width="2"/>`).join('')}
${Array.from({ length: 8 }, (_, i) => `<path d="M94 ${152 + i * 7.5}H112" stroke="#BFA77C" stroke-width="2"/>`).join('')}
<rect x="14" y="110" width="66" height="14" rx="6" fill="#B9AACD"/><rect x="14" y="110" width="66" height="5" rx="2.5" fill="#CFC3E3"/>
<path d="M60 124V148" stroke="#E9DCC6" stroke-width="1.6"/><circle cx="60" cy="152" r="6" fill="#E88A74"/><path d="M55 150L65 154M56 156L64 148" stroke="#F2B8A6" stroke-width="1.4"/>
<path d="M72 40Q72 24 103 24Q134 24 134 40V58H72Z" fill="#B9AACD"/>
<path d="M80 58Q80 36 103 36Q126 36 126 58Z" fill="#6E6386"/>
<rect x="70" y="54" width="66" height="10" rx="4" fill="#CFC3E3"/>
<path d="M90 24L96 12L102 24M106 24L112 12L118 24" fill="#B9AACD"/>
<rect x="18" y="166" width="34" height="10" rx="4" fill="#B9AACD"/>
</svg>`;

export const ART_TELESCOPE = `<svg viewBox="0 0 130 196">
${sh(64, 190, 48, 5)}
<path d="M64 110L28 188M64 110L100 188M64 110L66 192" stroke="#6E5139" stroke-width="6" stroke-linecap="round"/>
<circle cx="64" cy="110" r="9" fill="#5E4433"/>
<path d="M22 132L116 36" stroke="#2E3A4A" stroke-width="2" opacity="0"/>
<g transform="rotate(-42 64 104)">
<rect x="14" y="94" width="110" height="20" rx="6" fill="#C9A24E"/>
<rect x="14" y="94" width="110" height="7" rx="3.5" fill="#E9C97A"/>
<rect x="118" y="90" width="12" height="28" rx="3" fill="#8A6A30"/>
<rect x="2" y="98" width="16" height="12" rx="3" fill="#8A6A30"/>
<rect x="48" y="92" width="8" height="24" rx="2" fill="#8A6A30"/><rect x="84" y="92" width="8" height="24" rx="2" fill="#8A6A30"/>
</g>
<circle cx="64" cy="104" r="6" fill="#3A281D"/>
<path d="M104 30L110 24M112 40L120 38M96 22L94 14" stroke="#F7DB98" stroke-width="2.4" stroke-linecap="round"/>
</svg>`;

export const ART_DESK = `<svg viewBox="0 0 180 170">
${sh(90, 164, 84, 6)}
<rect x="14" y="78" width="152" height="12" rx="4" fill="#8A6648"/>
<rect x="18" y="90" width="52" height="70" rx="4" fill="#9C7552"/>
<rect x="24" y="96" width="40" height="18" rx="3" fill="#B98D60"/><rect x="24" y="118" width="40" height="18" rx="3" fill="#B98D60"/><rect x="24" y="140" width="40" height="16" rx="3" fill="#B98D60"/>
${[105, 127, 148].map((y) => `<circle cx="44" cy="${y}" r="2.4" fill="#F2D287"/>`).join('')}
<rect x="148" y="90" width="12" height="70" rx="3" fill="#9C7552"/>
<path d="M120 78V44" stroke="#5E6A72" stroke-width="4"/><path d="M120 44L140 30" stroke="#5E6A72" stroke-width="4" stroke-linecap="round"/>
<path d="M130 22L156 34L146 48Z" fill="#3E8A7A"/><ellipse cx="120" cy="78" rx="12" ry="3" fill="#5E6A72"/>
<rect x="44" y="64" width="54" height="14" rx="1" fill="#FFFDF6" transform="rotate(-4 70 70)"/>
<path d="M50 70H90M50 74H82" stroke="#C9BCA2" stroke-width="1.4" transform="rotate(-4 70 70)"/>
<rect x="28" y="60" width="16" height="18" rx="3" fill="#2E3A4A"/>
<path d="M36 60Q30 30 48 14Q44 36 40 60Z" fill="#F7F1E4"/><path d="M36 60Q34 40 44 20" stroke="#C9BCA2" stroke-width="1.2" fill="none"/>
<rect x="100" y="60" width="16" height="18" rx="2" fill="#E88A74"/><rect x="102" y="60" width="12" height="4" fill="#F2B8A6"/>
</svg>`;

export const ART_SEWING = `<svg viewBox="0 0 170 160">
${sh(85, 154, 80, 6)}
<rect x="10" y="80" width="150" height="10" rx="4" fill="#8A6648"/>
<path d="M22 90L18 152M148 90L152 152" stroke="#3E3A3A" stroke-width="6" stroke-linecap="round"/>
<path d="M20 120H150" stroke="#3E3A3A" stroke-width="4"/>
<circle cx="85" cy="136" r="12" fill="none" stroke="#3E3A3A" stroke-width="4"/><path d="M85 124V148M73 136H97" stroke="#3E3A3A" stroke-width="2.4"/>
<path d="M40 80V40Q40 30 50 30H118Q128 30 128 40V54H62V80Z" fill="#A8D5C4"/>
<path d="M62 54H128V62Q128 66 124 66H66Z" fill="#8CC0AE"/>
<rect x="104" y="62" width="10" height="16" fill="#C9D5D0"/><path d="M109 78V82" stroke="#5E6A72" stroke-width="2"/>
<circle cx="124" cy="42" r="8" fill="#E9E0CE"/><circle cx="124" cy="42" r="3" fill="#8CC0AE"/>
<rect x="64" y="24" width="12" height="8" rx="2" fill="#E88A74"/><path d="M70 24V16" stroke="#C9BCA2" stroke-width="2"/>
<path d="M120 80Q138 70 158 78L154 86Q140 82 124 88Z" fill="#F2B9B9"/>
${[128, 136, 144].map((x) => `<circle cx="${x}" cy="${79 + (x - 128) * 0.1}" r="1.6" fill="#FFFFFF"/>`).join('')}
<path d="M14 80Q24 70 34 78" fill="#F7DB98"/>
</svg>`;

export const ART_BEANBAG = `<svg viewBox="0 0 160 110">
${sh(80, 102, 74, 7)}
<path d="M12 96Q6 60 34 40Q60 22 96 30Q140 40 150 78Q152 98 130 102H30Q14 102 12 96Z" fill="#F2B84E"/>
<path d="M96 30Q140 40 150 78Q152 98 130 102H100Q118 70 96 30Z" fill="#E0A03A" opacity=".7"/>
<path d="M30 70Q60 56 104 70Q110 84 96 90H42Q28 86 30 70Z" fill="#F7CF7A"/>
<path d="M40 44Q54 34 70 34" stroke="#FFE3A3" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M60 30Q70 22 78 30" stroke="#E0A03A" stroke-width="3" fill="none"/>
</svg>`;

export const ART_STOVE = `<svg viewBox="0 0 120 240">
${sh(60, 234, 50, 6)}
<rect x="54" y="0" width="14" height="118" fill="#3E3A3A"/><rect x="50" y="40" width="22" height="8" rx="2" fill="#2E2A2A"/>
<path d="M22 124Q22 108 60 108Q98 108 98 124V196Q98 214 60 214Q22 214 22 196Z" fill="#3E3A3A"/>
<path d="M60 108Q98 108 98 124V196Q98 214 60 214Z" fill="#2E2A2A" opacity=".6"/>
<rect x="16" y="112" width="88" height="10" rx="4" fill="#2E2A2A"/>
<path d="M40 150Q40 138 60 138Q80 138 80 150V184H40Z" fill="#5A2E1E"/>
<path d="M44 184Q48 160 60 152Q72 160 76 184Z" fill="#F2A65A"/><path d="M52 184Q55 168 60 164Q65 168 68 184Z" fill="#FBD98A"/>
<path d="M40 150Q40 138 60 138Q80 138 80 150V184H40Z" fill="none" stroke="#7A7470" stroke-width="3"/>
<path d="M50 138V184M70 138V184" stroke="#7A7470" stroke-width="2"/>
<rect x="24" y="212" width="12" height="18" rx="3" fill="#2E2A2A"/><rect x="84" y="212" width="12" height="18" rx="3" fill="#2E2A2A"/>
<path d="M66 108Q66 92 82 92Q98 92 98 108Z" fill="#C9A24E"/><path d="M98 98Q108 94 110 104" stroke="#C9A24E" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="78" y="86" width="8" height="6" rx="2" fill="#8A6A30"/>
<path d="M104 86Q100 76 106 68Q112 60 108 52" stroke="#FFFFFF" stroke-width="3" fill="none" opacity=".5" stroke-linecap="round"/>
</svg>`;

export const ART_YOGAMAT = `<svg viewBox="0 0 220 74">
${sh(110, 64, 104, 9, 0.1)}
<path d="M12 52L42 26H200L176 56Z" fill="#9BC7B0"/>
<path d="M12 52L176 56L176 62L12 58Z" fill="#7DAF97"/>
<path d="M30 46L52 30M60 46L80 30M90 47L110 30M120 48L140 30M150 50L170 30" stroke="#B9DCC9" stroke-width="2" opacity=".7"/>
<rect x="178" y="30" width="34" height="22" rx="11" fill="#E7A391"/><ellipse cx="208" cy="41" rx="6" ry="11" fill="#F2B8A6"/><ellipse cx="208" cy="41" rx="2.6" ry="5" fill="#D98C7A"/>
<ellipse cx="30" cy="22" rx="10" ry="6" fill="#B9CFDF"/><rect x="20" y="18" width="20" height="6" fill="#B9CFDF"/><ellipse cx="30" cy="16" rx="10" ry="5" fill="#D6E6F0"/>
</svg>`;

export const ART_TEACART = `<svg viewBox="0 0 160 156">
${sh(80, 150, 70, 5)}
<path d="M22 50V134M138 50V134" stroke="#C9A24E" stroke-width="5"/>
<path d="M138 50Q150 46 152 36" stroke="#C9A24E" stroke-width="5" fill="none" stroke-linecap="round"/>
<rect x="16" y="46" width="128" height="9" rx="4" fill="#FBF7EE"/><rect x="16" y="96" width="128" height="9" rx="4" fill="#FBF7EE"/>
<path d="M18 55H142M18 105H142" stroke="#E6DCCB" stroke-width="2"/>
<circle cx="28" cy="140" r="9" fill="#5E4433"/><circle cx="132" cy="140" r="9" fill="#5E4433"/><circle cx="28" cy="140" r="3" fill="#C9A24E"/><circle cx="132" cy="140" r="3" fill="#C9A24E"/>
<path d="M44 46Q40 22 62 20Q84 22 80 46Z" fill="#FFFFFF"/><path d="M80 32Q92 30 92 22" stroke="#FFFFFF" stroke-width="4" fill="none" stroke-linecap="round"/>
<path d="M44 34Q62 30 80 34" stroke="#8CB6D6" stroke-width="3" fill="none"/><circle cx="62" cy="17" r="4" fill="#8CB6D6"/>
<path d="M98 46V36H126V46Z" fill="#F2B9B9"/><path d="M96 36Q112 26 128 36Z" fill="#FFF4E6"/><circle cx="112" cy="28" r="4" fill="#E85A5A"/>
${[[40, 96], [60, 96], [80, 96]].map(([x, y]) => `<ellipse cx="${x}" cy="${y - 4}" rx="9" ry="5" fill="#F7DB98"/><ellipse cx="${x}" cy="${y - 7}" rx="8" ry="3" fill="#E9C27A"/>`).join('')}
<path d="M100 96Q104 84 116 84Q128 84 130 96Z" fill="#A6C98F"/>
</svg>`;

export const ART_GLOBE = `<svg viewBox="0 0 110 176">
${sh(55, 170, 36, 5)}
<path d="M34 168L55 130L76 168" stroke="#8A6648" stroke-width="6" fill="none" stroke-linecap="round"/>
<path d="M55 130V112" stroke="#8A6648" stroke-width="6"/>
<path d="M18 68Q20 112 55 114Q90 112 92 68" stroke="#C9A24E" stroke-width="5" fill="none"/>
<circle cx="55" cy="66" r="36" fill="#7FB0D8"/>
<path d="M30 52Q40 40 52 46Q56 58 44 62Q38 72 30 66Z" fill="#9CC48A"/><path d="M62 70Q76 64 84 76Q80 90 68 92Q60 84 62 70Z" fill="#9CC48A"/><path d="M60 38Q70 34 78 42Q70 48 62 46Z" fill="#9CC48A"/>
<path d="M26 54Q38 42 50 40" stroke="#FFFFFF" stroke-width="4" fill="none" opacity=".45" stroke-linecap="round"/>
<path d="M55 26V30M55 102V106" stroke="#C9A24E" stroke-width="5"/>
</svg>`;

export const ART_TOYBOX = `<svg viewBox="0 0 160 130">
${sh(80, 124, 74, 6)}
<path d="M30 38Q40 6 56 30" fill="#C7B5EC"/><circle cx="44" cy="26" r="16" fill="#E7C9A0"/><circle cx="34" cy="14" r="6" fill="#E7C9A0"/><circle cx="54" cy="14" r="6" fill="#E7C9A0"/>
<circle cx="39" cy="25" r="2" fill="#3E3A3A"/><circle cx="49" cy="25" r="2" fill="#3E3A3A"/><ellipse cx="44" cy="31" rx="4" ry="3" fill="#C2766A"/>
<circle cx="112" cy="28" r="14" fill="#E85A5A"/><path d="M98 28H126M112 14V42" stroke="#FFFFFF" stroke-width="3"/>
<rect x="74" y="12" width="12" height="30" rx="3" fill="#7FB0D8" transform="rotate(14 80 27)"/>
<rect x="14" y="40" width="132" height="80" rx="8" fill="#F2B9B9"/>
<rect x="14" y="40" width="132" height="16" rx="6" fill="#E89A9A"/>
<path d="M14 80H146" stroke="#E89A9A" stroke-width="3"/>
${[[40, 96, '#F7DB98'], [80, 96, '#9BC7B0'], [120, 96, '#B9CFDF']].map(([x, y, c]) => `<path d="M${x} ${(y as number) - 10}L${(x as number) + 3} ${(y as number) - 3}L${(x as number) + 10} ${(y as number) - 3}L${(x as number) + 4} ${(y as number) + 2}L${(x as number) + 6} ${(y as number) + 10}L${x} ${(y as number) + 5}L${(x as number) - 6} ${(y as number) + 10}L${(x as number) - 4} ${(y as number) + 2}L${(x as number) - 10} ${(y as number) - 3}L${(x as number) - 3} ${(y as number) - 3}Z" fill="${c}"/>`).join('')}
</svg>`;

export const ART_FIG = `<svg viewBox="0 0 120 236">
${sh(60, 230, 40, 5)}
<path d="M40 196H80L76 228Q60 234 44 228Z" fill="#E9DCC6"/><path d="M36 192H84V200H36Z" fill="#D8C8AC"/>
<path d="M60 196V40M60 120L40 90M60 90L80 60" stroke="#7A5A3F" stroke-width="4" fill="none" stroke-linecap="round"/>
${[[60, 30, 0, '#6FA56A'], [40, 84, -40, '#7DBA82'], [82, 56, 36, '#5E9A6A'], [36, 50, -30, '#5E9A6A'], [84, 96, 40, '#6FA56A'], [46, 124, -46, '#5E9A6A'], [76, 132, 44, '#7DBA82'], [60, 70, 0, '#7DBA82'], [58, 104, 10, '#6FA56A'], [30, 108, -60, '#7DBA82']].map(([x, y, r, c]) => `<path d="M${x} ${(y as number) + 18}Q${(x as number) - 16} ${y} ${x} ${(y as number) - 18}Q${(x as number) + 16} ${y} ${x} ${(y as number) + 18}Z" fill="${c}" transform="rotate(${r} ${x} ${y})"/><path d="M${x} ${(y as number) + 16}V${(y as number) - 14}" stroke="#B9DCA9" stroke-width="1.4" opacity=".6" transform="rotate(${r} ${x} ${y})"/>`).join('')}
</svg>`;

export const ART_LANTERN = `<svg viewBox="0 0 80 216">
${sh(40, 210, 26, 4)}
<rect x="37" y="110" width="6" height="96" fill="#2E2A2A"/><path d="M20 210L40 196L60 210" stroke="#2E2A2A" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="M14 30Q14 8 40 8Q66 8 66 30V96Q66 116 40 116Q14 116 14 96Z" fill="#FFF0CF"/>
<path d="M40 8Q66 8 66 30V96Q66 116 40 116Z" fill="#F7DFA8" opacity=".7"/>
${[30, 48, 66, 84, 100].map((y) => `<path d="M14 ${y}Q40 ${y + 6} 66 ${y}" stroke="#E6C88A" stroke-width="1.6" fill="none"/>`).join('')}
<rect x="30" y="2" width="20" height="8" rx="3" fill="#2E2A2A"/><rect x="30" y="114" width="20" height="6" rx="3" fill="#2E2A2A"/>
</svg>`;

// ------------------------------------------------------------------ wall

export const ART_LANDSCAPE = `<svg viewBox="0 0 92 74">
<rect x="0" y="0" width="92" height="74" rx="6" fill="#C49A6C"/><rect x="8" y="8" width="76" height="58" rx="3" fill="#CFE3C4"/>
<path d="M8 56L34 30L52 48L66 34L84 56V66H8Z" fill="#8FB88A"/><circle cx="70" cy="22" r="6" fill="#F7DB98"/>
</svg>`;

export const ART_CATPIC = `<svg viewBox="0 0 80 98">
<ellipse cx="40" cy="49" rx="38" ry="47" fill="#C9A24E"/><ellipse cx="40" cy="49" rx="31" ry="40" fill="#F6E1E6"/>
<path d="M18 92Q20 66 40 64Q60 66 62 92Z" fill="#9C8A8A"/>
<path d="M24 40L22 22L34 32Z" fill="#B9A3A3"/><path d="M56 40L58 22L46 32Z" fill="#B9A3A3"/>
<ellipse cx="40" cy="48" rx="18" ry="16" fill="#B9A3A3"/>
<path d="M30 46Q33 42 36 46M44 46Q47 42 50 46" stroke="#3E3A3A" stroke-width="2" fill="none" stroke-linecap="round"/>
<path d="M38 52L40 54L42 52" stroke="#C2766A" stroke-width="1.6" fill="none"/>
<circle cx="29" cy="53" r="3" fill="#F2B9B9" opacity=".8"/><circle cx="51" cy="53" r="3" fill="#F2B9B9" opacity=".8"/>
<path d="M28 68Q40 76 52 68L50 74Q40 80 30 74Z" fill="#E85A5A"/>
<path d="M40 2L44 -2" stroke="#8A6A30" stroke-width="2"/>
</svg>`;

export const ART_CUCKOO = `<svg viewBox="0 0 76 138">
<path d="M38 2L74 34H2Z" fill="#6E5139"/><path d="M38 2L74 34H38Z" fill="#5E4433"/>
${[10, 22, 34, 46, 58, 66].map((x) => `<path d="M${x} 34Q${x + 3} 40 ${x + 6} 34" fill="#9C7552"/>`).join('')}
<rect x="8" y="32" width="60" height="58" rx="3" fill="#9C7552"/>
<path d="M30 40H46V52H30Z" fill="#3A281D"/><circle cx="38" cy="47" r="3" fill="#F7DB98"/>
<circle cx="38" cy="70" r="14" fill="#FFF8EA"/><circle cx="38" cy="70" r="14" fill="none" stroke="#C9A24E" stroke-width="2"/>
<path d="M38 70V61M38 70L44 73" stroke="#3E3A3A" stroke-width="2" stroke-linecap="round"/>
<path d="M14 90V104M14 90" stroke="#3A281D" stroke-width="1.4"/>
<path d="M30 90V118M46 90V126" stroke="#3A281D" stroke-width="1.4"/>
<path d="M27 118Q30 108 33 118Q30 128 27 118Z" fill="#8A5E2A"/><path d="M43 126Q46 116 49 126Q46 136 43 126Z" fill="#8A5E2A"/>
<path d="M38 90V108" stroke="#C9A24E" stroke-width="1.6"/><circle cx="38" cy="110" r="5" fill="#C9A24E"/>
<path d="M14 88Q20 80 26 88M50 88Q56 80 62 88" stroke="#A3C6AC" stroke-width="3" fill="none"/>
</svg>`;

export const ART_WREATH = `<svg viewBox="0 0 96 104">
<path d="M48 0V12" stroke="#B98D60" stroke-width="2"/>
<circle cx="48" cy="56" r="34" fill="none" stroke="#C9B38A" stroke-width="12"/>
${Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2, x = 48 + Math.cos(a) * 34, y = 56 + Math.sin(a) * 34; return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="8" ry="3.6" fill="${i % 2 ? '#8FAF7A' : '#A8C48E'}" transform="rotate(${((a * 180) / Math.PI + 60).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`; }).join('')}
${[[20, 40, '#F2B9B9'], [72, 34, '#F7DB98'], [80, 70, '#E7A9A0'], [30, 84, '#C7B5EC'], [56, 90, '#F7DB98']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${c}"/><circle cx="${x}" cy="${y}" r="2" fill="#FFF4D8"/>`).join('')}
<path d="M38 20Q48 28 58 20L54 30Q48 26 42 30Z" fill="#D98C7A"/><circle cx="48" cy="24" r="3" fill="#C2766A"/>
</svg>`;

export const ART_MIRROR = `<svg viewBox="0 0 84 104">
<ellipse cx="42" cy="54" rx="40" ry="48" fill="#C9A24E"/>
${Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2; return `<circle cx="${(42 + Math.cos(a) * 40).toFixed(1)}" cy="${(54 + Math.sin(a) * 48).toFixed(1)}" r="3.4" fill="#E9C97A"/>`; }).join('')}
<ellipse cx="42" cy="54" rx="32" ry="40" fill="#CFE2EA"/>
<path d="M22 40Q30 22 46 18L24 58Z" fill="#FFFFFF" opacity=".55"/><path d="M58 80Q54 88 46 90" stroke="#FFFFFF" stroke-width="3" fill="none" opacity=".5"/>
<path d="M42 0Q36 6 42 8Q48 6 42 0Z" fill="#C9A24E"/>
</svg>`;

export const ART_GARLAND = `<svg viewBox="0 0 170 56">
<path d="M4 8Q85 46 166 8" stroke="#8A6648" stroke-width="1.6" fill="none"/>
${Array.from({ length: 9 }, (_, i) => { const t = (i + 0.5) / 9, x = 4 + t * 162, y = 8 + 4 * t * (1 - t) * 38 + 6; const c = ['#F7DB98', '#F2B9B9', '#B9CFDF', '#C7B5EC'][i % 4]; return `<path d="M${x.toFixed(1)} ${(y - 7).toFixed(1)}L${(x + 2.3).toFixed(1)} ${(y - 2.2).toFixed(1)}L${(x + 7.4).toFixed(1)} ${(y - 1.6).toFixed(1)}L${(x + 3.5).toFixed(1)} ${(y + 1.8).toFixed(1)}L${(x + 4.6).toFixed(1)} ${(y + 7).toFixed(1)}L${x.toFixed(1)} ${(y + 4.2).toFixed(1)}L${(x - 4.6).toFixed(1)} ${(y + 7).toFixed(1)}L${(x - 3.5).toFixed(1)} ${(y + 1.8).toFixed(1)}L${(x - 7.4).toFixed(1)} ${(y - 1.6).toFixed(1)}L${(x - 2.3).toFixed(1)} ${(y - 2.2).toFixed(1)}Z" fill="${c}"/>`; }).join('')}
</svg>`;

export const ART_HANGPLANT = `<svg viewBox="0 0 80 140">
<path d="M40 0L22 60M40 0L58 60M40 0L40 60" stroke="#E9DCC6" stroke-width="2"/>
<path d="M24 52L40 58L56 52" stroke="#E9DCC6" stroke-width="2" fill="none"/>
<path d="M20 60H60L56 84Q40 90 24 84Z" fill="#E7A391"/><path d="M18 58H62V64H18Z" fill="#D98C7A"/>
<path d="M26 62Q10 90 16 126M54 62Q70 96 62 132M40 64Q38 96 44 118" stroke="#5E9A6A" stroke-width="2.4" fill="none"/>
${[[17, 80], [12, 100], [16, 120], [64, 82], [68, 104], [62, 126], [40, 90], [44, 112], [30, 70], [52, 70]].map(([x, y], i) => `<path d="M${x} ${y}q-7 -4 -1 -9q7 3 1 9Z" fill="${i % 2 ? '#7DBA82' : '#9CC48A'}"/>`).join('')}
</svg>`;

export const ART_MAP = `<svg viewBox="0 0 116 84">
<rect x="6" y="4" width="104" height="76" fill="#EAD9B0"/>
<path d="M6 4L14 10L6 18M110 4L102 12L110 20M6 80L14 72L6 64M110 80L102 74L110 66" fill="#D9C38E"/>
<path d="M24 50Q30 30 48 34Q58 20 70 30Q82 28 80 44Q90 58 72 62Q60 72 46 64Q26 66 24 50Z" fill="#C9D9A0"/>
<path d="M24 50Q30 30 48 34Q58 20 70 30Q82 28 80 44Q90 58 72 62Q60 72 46 64Q26 66 24 50Z" fill="none" stroke="#8A6A30" stroke-width="1.4"/>
<path d="M30 70Q50 60 64 50Q78 40 96 22" stroke="#C2766A" stroke-width="1.6" stroke-dasharray="4 3" fill="none"/>
<path d="M92 18L100 26M100 18L92 26" stroke="#C2766A" stroke-width="2.4"/>
<circle cx="94" cy="62" r="9" fill="none" stroke="#8A6A30" stroke-width="1.2"/><path d="M94 52V72M84 62H104" stroke="#8A6A30" stroke-width="1"/><path d="M94 54L96 62L94 70L92 62Z" fill="#C2766A"/>
<path d="M2 4H114" stroke="#6E5139" stroke-width="5" stroke-linecap="round"/><path d="M2 80H114" stroke="#6E5139" stroke-width="5" stroke-linecap="round"/>
</svg>`;

export const ART_TAPESTRY = `<svg viewBox="0 0 86 120">
<path d="M2 4H84" stroke="#8A6648" stroke-width="5" stroke-linecap="round"/>
<rect x="8" y="6" width="70" height="92" fill="#F3E3C3"/>
<path d="M8 22H78" stroke="#D98C7A" stroke-width="8"/><path d="M8 34H78" stroke="#E9B27A" stroke-width="4"/>
${[18, 32, 46, 60].map((x) => `<path d="M${x} 50L${x + 7} 60L${x} 70L${x - 7} 60Z" fill="#7FB0C8"/>`).join('')}
<path d="M8 80H78" stroke="#A3C6AC" stroke-width="8"/>
<path d="M8 92H78" stroke="#D98C7A" stroke-width="3"/>
${Array.from({ length: 12 }, (_, i) => `<path d="M${11 + i * 6} 98V${112 + (i % 3) * 3}" stroke="#E4CDA0" stroke-width="2.4" stroke-linecap="round"/>`).join('')}
</svg>`;

export const ART_DART = `<svg viewBox="0 0 84 92">
<rect x="4" y="2" width="76" height="86" rx="8" fill="#6E5139"/>
<circle cx="42" cy="44" r="32" fill="#2E2A2A"/>
${Array.from({ length: 10 }, (_, i) => { const a0 = (i / 10) * Math.PI * 2, a1 = ((i + 1) / 10) * Math.PI * 2; const p = (r: number, a: number) => `${(42 + Math.cos(a) * r).toFixed(1)} ${(44 + Math.sin(a) * r).toFixed(1)}`; return `<path d="M42 44L${p(30, a0)}A30 30 0 0 1 ${p(30, a1)}Z" fill="${i % 2 ? '#F3E3C3' : '#2E2A2A'}"/>`; }).join('')}
<circle cx="42" cy="44" r="20" fill="none" stroke="#C2554A" stroke-width="3.4"/><circle cx="42" cy="44" r="30" fill="none" stroke="#3E8A6A" stroke-width="3.4"/>
<circle cx="42" cy="44" r="5" fill="#C2554A"/><circle cx="42" cy="44" r="2" fill="#3E8A6A"/>
<path d="M52 38L66 26" stroke="#C9A24E" stroke-width="2.4"/><path d="M66 26L72 18L70 28Z" fill="#E88A74"/>
</svg>`;

// ------------------------------------------------------------------ table top

export const ART_VASE = `<svg viewBox="0 0 44 66">
<path d="M14 40Q10 52 14 62H30Q34 52 30 40Z" fill="#B9CFDF"/><path d="M22 40Q30 40 30 40Q34 52 30 62H22Z" fill="#9DBFD4" opacity=".7"/>
<path d="M16 40Q14 30 22 28M28 40Q32 30 24 24M22 40V16" stroke="#6FA56A" stroke-width="1.8" fill="none"/>
${[[22, 14], [14, 26], [30, 22]].map(([x, y]) => `${Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2; return `<ellipse cx="${(x + Math.cos(a) * 4.2).toFixed(1)}" cy="${(y + Math.sin(a) * 4.2).toFixed(1)}" rx="3.2" ry="1.8" fill="#FFFFFF" transform="rotate(${((a * 180) / Math.PI).toFixed(0)} ${(x + Math.cos(a) * 4.2).toFixed(1)} ${(y + Math.sin(a) * 4.2).toFixed(1)})"/>`; }).join('')}<circle cx="${x}" cy="${y}" r="2.6" fill="#F2C94C"/>`).join('')}
</svg>`;

export const ART_CANDLES = `<svg viewBox="0 0 60 60">
<ellipse cx="30" cy="56" rx="26" ry="4" fill="#C9A24E"/>
<rect x="10" y="30" width="10" height="26" rx="2" fill="#FFF4E0"/><rect x="25" y="20" width="10" height="36" rx="2" fill="#FFF4E0"/><rect x="40" y="34" width="10" height="22" rx="2" fill="#FFF4E0"/>
<path d="M15 30V26M30 20V16M45 34V30" stroke="#3E3A3A" stroke-width="1.2"/>
<path d="M15 18Q19 24 15 27Q11 24 15 18Z" fill="#F7B955"/><path d="M30 8Q34 14 30 17Q26 14 30 8Z" fill="#F7B955"/><path d="M45 22Q49 28 45 31Q41 28 45 22Z" fill="#F7B955"/>
<path d="M15 21Q16.5 24 15 26Q13.5 24 15 21Z" fill="#FFF0B0"/><path d="M30 11Q31.5 14 30 16Q28.5 14 30 11Z" fill="#FFF0B0"/><path d="M45 25Q46.5 28 45 30Q43.5 28 45 25Z" fill="#FFF0B0"/>
</svg>`;

export const ART_TEASET = `<svg viewBox="0 0 80 46">
<ellipse cx="40" cy="42" rx="38" ry="4" fill="#E6DCCB"/>
<path d="M14 40Q8 18 30 16Q52 18 46 40Z" fill="#FFFFFF"/><path d="M46 26Q58 24 60 16" stroke="#FFFFFF" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M12 26Q4 26 6 34Q8 38 14 36" stroke="#FFFFFF" stroke-width="3.4" fill="none"/>
<path d="M14 28Q30 24 46 28" stroke="#E88A74" stroke-width="2.4" fill="none"/><circle cx="30" cy="13" r="3.4" fill="#E88A74"/>
<path d="M58 40Q56 30 60 28H74Q78 30 76 40Z" fill="#FFFFFF"/><path d="M76 32Q82 32 80 37Q78 40 76 38" stroke="#FFFFFF" stroke-width="2" fill="none"/><path d="M60 31H74" stroke="#E88A74" stroke-width="1.6"/>
</svg>`;

export const ART_FRUIT = `<svg viewBox="0 0 70 44">
<circle cx="22" cy="22" r="10" fill="#E85A5A"/><path d="M22 12Q24 6 28 6" stroke="#6E5139" stroke-width="1.6" fill="none"/>
<circle cx="44" cy="20" r="11" fill="#F2A65A"/><circle cx="34" cy="26" r="9" fill="#F2D24C"/>
<path d="M50 24Q60 14 66 22Q62 30 52 30Z" fill="#F7DB98"/>
<circle cx="28" cy="16" r="4" fill="#8E5FB8"/><circle cx="32" cy="14" r="4" fill="#9E6FC8"/>
<path d="M4 28Q35 48 66 28Q60 42 35 42Q10 42 4 28Z" fill="#C9A66B"/><path d="M4 28Q35 36 66 28" stroke="#E4CDA0" stroke-width="2" fill="none"/>
</svg>`;

export const ART_SNOWGLOBE = `<svg viewBox="0 0 40 48">
<path d="M6 46L9 36H31L34 46Z" fill="#B98D60"/>
<circle cx="20" cy="22" r="16" fill="#DDEFF5"/>
<path d="M8 30Q20 26 32 30Q30 36 20 37Q10 36 8 30Z" fill="#FFFFFF"/>
<path d="M20 30L14 22H26Z" fill="#6FA56A"/><path d="M20 24L15 17H25Z" fill="#7DBA82"/><rect x="19" y="30" width="2" height="3" fill="#8A6648"/>
${[[12, 12], [26, 10], [30, 20], [10, 22], [20, 8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#FFFFFF"/>`).join('')}
<path d="M10 12Q14 7 19 6" stroke="#FFFFFF" stroke-width="2" fill="none" opacity=".8" stroke-linecap="round"/>
</svg>`;

export const ART_SUCCULENT = `<svg viewBox="0 0 40 40">
<path d="M8 24H32L29 38H11Z" fill="#E9DCC6"/><path d="M6 22H34V26H6Z" fill="#D8C8AC"/>
${[[20, 10, 0], [12, 14, -40], [28, 14, 40], [15, 19, -70], [25, 19, 70], [20, 16, 0]].map(([x, y, r], i) => `<path d="M${x} ${(y as number) + 8}Q${(x as number) - 5} ${y} ${x} ${(y as number) - 6}Q${(x as number) + 5} ${y} ${x} ${(y as number) + 8}Z" fill="${i % 2 ? '#8FC4A0' : '#A8D4B4'}" transform="rotate(${r} ${x} ${(y as number) + 8})"/>`).join('')}
<circle cx="20" cy="6" r="2.4" fill="#F2B9B9"/>
</svg>`;

export const ART_RADIO = `<svg viewBox="0 0 70 50">
<path d="M10 8L56 2" stroke="#9AA4AD" stroke-width="1.6"/>
<rect x="4" y="10" width="62" height="38" rx="8" fill="#E7A391"/>
<rect x="10" y="16" width="30" height="26" rx="4" fill="#F3E3C3"/>
${[20, 25, 30, 35].map((y) => `<path d="M13 ${y}H37" stroke="#D8C39A" stroke-width="2"/>`).join('')}
<rect x="44" y="16" width="16" height="8" rx="2" fill="#FFF8EA"/><path d="M50 16V24" stroke="#C2554A" stroke-width="1.4"/>
<circle cx="48" cy="34" r="4" fill="#B0645A"/><circle cx="58" cy="34" r="4" fill="#B0645A"/>
</svg>`;

export const ART_CHESS = `<svg viewBox="0 0 80 44">
<path d="M4 40L14 26H66L76 40Z" fill="#6E5139"/>
${Array.from({ length: 16 }, (_, i) => { const c = i % 4, r = Math.floor(i / 4); const y0 = 26 + r * 3.5, y1 = y0 + 3.5; const xl = (yy: number, cc: number) => 14 - (yy - 26) * (10 / 14) + cc * (52 + (yy - 26) * (20 / 14)) / 4; return (c + r) % 2 ? '' : `<path d="M${xl(y0, c).toFixed(1)} ${y0}L${xl(y0, c + 1).toFixed(1)} ${y0}L${xl(y1, c + 1).toFixed(1)} ${y1}L${xl(y1, c).toFixed(1)} ${y1}Z" fill="#F3E3C3"/>`; }).join('')}
<path d="M24 30V18Q20 16 24 12Q28 16 24 18" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="3"/><rect x="20" y="28" width="8" height="4" rx="1.5" fill="#FFFFFF"/>
<path d="M56 32V20Q52 18 56 12Q60 18 56 20" fill="#2E2A2A" stroke="#2E2A2A" stroke-width="3"/><rect x="52" y="30" width="8" height="4" rx="1.5" fill="#2E2A2A"/>
<circle cx="40" cy="30" r="3.2" fill="#FFFFFF"/><circle cx="46" cy="34" r="3.2" fill="#2E2A2A"/>
</svg>`;

export const ART_JIGSAW = `<svg viewBox="0 0 84 32">
<path d="M6 30L16 14H70L80 30Z" fill="#CFE6EE"/>
<path d="M6 30L16 14H70L80 30Z" fill="none" stroke="#B9AFA0" stroke-width="1"/>
<path d="M22 14L16 30M38 14L36 30M54 14L56 30M11 22H75" stroke="#9AB8C4" stroke-width="1"/>
<path d="M50 14L54 22H70L66 14Z" fill="#F3E3C3" opacity=".95"/>
<circle cx="30" cy="20" r="3" fill="#F7DB98"/><path d="M14 28Q30 20 44 26" stroke="#9CC48A" stroke-width="3" fill="none"/>
${[[60, 6, 12], [72, 4, -18], [8, 8, 30]].map(([x, y, r]) => `<rect x="${x}" y="${y}" width="9" height="7" rx="1.5" fill="#F3E3C3" transform="rotate(${r} ${x} ${y})"/><circle cx="${(x as number) + 4.5}" cy="${y}" r="2" fill="#F3E3C3"/>`).join('')}
</svg>`;

/** the old default table-top: a plate with a strawberry and a cloche */
export const ART_TABLE_DEFAULT = `<svg viewBox="0 0 90 30">
<ellipse cx="22" cy="20" rx="20" ry="7" fill="#FFFFFF"/><ellipse cx="22" cy="18" rx="13" ry="4" fill="#F2B9B9"/>
<path d="M54 20C54 6 84 6 84 20Z" fill="#F7DB98"/><rect x="52" y="18" width="34" height="6" rx="3" fill="#E5C27A"/>
</svg>`;
