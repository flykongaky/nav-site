(() => {
  'use strict';

  // ------------------------------------------------------------
  // 断头剑斗 · GUILLOTINE FENCING
  // 单文件 Canvas 2D 游戏：无外部依赖。
  // 人物灵感来自一拳出击 FIST SLAM 的拳手设定，
  // 其中"花俊"（灰发、眼镜、深蓝西装）以矢量重绘方式客串。
  // ------------------------------------------------------------

  const W = 1280, H = 720, FLOOR = 590, HEAD_OFFSET = 224;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = W * DPR;
  canvas.height = H * DPR;

  const el = (id) => document.getElementById(id);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const OUTLINE = '#1a100d';

  // ------------------------------------------------------------
  // 角色设定
  // ------------------------------------------------------------
  const ROSTER = [
    {
      id: 'ali', name: '阿力', nick: '铁臂', tag: '拳击手转行 · 左刺够快',
      hp: 110, speed: 225, power: 16, reach: 1.05,
      skin: '#d99b6b', skinShade: '#b77950', hair: 'short', hairColor: '#1a1310',
      singlet: '#b21f2a', trim: '#f2c14e', shorts: '#15161b', shortsTrim: '#f2c14e',
      boot: '#2b1b13', accent: '#d7362f', glow: 'rgba(215,54,47,.35)'
    },
    {
      id: 'tie', name: '铁头', nick: '推土机', tag: '慢 · 但一刀够重',
      hp: 155, speed: 135, power: 22, reach: 1.14,
      skin: '#c98b61', skinShade: '#a36a46', hair: 'bald', hairColor: '#2a1a12',
      beard: true, singlet: '#2f5d3a', trim: '#e9c46a', shorts: '#1b1c1f', shortsTrim: '#e9c46a',
      boot: '#241813', accent: '#4caf6a', glow: 'rgba(76,175,106,.28)'
    },
    {
      id: 'bairan', name: '白刃', nick: '鬼手', tag: '快刺连击 · 薄血条',
      hp: 95, speed: 258, power: 14, reach: 1.0,
      skin: '#e6b18a', skinShade: '#c08a62', hair: 'slick', hairColor: '#e6e2da',
      singlet: '#243b6b', trim: '#9fd0ff', shorts: '#10131c', shortsTrim: '#9fd0ff',
      boot: '#1a1a22', accent: '#57a8ff', glow: 'rgba(87,168,255,.3)'
    },
    {
      id: 'huajun', name: '叫花子', nick: '笑面先生', tag: '拳台老熟人 · 如今执剑',
      hp: 138, speed: 195, power: 19, reach: 1.08,
      skin: '#d6a27c', skinShade: '#b07c58', hair: 'gray', hairColor: '#8a8a8a',
      glasses: true, suit: true, singlet: '#1d2f52', trim: '#a9c8e8',
      shorts: '#1a2338', shortsTrim: '#a9c8e8', boot: '#151515',
      accent: '#e7b348', glow: 'rgba(231,179,72,.3)'
    }
  ];

  // ------------------------------------------------------------
  // 音效：WebAudio 合成，无外部音频文件
  // ------------------------------------------------------------
  const SFX = {
    ctx: null, master: null, muted: false,
    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.55;
        this.master.connect(this.ctx.destination);
      } catch (e) {
        this.ctx = null;
      }
    },
    tone(f0, f1, dur, type, vol, delay) {
      if (!this.ctx || this.muted) return;
      try {
        const t = this.ctx.currentTime + (delay || 0);
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(Math.max(20, f0), t);
        o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(this.master);
        o.start(t); o.stop(t + dur + 0.03);
      } catch (e) { /* ignore */ }
    },
    noise(dur, vol, freq, q, delay) {
      if (!this.ctx || this.muted) return;
      try {
        const sr = this.ctx.sampleRate;
        const len = Math.max(1, Math.floor(sr * dur));
        const buf = this.ctx.createBuffer(1, len, sr);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const flt = this.ctx.createBiquadFilter();
        flt.type = 'bandpass'; flt.frequency.value = freq || 1000; flt.Q.value = q || 1;
        const g = this.ctx.createGain();
        const t = this.ctx.currentTime + (delay || 0);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0001, vol), t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(flt); flt.connect(g); g.connect(this.master);
        src.start(t);
      } catch (e) { /* ignore */ }
    },
    whoosh(heavy) {
      this.noise(heavy ? 0.26 : 0.12, heavy ? 0.16 : 0.10, heavy ? 520 : 1500, 0.8);
      this.tone(heavy ? 420 : 900, 140, heavy ? 0.22 : 0.10, 'sawtooth', 0.05);
    },
    hit(heavy) {
      this.noise(heavy ? 0.22 : 0.12, heavy ? 0.32 : 0.20, heavy ? 320 : 650, 1.1);
      this.tone(heavy ? 150 : 210, 42, heavy ? 0.24 : 0.13, 'sine', heavy ? 0.42 : 0.26);
      if (heavy) this.tone(70, 35, 0.34, 'triangle', 0.30);
    },
    clang() {
      this.noise(0.08, 0.14, 2400, 2.2);
      this.tone(1300, 620, 0.10, 'triangle', 0.16);
    },
    parry() {
      this.noise(0.06, 0.16, 3200, 2.5);
      this.tone(2100, 1500, 0.09, 'square', 0.09);
      this.tone(3000, 2300, 0.12, 'sine', 0.08);
    },
    behead() {
      this.tone(95, 30, 0.75, 'sine', 0.55);
      this.noise(0.55, 0.34, 360, 0.8);
      this.noise(0.30, 0.22, 1800, 0.9, 0.03);
      this.tone(520, 80, 0.36, 'sawtooth', 0.16);
      this.tone(1200, 300, 0.18, 'triangle', 0.08, 0.02);
    },
    ko() {
      this.tone(110, 70, 0.45, 'sawtooth', 0.14);
      this.tone(164, 110, 0.6, 'sine', 0.15, 0.10);
      this.tone(220, 140, 0.8, 'triangle', 0.12, 0.20);
    }
  };

  // ------------------------------------------------------------
  // 静态背景（离屏缓存）
  // ------------------------------------------------------------
  let bgCanvas = null;
  function buildBackground() {
    bgCanvas = document.createElement('canvas');
    bgCanvas.width = W; bgCanvas.height = H;
    const b = bgCanvas.getContext('2d');

    // 顶棚与后墙
    let g = b.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#060810');
    g.addColorStop(0.38, '#15101a');
    g.addColorStop(0.62, '#1a1015');
    g.addColorStop(1, '#07080c');
    b.fillStyle = g; b.fillRect(0, 0, W, H);

    // 三束顶光
    const beams = [
      { x: 330, w: 320, color: 'rgba(255,180,120,.055)' },
      { x: 640, w: 420, color: 'rgba(255,70,50,.075)' },
      { x: 980, w: 320, color: 'rgba(130,170,255,.055)' }
    ];
    beams.forEach((s) => {
      const lg = b.createLinearGradient(0, 0, 0, 560);
      lg.addColorStop(0, s.color);
      lg.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = lg;
      b.beginPath(); b.moveTo(s.x - 35, 0); b.lineTo(s.x + 35, 0);
      b.lineTo(s.x + s.w, 560); b.lineTo(s.x - s.w, 560); b.closePath(); b.fill();
    });

    // 顶部灯架
    b.fillStyle = '#080a10'; b.fillRect(0, 0, W, 42);
    b.fillStyle = 'rgba(240,184,76,.35)'; b.fillRect(0, 40, W, 2);
    [300, 640, 980].forEach((x) => {
      const rg = b.createRadialGradient(x, 26, 2, x, 26, 90);
      rg.addColorStop(0, 'rgba(255,230,180,.55)');
      rg.addColorStop(0.25, 'rgba(255,140,80,.18)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = rg; b.fillRect(x - 100, 0, 200, 130);
      b.fillStyle = '#f4e8c8'; b.beginPath(); b.ellipse(x, 30, 20, 7, 0, 0, 6.283); b.fill();
    });

    // 背景巨字
    b.save();
    b.globalAlpha = 0.075;
    b.fillStyle = '#ff3a2a';
    b.font = '900 380px "PingFang SC","Microsoft YaHei",sans-serif';
    b.textAlign = 'center'; b.textBaseline = 'middle';
    b.fillText('斩', 640, 310);
    b.restore();

    // 两侧竖幅
    drawBanner(b, 62, 92);
    drawBanner(b, 1158, 92);

    // 观众剪影
    const tones = ['#090b12', '#0d0e17', '#11101a', '#15121c', '#1a141c'];
    for (let row = 0; row < 7; row++) {
      const y = 226 + row * 27;
      const step = 44 - row * 2.2;
      for (let x = -10; x < W + 30; x += step) {
        const jx = x + rand(-9, 9);
        const jy = y + rand(-3, 3);
        const r = 10 + row * 0.5 + rand(-1.5, 2);
        const toneIdx = (((row + Math.floor(jx / 60)) % tones.length) + tones.length) % tones.length;
        b.fillStyle = tones[toneIdx];
        b.beginPath(); b.arc(jx, jy, r, 0, 6.283); b.fill();
        b.beginPath(); b.moveTo(jx - r * 1.6, jy + r * 2.6);
        b.quadraticCurveTo(jx - r * 1.2, jy + r * 0.7, jx, jy + r * 0.8);
        b.quadraticCurveTo(jx + r * 1.2, jy + r * 0.7, jx + r * 1.6, jy + r * 2.6);
        b.closePath(); b.fill();
        if (Math.random() < 0.12) {
          b.fillStyle = 'rgba(255,120,80,.30)';
          b.beginPath(); b.arc(jx + rand(-3, 3), jy + rand(-2, 2), 1.8, 0, 6.283); b.fill();
        }
      }
    }

    // 围栏
    b.fillStyle = '#08090e'; b.fillRect(0, 408, W, 48);
    b.fillStyle = '#191722'; b.fillRect(0, 412, W, 6);
    b.fillStyle = 'rgba(240,184,76,.30)'; b.fillRect(0, 424, W, 2);
    b.fillStyle = 'rgba(255,255,255,.035)';
    for (let x = 0; x < W; x += 16) b.fillRect(x, 430, 8, 26);
    b.save();
    b.font = '800 15px "Arial Black","PingFang SC",sans-serif';
    b.textAlign = 'center'; b.textBaseline = 'middle';
    b.fillStyle = 'rgba(240,184,76,.55)';
    b.fillText('G U I L L O T I N E   F E N C I N G   ·   血 刃 杯', 640, 448);
    b.restore();

    // 围栏下方的暗墙与广告板
    let wg = b.createLinearGradient(0, 456, 0, 590);
    wg.addColorStop(0, '#0d1018'); wg.addColorStop(1, '#17131a');
    b.fillStyle = wg; b.fillRect(0, 456, W, 134);
    b.fillStyle = '#101521'; b.fillRect(70, 492, 300, 58);
    b.fillStyle = '#1a1117'; b.fillRect(910, 492, 300, 58);
    b.strokeStyle = 'rgba(255,255,255,.10)'; b.lineWidth = 2;
    b.strokeRect(70, 492, 300, 58); b.strokeRect(910, 492, 300, 58);
    b.save();
    b.font = 'italic 900 26px "Arial Black",Impact,sans-serif';
    b.fillStyle = 'rgba(243,237,226,.55)'; b.textAlign = 'center'; b.textBaseline = 'middle';
    b.fillText('FIST SLAM', 220, 522);
    b.fillStyle = 'rgba(255,80,60,.62)';
    b.fillText('断 头 剑 斗', 1060, 522);
    b.restore();

    // 地面
    let fg = b.createLinearGradient(0, 590, 0, 720);
    fg.addColorStop(0, '#222735'); fg.addColorStop(0.4, '#141923'); fg.addColorStop(1, '#070910');
    b.fillStyle = fg; b.fillRect(0, 590, W, 130);
    // 剑台
    b.beginPath(); b.moveTo(78, 590); b.lineTo(1202, 590); b.lineTo(1280, 720); b.lineTo(0, 720); b.closePath();
    let pg = b.createLinearGradient(0, 590, 0, 720);
    pg.addColorStop(0, '#2b3342'); pg.addColorStop(1, '#151b27');
    b.fillStyle = pg; b.fill();
    b.strokeStyle = 'rgba(220,48,40,.55)'; b.lineWidth = 4; b.stroke();
    b.strokeStyle = 'rgba(255,255,255,.09)'; b.lineWidth = 2;
    b.beginPath(); b.moveTo(640, 590); b.lineTo(640, 720); b.stroke();
    b.beginPath(); b.moveTo(390, 590); b.lineTo(340, 720); b.stroke();
    b.beginPath(); b.moveTo(890, 590); b.lineTo(940, 720); b.stroke();
    b.beginPath(); b.moveTo(180, 655); b.lineTo(1100, 655); b.stroke();
    b.strokeStyle = 'rgba(255,255,255,.25)'; b.lineWidth = 2;
    b.beginPath(); b.moveTo(78, 592); b.lineTo(1202, 592); b.stroke();

    // 角落立柱
    b.fillStyle = '#0b0c12'; b.fillRect(26, 420, 16, 176);
    b.fillRect(1238, 420, 16, 176);
    b.fillStyle = '#f0b84c'; b.fillRect(24, 420, 20, 6);
    b.fillRect(1236, 420, 20, 6);
  }

  function drawBanner(b, x, y) {
    b.save();
    const g = b.createLinearGradient(0, y, 0, y + 280);
    g.addColorStop(0, '#5b1118'); g.addColorStop(1, '#1c0a0f');
    b.fillStyle = g; b.fillRect(x, y, 58, 280);
    b.strokeStyle = 'rgba(240,184,76,.55)'; b.lineWidth = 2; b.strokeRect(x + 5, y + 5, 48, 270);
    b.fillStyle = '#f0b84c';
    b.font = '900 34px "PingFang SC","Microsoft YaHei",sans-serif';
    b.textAlign = 'center'; b.textBaseline = 'middle';
    const chars = ['血', '刃', '杯'];
    chars.forEach((ch, i) => b.fillText(ch, x + 29, y + 78 + i * 62));
    b.restore();
  }

  // ------------------------------------------------------------
  // 头部与肖像绘制
  // ------------------------------------------------------------
  function drawHead(c, def, cx, cy, expr) {
    expr = expr || 'idle';
    c.save();
    c.translate(cx, cy);

    // 耳朵
    c.fillStyle = def.skin; c.strokeStyle = OUTLINE; c.lineWidth = 2.2;
    c.beginPath(); c.ellipse(-24, 2, 5.5, 8, 0, 0, 6.283); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(24, 2, 5.5, 8, 0, 0, 6.283); c.fill(); c.stroke();

    // 脸
    const fg = c.createLinearGradient(-20, -26, 20, 30);
    fg.addColorStop(0, '#f2c09b');
    fg.addColorStop(0.45, def.skin);
    fg.addColorStop(1, def.skinShade);
    c.fillStyle = fg;
    c.beginPath(); c.ellipse(0, 0, 24, 30, 0, 0, 6.283); c.fill();
    c.strokeStyle = OUTLINE; c.lineWidth = 2.5; c.stroke();

    // 头发
    if (def.hair === 'short') {
      c.fillStyle = def.hairColor;
      c.beginPath();
      c.moveTo(-25, -6);
      c.quadraticCurveTo(-29, -32, -2, -35);
      c.quadraticCurveTo(26, -35, 25, -7);
      c.quadraticCurveTo(18, -19, 6, -22);
      c.quadraticCurveTo(-8, -26, -25, -6);
      c.closePath(); c.fill(); c.stroke();
      c.fillRect(-25, -11, 4, 12); c.fillRect(21, -11, 4, 12);
    } else if (def.hair === 'slick') {
      c.fillStyle = def.hairColor;
      c.beginPath();
      c.moveTo(-25, -3);
      c.quadraticCurveTo(-32, -28, -16, -36);
      c.quadraticCurveTo(0, -45, 18, -34);
      c.quadraticCurveTo(28, -27, 25, -4);
      c.quadraticCurveTo(10, -20, -10, -18);
      c.quadraticCurveTo(-18, -18, -25, -3);
      c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(-10, -30); c.quadraticCurveTo(4, -36, 16, -26); c.stroke();
    } else if (def.hair === 'gray') {
      c.fillStyle = def.hairColor;
      c.beginPath();
      c.moveTo(-26, 4);
      c.quadraticCurveTo(-30, -24, -8, -34);
      c.quadraticCurveTo(12, -40, 26, -22);
      c.quadraticCurveTo(30, -12, 26, -2);
      c.quadraticCurveTo(20, -14, 10, -22);
      c.quadraticCurveTo(2, -28, -6, -20);
      c.quadraticCurveTo(-12, -14, -18, -12);
      c.quadraticCurveTo(-22, -2, -26, 4);
      c.closePath(); c.fill(); c.stroke();
      c.fillRect(-26, -10, 5, 16); c.fillRect(21, -10, 5, 16);
      c.strokeStyle = 'rgba(255,255,255,.30)'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(-14, -28); c.quadraticCurveTo(-2, -34, 10, -28); c.stroke();
      c.beginPath(); c.moveTo(-18, -22); c.quadraticCurveTo(-8, -28, 2, -26); c.stroke();
    } else if (def.hair === 'bald') {
      c.fillStyle = 'rgba(255,255,255,.13)';
      c.beginPath(); c.ellipse(-6, -20, 10, 6, -0.4, 0, 6.283); c.fill();
    }

    // 胡须
    if (def.beard) {
      c.fillStyle = '#3a2418';
      c.beginPath();
      c.moveTo(-23, 3);
      c.quadraticCurveTo(-23, 28, 0, 33);
      c.quadraticCurveTo(23, 28, 23, 3);
      c.quadraticCurveTo(14, 14, 0, 12);
      c.quadraticCurveTo(-14, 14, -23, 3);
      c.closePath(); c.fill(); c.stroke();
    }

    // 眼睛
    const eyeY = -3;
    for (const side of [-1, 1]) {
      const ex = side * 9.5;
      if (expr === 'dead') {
        c.strokeStyle = '#1a100d'; c.lineWidth = 2.3; c.lineCap = 'round';
        c.beginPath(); c.moveTo(ex - 4, eyeY - 3); c.lineTo(ex + 4, eyeY + 3); c.stroke();
        c.beginPath(); c.moveTo(ex + 4, eyeY - 3); c.lineTo(ex - 4, eyeY + 3); c.stroke();
      } else if (expr === 'hurt') {
        c.strokeStyle = '#1a100d'; c.lineWidth = 2.3; c.lineCap = 'round';
        c.beginPath(); c.moveTo(ex - 4, eyeY); c.lineTo(ex + 4, eyeY - 2); c.stroke();
      } else {
        c.fillStyle = '#fffdf7';
        c.beginPath(); c.ellipse(ex, eyeY, 4.8, 3.1, 0, 0, 6.283); c.fill();
        c.fillStyle = '#2a1a12';
        c.beginPath(); c.arc(ex + side * 0.6, eyeY - 0.3, 2.1, 0, 6.283); c.fill();
        c.fillStyle = 'rgba(255,255,255,.9)';
        c.beginPath(); c.arc(ex + side * 0.6 - 0.7, eyeY - 1.1, 0.65, 0, 6.283); c.fill();
      }

      // 眉毛
      c.strokeStyle = def.hair === 'gray' ? '#4b4b4b' : '#1a1210';
      c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(side * 5.2, -12 + (expr === 'attack' ? 1.2 : 0));
      c.lineTo(side * 15.5, expr === 'attack' ? -9.8 : -14);
      c.stroke();
    }

    // 眼镜
    if (def.glasses) {
      c.save();
      c.strokeStyle = '#d5dce4'; c.lineWidth = 1.5;
      for (const side of [-1, 1]) {
        const gx = side * 10 - 6.5;
        c.fillStyle = 'rgba(190,225,255,.10)';
        c.beginPath(); c.rect(gx, -8.5, 13, 11); c.fill(); c.stroke();
      }
      c.beginPath(); c.moveTo(-3.5, -3); c.lineTo(3.5, -3); c.stroke();
      c.beginPath(); c.moveTo(-16.5, -3); c.lineTo(-24, -5); c.stroke();
      c.beginPath(); c.moveTo(16.5, -3); c.lineTo(24, -5); c.stroke();
      c.restore();
    }

    // 鼻子
    c.strokeStyle = '#87553a'; c.lineWidth = 1.8; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-0.5, 0);
    c.quadraticCurveTo(-3, 6, 0, 8);
    c.lineTo(4, 8);
    c.stroke();

    // 嘴
    if (expr === 'dead' || expr === 'hurt') {
      c.fillStyle = '#3a0b0e';
      c.beginPath(); c.ellipse(0, 17, 7, expr === 'dead' ? 5 : 3.6, 0, 0, 6.283); c.fill();
      c.strokeStyle = '#1a100d'; c.lineWidth = 1.5; c.stroke();
    } else if (def.id === 'huajun') {
      c.strokeStyle = '#5c2d22'; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-7, 15.5); c.quadraticCurveTo(0, 21, 8, 15); c.stroke();
    } else {
      c.strokeStyle = '#5c2d22'; c.lineWidth = 2.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-6, 17); c.quadraticCurveTo(0, 19, 6, 17); c.stroke();
    }

    c.restore();
  }

  function drawPortrait(cv, def) {
    const c = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    c.clearRect(0, 0, w, h);
    let g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#202231'); g.addColorStop(1, '#08090e');
    c.fillStyle = g; c.fillRect(0, 0, w, h);

    const rg = c.createRadialGradient(w * 0.5, h * 0.32, 4, w * 0.5, h * 0.32, w * 0.8);
    rg.addColorStop(0, def.glow); rg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rg; c.fillRect(0, 0, w, h);

    // 背景斜纹
    c.save(); c.globalAlpha = 0.08; c.strokeStyle = '#fff'; c.lineWidth = 2;
    for (let i = -h; i < w + h; i += 18) {
      c.beginPath(); c.moveTo(i, 0); c.lineTo(i + h, h); c.stroke();
    }
    c.restore();

    c.save();
    const s = (w / 180) * 0.96;
    c.translate(w / 2, h * 0.54);
    c.scale(s, s);

    if (def.suit) {
      // 西装半身
      c.fillStyle = def.singlet; c.strokeStyle = OUTLINE; c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(-64, 110); c.quadraticCurveTo(-58, 58, -28, 38);
      c.lineTo(-12, 28); c.lineTo(12, 28); c.lineTo(28, 38);
      c.quadraticCurveTo(58, 58, 64, 110); c.closePath(); c.fill(); c.stroke();
      // 衬衫
      c.fillStyle = def.trim;
      c.beginPath(); c.moveTo(-14, 28); c.lineTo(14, 28); c.lineTo(5, 74); c.lineTo(-4, 64); c.closePath(); c.fill(); c.stroke();
      // 领带/开领线
      c.strokeStyle = 'rgba(20,30,50,.55)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-14, 28); c.lineTo(-2, 68); c.lineTo(2, 68); c.lineTo(14, 28); c.stroke();
      // 驳领
      c.strokeStyle = 'rgba(255,255,255,.20)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-14, 29); c.lineTo(-24, 56); c.lineTo(-8, 82); c.stroke();
      c.beginPath(); c.moveTo(14, 29); c.lineTo(24, 56); c.lineTo(8, 82); c.stroke();
      // 红色胸针
      c.fillStyle = '#d32b26'; c.beginPath(); c.arc(27, 67, 4, 0, 6.283); c.fill();
    } else {
      // 肩部皮肤
      c.fillStyle = def.skin; c.strokeStyle = OUTLINE; c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(-64, 110); c.quadraticCurveTo(-58, 58, -26, 36);
      c.lineTo(-10, 28); c.lineTo(10, 28); c.lineTo(26, 36);
      c.quadraticCurveTo(58, 58, 64, 110); c.closePath(); c.fill(); c.stroke();
      // 背心
      c.fillStyle = def.singlet;
      c.beginPath();
      c.moveTo(-48, 48); c.quadraticCurveTo(-46, 40, -34, 36);
      c.lineTo(-18, 46); c.quadraticCurveTo(0, 64, 18, 46);
      c.lineTo(34, 36); c.quadraticCurveTo(46, 40, 48, 48);
      c.lineTo(60, 110); c.lineTo(-60, 110); c.closePath();
      c.fill(); c.stroke();
      c.strokeStyle = def.trim; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-34, 38); c.lineTo(-18, 48); c.quadraticCurveTo(0, 66, 18, 48); c.lineTo(34, 38); c.stroke();
    }

    // 脖子
    c.fillStyle = def.skinShade; c.strokeStyle = OUTLINE; c.lineWidth = 2.2;
    c.beginPath(); c.rect(-11, 4, 22, 28); c.fill(); c.stroke();
    // 头
    drawHead(c, def, 0, -24, 'idle');
    c.restore();

    // 底部压暗
    const fg = c.createLinearGradient(0, h * 0.68, 0, h);
    fg.addColorStop(0, 'rgba(0,0,0,0)'); fg.addColorStop(1, 'rgba(0,0,0,.6)');
    c.fillStyle = fg; c.fillRect(0, 0, w, h);
  }

  // ------------------------------------------------------------
  // 胶囊体与人物绘制
  // ------------------------------------------------------------
  function capsule(c, x1, y1, x2, y2, w, color, outline) {
    c.lineCap = 'round';
    c.strokeStyle = outline || OUTLINE;
    c.lineWidth = w + 4;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }

  function drawFighter(c, f, now) {
    const d = f.def;
    const outline = OUTLINE;

    // 地面阴影
    c.save();
    c.translate(f.x, FLOOR + 5);
    c.scale(1, 0.27);
    c.beginPath(); c.arc(0, 0, 62, 0, 6.283);
    c.fillStyle = 'rgba(0,0,0,.52)'; c.fill();
    c.restore();

    c.save();
    c.translate(f.x, FLOOR);
    c.scale(f.facing, 1);
    if (f.state === 'decap') c.rotate(f.bodyTilt);

    const bob = (f.state === 'idle' && !f.attack ? Math.sin(now * 3.2 + f.bobSeed) * 2 : 0) * (f.guarding ? 0.45 : 1);
    const atk = f.attack;
    const t = atk ? clamp(atk.t / atk.dur, 0, 1) : 0;
    const heavy = !!(atk && atk.type === 'heavy');
    const lunge = atk ? (heavy ? (t > 0.44 ? 1 : 0.52) : (t > 0.34 && t < 0.76 ? 1 : 0.38)) : 0;
    const moving = Math.abs(f.move) > 0 && !atk && f.stagger <= 0;
    const stride = moving ? Math.sin(f.walkPhase) * 10 : 0;

    const hipY = -110 + bob * 0.3;
    const frontFootX = 26 + lunge * 24 + stride * 0.55;
    const backFootX = -28 - lunge * 10 - stride * 0.55;

    // —— 双腿 ——
    function drawLeg(hipX, footX, isFront) {
      const kneeX = (hipX + footX) / 2 + (footX > hipX ? 7 : -3);
      const kneeY = -54;
      capsule(c, hipX, hipY, kneeX, kneeY, 22, d.skin, outline);
      capsule(c, kneeX, kneeY, footX, -4, 18, d.skin, outline);
      const bx = lerp(kneeX, footX, 0.46), by = lerp(kneeY, -4, 0.46);
      capsule(c, bx, by, footX, -4, 20, d.boot, outline);
      c.fillStyle = outline;
      c.beginPath(); c.ellipse(footX + 4, -3, 14, 6, 0, 0, 6.283); c.fill();
      c.fillStyle = d.boot;
      c.beginPath(); c.ellipse(footX + 4, -5, 11, 4.2, 0, 0, 6.283); c.fill();
      if (isFront) {
        c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 1.2;
        c.beginPath(); c.moveTo(kneeX - 5, kneeY + 8); c.lineTo(footX - 4, -14); c.stroke();
      }
    }
    drawLeg(-14, backFootX, false);
    drawLeg(16, frontFootX, true);

    // —— 脖子 ——
    if (!f.headDetached) {
      capsule(c, 0, -187 + bob * 0.2, 0, -202 + bob * 0.2, 18, d.skin, outline);
    }

    // —— 短裤 ——
    c.beginPath();
    c.moveTo(-30, -134); c.lineTo(30, -134); c.lineTo(37, -86);
    c.quadraticCurveTo(18, -78, 4, -83);
    c.lineTo(-4, -78);
    c.quadraticCurveTo(-22, -80, -36, -86);
    c.closePath();
    c.fillStyle = d.shorts; c.fill();
    c.strokeStyle = outline; c.lineWidth = 2.6; c.stroke();
    c.fillStyle = d.shortsTrim; c.fillRect(-30, -135, 60, 5);
    c.strokeStyle = d.shortsTrim; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-28, -128); c.lineTo(-34, -89); c.stroke();
    c.beginPath(); c.moveTo(28, -128); c.lineTo(34, -89); c.stroke();

    // —— 躯干 ——
    function torsoPath() {
      c.beginPath();
      c.moveTo(-42, -188);
      c.quadraticCurveTo(-38, -166, -28, -126);
      c.lineTo(28, -126);
      c.quadraticCurveTo(38, -166, 42, -188);
      c.quadraticCurveTo(22, -199, 0, -198);
      c.quadraticCurveTo(-22, -199, -42, -188);
      c.closePath();
    }

    if (d.suit) {
      torsoPath();
      c.fillStyle = d.singlet; c.fill();
      c.strokeStyle = outline; c.lineWidth = 2.6; c.stroke();
      // 衬衫前襟
      c.beginPath();
      c.moveTo(-13, -197); c.lineTo(13, -197); c.lineTo(5, -153); c.lineTo(-3, -162);
      c.closePath(); c.fillStyle = d.trim; c.fill(); c.stroke();
      // 驳领
      c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-14, -196); c.lineTo(-25, -166); c.lineTo(-8, -138); c.stroke();
      c.beginPath(); c.moveTo(14, -196); c.lineTo(25, -166); c.lineTo(8, -138); c.stroke();
      // 红色胸针
      c.fillStyle = '#d32b26'; c.beginPath(); c.arc(23, -167, 3.3, 0, 6.283); c.fill();
    } else {
      // 皮肤躯干
      torsoPath();
      c.fillStyle = d.skin; c.fill();
      c.strokeStyle = outline; c.lineWidth = 2.6; c.stroke();
      // 胸肌线
      c.strokeStyle = 'rgba(90,45,25,.25)'; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(-5, -171); c.quadraticCurveTo(0, -165, 5, -171); c.stroke();
      // 背心
      c.beginPath();
      c.moveTo(-40, -188);
      c.quadraticCurveTo(-36, -166, -28, -127);
      c.lineTo(28, -127);
      c.quadraticCurveTo(36, -166, 40, -188);
      c.quadraticCurveTo(24, -180, 16, -164);
      c.quadraticCurveTo(0, -148, -16, -164);
      c.quadraticCurveTo(-24, -180, -40, -188);
      c.closePath();
      c.fillStyle = d.singlet; c.fill();
      c.strokeStyle = outline; c.lineWidth = 2.6; c.stroke();
      // 领口滚边
      c.strokeStyle = d.trim; c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-40, -188);
      c.quadraticCurveTo(-24, -180, -16, -164);
      c.quadraticCurveTo(0, -148, 16, -164);
      c.quadraticCurveTo(24, -180, 40, -188);
      c.stroke();
      c.fillStyle = d.shortsTrim; c.fillRect(-29, -132, 58, 4);
      // 胸前标记
      c.fillStyle = 'rgba(255,255,255,.16)';
      c.beginPath(); c.arc(0, -146, 9, 0, 6.283); c.fill();
    }

    // —— 伤口与血痕 ——
    for (const m of f.woundMarks) {
      c.save();
      c.translate(m.x, m.y); c.rotate(m.a);
      c.strokeStyle = '#6f0b10'; c.lineWidth = m.w + 1.5; c.lineCap = 'round';
      c.beginPath(); c.moveTo(-m.r, m.r * 0.35); c.quadraticCurveTo(0, -2, m.r, -m.r * 0.35); c.stroke();
      c.strokeStyle = '#ff3b30'; c.lineWidth = Math.max(1.2, m.w * 0.45);
      c.beginPath(); c.moveTo(-m.r * 0.8, m.r * 0.25); c.quadraticCurveTo(0, -1, m.r * 0.8, -m.r * 0.28); c.stroke();
      c.strokeStyle = 'rgba(160,10,15,.65)'; c.lineWidth = 1.4;
      c.beginPath(); c.moveTo(m.r * 0.2, m.r * 0.2); c.lineTo(m.r * 0.35, m.r * 0.9); c.stroke();
      c.restore();
    }

    // —— 头部（完整时） ——
    if (!f.headDetached) {
      let expr = 'idle';
      if (f.hitFlash > 0) expr = 'hurt';
      else if (f.attack) expr = 'attack';
      else if (f.hp < f.maxHp * 0.3) expr = 'hurt';
      drawHead(c, d, 0, -HEAD_OFFSET + bob * 0.6, expr);
    } else {
      // 断颈
      c.fillStyle = '#7a0b10';
      c.beginPath(); c.ellipse(0, -194, 12, 7, 0, 0, 6.283); c.fill();
      c.strokeStyle = outline; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#c81420';
      c.beginPath(); c.ellipse(0, -193, 6, 3.2, 0, 0, 6.283); c.fill();
    }

    // —— 副手 ——
    let offElbow = [-40, -160 + bob * 0.5];
    let offHand = [-10, -176 + bob * 0.7];
    if (f.guarding) { offElbow = [-38, -164]; offHand = [-4, -188]; }
    if (f.attack) { offElbow = [-44, -152]; offHand = [-30, -134]; }
    capsule(c, -32, -180, offElbow[0], offElbow[1], 18, d.skin, outline);
    capsule(c, offElbow[0], offElbow[1], offHand[0], offHand[1], 16, d.skin, outline);
    c.fillStyle = d.skin; c.strokeStyle = outline; c.lineWidth = 2.2;
    c.beginPath(); c.arc(offHand[0], offHand[1], 8.5, 0, 6.283); c.fill(); c.stroke();
    c.strokeStyle = d.shortsTrim; c.lineWidth = 2;
    c.beginPath(); c.arc(offHand[0], offHand[1], 5.5, 0.2, 2.4); c.stroke();

    // —— 持剑手姿势 ——
    const idleBob = Math.sin(now * 2.4 + f.bobSeed) * 1.5;
    let elbow, hand, bladeAngle;
    if (f.guarding) {
      elbow = [44, -162]; hand = [53, -184 + idleBob * 0.25]; bladeAngle = -1.18;
    } else if (atk && !heavy) {
      if (t < 0.30) {
        const k = t / 0.30;
        elbow = [28, -162]; hand = [lerp(46, 18, k), -170]; bladeAngle = -0.05;
      } else if (t < 0.62) {
        elbow = [62, -170]; hand = [96, -171]; bladeAngle = 0.0;
      } else {
        const k = (t - 0.62) / 0.38;
        elbow = [52, -164]; hand = [lerp(96, 58, k), -170]; bladeAngle = -0.12;
      }
    } else if (atk && heavy) {
      if (t < 0.42) {
        const k = t / 0.42;
        elbow = [26, -184]; hand = [lerp(46, 14, k), -214]; bladeAngle = -2.15;
      } else if (t < 0.68) {
        elbow = [62, -166]; hand = [94, -150]; bladeAngle = 0.42;
      } else {
        const k = (t - 0.68) / 0.32;
        elbow = [52, -162]; hand = [lerp(94, 58, k), -170]; bladeAngle = lerp(0.42, -0.1, k);
      }
    } else {
      elbow = [44, -162 + idleBob * 0.5]; hand = [58, -170 + idleBob]; bladeAngle = -0.18 + Math.sin(now * 2 + f.bobSeed) * 0.02;
    }

    // 重斩刀光
    if (atk && heavy) {
      const tt = clamp(atk.t / atk.dur, 0, 1);
      if (tt > 0.30 && tt < 0.80) {
        const alpha = Math.sin(((tt - 0.30) / 0.50) * Math.PI) * 0.62;
        c.save();
        c.globalAlpha = alpha; c.lineCap = 'round';
        c.strokeStyle = '#ffd9b3'; c.lineWidth = 8;
        c.beginPath(); c.arc(36, -172, 122, -2.15, 0.48); c.stroke();
        c.strokeStyle = '#ff4b3e'; c.lineWidth = 2.5;
        c.beginPath(); c.arc(36, -172, 113, -2.05, 0.42); c.stroke();
        c.restore();
      }
    }

    // 持剑手臂
    capsule(c, 32, -180, elbow[0], elbow[1], 20, d.skin, outline);
    capsule(c, elbow[0], elbow[1], hand[0], hand[1], 17, d.skin, outline);

    // 剑
    const ux = Math.cos(bladeAngle), uy = Math.sin(bladeAngle);
    const bladeLen = 126;
    const bx = hand[0] + ux * bladeLen, by = hand[1] + uy * bladeLen;
    const px = -uy, py = ux;
    c.lineCap = 'round';
    // 握把
    c.strokeStyle = '#2a1710'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(hand[0] - ux * 14, hand[1] - uy * 14); c.lineTo(hand[0] + ux * 10, hand[1] + uy * 10); c.stroke();
    // 剑身
    c.strokeStyle = outline; c.lineWidth = 6.5;
    c.beginPath(); c.moveTo(hand[0] + ux * 16, hand[1] + uy * 16); c.lineTo(bx, by); c.stroke();
    const grad = c.createLinearGradient(hand[0], hand[1], bx, by);
    grad.addColorStop(0, '#8fa5b8'); grad.addColorStop(0.45, '#f8fdff'); grad.addColorStop(1, '#c9dbe8');
    c.strokeStyle = grad; c.lineWidth = 2.8;
    c.beginPath(); c.moveTo(hand[0] + ux * 16, hand[1] + uy * 16); c.lineTo(bx, by); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.88)'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(hand[0] + ux * 20 + px * 0.6, hand[1] + uy * 20 + py * 0.6); c.lineTo(bx - ux * 8 + px * 0.4, by - uy * 8 + py * 0.4); c.stroke();
    // 护手盘
    c.fillStyle = '#d0a33c'; c.strokeStyle = outline; c.lineWidth = 2.2;
    c.beginPath(); c.arc(hand[0] + ux * 6, hand[1] + uy * 6, 12, 0, 6.283); c.fill(); c.stroke();
    c.fillStyle = '#7a5a1d';
    c.beginPath(); c.arc(hand[0] + ux * 6, hand[1] + uy * 6, 4.2, 0, 6.283); c.fill();
    // 持剑手
    c.fillStyle = d.skin; c.strokeStyle = outline; c.lineWidth = 2.2;
    c.beginPath(); c.arc(hand[0], hand[1], 9.2, 0, 6.283); c.fill(); c.stroke();
    c.strokeStyle = d.shortsTrim; c.lineWidth = 2;
    c.beginPath(); c.arc(hand[0], hand[1], 5.8, 0.2, 2.4); c.stroke();

    if (f.hitFlash > 0) {
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = Math.min(0.35, f.hitFlash * 1.6);
      c.fillStyle = '#ff2a20';
      c.beginPath(); c.ellipse(0, -145, 60, 95, 0, 0, 6.283); c.fill();
      c.restore();
    }

    c.restore();
  }

  function drawDetachedHead(c, f) {
    if (!f.head) return;
    const h = f.head;
    c.save();
    c.translate(h.x, h.y);
    c.rotate(h.rot);
    c.scale(f.facing, 1);
    drawHead(c, f.def, 0, 0, 'dead');
    // 头上沾血
    c.save();
    c.fillStyle = 'rgba(178,12,20,.9)';
    c.beginPath(); c.ellipse(-14, -20, 9, 5, -0.45, 0, 6.283); c.fill();
    c.beginPath(); c.ellipse(10, -14, 6, 4, 0.25, 0, 6.283); c.fill();
    c.beginPath(); c.ellipse(17, 2, 4, 7, 0.1, 0, 6.283); c.fill();
    c.beginPath(); c.ellipse(-18, 7, 5, 3, 0.6, 0, 6.283); c.fill();
    c.strokeStyle = 'rgba(155,8,16,.92)'; c.lineWidth = 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-12, -17); c.quadraticCurveTo(-11, -6, -13, 3); c.stroke();
    c.beginPath(); c.moveTo(9, -11); c.quadraticCurveTo(9, 0, 12, 8); c.stroke();
    c.fillStyle = 'rgba(255,80,70,.35)';
    c.beginPath(); c.ellipse(-15, -21, 3, 1.5, -0.45, 0, 6.283); c.fill();
    c.restore();
    c.restore();
  }

  // ------------------------------------------------------------
  // 游戏状态
  // ------------------------------------------------------------
  const G = {
    mode: 'menu',              // menu | fight | ended
    player: null, enemy: null,
    playerDef: null,
    opponents: [], round: 0,
    time: 0, totalTime: 0,
    introTimer: 0, pendingEnd: null,
    slowmo: 0, shake: 0,
    particles: [], sparks: [], floaters: [], decals: [], wallBlood: [],
    announce: null,
    guardToggle: false,
    stats: { hits: 0, kills: 0, beheads: 0 }
  };

  function makeFighter(def, x, facing, isPlayer, round) {
    // 花俊篇：花俊的战斗力减半（血量、攻击力、AI 攻击欲望与招架反应全部 ×0.5）
    const statMul = def.id === 'huajun' ? 0.5 : 1;
    const maxHp = Math.max(1, Math.round(def.hp * statMul));
    const f = {
      def, isPlayer, x, facing,
      state: 'idle',
      hp: maxHp, maxHp,
      speed: def.speed, power: def.power * statMul, reach: def.reach,
      attack: null, cooldown: 0, stagger: 0, hitFlash: 0,
      wantGuard: false, guarding: false, guardStart: -10,
      bleedTime: 0, wounds: 0, woundMarks: [],
      decapTime: 0, bodyTilt: 0, headDetached: false, head: null,
      move: 0, walkPhase: 0, bobSeed: Math.random() * 6.283,
      clickMoveTimer: 0, clickMoveDir: 0,
      ai: isPlayer ? null : {
        timer: 0.35, move: 0, guardTimer: 0,
        aggression: (0.42 + round * 0.16) * statMul,
        reaction: (0.15 + round * 0.14) * statMul
      }
    };
    if (!isPlayer) f.speed = def.speed * (0.92 + round * 0.055);
    return f;
  }

  function startGame(defId) {
    SFX.init();
    const def = ROSTER.find((d) => d.id === defId && d.id !== 'huajun') || ROSTER[0];
    G.playerDef = def;
    // 花俊篇：对手固定为花俊，单场处决战
    G.opponents = [ROSTER.find((d) => d.id === 'huajun')];
    G.round = 0;
    G.stats = { hits: 0, kills: 0, beheads: 0 };
    G.totalTime = 0;
    G.player = makeFighter(def, 340, 1, true, 0);
    G.player.hp = G.player.maxHp;
    el('menu').classList.add('hidden');
    el('endScreen').classList.add('hidden');
    el('hud').classList.remove('hidden');
    startRound();
  }

  function startRound() {
    G.mode = 'fight';
    G.introTimer = 1.35;
    G.pendingEnd = null;
    G.slowmo = 0;
    G.shake = 0;
    G.particles = []; G.sparks = []; G.floaters = []; G.decals = []; G.wallBlood = [];
    G.enemy = makeFighter(G.opponents[G.round], 940, -1, false, G.round);
    const p = G.player;
    p.x = 340; p.facing = 1; p.state = 'idle';
    p.attack = null; p.cooldown = 0; p.stagger = 0; p.hitFlash = 0;
    p.wantGuard = false; p.guarding = false; p.guardStart = -10;
    p.clickMoveTimer = 0; p.clickMoveDir = 0;
    G.guardToggle = false; syncGuardButton();
    p.bleedTime = 0; p.wounds = Math.max(0, p.wounds - 2);
    p.woundMarks = p.woundMarks.slice(-3);
    p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.30));
    p.headDetached = false; p.head = null; p.bodyTilt = 0; p.decapTime = 0;
    p.move = 0; p.walkPhase = 0;
    G.announce = {
      title: G.opponents.length === 1 ? '处决叫花子' : '最终战',
      sub: '对手：' + G.opponents[G.round].name + ' · ' + G.opponents[G.round].nick,
      time: 1.35, dur: 1.35
    };
    el('roundTag').textContent = G.opponents.length === 1 ? '处决战 · 叫花子' : '第 ' + (G.round + 1) + ' 场 / ' + G.opponents.length;
    el('pNick').textContent = p.def.nick; el('pName').textContent = p.def.name;
    el('pMax').textContent = p.maxHp;
    el('eName').textContent = G.enemy.def.name; el('eNick').textContent = G.enemy.def.nick;
    el('eMax').textContent = G.enemy.maxHp;
    el('touchBar').classList.remove('hidden');
    updateHUD();
  }

  function showMenu() {
    G.mode = 'menu';
    G.player = null; G.enemy = null;
    G.particles = []; G.sparks = []; G.floaters = []; G.decals = []; G.wallBlood = [];
    G.announce = null; G.pendingEnd = null; G.slowmo = 0; G.shake = 0;
    G.guardToggle = false; syncGuardButton();
    el('menu').classList.remove('hidden');
    el('endScreen').classList.add('hidden');
    el('hud').classList.add('hidden');
    el('touchBar').classList.add('hidden');
  }

  function showEnd(champion, winner) {
    G.mode = 'ended';
    G.shake = 0;
    G.slowmo = 0;
    el('hud').classList.add('hidden');
    el('touchBar').classList.add('hidden');
    el('endKicker').textContent = champion ? 'TARGET ELIMINATED' : 'YOU DIED';
    el('endTitle').textContent = champion ? '花俊已被斩首' : '你被斩首';
    if (champion) {
      el('endSub').textContent = '花俊的头颅滚落在剑台边，身首异处。';
    } else {
      const winnerName = winner ? winner.def.name : '对手';
      el('endSub').textContent = '败给：' + (winner ? winnerName + ' · ' + winner.def.nick : '对手') + '。下次先把剑抬起来。';
    }
    el('endStats').innerHTML =
      '<div class="cell"><b>' + Math.floor(G.totalTime) + 's</b><span>总用时</span></div>' +
      '<div class="cell"><b>' + G.stats.hits + '</b><span>命中次数</span></div>' +
      '<div class="cell"><b>' + G.stats.kills + '</b><span>斩首数</span></div>';
    el('endScreen').classList.remove('hidden');
  }

  function snapDecapPose(f) {
    if (!f || !f.head) return;
    const h = f.head;
    h.x = clamp(f.x - f.facing * 235, 110, W - 90);
    h.y = FLOOR - 24;
    h.rot = (f.facing < 0 ? 1 : -1) * 1.42;
    h.vx = 0; h.vy = 0; h.vr = 0;
    f.bodyTilt = -1.26;
    f.decapTime = Math.max(f.decapTime, 1.2);
  }

  function spawnHeadBloodBurst(f) {
    if (!f || !f.head) return;
    const h = f.head;
    // 头颅落地处喷溅的血花（冻结在结局画面里）
    for (let i = 0; i < 38; i++) {
      const ang = rand(-Math.PI * 0.96, -Math.PI * 0.04);
      const dist = rand(20, 125);
      G.particles.push({
        x: h.x + Math.cos(ang) * dist * 1.15,
        y: FLOOR - 10 + Math.sin(ang) * dist * 0.78,
        vx: 0, vy: 0,
        size: rand(2.2, 7.5), life: 1, maxLife: 1,
        color: Math.random() < 0.3 ? '#ff4034' : (Math.random() < 0.5 ? '#c41118' : '#8e0a10'),
        floor: 999
      });
    }
    for (let i = 0; i < 14; i++) {
      addDecal(h.x + rand(-120, 120), FLOOR + rand(-2, 18), rand(5, 24), rand(0.35, 0.68));
    }
  }

  function finishRound(pe) {
    if (pe.victim.isPlayer) {
      showEnd(false, pe.winner);
      return;
    }
    G.stats.kills++;
    if (pe.victim.headDetached) G.stats.beheads++;
    if (G.round >= G.opponents.length - 1) {
      showEnd(true, pe.winner);
    } else {
      G.round++;
      startRound();
    }
  }

  // ------------------------------------------------------------
  // 战斗逻辑
  // ------------------------------------------------------------
  function startAttack(f, type) {
    if (f.state !== 'idle' || f.attack || f.stagger > 0 || f.cooldown > 0 || f.hp <= 0) return;
    const heavy = type === 'heavy';
    if (f.isPlayer) { G.guardToggle = false; syncGuardButton(); }
    f.attack = { type, t: 0, dur: heavy ? 0.72 : 0.36, hitAt: heavy ? 0.36 : 0.13, hitDone: false };
    f.wantGuard = false; f.guarding = false; f.move = 0;
    if (f.ai) { f.ai.guardTimer = 0; f.ai.move = 0; }
    SFX.whoosh(heavy);
  }

  function tryHit(att, def) {
    if (!att.attack || def.state === 'decap' || def.hp <= 0) return;
    const heavy = att.attack.type === 'heavy';
    const range = (heavy ? 214 : 176) * att.reach;
    const dist = Math.abs(def.x - att.x);
    const facingOK = (def.x - att.x) * att.facing > 0;
    const hx = def.x - def.facing * 16;
    const hy = FLOOR - 148;
    if (!facingOK || dist > range) return;

    const raw = (heavy ? 24 : 11) * (att.power / 16);

    if (def.guarding) {
      const perfect = (G.time - def.guardStart) < 0.22;
      if (perfect) {
        spawnSparks(hx, hy, 20, '#ffe6a3');
        G.shake = Math.max(G.shake, 8);
        SFX.parry();
        addFloater(hx, hy - 44, '完美招架!', '#ffe08a', 19);
        att.stagger = 0.82; att.attack = null; att.cooldown = 0.2; att.wantGuard = false;
        if (att.ai) att.ai.timer = 0.6;
        att.x -= att.facing * 22;
        return;
      }
      const chip = raw * 0.18;
      def.hp = Math.max(1, def.hp - chip);
      def.hitFlash = 0.10;
      att.stagger = 0.34; att.attack = null; att.cooldown = 0.15; att.wantGuard = false;
      if (att.ai) att.ai.timer = 0.35;
      addFloater(hx, hy - 30, '格挡 -' + Math.round(chip), '#ffd27a', 15);
      spawnSparks(hx, hy, 12, '#ffd27a');
      G.shake = Math.max(G.shake, 4);
      SFX.clang();
      return;
    }

    // 命中
    if (def.isPlayer) { G.guardToggle = false; syncGuardButton(); }
    def.hp -= raw;
    def.hitFlash = 0.22;
    def.stagger = heavy ? 0.32 : 0.14;
    def.wantGuard = false; def.guarding = false; def.attack = null; def.cooldown = 0.2;
    if (def.ai) { def.ai.guardTimer = 0; def.ai.move = 0; }
    def.wounds = Math.min(6, def.wounds + 1);
    def.bleedTime = 4.2;
    def.woundMarks.push({
      x: rand(-28, 28), y: rand(-170, -95), r: rand(8, 14),
      a: rand(-0.9, 0.9), w: heavy ? 3.6 : 2.6
    });
    if (def.woundMarks.length > 8) def.woundMarks.shift();

    def.x += -def.facing * (heavy ? 20 : 9);
    att.x += att.facing * (heavy ? 8 : 4);

    spawnBlood(hx, hy, att.facing, 1, heavy ? 38 : 22);
    addFloater(hx, hy - 58, (heavy ? '-' : '-') + Math.round(raw), heavy ? '#ff5a4f' : '#ffd6cc', heavy ? 25 : 17);
    G.shake = Math.max(G.shake, heavy ? 18 : 10);
    SFX.hit(heavy);
    if (att.isPlayer) G.stats.hits++;

    if (def.hp <= 0) {
      def.hp = 0;
      startDecap(def, att);
    }
  }

  function startDecap(victim, killer) {
    if (victim.state === 'decap') return;
    victim.state = 'decap';
    victim.decapTime = 0;
    victim.attack = null; victim.stagger = 0; victim.wantGuard = false; victim.guarding = false;
    victim.hp = 0;
    const hx = victim.x;
    const hy = FLOOR - HEAD_OFFSET;
    victim.headDetached = true;
    victim.head = {
      x: hx, y: hy,
      vx: -victim.facing * rand(150, 220),
      vy: rand(-500, -430),
      rot: 0, vr: (Math.random() < 0.5 ? -1 : 1) * rand(5.5, 8.5)
    };
    G.slowmo = 1.18;
    G.shake = 28;
    spawnBlood(hx, FLOOR - 170, victim.facing * -1, 1.6, 64);
    for (let i = 0; i < 7; i++) {
      G.wallBlood.push({ x: victim.x + rand(-140, 140), y: rand(220, 430), r: rand(10, 34), a: rand(0.20, 0.46) });
    }
    for (let i = 0; i < 12; i++) addDecal(victim.x + rand(-70, 70), FLOOR + rand(-2, 18), rand(8, 32), rand(0.35, 0.7));

    addFloater(victim.x, FLOOR - 310, '斩 首 !', '#ff3b30', 46);
    SFX.behead();
    G.pendingEnd = { timer: 2.15, victim, winner: killer };
  }

  function updateDecap(f, dt) {
    f.decapTime += dt;
    const h = f.head;
    if (h) {
      h.x = clamp(h.x + h.vx * dt, 80, W - 80);
      h.y += h.vy * dt;
      h.vy += 1450 * dt;
      h.rot += h.vr * dt;
      if (h.y > FLOOR - 24) {
        h.y = FLOOR - 24;
        if (Math.abs(h.vy) > 90) {
          h.vy *= -0.32; h.vx *= 0.62; h.vr *= 0.62;
        } else {
          h.vy = 0; h.vr = 0; h.vx *= 0.7;
        }
      }
      if (Math.random() < dt * 18) addDecal(h.x + rand(-8, 8), FLOOR + rand(0, 14), rand(2, 5), 0.45);
    }
    const k = clamp((f.decapTime - 0.30) / 0.6, 0, 1);
    f.bodyTilt = -1.26 * easeOutCubic(k);

    // 断颈喷血
    if (f.decapTime < 1.35) {
      const neck = neckWorld(f);
      for (let i = 0; i < 3; i++) {
        const vx = f.facing * -1 * rand(40, 190) + rand(-90, 90);
        const vy = rand(-420, -110);
        G.particles.push({
          x: neck.x + rand(-8, 8), y: neck.y + rand(-4, 4),
          vx, vy, size: rand(2, 5.5), life: rand(0.6, 1.2), maxLife: 1.2,
          color: Math.random() < 0.25 ? '#ff3a2f' : '#a80d14', floor: rand(0, 18)
        });
      }
    }
  }

  function neckWorld(f) {
    const ly = -192;
    const a = f.bodyTilt;
    const rx = -ly * Math.sin(a);
    const ry = ly * Math.cos(a);
    return { x: f.x + f.facing * rx, y: FLOOR + ry };
  }

  function updateFighter(f, dt, opp) {
    f.cooldown = Math.max(0, f.cooldown - dt);
    f.stagger = Math.max(0, f.stagger - dt);
    f.hitFlash = Math.max(0, f.hitFlash - dt);

    if (f.state === 'decap') {
      updateDecap(f, dt);
      return;
    }
    if (f.state !== 'idle') return;

    // 流血
    if (f.bleedTime > 0) {
      f.bleedTime -= dt;
      const dps = 0.32 + f.wounds * 0.28;
      f.hp = Math.max(1, f.hp - dps * dt); // 流血不会直接杀死，最后一刀必须由斩击完成
      if (Math.random() < dt * 6) {
        G.particles.push({
          x: f.x + rand(-30, 30), y: FLOOR - rand(70, 175),
          vx: rand(-20, 20), vy: rand(20, 90), size: rand(1.5, 3.4),
          life: 0.7, maxLife: 0.7, color: '#a80d14', floor: rand(0, 12)
        });
      }
    }

    const was = f.guarding;
    f.guarding = !!f.wantGuard && !f.attack && f.stagger <= 0;
    if (f.guarding && !was) f.guardStart = G.time;

    if (f.attack) {
      const atk = f.attack;
      atk.t += dt;
      if (!atk.hitDone && atk.t >= atk.hitAt) {
        atk.hitDone = true;
        tryHit(f, opp);
      }
      if (f.attack && f.attack === atk && atk.t >= atk.dur) {
        f.attack = null;
        f.cooldown = atk.type === 'heavy' ? 0.30 : 0.10;
      }
      return;
    }

    if (f.stagger <= 0) {
      if (f.guarding) f.move = 0;
      f.x += f.facing * f.move * f.speed * dt;
      f.x = clamp(f.x, 110, W - 110);
      if (Math.abs(f.move) > 0) f.walkPhase += dt * 11;
    }
  }

  function updateAI(e, p, dt) {
    if (!e.ai) return;
    const dist = p.x - e.x; // 右侧敌人到左侧玩家的距离：敌人在右，dist 为负？p.x(340) - e.x(940) = -600
    const gap = Math.abs(dist);
    const ai = e.ai;

    if (e.state !== 'idle') { e.wantGuard = false; return; }

    if (ai.guardTimer > 0) {
      ai.guardTimer -= dt;
      e.wantGuard = true; e.move = 0;
      return;
    }
    e.wantGuard = false;

    // 看到玩家起手，概率抬剑格挡
    if (p.attack && !p.attack.hitDone && gap < 235 && !e.attack && e.stagger <= 0) {
      if (Math.random() < ai.reaction * dt * 7.5) {
        ai.guardTimer = 0.26 + Math.random() * 0.12;
        ai.timer = ai.guardTimer;
        e.wantGuard = true; e.move = 0;
        return;
      }
    }

    if (e.stagger > 0 || e.attack) { e.move = 0; return; }

    ai.timer -= dt;
    if (ai.timer > 0) return;

    const r = Math.random();
    const aggr = ai.aggression;

    if (gap > 190) {
      e.move = 1; // 朝玩家前进（敌人在右侧，facing=-1，move=1 向左）
      ai.timer = 0.13 + Math.random() * 0.12;
    } else if (gap < 108) {
      e.move = r < 0.65 ? -1 : 0;
      ai.timer = 0.18 + Math.random() * 0.1;
    } else {
      if (r < 0.20 + aggr * 0.25) {
        startAttack(e, 'light');
        ai.timer = 0.32 + Math.random() * 0.22;
      } else if (r < 0.28 + aggr * 0.34) {
        startAttack(e, 'heavy');
        ai.timer = 0.55 + Math.random() * 0.18;
      } else if (r < 0.68) {
        ai.guardTimer = 0.22 + Math.random() * 0.28;
        ai.timer = ai.guardTimer;
        e.wantGuard = true; e.move = 0;
      } else if (r < 0.86) {
        e.move = 1; ai.timer = 0.14 + Math.random() * 0.1;
      } else {
        e.move = -1; ai.timer = 0.18;
      }
    }
  }

  // ------------------------------------------------------------
  // 粒子与血液
  // ------------------------------------------------------------
  function spawnBlood(x, y, dir, power, count) {
    for (let i = 0; i < count; i++) {
      const ang = rand(-1.25, 1.25);
      const speed = rand(120, 480) * (power || 1);
      G.particles.push({
        x: x + rand(-12, 12), y: y + rand(-22, 22),
        vx: dir * Math.cos(ang) * speed + rand(-40, 40),
        vy: -Math.abs(Math.sin(ang) * speed) - rand(20, 130),
        size: rand(2, 6.5),
        life: rand(0.55, 1.25), maxLife: 1.25,
        color: Math.random() < 0.22 ? '#ff4034' : (Math.random() < 0.5 ? '#c41118' : '#8e0a10'),
        floor: rand(0, 22)
      });
    }
    // 血雾
    for (let i = 0; i < Math.ceil(count / 4); i++) {
      G.particles.push({
        x: x + rand(-15, 15), y: y + rand(-15, 15),
        vx: dir * rand(20, 120), vy: rand(-90, -10),
        size: rand(6, 14), life: rand(0.25, 0.55), maxLife: 0.55,
        color: 'rgba(190,15,20,.35)', mist: true, floor: 0
      });
    }
  }

  function spawnSparks(x, y, count, color) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, Math.PI * 2), sp = rand(90, 420);
      G.sparks.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
        life: rand(0.15, 0.42), maxLife: 0.42, size: rand(1.2, 3.2),
        color: color || '#ffe6a3'
      });
    }
  }

  function addFloater(x, y, text, color, size) {
    G.floaters.push({ x, y, text, color: color || '#fff', size: size || 18, life: 1.05, maxLife: 1.05 });
  }

  function addDecal(x, y, r, alpha) {
    G.decals.push({ x, y, r, a: alpha });
    if (G.decals.length > 260) G.decals.shift();
  }

  function updateParticles(dt, dtReal) {
    for (let i = G.particles.length - 1; i >= 0; i--) {
      const p = G.particles[i];
      p.life -= dt;
      if (p.life <= 0) { G.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.mist) {
        p.vx *= 0.98; p.vy *= 0.98;
      } else {
        p.vy += 1150 * dt;
        if (p.y > FLOOR + p.floor && p.vy > 0) {
          addDecal(p.x, FLOOR + p.floor, p.size * rand(1.8, 4.2), rand(0.28, 0.6));
          G.particles.splice(i, 1);
        }
      }
    }
    for (let i = G.sparks.length - 1; i >= 0; i--) {
      const s = G.sparks[i];
      s.life -= dtReal;
      if (s.life <= 0) { G.sparks.splice(i, 1); continue; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 500 * dt;
    }
    for (let i = G.floaters.length - 1; i >= 0; i--) {
      const f = G.floaters[i];
      f.life -= dtReal;
      if (f.life <= 0) { G.floaters.splice(i, 1); continue; }
      f.y -= 46 * dtReal;
    }
  }

  // ------------------------------------------------------------
  // 主循环
  // ------------------------------------------------------------
  let lastTs = 0;

  function update(dtReal) {
    if (G.mode === 'ended') return; // 结局字幕出现后定格在头颅落地画面
    G.time += dtReal;
    if (G.announce) {
      G.announce.time -= dtReal;
      if (G.announce.time <= 0) G.announce = null;
    }
    if (G.slowmo > 0) G.slowmo = Math.max(0, G.slowmo - dtReal);
    G.shake = Math.max(0, G.shake - 58 * dtReal);
    const timeScale = G.slowmo > 0 ? 0.30 : 1;
    const dt = dtReal * timeScale;

    updateParticles(dt, dtReal);

    if (G.mode !== 'fight' || !G.player || !G.enemy) return;
    if (G.introTimer > 0) { G.introTimer -= dtReal; return; }

    const p = G.player, e = G.enemy;
    G.totalTime += dtReal;

    // 玩家输入：全部来自鼠标点击，不再读取键盘
    p.wantGuard = !!G.guardToggle;
    if (p.clickMoveTimer > 0) {
      p.clickMoveTimer -= dtReal;
      if (p.clickMoveTimer > 0) p.move = p.clickMoveDir;
      else { p.move = 0; p.clickMoveDir = 0; }
    } else {
      p.move = 0;
    }

    updateAI(e, p, dt);
    updateFighter(p, dt, e);
    updateFighter(e, dt, p);

    // 不允许穿过彼此
    const minD = 112;
    if (e.x - p.x < minD) {
      const overlap = minD - (e.x - p.x);
      p.x -= overlap / 2; e.x += overlap / 2;
    }
    p.x = clamp(p.x, 110, e.x - minD);
    e.x = clamp(e.x, p.x + minD, W - 110);

    // 结束回合
    if (G.pendingEnd) {
      G.pendingEnd.timer -= dtReal;
      if (G.pendingEnd.timer <= 0) {
        const pe = G.pendingEnd;
        G.pendingEnd = null;
        snapDecapPose(pe.victim);
        G.particles.length = 0;
        G.sparks.length = 0;
        G.floaters.length = 0;
        G.announce = null;
        spawnHeadBloodBurst(pe.victim);
        finishRound(pe);
      }
    }
  }

  function updateHUD() {
    const p = G.player, e = G.enemy;
    if (!p || !e) return;
    el('pBar').style.width = clamp(p.hp / p.maxHp * 100, 0, 100) + '%';
    el('eBar').style.width = clamp(e.hp / e.maxHp * 100, 0, 100) + '%';
    el('pHp').textContent = Math.ceil(Math.max(0, p.hp));
    el('eHp').textContent = Math.ceil(Math.max(0, e.hp));
    el('pWound').textContent = p.wounds > 0 ? '🩸 ' + p.wounds : '';
    el('eWound').textContent = e.wounds > 0 ? '🩸 ' + e.wounds : '';
    el('bleedWarn').classList.toggle('on', (p.bleedTime > 0 || e.bleedTime > 0) && G.mode === 'fight');
  }

  function drawDecals() {
    for (const w of G.wallBlood) {
      ctx.save(); ctx.globalAlpha = w.a; ctx.fillStyle = '#7c0a10';
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(w.x + w.r * 0.9, w.y - w.r * 0.5, w.r * 0.35, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(w.x - w.r * 0.8, w.y + w.r * 0.5, w.r * 0.25, 0, 6.283); ctx.fill();
      ctx.restore();
    }
    for (const d of G.decals) {
      ctx.save();
      ctx.globalAlpha = d.a;
      ctx.fillStyle = '#6e080c';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, d.r, d.r * 0.34, 0, 0, 6.283);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const p of G.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = p.mist ? a * 0.7 : Math.min(1, a * 2.2);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      if (p.mist) ctx.arc(p.x, p.y, p.size * (1.3 - a * 0.5), 0, 6.283);
      else ctx.arc(p.x, p.y, p.size, 0, 6.283);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSparks() {
    for (const s of G.sparks) {
      const a = clamp(s.life / s.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = s.color; ctx.lineWidth = s.size; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03); ctx.stroke();
      ctx.restore();
    }
  }

  function drawFloaters() {
    for (const f of G.floaters) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 2.2);
      ctx.font = '900 ' + f.size + 'px "Arial Black","PingFang SC","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, f.size * 0.18);
      ctx.strokeStyle = 'rgba(0,0,0,.7)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  function drawAnnounce() {
    const a = G.announce;
    if (!a) return;
    const p = 1 - a.time / a.dur;
    const alpha = Math.min(1, Math.min(p * 7, (1 - p) * 7));
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(0,0,0,.46)';
    ctx.fillRect(0, 286, W, 138);
    ctx.strokeStyle = 'rgba(240,184,76,.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(200, 286); ctx.lineTo(1080, 286); ctx.moveTo(200, 424); ctx.lineTo(1080, 424); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 76px Impact,"Arial Black","PingFang SC",sans-serif';
    ctx.lineWidth = 10; ctx.strokeStyle = '#4b0b10';
    ctx.strokeText(a.title, W / 2, 346);
    ctx.fillStyle = '#f4ede1';
    ctx.fillText(a.title, W / 2, 346);
    ctx.font = '700 20px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = '#f0b84c';
    ctx.fillText(a.sub, W / 2, 398);
    ctx.restore();
  }

  function render() {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const shx = G.shake > 0 ? rand(-G.shake, G.shake) * 0.55 : 0;
    const shy = G.shake > 0 ? rand(-G.shake, G.shake) * 0.38 : 0;

    ctx.save();
    ctx.translate(shx, shy);

    // 背景
    if (bgCanvas) ctx.drawImage(bgCanvas, 0, 0, W, H);
    else { ctx.fillStyle = '#0b0d14'; ctx.fillRect(0, 0, W, H); }

    // 动态灯光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pulse = 0.045 + Math.sin(G.time * 1.1) * 0.015;
    const rg = ctx.createRadialGradient(640, 70, 10, 640, 70, 520);
    rg.addColorStop(0, 'rgba(255,90,60,' + pulse + ')');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, W, 620);
    ctx.restore();

    if (G.mode !== 'menu') {
      drawDecals();
      if (G.enemy) drawFighter(ctx, G.enemy, G.time);
      if (G.player) drawFighter(ctx, G.player, G.time);
      drawParticles();
      drawSparks();
      if (G.enemy && G.enemy.head) drawDetachedHead(ctx, G.enemy);
      if (G.player && G.player.head) drawDetachedHead(ctx, G.player);
      drawFloaters();
    }

    // 暗角
    const vg = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.25, W / 2, H * 0.48, H * 0.86);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,.62)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

    drawAnnounce();
    ctx.restore();

    if (G.mode === 'fight') updateHUD();
  }

  function loop(ts) {
    if (!lastTs) lastTs = ts;
    let dtReal = (ts - lastTs) / 1000;
    lastTs = ts;
    dtReal = Math.min(0.05, Math.max(0, dtReal));
    update(dtReal);
    render();
    requestAnimationFrame(loop);
  }

  // ------------------------------------------------------------
  // 菜单与输入绑定
  // ------------------------------------------------------------
  function buildRosterCards() {
    const box = el('roster');
    box.innerHTML = '';
    ROSTER.filter((d) => d.id !== 'huajun').forEach((def) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'fighter-card';
      card.style.setProperty('--accent', def.accent);
      card.style.setProperty('--glow', def.glow);
      const statHtml = [
        ['血量', def.hp, 160], ['速度', def.speed, 280], ['力量', def.power, 24]
      ].map(([label, val, max]) =>
        '<div class="stat-row"><span>' + label + '</span><div class="stat-track"><i style="width:' +
        Math.round(val / max * 100) + '%"></i></div><b>' + val + '</b></div>'
      ).join('');
      card.innerHTML =
        '<div class="portrait-wrap"><canvas width="180" height="194"></canvas></div>' +
        '<div class="c-name">' + def.name + '<span class="nick">' + def.nick + '</span></div>' +
        '<div class="c-tag">' + def.tag + '</div>' +
        '<div class="c-stats">' + statHtml + '</div>';
      box.appendChild(card);
      drawPortrait(card.querySelector('canvas'), def);
      card.addEventListener('click', () => { SFX.init(); startGame(def.id); });
    });
    // 返回主页：作为网格第 4 项，手机端与第二排角色卡同一排
    const back = document.createElement('a');
    back.className = 'back-home';
    back.href = '/';
    back.textContent = '← 返回主页';
    back.setAttribute('aria-label', '返回主页');
    box.appendChild(back);
  }

  function syncGuardButton() {
    const btn = document.querySelector('#touchBar button[data-key="guard"]');
    if (btn) btn.classList.toggle('active', !!G.guardToggle);
  }

  function nudgePlayer(dir) {
    const p = G.player;
    if (!p || G.mode !== 'fight' || p.state !== 'idle' || p.stagger > 0 || p.attack) return;
    if (G.guardToggle) { G.guardToggle = false; syncGuardButton(); }
    p.clickMoveDir = dir;
    p.clickMoveTimer = 0.28; // 点击一次向该方向迈一步（约 63px）
    p.walkPhase += 1.7;
  }

  function clickAttack(type) {
    const p = G.player;
    if (!p || G.mode !== 'fight') return;
    if (p.state !== 'idle' || p.attack || p.stagger > 0 || p.cooldown > 0) return;
    startAttack(p, type);
  }

  function bindInput() {
    // 点击/触摸画布任意位置：直接发出重斩（鼠标左键或手指点屏幕）
    canvas.addEventListener('pointerdown', (e) => {
      if (G.mode !== 'fight') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return; // 只响应鼠标左键
      e.preventDefault();
      SFX.init();
      clickAttack('heavy');
    });

    // 游戏操作只使用鼠标点击（触屏点击同样适用），不绑定键盘。
    document.querySelectorAll('#touchBar button').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        SFX.init();
        if (G.mode !== 'fight') return;
        const act = btn.dataset.key;
        if (act === 'a') nudgePlayer(-1);
        else if (act === 'd') nudgePlayer(1);
        else if (act === 'j') clickAttack('light');
        else if (act === 'k') clickAttack('heavy');
        else if (act === 'guard') {
          G.guardToggle = !G.guardToggle;
          syncGuardButton();
        }
      });
    });

    el('againBtn').addEventListener('click', showMenu);
    el('muteBtn').addEventListener('click', () => {
      SFX.init();
      SFX.muted = !SFX.muted;
      if (SFX.master) SFX.master.gain.value = SFX.muted ? 0 : 0.55;
      el('muteBtn').textContent = '音效：' + (SFX.muted ? '关' : '开');
    });
  }

  // ------------------------------------------------------------
  // 启动
  // ------------------------------------------------------------
  buildBackground();
  buildRosterCards();
  bindInput();
  requestAnimationFrame(loop);
})();
