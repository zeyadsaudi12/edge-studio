/**
 * EDGE Creative Studio - Shared Frontend Configuration & Safe Helpers
 */
(() => {
  const STUDIO_WHATSAPP_NUMBER = '201556448880';

  const PROJECT_CATEGORIES = [
    { id: 'posts', label: 'بوستات', fullLabel: 'بوستات (Posts)', icon: 'fa-solid fa-image' },
    { id: 'covers', label: 'أغلفة', fullLabel: 'أغلفة (Covers)', icon: 'fa-solid fa-rectangle-ad' },
    { id: 'frames', label: 'إطارات', fullLabel: 'إطارات (Frames)', icon: 'fa-regular fa-square' },
    { id: 'profiles', label: 'بروفايلات', fullLabel: 'بروفايلات (Profiles)', icon: 'fa-solid fa-id-badge' },
    { id: 'thum', label: 'ثمنيل Thum', fullLabel: 'صور مصغرة (Thum)', icon: 'fa-brands fa-youtube' },
    { id: 'certificates', label: 'شهادات تقدير', fullLabel: 'شهادات تقدير', icon: 'fa-solid fa-award' },
    { id: 'packaging', label: 'باكدجنج', fullLabel: 'باكديجنج وتغليف (Packaging)', icon: 'fa-solid fa-box-open' },
    { id: 'social', label: 'سوشيال ميديا', fullLabel: 'سوشيال ميديا', icon: 'fa-solid fa-share-nodes' },
    { id: 'print', label: 'مطبوعات', fullLabel: 'مطبوعات وتغليف', icon: 'fa-solid fa-print' },
    { id: 'branding', label: 'هوية بصرية', fullLabel: 'هويات بصرية', icon: 'fa-solid fa-wand-magic-sparkles' }
  ];

  const CATEGORY_TITLE_MAP = Object.fromEntries(
    PROJECT_CATEGORIES.map(cat => [cat.id, cat.fullLabel])
  );
  CATEGORY_TITLE_MAP.all = 'آخر الأعمال';

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function safeImageSource(value) {
    if (typeof value !== 'string') return '';
    if (/^https:\/\/[^\s]+$/i.test(value)) return escapeHtml(value);
    if (/^\/api\/projects\/[a-zA-Z0-9_%-]+\/media\/\d+$/.test(value)) return escapeHtml(value);
    if (/^\/?assets\/[a-zA-Z0-9._/-]+$/.test(value) && !value.split('/').includes('..')) {
      return escapeHtml(value);
    }
    if (/^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(value)) {
      return escapeHtml(value);
    }
    return '';
  }

  function safeColor(value) {
    return /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#0A58CA';
  }

  function getOptimizedImageUrl(url, width = 720) {
    if (typeof url !== 'string') return '';
    if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(url)) return url;
    if (/\/image\/upload\/[^/]*(?:f_auto|q_auto|w_\d+)/i.test(url)) return url;
    return url.replace(
      /\/image\/upload\//i,
      `/image/upload/f_auto,q_auto,w_${width},c_limit/`
    );
  }

  function getProjectImages(item, width = 0) {
    if (!item) return [];
    const list = [];
    const seen = new Set();
    const sources = Array.isArray(item.gallery) && item.gallery.length > 0
      ? [item.image, ...item.gallery]
      : [item.image];
    for (const src of sources) {
      const transformed = width > 0 ? getOptimizedImageUrl(src, width) : src;
      const safe = safeImageSource(transformed);
      if (safe && !seen.has(safe)) {
        seen.add(safe);
        list.push(safe);
      }
    }
    return list;
  }

  function getCardThumbnail(item) {
    if (!item) return '';
    const raw = item.thumbImage || item.image || (Array.isArray(item.gallery) ? item.gallery[0] : '');
    return safeImageSource(getOptimizedImageUrl(raw, 720));
  }

  function createSkeletonCards(count = 6) {
    return Array.from({ length: count }, () => `
      <div class="portfolio-skeleton" aria-hidden="true">
        <div class="portfolio-skeleton-image"></div>
        <div class="portfolio-skeleton-body">
          <div class="portfolio-skeleton-line short"></div>
          <div class="portfolio-skeleton-line"></div>
          <div class="portfolio-skeleton-line medium"></div>
        </div>
      </div>
    `).join('');
  }

  function createPortfolioCard(item, index, onOpen) {
    const coverImg = getCardThumbnail(item);
    const totalImages = item.galleryCount || (Array.isArray(item.gallery) ? item.gallery.length : 1);
    const card = document.createElement('article');
    card.className = 'portfolio-card';
    card.style.animationDelay = `${Math.min(index, 8) * 35}ms`;
    card.setAttribute('data-category', item.category || '');
    card.setAttribute('tabindex', '0');
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `معاينة ${item.title || 'المشروع'}`);

    const tagsHtml = Array.isArray(item.tags) && item.tags.length > 0
      ? item.tags.slice(0, 4).map(tag => `<span class="tag-badge">#${escapeHtml(tag)}</span>`).join('')
      : '';

    const galleryBadgeHtml = totalImages > 1
      ? `<span class="project-gallery-badge"><i class="fa-regular fa-images"></i> ${totalImages} صور</span>`
      : '';

    card.innerHTML = `
      <div class="portfolio-thumb-wrap">
        <img src="${coverImg}" alt="${escapeHtml(item.title)}" class="portfolio-thumb" loading="lazy" decoding="async">
        ${galleryBadgeHtml}
        <div class="portfolio-overlay">
          <span class="overlay-btn">
            <i class="fa-solid fa-expand"></i> ${totalImages > 1 ? `معاينة الألبوم (${totalImages} صور)` : 'معاينة وتفاصيل'}
          </span>
        </div>
        <div class="mobile-tap-hint">
          <i class="fa-solid fa-magnifying-glass-plus"></i> ${totalImages > 1 ? `${totalImages} صور` : 'اضغط للمعاينة'}
        </div>
      </div>
      <div class="portfolio-body">
        <div class="portfolio-meta">
          <span class="portfolio-cat-tag">${escapeHtml(item.categoryName || CATEGORY_TITLE_MAP[item.category] || 'تصميم إبداعي')}</span>
          ${item.year ? `<span class="portfolio-year">${escapeHtml(item.year)}</span>` : ''}
        </div>
        <h3 class="portfolio-title">${escapeHtml(item.title)}</h3>
        ${item.description ? `<p class="portfolio-desc">${escapeHtml(item.description)}</p>` : ''}
        ${tagsHtml ? `<div class="portfolio-tags">${tagsHtml}</div>` : ''}
      </div>
    `;

    card.addEventListener('click', () => onOpen(item));
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onOpen(item);
      }
    });

    return card;
  }

  window.EdgeConfig = {
    STUDIO_WHATSAPP_NUMBER,
    PROJECT_CATEGORIES,
    CATEGORY_TITLE_MAP,
    escapeHtml,
    safeImageSource,
    safeColor,
    getOptimizedImageUrl,
    getProjectImages,
    getCardThumbnail,
    createSkeletonCards,
    createPortfolioCard
  };
})();
