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

  function init() {
    initMouseSpotlightAndParallax();
    init3DTilt();
  }

  window.EdgeFX = { init, bindSlider };
  document.addEventListener('DOMContentLoaded', init);
})();
