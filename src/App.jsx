import { useCallback, useEffect, useMemo, useState } from 'react'
import ReactFlow, { Background, Controls, MiniMap, ReactFlowProvider, useReactFlow } from 'reactflow'
import { Plus, Zap } from 'lucide-react'
import { useGraphStore } from './store/useGraphStore'
import { ALL_ALGOS, ALGO_DEFS } from './utils/algorithms'
import { ImageSourceNode } from './nodes/ImageSourceNode'
import { NumberNode } from './nodes/NumberNode'
import { AlgoNode } from './nodes/AlgoNode'

function SidebarItem({ label, sub, payload }) {
  return (
    <div
      className="cursor-grab rounded-md border border-slate-800 bg-slate-900/60 px-3 py-2 text-sm text-slate-100 hover:bg-slate-900 active:cursor-grabbing"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/reactflow', JSON.stringify(payload))
        e.dataTransfer.effectAllowed = 'move'
      }}
    >
      <div className="font-medium">{label}</div>
      {sub ? <div className="text-[11px] text-slate-400">{sub}</div> : null}
    </div>
  )
}

function FlowCanvas() {
  const rf = useReactFlow()

  const nodes = useGraphStore((s) => s.nodes)
  const edges = useGraphStore((s) => s.edges)
  const stats = useGraphStore((s) => s.stats)
  const onNodesChange = useGraphStore((s) => s.onNodesChange)
  const onEdgesChange = useGraphStore((s) => s.onEdgesChange)
  const onConnect = useGraphStore((s) => s.onConnect)
  const addImageSourceNode = useGraphStore((s) => s.addImageSourceNode)
  const addNumberNode = useGraphStore((s) => s.addNumberNode)
  const addAlgoNode = useGraphStore((s) => s.addAlgoNode)

  const nodeTypes = useMemo(
    () => ({
      imageSource: ImageSourceNode,
      number: NumberNode,
      algo: AlgoNode,
    }),
    [],
  )

  const onDragOver = useCallback((e) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }, [])

  const onDrop = useCallback(
    (e) => {
      e.preventDefault()
      const raw = e.dataTransfer.getData('application/reactflow')
      if (!raw) return
      let payload
      try {
        payload = JSON.parse(raw)
      } catch {
        return
      }
      const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })

      if (payload.type === 'imageSource') addImageSourceNode(pos)
      if (payload.type === 'number') addNumberNode(pos, payload.initial)
      if (payload.type === 'algo') addAlgoNode(payload.algo, pos)
    },
    [addAlgoNode, addImageSourceNode, addNumberNode, rf],
  )

  useEffect(() => {
    if (nodes.length) return
    const imgId = addImageSourceNode({ x: 60, y: 60 })
    addNumberNode({ x: 60, y: 360 }, { label: 'Radius', value: 2, min: 0, max: 25, step: 1 })
    addAlgoNode('dilation', { x: 420, y: 80 })
    // avoid eslint unused warnings (some setups warn about bare vars)
    void imgId
    // fit after initial nodes mount
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 300 }), 50)
  }, [addAlgoNode, addImageSourceNode, addNumberNode, nodes.length, rf])

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-3 py-2">
        <div className="flex items-center gap-2 text-sm text-slate-200">
          <Zap className="h-4 w-4 text-sky-400" />
          <span className="font-semibold">Visual Block Image Processing</span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-400">
            {Math.round(stats.lastComputeMs)}ms {stats.debounceMode ? '(debounced)' : '(realtime)'}
          </span>
        </div>
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-md bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sky-500"
          onClick={() => rf.fitView({ padding: 0.2, duration: 300 })}
        >
          <Plus className="h-4 w-4" />
          Fit view
        </button>
      </div>

      <div className="min-h-0 flex-1" onDrop={onDrop} onDragOver={onDragOver}>
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          nodeTypes={nodeTypes}
          fitView
          proOptions={{ hideAttribution: true }}
        >
          <Background gap={16} size={1} color="#1f2937" />
          <Controls />
          <MiniMap pannable zoomable />
        </ReactFlow>
      </div>
    </div>
  )
}

export default function App() {
  const [algoFilter, setAlgoFilter] = useState('')
  const filtered = useMemo(() => {
    const q = algoFilter.trim().toLowerCase()
    if (!q) return ALL_ALGOS
    return ALL_ALGOS.filter((k) => k.toLowerCase().includes(q) || ALGO_DEFS[k].label.toLowerCase().includes(q))
  }, [algoFilter])

  return (
    <div className="flex h-full min-h-0">
      <aside className="w-[320px] shrink-0 border-r border-slate-800 bg-slate-950/40 p-3">
        <div className="text-sm font-semibold text-slate-100">Blocks</div>
        <div className="mt-2 space-y-2">
          <SidebarItem label="Image Source" sub="Paint / upload an input image" payload={{ type: 'imageSource' }} />
          <SidebarItem
            label="Number"
            sub="Radius / threshold / constants"
            payload={{ type: 'number', initial: { label: 'Number', value: 2, min: 0, max: 255, step: 1 } }}
          />
        </div>

        <div className="mt-4 text-sm font-semibold text-slate-100">Algorithms</div>
        <input
          className="mt-2 w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-sm text-slate-100 outline-none focus:border-sky-500"
          placeholder="Filter algos…"
          value={algoFilter}
          onChange={(e) => setAlgoFilter(e.target.value)}
        />
        <div className="mt-2 max-h-[calc(100vh-220px)] space-y-2 overflow-auto pr-1">
          {filtered.map((k) => (
            <SidebarItem key={k} label={ALGO_DEFS[k].label} sub={k} payload={{ type: 'algo', algo: k }} />
          ))}
        </div>

        <div className="mt-4 text-[11px] text-slate-500">
          Tip: drag blocks onto the canvas. Connections are type-safe: <span className="text-slate-300">image→image</span>{' '}
          and <span className="text-slate-300">number→number</span> only.
        </div>
      </aside>

      <ReactFlowProvider>
        <FlowCanvas />
      </ReactFlowProvider>
    </div>
  )
}
