import { useEffect, useRef, useState } from 'react';
import { t } from '../../lib/i18n-core';

type Field = HTMLInputElement | HTMLTextAreaElement;
type Word = { text: string; start: number; end: number };

const isField = (n: unknown): n is Field => n instanceof HTMLTextAreaElement || (n instanceof HTMLInputElement && (n.type === 'text' || n.type === 'search'));

// Tags (<gold>, <hover:show_text:'...'>, &6) aren't words: only the text between them gets a chip.
const words = (value: string): Word[] => {
  const out: Word[] = [];
  for (const m of value.matchAll(/<(?:[^>'"]|'[^']*'|"[^"]*")*>|[&§][0-9a-fk-or]|\s+|[^<\s&§]+|[&§<]/gi)) {
    const s = m[0];
    if (/^\s|^<[\s\S]*>$|^[&§][0-9a-fk-or]$/i.test(s)) continue;
    out.push({ text: s, start: m.index, end: m.index + s.length });
  }
  return out;
};

/**
 * Picking what to format with a finger: the field's words as chips. Tap one word, then another to
 * take everything between them. It sets the field's selection (without opening the keyboard), so
 * the toolbar formats exactly that, as it does with text selected by mouse.
 * It works on the text field of its panel that was touched last (the first one at the start).
 */
export function WordPicker({ note }: { note?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<Field | null>(null);
  const anchor = useRef<number | null>(null);
  const [state, setState] = useState({ value: '', start: 0, end: 0 });

  useEffect(() => {
    const panel = box.current?.closest('.panel, section') ?? document.body;
    const own = box.current?.closest('.mini-toolbar, .code-palette');
    // Not the toolbars' own fields (a hex code, a link to open on click).
    const pickable = (n: unknown): n is Field => isField(n) && !own?.contains(n) && !n.closest('.tr-bar, .mini-toolbar');
    // The text box is usually the textarea; other inputs in the panel are links, names and such.
    field.current = [...panel.querySelectorAll('textarea')].find(pickable) ?? [...panel.querySelectorAll('input')].find(pickable) ?? null;
    const onFocus = (e: Event) => {
      if (pickable(e.target)) field.current = e.target;
    };
    panel.addEventListener('focusin', onFocus);
    // The tools change the text from code too (presets, the toolbar), so it's read again often.
    const id = setInterval(() => {
      const el = field.current;
      if (!el) return;
      const next = { value: el.value, start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 };
      setState((s) => {
        if (s.value !== next.value) anchor.current = null;
        return s.value === next.value && s.start === next.start && s.end === next.end ? s : next;
      });
    }, 250);
    return () => {
      panel.removeEventListener('focusin', onFocus);
      clearInterval(id);
    };
  }, []);

  const select = (start: number, end: number) => {
    const el = field.current;
    if (!el) return;
    el.setSelectionRange(start, end);
    setState({ value: el.value, start, end });
  };

  const list = words(state.value);
  const picked = state.start !== state.end;
  const tap = (i: number) => {
    const a = anchor.current;
    if (a === null || a === i) {
      anchor.current = i;
      select(list[i].start, list[i].end);
    } else {
      anchor.current = null;
      select(list[Math.min(a, i)].start, list[Math.max(a, i)].end);
    }
  };

  return (
    <div ref={box} className="word-pick">
      <p className="note">{note ?? t('Tap a word, then another to pick everything between them. With nothing picked, the whole text is formatted.')}</p>
      {list.length > 0 && (
        <div className="word-chips" role="group" aria-label={t('Words to format')}>
          {list.map((w, i) => (
            <button
              key={`${w.start}-${w.text}`}
              type="button"
              className="word-chip"
              aria-pressed={picked && w.start < state.end && w.end > state.start}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => tap(i)}
            >
              {w.text}
            </button>
          ))}
          {picked && (
            <button
              type="button"
              className="rail-ghost"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                anchor.current = null;
                select(state.value.length, state.value.length);
              }}
            >
              {t('pick nothing')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
