/**
 * EDGE Studio - Interactive FX, Mouse Spotlight, 3D Tilt & Slider Controller
 * GPU-accelerated (transform/opacity only) and respects prefers-reduced-motion.
 */
(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  function initMouseSpotlightAndParallax() {
    if (reducedMotion || !finePointer) return;

    const glow = document.getElementById('edge-mouse-glow');
    const parallaxShapes = Array.from(document.querySelectorAll('[data-parallax-depth]'));
    if (!glow && parallaxShapes.length === 0) return;

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let curX = targetX;
    let curY = targetY;
    let active = false;
    let rafId = null;

    function tick() {
      curX += (targetX - curX) * 0.1;
      curY += (targetY - curY) * 0.1;

      if (glow) {
        glow.style.transform = `translate3d(${curX}px, ${curY}px, 0) translate(-50%, -50%)`;
        if (active) glow.classList.add('is-active');
      }

      if (parallaxShapes.length > 0) {
        const nx = (curX / window.innerWidth) - 0.5;
        const ny = (curY / window.innerHeight) - 0.5;
        parallaxShapes.forEach(el => {
          const depth = parseFloat(el.getAttribute('data-parallax-depth')) || 20;
          el.style.setProperty('--px', `${(nx * depth).toFixed(1)}px`);
          el.style.setProperty('--py', `${(ny * depth).toFixed(1)}px`);
        });
      }

      if (Math.abs(targetX - curX) > 0.2 || Math.abs(targetY - curY) > 0.2) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    }

    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      active = true;
      targetX = e.clientX;
      targetY = e.clientY;
      if (!rafId) rafId = requestAnimationFrame(tick);
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
      active = false;
      glow?.classList.remove('is-active');
    });
  }

  function init3DTilt() {
    if (reducedMotion || !finePointer) return;

    const MAX_TILT = 8;
    const selector = '.portfolio-card, .book-card, .hero-card-glass, .edge-3d-tilt';
    let currentCard = null;

    function resetCard(card) {
      if (!card) return;
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
      card.style.removeProperty('--glare-x');
      card.style.removeProperty('--glare-y');
      card.classList.remove('is-tilting');
    }

    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const card = e.target.closest(selector);
      if (card !== currentCard) {
        resetCard(currentCard);
        currentCard = card;
      }
      if (!card) return;

      const rect = card.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rotateY = (px - 0.5) * (MAX_TILT * 2);
      const rotateX = (0.5 - py) * (MAX_TILT * 2);

      card.classList.add('is-tilting');
      card.style.setProperty('--tilt-x', `${rotateX.toFixed(2)}deg`);
      card.style.setProperty('--tilt-y', `${rotateY.toFixed(2)}deg`);
      card.style.setProperty('--glare-x', `${(px * 100).toFixed(1)}%`);
      card.style.setProperty('--glare-y', `${(py * 100).toFixed(1)}%`);
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
      resetCard(currentCard);
      currentCard = null;
    });
  }

  function bindSlider(shell) {
    if (!shell || shell.dataset.sliderBound === 'true') return null;
    const track = shell.querySelector('.edge-slider-track');
    const prevBtn = shell.querySelector('.slider-nav-btn.prev');
    const nextBtn = shell.querySelector('.slider-nav-btn.next');
    if (!track) return null;

    shell.dataset.sliderBound = 'true';

    function getStepSize() {
      const firstCard = track.querySelector('.portfolio-card, .book-card, .portfolio-skeleton');
      if (firstCard) return firstCard.getBoundingClientRect().width + 20;
      return Math.max(280, track.clientWidth * 0.72);
    }

    // In RTL, smooth scrolling via negative/positive left deltas works best using scrollBy
    prevBtn?.addEventListener('click', () => {
      const isRtl = getComputedStyle(track).direction === 'rtl';
      track.scrollBy({ left: isRtl ? getStepSize() : -getStepSize(), behavior: 'smooth' });
    });

    nextBtn?.addEventListener('click', () => {
      const isRtl = getComputedStyle(track).direction === 'rtl';
      track.scrollBy({ left: isRtl ? -getStepSize() : getStepSize(), behavior: 'smooth' });
    });

    // Pointer drag-to-scroll for desktop mouse users (does not interfere with touch swipe)
    let isPointerDown = false;
    let startX = 0;
    let startScrollLeft = 0;
    let dragged = false;

    track.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      if (track.classList.contains('is-grid-mode')) return;
      isPointerDown = true;
      dragged = false;
      startX = e.clientX;
      startScrollLeft = track.scrollLeft;
      track.classList.add('is-dragging');
    });

    window.addEventListener('pointermove', (e) => {
      if (!isPointerDown) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 6) dragged = true;
      if (dragged) {
        track.scrollLeft = startScrollLeft - dx;
      }
    }, { passive: true });

    window.addEventListener('pointerup', () => {
      if (!isPointerDown) return;
      isPointerDown = false;
      track.classList.remove('is-dragging');
      if (dragged) {
        const suppressClick = (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
        };
        track.addEventListener('click', suppressClick, { capture: true, once: true });
        setTimeout(() => {
          track.removeEventListener('click', suppressClick, { capture: true });
        }, 50);
      }
    });

    // Update edge-fade state and button visibility
    function refresh() {
      const hasOverflow = track.scrollWidth > track.clientWidth + 6;
      const isGrid = track.classList.contains('is-grid-mode');
      shell.classList.toggle('has-overflow', hasOverflow && !isGrid);
    }

    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(refresh);
      ro.observe(track);
    }

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(refresh, 120);
    }, { passive: true });

    // Initial check after layout settles
    requestAnimationFrame(refresh);
    setTimeout(refresh, 400);

    return { refresh, track };
  }

  function initStarfield() {
    if (reducedMotion) return;
    if (document.getElementById('edge-starfield-canvas')) return;

    const canvas = document.createElement('canvas');
    canvas.id = 'edge-starfield-canvas';
    canvas.className = 'edge-starfield-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:0;pointer-events:none;';
    document.body.prepend(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let stars = [];
    let rafId = null;
    let paused = false;

    const mouse = { x: -9999, y: -9999, nx: 0, ny: 0, active: false };
    const MOUSE_RADIUS = 135;

    function isDark() {
      return document.documentElement.getAttribute('data-theme') === 'dark';
    }

    function createStars() {
      const area = width * height;
      const isMobile = width < 768;
      const count = Math.max(isMobile ? 42 : 70, Math.min(isMobile ? 75 : 155, Math.round(area / 12000)));
      stars = Array.from({ length: count }, () => {
        const depth = 0.25 + Math.random() * 0.95;
        return {
          x: Math.random() * width,
          y: Math.random() * height,
          ox: 0,
          oy: 0,
          r: (0.7 + Math.random() * 1.9) * (0.65 + depth * 0.4),
          vx: (Math.random() - 0.5) * 0.22 * depth,
          vy: (-0.08 - Math.random() * 0.16) * depth,
          alpha: 0.28 + Math.random() * 0.68,
          twinkleSpeed: 0.008 + Math.random() * 0.02,
          twinklePhase: Math.random() * Math.PI * 2,
          depth,
          huePick: Math.random()
        };
      });
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      createStars();
    }

    function drawFrame() {
      if (paused) return;
      ctx.clearRect(0, 0, width, height);

      const dark = isDark();
      const nearStars = [];

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.x += s.vx;
        s.y += s.vy;
        s.twinklePhase += s.twinkleSpeed;

        // Wrap seamlessly around viewport edges
        if (s.x < -10) s.x = width + 10;
        if (s.x > width + 10) s.x = -10;
        if (s.y < -10) s.y = height + 10;
        if (s.y > height + 10) s.y = -10;

        // Parallax shift with cursor position
        const px = mouse.nx * 22 * s.depth;
        const py = mouse.ny * 22 * s.depth;

        let drawX = s.x + px + s.ox;
        let drawY = s.y + py + s.oy;

        // Gentle repulsion near the mouse cursor
        if (mouse.active) {
          const dx = drawX - mouse.x;
          const dy = drawY - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < MOUSE_RADIUS && dist > 0.1) {
            const force = (1 - dist / MOUSE_RADIUS) * 1.4;
            s.ox += (dx / dist) * force;
            s.oy += (dy / dist) * force;
          }
          if (dist < MOUSE_RADIUS * 1.15) {
            nearStars.push({ x: drawX, y: drawY, dist });
          }
        }

        // Smooth spring return
        s.ox *= 0.92;
        s.oy *= 0.92;
        drawX = s.x + px + s.ox;
        drawY = s.y + py + s.oy;

        const twinkle = 0.55 + 0.45 * Math.sin(s.twinklePhase);
        const a = s.alpha * twinkle * (dark ? 0.95 : 0.48);

        let color;
        if (dark) {
          color = s.huePick > 0.72
            ? `rgba(125, 211, 252, ${a.toFixed(3)})`
            : (s.huePick > 0.45 ? `rgba(191, 219, 254, ${a.toFixed(3)})` : `rgba(255, 255, 255, ${a.toFixed(3)})`);
        } else {
          color = s.huePick > 0.55
            ? `rgba(29, 95, 233, ${a.toFixed(3)})`
            : `rgba(14, 165, 233, ${a.toFixed(3)})`;
        }

        ctx.beginPath();
        ctx.arc(drawX, drawY, s.r, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();

        // Subtle glow halo on larger stars in dark mode
        if (dark && s.r > 1.7) {
          ctx.beginPath();
          ctx.arc(drawX, drawY, s.r * 2.8, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(96, 165, 250, ${(a * 0.16).toFixed(3)})`;
          ctx.fill();
        }
      }

      // Delicate constellation lines connecting stars near the cursor
      if (mouse.active && nearStars.length > 1) {
        const limit = Math.min(nearStars.length, 24);
        for (let i = 0; i < limit; i++) {
          for (let j = i + 1; j < limit; j++) {
            const dx = nearStars[i].x - nearStars[j].x;
            const dy = nearStars[i].y - nearStars[j].y;
            const d = Math.hypot(dx, dy);
            if (d < 95) {
              const lineAlpha = (1 - d / 95) * (dark ? 0.28 : 0.16);
              ctx.beginPath();
              ctx.moveTo(nearStars[i].x, nearStars[i].y);
              ctx.lineTo(nearStars[j].x, nearStars[j].y);
              ctx.strokeStyle = dark
                ? `rgba(96, 165, 250, ${lineAlpha.toFixed(3)})`
                : `rgba(29, 95, 233, ${lineAlpha.toFixed(3)})`;
              ctx.lineWidth = 0.8;
              ctx.stroke();
            }
          }
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    }

    document.addEventListener('pointermove', (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.nx = (e.clientX / Math.max(1, width)) - 0.5;
      mouse.ny = (e.clientY / Math.max(1, height)) - 0.5;
      mouse.active = true;
    }, { passive: true });

    document.addEventListener('pointerleave', () => {
      mouse.active = false;
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        paused = true;
        if (rafId) cancelAnimationFrame(rafId);
      } else {
        paused = false;
        rafId = requestAnimationFrame(drawFrame);
      }
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 160);
    }, { passive: true });

    resize();
    rafId = requestAnimationFrame(drawFrame);
  }

  function init() {
    initStarfield();
    initMouseSpotlightAndParallax();
    init3DTilt();
  }

  window.EdgeFX = { init, bindSlider };
  document.addEventListener('DOMContentLoaded', init);
})();
