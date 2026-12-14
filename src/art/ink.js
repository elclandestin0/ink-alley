// Comic drawing tools: ink outlines, halftone shading, lettering, captions and
// impact bursts. Every function takes a Canvas 2D context and only draws.

export const INK = "#17121c";
export const PAPER = "#fbf3dc";
const LETTERS = 'Impact, "Arial Black", sans-serif';
const NARRATION = '"Comic Sans MS", "Chalkboard SE", "Comic Neue", cursive';

// Fills the current path, then inks its outline.
export function fillInked(ctx, fill, width = 3) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.lineJoin = "round";
  ctx.stroke();
}

// Lays halftone dots over the current path. `dots` is a canvas pattern or null.
export function shade(ctx, dots, strength) {
  if (!dots) return;
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.fillStyle = dots;
  ctx.fill();
  ctx.restore();
}

export function box(ctx, x, y, w, h, fill, width = 3) {
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  fillInked(ctx, fill, width);
}

export function letter(ctx, text, x, y, size, fill, rot = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.font = `${size}px ${LETTERS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(3, size * 0.18);
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = fill;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

export function caption(ctx, text, x, y) {
  ctx.font = `bold 15px ${NARRATION}`;
  const w = ctx.measureText(text).width + 24;
  box(ctx, x, y, w, 30, "#ffe27a");
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 12, y + 16);
}

// A spiky star with a lettered sound effect on it.
export function burst(ctx, text, x, y, size, fill, rot = 0) {
  const spikes = 11;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i * Math.PI) / spikes;
    const r = size * (i % 2 ? 0.72 : 1.1 + 0.14 * (i % 3));
    ctx.lineTo(Math.cos(a) * r * 1.35, Math.sin(a) * r);
  }
  ctx.closePath();
  fillInked(ctx, fill, 4);
  ctx.restore();
  letter(ctx, text, x, y, size * 0.78, "#ffffff", rot);
}
