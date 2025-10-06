import { useEffect, useRef, useState } from 'react'
import * as tf from '@tensorflow/tfjs'
import * as cocoSsd from '@tensorflow-models/coco-ssd'

export default function Home() {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const [model, setModel] = useState(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [fps, setFps] = useState(0)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const m = await cocoSsd.load()
      if (!mounted) return
      setModel(m)
      setLoading(false)
    })()
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    let rafId
    let last = performance.now()
    let frames = 0

    const detectLoop = async () => {
      if (!videoRef.current || videoRef.current.readyState !== 4 || !model) {
        rafId = requestAnimationFrame(detectLoop)
        return
      }
      const predictions = await model.detect(videoRef.current)
      drawPredictions(predictions)
      frames++
      const now = performance.now()
      if (now - last >= 1000) {
        setFps(frames)
        frames = 0
        last = now
      }
      rafId = requestAnimationFrame(detectLoop)
    }

    if (running) detectLoop()
    else cancelAnimationFrame(rafId)

    return () => cancelAnimationFrame(rafId)
  }, [running, model])

  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert('Camera access not supported in this browser')
      return
    }
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    videoRef.current.srcObject = stream
    await videoRef.current.play()
    setRunning(true)
  }

  const stopCamera = () => {
    const s = videoRef.current?.srcObject
    if (s) {
      const tracks = s.getTracks()
      tracks.forEach(t => t.stop())
      videoRef.current.srcObject = null
    }
    setRunning(false)
    const ctx = canvasRef.current.getContext('2d')
    ctx && ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height)
  }

  const drawPredictions = (predictions) => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    for (const p of predictions) {
      const [x, y, w, h] = p.bbox
      ctx.lineWidth = Math.max(2, Math.round(canvas.width / 300))
      ctx.strokeStyle = 'rgba(255,255,255,0.95)'
      ctx.setLineDash([6, 6])
      ctx.strokeRect(x, y, w, h)

      ctx.setLineDash([])
      ctx.fillStyle = 'rgba(0,0,0,0.6)'
      const label = `${p.class} ${(p.score * 100).toFixed(0)}%`
      const textW = ctx.measureText(label).width + 12
      const textH = 20
      ctx.fillRect(x, y - textH - 6, textW, textH)

      ctx.fillStyle = '#fff'
      ctx.font = '14px system-ui'
      ctx.fillText(label, x + 6, y - 10)
    }
  }

  const takeSnapshot = async () => {
    const canvas = document.createElement('canvas')
    const video = videoRef.current
    if (!video) return
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0)

    const overlay = canvasRef.current
    if (overlay) ctx.drawImage(overlay, 0, 0)
    const data = canvas.toDataURL('image/png')

    try {
      await fetch('/api/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ts: Date.now(), img: data })
      })
      alert('Snapshot logged to server (console).')
    } catch (e) {
      console.warn(e)
      alert('Snapshot ready (not logged).')
    }
  }

  return (
    <main className="page">
      <div className="container">
        <header className="topbar">
          <h1>Live Object Detector</h1>
          <div className="controls">
            <button className={`btn outline ${running ? 'active' : ''}`} onClick={() => running ? stopCamera() : startCamera()}>
              {running ? 'Stop Camera' : (loading ? 'Loading model...' : 'Start Camera')}
            </button>
            <button className="btn outline" onClick={takeSnapshot} disabled={!running}>Snapshot</button>
            <div className="meta">FPS: {fps} • Model: coco-ssd</div>
          </div>
        </header>

        <section className="viewer">
          <div className="video-wrap">
            <video ref={videoRef} className="video" playsInline muted />
            <canvas ref={canvasRef} className="overlay" />
          </div>
          <div className="hint">Allow camera — use environment/back camera for better results. Works offline (model downloaded to browser).</div>
        </section>

        <footer className="foot">Made for demo • Deploy on Vercel → no extra keys</footer>
      </div>

      <style jsx>{`
        .page { min-height:100vh; display:flex; align-items:center; justify-content:center; background: linear-gradient(180deg,#0f172a, #071028); color:#e6eef8; padding:20px; }
        .container { width:100%; max-width:980px; background: linear-gradient(180deg, rgba(255,255,255,0.03), rgba(255,255,255,0.01)); border-radius:12px; padding:18px; box-shadow:0 8px 30px rgba(2,6,23,0.6); }
        .topbar { display:flex; align-items:center; justify-content:space-between; gap:12px; }
        h1 { font-size:1.25rem; margin:0; }
        .controls { display:flex; gap:10px; align-items:center; }
        .btn { padding:10px 14px; border-radius:12px; font-weight:600; cursor:pointer; background:transparent; position:relative; overflow:hidden; }
        .btn.outline { border:2px solid rgba(255,255,255,0.12); }
        .btn.outline:before { content:''; position:absolute; left:-100%; top:0; height:100%; width:100%; background: linear-gradient(90deg, rgba(255,255,255,0.06), rgba(255,255,255,0.14), rgba(255,255,255,0.06)); transform: skewX(-12deg); transition: all 350ms ease; }
        .btn.outline:hover:before { left:100%; }
        .btn.outline:active { transform:translateY(1px) scale(0.995); }
        .btn.outline.active { box-shadow: 0 6px 18px rgba(59, 130, 246, 0.16); border-color: rgba(59, 130, 246, 0.9); }
        .meta { font-size:0.85rem; color:rgba(230,238,248,0.7); }

        .viewer { margin-top:14px; display:flex; flex-direction:column; gap:12px; }
        .video-wrap { position:relative; width:100%; aspect-ratio:16/9; background:#000; border-radius:10px; overflow:hidden; }
        video.video { width:100%; height:100%; object-fit:cover; transform:scaleX(-1); }
        canvas.overlay { position:absolute; left:0; top:0; width:100%; height:100%; pointer-events:none; }
        .hint { font-size:0.9rem; color:rgba(230,238,248,0.7); }
        .foot { margin-top:10px; font-size:0.85rem; color:rgba(230,238,248,0.6); }

        @media (max-width:720px) {
          .topbar { flex-direction:column; align-items:flex-start; gap:8px; }
          .controls { width:100%; justify-content:space-between; }
        }
      `}</style>
    </main>
  )
}
