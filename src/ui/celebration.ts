import { prefersReducedMotion } from '../player/character';
import { INSTITUTION_STYLES } from '../world/institutions';
import { cssColor } from '../world/icons';

// Efeitos de comemoração da interface (confete, fogos, raios, brilhos, números que contam).
// Só enfeite: nada aqui tem texto, recebe foco ou aparece para o leitor de tela. Tudo anima com
// transform e opacity (leve na máquina fraca), se apaga sozinho e não faz nada com
// prefers-reduced-motion. O desenho e o movimento ficam no style.css.

/** Cores do confete: as das instituições e o dourado das medalhas. */
export const PARTY_COLORS: readonly string[] = [
  ...Object.values(INSTITUTION_STYLES).map((style) => cssColor(style.color)),
  '#ffc23d',
];

/** Celular ou tela estreita: metade do confete. */
function isSmallScreen(): boolean {
  return window.matchMedia?.('(max-width: 30rem), (pointer: coarse)').matches ?? false;
}

const random = (min: number, max: number): number => min + Math.random() * (max - min);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** Tira um grupo de enfeites da tela depois que a animação dele acaba. */
function removeLater(el: HTMLElement, ms: number): void {
  window.setTimeout(() => el.remove(), ms);
}

/**
 * Camada transparente por cima de uma janela, onde caem o confete e os fogos. Não recebe toque
 * e some junto com a janela.
 */
export function partyLayer(parent: HTMLElement): HTMLElement {
  const layer = document.createElement('div');
  layer.className = 'festa';
  layer.setAttribute('aria-hidden', 'true');
  parent.append(layer);
  return layer;
}

export interface ConfettiOptions {
  /** Quantos pedaços (no celular, a metade). */
  count: number;
  colors?: readonly string[];
  /** Espera antes de começar (ms). */
  delay?: number;
}

/** Um pedaço de confete: fitinha, quadrado ou bolinha, numa cor sorteada. */
function piece(colors: readonly string[]): HTMLSpanElement {
  const el = document.createElement('span');
  el.className = `confete confete--${pick(['fita', 'quadrado', 'bola'])}`;
  el.style.setProperty('--cor', pick(colors));
  el.style.setProperty('--giro', `${Math.round(random(-720, 720))}deg`);
  return el;
}

/** Chuva de confete caindo do alto da camada. */
export function confettiRain(layer: HTMLElement, opts: ConfettiOptions): void {
  if (prefersReducedMotion()) return;
  const count = isSmallScreen() ? Math.ceil(opts.count / 2) : opts.count;
  const colors = opts.colors ?? PARTY_COLORS;
  const batch = document.createElement('div');
  batch.className = 'festa__lote';
  let longest = 0;
  for (let i = 0; i < count; i++) {
    const el = piece(colors);
    const time = random(2.6, 4.2);
    const delay = (opts.delay ?? 0) / 1000 + random(0, 0.9);
    longest = Math.max(longest, time + delay);
    el.classList.add('confete--chuva');
    el.style.left = `${random(0, 100).toFixed(1)}%`;
    el.style.setProperty('--dx', `${Math.round(random(-90, 90))}px`);
    el.style.setProperty('--tempo', `${time.toFixed(2)}s`);
    el.style.setProperty('--atraso', `${delay.toFixed(2)}s`);
    batch.append(el);
  }
  layer.append(batch);
  removeLater(batch, longest * 1000 + 200);
}

/** Explosão de confete saindo de um ponto (x e y em px, dentro da camada), que depois cai. */
export function confettiBurst(layer: HTMLElement, x: number, y: number, opts: ConfettiOptions): void {
  if (prefersReducedMotion()) return;
  const count = isSmallScreen() ? Math.ceil(opts.count / 2) : opts.count;
  const colors = opts.colors ?? PARTY_COLORS;
  const batch = document.createElement('div');
  batch.className = 'festa__lote';
  batch.style.left = `${x}px`;
  batch.style.top = `${y}px`;
  let longest = 0;
  for (let i = 0; i < count; i++) {
    const el = piece(colors);
    const angle = (i / count) * Math.PI * 2 + random(-0.3, 0.3);
    const reach = random(60, 150);
    const time = random(1.1, 1.8);
    const delay = (opts.delay ?? 0) / 1000 + random(0, 0.08);
    longest = Math.max(longest, time + delay);
    el.classList.add('confete--explosao');
    el.style.setProperty('--dx', `${Math.round(Math.cos(angle) * reach)}px`);
    // Sobe (ou desce pouco) no estouro e depois cai.
    el.style.setProperty('--sobe', `${Math.round(Math.sin(angle) * reach * 0.8 - 40)}px`);
    el.style.setProperty('--desce', `${Math.round(Math.sin(angle) * reach * 0.5 + random(110, 200))}px`);
    el.style.setProperty('--tempo', `${time.toFixed(2)}s`);
    el.style.setProperty('--atraso', `${delay.toFixed(2)}s`);
    batch.append(el);
  }
  layer.append(batch);
  removeLater(batch, longest * 1000 + 200);
}

/** Explosão de confete saindo do meio de um elemento da janela. */
export function confettiFrom(layer: HTMLElement, from: HTMLElement, opts: ConfettiOptions): void {
  if (prefersReducedMotion() || !from.isConnected) return;
  const box = layer.getBoundingClientRect();
  const rect = from.getBoundingClientRect();
  confettiBurst(layer, rect.left + rect.width / 2 - box.left, rect.top + rect.height / 2 - box.top, opts);
}

export interface SparkOptions {
  /** Posição do centro, em CSS (ex.: '50%', '3rem'). */
  x: string;
  y: string;
  colors?: readonly string[];
  /** Espera antes de começar (ms). */
  delay?: number;
  /** 'grande' = fogo de artifício; 'pequeno' = brilho de botão. */
  size?: 'grande' | 'pequeno';
}

/** Fogo de artifício: faíscas saindo em roda de um ponto, com um clarão no meio. */
export function sparkBurst(parent: HTMLElement, opts: SparkOptions): void {
  if (prefersReducedMotion()) return;
  const colors = opts.colors ?? PARTY_COLORS;
  const sparks = opts.size === 'pequeno' ? 8 : 14;
  const burst = document.createElement('span');
  burst.className = `fogo fogo--${opts.size ?? 'grande'}`;
  burst.setAttribute('aria-hidden', 'true');
  burst.style.left = opts.x;
  burst.style.top = opts.y;
  burst.style.setProperty('--atraso', `${(opts.delay ?? 0) / 1000}s`);
  const color = pick(colors);
  for (let i = 0; i < sparks; i++) {
    const spark = document.createElement('span');
    spark.className = 'fogo__faisca';
    spark.style.setProperty('--angulo', `${Math.round((360 / sparks) * i)}deg`);
    // Metade das faíscas na cor do fogo, metade em cores sorteadas.
    spark.style.setProperty('--cor', i % 2 === 0 ? color : pick(colors));
    burst.append(spark);
  }
  parent.append(burst);
  removeLater(burst, (opts.delay ?? 0) + 1400);
}

/** Raios girando atrás de uma medalha ou troféu (param com prefers-reduced-motion, pelo CSS). */
export function rays(className: string): HTMLElement {
  const el = document.createElement('span');
  el.className = `raios ${className}`;
  el.setAttribute('aria-hidden', 'true');
  return el;
}

/** Estrelinhas piscando em volta de uma medalha ou troféu. */
export function sparkles(className = ''): HTMLElement {
  const box = document.createElement('span');
  box.className = `brilhos ${className}`.trim();
  box.setAttribute('aria-hidden', 'true');
  // Posição (em % da caixa) e atraso de cada estrelinha.
  const spots: readonly [number, number, number][] = [
    [8, 18, 0],
    [88, 12, 0.5],
    [96, 62, 1],
    [4, 70, 1.4],
    [50, -4, 0.8],
  ];
  for (const [x, y, delay] of spots) {
    const star = document.createElement('span');
    star.className = 'brilho';
    star.style.left = `${x}%`;
    star.style.top = `${y}%`;
    star.style.setProperty('--atraso', `${delay}s`);
    box.append(star);
  }
  return box;
}

/**
 * Número que conta de 0 até `to` (ex.: o placar de pins). Com prefers-reduced-motion, já mostra
 * o valor final. O número é só visual: o texto para leitor de tela fica em outro elemento.
 */
export function countUp(el: HTMLElement, to: number, durationMs = 1200, delayMs = 0): void {
  if (prefersReducedMotion() || to <= 0) {
    el.textContent = String(to);
    return;
  }
  el.textContent = '0';
  window.setTimeout(() => {
    const start = performance.now();
    const step = (now: number): void => {
      if (!el.isConnected) return;
      const t = Math.min(1, (now - start) / durationMs);
      // Começa rápido e desacelera no fim.
      const eased = 1 - (1 - t) ** 3;
      el.textContent = String(Math.round(eased * to));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, delayMs);
}

/**
 * Anima um trecho só quando a rolagem chega nele: põe a classe `revelado` (o CSS anima a partir
 * dela) e chama `onShow` uma vez. Com prefers-reduced-motion, ou sem IntersectionObserver,
 * mostra na hora.
 */
export function revealOnScroll(el: HTMLElement, onShow?: () => void): void {
  el.classList.add('revelar');
  const show = (): void => {
    el.classList.add('revelado');
    onShow?.();
  };
  if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
    show();
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      show();
    },
    { threshold: 0.15 },
  );
  observer.observe(el);
}
