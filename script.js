// ============================================================
// LogiTrend Solutions — интерактив
// ============================================================
(function () {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Мобильное меню ---------- */
  const toggle = document.querySelector('.nav-toggle');
  const links = document.querySelector('.nav-links');
  if (toggle && links) {
    toggle.addEventListener('click', () => {
      const open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    links.querySelectorAll('a').forEach((a) =>
      a.addEventListener('click', () => {
        links.classList.remove('open');
        toggle.setAttribute('aria-expanded', 'false');
      })
    );
  }

  /* ---------- Reveal при скролле ---------- */
  const revealEls = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !prefersReduced) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e, i) => {
          if (e.isIntersecting) {
            const el = e.target;
            setTimeout(() => el.classList.add('in'), (i % 4) * 90);
            io.unobserve(el);
          }
        });
      },
      { threshold: 0.15 }
    );
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('in'));
  }

  /* ---------- Анимация счётчиков ---------- */
  const counters = document.querySelectorAll('.stat-num');
  const runCounter = (el) => {
    const target = parseFloat(el.dataset.count);
    const suffix = el.dataset.suffix || '';
    if (prefersReduced) { el.textContent = target + suffix; return; }
    const dur = 1400;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / dur, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if ('IntersectionObserver' in window) {
    const co = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { runCounter(e.target); co.unobserve(e.target); }
        });
      },
      { threshold: 0.5 }
    );
    counters.forEach((c) => co.observe(c));
  } else {
    counters.forEach(runCounter);
  }

  /* ---------- Интерактивная карта поставок (canvas) ---------- */
  const canvas = document.getElementById('supply-map');
  if (!canvas || prefersReduced) return;
  const ctx = canvas.getContext('2d');

  let W, H, dpr, nodes = [], packets = [], mouse = { x: -999, y: -999 };

  const COLORS = {
    line: 'rgba(120, 170, 230, 0.16)',
    node: 'rgba(120, 200, 255, 0.55)',
    hub: '#38bdf8',
    packet: '#34d399',
  };

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    build();
  }

  function build() {
    // Плотность узлов зависит от площади
    const count = Math.max(26, Math.min(64, Math.floor((W * H) / 26000)));
    nodes = [];
    for (let i = 0; i < count; i++) {
      nodes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18,
        r: Math.random() < 0.14 ? 3.2 : 1.6, // хабы крупнее
        hub: Math.random() < 0.14,
      });
    }
    packets = [];
  }

  const DIST = 150; // радиус связи

  function spawnPacket() {
    if (packets.length > 22 || nodes.length < 2) return;
    const a = nodes[(Math.random() * nodes.length) | 0];
    // ближайший сосед
    let b = null, best = DIST;
    for (const n of nodes) {
      if (n === a) continue;
      const d = Math.hypot(n.x - a.x, n.y - a.y);
      if (d < best) { best = d; b = n; }
    }
    if (b) packets.push({ a, b, t: 0, speed: 0.006 + Math.random() * 0.01 });
  }

  function frame() {
    ctx.clearRect(0, 0, W, H);

    // движение узлов
    for (const n of nodes) {
      n.x += n.vx; n.y += n.vy;
      if (n.x < 0 || n.x > W) n.vx *= -1;
      if (n.y < 0 || n.y > H) n.vy *= -1;

      // лёгкое притяжение к курсору
      const dm = Math.hypot(n.x - mouse.x, n.y - mouse.y);
      if (dm < 160) {
        n.x += (mouse.x - n.x) * 0.006;
        n.y += (mouse.y - n.y) * 0.006;
      }
    }

    // связи
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < DIST) {
          const alpha = (1 - d / DIST) * 0.5;
          ctx.strokeStyle = `rgba(120, 170, 230, ${alpha * 0.5})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // пакеты вдоль рёбер
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i];
      p.t += p.speed;
      if (p.t >= 1) { packets.splice(i, 1); continue; }
      const x = p.a.x + (p.b.x - p.a.x) * p.t;
      const y = p.a.y + (p.b.y - p.a.y) * p.t;
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = COLORS.packet;
      ctx.shadowColor = COLORS.packet;
      ctx.shadowBlur = 10;
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // узлы
    for (const n of nodes) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      if (n.hub) {
        ctx.fillStyle = COLORS.hub;
        ctx.shadowColor = COLORS.hub;
        ctx.shadowBlur = 12;
      } else {
        ctx.fillStyle = COLORS.node;
        ctx.shadowBlur = 0;
      }
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    if (Math.random() < 0.06) spawnPacket();
    requestAnimationFrame(frame);
  }

  canvas.parentElement.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  });
  canvas.parentElement.addEventListener('mouseleave', () => {
    mouse.x = -999; mouse.y = -999;
  });

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(resize, 180);
  });

  resize();
  requestAnimationFrame(frame);
})();
