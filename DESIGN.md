# VIT AP Campus Events — Design System

> **Source:** Stitch Project `projects/15254726632537303586` (`VIT-AP-Campus-Events`)  
> **Design System Asset:** `assets/canvas_node_node_1605344029271179088` (`VIT AP Campus Events — Design System`)  
> **Exported Reference:** [vit_ap_campus_events_design_system.md](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/stitch_vit_ap_campus_events/stitch_vit_ap_campus_events/vit_ap_campus_events_design_system.md) (verified identical to Stitch MCP `designMd`)  
> **Canonical Tokens:** [design-system/tokens.json](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/design-system/tokens.json) · [design-system/tokens.css](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/design-system/tokens.css)

---

## 1. Overview

VIT AP Campus Events is the official university event discovery platform for the VIT-AP University student community (*"Everything happening on campus. One place."*). Inspired by the craft of Linear, Luma, Vercel, and Apple, the system pairs a disciplined monochromatic surface architecture with deep burgundy accents reserved for primary actions and active states.

The visual language prioritizes generous whitespace, crisp `1px` hairline borders, editorial typography, and immersive event posters. It avoids excessive gradients, glassmorphism, neon colors, and oversized rounded cards, delivering a focused, startup-grade experience across desktop, tablet, and mobile viewports in both light and dark modes.

---

## 2. Colors & Light / Dark Themes

The palette is anchored in a warm/neutral zinc surface scale for surfaces, typography, and hairline borders, punctuated by **Deep Burgundy** (`#7C1D2E`) as the brand accent. Status colors are reserved strictly for event lifecycle states (`Happening Today`, `Closing Soon`, `Upcoming`, `Registration Closed`, `Completed`) and system feedback.

### Shared Brand & Status Tokens

| Token | Value | Foreground (`on-*`) | Usage |
|---|---|---|---|
| `burgundy` | `#7C1D2E` | — | Core brand accent |
| `burgundy-soft` | `#9E2A3F` | — | Soft burgundy accent |
| `success` | `#15803D` | `#FFFFFF` | Success / published states |
| `warning` | `#B45309` | `#FFFFFF` | Closing soon / warning states |
| `info` | `#1D4ED8` | `#FFFFFF` | Informational states |

### Light vs. Dark Mode Surface & Semantic Tokens

All 28 exported HTML screens implement `darkMode: 'class'` via Tailwind configuration and match the canonical token table below with zero hex discrepancies.

| Token | Light Mode | Dark Mode |
|---|---|---|
| `primary` | `#7C1D2E` | `#E26B78` |
| `on-primary` | `#FFFFFF` | `#3B0611` |
| `primary-container` | `#FDF2F4` | `#4C101B` |
| `on-primary-container` | `#5D031A` | `#FFDADB` |
| `secondary` | `#18181B` | `#FAFAFA` |
| `on-secondary` | `#FFFFFF` | `#121214` |
| `secondary-container` | `#F4F4F5` | `#242428` |
| `on-secondary-container` | `#18181B` | `#FAFAFA` |
| `tertiary` | `#52525B` | `#A1A1AA` |
| `on-tertiary` | `#FFFFFF` | `#121214` |
| `error` | `#BA1A1A` | `#FCA5A5` |
| `on-error` | `#FFFFFF` | `#450A0A` |
| `error-container` | `#FEE2E2` | `#7F1D1D` |
| `on-error-container` | `#7F1D1D` | `#FEE2E2` |
| `success-container` | `#DCFCE7` | `#052E16` |
| `on-success-container` | `#14532D` | `#86EFAC` |
| `warning-container` | `#FEF3C7` | `#451A03` |
| `on-warning-container` | `#78350F` | `#FCD34D` |
| `background` | `#FAF9F6` | `#121214` |
| `on-background` | `#18181B` | `#F4F4F5` |
| `surface` | `#FFFFFF` | `#18181B` |
| `surface-dim` | `#F3F1EC` | `#121214` |
| `surface-bright` | `#FFFFFF` | `#27272A` |
| `surface-container-lowest` | `#FFFFFF` | `#121214` |
| `surface-container-low` | `#FAF9F6` | `#18181B` |
| `surface-container` | `#F3F1EC` | `#1F1F23` |
| `surface-container-high` | `#E7E4DD` | `#27272A` |
| `surface-container-highest` | `#D8D4CB` | `#3F3F46` |
| `on-surface` | `#18181B` | `#F4F4F5` |
| `surface-variant` | `#F3F1EC` | `#1F1F23` |
| `on-surface-variant` | `#52525B` | `#A1A1AA` |
| `outline` | `#71717A` | `#71717A` |
| `outline-variant` | `#E5E2DA` | `#27272A` |
| `inverse-surface` | `#18181B` | `#FAF9F6` |
| `inverse-on-surface` | `#FAF9F6` | `#18181B` |

---

## 3. Typography

VIT AP Campus Events uses **Geist** across display, headline, title, body, and label roles, paired with **Geist Mono** (with `tabular-nums`) for dates, countdowns, deadlines, and prize pools.

- **Loaded in all 28 screens via Google Fonts:**
  `https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&display=swap`

| Token | Font Family | Size | Weight | Line Height | Letter Spacing |
|---|---|---|---|---|---|
| `display-lg` | Geist | `48px` | `600` | `54px` | `-1.2px` |
| `display-lg-mobile` | Geist | `32px` | `600` | `38px` | `-0.8px` |
| `headline-lg` | Geist | `32px` | `600` | `40px` | `-0.6px` |
| `headline-lg-mobile` | Geist | `24px` | `600` | `30px` | `-0.4px` |
| `headline-md` | Geist | `24px` | `600` | `32px` | `-0.4px` |
| `title-lg` | Geist | `18px` | `600` | `26px` | `-0.2px` |
| `title-md` | Geist | `16px` | `600` | `24px` | `-0.1px` |
| `body-lg` | Geist | `16px` | `400` | `24px` | `0px` |
| `body-md` | Geist | `14px` | `400` | `21px` | `0px` |
| `body-sm` | Geist | `13px` | `400` | `18px` | `0px` |
| `label-lg` | Geist | `14px` | `500` | `20px` | `0px` |
| `label-md` | Geist | `12px` | `500` | `16px` | `0.1px` |
| `label-sm` | Geist | `12px` | `500` | `16px` | `0.2px` |
| `mono-md` | Geist Mono | `13px` | `500` | `18px` | `0px` |
| `mono-sm` | Geist Mono | `12px` | `500` | `16px` | `0.2px` |

---

## 4. Layout & Spacing

- **Desktop Grid:** Fixed-max-width 12-column grid (`max-w-[1240px]` centered, `24px` page margins, `24px` grid gutters).
- **Tablet (`768px`):** Collapses 3-column event grids to 2 columns.
- **Mobile (`390px`):** Single-column fluid stack with `16px` horizontal padding and a fixed bottom navigation bar (`64px` height + safe area).

| Token | Value |
|---|---|
| `gutter-xs` | `4px` |
| `gutter-sm` | `8px` |
| `gutter-md` | `16px` |
| `gutter-lg` | `24px` |
| `gutter-xl` | `32px` |
| `section` | `48px` |
| `page-margin` | `24px` |

---

## 5. Elevation, Shapes & Motion

### Elevation & Depth
- **Low-Contrast Hairline Outlines & Tonal Surface Stepping** instead of heavy drop shadows or glassmorphism.
- Cards rest on `surface` over `background` with `1px solid` `outline-variant` borders; hover states transition border color to `outline`.

### Shapes (`rounded`)

| Token | Value | Typical Usage |
|---|---|---|
| `sm` | `6px` | Compact tags |
| `DEFAULT` | `8px` | Buttons and form inputs |
| `md` | `12px` | Event cards, posters, tables |
| `lg` | `16px` | Large containers |
| `full` | `9999px` | Status pills and filter chips |

### Motion & Micro-interaction

| Token | Duration | Delay | Timing Function |
|---|---|---|---|
| `state-change` | `120ms` | `0ms` | `ease-out` |
| `surface-enter` | `200ms` | `0ms` | `cubic-bezier(0.2, 0, 0, 1)` |
| `surface-exit` | `150ms` | `0ms` | `cubic-bezier(0.3, 0, 1, 1)` |

All transitions respect `prefers-reduced-motion`; decorative looping animations are avoided.

---

## 6. Iconography & Brand Assets

### Icon Font & Verified Icon Set
- **Icon Font:** Google **Material Symbols Outlined** (`https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block`).
- **58 unique icons verified across the 28 exported screens:**
  `add`, `add_circle`, `arrow_back`, `arrow_forward`, `block`, `bookmark`, `bug_report`, `calendar_add_on`, `calendar_month`, `calendar_today`, `campaign`, `category`, `check`, `check_circle`, `chevron_left`, `chevron_right`, `close`, `content_copy`, `dark_mode`, `dashboard`, `delete`, `dock_to_right`, `edit`, `edit_document`, `event_busy`, `event_note`, `expand_more`, `explore`, `fact_check`, `gavel`, `group`, `history`, `inbox`, `key`, `lock`, `logout`, `mail`, `manage_accounts`, `mark_email_read`, `menu`, `monitoring`, `open_in_new`, `person`, `person_add`, `public`, `publish`, `receipt_long`, `schedule`, `search`, `settings`, `share`, `shield`, `tune`, `upcoming`, `upload_file`, `verified`, `verified_user`, `visibility`.
- **Inline Brand SVGs:** Google OAuth "G" mark (`#4285F4`, `#34A853`, `#FBBC05`, `#EA4335`) embedded in [student_login/code.html](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/stitch_vit_ap_campus_events/stitch_vit_ap_campus_events/student_login/code.html) and [student_sign_up/code.html](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/stitch_vit_ap_campus_events/stitch_vit_ap_campus_events/student_sign_up/code.html).

### Local Logo Assets
- **Light Mode Logo:** [assets/logo-light.png](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/assets/logo-light.png) (`1254 × 1254` PNG, copied from [a_polished_high_quality_white_mode_promo_2aee7d.png/screen.png](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/stitch_vit_ap_campus_events/stitch_vit_ap_campus_events/a_polished_high_quality_white_mode_promo_2aee7d.png/screen.png))
- **Dark Mode Logo:** [assets/logo-dark.png](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/assets/logo-dark.png) (`1254 × 1254` PNG, copied from [file_0000000046948211987f160cf3c26b04_a19d9e.png/screen.png](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/stitch_vit_ap_campus_events/stitch_vit_ap_campus_events/file_0000000046948211987f160cf3c26b04_a19d9e.png/screen.png))

---

## 7. Imported Components

Canonical HTML component sticker sheets imported directly from Stitch `manifestJson`:

- **Button** — [components/button.html](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/components/button.html)
  - Present: `button-primary`, `button-secondary`, `button-tertiary`, `button-destructive`, `button-icon`, `button-with-icon`
- **Card** — [components/card.html](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/components/card.html)
  - Present: `card-elevated`, `card-action`, `card-interactive`
  - Absent from `manifestJson` (referenced in `designMd` text): `card-interactive-2`
- **Chip** — [components/chip.html](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/components/chip.html)
  - Present: `chip-filter-active`, `chip-action`, `chip-with-icon`, `chip-input`
- **Input Field** — [components/input-field.html](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/components/input-field.html)
  - Present: `input-field-text`, `input-field-icon`
- **Table** — [components/table.html](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/components/table.html)
  - Present: `table-interactive`
  - Absent from `manifestJson` (referenced in `designMd` text): `table-standard`, `table-selectable`

---

## 8. Canonical Token Reconciliation & Export Audit

Using `design-system/tokens.json` and the canonical YAML tables as the source of truth:

1. **Surface & Background Prose Drift in `designMd`:** The prose under *Elevation & Depth* in `vit_ap_campus_events_design_system.md` mentions `#111113` / `#09090B` (dark) and `#FAFAFA` (light background). The canonical YAML tokens—and all 28 exported HTML screens—consistently use `#FAF9F6` / `#FFFFFF` (light) and `#121214` / `#18181B` (dark).
2. **`outline` Token Naming:** `tokens.json` defines `outline` as a shared color (`#71717A`), while the exported HTML Tailwind configs define `light-outline: '#71717A'` and `dark-outline: '#71717A'` (identical hex).
3. **`backdrop-blur` Guideline Exception:** `DESIGN.md` Don'ts forbids `backdrop-blur`, yet [public_homepage_mobile/code.html](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/stitch_vit_ap_campus_events/stitch_vit_ap_campus_events/public_homepage_mobile/code.html) contains `backdrop-blur` in its exported markup. Preserved verbatim pending future cleanup.
4. **Inconsistent Light Logo URLs & Missing Header Logo:**
   - 24 screens use `ALJJyrBkTSE8...` (`block dark:hidden`) + `ALJJyrBXRq4...` (`hidden dark:block`).
   - 3 screens (`student_login`, `student_sign_up`, `submit_an_event`) use an alternate light-mode `lh3.googleusercontent.com` URL (`ALJJyrAk8mu...`).
   - `create_event_form` omits the header logo `<img>` and renders a *Back to Admin Dashboard* link instead.
5. **Broken Relative Favicon Path:** All 28 screens reference `<link rel="icon" type="image/png" href="../../uploads/a_polished_high_quality_white_mode_promo-2aee7d.png">`, which points to Stitch's internal `uploads/` path rather than [assets/logo-light.png](file:///c:/Users/jpava/Desktop/Pavan/Projects/VIT-AP%20Campus%20Events/assets/logo-light.png).

---

## 9. Voice, Content Strategy & Guardrails

- **Tone:** Direct, editorial, campus-native; free of corporate buzzwords (*"Elevate"*, *"Reimagine"*) or casual slang.
- **Capitalisation:** Sentence case for UI labels, navigation items, section headers, and buttons; Title Case for official event names and club/department names.
- **Consistent Terminology:** `Event`, `Organizer`, `Registration Deadline`, `Saved Events`, `Venue`.
- **Action Labels:** Verb phrases (`Register Now`, `View Details`, `Add to Calendar`, `Save Event`, `Publish Event`).
- **Dates & Currency:** `DD MMM YYYY · HH:MM` (e.g., `14 Dec 2026 · 10:00 AM`) and `₹` with `tabular-nums`.
- **Do:** Use `1px` hairline borders (`border-light-outline-variant dark:border-dark-outline-variant`), `16:10` or `4:3` poster aspect ratios, and `light-*` / `dark:*` token pairs on all elements.
- **Don't:** Use heavy gradients, `backdrop-blur` glassmorphism, neon colors, `rounded-3xl` cards, or place admin controls in the public navbar (keep admin access limited to the discreet shield icon in the footer).
