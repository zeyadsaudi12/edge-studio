/**
 * EDGE Store - Pricing Packages Module
 */
(() => {
  const { escapeHtml } = window.EdgeConfig;
  let publicPackagesList = [];

  async function fetchPublicPackages() {
    try {
      const res = await fetch('/api/packages');
      const data = await res.json();
      if (data.success && Array.isArray(data.packages)) {
        publicPackagesList = data.packages;
        try {
          localStorage.setItem('edge_custom_packages', JSON.stringify(publicPackagesList));
        } catch (e) {}
        return publicPackagesList;
      }
    } catch (e) {
      console.warn('API /api/packages offline, using local storage cache.');
    }

    try {
      const saved = localStorage.getItem('edge_custom_packages');
      if (saved) {
        publicPackagesList = JSON.parse(saved);
        return publicPackagesList;
      }
    } catch (e) {}
    return [];
  }

  async function renderPricing() {
    const pricingContainer = document.getElementById('pricing-categories-container');
    if (!pricingContainer) return;

    const allPackages = await fetchPublicPackages();
    pricingContainer.innerHTML = '';

    const categoriesMeta = [
      {
        id: 'social',
        title: 'خدمات السوشيال ميديا',
        subtitle: 'تصاميم احترافية لمنصات إنستغرام، فيسبوك، تيك توك، ولينكد إن تزيد تفاعل حسابك ومبيعاتك',
        icon: 'fa-share-nodes'
      },
      {
        id: 'print',
        title: 'خدمات المطبوعات والتغليف',
        subtitle: 'مطبوعات تجارية وتسويقية معدّة بدقة طباعية CMYK ومع خطوط القص لتضمن أعلى جودة في أي مطبعة',
        icon: 'fa-print'
      },
      {
        id: 'branding',
        title: 'خدمات الهوية البصرية والعلامات التجارية',
        subtitle: 'بناء أساس قوي ومميز لعلامتك التجارية يميزك عن المنافسين ويبقى في ذاكرة عملائك لسنوات',
        icon: 'fa-wand-magic-sparkles'
      }
    ];

    categoriesMeta.forEach(cat => {
      const catPackages = allPackages.filter(p => p.category === cat.id);
      const section = document.createElement('div');
      section.className = 'pricing-cat-wrapper';

      const cardsHtml = catPackages.length === 0
        ? `
          <div style="grid-column: 1 / -1; text-align:center; padding:2.5rem; background:var(--bg-card); border:1px dashed var(--border-subtle); border-radius:14px; color:var(--text-muted);">
            <i class="fa-solid fa-layer-group fa-2x" style="margin-bottom:0.8rem; opacity:0.4; display:block; color:var(--edge-cyan-glow);"></i>
            لا توجد باقات مضافة في هذا القسم حالياً. يمكنك إضافة باقات مخصصة من لوحة التحكم.
          </div>
        `
        : catPackages.map(pkg => {
            const featuresHtml = (pkg.features || []).map(f => `
              <li><i class="fa-solid fa-circle-check"></i> ${escapeHtml(f)}</li>
            `).join('');

            const popularClass = pkg.popular ? 'popular' : '';
            const badgeHtml = pkg.badge
              ? `<span class="popular-badge">${escapeHtml(pkg.badge)}</span>`
              : (pkg.popular ? `<span class="popular-badge">الأكثر طلباً</span>` : '');

            const pkgId = escapeHtml(pkg._id || pkg.id);
            const pkgName = escapeHtml(pkg.name);
            const pkgPrice = escapeHtml(pkg.price);
            const pkgCurrency = escapeHtml(pkg.currency || 'ج.م');

            return `
              <div class="price-card ${popularClass}">
                ${badgeHtml}
                <h4 class="price-card-title">${pkgName}</h4>
                <div class="price-amount-wrap">
                  <span class="price-num">${pkgPrice}</span>
                  <span class="price-currency">${pkgCurrency}</span>
                  <span class="price-period">/ ${escapeHtml(pkg.period || 'للتصميم')}</span>
                </div>
                <p class="price-desc">${escapeHtml(pkg.description || '')}</p>
                <ul class="price-features-list">${featuresHtml}</ul>
                <button type="button" class="btn ${pkg.popular ? 'btn-primary' : 'btn-outline'} btn-select-package"
                        data-pkg-id="${pkgId}"
                        data-cat-id="${escapeHtml(cat.id)}"
                        data-pkg-name="${pkgName}"
                        data-pkg-price="${pkgPrice}">
                  <i class="fa-solid fa-cart-shopping"></i> اطلب هذه الباقة الآن
                </button>
              </div>
            `;
          }).join('');

      section.innerHTML = `
        <div class="pricing-cat-header">
          <div class="pricing-cat-icon"><i class="fa-solid ${cat.icon}"></i></div>
          <div class="pricing-cat-info">
            <h3>${cat.title}</h3>
            <p>${cat.subtitle}</p>
          </div>
        </div>
        <div class="pricing-cards-grid">${cardsHtml}</div>
      `;

      pricingContainer.appendChild(section);
    });

    pricingContainer.querySelectorAll('.btn-select-package').forEach(btn => {
      btn.addEventListener('click', () => {
        if (typeof window.selectPackageAndGoToWizard === 'function') {
          window.selectPackageAndGoToWizard({
            id: btn.getAttribute('data-pkg-id'),
            categoryId: btn.getAttribute('data-cat-id'),
            name: btn.getAttribute('data-pkg-name'),
            price: btn.getAttribute('data-pkg-price')
          });
        }
      });
    });
  }

  window.EdgeStorePricing = {
    init: renderPricing,
    fetchPublicPackages,
    getPackages: () => publicPackagesList
  };
})();
