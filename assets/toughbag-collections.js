(() => {
  const initCollections = (root) => {
    const panel = root.querySelector('[data-tb-filter-panel]');
    const backdrop = root.querySelector('[data-tb-filter-backdrop]');
    const openButton = root.querySelector('[data-tb-filter-open]');
    const closeButton = root.querySelector('[data-tb-filter-close]');
    if (!panel || !backdrop || !openButton || root.dataset.tbCollectionsReady === 'true') return;
    root.dataset.tbCollectionsReady = 'true';

    const setOpen = (open) => {
      panel.classList.toggle('is-open', open);
      backdrop.classList.toggle('is-open', open);
      openButton.setAttribute('aria-expanded', String(open));
      document.body.classList.toggle('tb-collections-filter-open', open);
    };

    openButton.addEventListener('click', () => setOpen(true));
    closeButton?.addEventListener('click', () => setOpen(false));
    backdrop.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && panel.classList.contains('is-open')) setOpen(false);
    });

    root.querySelectorAll('[data-tb-auto-submit]').forEach((select) => {
      select.addEventListener('change', () => select.form?.requestSubmit());
    });
  };

  const boot = () => document.querySelectorAll('.tb-collections').forEach(initCollections);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
  document.addEventListener('shopify:section:load', (event) => {
    const root = event.target.querySelector('.tb-collections');
    if (root) initCollections(root);
  });
})();
