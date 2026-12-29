/* ==========================================================================
   2027 新春快乐 · 金羊报时
   纯原生 JS：时间轴 / 逐帧复刻动画 / 可交互长曝光烟花 / 原创 WebAudio 配乐
   ========================================================================== */

(function () {
  'use strict';

  const DESIGN_W = 1112;
  const DESIGN_H = 576;
  const DURATION = 14.0; // 点击「开始跨年」后的正片时长

  const CHAPTERS = [
    { id: 'journey', name: '金羊报时', start: 0 },
    { id: 'blessing', name: '新岁祝愿', start: 3.4 },
    { id: 'newyear', name: '新春快乐', start: 8.53 },
    { id: 'fireworks', name: '烟火漫游', start: 10.47 }
  ];

  // 字阵各文本块的入场时间（与参考短片逐段对齐）
  const BLOCK_TIMING = {
    'c-2027': 5.54,
    'c-luck': 5.86,
    'c-upperleft': 6.12,
    'c-leftphrase': 6.27,
    'c-topright': 6.41,
    'c-rightphrase': 6.41,
    'c-leftcols': 6.57,
    'c-rightcols': 6.57,
    'c-leftlower': 6.73,
    'c-rightlower': 6.73,
    'c-bottomcenter': 7.01,
    'c-bottomleft': 7.19,
    'c-bottomright': 7.35
  };

  // 羊年限定 · 八支丁未开运福签（全部为四字吉语，可化作夜空文字烟花）
  const FORTUNES = [
    { title: '三羊开泰', rank: '上上签', verse: '冬去春来，万象更新。愿你从这一刻起，步步生花。' },
    { title: '喜气洋洋', rank: '上上签', verse: '把快乐过得具体：一顿热饭，一场好觉，一个想念的人。' },
    { title: '羊眉吐气', rank: '上签', verse: '旧日的难，都成了垫脚石。新的一年，扬眉向前。' },
    { title: '羊羊得意', rank: '上上签', verse: '所求皆如愿，所行化坦途，所遇皆温柔。' },
    { title: '吉羊如意', rank: '上签', verse: '好运不必惊天动地，日日有小喜，就很好。' },
    { title: '福气洋洋', rank: '上上签', verse: '福气正沿着金羊的脚印，朝你奔来。' },
    { title: '神采飞扬', rank: '上签', verse: '心里有光，脚下有路，眼里有远方。' },
    { title: '岁岁安羊', rank: '上上签', verse: '愿家人闲坐，灯火可亲，一年又一年。' }
  ];

  // 四套文字烟花配色：流金 / 胭脂粉 / 星夜蓝 / 初雪白
  const TEXT_PALETTES = {
    gold: { colors: ['rgb(255,250,233)', 'rgb(255,227,168)', 'rgb(255,206,135)'], glow: '255,189,98' },
    pink: { colors: ['rgb(255,246,250)', 'rgb(255,192,215)', 'rgb(255,126,174)'], glow: '255,118,170' },
    blue: { colors: ['rgb(242,248,255)', 'rgb(185,211,255)', 'rgb(119,158,255)'], glow: '128,169,255' },
    white: { colors: ['rgb(255,255,255)', 'rgb(255,239,227)', 'rgb(221,231,255)'], glow: '230,236,255' }
  };

  const THEMES = [
    { id: 'crimson', name: '酒红鎏金' },
    { id: 'aurora', name: '极光冰蓝' },
    { id: 'jade', name: '青玉瑶光' },
    { id: 'rose', name: '绯霞落照' }
  ];

  /* ------------------------------------------------------------------ */
  /* 基础工具                                                           */
  /* ------------------------------------------------------------------ */

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, u) => a + (b - a) * u;
  const TAU = Math.PI * 2;

  function ss(t, a, b) {
    if (a === b) return t >= b ? 1 : 0;
    const u = clamp((t - a) / (b - a), 0, 1);
    return u * u * (3 - 2 * u);
  }

  function easeOut(u) {
    u = clamp(u, 0, 1);
    return 1 - Math.pow(1 - u, 3);
  }

  function hash(n) {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return x - Math.floor(x);
  }

  function rng(seed) {
    let t = (seed >>> 0) + 0x6d2b79f5;
    return function () {
      t += 0x6d2b79f5;
      let r = Math.imul(t ^ (t >>> 15), t | 1);
      r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 非均匀 Catmull-Rom / Hermite 样条：首尾夹紧、中间速度连续
  function spline(keys, t) {
    const n = keys.length;
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (i < n - 2 && t >= keys[i + 1][0]) i++;
    const p1 = keys[i];
    const p2 = keys[i + 1];
    const p0 = keys[i - 1] || p1;
    const p3 = keys[i + 2] || p2;
    const dt = p2[0] - p1[0];
    const u = (t - p1[0]) / dt;
    const m1 = ((p2[1] - p0[1]) / ((p2[0] - p0[0]) || 1)) * dt;
    const m2 = ((p3[1] - p1[1]) / ((p3[0] - p1[0]) || 1)) * dt;
    const u2 = u * u;
    const u3 = u2 * u;
    return (
      (2 * u3 - 3 * u2 + 1) * p1[1] +
      (u3 - 2 * u2 + u) * m1 +
      (-2 * u3 + 3 * u2) * p2[1] +
      (u3 - u2) * m2
    );
  }

  function chapterAt(t) {
    if (t < CHAPTERS[1].start) return 0;
    if (t < CHAPTERS[2].start) return 1;
    if (t < CHAPTERS[3].start) return 2;
    return 3;
  }

  /* ------------------------------------------------------------------ */
  /* DOM                                                                */
  /* ------------------------------------------------------------------ */

  const body = document.body;
  const docEl = document.documentElement;
  const stage = $('#stage');
  const el = {
    travelScene: $('#travelScene'),
    dialBase: $('#dialBase'),
    sun: $('#sunSprite'),
    moon: $('#moonSprite'),
    road: $('#roadSprite'),
    blessingScene: $('#blessingScene'),
    blessingStage: $('#blessingStage'),
    blessingTitle: $('#blessingTitle'),
    titleScene: $('#titleScene'),
    mainTitle: $('#mainTitle'),
    mainSubtitle: $('#mainSubtitle'),
    titleGoatOrnament: $('#titleGoatOrnament'),
    titleGoatText: $('#titleGoatText'),
    wishCredit: $('#wishCredit'),
    heroLamb: $('#heroLamb'),
    heroLambImg: $('#heroLamb > img'),
    fxCanvas: $('#fxCanvas'),
    fireworksCanvas: $('#fireworksCanvas'),
    skyNavy: $('#skyNavy'),
    atmosphereCanvas: $('#atmosphereCanvas'),
    flash: $('#sceneFlash'),
    startButton: $('#startButton'),
    btnStar: $('#btnStar'),
    btnSound: $('#btnSound'),
    btnTopList: $('#btnTopList'),
    btnFullscreen: $('#btnFullscreen'),
    hud: $('#hud'),
    btnPlay: $('#btnPlay'),
    chapterLabel: $('#chapterLabel'),
    progressTrack: $('#progressTrack'),
    progressFill: $('#progressFill'),
    btnList: $('#btnList'),
    btnReplay: $('#btnReplay'),
    tapHint: $('#tapHint'),
    drawerBackdrop: $('#drawerBackdrop'),
    drawer: $('#chapterDrawer'),
    chapterList: $('#chapterList'),
    chapterItems: $$('.chapter-item', $('#chapterList')),
    btnCloseDrawer: $('#btnCloseDrawer'),
    rotateNotice: $('#rotateNotice'),
    btnPortraitContinue: $('#btnPortraitContinue')
    ,
    btnFortune: $('#btnFortune'),
    fortuneBackdrop: $('#fortuneBackdrop'),
    fortuneModal: $('#fortuneModal'),
    btnFortuneClose: $('#btnFortuneClose'),
    fortuneTube: $('#fortuneTube'),
    btnShakeFortune: $('#btnShakeFortune'),
    fortuneEmpty: $('#fortuneEmpty'),
    fortuneReveal: $('#fortuneReveal'),
    fortuneRank: $('#fortuneRank'),
    fortuneNo: $('#fortuneNo'),
    fortuneIdiom: $('#fortuneIdiom'),
    fortuneVerse: $('#fortuneVerse'),
    fortuneCount: $('#fortuneCount'),
    btnFortuneSend: $('#btnFortuneSend'),
    btnFortuneAgain: $('#btnFortuneAgain'),
    toast: $('#toast'),
    btnWish: $('#btnWish'),
    wishBackdrop: $('#wishBackdrop'),
    wishModal: $('#wishModal'),
    btnWishClose: $('#btnWishClose'),
    wishTo: $('#wishTo'),
    wishText: $('#wishText'),
    wishCount: $('#wishCount'),
    wishColorBtns: $$('.wish-color'),
    wishPreviewTo: $('#wishPreviewTo'),
    wishPreviewText: $('#wishPreviewText'),
    btnWishLaunch: $('#btnWishLaunch'),
    btnWishLink: $('#btnWishLink'),
    wishError: $('#wishError'),
    wishLinkBox: $('#wishLinkBox'),
    wishLinkInput: $('#wishLinkInput'),
    btnMe: $('#btnMe'),
    btnTheme: $('#btnTheme'),
    themeButtonLabel: $('#themeButtonLabel'),
    themeBackdrop: $('#themeBackdrop'),
    themeModal: $('#themeModal'),
    btnThemeClose: $('#btnThemeClose'),
    themeAutoCycle: $('#themeAutoCycle'),
    themeChoiceBtns: $$('.theme-choice'),
    startButtonLabel: $('#startButtonLabel'),
    welcomeBackdrop: $('#welcomeBackdrop'),
    welcomeModal: $('#welcomeModal'),
    welcomeName: $('#welcomeName'),
    welcomeWish: $('#welcomeWish'),
    welcomeColorBtns: $$('.welcome-color'),
    btnWelcomeStart: $('#btnWelcomeStart'),
    btnWelcomeSkip: $('#btnWelcomeSkip'),
    welcomeError: $('#welcomeError'),
    profileBackdrop: $('#profileBackdrop'),
    profileModal: $('#profileModal'),
    btnProfileClose: $('#btnProfileClose'),
    profileName: $('#profileName'),
    profileWish: $('#profileWish'),
    profileColorBtns: $$('.profile-color'),
    profileSkinBtns: $$('.profile-skin'),
    profileEffectBtns: $$('.profile-effect'),
    profileAutoText: $('#profileAutoText'),
    profileError: $('#profileError'),
    btnProfileSave: $('#btnProfileSave'),
    btnProfileDownload: $('#btnProfileDownload'),
    btnProfileClear: $('#btnProfileClear'),
    idCard: $('#idCard'),
    idCardName: $('#idCardName'),
    idCardWish: $('#idCardWish'),
    idCardColor: $('#idCardColor'),
    idCardLuck: $('#idCardLuck'),
    idCardFortune: $('#idCardFortune'),
    idCardPets: $('#idCardPets'),
    idCardSerial: $('#idCardSerial')
  };

  const blocks = $$('.collage-block').map((node) => ({
    el: node,
    appear: BLOCK_TIMING[node.dataset.block] ?? 0
  }));

  /* ------------------------------------------------------------------ */
  /* 状态                                                               */
  /* ------------------------------------------------------------------ */

  const state = {
    started: false,
    playing: false,
    muted: false,
    time: 0,
    drawerOpen: false,
    portraitDismissed: false,
    lastNow: performance.now(),
    dirty: true,
    clickCount: 0,
    lastLabel: '',
    lastProgress: -1,
    lastHint: false,
    lastPhase: '',
    fortuneOpen: false,
    fortuneWasPlaying: false,
    fortuneShaking: false,
    lastFortuneIndex: null,
    collectedFortunes: new Set(),
    fortuneTimer: null,
    toastTimer: null,
    wishOpen: false,
    wishWasPlaying: false,
    personalWish: { to: '', text: '', palette: 'gold' },
    sharedWishActive: false,
    wishCredits: [],
    wishLinkTimer: null,
    userName: '',
    onboardingDone: false,
    lambSkin: 'gold',
    effects: 'standard',
    autoText: true,
    petCount: 0,
    wishLaunches: 0,
    welcomeOpen: false,
    profileOpen: false,
    profileWasPlaying: false,
    clearConfirm: false,
    clearConfirmTimer: null,
    theme: 'crimson',
    autoTheme: false,
    themeOpen: false,
    themeWasPlaying: false
  };

  let heroAnchor = null;
  let drawerReturnFocus = null;
  let fortuneReturnFocus = null;
  let wishReturnFocus = null;
  let welcomeReturnFocus = null;
  let profileReturnFocus = null;
  let themeReturnFocus = null;
  let themeCycleTimer = null;
  const FORTUNE_STORE_KEY = 'ny2027.goat.fortunes.v1';
  const WISH_STORE_KEY = 'ny2027.goat.wish.v1';
  const PROFILE_STORE_KEY = 'ny2027.goat.profile.v1';
  const COLOR_NAMES = { gold: '流金', pink: '胭脂粉', blue: '星夜蓝', white: '初雪白' };

  /* ------------------------------------------------------------------ */
  /* 音频：原创五声音阶氛围 & 烟花低频                                   */
  /* ------------------------------------------------------------------ */

  const SoundScape = (() => {
    let ctx = null;
    let master = null;
    let musicTimer = null;
    let padTimer = null;
    let step = 0;
    let noiseBuf = null;
    const volume = 0.25;

    const melody = [
      392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 523.25,
      659.25, 587.33, 523.25, 440.0, 392.0, 440.0, 523.25, 783.99
    ];
    const pads = [130.81, 174.61, 196.0, 220.0];

    function ensure() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = state.muted ? 0 : volume;
        master.connect(ctx.destination);

        const len = Math.floor(ctx.sampleRate * 1.25);
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuf.getChannelData(0);
        const r = rng(771);
        for (let i = 0; i < len; i++) data[i] = r() * 2 - 1;
      } catch (err) {
        ctx = null;
        master = null;
      }
      return ctx;
    }

    function pluck(freq, when, gainValue, duration) {
      if (!ctx || !master) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, when);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 2.002, when);
      gain.gain.setValueAtTime(0.0001, when);
      gain.gain.exponentialRampToValueAtTime(gainValue, when + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
      gain2.gain.setValueAtTime(0.0001, when);
      gain2.gain.exponentialRampToValueAtTime(gainValue * 0.18, when + 0.012);
      gain2.gain.exponentialRampToValueAtTime(0.0001, when + duration * 0.55);
      osc.connect(gain);
      gain.connect(master);
      osc2.connect(gain2);
      gain2.connect(master);
      osc.start(when);
      osc2.start(when);
      osc.stop(when + duration + 0.05);
      osc2.stop(when + duration + 0.05);
    }

    function pad() {
      if (!ctx || !master || ctx.state !== 'running' || state.muted) return;
      const now = ctx.currentTime;
      const base = pads[Math.floor(now / 4.8) % pads.length];
      [base, base * 1.5].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(i === 0 ? 0.021 : 0.013, now + 1.4);
        gain.gain.setValueAtTime(i === 0 ? 0.021 : 0.013, now + 3.3);
        gain.gain.linearRampToValueAtTime(0.0001, now + 5.2);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + 5.3);
      });
    }

    function musicTick() {
      if (!ctx || !master || ctx.state !== 'running' || state.muted) return;
      const when = ctx.currentTime + 0.055;
      const note = melody[step % melody.length];
      const idx = step % 8;
      pluck(note, when, idx === 0 ? 0.075 : 0.048, 1.9);
      if (idx === 3) pluck(note * 1.5, when + 0.19, 0.025, 2.3);
      if (idx === 6) pluck(note * 0.5, when + 0.09, 0.03, 2.5);
      step++;
    }

    function start() {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(state.muted ? 0 : volume, ctx.currentTime, 0.07);
      if (!musicTimer) {
        musicTick();
        musicTimer = setInterval(musicTick, 760);
      }
      if (!padTimer) {
        pad();
        padTimer = setInterval(pad, 4800);
      }
    }

    function pause() {
      if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
    }

    function resume() {
      if (!ensure()) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      master.gain.setTargetAtTime(state.muted ? 0 : volume, ctx.currentTime, 0.07);
    }

    function setMuted(muted) {
      if (!ctx || !master) return;
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.06);
    }

    function boom(strength) {
      if (!ctx || !master || !noiseBuf || state.muted) return;
      if (ctx.state !== 'running') return;
      const s = strength || 0.75;
      const t = ctx.currentTime;
      try {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1100, t);
        filter.frequency.exponentialRampToValueAtTime(140, t + 0.55);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, t);
        ng.gain.linearRampToValueAtTime(0.115 * s, t + 0.018);
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
        src.connect(filter);
        filter.connect(ng);
        ng.connect(master);
        src.start(t);
        src.stop(t + 0.62);

        const osc = ctx.createOscillator();
        const og = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(96, t);
        osc.frequency.exponentialRampToValueAtTime(40, t + 0.31);
        og.gain.setValueAtTime(0.0001, t);
        og.gain.linearRampToValueAtTime(0.15 * s, t + 0.012);
        og.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
        osc.connect(og);
        og.connect(master);
        osc.start(t);
        osc.stop(t + 0.5);
      } catch (err) {
        /* 音频失败不能影响视觉体验 */
      }
    }

    // 羊年福签揭晓时的细碎金铃
    function chime() {
      if (!ctx || !master || state.muted || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      const notes = [659.25, 783.99, 1046.5, 1318.51];
      notes.forEach((freq, index) => {
        pluck(freq, now + index * 0.075, 0.042 - index * 0.004, 2.4);
      });
    }

    return { start, pause, resume, setMuted, boom, chime };
  })();

  /* ------------------------------------------------------------------ */
  /* 长曝光烟花引擎（按时间 T 解析式渲染，可暂停 / 回放 / 任意跳转）      */
  /* ------------------------------------------------------------------ */

  const Fireworks = (() => {
    const canvas = el.fireworksCanvas;
    const ctx = canvas.getContext('2d', { alpha: true });
    let W = 0;
    let H = 0;
    let dpr = 1;
    let unit = 1;
    let seedCounter = 1;
    let showBursts = [];
    let extras = [];
    let userBursts = [];
    let autoTextBursts = [];
    let userTextBursts = [];
    const textPointCache = new Map();
    let stars = [];
    let rain = [];

    const PALETTES = {
      blue: [[119, 153, 255], [163, 187, 255], [228, 237, 255], [79, 108, 255], [192, 208, 255]],
      pink: [[255, 97, 151], [255, 149, 184], [255, 211, 224], [232, 62, 123], [255, 241, 245]],
      white: [[255, 255, 255], [255, 238, 224], [224, 232, 255], [255, 217, 205]],
      gold: [[255, 214, 132], [255, 228, 164], [255, 246, 211], [240, 169, 74], [255, 184, 102]],
      red: [[255, 86, 77], [255, 137, 125], [255, 204, 192]],
      violet: [[178, 153, 255], [213, 197, 255], [251, 241, 255], [137, 109, 255]]
    };

    const GLOW = {
      blue: [137, 165, 255],
      pink: [255, 139, 177],
      white: [255, 237, 223],
      gold: [255, 189, 115],
      red: [255, 97, 85],
      violet: [190, 167, 255]
    };

    const CONFIG = {
      // 高 drag + 更长的尾迹 → 参考片里的“长曝光”感：先迅速张开，再慢下来闪灭
      peony: { count: 82, drag: 4.1, g: 38, life: [1.1, 1.75], width: [1.15, 2.05], tail: [0.12, 0.2], halo: 0.9, flick: 0.15 },
      chrysanthemum: { count: 112, drag: 3.9, g: 35, life: [1.4, 2.0], width: [0.95, 1.8], tail: [0.16, 0.25], halo: 1.08, flick: 0.1 },
      ring: { count: 80, drag: 4.0, g: 11, life: [1.5, 2.0], width: [1.2, 2.15], tail: [0.026, 0.04], halo: 0.3, flick: 0.34, dot: true },
      palm: { count: 24, drag: 1.65, g: 110, life: [1.8, 2.4], width: [1.7, 3.0], tail: [0.2, 0.34], halo: 0.32, flick: 0.12 },
      willow: { count: 42, drag: 1.8, g: 98, life: [1.9, 2.5], width: [1.2, 2.2], tail: [0.13, 0.23], halo: 0.3, flick: 0.25 },
      spark: { count: 18, drag: 4.4, g: 22, life: [0.36, 0.62], width: [0.85, 1.6], tail: [0.03, 0.06], halo: 0.5, flick: 0.2 }
    };

    function rgbCss(c) {
      return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')';
    }

    function pickPalette(name, r) {
      const p = PALETTES[name] || PALETTES.white;
      return p[Math.floor(r() * p.length) % p.length];
    }

    function makeBurst(t, nx, ny, type, paletteName, radius, opts) {
      opts = opts || {};
      const cfg = CONFIG[type] || CONFIG.peony;
      // 金棕榈、垂柳和菊弹是长曝光画面里的主角，放大一档更接近参考片的占画幅比例
      radius *= type === 'palm' ? 1.18 : type === 'willow' ? 1.12 : type === 'chrysanthemum' ? 1.1 : type === 'peony' ? 1.05 : 1;
      const r = rng((opts.seed || 2027) * 131 + seedCounter++ * 7919 + Math.floor(t * 1000));
      const count = opts.count || cfg.count;
      const dragBase = opts.drag != null ? opts.drag : cfg.drag;
      const gravityBase = opts.gravity != null ? opts.gravity : opts.g;
      const gravity = gravityBase != null ? gravityBase : cfg.g;
      const particles = [];
      const palette = PALETTES[paletteName] || PALETTES.white;

      for (let i = 0; i < count; i++) {
        const c = pickPalette(paletteName, r);
        const k = dragBase;
        let vx;
        let vy;
        const speed = (cfgCount, lo, hi) => lerp(lo, hi, r()) * radius;
        let w = lerp(cfg.width[0], cfg.width[1], r()) * (opts.thick || 1);
        const life = (opts.life ? lerp(opts.life[0], opts.life[1], r()) : lerp(cfg.life[0], cfg.life[1], r())) * (opts.lifeMul || 1);
        const tail = lerp(cfg.tail[0], cfg.tail[1], r()) * (opts.tailMul || 1);
        const delay = type === 'ring' ? 0 : r() * 0.045;
        const dot = !!cfg.dot;

        if (type === 'ring') {
          const ang = r() * TAU;
          const rad = 0.93 + r() * 0.12;
          vx = Math.cos(ang) * radius * k * rad;
          vy = Math.sin(ang) * radius * k * rad * 0.86;
        } else if (type === 'palm') {
          const ang = -Math.PI * 0.94 + r() * Math.PI * 0.88;
          const rad = 0.54 + r() * 0.46;
          vx = Math.cos(ang) * radius * k * rad;
          vy = Math.sin(ang) * radius * k * rad + 14;
        } else if (type === 'willow') {
          const ang = -Math.PI * 0.965 + r() * Math.PI * 0.93;
          const rad = 0.52 + r() * 0.48;
          vx = Math.cos(ang) * radius * k * rad;
          vy = Math.sin(ang) * radius * k * rad - 8;
        } else {
          const ang = r() * TAU;
          const floor = type === 'chrysanthemum' ? 0.6 : type === 'peony' ? 0.4 : 0.26;
          const rad = floor + Math.sqrt(r()) * (1 - floor);
          vx = Math.cos(ang) * radius * k * rad;
          vy = Math.sin(ang) * radius * k * rad;
        }

        particles.push({
          vx,
          vy,
          drag: k,
          g: gravity * (0.88 + r() * 0.24),
          life,
          width: w,
          tail,
          dot,
          color: c,
          colorCss: rgbCss(c),
          delay,
          flick: cfg.flick * (0.6 + r() * 0.8),
          flickRate: 7 + r() * 24,
          flickPhase: r() * TAU,
          alpha: (opts.alpha == null ? 1 : opts.alpha) * (0.8 + r() * 0.2)
        });
      }

      let life = 0;
      for (const p of particles) life = Math.max(life, p.life + p.delay);
      const b = {
        t,
        nx,
        ny,
        ox: nx,
        oy: ny,
        type,
        radius,
        particles,
        paletteName,
        glow: GLOW[paletteName] || GLOW.white,
        haloStrength: opts.halo != null ? opts.halo : cfg.halo,
        life: life + 0.12,
        rocket: !!opts.rocket,
        rocketDur: opts.rocketDur || 0.42,
        fromNx: opts.fromNx != null ? opts.fromNx : clamp(nx + (r() - 0.5) * 0.055, 0.035, 0.965),
        fromNy: opts.fromNy != null ? opts.fromNy : 0.94,
        sound: opts.sound !== false,
        soundStrength: opts.soundStrength || clamp(radius / 220, 0.42, 1.05),
        alphaScale: opts.alphaScale == null ? 1 : opts.alphaScale
      };
      return b;
    }

    function addShow(t, x, y, type, pal, radius, opts) {
      const b = makeBurst(t, x / DESIGN_W, y / DESIGN_H, type, pal, radius, opts || {});
      if (opts && opts.rocket && opts.fromX != null) b.fromNx = opts.fromX / DESIGN_W;
      showBursts.push(b);
      return b;
    }

    // —— 把四个字的祝福写成夜空中的金箔文字烟花
    function sampleTextPoints(text) {
      if (textPointCache.has(text)) return textPointCache.get(text);
      const off = document.createElement('canvas');
      off.width = 680;
      off.height = 200;
      const c = off.getContext('2d', { willReadFrequently: true });
      c.font = '800 126px "Microsoft YaHei", "SimHei", "Noto Sans SC", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = '#fff';
      const chars = Array.from(text);
      for (let i = 0; i < chars.length; i++) {
        c.fillText(chars[i], 340 + (i - (chars.length - 1) / 2) * 152, 100);
      }
      const pixels = c.getImageData(0, 0, 680, 200).data;
      const raw = [];
      for (let y = 0; y < 200; y += 2) {
        for (let x = 0; x < 680; x += 2) {
          if (pixels[(y * 680 + x) * 4 + 3] > 120) raw.push([x - 340, y - 100]);
        }
      }
      const r = rng(7701 + text.length * 913 + text.charCodeAt(0) * 17);
      for (let i = raw.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        const tmp = raw[i];
        raw[i] = raw[j];
        raw[j] = tmp;
      }
      const maxX = Math.max(1, raw.reduce((m, p) => Math.max(m, Math.abs(p[0])), 0));
      const fit = 184 / maxX;
      const count = Math.min(raw.length, 760);
      const points = raw.slice(0, count).map((p, i) => ({
        x: p[0] * fit + (r() - 0.5) * 0.8,
        y: p[1] * fit + (r() - 0.5) * 0.8,
        scatter: r(),
        angle: i * 2.399963 + r() * 0.3,
        phase: r() * TAU,
        tone: r()
      }));
      textPointCache.set(text, points);
      return points;
    }

    function makeTextBurst(t, text, nx, ny, opts) {
      opts = opts || {};
      return {
        kind: 'text',
        t,
        nx,
        ny,
        text,
        points: sampleTextPoints(text),
        life: opts.life || 3.25,
        radius: opts.radius || 190,
        palette: opts.palette || 'gold',
        auto: !!opts.auto
      };
    }

    function effectDensity() {
      return state.effects === 'light' ? 0.55 : state.effects === 'standard' ? 0.82 : 1;
    }

    function drawTextBurst(b, T) {
      const age = T - b.t;
      if (age < 0 || age >= b.life) return;
      const cx = b.nx * W;
      const cy = b.ny * H;
      const e = 1 - Math.exp(-5.4 * age);
      const fin = Math.min(1, age / 0.1);
      const fadeOut = 1 - ss(age, b.life - 0.9, b.life);
      const drift = Math.max(0, age - 1.65);
      const textPalette = TEXT_PALETTES[b.palette] || TEXT_PALETTES.gold;

      // 聚字瞬间的一团光晕
      const halo = Math.max(0, 1 - age / 0.62) * 0.46;
      if (halo > 0.005) {
        const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 240 * unit);
        hg.addColorStop(0, 'rgba(' + textPalette.glow + ',' + halo.toFixed(3) + ')');
        hg.addColorStop(0.38, 'rgba(' + textPalette.glow + ',' + (halo * 0.3).toFixed(3) + ')');
        hg.addColorStop(1, 'rgba(' + textPalette.glow + ',0)');
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(cx, cy, 240 * unit, 0, TAU);
        ctx.fill();
      }

      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter';
      const pointLimit = Math.min(b.points.length, Math.ceil(b.points.length * effectDensity()));
      for (let i = 0; i < pointLimit; i++) {
        const p = b.points[i];
        const e2 = Math.max(0, 1 - Math.exp(-5.4 * Math.max(0, age - 0.055)));
        const r0 = b.radius * (0.1 + 0.48 * p.scatter);
        const sx = cx + Math.cos(p.angle) * r0 * unit;
        const sy = cy + Math.sin(p.angle) * r0 * unit * 0.62;
        const tx = cx + p.x * unit;
        const ty = cy + p.y * unit;
        const x = lerp(sx, tx, e) + Math.sin(age * 1.5 + p.phase) * 0.55 * unit * e;
        const y = lerp(sy, ty, e) + drift * (2.6 + 3.0 * p.scatter) * unit;
        const tw = 0.72 + 0.28 * Math.sin(age * (4.5 + p.scatter * 4.5) + p.phase);
        const alpha = clamp(fin * fadeOut * tw * (0.84 + 0.16 * p.tone), 0, 1);
        if (alpha < 0.012) continue;
        const col = textPalette.colors[p.tone > 0.74 ? 2 : p.tone > 0.38 ? 1 : 0];

        if (age < 0.9) {
          const px = lerp(sx, tx, e2);
          const py = lerp(sy, ty, e2) + drift * (2.6 + 3.0 * p.scatter) * unit;
          ctx.globalAlpha = alpha * 0.42;
          ctx.strokeStyle = textPalette.colors[1];
          ctx.lineWidth = Math.max(0.65, 1.05 * unit);
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(x, y);
          ctx.stroke();
        }

        // 细小的柔光 + 白热金屑字形
        ctx.globalAlpha = alpha * 0.23;
        ctx.fillStyle = 'rgb(' + textPalette.glow + ')';
        ctx.beginPath();
        ctx.arc(x, y, Math.max(2.0, 3.4 * unit), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.95, (1.32 + p.tone * 0.52) * unit), 0, TAU);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function scheduleFortuneText(text, at, paletteName) {
      // 自选/福签文字烟花与自动彩蛋避开同一时刻，防止两句叠在一起
      autoTextBursts = autoTextBursts.filter((item) => Math.abs(item.t - at) >= 4.0);
      const b = makeTextBurst(at, text, 0.5, 0.31, { life: 3.15, radius: 184, palette: paletteName || 'gold' });
      userTextBursts.push(b);
      if (userTextBursts.length > 10) userTextBursts.shift();
      return b;
    }

    function buildShow() {
      showBursts = [];
      autoTextBursts = [];
      userTextBursts = [];
      seedCounter = 1;

      // —— 开场：11.47s（相对 10.47s）后的第一枚白色小牡丹
      addShow(10.50, 556, 296, 'peony', 'white', 104, { count: 52, drag: 2.7, life: [1.05, 1.55], thick: 0.86, rocket: true, rocketDur: 0.34, alpha: 0.96 });

      // —— 视频 12.00s 附近：左侧粉色点环 + 右侧蓝、粉、白三连
      addShow(10.78, 180, 222, 'ring', 'pink', 108, { count: 72, life: [1.8, 2.3] });
      addShow(10.82, 759, 281, 'chrysanthemum', 'blue', 155, { count: 68, life: [1.5, 1.95] });
      addShow(10.89, 867, 187, 'peony', 'pink', 74, { count: 50, life: [1.15, 1.55], thick: 1.18 });
      addShow(10.86, 742, 354, 'peony', 'white', 48, { count: 32, life: [0.9, 1.25], thick: 0.9 });

      // —— 视频 12.25s 附近：巨型蓝白菊弹与粉白副弹
      addShow(11.12, 715, 262, 'chrysanthemum', 'blue', 226, { count: 118, life: [1.7, 2.25], thick: 1.02 });
      addShow(11.20, 592, 369, 'peony', 'pink', 88, { count: 56, life: [1.2, 1.6], thick: 1.28 });
      addShow(11.24, 861, 145, 'peony', 'white', 48, { count: 30, life: [0.95, 1.3] });
      addShow(11.32, 560, 293, 'peony', 'violet', 148, { count: 62, life: [1.2, 1.7], thick: 1.0 });
      addShow(11.37, 662, 302, 'chrysanthemum', 'pink', 185, { count: 88, life: [1.4, 1.9], thick: 1.0 });

      // —— 视频 12.50s 附近：左下巨菊与大牡丹
      addShow(11.44, 130, 392, 'chrysanthemum', 'blue', 246, { count: 126, life: [1.8, 2.3], thick: 0.95 });
      addShow(11.50, 190, 215, 'chrysanthemum', 'white', 90, { count: 42, life: [1.3, 1.8] });

      // —— 视频 12.75s 附近：蓝色大菊、金色棕榈、粉色小环
      addShow(11.64, 334, 198, 'chrysanthemum', 'blue', 165, { count: 84, life: [1.55, 2.05] });
      addShow(11.67, 482, 108, 'ring', 'pink', 74, { count: 50, life: [1.7, 2.1] });
      addShow(11.70, 863, 148, 'palm', 'gold', 158, { count: 27 });
      addShow(11.72, 931, 309, 'peony', 'pink', 43, { count: 32 });
      addShow(11.77, 330, 392, 'willow', 'gold', 195, { count: 54 });
      addShow(11.86, 570, 370, 'peony', 'violet', 66, { count: 40 });

      // —— 视频 13.00s 附近：左上巨菊满开、右侧金棕榈
      addShow(11.98, 330, 198, 'chrysanthemum', 'blue', 255, { count: 132, life: [1.8, 2.4], thick: 1.0 });
      addShow(12.01, 455, 340, 'peony', 'pink', 78, { count: 52, thick: 1.3 });
      addShow(12.04, 571, 204, 'peony', 'white', 42, { count: 28 });
      addShow(12.02, 907, 127, 'palm', 'gold', 160, { count: 24 });
      addShow(12.04, 958, 282, 'ring', 'pink', 94, { count: 58 });

      // —— 视频 13.25s 附近：粉色双菊、金棕榈扇面
      addShow(12.24, 535, 264, 'chrysanthemum', 'pink', 126, { count: 72, life: [1.6, 2.05], thick: 1.22 });
      addShow(12.28, 620, 186, 'chrysanthemum', 'pink', 96, { count: 50, life: [1.4, 1.9], thick: 1.18 });
      addShow(12.24, 400, 420, 'palm', 'gold', 248, { count: 20, life: [1.9, 2.5] });
      addShow(12.27, 845, 340, 'palm', 'gold', 242, { count: 22, life: [1.9, 2.5] });
      addShow(12.30, 976, 212, 'willow', 'gold', 190, { count: 30 });
      addShow(12.36, 700, 92, 'peony', 'white', 45, { count: 26 });

      // —— 视频 13.50s 附近：粉牡丹、金棕榈
      addShow(12.50, 568, 286, 'peony', 'pink', 95, { count: 48, thick: 1.2 });
      addShow(12.51, 1000, 65, 'peony', 'pink', 72, { count: 40 });
      addShow(12.48, 430, 438, 'palm', 'gold', 255, { count: 20, life: [1.9, 2.5] });
      addShow(12.53, 900, 348, 'palm', 'gold', 250, { count: 22, life: [1.9, 2.5] });
      addShow(12.56, 760, 262, 'peony', 'blue', 58, { count: 34 });

      // —— 视频 13.75s 附近：左下蓝色巨菊、金色棕榈
      addShow(12.73, 145, 388, 'chrysanthemum', 'blue', 240, { count: 82, life: [1.8, 2.3], thick: 0.95 });
      addShow(12.74, 875, 150, 'palm', 'gold', 165, { count: 18 });
      addShow(12.78, 482, 110, 'ring', 'pink', 68, { count: 42 });
      addShow(12.81, 934, 313, 'peony', 'pink', 37, { count: 26 });
      addShow(12.85, 575, 366, 'peony', 'violet', 44, { count: 28 });

      // —— 视频 14.00s 附近：蓝白巨菊与金色弧线
      addShow(12.88, 322, 198, 'chrysanthemum', 'blue', 260, { count: 90, life: [0.4, 0.5], thick: 1.0, drag: 7.0 });
      addShow(13.02, 456, 341, 'peony', 'pink', 60, { count: 36, thick: 1.25 });
      addShow(12.99, 573, 205, 'peony', 'white', 38, { count: 24 });
      addShow(13.00, 900, 125, 'palm', 'gold', 178, { count: 18 });
      addShow(13.02, 958, 282, 'ring', 'pink', 82, { count: 44 });
      addShow(13.06, 575, 385, 'willow', 'gold', 200, { count: 32 });

      // —— 视频 14.25s 附近：长曝光金色弧线铺开，留出夜的呼吸
      addShow(13.22, 284, 382, 'palm', 'gold', 255, { count: 20, life: [1.45, 1.85] });
      addShow(13.25, 820, 366, 'palm', 'gold', 255, { count: 20, life: [1.45, 1.85] });
      addShow(13.26, 334, 246, 'peony', 'pink', 37, { count: 26 });

      // —— 视频 14.50s 附近：左右金色喷泉与白色菊弹
      addShow(13.48, 840, 345, 'palm', 'gold', 260, { count: 22, life: [1.45, 1.85] });
      addShow(13.48, 862, 177, 'chrysanthemum', 'white', 112, { count: 42, life: [1.3, 1.65] });

      // —— 视频 14.75s 附近：蓝白菊、粉色菊与垂柳金雨
      addShow(13.69, 840, 167, 'chrysanthemum', 'blue', 166, { count: 70, life: [1.85, 2.3] });
      addShow(13.72, 517, 265, 'chrysanthemum', 'pink', 120, { count: 62, life: [1.65, 2.1], thick: 1.2 });
      addShow(13.70, 205, 390, 'palm', 'gold', 235, { count: 20, life: [1.9, 2.5] });

      // —— 视频 15.00s 的终章：一朵铺满屏幕的胭脂红大菊
      addShow(13.86, 520, 278, 'chrysanthemum', 'pink', 330, { count: 116, life: [1.6, 2.05], thick: 1.15, drag: 7.2 });
      addShow(14.02, 140, 340, 'peony', 'pink', 70, { count: 40 });
      addShow(14.00, 490, 415, 'palm', 'gold', 260, { count: 22, life: [1.9, 2.5] });
      addShow(14.03, 798, 176, 'peony', 'white', 52, { count: 30 });
      addShow(14.06, 952, 308, 'palm', 'gold', 225, { count: 20, life: [1.9, 2.5] });

      // —— 14 秒之后：自由烟花漫游，永不停歇
      extras = [];
      const eTypes = ['chrysanthemum', 'palm', 'peony', 'willow', 'ring', 'palm', 'chrysanthemum', 'peony'];
      const ePals = ['blue', 'gold', 'pink', 'white', 'violet', 'gold', 'pink', 'blue'];
      // 预排约八分钟的自动续放；之后夜空仍有雨丝、星点与可点击的手动烟花
      for (let k = 0; k < 720; k++) {
        const rr = rng(4400 + k * 31);
        const t = 14.34 + k * 0.68;
        const type = eTypes[k % eTypes.length];
        const pal = ePals[k % ePals.length];
        const nx = 0.12 + rr() * 0.76;
        const ny = 0.2 + rr() * 0.46;
        const rad = type === 'palm' || type === 'willow' ? 160 + rr() * 85 : 95 + rr() * 125;
        const b = makeBurst(t, nx, ny, type, pal, rad, {
          seed: 4400 + k * 31,
          count: type === 'palm' ? 26 : type === 'chrysanthemum' ? 90 : 60,
          rocket: k % 3 === 0,
          rocketDur: 0.42,
          sound: k % 2 === 0,
          soundStrength: 0.75
        });
        extras.push(b);
      }

      // —— 羊年限定彩蛋：14 秒后，一句句四字吉语被写成金箔烟花
      const goatLines = ['羊年大吉', '三羊开泰', '喜气洋洋', '岁岁安羊', '福气洋洋'];
      for (let k = 0; k < 14; k++) {
        autoTextBursts.push(makeTextBurst(14.5 + k * 5.25, goatLines[k % goatLines.length], 0.5, 0.3, {
          life: 3.3,
          radius: 190,
          auto: true
        }));
      }
    }

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      unit = Math.min(W / DESIGN_W, H / DESIGN_H);

      const r = rng(2027);
      stars = [];
      for (let i = 0; i < 120; i++) {
        stars.push({
          x: r(),
          y: r() * 0.9,
          rad: 0.45 + r() * 1.05,
          base: 0.17 + r() * 0.42,
          speed: 1.2 + r() * 2.6,
          phase: r() * TAU,
          warm: r() < 0.28
        });
      }
      rain = [];
      for (let i = 0; i < 84; i++) {
        rain.push({
          x: r(),
          y: r(),
          len: 0.35 + r() * 0.85,
          speed: 0.22 + r() * 0.3,
          phase: r() * TAU,
          slope: (r() - 0.5) * 0.013,
          alpha: 0.2 + r() * 0.34,
          width: 0.75 + r() * 0.9,
          flick: 2 + r() * 6
        });
      }
    }

    function drawStars(T, fade) {
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const tw = 0.5 + 0.5 * Math.sin(T * s.speed + s.phase);
        const a = fade * s.base * (0.3 + 0.7 * tw);
        if (a < 0.015) continue;
        ctx.fillStyle = s.warm ? 'rgba(255,240,218,' + a.toFixed(3) + ')' : 'rgba(209,222,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x * W, s.y * H, s.rad * dpr * 0.55, 0, TAU);
        ctx.fill();
      }
    }

    function drawRain(T) {
      const rainIn = ss(T, 11.95, 12.85) * (1 - 0.48 * ss(T, 14.25, 15.4));
      if (rainIn <= 0.001) return;
      for (let i = 0; i < rain.length; i++) {
        const p = rain[i];
        const y = (((p.y + T * p.speed) % 1.13) - 0.075) * H;
        const x = (p.x + Math.sin(T * 0.45 + p.phase) * 0.012) * W;
        const tw = 0.55 + 0.45 * Math.sin(T * p.flick + p.phase);
        const a = rainIn * p.alpha * tw;
        if (a < 0.02) continue;
        ctx.strokeStyle = 'rgba(255,220,166,' + a.toFixed(3) + ')';
        ctx.lineWidth = Math.max(0.6, p.width * unit * 0.85);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + p.slope * H, y + p.len * H * 0.15);
        ctx.stroke();
      }
    }

    function drawRocket(b, T) {
      const pre = b.rocketDur;
      const u = (T - (b.t - pre)) / pre;
      if (u <= 0 || u >= 1) return;
      const x0 = b.fromNx * W;
      const y0 = b.fromNy * H;
      const x1 = b.ox * W;
      const y1 = b.oy * H;
      const e = 1 - Math.pow(1 - u, 1.55);
      const x = lerp(x0, x1, e);
      const y = lerp(y0, y1, e);
      const u2 = Math.max(0, u - 0.11);
      const e2 = 1 - Math.pow(1 - u2, 1.55);
      const px = lerp(x0, x1, e2);
      const py = lerp(y0, y1, e2);
      const a = Math.min(1, u * 5) * (1 - ss(u, 0.88, 1));
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(255,213,151,0.72)';
      ctx.lineWidth = Math.max(1, 1.25 * unit);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,246,225,0.96)';
      ctx.beginPath();
      ctx.arc(x, y, Math.max(1, 1.35 * unit), 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawBurst(b, T) {
      const age = T - b.t;
      if (age < 0 || age >= b.life) return;
      const ox = b.ox * W;
      const oy = b.oy * H;
      // 后半场用更淡的亮度留出夜空，呼应参考片的长曝光层次
      const globalA = b.alphaScale * (1 - 0.16 * ss(T, 12.08, 12.8));

      // 中心闪光 / 烟团
      if (age < 0.42) {
        const u = age / 0.42;
        const halo = Math.pow(1 - u, 2.0) * b.haloStrength * 0.55 * globalA;
        if (halo > 0.004) {
          const rr = Math.max(12, b.radius * unit * (0.36 + u * 0.85));
          const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, rr);
          const c = b.glow;
          g.addColorStop(0, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + halo.toFixed(3) + ')');
          g.addColorStop(0.32, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (halo * 0.36).toFixed(3) + ')');
          g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(ox, oy, rr, 0, TAU);
          ctx.fill();
        }
      }

      ctx.lineCap = 'round';
      ctx.globalCompositeOperation = 'lighter';
      const particleLimit = Math.min(b.particles.length, Math.ceil(b.particles.length * effectDensity()));
      for (let i = 0; i < particleLimit; i++) {
        const p = b.particles[i];
        const a = age - p.delay;
        if (a <= 0 || a >= p.life) continue;
        const k = p.drag;
        const ds = (1 - Math.exp(-k * a)) / k;
        const x = ox + p.vx * unit * ds;
        const y = oy + p.vy * unit * ds + 0.5 * p.g * unit * a * a;
        const fade = Math.pow(1 - a / p.life, 1.36);
        const fin = Math.min(1, a / 0.022);
        const tw = 1 - p.flick * (0.5 - 0.5 * Math.sin(a * p.flickRate + p.flickPhase));
        const alpha = clamp(fade * fin * tw * p.alpha * globalA, 0, 1);
        if (alpha < 0.012) continue;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.colorCss;
        if (p.dot) {
          const rr = Math.max(0.8, p.width * unit * 0.64);
          ctx.beginPath();
          ctx.arc(x, y, rr, 0, TAU);
          ctx.fill();
        } else {
          const at = Math.max(0, a - p.tail);
          const dst = (1 - Math.exp(-k * at)) / k;
          const x2 = ox + p.vx * unit * dst;
          const y2 = oy + p.vy * unit * dst + 0.5 * p.g * unit * at * at;
          ctx.strokeStyle = p.colorCss;
          ctx.lineWidth = Math.max(0.68, p.width * unit * (0.68 + 0.32 * fade));
          ctx.beginPath();
          ctx.moveTo(x2, y2);
          ctx.lineTo(x, y);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.55, p.width * unit * (b.type === 'palm' || b.type === 'willow' ? 0.6 : 0.48)), 0, TAU);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    function allBursts() {
      // show 与 extras 都按时间追加，直接拼接即可
      return showBursts.concat(extras, userBursts, autoTextBursts, userTextBursts);
    }

    function draw(T, active) {
      if (!ctx || !W) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!active || T < 10.35) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const fade = ss(T, 10.35, 10.58);
      const skyFade = ss(T, 10.45, 11.5);

      ctx.globalCompositeOperation = 'lighter';
      drawStars(T, skyFade);
      drawRain(T);
      ctx.globalCompositeOperation = 'lighter';

      const list = allBursts();
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        if (b.kind === 'text') {
          if (b.auto && state.autoText === false) continue;
          if (T >= b.t && T <= b.t + b.life) drawTextBurst(b, T);
          continue;
        }
        if (T < b.t - (b.rocket ? b.rocketDur : 0) || T > b.t + b.life) continue;
        if (T < b.t) {
          if (b.rocket) drawRocket(b, T);
        } else {
          drawBurst(b, T);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    function spawnUser(nx, ny, T, clickIndex) {
      // —— 用小块闪光即时回应点击
      const spark = makeBurst(T, nx, ny, 'spark', clickIndex % 2 ? 'gold' : 'white', 42, {
        count: 24,
        seed: 800 + clickIndex * 17,
        sound: false,
        lifeMul: 1.6,
        alpha: 0.95
      });
      userBursts.push(spark);

      const paletteSeq = ['pink', 'blue', 'gold', 'violet', 'white'];
      const pal = paletteSeq[clickIndex % paletteSeq.length];
      const typeSeq = ['peony', 'chrysanthemum', 'palm', 'chrysanthemum', 'ring', 'peony', 'willow'];
      const type = typeSeq[clickIndex % typeSeq.length];
      const rr = rng(9000 + clickIndex * 37);
      const radius = type === 'palm' || type === 'willow' ? 125 + rr() * 75 : 84 + rr() * 62;
      const b = makeBurst(T + 0.27, nx, ny, type, pal, radius, {
        seed: 9000 + clickIndex * 37,
        count: type === 'palm' ? 26 : type === 'chrysanthemum' ? 72 : 54,
        rocket: true,
        rocketDur: 0.27,
        fromNx: clamp(nx + (rr() - 0.5) * 0.04, 0.04, 0.96),
        fromNy: 0.97,
        sound: false
      });
      userBursts.push(b);
      // 控制数组规模
      if (userBursts.length > 120) userBursts.splice(0, userBursts.length - 120);
    }

    function clearUser() {
      userBursts = [];
      userTextBursts = [];
    }

    function init() {
      resize();
      buildShow();
    }

    function soundCrossings(prev, next, callback) {
      if (next - prev > 0.25) return;
      for (let i = 0; i < showBursts.length; i++) {
        const b = showBursts[i];
        if (b.t > prev && b.t <= next && b.sound) callback(b);
      }
      const cutoff = Math.min(next, 16.5);
      for (let i = 0; i < extras.length; i++) {
        const b = extras[i];
        if (b.t > next) break;
        if (b.t > prev && b.t <= cutoff && b.sound) callback(b);
      }
    }

    return { init, resize, draw, spawnUser, clearUser, soundCrossings, scheduleFortuneText };
  })();

  /* ------------------------------------------------------------------ */
  /* 四时画境：整页背景氛围（极光 / 月夜竹影 / 落日花瓣 / 金尘）          */
  /* ------------------------------------------------------------------ */

  const Atmosphere = (() => {
    const canvas = el.atmosphereCanvas;
    const ctx = canvas.getContext('2d');
    let W = 0;
    let H = 0;
    let dpr = 1;
    let dust = [];
    let stars = [];
    let petals = [];
    let leaves = [];

    function seed() {
      const r = rng(20270117);
      stars = Array.from({ length: 72 }, () => ({
        x: r(), y: r() * 0.86, r: 0.5 + r() * 1.15, phase: r() * TAU, speed: 0.6 + r() * 2.1, warm: r() < 0.3
      }));
      dust = Array.from({ length: 54 }, () => ({
        x: r(), y: r(), size: 0.65 + r() * 1.8, speed: 0.007 + r() * 0.025, phase: r() * TAU, drift: r() * TAU
      }));
      petals = Array.from({ length: 28 }, () => ({
        x: r(), y: r(), size: 0.75 + r() * 1.55, phase: r() * TAU, speed: 0.016 + r() * 0.034, rot: r() * TAU, drift: r() * TAU
      }));
      leaves = Array.from({ length: 22 }, () => ({
        x: r(), y: r(), size: 0.8 + r() * 1.6, phase: r() * TAU, speed: 0.014 + r() * 0.032, rot: r() * TAU, drift: r() * TAU
      }));
    }

    function resize() {
      W = window.innerWidth;
      H = window.innerHeight;
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
      seed();
    }

    function drawStars(T, alpha) {
      for (const s of stars) {
        const tw = 0.5 + 0.5 * Math.sin(T * s.speed + s.phase);
        const a = alpha * (0.2 + 0.55 * tw);
        if (a < 0.02) continue;
        ctx.fillStyle = s.warm ? 'rgba(255,239,214,' + a.toFixed(3) + ')' : 'rgba(195,230,255,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(s.x * W, s.y * H, s.r * 0.8, 0, TAU);
        ctx.fill();
      }
    }

    function drawCrimson(T) {
      ctx.globalCompositeOperation = 'lighter';
      for (const d of dust) {
        const y = (((d.y - T * d.speed) % 1) + 1) % 1;
        const x = ((d.x + Math.sin(T * 0.13 + d.drift) * 0.018) % 1 + 1) % 1;
        const a = 0.035 + 0.085 * (0.5 + 0.5 * Math.sin(T * 0.7 + d.phase));
        ctx.fillStyle = 'rgba(255,205,136,' + a.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(x * W, y * H, d.size, 0, TAU);
        ctx.fill();
      }
    }

    function drawAurora(T) {
      ctx.globalCompositeOperation = 'lighter';
      drawStars(T, 0.72);
      ctx.globalCompositeOperation = 'screen';
      const defs = [
        { base: 0.19, amp: 0.065, thick: 0.115, speed: 0.21, phase: 0.2, c1: '54,238,186', c2: '89,204,255', c3: '141,111,255' },
        { base: 0.31, amp: 0.052, thick: 0.09, speed: 0.17, phase: 2.1, c1: '63,220,242', c2: '102,166,255', c3: '167,122,255' },
        { base: 0.105, amp: 0.04, thick: 0.08, speed: 0.25, phase: 4.3, c1: '69,248,187', c2: '80,226,255', c3: '122,139,255' }
      ];
      for (const d of defs) {
        const topAt = (x) => H * (
          d.base +
          Math.sin((x / W) * 4.1 + T * d.speed + d.phase) * d.amp +
          Math.sin((x / W) * 9.3 - T * 0.14 + d.phase * 2) * d.amp * 0.32
        );
        const bottomAt = (x) => topAt(x) + H * d.thick * (0.82 + 0.18 * Math.sin((x / W) * 3.4 + T * 0.16 + d.phase));
        const grad = ctx.createLinearGradient(0, H * (d.base - d.amp * 1.4), 0, H * (d.base + d.thick + d.amp));
        grad.addColorStop(0, 'rgba(' + d.c1 + ',0)');
        grad.addColorStop(0.25, 'rgba(' + d.c1 + ',0.17)');
        grad.addColorStop(0.52, 'rgba(' + d.c2 + ',0.14)');
        grad.addColorStop(0.82, 'rgba(' + d.c3 + ',0.075)');
        grad.addColorStop(1, 'rgba(' + d.c3 + ',0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        for (let x = -40; x <= W + 40; x += 34) {
          const y = topAt(x);
          if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        for (let x = W + 40; x >= -40; x -= 34) ctx.lineTo(x, bottomAt(x));
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'lighter';
    }

    function drawJade(T) {
      const mx = W * 0.79;
      const my = H * 0.22;
      const mr = Math.min(W, H) * 0.105;
      let g = ctx.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 3.3);
      g.addColorStop(0, 'rgba(200,242,205,0.23)');
      g.addColorStop(0.36, 'rgba(138,218,177,0.08)');
      g.addColorStop(1, 'rgba(138,218,177,0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(mx, my, mr * 3.3, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(223,245,206,0.66)';
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(100,156,126,0.13)';
      ctx.beginPath();
      ctx.arc(mx - mr * 0.26, my + mr * 0.16, mr * 0.22, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(mx + mr * 0.3, my - mr * 0.28, mr * 0.16, 0, TAU);
      ctx.fill();
      drawStars(T, 0.52);

      // 青雾
      ctx.globalCompositeOperation = 'screen';
      const mists = [[0.18, 0.79, 0.35, 0.09, 0.14], [0.7, 0.87, 0.42, 0.1, 0.11], [0.5, 0.62, 0.27, 0.07, 0.08]];
      for (const [cx, cy, rx, ry, alpha] of mists) {
        const x = (cx + Math.sin(T * 0.035 + cx * 10) * 0.035) * W;
        ctx.save();
        ctx.translate(x, cy * H);
        ctx.scale(1, ry / rx);
        const mg = ctx.createRadialGradient(0, 0, 0, 0, 0, rx * W);
        mg.addColorStop(0, 'rgba(170,227,188,' + alpha + ')');
        mg.addColorStop(0.55, 'rgba(133,208,167,' + (alpha * 0.45) + ')');
        mg.addColorStop(1, 'rgba(104,190,153,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(0, 0, rx * W, 0, TAU);
        ctx.fill();
        ctx.restore();
      }

      // 竹叶
      ctx.globalCompositeOperation = 'source-over';
      for (const l of leaves) {
        const y = (((l.y + T * l.speed) % 1.16) - 0.08) * H;
        const x = (((l.x + Math.sin(T * 0.13 + l.drift) * 0.035) % 1) + 1) % 1 * W;
        const rot = l.rot + Math.sin(T * 0.37 + l.phase) * 0.8 + T * 0.055;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = 'rgba(161,227,155,' + (0.12 + 0.1 * Math.sin(T * 0.5 + l.phase)).toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(0, 0, 8.2 * l.size, 2.15 * l.size, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawRose(T) {
      const sx = W * 0.71;
      const sy = H * 0.83;
      const sr = Math.min(W, H) * 0.36;
      ctx.globalCompositeOperation = 'screen';
      let g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      g.addColorStop(0, 'rgba(255,181,108,0.3)');
      g.addColorStop(0.25, 'rgba(255,138,102,0.18)');
      g.addColorStop(0.55, 'rgba(231,83,111,0.08)');
      g.addColorStop(1, 'rgba(111,27,72,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();
      // 落日
      g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr * 0.34);
      g.addColorStop(0, 'rgba(255,237,182,0.44)');
      g.addColorStop(0.5, 'rgba(255,188,123,0.25)');
      g.addColorStop(1, 'rgba(255,134,107,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, sr * 0.34, 0, TAU);
      ctx.fill();
      drawStars(T, 0.42);
      // 花瓣
      ctx.globalCompositeOperation = 'source-over';
      for (const p of petals) {
        const y = (((p.y + T * p.speed) % 1.16) - 0.08) * H;
        const x = (((p.x - T * p.speed * 0.23 + Math.sin(T * 0.17 + p.drift) * 0.03) % 1) + 1) % 1 * W;
        const rot = p.rot + Math.sin(T * 0.43 + p.phase) * 0.9 + T * 0.09;
        const alpha = 0.16 + 0.1 * (0.5 + 0.5 * Math.sin(T * 0.62 + p.phase));
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.fillStyle = p.phase > 3.14 ? 'rgba(255,200,152,' + alpha.toFixed(3) + ')' : 'rgba(255,142,173,' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.8 * p.size, 2.9 * p.size, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function draw(T) {
      if (!ctx || !W) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1;
      if (state.theme === 'aurora') drawAurora(T);
      else if (state.theme === 'jade') drawJade(T);
      else if (state.theme === 'rose') drawRose(T);
      else drawCrimson(T);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    return { resize, draw };
  })();

  /* ------------------------------------------------------------------ */
  /* 小羊轨迹                                                           */
  /* ------------------------------------------------------------------ */

  const LAMB_X = [[0, 295], [0.5, 306], [1.0, 332], [1.5, 423], [2.0, 500], [2.5, 582], [3.0, 635], [3.5, 676]];
  const LAMB_TOP = [[0, 243], [0.5, 242], [1.0, 243], [1.5, 245], [2.0, 254], [2.5, 274], [3.0, 290], [3.5, 310]];
  const LAMB_SCALE = [[0, 1], [1.5, 1.015], [2.5, 1.04], [3.5, 1.08]];
  const SUN_DX = [[0, 0], [0.5, -10], [1, -25], [1.5, -100], [2, -155], [2.5, -208], [3, -234], [3.5, -257]];
  const SUN_DY = [[0, 0], [1, -1], [2, -8], [3, -17], [3.5, -18]];
  const MOON_DX = [[0, 0], [0.5, -8], [1, -8], [1.5, 30], [2, 130], [2.5, 190], [3, 250], [3.5, 282]];
  const MOON_DY = [[0, 0], [2, 3], [3.5, 4]];
  const ROAD_ROT = [[0, -17.6], [0.5, -17], [1, -14.5], [1.5, -10], [2, -5.5], [2.5, -2.4], [3, -0.5], [3.5, 0]];
  const ROAD_SX = [[0, 0.68], [0.5, 0.70], [1, 0.77], [1.5, 0.84], [2, 0.90], [2.5, 0.96], [3, 0.985], [3.5, 1]];
  const JUMP_X = [[3.5, 676], [3.62, 715], [3.74, 708], [3.84, 590], [3.93, 372], [4.0, 282]];
  const JUMP_TOP = [[3.5, 310], [3.62, 265], [3.74, 230], [3.84, 206], [3.93, 225], [4.0, 245]];
  const JUMP_SCALE = [[3.5, 1.08], [3.74, 1.20], [3.84, 1.25], [3.93, 1.09], [4.0, 1.035]];

  function computeHero(T, active) {
    if (!active) T = 0;

    if (T <= 3.5) {
      const cx = spline(LAMB_X, T);
      const top = spline(LAMB_TOP, T);
      const s = spline(LAMB_SCALE, T);
      const walk = ss(T, 0.02, 0.32) * (1 - ss(T, 3.28, 3.5));
      return {
        cx,
        top,
        s,
        op: 1,
        rot: Math.sin(T * 11.5) * 1.9 * walk,
        bob: Math.sin(T * 11.5) * 1.3 * walk
      };
    }

    if (T < 4.0) {
      const cx = spline(JUMP_X, T);
      const top = spline(JUMP_TOP, T);
      const s = spline(JUMP_SCALE, T);
      const k = ss(T, 3.5, 3.62) * (1 - ss(T, 3.84, 3.98));
      return {
        cx,
        top,
        s,
        op: 1,
        rot: Math.sin((T - 3.5) * 17) * 11 * k,
        bob: 0
      };
    }

    if (T < 5.6) {
      const p = ss(T, 4.15, 5.05);
      const drift = ss(T, 5.05, 5.35);
      const cx = 280 + 580 * p + 28 * drift;
      const bob = Math.sin(T * 6.1) * 1.5;
      const op = 1 - ss(T, 5.13, 5.52);
      const rot = Math.sin(T * 5.1) * 2.2 * (1 - ss(T, 5.05, 5.35)) * 0.72;
      return { cx, top: 244, s: 1.035, op, rot, bob };
    }

    return null;
  }

  function renderHero(T, active) {
    heroAnchor = computeHero(T, active);
    if (!heroAnchor) {
      el.heroLamb.style.display = 'none';
      return;
    }
    const h = heroAnchor;
    el.heroLamb.style.display = 'block';
    const left = h.cx - 49 * h.s;
    const top = h.top - 10 * h.s;
    el.heroLamb.style.transform = 'translate(' + left.toFixed(2) + 'px,' + top.toFixed(2) + 'px) scale(' + h.s.toFixed(4) + ')';
    el.heroLamb.style.opacity = h.op.toFixed(3);
    el.heroLambImg.style.transform = 'translateY(' + h.bob.toFixed(2) + 'px) rotate(' + h.rot.toFixed(2) + 'deg)';
  }

  /* ------------------------------------------------------------------ */
  /* 逐场景渲染                                                         */
  /* ------------------------------------------------------------------ */

  function renderTravel(t, active) {
    let alpha = 1;
    if (active) alpha = 1 - ss(t, 3.48, 3.86);
    if (!active) t = 0;
    const visible = alpha > 0.002;
    el.travelScene.style.display = visible ? 'block' : 'none';
    el.travelScene.style.opacity = alpha.toFixed(3);
    if (!visible) return;

    const tt = clamp(t, 0, 3.5);
    const rot = spline(ROAD_ROT, tt);
    const sx = spline(ROAD_SX, tt);
    el.road.style.transform = 'rotate(' + rot.toFixed(2) + 'deg) scaleX(' + sx.toFixed(4) + ')';

    const sunDx = spline(SUN_DX, tt);
    const sunDy = spline(SUN_DY, tt);
    el.sun.style.transform = 'translate(' + sunDx.toFixed(1) + 'px,' + sunDy.toFixed(1) + 'px)';
    el.sun.style.opacity = (0.95 - 0.22 * ss(tt, 0, 3.5)).toFixed(3);

    const moonDx = spline(MOON_DX, tt);
    const moonDy = spline(MOON_DY, tt);
    el.moon.style.transform = 'translate(' + moonDx.toFixed(1) + 'px,' + moonDy.toFixed(1) + 'px)';
    el.moon.style.opacity = (0.92 - 0.2 * ss(tt, 0, 3.5)).toFixed(3);
  }

  function renderBlessing(t, active) {
    const show = active && t >= 3.9 && t < 8.58;
    el.blessingScene.style.display = show ? 'block' : 'none';
    if (!show) return;

    // 8.2s 左右：字阵先微微震颤、泛白，再碎成金屑
    const jitter = ss(t, 8.1, 8.2) * (1 - ss(t, 8.28, 8.42));
    const jx = Math.sin(t * 241) * 2.6 * jitter;
    const jy = Math.cos(t * 197) * 1.6 * jitter;
    el.blessingScene.style.transform = jitter > 0.001 ? 'translate(' + jx.toFixed(2) + 'px,' + jy.toFixed(2) + 'px)' : 'none';

    const diss = ss(t, 8.13, 8.46);
    el.blessingStage.style.filter = diss > 0.001 ? 'blur(' + (diss * 3.4).toFixed(2) + 'px) brightness(' + (1 + diss * 2.1).toFixed(3) + ')' : 'none';
    el.blessingStage.style.opacity = (1 - ss(t, 8.28, 8.5)).toFixed(3);

    const reveal = ss(t, 4.15, 5.05);
    const move = ss(t, 5.05, 5.36);
    const title = el.blessingTitle;
    title.style.opacity = reveal > 0.001 ? '1' : '0';
    if (reveal <= 0.001) {
      title.style.clipPath = 'inset(0 100% 0 0)';
      title.style.webkitClipPath = 'inset(0 100% 0 0)';
    } else if (reveal >= 0.999) {
      title.style.clipPath = 'none';
      title.style.webkitClipPath = 'none';
    } else {
      const cut = 'inset(0 ' + ((1 - reveal) * 100).toFixed(2) + '% 0 0)';
      title.style.clipPath = cut;
      title.style.webkitClipPath = cut;
    }
    title.style.transform = 'translate(' + (105 * move).toFixed(2) + 'px,' + (-182 * move).toFixed(2) + 'px) scale(' + (1 - 0.38 * move).toFixed(4) + ')';

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const u = clamp((t - b.appear) / 0.34, 0, 1);
      const e = easeOut(u);
      const node = b.el;
      if (e <= 0.001) {
        node.style.opacity = '0';
        continue;
      }
      node.style.opacity = e.toFixed(3);
      node.style.transform = 'translateY(' + ((1 - e) * 11).toFixed(2) + 'px) scale(' + (0.955 + 0.045 * e).toFixed(4) + ')';
      node.style.filter = e < 0.999 ? 'blur(' + ((1 - e) * 3.2).toFixed(2) + 'px) drop-shadow(0 0 2px rgba(255,190,118,.07))' : 'drop-shadow(0 0 2px rgba(255,190,118,.07))';
    }
  }

  function renderTitle(t, active) {
    const show = active && t >= 8.22 && t < 10.58;
    el.titleScene.style.display = show ? 'block' : 'none';
    if (!show) return;

    const ghost = ss(t, 8.22, 8.28) * (1 - ss(t, 8.35, 8.55)) * 0.25;
    const mainE = easeOut(clamp((t - 8.61) / 0.29, 0, 1));
    const fade = 1 - ss(t, 10.23, 10.52);
    const op = Math.max(ghost, mainE) * fade;
    const scale = lerp(1.115, 1.0, mainE) + (1 - fade) * 0.018 + ghost * 0.008;
    const blur = ghost > mainE ? ghost * 26 : (1 - mainE) * 6.5 + (1 - fade) * 2.4;

    el.mainTitle.style.opacity = op.toFixed(3);
    el.mainTitle.style.transform = 'scale(' + scale.toFixed(4) + ')';
    el.mainTitle.style.filter = 'blur(' + blur.toFixed(2) + 'px) drop-shadow(0 0 8px rgba(255,216,142,.13))';

    const subE = ss(t, 8.94, 9.24);
    el.mainSubtitle.style.opacity = (subE * fade).toFixed(3);
    if (subE <= 0.001) {
      el.mainSubtitle.style.clipPath = 'inset(0 100% 0 0)';
      el.mainSubtitle.style.webkitClipPath = 'inset(0 100% 0 0)';
    } else if (subE >= 0.999) {
      el.mainSubtitle.style.clipPath = 'none';
      el.mainSubtitle.style.webkitClipPath = 'none';
    } else {
      const cut = 'inset(0 ' + ((1 - subE) * 100).toFixed(2) + '% 0 0)';
      el.mainSubtitle.style.clipPath = cut;
      el.mainSubtitle.style.webkitClipPath = cut;
    }

    // 丁未羊年限定落款：在主标题下方轻轻浮出
    const goatE = ss(t, 9.12, 9.5) * fade;
    el.titleGoatOrnament.style.opacity = (goatE * 0.98).toFixed(3);
    el.titleGoatOrnament.style.transform = 'translate(-50%,' + ((1 - goatE) * 5).toFixed(2) + 'px)';
  }

  function renderFlash(t, active) {
    if (!active) {
      el.flash.style.opacity = '0';
      return;
    }
    const flash = ss(t, 8.2, 8.27) * (1 - ss(t, 8.29, 8.58));
    el.flash.style.opacity = (flash * 0.88).toFixed(3);
  }

  function renderSky(t, active) {
    const p = active ? ss(t, 10.36, 11.35) : 0;
    el.skyNavy.style.opacity = p.toFixed(3);
    // 烟花后半程：夜空被硝烟压低亮度，金色棕榈和雨丝更突出
    const dim = active ? 1 - 0.3 * ss(t, 12.6, 14.1) : 1;
    el.skyNavy.style.filter = dim < 0.999 ? 'brightness(' + dim.toFixed(3) + ')' : 'none';
  }

  function renderPhase(ch, active) {
    const id = active ? CHAPTERS[ch].id : 'idle';
    if (state.lastPhase !== id) {
      state.lastPhase = id;
      body.dataset.phase = id;
      for (let i = 0; i < el.chapterItems.length; i++) {
        el.chapterItems[i].classList.toggle('active', i === ch);
      }
    }
    if (!active) return;
    const label = CHAPTERS[ch].name;
    if (state.lastLabel !== label) {
      state.lastLabel = label;
      el.chapterLabel.textContent = label;
    }
  }

  function renderHud(t, active) {
    const progress = clamp(t / DURATION, 0, 1);
    const pct = Math.round(progress * 1000) / 10;
    if (pct !== state.lastProgress) {
      state.lastProgress = pct;
      el.progressFill.style.width = (progress * 100).toFixed(2) + '%';
      el.progressTrack.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
      el.progressTrack.setAttribute('aria-valuetext', Math.round(progress * 100) + '%');
    }

    const showHint = active && t >= 13.72;
    if (showHint !== state.lastHint) {
      state.lastHint = showHint;
      el.tapHint.classList.toggle('show', showHint);
    }
  }

  /* ------------------------------------------------------------------ */
  /* 幕内金屑、转场粒子与金箔纸屑                                       */
  /* ------------------------------------------------------------------ */

  const fxc = el.fxCanvas.getContext('2d');
  const FX_SCALE = 2;

  function star4(x, y, size, alpha) {
    if (alpha < 0.01) return;
    fxc.globalAlpha = alpha;
    fxc.fillStyle = 'rgba(255,225,174,1)';
    fxc.beginPath();
    fxc.arc(x, y, size * 0.27, 0, TAU);
    fxc.fill();
    fxc.fillRect(x - size, y - 0.36, size * 2, 0.72);
    fxc.fillRect(x - 0.36, y - size, 0.72, size * 2);
  }

  function drawStageFx(t, active) {
    fxc.setTransform(1, 0, 0, 1, 0, 0);
    fxc.globalAlpha = 1;
    fxc.globalCompositeOperation = 'source-over';
    fxc.clearRect(0, 0, el.fxCanvas.width, el.fxCanvas.height);
    if (!active) return;

    fxc.setTransform(FX_SCALE, 0, 0, FX_SCALE, 0, 0);
    fxc.globalCompositeOperation = 'lighter';
    const anchor = heroAnchor;

    // 环绕小羊的碎金 & 向后拖出的微光
    if (anchor) {
      const intensity = 0.85 + 0.15 * Math.sin(t * 2.1);
      const sizeScale = anchor.s;
      const bodyY = anchor.top + (63 + anchor.bob) * anchor.s;
      for (let i = 0; i < 12; i++) {
        const ph = t * 1.5 + i * 1.73;
        const rad = (17 + (i % 5) * 7) * sizeScale;
        const x = anchor.cx + Math.cos(ph) * rad * 1.12;
        const y = bodyY + Math.sin(ph * 1.31 + i) * rad * 0.78;
        const tw = 0.28 + 0.42 * (0.5 + 0.5 * Math.sin(t * 5.0 + i * 2.17));
        star4(x, y, (1.1 + (i % 3) * 0.55) * sizeScale, tw * anchor.op * intensity);
      }

      if (t < 3.55) {
        for (let i = 0; i < 12; i++) {
          const hh = computeHero(Math.max(0, t - i * 0.028), true);
          if (!hh) continue;
          const a = (1 - i / 12) * 0.38;
          fxc.globalAlpha = a;
          fxc.fillStyle = 'rgba(255,210,143,1)';
          fxc.beginPath();
          fxc.arc(hh.cx - 18 - i * 0.8, hh.top + 70 * hh.s + hh.bob + Math.sin(i * 2.7) * 3, 1.1 + (i % 2) * 0.5, 0, TAU);
          fxc.fill();
        }
      }
    }

    // 字阵阶段的空气金尘
    if (t > 3.9 && t < 8.16) {
      for (let i = 0; i < 34; i++) {
        const x = (hash(i * 17.31 + 2) * DESIGN_W + Math.sin(t * 0.26 + i) * 27 + DESIGN_W) % DESIGN_W;
        const y = (((hash(i * 7.91 + 5) * DESIGN_H - t * (4 + hash(i * 2.3) * 7)) % DESIGN_H) + DESIGN_H) % DESIGN_H;
        const a = 0.07 + 0.22 * (0.5 + 0.5 * Math.sin(t * 0.92 + i * 1.71));
        fxc.globalAlpha = a;
        fxc.fillStyle = 'rgba(255,217,164,1)';
        fxc.beginPath();
        fxc.arc(x, y, 0.65 + hash(i * 3.7) * 1.0, 0, TAU);
        fxc.fill();
      }
    }

    // 8.2s：字阵碎成 1300 枚金屑，向上飞散
    if (t > 8.05 && t < 8.95) {
      const n = 1300;
      for (let i = 0; i < n; i++) {
        const start = 8.055 + hash(i * 4.1 + 1) * 0.235;
        const life = 0.35 + hash(i * 6.3 + 7) * 0.42;
        const age = t - start;
        if (age <= 0 || age >= life) continue;
        const u = age / life;
        const a = Math.pow(1 - u, 1.45) * (0.42 + 0.58 * hash(i + 9));
        const x0 = hash(i * 13.2 + 9) * DESIGN_W;
        const y0 = hash(i * 5.7 + 2) * DESIGN_H * 0.92;
        const vx = (hash(i * 9.2 + 31) - 0.5) * 310;
        const vy = -28 - hash(i * 7.1 + 55) * 210;
        const x = x0 + vx * age;
        const y = y0 + vy * age + 125 * age * age;
        const size = (0.7 + 2.5 * hash(i * 3.3 + 71)) * (1 - u * 0.38);
        fxc.globalAlpha = a;
        fxc.fillStyle = i % 4 === 0 ? 'rgba(255,245,222,1)' : 'rgba(255,203,122,1)';
        fxc.fillRect(x - size / 2, y - size / 2, size, size * (0.55 + 0.42 * hash(i + 13)));
      }
    }

    // 新春快乐主标题期间：金箔方片缓缓飘落
    if (t > 8.72 && t < 10.55) {
      const fade = ss(t, 8.72, 8.96) * (1 - ss(t, 10.29, 10.55));
      for (let i = 0; i < 58; i++) {
        const speed = 4 + hash(i * 3.1 + 1) * 10;
        const y = ((hash(i * 9.3 + 3) * 650 + t * speed) % 648) - 32;
        const x = (hash(i * 4.3 + 7) * DESIGN_W + Math.sin(t * 0.55 + i * 1.3) * 19 + DESIGN_W) % DESIGN_W;
        const tw = 0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.86);
        const a = fade * (0.12 + 0.34 * hash(i * 8.4 + 4)) * (0.45 + 0.55 * tw);
        if (a < 0.015) continue;
        const sz = 1.0 + hash(i * 2.7 + 8) * 2.4;
        fxc.globalAlpha = a;
        fxc.fillStyle = i % 5 === 0 ? 'rgba(255,250,235,1)' : 'rgba(255,205,130,1)';
        fxc.beginPath();
        fxc.moveTo(x, y - sz);
        fxc.lineTo(x + sz * 0.62, y);
        fxc.lineTo(x, y + sz);
        fxc.lineTo(x - sz * 0.62, y);
        fxc.closePath();
        fxc.fill();
      }
    }

    fxc.globalAlpha = 1;
    fxc.globalCompositeOperation = 'source-over';
  }

  /* ------------------------------------------------------------------ */
  /* 状态同步与总渲染                                                   */
  /* ------------------------------------------------------------------ */

  function syncStateAttrs() {
    body.dataset.started = state.started ? 'true' : 'false';
    body.dataset.playing = state.playing ? 'true' : 'false';
    body.dataset.muted = state.muted ? 'true' : 'false';
    el.hud.inert = !state.started;
    el.hud.setAttribute('aria-hidden', state.started ? 'false' : 'true');
    el.startButton.inert = state.started;
    el.btnFortune.inert = !state.started;
    el.btnFortune.setAttribute('aria-hidden', state.started ? 'false' : 'true');
    el.btnWish.inert = !state.started;
    el.btnWish.setAttribute('aria-hidden', state.started ? 'false' : 'true');
    el.btnPlay.setAttribute('aria-label', state.playing ? '暂停' : '继续');
    el.btnSound.setAttribute('aria-label', state.muted ? '打开声音' : '关闭声音');
    el.btnSound.title = state.muted ? '打开声音' : '关闭声音';
    el.progressTrack.setAttribute('aria-valuemin', '0');
    el.progressTrack.setAttribute('aria-valuemax', '100');
    el.progressTrack.setAttribute('role', 'slider');
  }

  function renderAll() {
    const active = state.started;
    const t = active ? state.time : 0;
    const ch = active ? chapterAt(t) : 0;

    renderTravel(t, active);
    renderHero(t, active);
    renderBlessing(t, active);
    renderTitle(t, active);
    renderFlash(t, active);
    renderSky(t, active);
    renderPhase(ch, active);
    renderHud(t, active);
    renderWishCredit(t, active);

    drawStageFx(t, active);
    Fireworks.draw(t, active);

    if (active && state.playing && t >= 13.72) {
      // 提示由 renderHud 的 class 控制
    }
  }

  /* ------------------------------------------------------------------ */
  /* 控制逻辑                                                           */
  /* ------------------------------------------------------------------ */

  function startAt(t, shouldPlay) {
    if (state.welcomeOpen) closeWelcome(false);
    if (state.profileOpen) closeProfileModal(false);
    if (state.themeOpen) closeThemeModal(false);
    if (state.fortuneOpen) closeFortuneModal(false);
    if (state.wishOpen) closeWishModal(false);
    const target = clamp(t == null ? 0 : t, 0, DURATION);
    state.started = true;
    state.time = target;
    state.playing = shouldPlay !== false;
    state.lastNow = performance.now();
    Fireworks.clearUser();
    state.wishCredits = [];
    armSharedWishIfNeeded();
    state.lastHint = null;
    syncStateAttrs();

    if (state.playing) SoundScape.start();
    else SoundScape.pause();

    renderAll();
    state.dirty = false;
  }

  function pausePlayback() {
    if (!state.started || !state.playing) return;
    state.playing = false;
    state.lastNow = performance.now();
    SoundScape.pause();
    syncStateAttrs();
    renderAll();
    state.dirty = false;
  }

  function resumePlayback() {
    if (!state.started) {
      startAt(0, true);
      return;
    }
    if (state.playing) return;
    state.playing = true;
    state.lastNow = performance.now();
    SoundScape.resume();
    syncStateAttrs();
    renderAll();
    state.dirty = false;
  }

  function togglePlayback() {
    if (!state.started) startAt(0, true);
    else if (state.playing) pausePlayback();
    else resumePlayback();
  }

  function seekTo(t, keepPlaying) {
    if (state.welcomeOpen) closeWelcome(false);
    if (state.profileOpen) closeProfileModal(false);
    if (state.themeOpen) closeThemeModal(false);
    if (state.fortuneOpen) closeFortuneModal(false);
    if (state.wishOpen) closeWishModal(false);
    if (!state.started) {
      startAt(t, keepPlaying !== false);
      return;
    }
    state.time = clamp(t == null ? 0 : t, 0, DURATION);
    state.lastNow = performance.now();
    Fireworks.clearUser();
    state.wishCredits = [];
    armSharedWishIfNeeded();
    state.lastHint = null;
    state.dirty = true;
    if (keepPlaying === false) {
      state.playing = false;
      SoundScape.pause();
    }
    syncStateAttrs();
    renderAll();
    state.dirty = false;
  }

  function replay() {
    if (state.welcomeOpen) closeWelcome(false);
    if (state.profileOpen) closeProfileModal(false);
    if (state.themeOpen) closeThemeModal(false);
    if (state.fortuneOpen) closeFortuneModal(false);
    if (state.wishOpen) closeWishModal(false);
    if (!state.started) {
      startAt(0, true);
      return;
    }
    state.time = 0;
    state.playing = true;
    state.lastNow = performance.now();
    Fireworks.clearUser();
    state.wishCredits = [];
    armSharedWishIfNeeded();
    state.lastHint = null;
    SoundScape.start();
    syncStateAttrs();
    renderAll();
    state.dirty = false;
  }

  function jumpToChapter(index) {
    const i = clamp(index | 0, 0, CHAPTERS.length - 1);
    const at = CHAPTERS[i].start + (i === 0 ? 0 : 0.015);
    if (!state.started) startAt(at, true);
    else {
      seekTo(at, true);
      if (!state.playing) resumePlayback();
    }
    closeDrawer();
  }

  function toggleMute() {
    state.muted = !state.muted;
    SoundScape.setMuted(state.muted);
    syncStateAttrs();
    state.dirty = true;
  }

  function toggleFullscreen() {
    const root = document.documentElement;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        if (request) {
          const p = request.call(root);
          if (p && p.catch) p.catch(() => {});
        }
      } else if (exit) {
        const p = exit.call(document);
        if (p && p.catch) p.catch(() => {});
      }
    } catch (err) {
      /* 某些内嵌浏览器不允许全屏，忽略即可 */
    }
  }

  function syncFullscreenState() {
    const fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    body.classList.toggle('is-fullscreen', fs);
    el.btnFullscreen.setAttribute('aria-label', fs ? '退出全屏' : '进入全屏');
    el.btnFullscreen.title = fs ? '退出全屏' : '全屏';
    state.dirty = true;
  }

  /* ------------------------------------------------------------------ */
  /* 章节目录                                                           */
  /* ------------------------------------------------------------------ */

  function openDrawer(opener) {
    if (state.drawerOpen) return;
    if (state.welcomeOpen) closeWelcome(false);
    if (state.profileOpen) closeProfileModal(false);
    if (state.themeOpen) closeThemeModal(false);
    if (state.fortuneOpen) closeFortuneModal(false);
    if (state.wishOpen) closeWishModal(false);
    drawerReturnFocus = opener || document.activeElement;
    state.drawerOpen = true;
    body.classList.add('drawer-open');
    el.drawer.inert = false;
    el.drawer.setAttribute('aria-hidden', 'false');
    el.btnList.setAttribute('aria-expanded', 'true');
    el.btnTopList.setAttribute('aria-expanded', 'true');
    setTimeout(() => {
      const active = el.chapterItems.find((b) => b.classList.contains('active')) || el.chapterItems[0];
      if (active) active.focus({ preventScroll: true });
    }, 40);
  }

  function closeDrawer() {
    if (!state.drawerOpen) return;
    state.drawerOpen = false;
    body.classList.remove('drawer-open');
    el.drawer.inert = true;
    el.drawer.setAttribute('aria-hidden', 'true');
    el.btnList.setAttribute('aria-expanded', 'false');
    el.btnTopList.setAttribute('aria-expanded', 'false');
    if (drawerReturnFocus && typeof drawerReturnFocus.focus === 'function') {
      try {
        drawerReturnFocus.focus({ preventScroll: true });
      } catch (err) {
        /* ignore */
      }
    }
    drawerReturnFocus = null;
  }

  /* ------------------------------------------------------------------ */
  /* 羊年限定：开运福签                                                 */
  /* ------------------------------------------------------------------ */

  function showToast(message) {
    el.toast.textContent = message;
    el.toast.classList.add('show');
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.toast.classList.remove('show');
      state.toastTimer = null;
    }, 2800);
  }

  function loadStoredFortunes() {
    try {
      const raw = window.localStorage.getItem(FORTUNE_STORE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.collected)) {
        state.collectedFortunes = new Set(
          saved.collected.filter((i) => Number.isInteger(i) && i >= 0 && i < FORTUNES.length)
        );
      }
      if (Number.isInteger(saved.last) && saved.last >= 0 && saved.last < FORTUNES.length) {
        state.lastFortuneIndex = saved.last;
      }
    } catch (err) {
      /* file:// 或隐私模式下 localStorage 可能不可用，不影响体验 */
    }
  }

  function saveFortunes() {
    try {
      window.localStorage.setItem(FORTUNE_STORE_KEY, JSON.stringify({
        collected: Array.from(state.collectedFortunes),
        last: state.lastFortuneIndex
      }));
    } catch (err) {
      /* 忽略存储失败 */
    }
  }

  function renderFortuneResult() {
    const hasFortune = state.lastFortuneIndex != null && FORTUNES[state.lastFortuneIndex];
    el.fortuneCount.textContent = String(state.collectedFortunes.size);
    el.fortuneEmpty.hidden = !!hasFortune;
    el.fortuneReveal.hidden = !hasFortune;
    if (hasFortune) {
      const fortune = FORTUNES[state.lastFortuneIndex];
      el.fortuneRank.textContent = fortune.rank;
      el.fortuneNo.textContent = '丁未 · 第 ' + String(state.lastFortuneIndex + 1).padStart(2, '0') + ' 签';
      el.fortuneIdiom.textContent = fortune.title;
      el.fortuneVerse.textContent = fortune.verse;
      // 重新触发字样的金箔浮现动画
      el.fortuneIdiom.style.animation = 'none';
      void el.fortuneIdiom.offsetWidth;
      el.fortuneIdiom.style.animation = '';
    }
  }

  // 打开福签时冻结时间轴，但让背景音乐继续；关闭时恢复
  function freezeForFortune() {
    if (state.playing) {
      state.playing = false;
      state.lastNow = performance.now();
      syncStateAttrs();
      renderAll();
      state.dirty = false;
    }
  }

  function openFortuneModal() {
    if (state.fortuneOpen || !state.started) return;
    if (state.welcomeOpen) closeWelcome(false);
    if (state.profileOpen) closeProfileModal(false);
    if (state.themeOpen) closeThemeModal(false);
    if (state.wishOpen) closeWishModal(false);
    if (state.drawerOpen) closeDrawer();
    if (document.activeElement && document.activeElement.blur) {
      // 让关闭后的焦点回到福签入口
      if (el.btnFortune === document.activeElement) document.activeElement.blur();
    }
    fortuneReturnFocus = el.btnFortune;
    state.fortuneWasPlaying = state.playing;
    freezeForFortune();

    state.fortuneOpen = true;
    state.fortuneShaking = false;
    body.classList.add('fortune-open');
    el.fortuneModal.inert = false;
    el.fortuneModal.setAttribute('aria-hidden', 'false');
    el.btnFortune.setAttribute('aria-expanded', 'true');
    el.fortuneModal.classList.remove('is-shaking');
    el.fortuneTube.disabled = false;
    el.btnShakeFortune.disabled = false;
    el.btnFortuneAgain.disabled = false;
    renderFortuneResult();

    setTimeout(() => {
      if (!state.fortuneOpen) return;
      const target = state.lastFortuneIndex != null ? el.btnFortuneAgain : el.btnShakeFortune;
      target.focus({ preventScroll: true });
    }, 80);
    state.dirty = true;
  }

  function closeFortuneModal(resumeOverride) {
    if (!state.fortuneOpen) return;
    const shouldResume = resumeOverride === true || (resumeOverride !== false && state.fortuneWasPlaying);
    state.fortuneOpen = false;
    state.fortuneShaking = false;
    if (state.fortuneTimer) {
      clearTimeout(state.fortuneTimer);
      state.fortuneTimer = null;
    }
    body.classList.remove('fortune-open');
    el.fortuneModal.classList.remove('is-shaking');
    el.fortuneModal.inert = true;
    el.fortuneModal.setAttribute('aria-hidden', 'true');
    el.btnFortune.setAttribute('aria-expanded', 'false');
    el.fortuneTube.disabled = false;
    el.btnShakeFortune.disabled = false;
    el.btnFortuneAgain.disabled = false;

    const wasPlaying = state.fortuneWasPlaying;
    state.fortuneWasPlaying = false;
    if (shouldResume) {
      resumePlayback();
    } else if (wasPlaying) {
      SoundScape.pause();
    }

    if (fortuneReturnFocus && typeof fortuneReturnFocus.focus === 'function') {
      try {
        fortuneReturnFocus.focus({ preventScroll: true });
      } catch (err) {
        /* ignore */
      }
    }
    fortuneReturnFocus = null;
    state.dirty = true;
  }

  function drawFortune() {
    if (!state.fortuneOpen || state.fortuneShaking) return;
    state.fortuneShaking = true;
    el.fortuneModal.classList.add('is-shaking');
    el.fortuneTube.disabled = true;
    el.btnShakeFortune.disabled = true;
    el.btnFortuneAgain.disabled = true;
    if (state.fortuneTimer) clearTimeout(state.fortuneTimer);
    state.fortuneTimer = setTimeout(() => {
      state.fortuneTimer = null;
      state.fortuneShaking = false;
      el.fortuneModal.classList.remove('is-shaking');
      el.fortuneTube.disabled = false;
      el.btnShakeFortune.disabled = false;
      el.btnFortuneAgain.disabled = false;
      if (!state.fortuneOpen) return;

      const all = FORTUNES.map((_, i) => i);
      let pool = all.filter((i) => i !== state.lastFortuneIndex && !state.collectedFortunes.has(i));
      if (!pool.length) pool = all.filter((i) => i !== state.lastFortuneIndex);
      if (!pool.length) pool = all;
      const index = pool[Math.floor(Math.random() * pool.length)];
      state.lastFortuneIndex = index;
      state.collectedFortunes.add(index);
      saveFortunes();
      renderFortuneResult();
      SoundScape.chime();
      state.dirty = true;
    }, 920);
  }

  function sendFortuneToSky() {
    if (!state.fortuneOpen || state.lastFortuneIndex == null) return;
    const fortune = FORTUNES[state.lastFortuneIndex];
    const at = state.time >= 10.47 ? state.time + 0.5 : 12.85;
    const deferred = state.time < 10.47;
    Fireworks.scheduleFortuneText(fortune.title, at);
    registerWishCredit(at, { to: '', text: fortune.title, palette: 'gold' }, '羊年福签 · ' + fortune.title);
    closeFortuneModal(true);
    showToast(
      deferred
        ? '已预约「' + fortune.title + '」：它会出现在烟火篇的夜空中'
        : '「' + fortune.title + '」已放上夜空'
    );
  }

  function toggleFortune() {
    if (state.fortuneOpen) closeFortuneModal();
    else openFortuneModal();
  }

  function handleFortuneModalKeydown(ev) {
    if (!state.fortuneOpen) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeFortuneModal();
      return;
    }
    if (ev.key === 'Tab') {
      const focusables = $$('button:not([disabled])', el.fortuneModal).filter(
        (node) => node.offsetParent !== null
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey && (document.activeElement === first || !el.fortuneModal.contains(document.activeElement))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 羊年限定：专属心愿烟花                                             */
  /* ------------------------------------------------------------------ */

  function cleanShortText(value, max) {
    return Array.from(String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim())
      .slice(0, max)
      .join('');
  }

  function sanitizeShortInput(value, max) {
    return Array.from(String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ''))
      .slice(0, max)
      .join('');
  }

  function isValidWishPalette(value) {
    return value === 'gold' || value === 'pink' || value === 'blue' || value === 'white';
  }

  function loadPersonalWish() {
    let fromLink = null;
    try {
      const params = new URLSearchParams(window.location.search);
      const text = cleanShortText(params.get('wish') || '', 8);
      if (text) {
        const to = cleanShortText(params.get('to') || '', 8);
        const palette = isValidWishPalette(params.get('c')) ? params.get('c') : 'gold';
        fromLink = { to, text, palette };
      }
    } catch (err) {
      /* ignore */
    }

    let saved = null;
    try {
      const raw = window.localStorage.getItem(WISH_STORE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        const text = cleanShortText(data && data.text, 8);
        if (text) {
          saved = {
            to: cleanShortText(data.to, 8),
            text,
            palette: isValidWishPalette(data.palette) ? data.palette : 'gold'
          };
        }
      }
    } catch (err) {
      /* ignore */
    }

    if (fromLink) {
      state.personalWish = fromLink;
      state.sharedWishActive = true;
    } else if (saved) {
      state.personalWish = saved;
    }
  }

  function savePersonalWish() {
    try {
      window.localStorage.setItem(WISH_STORE_KEY, JSON.stringify(state.personalWish));
    } catch (err) {
      /* ignore */
    }
  }

  function getWishDraft() {
    const text = cleanShortText(el.wishText.value, 8);
    const to = cleanShortText(el.wishTo.value, 8);
    const selected = el.wishColorBtns.find((btn) => btn.classList.contains('is-selected'));
    return { to, text, palette: selected ? selected.dataset.wishColor : 'gold' };
  }

  function setWishColor(palette) {
    const color = isValidWishPalette(palette) ? palette : 'gold';
    el.wishColorBtns.forEach((btn) => {
      const on = btn.dataset.wishColor === color;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function renderWishPreview() {
    const draft = getWishDraft();
    const len = Array.from(draft.text).length;
    el.wishCount.textContent = len + ' / 8';
    el.wishPreviewTo.textContent = draft.to ? '致 ' + draft.to : '2027 · 专属心愿烟花';
    el.wishPreviewText.textContent = len ? draft.text : '写下祝福';
    el.wishPreviewText.dataset.color = draft.palette;
    el.wishPreviewText.style.fontSize = len >= 7 ? '28px' : len >= 5 ? '33px' : len >= 3 ? '39px' : '44px';
    if (len > 0) el.wishError.textContent = '';
  }

  function fillWishForm(wish) {
    el.wishTo.value = wish.to || '';
    el.wishText.value = wish.text || '';
    setWishColor(wish.palette || 'gold');
    el.wishError.textContent = '';
    el.wishLinkBox.hidden = true;
    el.wishLinkInput.value = '';
    el.btnWishLink.textContent = '复制专属链接';
    if (state.wishLinkTimer) {
      clearTimeout(state.wishLinkTimer);
      state.wishLinkTimer = null;
    }
    renderWishPreview();
  }

  function openWishModal() {
    if (state.wishOpen || !state.started) return;
    if (state.welcomeOpen) closeWelcome(false);
    if (state.profileOpen) closeProfileModal(false);
    if (state.themeOpen) closeThemeModal(false);
    if (state.drawerOpen) closeDrawer();
    if (state.fortuneOpen) closeFortuneModal(false);
    wishReturnFocus = el.btnWish;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    state.wishWasPlaying = state.playing;
    freezeForFortune();
    state.wishOpen = true;
    body.classList.add('wish-open');
    el.wishModal.inert = false;
    el.wishModal.setAttribute('aria-hidden', 'false');
    el.btnWish.setAttribute('aria-expanded', 'true');
    fillWishForm(state.personalWish);
    setTimeout(() => {
      if (!state.wishOpen) return;
      el.wishText.focus({ preventScroll: true });
      el.wishText.select();
    }, 90);
    state.dirty = true;
  }

  function closeWishModal(resumeOverride) {
    if (!state.wishOpen) return;
    const shouldResume = resumeOverride === true || (resumeOverride !== false && state.wishWasPlaying);
    state.wishOpen = false;
    body.classList.remove('wish-open');
    el.wishModal.inert = true;
    el.wishModal.setAttribute('aria-hidden', 'true');
    el.btnWish.setAttribute('aria-expanded', 'false');
    const wasPlaying = state.wishWasPlaying;
    state.wishWasPlaying = false;
    if (shouldResume) {
      resumePlayback();
    } else if (wasPlaying) {
      SoundScape.pause();
    }
    if (wishReturnFocus && typeof wishReturnFocus.focus === 'function') {
      try {
        wishReturnFocus.focus({ preventScroll: true });
      } catch (err) {
        /* ignore */
      }
    }
    wishReturnFocus = null;
    state.dirty = true;
  }

  function handleWishModalKeydown(ev) {
    if (!state.wishOpen) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeWishModal();
      return;
    }
    if (ev.key === 'Enter') {
      const active = document.activeElement;
      if (active === el.wishTo || active === el.wishText) {
        ev.preventDefault();
        launchWish();
        return;
      }
    }
    if (ev.key === 'Tab') {
      const focusables = $$('button:not([disabled]), input:not([disabled])', el.wishModal).filter(
        (node) => node.offsetParent !== null
      );
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey && (document.activeElement === first || !el.wishModal.contains(document.activeElement))) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
  }

  function buildWishLink(draft) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    if (draft.to) url.searchParams.set('to', draft.to);
    url.searchParams.set('wish', draft.text);
    url.searchParams.set('c', draft.palette);
    return url.toString();
  }

  async function copyWishLink() {
    const draft = getWishDraft();
    if (!draft.text) {
      el.wishError.textContent = '先写下一句祝福，再生成专属链接。';
      el.wishText.focus();
      return;
    }
    const link = buildWishLink(draft);
    let copied = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(link);
        copied = true;
      }
    } catch (err) {
      copied = false;
    }
    if (!copied) {
      try {
        const input = document.createElement('textarea');
        input.value = link;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.focus();
        input.select();
        copied = document.execCommand('copy');
        input.remove();
      } catch (err) {
        copied = false;
      }
    }
    el.wishLinkInput.value = link;
    el.wishLinkBox.hidden = false;
    el.wishError.textContent = '';
    if (copied) {
      el.btnWishLink.textContent = '已复制链接 ✓';
    } else {
      el.btnWishLink.textContent = '请复制下方链接';
      el.wishLinkInput.focus();
      el.wishLinkInput.select();
    }
    if (state.wishLinkTimer) clearTimeout(state.wishLinkTimer);
    state.wishLinkTimer = setTimeout(() => {
      el.btnWishLink.textContent = '复制专属链接';
      state.wishLinkTimer = null;
    }, 2100);
  }

  function registerWishCredit(at, draft, label) {
    state.wishCredits = state.wishCredits.filter((c) => c.end <= at || c.start >= at + 3.15);
    state.wishCredits.push({
      start: at,
      end: at + 3.15,
      to: draft.to || '',
      text: draft.text,
      palette: draft.palette || 'gold',
      label: label || '2027 · 专属心愿烟花'
    });
  }

  function armSharedWishIfNeeded() {
    if (!state.sharedWishActive || !state.personalWish.text) return;
    const at = state.time >= 10.47 ? state.time + 0.6 : 14.45;
    Fireworks.scheduleFortuneText(state.personalWish.text, at, state.personalWish.palette);
    registerWishCredit(at, state.personalWish, '2027 · 专属心愿烟花');
  }

  function launchWish() {
    if (!state.wishOpen) return;
    const draft = getWishDraft();
    if (!draft.text) {
      el.wishError.textContent = '先写下一句 1–8 个字的祝福，再放上夜空。';
      el.wishText.focus();
      return;
    }
    const deferred = state.time < 10.47;
    const at = deferred ? 14.45 : state.time + 0.5;
    state.personalWish = { to: draft.to, text: draft.text, palette: draft.palette };
    state.sharedWishActive = false;
    state.wishLaunches = Math.min(999, state.wishLaunches + 1);
    savePersonalWish();
    saveProfile();
    Fireworks.scheduleFortuneText(draft.text, at, draft.palette);
    registerWishCredit(at, draft, '2027 · 专属心愿烟花');
    closeWishModal(true);
    showToast(
      deferred
        ? '心愿已写好：它将出现在终章之后的夜空中'
        : '已将「' + draft.text + '」写进夜空'
    );
  }

  function toggleWish() {
    if (state.wishOpen) closeWishModal();
    else openWishModal();
  }

  function renderWishCredit(t, active) {
    let activeCredit = null;
    if (active) {
      for (let i = 0; i < state.wishCredits.length; i++) {
        const item = state.wishCredits[i];
        if (t >= item.start && t <= item.end) {
          activeCredit = item;
          break;
        }
      }
    }
    if (activeCredit) {
      el.wishCredit.textContent = activeCredit.to
        ? '致 ' + activeCredit.to + ' · 2027 专属心愿烟花'
        : (activeCredit.label || '2027 · 专属心愿烟花');
      el.wishCredit.dataset.color = activeCredit.palette || 'gold';
      el.wishCredit.classList.add('show');
    } else {
      el.wishCredit.classList.remove('show');
    }
  }

  /* ------------------------------------------------------------------ */
  /* 2027 羊年主理人：开场设定、档案与身份卡                             */
  /* ------------------------------------------------------------------ */

  function computeSerial(name, wish, palette) {
    let h = 2166136261;
    const input = (name || '') + '|' + (wish || '') + '|' + (palette || 'gold');
    for (const ch of input) {
      h ^= ch.codePointAt(0);
      h = Math.imul(h, 16777619);
    }
    return 'DW-2027-' + String(1000 + ((h >>> 0) % 9000));
  }

  function getLuckScore() {
    return Math.min(
      999,
      68 +
        Math.min(8, state.collectedFortunes.size) * 9 +
        Math.min(30, state.petCount) * 2 +
        Math.min(20, state.wishLaunches) * 13
    );
  }

  function loadProfile() {
    try {
      const raw = window.localStorage.getItem(PROFILE_STORE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.name === 'string') state.userName = cleanShortText(data.name, 6);
      if (['gold', 'rose', 'moon'].includes(data.lambSkin)) state.lambSkin = data.lambSkin;
      if (['light', 'standard', 'rich'].includes(data.effects)) state.effects = data.effects;
      if (typeof data.autoText === 'boolean') state.autoText = data.autoText;
      state.onboardingDone = !!data.onboarded;
      if (Number.isFinite(data.petCount)) state.petCount = Math.max(0, Math.min(999, Math.floor(data.petCount)));
      if (Number.isFinite(data.wishLaunches)) {
        state.wishLaunches = Math.max(0, Math.min(999, Math.floor(data.wishLaunches)));
      }
      if (THEMES.some((t) => t.id === data.theme)) state.theme = data.theme;
      if (typeof data.autoTheme === 'boolean') state.autoTheme = data.autoTheme;
    } catch (err) {
      /* file:// / 隐私模式不影响 */
    }
  }

  function saveProfile() {
    try {
      window.localStorage.setItem(PROFILE_STORE_KEY, JSON.stringify({
        name: state.userName,
        onboarded: state.onboardingDone,
        lambSkin: state.lambSkin,
        effects: state.effects,
        autoText: state.autoText,
        petCount: state.petCount,
        wishLaunches: state.wishLaunches,
        theme: state.theme,
        autoTheme: state.autoTheme
      }));
    } catch (err) {
      /* ignore */
    }
  }

  function selectGroup(buttons, datasetKey, value) {
    buttons.forEach((btn) => {
      const on = btn.dataset[datasetKey] === value;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function applyProfileSettings() {
    body.dataset.lambSkin = state.lambSkin;
    body.dataset.effects = state.effects;
    body.dataset.autoText = state.autoText ? 'true' : 'false';
    body.dataset.onboarded = state.onboardingDone ? 'true' : 'false';
    body.dataset.theme = state.theme;
    updateThemeUI();
    if (el.startButtonLabel) {
      el.startButtonLabel.textContent = state.userName
        ? '开始' + state.userName + '的跨年'
        : '开始跨年';
    }
    if (el.titleGoatText) {
      el.titleGoatText.textContent = state.userName
        ? '致 ' + state.userName + ' · 丁未羊年 · 三羊开泰'
        : '丁未羊年 · 三羊开泰';
    }
  }

  function getWelcomeDraft() {
    const selected = el.welcomeColorBtns.find((btn) => btn.classList.contains('is-selected'));
    return {
      name: cleanShortText(el.welcomeName.value, 6) || '小羊',
      wish: cleanShortText(el.welcomeWish.value, 8),
      palette: selected ? selected.dataset.welcomeColor : 'gold'
    };
  }

  function getProfileDraft() {
    const paletteBtn = el.profileColorBtns.find((btn) => btn.classList.contains('is-selected'));
    const skinBtn = el.profileSkinBtns.find((btn) => btn.classList.contains('is-selected'));
    const effectBtn = el.profileEffectBtns.find((btn) => btn.classList.contains('is-selected'));
    return {
      name: cleanShortText(el.profileName.value, 6),
      wish: cleanShortText(el.profileWish.value, 8),
      palette: paletteBtn ? paletteBtn.dataset.profileColor : 'gold',
      skin: skinBtn ? skinBtn.dataset.profileSkin : 'gold',
      effects: effectBtn ? effectBtn.dataset.profileEffect : 'standard',
      autoText: el.profileAutoText.checked
    };
  }

  function updateIdentityCardPreview() {
    const draft = getProfileDraft();
    const displayName = draft.name || '小羊';
    const displayWish = draft.wish || '三羊开泰';
    el.idCard.dataset.cardPalette = draft.palette;
    el.idCard.dataset.skin = draft.skin;
    el.idCardName.textContent = displayName;
    el.idCardWish.textContent = displayWish;
    el.idCardName.style.fontSize = displayName.length > 5 ? '29px' : displayName.length > 3 ? '36px' : '45px';
    const wishLen = Array.from(displayWish).length;
    el.idCardWish.style.fontSize = wishLen >= 7 ? '22px' : wishLen >= 5 ? '28px' : '36px';
    el.idCardColor.textContent = COLOR_NAMES[draft.palette] || COLOR_NAMES.gold;
    el.idCardLuck.textContent = String(getLuckScore());
    el.idCardFortune.textContent = state.collectedFortunes.size + ' / 8';
    el.idCardPets.textContent = state.petCount + ' 次';
    el.idCardSerial.textContent = 'NO. ' + computeSerial(displayName, displayWish, draft.palette);
  }

  function resetClearConfirm() {
    state.clearConfirm = false;
    if (state.clearConfirmTimer) {
      clearTimeout(state.clearConfirmTimer);
      state.clearConfirmTimer = null;
    }
    if (el.btnProfileClear) el.btnProfileClear.textContent = '清空本机档案';
  }

  function fillProfileForm() {
    el.profileName.value = state.userName || '';
    el.profileWish.value = state.personalWish.text || '';
    selectGroup(el.profileColorBtns, 'profileColor', state.personalWish.palette || 'gold');
    selectGroup(el.profileSkinBtns, 'profileSkin', state.lambSkin || 'gold');
    selectGroup(el.profileEffectBtns, 'profileEffect', state.effects || 'standard');
    el.profileAutoText.checked = state.autoText !== false;
    el.profileError.textContent = '';
    resetClearConfirm();
    updateIdentityCardPreview();
  }

  function trapModalTab(ev, container) {
    if (ev.key !== 'Tab') return;
    const focusables = $$('button:not([disabled]), input:not([disabled]), [href]', container).filter(
      (node) => node.getClientRects().length > 0 && node.type !== 'hidden'
    );
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (ev.shiftKey && (document.activeElement === first || !container.contains(document.activeElement))) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && document.activeElement === last) {
      ev.preventDefault();
      first.focus();
    }
  }

  function openWelcome() {
    if (state.welcomeOpen || state.started) return;
    if (state.profileOpen) closeProfileModal(false);
    if (state.themeOpen) closeThemeModal(false);
    welcomeReturnFocus = document.activeElement;
    state.welcomeOpen = true;
    body.classList.add('welcome-open');
    el.welcomeModal.inert = false;
    el.welcomeModal.setAttribute('aria-hidden', 'false');
    el.welcomeError.textContent = '';
    el.welcomeName.value = state.userName || '';
    el.welcomeWish.value = state.personalWish.text || '三羊开泰';
    selectGroup(el.welcomeColorBtns, 'welcomeColor', state.personalWish.palette || 'gold');
    setTimeout(() => {
      if (state.welcomeOpen) el.welcomeName.focus({ preventScroll: true });
    }, 80);
  }

  function closeWelcome(restoreFocus) {
    if (!state.welcomeOpen) return;
    state.welcomeOpen = false;
    body.classList.remove('welcome-open');
    el.welcomeModal.inert = true;
    el.welcomeModal.setAttribute('aria-hidden', 'true');
    if (restoreFocus !== false && welcomeReturnFocus && typeof welcomeReturnFocus.focus === 'function') {
      try {
        welcomeReturnFocus.focus({ preventScroll: true });
      } catch (err) {
        /* ignore */
      }
    }
    welcomeReturnFocus = null;
  }

  function submitWelcome(skip) {
    if (!state.welcomeOpen) return;
    if (!skip) {
      const draft = getWelcomeDraft();
      if (!draft.wish) {
        el.welcomeError.textContent = '先写下一句 1–8 字的主愿吧，金羊会替你记住。';
        el.welcomeWish.focus();
        return;
      }
      state.userName = draft.name;
      state.personalWish = { to: draft.name, text: draft.wish, palette: draft.palette };
      state.sharedWishActive = true;
      state.onboardingDone = true;
      savePersonalWish();
      saveProfile();
      applyProfileSettings();
    } else {
      state.onboardingDone = true;
      saveProfile();
      applyProfileSettings();
    }
    closeWelcome(false);
    startAt(0, true);
    if (!skip) showToast('欢迎，' + state.userName + '。你的 2027 画卷开始了');
    state.dirty = true;
  }

  function handleWelcomeModalKeydown(ev) {
    if (!state.welcomeOpen) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeWelcome(true);
      return;
    }
    if (ev.key === 'Enter' && (document.activeElement === el.welcomeName || document.activeElement === el.welcomeWish)) {
      ev.preventDefault();
      submitWelcome(false);
      return;
    }
    trapModalTab(ev, el.welcomeModal);
  }

  function openProfileModal() {
    if (state.profileOpen) return;
    if (state.drawerOpen) closeDrawer();
    if (state.themeOpen) closeThemeModal(false);
    if (state.fortuneOpen) closeFortuneModal(false);
    if (state.wishOpen) closeWishModal(false);
    if (state.welcomeOpen) closeWelcome(false);
    profileReturnFocus = el.btnMe;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    state.profileWasPlaying = state.playing;
    freezeForFortune();
    state.profileOpen = true;
    body.classList.add('profile-open');
    el.profileModal.inert = false;
    el.profileModal.setAttribute('aria-hidden', 'false');
    el.btnMe.setAttribute('aria-expanded', 'true');
    fillProfileForm();
    setTimeout(() => {
      if (!state.profileOpen) return;
      el.profileName.focus({ preventScroll: true });
      el.profileName.select();
    }, 90);
    state.dirty = true;
  }

  function closeProfileModal(resumeOverride) {
    if (!state.profileOpen) return;
    const shouldResume = resumeOverride === true || (resumeOverride !== false && state.profileWasPlaying);
    state.profileOpen = false;
    body.classList.remove('profile-open');
    el.profileModal.inert = true;
    el.profileModal.setAttribute('aria-hidden', 'true');
    el.btnMe.setAttribute('aria-expanded', 'false');
    resetClearConfirm();
    const wasPlaying = state.profileWasPlaying;
    state.profileWasPlaying = false;
    if (shouldResume) {
      resumePlayback();
    } else if (wasPlaying) {
      SoundScape.pause();
    }
    if (profileReturnFocus && typeof profileReturnFocus.focus === 'function') {
      try {
        profileReturnFocus.focus({ preventScroll: true });
      } catch (err) {
        /* ignore */
      }
    }
    profileReturnFocus = null;
    state.dirty = true;
  }

  function handleProfileModalKeydown(ev) {
    if (!state.profileOpen) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeProfileModal();
      return;
    }
    if (ev.key === 'Enter' && (document.activeElement === el.profileName || document.activeElement === el.profileWish)) {
      ev.preventDefault();
      saveProfileDraft(true);
      return;
    }
    trapModalTab(ev, el.profileModal);
  }

  function saveProfileDraft(showMessage) {
    const draft = getProfileDraft();
    if (!draft.wish) {
      el.profileError.textContent = '主愿不能为空，写一句 1–8 字的祝福吧。';
      el.profileWish.focus();
      return false;
    }
    state.userName = draft.name;
    state.personalWish = { to: draft.name, text: draft.wish, palette: draft.palette };
    state.lambSkin = draft.skin;
    state.effects = draft.effects;
    state.autoText = draft.autoText;
    state.onboardingDone = true;
    state.sharedWishActive = true;
    el.profileError.textContent = '';
    savePersonalWish();
    saveProfile();
    applyProfileSettings();
    updateIdentityCardPreview();
    state.dirty = true;
    if (showMessage !== false) showToast('我的 2027 已更新');
    return true;
  }

  function clearLocalPersonalData() {
    try {
      window.localStorage.removeItem(FORTUNE_STORE_KEY);
      window.localStorage.removeItem(WISH_STORE_KEY);
      window.localStorage.removeItem(PROFILE_STORE_KEY);
    } catch (err) {
      /* ignore */
    }
    state.collectedFortunes.clear();
    state.lastFortuneIndex = null;
    state.personalWish = { to: '', text: '', palette: 'gold' };
    state.userName = '';
    state.onboardingDone = false;
    state.lambSkin = 'gold';
    state.effects = 'standard';
    state.autoText = true;
    state.petCount = 0;
    state.wishLaunches = 0;
    state.sharedWishActive = false;
    state.wishCredits = [];
    state.theme = 'crimson';
    state.autoTheme = false;
    stopThemeCycle();
    Fireworks.clearUser();
    resetClearConfirm();
    renderFortuneResult();
    applyProfileSettings();
    state.dirty = true;
  }

  function handleProfileClear() {
    if (!state.clearConfirm) {
      state.clearConfirm = true;
      el.btnProfileClear.textContent = '再点一次，确认清空';
      state.clearConfirmTimer = setTimeout(resetClearConfirm, 3200);
      return;
    }
    clearLocalPersonalData();
    closeProfileModal(false);
    showToast('本机档案已清空');
    setTimeout(() => window.location.reload(), 520);
  }

  /* ------------------------------------------------------------------ */
  /* 四时画境：整页风格切换                                             */
  /* ------------------------------------------------------------------ */

  function updateThemeUI() {
    const theme = THEMES.find((t) => t.id === state.theme) || THEMES[0];
    if (el.themeButtonLabel) el.themeButtonLabel.textContent = theme.name;
    el.themeChoiceBtns.forEach((btn) => {
      const on = btn.dataset.themeChoice === state.theme;
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (el.themeAutoCycle) el.themeAutoCycle.checked = state.autoTheme === true;
  }

  function changeTheme(id, options) {
    options = options || {};
    if (!THEMES.some((t) => t.id === id)) return;
    const theme = THEMES.find((t) => t.id === id);
    if (state.theme === id) {
      updateThemeUI();
      if (options.toast) showToast('已在「' + theme.name + '」画境');
      return;
    }
    const apply = () => {
      state.theme = id;
      body.dataset.theme = id;
      saveProfile();
      updateThemeUI();
      state.dirty = true;
    };
    if (options.animate !== false && typeof document.startViewTransition === 'function') {
      try {
        document.startViewTransition(apply);
      } catch (err) {
        apply();
      }
    } else {
      apply();
    }
    if (options.toast) showToast('已换景 · ' + theme.name);
  }

  function cycleTheme(step) {
    const index = THEMES.findIndex((t) => t.id === state.theme);
    const next = THEMES[(index + (step || 1) + THEMES.length) % THEMES.length];
    changeTheme(next.id, { toast: true });
  }

  function stopThemeCycle() {
    if (themeCycleTimer) {
      clearInterval(themeCycleTimer);
      themeCycleTimer = null;
    }
  }

  function startThemeCycle() {
    stopThemeCycle();
    if (!state.autoTheme) return;
    themeCycleTimer = setInterval(() => {
      if (!state.autoTheme || document.hidden) return;
      if (state.welcomeOpen || state.profileOpen || state.fortuneOpen || state.wishOpen || state.themeOpen || state.drawerOpen) return;
      cycleTheme(1);
    }, 10000);
  }

  function setAutoTheme(enabled) {
    state.autoTheme = !!enabled;
    if (el.themeAutoCycle) el.themeAutoCycle.checked = state.autoTheme;
    saveProfile();
    if (state.autoTheme) startThemeCycle();
    else stopThemeCycle();
  }

  function openThemeModal() {
    if (state.themeOpen) return;
    if (state.drawerOpen) closeDrawer();
    if (state.welcomeOpen) closeWelcome(false);
    if (state.profileOpen) closeProfileModal(false);
    if (state.fortuneOpen) closeFortuneModal(false);
    if (state.wishOpen) closeWishModal(false);
    themeReturnFocus = el.btnTheme;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    state.themeWasPlaying = state.playing;
    freezeForFortune();
    state.themeOpen = true;
    body.classList.add('theme-open');
    el.themeModal.inert = false;
    el.themeModal.setAttribute('aria-hidden', 'false');
    el.btnTheme.setAttribute('aria-expanded', 'true');
    updateThemeUI();
    setTimeout(() => {
      if (!state.themeOpen) return;
      const active = el.themeChoiceBtns.find((btn) => btn.classList.contains('is-selected')) || el.btnThemeClose;
      active.focus({ preventScroll: true });
    }, 80);
    state.dirty = true;
  }

  function closeThemeModal(resumeOverride) {
    if (!state.themeOpen) return;
    const shouldResume = resumeOverride === true || (resumeOverride !== false && state.themeWasPlaying);
    state.themeOpen = false;
    body.classList.remove('theme-open');
    el.themeModal.inert = true;
    el.themeModal.setAttribute('aria-hidden', 'true');
    el.btnTheme.setAttribute('aria-expanded', 'false');
    const wasPlaying = state.themeWasPlaying;
    state.themeWasPlaying = false;
    if (shouldResume) {
      resumePlayback();
    } else if (wasPlaying) {
      SoundScape.pause();
    }
    if (themeReturnFocus && typeof themeReturnFocus.focus === 'function') {
      try {
        themeReturnFocus.focus({ preventScroll: true });
      } catch (err) {
        /* ignore */
      }
    }
    themeReturnFocus = null;
    state.dirty = true;
  }

  function handleThemeModalKeydown(ev) {
    if (!state.themeOpen) return;
    if (ev.key === 'Escape') {
      ev.preventDefault();
      closeThemeModal();
      return;
    }
    trapModalTab(ev, el.themeModal);
  }

  function buildIdentityCardDataURL() {
    const draft = getProfileDraft();
    const name = draft.name || '小羊';
    const wish = draft.wish || '三羊开泰';
    const palette = TEXT_PALETTES[draft.palette] || TEXT_PALETTES.gold;
    const dpr = 2;
    const W = 760;
    const H = 1000;
    const c = document.createElement('canvas');
    c.width = W * dpr;
    c.height = H * dpr;
    const x = c.getContext('2d');
    x.scale(dpr, dpr);

    // 酒红丝绒底
    let bg = x.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#320b0e');
    bg.addColorStop(0.55, '#180407');
    bg.addColorStop(1, '#3e0608');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    let glow = x.createRadialGradient(110, 80, 0, 110, 80, 360);
    glow.addColorStop(0, 'rgba(180,72,40,0.27)');
    glow.addColorStop(1, 'rgba(180,72,40,0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, W, H);
    glow = x.createRadialGradient(670, 900, 0, 670, 900, 300);
    glow.addColorStop(0, 'rgba(42,45,102,0.22)');
    glow.addColorStop(1, 'rgba(42,45,102,0)');
    x.fillStyle = glow;
    x.fillRect(0, 0, W, H);

    // 星屑
    for (let i = 0; i < 96; i++) {
      const sx = hash(i * 7.31 + 1) * W;
      const sy = hash(i * 11.27 + 5) * H * 0.9;
      const sr = 0.5 + hash(i * 3.37 + 9) * 1.3;
      x.fillStyle = 'rgba(255,233,201,' + (0.1 + hash(i * 4.13) * 0.38).toFixed(3) + ')';
      x.beginPath();
      x.arc(sx, sy, sr, 0, TAU);
      x.fill();
    }

    // 金线边框
    x.strokeStyle = 'rgba(255,215,155,0.52)';
    x.lineWidth = 1.25;
    x.strokeRect(28.5, 28.5, W - 57, H - 57);
    x.strokeStyle = 'rgba(255,215,155,0.16)';
    x.lineWidth = 1;
    x.strokeRect(38.5, 38.5, W - 77, H - 77);
    [[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]].forEach(([cx, cy]) => {
      x.beginPath();
      x.arc(cx, cy, 8, 0, TAU);
      x.strokeStyle = 'rgba(255,215,155,0.42)';
      x.stroke();
      x.beginPath();
      x.arc(cx, cy, 2.4, 0, TAU);
      x.fillStyle = 'rgba(255,222,168,0.7)';
      x.fill();
    });

    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#c8a376';
    x.font = '600 18px "Microsoft YaHei","PingFang SC",sans-serif';
    x.fillText('2027  ·  丁未羊年', 380, 92);
    x.fillStyle = '#b58a65';
    x.font = '600 15px "Microsoft YaHei","PingFang SC",sans-serif';
    x.fillText('羊 年 主 理 人', 380, 142);

    // 名字
    let nameSize = 108;
    do {
      x.font = '700 ' + nameSize + 'px "STXingkai","KaiTi","STKaiti","Microsoft YaHei",serif';
      if (x.measureText(name).width <= 570) break;
      nameSize -= 3;
    } while (nameSize > 54);
    let tg = x.createLinearGradient(0, 220 - nameSize / 2, 0, 250 + nameSize / 2);
    tg.addColorStop(0, palette.colors[0]);
    tg.addColorStop(0.55, palette.colors[1]);
    tg.addColorStop(1, palette.colors[2]);
    x.fillStyle = tg;
    x.fillText(name, 380, 236);

    x.strokeStyle = 'rgba(255,214,152,0.24)';
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(255, 306);
    x.lineTo(505, 306);
    x.stroke();
    x.fillStyle = '#ab8a70';
    x.font = '600 16px "Microsoft YaHei","PingFang SC",sans-serif';
    x.fillText('2 0 2 7  主 愿', 380, 337);

    // 主愿
    let wishSize = 104;
    do {
      x.font = '800 ' + wishSize + 'px "Microsoft YaHei","SimHei",sans-serif';
      if (x.measureText(wish).width <= 590) break;
      wishSize -= 3;
    } while (wishSize > 46);
    tg = x.createLinearGradient(0, 405 - wishSize / 2, 0, 440 + wishSize / 2);
    tg.addColorStop(0, palette.colors[0]);
    tg.addColorStop(0.55, palette.colors[1]);
    tg.addColorStop(1, palette.colors[2]);
    x.fillStyle = tg;
    x.filter = 'blur(0px)';
    x.fillText(wish, 380, 433);

    // 盘羊角
    x.save();
    x.translate(380, 549);
    x.scale(1.4, 1.4);
    x.translate(-42, -14);
    x.strokeStyle = 'rgba(224,174,117,0.84)';
    x.lineWidth = 1.55;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(42, 21);
    x.bezierCurveTo(32, 19, 28, 12, 34, 8);
    x.bezierCurveTo(39, 5, 46, 9, 44, 14);
    x.bezierCurveTo(43, 17, 39, 18, 36, 16);
    x.moveTo(42, 21);
    x.bezierCurveTo(52, 19, 56, 12, 50, 8);
    x.bezierCurveTo(45, 5, 38, 9, 40, 14);
    x.bezierCurveTo(41, 17, 45, 18, 48, 16);
    x.stroke();
    x.restore();

    // 羊年印章
    x.save();
    x.translate(131, 665);
    x.rotate(-0.055);
    let sg = x.createLinearGradient(0, -43, 0, 43);
    sg.addColorStop(0, '#ad3021');
    sg.addColorStop(1, '#5a0b09');
    x.fillStyle = sg;
    x.fillRect(-43, -43, 86, 86);
    x.strokeStyle = 'rgba(255,216,154,0.76)';
    x.lineWidth = 2;
    x.strokeRect(-38, -38, 76, 76);
    x.fillStyle = '#ffe1aa';
    x.font = '700 52px "STXingkai","KaiTi","STKaiti",serif';
    x.fillText('羊', 0, 3);
    x.restore();

    // 四项小档案
    const stats = [
      ['本命色', COLOR_NAMES[draft.palette] || COLOR_NAMES.gold, 231, 665],
      ['福气值', String(getLuckScore()), 425, 665],
      ['福签', state.collectedFortunes.size + ' / 8', 231, 748],
      ['摸摸金羊', state.petCount + ' 次', 425, 748]
    ];
    stats.forEach(([label, value, sx, sy]) => {
      x.fillStyle = '#a88770';
      x.font = '500 12px "Microsoft YaHei","PingFang SC",sans-serif';
      x.textAlign = 'left';
      x.fillText(label, sx, sy - 13);
      x.fillStyle = '#e7c394';
      x.font = '600 24px "Microsoft YaHei","PingFang SC",sans-serif';
      x.fillText(value, sx, sy + 16);
      x.textAlign = 'center';
    });

    // 右下角的盘羊角纹章
    x.save();
    x.translate(618, 718);
    x.beginPath();
    x.arc(0, 0, 49, 0, TAU);
    x.strokeStyle = 'rgba(223,177,122,0.36)';
    x.lineWidth = 1.2;
    x.stroke();
    x.scale(0.92, 0.92);
    x.translate(-42, -16);
    x.strokeStyle = 'rgba(223,177,122,0.68)';
    x.lineWidth = 1.6;
    x.lineCap = 'round';
    x.beginPath();
    x.moveTo(42, 21);
    x.bezierCurveTo(32, 19, 28, 12, 34, 8);
    x.bezierCurveTo(39, 5, 46, 9, 44, 14);
    x.bezierCurveTo(43, 17, 39, 18, 36, 16);
    x.moveTo(42, 21);
    x.bezierCurveTo(52, 19, 56, 12, 50, 8);
    x.bezierCurveTo(45, 5, 38, 9, 40, 14);
    x.bezierCurveTo(41, 17, 45, 18, 48, 16);
    x.stroke();
    x.restore();

    x.strokeStyle = 'rgba(255,215,155,0.2)';
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(74, 811);
    x.lineTo(686, 811);
    x.stroke();
    x.fillStyle = '#c8a37a';
    x.font = '600 18px "SimSun","Songti SC",serif';
    x.fillText('三羊开泰  ·  喜气洋洋  ·  岁岁安羊', 380, 850);
    x.fillStyle = '#81685a';
    x.font = '500 10px Georgia,"Times New Roman",serif';
    x.fillText('2027 NEW YEAR  ·  YOUR YEAR OF THE GOAT', 380, 885);
    x.fillStyle = '#dab17f';
    x.font = '500 15px Georgia,"Times New Roman",serif';
    x.fillText('NO. ' + computeSerial(name, wish, draft.palette), 380, 925);
    x.fillStyle = '#8f715c';
    x.font = '500 11px "Microsoft YaHei","PingFang SC",sans-serif';
    x.fillText('把名字写进画卷  ·  把心愿放上夜空', 380, 953);

    return c.toDataURL('image/png');
  }

  function downloadIdentityCard() {
    const draft = getProfileDraft();
    if (!draft.wish) {
      el.profileError.textContent = '主愿不能为空，写一句 1–8 字的祝福吧。';
      el.profileWish.focus();
      return;
    }
    if (!saveProfileDraft(false)) return;
    let dataURL;
    try {
      dataURL = buildIdentityCardDataURL();
    } catch (err) {
      showToast('身份卡生成失败，请再试一次');
      return;
    }
    const link = document.createElement('a');
    link.href = dataURL;
    link.download = '羊年身份卡-' + (draft.name || '我的') + '.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast('身份卡已生成，看看下载文件夹吧');
  }

  function spawnPetFX() {
    if (!heroAnchor) return;
    const h = heroAnchor;
    for (let i = 0; i < 7; i++) {
      const node = document.createElement('span');
      node.className = 'pet-heart';
      node.textContent = i % 3 === 0 ? '✦' : '♡';
      node.style.left = (h.cx + (Math.random() - 0.5) * 50).toFixed(1) + 'px';
      node.style.top = (h.top + 12 + Math.random() * 30).toFixed(1) + 'px';
      node.style.setProperty('--dx', ((Math.random() - 0.5) * 62).toFixed(1) + 'px');
      node.style.setProperty('--rot', ((Math.random() - 0.5) * 34).toFixed(1) + 'deg');
      node.style.animationDelay = (Math.random() * 0.14).toFixed(2) + 's';
      node.style.fontSize = (11 + Math.random() * 8).toFixed(1) + 'px';
      stage.appendChild(node);
      setTimeout(() => node.remove(), 1900);
    }
    const bleat = document.createElement('span');
    bleat.className = 'pet-bleat';
    bleat.textContent = state.petCount % 2 ? '咩～' : '咩 ♡';
    bleat.style.left = (h.cx + 22).toFixed(1) + 'px';
    bleat.style.top = (h.top + 18).toFixed(1) + 'px';
    stage.appendChild(bleat);
    setTimeout(() => bleat.remove(), 1400);
    if (el.heroLamb.animate) {
      el.heroLamb.animate([
        { filter: 'brightness(1)' },
        { filter: 'brightness(1.65) drop-shadow(0 0 13px rgba(255,202,132,.5))' },
        { filter: 'brightness(1)' }
      ], { duration: 480, easing: 'ease-out' });
    }
  }

  function petLamb() {
    state.petCount = Math.min(999, state.petCount + 1);
    saveProfile();
    spawnPetFX();
    if (state.started) SoundScape.chime();
    const milestones = [1, 5, 10, 20, 50, 88, 100, 188, 288, 520, 888];
    if (milestones.includes(state.petCount)) {
      showToast('咩～ 已摸摸金羊 ' + state.petCount + ' 次，福气 +2');
    }
    if (state.profileOpen) updateIdentityCardPreview();
  }

  /* ------------------------------------------------------------------ */
  /* 画布尺寸与视口                                                     */
  /* ------------------------------------------------------------------ */

  function updatePortraitNotice() {
    const portrait = window.innerHeight > window.innerWidth * 1.08 && window.innerWidth < 700;
    const show = portrait && !state.portraitDismissed;
    el.rotateNotice.hidden = !show;
    el.rotateNotice.classList.toggle('show', show);
  }

  function layout() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scale = Math.min(vw / DESIGN_W, vh / DESIGN_H);
    docEl.style.setProperty('--stage-scale', Math.max(0.2, scale).toFixed(5));
    Fireworks.resize();
    Atmosphere.resize();
    updatePortraitNotice();
    state.dirty = true;
  }

  /* ------------------------------------------------------------------ */
  /* 事件                                                               */
  /* ------------------------------------------------------------------ */

  function throttleBoomForBurst(b) {
    SoundScape.boom(b.soundStrength || 0.75);
  }

  function handleStageClick(ev) {
    if (!state.started || !state.playing) return;
    if (state.time < 10.46) return;
    if (state.drawerOpen) return;
    if (state.fortuneOpen) return;
    if (state.wishOpen) return;
    if (state.welcomeOpen || state.profileOpen) return;
    if (ev.target.closest && ev.target.closest('#hud,#topbar,.chapter-drawer,.drawer-backdrop,#startButton,.fortune-button,.fortune-modal,.fortune-backdrop,.fortune-close,.wish-button,.wish-modal,.wish-backdrop,.wish-close,.profile-modal,.profile-backdrop,.profile-close,.welcome-modal,.welcome-backdrop,.welcome-start,.welcome-skip,.hero-lamb,.toast')) return;
    const nx = clamp(ev.clientX / window.innerWidth, 0.03, 0.97);
    const ny = clamp(ev.clientY / window.innerHeight, 0.06, 0.86);
    state.clickCount++;
    Fireworks.spawnUser(nx, ny, state.time, state.clickCount);
    SoundScape.boom(0.66);
    state.dirty = true;
  }

  function requestStart() {
    if (state.started) {
      if (!state.playing) resumePlayback();
      return;
    }
    if (state.onboardingDone || state.sharedWishActive) startAt(0, true);
    else openWelcome();
  }

  function bindEvents() {
    el.startButton.addEventListener('click', () => {
      requestStart();
    });

    el.btnMe.addEventListener('click', openProfileModal);
    el.btnTheme.addEventListener('click', openThemeModal);
    el.btnPlay.addEventListener('click', togglePlayback);
    el.btnReplay.addEventListener('click', replay);
    el.btnStar.addEventListener('click', replay);
    el.btnSound.addEventListener('click', toggleMute);
    el.btnFullscreen.addEventListener('click', toggleFullscreen);

    el.btnFortune.addEventListener('click', openFortuneModal);
    el.btnFortuneClose.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeFortuneModal();
    });
    el.fortuneBackdrop.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeFortuneModal();
    });
    el.fortuneTube.addEventListener('click', drawFortune);
    el.btnShakeFortune.addEventListener('click', drawFortune);
    el.btnFortuneAgain.addEventListener('click', drawFortune);
    el.btnFortuneSend.addEventListener('click', sendFortuneToSky);

    el.btnWish.addEventListener('click', openWishModal);
    el.btnWishClose.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeWishModal();
    });
    el.wishBackdrop.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeWishModal();
    });
    el.wishColorBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setWishColor(btn.dataset.wishColor);
        renderWishPreview();
      });
    });
    el.wishTo.addEventListener('input', () => {
      const clean = sanitizeShortInput(el.wishTo.value, 8);
      if (clean !== el.wishTo.value) el.wishTo.value = clean;
      el.wishError.textContent = '';
      renderWishPreview();
    });
    el.wishText.addEventListener('input', () => {
      const clean = sanitizeShortInput(el.wishText.value, 8);
      if (clean !== el.wishText.value) el.wishText.value = clean;
      renderWishPreview();
    });
    el.btnWishLaunch.addEventListener('click', launchWish);
    el.btnWishLink.addEventListener('click', copyWishLink);

    el.welcomeName.addEventListener('input', () => {
      const clean = sanitizeShortInput(el.welcomeName.value, 6);
      if (clean !== el.welcomeName.value) el.welcomeName.value = clean;
      el.welcomeError.textContent = '';
    });
    el.welcomeWish.addEventListener('input', () => {
      const clean = sanitizeShortInput(el.welcomeWish.value, 8);
      if (clean !== el.welcomeWish.value) el.welcomeWish.value = clean;
      el.welcomeError.textContent = '';
    });
    el.welcomeColorBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectGroup(el.welcomeColorBtns, 'welcomeColor', btn.dataset.welcomeColor);
        el.welcomeError.textContent = '';
      });
    });
    el.btnWelcomeStart.addEventListener('click', () => submitWelcome(false));
    el.btnWelcomeSkip.addEventListener('click', () => submitWelcome(true));
    el.welcomeBackdrop.addEventListener('click', () => closeWelcome(true));

    el.btnProfileClose.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeProfileModal();
    });
    el.profileBackdrop.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeProfileModal();
    });
    el.profileName.addEventListener('input', () => {
      const clean = sanitizeShortInput(el.profileName.value, 6);
      if (clean !== el.profileName.value) el.profileName.value = clean;
      el.profileError.textContent = '';
      updateIdentityCardPreview();
    });
    el.profileWish.addEventListener('input', () => {
      const clean = sanitizeShortInput(el.profileWish.value, 8);
      if (clean !== el.profileWish.value) el.profileWish.value = clean;
      el.profileError.textContent = '';
      updateIdentityCardPreview();
    });
    el.profileColorBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectGroup(el.profileColorBtns, 'profileColor', btn.dataset.profileColor);
        el.profileError.textContent = '';
        updateIdentityCardPreview();
      });
    });
    el.profileSkinBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectGroup(el.profileSkinBtns, 'profileSkin', btn.dataset.profileSkin);
        updateIdentityCardPreview();
      });
    });
    el.profileEffectBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectGroup(el.profileEffectBtns, 'profileEffect', btn.dataset.profileEffect);
        updateIdentityCardPreview();
      });
    });
    el.profileAutoText.addEventListener('change', () => {
      updateIdentityCardPreview();
    });
    el.btnProfileSave.addEventListener('click', () => saveProfileDraft(true));
    el.btnProfileDownload.addEventListener('click', downloadIdentityCard);
    el.btnProfileClear.addEventListener('click', handleProfileClear);

    el.btnThemeClose.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeThemeModal();
    });
    el.themeBackdrop.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeThemeModal();
    });
    el.themeChoiceBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.themeChoice;
        const same = id === state.theme;
        changeTheme(id, { toast: true });
        closeThemeModal();
        if (same) {
          // 已是当前画境时，保留提示即可
        }
      });
    });
    el.themeAutoCycle.addEventListener('change', () => {
      setAutoTheme(el.themeAutoCycle.checked);
      showToast(el.themeAutoCycle.checked ? '每 10 秒自动换景已开启' : '已关闭自动换景');
    });

    el.heroLamb.addEventListener('click', (ev) => {
      ev.stopPropagation();
      petLamb();
    });

    el.btnList.addEventListener('click', () => openDrawer(el.btnList));
    el.btnTopList.addEventListener('click', () => openDrawer(el.btnTopList));
    el.btnCloseDrawer.addEventListener('click', closeDrawer);
    el.drawerBackdrop.addEventListener('click', closeDrawer);

    el.chapterList.addEventListener('click', (ev) => {
      const item = ev.target.closest ? ev.target.closest('.chapter-item') : null;
      if (!item) return;
      jumpToChapter(Number(item.dataset.chapter));
    });

    el.progressTrack.addEventListener('click', (ev) => {
      const rect = el.progressTrack.getBoundingClientRect();
      const p = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
      seekTo(p * DURATION, true);
    });

    el.btnPortraitContinue.addEventListener('click', () => {
      state.portraitDismissed = true;
      updatePortraitNotice();
    });

    stage.addEventListener('click', handleStageClick);

    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);

    window.addEventListener('resize', layout);
    window.addEventListener('orientationchange', () => setTimeout(layout, 120));

    document.addEventListener('visibilitychange', () => {
      state.lastNow = performance.now();
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.defaultPrevented) return;
      if (state.themeOpen) {
        handleThemeModalKeydown(ev);
        return;
      }
      if (state.welcomeOpen) {
        handleWelcomeModalKeydown(ev);
        return;
      }
      if (state.profileOpen) {
        handleProfileModalKeydown(ev);
        return;
      }
      if (state.fortuneOpen) {
        handleFortuneModalKeydown(ev);
        return;
      }
      if (state.wishOpen) {
        handleWishModalKeydown(ev);
        return;
      }
      if (ev.key === 'Escape') {
        if (state.drawerOpen) {
          ev.preventDefault();
          closeDrawer();
        }
        return;
      }
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (ev.code === 'Space' || ev.key === ' ') {
        if (tag === 'BUTTON' && !state.drawerOpen) return;
        ev.preventDefault();
        if (!state.started) requestStart();
        else togglePlayback();
        return;
      }
      if (ev.key === 'r' || ev.key === 'R') {
        ev.preventDefault();
        replay();
        return;
      }
      if (ev.key === 'f' || ev.key === 'F') {
        ev.preventDefault();
        toggleFullscreen();
        return;
      }
      if (ev.key === 'm' || ev.key === 'M') {
        ev.preventDefault();
        toggleMute();
        return;
      }
      if (ev.key === 'g' || ev.key === 'G') {
        if (!state.started) return;
        ev.preventDefault();
        toggleFortune();
        return;
      }
      if (ev.key === 'w' || ev.key === 'W') {
        if (!state.started) return;
        ev.preventDefault();
        toggleWish();
        return;
      }
      if (ev.key === 'p' || ev.key === 'P') {
        ev.preventDefault();
        openProfileModal();
        return;
      }
      if (ev.key === 't' || ev.key === 'T') {
        ev.preventDefault();
        cycleTheme(1);
        return;
      }
      if (state.started && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
        if (tag === 'BUTTON' && state.drawerOpen) return;
        ev.preventDefault();
        seekTo(state.time + (ev.key === 'ArrowRight' ? 1 : -1), state.playing);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* 主循环                                                             */
  /* ------------------------------------------------------------------ */

  let lastSfxWindow = 10.2;

  function frame(now) {
    requestAnimationFrame(frame);
    Atmosphere.draw(now / 1000);
    const rawDt = (now - state.lastNow) / 1000;
    const dt = clamp(rawDt, 0, 0.05);
    state.lastNow = now;

    let advanced = false;
    if (state.started && state.playing) {
      const prev = state.time;
      state.time += dt;
      if (state.time > prev) {
        advanced = true;
        Fireworks.soundCrossings(prev, state.time, throttleBoomForBurst);
      }
    }

    if (advanced || state.dirty) {
      renderAll();
      state.dirty = false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* 启动                                                               */
  /* ------------------------------------------------------------------ */

  function init() {
    Fireworks.init();
    loadStoredFortunes();
    loadPersonalWish();
    loadProfile();
    applyProfileSettings();
    renderFortuneResult();
    bindEvents();
    syncStateAttrs();
    layout();
    if (state.autoTheme) startThemeCycle();
    state.lastNow = performance.now();
    renderAll();
    state.dirty = false;
    requestAnimationFrame(frame);

    // 等图片解码后再对齐一次（避免首帧测高 / 绘制差异）
    window.addEventListener('load', () => {
      layout();
      renderAll();
      state.dirty = false;
    });
  }

  // 对外调试 / 自动化接口（也是成品的一部分，方便从任意章节开始）
  window.NEWYEAR = {
    get time() {
      return state.time;
    },
    get started() {
      return state.started;
    },
    get playing() {
      return state.playing;
    },
    get duration() {
      return DURATION;
    },
    get muted() {
      return state.muted;
    },
    chapters: CHAPTERS,
    start() {
      startAt(0, true);
    },
    startAt(t, play) {
      startAt(t, play !== false);
    },
    pause: pausePlayback,
    resume: resumePlayback,
    togglePlay: togglePlayback,
    replay,
    seek(t, keepPlaying) {
      seekTo(t, keepPlaying !== false);
    },
    jumpToChapter,
    openChapters() {
      openDrawer(document.activeElement);
    },
    closeChapters: closeDrawer,
    openFortune() {
      openFortuneModal();
    },
    closeFortune(resume) {
      closeFortuneModal(resume);
    },
    drawFortune,
    sendFortuneToSky,
    get fortunes() {
      return {
        collected: Array.from(state.collectedFortunes),
        last: state.lastFortuneIndex,
        list: FORTUNES.map((f) => ({ title: f.title, rank: f.rank, verse: f.verse }))
      };
    },
    clearFortuneProgress() {
      state.collectedFortunes.clear();
      state.lastFortuneIndex = null;
      saveFortunes();
      renderFortuneResult();
    },
    openWish() {
      openWishModal();
    },
    closeWish(resume) {
      closeWishModal(resume);
    },
    launchWish,
    copyWishLink() {
      return copyWishLink();
    },
    setWishDraft(to, text, palette) {
      el.wishTo.value = cleanShortText(to || '', 8);
      el.wishText.value = cleanShortText(text || '', 8);
      setWishColor(palette || 'gold');
      renderWishPreview();
    },
    get personalWish() {
      return {
        to: state.personalWish.to,
        text: state.personalWish.text,
        palette: state.personalWish.palette,
        sharedFromLink: state.sharedWishActive
      };
    },
    openProfile() {
      openProfileModal();
    },
    closeProfile(resume) {
      closeProfileModal(resume);
    },
    saveProfileDraft,
    downloadIdentityCard,
    buildIdentityCardDataURL,
    clearLocalPersonalData,
    get myProfile() {
      return {
        name: state.userName,
        onboarded: state.onboardingDone,
        lambSkin: state.lambSkin,
        effects: state.effects,
        autoText: state.autoText,
        petCount: state.petCount,
        wishLaunches: state.wishLaunches,
        luck: getLuckScore()
      };
    },
    openWelcome() {
      openWelcome();
    },
    petLamb,
    openTheme() {
      openThemeModal();
    },
    closeTheme(resume) {
      closeThemeModal(resume);
    },
    setTheme(id) {
      changeTheme(id, { animate: false, toast: false });
    },
    cycleTheme() {
      cycleTheme(1);
    },
    setAutoTheme(enabled) {
      setAutoTheme(enabled);
      if (!enabled) stopThemeCycle();
    },
    get myTheme() {
      return {
        id: state.theme,
        name: (THEMES.find((t) => t.id === state.theme) || THEMES[0]).name,
        autoCycle: state.autoTheme
      };
    },
    toggleMute,
    toggleFullscreen,
    spawnFirework(nx, ny) {
      state.clickCount++;
      Fireworks.spawnUser(clamp(nx, 0, 1), clamp(ny, 0, 1), state.time, state.clickCount);
      state.dirty = true;
    },
    render() {
      renderAll();
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
