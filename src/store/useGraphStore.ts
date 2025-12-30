import { create } from 'zustand'
import { addEdge, applyEdgeChanges, applyNodeChanges, type Connection, type Edge, type EdgeChange, type Node, type NodeChange } from 'reactflow'
import type { GrayImage, SeShape } from '../utils/imageProcessing'
import { createGrayImage, cloneGrayImage, resizeGrayImageNearest } from '../utils/imageProcessing'
import { ALGO_DEFS, type AlgoKind } from '../utils/algorithms'

export type ImageSourceNodeData = {
  label: string
  imageKey: string
  width: number
  height: number
  /**
   * If true, the image came from an upload and is read-only (no painting / no resize).
   */
  isUploaded: boolean
}

export type NumberNodeData = {
  label: string
  value: number
  min?: number
  max?: number
  step?: number
}

export type AlgoNodeData = {
  label: string
  algo: AlgoKind
  seShape: SeShape
  outputKey: string
  outputRev: number
  lastMs?: number
  error?: string | null
}

export type GraphNode = Node<ImageSourceNodeData | NumberNodeData | AlgoNodeData>

type ComputeStats = {
  lastComputeMs: number
  debounceMode: boolean
}

const DEFAULT_IMAGE_SIZE = 250
const MAX_UPLOAD_DIM = 800

const imageBuffers = new Map<string, GrayImage>()
const algoOutputs = new Map<string, GrayImage>()

let recomputeTimer: number | null = null

function nowMs() {
  return performance.now()
}

function newId(prefix: string) {
  return `${prefix}_${Math.random().toString(16).slice(2)}_${Date.now().toString(16)}`
}

function handleKind(handleId: string | null | undefined): 'img' | 'num' | null {
  if (!handleId) return null
  if (handleId.startsWith('img:')) return 'img'
  if (handleId.startsWith('num:')) return 'num'
  return null
}

function topoSort(nodes: GraphNode[], edges: Edge[]): string[] {
  const ids = nodes.map((n) => n.id)
  const inDeg = new Map<string, number>()
  const out = new Map<string, string[]>()
  for (const id of ids) {
    inDeg.set(id, 0)
    out.set(id, [])
  }

  for (const e of edges) {
    if (!e.source || !e.target) continue
    if (!inDeg.has(e.source) || !inDeg.has(e.target)) continue
    out.get(e.source)?.push(e.target)
    inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1)
  }

  const q: string[] = []
  for (const [id, d] of inDeg) if (d === 0) q.push(id)

  const order: string[] = []
  while (q.length) {
    const id = q.shift()!
    order.push(id)
    for (const nb of out.get(id) ?? []) {
      const d = (inDeg.get(nb) ?? 0) - 1
      inDeg.set(nb, d)
      if (d === 0) q.push(nb)
    }
  }

  // cycles: append remaining in arbitrary order
  if (order.length !== ids.length) {
    const seen = new Set(order)
    for (const id of ids) if (!seen.has(id)) order.push(id)
  }

  return order
}

function findIncoming(edges: Edge[], target: string, targetHandle: string): Edge | undefined {
  // We enforce at most one per handle, so first match is fine.
  return edges.find((e) => e.target === target && e.targetHandle === targetHandle)
}

export type GraphState = {
  nodes: GraphNode[]
  edges: Edge[]
  stats: ComputeStats

  // reactflow plumbing
  onNodesChange: (changes: NodeChange[]) => void
  onEdgesChange: (changes: EdgeChange[]) => void
  onConnect: (connection: Connection) => void

  // node creation
  addImageSourceNode: (pos?: { x: number; y: number }, initial?: { width?: number; height?: number }) => string
  addNumberNode: (pos?: { x: number; y: number }, initial?: Partial<NumberNodeData>) => string
  addAlgoNode: (algo: AlgoKind, pos?: { x: number; y: number }) => string

  // node edits
  setNumberValue: (nodeId: string, value: number) => void
  setAlgoSeShape: (nodeId: string, shape: SeShape) => void
  deleteNode: (nodeId: string) => void
  /**
   * Replace the underlying buffer for an ImageSource node, optionally marking it uploaded/read-only.
   */
  setImageSourceImage: (nodeId: string, img: GrayImage, opts?: { uploaded?: boolean }) => void
  /**
   * Change ImageSource resolution (only allowed while not uploaded).
   */
  resizeImageSource: (nodeId: string, width: number, height: number) => void

  // image buffers
  getImageBuffer: (imageKey: string) => GrayImage | undefined
  setImageBuffer: (imageKey: string, img: GrayImage) => void
  mutateImagePixel: (imageKey: string, x: number, y: number, v: number) => void

  // outputs
  getAlgoOutput: (outputKey: string) => GrayImage | undefined
  duplicateAlgoOutputToImageSource: (algoNodeId: string) => void

  // execution
  requestRecompute: () => void
  recomputeNow: () => void

  // helper for uploads
  maxUploadDim: number
}

export const useGraphStore = create<GraphState>((set, get) => ({
  nodes: [],
  edges: [],
  stats: { lastComputeMs: 0, debounceMode: false },
  maxUploadDim: MAX_UPLOAD_DIM,

  onNodesChange: (changes) => {
    // moving nodes shouldn't force recompute
    set((s) => ({ nodes: applyNodeChanges(changes, s.nodes) }))
  },

  onEdgesChange: (changes) => {
    set((s) => ({ edges: applyEdgeChanges(changes, s.edges) }))
    get().requestRecompute()
  },

  onConnect: (connection) => {
    const sKind = handleKind(connection.sourceHandle)
    const tKind = handleKind(connection.targetHandle)
    if (!sKind || !tKind || sKind !== tKind) return

    set((s) => {
      // enforce single input per target handle
      const filtered = connection.targetHandle
        ? s.edges.filter((e) => !(e.target === connection.target && e.targetHandle === connection.targetHandle))
        : s.edges

      const edge = addEdge(
        {
          ...connection,
          type: 'smoothstep',
          animated: false,
        },
        filtered,
      )
      return { edges: edge }
    })

    get().requestRecompute()
  },

  addImageSourceNode: (pos, initial) => {
    const id = newId('img')
    const imageKey = newId('buf')
    const width = initial?.width ?? DEFAULT_IMAGE_SIZE
    const height = initial?.height ?? DEFAULT_IMAGE_SIZE

    imageBuffers.set(imageKey, createGrayImage(width, height, 255))

    const node: GraphNode = {
      id,
      type: 'imageSource',
      position: pos ?? { x: 80, y: 80 },
      data: {
        label: 'Image Source',
        imageKey,
        width,
        height,
        isUploaded: false,
      },
    }

    set((s) => ({ nodes: [...s.nodes, node] }))
    get().requestRecompute()
    return id
  },

  addNumberNode: (pos, initial) => {
    const id = newId('num')
    const node: GraphNode = {
      id,
      type: 'number',
      position: pos ?? { x: 100, y: 100 },
      data: {
        label: initial?.label ?? 'Number',
        value: initial?.value ?? 2,
        min: initial?.min,
        max: initial?.max,
        step: initial?.step ?? 1,
      },
    }
    set((s) => ({ nodes: [...s.nodes, node] }))
    get().requestRecompute()
    return id
  },

  addAlgoNode: (algo, pos) => {
    const id = newId('algo')
    const outputKey = newId('out')
    const def = ALGO_DEFS[algo]
    const node: GraphNode = {
      id,
      type: 'algo',
      position: pos ?? { x: 300, y: 120 },
      data: {
        label: def.label,
        algo,
        seShape: 'square',
        outputKey,
        outputRev: 0,
        error: null,
      },
    }
    set((s) => ({ nodes: [...s.nodes, node] }))
    get().requestRecompute()
    return id
  },

  setNumberValue: (nodeId, value) => {
    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== 'number') return n
        return { ...n, data: { ...(n.data as NumberNodeData), value } }
      }),
    }))
    get().requestRecompute()
  },

  setAlgoSeShape: (nodeId, shape) => {
    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== 'algo') return n
        const d = n.data as AlgoNodeData
        return { ...n, data: { ...d, seShape: shape } }
      }),
    }))
    get().requestRecompute()
  },

  deleteNode: (nodeId) => {
    const node = get().nodes.find((n) => n.id === nodeId)
    if (!node) return

    // cleanup buffers
    if (node.type === 'imageSource') {
      const d = node.data as ImageSourceNodeData
      imageBuffers.delete(d.imageKey)
    } else if (node.type === 'algo') {
      const d = node.data as AlgoNodeData
      algoOutputs.delete(d.outputKey)
    }

    set((s) => ({
      nodes: s.nodes.filter((n) => n.id !== nodeId),
      edges: s.edges.filter((e) => e.source !== nodeId && e.target !== nodeId),
    }))
    get().requestRecompute()
  },

  setImageSourceImage: (nodeId, img, opts) => {
    const node = get().nodes.find((n) => n.id === nodeId && n.type === 'imageSource')
    if (!node) return
    const d = node.data as ImageSourceNodeData
    imageBuffers.set(d.imageKey, img)

    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== 'imageSource') return n
        const cur = n.data as ImageSourceNodeData
        return {
          ...n,
          data: {
            ...cur,
            width: img.width,
            height: img.height,
            isUploaded: opts?.uploaded ?? cur.isUploaded,
          },
        }
      }),
    }))

    get().requestRecompute()
  },

  resizeImageSource: (nodeId, width, height) => {
    const node = get().nodes.find((n) => n.id === nodeId && n.type === 'imageSource')
    if (!node) return
    const d = node.data as ImageSourceNodeData
    if (d.isUploaded) return

    const w = Math.max(1, Math.floor(width))
    const h = Math.max(1, Math.floor(height))

    const cur = imageBuffers.get(d.imageKey) ?? createGrayImage(d.width, d.height, 255)
    const next = resizeGrayImageNearest(cur, w, h)
    imageBuffers.set(d.imageKey, next)

    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.id !== nodeId || n.type !== 'imageSource') return n
        const curData = n.data as ImageSourceNodeData
        return { ...n, data: { ...curData, width: next.width, height: next.height } }
      }),
    }))

    get().requestRecompute()
  },

  getImageBuffer: (imageKey) => imageBuffers.get(imageKey),

  setImageBuffer: (imageKey, img) => {
    imageBuffers.set(imageKey, img)
    get().requestRecompute()
  },

  mutateImagePixel: (imageKey, x, y, v) => {
    const img = imageBuffers.get(imageKey)
    if (!img) return
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return
    img.data[y * img.width + x] = v <= 0 ? 0 : v >= 255 ? 255 : v | 0
    // IMPORTANT: do not set() state here; keep painting fast and avoid re-render.
  },

  getAlgoOutput: (outputKey) => algoOutputs.get(outputKey),

  duplicateAlgoOutputToImageSource: (algoNodeId) => {
    const node = get().nodes.find((n) => n.id === algoNodeId && n.type === 'algo')
    if (!node) return
    const d = node.data as AlgoNodeData
    const out = algoOutputs.get(d.outputKey)
    if (!out) return

    const newNodeId = get().addImageSourceNode({ x: node.position.x + 40, y: node.position.y + 220 }, { width: out.width, height: out.height })
    const created = get().nodes.find((n) => n.id === newNodeId && n.type === 'imageSource')
    if (!created) return
    const createdData = created.data as ImageSourceNodeData
    imageBuffers.set(createdData.imageKey, cloneGrayImage(out))
    get().requestRecompute()
  },

  requestRecompute: () => {
    const { debounceMode } = get().stats
    if (debounceMode) {
      if (recomputeTimer) window.clearTimeout(recomputeTimer)
      recomputeTimer = window.setTimeout(() => {
        recomputeTimer = null
        get().recomputeNow()
      }, 500)
      return
    }
    get().recomputeNow()
  },

  recomputeNow: () => {
    const start = nowMs()
    const { nodes, edges } = get()

    const nodeById = new Map<string, GraphNode>()
    for (const n of nodes) nodeById.set(n.id, n)

    const order = topoSort(nodes, edges)

    const computedImages = new Map<string, GrayImage>()
    const computedNumbers = new Map<string, number>()
    const algoErrors = new Map<string, string | null>()

    for (const id of order) {
      const node = nodeById.get(id)
      if (!node) continue

      try {
        if (node.type === 'imageSource') {
          const d = node.data as ImageSourceNodeData
          const img = imageBuffers.get(d.imageKey) ?? createGrayImage(d.width, d.height, 255)
          imageBuffers.set(d.imageKey, img)
          computedImages.set(id, img)
          algoErrors.set(id, null)
        } else if (node.type === 'number') {
          const d = node.data as NumberNodeData
          computedNumbers.set(id, Number.isFinite(d.value) ? d.value : 0)
          algoErrors.set(id, null)
        } else if (node.type === 'algo') {
          const d = node.data as AlgoNodeData
          const def = ALGO_DEFS[d.algo]

          const images: Record<string, GrayImage | undefined> = {}
          const numbers: Record<string, number | undefined> = {}

          for (const input of def.inputs) {
            const e = findIncoming(edges, node.id, input.id)
            if (!e || !e.source) {
              if (input.optional) continue
              throw new Error(`Missing input: ${input.label}`)
            }
            const srcNode = nodeById.get(e.source)
            if (!srcNode) {
              if (input.optional) continue
              throw new Error(`Missing source node for: ${input.label}`)
            }

            if (input.kind === 'img') {
              const img = computedImages.get(srcNode.id)
              if (!img) {
                if (input.optional) continue
                throw new Error(`Upstream image not ready: ${input.label}`)
              }
              images[input.id] = img
            } else {
              const num = computedNumbers.get(srcNode.id)
              if (typeof num !== 'number') {
                if (input.optional) continue
                throw new Error(`Upstream number not ready: ${input.label}`)
              }
              numbers[input.id] = num
            }
          }

          const out = def.compute({ images, numbers, seShape: d.seShape })
          algoOutputs.set(d.outputKey, out)
          computedImages.set(node.id, out)
          algoErrors.set(node.id, null)
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        algoErrors.set(node.id, msg)
        if (node.type === 'algo') {
          // keep last output for preview; still mark error
          const d = node.data as AlgoNodeData
          const prev = algoOutputs.get(d.outputKey)
          if (prev) computedImages.set(node.id, prev)
        }
      }
    }

    const elapsed = nowMs() - start
    const debounceMode = get().stats.debounceMode || elapsed > 200

    // bump outputRev on algo nodes to let previews redraw, and surface errors
    set((s) => ({
      nodes: s.nodes.map((n) => {
        if (n.type !== 'algo') return n
        const d = n.data as AlgoNodeData
        const err = algoErrors.get(n.id) ?? null
        return {
          ...n,
          data: {
            ...d,
            outputRev: d.outputRev + 1,
            lastMs: elapsed,
            error: err,
          },
        }
      }),
      stats: { lastComputeMs: elapsed, debounceMode },
    }))
  },
}))


