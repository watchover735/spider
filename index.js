/* ============================================================
   SPIDER-MAN — Cinematic Frame-Sequence Experience
   Canvas 2D · native scroll · all frames preloaded
   ============================================================ */

(function () {
  'use strict';

  // ---- Frame configuration (counted from actual folders) ----
  // Folder 1: 104 frames | Folder 2: 34 frames | Folder 3: 34 frames
  const SECTIONS = [
    { dir: './1/', count: 104 },
    { dir: './2/', count: 34 },
    { dir: './3/', count: 34 },
  ];
  const TOTAL_FRAMES = SECTIONS.reduce((s, sec) => s + sec.count, 0); // 172

  // ---- Canvas setup ----
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  let W = 0;
  let H = 0;

  // ---- Preloaded image store: images[sectionIndex][frameIndex] ----
  const images = SECTIONS.map((sec) => new Array(sec.count));
  let loaded = 0;

  // ---- State ----
  let scrollProgress = 0; // 0 .. 1 across whole page
  let needsRedraw = true;
  let ready = false;

  // ---- Tilt state ----
  let targetTiltX = 0;
  let targetTiltY = 0;
  let currentTiltX = 0;
  let currentTiltY = 0;

  // ---- DOM refs ----
  const loader = document.getElementById('loader');
  const loaderBarFill = document.getElementById('loaderBarFill');
  const loaderCounter = document.getElementById('loaderCounter');
  const scrollDot = document.getElementById('scrollDot');
  const overlays = Array.from(document.querySelectorAll('.overlay'));

  // ---- Helpers ----
  function pad3(n) {
    return String(n).padStart(3, '0');
  }

  function frameSrc(sectionIndex, frameIndex) {
    return SECTIONS[sectionIndex].dir + 'ezgif-frame-' + pad3(frameIndex + 1) + '.jpg';
  }

  // ============================================================
  //  TEXT SPLIT — wrap each word for staggered slide-up
  // ============================================================
  function splitWords() {
    document.querySelectorAll('[data-split]').forEach((el) => {
      const words = el.textContent.trim().split(/\s+/);
      el.textContent = '';
      let i = 0;
      words.forEach((w) => {
        const word = document.createElement('span');
        word.className = 'word';
        const inner = document.createElement('span');
        inner.style.setProperty('--i', i++);
        inner.textContent = w;
        word.appendChild(inner);
        el.appendChild(word);
        el.appendChild(document.createTextNode(' '));
      });
    });
  }

  // ============================================================
  //  PRELOAD ALL FRAMES
  // ============================================================
  function preload() {
    loaderCounter.textContent = 'Loading... 0 of ' + TOTAL_FRAMES;

    function onOne() {
      loaded++;
      const pct = (loaded / TOTAL_FRAMES) * 100;
      loaderBarFill.style.width = pct + '%';
      loaderCounter.textContent = 'Loading... ' + loaded + ' of ' + TOTAL_FRAMES;
      if (loaded >= TOTAL_FRAMES) onComplete();
    }

    SECTIONS.forEach((sec, s) => {
      for (let f = 0; f < sec.count; f++) {
        const img = new Image();
        img.onload = onOne;
        img.onerror = onOne; // never stall the experience on a single bad frame
        img.src = frameSrc(s, f);
        images[s][f] = img;
      }
    });
  }

  function onComplete() {
    ready = true;
    resize();
    drawFrame(0, 0); // draw frame 0 of video 0 immediately
    updateScroll();  // sync overlays / indicator to current scroll
    loader.classList.add('is-hidden');
  }

  // ============================================================
  //  RESIZE — DPR-aware backing store
  // ============================================================
  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    needsRedraw = true;
  }

  // ============================================================
  //  DRAW — cover scaling with Math.max (no black bars)
  // ============================================================
  function drawFrame(sectionIndex, frameIndex) {
    const img = images[sectionIndex][frameIndex];
    if (!img || !img.complete || !img.naturalWidth) return;

    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    const dx = (W - dw) / 2;
    const dy = (H - dh) / 2;

    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(img, dx, dy, dw, dh);
  }

  // ============================================================
  //  SCROLL → frame mapping
  //  3 sections of equal scroll length; each maps 0..1 -> frames
  // ============================================================
  function renderFromScroll() {
    // Which section (0,1,2)
    let section = Math.floor(scrollProgress * 3);
    if (section > 2) section = 2;
    if (section < 0) section = 0;

    // Local progress 0..1 within this section
    const local = scrollProgress * 3 - section;
    const clampedLocal = Math.min(Math.max(local, 0), 1);

    const count = SECTIONS[section].count;
    let frame = Math.round(clampedLocal * (count - 1));
    if (frame < 0) frame = 0;
    if (frame > count - 1) frame = count - 1;

    drawFrame(section, frame);
  }

  // ============================================================
  //  OVERLAYS + SCROLL INDICATOR
  // ============================================================
  function updateOverlays() {
    const pct = scrollProgress * 100;
    overlays.forEach((ov) => {
      const from = parseFloat(ov.dataset.from);
      const to = parseFloat(ov.dataset.to);
      const visible = pct >= from && pct <= to;
      ov.classList.toggle('is-visible', visible);
    });
  }

  function updateIndicator() {
    if (scrollDot) scrollDot.style.top = (scrollProgress * 100) + '%';
  }

  // ============================================================
  //  SCROLL HANDLER
  // ============================================================
  function computeScrollProgress() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY || window.pageYOffset || 0;
    return max > 0 ? Math.min(Math.max(y / max, 0), 1) : 0;
  }

  function updateScroll() {
    scrollProgress = computeScrollProgress();
    needsRedraw = true;
    updateOverlays();
    updateIndicator();
  }

  // ============================================================
  //  MOUSE / TOUCH PARALLAX TILT
  // ============================================================
  function onMouseMove(e) {
    targetTiltX = (e.clientY / window.innerHeight - 0.5) * 10;
    targetTiltY = (e.clientX / window.innerWidth - 0.5) * -10;
  }

  function onTouchMove(e) {
    if (!e.touches || !e.touches.length) return;
    const t = e.touches[0];
    targetTiltX = (t.clientY / window.innerHeight - 0.5) * 6;
    targetTiltY = (t.clientX / window.innerWidth - 0.5) * -6;
  }

  // ============================================================
  //  RAF LOOP — draws only when needed; tilt lerps continuously
  // ============================================================
  function loop() {
    // Lerp tilt
    currentTiltX += (targetTiltX - currentTiltX) * 0.06;
    currentTiltY += (targetTiltY - currentTiltY) * 0.06;

    const tiltMoved =
      Math.abs(targetTiltX - currentTiltX) > 0.01 ||
      Math.abs(targetTiltY - currentTiltY) > 0.01;

    if (tiltMoved) {
      canvas.style.transform =
        'perspective(1000px) rotateX(' +
        currentTiltX.toFixed(3) +
        'deg) rotateY(' +
        currentTiltY.toFixed(3) +
        'deg) scale(1.08)';
    }

    if (ready && needsRedraw) {
      renderFromScroll();
      needsRedraw = false;
    }

    requestAnimationFrame(loop);
  }

  // ============================================================
  //  INIT
  // ============================================================
  function init() {
    splitWords();

    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', function () {
      resize();
      updateScroll();
    });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    requestAnimationFrame(loop);
    preload();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

/* ============================================================
   FX MODULE — self-contained, never touches canvas/frames
   All elements: position fixed, z 5-9, pointer-events none
   ============================================================ */
(function () {
  'use strict';

  // ---- 1. WEB SHOOTER BURST on click ----
  function spawnWeb(x, y) {
    const wrap = document.createElement('div');
    wrap.className = 'fx-web';
    wrap.style.left = x + 'px';
    wrap.style.top = y + 'px';

    const SIZE = 240;
    const c = SIZE / 2;
    const spokes = 12;
    const radius = c - 10;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + SIZE + ' ' + SIZE);

    const pts = [];
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const px = c + Math.cos(a) * radius;
      const py = c + Math.sin(a) * radius;
      pts.push([px, py]);
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', c);
      line.setAttribute('y1', c);
      line.setAttribute('x2', px);
      line.setAttribute('y2', py);
      svg.appendChild(line);
    }

    // Concentric web rings connecting the spokes
    [0.4, 0.7, 1].forEach((r) => {
      for (let i = 0; i < spokes; i++) {
        const a1 = (i / spokes) * Math.PI * 2;
        const a2 = ((i + 1) / spokes) * Math.PI * 2;
        const line = document.createElementNS(ns, 'line');
        line.setAttribute('x1', c + Math.cos(a1) * radius * r);
        line.setAttribute('y1', c + Math.sin(a1) * radius * r);
        line.setAttribute('x2', c + Math.cos(a2) * radius * r);
        line.setAttribute('y2', c + Math.sin(a2) * radius * r);
        svg.appendChild(line);
      }
    });

    wrap.appendChild(svg);
    document.body.appendChild(wrap);
    setTimeout(function () {
      wrap.remove();
    }, 520);
  }

  window.addEventListener('click', function (e) {
    spawnWeb(e.clientX, e.clientY);
  });

  // ---- 4. CURSOR TRAIL ----
  const TRAIL_MAX = 6;
  let trailLast = 0;
  document.addEventListener('mousemove', function (e) {
    const now = e.timeStamp || performance.now();
    if (now - trailLast < 28) return; // throttle -> ~5-6 live dots
    trailLast = now;

    const dot = document.createElement('div');
    dot.className = 'fx-trail';
    dot.style.left = e.clientX + 'px';
    dot.style.top = e.clientY + 'px';
    document.body.appendChild(dot);
    setTimeout(function () {
      dot.remove();
    }, 620);

    // safety cap on live trail nodes
    const live = document.querySelectorAll('.fx-trail');
    if (live.length > TRAIL_MAX + 2) live[0].remove();
  });

  // ---- 5. SECTION TRANSITION FLASH (cross 33% / 66%) ----
  const flash = document.getElementById('fxFlash');
  let lastSection = -1;

  function currentSection() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const y = window.scrollY || window.pageYOffset || 0;
    const p = max > 0 ? Math.min(Math.max(y / max, 0), 1) : 0;
    let s = Math.floor(p * 3);
    if (s > 2) s = 2;
    if (s < 0) s = 0;
    return s;
  }

  function checkSection() {
    const s = currentSection();
    if (lastSection === -1) {
      lastSection = s; // initialise without flashing
      return;
    }
    if (s !== lastSection) {
      lastSection = s;
      if (flash) {
        flash.classList.remove('is-flashing');
        // force reflow so the animation can restart
        void flash.offsetWidth;
        flash.classList.add('is-flashing');
      }
    }
  }

  window.addEventListener('scroll', checkSection, { passive: true });
})();
