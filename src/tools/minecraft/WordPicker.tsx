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

/** What a field is called on its switch button: its label, aria-label or placeholder. */
const nameOf = (el: Field, i: number) =>
  (el.labels?.[0]?.textContent || el.getAttribute('aria-label') || el.placeholder || '').trim().slice(0, 28) || t('field {n}', { n: i + 1 });

/**
 * Picking what to format with a finger: the field's words as chips. Tap one word, then another to
 * take everything between them. It sets the field's selection (without opening the keyboard), so
 * the toolbar formats exactly that, as it does with text selected by mouse.
 * It works on the text field of its panel that was touched last (the first one at the start); with
 * several fields, buttons above the words switch between them without opening the keyboard.
 */
export function WordPicker({ note }: { note?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<Field | null>(null);
  const anchor = useRef<number | null>(null);
  const [state, setState] = useState({ value: '', start: 0, end: 0 });
  const [fields, setFields] = useState<{ el: Field; name: string }[]>([]);
  const [current, setCurrent] = useState<Field | null>(null);

  useEffect(() => {
    const panel = box.current?.closest('.panel, section') ?? document.body;
    const own = box.current?.closest('.mini-toolbar, .code-palette');
    // Not the toolbars' own fields (a hex code, a link to open on click).
    const pickable = (n: unknown): n is Field => isField(n) && !own?.contains(n) && !n.closest('.tr-bar, .mini-toolbar');
    // The text box is usually the textarea; other inputs in the panel are links, names and such.
    const all = () => [...panel.querySelectorAll('textarea, input')].filter(pickable);
    field.current = [...panel.querySelectorAll('textarea')].find(pickable) ?? all()[0] ?? null;
    const read = () => {
      // The fields come and go (lore lines, pages), so the list is read again too.
      const list = all();
      if (field.current && !field.current.isConnected) field.current = list[0] ?? null;
      setCurrent(field.current);
      setFields((old) => (old.length === list.length && old.every((f, i) => f.el === list[i]) ? old : list.map((el, i) => ({ el, name: nameOf(el, i) }))));
      const el = field.current;
      if (!el) return;
      const next = { value: el.value, start: el.selectionStart ?? 0, end: el.selectionEnd ?? 0 };
      setState((s) => {
        if (s.value !== next.value) anchor.current = null;
        return s.value === next.value && s.start === next.start && s.end === next.end ? s : next;
      });
    };
    const onFocus = (e: Event) => {
      if (pickable(e.target)) field.current = e.target;
      read();
    };
    // Typing shows up right away; the tools also change the text from code (presets, the
    // toolbar), which fires no event, so it's read again now and then as well.
    panel.addEventListener('focusin', onFocus);
    panel.addEventListener('input', read);
    read();
    const id = setInterval(read, 400);
    return () => {
      panel.removeEventListener('focusin', onFocus);
      panel.removeEventListener('input', read);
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
      {fields.length > 1 && (
        <div className="word-fields" role="group" aria-label={t('Text to format')}>
          {fields.map((f) => (
            <button
              key={f.name + fields.indexOf(f)}
              type="button"
              aria-pressed={f.el === current}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                field.current = f.el;
                anchor.current = null;
                // The tools follow the field that got focus last (React's onFocus listens to focusin):
                // tell them without really focusing it, which would open the keyboard.
                f.el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
                setCurrent(f.el);
                setState({ value: f.el.value, start: f.el.selectionStart ?? 0, end: f.el.selectionEnd ?? 0 });
              }}
            >
              {f.name}
            </button>
          ))}
        </div>
      )}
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
