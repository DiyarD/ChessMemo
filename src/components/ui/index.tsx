// ─────────────────────────────────────────────
//  ChessMemo · UI Primitives
//  Modal, ConfirmDialog, InlineEdit, Badge,
//  EmptyState, Spinner, Tooltip
// ─────────────────────────────────────────────

import {
  useState, useEffect, useRef,
  type ReactNode, type CSSProperties,
} from 'react';

// ── Design tokens ─────────────────────────────

export const T = {
  bg0:      '#0a0a0a',
  bg1:      '#111111',
  bg2:      '#181818',
  bg3:      '#202020',
  border:   '#282828',
  border2:  '#333333',
  text0:    '#f2f2f2',   // near-white — headings
  text1:    '#d0d0d0',   // primary body text
  text2:    '#a0a0a0',   // secondary
  text3:    '#606060',   // muted / hints
  accent:   '#4f9dff',
  accentDim:'#162033',
  danger:   '#e55',
  dangerDim:'#2a1212',
  success:  '#3db870',
  successDim:'#0f2a1a',
  warn:     '#f0902a',
  radius:   8,
  radiusSm: 5,
  radiusLg: 12,
  // Typography
  fontUi:      "'Inter', system-ui, sans-serif",
  fontHeading: "'Spectral', Georgia, serif",
  fontMono:    "'SF Mono', 'Cascadia Code', monospace",
} as const;

// ── Modal ─────────────────────────────────────

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  width?: number;
  children: ReactNode;
}

export function Modal({ open, onClose, title, width = 480, children }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0,
        background: 'rgba(0,0,0,0.7)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 500,
        backdropFilter: 'blur(4px)',
        animation: 'fadeIn 0.15s ease',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: T.bg2,
          border: `1px solid ${T.border2}`,
          borderRadius: T.radiusLg,
          width, maxWidth: 'calc(100vw - 40px)',
          maxHeight: 'calc(100vh - 80px)',
          display: 'flex', flexDirection: 'column',
          overflow: 'hidden',
          boxShadow: '0 24px 80px rgba(0,0,0,0.6)',
          animation: 'slideUp 0.18s ease',
        }}
      >
        {title && (
          <div style={{
            padding: '16px 20px',
            borderBottom: `1px solid ${T.border}`,
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: T.text0 }}>{title}</span>
            <button onClick={onClose} style={iconBtnStyle}>✕</button>
          </div>
        )}
        <div style={{ flex: 1, overflowY: 'auto' }}>{children}</div>
      </div>
    </div>
  );
}

// ── ConfirmDialog ─────────────────────────────

interface ConfirmProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open, title, message, confirmLabel = 'Confirm', danger = false,
  onConfirm, onCancel,
}: ConfirmProps) {
  return (
    <Modal open={open} onClose={onCancel} title={title} width={380}>
      <div style={{ padding: 20 }}>
        <p style={{ color: T.text2, fontSize: 14, lineHeight: 1.6, marginBottom: 20 }}>
          {message}
        </p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <Btn variant="ghost" onClick={onCancel}>Cancel</Btn>
          <Btn variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

// ── InlineEdit ────────────────────────────────

interface InlineEditProps {
  value: string;
  onSave: (v: string) => void;
  placeholder?: string;
  style?: CSSProperties;
  inputStyle?: CSSProperties;
}

export function InlineEdit({ value, onSave, placeholder, style, inputStyle: iStyle }: InlineEditProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (editing) inputRef.current?.select(); }, [editing]);

  const commit = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== value) onSave(trimmed);
    else setDraft(value);
    setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setDraft(value); setEditing(false); } }}
        style={{
          background: T.bg3,
          border: `1px solid ${T.accent}`,
          borderRadius: T.radiusSm,
          color: T.text0,
          fontSize: 'inherit',
          fontFamily: 'inherit',
          fontWeight: 'inherit',
          padding: '2px 8px',
          outline: 'none',
          ...iStyle,
        }}
      />
    );
  }

  return (
    <span
      onDoubleClick={() => { setDraft(value); setEditing(true); }}
      title="Double-click to rename"
      style={{ cursor: 'text', ...style }}
    >
      {value || <span style={{ color: T.text3 }}>{placeholder}</span>}
    </span>
  );
}

// ── Badge ─────────────────────────────────────

type BadgeVariant = 'default' | 'accent' | 'success' | 'warn' | 'danger' | 'muted';

const badgeColors: Record<BadgeVariant, [string, string]> = {
  default: [T.text3,  T.bg3],
  accent:  [T.accent, T.accentDim],
  success: [T.success,'#0d2318'],
  warn:    [T.warn,   '#1e1600'],
  danger:  [T.danger, T.dangerDim],
  muted:   [T.text3,  T.bg2],
};

export function Badge({ children, variant = 'default' }: { children: ReactNode; variant?: BadgeVariant }) {
  const [fg, bg] = badgeColors[variant];
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      padding: '2px 8px', borderRadius: 20,
      fontSize: 11, fontWeight: 600,
      color: fg, background: bg,
      letterSpacing: '0.04em',
      whiteSpace: 'nowrap',
    }}>
      {children}
    </span>
  );
}

// ── EmptyState ────────────────────────────────

export function EmptyState({
  icon, title, sub, action,
}: {
  icon: string; title: string; sub?: string; action?: ReactNode;
}) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', padding: '60px 40px', gap: 12, textAlign: 'center',
    }}>
      <div style={{ fontSize: 36, opacity: 0.3 }}>{icon}</div>
      <div style={{ fontSize: 15, fontWeight: 600, color: T.text2 }}>{title}</div>
      {sub && <div style={{ fontSize: 13, color: T.text3, maxWidth: 320, lineHeight: 1.5 }}>{sub}</div>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}

// ── Spinner ───────────────────────────────────

export function Spinner({ size = 20 }: { size?: number }) {
  return (
    <div style={{
      width: size, height: size,
      border: `2px solid ${T.border2}`,
      borderTopColor: T.accent,
      borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
      flexShrink: 0,
    }} />
  );
}

// ── Button ────────────────────────────────────

type BtnVariant = 'primary' | 'ghost' | 'danger' | 'subtle';

const btnVariants: Record<BtnVariant, CSSProperties> = {
  primary: { background: T.accentDim, border: `1px solid ${T.accent}`, color: T.accent },
  ghost:   { background: 'transparent', border: `1px solid ${T.border2}`, color: T.text2 },
  danger:  { background: T.dangerDim, border: `1px solid ${T.danger}`, color: T.danger },
  subtle:  { background: T.bg3, border: `1px solid ${T.border}`, color: T.text2 },
};

interface BtnProps {
  children: ReactNode;
  onClick?: () => void;
  variant?: BtnVariant;
  size?: 'sm' | 'md';
  disabled?: boolean;
  style?: CSSProperties;
  type?: 'button' | 'submit';
  title?: string;
}

export function Btn({
  children, onClick, variant = 'ghost', size = 'md',
  disabled, style, type = 'button', title,
}: BtnProps) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={{
        ...btnVariants[variant],
        padding: size === 'sm' ? '4px 10px' : '8px 16px',
        borderRadius: T.radiusSm,
        fontSize: size === 'sm' ? '0.8rem' : '0.875rem',
        fontWeight: 600,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.4 : 1,
        display: 'inline-flex', alignItems: 'center', gap: 6,
        whiteSpace: 'nowrap',
        fontFamily: 'inherit',
        transition: 'opacity 0.15s',
        ...style,
      }}
    >
      {children}
    </button>
  );
}

// ── IconBtn ───────────────────────────────────

export function IconBtn({
  icon, onClick, title, danger,
}: {
  icon: string; onClick: () => void; title?: string; danger?: boolean;
}) {
  const [hover, setHover] = useState(false);
  return (
    <button
      onClick={onClick}
      title={title}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      style={{
        ...iconBtnStyle,
        color: hover ? (danger ? T.danger : T.text1) : T.text3,
        background: hover ? T.bg3 : 'transparent',
      }}
    >
      {icon}
    </button>
  );
}

// ── TextInput / Textarea ──────────────────────

export function TextInput({
  value, onChange, placeholder, style, autoFocus, onKeyDown,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  style?: CSSProperties;
  autoFocus?: boolean;
  onKeyDown?: (e: React.KeyboardEvent) => void;
}) {
  return (
    <input
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onKeyDown={onKeyDown}
      style={{
        background: T.bg3,
        border: `1px solid ${T.border2}`,
        borderRadius: T.radiusSm,
        color: T.text0,
        fontSize: 13,
        padding: '8px 10px',
        outline: 'none',
        width: '100%',
        fontFamily: 'inherit',
        ...style,
      }}
    />
  );
}

export function Textarea({
  value, onChange, placeholder, rows = 3, style,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  style?: CSSProperties;
}) {
  return (
    <textarea
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      style={{
        background: T.bg3,
        border: `1px solid ${T.border2}`,
        borderRadius: T.radiusSm,
        color: T.text0,
        fontSize: 13,
        padding: '8px 10px',
        outline: 'none',
        width: '100%',
        resize: 'vertical',
        fontFamily: 'inherit',
        ...style,
      }}
    />
  );
}

// ── Divider ───────────────────────────────────

export function Divider({ style }: { style?: CSSProperties }) {
  return <div style={{ height: 1, background: T.border, ...style }} />;
}

// ── Shared styles ─────────────────────────────

const iconBtnStyle: CSSProperties = {
  background: 'transparent',
  border: 'none',
  borderRadius: T.radiusSm,
  color: T.text3,
  fontSize: 14,
  cursor: 'pointer',
  padding: '4px 6px',
  lineHeight: 1,
  transition: 'color 0.1s, background 0.1s',
};

// Animations defined in src/index.css
