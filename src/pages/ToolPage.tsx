import { HomeCrumb } from '../components/HomeCrumb';
import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ALIASES, categoryLabel, getTool, related } from '../registry';
import { GoLink } from '../components/Transition';
import { loadFileTool } from '../registry/preload';

const FileTool = lazy(() => loadFileTool().then((m) => ({ default: m.FileTool })));
import { PinIcon, SwapIcon } from '../components/icons';
import { ToolIcon } from '../components/toolArt';
import { markUsed, togglePin, useFavorites } from '../lib/favorites';
import { ToolLink } from '../components/ToolLink';
import { ToolTags } from '../components/ToolTags';
import { prefersReducedMotion } from '../lib/theme';
import NotFound from './NotFound';
import { t } from '../lib/i18n-core';

const GLYPHS = '<>/\\[]{}=+*#01_';

/** Title decodes from random glyphs, left to right, whenever the text changes. */
function useScramble(text: string, delay: number) {
  const [frame, setFrame] = useState<number | null>(prefersReducedMotion() ? null : 0);
  const first = useRef(true);
  useEffect(() => {
    if (prefersReducedMotion()) return setFrame(null);
    const total = 14;
    let f = 0;
    let iv: number;
    setFrame(0);
    const timer = window.setTimeout(
      () => {
        iv = window.setInterval(() => {
          f++;
          if (f > total) {
            clearInterval(iv);
            setFrame(null);
          } else setFrame(f / total);
        }, 32);
      },
      first.current ? delay : 0,
    );
    first.current = false;
    return () => {
      clearTimeout(timer);
      clearInterval(iv);
    };
  }, [text, delay]);

  if (frame === null) return text;
  const shown = Math.floor(frame * text.length);
  return text
    .split('')
    .map((ch, i) => (i < shown || ch === ' ' ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
    .join('');
}

export default function ToolPage() {
  const { slug } = useParams();
  const tool = getTool(slug);
  const alias = slug ? ALIASES[slug] : undefined;
  if (!tool && alias) return <Navigate to={`/t/${alias.to}`} replace state={{ opts: alias.opts }} />;
  if (!tool) return <NotFound />;
  return <ToolView key={tool.reverse ? [tool.slug, tool.reverse].sort().join('|') : tool.slug} slug={tool.slug} />;
}

/** The tool's description; on a phone a long one shows two lines and a "more" button. */
function ToolDesc({ text }: { text: string }) {
  const [more, setMore] = useState(false);
  const cut = !more && text.length > 110 && matchMedia('(max-width: 700px)').matches;
  return (
    <>
      <p className={`tool-desc${cut ? ' clamped' : ''}`}>{text}</p>
      {cut && (
        <button type="button" className="link-btn desc-more" onClick={() => setMore(true)}>
          {t('more')}
        </button>
      )}
    </>
  );
}

// A tool and its reverse share one view, so swapping keeps the arrow rotation and options.
function ToolView({ slug }: { slug: string }) {
  const tool = getTool(slug)!;
  const navigate = useNavigate();
  const location = useLocation();
  const [rot, setRot] = useState(0);
  const title = useScramble(tool.name, (location.state as { swap?: boolean } | null)?.swap ? 0 : 380);

  useEffect(() => {
    document.title = t('{name} · unktilz', { name: tool.name });
  }, [tool.name]);
  useEffect(() => markUsed(tool.slug), [tool.slug]);
  const isPinned = useFavorites().pins.includes(tool.slug);

  const reverse = getTool(tool.reverse);
  const swap = () => {
    if (!reverse) return;
    setRot((r) => r + 180);
    navigate(`/t/${reverse.slug}`, { replace: true, state: { swap: true } });
  };

  const cat = categoryLabel(tool.category).toLowerCase();
  const wide = tool.layout === 'workbench';

  const relatedLinks = related(tool, 4).map((tt) => <ToolLink key={tt.slug} tool={tt} />);

  const head = (
    <div className="tool-head">
      <div className="title-row">
        <span className="card-icon tool-icon" data-cat={tool.category} aria-hidden="true">
          <ToolIcon tool={tool} />
        </span>
        <h1 aria-label={tool.name}>
          <span aria-hidden="true">{title}</span>
        </h1>
        <ToolTags tool={tool} explain />
        <button type="button" className="pin pin-title" aria-pressed={isPinned} title={isPinned ? t('Unpin') : t('Pin to the top')} aria-label={isPinned ? t('Unpin {name}', { name: tool.name }) : t('Pin {name} to the top', { name: tool.name })} onClick={() => togglePin(tool.slug)}>
          <PinIcon on={isPinned} size={18} />
        </button>
        {reverse && (
          <button type="button" className="swap" onClick={swap} aria-label={t('Swap direction: {name}', { name: reverse.name })}>
            <SwapIcon rotate={rot} />
            <span>{t('swap')}</span>
          </button>
        )}
      </div>
      <ToolDesc key={tool.slug} text={tool.description} />
    </div>
  );

  const body = tool.run ? (
    <Suspense fallback={<div className="panel muted mono">{t('loading…')}</div>}>
      <FileTool tool={tool} />
    </Suspense>
  ) : tool.component ? (
    <Suspense fallback={<div className="panel muted mono">{t('loading…')}</div>}>
      <tool.component />
    </Suspense>
  ) : null;

  const crumbs = (
    <nav aria-label={t('Breadcrumb')} className="crumbs">
      <HomeCrumb />
      <span aria-hidden="true">/</span>
      <GoLink to={`/?cat=${tool.category}`}>{cat}</GoLink>
      <span aria-hidden="true">/</span>
      <span aria-current="page">{tool.slug}</span>
    </nav>
  );

  // Workbench tools need the full width for editor + preview, so related tools go underneath.
  if (wide)
    return (
      <div className="wrap wide tool-wrap">
        {crumbs}
        {head}
        {body}
        <section className="related-row" aria-label={t('Related tools')}>
          <div className="side-label">{t('// related')}</div>
          <div className="rel-grid">{relatedLinks}</div>
        </section>
      </div>
    );

  return (
    <div className="wrap tool-wrap">
      {crumbs}
      <div className="tool-cols">
        <div className="tool-main">
          {head}
          {body}
        </div>
        <aside className="tool-side" aria-label={t('Related tools')}>
          <div className="side-label">{t('// related')}</div>
          {relatedLinks}
        </aside>
      </div>
    </div>
  );
}
