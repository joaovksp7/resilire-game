import type { InstitutionId } from '../world/institutions';

// Rosto de quem fala no diálogo: um busto desenhado em SVG para cada personagem.
// O personagem é o da instituição (content/institutions.json, campo "personagem"), então a chave é
// o id da instituição. Só desenho: o nome e a função continuam no conteúdo.

interface Look {
  skin: string;
  hair: string;
  /** Roupa: a cor do tronco. */
  shirt: string;
  /** Cabelo atrás da cabeça (rabo de cavalo, cabelo comprido, cachos). */
  hairBack?: string;
  /** Cabelo na frente, por cima da testa. */
  hairFront?: string;
  /** Por cima da roupa (avental, colete, jaleco, crachá). */
  body?: string;
  /** Barba: no rosto, por baixo da boca. */
  beard?: string;
  /** No rosto, por cima de tudo (óculos, bigode). */
  face?: string;
  /** Por cima de tudo na cabeça (capacete, fone). */
  top?: string;
  /** Na frente do peito (livro, cachorrinho). */
  front?: string;
  /** Cor da sobrancelha (o padrão é a do cabelo). */
  brow?: string;
}

/** Escurece uma cor #rrggbb (f < 1) para sombra. */
function shade(hex: string, f: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const c = (v: number): string =>
    Math.round(v * f)
      .toString(16)
      .padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

const INK = '#1b2a35';

/** Cabelo curto, cobrindo o alto da cabeça. */
const SHORT_HAIR = 'M31 45C29 29 38 21 50 21S71 29 69 45C66 36 60 31.5 50 31.5S34 36 31 45Z';
/** Óculos redondos. */
const glasses = (color: string): string =>
  `<g fill="none" stroke="${color}" stroke-width="1.8"><circle cx="43" cy="47" r="5.2"/><circle cx="57" cy="47" r="5.2"/><path d="M48.2 47h3.6M37.8 46l-6-1.5M62.2 46l6-1.5"/></g>`;

function bust(look: Look): string {
  const { skin, hair } = look;
  const skinDark = shade(skin, 0.82);
  const brow = look.brow ?? shade(hair, 0.8);
  const parts = [
    look.hairBack ? `<g fill="${hair}">${look.hairBack}</g>` : '',
    // Pescoço e tronco.
    `<path fill="${skinDark}" d="M42.5 58h15v14c0 4-15 4-15 0Z"/>`,
    `<path fill="${look.shirt}" d="M12 100C12 81 28 71.5 50 71.5S88 81 88 100Z"/>`,
    look.body ?? '',
    // Orelhas, cabeça e rosto.
    `<circle cx="31.5" cy="47.5" r="4.5" fill="${skinDark}"/><circle cx="68.5" cy="47.5" r="4.5" fill="${skinDark}"/>`,
    `<ellipse cx="50" cy="44.5" rx="18.5" ry="20.5" fill="${skin}"/>`,
    `<circle cx="38.5" cy="53.5" r="3.2" fill="#ff7a6b" opacity=".3"/><circle cx="61.5" cy="53.5" r="3.2" fill="#ff7a6b" opacity=".3"/>`,
    look.beard ?? '',
    `<ellipse cx="43" cy="47" rx="3.5" ry="3.3" fill="#fff"/><ellipse cx="57" cy="47" rx="3.5" ry="3.3" fill="#fff"/>`,
    `<circle cx="43.3" cy="47.3" r="2.3" fill="${INK}"/><circle cx="57.3" cy="47.3" r="2.3" fill="${INK}"/>`,
    `<circle cx="44.1" cy="46.4" r=".8" fill="#fff"/><circle cx="58.1" cy="46.4" r=".8" fill="#fff"/>`,
    `<path fill="none" stroke="${brow}" stroke-width="1.9" stroke-linecap="round" d="M39.5 41.3q3.5-2.2 7 0M53.5 41.3q3.5-2.2 7 0"/>`,
    `<path fill="none" stroke="${skinDark}" stroke-width="1.6" stroke-linecap="round" d="M50 48.5q2 3.2-.4 4"/>`,
    `<path fill="none" stroke="#7a3328" stroke-width="2" stroke-linecap="round" d="M45 56q5 4.6 10 0"/>`,
    look.hairFront ? `<g fill="${hair}">${look.hairFront}</g>` : '',
    look.face ?? '',
    look.top ?? '',
    look.front ?? '',
  ];
  return parts.join('');
}

const LOOKS: Readonly<Record<InstitutionId, Look>> = {
  // Vó Cida: cabelo branco em coque, óculos e casaquinho lilás com gola branca.
  casa: {
    skin: '#c68a5e',
    hair: '#ebe7e1',
    brow: '#bdb6ad',
    shirt: '#9b6fc2',
    hairFront: `<circle cx="50" cy="20.5" r="8"/><path d="${SHORT_HAIR}"/><path d="M31 45c-1 4 0 8 1.5 10l1.5-8Z M69 45c1 4 0 8-1.5 10l-1.5-8Z"/>`,
    body: `<path fill="#ffffff" d="M42 72l8 9.5 8-9.5Z"/><g fill="#e8dcf5"><circle cx="50" cy="87" r="1.7"/><circle cx="50" cy="94" r="1.7"/></g>`,
    face: glasses('#6b4a2b'),
  },
  // Seu Valdir: careca no alto, cabelo grisalho dos lados, bigode e avental da loja.
  mercado: {
    skin: '#f0c29b',
    hair: '#8e8e8e',
    shirt: '#8ec5e8',
    hairFront: '<path d="M31.2 47C30 38 33 32.5 38 30.5L39 39C36.5 40 34.5 43 33.5 47.5Z M68.8 47C70 38 67 32.5 62 30.5L61 39C63.5 40 65.5 43 66.5 47.5Z"/>',
    body: `<path fill="#e2559a" d="M33 100V83h34v17Z"/><path fill="none" stroke="#e2559a" stroke-width="3.2" d="M37 84l5-11M63 84l-5-11"/><path fill="#c23f80" d="M44 88h12v6H44Z"/>`,
    face: `<path fill="#7d7d7d" d="M41 54c3-2.8 6.2-2.8 9-1 2.8-1.8 6-1.8 9 1-2.8 2-6 1.8-9 .2-3 1.6-6.2 1.8-9-.2Z"/>`,
  },
  // Beto: fone de ouvido com microfone, na cor da rádio.
  radio: {
    skin: '#5e3b26',
    hair: '#161616',
    brow: '#0f0f0f',
    shirt: '#8a5cd6',
    hairFront: `<path d="${SHORT_HAIR}"/>`,
    body: `<path fill="#6f45b8" d="M43 72l7 7 7-7Z"/>`,
    top: `<path fill="none" stroke="#2b2b2b" stroke-width="4.5" stroke-linecap="round" d="M28.5 45C27 22 73 22 71.5 45"/><rect x="23.5" y="39.5" width="10" height="15" rx="4.5" fill="#8a5cd6" stroke="#2b2b2b" stroke-width="2"/><rect x="66.5" y="39.5" width="10" height="15" rx="4.5" fill="#8a5cd6" stroke="#2b2b2b" stroke-width="2"/><path fill="none" stroke="#2b2b2b" stroke-width="2.4" stroke-linecap="round" d="M29 54q1.5 8.5 11 8.5"/><circle cx="41.5" cy="62.5" r="2.8" fill="#2b2b2b"/>`,
  },
  // Paulo: capacete vermelho de bombeiro e farda com faixa refletiva.
  bombeiros: {
    skin: '#d9a06b',
    hair: '#3b2a1f',
    shirt: '#34414f',
    body: `<path fill="#e3ef4c" d="M14.5 88h71v4.5h-71Z"/><path fill="#26313d" d="M40 72l10 8.5 10-8.5-2-2.4-8 6.4-8-6.4Z"/>`,
    top: `<path fill="#d64541" d="M29.5 40C29.5 23.5 39 16.5 50 16.5S70.5 23.5 70.5 40Z"/><path fill="#e8736f" d="M48 17h4v23h-4Z"/><path fill="#ad2f2b" d="M23 40.5c0-4.5 54-4.5 54 0 0 3.6-54 3.6-54 0Z"/><path fill="#ffc23d" stroke="#ad2f2b" stroke-width=".8" d="M50 24.5l4.6 3.2-1.8 5.3h-5.6l-1.8-5.3Z"/>`,
  },
  // Marta: rabo de cavalo e colete laranja da Defesa Civil, com faixa refletiva.
  'defesa-civil': {
    skin: '#8a5a3b',
    hair: '#1f1410',
    shirt: '#2f5d8a',
    hairBack: '<path d="M61 27c13 1 18 13 14 28-2-9-7-14-14-17Z"/>',
    hairFront: `<path d="M31 45C29 29 38 21 50 21S71 29 69 45C67 38 63 33 56 31.5 50 34 41 36 31 45Z"/>`,
    body: `<path fill="#f08a24" d="M15.5 100C16 84 25 76.5 39 73.5L44.5 100Z M84.5 100C84 84 75 76.5 61 73.5L55.5 100Z"/><path fill="#f4f4f4" d="M16.5 89h26v4H16.5Z M57.5 89h26v4H57.5Z"/>`,
  },
  // Lúcia: cabelo cacheado e crachá do abrigo.
  abrigo: {
    skin: '#6e4430',
    hair: '#1b1b1b',
    brow: '#121212',
    shirt: '#2f7fe0',
    hairBack:
      '<circle cx="31" cy="35" r="10"/><circle cx="39" cy="25" r="10"/><circle cx="50" cy="21" r="11"/><circle cx="61" cy="25" r="10"/><circle cx="69" cy="35" r="10"/><circle cx="29" cy="47" r="9"/><circle cx="71" cy="47" r="9"/><circle cx="31" cy="58" r="8"/><circle cx="69" cy="58" r="8"/>',
    hairFront: '<circle cx="40" cy="29" r="6"/><circle cx="50" cy="27" r="6.5"/><circle cx="60" cy="29" r="6"/><circle cx="34" cy="35" r="5"/><circle cx="66" cy="35" r="5"/>',
    body: `<path fill="none" stroke="#ffc23d" stroke-width="2.4" d="M42 72.5L47.5 86M58 72.5L52.5 86"/><rect x="43.5" y="85" width="13" height="11" rx="1.8" fill="#ffffff" stroke="${INK}" stroke-width="1.1"/><rect x="45.5" y="88" width="9" height="1.8" fill="#2f7fe0"/><rect x="45.5" y="91.2" width="6" height="1.5" fill="#9aa7b1"/>`,
  },
  // Jorge: barba, roupa de enfermeiro na cor da UBS e estetoscópio.
  ubs: {
    skin: '#f0c29b',
    hair: '#6b4226',
    shirt: '#1fa39a',
    hairFront: `<path d="${SHORT_HAIR}"/>`,
    body: `<path fill="#d9a77f" d="M43 72l7 9 7-9Z"/><path fill="none" stroke="#2b2b2b" stroke-width="2.2" stroke-linecap="round" d="M38 74q-2 14 9 17M62 74q2 14-9 17"/><circle cx="50" cy="91.5" r="3.2" fill="#9aa7b1" stroke="#2b2b2b" stroke-width="1.2"/>`,
    beard: `<path fill="#6b4226" d="M31.6 47C32 60 40 65.8 50 65.8S68 60 68.4 47C67 54 63 57.3 59.5 58.3 56.5 56.3 53 55.6 50 55.6S43.5 56.3 40.5 58.3C37 57.3 33 54 31.6 47Z"/>`,
  },
  // Caio: camiseta verde de voluntário, com um cachorrinho no colo.
  'abrigo-animais': {
    skin: '#d9a06b',
    hair: '#8a3b1f',
    shirt: '#5a9a3a',
    hairFront: `<path d="M31 45C29 29 38 21 50 21S71 29 69 45C66 37 62 33.5 57 32l-3 3.5-2.5-4-4 3.5-2-4-4.5 3C36 35 33 39 31 45Z"/>`,
    body: `<g fill="#3f7a26"><circle cx="30" cy="88" r="3"/><circle cx="25.5" cy="83" r="1.5"/><circle cx="29" cy="81.5" r="1.5"/><circle cx="33" cy="82.5" r="1.5"/></g>`,
    front: `<ellipse cx="57.5" cy="84.5" rx="4" ry="7.5" fill="#7a5530" transform="rotate(25 57.5 84.5)"/><ellipse cx="75.5" cy="84.5" rx="4" ry="7.5" fill="#7a5530" transform="rotate(-25 75.5 84.5)"/><ellipse cx="66.5" cy="90" rx="11" ry="10" fill="#d1a86d"/><ellipse cx="66.5" cy="94.5" rx="5.5" ry="4" fill="#f1dcb4"/><circle cx="62.5" cy="88.5" r="1.6" fill="${INK}"/><circle cx="70.5" cy="88.5" r="1.6" fill="${INK}"/><ellipse cx="66.5" cy="92.5" rx="2" ry="1.4" fill="${INK}"/>`,
  },
  // Helena: cabelo comprido, jaleco branco e estetoscópio.
  hospital: {
    skin: '#b07a4f',
    hair: '#1b1410',
    shirt: '#f4f7f9',
    hairBack: '<path d="M29 46C27 27 38 20.5 50 20.5S73 27 71 46L74 78C66 80 34 80 26 78Z"/>',
    hairFront: `<path d="M31 45C29 29 38 21 50 21S71 29 69 45C66 39 60 33 50 32.5 44 36 37 39 31 45Z"/>`,
    body: `<path fill="none" stroke="#c4cfd6" stroke-width="1.6" d="M12.8 100C12.8 81.5 28 72.3 50 72.3S87.2 81.5 87.2 100"/><path fill="#4256b8" d="M42 72l8 12 8-12Z"/><path fill="#dde5ea" d="M41 72.5l9 13.5-5 14h-4.5L37 76Z M59 72.5L50 86l5 14h4.5L63 76Z"/><path fill="none" stroke="#2b2b2b" stroke-width="2.2" stroke-linecap="round" d="M38 75q1 11 9 15M62 75q-1 11-9 15"/><circle cx="50" cy="91" r="3.2" fill="#9aa7b1" stroke="#2b2b2b" stroke-width="1.2"/>`,
  },
  // Professora Ana: cabelo ruivo na altura do ombro, óculos, casaco amarelo e um livro.
  escola: {
    skin: '#f1c7a5',
    hair: '#a0522d',
    shirt: '#f2c12e',
    hairBack: '<path d="M29 46C27 27 38 21 50 21S73 27 71 46L72.5 65C67 67.5 62.5 63 62.5 63H37.5S33 67.5 27.5 65Z"/>',
    hairFront: `<path d="M31 45C29 29 38 21 50 21S71 29 69 45C68 39 64 34.5 58 33 53 37 42 38.5 31 45Z"/>`,
    body: `<path fill="#ffffff" d="M42.5 72l7.5 10 7.5-10Z"/>`,
    face: glasses(INK),
    front: `<g transform="rotate(-10 34 91)"><rect x="20" y="82" width="27" height="20" rx="2" fill="#2f7fe0"/><rect x="20" y="82" width="4" height="20" fill="#1f5fa8"/><rect x="27" y="86.5" width="15" height="2.2" rx="1" fill="#ffffff" opacity=".75"/></g>`,
  },
};

/** O busto de quem fala, como <svg>. Só enfeite: o nome do personagem aparece em texto ao lado. */
export function avatarSvg(id: InstitutionId, className = 'avatar__desenho'): string {
  return `<svg class="${className}" viewBox="5 8 90 90" aria-hidden="true" focusable="false">${bust(LOOKS[id])}</svg>`;
}
