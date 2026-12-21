/**
 * EDGE Studio - Full Portfolio Page (/portfolio)
 * Uses shared EdgeConfig & EdgeLightbox with server-side pagination & search.
 */
document.addEventListener('DOMContentLoaded', () => {
  const { PROJECT_CATEGORIES, CATEGORY_TITLE_MAP, createSkeletonCards, createPortfolioCard } = window.EdgeConfig;
  const grid = document.getElementById('full-portfolio-grid');
  const tabs = document.querySelectorAll('.portfolio-tabs .tab-btn');
  const searchInput = document.getElementById('portfolio-search-input');
  const loadMoreBtn = document.getElementById('portfolio-load-more');
  const resultsInfo = document.getElementById('portfolio-results-info');

  const validFilters = ['all', ...PROJECT_CATEGORIES.map(c => c.id)];
  const PAGE_SIZE = 12;

  const urlParams = new URLSearchParams(window.location.search);
  let currentFilter = validFilters.includes(urlParams.get('cat')) ? urlParams.get('cat') : 'all';
  let currentSearch = (urlParams.get('q') || '').trim();
  let currentPage = 1;
  let hasMore = false;
  let isLoading = false;
  let renderedCount = 0;

  if (searchInput && currentSearch) searchInput.value = currentSearch;

  function updateCounters(counts) {
    if (!counts) return;
    const allEl = document.getElementById('count-all');
    if (allEl) allEl.textContent = counts.all ?? 0;
    PROJECT_CATEGORIES.forEach(cat => {
      const el = document.getElementById(`count-${cat.id}`);
      if (el) el.textContent = counts[cat.id] ?? 0;
    });
  }

  function syncUrl() {
    const nextUrl = new URL(window.location.href);
    if (currentFilter === 'all') nextUrl.searchParams.delete('cat');
    else nextUrl.searchParams.set('cat', currentFilter);
    if (!currentSearch) nextUrl.searchParams.delete('q');
    else nextUrl.searchParams.set('q', currentSearch);
    history.replaceState(null, '', nextUrl);
  }

  function syncActiveTab() {
    tabs.forEach(tab => {
      tab.classList.toggle('active', tab.getAttribute('data-filter') === currentFilter);
    });
  }

  async function loadPage({ reset = false } = {}) {
    if (!grid || isLoading) return;
    isLoading = true;

    if (reset) {
      currentPage = 1;
      renderedCount = 0;
      grid.innerHTML = createSkeletonCards(8);
      if (loadMoreBtn) loadMoreBtn.style.display = 'none';
    } else if (loadMoreBtn) {
      loadMoreBtn.disabled = true;
      loadMoreBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> جاري تحميل المزيد...';
    }

    const params = new URLSearchParams({
      page: String(currentPage),
      limit: String(PAGE_SIZE),
      counts: reset ? 'true' : 'false'
    });
    if (currentFilter !== 'all') params.set('category', currentFilter);
    if (currentSearch) params.set('search', currentSearch);

    try {
      const res = await fetch(`/api/projects?${params.toString()}`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || 'تعذر تحميل المشاريع.');

      if (data.counts) updateCounters(data.counts);
      hasMore = Boolean(data.hasMore);

      const items = Array.isArray(data.projects) ? data.projects : [];
      if (reset) grid.innerHTML = '';

      if (reset && items.length === 0) {
        grid.innerHTML = `
          <div class="portfolio-empty-state">
            <i class="fa-solid fa-folder-open fa-3x"></i>
            <p>${currentSearch ? 'لا توجد نتائج مطابقة لبحثك. جرّب كلمة أخرى.' : 'لا توجد تصاميم في هذا القسم حالياً.'}</p>
          </div>
        `;
        if (resultsInfo) resultsInfo.textContent = '';
        if (loadMoreBtn) loadMoreBtn.style.display = 'none';
        return;
      }

      const startIndex = renderedCount;
      const fragment = document.createDocumentFragment();
      items.forEach((item, index) => {
        fragment.appendChild(createPortfolioCard(item, startIndex + index, (selected) => {
          window.EdgeLightbox.open(selected);
        }));
        renderedCount += 1;
      });
      grid.appendChild(fragment);

      if (resultsInfo) {
        const total = data.total ?? renderedCount;
        const label = currentFilter === 'all' ? 'جميع الأقسام' : (CATEGORY_TITLE_MAP[currentFilter] || currentFilter);
        resultsInfo.innerHTML = `يتم عرض <strong>${renderedCount}</strong> من أصل <strong>${total}</strong> تصميم في <strong>${label}</strong>`;
      }

      if (loadMoreBtn) {
        loadMoreBtn.style.display = hasMore ? 'inline-flex' : 'none';
        loadMoreBtn.disabled = false;
        loadMoreBtn.innerHTML = `<i class="fa-solid fa-plus"></i> عرض المزيد من المشاريع (${renderedCount} / ${data.total ?? renderedCount})`;
      }
    } catch (err) {
      if (reset) {
        grid.innerHTML = `
          <div class="portfolio-empty-state">
            <i class="fa-solid fa-wifi fa-2x"></i>
            <p>تعذر تحميل معرض الأعمال حالياً. يرجى تحديث الصفحة.</p>
          </div>
        `;
      }
      if (loadMoreBtn) {
        loadMoreBtn.disabled = false;
        loadMoreBtn.innerHTML = '<i class="fa-solid fa-rotate-right"></i> إعادة المحاولة';
      }
    } finally {
      isLoading = false;
    }
  }

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const nextFilter = tab.getAttribute('data-filter') || 'all';
      currentFilter = validFilters.includes(nextFilter) ? nextFilter : 'all';
      syncActiveTab();
      syncUrl();
      loadPage({ reset: true });
    });
  });

  if (searchInput) {
    let searchTimer = null;
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        currentSearch = searchInput.value.trim();
        syncUrl();
        loadPage({ reset: true });
      }, 280);
    });
  }

  loadMoreBtn?.addEventListener('click', () => {
    if (!hasMore) return;
    currentPage += 1;
    loadPage({ reset: false });
  });

  window.addEventListener('popstate', () => {
    const p = new URLSearchParams(window.location.search);
    const f = p.get('cat') || 'all';
    currentFilter = validFilters.includes(f) ? f : 'all';
    currentSearch = (p.get('q') || '').trim();
    if (searchInput) searchInput.value = currentSearch;
    syncActiveTab();
    loadPage({ reset: true });
  });

  syncActiveTab();
  loadPage({ reset: true });
});
