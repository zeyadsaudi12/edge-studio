/**
 * EDGE Store - Books Library & Protected Arabic-Safe PDF Reader
 * Uses the browser's native PDF engine (preserving complex Adobe/Arabic fonts 100%)
 * with toolbar=0&navpanes=0&scrollbar=0, a transparent right-click/drag shield overlay,
 * keyboard save/print blocking, and lazy-loaded PDF.js for exact page counting.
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

  function initBooks() {
    const grid = document.getElementById('books-grid');
    const modal = document.getElementById('book-reader-modal');
    const titleElement = document.getElementById('book-reader-title');
    let pdfFrame = document.getElementById('book-pdf-frame');
    const shield = document.getElementById('book-page-shield');
    const loading = document.getElementById('book-loading');
    const pageElement = document.getElementById('book-current-page');
    const pageInfo = document.getElementById('book-page-info');
    if (!grid) return;

    let currentPdf = null;
    let currentPartIndex = -1;
    let currentFrameBaseUrl = '';
    let loadingFallbackTimer = null;
    let currentPage = 1;
    let totalPages = 0;
    let readerParts = [];
    let partPageCounts = [];

    function hideLoading() {
      if (loadingFallbackTimer) {
        clearTimeout(loadingFallbackTimer);
        loadingFallbackTimer = null;
      }
      if (loading) loading.style.display = 'none';
    }

    function showLoading(message) {
      if (!loading) return;
      if (message) loading.textContent = message;
      loading.style.display = 'grid';
      if (loadingFallbackTimer) clearTimeout(loadingFallbackTimer);
      // Safety net for browsers that skip iframe `load` on inline PDFs
      loadingFallbackTimer = setTimeout(hideLoading, 4000);
    }

    async function loadBooks() {
      try {
        const response = await fetch('/api/books');
        const data = await response.json();
        if (!response.ok || !data.success || !Array.isArray(data.books) || data.books.length === 0) {
          grid.innerHTML = '<div class="books-empty">لا توجد كتب منشورة حالياً.</div>';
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
      } catch (error) {
        grid.innerHTML = '<div class="books-empty">تعذر تحميل المكتبة حالياً.</div>';
      }
    }

    async function fitPageOrientation(pageInPart, targetPart) {
      try {
        const pdfjsLib = await loadPdfJs();
        if (currentPartIndex !== targetPart) {
          if (currentPdf) await currentPdf.destroy();
          currentPdf = await pdfjsLib.getDocument(buildPdfJsOptions(readerParts[targetPart])).promise;
          currentPartIndex = targetPart;
        }
        const page = await currentPdf.getPage(pageInPart);
        const vp = page.getViewport({ scale: 1 });
        const stage = document.getElementById('book-stage');
        const maxWidth = Math.max(1, (stage?.clientWidth || window.innerWidth) - 24);
        const maxHeight = Math.max(1, (stage?.clientHeight || window.innerHeight * 0.7) - 24);
        const scale = Math.min(maxWidth / vp.width, maxHeight / vp.height);
        if (pageElement) {
          pageElement.style.width = `${Math.round(vp.width * scale)}px`;
          pageElement.style.height = `${Math.round(vp.height * scale)}px`;
          pageElement.style.aspectRatio = `${vp.width} / ${vp.height}`;
        }
      } catch (err) {
        // Fallback keeps default responsive sizing
      }
    }

    async function renderPage() {
      if (!pdfFrame || totalPages === 0) return;
      try {
        let pageOffset = 0;
        let targetPart = 0;
        for (; targetPart < partPageCounts.length; targetPart++) {
          if (currentPage <= pageOffset + partPageCounts[targetPart]) break;
          pageOffset += partPageCounts[targetPart];
        }

        if (targetPart >= readerParts.length) throw new Error('Page is outside the book.');
        const pageInPart = currentPage - pageOffset;
        const baseUrl = readerParts[targetPart];
        const isSamePart = baseUrl === currentFrameBaseUrl;
        const nextSrc = `${baseUrl}#page=${pageInPart}&toolbar=0&navpanes=0&scrollbar=0&view=Fit`;

        if (pageInfo) pageInfo.textContent = `${currentPage} / ${totalPages}`;

        // Chromium's built-in PDF viewer ignores #page= updates on an existing iframe.
        // Replacing the iframe forces a reliable jump to the requested page,
        // and serves instantly from private browser cache (max-age=3600).
        const nextFrame = document.createElement('iframe');
        nextFrame.id = 'book-pdf-frame';
        nextFrame.title = 'صفحة الكتاب';
        nextFrame.loading = 'eager';
        nextFrame.src = nextSrc;

        if (isSamePart) {
          hideLoading();
          pdfFrame.replaceWith(nextFrame);
          pdfFrame = nextFrame;
          pdfFrame.addEventListener('load', hideLoading, { once: true });
        } else {
          currentFrameBaseUrl = baseUrl;
          showLoading('جاري تجهيز الصفحة...');
          nextFrame.addEventListener('load', hideLoading, { once: true });
          pdfFrame.replaceWith(nextFrame);
          pdfFrame = nextFrame;
        }
        fitPageOrientation(pageInPart, targetPart);
      } catch (error) {
        console.error('تعذر عرض صفحة من الكتاب:', error);
        if (loading) {
          if (loadingFallbackTimer) clearTimeout(loadingFallbackTimer);
          loading.style.display = 'grid';
          loading.textContent = `تعذر عرض الصفحة: ${error.message || 'خطأ غير معروف'}`;
        }
      }
    }

    async function openBook(book) {
      if (!modal || !titleElement) return;
      titleElement.textContent = book.title;
      modal.classList.add('active');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      currentFrameBaseUrl = '';
      showLoading('جاري تجهيز الصفحات...');
      try {
        const pdfjsLib = await loadPdfJs();
        pdfjsLib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/pdf.worker.min.js`;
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
          currentPage = 1;
          // Open the iframe immediately without waiting for PDF.js to download a second copy.
          await renderPage();
        } else {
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
          currentPage = 1;
          await renderPage();
        }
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
      if (!modal) return;
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      hideLoading();
      if (currentPdf) await currentPdf.destroy();
      currentPdf = null;
      currentPartIndex = -1;
      currentFrameBaseUrl = '';
      totalPages = 0;
      if (pdfFrame) pdfFrame.src = 'about:blank';
    }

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

    document.getElementById('book-prev')?.addEventListener('click', async () => {
      if (totalPages === 0 || currentPage <= 1) return;
      pageElement?.classList.remove('turn-next');
      pageElement?.classList.add('turn-prev');
      setTimeout(() => pageElement?.classList.remove('turn-prev'), 350);
      currentPage -= 1;
      await renderPage();
    });

    document.getElementById('book-next')?.addEventListener('click', async () => {
      if (totalPages === 0 || currentPage >= totalPages) return;
      pageElement?.classList.remove('turn-prev');
      pageElement?.classList.add('turn-next');
      setTimeout(() => pageElement?.classList.remove('turn-next'), 350);
      currentPage += 1;
      await renderPage();
    });

    document.addEventListener('keydown', event => {
      if (!modal?.classList.contains('active')) return;
      if (event.key === 'Escape') closeBookReader();
      if ((event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === 's' || event.key.toLowerCase() === 'p')) {
        event.preventDefault();
      }
      if (event.key === 'ArrowLeft') document.getElementById('book-next')?.click();
      if (event.key === 'ArrowRight') document.getElementById('book-prev')?.click();
    });

    // Block right-click & drag on the entire reader modal and protective shield over the iframe
    modal?.addEventListener('contextmenu', event => event.preventDefault());
    modal?.addEventListener('dragstart', event => event.preventDefault());
    shield?.addEventListener('contextmenu', event => event.preventDefault());
    shield?.addEventListener('dragstart', event => event.preventDefault());

    pdfFrame?.addEventListener('load', hideLoading);

    loadBooks();
  }

  window.EdgeStoreBooks = { init: initBooks };
})();
