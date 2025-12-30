export type GrayImage = {
  width: number
  height: number
  /**
   * Grayscale pixels, row-major, 0..255, length = width*height
   */
  data: Uint8ClampedArray
}

export type SeShape = 'square' | 'circle'

const seOffsetCache = new Map<string, Int16Array>()

function seCacheKey(radius: number, shape: SeShape) {
  return `${shape}:${radius}`
}

function buildOffsets(radius: number, shape: SeShape): Int16Array {
  const coords: number[] = []
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (shape === 'circle' && dx * dx + dy * dy > radius * radius) continue
      coords.push(dx, dy)
    }
  }
  return Int16Array.from(coords)
}

export function getStructuringElementOffsets(radius: number, shape: SeShape): Int16Array {
  const r = Math.max(0, Math.floor(radius))
  const key = seCacheKey(r, shape)
  const cached = seOffsetCache.get(key)
  if (cached) return cached
  const built = buildOffsets(r, shape)
  seOffsetCache.set(key, built)
  return built
}

export function createGrayImage(width: number, height: number, fill = 255): GrayImage {
  const w = Math.max(1, Math.floor(width))
  const h = Math.max(1, Math.floor(height))
  const data = new Uint8ClampedArray(w * h)
  data.fill(clamp8(fill))
  return { width: w, height: h, data }
}

export function cloneGrayImage(img: GrayImage): GrayImage {
  return { width: img.width, height: img.height, data: new Uint8ClampedArray(img.data) }
}

export function clamp8(v: number): number {
  if (v <= 0) return 0
  if (v >= 255) return 255
  return v | 0
}

export function grayFromImageData(imageData: ImageData): GrayImage {
  const { width, height, data } = imageData
  const out = new Uint8ClampedArray(width * height)
  // luma approx (integer-ish): 0.299 R + 0.587 G + 0.114 B
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    out[p] = ((77 * r + 150 * g + 29 * b) / 256) | 0
  }
  return { width, height, data: out }
}

export function grayToImageData(img: GrayImage): ImageData {
  const { width, height, data } = img
  const out = new Uint8ClampedArray(width * height * 4)
  for (let p = 0, i = 0; p < data.length; p++, i += 4) {
    const v = data[p]
    out[i] = v
    out[i + 1] = v
    out[i + 2] = v
    out[i + 3] = 255
  }
  return new ImageData(out, width, height)
}

export function resizeGrayImageNearest(img: GrayImage, width: number, height: number): GrayImage {
  const w2 = Math.max(1, Math.floor(width))
  const h2 = Math.max(1, Math.floor(height))
  if (img.width === w2 && img.height === h2) return cloneGrayImage(img)

  const out = createGrayImage(w2, h2, 0)
  const src = img.data
  const dst = out.data
  const w1 = img.width
  const h1 = img.height

  for (let y = 0; y < h2; y++) {
    const sy = Math.min(h1 - 1, ((y * h1) / h2) | 0)
    const rowDst = y * w2
    const rowSrc = sy * w1
    for (let x = 0; x < w2; x++) {
      const sx = Math.min(w1 - 1, ((x * w1) / w2) | 0)
      dst[rowDst + x] = src[rowSrc + sx]
    }
  }
  return out
}

export function invert(img: GrayImage): GrayImage {
  const out = createGrayImage(img.width, img.height, 0)
  const a = img.data
  const o = out.data
  for (let i = 0; i < a.length; i++) o[i] = 255 - a[i]
  return out
}

export function thresholdBinary(img: GrayImage, threshold: number): GrayImage {
  const t = clamp8(threshold)
  const out = createGrayImage(img.width, img.height, 0)
  const a = img.data
  const o = out.data
  for (let i = 0; i < a.length; i++) o[i] = a[i] >= t ? 255 : 0
  return out
}

export function add(aImg: GrayImage, bImg: GrayImage): GrayImage {
  if (aImg.width !== bImg.width || aImg.height !== bImg.height) {
    throw new Error('add(): image sizes must match')
  }
  const out = createGrayImage(aImg.width, aImg.height, 0)
  const a = aImg.data
  const b = bImg.data
  const o = out.data
  for (let i = 0; i < a.length; i++) {
    const v = a[i] + b[i]
    o[i] = v > 255 ? 255 : v
  }
  return out
}

export function subtract(aImg: GrayImage, bImg: GrayImage): GrayImage {
  if (aImg.width !== bImg.width || aImg.height !== bImg.height) {
    throw new Error('subtract(): image sizes must match')
  }
  const out = createGrayImage(aImg.width, aImg.height, 0)
  const a = aImg.data
  const b = bImg.data
  const o = out.data
  for (let i = 0; i < a.length; i++) {
    const v = a[i] - b[i]
    o[i] = v < 0 ? 0 : v
  }
  return out
}

export function erosion(img: GrayImage, radius: number, shape: SeShape): GrayImage {
  const out = createGrayImage(img.width, img.height, 0)
  const offsets = getStructuringElementOffsets(radius, shape)
  const w = img.width
  const h = img.height
  const src = img.data
  const dst = out.data

  for (let y = 0; y < h; y++) {
    const rowBase = y * w
    for (let x = 0; x < w; x++) {
      let minV = 255
      for (let k = 0; k < offsets.length; k += 2) {
        const nx = x + offsets[k]
        const ny = y + offsets[k + 1]
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
        const v = src[ny * w + nx]
        if (v < minV) minV = v
        if (minV === 0) break
      }
      dst[rowBase + x] = minV
    }
  }
  return out
}

export function dilation(img: GrayImage, radius: number, shape: SeShape): GrayImage {
  const out = createGrayImage(img.width, img.height, 0)
  const offsets = getStructuringElementOffsets(radius, shape)
  const w = img.width
  const h = img.height
  const src = img.data
  const dst = out.data

  for (let y = 0; y < h; y++) {
    const rowBase = y * w
    for (let x = 0; x < w; x++) {
      let maxV = 0
      for (let k = 0; k < offsets.length; k += 2) {
        const nx = x + offsets[k]
        const ny = y + offsets[k + 1]
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
        const v = src[ny * w + nx]
        if (v > maxV) maxV = v
        if (maxV === 255) break
      }
      dst[rowBase + x] = maxV
    }
  }
  return out
}

export function opening(img: GrayImage, radius: number, shape: SeShape): GrayImage {
  return dilation(erosion(img, radius, shape), radius, shape)
}

export function closing(img: GrayImage, radius: number, shape: SeShape): GrayImage {
  return erosion(dilation(img, radius, shape), radius, shape)
}

export function morphologicalGradient(img: GrayImage, radius: number, shape: SeShape): GrayImage {
  const dil = dilation(img, radius, shape)
  const ero = erosion(img, radius, shape)
  return subtract(dil, ero)
}

/**
 * Geodesic dilation: δ(marker) clipped by mask => min( dilation(marker), mask )
 */
export function geodesicDilation(
  marker: GrayImage,
  mask: GrayImage,
  radius: number,
  shape: SeShape,
): GrayImage {
  if (marker.width !== mask.width || marker.height !== mask.height) {
    throw new Error('geodesicDilation(): image sizes must match')
  }
  const dil = dilation(marker, radius, shape)
  const out = createGrayImage(marker.width, marker.height, 0)
  const a = dil.data
  const m = mask.data
  const o = out.data
  for (let i = 0; i < a.length; i++) o[i] = a[i] < m[i] ? a[i] : m[i]
  return out
}

/**
 * Reconstruction by dilation:
 * iterate geodesic dilations until stable (no pixel changes).
 *
 * NOTE: For speed, we compute δ(marker) each iteration, clip with mask, and
 * detect any changes while writing the next buffer.
 */
export function reconstructionByDilation(
  marker: GrayImage,
  mask: GrayImage,
  radius = 1,
  shape: SeShape = 'square',
  maxIters = 10000,
): GrayImage {
  if (marker.width !== mask.width || marker.height !== mask.height) {
    throw new Error('reconstructionByDilation(): image sizes must match')
  }

  const w = marker.width
  const h = marker.height
  const m = mask.data

  let cur = cloneGrayImage(marker)
  let next = createGrayImage(w, h, 0)

  for (let iter = 0; iter < maxIters; iter++) {
    const dil = dilation(cur, radius, shape)
    const a = dil.data
    const c = cur.data
    const n = next.data

    let changed = false
    for (let i = 0; i < a.length; i++) {
      const clipped = a[i] < m[i] ? a[i] : m[i]
      n[i] = clipped
      if (clipped !== c[i]) changed = true
    }

    if (!changed) return next
    // swap buffers (reuse allocated arrays)
    const tmp = cur
    cur = next
    next = tmp
  }

  // In pathological cases, just return last state
  return cur
}

/**
 * Regional maxima (grayscale):
 * max = I - RecDilation(I - 1, I)
 * output is binary (0/255)
 */
export function regionalMaxima(img: GrayImage, shape: SeShape = 'square'): GrayImage {
  const w = img.width
  const h = img.height
  const minus1 = createGrayImage(w, h, 0)
  const a = img.data
  const b = minus1.data
  for (let i = 0; i < a.length; i++) {
    const v = a[i] - 1
    b[i] = v < 0 ? 0 : v
  }

  const rec = reconstructionByDilation(minus1, img, 1, shape)
  const diff = subtract(img, rec)
  // any positive -> 255
  const out = createGrayImage(w, h, 0)
  const d = diff.data
  const o = out.data
  for (let i = 0; i < d.length; i++) o[i] = d[i] > 0 ? 255 : 0
  return out
}


