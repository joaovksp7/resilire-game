import { ICONS } from '../world/icons';

// Desenhos dos itens do kit, no mesmo formato dos ícones das instituições (src/world/icons.ts):
// caminhos SVG numa área de 24×24, preenchidos com a regra "evenodd" (partes internas viram furos).
// A chave é o `id` do item em content/kit-items.json. Item sem desenho aparece como uma caixa.
// Estes são os de uma cor só; a mochila usa os coloridos (KIT_ART, mais abaixo).

/** Círculo como caminho SVG. */
function circle(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
}

export const KIT_ICONS: Readonly<Record<string, string>> = {
  // Mochila (título da área da mochila)
  mochila:
    'M9 6V4.5a3 3 0 0 1 6 0V6H13.5V4.5a1.5 1.5 0 0 0-3 0V6Z M5 9a3 3 0 0 1 3-3H16a3 3 0 0 1 3 3V21H5Z M8 13H16V18.5H8Z M11 14.5H13V15.7H11Z',
  // Saco plástico com fecho e um documento dentro
  documentos: 'M3 3H21V21H3Z M5 7H19V19H5Z M8 9H16V17H8Z M9.5 11H14.5V12.2H9.5Z M9.5 13.6H14.5V14.8H9.5Z',
  // Lanterna com facho de luz
  lanterna:
    'M2 10H11V14H2Z M4.5 11.2H6.5V12.8H4.5Z M11 8L16 6V18L11 16Z M18 11H22V13H18Z M17.6 7.4L20.6 5.4L21.7 7L18.7 9Z M17.6 16.6L20.6 18.6L21.7 17L18.7 15Z',
  // Duas pilhas em pé
  pilhas: 'M4 7H10V21H4Z M5.8 4.5H8.2V7H5.8Z M5.5 10H8.5V11.4H5.5Z M14 7H20V21H14Z M15.8 4.5H18.2V7H15.8Z M15.5 10H18.5V11.4H15.5Z',
  // Rádio (o mesmo desenho da rádio comunitária)
  radio: ICONS.radio,
  // Garrafa de água com uma gota no rótulo
  agua: 'M10 2H14V4.5H10Z M9.5 4.5H14.5V7C17 8 17.5 9.5 17.5 11V20.5a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5V11C6.5 9.5 7 8 9.5 7Z M8.5 12.5H15.5V18H8.5Z M12 13.4C10.9 15 10.6 15.6 10.6 16.2a1.4 1.4 0 0 0 2.8 0C13.4 15.6 13.1 15 12 13.4Z',
  // Lata de comida com rótulo
  comida: 'M5 6C5 4.9 8.1 4 12 4S19 4.9 19 6V19C19 20.1 15.9 21 12 21S5 20.1 5 19Z M6.5 9.5H17.5V15.5H6.5Z',
  // Caixa de remédios com cruz
  remedios: 'M6 3.5H18V7H6Z M3 7H21V20.5H3Z M10.5 9.5H13.5V12.25H16.25V15.25H13.5V18H10.5V15.25H7.75V12.25H10.5Z',
  // Carregador portátil com raio
  carregador: 'M10 1.5H14V3H10Z M6 3H18V22H6Z M13.3 5.5L9 13.5H11.8L10.7 19.5L15 11.5H12.2Z',
  // Apito
  apito: `M9 8H22V12.5H14.8A6 6 0 1 1 9 8Z ${circle(9, 14, 2)}`,
  // Capa de chuva com capuz e zíper
  'capa-de-chuva': 'M9 2H15L17 5L21 8L19.5 12L17 11V22H7V11L4.5 12L3 8L7 5Z M11.4 8H12.6V22H11.4Z',
  // Camiseta
  'roupa-extra': 'M8 3L4 5L2 10L5.5 11.5L6 10V21H18V10L18.5 11.5L22 10L20 5L16 3C15.5 4.5 14 5.5 12 5.5S8.5 4.5 8 3Z',
  // Controle de videogame
  videogame: `M7 7H17C20 7 22 10 22 14S21 19 19 19C17 19 16 16 14 16H10C8 16 7 19 5 19S2 18 2 14S4 7 7 7Z M6 10H8V11.5H9.5V13.5H8V15H6V13.5H4.5V11.5H6Z ${circle(16, 11.5, 1.1)} ${circle(18.5, 13.5, 1.1)}`,
  // Haltere
  haltere: 'M1 10H3V14H1Z M3 7H7V17H3Z M7 11H17V13H7Z M17 7H21V17H17Z M21 10H23V14H21Z',
  // Liquidificador
  liquidificador: `M7 1.5H17V3H7Z M6 3H18L16 13H8Z M8.2 5H15.8L14.4 11H9.6Z M7 14H17L18 21.5H6Z ${circle(12, 17.8, 1.6)}`,
  // Vaso de vidro com brilho
  'vaso-de-vidro':
    'M8 2H16V4C16 5 15 6 15 7C18 9 19 12 19 15C19 19 16 22 12 22S5 19 5 15C5 12 6 9 9 7C9 6 8 5 8 4Z M8.4 14C8.4 12.4 9.1 10.9 10.4 9.8L11.2 10.8C10.2 11.8 9.9 12.8 9.9 14Z',
};

/** Caixa: desenho de quem não tem desenho próprio. */
const GENERIC = 'M3 7L12 3L21 7V17L12 21L3 17Z M4.5 8.6L11.2 11.5V19L4.5 16.1Z';

// Desenhos coloridos dos itens, só para a atividade da mochila (os de uma cor só, acima, continuam
// servindo para as alternativas da `historia`, em storyIcons.ts). Mesma área de 24×24, com contorno
// escuro, para o item ser reconhecido de longe e destacar no fundo branco da prateleira.
const INK = '#1b2a35';
/** Contorno escuro (fino ou mais fino). */
const LINE = `stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"`;
const THIN = `stroke="${INK}" stroke-width=".8" stroke-linejoin="round"`;

const KIT_ART: Readonly<Record<string, string>> = {
  // Mochila laranja (título da mochila)
  mochila: `<path fill="#b8472a" d="M9 6V4.5a3 3 0 0 1 6 0V6H13.5V4.5a1.5 1.5 0 0 0-3 0V6Z"/><path fill="#f08a24" ${LINE} d="M5 9a3 3 0 0 1 3-3H16a3 3 0 0 1 3 3V21H5Z"/><path fill="#ffc27a" ${THIN} d="M8 13H16V18.5H8Z"/><path fill="${INK}" d="M11 14.5H13V15.7H11Z"/>`,
  // Saco plástico transparente com fecho azul e um documento com foto dentro
  documentos: `<rect x="3" y="3" width="18" height="19" rx="1.5" fill="#d6effa" ${LINE}/><rect x="3" y="3" width="18" height="3" fill="#3d7fd9" ${LINE}/><rect x="6.5" y="8" width="11" height="12" fill="#fff" ${THIN}/><rect x="8" y="9.8" width="3.6" height="4.2" fill="#f2c12e"/><path stroke="#7d8a95" stroke-width="1.1" d="M12.6 10.8h3.4M12.6 12.8h3.4M8 16h8M8 18h6"/>`,
  // Lanterna com o facho de luz amarelo
  lanterna: `<path fill="#ffe680" d="M14 9l8-3.5v13L14 15Z"/><rect x="2" y="9.5" width="8.5" height="5" rx="1" fill="#3a4a58" ${LINE}/><path fill="#f5b301" ${LINE} d="M10.5 8.3h3.8v7.4h-3.8Z"/><rect x="4.2" y="10.8" width="2.6" height="2.4" rx=".6" fill="#e64a3d"/>`,
  // Duas pilhas em pé, com a ponta dourada
  pilhas: `<rect x="5.8" y="5" width="2.4" height="2" fill="#9aa7b1" ${THIN}/><rect x="15.8" y="5" width="2.4" height="2" fill="#9aa7b1" ${THIN}/><rect x="4" y="7" width="6" height="14" rx="1" fill="#2e3a44" ${LINE}/><rect x="14" y="7" width="6" height="14" rx="1" fill="#2e3a44" ${LINE}/><path fill="#f5b301" ${THIN} d="M4.5 7.5h5v4h-5Z M14.5 7.5h5v4h-5Z"/>`,
  // Rádio vermelho com antena, alto-falante e botões
  radio: `<path fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" d="M7 9L17 3.5"/><rect x="2.5" y="9" width="19" height="12" rx="2" fill="#e64a3d" ${LINE}/><circle cx="8.5" cy="15" r="3.6" fill="#2e3a44"/><circle cx="8.5" cy="15" r="1.4" fill="#9aa7b1"/><rect x="14" y="11.8" width="5" height="2.2" rx=".5" fill="#ffe680" ${THIN}/><circle cx="15.3" cy="17.6" r="1.1" fill="#fff"/><circle cx="18.3" cy="17.6" r="1.1" fill="#fff"/>`,
  // Garrafa de água azul, com rótulo e uma gota
  agua: `<rect x="10" y="1.8" width="4" height="2.7" rx=".5" fill="#1f5fa8" ${LINE}/><path fill="#bfe6ff" d="M9.5 4.5h5V7c2.5 1 3 2.5 3 4v9.5A1.5 1.5 0 0 1 16 22H8a1.5 1.5 0 0 1-1.5-1.5V11c0-1.5.5-3 3-4Z"/><path fill="#4aa3df" d="M6.5 11.5h11v9A1.5 1.5 0 0 1 16 22H8a1.5 1.5 0 0 1-1.5-1.5Z"/><rect x="8" y="12.5" width="8" height="5.6" rx=".6" fill="#fff" ${THIN}/><path fill="#2f7fe0" d="M12 13.6c-1 1.5-1.3 2-1.3 2.6a1.3 1.3 0 0 0 2.6 0c0-.6-.3-1.1-1.3-2.6Z"/><path fill="none" ${LINE} d="M9.5 4.5h5V7c2.5 1 3 2.5 3 4v9.5A1.5 1.5 0 0 1 16 22H8a1.5 1.5 0 0 1-1.5-1.5V11c0-1.5.5-3 3-4Z"/>`,
  // Lata de comida com rótulo vermelho
  comida: `<path fill="#c9d3da" ${LINE} d="M5 6v13c0 1.1 3.1 2 7 2s7-.9 7-2V6"/><path fill="#e64a3d" d="M5 9.5h14v6.5H5Z"/><path fill="none" stroke="#fff" stroke-width="1.3" stroke-linecap="round" d="M8.5 12.8c1-1.2 2.2-1.2 3.5 0s2.5 1.2 3.5 0"/><path fill="none" ${LINE} d="M5 6v13c0 1.1 3.1 2 7 2s7-.9 7-2V6"/><ellipse cx="12" cy="6" rx="7" ry="2" fill="#e3e8ec" ${LINE}/>`,
  // Caixa de remédios branca com cruz vermelha
  remedios: `<rect x="6" y="3.5" width="12" height="3.5" rx=".6" fill="#9cc7ea" ${LINE}/><rect x="3" y="7" width="18" height="13.5" rx="1.2" fill="#fff" ${LINE}/><path fill="#e64a3d" d="M10.5 9.5h3v2.75h2.75v3H13.5V18h-3v-2.75H7.75v-3H10.5Z"/>`,
  // Carregador portátil com raio e a carga em verde
  carregador: `<rect x="10" y="1.5" width="4" height="1.8" fill="#9aa7b1" ${THIN}/><rect x="6" y="3" width="12" height="19" rx="2" fill="#3a4a58" ${LINE}/><path fill="#ffc23d" ${THIN} d="M13.3 4.8L9.2 11h2.7l-1 4.6 4.1-6.4h-2.7Z"/><rect x="8" y="17" width="8" height="3" rx=".6" fill="#4caf50"/>`,
  // Apito laranja com cordão azul
  apito: `<path fill="none" stroke="#2f7fe0" stroke-width="1.4" stroke-linecap="round" d="M5 9C2.5 7.5 3 4 6 3.5"/><path fill="#f08a24" ${LINE} d="M9 8H22V12.5H14.8A6 6 0 1 1 9 8Z"/><circle cx="9" cy="14" r="2" fill="#7a3d00"/><rect x="17" y="8" width="2.2" height="2" fill="#7a3d00"/>`,
  // Capa de chuva amarela com capuz e botões
  'capa-de-chuva': `<path fill="#ffc23d" ${LINE} d="M9 2H15L17 5L21 8L19.5 12L17 11V22H7V11L4.5 12L3 8L7 5Z"/><path fill="#f5a800" ${THIN} d="M9 2c0 2.5 1.3 4 3 4s3-1.5 3-4"/><path stroke="${INK}" stroke-width="1" d="M12 6v16"/><circle cx="10.5" cy="10" r=".75" fill="${INK}"/><circle cx="10.5" cy="14" r=".75" fill="${INK}"/><circle cx="10.5" cy="18" r=".75" fill="${INK}"/>`,
  // Camiseta verde com uma listra
  'roupa-extra': `<path fill="#4caf50" ${LINE} d="M8 3L4 5L2 10L5.5 11.5L6 10V21H18V10L18.5 11.5L22 10L20 5L16 3C15.5 4.5 14 5.5 12 5.5S8.5 4.5 8 3Z"/><path fill="#fff" opacity=".85" d="M6 13h12v2.5H6Z"/>`,
  // Controle de videogame roxo
  videogame: `<path fill="#8a5cd6" ${LINE} d="M7 7H17C20 7 22 10 22 14S21 19 19 19C17 19 16 16 14 16H10C8 16 7 19 5 19S2 18 2 14S4 7 7 7Z"/><path fill="#2e3a44" d="M6 10H8V11.5H9.5V13.5H8V15H6V13.5H4.5V11.5H6Z"/><circle cx="16" cy="11.5" r="1.2" fill="#ffc23d"/><circle cx="18.5" cy="13.5" r="1.2" fill="#4caf50"/>`,
  // Haltere cinza-escuro
  haltere: `<rect x="7" y="11" width="10" height="2" fill="#9aa7b1" ${THIN}/><rect x="1" y="10" width="2" height="4" fill="#9aa7b1" ${THIN}/><rect x="21" y="10" width="2" height="4" fill="#9aa7b1" ${THIN}/><rect x="3" y="7" width="4" height="10" rx=".8" fill="#3a4a58" ${LINE}/><rect x="17" y="7" width="4" height="10" rx=".8" fill="#3a4a58" ${LINE}/>`,
  // Liquidificador: copo de vidro com vitamina e base vermelha
  liquidificador: `<rect x="7" y="1.5" width="10" height="1.8" rx=".5" fill="#2e3a44" ${THIN}/><path fill="#cfeefc" ${LINE} d="M6 3.3H18L16 13H8Z"/><path fill="#ff9db0" d="M8.9 8h6.4l-.9 4.2H9.7Z"/><path fill="#e64a3d" ${LINE} d="M7 14H17L18 21.5H6Z"/><circle cx="12" cy="17.8" r="1.6" fill="#fff" ${THIN}/>`,
  // Vaso de vidro com água e brilho
  'vaso-de-vidro': `<path fill="#c8f0f3" d="M8 2H16V4C16 5 15 6 15 7C18 9 19 12 19 15C19 19 16 22 12 22S5 19 5 15C5 12 6 9 9 7C9 6 8 5 8 4Z"/><path fill="#7fd3dc" d="M5.1 16h13.8c-.5 3.4-3.2 6-6.9 6s-6.4-2.6-6.9-6Z"/><path fill="#fff" d="M8.4 14c0-1.6.7-3.1 2-4.2l.8 1c-1 1-1.3 2-1.3 3.2Z"/><path fill="none" ${LINE} d="M8 2H16V4C16 5 15 6 15 7C18 9 19 12 19 15C19 19 16 22 12 22S5 19 5 15C5 12 6 9 9 7C9 6 8 5 8 4Z"/>`,
  // Televisão com tela azul e pé
  televisao: `<path fill="#6b7680" ${THIN} d="M9 17.5h6l1 3H8Z"/><rect x="6" y="20.3" width="12" height="1.8" rx=".6" fill="#3a4a58" ${THIN}/><rect x="2" y="4" width="20" height="13.5" rx="1.5" fill="#2e3a44" ${LINE}/><rect x="3.8" y="5.8" width="16.4" height="9.9" rx=".6" fill="#4aa3df"/><path fill="#9ccc65" d="M3.8 15.7v-2.2l4-3.8 3 2.8 2.4-2 7 4.6v.6Z"/>`,
  // Ferro de passar roupa azul, com a base de metal
  'ferro-de-passar': `<path fill="none" stroke="${INK}" stroke-width="1" stroke-linecap="round" d="M21 13c1.6.3 2 2 1 3.5"/><path fill="none" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" d="M10.5 9.5C10.5 7 12 5.5 14.5 5.5H20V9.5"/><path fill="#2f7fe0" ${LINE} d="M3 17C3 12 7 9 13 9H21V17Z"/><path fill="#c9d3da" ${LINE} d="M2.5 17H21.5V19.5H2.5Z"/><circle cx="15.5" cy="13" r="1.5" fill="#ffc23d" ${THIN}/>`,
  // Porta-retrato de madeira, com vidro e uma foto
  'porta-retrato': `<rect x="3" y="3" width="18" height="18" rx="1" fill="#a0522d" ${LINE}/><rect x="5.5" y="5.5" width="13" height="13" fill="#cfeefc" ${THIN}/><path fill="#f08a24" d="M7.5 18.5c.5-3 2.3-4.4 4.5-4.4s4 1.4 4.5 4.4Z"/><circle cx="12" cy="10.6" r="2.6" fill="#d9a06b"/><path fill="#fff" opacity=".75" d="M6.3 12.5 11.5 5.8h2.2L6.3 15.2Z"/>`,
  // Bola de futebol
  'bola-de-futebol': `<circle cx="12" cy="12" r="10" fill="#fff" ${LINE}/><path fill="#2e3a44" d="M12 7.8l3.4 2.5-1.3 4h-4.2l-1.3-4Z M3.6 9.6l2.8.9.3 3.4-2.6 1.3A10 10 0 0 1 3.6 9.6Z M20.4 9.6l-2.8.9-.3 3.4 2.6 1.3A10 10 0 0 0 20.4 9.6Z M8.5 21.3l1.3-2.7h4.4l1.3 2.7A10 10 0 0 1 8.5 21.3Z M9.4 2.4 12 4.3l2.6-1.9A10 10 0 0 0 9.4 2.4Z"/><path fill="none" stroke="${INK}" stroke-width=".9" d="M12 4.3v3.5M8.6 10.3l-2.2.2M15.4 10.3l2.2.2M9.9 14.3l-.1 4.3M14.1 14.3l.1 4.3"/>`,
  // Caixa de som grande, com dois alto-falantes
  'caixa-de-som': `<rect x="5" y="2" width="14" height="20" rx="1.5" fill="#3a4a58" ${LINE}/><circle cx="12" cy="7.3" r="3" fill="#6b7680" ${THIN}/><circle cx="12" cy="7.3" r="1.1" fill="#2e3a44"/><circle cx="12" cy="15.6" r="4.6" fill="#6b7680" ${THIN}/><circle cx="12" cy="15.6" r="1.9" fill="#2e3a44"/>`,
};

/**
 * Desenho de um item como <svg>. Na mochila (padrão), o desenho colorido; com `mono`, o de uma cor
 * só (pinta com a cor do texto, `currentColor`). Item sem desenho aparece como uma caixa.
 */
export function kitIconSvg(id: string, className = 'icone', mono = false): string {
  const open = `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">`;
  if (!mono && Object.hasOwn(KIT_ART, id)) return `${open}${KIT_ART[id]}</svg>`;
  const path = Object.hasOwn(KIT_ICONS, id) ? KIT_ICONS[id] : GENERIC;
  return `${open}<path fill="currentColor" fill-rule="evenodd" d="${path}"/></svg>`;
}
