
# App-Like Modern UI Rules
1. **No Hand-Rolled Primitives:** NEVER build custom modals, dropdowns, tabs, accordions, or drawers using raw HTML/CSS. Always install and use `shadcn/ui` (Radix UI) components.
2. **Icons & Visuals:** Always use `lucide-react` icons. Pair key icons with soft tinted backgrounds (e.g., `p-2 rounded-xl bg-primary/10 text-primary`) instead of bare icons. Use clean custom SVG patterns (subtle dot grids, soft radial mesh gradients) for hero sections and empty states so the UI feels alive, never flat.
3. **Micro-Interactions (Framer Motion):** Use `framer-motion` for tactile, app-like feedback:
   - Subtle press animation on interactive cards/buttons (`whileTap={{ scale: 0.97 }}`).
   - Smooth staggered entrance for lists/grids.
   - Use `layoutId` for active tab indicators.
4. **Native Mobile App Feel (Like Noon / Airbnb):**
   - On mobile (`< 768px`), replace heavy desktop modals with Bottom Sheets / Drawers (`shadcn Drawer` / `vaul`).
   - Use horizontal snap-scrolling (`flex overflow-x-auto snap-x no-scrollbar`) for categories, filters, and featured cards instead of stacking everything vertically.
   - Maintain smart information density: crisp spacing, clear visual hierarchy, sticky headers/bottom navigation where appropriate, and zero horizontal page overflow.
5. **Color & Surface Polish:** Use a cohesive theme with clear contrast between the page background (`muted/30` or subtle off-white/slate) and elevated white/surface cards with delicate `1px` borders and soft shadows.
6. **Follow the UX Patterns Playbook:** Before building or modifying any form, modal, bottom sheet, picker, keyboard-interactive view, or toast in any space, consult and reuse the documented patterns and shared primitives in `docs/architecture/ux-patterns-playbook.md`.