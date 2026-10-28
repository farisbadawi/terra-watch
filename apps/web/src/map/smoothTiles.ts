import maplibregl from 'maplibre-gl';

/**
 * Radar is measured in cells about half a kilometer to a kilometer wide, and
 * tile servers paint each cell as a hard square. This protocol fetches such a
 * tile, doubles its size, and blurs it slightly (with the edges extended, so
 * neighbors meet without seams), turning the squares into smooth echoes the
 * way weather apps show radar. Use a tile URL starting with `twsmooth://`
 * plus `#r=<blur px>`.
 */
const SCHEME = 'twsmooth';
let registered = false;

export function smoothTileUrl(path: string, blur: number): string {
  return `${SCHEME}://${location.host}${path}#r=${blur}`;
}

export function registerSmoothTiles() {
  if (registered || typeof OffscreenCanvas === 'undefined') return;
  registered = true;
  maplibregl.addProtocol(SCHEME, async (params, abort) => {
    const [address, hash = ''] = params.url.slice(SCHEME.length + 3).split('#');
    const blur = Number(/r=([\d.]+)/.exec(hash)?.[1] ?? 1.5);
    const res = await fetch(`${location.protocol}//${address}`, { signal: abort.signal });
    if (!res.ok) throw new Error(`Tile responded ${res.status}`);
    const raw = await res.arrayBuffer();
    const bitmap = await createImageBitmap(new Blob([raw]));
    // The gateway's "no data" answer is a 1 x 1 transparent pixel: pass it through.
    if (bitmap.width < 64) return { data: raw };
    return { data: await smooth(bitmap, blur) };
  });
}

async function smooth(img: ImageBitmap, blur: number): Promise<ArrayBuffer> {
  const w = img.width;
  const h = img.height;
  const pad = Math.ceil(blur * 3) + 1;
  const padded = new OffscreenCanvas(w + pad * 2, h + pad * 2);
  const p = padded.getContext('2d')!;
  p.imageSmoothingEnabled = false;
  p.drawImage(img, pad, pad);
  // Extend the edge pixels outward, so the blur near the edge sees the tile, not empty space.
  p.drawImage(img, 0, 0, 1, h, 0, pad, pad, h);
  p.drawImage(img, w - 1, 0, 1, h, pad + w, pad, pad, h);
  p.drawImage(img, 0, 0, w, 1, pad, 0, w, pad);
  p.drawImage(img, 0, h - 1, w, 1, pad, pad + h, w, pad);
  p.drawImage(img, 0, 0, 1, 1, 0, 0, pad, pad);
  p.drawImage(img, w - 1, 0, 1, 1, pad + w, 0, pad, pad);
  p.drawImage(img, 0, h - 1, 1, 1, 0, pad + h, pad, pad);
  p.drawImage(img, w - 1, h - 1, 1, 1, pad + w, pad + h, pad, pad);

  const out = new OffscreenCanvas(w * 2, h * 2);
  const o = out.getContext('2d')!;
  o.imageSmoothingEnabled = true;
  o.imageSmoothingQuality = 'high';
  o.filter = `blur(${blur * 2}px)`;
  o.drawImage(padded, -pad * 2, -pad * 2, padded.width * 2, padded.height * 2);
  const blob = await out.convertToBlob({ type: 'image/png' });
  return blob.arrayBuffer();
}
