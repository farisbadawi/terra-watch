# Terra Watch · Design system

Every token lives in one file, [`apps/web/src/design/tokens.css`](../apps/web/src/design/tokens.css). Tailwind generates utilities from its `@theme static` block, and the globe engine reads the same custom properties at runtime, so no value is defined twice. Motion presets for the animation library live next to it in [`motion.ts`](../apps/web/src/design/motion.ts) and mirror the CSS easing tokens.

## Principles

1. **The globe is the hero, the interface is an instrument.** Panels are solid graphite (white paper in light), with a hairline edge and one soft shadow. No glass, no blur, no glow. Panels never cover more than they must, and camera flights frame events in the space they leave open.
2. **Numbers never jitter.** Every readout uses tabular figures, so values that update in place hold their width. There is no monospace in the interface: data is set in the same humane sans as everything else.
3. **Color means something, and is never the only signal.** The interface is neutral, so hazard colors are the only saturated color on screen. In panels a hazard is its pictogram drawn as a thin line in its color; only the map fills a disc with it. Severity is a five step meter plus a label, status always has an icon plus a label.
4. **Motion explains, then gets out of the way.** Springs for surfaces, expo out for entrances, nothing that loops except live data cues. `prefers-reduced-motion` turns animation into static states.

## Color

### Surfaces and ink (dark, the default)

| Token                    | Value                     | Use                                  |
| ------------------------ | ------------------------- | ------------------------------------ |
| `--color-space`          | `#040506`                 | Behind the globe                     |
| `--color-canvas`         | `#08090b`                 | App base                             |
| `--color-surface`        | `#0f1012`                 | Panels                               |
| `--color-surface-strong` | `#16171a`                 | Popovers, tooltips, the palette      |
| `--color-line`           | `rgb(255 255 255 / 0.08)` | Hairlines                            |
| `--color-ink`            | `#f4f4f5`                 | Primary text                         |
| `--color-ink-2`          | `#a9abb2`                 | Secondary text                       |
| `--color-ink-3`          | `#82858e`                 | Tertiary text, still AA on a panel   |
| `--color-accent`         | `#f4f4f5`                 | Selection and primary buttons: white |

The light theme redefines the same tokens under `:root[data-theme='light']`: white panels over a pale studio sky, ink `#09090b`. The accent is the ink color in both themes, because every hue family is taken by a hazard.

### Hazard signature colors

| Hazard                | Globe (both themes) | UI, light theme | Pictogram                     |
| --------------------- | ------------------- | --------------- | ----------------------------- |
| Earthquake            | `#fdb42d`           | `#c98500`       | seismogram trace              |
| Wildfire              | `#e8661a`           | `#c4500f`       | flame                         |
| Volcano               | `#fe54aa`           | `#d4247f`       | erupting cone                 |
| Tornado, severe storm | `#b463fa`           | `#8a3fe0`       | funnel, bolt, hail, wind      |
| Tropical cyclone      | `#3bf0fc`           | `#0b98a8`       | the weather chart symbol      |
| Flood, tsunami        | `#5bb1fe`           | `#1f78d1`       | waves, breaking wave          |
| Other                 | `#c2cbda`           | `#6b7a93`       | snowflake, sun, diamond, etc. |

The pictograms are one hand drawn set in [`pictograms.ts`](../apps/web/src/design/pictograms.ts): a 24 unit grid, one line weight (1.75, or 2.2 inside a map disc), round caps and joins. `HazardBadge` draws the line pictogram in the hazard color by default, and `variant="disc"` draws the map's own marker for the places that explain the map.

Validated with the dataviz palette checker for map use, where any two markers can be neighbors (`--pairs all`): worst colorblind separation (deuteranopia, Machado 2009) Delta E 9.1 against a target of 8, worst normal vision Delta E 17.3 against a floor of 15, all above 4.5:1 on the dark globe. The lightness sits above the usual chart band on purpose, because these are emissive markers over imagery, not flat fills.

### Severity (ordinal, 0 Minor to 4 Extreme)

`#765c56`, `#af6552`, `#e06d51`, `#ff8162`, `#fda893` on dark. One hue, monotone lightness, every step at least 0.06 apart, the low end above 3:1 on the surface. It tints magnitude chips and fills the severity meter, always with a label.

### Status (reserved meaning)

ok `#2fcf6d`, warn `#fab219`, serious `#ec835a`, critical `#e5484d` (darker steps in light). Always shipped with an icon and a label.

## Typography

Geist Variable, self hosted through Fontsource, so there are no third party font requests. One family for everything: hierarchy comes from size and weight, with tighter tracking as type gets larger. Numbers use `tabular-nums` (the `.num` utility).

| Token       | Size / line | Use                  |
| ----------- | ----------- | -------------------- |
| `text-2xs`  | 11 / 14     | Smallest labels      |
| `text-xs`   | 12 / 16     | Metadata, labels     |
| `text-sm`   | 13 / 18     | Body in dense panels |
| `text-base` | 14 / 20     | Body, row titles     |
| `text-md`   | 15 / 22     | Section titles       |
| `text-lg`   | 17 / 24     | Stat values          |
| `text-xl`   | 24 / 28     | Panel titles         |
| `text-2xl`  | 32 / 36     | Display              |
| `text-hero` | 56 / 1      | The headline readout |

## Space, radii, elevation

- Spacing: Tailwind's 4 px step. Layout constants: gutter 12, top bar 56, list panel 360, detail panel 392.
- Radii: `xs 4`, `sm 6`, `md 8`, `lg 10`, `xl 12`, `2xl 16`. Controls sit at 6 to 8, panels at 16.
- Elevation: `--shadow-panel` and `--shadow-popover`, each a hairline ring plus one soft drop. No inner highlights and no backdrop blur.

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
| Flat disc with a dark pictogram   | An event, in its hazard's color and shape. Quakes scale with magnitude         |
| Breathing halo and one ring pulse | Happened in the last hour, or still happening (cyclones, warnings)             |
| Three slow ripples                | High or Extreme severity                                                       |
| Opacity                           | Fades with age, from 100% at a day old to about 40% at thirty days             |
| Dark disc with a number           | A cluster of minor, older events of one hazard. Click to zoom in               |
| Spinning spiral                   | A tropical cyclone, turning the way it really does in its hemisphere           |
| Solid glowing outline             | A warning. Tornado warnings pulse; emergencies are magenta and pulse faster    |
| Dashed outline                    | A watch, or a cyclone's forecast cone                                          |
| Solid and dashed line, letters    | A cyclone's past and forecast track, with its stage (D, S, H, M) at each point |
| Ember glows                       | Satellite fire detections, from deep red to white hot by radiative power       |
| SPC colors, black hatching        | The Day 1 outlook in SPC's own colors, with hatching for higher end potential  |
| White ring                        | The selected event                                                             |

In Meteorologist mode, warnings, watches, and storm reports switch to the conventions forecasters already read: NWS red tornado warnings, yellow tornado watches, orange severe thunderstorm warnings, green flash flood warnings, and SPC's red, blue, and green for tornado, wind, and hail reports. Shapes still differ, so color is never alone.

## Components

Primitives in `apps/web/src/components/ui`: `IconButton`, `Tooltip` (hover and focus, intent delay, shortcut hint), `SegmentedControl` (radio group with arrow keys and a sliding indicator), `Switch`, `Slider` (native range input, fully restyled), `Popover` (Escape and outside click, returns focus), `NumberTicker`, `SeverityMeter`, `HazardGlyph`, `Skeleton`, `Kbd`. There are no unstyled browser defaults: focus rings use the accent with a 2 px offset, scrollbars are thin and tinted.

## Accessibility checklist

- WCAG AA contrast for all text in both themes (panels are solid, so the imagery behind never changes it).
- Every control has a visible focus ring and an accessible name; icon buttons have labels and tooltips.
- The globe is focusable (arrow keys rotate, plus and minus zoom) and announced as an application; the event list carries the same data for screen readers, and a polite live region summarizes data changes.
- Reduced motion: no camera flights, no pulsing, no staggered entrances.
