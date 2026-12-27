(() => {
  'use strict';
  const hero = document.querySelector('.church-hero');
  const media = hero?.querySelector('.hero-media');
  if (!hero || !media) return;

  // Scroll-driven parallax, using one animation frame per scroll.
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = null;
  function paint() {
    frame = null;
    if (motion.matches) {
      media.style.setProperty('--hero-shift', '0px');
      return;
    }
    const rect = hero.getBoundingClientRect();
    const distance = Math.min(rect.height, Math.max(0, -rect.top));
    media.style.setProperty('--hero-shift', Math.round(distance * 0.16) + 'px');
  }
  function queue() {
    if (frame === null) frame = window.requestAnimationFrame(paint);
  }
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue, { passive: true });
  queue();

  // A locally hosted drone video is optional. Until configured, the photo is
  // always shown and no video request is made.
  const video = hero.querySelector('.hero-video');
  const toggle = hero.querySelector('.video-toggle');
  let userPaused = false;
  function updateVideo() {
    if (!video || !toggle || !video.dataset.src) return;
    if (motion.matches) {
      video.pause();
      video.classList.remove('is-playing');
      toggle.hidden = true;
      return;
    }
    if (!video.getAttribute('src')) video.src = video.dataset.src;
    toggle.hidden = false;
    const visible = hero.getBoundingClientRect().bottom > 0 && !document.hidden;
    if (!userPaused && visible) {
      video.play().catch(() => {
        video.classList.remove('is-playing');
        toggle.textContent = 'Відтворити відео';
      });
    } else {
      video.pause();
    }
  }
  if (video && toggle && video.dataset.src) {
    video.addEventListener('playing', () => {
      if (!motion.matches) video.classList.add('is-playing');
      toggle.textContent = 'Призупинити відео';
    });
    video.addEventListener('pause', () => {
      toggle.textContent = 'Відтворити відео';
    });
    video.addEventListener('error', () => {
      video.classList.remove('is-playing');
      toggle.hidden = true;
    });
    toggle.addEventListener('click', () => {
      userPaused = !video.paused;
      updateVideo();
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(updateVideo).observe(hero);
    }
    document.addEventListener('visibilitychange', updateVideo);
    updateVideo();
  }
  motion.addEventListener?.('change', () => { queue(); updateVideo(); });

  // Respect the reduced-motion preference for in-page navigation.
  document.querySelectorAll('.church-main a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
      if (motion.matches || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const target = document.getElementById(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, '', link.hash);
    });
  });
})();
