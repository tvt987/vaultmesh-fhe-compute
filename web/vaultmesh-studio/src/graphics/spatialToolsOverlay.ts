import * as THREE from "three";

export type Vec3Tuple = readonly [number, number, number];

export interface ProjectedPoint2D {
  readonly x: number;
  readonly y: number;
  readonly visible: boolean;
  readonly behindCamera: boolean;
}

export function projectWorldToViewport(
  worldPos: Vec3Tuple,
  camera: THREE.Camera,
  viewportWidth: number,
  viewportHeight: number,
  scratch: THREE.Vector3,
  marginPx = 24
): ProjectedPoint2D {
  scratch.set(worldPos[0], worldPos[1], worldPos[2]);
  scratch.project(camera);

  const behindCamera = scratch.z > 1 || scratch.z < -1;
  const x = (scratch.x * 0.5 + 0.5) * viewportWidth;
  const y = (-scratch.y * 0.5 + 0.5) * viewportHeight;
  const visible =
    !behindCamera &&
    x >= -marginPx &&
    x <= viewportWidth + marginPx &&
    y >= -marginPx &&
    y <= viewportHeight + marginPx;

  return { x, y, visible, behindCamera };
}

export interface CalloutAnchor {
  readonly id: string;
  readonly worldPos: Vec3Tuple;
  readonly title: string;
  readonly subtitle: string;
  readonly badge: string;
}

export interface ProjectedCalloutPin {
  readonly id: string;
  readonly anchorX: number;
  readonly anchorY: number;
  readonly cardX: number;
  readonly cardY: number;
  readonly title: string;
  readonly subtitle: string;
  readonly badge: string;
}

/**
 * Single hover/selected precision callout projector (anti-label-soup discipline).
 * Updated strictly on discrete pointer hover/click or state changes — NEVER inside rAF setState!
 */
export class HoverCalloutManager {
  private readonly scratch = new THREE.Vector3();

  public projectActivePin(
    anchor: CalloutAnchor | null,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    cardW = 216,
    cardH = 58
  ): ProjectedCalloutPin | null {
    if (!anchor) return null;
    const proj = projectWorldToViewport(
      anchor.worldPos,
      camera,
      viewportWidth,
      viewportHeight,
      this.scratch
    );
    if (!proj.visible) return null;

    const pad = 12;
    const cardX = Math.min(
      Math.max(proj.x + 16, pad),
      Math.max(pad, viewportWidth - cardW - pad)
    );
    const cardY = Math.min(
      Math.max(proj.y - cardH - 12, pad + 44),
      Math.max(pad + 44, viewportHeight - cardH - pad - 42)
    );

    return {
      id: anchor.id,
      anchorX: proj.x,
      anchorY: proj.y,
      cardX,
      cardY,
      title: anchor.title,
      subtitle: anchor.subtitle,
      badge: anchor.badge
    };
  }
}
