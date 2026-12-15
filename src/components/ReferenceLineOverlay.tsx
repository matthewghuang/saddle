import React, { useRef } from 'react';

interface ReferenceLineOverlayProps {
  y: number; // 0..1
  editable?: boolean;
  onChangeY?: (nextY: number) => void;
  showLabel?: boolean;
}

export const ReferenceLineOverlay: React.FC<ReferenceLineOverlayProps> = ({
  y,
  editable = false,
  onChangeY,
  showLabel = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  const updateFromClientY = (clientY: number) => {
    if (!containerRef.current || !onChangeY) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.height <= 0) return;
    const clamped = Math.max(0.05, Math.min(0.95, (clientY - rect.top) / rect.height));
    onChangeY(Number(clamped.toFixed(3)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editable || !onChangeY) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!editable || !onChangeY) return;
    if (e.buttons === 0 && e.pressure === 0) return;
    updateFromClientY(e.clientY);
  };

  const topPct = `${(y * 100).toFixed(1)}%`;

  return (
    <div
      ref={containerRef}
      className={`ref-line-overlay ${editable ? 'is-editable' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      aria-label="Horizontal reference line overlay"
    >
      <div className="ref-line" style={{ top: topPct }}>
        {showLabel && (
          <span className="ref-line-badge">
            {editable ? 'Drag line' : 'Ref'} {Math.round(y * 100)}%
          </span>
        )}
      </div>
    </div>
  );
};
