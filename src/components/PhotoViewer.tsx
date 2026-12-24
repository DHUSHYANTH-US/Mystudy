import { useRef, useState, type TouchEvent } from 'react';
import { Btn } from './ui';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
type Pt = { clientX: number; clientY: number };
const dist = (t: ArrayLike<Pt>) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/**
 * Zoomable, rotatable notebook photo(s).
 * Pass `pages` for a multi-page answer — the mentor can flip through every page.
 */
export function PhotoViewer({ src, pages }: { src?: string; pages?: string[] }) {
  const list = (pages && pages.length ? pages : src ? [src] : []).filter(Boolean);
  const [page, setPage] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const pinch = useRef<{ d: number; z: number } | null>(null);

  if (!list.length) {
    return <div className="grid h-48 place-items-center rounded-2xl bg-slate-100 text-slate-500">No photo uploaded yet</div>;
  }

  const current = list[Math.min(page, list.length - 1)];

  const onStart = (e: TouchEvent) => {
    if (e.touches.length === 2) pinch.current = { d: dist(e.touches), z: zoom };
  };
  const onMove = (e: TouchEvent) => {
    if (e.touches.length === 2 && pinch.current) setZoom(clamp(pinch.current.z * (dist(e.touches) / pinch.current.d), 0.5, 4));
  };
  const onEnd = () => {
    pinch.current = null;
  };

  return (
    <div>
      {list.length > 1 && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-2xl bg-slate-100 p-2">
          <Btn size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
            ← Prev
          </Btn>
          <span className="text-sm font-black text-slate-700">
            Page {Math.min(page, list.length - 1) + 1} / {list.length}
          </span>
          <Btn size="sm" variant="outline" disabled={page >= list.length - 1} onClick={() => setPage((p) => Math.min(list.length - 1, p + 1))}>
            Next →
          </Btn>
        </div>
      )}
      <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
        <Btn size="sm" variant="outline" onClick={() => setZoom((z) => clamp(z - 0.25, 0.5, 4))} aria-label="Zoom out">−</Btn>
        <Btn size="sm" variant="outline" onClick={() => setZoom((z) => clamp(z + 0.25, 0.5, 4))} aria-label="Zoom in">+</Btn>
        <Btn size="sm" variant="outline" onClick={() => setRot((r) => (r + 270) % 360)} aria-label="Rotate left">⟲ Rotate</Btn>
        <Btn size="sm" variant="outline" onClick={() => setRot((r) => (r + 90) % 360)} aria-label="Rotate right">⟳ Rotate</Btn>
        <Btn size="sm" variant="ghost" onClick={() => { setZoom(1); setRot(0); }}>Reset</Btn>
        <span className="text-xs font-semibold text-slate-500">{Math.round(zoom * 100)}%</span>
      </div>
      <div
        className="max-h-[52dvh] overflow-auto rounded-2xl bg-slate-900/90 p-2"
        onTouchStart={onStart}
        onTouchMove={onMove}
        onTouchEnd={onEnd}
        onTouchCancel={onEnd}
      >
        <img
          src={current}
          alt={`Notebook answer page ${page + 1}`}
          draggable={false}
          className="mx-auto block max-w-none select-none"
          style={{ width: '100%', transform: `rotate(${rot}deg) scale(${zoom})`, transformOrigin: 'center center', transition: pinch.current ? 'none' : 'transform .15s ease' }}
        />
      </div>
      {list.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {list.map((p, i) => (
            <button key={p} onClick={() => { setPage(i); setZoom(1); setRot(0); }} className={`shrink-0 overflow-hidden rounded-lg border-2 ${i === page ? 'border-indigo-600' : 'border-transparent'}`}>
              <img src={p} alt={`thumb ${i + 1}`} className="h-16 w-12 object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
