/**
 * EDGE Store - Books Library & Responsive Protected PDF Reader
 * - Desktop: Uses native browser PDF viewer (perfect Adobe/Arabic fonts)
 *   with toolbar=0, transparent protection shield, and iframe replacement for reliable #page= jumps.
 * - Mobile / Touch / iOS / Android: Uses crisp HiDPI PDF.js <canvas> rendering
 *   because mobile browsers cannot flip pages or fit PDFs reliably inside <iframe>.
 *   Includes touch swipe navigation, safe-area full-screen layout, and resize/orientation re-fit.
 */
(() => {
  const { escapeHtml, getOptimizedImageUrl, safeImageSource } = window.EdgeConfig;
  const PDFJS_BASE = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174';
  let pdfJsPromise = null;

  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfJsPromise) return pdfJsPromise;

    pdfJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${PDFJS_BASE}/pdf.min.js`;
      script.async = true;
      script.onload = () => resolve(window.pdfjsLib);
      script.onerror = () => reject(new Error('تعذر تحميل عارض PDF.'));
      document.head.appendChild(script);
    });
    return pdfJsPromise;
  }

  function buildPdfJsOptions(url) {
    return {
      url,
      withCredentials: false,
      cMapUrl: `${PDFJS_BASE}/cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${PDFJS_BASE}/standard_fonts/`
    };
  }

  function shouldUseCanvasMode() {
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const isIPadOS = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    const isSmallScreen = window.matchMedia('(max-width: 900px)').matches;
    const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches;
    return isMobileUA || isIPadOS || (isSmallScreen && isCoarsePointer) || window.innerWidth <= 768;
  }

  function initBooks() {
    const grid = document.getElementById('books-grid');
    const sliderShell = document.getElementById('books-slider-shell');
    const booksSlider = window.EdgeFX?.bindSlider ? window.EdgeFX.bindSlider(sliderShell) : null;
    const modal = document.getElementById('book-reader-modal');
    const titleElement = document.getElementById('book-reader-title');
    let pdfFrame = document.getElementById('book-pdf-frame');
    const canvas = document.getElementById('book-page-canvas');
    const shield = document.getElementById('book-page-shield');
    const stage = document.getElementById('book-stage');
    const loading = document.getElementById('book-loading');
    const pageElement = document.getElementById('book-current-page');
    const pageInfo = document.getElementById('book-page-info');
    const prevBtn = document.getElementById('book-prev');
    const nextBtn = document.getElementById('book-next');
    if (!grid || !modal) return;

    let currentPdf = null;
    let currentPartIndex = -1;
    let currentFrameBaseUrl = '';
    let loadingFallbackTimer = null;
    let renderToken = 0;
    let currentPage = 1;
    let totalPages = 0;
    let readerParts = [];
    let partPageCounts = [];
    let useCanvasMode = false;
    let activeRenderTask = null;

    function updateNavButtons() {
      if (prevBtn) prevBtn.disabled = totalPages === 0 || currentPage <= 1;
      if (nextBtn) nextBtn.disabled = totalPages === 0 || currentPage >= totalPages;
      if (pageInfo) pageInfo.textContent = `${currentPage} / ${totalPages}`;
    }

    function hideLoading() {
      if (loadingFallbackTimer) {
        clearTimeout(loadingFallbackTimer);
        loadingFallbackTimer = null;
      }
      if (loading) loading.style.display = 'none';
    }

    function showLoading(message, withFallback = false) {
      if (!loading) return;
      if (message) loading.textContent = message;
      loading.style.display = 'grid';
      if (loadingFallbackTimer) clearTimeout(loadingFallbackTimer);
      if (withFallback) {
        loadingFallbackTimer = setTimeout(hideLoading, 4000);
      }
    }

    function computeFitSize(pageWidth, pageHeight) {
      const stageRect = stage?.getBoundingClientRect();
      const maxWidth = Math.max(120, (stageRect?.width || window.innerWidth) - 16);
      const maxHeight = Math.max(160, (stageRect?.height || window.innerHeight * 0.7) - 12);
      const scale = Math.min(maxWidth / pageWidth, maxHeight / pageHeight);
      return {
        scale,
        width: Math.max(1, Math.round(pageWidth * scale)),
        height: Math.max(1, Math.round(pageHeight * scale))
      };
    }

    function applyPageBoxSize(width, height, pageWidth, pageHeight) {
      if (!pageElement) return;
      pageElement.style.width = `${width}px`;
      pageElement.style.height = `${height}px`;
      pageElement.style.aspectRatio = `${pageWidth} / ${pageHeight}`;
    }

    async function ensurePartLoaded(targetPart) {
      const pdfjsLib = await loadPdfJs();
      pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/pdf.worker.min.js`;
      if (currentPartIndex !== targetPart || !currentPdf) {
        if (currentPdf) await currentPdf.destroy();
        currentPdf = await pdfjsLib.getDocument(buildPdfJsOptions(readerParts[targetPart])).promise;
        currentPartIndex = targetPart;
      }
      return currentPdf;
    }

    function resolvePageLocation() {
      let pageOffset = 0;
      let targetPart = 0;
      for (; targetPart < partPageCounts.length; targetPart++) {
        if (currentPage <= pageOffset + partPageCounts[targetPart]) break;
        pageOffset += partPageCounts[targetPart];
      }
      return { targetPart, pageInPart: currentPage - pageOffset };
    }

    async function loadBooks() {
      try {
        const response = await fetch('/api/books');
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.books) || data.books.length === 0) {
          grid.innerHTML = '<div class="books-empty">لا توجد كتب منشورة حالياً.</div>';
          booksSlider?.refresh();
          return;
        }

        grid.innerHTML = '';
        data.books.forEach(book => {
          const card = document.createElement('article');
          card.className = 'book-card';
          const coverUrl = safeImageSource(getOptimizedImageUrl(book.cover, 520));
          card.innerHTML = `
            <div class="book-cover-wrap" data-open-book="${encodeURIComponent(book._id)}" role="button" tabindex="0">
              <img src="${coverUrl}" alt="${escapeHtml(book.title)}" loading="lazy" decoding="async">
            </div>
            <div class="book-card-body">
              <h3>${escapeHtml(book.title)}</h3>
              <p>${escapeHtml(book.description || book.author || '')}</p>
              <button type="button" class="btn btn-primary btn-sm" data-open-book="${encodeURIComponent(book._id)}">
                <i class="fa-solid fa-book-open-reader"></i> تصفح الكتاب
              </button>
            </div>`;
          card.dataset.bookJson = JSON.stringify(book);
          grid.appendChild(card);
        });
        requestAnimationFrame(() => booksSlider?.refresh());
      } catch (error) {
        grid.innerHTML = '<div class="books-empty">تعذر تحميل المكتبة حالياً.</div>';
        booksSlider?.refresh();
      }
    }

    async function renderCanvasPage(targetPart, pageInPart, token) {
      if (!canvas) return;
      showLoading('جاري تجهيز الصفحة...');
      if (activeRenderTask) {
        try { activeRenderTask.cancel(); } catch (e) {}
        activeRenderTask = null;
      }

      const pdf = await ensurePartLoaded(targetPart);
      if (token !== renderToken) return;

      const page = await pdf.getPage(pageInPart);
      if (token !== renderToken) return;

      const baseVp = page.getViewport({ scale: 1 });
      const fit = computeFitSize(baseVp.width, baseVp.height);
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const renderVp = page.getViewport({ scale: Math.max(fit.scale * pixelRatio, 0.25) });

      applyPageBoxSize(fit.width, fit.height, baseVp.width, baseVp.height);
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));

      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      activeRenderTask = page.render({ canvasContext: ctx, viewport: renderVp });
      await activeRenderTask.promise;
      activeRenderTask = null;

      if (token === renderToken) hideLoading();
    }

    async function fitDesktopOrientation(targetPart, pageInPart) {
      try {
        const pdf = await ensurePartLoaded(targetPart);
        const page = await pdf.getPage(pageInPart);
        const baseVp = page.getViewport({ scale: 1 });
        const fit = computeFitSize(baseVp.width, baseVp.height);
        applyPageBoxSize(fit.width, fit.height, baseVp.width, baseVp.height);
      } catch (err) {
        // Fallback keeps responsive box size
      }
    }

    async function renderIframePage(targetPart, pageInPart) {
      const baseUrl = readerParts[targetPart];
      const isSamePart = baseUrl === currentFrameBaseUrl;
      const nextSrc = `${baseUrl}#page=${pageInPart}&toolbar=0&navpanes=0&scrollbar=0&view=Fit`;

      const nextFrame = document.createElement('iframe');
      nextFrame.id = 'book-pdf-frame';
      nextFrame.title = 'صفحة الكتاب';
      nextFrame.loading = 'eager';
      nextFrame.src = nextSrc;

      if (isSamePart) {
        hideLoading();
      } else {
        currentFrameBaseUrl = baseUrl;
        showLoading('جاري تجهيز الصفحة...', true);
      }

      nextFrame.addEventListener('load', hideLoading, { once: true });
      pdfFrame?.replaceWith(nextFrame);
      pdfFrame = nextFrame;

      fitDesktopOrientation(targetPart, pageInPart);
    }

    async function renderPage() {
      if (totalPages === 0) return;
      renderToken += 1;
      const myToken = renderToken;
      updateNavButtons();

      try {
        const { targetPart, pageInPart } = resolvePageLocation();
        if (targetPart >= readerParts.length) throw new Error('Page is outside the book.');

        if (useCanvasMode) {
          await renderCanvasPage(targetPart, pageInPart, myToken);
        } else {
          await renderIframePage(targetPart, pageInPart);
        }
      } catch (error) {
        if (error?.name === 'RenderingCancelledException') return;
        console.error('تعذر عرض صفحة من الكتاب:', error);
        if (loading) {
          if (loadingFallbackTimer) clearTimeout(loadingFallbackTimer);
          loading.style.display = 'grid';
          loading.textContent = `تعذر عرض الصفحة: ${error.message || 'خطأ غير معروف'}`;
        }
      }
    }

    function applyReaderMode(canvasMode) {
      useCanvasMode = canvasMode;
      modal.classList.toggle('mode-canvas', canvasMode);
      modal.classList.toggle('mode-iframe', !canvasMode);
    }

    async function openBook(book) {
      if (!titleElement) return;
      applyReaderMode(shouldUseCanvasMode());
      titleElement.textContent = book.title;
      modal.classList.add('active');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      currentFrameBaseUrl = '';
      if (pageElement) {
        pageElement.style.width = '';
        pageElement.style.height = '';
        pageElement.style.aspectRatio = '0.707';
      }
      showLoading('جاري تجهيز الصفحات...', !useCanvasMode);

      try {
        if (activeRenderTask) {
          try { activeRenderTask.cancel(); } catch (e) {}
          activeRenderTask = null;
        }
        if (currentPdf) await currentPdf.destroy();
        currentPdf = null;
        currentPartIndex = -1;

        readerParts = Array.isArray(book.readerParts) && book.readerParts.length > 0
          ? book.readerParts
          : [book.readerUrl];
        const savedPageCounts = Array.isArray(book.readerPageCounts) ? book.readerPageCounts : [];

        if (savedPageCounts.length === readerParts.length &&
            savedPageCounts.every(count => Number.isInteger(count) && count > 0)) {
          partPageCounts = savedPageCounts;
          totalPages = partPageCounts.reduce((sum, count) => sum + count, 0);
        } else {
          const pdfjsLib = await loadPdfJs();
          pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/pdf.worker.min.js`;
          partPageCounts = [];
          totalPages = 0;
          for (let index = 0; index < readerParts.length; index++) {
            const partPdf = await pdfjsLib.getDocument(buildPdfJsOptions(readerParts[index])).promise;
            partPageCounts.push(partPdf.numPages);
            totalPages += partPdf.numPages;
            if (index === 0) {
              currentPdf = partPdf;
              currentPartIndex = 0;
            } else {
              await partPdf.destroy();
            }
          }
        }

        currentPage = 1;
        await renderPage();
      } catch (error) {
        console.error('تعذر فتح الكتاب:', error);
        if (loading) {
          if (loadingFallbackTimer) clearTimeout(loadingFallbackTimer);
          loading.style.display = 'grid';
          loading.textContent = `تعذر فتح الكتاب: ${error.message || 'خطأ غير معروف'}`;
        }
      }
    }

    async function closeBookReader() {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      hideLoading();
      renderToken += 1;
      if (activeRenderTask) {
        try { activeRenderTask.cancel(); } catch (e) {}
        activeRenderTask = null;
      }
      if (currentPdf) await currentPdf.destroy();
      currentPdf = null;
      currentPartIndex = -1;
      currentFrameBaseUrl = '';
      totalPages = 0;
      if (pdfFrame) pdfFrame.src = 'about:blank';
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        canvas.width = 0;
        canvas.height = 0;
      }
    }

    function goPrev() {
      if (totalPages === 0 || currentPage <= 1) return;
      pageElement?.classList.remove('turn-next');
      pageElement?.classList.add('turn-prev');
      setTimeout(() => pageElement?.classList.remove('turn-prev'), 300);
      currentPage -= 1;
      renderPage();
    }

    function goNext() {
      if (totalPages === 0 || currentPage >= totalPages) return;
      pageElement?.classList.remove('turn-prev');
      pageElement?.classList.add('turn-next');
      setTimeout(() => pageElement?.classList.remove('turn-next'), 300);
      currentPage += 1;
      renderPage();
    }

    // Touch swipe gestures for mobile page flipping
    let touchStartX = 0;
    let touchStartY = 0;
    stage?.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    stage?.addEventListener('touchend', (e) => {
      if (e.changedTouches.length !== 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        // RTL reading: swipe right -> next page, swipe left -> previous page
        if (dx > 0) goNext();
        else goPrev();
      }
    }, { passive: true });

    // Re-fit page cleanly when rotating phone or resizing browser window
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (!modal.classList.contains('active') || totalPages === 0) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const nextMode = shouldUseCanvasMode();
        if (nextMode !== useCanvasMode) {
          applyReaderMode(nextMode);
          currentFrameBaseUrl = '';
        }
        renderPage();
      }, 200);
    });

    grid.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-open-book]');
      if (!trigger) return;
      const card = trigger.closest('.book-card');
      if (card?.dataset.bookJson) openBook(JSON.parse(card.dataset.bookJson));
    });

    grid.addEventListener('keydown', (event) => {
      if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[data-open-book]')) {
        event.preventDefault();
        event.target.click();
      }
    });

    document.querySelectorAll('[data-close-book-reader]').forEach(button => {
      button.addEventListener('click', closeBookReader);
    });

    prevBtn?.addEventListener('click', goPrev);
    nextBtn?.addEventListener('click', goNext);

    document.addEventListener('keydown', event => {
      if (!modal.classList.contains('active')) return;
      if (event.key === 'Escape') closeBookReader();
      if ((event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === 's' || event.key.toLowerCase() === 'p')) {
        event.preventDefault();
      }
      if (event.key === 'ArrowLeft') goNext();
      if (event.key === 'ArrowRight') goPrev();
    });

    modal.addEventListener('contextmenu', event => event.preventDefault());
    modal.addEventListener('dragstart', event => event.preventDefault());
    shield?.addEventListener('contextmenu', event => event.preventDefault());
    shield?.addEventListener('dragstart', event => event.preventDefault());

    pdfFrame?.addEventListener('load', hideLoading);

    loadBooks();
  }

  window.EdgeStoreBooks = { init: initBooks };
})();
