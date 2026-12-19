import { DebateGraph, Scoreboard } from "@reasontracker/components";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { ViewerGraph } from "./graphData";

const MIN_ZOOM = 0.25;
const MAX_ZOOM = 8;
const ZOOM_STEP = 1.4;
const VIDEO_WIDTH = 1920;
const VIDEO_HEIGHT = 1080;
const SCOREBOARD_INSET = 5;
const SCOREBOARD_HEIGHT = 300;
const SCOREBOARD_THERMOMETER_WIDTH = 100;
const SCOREBOARD_NUMBER_WIDTH = 170;

export function GraphCanvas({ graph }: { graph: ViewerGraph }) {
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const scale = Math.min(
    size.width / graph.bounds.width || 1,
    size.height / graph.bounds.height || 1,
  ) * zoom;
  const scoreboardScale = Math.min(size.width / VIDEO_WIDTH, size.height / VIDEO_HEIGHT);

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => setZoom(1), [graph]);

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !(event.target instanceof Element)
      || event.target.closest("a, button")) return;
    const element = viewport.current;
    if (!element) return;
    drag.current = { x: event.clientX, y: event.clientY, left: element.scrollLeft, top: element.scrollTop };
    element.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const element = viewport.current;
    if (!element || !drag.current) return;
    element.scrollLeft = drag.current.left - (event.clientX - drag.current.x);
    element.scrollTop = drag.current.top - (event.clientY - drag.current.y);
  }

  return (
    <div className="graph-area">
      <div className="graph-toolbar" aria-label="Graph zoom">
        <button type="button" onClick={() => setZoom((value) => Math.max(MIN_ZOOM, value / ZOOM_STEP))} disabled={zoom <= MIN_ZOOM}>Zoom out</button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setZoom((value) => Math.min(MAX_ZOOM, value * ZOOM_STEP))} disabled={zoom >= MAX_ZOOM}>Zoom in</button>
        <button type="button" onClick={() => {
          setZoom(1);
          viewport.current?.scrollTo(0, 0);
        }}>Fit graph</button>
      </div>
      <div className="graph-stage">
        <div
          ref={viewport}
          className="graph-viewport"
          tabIndex={0}
          role="region"
          aria-label="Debate graph"
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={() => { drag.current = null; }}
          onPointerCancel={() => { drag.current = null; }}
          onLostPointerCapture={() => { drag.current = null; }}
        >
          <div className="graph-content" style={{ width: graph.bounds.width * scale, height: graph.bounds.height * scale }}>
            <DebateGraph
              bounds={graph.bounds}
              frame={graph.frame}
              geometry={graph.geometry}
              options={graph.options}
              scoreless
              showClaimScore={hideClaimScore}
              viewScale={scale}
            />
          </div>
        </div>
        <div className="scoreboard" style={{
          left: SCOREBOARD_INSET * scoreboardScale,
          top: SCOREBOARD_INSET * scoreboardScale,
          transform: `scale(${scoreboardScale})`,
        }}>
          <Scoreboard
            height={SCOREBOARD_HEIGHT}
            numberWidth={SCOREBOARD_NUMBER_WIDTH}
            score={graph.mainClaimScore}
            thermometerWidth={SCOREBOARD_THERMOMETER_WIDTH}
            transitionDurationMs={0}
          />
        </div>
      </div>
    </div>
  );
}

function hideClaimScore() {
  return false;
}
