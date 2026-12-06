import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { t } from '../lib/i18n-core';
import { useOverlay } from '../lib/overlays';

const phoneQuery = '(max-width: 700px)';
const usePhone = () =>
  useSyncExternalStore(
    (l) => {
      const m = matchMedia(phoneQuery);
      m.addEventListener('change', l);
      return () => m.removeEventListener('change', l);
    },
    () => matchMedia(phoneQuery).matches,
    () => false,
  );

/** False while the preview is tucked away in the closed sheet: animations and 3D can pause then. */
const ShownContext = createContext(true);
export const usePreviewShown = () => useContext(ShownContext);
/** Closes the phone's preview sheet (does nothing elsewhere): for previews you pick things in. */
const CloseContext = createContext<() => void>(() => {});
export const useCloseSheet = () => useContext(CloseContext);

/**
 * Editor on the left, preview (and output) on the right in a column that stays on screen while the editor scrolls.
 * On a phone the preview is a sheet at the bottom of the screen: swipe its bar up (or tap it) to see it.
 * - `peek`: a short result shown on the closed bar ("1 234 words", "✓ valid JSON").
 * - `action`: the main button (copy, download), on the bar too, so it works without opening the sheet.
 * - `openWhen`: the sheet opens by itself the first time this becomes true (the first result).
 * - `sheet={false}` keeps the preview in the page instead, for tools whose "preview" is where you work.
 */
export function Workbench({
  preview,
  output,
  children,
  sheet = true,
  peek,
  action,
  openWhen,
}: {
  preview: ReactNode;
  output?: ReactNode;
  children: ReactNode;
  sheet?: boolean;
  peek?: ReactNode;
  action?: ReactNode;
  openWhen?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const phone = usePhone();
  const side = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; dy: number; id: number } | null>(null);
  const opened = useRef(false);
  const isSheet = sheet && phone;

  useEffect(() => {
    if (!openWhen || opened.current) return;
    opened.current = true;
    if (isSheet) setOpen(true);
  }, [openWhen, isSheet]);
  useOverlay(isSheet && open, () => setOpen(false));

  const setShift = (px: number | null) => {
    const el = side.current;
    if (!el) return;
    el.style.transition = px === null ? '' : 'none';
    el.style.translate = px === null ? '' : `0 ${px}px`;
  };

  return (
    <div className="workbench">
      <div className="wb-main">{children}</div>
      {/* Tapping beside the open sheet closes it (phones only: styles). */}
      {sheet && open && <div className="wb-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />}
      <div ref={side} className={`wb-side${sheet ? ' wb-sheet' : ''}${open ? ' open' : ''}`}>
        {sheet && (
          <div
            className="wb-handle"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('.wb-action')) return;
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
            <div className="wb-bar">
              {/* The bar itself toggles (the swipe above does the same); a real button for screen readers and keyboards. */}
              <button type="button" className="wb-toggle" aria-expanded={open} onClick={(e) => e.detail === 0 && setOpen(!open)}>
                <span className="wb-title">{open ? t('hide the preview') : t('preview')}</span>
                {peek != null && !open && <span className="wb-peek">{peek}</span>}
              </button>
              {action && <div className="wb-action">{action}</div>}
            </div>
          </div>
        )}
        <div className="wb-sheet-body">
          <ShownContext.Provider value={!isSheet || open}>
            <CloseContext.Provider value={() => setOpen(false)}>
              <div className="wb-preview">{preview}</div>
              {output && <div className="wb-output">{output}</div>}
            </CloseContext.Provider>
          </ShownContext.Provider>
        </div>
      </div>
    </div>
  );
}
