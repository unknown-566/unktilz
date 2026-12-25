import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { isTouch, onTouch } from '../../lib/touch';
import { NumberField, Panel, Segmented, Stat, num } from '../../components/ui';
import { useTheme } from '../../lib/theme';
import { Help } from '../../components/Help';
import { Workbench } from '../../components/Workbench';
import { FLAT_SHAPES, MAX_FLAT, MAX_SOLID, SOLID_SHAPES, buildVolume, is3d, layerGrid, type Fill, type Shape } from './circleShapes';
import type { Layers } from './shapeFaces';
import { t, tx } from '../../lib/i18n-core';

// three.js only loads once a 3D shape is shown.
const Shape3D = lazy(() => import('./Shape3D'));

type View = '3d' | 'layer';
const VIEW_KEY = 'unktilz-shape-view';
const savedView = (): View => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'layer' ? 'layer' : '3d';
  } catch {
    return '3d';
  }
};

// ("shape|": these words mean one shape here, not the QR maker's dot shapes.)
const LABEL: Record<Shape, string> = {
  circle: tx('shape|circle / oval'),
  polygon: tx('shape|polygon'),
  star: tx('shape|star'),
  heart: tx('shape|heart'),
  sphere: tx('shape|sphere'),
  dome: tx('shape|dome'),
  cylinder: tx('shape|cylinder'),
  cone: tx('shape|cone'),
  pyramid: tx('shape|pyramid'),
  torus: tx('shape|torus (donut)'),
  dodecahedron: tx('shape|dodecahedron'),
};

/** A height that suits the shape: a round dome and a classic step pyramid are half as tall as wide. */
const heightFor = (s: Shape, w: number) => (s === 'dome' || s === 'pyramid' ? Math.ceil(w / 2) : s === 'dodecahedron' ? Math.max(1, Math.round((w * 5) / 6)) : w);

const clampInt = (s: string, fallback: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(num(s, fallback))));

export default function CircleGenerator() {
  const [shape, setShape] = useState<Shape>('circle');
  const [fill, setFill] = useState<Fill>('thin');
  const [width, setWidth] = useState('21');
  const [length, setLength] = useState('21');
  const [height, setHeight] = useState('21');
  const [sides, setSides] = useState('6');
  const [points, setPoints] = useState('5');
  const [depth, setDepth] = useState(50);
  const [tube, setTube] = useState('5');
  const [layer, setLayer] = useState(0);
  const [view, setView] = useState<View>(savedView);
  const area = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(560);
  const [theme] = useTheme();

  const solid = is3d(shape);
  // 3D shapes are capped lower: the whole-shape count checks every layer.
  const max = solid ? MAX_SOLID : MAX_FLAT;
  const w = clampInt(width, 21, 1, max);
  const h = clampInt(length, 21, 1, max);
  const tall = clampInt(height, 21, 1, MAX_SOLID);
  const nSides = clampInt(sides, 6, 3, 12);
  const nPoints = clampInt(points, 5, 3, 12);
  const tubeW = clampInt(tube, 5, 1, MAX_SOLID);
  const volume = useMemo(
    () => buildVolume(shape, { w, l: h, h: tall, sides: nSides, points: nPoints, depth, tube: tubeW }),
    [shape, w, h, tall, nSides, nPoints, depth, tubeW],
  );
  const layers = volume.h;
  const layerIdx = Math.min(layer, layers - 1);

  // The blocks of every layer, bottom first (one layer for flat shapes).
  const grids = useMemo(() => Array.from({ length: layers }, (_, y) => layerGrid(volume, fill, y)), [volume, fill, layers]);
  const shapeLayers = useMemo<Layers>(() => ({ w, l: h, grids }), [grids]); // eslint-disable-line react-hooks/exhaustive-deps
  const cells = grids[layerIdx];
  const below = layerIdx > 0 ? grids[layerIdx - 1] : null;
  const total = useMemo(() => grids.reduce((n, g) => n + g.filter(Boolean).length, 0), [grids]);
  const show3d = solid && view === '3d';

  // The mouse wheel over the guide moves through the layers (up = higher), instead of scrolling the page.
  const wheel = useRef({ layers, acc: 0 });
  wheel.current.layers = layers;
  useEffect(() => {
    const el = area.current;
    if (!el || !solid) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const st = wheel.current;
      // Touchpads send many small steps: one layer per ~60 px of scrolling.
      st.acc += e.deltaMode === 1 ? e.deltaY * 40 : e.deltaY;
      const steps = Math.trunc(st.acc / 60) || (Math.abs(e.deltaY) >= 50 ? Math.sign(e.deltaY) : 0);
      if (!steps) return;
      st.acc = 0;
      setLayer((l) => Math.max(0, Math.min(st.layers - 1, Math.min(l, st.layers - 1) - steps)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [solid]);

  // The guide fills its column and stays short enough to fit on screen next to the controls.
  // (Measured on the area around it, which stays visible while the 3D view is shown.)
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxW(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue('--accent').trim();
    const line = css.getPropertyValue('--line').trim();
    const bg = css.getPropertyValue('--bg').trim();
    const fg = css.getPropertyValue('--muted').trim();
    const avail = boxW;
    const room = Math.max(200, Math.min(avail, window.innerHeight - 300));
    const cell = Math.max(2, Math.floor(room / Math.max(w, h)));
    const dpr = window.devicePixelRatio || 1;
    c.width = w * cell * dpr;
    c.height = h * cell * dpr;
    c.style.width = `${w * cell}px`;
    c.style.height = `${h * cell}px`;
    const ctx = c.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w * cell, h * cell);
    for (let z = 0; z < h; z++)
      for (let x = 0; x < w; x++) {
        ctx.fillStyle = cells[z * w + x] ? accent : bg;
        ctx.fillRect(x * cell, z * cell, cell, cell);
      }
    // The layer below, faintly, to see what this one sits on.
    if (below) {
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = accent;
      for (let z = 0; z < h; z++) for (let x = 0; x < w; x++) if (below[z * w + x] && !cells[z * w + x]) ctx.fillRect(x * cell, z * cell, cell, cell);
      ctx.globalAlpha = 1;
    }
    if (cell >= 5) {
      ctx.strokeStyle = line;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x++) {
        ctx.moveTo(x * cell + 0.5, 0);
        ctx.lineTo(x * cell + 0.5, h * cell);
      }
      for (let z = 0; z <= h; z++) {
        ctx.moveTo(0, z * cell + 0.5);
        ctx.lineTo(w * cell, z * cell + 0.5);
      }
      ctx.stroke();
    }
    // Center guides help count from the middle.
    ctx.strokeStyle = fg;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.moveTo((w * cell) / 2, 0);
    ctx.lineTo((w * cell) / 2, h * cell);
    ctx.moveTo(0, (h * cell) / 2);
    ctx.lineTo(w * cell, (h * cell) / 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }, [cells, below, w, h, theme, boxW, show3d]);

  const rowRuns = useMemo(() => {
    // Blocks per row from the top, e.g. "7" or "2 · 3 · 2" for hollow rows.
    const out: string[] = [];
    for (let z = 0; z < h; z++) {
      const runs: number[] = [];
      let run = 0;
      for (let x = 0; x <= w; x++) {
        if (x < w && cells[z * w + x]) run++;
        else if (run) {
          runs.push(run);
          run = 0;
        }
      }
      out.push(runs.join(' · ') || '0');
    }
    return out;
  }, [cells, w, h]);

  const pick = (s: Shape) => {
    setShape(s);
    setLayer(0);
    if (is3d(s)) setHeight(String(heightFor(s, w)));
  };

  const room3d = Math.max(260, Math.min(boxW, (typeof window !== 'undefined' ? window.innerHeight : 800) - 300));
  const pickView = (v: View) => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      /* only a convenience */
    }
  };

  const guide = (
    <Panel
      title={t('guide')}
      actions={
        solid ? (
          <Segmented
            label={t('View')}
            compact
            value={view}
            onChange={pickView}
            options={[
              { value: '3d', label: '3D' },
              { value: 'layer', label: t('layer') },
            ]}
          />
        ) : undefined
      }
    >
      <div className="stats">
        <Stat label={solid ? t('this layer') : t('blocks')} value={cells.filter(Boolean).length} />
        {solid && <Stat label={t('whole shape')} value={total} />}
        <Stat label={t('size')} value={solid ? `${w} × ${h} × ${layers}` : `${w} × ${h}`} />
      </div>
      <div ref={area}>
        <div ref={box} style={{ overflowX: 'auto', display: show3d ? 'none' : undefined }}>
          <canvas ref={canvas} role="img" aria-label={
              solid
                ? t('{shape} guide, layer {layer} of {layers}, {w} by {h} blocks', { shape: t(LABEL[shape]), layer: layerIdx + 1, layers, w, h })
                : t('{shape} guide, {w} by {h} blocks', { shape: t(LABEL[shape]), w, h })
            } style={{ display: 'block', borderRadius: 6 }} />
        </div>
        {show3d && (
          <Suspense fallback={<div style={{ height: room3d }} />}>
            <Shape3D layers={shapeLayers} layer={layerIdx} height={room3d} />
          </Suspense>
        )}
        {/* No mouse wheel on a phone: buttons step through the layers. */}
        {solid && isTouch && (
          <div className="layer-step" role="group" aria-label={t('Layer')}>
            <button type="button" className="btn" aria-label={t('Layer below')} disabled={layerIdx <= 0} onClick={() => setLayer(layerIdx - 1)}>
              ◀
            </button>
            <span className="mono">{t('layer {layer} of {layers}', { layer: layerIdx + 1, layers })}</span>
            <button type="button" className="btn" aria-label={t('Layer above')} disabled={layerIdx >= layers - 1} onClick={() => setLayer(layerIdx + 1)}>
              ▶
            </button>
          </div>
        )}
        {solid && !isTouch && <p className="note">{t('Scroll over the guide to move through the layers ({layer} of {layers}).', { layer: layerIdx + 1, layers })}</p>}
      </div>
    </Panel>
  );

  return (
    <Workbench preview={guide}>
      <section className="panel" aria-label={t('Shape')}>
        <div className="opt-row">
          <span className="opt-label" id="shape-flat">
            {t('Flat')}
          </span>
          <Segmented labelledBy="shape-flat" value={shape} onChange={pick} options={FLAT_SHAPES.map((s) => ({ value: s, label: t(LABEL[s]) }))} />
        </div>
        <div className="opt-row">
          <span style={{ display: 'flex', alignItems: 'center' }}>
            <span className="opt-label" id="shape-3d">
              3D
            </span>
            <Help label={t('3D shapes')} text={onTouch(t('Built layer by layer: the ◀ ▶ buttons under the guide (or the Layer slider) show which blocks go on each layer. Layer 1 is the bottom.'), t('Built layer by layer: scroll over the guide (or use the Layer slider) to see which blocks go on each layer. Layer 1 is the bottom.'))} />
          </span>
          <Segmented labelledBy="shape-3d" value={shape} onChange={pick} options={SOLID_SHAPES.map((s) => ({ value: s, label: t(LABEL[s]) }))} />
        </div>
        <hr className="divider" />
        <div className="opt-row">
          <span style={{ display: 'flex', alignItems: 'center' }}>
            <span className="opt-label" id="fill">
              {t('Fill')}
            </span>
            <Help
              label={t('fill')}
              text={t('Thin: one block wide, blocks only touch at the corners on curves. Thick: no diagonal gaps, so walls are watertight and look solid. Filled: the whole shape, solid. Hollow domes, cones and pyramids have no floor, and a hollow cylinder is an open tube (no lid, no floor).')}
            />
          </span>
          <Segmented
            labelledBy="fill"
            value={fill}
            onChange={setFill}
            options={[
              { value: 'thin', label: t('thin') },
              { value: 'thick', label: t('thick') },
              { value: 'filled', label: t('filled') },
            ]}
          />
        </div>
        <hr className="divider" />
        <div className="fields">
          <NumberField label={shape === 'torus' ? t('Outer width') : t('Width')} value={width} onChange={setWidth} min={1} max={max} />
          <NumberField label={shape === 'torus' ? t('Outer length') : t('Length')} value={length} onChange={setLength} min={1} max={max} />
          {solid && shape !== 'torus' && (
            <NumberField
              label={t('Height')}
              value={height}
              onChange={setHeight}
              min={1}
              max={MAX_SOLID}
              help={
                shape === 'sphere'
                  ? t('Width, length and height the same make a ball; different ones an egg or a lens.')
                  : shape === 'dodecahedron'
                    ? t('For even sides, keep width and length the same and make the height about 5/6 of that, like 21 × 21 × 18.')
                    : undefined
              }
            />
          )}
          {shape === 'torus' && (
            <NumberField label={t('Tube thickness')} value={tube} onChange={setTube} min={1} max={Math.max(1, Math.floor(Math.min(w, h) / 2))} help={t('How thick the ring is, in blocks. It\'s also how tall the donut is.')} />
          )}
          {shape === 'polygon' && <NumberField label={t('Sides')} value={sides} onChange={setSides} min={3} max={12} help={t('3 = triangle, 4 = square, 5 = pentagon, 6 = hexagon, 8 = octagon.')} />}
          {shape === 'star' && <NumberField label={t('Points')} value={points} onChange={setPoints} min={3} max={12} />}
        </div>
        {shape === 'star' && (
          <div className="opt-row">
            <label className="opt-label" htmlFor="depth">
              {t('Point depth')}
              <span className="hint">{depth} %</span>
            </label>
            <div className="range">
              <input id="depth" type="range" min={10} max={90} step={5} value={depth} onChange={(e) => setDepth(Number(e.target.value))} />
            </div>
          </div>
        )}
        {solid && (
          <div className="opt-row">
            <label className="opt-label" htmlFor="layer">
              {t('Layer')}
              <span className="hint">
                {t('{layer} of {layers}, from the bottom', { layer: layerIdx + 1, layers })}
              </span>
            </label>
            <div className="range">
              <input id="layer" type="range" min={0} max={layers - 1} value={layerIdx} onChange={(e) => setLayer(Number(e.target.value))} />
            </div>
          </div>
        )}
      </section>

      <Panel title={t('blocks per row')}>
        <pre className="code" style={{ maxHeight: 320, overflowY: 'auto' }}>
          {rowRuns.map((r, i) => `${String(i + 1).padStart(3)}  ${r}`).join('\n')}
        </pre>
      </Panel>
    </Workbench>
  );
}
