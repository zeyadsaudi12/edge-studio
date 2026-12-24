/**
 * EDGE Store - Fast Paginated Portfolio & Packaging Showcase
 * Uses lightweight /api/projects endpoint with server-side filtering & pagination
 */
(() => {
  const { CATEGORY_TITLE_MAP, createSkeletonCards, createPortfolioCard } = window.EdgeConfig;
  const PAGE_SIZE = 12;

  function initStorePortfolio() {
    const portfolioContainer = document.getElementById('portfolio-grid');
    const packagingContainer = document.getElementById('packaging-grid');
    const portfolioShell = document.getElementById('portfolio-slider-shell');
    const packagingShell = document.getElementById('packaging-slider-shell');
    const portfolioTabs = document.querySelectorAll('.portfolio-tabs .tab-btn');
    const showingInfo = document.getElementById('portfolio-showing-info');
    const btnViewAll = document.getElementById('btn-view-all-gallery');

    if (!portfolioContainer && !packagingContainer) return;

    const portfolioSlider = window.EdgeFX?.bindSlider(portfolioShell);
    const packagingSlider = window.EdgeFX?.bindSlider(packagingShell);

    let currentCategory = 'all';
    let showAllMode = false;
    let currentPage = 1;
    let hasMore = false;
    let isLoading = false;
    let categoryCounts = { all: 0, home: 0 };
    let renderedItems = [];

    function openItem(item) {
      window.EdgeLightbox.open(item, {
        onRequestSimilar: (selected) => {
          if (typeof window.requestSpecificCategory === 'function') {
            window.requestSpecificCategory(selected.category, selected.title);
          }
        }
      });
    }

    function updateCounters(counts) {
      if (!counts) return;
      categoryCounts = { ...categoryCounts, ...counts };
      const elAll = document.getElementById('home-count-all');
      if (elAll) elAll.textContent = counts.home ?? counts.all ?? 0;

      Object.keys(CATEGORY_TITLE_MAP).forEach(cat => {
        if (cat === 'all') return;
        const el = document.getElementById(`home-count-${cat}`);
        if (el) el.textContent = counts[cat] ?? 0;
      });
    }

    function updateFooterButton() {
      if (!btnViewAll) return;
      const homeCount = categoryCounts.home ?? 0;
      const allCount = categoryCounts.all ?? 0;

      btnViewAll.style.display = 'inline-flex';
      if (currentCategory !== 'all') {
        if (hasMore) {
          btnViewAll.innerHTML = `<i class="fa-solid fa-plus"></i> عرض المزيد من ${CATEGORY_TITLE_MAP[currentCategory] || 'التصاميم'}`;
        } else {
          btnViewAll.innerHTML = `<i class="fa-solid fa-star" style="color:#FBBF24;"></i> العودة إلى آخر الأعمال (${homeCount}) <i class="fa-solid fa-arrow-left" style="margin-right:0.45rem; font-size:0.9rem;"></i>`;
        }
      } else if (showAllMode) {
        if (hasMore) {
          btnViewAll.innerHTML = `<i class="fa-solid fa-plus"></i> تحميل المزيد من التصاميم (${renderedItems.length} / ${allCount})`;
        } else {
          btnViewAll.innerHTML = `<i class="fa-solid fa-star" style="color:#FBBF24;"></i> عرض آخر الأعمال المختارة فقط (${homeCount}) <i class="fa-solid fa-chevron-up" style="margin-right:0.45rem; font-size:0.9rem;"></i>`;
        }
      } else {
        if (hasMore) {
          btnViewAll.innerHTML = `<i class="fa-solid fa-plus"></i> عرض المزيد من آخر الأعمال (${renderedItems.length} / ${homeCount})`;
        } else {
          btnViewAll.innerHTML = `<i class="fa-solid fa-layer-group"></i> تصفح جميع التصاميم (${allCount} تصميم) <i class="fa-solid fa-chevron-down" style="margin-right:0.45rem; font-size:0.9rem;"></i>`;
        }
      }
    }

    async function loadPortfolioPage({ reset = false } = {}) {
      if (!portfolioContainer || isLoading) return;
      isLoading = true;

      if (reset) {
        currentPage = 1;
        renderedItems = [];
        portfolioContainer.classList.toggle('is-grid-mode', showAllMode);
        portfolioContainer.innerHTML = createSkeletonCards(6);
        portfolioContainer.scrollTo({ left: 0, behavior: 'auto' });
        portfolioSlider?.refresh();
      }

      const params = new URLSearchParams();
      params.set('page', String(currentPage));
      params.set('limit', String(PAGE_SIZE));
      params.set('counts', reset ? 'true' : 'false');

      if (currentCategory !== 'all') {
        params.set('category', currentCategory);
      } else if (!showAllMode) {
        params.set('homeOnly', 'true');
      }

      try {
        const res = await fetch(`/api/projects?${params.toString()}`);
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message || 'تعذر تحميل المشاريع');

        if (data.counts) updateCounters(data.counts);
        hasMore = Boolean(data.hasMore);

        const items = Array.isArray(data.projects) ? data.projects : [];
        if (reset) portfolioContainer.innerHTML = '';

        if (reset && items.length === 0) {
          if (showingInfo) showingInfo.textContent = '';
          portfolioContainer.innerHTML = `
            <div class="portfolio-empty-state">
              <i class="fa-solid fa-folder-open fa-3x"></i>
              <p>لا توجد أعمال معروضة في هذا القسم حالياً. ترقبوا إضافات جديدة قريباً!</p>
            </div>
          `;
          updateFooterButton();
          return;
        }

        const startIdx = renderedItems.length;
        const fragment = document.createDocumentFragment();
        items.forEach((item, i) => {
          renderedItems.push(item);
          fragment.appendChild(createPortfolioCard(item, startIdx + i, openItem));
        });
        portfolioContainer.appendChild(fragment);
        requestAnimationFrame(() => portfolioSlider?.refresh());

        if (showingInfo) {
          const total = data.total ?? renderedItems.length;
          if (currentCategory !== 'all') {
            showingInfo.innerHTML = `يتم عرض <strong>${renderedItems.length}</strong> من أصل <strong>${total}</strong> تصميم في <strong>${CATEGORY_TITLE_MAP[currentCategory] || currentCategory}</strong>`;
          } else if (showAllMode) {
            showingInfo.innerHTML = `يتم عرض <strong>${renderedItems.length}</strong> من أصل <strong>${total}</strong> تصميم من كافة الأقسام`;
          } else {
            showingInfo.innerHTML = `يتم عرض <strong>${renderedItems.length}</strong> من <strong>آخر الأعمال</strong> المختارة للرئيسية (${total} تصميم)`;
          }
        }

        updateFooterButton();
      } catch (err) {
        if (reset) {
          portfolioContainer.innerHTML = `
            <div class="portfolio-empty-state">
              <i class="fa-solid fa-wifi fa-2x"></i>
              <p>تعذر تحميل المشاريع حالياً. يرجى المحاولة مرة أخرى.</p>
            </div>
          `;
        }
      } finally {
        isLoading = false;
      }
    }

    async function loadPackagingShowcase() {
      if (!packagingContainer) return;
      packagingContainer.innerHTML = createSkeletonCards(3);
      try {
        const res = await fetch('/api/projects?category=packaging&page=1&limit=12&counts=false');
        const data = await res.json();
        const items = data.success && Array.isArray(data.projects) ? data.projects : [];
        packagingContainer.innerHTML = '';

        if (items.length === 0) {
          packagingContainer.innerHTML = `
            <div class="portfolio-empty-state">
              <i class="fa-solid fa-box-open fa-3x"></i>
              <p>سيتم عرض مشاريع الباكديجنج وتغليف المنتجات هنا فور إضافتها من لوحة التحكم.</p>
            </div>
          `;
          packagingSlider?.refresh();
          return;
        }

        const fragment = document.createDocumentFragment();
        items.forEach((item, index) => {
          fragment.appendChild(createPortfolioCard(item, index, openItem));
        });
        packagingContainer.appendChild(fragment);
        requestAnimationFrame(() => packagingSlider?.refresh());
      } catch (err) {
        packagingContainer.innerHTML = `
          <div class="portfolio-empty-state">
            <i class="fa-solid fa-box-open fa-2x"></i>
            <p>تعذر تحميل قسم الباكديجنج حالياً.</p>
          </div>
        `;
      }
    }

    portfolioTabs.forEach(tab => {
      tab.addEventListener('click', () => {
        portfolioTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentCategory = tab.getAttribute('data-filter') || 'all';
        showAllMode = false;
        loadPortfolioPage({ reset: true });
      });
    });

    btnViewAll?.addEventListener('click', () => {
      if (hasMore) {
        currentPage += 1;
        loadPortfolioPage({ reset: false });
        return;
      }

      if (currentCategory !== 'all') {
        portfolioTabs.forEach(t => t.classList.toggle('active', t.getAttribute('data-filter') === 'all'));
        currentCategory = 'all';
        showAllMode = false;
        loadPortfolioPage({ reset: true });
        return;
      }

      showAllMode = !showAllMode;
      loadPortfolioPage({ reset: true });
    });

    document.getElementById('btn-order-packaging')?.addEventListener('click', () => {
      if (typeof window.selectPackageAndGoToWizard === 'function') {
        window.selectPackageAndGoToWizard({
          id: 'print-custom',
          categoryId: 'print',
          categoryName: 'مطبوعات وتغليف',
          name: 'طلب تصميم باكديجنج وتغليف منتجات',
          price: '200'
        });
      }
    });

    loadPortfolioPage({ reset: true });
    loadPackagingShowcase();
  }

  window.EdgeStorePortfolio = { init: initStorePortfolio };
})();
