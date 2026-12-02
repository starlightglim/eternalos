/**
 * snapGuides — Pure Figma/macOS-style magnetic alignment calculation for dragging windows.
 */

export interface BoxRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SnapGuideLine {
  axis: 'x' | 'y';
  pos: number;
}

export interface SnapResult {
  x: number;
  y: number;
  guides: SnapGuideLine[];
}

const GUTTER = 8;

export function computeWindowSnap(
  moving: { x: number; y: number; width: number; height: number },
  others: BoxRect[],
  viewport: { width: number; height: number },
  threshold = 6
): SnapResult {
  let bestDx = threshold + 1;
  let snappedX = moving.x;
  let guideX: number | null = null;

  const tryX = (targetX: number, linePos: number) => {
    const dist = Math.abs(moving.x - targetX);
    if (dist < bestDx) {
      bestDx = dist;
      snappedX = targetX;
      guideX = linePos;
    }
  };

  // Viewport edges & centerline
  tryX(0, 0);
  tryX(viewport.width - moving.width, viewport.width);
  tryX(Math.round((viewport.width - moving.width) / 2), Math.round(viewport.width / 2));

  // Other open windows: edge-to-edge, aligned edges, centerlines, and 8px collage gutter
  for (const o of others) {
    const oRight = o.x + o.width;
    const oCenter = o.x + o.width / 2;
    tryX(o.x, o.x);
    tryX(oRight - moving.width, oRight);
    tryX(oRight, oRight);
    tryX(o.x - moving.width, o.x);
    tryX(oRight + GUTTER, oRight + GUTTER);
    tryX(o.x - moving.width - GUTTER, o.x - GUTTER);
    tryX(Math.round(oCenter - moving.width / 2), Math.round(oCenter));
  }

  let bestDy = threshold + 1;
  let snappedY = moving.y;
  let guideY: number | null = null;

  const tryY = (targetY: number, linePos: number) => {
    const dist = Math.abs(moving.y - targetY);
    if (dist < bestDy) {
      bestDy = dist;
      snappedY = targetY;
      guideY = linePos;
    }
  };

  // Viewport top, bottom, centerline
  tryY(0, 0);
  tryY(viewport.height - moving.height, viewport.height);
  tryY(Math.round((viewport.height - moving.height) / 2), Math.round(viewport.height / 2));

  for (const o of others) {
    const oBottom = o.y + o.height;
    const oCenter = o.y + o.height / 2;
    tryY(o.y, o.y);
    tryY(oBottom - moving.height, oBottom);
    tryY(oBottom, oBottom);
    tryY(o.y - moving.height, o.y);
    tryY(oBottom + GUTTER, oBottom + GUTTER);
    tryY(o.y - moving.height - GUTTER, o.y - GUTTER);
    tryY(Math.round(oCenter - moving.height / 2), Math.round(oCenter));
  }

  const guides: SnapGuideLine[] = [];
  if (guideX !== null) guides.push({ axis: 'x', pos: guideX });
  if (guideY !== null) guides.push({ axis: 'y', pos: guideY });

  return { x: snappedX, y: snappedY, guides };
}
