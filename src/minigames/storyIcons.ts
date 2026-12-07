import { ICONS } from '../world/icons';
import { KIT_ICONS } from './kitIcons';

// Desenhos das alternativas da atividade `historia`, no mesmo formato dos ícones das instituições
// (src/world/icons.ts): caminhos SVG numa área de 24×24, preenchidos com a regra "evenodd" (partes
// internas viram furos). A chave é o campo `icone` da alternativa (e do par da `memoria`) em
// content/atividades.json.
// Também vale o `id` de qualquer item da mochila (kitIcons.ts). Nome desconhecido: um círculo neutro.

/** Círculo como caminho SVG. */
function circle(cx: number, cy: number, r: number): string {
  return `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
}

/** Uma faixa de onda, de x 2 a 22, com a borda de cima em `y` e 2,5 de espessura. */
function wave(y: number): string {
  return `M2 ${y}Q4.5 ${y - 2.5} 7 ${y}T12 ${y}T17 ${y}T22 ${y}V${y + 2.5}Q19.5 ${y + 5} 17 ${y + 2.5}T12 ${y + 2.5}T7 ${y + 2.5}T2 ${y + 2.5}Z`;
}

const STORY_ICONS: Readonly<Record<string, string>> = {
  // Três faixas de onda (a água da enchente)
  enchente: `${wave(5)} ${wave(11)} ${wave(17)}`,
  // Seringa de vacina, deitada, com o líquido dentro
  vacina:
    'M1 8H3V16H1Z M3 11H6V13H3Z M6 7H8V17H6Z M8 9H17V15H8Z M9.5 10.5H15.5V13.5H9.5Z M12 10.5H15.5V13.5H12Z M17 10.5H19V13.5H17Z M19 11.5H23V12.5H19Z',
  // Ampulheta com a areia embaixo
  ampulheta:
    'M5 2H19V4H17.5C17.5 8 15.5 10 13.5 12C15.5 14 17.5 16 17.5 20H19V22H5V20H6.5C6.5 16 8.5 14 10.5 12C8.5 10 6.5 8 6.5 4H5Z M8.5 4C8.5 6.8 10 8.6 12 10.4C14 8.6 15.5 6.8 15.5 4Z',
  // Prancheta com uma lista
  prancheta:
    'M8 2H16V5H8Z M4 5H20V22H4Z M7 9H9V11H7Z M11 9.4H17V10.6H11Z M7 13H9V15H7Z M11 13.4H17V14.6H11Z M7 17H9V19H7Z M11 17.4H17V18.6H11Z',
  // Duas casas lado a lado
  vizinhos:
    'M1 12L6.5 7L12 12H10.5V20H2.5V12Z M5.5 15H7.5V20H5.5Z M12 12L17.5 7L23 12H21.5V20H13.5V12Z M16.5 15H18.5V20H16.5Z',
  // Mesa com papéis em cima
  movel: 'M8 4H16V8H8Z M9.5 5.4H14.5V6.6H9.5Z M2 8H22V11H2Z M4 11H6.5V20H4Z M17.5 11H20V20H17.5Z',
  // Caixa de papelão
  caixa: 'M3 7L12 3L21 7V17L12 21L3 17Z M4.5 8.6L11.2 11.5V19L4.5 16.1Z',
  // Ficha de saúde (folha com cruz e linhas)
  ficha: 'M5 2H15L19 6V22H5Z M8 9H11V7H13V9H16V11H13V13H11V11H8Z M8 16H16V17.4H8Z M8 18.8H14V20.2H8Z',
  // Sabonete com bolhas
  higiene: `M3 12C3 10.3 4.3 9 6 9H18C19.7 9 21 10.3 21 12V17C21 18.7 19.7 20 18 20H6C4.3 20 3 18.7 3 17Z M6 13H13V14.4H6Z ${circle(8, 5, 2.2)} ${circle(13.5, 4, 1.5)} ${circle(17, 6.5, 1.2)}`,
  // Lupa
  lupa: `${circle(10, 10, 7)} ${circle(10, 10, 4.6)} M14.3 15.9L15.9 14.3L22 20.4L20.4 22Z`,
  // Caixa de transporte de animal, com alça e grade
  'caixa-transporte': 'M9 4H15V8H13.5V5.5H10.5V8H9Z M3 8H21V20H3Z M6 11H7.6V17H6Z M9.2 11H10.8V17H9.2Z M12.4 11H14V17H12.4Z',
  // Duas pegadas (o caminho)
  caminho:
    'M3 12C3 9 4.4 7 6.5 7S10 9 10 12S8.6 16.5 6.5 16.5S3 15 3 12Z M3.8 17.8H9.2V19.2A2.7 2.7 0 0 1 3.8 19.2Z M14 7C14 4 15.4 2 17.5 2S21 4 21 7S19.6 11.5 17.5 11.5S14 10 14 7Z M14.8 12.8H20.2V14.2A2.7 2.7 0 0 1 14.8 14.2Z',
  // Tigela de ração
  tigela: 'M5 13C5 10.5 8 9 12 9S19 10.5 19 13Z M2 13H22L20 20H4Z M5 15.5H19L18.6 17H5.4Z',
  // Coleira com plaquinha
  coleira: `${circle(12, 10, 8)} ${circle(12, 10, 5.5)} ${circle(12, 20.5, 2.5)}`,
  // Coração
  coracao:
    'M12 21C5 16 2 12.5 2 8.5C2 5.5 4.3 3.5 7 3.5C9 3.5 10.8 4.6 12 6.3C13.2 4.6 15 3.5 17 3.5C19.7 3.5 22 5.5 22 8.5C22 12.5 19 16 12 21Z',
  // Joinha (verdadeiro)
  verdadeiro:
    'M2 10H6V21H2Z M8 10L12 3C13.6 3 14.6 4.2 14.2 5.8L13.4 9H19.5C21 9 22 10.3 21.6 11.8L19.6 19.5C19.3 20.4 18.5 21 17.6 21H8Z',
  // Polegar para baixo (falso)
  falso:
    'M2 3H6V14H2Z M8 14L12 21C13.6 21 14.6 19.8 14.2 18.2L13.4 15H19.5C21 15 22 13.7 21.6 12.2L19.6 4.5C19.3 3.6 18.5 3 17.6 3H8Z',
  // Pata (o mesmo desenho do Veterinário)
  pata: ICONS.pata,
};

/** Círculo vazado: desenho de quem não tem `icone` ou tem um nome desconhecido. */
const GENERIC = `${circle(12, 12, 8)} ${circle(12, 12, 4.5)}`;

/** Desenho de uma alternativa como <svg> (pinta com a cor do texto, `currentColor`). */
export function storyIconSvg(id: string | undefined, className = 'icone'): string {
  let path = GENERIC;
  if (id !== undefined && Object.hasOwn(STORY_ICONS, id)) path = STORY_ICONS[id];
  else if (id !== undefined && Object.hasOwn(KIT_ICONS, id)) path = KIT_ICONS[id];
  return `<svg class="${className}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" fill-rule="evenodd" d="${path}"/></svg>`;
}
