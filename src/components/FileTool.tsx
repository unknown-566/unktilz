import { Fragment, useEffect, useId, useRef, useState, type DragEvent } from 'react';
import { acceptsFile, defaultOpts, type Opts, type Tool } from '../registry';
import type { OptionSchema } from '../registry/types';
import { statusText, useQueue, type Job } from '../queue/store';
import { useStaging } from '../queue/staging';
import { getOutputs } from '../queue/blobs';
import { downloadJob, formatBytes, shareJob } from '../queue/download';
import { Panel, Segmented, Toggle } from './ui';
import { CopyIcon, DownloadIcon, ShareIcon } from './icons';
import { DropZone } from './DropZone';
import { copyPicture, endOutputDrag, isPictureJob, prepareOutputs, startOutputDrag } from '../queue/dragFiles';
import { Help } from './Help';
import { ResultPreview } from './ResultPreview';
import { prefersReducedMotion } from '../lib/theme';
import { useLocation } from 'react-router-dom';
import { plural, t } from '../lib/i18n-core';
import { isNative } from '../lib/platform';
import { codeInput } from '../lib/touch';

/**
 * A number option you can empty while typing: the text is kept as typed and the number goes out
 * only when it is one (an empty field becomes the smallest value when you leave it).
 */
function NumberOpt({ opt, value, set, labelledBy }: { opt: Extract<OptionSchema, { type: 'number' }>; value: number; set: (v: number) => void; labelledBy: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => {
    if (Number(text) !== value) setText(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <input
      className="input input-num"
      type="number"
      inputMode="numeric"
      enterKeyHint="done"
      aria-labelledby={labelledBy}
      min={opt.min}
      max={opt.max}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value.trim() !== '' && Number.isFinite(Number(e.target.value))) set(Number(e.target.value));
      }}
      onBlur={() => {
        if (text.trim() === '' || !Number.isFinite(Number(text))) {
          const v = opt.min ?? 0;
          setText(String(v));
          set(v);
        }
      }}
    />
  );
}

function OptionControl({ opt, value, set }: { opt: OptionSchema; value: Opts[string]; set: (v: Opts[string]) => void }) {
  const id = useId();
  let control;
  switch (opt.type) {
    case 'choice':
      control = <Segmented labelledBy={id} value={String(value)} options={opt.choices} onChange={set} />;
      break;
    case 'multi': {
      const on = new Set(String(value).split(',').filter(Boolean));
      control = (
        <div className="seg" role="group" aria-labelledby={id}>
          {opt.choices.map((c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={on.has(c.value)}
              // (Kept in the choices' order, whatever order they were clicked in.)
              onClick={() => set(opt.choices.filter((x) => (x.value === c.value ? !on.has(x.value) : on.has(x.value))).map((x) => x.value).join(','))}
            >
              {c.label}
            </button>
          ))}
        </div>
      );
      break;
    }
    case 'toggle':
      control = <Toggle labelledBy={id} checked={Boolean(value)} onChange={set} />;
      break;
    case 'range':
      control = (
        <div className="range">
          <input type="range" aria-labelledby={id} min={opt.min} max={opt.max} step={opt.step ?? 1} value={Number(value)} onChange={(e) => set(Number(e.target.value))} />
          <output>
            {String(value)}
            {opt.unit}
          </output>
        </div>
      );
      break;
    case 'text':
      control = (
        <input
          className={`input input-text${opt.mono ? ' mono' : ''}`}
          aria-labelledby={id}
          value={String(value)}
          placeholder={opt.placeholder}
          {...(opt.mono ? codeInput : ({ spellCheck: false, autoComplete: 'off' } as const))}
          enterKeyHint="done"
          onChange={(e) => set(e.target.value)}
        />
      );
      break;
    case 'number':
      control = (
        <div className="range">
          <NumberOpt opt={opt} value={Number(value)} set={set} labelledBy={id} />
          {opt.unit && <span className="mono muted">{opt.unit}</span>}
        </div>
      );
      break;
  }
  return (
    <div className="opt-row">
      <span style={{ display: 'inline-flex', alignItems: 'center' }}>
        <span className="opt-label" id={id}>
          {opt.label}
          {opt.hint && <span className="hint">{opt.hint}</span>}
        </span>
        {opt.help && <Help label={opt.label} text={opt.help} />}
      </span>
      {control}
    </div>
  );
}

export function OptionsPanel({ tool, opts, setOpts }: { tool: Tool; opts: Opts; setOpts: (o: Opts) => void }) {
  const visible = (tool.options ?? []).filter((o) => !o.when || o.when(opts));
  if (!visible.length) return null;
  return (
    <Panel title={t('options')}>
      {visible.map((opt, i) => (
        <Fragment key={opt.key}>
          {i > 0 && <hr className="divider" />}
          <OptionControl opt={opt} value={opts[opt.key]} set={(v) => setOpts({ ...opts, [opt.key]: v })} />
        </Fragment>
      ))}
    </Panel>
  );
}

function Thumb({ job }: { job: Job }) {
  const [url, setUrl] = useState<string>();
  const isImage = job.outputs?.[0]?.type.startsWith('image/');
  useEffect(() => {
    if (!isImage) return;
    let u: string | undefined;
    let alive = true;
    getOutputs(job.id).then((o) => {
      if (!alive || !o?.[0]) return;
      u = URL.createObjectURL(o[0].blob);
      setUrl(u);
    });
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [job.id, isImage]);
  return url ? <img className="result-thumb" src={url} alt="" /> : null;
}

function ResultRow({ job }: { job: Job }) {
  const remove = useQueue((s) => s.remove);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);
  const pct = Math.round((job.status === 'done' ? 1 : job.progress) * 100);
  const size = job.outputs?.reduce((n, o) => n + o.size, 0);
  const outName = job.outputs?.length === 1 ? job.outputs[0].name : job.outputs ? plural(job.outputs.length, ['{n} file', '{n} files'], ['{n} soubor', '{n} soubory', '{n} souborů']) : job.file;
  const done = job.status === 'done';
  // A finished result can be dragged into another tool (or out of the browser).
  const drag = done ? { draggable: true, onDragStart: (e: DragEvent) => startOutputDrag(e, job), onDragEnd: endOutputDrag, onMouseEnter: () => void prepareOutputs(job), title: t('Drag it into another tool, or out to a folder') } : {};
  return (
    <li className={`result${done ? ' can-drag' : ''}`} {...drag}>
      {done && <Thumb job={job} />}
      <div className="result-body">
        <div className="job-row">
          <span className="job-name" style={{ textDecoration: 'none' }} title={outName}>
            {job.status === 'done' ? outName : job.file}
          </span>
          <span className="job-status" data-status={job.status}>
            {statusText(job.status)}
            {job.status === 'running' && ` ${pct}%`}
          </span>
        </div>
        {job.status === 'done' || job.status === 'error' ? (
          <span className="job-file" data-status={job.status === 'error' || err ? 'error' : undefined}>
            {err || job.error || t('{size} · from {file}', { size: size !== undefined ? formatBytes(size) : '', file: job.file })}
          </span>
        ) : (
          <div className="job-progress">
            <div className="bar" style={{ width: `${job.status === 'queued' ? 0 : pct}%` }} />
          </div>
        )}
      </div>
      {/* The app can't put pictures on the clipboard: it shares any result to another app instead. */}
      {done && isNative && (
        <button type="button" className="btn btn-sm" onClick={() => shareJob(job).catch((e: Error) => setErr(e.message))}>
          <ShareIcon size={16} />
          {t('share')}
        </button>
      )}
      {isPictureJob(job) && !isNative && (
        <button
          type="button"
          className="btn btn-sm"
          title={t('Copy the picture (then Ctrl+V in Discord or a chat)')}
          onClick={() =>
            copyPicture(job).then(
              () => {
                setCopied(true);
                setTimeout(() => setCopied(false), 2500);
              },
              (e: Error) => setErr(e.message),
            )
          }
        >
          <CopyIcon size={16} />
          {copied ? t('copied') : t('copy')}
        </button>
      )}
      {job.status === 'done' && (
        <button type="button" className="btn btn-sm" onClick={() => downloadJob(job).catch((e: Error) => setErr(e.message))}>
          <DownloadIcon size={16} />
          {t('download')}
        </button>
      )}
      <button type="button" className="icon-btn" aria-label={t('Remove {name}', { name: job.file })} onClick={() => remove(job.id)}>
        &times;
      </button>
    </li>
  );
}

function StagedList({ tool, files, set }: { tool: Tool; files: File[]; set: (f: File[]) => void }) {
  const move = (i: number, d: number) => {
    const next = [...files];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set(next);
  };
  return (
    <Panel title={t('files · {length}', { length: files.length })} actions={<button type="button" className="rail-ghost" onClick={() => set([])}>{t('clear')}</button>}>
      <ul className="results">
        {files.map((f, i) => (
          <li key={`${f.name}-${f.size}-${f.lastModified}-${i}`} className="result">
            {tool.batch && <span className="mono muted" style={{ fontSize: 12, minWidth: 18 }}>{i + 1}</span>}
            <div className="result-body">
              <span className="job-name" style={{ textDecoration: 'none' }} title={f.name}>
                {f.name}
              </span>
              <span className="job-file">{formatBytes(f.size)}</span>
            </div>
            {tool.batch && files.length > 1 && (
              <>
                <button type="button" className="icon-btn" aria-label={t('Move {name} up', { name: f.name })} disabled={i === 0} onClick={() => move(i, -1)}>
                  ↑
                </button>
                <button type="button" className="icon-btn" aria-label={t('Move {name} down', { name: f.name })} disabled={i === files.length - 1} onClick={() => move(i, 1)}>
                  ↓
                </button>
              </>
            )}
            <button type="button" className="icon-btn" aria-label={t('Remove {name}', { name: f.name })} onClick={() => set(files.filter((_, j) => j !== i))}>
              &times;
            </button>
          </li>
        ))}
      </ul>
      {tool.batch && files.length > 1 && <p className="note">{t('Files are combined in this order.')}</p>}
    </Panel>
  );
}

export function FileTool({ tool }: { tool: Tool }) {
  const add = useQueue((s) => s.add);
  const allJobs = useQueue((s) => s.jobs);
  const jobs = allJobs.filter((j) => j.slug === tool.slug);
  const staged = useStaging((s) => s.files[tool.slug]) ?? [];
  const stage = useStaging((s) => s.add);
  const setStaged = useStaging((s) => s.set);
  const clearStaged = useStaging((s) => s.clear);
  const location = useLocation();
  // An old address (e.g. /t/ogg-to-mp3) arrives here with the options it stood for.
  const [opts, setOpts] = useState<Opts>(() => ({ ...defaultOpts(tool), ...(location.state as { opts?: Opts } | null)?.opts }));
  const [error, setError] = useState('');
  const prevTool = useRef(tool);
  const resultsRef = useRef<HTMLDivElement>(null);

  // On swap, keep the choices both directions share (e.g. bitrate) and any picked files the other direction takes.
  useEffect(() => {
    setOpts((prev) => {
      const next = defaultOpts(tool);
      for (const k of Object.keys(next)) if (k in prev) next[k] = prev[k];
      return next;
    });
    setError('');
    const prev = prevTool.current;
    prevTool.current = tool;
    if (prev === tool) return;
    const { files, set, clear } = useStaging.getState();
    const carried = (files[prev.slug] ?? []).filter((f) => acceptsFile(tool, f));
    clear(prev.slug);
    if (carried.length) set(tool.slug, [...(files[tool.slug] ?? []), ...carried]);
  }, [tool]);

  const take = (list: FileList | File[] | null) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    const ok = files.filter((f) => acceptsFile(tool, f));
    const skipped = files.length - ok.length;
    setError(
      skipped
        ? plural(skipped, ['{n} file skipped: {tool} takes {exts}.', '{n} files skipped: {tool} takes {exts}.'], ['Přeskočen {n} soubor: {tool} bere jen {exts}.', 'Přeskočeny {n} soubory: {tool} bere jen {exts}.', 'Přeskočeno {n} souborů: {tool} bere jen {exts}.'], { tool: tool.name, exts: tool.accepts?.join(' ') ?? '' })
        : '',
    );
    if (ok.length) stage(tool.slug, ok);
  };

  const run = () => {
    if (!staged.length) return;
    add(tool, staged, opts);
    clearStaged(tool.slug);
    setError('');
    // Show the progress of what was just started. Smooth scrolling can be skipped by the browser
    // (reduced motion, background tab), so jump there if it hasn't arrived shortly after.
    setTimeout(() => {
      const el = resultsRef.current;
      if (!el) return;
      el.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
      setTimeout(() => {
        const r = el.getBoundingClientRect();
        if (r.top > window.innerHeight || r.bottom < 0) el.scrollIntoView({ block: 'nearest' });
      }, 600);
    }, 60);
  };

  const files = plural(staged.length, ['{n} file', '{n} files'], ['{n} soubor', '{n} soubory', '{n} souborů']);
  const runLabel = !staged.length ? t('Run') : tool.batch ? t('Run · {files} → 1 result', { files }) : t('Run · {files}', { files });

  const exts = tool.accepts ?? [];
  const kinds = exts.join(' / ');
  const dropTitle =
    exts.length <= 2
      ? staged.length
        ? t('Drop more {kinds} files here', { kinds })
        : t('Drop {kinds} files here', { kinds })
      : tool.category === 'image'
        ? staged.length
          ? t('Drop more images here')
          : t('Drop images here')
        : staged.length
          ? t('Drop more files here')
          : t('Drop files here');

  return (
    <>
      <DropZone
        title={dropTitle}
        button={staged.length ? t('Add files') : t('Choose files')}
        accept={exts}
        multiple
        more={staged.length > 0}
        sub={tool.batch ? `${exts.join(' ')} · ${t('all files become one job')}` : undefined}
        error={error}
        onFiles={take}
      />

      {staged.length > 0 && <StagedList tool={tool} files={staged} set={(f) => setStaged(tool.slug, f)} />}

      {tool.preview && staged.length > 0 && <ResultPreview tool={tool} files={staged} opts={opts} />}

      <OptionsPanel tool={tool} opts={opts} setOpts={setOpts} />

      {/* Once files are picked, Run stays on screen while you go through the options. */}
      <div className={`run-bar${staged.length ? ' sticky' : ''}`}>
        <button type="button" className="btn btn-primary" onClick={run} disabled={!staged.length}>
          {runLabel}
        </button>
        {!staged.length && <span className="note">{t('Pick files first, then set the options.')}</span>}
      </div>

      {jobs.length > 0 && (
        <div ref={resultsRef} style={{ scrollMarginTop: 16 }}>
        <Panel title={t('your files')}>
          <ul className="results" aria-live="polite">
            {jobs.map((j) => (
              <ResultRow key={j.id} job={j} />
            ))}
          </ul>
        </Panel>
        </div>
      )}
    </>
  );
}
