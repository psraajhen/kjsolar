/* Elektrotechnik Vesselinov – interactions */
(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const T = s => (window.KJ ? window.KJ.t(s) : s);
  const fmt = (n, d = 0) => n.toLocaleString(window.KJ ? window.KJ.locale() : 'de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  $('#year').textContent = new Date().getFullYear();

  /* ---------- Nav ---------- */
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('is-scrolled', scrollY > 30);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  const toggle = $('#navToggle'), links = $('#navLinks');
  toggle.addEventListener('click', () => {
    const open = links.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', open);
  });
  $$('#navLinks a').forEach(a => a.addEventListener('click', () => links.classList.remove('is-open')));

  /* ---------- Reveal + counters ---------- */
  const countUp = el => {
    el.dataset.done = '1';
    const target = +el.dataset.count, pre = el.dataset.prefix ? el.dataset.prefix.replace('&gt;', '>') : '', suf = T(el.dataset.suffix || '');
    const t0 = performance.now(), dur = 1400;
    const step = t => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + Math.round(target * e) + suf;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      $$('[data-count]', en.target).forEach(countUp);
      io.unobserve(en.target);
    });
  }, { threshold: .15 });
  $$('.reveal').forEach((el, i) => { el.style.transitionDelay = (i % 5) * 70 + 'ms'; io.observe(el); });
  document.addEventListener('langchange', () => $$('[data-count][data-done]').forEach(countUp));

  /* ---------- Range fill ---------- */
  const fill = r => r.style.setProperty('--p', ((r.value - r.min) / (r.max - r.min)) * 100 + '%');
  $$('input[type=range]').forEach(r => { fill(r); r.addEventListener('input', () => fill(r)); });

  /* ---------- Hero canvas (floating light particles) ---------- */
  const cv = $('#heroCanvas');
  if (cv && !reduced) {
    const ctx = cv.getContext('2d');
    let W, H, pts;
    const resize = () => {
      W = cv.width = cv.offsetWidth * devicePixelRatio; H = cv.height = cv.offsetHeight * devicePixelRatio;
      pts = Array.from({ length: Math.min(90, W / 18) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: Math.random() * 2 + .5, vx: (Math.random() - .5) * .3, vy: -Math.random() * .4 - .1 }));
    };
    resize(); addEventListener('resize', resize);
    const loop = () => {
      ctx.clearRect(0, 0, W, H);
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy;
        if (p.y < -5) { p.y = H + 5; p.x = Math.random() * W; }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * devicePixelRatio, 0, 7);
        ctx.fillStyle = `rgba(253,184,19,${.25 + p.r / 5})`; ctx.fill();
      }
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 110 * devicePixelRatio) { ctx.strokeStyle = `rgba(96,165,250,${.12 * (1 - d / (110 * devicePixelRatio))})`; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      requestAnimationFrame(loop);
    };
    loop();
  }

  /* ---------- Tabs ---------- */
  $$('.tab').forEach(t => t.addEventListener('click', () => {
    $$('.tab').forEach(x => x.classList.toggle('is-active', x === t));
    $$('.panel').forEach(p => p.classList.toggle('is-active', p.id === 'tab-' + t.dataset.tab));
  }));

  /* ---------- Energy flow simulation ---------- */
  const PV_PEAK = 8, BAT_CAP = 10, BAT_P = 3.5, CAR_P = 3.7, STEPS = 96;
  const pvAt = h => (h > 6 && h < 20) ? PV_PEAK * Math.pow(Math.sin(Math.PI * (h - 6) / 14), 1.4) : 0;
  const loadAt = h => .35 + .9 * Math.exp(-((h - 7.5) ** 2) / 1.2) + .5 * Math.exp(-((h - 12.5) ** 2) / 1.5) + 1.5 * Math.exp(-((h - 19.5) ** 2) / 3);
  let sim = [];
  const simulate = car => {
    let soc = 3; const out = [];
    for (let pass = 0; pass < 2; pass++) {
      out.length = 0;
      for (let i = 0; i < STEPS; i++) {
        const h = i / 4, pv = pvAt(h);
        const carL = car && h >= 10.5 && h < 15 ? CAR_P : 0;
        const load = loadAt(h) + carL;
        let s = pv - load, toBat = 0, fromBat = 0, exp = 0, imp = 0;
        if (s >= 0) { toBat = Math.min(s, BAT_P, (BAT_CAP - soc) * 4); exp = s - toBat; soc += toBat / 4; }
        else { fromBat = Math.min(-s, BAT_P, soc * 4 - .4); fromBat = Math.max(0, fromBat); imp = -s - fromBat; soc -= fromBat / 4; }
        out.push({ h, pv, load, carL, toBat, fromBat, exp, imp, soc, pvHouse: Math.min(pv, load) });
      }
    }
    return out;
  };
  const svg = $('#flowSvg');
  if (svg) {
    const slider = $('#timeSlider'), carT = $('#carToggle');
    const partsG = $('#particles'), stars = $('#stars');
    for (let i = 0; i < 40; i++) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', Math.random() * 800); c.setAttribute('cy', Math.random() * 200); c.setAttribute('r', Math.random() * 1.4 + .3); c.setAttribute('fill', '#fff');
      stars.appendChild(c);
    }
    const routes = {
      pvHouse: { path: $('#p-pv-house'), color: '#FDB813' },
      toBat: { path: $('#p-pv-bat'), color: '#FDB813' },
      exp: { path: $('#p-pv-grid'), color: '#FDB813' },
      fromBat: { path: $('#p-bat-house'), color: '#22d3ee' },
      imp: { path: $('#p-grid-house'), color: '#a1a1aa' },
      carL: { path: $('#p-house-car'), color: '#4ade80' }
    };
    Object.values(routes).forEach(r => { r.len = r.path.getTotalLength(); r.dots = []; });
    let state = null;
    const kw = v => fmt(v, 1) + ' kW';
    const lerp = (a, b, t) => a + (b - a) * t;
    const mix = (c1, c2, t) => '#' + [0, 2, 4].map(i => Math.round(lerp(parseInt(c1.substr(i, 2), 16), parseInt(c2.substr(i, 2), 16), t)).toString(16).padStart(2, '0')).join('');

    const render = () => {
      const h = +slider.value, s = sim[Math.round(h * 4) % STEPS];
      state = s;
      const hh = Math.floor(h), mm = Math.round((h - hh) * 60);
      $('#timeLabel').textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      // sky
      const day = Math.max(0, Math.sin(Math.PI * (h - 6) / 14));
      $('#sky').setAttribute('fill', mix('0a1430', '2563eb', Math.min(1, day * 1.3)));
      stars.setAttribute('opacity', (1 - Math.min(1, day * 3)).toFixed(2));
      const t = (h - 6) / 14, sun = $('#flowSun'), moon = $('#flowMoon');
      sun.setAttribute('cx', 80 + 640 * t); sun.setAttribute('cy', 200 - 150 * Math.sin(Math.PI * Math.max(0, Math.min(1, t))));
      sun.setAttribute('opacity', day > 0 ? 1 : 0);
      const tn = ((h + 24 - 20) % 24) / 10;
      moon.setAttribute('cx', 80 + 640 * tn); moon.setAttribute('cy', 90 - 50 * Math.sin(Math.PI * Math.min(1, tn)));
      moon.setAttribute('opacity', day > 0 ? 0 : .9);
      // values
      $('#v-pv').textContent = kw(s.pv);
      $('#v-house').textContent = kw(s.load);
      $('#v-bat').textContent = Math.round(s.soc / BAT_CAP * 100) + ' %' + (s.toBat > .05 ? ' ▲' : s.fromBat > .05 ? ' ▼' : '');
      $('#batFill').setAttribute('width', 100 * s.soc / BAT_CAP);
      const g = s.exp - s.imp;
      $('#v-grid').textContent = (g > .05 ? '↑ ' : g < -.05 ? '↓ ' : '') + kw(Math.abs(g));
      const aut = s.load > 0 ? Math.round((1 - s.imp / s.load) * 100) : 100;
      $('#v-autark').textContent = T('Autarkie ') + aut + ' %';
      $('#v-car').textContent = s.carL ? T('🚗 Wallbox lädt: ') + kw(s.carL) : T('🚗 Wallbox: aus');
      for (const [k, r] of Object.entries(routes)) r.path.classList.toggle('on', s[k] > .05);
      // mobile readout mirrors the diagram
      $('#m-pv').textContent = $('#v-pv').textContent;
      $('#m-house').textContent = $('#v-house').textContent;
      $('#m-bat').textContent = $('#v-bat').textContent;
      $('#m-grid').textContent = $('#v-grid').textContent;
      $('#m-autark').textContent = aut + ' %' + (s.carL ? T(' · Auto lädt') : '');
    };

    // particle animation
    const NS = 'http://www.w3.org/2000/svg';
    let last = performance.now();
    const tick = now => {
      const dt = Math.min(50, now - last) / 1000; last = now;
      if (state) for (const [k, r] of Object.entries(routes)) {
        const p = state[k] || 0, want = p > .05 ? Math.min(7, Math.ceil(p * 1.4)) : 0;
        while (r.dots.length < want) {
          const c = document.createElementNS(NS, 'circle');
          c.setAttribute('r', 4.5); c.setAttribute('fill', r.color); c.classList.add('particle');
          partsG.appendChild(c); r.dots.push({ el: c, o: r.dots.length / Math.max(want, 1) });
        }
        while (r.dots.length > want) r.dots.pop().el.remove();
        const speed = .25 + p * .08;
        r.dots.forEach((d, i) => {
          d.o = (d.o + dt * speed) % 1;
          const pt = r.path.getPointAtLength(d.o * r.len);
          d.el.setAttribute('cx', pt.x); d.el.setAttribute('cy', pt.y);
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);

    const rebuild = () => { sim = simulate(carT.checked); render(); };
    slider.addEventListener('input', render);
    carT.addEventListener('change', rebuild);
    let playing = null;
    const playBtn = $('#playBtn');
    const playLabel = () => { playBtn.textContent = T(playing ? '⏸ Pause' : '▶ Tag abspielen'); };
    document.addEventListener('langchange', () => { render(); playLabel(); });
    playBtn.addEventListener('click', () => {
      if (playing) { clearInterval(playing); playing = null; playLabel(); return; }
      playing = true; playLabel();
      playing = setInterval(() => {
        slider.value = (+slider.value + .25) % 24; fill(slider); render();
      }, 120);
    });
    rebuild();
  }

  /* ---------- Savings calculator ---------- */
  const calc = $('#calcForm');
  if (calc) {
    const cons = $('#cons'), roof = $('#roof'), price = $('#price'), bat = $('#battery'), ev = $('#ev');
    let orientF = 1;
    $$('#orient button').forEach(b => b.addEventListener('click', () => {
      $$('#orient button').forEach(x => x.classList.toggle('is-active', x === b)); orientF = +b.dataset.f; update();
    }));
    const donut = $('#donutFg'), C = 2 * Math.PI * 50, chart = $('#barsChart');
    for (let i = 0; i < 20; i++) chart.appendChild(document.createElement('div'));

    function update() {
      const c = +cons.value + (ev.checked ? 2500 : 0), r = +roof.value, pr = +price.value / 100;
      $('#consOut').textContent = fmt(+cons.value) + ' kWh';
      $('#roofOut').textContent = r + ' m²';
      $('#priceOut').textContent = price.value + ' ct/kWh';
      // size: min(roof limit, ~1.3x consumption-based)
      const kwpRoof = r / 6, kwpNeed = c / 1000 * 1.3;
      const kwp = Math.max(1, Math.min(kwpRoof, Math.max(kwpNeed, 3)));
      const yieldKwh = kwp * 950 * orientF;
      // self-consumption share (rough heuristic)
      const ratio = yieldKwh / c;
      let selfShare = bat.checked ? Math.min(.9, .3 + .45 * Math.min(1, ratio)) : Math.min(.4, .18 + .2 * Math.min(1, ratio));
      if (ev.checked) selfShare = Math.min(.92, selfShare + .05);
      const selfUse = Math.min(c * selfShare, yieldKwh * (bat.checked ? .8 : .45));
      const feed = Math.max(0, yieldKwh - selfUse);
      const tariff = kwp <= 10 ? .082 : (10 * .082 + (kwp - 10) * .071) / kwp;
      const save1 = selfUse * pr + feed * tariff;
      const autark = Math.round(selfUse / c * 100);
      $('#rKwp').textContent = fmt(kwp, 1) + ' kWp';
      $('#rYield').textContent = fmt(Math.round(yieldKwh / 10) * 10) + ' kWh';
      $('#rSave').textContent = '≈ ' + fmt(Math.round(save1 / 10) * 10) + ' €';
      $('#rCo2').textContent = fmt(yieldKwh * .38 / 1000, 1) + ' t';
      $('#rAutark').textContent = autark + ' %';
      donut.style.strokeDashoffset = C * (1 - autark / 100);
      // cumulative savings (3% price increase, 0.5% degradation)
      let cum = 0; const vals = [];
      for (let y = 0; y < 20; y++) { cum += save1 * Math.pow(1.03, y) * Math.pow(.995, y); vals.push(cum); }
      const max = vals[19];
      [...chart.children].forEach((d, i) => {
        d.style.height = (vals[i] / max * 100) + '%';
        d.dataset.t = `${T('Jahr')} ${i + 1}: ${fmt(Math.round(vals[i]))} €`;
      });
    }
    [cons, roof, price, bat, ev].forEach(el => el.addEventListener('input', update));
    document.addEventListener('langchange', update);
    update();
  }

  /* ---------- Contact form → mailto ---------- */
  const form = $('#contactForm');
  if (form) form.addEventListener('submit', e => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    const body = `Name: ${d.name}\nTelefon: ${d.phone || '-'}\nE-Mail: ${d.email}\nInteresse: ${d.interest}\nJahresverbrauch: ${d.consumption || '-'} kWh\n\n${d.message || ''}`;
    location.href = `mailto:info@kjsolar.de?subject=${encodeURIComponent('Beratungsanfrage: ' + d.interest)}&body=${encodeURIComponent(body)}`;
    $('#formNote').textContent = T('Vielen Dank! Ihr E-Mail-Programm wurde geöffnet – bitte senden Sie die Nachricht ab.');
  });
})();
