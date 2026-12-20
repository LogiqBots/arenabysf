/* ════════════════════════════════════════════════════════
   ARENA by SF — home page 3D effects (index.php only)
   Modules: loader, hero3d, tiltCards, categoryRing / reviewCarousel (ring),
            scrollTimeline, flipCards, counters, flipClock, parallax, cursor
   Progressive enhancement: every module bails out quietly when its
   dependency (WebGL, GSAP, fine pointer, motion) is not available.
   ════════════════════════════════════════════════════════ */
// Ported from the PHP site's assets/js/home3d.js. initHome3d() runs after the Home page renders and
// returns a dispose() that stops every loop, listener, observer and ScrollTrigger when you leave the page.
/* global THREE, gsap, ScrollTrigger */
export function initHome3d(DATA_IN = {}) {
  let disposed = false;
  const listeners = [], intervals = [], observers = [];
  const onW = (target, type, fn, opts) => { target.addEventListener(type, fn, opts); listeners.push([target, type, fn, opts]); };
  const raf_ = fn => (disposed ? 0 : requestAnimationFrame(t => { if (!disposed) fn(t); }));
  const every = (fn, ms) => { const id = setInterval(fn, ms); intervals.push(id); return id; };
  class IO extends IntersectionObserver { constructor(...a) { super(...a); observers.push(this); } }
  const RO = typeof ResizeObserver !== 'undefined' ? class extends ResizeObserver { constructor(...a) { super(...a); observers.push(this); } } : null;
  let renderer_ = null;
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const mq = q => window.matchMedia(q).matches;
  const RM = mq('(prefers-reduced-motion: reduce)');
  const MOBILE = mq('(max-width: 767px)');
  const TABLET = mq('(max-width: 1024px)');
  const FINE = mq('(hover: hover) and (pointer: fine)');
  const root = document.documentElement;
  const hasGSAP = !!(window.gsap && window.ScrollTrigger);
  const DATA = DATA_IN || {};
  if (hasGSAP) gsap.registerPlugin(ScrollTrigger);
  const headerH = () => (($('#siteHeader') || {}).offsetHeight || 0);

  /* ── loader ─────────────────────────────── */
  function loader() {
    const el = $('#loader');
    if (!el) return Promise.resolve();
    return new Promise(res => {
      const done = () => { el.classList.add('done'); res(); };   // React owns the node: hide it, never remove it
      if (RM || MOBILE) return done();                 // no intro screen on phones: show the page at once
      const t0 = performance.now();
      const finish = () => setTimeout(done, Math.max(0, 550 - (performance.now() - t0)));
      if (document.readyState === 'complete') finish(); else onW(window, 'load', finish, { once: true });
      setTimeout(done, 1400);                         // hard cap: never longer than 1.5 s
    });
  }

  /* ── hero3d: Three.js gem field + centrepiece logo gem ─────────────────────────────── */
  const heroState = { dolly: 0 };
  // Phones and reduced-motion visitors get the static hero: three.js (~600 KB) is not even downloaded.
  function hero3d() {
    if (MOBILE || RM || !DATA.threeUrl) { root.classList.add('no-webgl'); return; }
    if (window.THREE) return hero3dInit();
    const s = document.createElement('script');
    s.src = DATA.threeUrl;
    s.onload = () => { try { hero3dInit(); } catch (e) { root.classList.add('no-webgl'); } };
    s.onerror = () => root.classList.add('no-webgl');
    document.head.appendChild(s);
  }
  function hero3dInit() {
    const canvas = $('#heroCanvas'), hero = $('#hero'), stack = $('#heroStack');
    const fallback = () => root.classList.add('no-webgl');
    if (!canvas || !hero || !window.THREE) return fallback();
    let renderer;
    try {
      renderer_ = renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: !MOBILE, powerPreference: 'high-performance' });
      if (!renderer.getContext()) throw new Error('no context');
    } catch (e) { return fallback(); }
    root.classList.add('webgl-on');
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const CAM_Z = 14;
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0, CAM_Z);

    // Procedural warm environment so the metal & clearcoat have something to reflect
    const ec = document.createElement('canvas'); ec.width = 512; ec.height = 256;
    const g = ec.getContext('2d');
    const lg = g.createLinearGradient(0, 0, 0, 256);
    lg.addColorStop(0, '#fffdf6'); lg.addColorStop(.42, '#f6e7bd'); lg.addColorStop(.5, '#6b4d1c'); lg.addColorStop(.58, '#e2c376'); lg.addColorStop(1, '#8a6a2a');
    g.fillStyle = lg; g.fillRect(0, 0, 512, 256);
    [[90, 60, 60, '#ffffff'], [330, 40, 46, '#ffffff'], [440, 96, 30, '#bfeeed'], [210, 190, 50, '#fff3cf']].forEach(([x, y, r, c]) => {
      const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, c); rg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rg; g.fillRect(x - r, y - r, r * 2, r * 2);
    });
    const envTex = new THREE.CanvasTexture(ec);
    envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.encoding = THREE.sRGBEncoding;
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(envTex).texture;
    envTex.dispose(); pmrem.dispose();

    scene.add(new THREE.AmbientLight(0xfff4dc, 0.55));
    const key = new THREE.DirectionalLight(0xfff1cf, 1.5); key.position.set(6, 9, 8); scene.add(key);
    const rim = new THREE.PointLight(0x7fd0ce, 0.8, 40); rim.position.set(-8, -4, 6); scene.add(rim);

    // Logo gem: elongated octahedron (kite). Face 0 is the turquoise facet.
    function gemGeometry() {
      const T = [0, 1.1, 0], B = [0, -2.0, 0], R = [.8, .25, 0], F = [0, .25, .8], L = [-.8, .25, 0], K = [0, .25, -.8];
      const faces = [[T, F, R], [T, R, K], [T, K, L], [T, L, F], [B, R, F], [B, K, R], [B, L, K], [B, F, L]];
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat(2), 3));
      geo.computeVertexNormals();
      geo.addGroup(0, 3, 1); geo.addGroup(3, 21, 0);
      return geo;
    }
    const phys = o => new THREE.MeshPhysicalMaterial(Object.assign({ flatShading: true, side: THREE.DoubleSide, clearcoat: 1, clearcoatRoughness: 0.08 }, o));
    const mGold = phys({ color: 0xC9A24B, metalness: 1, roughness: 0.2, envMapIntensity: 1.5 });
    const mGoldLight = phys({ color: 0xE9CF84, metalness: 1, roughness: 0.14, envMapIntensity: 1.6 });
    const mTq = phys({ color: 0x4DB1B0, metalness: 0.55, roughness: 0.12, envMapIntensity: 1.4 });
    const mClear = phys({ color: 0xffffff, metalness: 0.1, roughness: 0.03, transmission: 0.85, transparent: true, opacity: 0.62, envMapIntensity: 2 });

    const gemGeo = gemGeometry();
    const icoGeo = new THREE.IcosahedronGeometry(0.5, 0);
    const field = new THREE.Group(); scene.add(field);
    const COUNT = MOBILE ? 12 : (TABLET ? 24 : 42);
    const gems = [];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;   // deterministic layout
    for (let i = 0; i < COUNT; i++) {
      const isGem = i % 3 !== 2;
      const pick = rnd();
      const mat = pick < .5 ? mGold : pick < .68 ? mGoldLight : pick < .86 ? mTq : mClear;
      const mesh = isGem ? new THREE.Mesh(gemGeo, [mat, pick < .5 ? mTq : mat]) : new THREE.Mesh(icoGeo, mat);
      let x = (rnd() - .5) * 26, y = (rnd() - .5) * 13, z = -9 + rnd() * 14;
      let s = (isGem ? .22 : .3) + rnd() * (isGem ? .42 : .38);
      if (x < 1.5 && Math.abs(y) < 3.3) { y = (y < 0 ? -1 : 1) * (3.7 + rnd() * 2.6); s *= .8; }   // keep the headline area calm
      mesh.position.set(x, y, z); mesh.scale.setScalar(s);
      mesh.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      mesh.userData = { y, bob: rnd() * 6.28, bobAmp: .15 + rnd() * .35, rx: (rnd() - .5) * .5, ry: (rnd() - .5) * .9 + .2 };
      field.add(mesh); gems.push(mesh);
    }

    // Sparkle particles (gold)
    const PN = MOBILE ? 80 : 300;
    const pPos = new Float32Array(PN * 3);
    for (let i = 0; i < PN; i++) { pPos[i * 3] = (rnd() - .5) * 30; pPos[i * 3 + 1] = (rnd() - .5) * 16; pPos[i * 3 + 2] = -10 + rnd() * 18; }
    const sc = document.createElement('canvas'); sc.width = sc.height = 64;
    const sg = sc.getContext('2d'); const srg = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
    srg.addColorStop(0, 'rgba(255,255,255,1)'); srg.addColorStop(.25, 'rgba(240,216,142,.9)'); srg.addColorStop(1, 'rgba(201,162,75,0)');
    sg.fillStyle = srg; sg.fillRect(0, 0, 64, 64);
    const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    const points = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.16, map: new THREE.CanvasTexture(sc), transparent: true, opacity: 0.85, depthWrite: false, color: 0xC9A24B }));
    scene.add(points);

    // Centrepiece: large rotating logo gem behind the model image
    const centre = new THREE.Group();
    const centreGem = new THREE.Mesh(gemGeometry(), [phys({ color: 0xD4AE58, metalness: 1, roughness: 0.16, envMapIntensity: 1.7 }), phys({ color: 0x4DB1B0, metalness: 0.5, roughness: 0.1, envMapIntensity: 1.6 })]);
    centre.add(centreGem); scene.add(centre);

    // Optional draggable jacket model (assets/models/jacket.glb) replaces the centrepiece gem
    let model = null, dragRot = 0;
    if (DATA.hasModel && DATA.gltfLoader) {
      const s = document.createElement('script'); s.src = DATA.gltfLoader;
      s.onload = () => new THREE.GLTFLoader().load(DATA.modelUrl, gltf => {
        model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3());
        model.scale.setScalar(3.4 / Math.max(size.x, size.y, size.z));
        box.setFromObject(model); model.position.sub(box.getCenter(new THREE.Vector3()));
        centre.remove(centreGem); centre.add(model);
        root.classList.add('has-3d-model');
        const vis = $('.hero-visual'); let down = false, lx = 0;
        vis.style.cursor = 'grab';
        vis.addEventListener('pointerdown', e => { down = true; lx = e.clientX; });
        onW(window, 'pointerup', () => { down = false; });
        onW(window, 'pointermove', e => { if (down) { dragRot += (e.clientX - lx) * 0.01; lx = e.clientX; } });
      });
      document.head.appendChild(s);
    }

    function layout() {
      const w = hero.clientWidth, h = hero.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * CAM_Z, visW = visH * camera.aspect;
      if (stack && stack.offsetParent !== null) {
        const hr = hero.getBoundingClientRect(), sr = stack.getBoundingClientRect();
        // sits behind the model, peeking out at the upper-left of the arch
        const cx = (sr.left + sr.width * 0.06 - hr.left) / w, cy = (sr.top + sr.height * 0.36 - hr.top) / h;
        centre.position.set((cx - .5) * visW, (.5 - cy) * visH, -1.5);
        centre.scale.setScalar((sr.height / h * visH * 0.56) / 3.1 * ((CAM_Z + 1.5) / CAM_Z));
      }
    }
    layout();
    if ('ResizeObserver' in window) new RO(layout).observe(hero); else onW(window, 'resize', layout);

    // Mouse parallax (lerped)
    const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
    if (FINE && !RM && !MOBILE) {
      hero.addEventListener('pointermove', e => {
        const r = hero.getBoundingClientRect();
        mouse.tx = ((e.clientX - r.left) / r.width - .5) * 2; mouse.ty = ((e.clientY - r.top) / r.height - .5) * 2;
        if (stack) stack.style.transform = `rotateY(${mouse.tx * 8}deg) rotateX(${-mouse.ty * 8}deg)`;
      });
      hero.addEventListener('pointerleave', () => { mouse.tx = mouse.ty = 0; if (stack) stack.style.transform = ''; });
    }

    let running = false, raf = 0, onScreen = true, last = performance.now(), t = 0;
    function frame(now) {
      raf = raf_(frame);
      const dt = Math.min(.05, (now - last) / 1000); last = now; t += dt;
      mouse.x += (mouse.tx - mouse.x) * .05; mouse.y += (mouse.ty - mouse.y) * .05;
      camera.position.x = mouse.x * 0.9; camera.position.y = -mouse.y * 0.6;
      camera.position.z = CAM_Z - heroState.dolly * 6.5;
      camera.lookAt(0, 0, 0);
      field.rotation.y = mouse.x * 0.05; field.rotation.x = mouse.y * 0.03;
      for (const m of gems) {
        m.rotation.x += m.userData.rx * dt; m.rotation.y += m.userData.ry * dt;
        m.position.y = m.userData.y + Math.sin(t * .6 + m.userData.bob) * m.userData.bobAmp;
      }
      points.rotation.y = t * 0.02;
      centre.rotation.y = model ? dragRot + t * 0.15 : t * 0.45;
      centre.rotation.z = Math.sin(t * .4) * 0.06;
      centre.position.y += Math.sin(t * .9) * 0.0015;
      renderer.render(scene, camera);
    }
    const start = () => { if (running || RM) return; running = true; last = performance.now(); raf = raf_(frame); };
    const stop = () => { running = false; cancelAnimationFrame(raf); };
    const sync = () => (onScreen && !document.hidden) ? start() : stop();
    if (RM) { centre.rotation.y = .6; renderer.render(scene, camera); }
    else {
      if ('IntersectionObserver' in window) new IO(es => { onScreen = es[0].isIntersecting; sync(); }, { threshold: 0 }).observe(hero);
      onW(document, 'visibilitychange', sync);
      sync();
    }
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); stop(); root.classList.remove('webgl-on'); fallback(); });
  }

  /* ── hero intro + pinned dolly ─────────────────────────────── */
  function heroIntro() {
    if (MOBILE) return;                                  // phones: hero text is shown at once (fastest first paint)
    const title = $('[data-split]');
    if (title && !RM) {                                  // wrap words for the word-by-word reveal
      const wrap = (text, em) => text.split(/(\s+)/).map(w => /^\s*$/.test(w) ? w : `<span class="w">${em ? '<em>' + w + '</em>' : w}</span>`).join('');
      title.innerHTML = Array.from(title.childNodes).map(n => n.nodeType === 3 ? wrap(n.textContent, false) : wrap(n.textContent, true)).join('');
    }
    if (!hasGSAP || RM) return;
    const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    tl.from('.hero-eyebrow', { y: 20, opacity: 0, duration: .6 })
      .from('.hero-title .w', { yPercent: 110, opacity: 0, rotateX: -55, transformOrigin: '50% 100%', stagger: .08, duration: .95 }, '-=.3')
      .from('.hero-sub', { y: 24, opacity: 0, duration: .7 }, '-=.55')
      .from('.hero-ctas .btn', { y: 24, opacity: 0, stagger: .1, duration: .6, clearProps: 'all' }, '-=.45')
      .from('.hero-stats > div', { y: 20, opacity: 0, stagger: .08, duration: .5 }, '-=.35')
      .from('.hero-stack', { opacity: 0, scale: .92, duration: 1.1, ease: 'power3.out', clearProps: 'all' }, .15);
    if (!TABLET) {
      gsap.timeline({ scrollTrigger: { trigger: '#hero', start: () => 'top ' + headerH(), end: '+=55%', pin: true, scrub: .5, invalidateOnRefresh: true } })
        .to(heroState, { dolly: 1, ease: 'none' }, 0)
        .to('.hero-copy', { y: -50, opacity: .25, ease: 'none' }, 0)
        .to('.hero-visual', { scale: 1.06, y: -20, ease: 'none' }, 0)
        .to('.scroll-ind', { opacity: 0, ease: 'none', duration: .3 }, 0);
    }
  }

  /* ── reveal on scroll ─────────────────────────────── */
  function reveal() {
    if (!hasGSAP || RM) return;
    root.classList.add('js-anim');
    gsap.set('.reveal', { y: 36 });
    ScrollTrigger.batch('.reveal', {
      start: 'top 90%', once: true,
      onEnter: batch => gsap.to(batch, { opacity: 1, y: 0, stagger: .09, duration: .85, ease: 'power3.out', clearProps: 'transform' })
    });
  }

  /* ── tiltCards ─────────────────────────────── */
  function tiltCards() {
    if (!FINE || RM) return;
    $$('[data-tilt]').forEach(card => {
      const max = parseFloat(card.dataset.tiltMax || '10');
      let raf = 0;
      card.addEventListener('pointermove', e => {
        cancelAnimationFrame(raf);
        raf = raf_(() => {
          const r = card.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          card.style.setProperty('--ry', ((px - .5) * 2 * max).toFixed(2) + 'deg');
          card.style.setProperty('--rx', ((.5 - py) * 2 * max).toFixed(2) + 'deg');
          card.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
          card.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
        });
      });
      card.addEventListener('pointerleave', () => {
        cancelAnimationFrame(raf);
        card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ── ring: 3D coverflow ring (categoryRing + reviewCarousel) ─────────────────────────────── */
  function ring(stage) {
    const ringEl = $('.ring', stage);
    if (!ringEl || ringEl.children.length < 3 || MOBILE || RM) return;   // mobile / reduced motion keep the snap-scroll row
    // Fewer than 8 cards would sit at steep angles: repeat them (hidden from assistive tech) for a fuller ring
    for (let pass = 0; ringEl.children.length < 8 && pass < 2; pass++) {
      Array.from(ringEl.children).forEach(c => {
        const k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); k.setAttribute('tabindex', '-1');
        k.querySelectorAll('a, button').forEach(x => x.setAttribute('tabindex', '-1'));
        ringEl.appendChild(k);
      });
    }
    const cards = Array.from(ringEl.children), n = cards.length;
    stage.classList.add('ring-3d');
    const step = 360 / n, auto = stage.dataset.auto === '1';
    let R = 0, angle = 0, target = 0, dragging = false, startX = 0, startT = 0, moved = 0, paused = false, visible = false, raf = 0, snapT = 0;
    function measure() {
      R = Math.max(parseFloat(stage.dataset.radiusMin || '0'), Math.round((ringEl.offsetWidth / 2) / Math.tan(Math.PI / n) + 34));
      cards.forEach((c, i) => { c.style.transform = `rotateY(${i * step}deg) translateZ(${R}px)`; });
    }
    function apply() {
      ringEl.style.transform = `translateZ(${-R}px) rotateY(${angle}deg)`;
      cards.forEach((c, i) => {
        const a = (((i * step + angle) % 360) + 540) % 360 - 180, d = Math.abs(a);
        c.style.opacity = d > 110 ? 0 : (1 - Math.min(d, 90) / 90 * 0.55).toFixed(3);
        c.style.pointerEvents = d < step * 0.9 ? 'auto' : 'none';
        c.classList.toggle('is-front', d < step / 2);
      });
    }
    const snap = () => { target = Math.round(target / step) * step; };
    function tick() {
      raf = raf_(tick);
      if (auto && !paused && !dragging) target -= 0.05;
      angle += (target - angle) * 0.09;
      apply();
    }
    measure(); apply();
    onW(window, 'resize', () => { measure(); apply(); });
    if ('IntersectionObserver' in window) {
      new IO(es => {
        visible = es[0].isIntersecting;
        cancelAnimationFrame(raf);
        if (visible) raf = raf_(tick);
      }, { threshold: 0.05 }).observe(stage);
    } else raf = raf_(tick);

    stage.addEventListener('pointerdown', e => {
      if (e.target.closest('.ring-btn')) return;
      dragging = true; moved = 0; startX = e.clientX; startT = target; stage.classList.add('dragging');
    });
    onW(window, 'pointermove', e => {
      if (!dragging) return;
      const dx = e.clientX - startX; moved = Math.max(moved, Math.abs(dx));
      target = startT + dx * 0.28;
    });
    const end = () => { if (!dragging) return; dragging = false; stage.classList.remove('dragging'); if (!auto || moved > 6) snap(); };
    onW(window, 'pointerup', end); onW(window, 'pointercancel', end);
    stage.addEventListener('click', e => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, true);
    stage.addEventListener('dragstart', e => e.preventDefault());
    stage.addEventListener('wheel', e => {                     // horizontal wheel / trackpad swipe only: never traps page scroll
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      e.preventDefault(); target -= e.deltaX * 0.18;
      clearTimeout(snapT); snapT = setTimeout(snap, 160);
    }, { passive: false });
    const prev = $('[data-ring-prev]', stage), next = $('[data-ring-next]', stage);
    if (prev) prev.addEventListener('click', () => { target += step; snap(); });
    if (next) next.addEventListener('click', () => { target -= step; snap(); });
    stage.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { target += step; snap(); } else if (e.key === 'ArrowRight') { target -= step; snap(); }
    });
    cards.forEach((c, i) => c.addEventListener('focus', () => {          // keyboard focus brings the card to the front
      const want = -i * step; target = want + Math.round((target - want) / 360) * 360;
    }));
    stage.addEventListener('pointerenter', () => { paused = true; });
    stage.addEventListener('pointerleave', () => { paused = false; });
    stage.addEventListener('focusin', () => { paused = true; });
    stage.addEventListener('focusout', () => { paused = false; });
  }

  /* ── scrollTimeline: pinned custom-order steps ─────────────────────────────── */
  function scrollTimeline() {
    const sec = $('#how'), svg = $('.tl-thread'), steps = $('.tl-steps');
    if (!sec || !svg) return;
    // Rebuild the thread path at real pixel size so its length is exact
    const h = steps.offsetHeight; let d = 'M20 0';
    const segs = Math.max(2, Math.round(h / 150)), sh = h / segs;
    for (let i = 0; i < segs; i++) { const y0 = i * sh, dir = i % 2 ? -1 : 1; d += ` C ${20 + 18 * dir} ${y0 + sh * .33}, ${20 - 18 * dir} ${y0 + sh * .66}, 20 ${y0 + sh}`; }
    svg.setAttribute('viewBox', `0 0 40 ${h}`); svg.setAttribute('preserveAspectRatio', 'xMidYMin meet');
    $$('path', svg).forEach(p => p.setAttribute('d', d));
    if (!hasGSAP || RM) return;
    const line = $('.tl-thread-line', svg), len = line.getTotalLength();
    gsap.set(line, { strokeDasharray: len, strokeDashoffset: len });
    const cards = $$('.tl-card', sec);
    gsap.set(cards, { rotateY: -60, opacity: 0, transformPerspective: 1200 });
    const spin = $('.tl-gem .gem3d-spin');
    const pin = !TABLET && window.innerHeight >= 680;
    const tl = gsap.timeline({
      scrollTrigger: pin
        ? { trigger: sec, start: () => 'center ' + (window.innerHeight / 2 + headerH() / 2), end: '+=130%', pin: true, scrub: .6, invalidateOnRefresh: true }
        : { trigger: steps, start: 'top 80%', end: 'bottom 55%', scrub: .6 }
    });
    tl.to(line, { strokeDashoffset: 0, ease: 'none', duration: 4 }, 0);
    cards.forEach((c, i) => tl.to(c, { rotateY: 0, opacity: 1, duration: 1.1, ease: 'power2.out' }, i * 0.95));
    if (spin) { spin.style.animation = 'none'; tl.fromTo(spin, { rotateX: -8, rotateY: 0 }, { rotateX: -8, rotateY: 720, ease: 'none', duration: 4 }, 0); }
  }

  /* ── flipCards: tap / keyboard support ─────────────────────────────── */
  function flipCards() {
    $$('.flip-card').forEach(card => {
      card.addEventListener('click', e => {
        if (e.target.closest('a, button, form')) return;
        if (!FINE) card.classList.toggle('flipped');
      });
      card.addEventListener('keydown', e => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); card.classList.toggle('flipped'); }
      });
    });
  }

  /* ── counters: count-up when visible ─────────────────────────────── */
  function counters() {
    const els = $$('[data-count]');
    if (RM || !('IntersectionObserver' in window)) return;
    const fmt = (el, v) => {
      const dec = parseInt(el.dataset.decimals || '0', 10);
      const s = v.toFixed(dec);
      return el.dataset.format === 'comma' ? Number(s).toLocaleString('en-US') : s;
    };
    const io = new IO(es => es.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target, end = parseFloat(el.dataset.count); io.unobserve(el);
      const t0 = performance.now(), dur = 1600;
      (function step(now) {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        el.textContent = fmt(el, end * e);
        if (p < 1) raf_(step); else el.textContent = fmt(el, end);
      })(t0);
    }), { threshold: .6 });
    els.forEach(el => { el.textContent = fmt(el, 0); io.observe(el); });
  }

  /* ── flipClock: HH:MM:SS countdown to the admin-set offer end ─────────────────────────────── */
  function flipClock() {
    const clock = $('#flipClock');
    if (!clock || !DATA.offerEnd) return;
    const end = new Date(DATA.offerEnd).getTime();
    const units = { h: $('[data-unit="h"]', clock), m: $('[data-unit="m"]', clock), s: $('[data-unit="s"]', clock) };
    function set(box, str) {
      while (box.children.length < str.length) { const s = document.createElement('span'); s.className = 'fc-d'; s.textContent = '0'; box.prepend(s); }
      Array.from(box.children).forEach((d, i) => {
        if (d.textContent !== str[i]) { d.textContent = str[i]; if (!RM) { d.classList.remove('flip'); void d.offsetWidth; d.classList.add('flip'); } }
      });
    }
    function tick() {
      let s = Math.max(0, Math.floor((end - Date.now()) / 1000));
      if (s <= 0) { const w = clock.closest('.countdown-wrap'); if (w) w.remove(); clearInterval(iv); return; }
      set(units.h, String(Math.floor(s / 3600)).padStart(2, '0'));
      set(units.m, String(Math.floor(s % 3600 / 60)).padStart(2, '0'));
      set(units.s, String(s % 60).padStart(2, '0'));
    }
    const iv = every(tick, 1000); tick();
  }

  /* ── parallax: workshop photo layers ─────────────────────────────── */
  function parallax() {
    if (!hasGSAP || RM || MOBILE) return;
    $$('#wsPhotos [data-speed]').forEach(el => {
      const sp = parseFloat(el.dataset.speed);
      gsap.fromTo(el, { y: -sp / 2 }, { y: sp / 2, ease: 'none', scrollTrigger: { trigger: '#workshop', start: 'top bottom', end: 'bottom top', scrub: .4 } });
    });
  }

  /* ── cursor: soft gold ring on desktop ─────────────────────────────── */
  function cursor() {
    if (!FINE || RM || TABLET) return;
    const ringEl = document.createElement('div'); ringEl.className = 'cursor-ring'; ringEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(ringEl);
    let x = 0, y = 0, tx = 0, ty = 0, on = false;
    onW(window, 'pointermove', e => {
      tx = e.clientX; ty = e.clientY;
      if (!on) { on = true; x = tx; y = ty; ringEl.classList.add('on'); loop(); }
      ringEl.classList.toggle('big', !!e.target.closest('a, button, [data-tilt], .ring-card, .flip-card'));
    }, { passive: true });
    onW(document, 'pointerleave', () => ringEl.classList.remove('on'));
    function loop() { x += (tx - x) * .2; y += (ty - y) * .2; ringEl.style.transform = `translate(${x}px, ${y}px)`; raf_(loop); }
  }

  /* ── boot ─────────────────────────────── */
  function boot() {
    const safe = fn => { try { fn(); } catch (e) { if (window.console) console.warn('[home3d]', fn.name, e); } };
    safe(hero3d);
    safe(tiltCards);
    $$('[data-ring]').forEach(st => safe(function ringInit() { ring(st); }));
    safe(flipCards);
    safe(flipClock);
    safe(cursor);
    loader().then(() => {
      safe(heroIntro);
      safe(reveal);
      safe(scrollTimeline);
      safe(parallax);
      safe(counters);
      if (hasGSAP) ScrollTrigger.refresh();
    });
  }
  boot();

  return function dispose() {
    disposed = true;
    listeners.forEach(([t, type, fn, opts]) => t.removeEventListener(type, fn, opts));
    intervals.forEach(clearInterval);
    observers.forEach(o => o.disconnect());
    if (hasGSAP) { ScrollTrigger.getAll().forEach(t => t.kill(true)); }
    try { if (renderer_) { renderer_.dispose(); renderer_.forceContextLoss && renderer_.forceContextLoss(); } } catch (e) { /* ignore */ }
    document.querySelectorAll('.cursor-ring').forEach(el => el.remove());
    root.classList.remove('webgl-on', 'no-webgl', 'js-anim');
  };
}
