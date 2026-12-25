import { useRef, useState, type ReactNode } from 'react';
import { Segmented, Toggle, useCopy } from '../../../components/ui';
import { Help } from '../../../components/Help';
import { HEX_DIGITS, RollingNumber } from '../../../components/bits/RollingNumber';
import { getLang, plural, t } from '../../../lib/i18n-core';
import { useFlash } from '../../../lib/motion';
import { useAutosave } from '../../../lib/saved';
import { apply, bitsOf, firstOperand, fits, flip, formats, group, isShift, parseExpr, places, popcount, read, rewrite, SYMBOL, type ExprError, type Op, type Operand, type Width } from './bits';

type Settings = { expr: string; width: Width; signed: boolean };
const DEFAULTS: Settings = { expr: '0b1011 << 2', width: 8, signed: false };
const WIDTHS: Width[] = [8, 16, 32, 64];

type OpInfo = { op: Op; sym: string; name: string; help: string };
/** Operator buttons under the box, in two groups: what they insert and what they do. */
const COMPARE: OpInfo[] = [
  { op: 'and', sym: '&', name: 'AND', help: t('1 only where both have a 1. Used to keep some bits and clear the rest (a mask).') },
  { op: 'or', sym: '|', name: 'OR', help: t('1 where either has a 1. Used to turn bits on.') },
  { op: 'xor', sym: '^', name: 'XOR', help: t('1 where they differ. Used to flip bits; doing it twice gives the number back.') },
  { op: 'not', sym: '~', name: 'NOT', help: t('Flips every bit of one number.') },
];
const MOVE: OpInfo[] = [
  { op: 'shl', sym: '<<', name: t('shift left'), help: t('Moves every bit left; zeros come in on the right. Each step doubles the number, until it gets too big for the width.') },
  { op: 'sar', sym: '>>', name: t('shift right'), help: t('Moves every bit right; zeros come in on the left. Each step halves the number, rounding down.') },
  { op: 'shr', sym: '>>>', name: t('zero-fill right'), help: t('Moves every bit right; zeros always come in on the left, even for negative numbers. Otherwise the same as >>.') },
  { op: 'rol', sym: 'rol', name: t('rotate left'), help: t('Like a left shift, but the bits that fall off the left come back in on the right. Nothing is lost.') },
  { op: 'ror', sym: 'ror', name: t('rotate right'), help: t('Like a right shift, but the bits that fall off the right come back in on the left. Nothing is lost.') },
];
const OPS = [...COMPARE, ...MOVE];
/** ">>" on signed numbers. */
const SAR_SIGNED = t('Moves every bit right; copies of the first bit come in on the left, so negative numbers stay negative. Each step halves the number, rounding down.');

/** Every example brings the width and sign it makes sense with. */
const EXAMPLES: (Settings & { does: string })[] = [
  { expr: '0xAB & 0x0F', width: 8, signed: false, does: t('keep the lowest 4 bits') },
  { expr: '0b0001 | 0b1000', width: 8, signed: false, does: t('turn a bit on') },
  { expr: '0b1111 & ~0b0100', width: 8, signed: false, does: t('turn a bit off') },
  { expr: '0b1010 ^ 0b0110', width: 8, signed: false, does: t('see which bits differ') },
  { expr: '5 << 3', width: 8, signed: false, does: t('multiply by 8') },
  { expr: '-16 >> 2', width: 8, signed: true, does: t('divide by 4') },
  { expr: '0x80000001 rol 4', width: 32, signed: false, does: t('rotate 32 bits') },
];

function restore(v: Partial<Settings> | null | undefined): Settings {
  const o = { ...DEFAULTS, ...(v ?? {}) };
  return {
    expr: typeof o.expr === 'string' ? o.expr : DEFAULTS.expr,
    width: WIDTHS.includes(o.width) ? o.width : DEFAULTS.width,
    signed: typeof o.signed === 'boolean' ? o.signed : DEFAULTS.signed,
  };
}

/** What happens to a bit in a shift or rotation: pushed out, filled in, or carried around. */
type Mark = 'out' | 'in' | 'round';

export default function Bitwise() {
  const [s, setS] = useState<Settings>(DEFAULTS);
  useAutosave<Settings>('bitwise', s, (v) => setS(restore(v)));
  const set = (patch: Partial<Settings>) => setS((old) => ({ ...old, ...patch }));
  const box = useRef<HTMLInputElement>(null);
  const { width, signed } = s;
  const show = (v: bigint) => group(v.toString(), getLang() === 'cs' ? ' ' : ',');

  const e = parseExpr(s.expr, width);
  const a = e.ok ? e.a : null;
  const b = e.ok ? e.b : null;
  const op = e.ok ? e.op : null;
  const moves = op !== null && isShift(op);
  // Only a rotation comes back to where it started; `by` is how far the bits really go.
  const rotates = op === 'rol' || op === 'ror';
  const by = moves && b ? places(op, b.raw, width) : 0;
  const result = !a ? null : op && b ? apply(op, a.used, moves ? b.raw : b.used, width, signed) : a.used;

  /** An operator button: swaps the operator in the box, or adds it after the first number. */
  const pickOp = (o: Op) => {
    const first = a ?? firstOperand(s.expr, width);
    const whole = first ? s.expr.slice(first.from, first.end) : '0';
    let next: string;
    // A second press on NOT takes it away again.
    if (o === 'not') next = op === 'not' ? first!.text : first?.not ? whole : `~${first?.text ?? '0'}`;
    else {
      const keep = b && (!isShift(o) || (!b.not && b.raw >= 0n && b.raw < BigInt(width)));
      const second = keep ? s.expr.slice(b.from, b.end) : isShift(o) ? '1' : '0xF';
      next = `${whole} ${SYMBOL[o]} ${second}`;
    }
    set({ expr: next });
    // The cursor goes to the end, ready to change the second number.
    requestAnimationFrame(() => {
      box.current?.focus();
      box.current?.setSelectionRange(next.length, next.length);
    });
  };

  /** Clicking a bit of a number: that number is rewritten in the box, in the base it was typed in. */
  const flipIn = (which: Operand, bit: number) => set({ expr: s.expr.slice(0, which.start) + rewrite(which.text, flip(which.value, bit), width, signed) + s.expr.slice(which.end) });

  const error = !e.ok && e.error !== 'empty' ? ERRORS[e.error]() : '';
  const info = OPS.find((x) => x.op === op);

  // Which bits leave the first number, and which are new in the result.
  const left = op === 'shl' || op === 'rol';
  const leaving = (i: number): Mark | undefined => (moves && (left ? i >= width - by : i < by) ? (rotates ? 'round' : 'out') : undefined);
  const coming = (i: number): Mark | undefined => (moves && (left ? i < by : i >= width - by) ? (rotates ? 'round' : 'in') : undefined);

  const help = (x: OpInfo) => (x.op === 'sar' && signed ? SAR_SIGNED : x.help);
  const opButton = (x: OpInfo) => (
    <button key={x.op} type="button" className="bw-op" aria-pressed={op === x.op} title={help(x)} onClick={() => pickOp(x.op)}>
      <span className="bw-sym mono">{x.sym}</span>
      <span className="bw-name">{x.name}</span>
    </button>
  );

  return (
    <div className="bw">
      <section className="panel bw-input" aria-label={t('Expression')}>
        <div className="bw-head">
          <label htmlFor="bw-expr" className="field-label">
            {t('Expression')}
          </label>
          <div className="bw-settings">
            <Segmented label={t('Width')} compact value={String(width)} onChange={(w) => set({ width: Number(w) as Width })} options={WIDTHS.map((w) => ({ value: String(w), label: t('{n} bit', { n: w }) }))} />
            <span className="bw-signed">
              <span className="opt-label" id="bw-s">
                {t('Signed')}
              </span>
              <Help
                label={t('Signed')}
                text={t('Lets the number be negative, like int in most programming languages: 8 bits then go from −128 to 127 instead of 0 to 255. The bits of a number stay the same, only how they’re read changes. It also decides what >> brings in on the left.')}
              />
              <Toggle labelledBy="bw-s" checked={signed} onChange={(v) => set({ signed: v })} />
            </span>
          </div>
        </div>
        <div className="bw-field">
          <input
            id="bw-expr"
            ref={box}
            className="input mono bw-box"
            value={s.expr}
            spellCheck={false}
            autoComplete="off"
            onChange={(ev) => set({ expr: ev.target.value })}
            placeholder="0xFF & 0x0F" // i18n-ignore
            aria-invalid={!!error}
            aria-describedby="bw-hint"
          />
          {!e.ok && error && (
            // A mark under the place of the mistake (the box is monospace, so it lines up).
            <span className="bw-caret mono" aria-hidden="true">
              {' '.repeat(e.at)}^
            </span>
          )}
        </div>
        <p id="bw-hint" className={error ? 'error-text' : 'note'}>
          {error || t('Type a number, an operator and another number. 0x is hex, 0b binary, 0o octal, and ~ before a number flips its bits.')}
        </p>

        <div className="bw-ops">
          <div className="bw-opgroup" role="group" aria-labelledby="bw-g1">
            <span className="bw-cap" id="bw-g1">
              {t('Compare the bits')}
            </span>
            <div className="bw-oprow">{COMPARE.map(opButton)}</div>
          </div>
          <div className="bw-opgroup" role="group" aria-labelledby="bw-g2">
            <span className="bw-cap" id="bw-g2">
              {t('Move the bits')}
            </span>
            <div className="bw-oprow">{MOVE.map(opButton)}</div>
          </div>
        </div>
        <p className="bw-does">
          {info ? (
            <>
              <b>{info.name}</b> {help(info)}
            </>
          ) : (
            t('Pick an operator to see what it does.')
          )}
        </p>

        <div className="bw-examples" role="group" aria-label={t('Examples')}>
          {EXAMPLES.map(({ does, ...x }) => (
            <button key={x.expr} type="button" className="bw-example" onClick={() => setS(x)}>
              <span className="mono">{x.expr}</span>
              <span className="muted">{does}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel bw-sum" aria-label={t('Result')}>
        {a && result !== null ? (
          <>
            <Answer value={result} width={width} signed={signed} show={show} />
            <Notes s={s} a={a} b={b} op={op} result={result} show={show} set={set} />

            <div className={`bw-work w${width}`}>
              <span className="bw-cap bw-work-cap">{t('Bit by bit')}</span>
              {/* A lone NOT starts from the number before its ~; the flipped bits are the result. */}
              <Row value={op === 'not' ? a.value : a.used} typed={op === 'not' ? null : a} sign="" width={width} signed={signed} show={show} mark={leaving} onFlip={(i) => flipIn(a, i)} />
              {b && op && moves && (
                <>
                  <span className="bw-sign mono">{SYMBOL[op]}</span>
                  <span className="bw-shiftby">
                    <b className="mono">{show(b.raw)}</b> {left ? plural(count(b.raw), ['bit to the left', 'bits to the left'], ['bit doleva', 'bity doleva', 'bitů doleva']) : plural(count(b.raw), ['bit to the right', 'bits to the right'], ['bit doprava', 'bity doprava', 'bitů doprava'])}
                    {rotates && b.raw >= BigInt(width) && <span className="muted"> {t('(full turns change nothing, so the same as {n})', { n: by })}</span>}
                  </span>
                  <span />
                </>
              )}
              {b && op && !moves && <Row value={b.used} typed={b} sign={SYMBOL[op]} width={width} signed={signed} show={show} onFlip={(i) => flipIn(b, i)} />}
              {op && (
                <>
                  <span className="bw-line" aria-hidden="true" />
                  <Row value={result} typed={null} sign={op === 'not' ? '~' : '='} width={width} signed={signed} show={show} mark={coming} result />
                </>
              )}
            </div>
            <p className="bw-legend note">
              {moves && !rotates && by > 0 && (
                <>
                  <span className="bw-key out">{t('pushed out')}</span>
                  <span className="bw-key in">{t('filled in')}</span>
                </>
              )}
              {rotates && by > 0 && <span className="bw-key round">{t('comes back in on the other side')}</span>}
              <span>{t('Click a bit to flip it; the expression changes too. Click a value to copy it.')}</span>
            </p>
          </>
        ) : (
          <p className="empty">{error ? t('Fix the expression above to see the result.') : t('Type an expression above, like 0xFF & 0x0F or 5 << 2.')}</p>
        )}
      </section>
    </div>
  );
}

/** For picking the word form only: past a thousand they're all the same. */
const count = (n: bigint) => (n > 1000n ? 1000 : Number(n));

const ERRORS: Record<Exclude<ExprError, 'empty'>, () => string> = {
  number: () => t('A number is expected here. Use digits, or 0x… for hex, 0b… for binary, 0o… for octal.'),
  digit: () => t('This doesn’t belong in the number. Whole numbers only: 0–9, hex (0x) also A–F, binary (0b) only 0 and 1, octal (0o) 0–7.'),
  operator: () => t('An operator is expected here: & | ^ << >> >>> rol ror (or and, or, xor…).'),
  missing: () => t('A second number is missing after the operator.'),
  extra: () => t('There’s something extra at the end. One operator at a time.'),
  amount: () => t('Bits can only move by 0 or more places. To go the other way, use the opposite shift.'),
};

/** Everything about the result that could surprise, with a button where one setting fixes it. */
function Notes({ s, a, b, op, result, show, set }: { s: Settings; a: Operand; b: Operand | null; op: Op | null; result: bigint; show: (v: bigint) => string; set: (p: Partial<Settings>) => void }) {
  const { width, signed } = s;
  const moves = op !== null && isShift(op);
  const rotates = op === 'rol' || op === 'ror';
  const numbers = b && !moves ? [a, b] : [a];
  const notes: { text: string; fix?: { label: string; patch: Partial<Settings> } }[] = [];
  const widen = (ok: (w: Width) => boolean) => {
    const w = WIDTHS.find((x) => x > width && ok(x));
    return w && { label: t('Use {n} bits', { n: w }), patch: { width: w } };
  };

  const big = numbers.find((x) => !fits(x, width, signed));
  const negative = signed ? undefined : numbers.find((x) => x.raw < 0n);
  if (big) notes.push({ text: t('{x} doesn’t fit in {w} bits, so only its lowest {w} bits are used: {y}.', { x: big.text, w: width, y: show(read(big.value, width, signed)) }), fix: widen((w) => numbers.every((x) => fits(x, w, signed))) });
  else if (negative) notes.push({ text: t('Signed is off, so {x} is read as {y} (the same bits).', { x: negative.text, y: show(negative.value) }), fix: { label: t('Turn on Signed'), patch: { signed: true } } });

  if (moves && b && !rotates && b.raw >= BigInt(width)) {
    notes.push({ text: t('That moves every bit out of the {w} bits. Don’t rely on it in code: C doesn’t define the result, and Java, C# and JavaScript wrap the amount around instead.', { w: width }) });
  } else if (op === 'shl' && b) {
    const full = read(a.used, width, signed) << b.raw;
    if (full !== read(result, width, signed)) {
      // Only offered when the wider number starts from the same value.
      const same = (w: Width) => read(BigInt.asUintN(w, a.not ? ~a.raw : a.raw), w, signed) === read(a.used, width, signed);
      notes.push({ text: t('The full answer is {x}, which doesn’t fit in {w} bits, so the bits on the left are cut off.', { x: show(full), w: width }), fix: widen((w) => same(w) && read(BigInt.asUintN(w, full), w, signed) === full) });
    }
  } else if (op === 'shr' && b && b.raw > 0n && read(a.used, width, signed) < 0n) {
    notes.push({ text: t('{x} is negative, so >>> doesn’t halve it: it moves the bits as if the number were {y}. Use >> to divide.', { x: show(read(a.used, width, signed)), y: show(a.used) }) });
  } else if ((op === 'sar' || op === 'shr') && b) {
    const lost = popcount(a.used & ((1n << b.raw) - 1n));
    if (lost)
      notes.push({
        text: plural(lost, ['{n} one-bit was pushed out on the right, so the answer is rounded down.', '{n} one-bits were pushed out on the right, so the answer is rounded down.'], ['Vpravo vypadla {n} jednička, proto je výsledek zaokrouhlený dolů.', 'Vpravo vypadly {n} jedničky, proto je výsledek zaokrouhlený dolů.', 'Vpravo vypadlo {n} jedniček, proto je výsledek zaokrouhlený dolů.']),
      });
  }
  if (!notes.length) return null;
  return (
    <ul className="bw-notes">
      {notes.map((n) => (
        <li key={n.text}>
          <span>{n.text}</span>
          {n.fix && (
            <button type="button" className="bw-fix" onClick={() => set(n.fix!.patch)}>
              {n.fix.label}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** The result, large, and the same bits written in the other ways. */
function Answer({ value, width, signed, show }: { value: bigint; width: Width; signed: boolean; show: (v: bigint) => string }) {
  const f = formats(value, width);
  const main = read(value, width, signed);
  const other = read(value, width, !signed);
  const flash = useFlash(value);
  return (
    <div className="bw-answer">
      <div className="bw-form bw-main">
        <span className="bw-cap">{signed ? t('Result, signed') : t('Result')}</span>
        <Copyable text={main.toString()} className={`mono ${flash}`}>
          <RollingNumber value={show(main)} />
        </Copyable>
      </div>
      <div className="bw-form">
        <span className="bw-cap">{t('base|hex')}</span>
        <Copyable text={f.hex} className="mono">
          <RollingNumber value={f.hex} digits={HEX_DIGITS} />
        </Copyable>
      </div>
      <div className="bw-form">
        <span className="bw-cap">{t('base|octal')}</span>
        <Copyable text={f.oct} className="mono">
          {f.oct}
        </Copyable>
      </div>
      {other !== main && (
        <div className="bw-form">
          <span className="bw-cap">{signed ? t('read as unsigned') : t('read as signed')}</span>
          <Copyable text={other.toString()} className="mono">
            {show(other)}
          </Copyable>
        </div>
      )}
      <div className="bw-form bw-bin">
        <span className="bw-cap">{t('base|binary')}</span>
        <Copyable text={f.bin} className="mono">
          {f.binGrouped}
        </Copyable>
      </div>
    </div>
  );
}

/** Bits in bytes, four bytes to a line at most (two when it's narrow), each with its bit numbers. */
function Bits({ value, width, mark, onFlip }: { value: bigint; width: Width; mark?: (bit: number) => Mark | undefined; onFlip?: (bit: number) => void }) {
  const all = bitsOf(value, width);
  return (
    <span className="bw-bits mono" role="group" aria-label={t('Bits')}>
      {Array.from({ length: width / 8 }, (_, n) => {
        const top = width - 1 - n * 8;
        return (
          <span key={n} className="bw-byte">
            <span className="bw-ix" aria-hidden="true">
              <span>{top}</span>
              <span>{top - 7}</span>
            </span>
            {all.slice(n * 8, n * 8 + 8).map((bit, i) => {
              const index = top - i;
              const cls = `bw-d ${bit ? 'one' : ''} ${mark?.(index) ?? ''}`;
              // Keyed by the bit's value, so a change mounts a new face and plays the flip.
              const face = (
                <span key={bit} className="bw-face">
                  {bit}
                </span>
              );
              return onFlip ? (
                <button key={i} type="button" className={`${cls} bw-flip`} aria-pressed={!!bit} aria-label={t('Bit {i}', { i: index })} title={t('Bit {i}, worth {v}', { i: index, v: (1n << BigInt(index)).toString() })} onClick={() => onFlip(index)}>
                  {face}
                </button>
              ) : (
                <span key={i} className={cls}>
                  {face}
                </span>
              );
            })}
          </span>
        );
      })}
    </span>
  );
}

/** A value that copies itself when clicked; "copied" floats over it, so nothing moves. */
function Copyable({ text, className = '', children }: { text: string; className?: string; children: ReactNode }) {
  const { copied, copy } = useCopy();
  return (
    <button type="button" className={`bw-copy ${className}`} title={t('Click to copy')} onClick={() => copy(text)}>
      {children}
      <span className={`bw-copied${copied ? ' on' : ''}`} aria-live="polite">
        {copied ? t('copied') : ''}
      </span>
    </button>
  );
}

/** One line of the working: operator, bits, value. A number typed with ~ is shown flipped, and says so. */
function Row({ sign, value, typed, width, signed, show, mark, onFlip, result }: { sign: string; value: bigint; typed: Operand | null; width: Width; signed: boolean; show: (v: bigint) => string; mark?: (bit: number) => Mark | undefined; onFlip?: (bit: number) => void; result?: boolean }) {
  const f = formats(value, width);
  const dec = read(value, width, signed);
  return (
    <>
      <span className="bw-sign mono">{sign}</span>
      <span className={result ? 'bw-res' : undefined}>
        <Bits value={value} width={width} mark={mark} onFlip={onFlip} />
      </span>
      <span className={`bw-val mono${result ? ' bw-res' : ''}`}>
        <Copyable text={dec.toString()}>{show(dec)}</Copyable>
        <span className="bw-sub">
          <Copyable text={f.hex}>{f.hex}</Copyable>
          {typed?.not && <span className="muted">= ~{typed.text}</span>}
        </span>
      </span>
    </>
  );
}
