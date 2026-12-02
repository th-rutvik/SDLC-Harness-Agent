---
name: visual-regression
description: How to compare implemented screens with Figma frames or approved baselines using Playwright screenshots and pixelmatch, with stable rendering and sensible thresholds.
user-invocable: false
metadata:
  category: quality
---

# Visual regression

**When to use:** QA, for every screen changed in the sprint.

## Sources of truth

1. **A Figma file exists:** export the mapped frame (Figma MCP `get_screenshot` or image export) at the same viewport.
2. **No Figma file:** the screenshot approved at the previous G5 is the baseline. Store it under `e2e/__screenshots__/`.

## Rules

- **Stable rendering:**
  - fixed viewport (1280×800 desktop, 390×844 mobile)
  - `prefers-reduced-motion`, and animations disabled
  - fonts loaded first
  - frozen clock
  - synthetic data that doesn't change between runs
- **Compare** with `expect(page).toHaveScreenshot()` (pixelmatch). Default `maxDiffPixelRatio: 0.01`. Mask dynamic regions (dates, avatars).
- **Figma vs implementation** won't match pixel for pixel. Report differences in layout, spacing (> 4 px), color (outside tokens), typography and missing elements, with side-by-side images in the QA report.
- **Updating a baseline** needs a reason (an approved design change or a CR). Never just update until the test is green.

**Bad:** a 5% threshold on a full-page screenshot with live timestamps. Real regressions slip through, and the test flaps.
