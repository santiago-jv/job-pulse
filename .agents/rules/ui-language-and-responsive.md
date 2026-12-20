---
trigger: glob
globs:
  - "src/components/**/*.tsx"
  - "src/app/**/page.tsx"
---

# UI Language, Design System & Mobile Responsive Rules (`jobpulse`)

1. **Spanish User-Facing Copy**:
   - All visible labels, buttons, statuses, tooltips, empty states, toasts, push prompts, and error messages MUST be written in natural, clear **Spanish**.
   - Code identifiers, prop names, comments, and types remain strictly **English**.

2. **Apple-Style Minimalism & Clarity**:
   - Maintain the existing light surface palette (`#f5f5f7` canvas, `#ffffff` Bento cards, `#e5e5ea` hairline borders, `#0071e3` accent, tabular numerals for KPIs).
   - Keep optimistic interactions fast (e.g., auto-marking pending vacancies on click with an Undo toast).

3. **Mobile-First Spacing (`360px`+)**:
   - Header action buttons (especially admin view toggles, refresh, push bell, logout) must have clean spacing (`gap-2`), wrap gracefully or hide verbose labels on narrow screens (`hidden sm:inline`), and avoid overlapping or cramped touch targets.
   - Never allow unintended horizontal page overflow (`overflow-x-hidden` on root containers, `min-w-0` on flex/grid children).
   - Keep `VacancyFilter`, `VacancyTier`, `VacancyStatus`, and `AppliedFlag` typed from `@/domain/enums`.
