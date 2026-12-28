import { useEffect, useState } from 'react';
import { Moon, Palette, RotateCcw, Sun, X } from 'lucide-react';
import {
  normalizeThemePreset,
  type CanonicalSpaceId,
  type ThemeMode,
  type ThemePresetId,
} from '../../shared/theme/themeTokens';

export interface DevThemeSwitcherProps {
  theme: ThemeMode;
  onSetTheme: (theme: ThemeMode) => void;
  routeSpace?: CanonicalSpaceId;
}

type SpaceSelection = 'auto' | 'default' | CanonicalSpaceId;

const SPACE_OPTIONS: ReadonlyArray<{ id: SpaceSelection; label: string; dot?: string }> = [
  { id: 'auto', label: 'Auto' },
  { id: 'default', label: 'Default', dot: '#6366f1' },
  { id: 'worship', label: 'Worship', dot: '#14b8a6' },
  { id: 'health', label: 'Health', dot: '#22d3ee' },
  { id: 'home', label: 'Home', dot: '#f59e0b' },
  { id: 'work', label: 'Work', dot: '#3b82f6' },
  { id: 'plans', label: 'Goals', dot: '#8b5cf6' },
  { id: 'finance', label: 'Finance', dot: '#10b981' },
  { id: 'marsa', label: 'Marsa', dot: '#67a9cf' },
];

const PRESET_OPTIONS: ReadonlyArray<{ id: ThemePresetId; label: string; swatch: string }> = [
  { id: 'default', label: 'Default Slate', swatch: '#0f172a' },
  { id: 'warm', label: 'Warm Editorial', swatch: '#78716c' },
  { id: 'obsidian', label: 'Deep Obsidian', swatch: '#02040a' },
];

const SWATCH_TOKENS: ReadonlyArray<{ label: string; cssVar: string }> = [
  { label: 'Canvas', cssVar: 'var(--bg-canvas)' },
  { label: 'Surface', cssVar: 'var(--bg-surface)' },
  { label: 'Accent', cssVar: 'var(--space-primary)' },
  { label: 'Success', cssVar: 'var(--success-base)' },
  { label: 'Warning', cssVar: 'var(--warning-base)' },
  { label: 'Danger', cssVar: 'var(--danger-base)' },
  { label: 'Info', cssVar: 'var(--info-base)' },
];

/**
 * DEV-only collapsible floating theme previewer.
 * Positioned above the mobile BottomNavBar (`bottom-24 md:bottom-5`) and starts collapsed.
 */
export function DevThemeSwitcher({ theme, onSetTheme, routeSpace }: DevThemeSwitcherProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [spaceSelection, setSpaceSelection] = useState<SpaceSelection>('auto');
  const [preset, setPreset] = useState<ThemePresetId>(() =>
    typeof document !== 'undefined'
      ? normalizeThemePreset(document.documentElement.getAttribute('data-theme-preset'))
      : 'default'
  );

  // Sync manual space override without letting route updates clobber it
  useEffect(() => {
    const root = document.documentElement;
    if (spaceSelection === 'auto') {
      delete root.dataset.spaceDevLock;
      if (routeSpace) root.dataset.space = routeSpace;
      else delete root.dataset.space;
    } else {
      root.dataset.spaceDevLock = 'true';
      if (spaceSelection === 'default') delete root.dataset.space;
      else root.dataset.space = spaceSelection;
    }
  }, [spaceSelection, routeSpace]);

  // Sync curated palette preset
  useEffect(() => {
    const root = document.documentElement;
    if (preset === 'default') delete root.dataset.themePreset;
    else root.dataset.themePreset = preset;
  }, [preset]);

  const handleReset = () => {
    setSpaceSelection('auto');
    setPreset('default');
  };

  return (
    <div
      dir="ltr"
      className="fixed bottom-24 md:bottom-5 start-4 flex flex-col items-start gap-2 select-none"
      style={{ zIndex: 'var(--z-toast)' }}
    >
      {isOpen && (
        <div
          role="dialog"
          aria-label="Theme Preview Panel"
          className="w-[272px] rounded-2xl p-3.5 shadow-2xl"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-default)',
            color: 'var(--text-primary)',
          }}
        >
          {/* Header */}
          <div
            className="mb-3 flex items-center justify-between pb-2.5"
            style={{ borderBottom: '1px solid var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <Palette className="size-3.5" style={{ color: 'var(--space-primary)' }} />
              <span>Theme Preview</span>
              <span
                className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold uppercase"
                style={{
                  backgroundColor: 'var(--space-soft)',
                  color: 'var(--space-text)',
                }}
              >
                DEV
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                title="Reset overrides"
                className="grid size-7 cursor-pointer place-items-center rounded-lg transition-opacity hover:opacity-80"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <RotateCcw className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close Theme Preview"
                className="grid size-7 cursor-pointer place-items-center rounded-lg transition-opacity hover:opacity-80"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="mb-3">
            <div
              className="mb-1.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Mode
            </div>
            <div
              className="grid grid-cols-2 gap-1 rounded-xl p-1"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              {(['light', 'dark'] as const).map((m) => {
                const active = theme === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onSetTheme(m)}
                    className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold transition-all"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--space-primary)',
                            color: 'var(--space-primary-fg)',
                          }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    {m === 'light' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
                    <span className="capitalize">{m}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Space Accent Override */}
          <div className="mb-3">
            <div
              className="mb-1.5 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>Space Accent</span>
              <span>{spaceSelection === 'auto' ? `route: ${routeSpace ?? 'default'}` : 'locked'}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SPACE_OPTIONS.map((opt) => {
                const active = spaceSelection === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSpaceSelection(opt.id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-semibold transition-all"
                    style={{
                      backgroundColor: active ? 'var(--space-soft)' : 'var(--bg-subtle)',
                      color: active ? 'var(--space-text)' : 'var(--text-secondary)',
                      border: `1px solid ${active ? 'var(--space-border)' : 'transparent'}`,
                    }}
                  >
                    {opt.dot && (
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: opt.dot }}
                      />
                    )}
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Palette Presets */}
          <div className="mb-3">
            <div
              className="mb-1.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Palette Preset
            </div>
            <div className="grid gap-1">
              {PRESET_OPTIONS.map((p) => {
                const active = preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPreset(p.id)}
                    className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-all"
                    style={{
                      backgroundColor: active ? 'var(--space-soft)' : 'var(--bg-subtle)',
                      color: active ? 'var(--space-text)' : 'var(--text-secondary)',
                      border: `1px solid ${active ? 'var(--space-border)' : 'transparent'}`,
                    }}
                  >
                    <span>{p.label}</span>
                    <span
                      className="size-3.5 rounded-full"
                      style={{
                        backgroundColor: p.swatch,
                        border: '1px solid var(--border-strong)',
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Swatch Bar */}
          <div>
            <div
              className="mb-1.5 text-[10px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Live Tokens
            </div>
            <div className="grid grid-cols-7 gap-1">
              {SWATCH_TOKENS.map((s) => (
                <div
                  key={s.label}
                  title={s.label}
                  className="h-5 rounded-md"
                  style={{
                    backgroundColor: s.cssVar,
                    border: '1px solid var(--border-default)',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Collapse Theme Preview' : 'Open Theme Preview'}
        className="flex size-10 cursor-pointer items-center justify-center rounded-full shadow-lg transition-transform active:scale-95"
        style={{
          backgroundColor: 'var(--space-primary)',
          color: 'var(--space-primary-fg)',
          border: '1px solid var(--space-border)',
        }}
      >
        {isOpen ? <X className="size-4" /> : <Palette className="size-4" />}
      </button>
    </div>
  );
}
