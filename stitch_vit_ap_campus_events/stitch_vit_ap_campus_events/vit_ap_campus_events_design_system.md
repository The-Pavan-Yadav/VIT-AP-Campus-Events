---
name: "VIT AP Campus Events Design System"
description: "A refined monochromatic editorial design system with subtle deep burgundy accents for VIT-AP University's event discovery platform."
---

## Overview

VIT AP Campus Events is the official university event discovery platform for the VIT-AP University student community ("Everything happening on campus. One place."). Inspired by the craft of Linear, Luma, Vercel, and Apple, the system pairs a disciplined monochromatic surface architecture with deep burgundy accents reserved for primary actions and active states.

The visual language prioritizes generous whitespace, crisp 1px hairline borders, editorial typography, and immersive event posters. It avoids excessive gradients, glassmorphism, neon colors, and oversized rounded cards, delivering a focused, startup-grade experience across desktop, tablet, and mobile viewports in both light and dark modes.

## Colors

The palette is anchored in a pure monochromatic zinc-neutral scale for surfaces, typography, and hairline borders, punctuated by **Deep Burgundy** (`#7C1D2E`) as the brand accent. Status colors are used strictly for event lifecycle states (Happening Today, Closing Soon, Upcoming, Registration Closed, Completed).

- **Primary (Deep Burgundy):** Reserved for primary calls to action (Register Now, Publish Event), active navigation indicators, and key focus states.
- **Monochromatic Surfaces:** Crisp white and off-white tiers in light mode; deep obsidian charcoal tiers (never pure `#000000` on cards) in dark mode to prevent halation.
- **Hairline Borders:** Subtle `outline-variant` borders define card boundaries and table rows without heavy drop shadows.

```yaml
colors:
  burgundy: "#7C1D2E"
  burgundy-soft: "#9E2A3F"
  success: "#15803D"
  on-success: "#FFFFFF"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  info: "#1D4ED8"
  on-info: "#FFFFFF"
  light:
    primary: "#7C1D2E"
    on-primary: "#FFFFFF"
    primary-container: "#FDF2F4"
    on-primary-container: "#5D031A"
    secondary: "#18181B"
    on-secondary: "#FFFFFF"
    secondary-container: "#F4F4F5"
    on-secondary-container: "#18181B"
    tertiary: "#52525B"
    on-tertiary: "#FFFFFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FEE2E2"
    on-error-container: "#7F1D1D"
    success-container: "#DCFCE7"
    on-success-container: "#14532D"
    warning-container: "#FEF3C7"
    on-warning-container: "#78350F"
    background: "#FAF9F6"
    on-background: "#18181B"
    surface: "#FFFFFF"
    surface-dim: "#F3F1EC"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#FAF9F6"
    surface-container: "#F3F1EC"
    surface-container-high: "#E7E4DD"
    surface-container-highest: "#D8D4CB"
    on-surface: "#18181B"
    surface-variant: "#F3F1EC"
    on-surface-variant: "#52525B"
    outline: "#71717A"
    outline-variant: "#E5E2DA"
    inverse-surface: "#18181B"
    inverse-on-surface: "#FAF9F6"
  dark:
    primary: "#E26B78"
    on-primary: "#3B0611"
    primary-container: "#4C101B"
    on-primary-container: "#FFDADB"
    secondary: "#FAFAFA"
    on-secondary: "#121214"
    secondary-container: "#242428"
    on-secondary-container: "#FAFAFA"
    tertiary: "#A1A1AA"
    on-tertiary: "#121214"
    error: "#FCA5A5"
    on-error: "#450A0A"
    error-container: "#7F1D1D"
    on-error-container: "#FEE2E2"
    success-container: "#052E16"
    on-success-container: "#86EFAC"
    warning-container: "#451A03"
    on-warning-container: "#FCD34D"
    background: "#121214"
    on-background: "#F4F4F5"
    surface: "#18181B"
    surface-dim: "#121214"
    surface-bright: "#27272A"
    surface-container-lowest: "#121214"
    surface-container-low: "#18181B"
    surface-container: "#1F1F23"
    surface-container-high: "#27272A"
    surface-container-highest: "#3F3F46"
    on-surface: "#F4F4F5"
    surface-variant: "#1F1F23"
    on-surface-variant: "#A1A1AA"
    outline: "#71717A"
    outline-variant: "#27272A"
    inverse-surface: "#FAF9F6"
    inverse-on-surface: "#18181B"
```

## Typography

VIT AP Campus Events uses **Geist** across all display, headline, title, and body levels for crisp geometric legibility and tight editorial tracking, paired with **Geist Mono** for dates, countdowns, prize pools, and tabular metrics. Every display/headline level above `32px` includes a `-mobile` counterpart.

```yaml
typography:
  display-lg:
    fontFamily: "Geist"
    fontSize: 48px
    fontWeight: 600
    lineHeight: 54px
    letterSpacing: -1.2px
  display-lg-mobile:
    fontFamily: "Geist"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 38px
    letterSpacing: -0.8px
  headline-lg:
    fontFamily: "Geist"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.6px
  headline-lg-mobile:
    fontFamily: "Geist"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Geist"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.4px
  title-lg:
    fontFamily: "Geist"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Geist"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Geist"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Geist"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-md:
    fontFamily: "Geist Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Geist Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
```

## Layout & Spacing

Desktop layouts use a **Fixed-Max-Width 12-column grid** (`max-w-[1240px]` centered with `24px` page margins and `24px` grid gutters). Tablet (`768px`) collapses 3-column event grids to 2 columns. Mobile (`390px`) uses a single-column fluid stack with `16px` horizontal padding and a fixed bottom navigation bar (`64px` height + safe area). All spacing follows a strict `4px` / `8px` base scale.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 48px
  page-margin: 24px
```

## Elevation & Depth

VIT AP Campus Events uses **Low-Contrast Hairline Outlines** and **Tonal Surface Stepping** rather than heavy drop shadows or glassmorphism. Cards sit on `surface` (`#FFFFFF` light / `#111113` dark) over `background` (`#FAFAFA` light / `#09090B` dark) with a crisp `1px solid` `outline-variant` border. Hover states subtly darken/lighten the border to `outline` without dramatic elevation jumps. Modals and dropdowns use a restrained 1px border plus a tight, low-opacity ambient shadow.

## Shapes

Corner radii are disciplined and architectural—never oversized or bubbly. Buttons and inputs use `8px` (`DEFAULT`), event cards and posters use `12px` (`md`), and status pills/category chips use `9999px` (`full`) or `6px` (`sm`) for compact tags.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, immediate, and understated. Interactive state changes (hover borders, bookmark toggles, theme switches) resolve within `120ms` using `ease-out`. Larger surface transitions (modals, drawers, confirmation dialogs) decelerate smoothly over `200ms`. No decorative looping animations; all transitions respect `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Direct, editorial, and campus-native—clear, energetic, and free of corporate buzzwords ("Elevate", "Reimagine") or student-project slang.
- **Capitalisation:** Sentence case for all UI labels, navigation items, section headers, and buttons; Title Case for official event names and club/department names.
- **Terminology:** Consistently use "Event", "Organizer", "Registration Deadline", "Saved Events", and "Venue" across all screens.
- **Button and action labels:** Action-oriented verb phrases (`Register Now`, `View Details`, `Add to Calendar`, `Save Event`, `Publish Event`).
- **Dates & numbers:** Use `DD MMM YYYY · HH:MM` (e.g., `14 Dec 2026 · 10:00 AM`) and `₹` for prize pools and fees with `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`

## Do's and Don'ts

- **Do** use crisp 1px hairline borders (`border-light-outline-variant dark:border-dark-outline-variant`) and generous whitespace.
- **Do** keep event posters in a consistent `16:10` or `4:3` aspect ratio on cards with subtle border framing.
- **Do** support both light and dark modes via `light-*` / `dark:*` token pairs on every surface and text element.
- **Don't** use excessive gradients, glassmorphism (`backdrop-blur`), neon colors, or oversized rounded cards (`rounded-3xl`).
- **Don't** place administrative controls in the public navigation bar; keep admin access limited to the discreet shield icon in the footer.
