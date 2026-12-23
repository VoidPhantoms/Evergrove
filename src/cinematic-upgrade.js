// Evergrove cinematic motion layer. No dependencies; safe to load alongside main.js.
(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  const body = document.body;
  if (!body) return;

  const atmosphere = document.createElement('div');
  atmosphere.className = 'evergrove-atmosphere';
  atmosphere.setAttribute('aria-hidden', 'true');
  const fireflyCount = reduceMotion ? 0 : (window.matchMedia('(max-width: 760px)').matches ? 9 : 17);
  for (let i = 0; i < fireflyCount; i++) {
    const fly = document.createElement('i');
    fly.className = 'eg-firefly';
    fly.style.left = `${7 + ((i * 37) % 87)}%`;
    fly.style.top = `${12 + ((i * 53) % 76)}%`;
    fly.style.setProperty('--duration', `${9 + (i % 7) * 2.1}s`);
    fly.style.setProperty('--delay', `${-(i % 9) * 1.3}s`);
    fly.style.setProperty('--drift', `${(i % 2 ? -1 : 1) * (15 + (i % 5) * 9)}px`);
    atmosphere.appendChild(fly);
  }
  body.prepend(atmosphere);

  const progress = document.createElement('div');
  progress.className = 'eg-scroll-progress';
  progress.setAttribute('aria-hidden', 'true');
  body.appendChild(progress);

  let progressFrame = 0;
  const updateProgress = () => {
    progressFrame = 0;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = `scaleX(${Math.min(1, Math.max(0, window.scrollY / max))})`;
  };
  const onScroll = () => {
    if (progressFrame) return;
    progressFrame = requestAnimationFrame(updateProgress);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', updateProgress, { passive: true });
  updateProgress();

  if (reduceMotion || !('IntersectionObserver' in window)) return;
  body.classList.add('cinematic-enhanced');
  const revealObserver = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-visible');
      revealObserver.unobserve(entry.target);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });

  const selector = [
    '.hero-copy > *', '.section-heading', '.step-card', '.manifesto-orb',
    '.manifesto-copy > *', '.manifesto-stats > div', '.final-cta-inner > *',
    '.workspace-heading', '.tab-panel:not(.hidden) > *', '.guest-tree-panel > *',
    '.guest-form-panel', '.gift-card', '.memory-card', '.settings-card', '.activity-item'
  ].join(',');
  const observeReveals = (scope = document) => {
    scope.querySelectorAll(selector).forEach((element, index) => {
      if (element.classList.contains('cinema-reveal')) return;
      element.classList.add('cinema-reveal');
      if (element.matches('.hero-copy > *')) element.style.transitionDelay = `${Math.min(index * 65, 260)}ms`;
      revealObserver.observe(element);
    });
  };
  observeReveals();

  // Workspace tabs and dynamically rendered gifts/gallery cards are added later.
  const mutationObserver = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== Node.ELEMENT_NODE) continue;
        if (node.matches?.(selector)) {
          node.classList.add('cinema-reveal');
          revealObserver.observe(node);
        }
        observeReveals(node);
      }
    }
  });
  mutationObserver.observe(body, { childList: true, subtree: true });

  // A tiny cursor-light response on fine pointers only; touch scrolling is untouched.
  if (window.matchMedia('(pointer: fine)').matches) {
    let pointerFrame = 0;
    let x = window.innerWidth * 0.5;
    let y = window.innerHeight * 0.35;
    window.addEventListener('pointermove', event => {
      x = event.clientX;
      y = event.clientY;
      if (pointerFrame) return;
      pointerFrame = requestAnimationFrame(() => {
        pointerFrame = 0;
        root.style.setProperty('--eg-pointer-x', `${x}px`);
        root.style.setProperty('--eg-pointer-y', `${y}px`);
      });
    }, { passive: true });
  }
})();
