import { $, h, calmMotion, isNarrow } from '../core/dom.js';
import { GRID, IMAGE, PIXELS_PER_MILE, gridRef } from '../core/atlas.js';
import { routeTo } from '../core/router.js';

const toLatLng = ([x, y]) => [-y, x];
const NEAR = -0.2;
const FAR = -1.1;

/** Widen a line of points into a band, to match the lettering painted along it. */
function ribbon(points, half) {
  const top = [];
  const bottom = [];
  points.forEach((point, index) => {
    const before = points[Math.max(0, index - 1)];
    const after = points[Math.min(points.length - 1, index + 1)];
    const dx = after[0] - before[0];
    const dy = after[1] - before[1];
    const length = Math.hypot(dx, dy) || 1;
    const end = index === 0 ? -half * 0.6 : index === points.length - 1 ? half * 0.6 : 0;
    const x = point[0] + (dx / length) * end;
    const y = point[1] + (dy / length) * end;
    top.push([x - (dy / length) * half, y + (dx / length) * half]);
    bottom.unshift([x + (dy / length) * half, y - (dx / length) * half]);
  });
  return [...top, ...bottom];
}

export function createMap(atlas, card) {
  const container = $('#map');
  const bounds = L.latLngBounds(toLatLng([IMAGE.left, IMAGE.bottom]), toLatLng([IMAGE.right, IMAGE.top]));
  const map = L.map(container, {
    crs: L.CRS.Simple, zoomControl: false, attributionControl: false,
    zoomSnap: 0, zoomDelta: 0.5, wheelPxPerZoomLevel: 110, minZoom: -6, maxZoom: 1.5,
    maxBounds: bounds.pad(0.12), maxBoundsViscosity: 0.8,
    renderer: L.svg({ padding: 0.6 }),
    zoomAnimation: !calmMotion(), fadeAnimation: false, markerZoomAnimation: !calmMotion(), inertia: !calmMotion(),
  });
  container.setAttribute('role', 'region');
  container.setAttribute('aria-label', 'World map');
  container.setAttribute('aria-describedby', 'map-help');

  function fit(animate = false) {
    map.fitBounds(bounds, { animate: animate && !calmMotion(), padding: [6, 6] });
  }

  function limits() {
    map.setMinZoom(-6);
    const whole = map.getBoundsZoom(bounds, false, L.point(12, 12));
    map.setMinZoom(whole);
    return whole;
  }

  // Start close enough to read: the whole world on a wide screen, the High Kingdom on a phone.
  const whole = limits();
  if (isNarrow()) map.setView(toLatLng([1250, 900]), Math.max(whole, -0.9), { animate: false });
  else fit();

  // A light preview first, then the full painting over it.
  const preview = L.imageOverlay('assets/map/aeterno-map-preview.webp', bounds, { className: 'map-image', alt: '' }).addTo(map);
  const painting = L.imageOverlay('assets/map/aeterno-map.webp', bounds, { className: 'map-image', opacity: 0, alt: 'Painted map of Aeterno, showing two continents divided by the Crossing' }).addTo(map);
  painting.once('load', () => { painting.setOpacity(1); setTimeout(() => preview.remove(), calmMotion() ? 0 : 700); });
  L.rectangle(bounds, { className: 'frame', color: '#f5e642', weight: 2, fill: false, interactive: false }).addTo(map);

  const targets = [];
  const shapes = new Map();
  const labels = new Map();
  const pins = new Map();
  let hot = null;
  let open = null;
  let chosenOnMap = false;

  const elementsOf = ({ type, id }) => (type === 'region' ? [shapes.get(id)?.getElement()] : [pins.get(id)?.getElement()]).filter(Boolean);
  const mark = (target, name, on) => target && elementsOf(target).forEach((element) => element.classList.toggle(name, on));
  const heat = (target) => { mark(hot, 'is-hot', false); hot = target; mark(hot, 'is-hot', true); };
  const go = (type, id) => { card.hide(); chosenOnMap = true; location.hash = routeTo({ view: type, id }); };

  const stagePoint = (latlng) => {
    const point = map.latLngToContainerPoint(latlng);
    return { x: point.x + container.offsetLeft, y: point.y + container.offsetTop };
  };

  function wire(layer, type, item, latlng, clearance) {
    const element = layer.getElement();
    const target = { type, id: item.id, element, latlng: L.latLng(latlng) };
    const show = (point) => {
      heat(target);
      card.show(type, item, point ?? stagePoint(target.latlng), { clearance: clearance(), onHide: () => { if (hot === target) heat(null); } });
    };
    element.setAttribute('role', 'button');
    element.setAttribute('tabindex', '-1');
    element.setAttribute('aria-label', `${item.name}, ${type === 'place' ? atlas.kind(item).toLowerCase() : item.type === 'water' ? 'water' : 'region'}`);
    const consider = (event) => { if (event.pointerType === 'mouse' && !event.buttons) card.consider(type, item, event, () => show()); };
    element.addEventListener('pointerenter', consider);
    element.addEventListener('pointermove', consider);
    element.addEventListener('pointerleave', card.hideSoon);
    element.addEventListener('focus', () => { if (element.matches(':focus-visible')) { reveal(target.latlng); show(); } setStop(target); });
    element.addEventListener('blur', card.hideSoon);
    element.addEventListener('keydown', (event) => steer(event, target));
    layer.on('click', () => go(type, item.id));
    targets.push(target);
    return target;
  }

  // Region shapes sit under everything. They light up under the pointer and open on click.
  for (const region of atlas.regions) {
    if (!region.shapes.length) continue;
    const shape = L.polygon(region.shapes.map((ring) => [ring.map(toLatLng)]), { className: 'region', smoothFactor: 0.6, bubblingMouseEvents: true }).addTo(map);
    shape.getElement().setAttribute('aria-hidden', 'true');
    shape.on('mouseover', () => { shape.getElement().classList.add('is-over'); });
    shape.on('mouseout', () => { shape.getElement().classList.remove('is-over'); });
    shape.on('click', (event) => { L.DomEvent.stopPropagation(event); go('region', region.id); });
    shapes.set(region.id, shape);
  }

  // The painted region names are the hover targets for region cards.
  for (const region of atlas.regions) {
    const center = atlas.center(region);
    if (region.overlay) {
      L.marker(toLatLng(center), { interactive: false, keyboard: false, icon: L.divIcon({ className: 'region-name', html: h('span', {}, region.name) }) }).addTo(map);
    }
    const label = L.polygon(ribbon(region.label, region.hh).map(toLatLng), { className: 'region-label', smoothFactor: 0 }).addTo(map);
    label.on('click', (event) => L.DomEvent.stopPropagation(event));
    labels.set(region.id, wire(label, 'region', region, toLatLng(center), () => region.hh * scale()));
  }

  for (const place of atlas.places) {
    const arms = place.sigil && h('img', { class: 'pin-arms', src: atlas.sigil(place), alt: '', width: 34, height: 40, draggable: 'false' });
    if (arms) {
      arms.style.setProperty('--dx', place.shield[0]);
      arms.style.setProperty('--dy', place.shield[1]);
    }
    const holder = h('div', { class: 'pin-body' }, h('span', { class: 'pin-dot' }), arms);
    const classes = ['pin', place.kind === 'capital' && 'is-capital', atlas.isStub(place) && 'is-stub'].filter(Boolean).join(' ');
    const pin = L.marker(toLatLng([place.x, place.y]), { keyboard: false, icon: L.divIcon({ className: classes, iconSize: [30, 30], html: holder }), zIndexOffset: place.kind === 'capital' ? 300 : 0 }).addTo(map);
    pins.set(place.id, pin);
    wire(pin, 'place', place, toLatLng([place.x, place.y]), () => 18);
  }

  // One Tab stop for the whole map; arrow keys move between neighbors.
  function setStop(target) {
    for (const each of targets) each.element.setAttribute('tabindex', each === target ? '0' : '-1');
  }
  setStop(targets.find((target) => target.id === 'caervaryn'));

  function steer(event, from) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); go(from.type, from.id); return; }
    const direction = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    let best = null;
    for (const target of targets) {
      const dx = target.latlng.lng - from.latlng.lng;
      const dy = from.latlng.lat - target.latlng.lat;
      const along = dx * direction[0] + dy * direction[1];
      const across = Math.abs(dx * direction[1] + dy * direction[0]);
      if (along <= 0 || across > along * 1.2) continue;
      const cost = along + across * 2;
      if (!best || cost < best.cost) best = { target, cost };
    }
    best?.target.element.focus();
  }

  const scale = () => map.getZoomScale(map.getZoom(), 0);
  const covered = () => {
    const panel = $('#panel');
    if (panel.hidden) return { right: 0, bottom: 0 };
    return isNarrow() ? { right: 0, bottom: panel.offsetHeight } : { right: panel.offsetWidth, bottom: 0 };
  };

  function reveal(latlng) {
    const { right, bottom } = covered();
    map.panInside(latlng, { paddingTopLeft: [70, 60], paddingBottomRight: [right + 60, bottom + 60], animate: !calmMotion() });
  }

  /** Let the edges of the world slide clear of whatever the panel covers. */
  function makeRoom() {
    const { right, bottom } = covered();
    const smallest = map.getZoomScale(map.getMinZoom(), 0);
    const roomy = bounds.pad(0.12);
    map.options.maxBounds = L.latLngBounds(
      [roomy.getSouth() - bottom / smallest, roomy.getWest()],
      [roomy.getNorth(), roomy.getEast() + right / smallest],
    );
  }

  /** Zoom about the middle of the part of the map that can be seen. */
  function zoomBy(change) {
    const { right, bottom } = covered();
    const size = map.getSize();
    const target = Math.min(map.getMaxZoom(), Math.max(map.getMinZoom(), map.getZoom() + change));
    map.setZoomAround(L.point((size.x - right) / 2, (size.y - bottom) / 2), target);
  }

  function flyTo(latlng, zoom) {
    const { right, bottom } = covered();
    const target = Math.min(map.getMaxZoom(), Math.max(map.getMinZoom(), zoom));
    const middle = map.unproject(map.project(latlng, target).add([right / 2, bottom / 2]), target);
    if (calmMotion()) map.setView(middle, target, { animate: false });
    else map.flyTo(middle, target, { duration: 0.8 });
  }

  const rulerX = $('#ruler-x');
  const rulerY = $('#ruler-y');
  const names = {
    x: Array.from({ length: GRID.columns }, (_, i) => ({ at: GRID.x + GRID.width * (i + 0.5), edge: GRID.x + GRID.width * i, text: h('span', {}, String(i + 1)), tick: h('i') })),
    y: [...GRID.rows].map((row, i) => ({ at: GRID.y + GRID.height * (i + 0.5), edge: GRID.y + GRID.height * i, text: h('span', {}, row), tick: h('i') })),
  };
  rulerX.append(...names.x.flatMap(({ text, tick }) => [tick, text]));
  rulerY.append(...names.y.flatMap(({ text, tick }) => [tick, text]));

  function drawFurniture() {
    for (const { at, edge, text, tick } of names.x) {
      text.style.left = `${map.latLngToContainerPoint([0, at]).x}px`;
      tick.style.left = `${map.latLngToContainerPoint([0, edge]).x}px`;
    }
    for (const { at, edge, text, tick } of names.y) {
      text.style.top = `${map.latLngToContainerPoint([-at, 0]).y}px`;
      tick.style.top = `${map.latLngToContainerPoint([-edge, 0]).y}px`;
    }
  }

  function drawZoom() {
    const zoom = map.getZoom();
    container.classList.toggle('zoom-near', zoom >= NEAR);
    container.classList.toggle('zoom-far', zoom <= FAR);
    container.style.setProperty('--map-scale', scale().toFixed(4));
    const perMile = PIXELS_PER_MILE * scale();
    const miles = [10, 25, 50, 100, 200, 400].find((value) => value * perMile >= 64) ?? 400;
    const bar = $('#scale-bar');
    bar.style.width = `${Math.round(miles * perMile)}px`;
    bar.textContent = `${miles} miles`;
    $('#zoom-in').disabled = zoom >= map.getMaxZoom() - 0.01;
    $('#zoom-out').disabled = zoom <= map.getMinZoom() + 0.01;
  }

  map.on('move zoom viewreset', drawFurniture);
  map.on('zoomend', drawZoom);
  map.on('movestart zoomstart', () => { if (!document.activeElement?.closest?.('#map [role="button"]')?.matches(':focus-visible')) card.quiet(); });
  map.on('mousemove', ({ latlng }) => { $('#readout').textContent = gridRef(latlng.lng, -latlng.lat); });
  map.on('mouseout', () => { $('#readout').textContent = ''; });

  drawFurniture();
  drawZoom();

  new ResizeObserver(() => {
    // The observer also reports once on starting, when nothing has changed.
    if (map.getSize().equals([container.clientWidth, container.clientHeight])) return;
    const atWhole = Math.abs(map.getZoom() - map.getMinZoom()) < 0.02;
    map.invalidateSize({ animate: false });
    limits();
    if (atWhole || map.getZoom() < map.getMinZoom()) fit();
    drawFurniture();
    drawZoom();
  }).observe(container);

  $('#zoom-in').addEventListener('click', () => zoomBy(0.5));
  $('#zoom-out').addEventListener('click', () => zoomBy(-0.5));
  $('#zoom-fit').addEventListener('click', () => fit(true));
  container.classList.add('show-arms');
  const toggle = (id, name) => $(id).addEventListener('click', ({ currentTarget }) => {
    const on = container.classList.toggle(name);
    currentTarget.setAttribute('aria-pressed', String(on));
  });
  toggle('#toggle-arms', 'show-arms');
  toggle('#toggle-borders', 'show-borders');

  return {
    map,
    /** Mark the open entry and bring it into view beside the panel. */
    select(type, item) {
      mark(open, 'is-open', false);
      open = item && { type, id: item.id };
      mark(open, 'is-open', true);
      const near = chosenOnMap;
      chosenOnMap = false;
      if (!item) { map.panInsideBounds(map.options.maxBounds, { animate: !calmMotion() }); return; }
      // Something picked on the map is already in sight, so hold the view still and only slide it clear of the panel.
      if (near) reveal(targets.find((target) => target.type === type && target.id === item.id).latlng);
      else if (type === 'place') flyTo(toLatLng([item.x, item.y]), Math.max(map.getZoom(), 0));
      else flyTo(toLatLng(atlas.center(item)), Math.max(map.getZoom(), -0.8));
    },
    /** Called whenever the panel opens, closes or widens. */
    makeRoom(moved) {
      makeRoom();
      if (!moved && open) reveal(targets.find((target) => target.type === open.type && target.id === open.id).latlng);
    },
    focusTarget(type, id) { targets.find((target) => target.type === type && target.id === id)?.element.focus({ preventScroll: true }); },
  };
}
