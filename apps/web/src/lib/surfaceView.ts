/**
 * Converting between the globe's camera height and the map's zoom, so a switch
 * keeps exactly the same view. Cesium shows a width of about 1.155 times the
 * height (60 degree field of view); MapLibre shows 40,075 km times the cosine
 * of the latitude over 512 px at zoom 0, halving with each zoom level.
 */
const EARTH = 40_075_016.686;
const FOV = 1.1547;

export function zoomForGlobeHeight(height: number, lat: number, viewportWidth: number): number {
  const visible = Math.max(1, height) * FOV;
  const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
  return Math.log2((EARTH * cos * viewportWidth) / (512 * visible));
}

export function globeHeightForZoom(zoom: number, lat: number, viewportWidth: number): number {
  const cos = Math.max(0.05, Math.cos((lat * Math.PI) / 180));
  return (EARTH * cos * viewportWidth) / (512 * 2 ** zoom) / FOV;
}
