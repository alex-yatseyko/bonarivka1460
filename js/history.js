(() => {
  'use strict';
  const eventsRoot = document.getElementById('history-events');
  const periodNav = document.getElementById('period-nav');
  const yearLabel = document.getElementById('active-year');
  const timeline = document.getElementById('timeline');
  const routeTemplate = document.getElementById('route-template');
  if (!eventsRoot || !periodNav || !yearLabel || !timeline) return;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const element = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  function makeLink(data, cls) {
    if (!data || !data.url) return null;
    const a = element('a', cls, data.label + ' ');
    a.href = data.url;
    if (/^https?:\/\//i.test(data.url)) {
      a.target = '_blank'; a.rel = 'noopener noreferrer';
    }
    const arrow = element('span', '', a.target ? '↗' : '→');
    arrow.setAttribute('aria-hidden', 'true'); a.append(arrow);
    return a;
  }
  function createEvent(event) {
    const article = element('article', 'history-event' + (event.major ? ' event-major' : '') + (event.route ? ' event-route' : ''));
    article.id = event.id; article.dataset.year = event.year;
    const dot = element('span', 'event-dot'); dot.setAttribute('aria-hidden', 'true');
    const content = element('div', 'event-content');
    content.append(element('p','event-date',event.year), element('h3','',event.title), element('p','event-text',event.text));
    if (event.note) content.append(element('p','event-note',event.note));
    if (event.image) {
      const data = event.image, figure = element('figure','event-figure'), frame = element('div','event-image-frame mode-' + (data.mode === 'cover' ? 'cover' : 'contain'));
      const img = element('img'); img.src = data.src; img.alt = data.alt || ''; img.loading = 'lazy'; img.decoding = 'async';
      if (data.width) img.width = data.width;
      if (data.height) img.height = data.height;
      frame.append(img); figure.append(frame, element('figcaption','',data.caption)); content.append(figure);
    }
    if (event.route && routeTemplate) content.append(routeTemplate.content.cloneNode(true));
    const links = element('div','event-links');
    [makeLink(event.action,'event-action'), makeLink(event.source,'event-source')].forEach(link => { if (link) links.append(link); });
    content.append(links); article.append(dot,content); return article;
  }
  function render(data) {
    if (!Array.isArray(data?.periods) || !data.periods.length) throw new Error('Invalid history periods');
    const content = document.createDocumentFragment(), nav = document.createDocumentFragment(), ids = new Set();
    for (const period of data.periods) {
      if (!period.id || !Array.isArray(period.events) || !period.events.length || ids.has(period.id)) throw new Error('Invalid history period');
      ids.add(period.id);
      const section = element('section','history-period'); section.id = period.id; section.dataset.period = period.id;
      const heading = element('div','period-heading');
      heading.append(element('h2','',period.label),element('span','',period.range)); section.append(heading);
      for (const event of period.events) {
        if (!event.id || !event.year || !event.title || ids.has(event.id)) throw new Error('Invalid history event');
        ids.add(event.id); section.append(createEvent(event));
      }
      content.append(section);
      const a = element('a'); a.href = '#' + period.id; a.append(element('span','',period.label),element('small','',period.range)); nav.append(a);
    }
    eventsRoot.replaceChildren(content); periodNav.replaceChildren(nav);
  }
  let currentEvent = null, currentPeriod = null, frame = 0;
  let eventNodes = [], periodNodes = [], navLinks = [];
  const progress = timeline.querySelector('.timeline-progress');
  function updateActive() {
    frame = 0;
    const marker = Math.min(window.innerHeight * .43, 330);
    let active = eventNodes[0], period = periodNodes[0];
    for (const n of eventNodes) { if (n.getBoundingClientRect().top <= marker) active = n; else break; }
    for (const n of periodNodes) { if (n.getBoundingClientRect().top <= marker) period = n; else break; }
    if (active && currentEvent !== active) {
      currentEvent?.classList.remove('is-active');
      active.classList.add('is-active'); currentEvent = active;
      yearLabel.textContent = active.dataset.year;
      yearLabel.classList.toggle('is-long', active.dataset.year.length > 7);
    }
    if (period && currentPeriod !== period) {
      currentPeriod = period;
      navLinks.forEach(a => { if (a.getAttribute('href') === '#' + period.id) a.setAttribute('aria-current','true'); else a.removeAttribute('aria-current'); });
    }
    if (progress && (!window.gsap || !window.ScrollTrigger || reduceMotion.matches)) {
      const rect = timeline.getBoundingClientRect();
      progress.style.transform = 'scaleY(' + Math.min(1, Math.max(0, (marker - rect.top) / Math.max(1, rect.height))) + ')';
    }
  }
  function queueActive() { if (!frame) frame = requestAnimationFrame(updateActive); }
  function setupActive() {
    eventNodes = Array.from(eventsRoot.querySelectorAll('.history-event'));
    periodNodes = Array.from(eventsRoot.querySelectorAll('.history-period'));
    navLinks = Array.from(periodNav.querySelectorAll('a'));
    window.addEventListener('scroll',queueActive,{passive:true});
    window.addEventListener('resize',queueActive,{passive:true});
    updateActive();
  }
  function setupAnimation() {
    if (!window.gsap || !window.ScrollTrigger) return;
    const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      if (progress) gsap.fromTo(progress,{scaleY:0},{scaleY:1,ease:'none',scrollTrigger:{trigger:timeline,start:'top 45%',end:'bottom 45%',scrub:true,invalidateOnRefresh:true}});
      // One-time gentle reveals; already visible content remains fully legible.
      const desktop = matchMedia('(min-width: 721px)').matches;
      eventNodes.forEach(article => {
        if (article.getBoundingClientRect().top < innerHeight * .95) return;
        gsap.fromTo(article.querySelector('.event-content'),{y:desktop ? 20 : 10,opacity:.3},{y:0,opacity:1,duration:.68,ease:'power2.out',scrollTrigger:{trigger:article,start:'top 88%',once:true}});
        const photo = article.querySelector('.event-image-frame img');
        if (photo && desktop) gsap.fromTo(photo,{clipPath:'inset(7% 0 7% 0)'},{clipPath:'inset(0% 0 0% 0)',duration:.85,ease:'power2.out',scrollTrigger:{trigger:photo,start:'top 90%',once:true}});
      });
      if (desktop) gsap.fromTo('.hero-photo img',{yPercent:-1},{yPercent:1,ease:'none',scrollTrigger:{trigger:'.history-hero',start:'top top',end:'bottom top',scrub:true}});
      const figure = eventsRoot.querySelector('.route-figure');
      if (figure) {
        const lines = Array.from(figure.querySelectorAll('.draw-route'));
        lines.forEach(path => { const length = path.getTotalLength(); gsap.set(path,{strokeDasharray:length,strokeDashoffset:length}); });
        const drawing = gsap.timeline({scrollTrigger:{trigger:figure,start:'top 88%',once:true}});
        drawing.to(lines[0],{strokeDashoffset:0,duration:.9,ease:'power1.inOut'}).to(lines.slice(1),{strokeDashoffset:0,duration:1.1,stagger:.13,ease:'power1.inOut'},'-=.12');
      }
      return () => { queueActive(); };
    });
    window.addEventListener('load',()=>ScrollTrigger.refresh(),{once:true});
    eventsRoot.querySelectorAll('img').forEach(img=>{ if (!img.complete) img.addEventListener('load',()=>ScrollTrigger.refresh(),{once:true}); });
    if (document.fonts?.ready) document.fonts.ready.then(()=>ScrollTrigger.refresh());
    ScrollTrigger.refresh();
  }
  // Static HTML is a complete fallback when offline, opening file://, or if JS fetch fails.
  async function init() {
    try {
      const response = await fetch('data/history.json', {cache:'no-cache'});
      if (response.ok) render(await response.json());
    } catch (error) { console.info('Хронологія: використано HTML-версію.',error.message); }
    setupActive();
    // Re-resolve direct anchors after the JSON render.
    if (location.hash) {
      try { document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(); } catch {}
    }
    try { setupAnimation(); } catch (error) { console.warn('GSAP: анімації недоступні.',error); }
    queueActive();
  }
  init();
})();
