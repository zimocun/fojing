import React, { useEffect, useRef } from 'react';
import { HighlightColor, InkPoint, InkStroke } from '../types';
import { generateId } from '../utils/storage';

export type StylusTool = 'pen' | 'highlighter' | 'eraser';

interface StylusCanvasProps {
  strokes: InkStroke[];
  enabled: boolean;
  tool: StylusTool;
  color: HighlightColor | 'ink';
  strokeWidth: number;
  penOnly: boolean;
  isNight?: boolean;
  isEink?: boolean;
  onChangeStrokes: (next: InkStroke[]) => void;
}

const COLOR_HEX: Record<HighlightColor | 'ink', string> = {
  cinnabar: '#B83B2B',
  gold: '#C4942D',
  indigo: '#3B596A',
  jade: '#3F6E58',
  ink: '#1F1E1B',
};

const MAX_CANVAS_DIM = 2400;
const MAX_CANVAS_PIXELS = 2_400_000;

function getStrokeColor(
  color: HighlightColor | 'ink',
  tool: 'pen' | 'highlighter',
  isNight?: boolean
): string {
  if (color === 'ink' && isNight) return '#EFE8D8';
  const hex = COLOR_HEX[color] || COLOR_HEX.cinnabar;
  if (tool === 'highlighter') {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, 0.28)`;
  }
  return hex;
}

function drawFullStroke(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  w: number,
  h: number,
  isNight?: boolean
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = getStrokeColor(stroke.color, stroke.tool, isNight);
  const baseWidth = stroke.tool === 'highlighter' ? stroke.width * 5.2 : stroke.width;

  if (pts.length === 1) {
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(pts[0].x * w, pts[0].y * h, baseWidth / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x * w, pts[0].y * h);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = ((pts[i].x + pts[i + 1].x) / 2) * w;
    const midY = ((pts[i].y + pts[i + 1].y) / 2) * h;
    ctx.quadraticCurveTo(pts[i].x * w, pts[i].y * h, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last.x * w, last.y * h);

  ctx.lineWidth = Math.max(1.4, baseWidth);
  ctx.stroke();
  ctx.restore();
}

export const StylusCanvas: React.FC<StylusCanvasProps> = ({
  strokes,
  enabled,
  tool,
  color,
  strokeWidth,
  penOnly,
  isNight,
  isEink,
  onChangeStrokes,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const activeStrokeRef = useRef<InkStroke | null>(null);
  const isDrawingRef = useRef(false);
  const strokesRef = useRef(strokes);
  const skipNextRedrawIdRef = useRef<string | null>(null);

  // 缓存画布矩形与坐标，严禁在 pointermove 中调用 getBoundingClientRect() 触发回流！
  const rectRef = useRef({ left: 0, top: 0, width: 1, height: 1 });
  const sizeRef = useRef({ cssW: 1, cssH: 1, scaleX: 1, scaleY: 1 });
  strokesRef.current = strokes;

  const syncCanvasSizeAndRedraw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    rectRef.current = { left: rect.left, top: rect.top, width: cssW, height: cssH };

    // 墨水屏模式下使用 1x 像素比，纹理上传速度快 4 倍且笔迹同样锐利
    const rawDpr = isEink ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    let scale = rawDpr;
    if (cssW * scale > MAX_CANVAS_DIM) scale = Math.min(scale, MAX_CANVAS_DIM / cssW);
    if (cssH * scale > MAX_CANVAS_DIM) scale = Math.min(scale, MAX_CANVAS_DIM / cssH);
    if (cssW * cssH * scale * scale > MAX_CANVAS_PIXELS) {
      scale = Math.min(scale, Math.sqrt(MAX_CANVAS_PIXELS / (cssW * cssH)));
    }
    scale = Math.max(0.75, scale);

    const targetW = Math.max(1, Math.round(cssW * scale));
    const targetH = Math.max(1, Math.round(cssH * scale));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const scaleX = targetW / cssW;
    const scaleY = targetH / cssH;
    sizeRef.current = { cssW, cssH, scaleX, scaleY };

    const ctx = canvas.getContext('2d');
    ctxRef.current = ctx;
    if (!ctx) return;
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    for (const s of strokesRef.current) {
      drawFullStroke(ctx, s, cssW, cssH, isNight);
    }
  };

  useEffect(() => {
    // 刚抬笔的普通批注笔已经在画布上增量画完，直接跳过多余的全屏清屏重绘（消除抬笔卡顿与闪屏）
    const lastStroke = strokes[strokes.length - 1];
    if (
      skipNextRedrawIdRef.current &&
      lastStroke &&
      lastStroke.id === skipNextRedrawIdRef.current
    ) {
      skipNextRedrawIdRef.current = null;
      return;
    }
    skipNextRedrawIdRef.current = null;
    syncCanvasSizeAndRedraw();
  }, [strokes, isNight, isEink]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    let resizeTimer: number | undefined;
    const ro = new ResizeObserver(() => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        syncCanvasSizeAndRedraw();
      }, 150);
    });
    ro.observe(canvas);
    return () => {
      window.clearTimeout(resizeTimer);
      ro.disconnect();
    };
  }, [isNight, isEink]);

  const toNormFast = (clientX: number, clientY: number, pressure: number): InkPoint => {
    const r = rectRef.current;
    return {
      x: Math.max(0, Math.min(1, (clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (clientY - r.top) / r.height)),
      p: pressure && pressure > 0 ? pressure : 0.5,
    };
  };

  const eraseAt = (pt: InkPoint) => {
    const { cssW, cssH } = sizeRef.current;
    const thresholdSq = 22 * 22;
    const hitX = pt.x * cssW;
    const hitY = pt.y * cssH;

    const remaining = strokesRef.current.filter((s) => {
      return !s.points.some((p) => {
        const dx = p.x * cssW - hitX;
        const dy = p.y * cssH - hitY;
        return dx * dx + dy * dy <= thresholdSq;
      });
    });

    if (remaining.length !== strokesRef.current.length) {
      onChangeStrokes(remaining);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!enabled) return;
    if (penOnly && e.pointerType !== 'pen' && e.pointerType !== 'mouse') return;
    e.preventDefault();

    const canvas = canvasRef.current;
    if (!canvas) return;
    // 仅在落笔瞬间测一次 rect，整个书写过程零回流！
    const rect = canvas.getBoundingClientRect();
    rectRef.current = {
      left: rect.left,
      top: rect.top,
      width: Math.max(1, rect.width),
      height: Math.max(1, rect.height),
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const pt = toNormFast(e.clientX, e.clientY, e.pressure);
    isDrawingRef.current = true;

    if (tool === 'eraser') {
      eraseAt(pt);
      return;
    }

    const newStroke: InkStroke = {
      id: generateId('ink'),
      tool,
      color,
      width: strokeWidth,
      points: [pt],
    };
    activeStrokeRef.current = newStroke;

    // 预配置 ctx，pointermove 期间只做纯线段绘制
    const ctx = ctxRef.current || canvas.getContext('2d');
    ctxRef.current = ctx;
    if (ctx) {
      const { cssW, cssH, scaleX, scaleY } = sizeRef.current;
      ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = getStrokeColor(color, tool, isNight);
      ctx.lineWidth = Math.max(1.4, tool === 'highlighter' ? strokeWidth * 5.2 : strokeWidth);
      ctx.beginPath();
      ctx.moveTo(pt.x * cssW, pt.y * cssH);
      ctx.lineTo(pt.x * cssW + 0.1, pt.y * cssH + 0.1);
      ctx.stroke();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!enabled || !isDrawingRef.current) return;
    if (penOnly && e.pointerType !== 'pen' && e.pointerType !== 'mouse') return;
    e.preventDefault();

    const nativeEv = e.nativeEvent as PointerEvent;
    const events: Array<{ clientX: number; clientY: number; pressure: number }> =
      typeof nativeEv.getCoalescedEvents === 'function' && nativeEv.getCoalescedEvents().length > 0
        ? nativeEv.getCoalescedEvents()
        : [nativeEv];

    const ctx = ctxRef.current;
    const { cssW, cssH } = sizeRef.current;

    for (const ev of events) {
      const pt = toNormFast(ev.clientX, ev.clientY, ev.pressure);
      if (tool === 'eraser') {
        eraseAt(pt);
        continue;
      }
      const active = activeStrokeRef.current;
      if (!active) continue;
      const prev = active.points[active.points.length - 1];
      if (prev && Math.abs(prev.x - pt.x) < 0.0015 && Math.abs(prev.y - pt.y) < 0.0015) {
        continue;
      }
      active.points.push(pt);
      if (ctx && prev) {
        ctx.beginPath();
        ctx.moveTo(prev.x * cssW, prev.y * cssH);
        ctx.lineTo(pt.x * cssW, pt.y * cssH);
        ctx.stroke();
      }
    }
  };

  const finishStroke = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      // 普通批注笔跳过多余重绘；荧光笔抬笔后重绘一次以获得均匀单层半透明效果
      if (finished.tool === 'pen') {
        skipNextRedrawIdRef.current = finished.id;
      }
      onChangeStrokes([...strokesRef.current, finished]);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      className={`absolute inset-0 w-full h-full z-20 ${
        enabled ? 'pointer-events-auto cursor-crosshair' : 'pointer-events-none'
      }`}
      style={{ touchAction: enabled ? (penOnly ? 'pan-y' : 'none') : 'auto' }}
    />
  );
};
