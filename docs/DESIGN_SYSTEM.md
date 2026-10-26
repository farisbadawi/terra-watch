# Terra Watch · Design system

Every token lives in one file, [`apps/web/src/design/tokens.css`](../apps/web/src/design/tokens.css). Tailwind generates utilities from its `@theme static` block, and the globe engine reads the same custom properties at runtime, so no value is defined twice. Motion presets for the animation library live next to it in [`motion.ts`](../apps/web/src/design/motion.ts) and mirror the CSS easing tokens.

## Principles

1. **The globe is the hero.** Chrome floats on frosted glass with restrained blur, hairline borders, and soft layered shadows. Panels never cover more than they must, and camera flights frame events in the space they leave open.
2. **Numbers never jitter.** Every readout uses tabular figures, so values that update in place hold their width. There is no monospace in the interface: data is set in the same humane sans as everything else.
3. **Color is never the only signal.** Hazards have glyph shapes, severity is a five step meter plus a label, status always has an icon plus a label.
4. **Motion explains, then gets out of the way.** Springs for surfaces, expo out for entrances, nothing that loops except live data cues. `prefers-reduced-motion` turns animation into static states.

## Color

### Surfaces and ink (dark, the default)

| Token                    | Value                     | Use                                   |
| ------------------------ | ------------------------- | ------------------------------------- |
| `--color-space`          | `#03050a`                 | Behind the globe                      |
| `--color-canvas`         | `#05070d`                 | App base                              |
| `--color-surface`        | `rgb(11 15 26 / 0.62)`    | Glass panels                          |
| `--color-surface-strong` | `rgb(13 18 31 / 0.84)`    | Popovers, tooltips, mobile sheet      |
| `--color-line`           | `rgb(170 190 235 / 0.10)` | Hairlines                             |
| `--color-ink`            | `#eef2f8`                 | Primary text (16:1 on glass)          |
| `--color-ink-2`          | `#aeb8cb`                 | Secondary text (9:1)                  |
| `--color-ink-3`          | `#8792a9`                 | Tertiary text, still AA (5.6:1)       |
| `--color-accent`         | `#7cf5a0` "Aurora"        | Focus, selection, live, active states |

The light theme redefines the same tokens under `:root[data-theme='light']`: frosted white glass over a pale studio sky, ink `#0a0f1c`, and a deeper accent (`#0b9a5a` for marks, `#08693e` for accent text so it clears 4.5:1). Contrast was measured against glass over ocean, glass over land, and solid surfaces in both themes.

The accent is green because every other hue family is taken by hazard colors; it never carries status meaning on its own.

### Hazard signature colors

| Hazard                | Globe (both themes) | UI, light theme | Glyph        |
| --------------------- | ------------------- | --------------- | ------------ |
| Earthquake            | `#fdb42d`           | `#c98500`       | ring         |
| Wildfire              | `#e8661a`           | `#c4500f`       | diamond      |
| Volcano               | `#fe54aa`           | `#d4247f`       | triangle     |
| Tornado, severe storm | `#b463fa`           | `#8a3fe0`       | funnel, bolt |
| Tropical cyclone      | `#3bf0fc`           | `#0b98a8`       | spiral       |
| Flood, tsunami        | `#5bb1fe`           | `#1f78d1`       | drop, wave   |
| Other                 | `#c2cbda`           | `#6b7a93`       | square, dot  |

Validated with the dataviz palette checker for map use, where any two markers can be neighbors (`--pairs all`): worst colorblind separation (deuteranopia, Machado 2009) Delta E 9.1 against a target of 8, worst normal vision Delta E 17.3 against a floor of 15, all above 4.5:1 on the dark globe. The lightness sits above the usual chart band on purpose, because these are emissive markers over imagery, not flat fills.

### Severity (ordinal, 0 Minor to 4 Extreme)

`#765c56`, `#af6552`, `#e06d51`, `#ff8162`, `#fda893` on dark. One hue, monotone lightness, every step at least 0.06 apart, the low end above 3:1 on the surface. It tints magnitude chips and fills the severity meter, always with a label.

### Status (reserved meaning)

ok `#2fcf6d`, warn `#fab219`, serious `#ec835a`, critical `#e5484d` (darker steps in light). Always shipped with an icon and a label.

## Typography

Inter Variable with optical sizing (the `opsz` axis), self hosted through Fontsource, so there are no third party font requests. Optical sizing tightens large readouts and opens up small labels automatically. Stylistic sets `cv11` (single storey a) and `ss03` (rounded quotes) soften it. Numbers use `tabular-nums` (the `.num` utility).

| Token       | Size / line | Use                         |
| ----------- | ----------- | --------------------------- |
| `text-2xs`  | 11 / 16     | Labels (uppercase, +0.08em) |
| `text-xs`   | 12 / 18     | Metadata                    |
| `text-sm`   | 13 / 20     | Body in dense panels        |
| `text-base` | 14 / 22     | Body                        |
| `text-md`   | 16 / 24     | Section titles, stat values |
| `text-lg`   | 20 / 28     | Panel titles                |
| `text-xl`   | 26 / 32     | Secondary readouts          |
| `text-2xl`  | 36 / 40     | Display                     |
| `text-hero` | 56 / 1      | Headline magnitude          |

## Space, radii, elevation

- Spacing: Tailwind's 4 px step. Layout constants: gutter 16, top bar 56, list panel 360, detail panel 400.
- Radii: `xs 6`, `sm 8`, `md 12`, `lg 16`, `xl 20`, `2xl 28`.
- Elevation: `--shadow-panel` (inner highlight, hairline ring, two soft drops) and `--shadow-popover`. Glass blur 22 px (32 px for popovers) with 150 to 160% saturation.

## Motion

| Token                       | Value                            | Use                               |
| --------------------------- | -------------------------------- | --------------------------------- |
| `--ease-out-expo`           | `cubic-bezier(0.16, 1, 0.3, 1)`  | Entrances, tooltips               |
| `--ease-standard`           | `cubic-bezier(0.2, 0, 0, 1)`     | Hover and color transitions       |
| `--ease-in-out-quint`       | `cubic-bezier(0.83, 0, 0.17, 1)` | Large moves                       |
| `--duration-fast/base/slow` | 140 / 220 / 380 ms               |                                   |
| `spring.panel`              | stiffness 420, damping 40        | Side panels                       |
| `spring.snappy`             | stiffness 640, damping 42        | Segmented indicators, switches    |
| `spring.soft`               | stiffness 260, damping 32        | Mobile sheet                      |
| Cinematic intro             | 2.2 s, quartic out               | Deep space to the viewer's region |

List rows stagger in (28 ms apart, first 14 rows only, once per data set). Number tickers spring to new values.

## Globe visual language

| Mark                              | Meaning                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------ |
| Glyph, core, and halo             | An event, in its hazard's color and shape. Quakes scale with magnitude         |
| Breathing halo and one ring pulse | Happened in the last hour, or still happening (cyclones, warnings)             |
| Three slow ripples                | High or Extreme severity                                                       |
| Opacity                           | Fades with age, from 100% at a day old to about 40% at thirty days             |
| Glass disc with a number          | A cluster of minor, older events of one hazard. Click to zoom in               |
| Spinning spiral                   | A tropical cyclone, turning the way it really does in its hemisphere           |
| Solid glowing outline             | A warning. Tornado warnings pulse; emergencies are magenta and pulse faster    |
| Dashed outline                    | A watch, or a cyclone's forecast cone                                          |
| Solid and dashed line, letters    | A cyclone's past and forecast track, with its stage (D, S, H, M) at each point |
| Ember glows                       | Satellite fire detections, from deep red to white hot by radiative power       |
| SPC colors, black hatching        | The Day 1 outlook in SPC's own colors, with hatching for higher end potential  |
| Aurora reticle                    | The selected event                                                             |

In Meteorologist mode, warnings, watches, and storm reports switch to the conventions forecasters already read: NWS red tornado warnings, yellow tornado watches, orange severe thunderstorm warnings, green flash flood warnings, and SPC's red, blue, and green for tornado, wind, and hail reports. Shapes still differ, so color is never alone.

## Components

Primitives in `apps/web/src/components/ui`: `IconButton`, `Tooltip` (hover and focus, intent delay, shortcut hint), `SegmentedControl` (radio group with arrow keys and a sliding indicator), `Switch`, `Slider` (native range input, fully restyled), `Popover` (Escape and outside click, returns focus), `NumberTicker`, `SeverityMeter`, `HazardGlyph`, `Skeleton`, `Kbd`. There are no unstyled browser defaults: focus rings use the accent with a 2 px offset, scrollbars are thin and tinted.

## Accessibility checklist

- WCAG AA contrast for all text in both themes (measured on glass over the brightest and darkest imagery).
- Every control has a visible focus ring and an accessible name; icon buttons have labels and tooltips.
- The globe is focusable (arrow keys rotate, plus and minus zoom) and announced as an application; the event list carries the same data for screen readers, and a polite live region summarizes data changes.
- Reduced motion: no camera flights, no pulsing, no staggered entrances.
