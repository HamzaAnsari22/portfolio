(() => {
  const root = document.documentElement;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const smoothstep = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;

  // ---- Theme (the saved theme is applied by the inline script in <head>) ----
  const themeColor = $('meta[name="theme-color"]');
  const syncThemeColor = () => { themeColor.content = root.dataset.theme === "light" ? "#eceff2" : "#0b0c0e"; };
  syncThemeColor();
  $("#themeToggle").addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    syncThemeColor();
    try { localStorage.setItem("theme", root.dataset.theme); } catch {}
  });

  // ---- Mobile menu ----
  const menuBtn = $("#menuToggle");
  const menu = $("#menu");
  const menuIsOpen = () => root.classList.contains("menu-open");
  const setMenu = (open) => {
    root.classList.toggle("menu-open", open);
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.inert = !open;
  };
  setMenu(false);
  menuBtn.addEventListener("click", () => setMenu(!menuIsOpen()));
  menu.addEventListener("click", (e) => { if (e.target.closest("a") || e.target === menu) setMenu(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && menuIsOpen()) { setMenu(false); menuBtn.focus(); } });
  window.matchMedia("(min-width: 1121px)").addEventListener("change", (e) => { if (e.matches) setMenu(false); });

  // ---- Active nav link ----
  const navLinks = $$(".nav__links a");
  const sectionObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      navLinks.forEach((a) => {
        if (a.getAttribute("href") === `#${entry.target.id}`) a.classList.toggle("is-active", entry.isIntersecting);
      });
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  $$("main section[id]").forEach((s) => sectionObserver.observe(s));

  // ---- Reveal on scroll ----
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("is-in");
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0, rootMargin: "0px 0px -8% 0px" });
  $$("[data-reveal]").forEach((el) => revealObserver.observe(el));

  // ---- Stat counters (the final numbers are already in the HTML) ----
  if (!reduceMotion) {
    const countObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        countObserver.unobserve(el);
        const target = parseFloat(el.dataset.count);
        const decimals = parseInt(el.dataset.decimals || "0", 10);
        const start = performance.now();
        const tick = (now) => {
          const t = clamp((now - start) / 1400);
          el.textContent = (target * (1 - Math.pow(1 - t, 3))).toFixed(decimals) + (el.dataset.suffix || "");
          if (t < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.6 });
    $$("[data-count]").forEach((el) => countObserver.observe(el));
  }

  // ---- Hero deck ----
  // Three poses per tile, blended every frame: dealt in from below (time), standing in the deck
  // (pointer tilts it), and laid out in rows that slide past each other (scroll).
  const hero = (() => {
    const section = $(".hero"), stage = $(".hero__stage"), tilt = $(".deck__tilt");
    const name = $(".hero__name"), copy = $(".hero__copy"), side = $(".hero__side");
    const tiles = $$(".tile");
    if (reduceMotion) return null;

    // [row, column] for each tile once laid out; the last four only appear there
    const WIDE = [[0, 0], [1, 0], [0, 1], [1, -1], [0, -1], [1, 1], [0, -2], [0, 2], [1, -2], [1, 2]];
    const TALL = [[1, 0], [0, 0], [2, 0], [1, 1], [0, -1], [2, -1], [0, 1], [1, -1], [2, 1], null];
    let m = {};
    const measure = () => {
      const cs = getComputedStyle(section), num = (k) => parseFloat(cs.getPropertyValue(`--deck-${k}`));
      const vw = stage.clientWidth, vh = stage.clientHeight;
      const w = tiles[0].offsetWidth;
      m = {
        vw, vh, w, h: w * 0.625, gap: parseFloat(cs.getPropertyValue("--tile-gap")), tall: vw <= vh || vw <= 760,
        run: section.offsetHeight - vh, dx: num("x"), dy: num("y"), dz: num("z"), cx: num("cx"), cy: num("cy"), s: num("s"),
        rx: num("rx"), ry: num("ry"), rz: num("rz"),
      };
    };
    const outExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
    const DEAL = 1100, dealDelay = (i) => 350 + (5 - i) * 90;
    let t0 = 0, pos = 0, px = 0, py = 0, tx = 0, ty = 0;

    const draw = (now) => {
      const p = clamp(pos / m.run);
      const map = m.tall ? TALL : WIDE, rows = m.tall ? 3 : 2;
      tiles.forEach((tile, i) => {
        const inDeck = i < 6, k = inDeck ? i : 5;
        const e = smoothstep(0.04 + k * 0.022, 0.52 + k * 0.022, p);
        const cell = map[i];
        if (!cell) { tile.style.visibility = "hidden"; return; }
        const [row, col] = cell;
        const slide = (row % 2 ? 1 : -1) * (p - 0.62) * m.vw * (m.tall ? 0.5 : 0.24);
        const wx = col * (m.w + m.gap) + slide + (inDeck ? 0 : Math.sign(col) * (1 - e) * m.vw * 0.5);
        const wy = (row - (rows - 1) / 2) * (m.h + m.gap);
        if (!inDeck) {
          tile.style.opacity = e > 0.01 ? 1 : 0;
          tile.style.transform = `translate3d(${wx.toFixed(1)}px, ${wy.toFixed(1)}px, 0)`;
          return;
        }
        const deal = outExpo(clamp((now - t0 - dealDelay(i)) / DEAL));
        const x = (m.cx + (i - 2.5) * m.dx) * m.vw / 100;
        const y = (m.cy - (i - 2.5) * m.dy) * m.vh / 100 + (1 - deal) * m.vh * 0.95;
        const z = -i * m.dz + Math.sin(e * Math.PI) * 60;
        tile.style.transform =
          `translate3d(${mix(x, wx, e).toFixed(1)}px, ${mix(y, wy, e).toFixed(1)}px, ${mix(z, 0, e).toFixed(1)}px)` +
          ` rotateX(${(m.rx * (1 - e)).toFixed(2)}deg) rotateY(${(m.ry * (1 - e)).toFixed(2)}deg)` +
          ` rotateZ(${((m.rz + (1 - deal) * 10) * (1 - e)).toFixed(2)}deg) scale(${mix(m.s, 1, e).toFixed(4)})`;
      });
      const lean = 1 - smoothstep(0.02, 0.4, p);
      tilt.style.transform = `rotateY(${(px * 7 * lean).toFixed(2)}deg) rotateX(${(-py * 5 * lean).toFixed(2)}deg)`;
      const nameOut = smoothstep(0.05, 0.36, p), copyOut = smoothstep(0, 0.16, p);
      name.style.opacity = 1 - nameOut;
      name.style.transform = `translateY(${(-nameOut * m.vh * 0.22).toFixed(1)}px)`;
      [copy, side].forEach((el) => {
        el.style.opacity = 1 - copyOut;
        el.style.transform = `translateY(${(-copyOut * 40).toFixed(1)}px)`;
        el.style.visibility = copyOut > 0.98 ? "hidden" : "";
      });
    };

    let raf = 0, last = 0, drawn = false;
    const frame = (now) => {
      raf = 0;
      if (!t0) t0 = now;
      const goal = clamp(-section.getBoundingClientRect().top, 0, m.run);
      const ease = drawn ? 1 - Math.exp(-Math.min(now - last, 64) / 90) : 1;
      last = now; drawn = true;
      pos += (goal - pos) * ease; px += (tx - px) * 0.1; py += (ty - py) * 0.1;
      if (Math.abs(goal - pos) < 0.4) pos = goal;
      draw(now);
      const dealing = now - t0 < dealDelay(0) + DEAL;
      if (dealing || pos !== goal || Math.abs(tx - px) + Math.abs(ty - py) > 0.002) wake();
    };
    const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
    if (finePointer) {
      stage.addEventListener("pointermove", (e) => { tx = e.clientX / m.vw - 0.5; ty = e.clientY / m.vh - 0.5; wake(); }, { passive: true });
      stage.addEventListener("pointerleave", () => { tx = ty = 0; wake(); });
    }
    measure(); wake();
    return { wake, measure };
  })();

  // ---- About statement: words light up at reading pace ----
  const statement = $("[data-words]");
  const words = [];
  if (!reduceMotion) {
    const split = (node) => [...node.childNodes].forEach((n) => {
      if (n.nodeType === Node.ELEMENT_NODE) return split(n);
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((part) => {
        if (!part.trim()) { frag.append(part); return; }
        const s = document.createElement("span");
        s.textContent = part; frag.append(s); words.push(s);
      });
      n.replaceWith(frag);
    });
    split(statement);
  }
  const lightWords = () => {
    const r = statement.getBoundingClientRect(), vh = window.innerHeight;
    if (!words.length || r.top > vh * 1.2 || r.bottom < -vh) return;
    const p = clamp((vh * 0.82 - r.top) / (vh * 0.42 + r.height));
    words.forEach((s, i) => { s.style.opacity = mix(0.16, 1, clamp((p * 1.12 - i / words.length) / 0.12)).toFixed(3); });
  };

  // ---- Project stack: cards pin and pile up, the ones underneath shrink back ----
  const stack = $("#stack"), slots = $$(".stack__slot", stack), cards = slots.map((s) => $(".card", s));
  slots.forEach((s, i) => s.style.setProperty("--n", i));
  const TOP = 84, STEP = 10;
  let pinned = false;
  const fitStack = () => {
    // Pinning a card taller than the window would hide its bottom, so only pin when all of them fit
    const tallest = Math.max(...cards.map((c) => c.offsetHeight));
    pinned = window.innerWidth > 980 && tallest + TOP + STEP * (cards.length - 1) + 16 <= window.innerHeight;
    stack.classList.toggle("is-pinned", pinned);
    if (!pinned) cards.forEach((c) => { c.style.transform = ""; c.style.removeProperty("--dim"); });
  };
  const pileUp = () => {
    if (!pinned || reduceMotion) return;
    const r = stack.getBoundingClientRect(), vh = window.innerHeight;
    if (r.top > vh || r.bottom < 0) return;
    const tops = slots.map((s) => s.getBoundingClientRect().top);
    let depth = 0;
    for (let i = cards.length - 1; i >= 0; i--) {
      cards[i].style.transform = depth ? `scale(${(1 - depth * 0.028).toFixed(4)})` : "";
      cards[i].style.setProperty("--dim", Math.min(depth * 0.22, 0.7).toFixed(3));
      const rest = TOP + STEP * i;
      depth += clamp((vh - tops[i]) / (vh - rest));
    }
  };

  // ---- One scroll loop for everything ----
  const nav = $(".nav"), contact = $("#contact");
  let ticking = false;
  const update = () => {
    ticking = false;
    nav.classList.toggle("is-scrolled", window.scrollY > 40);
    nav.classList.toggle("is-on-gold", contact.getBoundingClientRect().top < 36);
    lightWords();
    pileUp();
  };
  const onScroll = () => { hero?.wake(); if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  const onResize = () => { hero?.measure(); fitStack(); onScroll(); };
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  document.fonts?.ready.then(onResize);
  onResize();

  // ---- Magnetic button ----
  if (finePointer && !reduceMotion) {
    $$("[data-magnet]").forEach((btn) => {
      btn.addEventListener("pointermove", (e) => {
        const r = btn.getBoundingClientRect();
        btn.style.translate = `${(e.clientX - r.left - r.width / 2) * 0.18}px ${(e.clientY - r.top - r.height / 2) * 0.28}px`;
      });
      btn.addEventListener("pointerleave", () => { btn.style.translate = ""; });
    });
  }

  // ---- Back to top ----
  // #top is the sticky header, which is always "in view", so mobile browsers don't scroll to it
  $$('a[href="#top"]').forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    setMenu(false);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }));

  // ---- Toast ----
  const toast = $("#toast");
  let toastTimer;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2400);
  };

  // ---- Copy email ----
  $$(".copy-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        showToast("Email copied to clipboard ✓");
      } catch {
        showToast(btn.dataset.copy);
      }
    });
  });

  // ---- Contact form → Formspree, falling back to mailto ----
  const form = $("#contactForm");
  const formspreeId = form.dataset.formspree.trim();
  if (formspreeId) $("#contactNote").textContent = "I usually reply within a day or two.";

  const openMailto = (data) => {
    const subject = encodeURIComponent(`Portfolio enquiry from ${data.get("name")}`);
    const body = encodeURIComponent(`${data.get("message")}\n\n— ${data.get("name")} (${data.get("email")})`);
    window.location.href = `mailto:hamzasohail22.dev@gmail.com?subject=${subject}&body=${body}`;
    showToast("Opening your email app…");
  };

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    if (data.get("_gotcha")) return;
    if (!formspreeId) return openMailto(data);

    const btn = $("button[type=submit]", form);
    btn.disabled = true;
    try {
      const res = await fetch(`https://formspree.io/f/${formspreeId}`, {
        method: "POST",
        body: data,
        headers: { Accept: "application/json" },
      });
      if (!res.ok) throw new Error(res.statusText);
      form.reset();
      showToast("Thanks! Your message has been sent ✓");
    } catch {
      showToast("Couldn't send. Opening your email app instead…");
      openMailto(data);
    } finally {
      btn.disabled = false;
    }
  });

  // ---- Tech stack logos ----
  // Single-colour logos (Simple Icons / Devicon plain) are drawn as a CSS mask tinted with the
  // brand colour, or with currentColor for black logos so they stay visible in both themes.
  // Multi-colour logos (Devicon "original") are plain <img>s.
  const SI = "https://cdn.jsdelivr.net/npm/simple-icons@15.22.0/icons/";
  const DV = "https://cdn.jsdelivr.net/gh/devicons/devicon@v2.16.0/icons/";
  const mask = (slug, color) => ({ src: `${SI}${slug}.svg`, color });
  const img = (path) => ({ src: `${DV}${path}`, img: true });
  const aws = { src: `${DV}amazonwebservices/amazonwebservices-plain-wordmark.svg`, color: "#FF9900", wide: true };
  const TECH = {
    "TypeScript": mask("typescript", "#3178C6"), "JavaScript": mask("javascript", "#F7DF1E"),
    "Python": mask("python", "#3776AB"), "C#": img("csharp/csharp-original.svg"),
    "Node.js": mask("nodedotjs", "#5FA04E"), "NestJS": mask("nestjs", "#E0234E"),
    "Express.js": mask("express"), "Koa.js": mask("koa"), "ASP.NET": mask("dotnet", "#7A5AF8"),
    "JWT": mask("jsonwebtokens"), "Passport": mask("passport", "#34E27A"),
    "Swagger / OpenAPI": mask("swagger", "#85EA2D"),
    "Serverless Framework": mask("serverless", "#FD5750"), "Serverless": mask("serverless", "#FD5750"),
    "React": mask("react", "#61DAFB"), "Redux Toolkit": mask("redux", "#764ABC"), "Redux": mask("redux", "#764ABC"),
    "Angular 17": img("angular/angular-original.svg"), "Angular Material": img("angularmaterial/angularmaterial-original.svg"),
    "AngularJS": img("angularjs/angularjs-original.svg"), "Vite": mask("vite", "#9135FF"), "Mapbox": mask("mapbox"),
    "PostgreSQL": mask("postgresql", "#4169E1"), "PostGIS": mask("postgresql", "#4169E1"),
    "MongoDB": mask("mongodb", "#47A248"), "MySQL": mask("mysql", "#4479A1"), "Redis": mask("redis", "#FF4438"),
    "Elasticsearch": mask("elasticsearch", "#00BFB3"), "InfluxDB": mask("influxdb", "#22ADF6"),
    "AWS IoT Core": aws, "Lambda": aws, "S3": aws, "AWS S3": aws, "SES": aws, "SQS": aws, "SNS": aws,
    "SQS / SNS": aws, "CloudWatch": aws, "ECR": aws,
    "Docker": mask("docker", "#2496ED"), "CircleCI": mask("circleci"), "Nx": mask("nx"),
    "Flyway": mask("flyway", "#CC0200"), "Git": mask("git", "#F03C2E"), "GitHub": mask("github"),
    "Bitbucket": mask("bitbucket", "#2684FF"),
    "WebRTC": mask("webrtc"), "WebRTC (PexRTC)": mask("webrtc"), "Pub/Sub": mask("googlepubsub", "#4285F4"),
    "Stripe": mask("stripe", "#635BFF"),
    "Jest": mask("jest", "#C21325"), "Grafana k6": mask("k6", "#7D64FF"), "SonarQube": mask("sonarqubeserver", "#126ED3"),
    "ESLint": mask("eslint", "#8080F2"), "New Relic": mask("newrelic", "#1CE783"),
    "Elastic Stack (ELK)": mask("elasticstack", "#00BFB3"),
    "Claude": mask("claude", "#D97757"), "GitHub Copilot": mask("githubcopilot"),
    "TensorFlow": mask("tensorflow", "#FF6F00"), "Django": mask("django", "#44B78B"),
    "Bootstrap": mask("bootstrap", "#7952B3"), "ethers.js": mask("ethers", "#4F63E6"),
    "Web3": mask("web3dotjs", "#F16822"), "Selenium": mask("selenium", "#43B02A"),
    "Firebase": mask("firebase", "#FFA611"), "SQLite": mask("sqlite", "#0F80CC"), "PHP": mask("php", "#777BB4"),
    "React Router": mask("reactrouter", "#CA4245"), "Tailwind CSS": mask("tailwindcss", "#06B6D4"),
    "Radix UI": mask("radixui"), "Framer Motion": mask("framer", "#0055FF"), "Mongoose": mask("mongoose"),
    "Vercel": mask("vercel"), "Netlify": mask("netlify", "#00C7B7"), "pnpm": mask("pnpm", "#F69220"),
    "Vitest": mask("vitest", "#6E9F18"), "Prettier": mask("prettier", "#F7B93E"), "Resend": mask("resend"),
    "WalletConnect": mask("walletconnect", "#3B99FC"),
    "Google Gemini API": mask("googlegemini", "#8E75B2"), "Gemini API": mask("googlegemini", "#8E75B2"),
    "Three.js": mask("threedotjs"), "Cloudinary": mask("cloudinary", "#3448C5"),
    "Testing Library": mask("testinglibrary", "#E33332"),
    "Next.js": mask("nextdotjs"), "Electron": mask("electron", "#6FB7C6"), "Rust": mask("rust", "#CE6A3B"),
    "Drizzle ORM": mask("drizzle", "#8FBF21"), "Cloudflare R2": mask("cloudflare", "#F38020"),
    "Deepgram": mask("deepgram", "#13EF93"), "WebGL": mask("webgl", "#B5272D"), "AWS RDS": aws,
  };
  $$(".tags li").forEach((el) => {
    const tech = TECH[el.textContent.trim()];
    if (!tech) return;
    let icon;
    if (tech.img) {
      icon = document.createElement("img");
      icon.src = tech.src; icon.alt = ""; icon.loading = "lazy"; icon.decoding = "async";
    } else {
      icon = document.createElement("span");
      icon.style.setProperty("--icon", `url("${tech.src}")`);
      if (tech.color) icon.style.setProperty("--c", tech.color);
    }
    icon.className = `tech-icon${tech.wide ? " tech-icon--wide" : ""}`;
    icon.setAttribute("aria-hidden", "true");
    el.prepend(icon);
  });
  fitStack(); // the logos can change card heights

  // ---- Footer year ----
  $("#year").textContent = new Date().getFullYear();
})();
