import { useRef, useState } from "react";
import { api } from "../lib/api";
import type { VisionAnalysis } from "../lib/types";
import { PageHeader } from "../components/PageHeader";
import { severityColor } from "../lib/format";

export function VisionLab() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [result, setResult] = useState<VisionAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  function pick(f: File) {
    setFile(f);
    setResult(null);
    const url = URL.createObjectURL(f);
    setPreview(url);
  }

  async function analyze() {
    if (!file) return;
    setLoading(true);
    try {
      const res = await api.analyzeImage(file);
      setResult(res);
      drawBoxes(res);
    } finally {
      setLoading(false);
    }
  }

  function drawBoxes(res: VisionAnalysis) {
    if (!canvasRef.current || !preview) return;
    const canvas = canvasRef.current;
    const img = new Image();
    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0);
      ctx.lineWidth = Math.max(2, img.naturalWidth / 300);
      ctx.font = `${Math.max(14, img.naturalWidth / 50)}px Inter, sans-serif`;
      res.objects.forEach((o, i) => {
        const colors = ["#ff3b6b", "#22d3ee", "#8b5cf6", "#facc15", "#34d399"];
        const c = colors[i % colors.length];
        ctx.strokeStyle = c;
        ctx.fillStyle = c;
        if (o.box.length === 4) {
          const [x1, y1, x2, y2] = o.box;
          ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
          ctx.fillText(
            `${o.label} ${(o.confidence * 100).toFixed(0)}%`,
            x1 + 4,
            y1 + 18
          );
        }
      });
    };
    img.src = preview;
  }

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-6 max-w-5xl mx-auto">
      <PageHeader
        eyebrow="Vision Lab"
        title="Crash image analysis"
        subtitle="Upload a dashcam still or CCTV frame. YOLO detects vehicles & people; a severity head classifies the crash."
      />

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card p-5">
          <label
            htmlFor="file"
            className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer p-10 text-center"
          >
            <div className="text-3xl">🖼️</div>
            <div className="mt-2 font-medium text-slate-800">Drop or pick an image</div>
            <div className="text-xs text-slate-500">jpg / png · runs YOLO + severity classifier</div>
            <input
              id="file"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])}
            />
          </label>

          {preview && (
            <div className="mt-4">
              <canvas
                ref={canvasRef}
                className="w-full max-h-[420px] rounded-xl bg-slate-100 border border-slate-200"
              />
              {!result && (
                <img
                  src={preview}
                  alt="preview"
                  className="w-full max-h-[420px] object-contain rounded-xl bg-slate-100 border border-slate-200 mt-2"
                  onLoad={() => {
                    if (canvasRef.current) {
                      const ctx = canvasRef.current.getContext("2d")!;
                      const im = new Image();
                      im.onload = () => {
                        canvasRef.current!.width = im.naturalWidth;
                        canvasRef.current!.height = im.naturalHeight;
                        ctx.drawImage(im, 0, 0);
                      };
                      im.src = preview;
                    }
                  }}
                />
              )}
            </div>
          )}

          <div className="flex justify-end mt-3">
            <button onClick={analyze} disabled={!file || loading} className="btn-primary">
              {loading ? "Analyzing…" : "🔍 Analyze image"}
            </button>
          </div>
        </div>

        <div className="card p-5">
          <h3 className="font-semibold mb-3 text-slate-900">Analysis</h3>
          {!result && <div className="text-sm text-slate-500 italic">Pick an image and run analysis.</div>}
          {result && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`chip border ${severityColor(result.severity)}`}>
                  severity · {result.severity}
                </span>
                <span className="chip bg-cyan-500/15 text-cyan-700">
                  conf {(result.severity_confidence * 100).toFixed(0)}%
                </span>
                <span className="chip bg-slate-100 text-slate-600">engine · {result.engine}</span>
                <span className={`chip ${result.is_accident ? "bg-rose-500/15 text-rose-700" : "bg-emerald-500/15 text-emerald-700"}`}>
                  {result.is_accident ? "Accident detected" : "No accident"}
                </span>
              </div>

              <div>
                <div className="text-xs uppercase tracking-wider text-slate-500 mb-1">
                  Detected objects ({result.objects.length})
                </div>
                <ul className="space-y-1.5 text-sm">
                  {result.objects.map((o, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5"
                    >
                      <span>
                        <span className="font-medium text-slate-800">{o.label}</span>{" "}
                        <span className="text-slate-500">· {(o.confidence * 100).toFixed(0)}%</span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        [{o.box.map((n) => Math.round(n)).join(",")}]
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {result.notes && (
                <p className="text-xs text-slate-400 italic border-t border-slate-200 pt-2">
                  {result.notes}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
