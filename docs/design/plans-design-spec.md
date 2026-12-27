
```markdown
# Plans & Goals Space — Production UI/UX Design Spec (Ofoq / أفق)

> **Design North Star:** Linear + Apple Fitness + Things 3 + roadmap.sh.
> **Strict Anti-AI-Slop Policy:** Zero neon glows, zero emojis in UI headers/buttons, zero nested card-in-card boxes, zero loud alert-green cards, zero native `<select>` or `<input type="date">`.
> **Direction & Theme:** Arabic RTL (`dir="rtl"`), Dark-first + Light mode support, strictly using Semantic Tokens from `src/index.css`.

---

## 0. Packages to Install First
```bash
npm install @xyflow/react @number-flow/react react-activity-calendar use-sound recharts

```

*(Already installed and must be used: `framer-motion`, `canvas-confetti`, `lucide-react`, `vaul`, `sonner`.)*

---

## 1. Visual Language & Strict Rules

### A) The 90/10 Color Rule

* **90% Neutral Surfaces:** `bg-bg-canvas` for page background, `bg-bg-surface` for primary cards, `bg-bg-subtle` for inset tracks/inputs.
* **10% Accent:** `--space-primary` (`bg-space-primary` / `text-space-text`) is reserved ONLY for:
1. The single primary CTA button per screen.
2. Active progress fills and the "You are here" active Roadmap node.
3. Active tab indicator (`layoutId`).


* **Borders over Shadows:** Separate cards using hairline `1px` borders (`border border-border-default`). Use `shadow-[var(--shadow-card)]` subtly; never use heavy drop shadows or colored box-shadows.
* **Iconography:** `lucide-react` ONLY with `strokeWidth={1.75}`. Never use emojis (`🎯`, `🧭`, `🚀`, `✅`) in titles, tabs, or buttons.

### B) Typography & Spacing Scale

* **Font:** `Tajawal` (Arabic), `Inter` (Latin), `font-mono tabular-nums` for ALL numbers, percentages, timers, and currency.
* **Page Title (`h1`):** `text-lg sm:text-2xl font-black tracking-tight text-text-primary`
* **Hero Title (`h2`):** `text-lg sm:text-xl font-black leading-snug text-text-primary`
* **Card Title (`h3`):** `text-sm sm:text-[15px] font-bold text-text-primary truncate`
* **Metadata / Subtitles:** `text-[11px] sm:text-xs font-medium text-text-muted`
* **Touch Targets:** Minimum `min-h-11` (`44px`) on all interactive mobile buttons.
* **Mobile Polish (`ux-patterns-playbook.md`):**
* All modals/drawers MUST use `ResponsiveOverlay` (`kind="details"` for views/filters, `kind="form"` for forms with `ConfirmOverlay` dirty guard + `useBackClose` + `blurActiveElement()`).
* Forms MUST use `src/components/ui/form-primitives.tsx` (ClickUp Sub-Sheets pattern) + `DatePicker`.
* Add `[&>*]:shrink-0` to every `<form>` and `shrink-0` to `overflow-hidden` cards.
* Hide keyboard hints on mobile with `hidden md:inline`.



---

## 2. Screen-by-Screen Architecture & Layout

### Topbar (Sticky Single-Row)

* **Classes:** `sticky top-0 z-[var(--z-sticky)] flex items-center justify-between gap-2 border-b border-border-default bg-bg-surface/92 px-3.5 py-2.5 backdrop-blur-md sm:px-5 sm:py-3`
* **Right (Start):** Back to `/spaces` (`md:hidden`) + Space Icon (`size-9 rounded-xl bg-space-soft text-space-text`) + `h1` ("الخطط والأهداف").
* **Left (End):** Two compact utility pills:
1. **Reward Vault Pill:** `Trophy` icon + animated points balance (`<NumberFlow />` in `font-mono tabular-nums`). Opens Reward Vault Drawer/View.
2. **Daily Shutdown Pill:** `Moon` icon + "إغلاق اليوم" (`hidden sm:inline`). Subtle highlight (`border-space-border bg-space-soft text-space-text`) after 8:00 PM.



---

### Screen 1: Focus Cockpit (`PlansOverview.tsx`) — Bento Grid

Replace the old equal-height cards with a **12-column Bento Grid** (`grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5`):

#### 1.1 Smart Context Hero Card (`lg:col-span-8`)

* **Container:** `rounded-3xl border border-border-default bg-bg-surface p-5 sm:p-6 relative overflow-hidden` (subtle `AmbientPattern` at `opacity-[0.04]`, NO loud gradients).
* **Time-Aware Logic:** Reads current local hour and picks ONE recommended active step:
* `04:00 – 07:30`: Faith / Quran plan ("أصفى وقت في يومك — خطوة الفجر").
* `16:30 – 19:00`: Active Learning course ("وقت هادئ بين المغرب والعشاء").
* `19:00 – 22:00`: Career / .NET plan ("جلسة مركزة قصيرة قبل إغلاق اليوم").
* Fallback: Highest-priority active plan's next step.


* **Content Layout (Clean, single surface, no inner boxes):**
* Top row: Subtle status pill (`bg-bg-subtle text-text-muted text-[11px] font-bold px-2.5 py-1 rounded-full`) + Plan category label.
* Main Title (`h2`): The exact next step title (e.g., `كتابة Tasks API Controller`).
* **"Why" Anchor:** One calm line directly below in `text-xs sm:text-sm text-text-muted` (e.g., `"لأنك تبني طريقك لوظيفة أفضل واستقرار مادي"`).
* **Action Row (`mt-5 flex flex-wrap items-center gap-2.5`):**
* Primary CTA: `min-h-11 px-5 rounded-xl bg-space-primary hover:bg-space-primary-hover text-space-primary-fg text-xs sm:text-sm font-black` → **`ابدأ جلسة (45 د)`** (launches Focus Timer).
* Secondary CTA: `min-h-11 px-4 rounded-xl border border-border-default bg-bg-subtle text-text-primary text-xs font-bold` → **`تسخين (10 د)`** (10-min friction breaker).
* Tertiary subtle button: `توثيق إنجاز` (opens Proof-of-Work micro-log).





#### 1.2 Momentum Module (`lg:col-span-4`)

* **Container:** `rounded-3xl border border-border-default bg-bg-surface p-5 flex flex-col justify-between gap-4`
* **Top Half — 3 Concentric Rings (`recharts` `RadialBarChart`):**
* Ring 1 (Outer): إيماني (`--space-primary` or `#14b8a6` worship token).
* Ring 2 (Middle): مهني (`#60a5fa` work token).
* Ring 3 (Inner): صحي (`#22d3ee` health token).
* Center/Side Legend: Clean `tabular-nums` percentages + Streak counter (`Flame` icon + `<NumberFlow />` days) + **Streak Freeze badge** (`Snowflake` icon, e.g. `2 تجميد متاح`).


* **Bottom Half — 30-Day Consistency Heatmap (`react-activity-calendar`):**
* Compact 30-day horizontal grid using neutral-to-space-primary color scale.
* Supports 3 intensity levels: `0` (empty), `1` (Minimum Viable Day — light tint), `2` (Full Day — solid `--space-primary`).
* Low-Energy Mode Toggle at bottom: subtle switch `"يوم حد أدنى (طاقة منخفضة)"` that scales daily targets down guilt-free.



#### 1.3 Active Focus Plans (`lg:col-span-12`)

* **Section Header:** `تركيزي الآن (3/3)` + `+ خطة جديدة` button.
* **Grid:** `grid-cols-1 md:grid-cols-3 gap-4` (No empty orphan space).
* **Card Anatomy (Flat, clean, zero nested boxes):**
* `rounded-2xl border border-border-default bg-bg-surface p-4 sm:p-5 hover:border-space-border transition-colors cursor-pointer flex flex-col justify-between gap-4`
* **Header:** Category icon (`size-9 rounded-xl bg-bg-subtle text-text-secondary`) + Plan Title (`h3`) + **Partner Avatar Stack** (if shared via `share_grants`, max 2 avatars + `+N`).
* **Progress & Predictive ETA:**
* Thin progress bar (`h-1.5 rounded-full bg-bg-subtle` with `bg-space-primary` fill) + `<NumberFlow />%`.
* Predictive ETA line (`text-[11px] text-text-muted`): e.g., `"بمعدلك الحالي: متوقع الانتهاء خلال 7 أسابيع"`.


* **Financial Plan Variant:** Replaces ETA with `<NumberFlow />` current/target amount + sleek inline quick-deposit row (`+100` / `+500` in `bg-bg-subtle hover:bg-space-soft text-xs font-bold rounded-lg h-8 px-3`).
* **Footer:** Hairline `border-t border-border-subtle pt-3 flex items-center justify-between`: Next step preview (truncated) + `فتح الخريطة` (`ArrowLeft` icon).



---

### Screen 2: Visual Roadmap & Proof of Work (`PlanRoadmapView.tsx`)

Clicking any plan opens its dedicated **Visual Roadmap** (inspired by `roadmap.sh`):

* **Desktop (`>= 768px`) — Interactive Node Graph (`@xyflow/react`):**
* Clean dot-grid canvas (`bg-bg-canvas`), smooth Bezier edges (`stroke: var(--border-strong)`).
* **3 Node States:**
1. `completed`: `bg-bg-subtle border-border-default text-text-muted` + `CheckCircle2` icon (`text-success-text`).
2. `active` ("أنت هنا"): `bg-bg-surface border-2 border-space-primary text-text-primary` + subtle pulsing dot.
3. `locked` (Upcoming): `bg-bg-canvas border border-dashed border-border-default text-text-muted opacity-70`.


* Supports linear milestones (`PlanMilestone.order`) + optional branch nodes (linked `LearningItem` courses or `LifeTask` items).


* **Mobile (`< 768px`) — Vertical Path:**
* Automatically renders a clean vertical timeline (`border-s-2 border-border-default ms-4 ps-5 space-y-3`) with the exact same 3 node states for effortless thumb scrolling.


* **Proof of Work Sheet (`ResponsiveOverlay` `kind="form"`):**
* Clicking an `active` node opens a focused sheet instead of instant blind-checking:
* **Option A (Focus Session):** Start a `10m Warm-up` or `45m Deep Focus` timer. Logs directly to `LifeTask.focusSessions` (`actualMinutes`). On completion: plays subtle chime (`use-sound`), triggers `celebrateCalmly()`, awards Reward Vault points.
* **Option B (Micro-Log Proof):** If completed offline (e.g., Quran memorization), user writes 1 short sentence (`"اكتب سطراً واحداً عما أنجزته..."`) to unlock completion + points.





---

### Screen 3: Reward Vault (`RewardVaultOverlay.tsx` / Tab)

* **Aesthetic:** Apple Wallet / Notion Gallery.
* **Header:** Large animated point balance (`<NumberFlow />` نقطة) with subtitle `"نقاط مكتسبة من جلسات التركيز وإثبات الإنجاز الفعلي فقط"`.
* **Grid:** `grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4`.
* **Reward Card:**
* Clean `rounded-2xl border border-border-default bg-bg-surface p-4`.
* Icon/Cover + Title (e.g., `شراء العجلة`, `كيبورد ميكانيكال`, `خروجة ويك إند`) + Cost (`1,000 نقطة`).
* Progress bar showing current points vs cost.
* **States:** `locked` (shows remaining points needed) → `unlocked` (border turns `border-space-primary`, button `استحققتها — استلام المكافأة` triggers subtle confetti + chime) → `claimed` (archived with date).


* **Storage:** Store in `planMetaStore.ts` (Phase 1) with deterministic point calculation from real `focusSessions` + completed `PlanMilestone` / `LearningLog` entries.

---

### Screen 4: Daily Shutdown Ritual (`DailyShutdownOverlay.tsx`)

* **Container:** `ResponsiveOverlay` (`kind="form"`, calm dimmed backdrop). Takes **< 60 seconds** in 3 clean steps:
1. **Step 1 — Pause & Reflect:** Displays user's `"Why"` anchor in calm typography (`text-base sm:text-lg font-bold`), today's 3 Rings summary, and completed steps count.
2. **Step 2 — Guilt-Free Rollover:** Lists any unfinished plan tasks from today with 1-click chips: `لبكرة` | `للويك إند` | `للانتظار`.
3. **Step 3 — Lock Tomorrow's First Step:** User picks **1 single node/step** from their active Roadmaps to pin for tomorrow morning (6:20 AM) into `day_plans`.


* **Final CTA:** `إغلاق اليوم` (`Moon` icon) → saves shutdown log, plays soft sound, closes cleanly.



---

## 3. Sharing & Accountability Integration (`share_grants`)

Leverage the existing `share_grants` table (`goal_plan_id` column) with two clean modes:

1. **Shared Goal (`permission: 'edit'`):** Both partners (e.g., user + spouse) can complete milestones or add financial deposits (e.g., Emergency Fund, Umrah). Activity shows partner's avatar/name.
2. **Accountability / Mentor (`permission: 'view'`):** Partner sees the Roadmap progress and Proof-of-Work micro-logs in read-only mode, with a single non-intrusive **"تشجيع" (Clap/Nudge)** button that sends a `milestone` tier notification.

**UI Touchpoints:**

* Add a subtle `Share2` icon button in the Plan Roadmap header (opens extracted shared `QuickShareModal` scoped to `goalPlanId`).
* Display a compact Partner Avatar Stack (`size-6 rounded-full ring-2 ring-bg-surface`) on shared plan cards in `PlansOverview`.
* **Privacy Guard:** Notifications for plan milestones MUST be scoped strictly to partners sharing that specific `goal_plan_id` (never broadcast to `home` partners).

---

## 4. Architectural Constraints & Execution Plan

### Mandatory Boundaries (`check-boundaries.mjs`)

* `src/features/plans/` MUST NOT import from `home`, `work`, `worship`, `health`, `today`, or `progress`.
* No new `.css` files (Tailwind classes only, or `.tokens.css` variables only).
* Extract shared Focus Timer logic to `src/components/focus/` and shared Sharing primitives (`shareModel`, `shareRepository`, `QuickShareModal`) from `features/home/sharing/` to `src/db/sharing/` and `src/components/sharing/` (with re-exports in `home` to avoid breaking existing imports).

### Recommended 3-Phase Execution

* **Phase 1 (Focus Cockpit + Visual Polish):** Install the 5 packages, strip all emojis & nested boxes, rebuild `PlansOverview.tsx` with the Bento Grid (Smart Context Hero, `recharts` 3 Rings, `react-activity-calendar` Heatmap, `@number-flow/react`, Predictive ETA, Low-Energy toggle).
* **Phase 2 (Visual Roadmap + Proof of Work + Reward Vault + Daily Shutdown):** Build `PlanRoadmapView.tsx` (`@xyflow/react` desktop + vertical mobile path), Focus Timer / Micro-Log Proof sheet (using `LifeTask.focusSessions`), `RewardVaultOverlay.tsx`, and `DailyShutdownOverlay.tsx` (wired to `day_plans`).
* **Phase 3 (Plan Sharing Activation):** Extract sharing core to shared layer, add Supabase migration for `has_plan_share_access` RLS + `goal_plan_id`-scoped notifications, and wire Partner Avatar Stack + Share button into Plans.
* **Verification after each phase:** Run `npm run check:boundaries`, `npm run test`, and `npm run lint` (0 errors).

