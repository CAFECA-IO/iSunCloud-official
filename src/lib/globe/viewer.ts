import { orient, unitVector } from '@/lib/globe/geometry';
import { createSurface } from '@/lib/globe/renderer';
import type { IRegion } from '@/lib/network';

const HOME = { lat: 24, lng: 121 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const wrap = (angle: number) => ((angle + 180) % 360 + 360) % 360 - 180;

function marker(region: IRegion, element: HTMLElement) {
  return {
    element, point: unitVector(region.lat, region.lng),
    name: region.name,
    halfWidth: Math.max(32, region.name.length * 3.6 + 9),
    x: 0, y: 0, labelled: false,
  };
}

type Marker = ReturnType<typeof marker>;

export function mountGlobe(stage: HTMLElement, surface: HTMLElement, onManual?: () => void) {
  const interactive = !!onManual;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const matrix = new Float32Array(9);
  const pointers = new Map<number, { x: number; y: number }>();
  let markers: Marker[] = [];
  let selected: string | undefined;
  let width = 0, height = 0, diameter = 0, zoom = 1;
  let lat = HOME.lat, lng = HOME.lng;
  let frame = 0, previous = 0, idleUntil = 0;
  let visible = true, paused = false, dirty = true;
  let target: { lat: number; lng: number } | undefined;
  let renderer = createSurface(surface, fallback);
  stage.dataset.renderer = renderer.animated ? 'webgl' : 'canvas';
  const events = new AbortController();
  const options = { signal: events.signal };

  function fallback() {
    renderer.dispose();
    renderer = createSurface(surface, fallback, true);
    stage.dataset.renderer = 'canvas';
    invalidate();
  }

  // Calculate visibility analytically on the unit sphere. Keep the selected label first,
  // then the busiest regions. Never read DOM layout in the animation loop.
  function project() {
    const r = diameter / 2;
    const m = matrix;
    for (let i = 0; i < markers.length; i++) {
      const p = markers[i];
      const [x, y, z] = p.point;
      const depth = x * m[2] + y * m[5] + z * m[8];
      p.x = (x * m[0] + y * m[3] + z * m[6]) * r;
      p.y = -(x * m[1] + y * m[4] + z * m[7]) * r;
      const shown = depth > 0.045 && Math.abs(p.x) < width / 2 && Math.abs(p.y) < height / 2;
      p.labelled = false;
      if (p.element.hidden === shown) p.element.hidden = !shown;
      if (!shown) continue;
      p.element.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      if (!interactive) continue;
      let fits = Math.abs(p.x) + p.halfWidth < width / 2 - 4 && p.y - 44 > -height / 2;
      for (let j = 0; fits && j < i; j++) {
        const other = markers[j];
        if (other.labelled && Math.abs(p.y - other.y) < 40 &&
            Math.abs(p.x - other.x) < p.halfWidth + other.halfWidth + 6) fits = false;
      }
      p.labelled = fits;
      p.element.classList.toggle('labelled', fits);
    }
  }

  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    diameter = Math.min(width * (interactive ? 0.91 : 1.3), height * (interactive ? 0.93 : 0.86)) * zoom;
    surface.style.width = `${diameter}px`;
    invalidate();
  }

  function schedule() {
    if (!frame && visible && !document.hidden && diameter > 0) frame = requestAnimationFrame(render);
  }

  function invalidate() {
    dirty = true;
    schedule();
  }

  function render(time: number) {
    frame = 0;
    const elapsed = previous ? Math.min(time - previous, 100) : 0;
    const animate = renderer.animated && !motion.matches;
    const rotating = animate && !paused && !selected && !pointers.size && time >= idleUntil;
    // Limit idle redraws to 30 Hz. Direct interaction still follows the display.
    if (!dirty && !target && rotating && elapsed < 32) return schedule();
    if (target) {
      dirty = true;
      const delta = wrap(target.lng - lng);
      const step = 1 - Math.exp(-elapsed / 155);
      if (!animate || Math.abs(delta) + Math.abs(target.lat - lat) < 0.08) {
        ({ lat, lng } = target);
        target = undefined;
      } else {
        lng = wrap(lng + delta * step);
        lat += (target.lat - lat) * step;
      }
    } else if (rotating) {
      lng = wrap(lng + elapsed * (interactive ? 0.003 : 0.0048));
    }
    if (dirty || rotating || target) {
      dirty = false;
      orient(matrix, lat, lng);
      renderer.draw(matrix, diameter, interactive);
      project();
    }
    previous = time;
    if (target || rotating) schedule();
  }

  function visibility() {
    cancelAnimationFrame(frame);
    frame = previous = 0;
    invalidate();
  }

  const size = new ResizeObserver(resize);
  const viewport = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    visibility();
  });
  viewport.observe(stage);
  size.observe(stage);
  motion.addEventListener('change', visibility, options);
  document.addEventListener('visibilitychange', visibility, options);
  window.addEventListener('resize', resize, options);

  let resume: number | undefined;
  function manual() {
    if (selected) onManual?.();
    target = undefined;
    selected = undefined;
    idleUntil = performance.now() + 6000;
    window.clearTimeout(resume);
    resume = window.setTimeout(invalidate, 6010);
    invalidate();
  }

  function scale(factor: number) {
    zoom = clamp(zoom * factor, 0.75, 3.5);
    resize();
  }

  function pinchDistance() {
    const [a, b] = pointers.values();
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }

  if (interactive) {
    stage.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointers.size >= 2) return;
      stage.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }, options);
    stage.addEventListener('pointermove', event => {
      const pointer = pointers.get(event.pointerId);
      if (!pointer) return;
      const before = pointers.size === 2 ? pinchDistance() : 0;
      const dx = event.clientX - pointer.x;
      const dy = event.clientY - pointer.y;
      if (!dx && !dy) return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      manual();
      if (before) scale(pinchDistance() / before);
      else {
        lng = wrap(lng - dx * 120 / diameter);
        lat = clamp(lat + dy * 120 / diameter, -89, 89);
      }
    }, options);
    stage.addEventListener('lostpointercapture', e => {
      pointers.delete(e.pointerId);
      invalidate();
    }, options);
    stage.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      manual();
      scale(Math.exp(-clamp(e.deltaY, -120, 120) * 0.002));
    }, { ...options, passive: false });
    stage.addEventListener('keydown', e => {
      if (e.metaKey || e.altKey || e.ctrlKey) return;
      switch (e.key) {
        case 'ArrowLeft': lng = wrap(lng - 10); break;
        case 'ArrowRight': lng = wrap(lng + 10); break;
        case 'ArrowUp': lat = clamp(lat + 10, -89, 89); break;
        case 'ArrowDown': lat = clamp(lat - 10, -89, 89); break;
        case '+': case '=': scale(1.2); break;
        case '-': scale(1 / 1.2); break;
        case 'Home': lat = HOME.lat; lng = HOME.lng; zoom = 1; resize(); break;
        default: return;
      }
      e.preventDefault();
      manual();
    }, options);
  }

  return {
    update(regions: IRegion[], focus: IRegion | null, hold: boolean) {
      const elements = stage.querySelectorAll<HTMLElement>('.earth-marker');
      markers = regions.map((r, i) => marker(r, elements[i]));
      if (focus?.name !== selected) {
        selected = focus?.name;
        target = focus ? { lat: focus.lat, lng: focus.lng } : undefined;
      }
      if (selected) markers.sort((a, b) => Number(b.name === selected) - Number(a.name === selected));
      if (paused && !hold) idleUntil = 0;
      paused = hold;
      invalidate();
    },
    dispose() {
      viewport.disconnect();
      size.disconnect();
      events.abort();
      window.clearTimeout(resume);
      cancelAnimationFrame(frame);
      renderer.dispose();
    },
  };
}
