// Shared motion for the shop demos. Everything here is an extra: with "reduce motion" on,
// or if GSAP fails to load, the page stays fully visible and usable.
window.FX = (() => {
  const on = !matchMedia("(prefers-reduced-motion: reduce)").matches && !!window.gsap && !!window.ScrollTrigger;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];

  // Arabic letters join, so text is split into words only, never into letters.
  function split(el) {
    const words = [];
    const walk = node => [...node.childNodes].forEach(child => {
      if (child.nodeType === 1) return walk(child);
      if (child.nodeType !== 3) return;
      const out = document.createDocumentFragment();
      child.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (!part.trim()) return out.append(part);
        const mask = document.createElement("span"), word = document.createElement("span");
        mask.className = "fx-mask"; word.className = "fx-word"; word.textContent = part;
        mask.append(word); out.append(mask); words.push(word);
      });
      child.replaceWith(out);
    });
    walk(el);
    return words;
  }

  const once = (trigger, start = "top 82%") => ({ trigger, start, once: true });

  function intro(brand) {
    const curtain = document.createElement("div");
    curtain.className = "fx-curtain";
    curtain.setAttribute("aria-hidden", "true");
    curtain.innerHTML = `<span class="fx-mask"><span class="fx-word">${brand}</span></span>`;
    document.body.append(curtain);
    setTimeout(() => curtain.remove(), 3000); // never leave the page covered

    const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
    tl.from(curtain.querySelector(".fx-word"), { yPercent: 115, duration: .55 })
      .to(curtain, { clipPath: "inset(0 0 100% 0)", duration: .75, ease: "expo.inOut" }, "+=.15")
      .addLabel("open", "-=.35")
      .add(() => curtain.remove());

    const title = document.querySelector("[data-hero-title]");
    if (title) tl.from(split(title), { yPercent: 115, duration: 1.1, stagger: .09 }, "open");
    tl.from("[data-hero-item]", { y: 34, opacity: 0, duration: .9, stagger: .1 }, "open+=.25");

    const media = document.querySelector("[data-hero-media]");
    if (media) {
      const img = media.querySelector("img");
      tl.from(media, { clipPath: "inset(18% 18% 18% 18%)", duration: 1.4 }, "open")
        .fromTo(img, { scale: 1.45 }, { scale: 1.14, duration: 1.8 }, "open");
      gsap.to(img, { yPercent: 6, ease: "none", scrollTrigger: { trigger: media, start: "top 20%", end: "bottom top", scrub: true } });
    }
    return tl;
  }

  // CSS transitions would smooth every tween frame, so they are off while an element animates.
  function still(elements) {
    elements.forEach(el => el.style.transition = "none");
    return () => elements.forEach(el => el.style.transition = "");
  }

  function reveals() {
    all("main h2:not([data-own])").forEach(h => gsap.from(split(h), { yPercent: 115, duration: .95, stagger: .08, ease: "expo.out", scrollTrigger: once(h, "top 90%") }));
    all("[data-reveal]").forEach(el => gsap.from(el, { y: 60, opacity: 0, duration: 1, ease: "expo.out", scrollTrigger: once(el) }));
    all("[data-stagger]").forEach(box => gsap.from(box.children, { y: 44, opacity: 0, duration: .85, stagger: .08, ease: "expo.out", clearProps: "transform,opacity", scrollTrigger: once(box), onComplete: still([...box.children]) }));
    all("[data-wipe]").forEach((el, i) => {
      const img = el.querySelector("img");
      const tl = gsap.timeline({ scrollTrigger: once(el), delay: (i % 4) * .08, onComplete: still([img]) });
      tl.from(el, { clipPath: "inset(100% 0 0 0)", duration: 1.15, ease: "expo.inOut" })
        .from(img, { scale: 1.4, duration: 1.6, ease: "expo.out", clearProps: "transform" }, "-=.7");
    });
  }

  function progress() {
    const bar = document.createElement("div");
    bar.className = "fx-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.append(bar);
    gsap.from(bar, { scaleX: 0, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: .3 } });
  }

  function pointer() {
    if (!fine) return;
    let tilted = null, pulled = null;
    addEventListener("pointermove", e => {
      const tilt = e.target.closest?.("[data-tilt]");
      if (tilted && tilted !== tilt) gsap.to(tilted, { rotationX: 0, rotationY: 0, duration: .6, ease: "expo.out" });
      tilted = tilt;
      if (tilt) {
        const r = tilt.getBoundingClientRect();
        gsap.to(tilt, { rotationY: ((e.clientX - r.left) / r.width - .5) * 12, rotationX: -((e.clientY - r.top) / r.height - .5) * 12, transformPerspective: 900, duration: .4 });
      }
      // Buttons lean toward the cursor.
      const btn = e.target.closest?.(".btn");
      if (pulled && pulled !== btn) pulled.style.translate = "";
      pulled = btn;
      if (btn) {
        const r = btn.getBoundingClientRect();
        btn.style.translate = `${(e.clientX - r.left - r.width / 2) * .18}px ${(e.clientY - r.top - r.height / 2) * .28}px`;
      }
    });
  }

  // A light canvas particle layer that only runs while its host is on screen.
  function particles(host, { count, make, step, draw }) {
    if (!on) return;
    const canvas = document.createElement("canvas");
    canvas.className = "fx-canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.append(canvas);
    const ctx = canvas.getContext("2d"), mouse = { x: -1e4, y: -1e4 };
    let w = 0, h = 0, visible = false;
    const size = () => {
      const d = Math.min(devicePixelRatio, 2);
      w = host.clientWidth; h = host.clientHeight;
      canvas.width = w * d; canvas.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
    };
    size();
    new ResizeObserver(size).observe(host);
    new IntersectionObserver(([entry]) => visible = entry.isIntersecting).observe(host);
    host.addEventListener("pointermove", e => { const r = host.getBoundingClientRect(); mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top; });
    host.addEventListener("pointerleave", () => { mouse.x = mouse.y = -1e4; });
    const list = Array.from({ length: fine ? count : Math.ceil(count / 2) }, () => make(w, h, true));
    gsap.ticker.add((time, delta) => {
      if (!visible) return;
      const k = Math.min(delta, 50) / 16.7;
      ctx.clearRect(0, 0, w, h);
      list.forEach((p, i) => {
        if (step(p, k, w, h, mouse) === false) list[i] = make(w, h, false);
        draw(ctx, list[i]);
      });
    });
  }

  // Numbers roll to their new value instead of jumping.
  function count(el, to, format) {
    if (!on) { el.textContent = format(to); return; }
    const state = el.fxState || (el.fxState = { value: 0 });
    gsap.to(state, { value: to, duration: .7, ease: "expo.out", overwrite: true, onUpdate: () => el.textContent = format(Math.round(state.value)) });
    el.textContent = format(Math.round(state.value));
  }

  function init({ brand, pins }) {
    const root = document.documentElement;
    // If the safety timer already uncovered the page, someone may be reading it: no curtain then.
    const late = !root.classList.contains("fx-boot");
    root.classList.remove("fx-boot");
    if (!on) return;
    gsap.registerPlugin(ScrollTrigger);
    root.classList.add("fx");
    if (!late) intro(brand);
    pins?.();          // pinned sections are created first so later positions account for them
    reveals();
    // Keyboard focus must never land on something a reveal is still hiding.
    addEventListener("focusin", e => {
      const box = e.target.closest("[data-reveal],[data-stagger]");
      if (box) gsap.getTweensOf([box, ...box.children]).forEach(t => t.progress(1));
    });
    progress();
    pointer();
    let height = document.body.offsetHeight, timer;
    new ResizeObserver(() => {
      const next = document.body.offsetHeight;
      if (Math.abs(next - height) < 8) return;
      height = next;
      clearTimeout(timer);
      timer = setTimeout(() => ScrollTrigger.refresh(), 150);
    }).observe(document.body);
    document.fonts.ready.then(() => ScrollTrigger.refresh());
  }

  return { on, fine, init, particles, count, split };
})();
