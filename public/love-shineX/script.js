(() => {
  'use strict';

  const body = document.body;
  const envelopeGate = document.getElementById('envelope-gate');
  const openLetterBtn = document.getElementById('open-letter-btn');
  const topBar = document.getElementById('top-bar');
  const chapterPill = document.getElementById('chapter-pill');
  const progressBar = document.getElementById('progress-bar');
  const musicBtn = document.getElementById('music-btn');
  const happinessCard = document.getElementById('happiness-card');

  const btnYes = document.getElementById('btn-yes');
  const btnThink = document.getElementById('btn-think');
  const playfulReply = document.getElementById('playful-reply');
  const confessionCard = document.getElementById('confession-card');
  const certificateCard = document.getElementById('certificate-card');
  const certDateEl = document.getElementById('cert-date');
  const btnReplay = document.getElementById('btn-replay');

  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const lightboxClose = document.getElementById('lightbox-close');

  /* ==================== 温柔八音盒旋律（纯 Web Audio，无需外部音频文件） ==================== */
  class GentleMusicBox {
    constructor() {
      this.ctx = null;
      this.isPlaying = false;
      this.timer = null;
      this.step = 0;
      // 温暖的 C 大调 / Fmaj7 / G / Am 抒情分解和弦（Hz）
      this.notes = [
        523.25, 659.25, 783.99, 987.77, // Cmaj7
        659.25, 783.99, 1046.50, 783.99,
        440.00, 523.25, 659.25, 783.99, // Am7
        523.25, 659.25, 880.00, 659.25,
        349.23, 440.00, 523.25, 659.25, // Fmaj7
        440.00, 523.25, 698.46, 523.25,
        392.00, 493.88, 587.33, 783.99, // G6
        587.33, 659.25, 783.99, 659.25
      ];
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return true;
    }

    playNote(freq, duration = 1.6, volume = 0.045) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const overtone = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const overtoneGain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(freq * 2, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(volume, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      overtoneGain.gain.setValueAtTime(0.0001, now);
      overtoneGain.gain.exponentialRampToValueAtTime(volume * 0.22, now + 0.02);
      overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + duration * 0.55);

      osc.connect(gain);
      overtone.connect(overtoneGain);
      overtoneGain.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      overtone.start(now);
      osc.stop(now + duration + 0.05);
      overtone.stop(now + duration + 0.05);
    }

    start() {
      const customBgm = document.getElementById('custom-bgm');
      if (customBgm) {
        customBgm.play().catch(() => {});
        this.isPlaying = true;
        musicBtn.classList.add('playing');
        return;
      }
      if (!this.init() || this.isPlaying) return;
      this.isPlaying = true;
      musicBtn.classList.add('playing');
      const tick = () => {
        if (!this.isPlaying) return;
        const freq = this.notes[this.step % this.notes.length];
        this.playNote(freq);
        this.step += 1;
        this.timer = setTimeout(tick, 680);
      };
      tick();
    }

    stop() {
      const customBgm = document.getElementById('custom-bgm');
      if (customBgm) {
        customBgm.pause();
      }
      this.isPlaying = false;
      musicBtn.classList.remove('playing');
      if (this.timer) {
        clearTimeout(this.timer);
        this.timer = null;
      }
    }

    toggle() {
      if (this.isPlaying) {
        this.stop();
      } else {
        this.start();
      }
    }

    playCelebrateChord() {
      if (!this.init()) return;
      [523.25, 659.25, 783.99, 1046.50].forEach((f, idx) => {
        setTimeout(() => this.playNote(f, 2.2, 0.06), idx * 90);
      });
    }
  }

  const musicBox = new GentleMusicBox();

  /* ==================== 拆信仪式 ==================== */
  openLetterBtn.addEventListener('click', () => {
    envelopeGate.classList.add('opened');
    body.classList.remove('locked');
    topBar.classList.add('visible');
    musicBox.start();

    setTimeout(() => {
      envelopeGate.style.display = 'none';
      // 触发首屏元素显现
      document.querySelectorAll('.story-section:first-child .reveal').forEach((el) => {
        el.classList.add('in-view');
      });
    }, 850);
  });

  musicBtn.addEventListener('click', () => {
    musicBox.toggle();
  });

  /* ==================== 滚动进度与章节切换 ==================== */
  const sections = Array.from(document.querySelectorAll('.story-section'));

  function updateScrollProgress() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, scrollTop / maxScroll));
    progressBar.style.width = `${(ratio * 100).toFixed(1)}%`;

    let currentChapter = '致 小萱姐姐 👑';
    for (const sec of sections) {
      const rect = sec.getBoundingClientRect();
      if (rect.top <= window.innerHeight * 0.42) {
        currentChapter = sec.dataset.chapter || currentChapter;
      }
    }
    if (chapterPill.textContent !== currentChapter) {
      chapterPill.textContent = currentChapter;
    }
  }

  window.addEventListener('scroll', updateScrollProgress, { passive: true });

  /* ==================== 元素滚入显现 ==================== */
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          if (entry.target.contains(happinessCard) || entry.target === happinessCard) {
            happinessCard.classList.add('animated');
          }
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -36px 0px' }
  );

  document.querySelectorAll('.reveal').forEach((el) => revealObserver.observe(el));

  if (happinessCard) {
    const barObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            happinessCard.classList.add('animated');
            barObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.35 }
    );
    barObserver.observe(happinessCard);
  }

  /* ==================== 图片灯箱预览 ==================== */
  document.querySelectorAll('[data-zoom]').forEach((card) => {
    card.addEventListener('click', () => {
      const src = card.getAttribute('data-zoom');
      const caption = card.getAttribute('data-caption') || '';
      lightboxImg.src = src;
      lightboxImg.alt = caption;
      lightboxCaption.textContent = caption;
      lightbox.classList.add('open');
      lightbox.setAttribute('aria-hidden', 'false');
    });
  });

  function closeLightbox() {
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
  }

  lightboxClose.addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lightbox.classList.contains('open')) {
      closeLightbox();
    }
  });

  /* ==================== 告白互动按钮 ==================== */
  const thinkReplies = [
    '再想想也还是最喜欢你哦～',
    '80%的快乐都在等你点头呢 ✨',
    '今年的圣诞节，想牵着你的手一起过呀 🎄',
    '好啦，这个按钮也被我施了魔法，点它也是“我愿意” ♥'
  ];
  let thinkCount = 0;

  btnThink.addEventListener('click', () => {
    if (thinkCount >= thinkReplies.length - 1) {
      acceptConfession();
      return;
    }
    playfulReply.textContent = thinkReplies[thinkCount];
    thinkCount += 1;

    // 每次点击，主按钮微微变大一点点，显得更期待
    const scale = 1 + thinkCount * 0.05;
    btnYes.style.transform = `scale(${scale})`;

    if (thinkCount === thinkReplies.length - 1) {
      btnThink.textContent = '好啦我也愿意 ♥';
    }
  });

  btnYes.addEventListener('click', acceptConfession);

  function acceptConfession() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const d = now.getDate();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    certDateEl.textContent = `${y}年${m}月${d}日 ${hh}:${mm}`;

    confessionCard.classList.add('hidden');
    certificateCard.classList.remove('hidden');
    certificateCard.scrollIntoView({ behavior: 'smooth', block: 'center' });

    musicBox.playCelebrateChord();
    launchCelebration();
  }

  btnReplay.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* ==================== 背景飘落暖金光点与银杏叶 ==================== */
  const ambientCanvas = document.getElementById('ambient-canvas');
  const aCtx = ambientCanvas.getContext('2d');
  let particles = [];

  function resizeCanvases() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    [ambientCanvas, document.getElementById('celebration-canvas')].forEach((c) => {
      c.width = window.innerWidth * dpr;
      c.height = window.innerHeight * dpr;
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    });
  }

  function initAmbient() {
    resizeCanvases();
    const count = window.innerWidth < 500 ? 18 : 28;
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 2 + Math.random() * 3.5,
      vx: -0.25 + Math.random() * 0.5,
      vy: 0.25 + Math.random() * 0.5,
      alpha: 0.16 + Math.random() * 0.28,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.015,
      kind: Math.random() > 0.45 ? 'petal' : 'glow'
    }));
  }

  function drawAmbient() {
    aCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    for (const p of particles) {
      p.x += p.vx + Math.sin(p.y * 0.012) * 0.25;
      p.y += p.vy;
      p.rot += p.vRot;

      if (p.y > window.innerHeight + 16) {
        p.y = -16;
        p.x = Math.random() * window.innerWidth;
      }
      if (p.x < -16) p.x = window.innerWidth + 16;
      if (p.x > window.innerWidth + 16) p.x = -16;

      aCtx.save();
      aCtx.translate(p.x, p.y);
      aCtx.rotate(p.rot);
      aCtx.globalAlpha = p.alpha;

      if (p.kind === 'petal') {
        // 温暖银杏/花瓣形状
        aCtx.fillStyle = '#DCA254';
        aCtx.beginPath();
        aCtx.ellipse(0, 0, p.r * 1.6, p.r * 0.85, 0, 0, Math.PI * 2);
        aCtx.fill();
      } else {
        // 圣诞灯串暖光斑
        aCtx.fillStyle = '#E5B267';
        aCtx.beginPath();
        aCtx.arc(0, 0, p.r, 0, Math.PI * 2);
        aCtx.fill();
      }
      aCtx.restore();
    }
    requestAnimationFrame(drawAmbient);
  }

  /* ==================== 告白成功漫天爱心与金色礼花 ==================== */
  const celebrationCanvas = document.getElementById('celebration-canvas');
  const cCtx = celebrationCanvas.getContext('2d');
  let confetti = [];
  let celebrating = false;

  function drawHeart(ctx, x, y, size, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.3);
    ctx.bezierCurveTo(x, y, x - size, y, x - size, y + size * 0.6);
    ctx.bezierCurveTo(x - size, y + size * 1.15, x, y + size * 1.5, x, y + size * 1.8);
    ctx.bezierCurveTo(x, y + size * 1.5, x + size, y + size * 1.15, x + size, y + size * 0.6);
    ctx.bezierCurveTo(x + size, y, x, y, x, y + size * 0.3);
    ctx.fill();
  }

  function launchCelebration() {
    const colors = ['#C95B48', '#D96B78', '#E5A952', '#F2B8C6', '#F4D086'];
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight * 0.55;

    for (let i = 0; i < 95; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3 + Math.random() * 8.5;
      confetti.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4.5,
        size: 4 + Math.random() * 5,
        color: colors[i % colors.length],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.18,
        life: 1,
        decay: 0.006 + Math.random() * 0.006,
        isHeart: i % 3 === 0
      });
    }

    if (!celebrating) {
      celebrating = true;
      animateCelebration();
    }
  }

  function animateCelebration() {
    cCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    confetti = confetti.filter((p) => p.life > 0);

    for (const p of confetti) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.vx *= 0.99;
      p.rot += p.vRot;
      p.life -= p.decay;

      cCtx.save();
      cCtx.translate(p.x, p.y);
      cCtx.rotate(p.rot);
      cCtx.globalAlpha = Math.max(0, p.life);
      if (p.isHeart) {
        drawHeart(cCtx, 0, -p.size, p.size * 0.85, p.color);
      } else {
        cCtx.fillStyle = p.color;
        cCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
      }
      cCtx.restore();
    }

    if (confetti.length > 0) {
      requestAnimationFrame(animateCelebration);
    } else {
      celebrating = false;
      cCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    }
  }

  window.addEventListener('resize', resizeCanvases);
  initAmbient();
  drawAmbient();
})();
