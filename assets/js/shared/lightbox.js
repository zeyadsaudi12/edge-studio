/**
 * EDGE Creative Studio - Shared Project Gallery Lightbox
 * Used by both index.html and portfolio.html
 */
(() => {
  const { escapeHtml, getProjectImages, CATEGORY_TITLE_MAP } = window.EdgeConfig;

  let projectModal = null;
  let modalBody = null;
  let modalCloseBtn = null;
  let activeImages = [];
  let activeIndex = 0;
  let bound = false;

  function ensureElements() {
    projectModal = document.getElementById('project-modal');
    modalBody = document.getElementById('modal-dynamic-content');
    modalCloseBtn = document.getElementById('modal-close-btn');
    if (!projectModal || !modalBody || bound) return;
    bound = true;

    modalCloseBtn?.addEventListener('click', close);
    projectModal.addEventListener('click', (event) => {
      if (event.target === projectModal) close();
    });
    document.addEventListener('keydown', (event) => {
      if (!projectModal?.classList.contains('active')) return;
      if (event.key === 'Escape') close();
      if (activeImages.length > 1) {
        if (event.key === 'ArrowLeft') setActiveImage(activeIndex + 1);
        if (event.key === 'ArrowRight') setActiveImage(activeIndex - 1);
      }
    });
  }

  function setActiveImage(index) {
    if (activeImages.length === 0) return;
    activeIndex = (index + activeImages.length) % activeImages.length;
    const mainImg = document.getElementById('modal-main-img');
    const counterEl = document.getElementById('modal-gallery-counter');
    if (mainImg) mainImg.src = activeImages[activeIndex];
    if (counterEl) counterEl.textContent = `${activeIndex + 1} / ${activeImages.length}`;
    modalBody?.querySelectorAll('.modal-gallery-thumb').forEach((thumb, i) => {
      thumb.classList.toggle('active', i === activeIndex);
    });
  }

  function open(item, options = {}) {
    ensureElements();
    if (!item || !projectModal || !modalBody) return;

    activeImages = getProjectImages(item, 1600);
    activeIndex = 0;
    const hasMultiple = activeImages.length > 1;
    const thumbsHtml = hasMultiple
      ? `
        <div class="modal-gallery-thumbs">
          ${activeImages.map((src, i) => `
            <button type="button" class="modal-gallery-thumb ${i === 0 ? 'active' : ''}" data-gallery-idx="${i}" aria-label="عرض صورة ${i + 1}">
              <img src="${src}" alt="${escapeHtml(item.title)} - ${i + 1}" loading="lazy">
            </button>
          `).join('')}
        </div>
      `
      : '';

    const requestBtnHtml = options.onRequestSimilar
      ? `<button type="button" class="btn btn-primary btn-sm" id="modal-request-action" style="flex:1;"><i class="fa-solid fa-paper-plane"></i> طلب تصميم مشابه</button>`
      : `<a href="/#order-wizard-section" class="btn btn-primary btn-sm" style="flex:1;"><i class="fa-solid fa-paper-plane"></i> طلب تصميم مشابه</a>`;

    modalBody.innerHTML = `
      <div class="modal-img-container modal-gallery-stage">
        <img id="modal-main-img" src="${activeImages[0] || ''}" alt="${escapeHtml(item.title)}" decoding="async">
        ${hasMultiple ? `
          <button type="button" class="modal-gallery-nav prev" id="modal-gallery-prev" aria-label="الصورة السابقة">
            <i class="fa-solid fa-chevron-right"></i>
          </button>
          <button type="button" class="modal-gallery-nav next" id="modal-gallery-next" aria-label="الصورة التالية">
            <i class="fa-solid fa-chevron-left"></i>
          </button>
          <span class="modal-gallery-counter" id="modal-gallery-counter">1 / ${activeImages.length}</span>
        ` : ''}
      </div>
      ${thumbsHtml}
      <div class="modal-details-body">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.8rem;">
          <span class="section-badge" style="font-size:0.8rem; padding:0.25rem 0.75rem; margin:0;">${escapeHtml(item.categoryName || CATEGORY_TITLE_MAP[item.category] || 'تصميم إبداعي')}</span>
          ${item.year ? `<span style="color:var(--text-dim); font-size:0.85rem;"><i class="fa-regular fa-calendar"></i> سنة التنفيذ: ${escapeHtml(item.year)}</span>` : ''}
        </div>
        <h2 style="font-size:1.4rem; margin-bottom:0.4rem; color:var(--text-main);">${escapeHtml(item.title)}</h2>
        ${item.client ? `<p style="color:var(--text-accent); font-weight:600; font-size:0.95rem; margin-bottom:0.8rem;"><i class="fa-solid fa-user-tie"></i> العميل: ${escapeHtml(item.client)}</p>` : ''}
        ${item.description ? `<p style="color:var(--text-muted); line-height:1.7; font-size:0.9rem; margin-bottom:1.1rem;">${escapeHtml(item.description)}</p>` : ''}
        <div style="display:flex; gap:0.8rem; flex-wrap:wrap; margin-top:0.6rem;">
          ${requestBtnHtml}
          <button type="button" class="btn btn-outline btn-sm" id="modal-close-action">إغلاق المعاينة</button>
        </div>
      </div>
    `;

    projectModal.classList.add('active');
    document.body.style.overflow = 'hidden';

    if (hasMultiple) {
      document.getElementById('modal-gallery-prev')?.addEventListener('click', (event) => {
        event.stopPropagation();
        setActiveImage(activeIndex - 1);
      });
      document.getElementById('modal-gallery-next')?.addEventListener('click', (event) => {
        event.stopPropagation();
        setActiveImage(activeIndex + 1);
      });
      modalBody.querySelectorAll('.modal-gallery-thumb').forEach(btn => {
        btn.addEventListener('click', () => {
          setActiveImage(parseInt(btn.getAttribute('data-gallery-idx'), 10));
        });
      });
    }

    document.getElementById('modal-close-action')?.addEventListener('click', close);
    if (options.onRequestSimilar) {
      document.getElementById('modal-request-action')?.addEventListener('click', () => {
        close();
        options.onRequestSimilar(item);
      });
    }
  }

  function close() {
    if (!projectModal) return;
    projectModal.classList.remove('active');
    document.body.style.overflow = '';
    activeImages = [];
  }

  window.EdgeLightbox = { open, close };
})();
