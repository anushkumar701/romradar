---
name: romradar-ui-patterns
description: ROMRadar's design system and page patterns (neat, clean, mobile-first, accessible) including the release detail page layout. Use when building or editing any page or component in web/.
---

# UI patterns

## Design system
- Tailwind only. Tokens as CSS variables in globals.css; one accent color (teal/green starting point #0F9D8A); neutral greys; light and dark via prefers-color-scheme with a manual toggle saved in localStorage (try/catch).
- One font: Inter via next/font/google. Rounded-xl cards with a 1px border, no heavy shadows, pill badges, visible focus rings, 44px tap targets, skeleton loaders.
- WCAG AA contrast, keyboard navigation, aria-labels, respect prefers-reduced-motion. No autoplay, pop-ups, modals, infinite scroll or extra trackers.
- Prefer server components with generateMetadata; keep client components small.

## Release page (/roms/[id])
- "At a glance" block with labeled fields (ROM, Device with codename, Android version, ROM version, build date, variant, official/unofficial, maintainer, size, SHA256 with copy). Missing values read "Not provided by the maintainer".
- Buttons that name the host ("Download · SourceForge"); raw URLs only in tooltips; external links use rel="noopener noreferrer".
- "Where this came from": source type, name, "View original post" link, posted and last-checked dates; mark the primary source.
- "Before you flash": firmware, GApps, install notes, known bugs, each labeled; empty ones say "Not specified, check the maintainer's post".
- "Trust and verification": codename check, link verified N days ago, open-report status.

## Screenshots
Order: release photos, resolved screenshot link, ROM-level gallery (labeled "ROM screenshots (UI may differ on your device)"), otherwise nothing. Use loading="lazy", referrerPolicy="no-referrer", hide only failed images, and always show the credit link.
