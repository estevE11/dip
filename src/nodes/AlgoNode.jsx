import { memo, useEffect, useMemo, useRef } from 'react'
import { Handle, Position } from 'reactflow'
import { Copy, Trash2, TriangleAlert } from 'lucide-react'
import { useGraphStore } from '../store/useGraphStore'
import { ALGO_DEFS } from '../utils/algorithms'
import { grayToImageData } from '../utils/imageProcessing'

function drawPreview(canvas, img) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.width = img.width
  canvas.height = img.height
  ctx.imageSmoothingEnabled = false
  ctx.putImageData(grayToImageData(img), 0, 0)
}

export const AlgoNode = memo(function AlgoNode({ id, data }) {
  const canvasRef = useRef(null)
  const getAlgoOutput = useGraphStore((s) => s.getAlgoOutput)
  const duplicate = useGraphStore((s) => s.duplicateAlgoOutputToImageSource)
  const setAlgoSeShape = useGraphStore((s) => s.setAlgoSeShape)
  const deleteNode = useGraphStore((s) => s.deleteNode)

  const def = useMemo(() => ALGO_DEFS[data.algo], [data.algo])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const out = getAlgoOutput(data.outputKey)
    if (!out) return
    drawPreview(canvas, out)
  }, [data.outputKey, data.outputRev, getAlgoOutput])

  return (
    <div className="w-[300px] rounded-lg border border-slate-800 bg-slate-900/70 shadow">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-slate-100">{def.label}</div>
          <div className="truncate text-[11px] text-slate-400">{data.algo}</div>
        </div>
        <div className="flex items-center gap-2">
          <button
            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-100 hover:bg-slate-700"
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              duplicate(id)
            }}
            title="Duplicate output into a new editable Image Source node"
          >
            <Copy className="h-3.5 w-3.5" />
            Duplicate
          </button>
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
      </div>

      <div className="relative px-3 py-2">
        <div className="flex items-start gap-3">
          <div className="flex-1">
            <div className="rounded-md bg-slate-950 p-2">
              <canvas ref={canvasRef} className="h-[120px] w-full rounded border border-slate-800 [image-rendering:pixelated]" />
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
              <div>{typeof data.lastMs === 'number' ? `${Math.round(data.lastMs)}ms` : '—'}</div>
              {def.usesSeShape ? (
                <div className="flex items-center gap-2">
                  <span>SE</span>
                  <select
                    className="rounded border border-slate-800 bg-slate-950 px-1 py-0.5 text-[11px] text-slate-100"
                    value={data.seShape}
                    onChange={(e) => setAlgoSeShape(id, e.target.value)}
                  >
                    <option value="square">Square</option>
                    <option value="circle">Circle</option>
                  </select>
                </div>
              ) : null}
            </div>
          </div>

          <div className="w-[120px]">
            <div className="text-xs font-semibold text-slate-200">Inputs</div>
            <div className="mt-2 space-y-2">
              {def.inputs.map((inp) => (
                <div key={inp.id} className="text-[11px] text-slate-300">
                  <div className="font-medium">{inp.label}</div>
                  <div className="text-[10px] text-slate-500">{inp.id}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {data.error ? (
          <div className="mt-2 flex items-start gap-2 rounded-md border border-rose-900/60 bg-rose-950/40 p-2 text-[11px] text-rose-200">
            <TriangleAlert className="mt-0.5 h-4 w-4 flex-none" />
            <div className="min-w-0 break-words">{data.error}</div>
          </div>
        ) : null}

        {/* Dynamic target handles */}
        {def.inputs.map((inp, idx) => (
          <Handle
            key={inp.id}
            id={inp.id}
            type="target"
            position={Position.Left}
            style={{ top: 54 + idx * 22 }}
            className={[
              'h-3 w-3 border-2 border-slate-900',
              inp.kind === 'img' ? 'bg-sky-400' : 'bg-amber-400',
            ].join(' ')}
          />
        ))}
      </div>

      <Handle
        id="img:out"
        type="source"
        position={Position.Right}
        className="h-3 w-3 border-2 border-slate-900 bg-sky-400"
      />
    </div>
  )
})


