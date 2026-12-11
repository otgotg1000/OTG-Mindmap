import React, { useRef } from 'react';
import { LayoutResult, ViewportState } from '../types/mindmap';
import { IconChevronDown, IconChevronRight } from './Icons';

interface MiniMapProps {
  layout: LayoutResult;
  viewport: ViewportState;
  canvasSize: { width: number; height: number };
  collapsed: boolean;
  onToggleCollapse: () => void;
  onPanToWorld: (worldX: number, worldY: number) => void;
}

export const MiniMap: React.FC<MiniMapProps> = ({
  layout,
  viewport,
  canvasSize,
  collapsed,
  onToggleCollapse,
  onPanToWorld,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const mapW = 196;
  const mapH = 128;
  const pad = 60;

  const minX = layout.bounds.minX - pad;
  const minY = layout.bounds.minY - pad;
  const worldW = Math.max(300, layout.bounds.width + pad * 2);
  const worldH = Math.max(200, layout.bounds.height + pad * 2);

  const scale = Math.min(mapW / worldW, mapH / worldH);
  const offsetX = (mapW - worldW * scale) / 2;
  const offsetY = (mapH - worldH * scale) / 2;

  const toMiniX = (wx: number) => offsetX + (wx - minX) * scale;
  const toMiniY = (wy: number) => offsetY + (wy - minY) * scale;

  const vpWorldLeft = -viewport.x / viewport.zoom;
  const vpWorldTop = -viewport.y / viewport.zoom;
  const vpWorldW = canvasSize.width / viewport.zoom;
  const vpWorldH = canvasSize.height / viewport.zoom;

  const handlePointerToWorld = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const wx = minX + (mx - offsetX) / scale;
    const wy = minY + (my - offsetY) / scale;
    onPanToWorld(wx, wy);
  };

  return (
    <div className="no-print hidden md:block fixed right-4 bottom-4 z-20 hud-panel rounded-xl overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[var(--border-panel)]">
        <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
          Mini-Map
        </span>
        <button
          type="button"
          aria-label={collapsed ? 'Expand Mini-Map' : 'Collapse Mini-Map'}
          onClick={onToggleCollapse}
          className="p-0.5 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {collapsed ? <IconChevronRight size={13} /> : <IconChevronDown size={13} />}
        </button>
      </div>

      {!collapsed && (
        <svg
          ref={svgRef}
          width={mapW}
          height={mapH}
          className="block cursor-crosshair bg-[var(--bg-canvas)]/50"
          onPointerDown={(e) => {
            draggingRef.current = true;
            (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
            handlePointerToWorld(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) {
              handlePointerToWorld(e.clientX, e.clientY);
            }
          }}
          onPointerUp={(e) => {
            draggingRef.current = false;
            if ((e.currentTarget as SVGSVGElement).hasPointerCapture(e.pointerId)) {
              (e.currentTarget as SVGSVGElement).releasePointerCapture(e.pointerId);
            }
          }}
        >
          {layout.branches.map((br) => {
            const p1 = layout.positionedNodes[br.fromId];
            const p2 = layout.positionedNodes[br.toId];
            if (!p1 || !p2) return null;
            return (
              <line
                key={br.id}
                x1={toMiniX(p1.cx)}
                y1={toMiniY(p1.cy)}
                x2={toMiniX(p2.cx)}
                y2={toMiniY(p2.cy)}
                stroke={br.color}
                strokeWidth={1.1}
                strokeOpacity={0.7}
              />
            );
          })}

          {layout.orderedNodeIds.map((id) => {
            const p = layout.positionedNodes[id];
            return (
              <rect
                key={id}
                x={toMiniX(p.x)}
                y={toMiniY(p.y)}
                width={Math.max(3, p.width * scale)}
                height={Math.max(2, p.height * scale)}
                rx={1.5}
                fill={p.depth === 0 ? '#38BDF8' : p.branchColor}
              />
            );
          })}

          {/* Active Viewport Frame */}
          <rect
            x={toMiniX(vpWorldLeft)}
            y={toMiniY(vpWorldTop)}
            width={Math.max(10, vpWorldW * scale)}
            height={Math.max(8, vpWorldH * scale)}
            fill="rgba(56, 189, 248, 0.12)"
            stroke="#38BDF8"
            strokeWidth={1.3}
            rx={2}
          />
        </svg>
      )}
    </div>
  );
};
