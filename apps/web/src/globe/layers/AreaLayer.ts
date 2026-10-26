import {
  Cartesian3,
  ClassificationType,
  Color,
  ColorGeometryInstanceAttribute,
  GeometryInstance,
  GroundPolylineGeometry,
  GroundPolylinePrimitive,
  GroundPrimitive,
  Material,
  MaterialAppearance,
  PerInstanceColorAppearance,
  PolygonGeometry,
  PolygonHierarchy,
  PolylineColorAppearance,
  PolylineMaterialAppearance,
  type Scene,
} from 'cesium';
import type { AreaGeometry } from '@terra/shared';

/** What a pick on an area resolves to. */
export type AreaPick =
  | { kind: 'event'; id: string }
  | {
      kind: 'outlook';
      label: string;
      label2: string;
      category: 'categorical' | 'tornado' | 'wind' | 'hail' | 'cig';
    }
  | { kind: 'discussion'; id: string; title: string };

export interface AreaStyle {
  fill: string;
  fillAlpha: number;
  outline: string;
  outlineAlpha: number;
  outlineWidth: number;
  /** Glowing outline. `pulse` makes the glow breathe (tornado warnings). */
  glow?: { pulse?: boolean; speed?: number };
  dashed?: boolean;
  /** Diagonal hatching (SPC conditional intensity groups). */
  hatch?: boolean;
}

export interface AreaItem {
  key: string;
  geometry: AreaGeometry;
  style: AreaStyle;
  pick: AreaPick | null;
}

type Ring = number[][];

const polygonsOf = (g: AreaGeometry): Ring[][] =>
  g.type === 'Polygon' ? [g.coordinates] : g.coordinates;

const toPositions = (ring: Ring) =>
  Cartesian3.fromDegreesArray(ring.flatMap(([lon = 0, lat = 0]) => [lon, lat]));

function hierarchy(polygon: Ring[]): PolygonHierarchy | null {
  const [outer, ...holes] = polygon;
  if (!outer || outer.length < 4) return null;
  return new PolygonHierarchy(
    toPositions(outer),
    holes.filter((h) => h.length >= 4).map((h) => new PolygonHierarchy(toPositions(h))),
  );
}

/**
 * Diagonal stripes in screen independent texture space. `repeat` sets how
 * many stripes cross the polygon, so dense hatching stays readable at any size.
 */
const hatchMaterial = (color: Color, repeat: number) =>
  new Material({
    fabric: {
      type: 'TerraHatch',
      uniforms: { color, repeat },
      source: `
        czm_material czm_getMaterial(czm_materialInput materialInput) {
          czm_material material = czm_getDefaultMaterial(materialInput);
          float v = fract((materialInput.st.s + materialInput.st.t) * repeat);
          float line = 1.0 - smoothstep(0.18, 0.26, abs(v - 0.5));
          material.diffuse = color.rgb;
          material.alpha = color.a * line;
          return material;
        }`,
    },
    translucent: true,
  });

/**
 * Filled and outlined areas draped on the globe. Fills are batched into one
 * ground primitive per call; outlines are ground polylines (glowing or dashed
 * ones get their own material). Rebuilt whenever the data changes.
 */
export class AreaLayer {
  private primitives: Array<GroundPrimitive | GroundPolylinePrimitive> = [];
  private glowMaterials: Array<{ material: Material; pulse: boolean; speed: number }> = [];
  private visible = true;

  constructor(
    private readonly scene: Scene,
    private readonly options: { reducedMotion: boolean },
  ) {}

  setVisible(visible: boolean) {
    this.visible = visible;
    for (const p of this.primitives) p.show = visible;
  }

  setAreas(items: readonly AreaItem[]) {
    this.clear();
    if (items.length === 0) return;
    const fills: GeometryInstance[] = [];
    const plainLines: GeometryInstance[] = [];

    for (const item of items) {
      const polys = polygonsOf(item.geometry);
      for (const [pi, poly] of polys.entries()) {
        const h = hierarchy(poly);
        if (!h) continue;
        if (item.style.fillAlpha > 0 && !item.style.hatch) {
          fills.push(
            new GeometryInstance({
              id: item.pick ?? undefined,
              geometry: new PolygonGeometry({ polygonHierarchy: h }),
              attributes: {
                color: ColorGeometryInstanceAttribute.fromColor(
                  Color.fromCssColorString(item.style.fill).withAlpha(item.style.fillAlpha),
                ),
              },
            }),
          );
        }
        if (item.style.hatch) this.addHatch(h, poly, item);
        for (const ring of poly) {
          if (ring.length < 2 || item.style.outlineAlpha <= 0) continue;
          const geometry = new GroundPolylineGeometry({
            positions: toPositions(ring),
            width: item.style.outlineWidth,
          });
          if (item.style.glow || item.style.dashed) {
            this.addStyledLine(geometry, item.style, `${item.key}-${pi}`, item.pick);
          } else {
            plainLines.push(
              new GeometryInstance({
                id: item.pick ?? undefined,
                geometry,
                attributes: {
                  color: ColorGeometryInstanceAttribute.fromColor(
                    Color.fromCssColorString(item.style.outline).withAlpha(item.style.outlineAlpha),
                  ),
                },
              }),
            );
          }
        }
      }
    }

    if (fills.length) {
      this.add(
        new GroundPrimitive({
          geometryInstances: fills,
          appearance: new PerInstanceColorAppearance({ flat: true, translucent: true }),
          classificationType: ClassificationType.TERRAIN,
        }),
      );
    }
    if (plainLines.length) {
      this.add(
        new GroundPolylinePrimitive({
          geometryInstances: plainLines,
          appearance: new PolylineColorAppearance(),
        }),
      );
    }
  }

  private addHatch(h: PolygonHierarchy, poly: Ring[], item: AreaItem) {
    const outer = poly[0] ?? [];
    const lons = outer.map((p) => p[0] ?? 0);
    const lats = outer.map((p) => p[1] ?? 0);
    const extentDeg = Math.max(
      Math.max(...lons) - Math.min(...lons),
      Math.max(...lats) - Math.min(...lats),
    );
    // About one stripe per 0.35 degrees keeps spacing consistent between small and large areas.
    const repeat = Math.max(6, Math.min(80, extentDeg / 0.35));
    this.add(
      new GroundPrimitive({
        geometryInstances: new GeometryInstance({
          id: item.pick ?? undefined,
          geometry: new PolygonGeometry({ polygonHierarchy: h }),
        }),
        appearance: new MaterialAppearance({
          material: hatchMaterial(
            Color.fromCssColorString(item.style.fill).withAlpha(item.style.fillAlpha),
            repeat,
          ),
          translucent: true,
          flat: true,
        }),
        classificationType: ClassificationType.TERRAIN,
      }),
    );
  }

  private addStyledLine(
    geometry: GroundPolylineGeometry,
    style: AreaStyle,
    _key: string,
    pick: AreaPick | null,
  ) {
    const color = Color.fromCssColorString(style.outline).withAlpha(style.outlineAlpha);
    const material = style.glow
      ? Material.fromType('PolylineGlow', { color, glowPower: 0.28, taperPower: 1 })
      : Material.fromType('PolylineDash', { color, gapColor: Color.TRANSPARENT, dashLength: 14 });
    if (style.glow)
      this.glowMaterials.push({
        material,
        pulse: !!style.glow.pulse,
        speed: style.glow.speed ?? 1,
      });
    this.add(
      new GroundPolylinePrimitive({
        geometryInstances: new GeometryInstance({ id: pick ?? undefined, geometry }),
        appearance: new PolylineMaterialAppearance({ material }),
      }),
    );
  }

  private add(p: GroundPrimitive | GroundPolylinePrimitive) {
    p.show = this.visible;
    this.primitives.push(this.scene.primitives.add(p));
  }

  /** Breathing glow for warnings. */
  update(time: number) {
    if (!this.visible || this.options.reducedMotion) return;
    for (const g of this.glowMaterials) {
      if (!g.pulse) continue;
      g.material.uniforms.glowPower =
        0.22 + 0.12 * (0.5 + 0.5 * Math.sin((time / 1000) * Math.PI * g.speed));
    }
  }

  private clear() {
    for (const p of this.primitives) this.scene.primitives.remove(p);
    this.primitives = [];
    this.glowMaterials = [];
  }

  destroy() {
    this.clear();
  }
}
