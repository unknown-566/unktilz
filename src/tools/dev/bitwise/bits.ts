// i18n-ignore-file: error codes, not texts
// Bitwise maths on BigInt, so 64-bit values stay exact. Values are kept as unsigned bit patterns of
// the chosen width; "signed" only changes how the pattern is read (two's complement).

export type Width = 8 | 16 | 32 | 64;
export type Op = 'and' | 'or' | 'xor' | 'not' | 'nand' | 'nor' | 'shl' | 'sar' | 'shr' | 'rol' | 'ror';

export const SHIFTS: Op[] = ['shl', 'sar', 'shr', 'rol', 'ror'];
export const isShift = (op: Op) => SHIFTS.includes(op);

export const SYMBOL: Record<Op, string> = {
  and: '&',
  or: '|',
  xor: '^',
  not: '~',
  nand: '~&',
  nor: '~|',
  shl: '<<',
  sar: '>>',
  shr: '>>>',
  rol: 'rol',
  ror: 'ror',
};

/**
 * Works out `a op b` on bit patterns of `width` bits. For shifts and rotations `b` is the plain
 * number of places, however big. ">>" does what C, C# and Rust do: it copies the sign bit in for
 * signed numbers and brings in zeros for unsigned ones.
 */
export function apply(op: Op, a: bigint, b: bigint, width: Width, signed: boolean): bigint {
  const u = (x: bigint) => BigInt.asUintN(width, x);
  const w = BigInt(width);
  switch (op) {
    case 'and':
      return a & b;
    case 'or':
      return a | b;
    case 'xor':
      return a ^ b;
    case 'not':
      return u(~a);
    case 'nand':
      return u(~(a & b));
    case 'nor':
      return u(~(a | b));
    case 'shl':
      return u(a << BigInt(places(op, b, width)));
    case 'sar':
      return u((signed ? BigInt.asIntN(width, a) : a) >> BigInt(places(op, b, width)));
    case 'shr':
      return a >> BigInt(places(op, b, width));
    case 'rol': {
      const k = BigInt(places(op, b, width));
      return u((a << k) | (a >> (w - k)));
    }
    case 'ror': {
      const k = BigInt(places(op, b, width));
      return u((a >> k) | (a << (w - k)));
    }
  }
}

/** How far the bits really move: a shift has nothing left after `width` places, a rotation starts over. */
export const places = (op: Op, amount: bigint, width: Width) =>
  op === 'rol' || op === 'ror' ? Number(amount % BigInt(width)) : amount > BigInt(width) ? width : Number(amount);

/** The pattern as the number it stands for. */
export const read = (v: bigint, width: Width, signed: boolean) => (signed ? BigInt.asIntN(width, v) : v);

export function popcount(x: bigint) {
  let n = 0;
  for (let v = x; v > 0n; v >>= 1n) if (v & 1n) n++;
  return n;
}

/** Bits from the highest (left) to bit 0 (right). */
export const bitsOf = (v: bigint, width: Width) => Array.from({ length: width }, (_, i) => Number((v >> BigInt(width - 1 - i)) & 1n));

export const flip = (v: bigint, bit: number) => v ^ (1n << BigInt(bit));

/** The pattern written out: signed or unsigned decimal, and padded hex, binary and octal. */
export function formats(v: bigint, width: Width) {
  const hex = v.toString(16).toUpperCase().padStart(width / 4, '0');
  const bin = v.toString(2).padStart(width, '0');
  return {
    unsigned: v.toString(),
    signed: BigInt.asIntN(width, v).toString(),
    hex: `0x${hex}`,
    bin: `0b${bin}`,
    binGrouped: bin.replace(/(.{4})(?=.)/g, '$1 '),
    oct: `0o${v.toString(8)}`,
  };
}

/** Thousands separators for a decimal string (any length; BigInt can't use toLocaleString everywhere). */
export function group(dec: string, sep: string) {
  const neg = dec.startsWith('-');
  const d = neg ? dec.slice(1) : dec;
  return (neg ? '−' : '') + d.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** A number typed in the expression, with where it is (to write a flipped bit back in place). */
export type Operand = {
  /** The number as typed, without a ~ before it. */
  text: string;
  start: number;
  end: number;
  /** Where the operand starts with its ~, and whether it has one. */
  from: number;
  not: boolean;
  /** The number itself, before it's cut to the width. */
  raw: bigint;
  /** Its bits, and the bits after the ~ (the same without one). */
  value: bigint;
  used: bigint;
};

export type ExprError = 'empty' | 'number' | 'digit' | 'operator' | 'missing' | 'extra' | 'amount';
export type Expr = { ok: true; a: Operand; op: Op | null; b: Operand | null } | { ok: false; error: ExprError; at: number };

const WORDS: Record<string, Op> = { and: 'and', or: 'or', xor: 'xor', nand: 'nand', nor: 'nor', shl: 'shl', sar: 'sar', shr: 'shr', rol: 'rol', ror: 'ror' };
// Longest first, so ">>>" isn't read as ">>" and ">".
const SYMBOLS: [string, Op][] = [
  ['>>>', 'shr'],
  ['<<', 'shl'],
  ['>>', 'sar'],
  ['~&', 'nand'],
  ['~|', 'nor'],
  ['&', 'and'],
  ['|', 'or'],
  ['^', 'xor'],
];
const NUM = /^-?(0x[0-9a-f_']+|0b[01_']+|0o[0-7_']+|\d[\d_']*)/i;

const isDecimal = (text: string) => !/^-?0[xbo]/i.test(text);

/**
 * Whether a typed number fits in the width. Hex, binary and octal spell out the bits, so 0xFF fits
 * in 8 bits even when it's read as −1; decimal has to be in the range of the numbers.
 */
export function fits(o: Operand, width: Width, signed: boolean) {
  const half = 1n << BigInt(width - 1);
  return o.raw >= -half && o.raw < (signed && isDecimal(o.text) ? half : half * 2n);
}

type Step<T> = { ok: true; got: T; end: number } | { ok: false; error: ExprError; at: number };

const skip = (text: string, i: number) => {
  while (i < text.length && /\s/.test(text[i])) i++;
  return i;
};

function readOperand(text: string, at: number, width: Width): Step<Operand> {
  let i = skip(text, at);
  const from = i;
  let not = false;
  for (;;) {
    const m = /^(~|not\b)\s*/i.exec(text.slice(i));
    if (!m) break;
    not = !not;
    i += m[0].length;
  }
  const m = NUM.exec(text.slice(i));
  if (!m) return { ok: false, error: 'number', at: i };
  const start = i;
  const end = i + m[0].length;
  const digits = m[0].replace(/[-_']/g, '');
  // A letter, digit or point stuck to the number ("0b12", "0xFG", "1.5"), unless an operator starts there.
  const word = /^[a-z]+/i.exec(text.slice(end));
  if (/^0[xbo]$/i.test(digits) || (/^[a-z0-9.,]/i.test(text.slice(end)) && !(word && WORDS[word[0].toLowerCase()]))) return { ok: false, error: 'digit', at: end };
  const raw = m[0].startsWith('-') ? -BigInt(digits) : BigInt(digits);
  const value = BigInt.asUintN(width, raw);
  return { ok: true, got: { text: m[0], start, end, from, not, raw, value, used: not ? BigInt.asUintN(width, ~value) : value }, end };
}

/**
 * Reads one expression: a number ("42"), NOT of a number ("~42", "not 42") or two numbers with an
 * operator between them ("0xFF & 0x0F", "5 & ~1", "1 << 3", "5 rol 2"). On a mistake, `at` is where it is.
 */
export function parseExpr(typed: string, width: Width): Expr {
  // A minus copied from a text is as good as one from the keyboard.
  const text = typed.replace(/−/g, '-');
  if (!text.trim()) return { ok: false, error: 'empty', at: 0 };
  const a = readOperand(text, 0, width);
  if (!a.ok) return a;
  let i = skip(text, a.end);
  if (i >= text.length) return { ok: true, a: a.got, op: a.got.not ? 'not' : null, b: null };

  const rest = text.slice(i);
  const sym = SYMBOLS.find(([x]) => rest.startsWith(x));
  const word = /^[a-z]+/i.exec(rest)?.[0] ?? '';
  const op = sym ? sym[1] : WORDS[word.toLowerCase()];
  if (!op) return { ok: false, error: 'operator', at: i };
  i = skip(text, i + (sym ? sym[0].length : word.length));
  if (i >= text.length) return { ok: false, error: 'missing', at: i };

  const b = readOperand(text, i, width);
  if (!b.ok) return b;
  i = skip(text, b.end);
  if (i < text.length) return { ok: false, error: 'extra', at: i };
  if (isShift(op) && (b.got.not || b.got.raw < 0n)) return { ok: false, error: 'amount', at: b.got.from };
  return { ok: true, a: a.got, op, b: b.got };
}

/** The first number of a text that may be unfinished ("5 &"), with its ~, or null. */
export function firstOperand(typed: string, width: Width) {
  const a = readOperand(typed.replace(/−/g, '-'), 0, width);
  return a.ok ? a.got : null;
}

/** The number written in the same base it was typed in, with at least as many digits. */
export function rewrite(was: string, v: bigint, width: Width, signed: boolean) {
  const w = was.toLowerCase().replace(/[-_']/g, '');
  const digits = (base: number) => v.toString(base).toUpperCase().padStart(w.length - 2, '0');
  if (w.startsWith('0x')) return `0x${digits(16)}`;
  if (w.startsWith('0b')) return `0b${digits(2)}`;
  if (w.startsWith('0o')) return `0o${digits(8)}`;
  return read(v, width, signed).toString();
}
