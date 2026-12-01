import { useRef, useState, type ReactNode } from 'react';
import { t } from '../lib/i18n-core';

/**
 * Editor on the left, preview (and output) on the right in a column that stays on screen while the editor scrolls.
 * On a phone the preview is a sheet at the bottom of the screen: swipe its bar up (or tap it) to see it.
 * `sheet={false}` keeps it in the page instead, for tools whose "preview" is where you work.
 */
export function Workbench({ preview, output, children, sheet = true }: { preview: ReactNode; output?: ReactNode; children: ReactNode; sheet?: boolean }) {
  const [open, setOpen] = useState(false);
  const side = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; id: number } | null>(null);

  const setShift = (px: number | null) => {
    const el = side.current;
    if (!el) return;
    el.style.transition = px === null ? '' : 'none';
    el.style.translate = px === null ? '' : `0 ${px}px`;
  };

  return (
    <div className="workbench">
      <div className="wb-main">{children}</div>
      <div ref={side} className={`wb-side${sheet ? ' wb-sheet' : ''}${open ? ' open' : ''}`}>
        {sheet && (
          <button
            type="button"
            className="wb-handle"
            aria-expanded={open}
            onPointerDown={(e) => {
              drag.current = { y: e.clientY, dy: 0, id: e.pointerId };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || d.id !== e.pointerId) return;
              d.dy = e.clientY - d.y;
              // Follows the finger: up from closed, down from open.
              if (Math.abs(d.dy) > 6) setShift(open ? Math.max(0, d.dy) : Math.min(0, d.dy));
            }}
            onPointerUp={() => {
              const d = drag.current;
              drag.current = null;
              setShift(null);
              if (!d) return;
              if (Math.abs(d.dy) <= 6) setOpen(!open);
              else if (d.dy < -40) setOpen(true);
              else if (d.dy > 40) setOpen(false);
            }}
            onPointerCancel={() => {
              drag.current = null;
              setShift(null);
            }}
          >
            <span className="wb-grip" aria-hidden="true" />
            <span>{open ? t('hide the preview') : t('preview')}</span>
          </button>
        )}
        <div className="wb-sheet-body">
          <div className="wb-preview">{preview}</div>
          {output && <div className="wb-output">{output}</div>}
        </div>
      </div>
    </div>
  );
}
