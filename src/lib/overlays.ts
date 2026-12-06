import { useEffect, useRef } from 'react';

/**
 * What's open on top of the page (search, the queue drawer, the preview sheet, a menu), newest
 * last. The phone's Back button closes the newest one before it goes back a page (NativeHost).
 */
const stack: { close: () => void }[] = [];

/** Closes the newest open layer; false when nothing was open. */
export function closeTopOverlay(): boolean {
  const top = stack.pop();
  if (!top) return false;
  top.close();
  return true;
}

/** While `open`, this layer is on the stack, and Back calls `close`. */
export function useOverlay(open: boolean, close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!open) return;
    const entry = { close: () => latest.current() };
    stack.push(entry);
    return () => {
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [open]);
}
