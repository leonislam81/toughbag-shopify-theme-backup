(function () {
  function initAboutCarousels(root) {
    (root || document).querySelectorAll('[data-tb-about-carousel]').forEach(function (carousel) {
      if (carousel.dataset.initialized === 'true') return;
      var track = carousel.querySelector('[data-tb-about-track]');
      if (!track) return;
      var cards = Array.prototype.slice.call(track.querySelectorAll('.tb-about__logo-card'));
      if (cards.length < 2) return;
      carousel.dataset.initialized = 'true';
      var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var interval = Number(carousel.dataset.interval) || 4600;
      var cloneCount = 0;
      var timer = null;
      var settleTimer = null;
      var resizeTimer = null;
      var interacting = false;

      function visibleCount() {
        if (window.matchMedia('(max-width: 760px)').matches) return 2;
        if (window.matchMedia('(max-width: 1120px)').matches) return 3;
        return 4;
      }
      function stepSize() {
        var gap = parseFloat(window.getComputedStyle(track).columnGap) || 0;
        return cards[0].getBoundingClientRect().width + gap;
      }
      function modulo(value, divisor) { return ((value % divisor) + divisor) % divisor; }
      function currentIndex() {
        var step = stepSize();
        return step ? Math.round(track.scrollLeft / step) - cloneCount : 0;
      }
      function jumpTo(index) {
        var behavior = track.style.scrollBehavior;
        track.style.scrollBehavior = 'auto';
        track.scrollLeft = (index + cloneCount) * stepSize();
        track.style.scrollBehavior = behavior;
      }
      function cloneCard(card) {
        var clone = card.cloneNode(true);
        clone.setAttribute('data-tb-about-clone', 'true');
        clone.setAttribute('aria-hidden', 'true');
        clone.removeAttribute('data-shopify-editor-block');
        var image = clone.querySelector('img');
        if (image) { image.alt = ''; image.loading = 'eager'; }
        return clone;
      }
      function buildLoop(index) {
        Array.prototype.slice.call(track.querySelectorAll('[data-tb-about-clone]')).forEach(function (clone) { clone.remove(); });
        cloneCount = Math.min(visibleCount(), cards.length);
        var before = document.createDocumentFragment();
        cards.slice(cards.length - cloneCount).forEach(function (card) { before.appendChild(cloneCard(card)); });
        track.insertBefore(before, track.firstChild);
        var after = document.createDocumentFragment();
        cards.slice(0, cloneCount).forEach(function (card) { after.appendChild(cloneCard(card)); });
        track.appendChild(after);
        jumpTo(index);
      }
      function normalizeLoop() {
        var index = currentIndex();
        if (index >= cards.length) jumpTo(index - cards.length);
        else if (index < 0) jumpTo(index + cards.length);
      }
      function stop() { window.clearTimeout(timer); timer = null; }
      function schedule() {
        stop();
        if (reduceMotion || interacting || document.hidden || cards.length <= visibleCount()) return;
        timer = window.setTimeout(function () {
          track.scrollTo({ left: (currentIndex() + cloneCount + 1) * stepSize(), behavior: 'smooth' });
          schedule();
        }, interval);
      }

      track.addEventListener('scroll', function () {
        window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(normalizeLoop, 150);
      }, { passive: true });
      track.addEventListener('pointerdown', function () { interacting = true; stop(); }, { passive: true });
      track.addEventListener('pointerup', function () { interacting = false; schedule(); }, { passive: true });
      track.addEventListener('pointercancel', function () { interacting = false; schedule(); }, { passive: true });
      track.addEventListener('focusin', function () { interacting = true; stop(); });
      track.addEventListener('focusout', function () {
        window.setTimeout(function () { interacting = track.contains(document.activeElement); schedule(); }, 0);
      });
      document.addEventListener('visibilitychange', schedule);
      window.addEventListener('resize', function () {
        window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(function () {
          var index = modulo(currentIndex(), cards.length);
          stop();
          window.clearTimeout(settleTimer);
          buildLoop(index);
          schedule();
        }, 140);
      });
      buildLoop(0);
      schedule();
    });
  }
  initAboutCarousels(document);
  document.addEventListener('shopify:section:load', function (event) { initAboutCarousels(event.target); });
})();
