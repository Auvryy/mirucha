// The cup's shape, shared by the 3D model and the loader drawing, so the line
// drawing and the model match exactly when one turns into the other.
// Units: the cup before scaling, origin halfway up the cup wall.

export const H = 3;
export const R_TOP = 1.05;
export const R_BOT = 0.72;
export const TOP = H / 2;
export const BOTTOM = -H / 2;
export const rAt = (y: number) => R_BOT + (R_TOP - R_BOT) * ((y - BOTTOM) / H);
export const MOUND_H = 0.8;
export const CUP_SCALE = 0.72;
/** the point the cup turns around (and the centre of the loader drawing) */
export const PIVOT = 0.25;

/** height of the crumb mound at distance r from the middle */
export const moundY = (r: number) => TOP - 0.02 + MOUND_H * Math.pow(Math.max(0, 1 - (r / R_TOP) ** 2), 0.75);

/** A wide straw, leaning right, from deep in the drink to well above the crumbs. */
export const STRAW = { x: 0.05, y: -1.2, z: -0.15, tilt: 0.2, len: 4.8, r: 0.1 };
export const strawAt = (t: number) => ({
  x: STRAW.x + Math.sin(STRAW.tilt) * t,
  y: STRAW.y + Math.cos(STRAW.tilt) * t,
  z: STRAW.z,
});

/** Where the straw comes out of the crumbs, as a distance along it. */
export function strawExit() {
  for (let t = 0; t < STRAW.len; t += 0.005) {
    const p = strawAt(t);
    if (p.y > moundY(Math.hypot(p.x, p.z))) return t;
  }
  return STRAW.len;
}

// ---- the loader drawing: front view, same proportions ----
export const UNIT = 20; // drawing units per cup unit
export const VIEW = 160; // square view box, centred on the pivot
const sx = (x: number) => +(x * UNIT).toFixed(2);
const sy = (y: number) => +(-(y - PIVOT) * UNIT).toFixed(2);

export function loaderPaths() {
  const lip = R_TOP + 0.05;
  const c = 0.12; // rounded base corners
  const body = [
    `M ${sx(-R_BOT + c)} ${sy(BOTTOM)}`,
    `H ${sx(R_BOT - c)}`,
    `Q ${sx(R_BOT)} ${sy(BOTTOM)} ${sx(rAt(BOTTOM + c))} ${sy(BOTTOM + c)}`,
    `L ${sx(R_TOP)} ${sy(TOP)}`,
    `L ${sx(lip)} ${sy(TOP + 0.05)}`,
    `H ${sx(-lip)}`,
    `L ${sx(-R_TOP)} ${sy(TOP)}`,
    `L ${sx(-rAt(BOTTOM + c))} ${sy(BOTTOM + c)}`,
    `Q ${sx(-R_BOT)} ${sy(BOTTOM)} ${sx(-R_BOT + c)} ${sy(BOTTOM)}`,
    "Z",
  ].join(" ");
  const pts: string[] = [];
  for (let k = 0; k <= 40; k++) {
    const x = -R_TOP + (2 * R_TOP * k) / 40;
    pts.push(`${sx(x)} ${sy(moundY(Math.abs(x)))}`);
  }
  const mound = "M " + pts.join(" L ");
  const a = strawAt(strawExit() - 0.05);
  const b = strawAt(STRAW.len);
  const straw = `M ${sx(a.x)} ${sy(a.y)} L ${sx(b.x)} ${sy(b.y)}`;
  return {
    body,
    mound,
    straw,
    strawWidth: STRAW.r * 2 * UNIT,
    fillTop: sy(TOP - 0.06),
    fillBottom: sy(BOTTOM),
    viewBox: `${-VIEW / 2} ${-VIEW / 2} ${VIEW} ${VIEW}`,
  };
}
