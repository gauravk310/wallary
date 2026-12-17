'use client';

/* eslint-disable */
// Label Input — adapted from Originkit for Next.js / React

import * as React from 'react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

export type LabelInputKind = 'email' | 'password' | 'text';

export interface LabelInputColors {
  text: string;
  label: string;
  line: string;
  focus: string;
  error: string;
}

export interface LabelInputProps {
  /** The label (and placeholder) while kind is 'email'. */
  label?: string;
  /** The label while kind is 'password'. */
  passwordLabel?: string;
  /** The label while kind is 'text'. */
  textLabel?: string;
  /** Colour behind the field. */
  background?: string;
  /** Typeface of the label, the typed text and the warning. */
  font?: React.CSSProperties;
  /** Size of the whole field, in % of its designed size. */
  scale?: number;
  kind?: LabelInputKind;
  value: string;
  corner?: number;
  /** Fixed pixel width; omit to automatically fill container width. */
  width?: number;
  colors?: Partial<LabelInputColors>;
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
  minLength?: number;
  autoComplete?: string;
  id?: string;
  suggestions?: string[];
  style?: React.CSSProperties;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const H = 52;
const S = 0.78;
const IN = 0.75;
const STROKE = 1.5;
const HEADROOM = 10;
const EYE = 32;
const MAIL = 16;
const MAIL_GAP = 8;
const MSG = 14;
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[^\s@.]{2,}$/;

const KIND_LABEL: Record<LabelInputKind, string> = {
  email: 'Email',
  password: 'Password',
  text: 'Name',
};

const DEFAULT_FONT: React.CSSProperties = {
  fontFamily: 'Inter',
  fontWeight: 400,
  fontSize: 15,
  lineHeight: '1em',
};
const SYSTEM_SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';

const DEFAULT_COLORS: LabelInputColors = {
  text: 'var(--lbi-text, #0f172a)',
  label: 'var(--lbi-label, rgba(15, 23, 42, 0.55))',
  line: 'var(--lbi-line, rgba(15, 23, 42, 0.22))',
  focus: 'var(--lbi-focus, #4f46e5)',
  error: 'var(--lbi-error, #ef4444)',
};

export default function LabelInput(props: LabelInputProps) {
  const {
    label = KIND_LABEL.email,
    passwordLabel = KIND_LABEL.password,
    textLabel = KIND_LABEL.text,
    background = 'transparent',
    font,
    scale = 100,
    kind = 'text',
    value: initial,
    corner = 12,
    width,
    colors,
    onChange,
    disabled = false,
    required = false,
    minLength,
    autoComplete,
    id: customId,
    suggestions,
    style,
  } = props;

  const k = { ...DEFAULT_COLORS, ...colors };
  const c = {
    line: k.line,
    focus: k.focus,
    label: k.label,
    labelUp: k.text,
    text: k.text,
    eye: k.label,
    eyeOn: k.text,
    err: k.error,
    lineHot: `color-mix(in srgb, ${k.line}, ${k.focus} 25%)`,
    hover: `color-mix(in srgb, ${k.label} 16%, transparent)`,
  };

  const own = kind === 'password' ? passwordLabel : kind === 'text' ? textLabel : label;
  const shownLabel = typeof own === 'string' && own.length ? own : KIND_LABEL[kind] ?? KIND_LABEL.text;
  const f = { ...DEFAULT_FONT, ...(font ?? {}) };
  const fsRaw = typeof f.fontSize === 'string' ? parseFloat(f.fontSize) : f.fontSize;
  const fs = clamp(typeof fsRaw === 'number' && Number.isFinite(fsRaw) ? fsRaw : 15, 10, 24);
  const family = f.fontFamily ? `${f.fontFamily}, ${SYSTEM_SANS}` : SYSTEM_SANS;
  const fontKey = `${family}|${f.fontWeight}|${f.fontStyle}|${fs}|${f.letterSpacing}`;
  const zoom = clamp(typeof scale === 'number' && Number.isFinite(scale) ? scale : 100, 50, 300) / 100;

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [measuredWidth, setMeasuredWidth] = useState<number>(width ?? 200);

  useLayoutEffect(() => {
    if (typeof width === 'number') {
      setMeasuredWidth(width);
      return;
    }
    const el = wrapRef.current;
    if (!el) return;
    const update = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setMeasuredWidth(w);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
  }, [width]);

  const W = clamp(measuredWidth, 160, 800);
  const r = clamp(corner, 0, H / 2);
  const secret = kind === 'password';
  const email = kind === 'email';
  const generatedId = useId().replace(/:/g, '');
  const id = customId || `lbi-${generatedId}`;
  const errId = `${id}-err`;

  const [focus, setFocus] = useState(false);
  const [value, setValue] = useState(initial);
  const [show, setShow] = useState(false);
  const [flip, setFlip] = useState(0);
  const [checked, setChecked] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);

  const filteredSuggestions = React.useMemo(() => {
    if (!suggestions || suggestions.length === 0) return [];
    const q = value.trim().toLowerCase();
    if (!q) return suggestions;
    return suggestions.filter(
      (item) => item.toLowerCase().includes(q) && item.toLowerCase() !== q
    );
  }, [suggestions, value]);

  const lab = useRef<HTMLLabelElement | null>(null);
  const [lw, setLw] = useState(40);
  useLayoutEffect(() => {
    const el = lab.current;
    if (!el) return;
    const measure = () => setLw(el.offsetWidth);
    measure();
    const fonts = el.ownerDocument.fonts;
    fonts?.addEventListener?.('loadingdone', measure);
    return () => fonts?.removeEventListener?.('loadingdone', measure);
  }, [shownLabel, fontKey]);

  useEffect(() => {
    setValue(initial);
  }, [initial]);

  useEffect(() => {
    setShow(false);
    setChecked(false);
  }, [kind]);

  const up = focus || value.length > 0;
  const bad = email && checked && value.length > 0 && !EMAIL.test(value.trim());
  const ix = email ? MAIL + MAIL_GAP : 0;

  const lx = Math.max(14, r + 4);
  const x0 = Math.max(r * 0.6, lx - 5);
  const x1 = lx + lw * S + 5;
  const a = r - IN;
  const R = W - IN;
  const B = H - IN;
  const nm = (x0 + x1) / 2;

  const ring =
    r > 0
      ? `M${nm},${IN} L${W - r},${IN} A${a},${a} 0 0 1 ${R},${r} L${R},${H - r} A${a},${a} 0 0 1 ${W - r},${B} L${r},${B} A${a},${a} 0 0 1 ${IN},${H - r} L${IN},${r} A${a},${a} 0 0 1 ${r},${IN} Z`
      : `M${IN},${IN} L${R},${IN} L${R},${B} L${IN},${B} Z`;
  const maskId = `${id}-notch`;

  const reveal = () => {
    setShow((s) => !s);
    setFlip((fl) => fl + 1);
  };

  const ink = bad ? c.err : focus ? c.focus : c.line;
  const eyeRight = Math.max(8, lx - (EYE - 16) / 2);

  return (
    <div
      ref={wrapRef}
      style={{
        position: 'relative',
        width: typeof width === 'number' ? width : '100%',
        minWidth: 0,
        ...style,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background,
        opacity: disabled ? 0.6 : 1,
      }}
    >
      <div
        className="lbi"
        data-up={up}
        data-focus={focus}
        data-bad={bad}
        style={{
          display: 'inline-block',
          width: W,
          padding: `${HEADROOM}px 0 ${email ? HEADROOM + MSG : 4}px`,
          zoom,
          fontFamily: family,
          fontWeight: f.fontWeight,
          fontStyle: f.fontStyle,
          letterSpacing: f.letterSpacing,
        }}
      >
        <style>{`
.lbi-ring path { fill: none; stroke-width: ${STROKE}; stroke-linecap: round; transition: stroke .2s ease; }
.lbi-gap { transform-box: view-box; transform: scaleX(0); transition: transform .26s cubic-bezier(.3,.7,.3,1) .04s; }
.lbi[data-up="true"] .lbi-gap { transform: scaleX(1); transition-delay: 0s; }
.lbi-label { transition: transform .26s cubic-bezier(.3,.7,.3,1), color .2s ease; }
.lbi-label span { display: inline-block; white-space: pre; }
.lbi[data-focus="true"] .lbi-label span { animation: lbi-hop .34s cubic-bezier(.3,.7,.4,1) both; animation-delay: calc(var(--i) * 22ms); }
@keyframes lbi-hop { 0%, 100% { transform: translateY(0); } 40% { transform: translateY(-3px); } }
.lbi-field[data-flip="0"] { animation: lbi-flip-a .22s ease; }
.lbi-field[data-flip="1"] { animation: lbi-flip-b .22s ease; }
@keyframes lbi-flip-a { from { opacity: .35; filter: blur(2px); } to { opacity: 1; filter: none; } }
@keyframes lbi-flip-b { from { opacity: .35; filter: blur(2px); } to { opacity: 1; filter: none; } }
.lbi-eye:hover { background: ${c.hover}; }
.lbi[data-focus="false"][data-bad="false"]:hover .lbi-ring path { stroke: ${c.lineHot}; }
.lbi-err { animation: lbi-err .18s ease both; }
@keyframes lbi-err { from { opacity: 0; transform: translateY(-3px); } }
.lbi-field { text-overflow: ellipsis; cursor: text; }
.lbi-field:disabled { cursor: not-allowed; }
.lbi-field:focus { text-overflow: clip; }
.lbi-eye:focus-visible { outline: 2px solid ${c.focus}; outline-offset: -2px; }
.lbi-eye svg { position: absolute; transition: opacity .18s ease, transform .18s ease; }
@media (prefers-reduced-motion: reduce) {
  .lbi-gap, .lbi-label { transition: none; }
  .lbi[data-focus="true"] .lbi-label span, .lbi-field[data-flip], .lbi-err { animation: none; }
}
`}</style>
        <div style={{ position: 'relative', width: W, height: H, borderRadius: r }}>
          <svg
            className="lbi-ring"
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            aria-hidden="true"
            style={{ position: 'absolute', inset: 0, display: 'block', overflow: 'visible' }}
          >
            <mask id={maskId} maskUnits="userSpaceOnUse" x={-4} y={-4} width={W + 8} height={H + 8}>
              <rect x={-4} y={-4} width={W + 8} height={H + 8} fill="white" />
              <rect
                className="lbi-gap"
                x={x0}
                y={-2}
                width={x1 - x0}
                height={IN + STROKE + 2}
                fill="black"
                style={{ transformOrigin: `${nm}px 0` }}
              />
            </mask>
            <path d={ring} stroke={ink} mask={`url(#${maskId})`} />
          </svg>

          {email && (
            <svg
              className="lbi-mail"
              width={MAIL}
              height={MAIL}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{
                position: 'absolute',
                left: lx,
                top: (H - MAIL) / 2,
                color: c.eye,
                pointerEvents: 'none',
              }}
            >
              <rect width="20" height="16" x="2" y="4" rx="2" />
              <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
            </svg>
          )}

          <label
            className="lbi-label"
            htmlFor={id}
            ref={lab}
            style={{
              position: 'absolute',
              left: lx,
              top: 0,
              height: H,
              display: 'flex',
              alignItems: 'center',
              fontSize: fs,
              lineHeight: 1,
              color: bad ? c.err : up ? c.labelUp : c.label,
              transformOrigin: '0 50%',
              transform: up
                ? `translateY(${-H / 2}px) scale(${S})`
                : ix
                  ? `translateX(${ix}px)`
                  : 'none',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            {[...shownLabel].map((ch, i) => (
              <span key={i} style={{ '--i': i } as React.CSSProperties}>
                {ch}
              </span>
            ))}
          </label>

          <input
            id={id}
            className="lbi-field"
            data-flip={flip === 0 ? undefined : flip % 2}
            type={email ? 'email' : secret && !show ? 'password' : 'text'}
            name={email ? 'email' : undefined}
            autoCorrect="off"
            autoCapitalize="off"
            autoComplete={autoComplete ?? (email ? 'email' : 'off')}
            spellCheck={false}
            value={value}
            disabled={disabled}
            required={required}
            minLength={minLength}
            aria-invalid={bad || undefined}
            aria-describedby={bad ? errId : undefined}
            onChange={(e) => {
              const v = e.target.value;
              setValue(v);
              setActiveIdx(-1);
              if (checked && (!v || EMAIL.test(v.trim()))) setChecked(false);
              onChange?.(v);
            }}
            onFocus={() => {
              setFocus(true);
              setActiveIdx(-1);
            }}
            onBlur={() => {
              setFocus(false);
              setActiveIdx(-1);
              if (email && value) setChecked(true);
            }}
            onKeyDown={(e) => {
              if (focus && filteredSuggestions.length > 0) {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveIdx((i) => (i + 1) % filteredSuggestions.length);
                  return;
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveIdx((i) => (i <= 0 ? filteredSuggestions.length - 1 : i - 1));
                  return;
                }
                if (e.key === 'Enter' && activeIdx >= 0 && filteredSuggestions[activeIdx]) {
                  e.preventDefault();
                  const chosen = filteredSuggestions[activeIdx];
                  setValue(chosen);
                  onChange?.(chosen);
                  setActiveIdx(-1);
                  setFocus(false);
                  return;
                }
                if (e.key === 'Escape') {
                  setFocus(false);
                  return;
                }
              }
              if (email && e.key === 'Enter' && value) setChecked(true);
            }}
            onInvalid={(e) => {
              if (!email) return;
              e.preventDefault();
              setChecked(true);
            }}
            inputMode={email ? 'email' : undefined}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              boxSizing: 'border-box',
              margin: 0,
              border: 0,
              outline: 'none',
              background: 'transparent',
              borderRadius: r,
              paddingLeft: lx + ix,
              paddingRight: secret ? eyeRight + EYE + 6 : lx,
              font: 'inherit',
              fontSize: fs,
              color: c.text,
              caretColor: c.focus,
            }}
          />

          {secret && (
            <button
              className="lbi-eye"
              type="button"
              onPointerDown={(e) => e.preventDefault()}
              onClick={reveal}
              disabled={disabled}
              aria-label={show ? 'Hide password' : 'Show password'}
              aria-pressed={show}
              style={{
                position: 'absolute',
                right: eyeRight,
                top: (H - EYE) / 2,
                width: EYE,
                height: EYE,
                padding: 0,
                border: 0,
                borderRadius: EYE / 2,
                background: 'transparent',
                color: show ? c.eyeOn : c.eye,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'background-color .15s, color .15s',
              }}
            >
              <svg
                width={16}
                height={16}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ opacity: show ? 0 : 1, transform: `scale(${show ? 0.8 : 1})` }}
              >
                <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                <circle cx="12" cy="12" r="3" />
              </svg>
              <svg
                width={16}
                height={16}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                style={{ opacity: show ? 1 : 0, transform: `scale(${show ? 1 : 0.8})` }}
              >
                <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                <path d="m2 2 20 20" />
              </svg>
            </button>
          )}

          {bad && (
            <div
              className="lbi-err"
              id={errId}
              style={{
                position: 'absolute',
                left: lx,
                top: H + 5,
                fontSize: (fs * 12) / 15,
                lineHeight: '14px',
                color: c.err,
                whiteSpace: 'nowrap',
                pointerEvents: 'none',
              }}
            >
              Enter a valid email
            </div>
          )}

          {focus && !disabled && filteredSuggestions.length > 0 && (
            <div className="lbi-dropdown" role="listbox" aria-label={`${shownLabel} suggestions`}>
              {filteredSuggestions.map((item, idx) => (
                <button
                  key={item}
                  type="button"
                  role="option"
                  aria-selected={idx === activeIdx}
                  className={`lbi-dropdown-item ${idx === activeIdx ? 'active' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setValue(item);
                    onChange?.(item);
                    setActiveIdx(-1);
                    setFocus(false);
                  }}
                >
                  {item}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
