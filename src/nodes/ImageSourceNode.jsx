import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Handle, Position } from 'reactflow'
import { Eye, ImageUp, Trash2, X } from 'lucide-react'
import { useGraphStore } from '../store/useGraphStore'
import { grayFromImageData, grayToImageData } from '../utils/imageProcessing'

function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n))
}

function drawFull(ctx, img) {
  const imageData = grayToImageData(img)
  ctx.putImageData(imageData, 0, 0)
}

export const ImageSourceNode = memo(function ImageSourceNode({ id, data }) {
  const canvasRef = useRef(null)
  const modalCanvasRef = useRef(null)
  const fileRef = useRef(null)
  const paintingRef = useRef({ active: false, value: 0 })
  const widthRef = useRef(null)
  const heightRef = useRef(null)
  const [isVisualizing, setIsVisualizing] = useState(false)
  const [modalScale, setModalScale] = useState(1)

  const getImageBuffer = useGraphStore((s) => s.getImageBuffer)
  const mutateImagePixel = useGraphStore((s) => s.mutateImagePixel)
  const requestRecompute = useGraphStore((s) => s.requestRecompute)
  const deleteNode = useGraphStore((s) => s.deleteNode)
  const setImageSourceImage = useGraphStore((s) => s.setImageSourceImage)
  const resizeImageSource = useGraphStore((s) => s.resizeImageSource)
  const maxUploadDim = useGraphStore((s) => s.maxUploadDim)

  const img = useMemo(() => getImageBuffer(data.imageKey), [getImageBuffer, data.imageKey])

  const redrawCanvasFromBuffer = useCallback((canvas) => {
    if (!canvas) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const buffer = getImageBuffer(data.imageKey)
    if (!buffer) return
    canvas.width = buffer.width
    canvas.height = buffer.height
    ctx.imageSmoothingEnabled = false
    drawFull(ctx, buffer)
  }, [getImageBuffer, data.imageKey])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return

    const buffer = getImageBuffer(data.imageKey)
    if (!buffer) return

    canvas.width = buffer.width
    canvas.height = buffer.height
    ctx.imageSmoothingEnabled = false
    drawFull(ctx, buffer)
  }, [data.imageKey, data.width, data.height, getImageBuffer])

  useEffect(() => {
    if (!isVisualizing) return
    const canvas = modalCanvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    const buffer = getImageBuffer(data.imageKey)
    if (!buffer) return
    canvas.width = buffer.width
    canvas.height = buffer.height
    ctx.imageSmoothingEnabled = false
    drawFull(ctx, buffer)
  }, [isVisualizing, data.imageKey, data.width, data.height, getImageBuffer])

  useEffect(() => {
    if (!isVisualizing) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsVisualizing(false)
        // sync node canvas once when leaving modal
        redrawCanvasFromBuffer(canvasRef.current)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isVisualizing, redrawCanvasFromBuffer])

  useEffect(() => {
    if (!isVisualizing) return
    const recomputeScale = () => {
      const buffer = getImageBuffer(data.imageKey)
      if (!buffer) return
      // keep integer scale so pixels stay crisp and aligned
      const maxW = Math.max(200, window.innerWidth - 120)
      const maxH = Math.max(200, window.innerHeight - 220)
      const s = Math.floor(Math.min(maxW / buffer.width, maxH / buffer.height))
      setModalScale(Math.max(1, Math.min(32, s)))
    }
    recomputeScale()
    window.addEventListener('resize', recomputeScale)
    return () => window.removeEventListener('resize', recomputeScale)
  }, [isVisualizing, data.imageKey, getImageBuffer])

  const getPixelFromEvent = (e) => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const buffer = getImageBuffer(data.imageKey)
    if (!buffer) return null
    const x = Math.floor(((e.clientX - rect.left) * buffer.width) / rect.width)
    const y = Math.floor(((e.clientY - rect.top) * buffer.height) / rect.height)
    return { x: clamp(x, 0, buffer.width - 1), y: clamp(y, 0, buffer.height - 1) }
  }

  const getPixelFromEventCanvas = (canvas, e) => {
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    const buffer = getImageBuffer(data.imageKey)
    if (!buffer) return null
    const x = Math.floor(((e.clientX - rect.left) * buffer.width) / rect.width)
    const y = Math.floor(((e.clientY - rect.top) * buffer.height) / rect.height)
    return { x: clamp(x, 0, buffer.width - 1), y: clamp(y, 0, buffer.height - 1) }
  }

  const paintAt = (x, y, v) => {
    mutateImagePixel(data.imageKey, x, y, v)
    // NOTE: we intentionally do NOT draw to any canvas here; drawing is handled
    // per-surface (node canvas vs modal canvas) to keep the modal independent.
  }

  const drawPixelOnCanvas = (canvas, x, y, v) => {
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = v === 0 ? '#000' : '#fff'
    ctx.fillRect(x, y, 1, 1)
  }

  const onPointerDown = (e) => {
    if (data.isUploaded) return
    if (e.button !== 0 && e.button !== 2) return
    e.preventDefault()
    e.stopPropagation()

    const paintValue = e.button === 0 ? 0 : 255
    paintingRef.current.active = true
    paintingRef.current.value = paintValue

    const p = getPixelFromEvent(e)
    if (p) {
      paintAt(p.x, p.y, paintValue)
      drawPixelOnCanvas(canvasRef.current, p.x, p.y, paintValue)
    }
    requestRecompute()

    canvasRef.current?.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e) => {
    if (data.isUploaded) return
    if (!paintingRef.current.active) return
    e.preventDefault()
    const p = getPixelFromEvent(e)
    if (!p) return
    paintAt(p.x, p.y, paintingRef.current.value)
    drawPixelOnCanvas(canvasRef.current, p.x, p.y, paintingRef.current.value)
    requestRecompute()
  }

  const onPointerUp = (e) => {
    if (!paintingRef.current.active) return
    e.preventDefault()
    paintingRef.current.active = false
    requestRecompute()
    canvasRef.current?.releasePointerCapture?.(e.pointerId)
  }

  const onContextMenu = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }

  const onModalPointerDown = (e) => {
    if (data.isUploaded) return
    if (e.button !== 0 && e.button !== 2) return
    e.preventDefault()
    e.stopPropagation()

    const paintValue = e.button === 0 ? 0 : 255
    paintingRef.current.active = true
    paintingRef.current.value = paintValue

    const p = getPixelFromEventCanvas(modalCanvasRef.current, e)
    if (p) {
      paintAt(p.x, p.y, paintValue)
      drawPixelOnCanvas(modalCanvasRef.current, p.x, p.y, paintValue)
    }
    requestRecompute()

    modalCanvasRef.current?.setPointerCapture?.(e.pointerId)
  }

  const onModalPointerMove = (e) => {
    if (data.isUploaded) return
    if (!paintingRef.current.active) return
    e.preventDefault()
    const p = getPixelFromEventCanvas(modalCanvasRef.current, e)
    if (!p) return
    paintAt(p.x, p.y, paintingRef.current.value)
    drawPixelOnCanvas(modalCanvasRef.current, p.x, p.y, paintingRef.current.value)
    requestRecompute()
  }

  const onModalPointerUp = (e) => {
    if (!paintingRef.current.active) return
    e.preventDefault()
    paintingRef.current.active = false
    requestRecompute()
    modalCanvasRef.current?.releasePointerCapture?.(e.pointerId)
  }

  const onUpload = async (file) => {
    if (!file) return

    const bitmap = await createImageBitmap(file)
    const maxDim = maxUploadDim
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))

    const off = document.createElement('canvas')
    off.width = w
    off.height = h
    const octx = off.getContext('2d', { willReadFrequently: true })
    if (!octx) return
    octx.imageSmoothingEnabled = true
    octx.drawImage(bitmap, 0, 0, w, h)

    const imageData = octx.getImageData(0, 0, w, h)
    const gray = grayFromImageData(imageData)
    setImageSourceImage(id, gray, { uploaded: true })

    // draw immediately to avoid re-render work
    const canvas = canvasRef.current
    if (canvas) {
      const ctx = canvas.getContext('2d')
      if (ctx) {
        canvas.width = gray.width
        canvas.height = gray.height
        ctx.imageSmoothingEnabled = false
        drawFull(ctx, gray)
      }
    }
    requestRecompute()
  }

  const applyResize = () => {
    if (data.isUploaded) return
    const wRaw = widthRef.current?.value ?? ''
    const hRaw = heightRef.current?.value ?? ''
    const wParsed = Number.parseInt(wRaw, 10)
    const hParsed = Number.parseInt(hRaw, 10)
    const w = Number.isFinite(wParsed) ? Math.max(1, Math.min(800, wParsed)) : data.width
    const h = Number.isFinite(hParsed) ? Math.max(1, Math.min(800, hParsed)) : data.height
    resizeImageSource(id, w, h)
  }

  return (
    <div className="w-[260px] rounded-lg border border-slate-800 bg-slate-900/70 shadow">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <div className="text-sm font-semibold text-slate-100">{data.label ?? 'Image Source'}</div>
        <div className="flex items-center gap-2">
          <button
            className="inline-flex items-center rounded-md bg-slate-800 p-1 text-slate-100 hover:bg-slate-700"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setIsVisualizing(true)
            }}
            title="Visualize"
            type="button"
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-100 hover:bg-slate-700"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              fileRef.current?.click()
            }}
            title="Upload image"
            type="button"
          >
            <ImageUp className="h-3.5 w-3.5" />
            Upload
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
        <input
          ref={fileRef}
          className="hidden"
          type="file"
          accept="image/*"
          onChange={(e) => onUpload(e.target.files?.[0] ?? null)}
        />
      </div>

      <div className="px-3 py-2">
        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <div>
            Paint:{' '}
            <span className={data.isUploaded ? 'text-slate-500' : 'text-slate-200'}>Left = black</span>,{' '}
            <span className={data.isUploaded ? 'text-slate-500' : 'text-slate-200'}>Right = white</span>
          </div>
          {data.isUploaded ? <div className="text-rose-200/80">Read-only (uploaded)</div> : null}
        </div>

        <div className="mt-2 flex items-center gap-2 text-[11px]">
          <div className="text-slate-400">Resolution</div>
          <input
            key={`w-${data.width}`}
            ref={widthRef}
            className="nodrag w-[72px] rounded border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 outline-none disabled:opacity-50"
            type="number"
            min={1}
            max={800}
            step={1}
            defaultValue={data.width}
            disabled={data.isUploaded}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyResize()
            }}
            onBlur={applyResize}
          />
          <div className="text-slate-500">×</div>
          <input
            key={`h-${data.height}`}
            ref={heightRef}
            className="nodrag w-[72px] rounded border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-100 outline-none disabled:opacity-50"
            type="number"
            min={1}
            max={800}
            step={1}
            defaultValue={data.height}
            disabled={data.isUploaded}
            onPointerDown={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applyResize()
            }}
            onBlur={applyResize}
          />
        </div>

        <div className="mt-2 rounded-md bg-slate-950 p-2">
          <canvas
            ref={canvasRef}
            className="h-[200px] w-full rounded border border-slate-800 [image-rendering:pixelated]"
            onContextMenu={onContextMenu}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onPointerLeave={onPointerUp}
          />
        </div>

        <div className="mt-2 text-[11px] text-slate-400">
          {img ? (
            <>
              {img.width}×{img.height}
            </>
          ) : (
            '—'
          )}
        </div>
      </div>

      <Handle
        id="img:out"
        type="source"
        position={Position.Right}
        className="h-3 w-3 border-2 border-slate-900 bg-sky-400"
      />

      {isVisualizing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            // click outside closes
            if (e.target === e.currentTarget) {
              setIsVisualizing(false)
              // sync node canvas once when leaving modal
              redrawCanvasFromBuffer(canvasRef.current)
            }
          }}
        >
          <div className="w-full max-w-5xl rounded-xl border border-slate-800 bg-slate-950 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <div className="text-sm font-semibold text-slate-100">
                {data.label ?? 'Image Source'}{' '}
                <span className="text-xs font-normal text-slate-400">
                  ({data.width}×{data.height})
                </span>
              </div>
              <button
                className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-1 text-xs text-slate-100 hover:bg-slate-700"
                type="button"
                onClick={() => {
                  setIsVisualizing(false)
                  // sync node canvas once when leaving modal
                  redrawCanvasFromBuffer(canvasRef.current)
                }}
                title="Close"
              >
                <X className="h-4 w-4" />
                Close
              </button>
            </div>

            <div className="p-4">
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <div>
                  Paint:{' '}
                  <span className={data.isUploaded ? 'text-slate-500' : 'text-slate-200'}>Left = black</span>,{' '}
                  <span className={data.isUploaded ? 'text-slate-500' : 'text-slate-200'}>Right = white</span>
                </div>
                {data.isUploaded ? <div className="text-rose-200/80">Read-only (uploaded)</div> : <div>Esc to close</div>}
              </div>

              <div className="mt-3 flex items-center justify-center rounded-lg bg-black p-3">
                <canvas
                  ref={modalCanvasRef}
                  className="max-h-[78vh] max-w-[92vw] rounded border border-slate-800 [image-rendering:pixelated]"
                  style={{
                    width: `${(img?.width ?? data.width) * modalScale}px`,
                    height: `${(img?.height ?? data.height) * modalScale}px`,
                  }}
                  onContextMenu={onContextMenu}
                  onPointerDown={onModalPointerDown}
                  onPointerMove={onModalPointerMove}
                  onPointerUp={onModalPointerUp}
                  onPointerCancel={onModalPointerUp}
                  onPointerLeave={onModalPointerUp}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
})


