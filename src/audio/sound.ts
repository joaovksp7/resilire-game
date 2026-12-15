import { AUDIO } from '../config';
import { loadSoundOn, saveSoundOn } from '../core/save';

type SoundListener = (on: boolean) => void;

/** Duração do ruído da chuva (segundos). Repete em loop; mais longo = a repetição não se percebe. */
const NOISE_SECONDS = 4;
/** Trecho (segundos) misturado na emenda do loop, para não estalar a cada volta. */
const NOISE_CROSSFADE = 0.05;
/** Corte dos agudos da chuva (Hz): baixo, para soar como uma chuvinha abafada ao fundo. */
const RAIN_CUTOFF = 1100;
/** Quantidade de chuva (de 0 a 1) a partir da qual a chuvinha já toca no volume cheio. */
const RAIN_FULL_AT = 0.2;
/** Tempo (segundos) para o volume da chuva acompanhar uma mudança. */
const RAIN_SMOOTHING = 0.25;

/**
 * Música de fundo: 16 compassos em loop (parte A e parte B, 8 compassos cada), em dó maior,
 * com melodia, baixo e acordes curtos nos contratempos. Tudo contado em colcheias (8 por compasso).
 * Notas em MIDI (60 = dó central).
 */
const EIGHTHS_PER_BAR = 8;
/** Acorde de cada compasso: tônica do baixo e as três notas do acorde. */
const C = { bass: 48, chord: [60, 64, 67] };
const AM = { bass: 45, chord: [57, 60, 64] };
const F = { bass: 41, chord: [57, 60, 65] };
const G = { bass: 43, chord: [55, 59, 62] };
const EM = { bass: 40, chord: [55, 59, 64] };
const MUSIC_CHORDS = [C, AM, F, G, C, AM, F, G, F, G, EM, AM, F, G, C, G] as const;
/** Melodia de cada compasso: [colcheia em que começa, nota, duração em colcheias]. */
const MUSIC_MELODY: readonly (readonly (readonly [number, number, number])[])[] = [
  // Parte A
  [[0, 76, 2], [2, 79, 2], [4, 81, 1], [5, 79, 1], [6, 76, 2]],
  [[0, 72, 2], [2, 74, 1], [3, 76, 1], [4, 69, 4]],
  [[0, 69, 1], [1, 72, 1], [2, 74, 2], [4, 72, 2], [6, 69, 2]],
  [[0, 67, 2], [2, 69, 1], [3, 72, 1], [4, 74, 4]],
  [[0, 76, 2], [2, 79, 2], [4, 84, 2], [6, 81, 2]],
  [[0, 79, 2], [2, 76, 1], [3, 74, 1], [4, 72, 2], [6, 76, 2]],
  [[0, 74, 2], [2, 72, 2], [4, 69, 2], [6, 74, 2]],
  [[0, 74, 3], [3, 76, 1], [4, 74, 4]],
  // Parte B
  [[0, 81, 2], [2, 79, 2], [4, 76, 2], [6, 74, 2]],
  [[0, 74, 3], [3, 76, 1], [4, 79, 4]],
  [[0, 79, 1], [1, 81, 1], [2, 79, 2], [4, 76, 4]],
  [[0, 76, 2], [2, 74, 2], [4, 72, 2], [6, 69, 2]],
  [[0, 72, 2], [2, 74, 2], [4, 76, 2], [6, 79, 2]],
  [[0, 81, 2], [2, 79, 2], [4, 74, 4]],
  [[0, 76, 2], [2, 74, 1], [3, 76, 1], [4, 72, 4]],
  [[0, 67, 2], [2, 69, 2], [4, 72, 2], [6, 74, 2]],
];
/** De quanto em quanto tempo (ms) o agendador da música acorda, e quanto à frente (s) ele agenda. */
const MUSIC_TICK_MS = 100;
const MUSIC_LOOKAHEAD = 0.35;
/** Na fanfarra da tela final, a música abaixa para esta fração do volume e volta depois de alguns segundos. */
const MUSIC_DUCK = 0.25;
const MUSIC_DUCK_SECONDS = 3.5;

function midiToHz(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

/** Som do pin: dó, mi, sol e dó, subindo (Hz). */
const PIN_NOTES = [523.25, 659.25, 783.99, 1046.5] as const;
/** Som de acerto: sol e dó (Hz). */
const RIGHT_NOTES = [783.99, 1046.5] as const;
/** Fanfarra da tela final: sol, dó, mi e sol subindo, depois o acorde de dó e um brilho (Hz). */
const FANFARE_NOTES = [392, 523.25, 659.25, 783.99] as const;
const FANFARE_CHORD = [523.25, 659.25, 783.99, 1046.5] as const;
const FANFARE_SPARKLE = [2093, 2637.02] as const;
/** Notas dos pins carimbados no caminho da tela final: escala de dó (pentatônica), subindo (Hz). */
const CHIME_NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98, 1760] as const;

function audioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as typeof window & { webkitAudioContext?: typeof AudioContext };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * true quando o navegador deixa o som começar agora (dentro de um clique, toque ou tecla).
 * Criar o áudio fora disso gera aviso no console e ele fica mudo.
 */
function canStartAudio(): boolean {
  const activation = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  return activation ? activation.isActive : true;
}

/** Ruído rosa (mais grave e suave que o ruído branco), normalizado e com a emenda do loop disfarçada. */
function pinkNoise(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.floor(rate * seconds);
  const fade = Math.floor(rate * NOISE_CROSSFADE);
  const raw = new Float32Array(length + fade);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let peak = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99765 * b0 + white * 0.099046;
    b1 = 0.963 * b1 + white * 0.2965164;
    b2 = 0.57 * b2 + white * 1.0526913;
    raw[i] = b0 + b1 + b2 + white * 0.1848;
    peak = Math.max(peak, Math.abs(raw[i]));
  }
  const scale = peak > 0 ? 0.9 / peak : 0;
  const buffer = ctx.createBuffer(1, length, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = raw[i] * scale;
  // O começo continua o fim: o que vem depois do último ponto é misturado no começo.
  for (let i = 0; i < fade; i++) {
    const t = i / fade;
    data[i] = (raw[i] * t + raw[length + i] * (1 - t)) * scale;
  }
  return buffer;
}

/**
 * Som do jogo, todo gerado por código com a Web Audio API (nenhum arquivo de som):
 * a música de fundo em loop, uma chuvinha baixa quando chove e efeitos curtos (pin, dado,
 * acerto, a fanfarra e as notas do caminho da tela final).
 * O navegador só deixa tocar som depois de um gesto (clique, toque ou tecla), então o áudio
 * é criado no primeiro gesto. Sem Web Audio, o jogo segue normal, só sem som.
 */
export class GameSound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private effects: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private music: GainNode | null = null;
  /** Próxima colcheia da música a agendar (posição no loop) e o horário dela no relógio do áudio. */
  private musicStep = 0;
  private musicTime = 0;
  private musicTimer = 0;
  private failed = false;
  private enabled: boolean;
  private rainLevel = 0;
  private suspendTimer = 0;
  private readonly listeners = new Set<SoundListener>();

  constructor() {
    // Começa ligado, a não ser que o jogador já tenha desligado antes.
    this.enabled = loadSoundOn() ?? true;
    // Fase de captura: o áudio é criado antes de o botão clicado tocar algum som.
    const unlock = (): void => this.unlock();
    for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(type, unlock, true);
    document.addEventListener('visibilitychange', () => this.syncRunning());
  }

  /** true = som ligado (escolha do jogador). O som de fato só começa depois do primeiro gesto. */
  get on(): boolean {
    return this.enabled;
  }

  toggle(): void {
    this.setOn(!this.enabled);
  }

  setOn(on: boolean): void {
    if (on === this.enabled) return;
    this.enabled = on;
    saveSoundOn(on);
    if (on && !this.ctx) this.create();
    this.syncRunning();
    for (const listener of this.listeners) listener(on);
  }

  /** Avisa quando o som liga ou desliga. Devolve a função que para de avisar. */
  onChange(listener: SoundListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Quantidade de chuva, de 0 a 1 (chamado a cada quadro; só muda o som quando o valor muda). */
  setRain(level: number): void {
    if (Math.abs(level - this.rainLevel) < 0.01) return;
    this.rainLevel = level;
    this.applyRain();
  }

  /** Pin conquistado: quatro notas subindo e um brilho no fim. */
  pin(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    PIN_NOTES.forEach((freq, i) => this.tone(freq, t + i * 0.09, 0.5, 0.4));
    this.tone(PIN_NOTES[PIN_NOTES.length - 1] * 2, t + 0.27, 0.7, 0.1, 'sine');
  }

  /** Tela final: fanfarra de quatro notas subindo, um acorde e um brilho no fim. */
  finale(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    // A música abaixa durante a fanfarra, para os sons não embolarem, e volta devagar.
    if (this.music) {
      this.music.gain.cancelScheduledValues(t);
      this.music.gain.setTargetAtTime(AUDIO.music * MUSIC_DUCK, t, 0.08);
      this.music.gain.setTargetAtTime(AUDIO.music, t + MUSIC_DUCK_SECONDS, 0.6);
    }
    FANFARE_NOTES.forEach((freq, i) => this.tone(freq, t + i * 0.11, 0.35, 0.3));
    const chord = t + FANFARE_NOTES.length * 0.11 + 0.05;
    FANFARE_CHORD.forEach((freq) => this.tone(freq, chord, 1.4, 0.15));
    FANFARE_SPARKLE.forEach((freq, i) => this.tone(freq, chord + 0.25 + i * 0.15, 0.8, 0.05, 'sine'));
  }

  /** Um pin carimbado no caminho da tela final: uma nota curta, mais aguda a cada passo (0 = primeiro). */
  chime(step: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    const freq = CHIME_NOTES[Math.max(0, Math.min(step, CHIME_NOTES.length - 1))];
    this.tone(freq, ctx.currentTime + 0.01, 0.3, 0.18, 'sine');
  }

  /** Resposta certa (pergunta ou mochila): duas notas curtas subindo. Errar não tem som. */
  right(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.02;
    RIGHT_NOTES.forEach((freq, i) => this.tone(freq, t + i * 0.08, 0.35, 0.3, 'sine'));
  }

  /** Dado saindo da mão: três batidinhas rápidas. */
  diceShake(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    [0, 0.06, 0.13].forEach((delay, i) => this.knock(t + delay, 0.35 - i * 0.05, 1300 + Math.random() * 200));
  }

  /** Dado parando no chão: uma batida e um quique mais fraco. */
  diceLand(): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + 0.01;
    this.knock(t, 0.5, 900);
    this.knock(t + 0.09, 0.2, 1000);
  }

  private unlock(): void {
    if (!this.ctx) {
      if (this.enabled) this.create();
      return;
    }
    // O celular pode suspender o áudio sozinho (ex.: depois de uma ligação): retoma no próximo gesto.
    if (this.enabled && !document.hidden && this.ctx.state !== 'running') void this.ctx.resume().catch(() => undefined);
  }

  private create(): void {
    if (this.ctx || this.failed || !canStartAudio()) return;
    const Ctor = audioContextClass();
    if (!Ctor) {
      this.failed = true;
      return;
    }
    let ctx: AudioContext;
    try {
      ctx = new Ctor();
    } catch {
      this.failed = true;
      return;
    }

    const master = ctx.createGain();
    // Começa em silêncio e sobe aos poucos (syncRunning), sem estalo.
    master.gain.value = 0;
    master.connect(ctx.destination);
    const effects = ctx.createGain();
    effects.gain.value = AUDIO.effects;
    effects.connect(master);

    // Chuva: ruído rosa em loop, sem os graves (ronco) e sem os agudos (chiado), bem baixinho.
    const source = ctx.createBufferSource();
    source.buffer = pinkNoise(ctx, NOISE_SECONDS);
    source.loop = true;
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 350;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = RAIN_CUTOFF;
    const rainGain = ctx.createGain();
    rainGain.gain.value = 0;
    source.connect(highpass).connect(lowpass).connect(rainGain).connect(master);
    source.start();

    // Música: um volume próprio, que passa pelo geral (o liga/desliga vale para ela também).
    const music = ctx.createGain();
    music.gain.value = AUDIO.music;
    music.connect(master);

    this.ctx = ctx;
    this.master = master;
    this.effects = effects;
    this.rainGain = rainGain;
    this.music = music;
    this.applyRain();
    this.syncRunning();
    this.musicTime = ctx.currentTime + 0.3;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), MUSIC_TICK_MS);
  }

  /** Agenda as notas da música que caem nos próximos instantes (só com o áudio rodando). */
  private scheduleMusic(): void {
    const { ctx, music } = this;
    if (!ctx || !music) return;
    if (ctx.state !== 'running') {
      if (ctx.state === 'closed') window.clearInterval(this.musicTimer);
      return;
    }
    const eighth = 60 / AUDIO.musicTempo / 2;
    // Se o agendador atrasou (aba em segundo plano), retoma a partir de agora, sem tocar notas atrasadas.
    if (this.musicTime < ctx.currentTime) this.musicTime = ctx.currentTime + 0.05;
    const loop = MUSIC_CHORDS.length * EIGHTHS_PER_BAR;
    while (this.musicTime < ctx.currentTime + MUSIC_LOOKAHEAD) {
      this.musicNotes(this.musicStep, this.musicTime, eighth);
      this.musicStep = (this.musicStep + 1) % loop;
      this.musicTime += eighth;
    }
  }

  /** As notas de uma colcheia da música: melodia, baixo e o acorde curto nos contratempos. */
  private musicNotes(step: number, t: number, eighth: number): void {
    const bar = Math.floor(step / EIGHTHS_PER_BAR);
    const pos = step % EIGHTHS_PER_BAR;
    const chord = MUSIC_CHORDS[bar];
    for (const [start, note, length] of MUSIC_MELODY[bar]) {
      if (start === pos) this.musicTone(midiToHz(note), t, length * eighth + 0.12, 0.42, 'triangle', 0.02);
    }
    // Baixo: a tônica no 1º tempo e a quinta no 3º.
    if (pos === 0) this.musicTone(midiToHz(chord.bass), t, eighth * 3.5, 0.55, 'triangle', 0.015);
    else if (pos === 4) this.musicTone(midiToHz(chord.bass + 7), t, eighth * 3.5, 0.45, 'triangle', 0.015);
    // Acorde curtinho nos contratempos, dando o balanço.
    if (pos === 2 || pos === 6) {
      for (const note of chord.chord) this.musicTone(midiToHz(note), t, eighth * 0.9, 0.1, 'sine', 0.01);
    }
  }

  /** Uma nota da música: entrada suave e final que some devagar. */
  private musicTone(freq: number, start: number, duration: number, peak: number, type: OscillatorType, attack: number): void {
    const { ctx, music } = this;
    if (!ctx || !music) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(peak, start + attack);
    env.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(env).connect(music);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  /** Com o som desligado ou a aba escondida, o áudio fica suspenso (não gasta processamento). */
  private syncRunning(): void {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    window.clearTimeout(this.suspendTimer);
    const run = this.enabled && !document.hidden;
    master.gain.setTargetAtTime(run ? AUDIO.master : 0, ctx.currentTime, 0.03);
    if (run) {
      if (ctx.state !== 'running') void ctx.resume().catch(() => undefined);
    } else if (ctx.state === 'running') {
      // Abaixa o volume antes de suspender, para não estalar.
      this.suspendTimer = window.setTimeout(() => void ctx.suspend().catch(() => undefined), 200);
    }
  }

  private applyRain(): void {
    const { ctx, rainGain } = this;
    if (!ctx || !rainGain) return;
    // Chuvinha de fundo: o mesmo volume baixo com qualquer chuva; só some quando a chuva vai parando.
    const volume = AUDIO.rain * Math.min(1, this.rainLevel / RAIN_FULL_AT);
    rainGain.gain.setTargetAtTime(volume, ctx.currentTime, RAIN_SMOOTHING);
  }

  /** Contexto pronto para tocar um efeito agora (som ligado e áudio rodando), ou null. */
  private ready(): AudioContext | null {
    const { ctx } = this;
    return ctx && this.effects && this.enabled && ctx.state === 'running' ? ctx : null;
  }

  /** Uma nota curta: ataque rápido e final suave. */
  private tone(freq: number, start: number, duration: number, peak: number, type: OscillatorType = 'triangle'): void {
    const { ctx, effects } = this;
    if (!ctx || !effects) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(env).connect(effects);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  /** Batidinha de madeira: um tom que cai rápido de altura e some em poucos centésimos. */
  private knock(start: number, peak: number, freq: number): void {
    const { ctx, effects } = this;
    if (!ctx || !effects) return;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.35, start + 0.05);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.003);
    env.gain.exponentialRampToValueAtTime(0.001, start + 0.07);
    osc.connect(env).connect(effects);
    osc.start(start);
    osc.stop(start + 0.1);
  }
}
