(function () {
  'use strict';

  function splitAndReveal(selector) {
    if (!window.gsap || !('IntersectionObserver' in window)) return;

    // Watches the real position, so late pictures or an inserted button can't
    // leave a paragraph hidden.
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting && e.boundingClientRect.top > 0) return;
        io.unobserve(e.target);
        e.target.__reveal.play();
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    function reveal(el, targets, vars) {
      el.__reveal = gsap.from(targets, Object.assign({ opacity: 0, y: 18, duration: 0.6, ease: 'power2.out', paused: true, immediateRender: true }, vars));
      io.observe(el);
    }

    document.querySelectorAll(selector).forEach(function (el) {
      if (el.closest('.cs-cta-block, .nb') || el.classList.contains('an-note')) return;
      if (el.querySelector('.cs-word')) return;

      var text = el.textContent.trim();
      if (!text) return;

      // Text with links, highlights or pen marks in it moves as one piece:
      // splitting it into words would throw that markup away.
      if (el.firstElementChild) {
        reveal(el, el, { clearProps: 'all' });
        return;
      }

      var words = text.split(/\s+/).map(function (word) {
        var span = document.createElement('span');
        span.className = 'cs-word';
        span.textContent = word;
        return span;
      });

      el.textContent = '';
      words.forEach(function (word, i) {
        el.appendChild(word);
        if (i < words.length - 1) {
          el.appendChild(document.createTextNode(' '));
        }
      });

      reveal(el, words, { stagger: 0.025 });
    });
  }

  function init() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    splitAndReveal('.cs-body h2, .cs-body p, .cs-body li');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
