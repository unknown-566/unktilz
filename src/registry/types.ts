import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export type Category = 'minecraft' | 'dev' | 'image' | 'color' | 'audio' | 'video' | 'pdf' | 'text' | 'everyday' | 'calc';

export type OptionValue = string | number | boolean;
export type Opts = Record<string, OptionValue>;

type OptionBase = {
  key: string;
  label: string;
  /** Short muted text next to the label, e.g. a unit. */
  hint?: string;
  /** Explanation shown in a "?" hover box next to the label. */
  help?: string;
  /** Hide the row unless this returns true for the current options. */
  when?: (opts: Opts) => boolean;
};

export type OptionSchema =
  | (OptionBase & { type: 'choice'; choices: { value: string; label: string }[]; default: string })
  /** Any number of the choices at once, kept as their values separated by commas ("" = none). */
  | (OptionBase & { type: 'multi'; choices: { value: string; label: string }[]; default: string })
  | (OptionBase & { type: 'range'; min: number; max: number; step?: number; default: number; unit?: string })
  | (OptionBase & { type: 'number'; min?: number; max?: number; default: number; unit?: string })
  | (OptionBase & { type: 'toggle'; default: boolean })
  | (OptionBase & { type: 'text'; default: string; placeholder?: string; mono?: boolean });

export type Progress = { type: 'progress'; value: number };
export type Result = { type: 'result'; name: string; blob: Blob };
export type RunEvent = Progress | Result;
export type RunContext = { signal: AbortSignal };

export type Tool = {
  slug: string;
  name: string;
  category: Category;
  /** Badge text, e.g. '.ogg ⇄ .mp3'. */
  meta: string;
  /** One or two sentences under the title on the tool page. */
  description: string;
  /** Sort position inside its category. */
  order: number;
  keywords?: string[];
  /**
   * Everything runs locally unless this says otherwise: 'required' when the tool can't work
   * offline (it asks an online service), 'partly' when only some features need the internet.
   */
  online?: 'required' | 'partly';
  /** When the tool came out ('YYYY-MM-DD'): it wears a "new" tag for NEW_DAYS after that. */
  added?: string;
  /** Still being tested: wears a "beta" tag. */
  beta?: boolean;
  /** Needs this computer's own programs (run by start.bat's server): left out of the Android app. */
  desktopOnly?: boolean;
  /** File extensions for file tools, with the dot. */
  accepts?: string[];
  /** All chosen files become one job (merge tools) instead of one job per file. */
  batch?: boolean;
  /** Slug of the opposite direction; powers the swap button. */
  reverse?: string;
  options?: OptionSchema[];
  /**
   * Tools whose result is a picture (or a page): makes the real result for one picked file with the
   * current options, shown above them. `note` says what is shown (e.g. "page 1 of 4"); `bytes`
   * shows the result's file size (when the picture is the whole result).
   */
  preview?: (file: File, opts: Opts) => Promise<{ blob: Blob; note?: string; bytes?: boolean }>;
  /** File tools: runs from the queue. Heavy work is handed to a worker. */
  run?: (input: File[], opts: Opts, ctx: RunContext) => AsyncIterable<RunEvent>;
  /**
   * 'workbench': the tool renders a <Workbench> (editor + sticky preview), so the page goes
   * full width and related tools move below it instead of taking a side column.
   */
  layout?: 'workbench';
  /** The tool page sends its work to the queue itself (as tasks); listed with the file tools in the auto-download setting. */
  queued?: boolean;
  /** Interactive tools: rendered on the tool page. */
  component?: LazyTool;
};

export const defineTool = (tool: Tool): Tool => tool;

/** How long a tool counts as new. */
export const NEW_DAYS = 5;

/** Whether the "new" tag still shows (it goes away by itself NEW_DAYS after `added`). */
export function isNew(tool: Pick<Tool, 'added'>, now = Date.now()) {
  if (!tool.added) return false;
  const [y, m, d] = tool.added.split('-').map(Number);
  // From the start of that day (local time) until NEW_DAYS later.
  const from = new Date(y, m - 1, d).getTime();
  return Number.isFinite(from) && now >= from && now < from + NEW_DAYS * 86_400_000;
}

/** A lazily loaded tool page that can also be fetched ahead of time (e.g. when its card is hovered). */
export type LazyTool = LazyExoticComponent<ComponentType> & { preload: () => Promise<unknown> };

export function lazyTool(load: () => Promise<{ default: ComponentType }>): LazyTool {
  let started: Promise<unknown> | null = null;
  const once = () => (started ??= load());
  return Object.assign(lazy(load), { preload: once });
}
