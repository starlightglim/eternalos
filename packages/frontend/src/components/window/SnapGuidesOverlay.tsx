import { useSnapGuideStore } from '../../stores/snapGuideStore';

/**
 * SnapGuidesOverlay — Renders crisp accent magnetic alignment lines while dragging windows.
 */
export function SnapGuidesOverlay() {
  const guides = useSnapGuideStore((s) => s.guides);
  if (guides.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      data-snap-guides
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 9996,
      }}
    >
      {guides.map((g, idx) =>
        g.axis === 'x' ? (
          <div
            key={`x-${g.pos}-${idx}`}
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: g.pos,
              width: 1,
              borderLeft: '1px dashed var(--accent, #3b82f6)',
              opacity: 0.85,
            }}
          />
        ) : (
          <div
            key={`y-${g.pos}-${idx}`}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              top: g.pos,
              height: 1,
              borderTop: '1px dashed var(--accent, #3b82f6)',
              opacity: 0.85,
            }}
          />
        )
      )}
    </div>
  );
}
