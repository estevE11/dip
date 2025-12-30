import { memo } from 'react'
import { Handle, Position } from 'reactflow'
import { Trash2 } from 'lucide-react'
import { useGraphStore } from '../store/useGraphStore'

export const NumberNode = memo(function NumberNode({ id, data }) {
  const setNumberValue = useGraphStore((s) => s.setNumberValue)
  const deleteNode = useGraphStore((s) => s.deleteNode)

  const value = Number.isFinite(data.value) ? data.value : 0
  const min = data.min ?? -9999
  const max = data.max ?? 9999
  const step = data.step ?? 1

  return (
    <div className="w-[200px] rounded-lg border border-slate-800 bg-slate-900/70 shadow">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <div className="text-sm font-semibold text-slate-100">{data.label ?? 'Number'}</div>
        <button
          className="inline-flex items-center rounded-md bg-slate-800 p-1 text-slate-100 hover:bg-rose-900/60 hover:text-rose-200"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            deleteNode(id)
          }}
          title="Delete node"
          type="button"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <div className="px-3 py-2">
        <input
          className="nodrag nowheel w-full rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-sm text-slate-100 outline-none focus:border-sky-500"
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onPointerDown={(e) => {
            // Prevent ReactFlow from treating this as a drag interaction
            e.stopPropagation()
          }}
          onWheel={(e) => {
            // Prevent zoom / accidental value changes while scrolling the canvas
            e.stopPropagation()
          }}
          onChange={(e) => {
            const next = e.target.valueAsNumber
            if (Number.isNaN(next)) return
            setNumberValue(id, next)
          }}
        />
        <div className="mt-1 text-[11px] text-slate-400">Connect to numeric inputs (radius, threshold, …)</div>
      </div>

      <Handle
        id="num:out"
        type="source"
        position={Position.Right}
        className="h-3 w-3 border-2 border-slate-900 bg-amber-400"
      />
    </div>
  )
})


