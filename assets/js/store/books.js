/**
 * EDGE Store - Books Library & Protected Canvas PDF Reader
 * Restores the protected canvas-based PDF.js viewer (no browser download toolbar),
 * preserves native page orientation (portrait & landscape), and lazy-loads PDF.js on demand.
 */
(() => {
  const { escapeHtml, getOptimizedImageUrl, safeImageSource } = window.EdgeConfig;
  let pdfJsPromise = null;

  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfJsPromise) return pdfJsPromise;

    pdfJsPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      script.async = true;
      script.onload = () => resolve(window.pdfjsLib);
      script.onerror = () => reject(new Error('تعذر تحميل عارض PDF.'));
      document.head.appendChild(script);
    });
    return pdfJsPromise;
  }

  function initBooks() {
    const grid = document.getElementById('books-grid');
    const modal = document.getElementById('book-reader-modal');
    const titleElement = document.getElementById('book-reader-title');
    const canvas = document.getElementById('book-page-canvas');
    const loading = document.getElementById('book-loading');
    const pageElement = document.getElementById('book-current-page');
    const pageInfo = document.getElementById('book-page-info');
    if (!grid) return;

    let currentPdf = null;
    let currentPartIndex = -1;
    let currentPage = 1;
    let totalPages = 0;
    let readerParts = [];
    let partPageCounts = [];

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

    async function renderPage() {
      if (!canvas || totalPages === 0) return;
      if (loading) loading.style.display = 'grid';
      try {
        const pdfjsLib = await loadPdfJs();
        let pageOffset = 0;
        let targetPart = 0;
        for (; targetPart < partPageCounts.length; targetPart++) {
          if (currentPage <= pageOffset + partPageCounts[targetPart]) break;
          pageOffset += partPageCounts[targetPart];
        }

        if (targetPart >= readerParts.length) throw new Error('Page is outside the book.');
        if (currentPartIndex !== targetPart) {
          if (currentPdf) await currentPdf.destroy();
          currentPdf = await pdfjsLib.getDocument({
            url: readerParts[targetPart],
            withCredentials: false
          }).promise;
          currentPartIndex = targetPart;
        }

        const page = await currentPdf.getPage(currentPage - pageOffset);
        const baseViewport = page.getViewport({ scale: 1 });
        const stage = document.getElementById('book-stage');
        // Fit every PDF page within the reader, preserving its native orientation.
        const maxWidth = Math.max(1, (stage?.clientWidth || window.innerWidth) - 24);
        const maxHeight = Math.max(1, (stage?.clientHeight || window.innerHeight * 0.7) - 24);
        const displayScale = Math.min(maxWidth / baseViewport.width, maxHeight / baseViewport.height);
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: Math.max(displayScale * pixelRatio, 0.1) });

        if (pageElement) {
          pageElement.style.width = `${Math.round(baseViewport.width * displayScale)}px`;
          pageElement.style.height = `${Math.round(baseViewport.height * displayScale)}px`;
          pageElement.style.aspectRatio = `${baseViewport.width} / ${baseViewport.height}`;
        }

        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        if (loading) loading.style.display = 'none';
        if (pageInfo) pageInfo.textContent = `${currentPage} / ${totalPages}`;
      } catch (error) {
        console.error('تعذر عرض صفحة من الكتاب:', error);
        if (loading) loading.textContent = `تعذر عرض الصفحة: ${error.message || 'خطأ غير معروف'}`;
      }
    }

    async function openBook(book) {
      if (!modal || !titleElement) return;
      titleElement.textContent = book.title;
      modal.classList.add('active');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if (loading) {
        loading.style.display = 'grid';
        loading.textContent = 'جاري تجهيز الصفحات...';
      }
      try {
        const pdfjsLib = await loadPdfJs();
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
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
          currentPdf = await pdfjsLib.getDocument({
            url: readerParts[0],
            withCredentials: false
          }).promise;
          currentPartIndex = 0;
          if (currentPdf.numPages !== partPageCounts[0]) {
            partPageCounts[0] = currentPdf.numPages;
            totalPages = partPageCounts.reduce((sum, count) => sum + count, 0);
          }
        } else {
          partPageCounts = [];
          totalPages = 0;
          for (let index = 0; index < readerParts.length; index++) {
            const partPdf = await pdfjsLib.getDocument({
              url: readerParts[index],
              withCredentials: false
            }).promise;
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
        if (loading) loading.textContent = `تعذر فتح الكتاب: ${error.message || 'خطأ غير معروف'}`;
      }
    }

    async function closeBookReader() {
      if (!modal) return;
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (currentPdf) await currentPdf.destroy();
      currentPdf = null;
      currentPartIndex = -1;
      totalPages = 0;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
        canvas.width = 0;
        canvas.height = 0;
      }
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
      if (!currentPdf || currentPage <= 1) return;
      pageElement?.classList.remove('turn-next');
      pageElement?.classList.add('turn-prev');
      setTimeout(() => pageElement?.classList.remove('turn-prev'), 350);
      currentPage -= 1;
      await renderPage();
    });

    document.getElementById('book-next')?.addEventListener('click', async () => {
      if (!currentPdf || currentPage >= totalPages) return;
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
    });

    modal?.addEventListener('contextmenu', event => event.preventDefault());
    modal?.addEventListener('dragstart', event => event.preventDefault());

    loadBooks();
  }

  window.EdgeStoreBooks = { init: initBooks };
})();
