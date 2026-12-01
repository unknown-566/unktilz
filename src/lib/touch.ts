import type { ReactNode } from 'react';
import { isNative } from './platform';

/** A phone or tablet: a finger, no mouse to hover or drag files with, no keyboard shortcuts. */
export const isTouch = isNative || (typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches);

/**
 * Hints that only make sense with a mouse and a keyboard ("Drop a picture here", "or paste one
 * (Ctrl+V)"), in English or Czech. Touch screens leave them out.
 */
export const mouseHint = (text: ReactNode) => typeof text === 'string' && /^(Drop |Přetáhněte )|Ctrl\+/.test(text);
