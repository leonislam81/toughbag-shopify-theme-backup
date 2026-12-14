(function () {
  var sections = document.querySelectorAll('.tb-b2b [data-biz-logo-carousel]');
  if (!sections.length) return;

  sections.forEach(function (carousel) {
    if (carousel.dataset.initialized === 'true') return;
    var track = carousel.querySelector('[data-biz-logo-track]');
    if (!track) return;
    var cards = Array.prototype.slice.call(track.children);
    if (cards.length < 2) return;
    carousel.dataset.initialized = 'true';

    var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var index = 0;
    var timer = null;
    var resizeTimer = null;
    var visible = 4;
    var clones = 0;
    var paused = false;

    function visibleCount() {
      if (window.matchMedia('(max-width: 760px)').matches) return 2;
      if (window.matchMedia('(max-width: 1100px)').matches) return 3;
      return 4;
    }

    function gapSize() {
      return parseFloat(window.getComputedStyle(track).gap) || 0;
    }

    function stepSize() {
      return cards[0].getBoundingClientRect().width + gapSize();
    }

    function move(animate) {
      track.style.transition = animate && !reducedMotion ? 'transform .55s cubic-bezier(.22,.7,.2,1)' : 'none';
      track.style.transform = 'translate3d(' + (-index * stepSize()) + 'px,0,0)';
    }

    function removeClones() {
      Array.prototype.slice.call(track.querySelectorAll('[data-biz-logo-clone]')).forEach(function (clone) {
        clone.remove();
      });
    }

    function cloneCard(card) {
      var clone = card.cloneNode(true);
      clone.removeAttribute('id');
      clone.dataset.bizLogoClone = 'true';
      clone.setAttribute('aria-hidden', 'true');
      clone.removeAttribute('data-shopify-editor-block');
      clone.querySelectorAll('img').forEach(function (image) {
        image.alt = '';
        image.loading = 'eager';
      });
      return clone;
    }

    function rebuild() {
      removeClones();
      visible = visibleCount();
      clones = Math.min(visible, cards.length);
      cards.slice(0, clones).forEach(function (card) {
        track.appendChild(cloneCard(card));
      });
      index = Math.min(index, cards.length - 1);
      move(false);
    }

    function advance() {
      index += 1;
      move(true);
      schedule();
    }

    function schedule() {
      window.clearTimeout(timer);
      if (reducedMotion || paused || document.hidden || cards.length <= visible) return;
      timer = window.setTimeout(advance, 4300);
    }

    track.addEventListener('transitionend', function (event) {
      if (event.target !== track || index < cards.length) return;
      index = 0;
      move(false);
    });

    carousel.addEventListener('mouseenter', function () { paused = true; window.clearTimeout(timer); });
    carousel.addEventListener('mouseleave', function () { paused = false; schedule(); });
    carousel.addEventListener('focusin', function () { paused = true; window.clearTimeout(timer); });
    carousel.addEventListener('focusout', function () {
      window.setTimeout(function () {
        paused = carousel.contains(document.activeElement) || carousel.matches(':hover');
        schedule();
      }, 0);
    });
    document.addEventListener('visibilitychange', schedule);
    window.addEventListener('resize', function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(function () {
        rebuild();
        schedule();
      }, 120);
    });

    rebuild();
    schedule();
  });
})();
