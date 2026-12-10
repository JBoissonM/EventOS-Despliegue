import { makeCamera } from "./auditoriumGeometry";

type Point = { x: number; y: number };
type View = Point & { angle: number; zoom: number };
type Pointer = Point & { startX: number; startY: number; rotate: boolean };
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const initialAngle = -15;
const maxZoom = 2.8;

export function createAuditoriumControls(
  viewport: HTMLDivElement,
  width: number,
  depth: number,
  onView: (view: { angle: number; zoom: number }) => void,
) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const pointers = new Map<number, Pointer>();
  let current: View = { x: 0, y: 0, angle: initialAngle, zoom: 1 };
  let target = { ...current };
  let frame = 0;
  let lastTime = 0;
  let moved = false;
  let suppressClick = false;
  let interacted = false;
  let lastAngle = Number.NaN;
  let lastZoom = Number.NaN;

  const fittedZoom = (angle: number) => {
    const camera = makeCamera(width, depth, angle, 1);
    return Math.min(1, Math.max(0.03, Math.min(
      (viewport.clientWidth - 20) / camera.width,
      (viewport.clientHeight - 20) / camera.height,
    )));
  };

  const minZoom = (angle: number) => Math.min(0.35, fittedZoom(angle));
  const point = (clientX: number, clientY: number): Point => {
    const rect = viewport.getBoundingClientRect();
    return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 };
  };

  const bounded = (view: View): View => {
    const angle = clamp(view.angle, -35, 35);
    const zoom = clamp(view.zoom, minZoom(angle), maxZoom);
    const camera = makeCamera(width, depth, angle, 1);
    const maxX = Math.max(0, (camera.width * zoom - viewport.clientWidth) / 2 + viewport.clientWidth * 0.22);
    const maxY = Math.max(0, (camera.height * zoom - viewport.clientHeight) / 2 + viewport.clientHeight * 0.22);
    return { angle, zoom, x: clamp(view.x, -maxX, maxX), y: clamp(view.y, -maxY, maxY) };
  };

  const paint = () => {
    viewport.style.setProperty("--e3d-pan-x", `${current.x}px`);
    viewport.style.setProperty("--e3d-pan-y", `${current.y}px`);
    viewport.style.setProperty("--e3d-zoom", String(current.zoom));
    const angle = Math.round(current.angle * 20) / 20;
    const zoom = Math.round(current.zoom * 100) / 100;
    if (angle !== lastAngle || zoom !== lastZoom) {
      lastAngle = angle;
      lastZoom = zoom;
      onView({ angle, zoom });
    }
  };

  const tick = (time: number) => {
    frame = 0;
    const elapsed = lastTime ? clamp(time - lastTime, 1, 50) : 16;
    lastTime = time;
    const alpha = reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed / 58);
    current = {
      x: current.x + (target.x - current.x) * alpha,
      y: current.y + (target.y - current.y) * alpha,
      angle: current.angle + (target.angle - current.angle) * alpha,
      zoom: current.zoom + (target.zoom - current.zoom) * alpha,
    };
    const finished = Math.abs(current.x - target.x) < 0.1 && Math.abs(current.y - target.y) < 0.1 && Math.abs(current.angle - target.angle) < 0.025 && Math.abs(current.zoom - target.zoom) < 0.0005;
    if (finished) current = { ...target };
    paint();
    if (!finished) frame = requestAnimationFrame(tick);
    else lastTime = 0;
  };

  const update = (view: View) => {
    target = bounded(view);
    if (!frame) frame = requestAnimationFrame(tick);
  };

  const stop = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTime = 0;
    target = { ...current };
  };

  const reset = (animate = true) => {
    const next = bounded({ x: 0, y: 0, angle: initialAngle, zoom: fittedZoom(initialAngle) });
    if (animate) update(next);
    else { stop(); current = target = next; paint(); }
  };

  const zoomAt = (factor: number, anchor: Point = { x: 0, y: 0 }, destination = anchor) => {
    const zoom = clamp(target.zoom * factor, minZoom(target.angle), maxZoom);
    const ratio = zoom / target.zoom;
    update({ ...target, zoom, x: destination.x - (anchor.x - target.x) * ratio, y: destination.y - (anchor.y - target.y) * ratio });
  };

  const pan = (x: number, y: number) => update({ ...target, x: target.x + x, y: target.y + y });
  const rotate = (delta: number) => update({ ...target, angle: target.angle + delta });

  const center = (id: number, enlarge = true) => {
    const button = viewport.querySelector<HTMLButtonElement>(`[data-seat-id="${id}"]`);
    if (!button) return;
    stop();
    const rect = button.getBoundingClientRect();
    const p = point(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const zoom = enlarge ? Math.max(current.zoom, 1.05) : current.zoom;
    const ratio = zoom / current.zoom;
    update({ ...current, zoom, x: (current.x - p.x) * ratio, y: (current.y - p.y) * ratio });
  };

  const wheel = (event: WheelEvent) => {
    if (event.ctrlKey || event.metaKey || event.deltaY === 0) return;
    event.preventDefault();
    interacted = true;
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
    zoomAt(Math.exp(-clamp(delta, -240, 240) * 0.0025), point(event.clientX, event.clientY));
  };

  const beginDrag = () => {
    moved = suppressClick = true;
    viewport.dataset.dragging = "true";
    for (const id of pointers.keys()) {
      try { viewport.setPointerCapture(id); } catch {}
    }
  };

  const down = (event: PointerEvent) => {
    if (event.button !== 0 && event.button !== 1 && event.button !== 2) return;
    if (pointers.size === 0) {
      stop();
      moved = suppressClick = false;
    }
    interacted = true;
    const p = point(event.clientX, event.clientY);
    pointers.set(event.pointerId, { ...p, startX: p.x, startY: p.y, rotate: event.button === 2 || event.shiftKey });
    if (event.button !== 0) event.preventDefault();
    if (pointers.size > 1 || event.button !== 0) beginDrag();
  };

  const move = (event: PointerEvent) => {
    const old = pointers.get(event.pointerId);
    if (!old) return;
    if (event.pointerType === "mouse" && event.buttons === 0) { end(event); return; }
    const p = point(event.clientX, event.clientY);
    const other = [...pointers.entries()].find(([id]) => id !== event.pointerId)?.[1];
    pointers.set(event.pointerId, { ...old, ...p });
    if (other && pointers.size === 2) {
      if (!moved) beginDrag();
      const oldDistance = Math.hypot(old.x - other.x, old.y - other.y);
      const newDistance = Math.hypot(p.x - other.x, p.y - other.y);
      if (oldDistance > 4 && newDistance > 4) {
        zoomAt(newDistance / oldDistance, { x: (old.x + other.x) / 2, y: (old.y + other.y) / 2 }, { x: (p.x + other.x) / 2, y: (p.y + other.y) / 2 });
      }
    } else if (pointers.size === 1) {
      const wasMoved = moved;
      if (!moved && Math.hypot(p.x - old.startX, p.y - old.startY) >= 7) beginDrag();
      if (moved) {
        const dx = p.x - (wasMoved ? old.x : old.startX);
        const dy = p.y - (wasMoved ? old.y : old.startY);
        if (old.rotate) rotate(dx * 0.3);
        else pan(dx, dy);
      }
    }
    if (moved && event.cancelable) event.preventDefault();
  };

  function end(event: PointerEvent) {
    const start = pointers.get(event.pointerId);
    if (!start) return;
    const p = point(event.clientX, event.clientY);
    if (event.type === "pointercancel" || Math.hypot(p.x - start.startX, p.y - start.startY) >= 7) suppressClick = true;
    pointers.delete(event.pointerId);
    if (viewport.hasPointerCapture(event.pointerId)) viewport.releasePointerCapture(event.pointerId);
    if (!pointers.size) delete viewport.dataset.dragging;
  }

  const lost = (event: PointerEvent) => {
    if (event.target === viewport && pointers.has(event.pointerId)) end(event);
  };
  const click = (event: MouseEvent) => {
    if (suppressClick && event.detail > 0) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const context = (event: MouseEvent) => event.preventDefault();
  const key = (event: KeyboardEvent) => {
    if (event.target !== viewport || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === "+" || event.key === "=") zoomAt(1.2);
    else if (event.key === "-") zoomAt(1 / 1.2);
    else if (event.key === "Home" || event.key.toLowerCase() === "r") reset();
    else if (event.key === "ArrowLeft" && event.shiftKey) rotate(-10);
    else if (event.key === "ArrowRight" && event.shiftKey) rotate(10);
    else if (event.key === "ArrowLeft") pan(70, 0);
    else if (event.key === "ArrowRight") pan(-70, 0);
    else if (event.key === "ArrowUp") pan(0, 70);
    else if (event.key === "ArrowDown") pan(0, -70);
    else return;
    interacted = true;
    event.preventDefault();
  };
  const focus = (event: FocusEvent) => {
    const el = event.target;
    if (!(el instanceof HTMLButtonElement) || !el.dataset.seatId || !el.matches(":focus-visible")) return;
    const a = viewport.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (b.width < 26 || b.left < a.left + 8 || b.right > a.right - 8 || b.top < a.top + 8 || b.bottom > a.bottom - 8) {
      interacted = true;
      center(Number(el.dataset.seatId));
    }
  };
  const resize = new ResizeObserver(() => {
    if (!interacted) reset(false);
    else update(target);
  });
  const blur = () => {
    if (pointers.size) suppressClick = true;
    for (const id of pointers.keys()) {
      if (viewport.hasPointerCapture(id)) viewport.releasePointerCapture(id);
    }
    pointers.clear();
    delete viewport.dataset.dragging;
  };

  viewport.addEventListener("wheel", wheel, { passive: false });
  viewport.addEventListener("pointerdown", down, true);
  window.addEventListener("pointermove", move, { passive: false });
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
  viewport.addEventListener("lostpointercapture", lost);
  viewport.addEventListener("click", click, true);
  viewport.addEventListener("contextmenu", context);
  viewport.addEventListener("keydown", key);
  viewport.addEventListener("focusin", focus);
  window.addEventListener("blur", blur);
  reset(false);
  resize.observe(viewport);

  return {
    zoom: (factor: number) => { interacted = true; zoomAt(factor); },
    rotate: (delta: number) => { interacted = true; rotate(delta); },
    reset: () => { interacted = false; reset(); },
    center: (id: number) => { interacted = true; center(id); },
    destroy: () => {
      stop();
      blur();
      resize.disconnect();
      viewport.removeEventListener("wheel", wheel);
      viewport.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      viewport.removeEventListener("lostpointercapture", lost);
      viewport.removeEventListener("click", click, true);
      viewport.removeEventListener("contextmenu", context);
      viewport.removeEventListener("keydown", key);
      viewport.removeEventListener("focusin", focus);
      window.removeEventListener("blur", blur);
    },
  };
}
