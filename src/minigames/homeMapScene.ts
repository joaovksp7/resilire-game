// Desenho da atividade `mapa-casa`: a cidade do jogo vista de cima, montada a partir de
// src/world/layout.ts (o mesmo mapa por onde os peões andam), com as áreas de risco marcadas e as
// casas que o aluno pode escolher. O texto de cada área fica em content/atividades.json, ligado pelo
// `id` da área (RISK_AREA_IDS).
//
// Norte em cima e oeste à esquerda, como em layout.ts. Só formas simples e sem texto. As cores vêm
// do CSS (classes `mapa__*`, em src/style.css), menos a de cada instituição, que é a mesma do prédio
// no jogo (src/world/institutions.ts). A casa do jogador aparece como as outras casas, para o
// desenho não entregar a resposta.

import { CLIMATE } from '../config';
import { type CityMap, parseCityMap, type Tile } from '../world/cityMap';
import { cssColor, ICONS } from '../world/icons';
import { INSTITUTION_STYLES } from '../world/institutions';
import { STREETS } from '../world/layout';

/** Áreas de risco do mapa. Cada uma precisa do seu texto em content/atividades.json. */
export const RISK_AREA_IDS = ['alagamento', 'deslizamento'] as const;
export type RiskAreaId = (typeof RISK_AREA_IDS)[number];

/** Do nível 4 para cima é o morro (src/world/layout.ts). */
const MORRO_LEVEL = 4;

/** Tamanho de um tile no desenho, e a borda de grama em volta da cidade (cabe o botão da casa da ponta). */
const TILE = 10;
const PAD = 15;

/**
 * As outras casas que o aluno pode escolher (tile `h` do layout), uma em cada parte da cidade.
 * A da família é o bloco da instituição `casa` (o "J"). Mudou o layout? Confira se estes tiles
 * continuam sendo casas: o jogo confere ao abrir.
 */
const OTHER_HOUSES: readonly { col: number; row: number }[] = [
  { col: 25, row: 4 }, // no morro
  { col: 2, row: 13 }, // na parte alta
  { col: 28, row: 13 }, // no centro
  { col: 15, row: 15 }, // na baixada
  { col: 8, row: 28 }, // do outro lado do rio
];

/** Uma casa que o aluno pode escolher. */
export interface HomeChoice {
  /** Onde fica o botão, em % da largura (x) e da altura (y) do mapa. */
  readonly x: number;
  readonly y: number;
  /** Id (content/ruas.json) da rua mais perto, para o nome da casa na legenda e no leitor de tela. */
  readonly street: string;
  /** A área de risco onde a casa fica (null = fora das áreas de risco). */
  readonly area: RiskAreaId | null;
  /** É a casa do jogador? */
  readonly isHome: boolean;
}

export interface HomeMap {
  readonly map: CityMap;
  /** As casas, na ordem de leitura do mapa (de cima para baixo, da esquerda para a direita). */
  readonly choices: readonly HomeChoice[];
}

/** Em que área de risco fica o tile: a parte que a água cobre no eixo "Durante" ou o morro. */
export function riskAreaAt(tile: Tile): RiskAreaId | null {
  if (tile.kind !== 'river' && tile.level < CLIMATE.eixos.durante.waterLevel) return 'alagamento';
  if (tile.level >= MORRO_LEVEL) return 'deslizamento';
  return null;
}

function fail(message: string): never {
  throw new Error(`Mapa da atividade "mapa-casa" (src/minigames/homeMapScene.ts): ${message}`);
}

/** Id da rua mais perto do tile (contando tiles na grade). Empate: a primeira de STREETS. */
function nearestStreet(col: number, row: number): string {
  let best = '';
  let bestDist = Infinity;
  for (const s of STREETS) {
    for (let i = s.from; i <= s.to; i++) {
      const c = s.row !== undefined ? i : (s.col as number);
      const r = s.row !== undefined ? s.row : i;
      const dist = Math.abs(c - col) + Math.abs(r - row);
      if (dist < bestDist) {
        bestDist = dist;
        best = s.street;
      }
    }
  }
  return best;
}

let cached: HomeMap | null = null;

/**
 * O mapa e as casas para escolher. Lança erro se uma das casas não for casa no layout, ou se
 * duas casas ficarem com a mesma rua (a legenda não teria como diferenciar).
 */
export function homeMap(): HomeMap {
  if (cached) return cached;
  const map = parseCityMap();
  const size = { w: map.cols * TILE + 2 * PAD, h: map.rows * TILE + 2 * PAD };
  const pct = (units: number, total: number): number => Math.round(((units + PAD) / total) * 1000) / 10;

  const choices: HomeChoice[] = OTHER_HOUSES.map(({ col, row }) => {
    const tile = map.tile(col, row);
    if (tile?.kind !== 'house') fail(`a linha ${row}, coluna ${col} não é uma casa ("h") em src/world/layout.ts.`);
    return {
      x: pct((col + 0.5) * TILE, size.w),
      y: pct((row + 0.5) * TILE, size.h),
      street: nearestStreet(col, row),
      area: riskAreaAt(tile),
      isHome: false,
    };
  });

  // A casa do jogador: o botão no meio do bloco, a rua é a da porta.
  const home = map.sites.get('casa');
  if (!home) fail('a casa do jogador não está no mapa.');
  const homeTile = map.tile(home.minCol, home.minRow) as Tile;
  choices.push({
    x: pct(((home.minCol + home.maxCol + 1) / 2) * TILE, size.w),
    y: pct(((home.minRow + home.maxRow + 1) / 2) * TILE, size.h),
    street: nearestStreet(home.door.col, home.door.row),
    area: riskAreaAt(homeTile),
    isHome: true,
  });

  choices.sort((a, b) => a.y - b.y || a.x - b.x);
  choices.forEach((c, i) => {
    const twin = choices.findIndex((o, j) => j < i && o.street === c.street);
    if (twin >= 0) fail(`duas casas ficam perto da mesma rua ("${c.street}"). Troque uma delas em OTHER_HOUSES.`);
  });

  cached = { map, choices };
  return cached;
}

const rect = (cls: string, x: number, y: number, w: number, h: number, extra = ''): string =>
  `<rect class="${cls}" x="${x}" y="${y}" width="${w}" height="${h}"${extra}/>`;

/**
 * Faixas de tiles seguidos (na mesma linha) que passam no teste, como retângulos. Faixa que encosta
 * na borda do mapa continua até o fim da borda de grama (o rio e o morro não acabam de repente).
 */
function runs(map: CityMap, cls: string, test: (tile: Tile) => boolean, extra = ''): string[] {
  const out: string[] = [];
  for (let row = 0; row < map.rows; row++) {
    let start = -1;
    for (let col = 0; col <= map.cols; col++) {
      const tile = col < map.cols ? map.tile(col, row) : undefined;
      const inside = !!tile && test(tile);
      if (inside && start < 0) start = col;
      if (!inside && start >= 0) {
        const x0 = start === 0 ? -PAD : start * TILE;
        const x1 = col === map.cols ? map.cols * TILE + PAD : col * TILE;
        const y0 = row === 0 ? -PAD : row * TILE;
        const y1 = row === map.rows - 1 ? map.rows * TILE + PAD : (row + 1) * TILE;
        out.push(rect(cls, x0, y0, x1 - x0, y1 - y0, extra));
        start = -1;
      }
    }
  }
  return out;
}

/** O mapa como <svg>, sem as casas para escolher (elas são botões por cima, em HomeChoice.x/y). */
export function homeMapSvg(className: string, patternPrefix: string): string {
  const { map } = homeMap();
  const w = map.cols * TILE;
  const h = map.rows * TILE;
  const tiles = map.tiles;
  const ids = { alagamento: `${patternPrefix}-alagamento`, deslizamento: `${patternPrefix}-deslizamento` };

  // As áreas de risco são listradas (não dependem só da cor): cada uma com a listra num sentido.
  const pattern = (id: string, area: RiskAreaId, angle: number): string =>
    `<pattern id="${id}" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">` +
    `<rect class="mapa__risco-fundo mapa__risco-fundo--${area}" width="6" height="6"/>` +
    `<rect class="mapa__risco-listra mapa__risco-listra--${area}" width="2.5" height="6"/></pattern>`;

  const parts: string[] = [
    `<defs>${pattern(ids.alagamento, 'alagamento', 45)}${pattern(ids.deslizamento, 'deslizamento', -45)}</defs>`,
    rect('mapa__grama', -PAD, -PAD, w + 2 * PAD, h + 2 * PAD),
    // Chão: o morro, o rio, as margens, a praça e as ruas.
    ...runs(map, 'mapa__morro', (t) => t.level >= MORRO_LEVEL),
    ...runs(map, 'mapa__rio', (t) => t.kind === 'river'),
    ...runs(map, 'mapa__margem', (t) => t.kind === 'bank'),
    ...runs(map, 'mapa__praca', (t) => map.plazaGround(t)),
    ...runs(map, 'mapa__via', (t) => t.kind === 'street' || t.kind === 'bridge'),
    // Áreas de risco por cima do chão (as casas e os prédios ficam por cima delas).
    ...runs(map, 'mapa__risco', (t) => riskAreaAt(t) === 'alagamento', ` fill="url(#${ids.alagamento})"`),
    ...runs(map, 'mapa__risco', (t) => riskAreaAt(t) === 'deslizamento', ` fill="url(#${ids.deslizamento})"`),
  ];

  // Árvores, casas e prédios, um por tile. A casa do jogador (bloco "J") vira casas comuns.
  for (const t of tiles) {
    const x = t.col * TILE;
    const y = t.row * TILE;
    if (t.kind === 'tree') parts.push(`<circle class="mapa__arvore" cx="${x + TILE / 2}" cy="${y + TILE / 2}" r="3.4"/>`);
    else if (t.kind === 'house' || t.institution === 'casa') parts.push(rect('mapa__casa', x + 1.5, y + 1.5, 7, 7));
    else if (t.kind === 'building') parts.push(rect('mapa__predio', x + 1, y + 1, 8, 8));
  }

  // Instituições: o bloco na cor do prédio, com o ícone em branco no meio.
  for (const site of map.sites.values()) {
    if (site.id === 'casa') continue;
    const style = INSTITUTION_STYLES[site.id];
    const x = site.minCol * TILE;
    const y = site.minRow * TILE;
    const bw = (site.maxCol - site.minCol + 1) * TILE;
    const bh = (site.maxRow - site.minRow + 1) * TILE;
    const icon = Math.min(bw, bh) - 6;
    parts.push(
      rect('mapa__instituicao', x + 1, y + 1, bw - 2, bh - 2, ` fill="${cssColor(style.color)}"`),
      `<svg class="mapa__icone" x="${x + (bw - icon) / 2}" y="${y + (bh - icon) / 2}" width="${icon}" height="${icon}" viewBox="0 0 24 24">` +
        `<path fill-rule="evenodd" d="${ICONS[style.icon]}"/></svg>`,
    );
  }

  return `<svg class="${className}" viewBox="${-PAD} ${-PAD} ${w + 2 * PAD} ${h + 2 * PAD}" aria-hidden="true" focusable="false">${parts.join('')}</svg>`;
}
