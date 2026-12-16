// Configurações gerais do jogo. Texto educativo NÃO entra aqui: ele mora em content/.

/** Nome exibido no título da aba e nas telas do jogo. */
export const GAME_NAME = 'Resilire — Cidade Resiliente';

/**
 * Formulário de avaliação do jogo, aberto em nova aba pelo botão "Avaliar o jogo" da tela final.
 * Só carrega quando o aluno clica: o jogo não faz requisição para ele.
 */
export const FEEDBACK_FORM_URL = 'https://forms.gle/NYUztMeM5HKbACui7';

export const RENDER = {
  /** Limite do devicePixelRatio, para não pesar em telas de alta densidade. */
  maxPixelRatio: 2,
  /** Cor de fundo da cena (céu). */
  skyColor: 0xbfe3f5,
  /**
   * Degradê do céu, feito a partir da cor do céu de cada eixo (CLIMATE): quanto o topo escurece
   * (1 = igual) e quanto o pé da tela clareia em direção ao branco (0 = igual).
   */
  skyTopShade: 0.8,
  skyBottomTint: 0.45,
} as const;

/**
 * Sombra do sol. A cidade não se mexe e o sol não anda: a sombra é desenhada uma vez só,
 * o que não pesa na máquina fraca. Os peões e o dado têm uma sombra redonda própria.
 */
export const SHADOW = {
  /** Resolução da sombra (px de lado). */
  mapSize: 2048,
  /** Altura máxima do que faz sombra (topo dos prédios no morro), para a sombra cobrir a cidade toda. */
  maxHeight: 12,
  /** Ajustes contra listras de sombra nas faces (shadow acne). */
  bias: -0.0005,
  normalBias: 0.04,
} as const;

export const CAMERA = {
  /**
   * Quantas unidades do mundo cabem no menor lado da tela com zoom 1.
   * Usar o menor lado deixa a escala parecida em celular de pé e deitado.
   */
  viewSize: 22,
  /** Rotação em torno do eixo vertical (graus). 45° = vista isométrica clássica. */
  yawDeg: 45,
  /** Inclinação para baixo (graus). ~35,26° = isométrica verdadeira. */
  pitchDeg: 35.264,
  /** Distância da câmera até o ponto que ela olha. Não muda o tamanho na tela. */
  distance: 60,
  minZoom: 0.6,
  maxZoom: 2.5,
  initialZoom: 1.3,
  /** Quanto o zoom muda a cada "clique" da roda do mouse (~100px de rolagem). */
  wheelZoomStep: 0.1,
  /** Velocidade do movimento livre com WASD/setas, em unidades por segundo com zoom 1. */
  panSpeed: 18,
  /** Suavização ao seguir um alvo (maior = mais rápido). */
  followSharpness: 8,
} as const;

export const WORLD = {
  /** Lado de cada tile do mapa (unidades do mundo). */
  tileSize: 2,
  /** Altura de cada nível do terreno (unidades do mundo). Ver src/world/layout.ts. */
  levelHeight: 1,
  /** Quanto a "maquete" desce abaixo do fundo do rio. */
  baseDepth: 2,
  /** Nível da água antes de o clima do eixo ser aplicado (em níveis do terreno; 0 = fundo do rio). */
  initialWaterLevel: 0.55,
} as const;

/** Superfície da água: ondinhas claras que correm devagar com o rio (paradas com prefers-reduced-motion). */
export const WATER = {
  opacity: 0.84,
  /** Quantas vezes o desenho das ondinhas se repete de um lado ao outro do mapa. */
  rippleRepeat: 9,
  /** Velocidade da correnteza (fração do desenho por segundo). */
  flowSpeed: 0.012,
} as const;

/**
 * Clima de cada eixo: céu, luzes, rio e chuva. As chaves são os ids dos eixos (content/missions.json).
 * A rua, praça ou ponte cujo chão fica abaixo de `waterLevel` alaga e sai das casas destacadas pelo dado.
 */
export const CLIMATE = {
  /** Duração da mudança de clima ao trocar de eixo (segundos). Com prefers-reduced-motion, muda na hora. */
  transitionSeconds: 3,
  /**
   * A chuva passando, na chegada do "Depois" (src/missions/missionFlow.ts): cada parte do clima
   * começa (`delay`) e dura (`seconds`) no seu tempo, em segundos. Com prefers-reduced-motion, não tem cena.
   */
  clearing: {
    /** A chuva diminui até parar. */
    rain: { delay: 0, seconds: 3.5 },
    /** O céu clareia e o sol volta (luz e sombra). */
    sky: { delay: 1.5, seconds: 5 },
    /** A água baixa no rio e nas ruas, e a ponte aparece. */
    water: { delay: 2, seconds: 7 },
    /** Quanto a cena fica parada no fim, antes do cartão do eixo. */
    holdSeconds: 1.5,
    /** Quanto a câmera leva para deslizar até a beira-rio. */
    cameraSeconds: 2.5,
  },
  eixos: {
    // Céu nublado, chuva fraca.
    alerta: {
      /** Cor do céu (fundo da cena). */
      sky: 0xb4c7d4,
      /** Força da luz do céu (ambiente) e do sol. Quanto mais sol, mais marcada a sombra. */
      ambient: 1.3,
      sun: 1.45,
      /** Nível da água, em níveis do terreno. O nível 1 é a parte baixa: acima de ~1,3 ela alaga. */
      waterLevel: 0.55,
      /** Cor da água: o rio fica mais turvo com a chuva e barrento na enchente. */
      waterColor: 0x4aa3df,
      /** Quantidade de chuva, de 0 (nada) a 1 (o máximo de RAIN). */
      rain: 0.25,
    },
    // Chuva moderada, rio subindo um pouco.
    preparacao: {
      sky: 0x9fb3c2,
      ambient: 1.22,
      sun: 1.1,
      waterLevel: 0.85,
      waterColor: 0x5490b4,
      rain: 0.55,
    },
    // Chuva forte, rio transbordando: a parte baixa (nível 1) e a ponte ficam embaixo d'água.
    durante: {
      sky: 0x8a9eae,
      ambient: 1.2,
      sun: 0.65,
      waterLevel: 1.35,
      // Água barrenta, como a enchente de verdade.
      waterColor: 0x8f8561,
      rain: 1,
    },
    // A chuva parou e a água está baixando: o rio ainda está cheio, mas as ruas já secaram.
    depois: {
      sky: 0xb9d3e3,
      ambient: 1.32,
      sun: 1.55,
      /** Abaixo de 1: a parte baixa volta a ficar seca. */
      waterLevel: 0.95,
      waterColor: 0x6e98a6,
      rain: 0,
    },
  },
} as const;

export const RAIN = {
  /** Máximo de gotas com chuva forte, no computador. */
  maxDrops: 1200,
  /** Máximo de gotas no celular e no tablet (tela de toque), para não pesar. */
  maxDropsMobile: 500,
  /** Velocidade da queda com chuva fraca e com chuva forte (unidades por segundo com zoom 1). */
  speedMin: 22,
  speedMax: 34,
  /** Comprimento e largura de cada risco de chuva (unidades com zoom 1). */
  length: 0.9,
  width: 0.06,
  /** Inclinação pelo vento com chuva forte (quanto o risco anda para o lado a cada unidade de queda). */
  slant: 0.16,
  /** Com prefers-reduced-motion: fração das gotas e da velocidade (e sem inclinação). */
  reducedMotionFactor: 0.5,
  color: 0xeaf3fa,
  opacity: 0.55,
} as const;

/**
 * Som gerado por código (src/audio/sound.ts). Volumes de 0 a 1.
 * O som só começa depois do primeiro clique, toque ou tecla (regra dos navegadores).
 */
export const AUDIO = {
  /** Volume geral. */
  master: 0.8,
  /** Volume da chuvinha de fundo (baixo e igual em qualquer chuva; sem chuva, silêncio). */
  rain: 0.06,
  /** Volume dos efeitos (pin, dado, acerto). */
  effects: 0.6,
  /** Volume da música de fundo (fica abaixo dos efeitos). */
  music: 0.16,
  /** Andamento da música (batidas por minuto). */
  musicTempo: 95,
} as const;

/** Equipe: até 4 pessoas no mesmo aparelho, cada uma na sua vez. */
export const TEAM = {
  maxPlayers: 4,
  /** Tamanho máximo do nome de um jogador. */
  nameMaxLength: 12,
  /**
   * Cor da jaqueta de cada jogador, na ordem da vez. Paleta pensada para daltonismo;
   * o número do jogador aparece sempre junto, porque a cor nunca é a única pista.
   */
  colors: [0xffc23d, 0x56b4e9, 0xd55e00, 0x009e73],
  /** Distância entre peões que dividem a mesma casa, lado a lado na tela (unidades do mundo; 1 tile = 2). */
  pawnSpacing: 0.72,
  /** Rapidez para os peões abrirem espaço ao dividir uma casa (maior = mais rápido). */
  spreadSharpness: 10,
  /** Anel no chão do peão da vez: raio de dentro e de fora (unidades do mundo). */
  ringInner: 0.44,
  ringOuter: 0.62,
  /**
   * Seta na cor do jogador em cima do peão da vez (com 1 jogador também: ajuda a achar o peão no celular).
   * Altura da ponta acima dos pés (acima do guarda-chuva aberto) e quanto ela sobe e desce
   * (parada com prefers-reduced-motion).
   */
  arrowHeight: 2.3,
  arrowBob: 0.14,
  /** Sobe e desce por segundo. */
  arrowRate: 1.2,
} as const;

export const PLAYER = {
  /** Velocidade de caminhada (unidades do mundo por segundo; 1 tile = 2 unidades). */
  speed: 4,
  /** Rapidez para virar na direção do movimento (maior = mais rápido). */
  turnSharpness: 12,
  /** Tamanho do personagem (1 = cerca de 1,25 unidade de altura). */
  scale: 1,
  /** Passos por segundo na animação de andar. */
  stepRate: 2.4,
  /** Altura do pulinho a cada casa (desligado com prefers-reduced-motion). */
  hopHeight: 0.18,
  /** Tolerância do toque: aceita uma casa destacada a até esta distância (em tiles) do ponto tocado. */
  tapTolerance: 0.9,
} as const;

/**
 * Quem vai junto com o peão até o lugar da missão (campo "acompanhante" do missions.json), como a
 * pessoa do abrigo levada até a UBS. Só enfeite: não segura o toque, não barra ninguém e não entra no save.
 */
export const COMPANION = {
  /** Cor da roupa: tom calmo, diferente das cores dos jogadores, para não ser confundida com um peão. */
  pessoaColor: 0x8e6c8a,
  /** Quanto fica atrás do peão, pelo caminho que ele fez (unidades do mundo; 1 tile = 2). */
  followDistance: 1.1,
  /** Ao aparecer (ou quando o peão muda de lugar de uma vez), fica ao lado dele, a esta distância na tela. */
  sideDistance: 0.8,
  /** Um salto maior que isto num quadro não é caminhada: o peão foi posto em outro lugar. */
  jumpDistance: 2.5,
  /** Rapidez para virar na direção em que anda (maior = mais rápido). */
  turnSharpness: 10,
} as const;

/**
 * O animal perdido (acompanhante "animal" do missions.json): espera na praça e vai no colo do peão
 * até o abrigo de animais. Só enfeite, como o COMPANION.
 */
export const ANIMAL = {
  /** Pelo caramelo e o tom mais escuro das orelhas e do rabo. Sem coleira: ele está sem identificação. */
  furColor: 0xc98b4f,
  darkColor: 0x8a5a2e,
  /** Tamanho no chão e no colo (1 = cerca de 0,55 de altura). */
  scale: 1,
  carriedScale: 0.8,
  /** Abanadas de rabo por segundo (parado com prefers-reduced-motion). */
  wagRate: 2.5,
  /** Para onde fica virado enquanto espera: de frente para a câmera (radianos). */
  waitYaw: Math.PI / 4,
  /** Quanto tempo leva o "pulinho" para o colo (segundos). Com movimento reduzido, na hora. */
  pickupSeconds: 0.3,
} as const;

/** Guarda-chuva dos peões e dos moradores: abre com chuva e fecha quando ela para (no "Depois"). */
export const UMBRELLA = {
  /** Com menos chuva que isso (de 0 a 1, como em CLIMATE), o guarda-chuva fecha. */
  rainThreshold: 0.05,
  /** Quanto tempo leva para abrir ou fechar (segundos). Com prefers-reduced-motion, na hora. */
  seconds: 0.6,
} as const;

/**
 * Moradores andando pela cidade (src/world/pedestrians.ts): só enfeite. Não seguram o toque, não
 * barram os peões e não entram no save. Com prefers-reduced-motion, ficam parados nas calçadas.
 */
export const PEDESTRIANS = {
  /** Quantos no computador e quantos no celular e no tablet (tela de toque), para não pesar. */
  count: 8,
  countMobile: 4,
  /** Velocidade (unidades do mundo por segundo) e passos por segundo. */
  speed: 1.5,
  stepRate: 2,
  /** Distância do meio da rua: andam pela beira, longe dos peões, que vão pelo meio (e sem encostar no guarda-corpo da ponte). */
  sideOffset: 0.5,
  /** Tamanho, perto do tamanho dos peões. */
  scale: 0.9,
  /** Quanto tempo ficam dentro de um prédio antes de sair de novo (segundos). */
  insideMin: 3,
  insideMax: 9,
  /** Na porta, somem (ao entrar) e aparecem (ao sair) nesta distância (unidades do mundo). */
  doorFade: 0.7,
  /** No "Durante", a chance de um morador ir para o abrigo. Lá, fica até a chuva passar. */
  shelterChance: 0.5,
  /** No máximo esta fração dos moradores fica no abrigo: os outros seguem andando pela parte alta. */
  shelterMaxShare: 0.5,
} as const;

/** A cena do acidente (missão dos Bombeiros): pisca-alerta, aceno e o caminhão dos bombeiros. */
export const ACCIDENT = {
  /** Piscadas por segundo do pisca-alerta do carro e das luzes do caminhão (acesas, paradas, com prefers-reduced-motion). */
  blinkRate: 1.4,
  /** Acenos por segundo da pessoa no carro (o braço fica levantado, parado, com prefers-reduced-motion). */
  waveRate: 1.1,
  /** Velocidade do caminhão chegando (unidades do mundo por segundo) e quantos tiles de rua ele anda até parar. */
  truckSpeed: 5,
  truckApproachTiles: 5,
  /** Depois de parar, um instante antes da conversa (segundos). */
  truckPause: 0.5,
} as const;

export const DICE = {
  /** Faces do dado (1 a 6). */
  sides: 6,
  /**
   * Peso de cada face (1 a 6, nesta ordem): a chance de uma face é o peso dela dividido pela soma.
   * 1 e 2 com metade do peso: saem 10% das vezes cada, e 3 a 6 saem 20% cada.
   */
  weights: [0.5, 0.5, 1, 1, 1, 1],
  /** Lado do dado 3D (unidades do mundo). */
  size: 0.8,
  /** Duração da queda rolando (segundos). Com prefers-reduced-motion fica bem mais curta. */
  rollDuration: 0.9,
  /** Distância do dado até o personagem (unidades do mundo). */
  offset: 1.1,
} as const;

/** Cores do terreno e da água. As cores das instituições ficam em src/world/institutions.ts. */
export const TERRAIN_COLORS = {
  grass: 0x9ccc65,
  grassHigh: 0xa7d36f,
  slope: 0xb3a46e,
  street: 0x8f969c,
  plaza: 0xe4d9bd,
  /** Calçada em cruz da praça, da fonte até as ruas. */
  plazaPath: 0xd2c19c,
  bank: 0xd8c690,
  riverBed: 0x8a7a5c,
  lot: 0xd6d1c4,
  side: 0x8d6e4f,
  water: 0x4aa3df,
} as const;
