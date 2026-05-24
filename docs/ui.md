# UI Guide

## Visual Direction

The current app uses a light map-first interface with floating glass-like panels. Keep the product light-themed unless a task explicitly requests another mode.

`DESIGN.md` is a broad design-system inspiration document. Treat it as a visual reference, not a requirement to introduce dark mode or HashiCorp-specific branding.

## Main Layout

Desktop layout:

- Full-screen map background.
- Left restaurant sheet.
- Top centered search and filter bar.
- Left sheet quick filters with a wait-time menu that supports multi-select (`low`, `medium`, `high`).
- Bottom weather, traffic, and peak-time context strip.

Mobile layout:

- Full-screen map background.
- Top horizontal search and filter bar.
- Draggable bottom sheet with `peek`, `half`, and `full` states.
- Floating map controls near the lower-right edge.

## Key Components

### `MapView`

Responsible for:

- MapLibre map initialization.
- TomTom style loading and style sanitization.
- Draggable user location marker.
- Center search-radius circle.
- Restaurant markers.
- Marker popups.
- 2D/3D pitch toggle.
- Zoom controls.
- GPS recenter control.

### `RestaurantSheet`

Responsible for:

- Restaurant card list.
- Active restaurant selection.
- Category and distance display.
- Busyness level display.
- Orders-ahead and wait-time display.

### `WeatherOverlay`

Responsible for:

- Non-interactive weather atmosphere.
- Cloud, drizzle, rain, and thunderstorm visuals.
- Reduced-motion support through CSS.

### `PredictionSummary`

Reusable card for prediction details. It is currently available but not mounted in the primary app layout.

## Accessibility Notes

Current accessibility support includes:

- Semantic buttons for restaurant cards and map controls.
- Screen-reader-only label for location search.
- `aria-label` values for map controls.
- Decorative weather overlay hidden with `aria-hidden`.
- Reduced-motion media query for weather animations.

When changing UI, preserve keyboard operability and visible focus states.

## Responsive Requirements

For UI changes, verify at least:

- Mobile narrow viewport around `390x844`.
- Tablet-ish width around `768px`.
- Desktop width at or above `1024px`.

## Copy Guidelines

- Use English for code, comments, documentation, and error messages.
- Chinese is allowed only for frontend text directly shown to users when the product intentionally localizes UI.
- Keep recommendations short and actionable.
- Avoid overclaiming precision; use ranges rather than exact wait promises.

## Styling Guidelines

- Prefer Tailwind utilities already used in the project.
- Keep global CSS focused on actual globals and animation primitives.
- Avoid introducing new component libraries unless explicitly requested.
- Keep custom comments rare and focused on non-obvious intent.
