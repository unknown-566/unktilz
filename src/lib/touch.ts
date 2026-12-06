import type { ReactNode } from 'react';
import { isNative } from './platform';

/** A phone or tablet: a finger, no mouse to hover or drag files with, no keyboard shortcuts. */
export const isTouch = isNative || (typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches);

/**
 * Hints that only make sense with a mouse and a keyboard ("Drop a picture here", "or paste one
 * (Ctrl+V)"), in English or Czech. Touch screens leave them out.
 */
export const mouseHint = (text: ReactNode) => typeof text === 'string' && /^(Drop |Přetáhněte )|Ctrl\+/.test(text);

/** The text for a finger or the one for a mouse and keyboard: `onTouch(t('Tap…'), t('Click…'))`. */
export const onTouch = <T,>(touch: T, mouse: T): T => (isTouch ? touch : mouse);

/**
 * For fields whose text must stay exactly as typed (seeds, codes, keys, addresses, names): no
 * capital letter at the start, no autocorrect, no spell check. Spread it on the <input>.
 */
export const codeInput = { autoCapitalize: 'off', autoCorrect: 'off', spellCheck: false, autoComplete: 'off' } as const;

/**
 * A whole number that may be negative (coordinates). Phone number keyboards often have no minus
 * key, so these get the text keyboard with a number pattern instead of type="number".
 */
export const signedInput = { type: 'text', inputMode: 'text', pattern: '-?[0-9]*', ...codeInput } as const;

/** Focus right away on a computer; on a phone that would cover the page with the keyboard. */
export const autoFocusOnDesktop = !isTouch;

/** A phone-sized screen (the same width as the phone layout in styles.css), checked when called. */
export const isPhoneWidth = () => typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches;
