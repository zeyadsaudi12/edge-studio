/**
 * EDGE Creative Studio - Storefront Entry Point
 * Clean bootstrapper orchestrating modular store components.
 */
document.addEventListener('DOMContentLoaded', () => {
  window.EdgeStorePortfolio?.init();
  window.EdgeStoreOrderWizard?.init();
  window.EdgeStoreBooks?.init();

  // ScrollSpy for fixed navbar & mobile bottom dock active link
  const spySections = document.querySelectorAll('section[id]');
  const spyNavLinks = document.querySelectorAll('.nav-menu a.nav-link, .mobile-bottom-nav a.mobile-bottom-link');

  if (spySections.length > 0 && spyNavLinks.length > 0) {
    let ticking = false;
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        let currentId = '';
        const scrollPos = window.pageYOffset + 120;
        spySections.forEach(section => {
          const top = section.offsetTop;
          const height = section.offsetHeight;
          if (scrollPos >= top && scrollPos < top + height) {
            currentId = section.getAttribute('id');
          }
        });
        if (currentId) {
          spyNavLinks.forEach(link => {
            link.classList.remove('active');
            const dataTarget = link.getAttribute('data-bottom-nav');
            if (dataTarget && dataTarget === currentId) {
              link.classList.add('active');
              return;
            }
            try {
              if (new URL(link.href, window.location.href).hash === `#${currentId}`) {
                link.classList.add('active');
              }
            } catch (e) {}
          });
        }
        ticking = false;
      });
    }, { passive: true });
  }
});
