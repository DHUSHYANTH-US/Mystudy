import { useRef, useState, type TouchEvent } from 'react';
import { Btn } from './ui';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
type Pt = { clientX: number; clientY: number };
const dist = (t: ArrayLike<Pt>) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

/** Zoomable, rotatable notebook photo: buttons, two-finger pinch, and a scroll container for panning. */
export function PhotoViewer({ src }: { src?: string }) {
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const pinch = useRef<{ d: number; z: number } | null>(null);

  if (!src) {
    return <div className="grid h-48 place-items-center rounded-2xl bg-slate-100 text-slate-500">No photo uploaded yet</div>;
  }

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
          src={src}
          alt="Notebook answer"
          draggable={false}
          className="mx-auto block max-w-none select-none"
          style={{ width: '100%', transform: `rotate(${rot}deg) scale(${zoom})`, transformOrigin: 'center center', transition: pinch.current ? 'none' : 'transform .15s ease' }}
        />
      </div>
    </div>
  );
}
