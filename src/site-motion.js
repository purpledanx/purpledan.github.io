import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { createAtmosphere } from './hero-atmosphere.js';

if (performance.getEntriesByType('navigation')[0]?.type === 'reload') {
  const restoration = history.scrollRestoration;
  history.scrollRestoration = 'manual';
  if (location.hash) history.replaceState(history.state, '', location.href.split('#')[0]);
  // Reading the position flushes the initial layout, when Chromium applies the saved offset.
  if (window.scrollY || window.scrollX) window.scrollTo({top: 0, left: 0, behavior: 'instant'});
  // Let Back and Forward restore their positions after the reload has settled.
  window.addEventListener('pageshow', () => {
    requestAnimationFrame(() => { history.scrollRestoration = restoration; });
  }, {once: true});
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let reduceMotion = reduced.matches;
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => n * n * (3 - 2 * n);
const damp = (value, target, speed, dt) => value + (target - value) * (1 - Math.exp(-speed * dt));
const translate = (x, y) => `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
const root = document.documentElement;
const intro = document.querySelector('[data-intro]');
let opening = !!intro && root.classList.contains('loading');
let updateLoading;

function prepareOpening() {
  const loader = document.querySelector('.site-loader');
  const skip = document.querySelector('.skip-intro');
  const content = document.querySelectorAll('.home > :is(.navbar, main, footer, a.skip-link)');
  const controller = new AbortController();
  const options = {signal: controller.signal};
  let timeout, resourceObserver, fadeTimer = 0, cycleTimer = 0;
  function finish() {
    if (controller.signal.aborted) return;
    controller.abort();
    resourceObserver?.disconnect();
    updateLoading = null;
    clearTimeout(timeout);
    clearTimeout(fadeTimer);
    clearTimeout(cycleTimer);
    root.classList.remove('loading', 'opening');
    loader.remove();
    intro.remove();
    skip.remove();
    for (const node of content) node.inert = false;
    if (opening) {
      opening = false;
      sync();
      scheduleHeroRoll();
    }
  }
  if (!opening) return finish();
  for (const node of content) node.inert = true;
  skip.addEventListener('click', finish, options);
  window.addEventListener('keydown', event => { if (event.key === 'Escape') finish(); }, options);
  window.addEventListener('hashchange', finish, options);
  window.addEventListener('pagehide', finish, options);
  reduced.addEventListener('change', finish, options);
  intro.addEventListener('animationend', event => {
    if (event.animationName === 'intro-depart') finish();
  }, options);

  function reveal() {
    updateLoading = null;
    if (!root.classList.replace('loading', 'opening')) return finish();
    const departure = intro.getAnimations().find(animation => animation.animationName === 'intro-depart');
    if (!departure) return finish();
    timeout = setTimeout(finish, departure.effect.getComputedTiming().endTime + 300);
  }
  const label = loader.querySelector('[data-percent]');
  const statusLabel = loader.querySelector('[data-loading-status]');
  const fileLine = loader.querySelector('[data-loading-file]');
  const pageReady = document.readyState === 'complete'
    ? Promise.resolve()
    : new Promise(resolve => window.addEventListener('load', resolve, {once: true}));

  const lazyUrls = new Set(
    Array.from(document.querySelectorAll('img[loading="lazy"]'), img => img.currentSrc || img.src).filter(Boolean)
  );
  const resourceResolvers = new Map();
  const tracked = [];
  const seenUrls = new Set();
  const loadedQueue = [];
  let total = 2, completed = 0, displayed = -1, lastStatus = '', activeCheck = false, cycling = false;
  const settle = () => { completed++; };
  document.fonts.ready.then(settle, settle);
  pageReady.then(settle, settle);

  function latestResourceEntry(url) {
    const entries = performance.getEntriesByName(url);
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].responseEnd > 0) return entries[i];
    }
    return null;
  }

  function formatLoadTime(url, resourceEntry) {
    const timing = resourceEntry || latestResourceEntry(url);
    const when = timing && timing.responseEnd > 0 ? timing.responseEnd : performance.now();
    const ms = Math.max(0, Math.round(when));
    return {when, text: ms > 0 ? `${ms} ms` : '<1 ms'};
  }

  function setFileLine(text) {
    if (!fileLine || controller.signal.aborted || !text || fileLine.textContent === text) return;
    if (fileLine.classList.contains('is-visible')) {
      fileLine.classList.remove('is-visible');
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => {
        if (controller.signal.aborted) return;
        fileLine.textContent = text;
        fileLine.classList.add('is-visible');
      }, 65);
    } else {
      fileLine.textContent = text;
      requestAnimationFrame(() => {
        if (!controller.signal.aborted) fileLine.classList.add('is-visible');
      });
    }
  }

  function pumpFileLine() {
    if (!fileLine || controller.signal.aborted) return;
    if (!loadedQueue.length) {
      cycling = false;
      const active = tracked.find(entry => !entry.done);
      if (active) setFileLine(`Loading ${active.name}`);
      return;
    }
    cycling = true;
    const next = loadedQueue.shift();
    setFileLine(next.text);
    const stepDelay = Math.min(220, Math.max(115, Math.floor(920 / Math.max(1, tracked.length))));
    cycleTimer = setTimeout(pumpFileLine, stepDelay);
  }

  function enqueueLoaded(text, when) {
    loadedQueue.push({text, when});
    loadedQueue.sort((a, b) => a.when - b.when);
    if (!cycling) pumpFileLine();
  }

  function syncStatus(percent = Math.max(0, displayed)) {
    const active = tracked.find(entry => !entry.done);
    const statusText = percent >= 100 ? 'Ready' : active ? 'Loading' : 'Loading';
    if (statusLabel && statusText !== lastStatus) {
      lastStatus = statusText;
      statusLabel.textContent = statusText;
    }
    loader.setAttribute('aria-valuetext', `${percent}%: ${fileLine?.textContent || statusText}`);
  }

  function trackAsset(url, promise) {
    if (!url || seenUrls.has(url) || url.startsWith('data:') || url.startsWith('blob:')) return;
    seenUrls.add(url);
    const name = new URL(url, location.href).pathname.split('/').pop() || url;
    const entry = {name, done: false};
    tracked.push(entry);
    total++;
    promise.then(
      resourceEntry => {
        const info = formatLoadTime(url, resourceEntry && typeof resourceEntry.responseEnd === 'number' ? resourceEntry : null);
        entry.done = true;
        enqueueLoaded(`Loaded ${name} · ${info.text}`, info.when);
      },
      () => {
        entry.done = true;
        enqueueLoaded(`Skipped ${name}`, performance.now());
      }
    ).finally(settle);
  }

  if (typeof PerformanceObserver === 'function') {
    try {
      resourceObserver = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          if (!entry.responseEnd) continue;
          const resolve = resourceResolvers.get(entry.name);
          if (resolve) {
            resourceResolvers.delete(entry.name);
            resolve(entry);
          } else if (activeCheck && !seenUrls.has(entry.name) && !lazyUrls.has(entry.name)) {
            trackAsset(entry.name, Promise.resolve(entry));
          }
        }
      });
      resourceObserver.observe({type: 'resource', buffered: true});
    } catch {}
  }

  function waitForResource(url) {
    const existing = latestResourceEntry(url);
    if (existing) return Promise.resolve(existing);
    return new Promise(resolve => {
      resourceResolvers.set(url, resolve);
      pageReady.then(() => {
        resourceResolvers.delete(url);
        resolve(latestResourceEntry(url));
      });
    });
  }

  for (const link of document.querySelectorAll('link[rel="stylesheet"], link[rel="preload"][as="font"]')) {
    const url = link.href;
    const isFont = link.as === 'font';
    trackAsset(url, isFont ? Promise.all([waitForResource(url), document.fonts.ready]).then(([entry]) => entry) : waitForResource(url));
  }
  for (const script of document.querySelectorAll('script[src]')) {
    trackAsset(script.src, waitForResource(script.src));
  }
  for (const image of document.querySelectorAll('main img:not([loading="lazy"])')) {
    const url = image.currentSrc || image.src;
    trackAsset(url, image.decode().then(() => latestResourceEntry(url)));
  }
  activeCheck = true;
  for (const entry of performance.getEntriesByType('resource')) {
    if (entry.responseEnd > 0 && !seenUrls.has(entry.name) && !lazyUrls.has(entry.name)) {
      trackAsset(entry.name, Promise.resolve(entry));
    }
  }
  pumpFileLine();
  syncStatus(0);

  const startTime = performance.now();
  timeout = setTimeout(reveal, 2400);
  updateLoading = now => {
    // Smooth cached loads without counting unfinished assets or blocking on a failed image.
    const progress = Math.min(completed / total, ease(clamp((now - startTime) / 1050)));
    loader.style.setProperty('--loaded', String(progress));
    const percent = Math.floor(100 * progress);
    syncStatus(percent);
    if (displayed === percent) return;
    displayed = percent;
    label.textContent = String(percent);
    loader.setAttribute('aria-valuenow', String(percent));
    if (percent === 100) {
      activeCheck = false;
      updateLoading = null;
      clearTimeout(timeout);
      timeout = setTimeout(reveal, 160);
    }
  };
}

const surface = document.querySelector('.atmosphere');
const badge = document.querySelector('.hero-work-link');
const home = document.body.classList.contains('home');
const firstScene = home ? 0 : 2;
const atmosphere = createAtmosphere(surface, firstScene);
const scenes = [...document.querySelectorAll('[data-scene]')].map(node => ({node, stage: +node.dataset.scene, top: 0}));
const layers = new Map();

const blockReveal = '.project-link, .disciplines a, .profile-portrait, .gallery, .project-details > *, .project-next, .contact-actions';

for (const node of document.querySelectorAll('[data-rise], [data-words], [data-hero-text]')) {
  const layer = {node, visible: true, top: 0, height: 0, last: -1};
  if (node.hasAttribute('data-words')) {
    layer.words = node.textContent.trim().split(/\s+/).map(text => {
      const word = document.createElement('span');
      word.textContent = text;
      return word;
    });
    node.replaceChildren();
    for (const word of layer.words) node.append(word, ' ');
  } else if (node.hasAttribute('data-hero-text')) layer.hero = true;
  else {
    const isBlock = node.matches(blockReveal);
    layer.travel = isBlock ? 48 : 28;
    layer.dim = isBlock ? .88 : .78;
  }
  layers.set(node, layer);
}
const title = layers.get(document.querySelector('[data-hero-text]'));
const heroHeading = document.querySelector('.hero-title h1');
const heroPhrases = [['Website.', 'Games.'], ['Roblox.', 'Systems.'], ['Luau.', 'Audio.']];
let heroVisible = true, phraseIndex = 0, rollStep = 0, rollTimer = 0, rollAnimations = [];

function makeHeroPhrase(words) {
  const phrase = document.createElement('span');
  phrase.className = 'hero-phrase';
  words.forEach((word, index) => {
    const mask = document.createElement('span');
    mask.className = 'mask';
    const inner = document.createElement('span');
    if (index === 1) {
      const em = document.createElement('em');
      em.textContent = word;
      inner.append(em);
    } else inner.textContent = word;
    mask.append(inner);
    phrase.append(mask);
  });
  return phrase;
}

function stopHeroRoll(reset = false) {
  clearTimeout(rollTimer);
  rollTimer = 0;
  for (const animation of rollAnimations) animation.cancel();
  rollAnimations = [];
  if (!heroHeading) return;
  const roll = heroHeading.querySelector('.hero-roll');
  if (reset) {
    phraseIndex = 0;
    rollStep = 0;
    if (roll) {
      const [first, second] = makeHeroPhrase(heroPhrases[0]).children;
      heroHeading.replaceChildren(first, ' ', second);
    }
  } else if (roll) {
    const phrases = roll.querySelectorAll('.hero-phrase');
    if (phrases.length > 1) {
      phrases[0].remove();
      phraseIndex = (phraseIndex + 1) % heroPhrases.length;
      rollStep++;
    }
  }
}

function scheduleHeroRoll() {
  if (!heroHeading || opening || paused || reduceMotion || !heroVisible || rollTimer) return;
  rollTimer = setTimeout(() => {
    rollTimer = 0;
    if (opening || paused || reduceMotion || !heroVisible) return;
    let roll = heroHeading.querySelector('.hero-roll');
    if (!roll) {
      roll = document.createElement('span');
      roll.className = 'hero-roll';
      const current = document.createElement('span');
      current.className = 'hero-phrase';
      current.append(...heroHeading.querySelectorAll(':scope > .mask'));
      roll.append(current);
      heroHeading.replaceChildren(roll);
    }
    const outgoing = roll.querySelector('.hero-phrase');
    const nextIndex = (phraseIndex + 1) % heroPhrases.length;
    const incoming = makeHeroPhrase(heroPhrases[nextIndex]);
    roll.append(incoming);
    const dir = rollStep % 2 === 0 ? 1 : -1;
    const timing = {duration: 920, easing: 'cubic-bezier(.19, 1, .22, 1)', fill: 'both'};
    const outSpans = [...outgoing.querySelectorAll('.mask > span')];
    const inSpans = [...incoming.querySelectorAll('.mask > span')];
    rollAnimations = [
      ...outSpans.map((span, index) => span.animate(
        [{transform: 'translate3d(0,0,0)'}, {transform: `translate3d(0,${dir * 112}%,0)`}],
        {...timing, delay: index * 130}
      )),
      ...inSpans.map((span, index) => span.animate(
        [{transform: `translate3d(0,${-dir * 112}%,0)`}, {transform: 'translate3d(0,0,0)'}],
        {...timing, delay: index * 130 + 40}
      ))
    ];
    Promise.all(rollAnimations.map(animation => animation.finished)).then(() => {
      outgoing.remove();
      for (const animation of rollAnimations) animation.cancel();
      rollAnimations = [];
      phraseIndex = nextIndex;
      rollStep++;
      scheduleHeroRoll();
    }, () => {});
  }, 3200);
}

function documentTop(node) {
  let y = 0;
  for (let box = node; box; box = box.offsetParent) y += box.offsetTop;
  return y;
}

function documentLeft(node) {
  let x = 0;
  for (let box = node; box; box = box.offsetParent) x += box.offsetLeft;
  return x;
}

function textPosition(node, amount, distance, dim) {
  const moving = amount > 0 && amount < 1;
  const offset = (1 - amount) * distance;
  node.classList.toggle('moving-text', moving);
  node.style.transform = offset ? translate(0, offset) : '';
  node.style.opacity = amount < 1 ? String(1 - (1 - amount) * dim) : '';
  return offset;
}

let height, width, dirty = true, lastY = -1;
function measure() {
  height = window.innerHeight;
  width = window.innerWidth;
  for (const scene of scenes) scene.top = documentTop(scene.node);
  for (const layer of layers.values()) {
    layer.left = documentLeft(layer.node);
    layer.width = layer.node.offsetWidth;
    layer.top = documentTop(layer.node);
    layer.height = layer.node.offsetHeight;
    layer.last = -1;
  }
  atmosphere?.resize();
  dirty = false;
}

function updateLayer(layer, y) {
  const {node, top, words} = layer;
  const distance = y + height - top;
  const tail = Math.max(80, document.documentElement.scrollHeight - top - 16);
  const span = Math.min(430, height * .48, tail);
  const progress = layer.hero ? 1 - clamp(y / (height * .72))
    : words ? clamp((distance - .06 * height) / (.65 * height + .5 * layer.height))
    : clamp(distance / span);
  if (progress === layer.last) return;
  if (words) {
    for (let i = 0; i < words.length; i++) {
      const amount = clamp((words.length + 5) * progress / 6 - i / 6);
      if (amount === 1 && layer.last >= 0 && (words.length + 5) * layer.last >= i + 6) continue;
      if (amount === 0 && layer.last >= 0 && (words.length + 5) * layer.last <= i) continue;
      textPosition(words[i], ease(amount), 10, .65);
    }
  } else {
    layer.offset = textPosition(node, ease(progress), layer.hero ? height * .095 : layer.travel, layer.hero ? .48 : layer.dim);
  }
  layer.last = progress;
}

function resetLayers() {
  for (const layer of layers.values()) {
    for (const node of layer.words || [layer.node]) textPosition(node, 1, 0, 0);
    layer.last = -1;
  }
}

const cursor = document.createElement('div');
cursor.className = 'cursor';
cursor.setAttribute('aria-hidden','true');
cursor.hidden = true;
document.body.append(cursor);
const pointer = {x: 0, y: 0, screenX: 0, screenY: 0, u: 0, v: 0, visible: false};
const magnets = [...document.querySelectorAll('.navbar a, .hero-work-link, .work-filters button, [data-copy], .work-all a, .footer a, .project-details .text-link')];
const pulls = new Map();
let hovered, actionTarget = null;
function syncCursorAction(target) {
  if (target?.matches('.project-link')) {
    cursor.dataset.action = 'VIEW';
    delete cursor.dataset.state;
    return true;
  }
  if (target?.matches('[data-copy]')) {
    const copied = target.classList.contains('copied');
    cursor.dataset.action = copied ? 'COPIED' : 'COPY';
    if (copied) cursor.dataset.state = 'copied';
    else delete cursor.dataset.state;
    return true;
  }
  delete cursor.dataset.action;
  delete cursor.dataset.state;
  return false;
}
function leavePointer() {
  hovered = null;
  actionTarget = null;
  pointer.visible = false;
  cursor.hidden = true;
  delete cursor.dataset.action;
  delete cursor.dataset.state;
  cursor.classList.remove('cursor--press', 'cursor--click');
  root.classList.remove('has-pointer');
  for (const node of pulls.keys()) node.style.removeProperty('transform');
  pulls.clear();
}

function enterTarget(event) {
  if (event.pointerType !== 'mouse' || !finePointer.matches || reduceMotion || paused) return;
  const target = event.target.closest('a, button');
  if (syncCursorAction(target)) {
    if (target !== actionTarget) {
      actionTarget = target;
      cursor.classList.remove('cursor--click');
    }
  } else {
    actionTarget = null;
    cursor.classList.remove('cursor--press', 'cursor--click');
  }
  hovered = magnets.includes(target) ? target : null;
  if (hovered && !pulls.has(hovered)) {
    const bounds = hovered.getBoundingClientRect();
    pulls.set(hovered, {x:0, y:0, cx:bounds.left + bounds.width/2, cy:bounds.top + bounds.height/2 + scrollY});
  }
}
function movePointer(event) {
  if (event.pointerType !== 'mouse' || !finePointer.matches || reduceMotion || paused) return;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  if (!pointer.visible) {
    pointer.screenX = pointer.x;
    pointer.screenY = pointer.y;
    pointer.visible = true;
    enterTarget(event);
    root.classList.add('has-pointer');
  }
}
function updatePointer(dt, y) {
  pointer.u = damp(pointer.u, pointer.visible ? pointer.x / width - .5 : 0, 6, dt);
  pointer.v = damp(pointer.v, pointer.visible ? .5 - pointer.y / height : 0, 6, dt);
  if (!pointer.visible) return;
  const speed = cursor.hasAttribute('data-action') ? 40 : 23;
  pointer.screenX = damp(pointer.screenX, pointer.x, speed, dt);
  pointer.screenY = damp(pointer.screenY, pointer.y, speed, dt);
  cursor.style.transform = translate(pointer.screenX, pointer.screenY);
  cursor.hidden = false;
  for (const [node, pull] of pulls) {
    const strength = node === hovered ? (node === badge ? .32 : .16) : 0;
    pull.x = damp(pull.x, Math.max(-14, Math.min(14, (pointer.x - pull.cx) * strength)), 16, dt);
    pull.y = damp(pull.y, Math.max(-14, Math.min(14, (pointer.y + y - pull.cy) * strength)), 16, dt);
    if (!strength && Math.abs(pull.x) + Math.abs(pull.y) < .05) {
      node.style.removeProperty('transform');
      pulls.delete(node);
    } else node.style.transform = translate(pull.x, pull.y);
  }
}

let scroller, frame = 0, previous, elapsed = 0, paused = false, inView = true;
let stage = firstScene, renderStage = firstScene;
function tick(now) {
  frame = 0;
  if (paused || reduceMotion) return;
  updateLoading?.(now);
  const dt = previous === undefined ? 0 : (now - previous) / 1000;
  previous = now;
  scroller?.raf(now);
  const y = window.scrollY;
  const reflow = dirty;
  if (reflow) measure();
  if (reflow || y !== lastY) {
    for (const layer of layers.values()) {
      if (layer.height && (layer.visible || reflow || Math.abs(y - lastY) > height * .15)) updateLayer(layer, y);
    }
    stage = firstScene;
    for (const scene of scenes) {
      const t = clamp((y + height * .94 - scene.top) / (height * .8));
      stage += (scene.stage - stage) * ease(t);
    }
    if (dt === 0) renderStage = stage;
    lastY = y;
  }
  renderStage = damp(renderStage, stage, 2.0, dt);
  updatePointer(dt, y);
  elapsed += dt * (1.05 + .25 * Math.cos(renderStage * 2.1));
  if (inView && atmosphere) {
    const top = title ? (title.top + title.offset - y) / height : -1;
    const left = title ? title.left / width : -1;
    const right = title ? (title.left + title.width) / width : -1;
    atmosphere.draw(elapsed, renderStage, pointer.u, pointer.v, top, title ? top + title.height / height : -1, left, right);
  }
  frame = requestAnimationFrame(tick);
}

function sync() {
  paused = document.hidden || !!document.querySelector('dialog[open]');
  root.classList.toggle('motion-paused', paused);
  cancelAnimationFrame(frame);
  previous = undefined;
  leavePointer();
  if (paused) {
    stopHeroRoll();
    scroller?.stop();
    return;
  }
  if (reduceMotion) {
    stopHeroRoll(true);
    scroller?.destroy();
    scroller = null;
    resetLayers();
    measure();
    atmosphere?.draw(0, firstScene, 0, 0);
    return;
  }
  if (!opening && !scroller) {
    scroller = new Lenis({
      autoRaf: false,
      lerp: .105,
      syncTouch: false,
      stopInertiaOnNavigate: true,
      prevent: node => node instanceof Element && node.matches('input, textarea, select, [contenteditable]')
    });
  }
  scroller?.start();
  dirty = true;
  scheduleHeroRoll();
  frame = requestAnimationFrame(tick);
}

function resize() {
  dirty = true;
  if (reduceMotion && !paused) {
    atmosphere?.resize();
    atmosphere?.draw(0, firstScene, 0, 0);
  }
}
const sizes = new ResizeObserver(resize);
const visibility = new IntersectionObserver(entries => {
  for (const {target, isIntersecting} of entries) {
    if (target === badge) badge.classList.toggle('offscreen', !isIntersecting);
    else if (target === surface) inView = isIntersecting;
    else if (target === heroHeading) {
      heroVisible = isIntersecting;
      if (heroVisible) scheduleHeroRoll();
      else stopHeroRoll();
    } else {
      const layer = layers.get(target);
      layer.visible = isIntersecting;
      if (isIntersecting) lastY = -1;
      else for (const node of layer.words || [target]) node.classList.remove('moving-text');
    }
  }
}, {rootMargin:'80px 0px'});

function start() {
  reduceMotion = reduced.matches;
  for (const node of layers.keys()) visibility.observe(node);
  if (heroHeading) visibility.observe(heroHeading);
  if (badge) visibility.observe(badge);
  if (surface) visibility.observe(surface);
  sizes.observe(document.body);
  sync();
}
function stop() {
  paused = true;
  stopHeroRoll();
  cancelAnimationFrame(frame);
  leavePointer();
  scroller?.destroy();
  scroller = null;
  visibility.disconnect();
  sizes.disconnect();
}

document.addEventListener('click', event => {
  if (!scroller || paused || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  const target = document.getElementById(link.hash.slice(1));
  if (!target) return;
  event.preventDefault();
  if (location.hash !== link.hash) history.pushState(null, '', link.hash);
  scroller.scrollTo(target === document.body ? 0 : target, {
    onComplete() {
      const temporary = !target.hasAttribute('tabindex');
      if (temporary) target.setAttribute('tabindex', '-1');
      target.focus({preventScroll:true});
      if (temporary) target.addEventListener('blur', () => target.removeAttribute('tabindex'), {once:true});
    }
  });
});
if (intro) prepareOpening();
window.addEventListener('resize', resize);
document.fonts.ready.then(resize);
document.addEventListener('layoutchange', () => { scroller?.resize(); resize(); });
document.addEventListener('pointerover', enterTarget);
document.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0 || !finePointer.matches || reduceMotion || paused) return;
  const target = event.target.closest('a, button');
  if (target && target === actionTarget) {
    cursor.classList.remove('cursor--click');
    cursor.classList.add('cursor--press');
  }
});
window.addEventListener('pointerup', () => {
  if (cursor.classList.contains('cursor--press')) requestAnimationFrame(() => cursor.classList.remove('cursor--press'));
});
document.addEventListener('click', event => {
  if (event.button !== 0 || !finePointer.matches || reduceMotion || paused || !pointer.visible) return;
  const target = event.target.closest('a, button');
  if (!target || target !== actionTarget) return;
  cursor.classList.remove('cursor--press', 'cursor--click');
  void cursor.offsetWidth;
  cursor.classList.add('cursor--click');
});
cursor.addEventListener('animationend', event => {
  if (event.animationName === 'cursor-click-bounce') cursor.classList.remove('cursor--click');
});
for (const control of document.querySelectorAll('[data-copy]')) {
  new MutationObserver(() => {
    if (actionTarget === control) syncCursorAction(control);
  }).observe(control, {attributes: true, attributeFilter: ['class']});
}
document.addEventListener('pointermove', movePointer, {passive:true});
document.addEventListener('pointerout', event => { if (!event.relatedTarget) leavePointer(); });
document.addEventListener('pointercancel', leavePointer);
window.addEventListener('blur', leavePointer);
document.addEventListener('keydown', event => { if (event.key === 'Tab') leavePointer(); });
finePointer.addEventListener('change', leavePointer);
reduced.addEventListener('change', event => {
  reduceMotion = event.matches;
  sync();
});
document.addEventListener('visibilitychange', sync);
document.addEventListener('drawerchange', sync);
window.addEventListener('pagehide', stop);
window.addEventListener('pageshow', event => { if (event.persisted) start(); });
start();
