import type { GrayImage, SeShape } from './imageProcessing'
import {
  add,
  closing,
  dilation,
  erosion,
  geodesicDilation,
  invert,
  morphologicalGradient,
  opening,
  reconstructionByDilation,
  regionalMaxima,
  resizeGrayImageNearest,
  subtract,
  thresholdBinary,
} from './imageProcessing'

export type AlgoKind =
  | 'invert'
  | 'threshold'
  | 'add'
  | 'subtract'
  | 'erosion'
  | 'dilation'
  | 'opening'
  | 'closing'
  | 'gradient'
  | 'geodesicDilation'
  | 'reconstructionByDilation'
  | 'regionalMaxima'

export type SocketKind = 'img' | 'num'

export type AlgoInputDef = {
  id: string
  label: string
  kind: SocketKind
  optional?: boolean
  defaultValue?: number
}

export type AlgoDef = {
  kind: AlgoKind
  label: string
  inputs: AlgoInputDef[]
  /**
   * Some algos use the node-local SE shape. Others ignore it.
   */
  usesSeShape?: boolean
  compute: (args: {
    images: Record<string, GrayImage | undefined>
    numbers: Record<string, number | undefined>
    seShape: SeShape
  }) => GrayImage
}

function imgOrThrow(images: Record<string, GrayImage | undefined>, id: string): GrayImage {
  const v = images[id]
  if (!v) throw new Error(`Missing image input: ${id}`)
  return v
}

function numOr(numbers: Record<string, number | undefined>, id: string, fallback: number): number {
  const v = numbers[id]
  return Number.isFinite(v) ? (v as number) : fallback
}

function sameSize(a: GrayImage, b: GrayImage): [GrayImage, GrayImage] {
  if (a.width === b.width && a.height === b.height) return [a, b]
  return [a, resizeGrayImageNearest(b, a.width, a.height)]
}

export const ALGO_DEFS: Record<AlgoKind, AlgoDef> = {
  invert: {
    kind: 'invert',
    label: 'Invert',
    inputs: [{ id: 'img:in', label: 'Image', kind: 'img' }],
    compute: ({ images }) => invert(imgOrThrow(images, 'img:in')),
  },

  threshold: {
    kind: 'threshold',
    label: 'Threshold (Binary)',
    inputs: [
      { id: 'img:in', label: 'Image', kind: 'img' },
      { id: 'num:threshold', label: 'Threshold', kind: 'num', optional: true, defaultValue: 128 },
    ],
    compute: ({ images, numbers }) =>
      thresholdBinary(imgOrThrow(images, 'img:in'), numOr(numbers, 'num:threshold', 128)),
  },

  add: {
    kind: 'add',
    label: 'Add',
    inputs: [
      { id: 'img:a', label: 'A', kind: 'img' },
      { id: 'img:b', label: 'B', kind: 'img' },
    ],
    compute: ({ images }) => {
      const a = imgOrThrow(images, 'img:a')
      const b = imgOrThrow(images, 'img:b')
      const [aa, bb] = sameSize(a, b)
      return add(aa, bb)
    },
  },

  subtract: {
    kind: 'subtract',
    label: 'Subtract',
    inputs: [
      { id: 'img:a', label: 'A', kind: 'img' },
      { id: 'img:b', label: 'B', kind: 'img' },
    ],
    compute: ({ images }) => {
      const a = imgOrThrow(images, 'img:a')
      const b = imgOrThrow(images, 'img:b')
      const [aa, bb] = sameSize(a, b)
      return subtract(aa, bb)
    },
  },

  erosion: {
    kind: 'erosion',
    label: 'Erosion',
    usesSeShape: true,
    inputs: [
      { id: 'img:in', label: 'Image', kind: 'img' },
      { id: 'num:radius', label: 'Radius', kind: 'num', optional: true, defaultValue: 2 },
    ],
    compute: ({ images, numbers, seShape }) =>
      erosion(imgOrThrow(images, 'img:in'), numOr(numbers, 'num:radius', 2), seShape),
  },

  dilation: {
    kind: 'dilation',
    label: 'Dilation',
    usesSeShape: true,
    inputs: [
      { id: 'img:in', label: 'Image', kind: 'img' },
      { id: 'num:radius', label: 'Radius', kind: 'num', optional: true, defaultValue: 2 },
    ],
    compute: ({ images, numbers, seShape }) =>
      dilation(imgOrThrow(images, 'img:in'), numOr(numbers, 'num:radius', 2), seShape),
  },

  opening: {
    kind: 'opening',
    label: 'Opening',
    usesSeShape: true,
    inputs: [
      { id: 'img:in', label: 'Image', kind: 'img' },
      { id: 'num:radius', label: 'Radius', kind: 'num', optional: true, defaultValue: 2 },
    ],
    compute: ({ images, numbers, seShape }) =>
      opening(imgOrThrow(images, 'img:in'), numOr(numbers, 'num:radius', 2), seShape),
  },

  closing: {
    kind: 'closing',
    label: 'Closing',
    usesSeShape: true,
    inputs: [
      { id: 'img:in', label: 'Image', kind: 'img' },
      { id: 'num:radius', label: 'Radius', kind: 'num', optional: true, defaultValue: 2 },
    ],
    compute: ({ images, numbers, seShape }) =>
      closing(imgOrThrow(images, 'img:in'), numOr(numbers, 'num:radius', 2), seShape),
  },

  gradient: {
    kind: 'gradient',
    label: 'Morph. Gradient',
    usesSeShape: true,
    inputs: [
      { id: 'img:in', label: 'Image', kind: 'img' },
      { id: 'num:radius', label: 'Radius', kind: 'num', optional: true, defaultValue: 2 },
    ],
    compute: ({ images, numbers, seShape }) =>
      morphologicalGradient(imgOrThrow(images, 'img:in'), numOr(numbers, 'num:radius', 2), seShape),
  },

  geodesicDilation: {
    kind: 'geodesicDilation',
    label: 'Geodesic Dilation',
    usesSeShape: true,
    inputs: [
      { id: 'img:marker', label: 'Marker', kind: 'img' },
      { id: 'img:mask', label: 'Mask', kind: 'img' },
      { id: 'num:radius', label: 'Radius', kind: 'num', optional: true, defaultValue: 1 },
    ],
    compute: ({ images, numbers, seShape }) => {
      const marker = imgOrThrow(images, 'img:marker')
      const mask = imgOrThrow(images, 'img:mask')
      const [mm, mk] = sameSize(marker, mask)
      return geodesicDilation(mm, mk, numOr(numbers, 'num:radius', 1), seShape)
    },
  },

  reconstructionByDilation: {
    kind: 'reconstructionByDilation',
    label: 'Reconstruction (Dilation)',
    usesSeShape: true,
    inputs: [
      { id: 'img:marker', label: 'Marker', kind: 'img' },
      { id: 'img:mask', label: 'Mask', kind: 'img' },
    ],
    compute: ({ images, seShape }) => {
      const marker = imgOrThrow(images, 'img:marker')
      const mask = imgOrThrow(images, 'img:mask')
      const [mm, mk] = sameSize(marker, mask)
      return reconstructionByDilation(mm, mk, 1, seShape)
    },
  },

  regionalMaxima: {
    kind: 'regionalMaxima',
    label: 'Regional Maxima',
    usesSeShape: true,
    inputs: [{ id: 'img:in', label: 'Image', kind: 'img' }],
    compute: ({ images, seShape }) => regionalMaxima(imgOrThrow(images, 'img:in'), seShape),
  },
}

export const ALL_ALGOS: AlgoKind[] = Object.keys(ALGO_DEFS) as AlgoKind[]


