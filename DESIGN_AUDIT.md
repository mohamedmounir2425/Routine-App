# UI & Color System Audit (`DESIGN_AUDIT.md`)

> **Role:** Senior Design Systems Architect  
> **Scope:** Read-only audit across `src/` and `index.html` (no source files were modified)  
> **Generated:** 2026-12-24

---

## Executive Summary & Architecture Snapshot

- **Files scanned:** **345** non-test source files (`src/**/*.{ts,tsx,css}` + `index.html`), including **8 CSS files**:
  - `src/index.css`
  - `src/App.css`
  - `src/features/today/today.css`
  - `src/features/worship/worship.tokens.css`
  - `src/features/home/home.tokens.css`
  - `src/features/home/home.css`
  - `src/features/home/inventory/inventory.css`
  - `src/features/home/recipes/recipes.css`
- **Headline Metrics:**
  - **289 unique hex codes** (**1,152** total occurrences)
    - `src/theme/dhikrThemes.ts`: **631** occurrences across **100** unique hexes
    - All other files: **521** occurrences across **217** unique hexes *(17 hexes overlap with `dhikrThemes.ts`)*
  - **203 unique functional color strings** (`rgba()`, `rgb()`, `color-mix()` — **252** total occurrences; **0** `hsl()`/`oklch()` uses)
  - **1,201 unique Tailwind color utility classes** (**8,345** total occurrences)
  - **Only 130 of 8,345 (1.56%)** Tailwind color classes use a `dark:` prefix — and **125 of those 130** live inside `src/features/home/`
  - **100% of raw neutral Tailwind usage is `slate-*`** (**1,326** uses across **99** files; **0** uses of `gray`, `zinc`, `neutral`, or `stone`)

### Six Parallel Styling & Token Systems Coexisting Simultaneously

1. **Global shadcn / Tailwind v4 semantic tokens** (`src/index.css` `:root` / `html.dark` + `@theme inline`) — used by `src/components/ui/*` and parts of `src/features/home/inventory/*` and `src/features/home/shopping/*`.
2. **Legacy dark-first raw Tailwind + Liquid Glass + `html.light !important` override patch** (`src/index.css` L222–L749) — dominates 7 of 9 feature spaces (`health`, `work`, `plans`, `progress`, `settings`, `spaces`, and parts of `today` & `components/common`).
3. **Ant Design v6 (`ConfigProvider` + `@ant-design/cssinjs`)** with **3 separate `ThemeConfig` factories**:
   - `src/shared/theme/applicationTheme.ts` (global defaults)
   - `src/features/home/homeTheme.ts` (reads `--home-*` via `getComputedStyle`)
   - `src/features/worship/worshipTheme.ts` (duplicates `worship.tokens.css` hex values in JS)
4. **Home Space Token System** (`src/features/home/home.tokens.css` + `home.css` + `inventory.css` + `recipes.css`): `--home-*` CSS variables mapped to `*-home-*` Tailwind utilities, with 2 palettes (`fresh` default teal/emerald + `warm` editorial cream/indigo). Note: `home.css` and `recipes.css` also commit pre-compiled Tailwind v4 `@property --tw-*` boilerplate.
5. **Worship Space Token System** (`src/features/worship/worship.tokens.css` + `worshipTheme.ts` + `.worship-card`/`.worship-inset` in `src/index.css`): `--w-*` CSS variables applied mostly via inline `style={{ ... }}` (**400** `var(--w-*)` references), with 2 palettes (`olive` default + `teal` alternate), plus **9 independent Dhikr reading themes** in `src/theme/dhikrThemes.ts`.
6. **Today Space Custom Stylesheet** (`src/features/today/today.css`): standalone BEM-style rules (`.today-*`, `.decision-*`, `.planning-*`) with **80** hardcoded hexes and **42** `rgba()` values, only **1** CSS variable (`--today-line`), and manual `html.light` overrides.

### Per-Feature Styling Adoption Matrix

| Area | Files | Raw TW Colors | Semantic TW | `*-home-*` TW | `dark:` Prefixed | Hex Occurrences | `rgba()`/`color-mix()` | `var(--*)` Refs |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `features/health` | 63 | 902 | 0 | 0 | 0 | 6 | 9 | 0 |
| `features/work` | 15 | 861 | 0 | 0 | 0 | 0 | 0 | 0 |
| `features/home` | 68 | 780 | 933 | 1,185 | 125 | 169 | 44 | 170 |
| `features/worship` | 37 | 657 | 99 | 0 | 0 | 145 | 57 | 400 |
| `features/plans` | 10 | 540 | 0 | 0 | 0 | 5 | 0 | 0 |
| `features/settings` | 11 | 427 | 0 | 0 | 0 | 0 | 0 | 0 |
| `features/today` | 25 | 392 | 0 | 0 | 0 | 81 | 43 | 17 |
| `features/progress` | 11 | 363 | 0 | 0 | 0 | 0 | 0 | 0 |
| `features/spaces` | 6 | 46 | 0 | 0 | 0 | 0 | 0 | 0 |
| `components` | 29 | 299 | 209 | 0 | 5 | 10 | 2 | 12 |
| `theme` (`dhikrThemes` + `spaceTheme`) | 2 | 622 | 0 | 0 | 0 | 631 | 0 | 0 |
| `src/index.css` | 1 | 0 | 0 | 0 | 0 | 88 | 85 | 64 |
| `src/App.tsx` | 1 | 16 | 0 | 0 | 0 | 1 | 12 | 0 |
| `src/App.css` | 1 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| `shared` | 6 | 3 | 0 | 0 | 0 | 12 | 0 | 0 |
| `context` | 1 | 7 | 0 | 0 | 0 | 0 | 0 | 0 |
| `index.html` | 1 | 4 | 0 | 0 | 0 | 1 | 0 | 0 |

---

## 1. Color Inventory

### 1.1 Backgrounds (Page Canvas, Overlays, Ambient Meshes, Fullscreen Sessions)

| Category | Value / Token | Mode / Scope | Primary Locations |
| :--- | :--- | :--- | :--- |
| **Hardcoded Hex** | `#070b14` | Dark global canvas (`--background`) | `src/index.css`, `src/App.tsx`, `WorkoutPlayer.tsx` |
| **Hardcoded Hex** | `#090d16` | PWA `<meta name="theme-color">` *(mismatches `#070b14`)* | `index.html` |
| **Hardcoded Hex** | `#f5f7fb` | Light global canvas (`--background`) | `src/index.css` |
| **Hardcoded Hex** | `#080b10` / `#0c1118` | Dark Home page / bg (`--home-page` / `--home-bg`, fresh) | `src/features/home/home.tokens.css` |
| **Hardcoded Hex** | `#f1f5f9` / `#f8fafc` | Light Home page / bg (fresh) | `src/features/home/home.tokens.css` |
| **Hardcoded Hex** | `#0b0d12` / `#101319` | Dark Home page / bg (warm palette) | `src/features/home/home.tokens.css` |
| **Hardcoded Hex** | `#efeae2` / `#f7f4ef` | Light Home page / bg (warm palette) | `src/features/home/home.tokens.css` |
| **Hardcoded Hex** | `#0c120e` / `#f5f1e8` | Dark / Light Worship canvas (`--w-bg`, olive default) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#071316` / `#f1f6f5` | Dark / Light Worship canvas (`--w-bg`, teal alternate) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#041415`, `#052a2c` | Fullscreen tasbeeh deep backgrounds | `ZenTasbeehTab.tsx`, `InlineTasbeehOverlay.tsx` |
| **Hardcoded Hex** | `#f6f1e4`, `#0b1512`, `#17130e`, `#0c101c`, `#11110f` *(+ 4 more)* | 9 Dhikr session reading theme `sessionBgHex` values | `src/theme/dhikrThemes.ts` |
| **RGB / RGBA / `color-mix`** | `radial-gradient(circle, rgba(16,185,129,0.25) ...)` / `rgba(5,150,105,0.10)` / `rgba(6,182,212,0.20)` / `rgba(14,116,144,0.08)` / `rgba(99,102,241,0.10)` *(dark)*; `rgba(16,185,129,0.09)` / `rgba(167,243,208,0.04)` / `rgba(56,189,248,0.07)` / `rgba(224,242,254,0.03)` / `rgba(129,140,248,0.07)` / `rgba(224,231,255,0.03)` *(light)* | 3 ambient fluid mesh orbs (12 `rgba()` stops) | `src/App.tsx` |
| **RGB / RGBA / `color-mix`** | `rgba(2, 6, 23, .8)` | `.planning-dialog-overlay` backdrop | `src/features/today/today.css` |
| **RGB / RGBA / `color-mix`** | `rgba(15, 23, 42, 0.4)` | Light-mode override for `.bg-black/80` backdrop | `src/index.css` |
| **RGB / RGBA / `color-mix`** | `rgba(245, 247, 251, 0.86)` | Light-mode sticky `<header>` background | `src/index.css` |
| **RGB / RGBA / `color-mix`** | `color-mix(in srgb, var(--home-bg) 88%, transparent)` | Light-mode `.home-topbar` | `src/features/home/home.css` |
| **RGB / RGBA / `color-mix`** | `radial-gradient(circle at 50% 42%, #1d2e20 0%, #0d1610 75%)`, `#203424 -> #0a120d`, `#243825 -> #132016`, `#273e28 -> #111d14`, `#0e3f40 -> #062123`, `#0e4748 -> #051f21`, `#0e4647 -> #062628`, `#0e4c4d -> #052224` | `--w-tap-bg` and `--w-fullscreen-bg` | `src/features/worship/worship.tokens.css` |

**Top Background Tailwind Classes:** `bg-[#070b14]`, `bg-slate-950` (33 uses, 16 files), `bg-slate-950/60` (17 uses, 10 files), `bg-slate-950/80` (16 uses, 13 files), `bg-black/80`, `bg-black/55`, `bg-black/45`, `bg-background`, `bg-home-page`, `bg-home-bg`.

---

### 1.2 Surfaces / Cards (Cards, Panels, Popovers, Docks, Inset Wells)

| Category | Value / Token | Mode / Scope | Primary Locations |
| :--- | :--- | :--- | :--- |
| **Hardcoded Hex** | `#0f172a` | Dark `--card` & AntD `colorBgContainer` | `src/index.css`, `applicationTheme.ts` |
| **Hardcoded Hex** | `#ffffff` | Light `--card`, `--popover`, `--home-panel`, `--w-surface-elevated` | `index.css`, `home.tokens.css`, `worship.tokens.css`, `applicationTheme.ts` |
| **Hardcoded Hex** | `#111827` | Dark `--popover` | `src/index.css` |
| **Hardcoded Hex** | `#1e293b` | Dark AntD `colorBgElevated` & scrollbar thumb | `applicationTheme.ts`, `src/index.css` |
| **Hardcoded Hex** | `#131c2e` / `#eef2f6` | Dark / Light `--muted` | `src/index.css` |
| **Hardcoded Hex** | `#121822` / `#18212f` / `#1e293a` / `#0e141d` | Dark Home panel / raised / hover / input (fresh) | `src/features/home/home.tokens.css` |
| **Hardcoded Hex** | `#161b23` / `#1d232e` / `#242b38` / `#13171f` | Dark Home panel / raised / hover / input (warm) | `src/features/home/home.tokens.css` |
| **Hardcoded Hex** | `#f2ede5` / `#eae3d8` | Light Home raised / hover (warm) | `src/features/home/home.tokens.css` |
| **Hardcoded Hex** | `#121b15` / `#16221b` / `#1c2a21` / `#152019` | Dark Worship panel / surface / elevated / sheet (olive) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#fbf8f1` / `#fffdf8` / `#f0ebe0` / `#e8e1d2` / `#fbf8f0` | Light Worship panel / surface / inset / hover / sheet (olive) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#0b1c20` / `#0f252a` / `#143036` / `#0c1f23` | Dark Worship panel / surface / elevated / sheet (teal) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#f9fcfb` / `#e8f0ee` / `#dce8e5` | Light Worship panel / inset / hover (teal) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#dce0d1` / `#e2e6d8` | Worship tasbeeh LCD screen (`--w-lcd-bg`) | `src/features/worship/worship.tokens.css` |
| **Hardcoded Hex** | `#0e1d25`, `#12202e`, `#101c2c`, `#0b1422` | Today progress ring center, select, dialog, input (dark) | `src/features/today/today.css` |
| **Hardcoded Hex** | `#14231e`, `#251f17`, `#151a2a`, `#1b1a17` *(etc.)* | Dhikr card surfaces | `src/theme/dhikrThemes.ts` |
| **RGBA** | `rgba(15, 23, 42, 0.50)` / `0.48` / `0.58` / `0.68` | `.liquid-glass`, `.liquid-glass-card`, `.liquid-glass-dock`, `.glass-card` | `src/index.css` |
| **RGBA** | `rgba(255, 255, 255, 0.06)` | `.liquid-glass-pill` | `src/index.css` |
| **RGBA** | `rgba(255, 255, 255, 0.92)` / `0.86` / `0.82` / `0.78` | Light-mode overrides for cards, dock, glass, navbar | `src/index.css` |
| **RGBA** | `rgba(15, 23, 42, 0.05)` / `0.04` | Light-mode overrides for `.bg-slate-800/*`, `.liquid-glass-pill` | `src/index.css` |
| **RGBA** | `rgba(15, 23, 42, .45)` / `.4` / `.66` / `.35`, `rgba(148, 163, 184, .06)` / `.03` / `.08`, `rgba(255, 255, 255, .75)` | Today hero, panels, decision shell, search, light overrides | `src/features/today/today.css` |
| **RGBA** | `rgba(255, 250, 238, 0.045)` / `0.08`, `rgba(255, 255, 255, 0.045)` / `0.08` | `--w-surface-inset` and `--w-surface-hover` | `src/features/worship/worship.tokens.css` |

**Top Surface Tailwind Classes:** `bg-white/5` (190 uses, 41 files), `bg-home-raised` (92 uses, 19 files), `bg-home-panel` (90 uses, 22 files), `bg-card` (57 uses, 19 files), `bg-slate-900` (42 uses, 26 files), `bg-slate-800` (32 uses, 14 files), `bg-muted/35` (29 uses, 4 files), `bg-white/10` (27 uses, 14 files), `bg-slate-900/60` (17 uses, 9 files), `bg-white` (16 uses, 9 files), `bg-home-selection` (15 uses, 9 files), `bg-secondary` (12 uses, 6 files). Overall `bg-white/*`: **338** uses (55 files); `bg-slate-*`: **240** uses (61 files).

---

### 1.3 Text (Headings, Body, Muted, Inverted, Links, Accents)

| Category | Value / Token | Mode / Scope | Primary Locations |
| :--- | :--- | :--- | :--- |
| **Hardcoded Hex** | `#f1f5f9` / `#f8fafc` | Dark `--foreground` / `--card-foreground` | `index.css`, `applicationTheme.ts`, `home.tokens.css` |
| **Hardcoded Hex** | `#0f172a` | Light `--foreground` / `--card-foreground` | `index.css`, `applicationTheme.ts`, `home.tokens.css`, `today.css` |
| **Hardcoded Hex** | `#94a3b8` | Dark muted text across 4 files | `index.css`, `home.tokens.css`, `today.css`, `applicationTheme.ts` |
| **Hardcoded Hex** | `#526075` | Light `--muted-foreground` *(diverges below)* | `src/index.css` |
| **Hardcoded Hex** | `#475569` | Light `colorTextSecondary` & `.today-muted` | `applicationTheme.ts`, `today.css` |
| **Hardcoded Hex** | `#64748b` | Light `--home-muted` & `.text-slate-500` override | `home.tokens.css`, `index.css`, `today.css` |
| **Hardcoded Hex** | `#334155` | Light override for `.text-slate-300` | `src/index.css` |
| **Hardcoded Hex** | `#cbd5e1` / `#e2e8f0` | Dark secondary / empty heading ink | `src/features/today/today.css` |
| **Hardcoded Hex** | `#f5f2ea` / `#cbc5b5` / `#938e7f` | Dark Worship primary / secondary / muted (olive) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#1f241b` / `#484d41` / `#767465` | Light Worship primary / secondary / muted (olive) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#f4f8f8` / `#c5d6d6` / `#849e9f` | Dark Worship primary / secondary / muted (teal) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#112423` / `#35504e` / `#617c7a` | Light Worship primary / secondary / muted (teal) | `worship.tokens.css`, `worshipTheme.ts` |
| **Hardcoded Hex** | `#1a2117` | Tasbeeh LCD ink (`--w-lcd-ink`) | `src/features/worship/worship.tokens.css` |
| **Hardcoded Hex** | `#f2f3f6` / `#9da4b4` & `#1c1917` / `#665e53` | Home warm palette dark / light text & muted | `src/features/home/home.tokens.css` |
| **Hardcoded Hex** | `#888` | Unused Vite boilerplate (`.read-the-docs`) | `src/App.css` |

**Top Text Tailwind Classes:** `text-slate-400` (462 uses, 88 files), `text-white` (343 uses, 95 files), `text-muted` / `text-muted-foreground` (233 uses, 35 files), `text-home-muted` (207 uses, 23 files), `text-home-text` (204 uses, 21 files), `text-slate-300` (187 uses, 58 files), `text-foreground` (183 uses, 22 files), `text-emerald-400` (130 uses, 55 files), `hover:text-white` (127 uses, 45 files), `text-primary` (118 uses, 16 files), `text-slate-950` (90 uses, 42 files), `text-slate-500` (82 uses, 29 files), `text-sky-400` (55 uses, 21 files), `text-slate-200` (54 uses, 21 files), `text-amber-400` (49 uses, 29 files), `text-emerald-300` (47 uses, 36 files), `text-teal-400` (46 uses, 20 files), `text-amber-300` (45 uses, 28 files), `text-indigo-400` (44 uses, 16 files), `text-secondary` (35 uses, 12 files), `text-rose-400` (29 uses, 20 files), `placeholder:text-slate-500` (16 uses, 7 files).

*(Note: `text-slate-*` totals **939** uses across **93** files; `text-white` variants total **489** uses across **98** files.)*

---

### 1.4 Borders & Focus Rings

| Category | Value / Token | Mode / Scope | Primary Locations |
| :--- | :--- | :--- | :--- |
| **Hardcoded Hex** | `#e2e8f0` | Light `--border` | `src/index.css` |
| **Hardcoded Hex** | `#cbd5e1` | Light `--input` & AntD light `colorBorder` | `src/index.css`, `applicationTheme.ts` |
| **Hardcoded Hex** | `#334155` | Dark AntD `colorBorder` | `src/shared/theme/applicationTheme.ts` |
| **Hardcoded Hex** | `#10b981` / `#34d399` | Light / Dark `--ring` | `src/index.css` |
| **Hardcoded Hex** | `#6ee7b7` | Active focus/border ring | `src/features/today/today.css` |
| **Hardcoded Hex** | `#a7f3d0` | Light `--home-green-border` | `src/features/home/home.tokens.css` |
| **RGBA** | `rgba(148, 163, 184, 0.16)` / `0.22` | Dark `--border` / `--input` | `src/index.css` |
| **RGBA** | `rgba(148, 163, 184, .17)` | `--today-line` | `src/features/today/today.css` |
| **RGBA** | `rgba(148, 163, 184, 0.14)` / `0.24` | Dark `--home-border` / `--home-border-strong` (fresh) | `src/features/home/home.tokens.css` |
| **RGBA** | `rgba(15, 23, 42, 0.09)` / `0.16` | Light `--home-border` / `--home-border-strong` (fresh) | `src/features/home/home.tokens.css` |
| **RGBA** | `rgba(255, 255, 255, 0.08)` / `0.10` / `0.12` / `0.18` | `.liquid-glass*` borders & hover borders | `src/index.css` |
| **RGBA** | `rgba(235, 226, 204, 0.1)` / `0.18` *(dark)*; `rgba(94, 84, 62, 0.14)` / `0.25` *(light)* | Worship `--w-border` / `--w-border-strong` (olive) | `src/features/worship/worship.tokens.css` |
| **RGBA** | `rgba(255, 255, 255, 0.09)` / `0.18` *(dark)*; `rgba(15, 76, 70, 0.12)` / `0.24` *(light)* | Worship `--w-border` / `--w-border-strong` (teal) | `src/features/worship/worship.tokens.css` |

**Top Border Tailwind Classes:** `border-white/10` (257 uses, 50 files), `border-home-border` (172 uses, 24 files), `border-border` (128 uses, 25 files), `border-white/5` (81 uses, 31 files), `border-primary` (82 uses, 16 files), `border-slate-800` (64 uses, 18 files), `border-emerald-500/30` (39 uses, 28 files), `border-white/15` (31 uses, 12 files), `border-slate-800/80` (31 uses, 14 files), `focus:border-sky-500/50` (28 uses, 6 files), `border-emerald-500/40` (23 uses, 19 files), `border-border/70` (22 uses, 7 files), `border-transparent` (22 uses, 15 files), `border-amber-500/30` (19 uses, 14 files), `border-white/20` (18 uses, 12 files), `border-rose-500/30` (15 uses, 12 files), `border-sky-500/30` (15 uses, 10 files), `border-destructive` (10 uses, 9 files).  
**Ring / Shadow Color Families:** `emerald` (72 uses, 32 files), `sky` (16), `amber` (13), `indigo` (11), `ring` (8), `cyan` (5), `primary` (5), `teal` (4).

---

### 1.5 Buttons & Interactive Accents (Primary, Secondary, Space Accents, Gradients)

| System / Role | Light Mode Hex | Dark Mode Hex | Notes / Locations |
| :--- | :--- | :--- | :--- |
| **Global Primary (`--primary`)** | `#059669` (fg `#ffffff`) | `#10b981` (fg `#022c22`) | `src/index.css` |
| **AntD Global Primary** | `#047857` | `#34d399` | `src/shared/theme/applicationTheme.ts` *(mismatches `index.css`)* |
| **Secondary Accent** | `#eef2ff` / fg `#312e81`, accent `#6366f1` | `#192136` / fg `#e0e7ff`, accent `#818cf8` | `src/index.css` |
| **Home Button (`fresh`)** | `#0f766e` (hover `#0d9488`, fg `#ffffff`) | `#14b8a6` (hover `#2dd4bf`, fg `#042f2e`) | `src/features/home/home.tokens.css` |
| **Home Button (`warm`)** | `#4c5fd5` (hover `#3f51c4`, fg `#ffffff`) | `#7c8dff` (hover `#96a4ff`, fg `#0d1126`) | `src/features/home/home.tokens.css` |
| **Today Primary (`.today-primary`)** | `#6ee7b7` (hover `#a7f3d0`, fg `#052e2b`); active page `#10b981` | `#6ee7b7` (hover `#a7f3d0`, fg `#052e2b`) | `src/features/today/today.css` |
| **Worship Primary (`olive`)** | `#567330` (gold `#a67c2e`) | `#7ca04f` (gold `#d4ad54`) | `worship.tokens.css`, `worshipTheme.ts` |
| **Worship Primary (`teal`)** | `#136f63` (gold `#b8841e`) | `#17a88e` (gold `#f5b727`) | `worship.tokens.css`, `worshipTheme.ts` |
| **Decorative / SVG / Brand Hexes** | — | — | `HomeDuotoneIcons.tsx` (53 hexes); `ZenTasbeehTab.tsx` (16) & `InlineTasbeehOverlay.tsx` (12) metallic gold gradients (`#fff7b8`, `#f7c12c`, `#c9850c`, `#8f5804`, `#f5c342`); `planTemplates.ts` (5: `#059669`, `#0d9488`, `#0284c7`, `#d97706`, `#6366f1`); `Navbar.tsx` (6 SVG logo hexes); `AuthModal.tsx` (4 Google logo hexes); `CircularTimer.tsx` (4); `RecipeDialog.tsx` (6 incl. `#ef4444`); `App.css` (3 unused Vite hexes: `#646cffaa`, `#61dafbaa`, `#888`). |

**Top Button / Interactive Tailwind Classes:** `bg-home-button` (27), `hover:bg-home-button` (19), `bg-primary` (19), `bg-primary/10` (23), `bg-emerald-500` (30), `from-emerald-500` (45), `to-teal-400` (26), `to-teal-500` (17), `shadow-emerald-500/25` (22), `bg-sky-500` (17), `bg-indigo-500/20` (18).  
**Gradient Families (`from`/`via`/`to`):** `teal` (82 uses, 42 files), `emerald` (70 uses, 35 files), `indigo` (32 uses, 12 files), `cyan` (22 uses, 15 files), `amber` (15), `sky` (13), `orange` (8), `purple` (7), `violet` (6), `yellow` (5), `blue` (4), `fuchsia` (2).

---

### 1.6 Statuses (Summary Reference — see Section 4 for full matrix)

- **CSS Tokens:**
  - Global (`src/index.css`): `--success`, `--warning`, `--warning-foreground`, `--destructive`, `--destructive-foreground` *(no `--info` token exists)*
  - Home (`home.tokens.css`): `--home-green*`, `--home-warn*`, `--home-danger*`, `--home-error-bg/text`, `--home-info*`
  - Worship (`worship.tokens.css`): `--w-emerald*`, `--w-gold*`, `--w-indigo*`
- **Tailwind Families:**
  - Success: `emerald-*` (643 uses, 93 files), `teal-*` (146 uses, 32 files), `green-*` (0 uses)
  - Warning: `amber-*` (380 uses, 67 files), `orange-*` (28 uses, 8 files), `yellow-*` (11 uses, 2 files), `warning` (`text-warning` 27, `bg-warning/12` 8)
  - Error / Danger: `rose-*` (236 uses, 49 files), `red-*` (11 uses, 7 files), `destructive` (`text-destructive` 28, `bg-destructive` 23, `border-destructive` 10), `home-error` (5)
  - Info: `sky-*` (308 uses, 37 files), `indigo-*` (176 uses, 28 files), `cyan-*` (74 uses, 12 files), `blue-*` (14 uses, 2 files)

---

## 2. Inconsistencies Found

### 2.1 Six Competing Styling Systems & Intra-Feature Fragmentation
- **`src/features/home/`** mixes **3 color languages** inside the same space: `*-home-*` tokens (**1,185** uses), shadcn semantic tokens (**933** uses, mainly `inventory/` & `shopping/`), and raw Tailwind with `dark:` prefixes (**780** raw + **125** `dark:` uses, e.g. `HomeOverview.tsx`, `HomeCategoryVisuals.tsx`, `RecipeLibrary.tsx`).
- **`src/features/health/`** mixes Ant Design v6 (`HealthToday.tsx`, `NutritionPage.tsx`, `TrainingPlansPage.tsx`) with legacy `.liquid-glass-card` / `.liquid-button` / raw `slate` + `emerald` components (`TodayHeroCard.tsx`, `ExerciseLibrary.tsx`, `WeeklyPlanner.tsx`).
- **`src/features/worship/`** mixes `var(--w-*)` inline styles (**400** uses), Ant Design (`WorshipUIProvider`), raw Tailwind (**657** uses), semantic classes (**99** uses), and **9** standalone palettes in `src/theme/dhikrThemes.ts`.

### 2.2 Global Token Mismatch: `src/index.css` vs `applicationTheme.ts` vs `index.html`

| Token | `src/index.css` | `applicationTheme.ts` (AntD) | `today.css` | `home.tokens.css` (fresh) | `index.html` |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Primary (Light)** | `#059669` | `#047857` | `#10b981` (page pill) / `#6ee7b7` (CTA) | `#0f766e` | — |
| **Primary (Dark)** | `#10b981` | `#34d399` | `#6ee7b7` | `#14b8a6` | — |
| **Canvas (Dark)** | `#070b14` | — | — | `#080b10` / `#0c1118` | `#090d16` (`theme-color`), `bg-slate-950` (`body`) |
| **Elevated Surface (Dark)** | `#111827` (`--popover`) | `#1e293b` (`colorBgElevated`) | `#101c2c` (dialog) | `#121822` / `#18212f` | — |
| **Border (Dark)** | `rgba(148,163,184,0.16)` | `#334155` | `rgba(148,163,184,.17)` | `rgba(148,163,184,0.14)` | — |
| **Muted Text (Light)** | `#526075` | `#475569` | `#475569` | `#64748b` | — |

Additionally, `index.html` hardcodes `<html class="dark">` and `<meta name="theme-color" content="#090d16">` (which mismatches `#070b14` and never updates dynamically on theme switch).

### 2.3 Conflicting Space Brand Identities

| Space | `src/theme/spaceTheme.ts` | `src/components/common/Navbar.tsx` | Space Token Files / Feature Code |
| :--- | :--- | :--- | :--- |
| **Worship** | **Emerald** | **Amber / Orange** | **Olive & Gold** (default) / **Deep Teal & Gold** (`worship.tokens.css`) |
| **Home** | **Amber** | **Emerald / Teal** | **Teal** (`fresh`) / **Indigo** (`warm`) in `home.tokens.css`; **Sky** progress ring in `HomeOverview.tsx` |
| **Health** | **Teal** | **Cyan / Emerald** | AntD default **Emerald** (`applicationTheme.ts`) + legacy Emerald/Teal |
| **Work** | **Sky** | **Indigo / Sky** | Raw **Sky / Amber / Rose** in `WorkOverview.tsx` |
| **Plans** | **Indigo** | **Violet / Fuchsia** | Raw **Indigo / Teal / Emerald** in `features/plans/*` |

### 2.4 Fragile Light Mode `!important` Patch Layer & Real Visual Bugs (`src/index.css` L473–L749)

1. **Global `.text-white` hijacking:** `html.light .text-white { color: var(--foreground) !important; }` turns white text on colored primary buttons, badges, and gradients into dark `#0f172a` unless locally overridden (e.g., `home.css` L202 had to fight back with `color: #ffffff !important`, then override again in light mode at L247).
2. **Invisible white-alpha utilities in Light Mode:** `border-white/10` (**257** uses, 50 files), `bg-white/5` (**190** uses, 41 files), `border-white/5` (**81** uses, 31 files), `hover:bg-white/10` (**45** uses), `border-white/15` (**31** uses), and `bg-white/10` (**27** uses) have **zero** `html.light` overrides, resulting in washed-out or invisible dividers and surfaces on light backgrounds.
3. **Broken modal backdrop override:** `html.light .bg-slate-950\/85` (`src/index.css` L557) forces `background-color: var(--muted) !important` (`#eef2f6` solid opaque), breaking `WorkOverview.tsx` and `ProjectHubModal.tsx` modal backdrops in Light Mode. Meanwhile `bg-slate-950/80` (**16** uses in 13 files including `Modal.tsx`, `AuthModal.tsx`, `PlanModal.tsx`, `TodayPreferencesModal.tsx`) is **omitted** from the override list, leaving near-opaque dark backdrops while `bg-black/80` switches to translucent `rgba(15,23,42,0.4)`.
4. **Unmapped palette families in Light Mode:** `index.css` overrides `--color-teal/emerald/cyan/sky/amber-*` under `html.light`, but leaves `rose-*` (**236** uses), `indigo-*` (**176**), `orange-*` (**28**), `violet-*` (**26**), `blue-*` (**14**), `yellow-*` (**11**), and `red-*` (**11**) untouched — causing low-contrast pastel text (`text-rose-300`, `text-indigo-300`, `text-amber-200`) on light surfaces.
5. **Incomplete input light-mode selector:** `index.css` L715–L720 only targets `input[type="text|number|url|time"]`, missing `search`, `email`, `password`, and `date`.
6. **Conflicting focus outlines:** `index.css` L791–L798 globally strips `outline: none !important` from all `input` and `textarea` elements, fighting shadcn `Input` and keyboard focus accessibility; `home.css` declares both `outline: 2px` (L42) and `outline: 3px` (L91).

### 2.5 Border Radius, Control Height & Z-Index Inconsistencies
- **Border Radius scatter:** `rounded-xl` (**611** uses, 128 files), `rounded-2xl` (**398**, 115 files), `rounded-full` (**361**, 79 files), `rounded-lg` (**178**, 65 files), `rounded-3xl` (**104**, 62 files), `rounded` (**65**), `rounded-md` (**40**), `rounded-home-*` (**16**), plus arbitrary pixel radii: `[6px]`, `[7px]`, `[8px]`, `[10px]`, `[12px]`, `[14px]`, `[18px]`, `[20px]`, `[22px]`, `[24px]`, `[26px]`, `[32px]`, `[48px]`, and `28px` (`.today-hero`, `WorshipBottomSheet`).
- **Button heights:** shadcn `Button` `h-10` (40px, `rounded-xl`), AntD global `controlHeight: 44` (`borderRadius: 12`), Home/Worship AntD `controlHeight: 40` (`borderRadius: 12`), `.today-primary`/`.today-secondary` `padding: .7rem 1rem` (`12px`), mobile `HomeButton` `min-h-[33px]` (`rounded-lg`).
- **Z-index layering conflicts:**
  - `z-40`: `Navbar`, `BottomNavBar`, `HomeSpace`
  - `z-50`: shadcn `Dialog` / `Drawer` / `Sheet`, `AuthModal`, Plans/Health/Today ad-hoc modals
  - `z-[100]`: `common/Modal`, `PlanningDialog`, `WorkOverview`, `ProjectHubModal`, `WorkProjectModal`, `WorkoutPlayer`
  - `z-[120]`: `DeskBreakModal`
  - `z-[1200]`: `HomeModal`
  - `1300`: Home AntD `zIndexPopupBase`
  - `z-[2000]`: `ZenTasbeehTab`
  - `z-[2500]`: `WorshipBottomSheet`
  - `z-[2600]`: `InlineTasbeehOverlay`
  - `3000`: Worship AntD `zIndexPopupBase`
  *(Result: shadcn `Dialog`/`Drawer` at `z-50` stacks **below** `common/Modal` at `z-[100]` and far below `HomeModal` at `z-[1200]` and AntD popups.)*

### 2.6 Dead / Redundant CSS & Typography Drift
- `src/App.css` still contains unused Vite starter rules (`.logo`, `#646cffaa`, `#61dafbaa`, `#888`).
- `.glass-card` and `.glass-card-hover` in `src/index.css` (L399–L415) have **0** usages in `src/`.
- `src/features/home/home.css` and `src/features/home/recipes/recipes.css` commit pre-compiled Tailwind v4 `@property --tw-*` boilerplate (~95 lines each).
- **Font stack drift:** `index.css` uses `'Tajawal', 'Inter', system-ui, ...`; `home.tokens.css` uses `'Tajawal', 'IBM Plex Sans Arabic', system-ui, sans-serif` (yet `IBM Plex Sans Arabic` is **not** loaded in `index.html`); `Modal.tsx`, `PlanModal.tsx`, and `sonner.tsx` hardcode `font-['Tajawal']`.
- **Disabled button cursor mismatch:** `today.css` (L4) and `home.css` (L87) set `button:disabled { cursor: wait; opacity: .55; }` (showing a busy spinner even for invalid forms), while shadcn `Button` uses `disabled:pointer-events-none disabled:opacity-50` and `.today-page-btn:disabled` uses `cursor: not-allowed`.

---

## 3. Component Variants Inventory

### 3.1 Cards (7 Distinct Variants)

| Variant | Uses / Files | Source / Styling | Surface & Radius |
| :--- | :--- | :--- | :--- |
| **shadcn `<Card>`** | 14 uses / 4 files (`home/inventory/*`, `home/shopping/*`) | `src/components/ui/card.tsx` | `bg-card border-border rounded-2xl shadow-[var(--shadow-card)]` |
| **Legacy `.liquid-glass-card`** | 118 uses / 48 files (`health`, `work`, `plans`, `progress`, `settings`, `spaces`, `Modal`, `AuthModal`) | `src/index.css` (+ `.liquid-glass` base used 6× in 6 files; `.glass-card` unused) | Dark `rgba(15,23,42,0.48)` + `blur(28px)` + inset highlights; Light `rgba(255,255,255,0.92)` |
| **Home Panel Cards** | 93 uses / 22 files (`features/home/*`) | `bg-home-panel` / `bg-home-raised` + `.home-card-shadow` | `border-home-border`, `rounded-home-panel` (18px) or `rounded-2xl`/`xl` |
| **Worship Cards** | 16 uses / 6 files (`features/worship/*`) + extensive inline styles | `.worship-card` / `.worship-inset` (`index.css`) & `var(--w-surface)` | `var(--w-surface)`, `border: 1px solid var(--w-border)`, `blur(22px)` |
| **Today Custom Cards** | 11 uses / 3 files (`features/today/*`) | `.today-hero`, `.today-panel`, `.today-space-card`, `.decision-shell`, `.decision-goal` | Radii `16px`/`18px`/`20px`/`24px`/`28px`; Dark `rgba(15,23,42,.4–.66)`, Light `rgba(255,255,255,.75)` or `#fff` |
| **Ant Design `<Card>`** | 10 uses / 4 files (`HealthToday`, `NutritionPage`, `NutritionSummaryCard`, `TrainingPlansPage`) | `antd` + `applicationTheme.ts` | Inherits AntD `colorBgContainer`, `borderRadius: 12` |
| **Ad-hoc Tailwind Cards** | Widespread across `work`, `plans`, `settings`, `progress`, `today` | Hand-rolled classes (`bg-slate-900/60`, `bg-white/5`, `border-white/10`, `border-slate-800`) | Varies per file |

### 3.2 Buttons (6 Distinct Systems)

| System | Uses / Files | Variants & Sizes |
| :--- | :--- | :--- |
| **shadcn `<Button>`** | 86 uses / 11 files (`home/inventory`, `home/shopping`, `ResponsiveOverlay`) | `default`, `soft`, `destructive`, `outline`, `secondary`, `ghost`, `link`; sizes `default` (`h-10`), `sm` (`h-8.5`), `lg` (`h-12`), `icon` (`40×40`) |
| **Ant Design `<Button>` (direct)** | 117 uses / 19 files (`health`, `home`, `worship`) | Inherits space or global AntD theme |
| **`<HomeButton>` / `<HomeAntButton>`** | 44 uses / 9 files (`features/home/*`) | Wraps AntD `Button`: `primary`, `secondary`, `text`, `danger` + mobile overrides (`min-h-[33px] rounded-lg`) |
| **Today CSS Buttons** | 34 uses / 8 files (`today`, `spaces`) | `.today-primary`, `.today-secondary`, `.today-page-num` |
| **Legacy `.liquid-button`** | 16 uses / 10 files (`health`, `EmptyState`) | Convex emerald gloss shadow `rgba(16,185,129,0.35)` |
| **Raw `<button>` (ad-hoc)** | **658 uses / 115 files** | Gradient emerald/teal CTAs (`text-slate-950`), `bg-white/5 hover:bg-white/10` ghosts, `bg-rose-500/10 text-rose-400` danger buttons, Worship inline `--w-*` buttons |

### 3.3 Badges / Pills (5 Distinct Systems)

| System | Uses / Files | Styling |
| :--- | :--- | :--- |
| **shadcn `<Badge>`** | 29 uses / 8 files (`home/inventory`, `home/shopping`) | `default`, `soft`, `secondary`, `accent`, `destructive`, `outline`; `rounded-full` |
| **Ant Design `<Tag>`** | 26 uses / 10 files (`health/*`, `home/*`) | AntD tag styling *(note: AntD `<Badge>` has **0** uses)* |
| **Legacy `.liquid-glass-pill`** | 94 uses / 42 files (`Navbar`, `SpaceContextBar`, `health`, `work`, `plans`, `progress`, `settings`) | `rgba(255,255,255,0.06)` + `blur(16px)` + `border-white/10` |
| **`spaceTheme` Pills** | 26 uses / 5 files (`SpaceContextBar`, `SpacesPage`, `TodayItemCard`, `TodaySpacePickerModal`, `spaceTheme.ts`) | `cardPillClass` / `badgeBgClass` (`bg-{color}-500/10 border-{color}-500/20 text-{color}-400`) |
| **Ad-hoc Tailwind Pills & `HomeCategoryVisuals`** | Widespread | `rounded-full`/`lg`/`md` with `bg-{color}-500/10–20 text-{color}-300–400 border-{color}-500/20–40` (plus `dark:` pairs in `HomeCategoryVisuals.tsx`) |

### 3.4 Inputs & Form Controls (5 Distinct Systems)

| System | Uses / Files | Styling |
| :--- | :--- | :--- |
| **shadcn `<Input>` / `<Textarea>`** | 33 uses / 8 files (`Input`); 3 uses / 3 files (`Textarea`) | `h-11 rounded-xl border-input bg-card text-foreground placeholder:text-muted-foreground` |
| **Ant Design Controls (direct)** | 91 uses / 18 files (`health`, `home`, `worship`) | `<Input>`, `<Input.TextArea>`, `<Select>`, `<InputNumber>`, `<DatePicker>` |
| **Home Wrapper Inputs** | 9 uses / 5 files (`features/home/*`) | `HomeInput`, `HomeSearchInput`, `HomeCompactSearch`, `HomeSelect`, `HomeTextArea` (wrapping AntD) |
| **Today / Planning CSS Inputs** | `src/features/today/*`, `PlanningDialog` | `.today-search`, `.today-toolbar select`, `.planning-field input/select` (dark `#0b1422`/`#12202e`, light `#f8fafc`) |
| **Raw HTML Controls** | 112 `<input>` (39 files), 27 `<select>` (17 files), 7 `<textarea>` (6 files) | Hand-styled with `bg-slate-950/60`, `bg-white/5`, `border-white/10`, `border-slate-800`, `focus:border-emerald-500/50` or `focus:border-sky-500/50` |

### 3.5 Modals, Drawers & Sheets (7 Distinct Architectures)

| Variant | Uses / Files | Underlying Tech | Backdrop | Container Surface & Radius | Z-Index | Responsive Mobile Behavior |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`ResponsiveOverlay` + `ConfirmOverlay`** | 12 + 5 uses (9 + 5 files) | Radix `Dialog`/`Sheet` + Vaul `Drawer` | `bg-black/55 backdrop-blur-[2px]` | `bg-card border-border rounded-3xl` / `rounded-t-3xl` | `z-50` | Bottom `Drawer` on `<768px`, `Dialog`/`Sheet` on desktop |
| **Legacy `common/Modal.tsx`** | 3 uses (`CompletionModal`, `TodayWorkoutModal`, `WorkTaskModal`) | Custom Portal | `bg-slate-950/80 backdrop-blur-md` | `liquid-glass-card rounded-3xl border-white/15` | `z-[100]` | Centered modal with `p-3` |
| **`PlanningDialog`** | 4 uses (`SpaceManagementDialog`, `TodayDecisionPanel`, `TodayQuickAddModal`, `TodaySpacePickerModal`) | Radix `Dialog` + `today.css` | `rgba(2,6,23,.8) blur(8px)` | `#101c2c` / `#fff`, `rounded-[24px]` | `z-100 / 101` | Centered `calc(100% - 2rem)` |
| **`HomeModal`** | 4 uses (`KeyboardShortcutsModal`, `HomeWorkflowDialog`, `RecipeDialog`, `QuickShareModal`) | Custom Portal | `bg-slate-950/60 backdrop-blur-[2px]` | `.home-modal` `rounded-2xl` | `z-[1200]` | Bottom sheet (`rounded-b-none`) on `<640px` |
| **`WorshipBottomSheet`** | 11 uses / 6 files (`features/worship/*`) | Custom Portal | `bg-black/45 backdrop-blur-md` | `var(--w-sheet-bg)`, `rounded-t-[28px] sm:rounded-[26px]` | `z-[2500]` | Bottom sheet on mobile, centered card on `sm+` |
| **Ant Design `<Modal>` & `<Drawer>`** | 16 uses / 14 files (`health`, `home`, `worship`) | AntD overlay portal | AntD default mask | Inherits `ConfigProvider` | `1000` (default) / `1300` (Home) / `3000` (Worship) | AntD defaults (`home-modal` turns bottom sheet on `<640px`) |
| **Ad-hoc `fixed inset-0` Modals** | 13+ files (`AuthModal`, `DeskBreakModal`, `ExerciseDetailsModal`, `RoutineBuilderModal`, `SessionDetailsModal`, `PlayerModals`, `MilestoneModal`, `PlanModal`, `PlanTaskModal`, `SpacesOnboardingModal`, `TodayPreferencesModal`, `ProjectHubModal`, `WorkProjectModal`, `WorkOverview`, `AzkarPlayer`, `InlineTasbeehOverlay`, `ZenTasbeehTab`) | Inline JSX (mostly no Portal / inconsistent focus trap) | Mixed: `bg-black/80`, `bg-slate-950/80`, `bg-slate-950/85`, `bg-black/75` | Mostly `liquid-glass-card rounded-3xl` | `z-50` to `z-[2600]` | Varies per file |

---

## 4. Status Colors

| State | Global CSS (`index.css`) | AntD Global (`applicationTheme.ts`) | Home Tokens (`home.tokens.css`) | Worship (`worship.tokens.css` / `worshipTheme.ts`) | Today (`today.css`) | Tailwind Utility Usage (TSX) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Success** | `--success`: `#059669` (L) / `#10b981` (D) *(identical to `--primary`)* | *Not overridden* (AntD default `#52c41a`) | `--home-green`: `#059669` (L) / `#34d399` (D); warm: `#139a57` / `#4cd68e` | `colorSuccess = primary` (olive `#567330`/`#7ca04f`, teal `#136f63`/`#17a88e`) | `#6ee7b7` / `#047857` | `emerald-*` (**643** uses, 93 files), `teal-*` (**146** uses, 32 files); `green-*`: **0** uses |
| **Warning** | `--warning`: `#d97706` (L, fg `#fff`) / `#f59e0b` (D, fg `#0f172a`) | *Not overridden* (AntD default `#faad14`) | `--home-warn`: `#b45309` (L, soft `#fef3c7`) / `#fbbf24` (D, soft `rgba(245,158,11,0.14)`) | `colorWarning = gold` (`#a67c2e`/`#d4ad54` olive; `#b8841e`/`#f5b727` teal) | `.decision-warning`: `#92400e` (L) / `#fcd34d` (D) on `rgba(245,158,11,.08)` | `amber-*` (**380** uses, 67 files), `text-warning` (27), `bg-warning/12` (8), `orange-*` (28), `yellow-*` (11) |
| **Error / Danger** | `--destructive`: `#e11d48` (L) / `#f43f5e` (D) *(Rose family)* | *Not overridden* (AntD default `#ff4d4f`) | `--home-danger` / `--home-error-text`: `#dc2626` (L) / `#f87171` & `#fca5a5` (D) *(Red family)*; `#ef4444` in `RecipeDialog.tsx` | *Not overridden* (AntD default `#ff4d4f`) | `.today-alert`: `#fda4af` on `rgba(244,63,94,.08)`, border `rgba(251,113,133,.35)` *(Rose family)* | `rose-*` (**236** uses, 49 files), `destructive` (`text` 28, `bg` 23, `border` 10), `red-*` (**11** uses, 7 files in `health/`), `text-home-error` (5) |
| **Info** | **MISSING** *(no `--info` or `--info-foreground` token)* | *Not overridden* (AntD default `#1677ff`) | `--home-info`: `#2563eb` (L, soft `#eff6ff`) / `#60a5fa` (D, soft `rgba(59,130,246,0.14)`) *(Blue family)* | `colorInfo = primary` (olive/teal) | None dedicated | Fragmented: `sky-*` (**308** uses, 37 files), `indigo-*` (**176** uses, 28 files), `cyan-*` (**74** uses, 12 files), `blue-*` (**14** uses, 2 files) |

### Key Status-Color Findings
- **Brand Primary vs. Success collision:** Global `--success` is literally identical to `--primary` (`#059669` / `#10b981`), making completed/success feedback visually indistinguishable from primary CTAs.
- **Rose vs. Red split for Danger:** Global shadcn uses **Rose** (`#e11d48` / `#f43f5e`, 236 uses), while Home uses **Red** (`#dc2626` / `#f87171` / `#ef4444`), `features/health/` leaks `red-*` (11 uses), and AntD defaults to `#ff4d4f`.
- **Missing global `--info` token:** Leads to 4 competing info/accent blues (`sky`, `indigo`, `cyan`, `blue`), two of which collide with space identities (`sky` = Work, `indigo` = Plans & `--secondary-accent`).
- **Warning collides with space branding:** `amber` is used for Warning states (380 uses) **and** as the `home` space identity in `spaceTheme.ts` **and** as the `worship` accent in `Navbar.tsx`.
- **Toast decoupling:** `src/components/ui/sonner.tsx` enables `richColors`, so toast status colors come from Sonner's internal palette rather than the app's semantic CSS tokens.

---

## 5. Key Structural Blockers for the Unified Theme Color System

1. **Replace the `html.light !important` patch layer with real semantic CSS tokens** so components never depend on `bg-white/5`, `border-white/10`, or `.text-white` being globally hijacked.
2. **Synchronize Ant Design (`applicationTheme.ts`) directly with root CSS variables** instead of duplicating mismatched hex values across 3 theme factories.
3. **Treat Space Themes as accent-token overrides** on one shared neutral surface/border/text system, resolving the conflicts between `spaceTheme.ts`, `Navbar.tsx`, `home.tokens.css`, and `worship.tokens.css`.
4. **Separate and standardize semantic status tokens:** differentiate `--primary` vs `--success`, standardize Danger on a single hue (Rose *or* Red), add `--info` / `--info-foreground`, and decouple Warning from Space identities.
5. **Consolidate overlapping UI primitives and define one z-index scale** across the 7 modal systems, 7 card systems, 6 button systems, and 5 input/badge systems.
6. **Prune dead/legacy styling assets:** remove unused Vite boilerplate (`src/App.css`), dead `.glass-card*` classes, committed Tailwind v4 `@property` blocks in `home.css`/`recipes.css`, load or remove `IBM Plex Sans Arabic`, and sync `index.html` `theme-color` dynamically with the active theme.
