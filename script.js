const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

function setupFilters(filters) {
  const rows = [...document.querySelectorAll(".work-list li")];
  const buttons = [...filters.querySelectorAll("button")];
  const count = document.querySelector("#work-count");
  const afterList = document.querySelector(".work-all");

  function filter(category, animate = false) {
    const moving = [...rows, afterList];
    const positions = new Map();
    if (animate && !reducedMotion.matches) {
      for (const item of moving) {
        if (!item.hidden) positions.set(item, item.getBoundingClientRect().top);
      }
    }
    for (const item of moving) item.getAnimations().forEach(animation => animation.cancel());
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.filter === category));
    }
    let total = 0;
    for (const row of rows) {
      row.hidden = category !== "all" && row.dataset.category !== category;
      if (!row.hidden) total++;
    }
    count.classList.toggle("visually-hidden", total > 0);
    count.textContent = total ? total + (total === 1 ? " project" : " projects") : "No matching projects. Choose All to see the full list.";
    document.dispatchEvent(new Event("layoutchange"));
    if (!positions.size) return;
    const offsets = moving.map(item => positions.get(item) - item.getBoundingClientRect().top);
    moving.forEach((item, index) => {
      if (item.hidden) return;
      const entering = !positions.has(item);
      const distance = entering ? 24 : Math.min(innerHeight * .4, Math.max(-innerHeight * .4, offsets[index]));
      if (!distance) return;
      item.animate([
        {transform: `translate3d(0,${distance}px,0)`, opacity: entering ? 0 : 1},
        {transform: "translate3d(0,0,0)", opacity: 1}
      ], {duration: 470, easing: "cubic-bezier(.19,1,.22,1)"});
    });
  }

  function restore() {
    const value = new URLSearchParams(location.search).get("category");
    filter(buttons.some(button => button.dataset.filter === value) ? value : "all");
  }
  filters.hidden = false;
  restore();
  window.addEventListener("popstate", restore);
  for (const button of buttons) {
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      const category = button.dataset.filter;
      filter(category, true);
      if (location.protocol === "file:") return;
      const url = new URL(location.href);
      if (category === "all") url.searchParams.delete("category");
      else url.searchParams.set("category", category);
      if (document.querySelector("#projects")) url.hash = "projects";
      history.pushState(null, "", url);
    });
  }
}

function setupCases(links) {
  if (!window.HTMLDialogElement?.prototype.showModal) return;
  const cases = {
    console: {
      role: "Systems developer",
      video: "Command-line-preview2.mp4",
      brief: "In War of the Worlds, admins needed to poll players and send announcements to one server or every active server.",
      system: "I contributed the admin command line. I extended Cmdr with Luau modules for polls and announcements. MessagingService carries messages between servers, and RemoteEvents deliver them to players.",
      url: "https://www.roblox.com/games/124258042825465/dev-console-testing",
      action: "Play on Roblox"
    },
    reverb: {
      role: "Sound systems developer",
      video: "Dynamic-Reverb-demo-video.mp4",
      brief: "A player walks from open air into a small room. How should the echo change while they’re still halfway through the doorway?",
      system: "I cast rays in parallel to measure the space around the player. The distances and surface materials determine the reverb preset. Blending between presets keeps the change gradual as the player moves.",
      url: "https://www.roblox.com/games/15238734489/Dynamic-Reverb-Test",
      action: "Play on Roblox"
    },
    wiki: {
      role: "Front-end developer",
      video: "Exodo-preview.mp4",
      brief: "Some of Exodo’s worlds are only reachable through other worlds. Players need a route they can follow, and contributors need a consistent way to document it.",
      system: "I worked with the community to link each location to the worlds it leads to. I adapted the MediaWiki theme and built reusable templates for characters, items and game mechanics.",
      url: "https://exodo.miraheze.org/wiki/Main_Page",
      action: "Visit Exodo Wiki"
    }
  };
  const drawer = document.createElement("dialog");
  drawer.className = "case-drawer";
  drawer.setAttribute("data-lenis-prevent", "");
  drawer.setAttribute("aria-labelledby", "case-title");
  drawer.innerHTML = `
    <header>
      <span class="case-role"></span>
      <button type="button" class="close-case" autofocus>Close <span aria-hidden="true">×</span></button>
    </header>
    <h2 id="case-title"></h2>
    <div class="case-demo"><video controls playsinline preload="metadata"></video></div>
    <dl class="case-notes">
      <div><dt>The problem</dt><dd data-brief></dd></div>
      <div><dt>How it works</dt><dd data-system></dd></div>
    </dl>
    <div class="case-links">
      <a class="button" target="_blank" rel="noopener noreferrer"><span></span> ↗</a>
      <a class="text-link">Full project <span aria-hidden="true">→</span></a>
    </div>`;
  document.body.append(drawer);
  const video = drawer.querySelector("video");
  const close = drawer.querySelector(".close-case");
  const live = drawer.querySelector(".button");
  let opener, closing = false;
  for (const link of links) {
    const key = link.dataset.project;
    const project = cases[key];
    if (!project) continue;
    const title = link.querySelector(".work-title").textContent;
    link.setAttribute("aria-label", "View project " + title);
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      drawer.querySelector("h2").textContent = title;
      drawer.querySelector(".case-role").textContent = project.role;
      drawer.querySelector("[data-brief]").textContent = project.brief;
      drawer.querySelector("[data-system]").textContent = project.system;
      live.href = project.url;
      live.querySelector("span").textContent = project.action;
      drawer.querySelector(".text-link").href = link.href;
      video.setAttribute("aria-label", title + " demo");
      video.poster = "assets/images/" + key + ".jpg";
      video.src = "assets/videos/" + project.video;
      opener = link;
      drawer.showModal();
      drawer.scrollTop = 0;
      document.dispatchEvent(new Event("drawerchange"));
      if (!reducedMotion.matches) {
        drawer.animate([{transform: "translate3d(100%,0,0)"}, {transform: "translate3d(0,0,0)"}],
          {duration: 530, easing: "cubic-bezier(.19,1,.22,1)"});
      }
    });
  }
  async function dismiss() {
    if (closing) return;
    closing = true;
    video.pause();
    if (!reducedMotion.matches) {
      const exit = drawer.animate({transform: "translate3d(100%,0,0)"},
        {duration: 260, easing: "cubic-bezier(.55,0,.75,.35)"});
      await exit.finished.catch(() => {});
    }
    drawer.close();
  }
  close.addEventListener("click", dismiss);
  drawer.addEventListener("cancel", event => { event.preventDefault(); dismiss(); });
  drawer.addEventListener("click", event => {
    if (event.target === drawer && event.clientX < drawer.getBoundingClientRect().left) dismiss();
  });
  drawer.addEventListener("close", () => {
    closing = false;
    video.pause();
    video.removeAttribute("src");
    video.load();
    document.dispatchEvent(new Event("drawerchange"));
    opener?.focus({preventScroll:true});
  });
  window.addEventListener("popstate", () => { if (drawer.open) drawer.close(); });
}

function setupCopy(status) {
  let timer;
  const message = status.textContent;
  const controls = document.querySelectorAll("[data-copy]");
  for (const control of controls) {
    const name = control.dataset.copy;
    const value = control.querySelector("span").textContent;
    control.hidden = false;
    control.setAttribute("aria-label", "Copy " + name.toLowerCase() + " " + value);
    if (control.matches("a")) {
      control.setAttribute("role", "button");
      control.addEventListener("keydown", event => {
        if (event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) control.click();
      });
    }
    control.addEventListener("click", async event => {
      event.preventDefault();
      clearTimeout(timer);
      controls.forEach(button => button.classList.remove("copied"));
      try {
        await navigator.clipboard.writeText(value);
        status.textContent = name + " copied.";
        control.classList.add("copied");
        timer = setTimeout(() => {
          control.classList.remove("copied");
          status.textContent = message;
        }, 3000);
      } catch {
        const text = document.createElement("span");
        text.textContent = value;
        status.replaceChildren("Copy manually  ", text);
        const selection = getSelection();
        const range = document.createRange();
        range.selectNodeContents(text);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    });
  }
}

function monitorMedia(media) {
  const message = document.createElement("span");
  message.className = "media-status";
  message.setAttribute("role", "status");
  message.hidden = true;
  media.after(message);
  function ready() { message.hidden = true; }
  function failed() {
    message.hidden = false;
    message.textContent = "Preview unavailable. ";
    if (media.closest("a")) {
      message.append("Open the project for details.");
    } else {
      const link = document.createElement("a");
      link.href = media.currentSrc || media.src || media.querySelector("source")?.src;
      link.textContent = "Open the media file";
      message.append(link);
    }
  }
  media.addEventListener("error", failed);
  if (media.tagName === "IMG") {
    media.addEventListener("load", ready);
    if (media.complete && !media.naturalWidth) failed();
  } else {
    media.querySelector("source")?.addEventListener("error", failed);
    for (const type of ["emptied", "loadstart", "playing", "canplay"]) media.addEventListener(type, ready);
    media.addEventListener("waiting", () => {
      message.textContent = "Loading video…";
      message.hidden = false;
    });
    if (media.error) failed();
  }
}

function setupGallery(gallery) {
  const track = gallery.querySelector(".gallery-track");
  const slides = [...track.querySelectorAll(".gallery-slide")];
  const video = gallery.querySelector("video");
  const chapters = gallery.querySelector(".chapters");
  function goTo(index, instant = false) {
    track.scrollTo({left: index * track.clientWidth, behavior: instant || reducedMotion.matches ? "instant" : "smooth"});
  }
  if (video && chapters) {
    const index = slides.indexOf(video.closest(".gallery-slide"));
    const buttons = [...chapters.querySelectorAll("button[data-time]")];
    let active;
    function select(time) {
      const chapter = buttons.filter(button => Number(button.dataset.time) <= time).pop();
      if (chapter === active) return;
      active?.removeAttribute("aria-current");
      active = chapter;
      active?.setAttribute("aria-current", "true");
    }
    buttons.forEach(button => button.addEventListener("click", () => {
      goTo(index, true);
      const bounds = video.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > innerHeight) video.scrollIntoView({block: "center", behavior: "instant"});
      video.currentTime = Number(button.dataset.time);
      select(video.currentTime);
      video.play().catch(() => video.focus({preventScroll:true}));
    }));
    video.addEventListener("timeupdate", () => select(video.currentTime));
    chapters.hidden = false;
    select(video.currentTime);
  }
  if (slides.length < 2) return;
  const previous = gallery.querySelector("[data-previous]");
  const next = gallery.querySelector("[data-next]");
  const count = gallery.querySelector(".gallery-count");
  gallery.querySelector(".gallery-controls").hidden = false;
  let current = 0;
  function show(index) {
    if (current !== index) slides[current].querySelector("video")?.pause();
    current = index;
    count.textContent = `Example ${current+1} of ${slides.length}`;
    previous.disabled = current === 0;
    next.disabled = current === slides.length - 1;
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio > .5) show(slides.indexOf(entry.target));
    }
  }, {root:track, threshold:.51});
  slides.forEach(slide => observer.observe(slide));
  show(0);
  previous.addEventListener("click", () => goTo(current - 1));
  next.addEventListener("click", () => goTo(current + 1));
  track.addEventListener("keydown", event => {
    if (event.target !== track || !["ArrowLeft","ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    goTo(current + (event.key === "ArrowRight" ? 1 : -1));
  });
  new ResizeObserver(() => goTo(current, true)).observe(track);
}

const filters = document.querySelector(".work-filters");
if (filters) {
  setupFilters(filters);
  setupCases(document.querySelectorAll(".project-link"));
}
const copyStatus = document.querySelector("#copy-status");
if (copyStatus) setupCopy(copyStatus);
document.querySelectorAll(".gallery-slide img, video, .work-image img, .profile-portrait img").forEach(monitorMedia);
document.querySelectorAll("[data-gallery]").forEach(setupGallery);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) document.querySelectorAll("video").forEach(video => video.pause());
});
