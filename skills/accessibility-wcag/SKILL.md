---
name: accessibility-wcag
description: WCAG 2.1 AA rules for design and implementation, plus how to test with axe-core and keyboard checks. Use for UI design, frontend implementation, review and QA.
user-invocable: false
metadata:
  category: quality
---

# Accessibility (WCAG 2.1 AA)

**When to use:** designing screens, building components, reviewing UI, and QA.

## Build rules

- **Semantics first:** a native `<button>`, `<a href>`, `<label for>`, `<nav>`, `<main>`, and headings in order. ARIA only when no native element fits.
- **Names:** every interactive element has an accessible name. Icon buttons get `aria-label`. Images get `alt`, or `alt=""` if they are decorative.
- **Keyboard:** everything works with Tab, Shift+Tab, Enter, Space and Esc. The focus indicator is visible. Dialogs trap focus and restore it when they close. No keyboard traps.
- **Contrast:** at least 4.5:1 for body text, at least 3:1 for large text and UI components. Don't rely on color alone for meaning.
- **Forms:** visible labels; errors tied to fields with `aria-describedby`; errors announced through an `aria-live` region.
- **Motion:** respect `prefers-reduced-motion`. Nothing flashes more than 3 times per second.
- **Zoom:** usable at 200% zoom and at a 320 px width without horizontal scrolling.

## Test

- `@axe-core/playwright` on every screen and state. Threshold: **0 serious or critical** violations.
- A manual keyboard pass for each new flow, recorded in the QA report.
- Component tests use `getByRole`. If a test can't find something by role, that is often an accessibility bug.

**Bad:** `<div onClick={submit}>Pay</div>`. It can't be reached by keyboard, it has no role, and screen readers miss it.
