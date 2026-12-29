/**
 * Creates crisp, offline-ready sample image Files rendered on an HTML canvas
 * so users can test the full 2D-to-3D flow in one tap with no external downloads.
 */

export interface SamplePreset {
  id: 'orb' | 'vase' | 'camera';
  label: string;
  filename: string;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  { id: 'orb', label: 'Sphere Relic', filename: 'sphere-relic.png' },
  { id: 'vase', label: 'Ceramic Vase', filename: 'ceramic-vase.png' },
  { id: 'camera', label: 'Studio Lens', filename: 'studio-lens.png' },
];

export async function generateSampleImageFile(preset: SamplePreset): Promise<File> {
  const size = 640;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');

  // Soft plain studio backdrop so the subject reads cleanly
  const bg = ctx.createRadialGradient(size * 0.5, size * 0.42, 40, size * 0.5, size * 0.5, size * 0.65);
  bg.addColorStop(0, '#1e2433');
  bg.addColorStop(1, '#0d1017');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  if (preset.id === 'orb') {
    // Contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(size * 0.5, size * 0.78, 150, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer metallic halo ring
    ctx.save();
    ctx.translate(size * 0.5, size * 0.48);
    ctx.rotate(-0.38);
    const ringGrad = ctx.createLinearGradient(-220, -40, 220, 40);
    ringGrad.addColorStop(0, '#475569');
    ringGrad.addColorStop(0.35, '#e2e8f0');
    ringGrad.addColorStop(0.65, '#38bdf8');
    ringGrad.addColorStop(1, '#312e81');
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.ellipse(0, 0, 210, 68, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Sculpted sphere
    const sphere = ctx.createRadialGradient(size * 0.41, size * 0.36, 18, size * 0.5, size * 0.48, 155);
    sphere.addColorStop(0, '#f8fafc');
    sphere.addColorStop(0.28, '#67e8f9');
    sphere.addColorStop(0.68, '#4f46e5');
    sphere.addColorStop(1, '#111827');
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.48, 148, 0, Math.PI * 2);
    ctx.fill();

    // Gloss highlight
    const hl = ctx.createRadialGradient(size * 0.4, size * 0.35, 6, size * 0.4, size * 0.35, 58);
    hl.addColorStop(0, 'rgba(255,255,255,0.92)');
    hl.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.arc(size * 0.4, size * 0.35, 58, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset.id === 'vase') {
    // Contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(size * 0.5, size * 0.84, 130, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ceramic vase silhouette
    const vasePath = new Path2D();
    vasePath.moveTo(265, 118);
    vasePath.lineTo(375, 118);
    vasePath.bezierCurveTo(375, 185, 455, 250, 445, 378);
    vasePath.bezierCurveTo(438, 468, 396, 515, 378, 535);
    vasePath.lineTo(262, 535);
    vasePath.bezierCurveTo(244, 515, 202, 468, 195, 378);
    vasePath.bezierCurveTo(185, 250, 265, 185, 265, 118);
    vasePath.closePath();

    const body = ctx.createLinearGradient(185, 0, 455, 0);
    body.addColorStop(0, '#1e1b2e');
    body.addColorStop(0.28, '#cbd5e1');
    body.addColorStop(0.42, '#f8fafc');
    body.addColorStop(0.68, '#94a3b8');
    body.addColorStop(1, '#1e293b');
    ctx.fillStyle = body;
    ctx.fill(vasePath);

    // Subtle fluted light ribs
    ctx.save();
    ctx.clip(vasePath);
    for (let i = 0; i < 9; i++) {
      const x = 210 + i * 28;
      const rib = ctx.createLinearGradient(x - 10, 0, x + 10, 0);
      rib.addColorStop(0, 'rgba(0,0,0,0.12)');
      rib.addColorStop(0.5, 'rgba(255,255,255,0.22)');
      rib.addColorStop(1, 'rgba(0,0,0,0.1)');
      ctx.fillStyle = rib;
      ctx.fillRect(x - 10, 110, 20, 430);
    }
    // Terracotta band
    const band = ctx.createLinearGradient(185, 0, 455, 0);
    band.addColorStop(0, '#451a03');
    band.addColorStop(0.4, '#fdba74');
    band.addColorStop(0.7, '#c2410c');
    band.addColorStop(1, '#29150b');
    ctx.fillStyle = band;
    ctx.fillRect(180, 355, 280, 46);
    ctx.restore();

    // Rim ellipse
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(320, 118, 55, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.stroke();
  } else {
    // Minimal studio camera lens
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.ellipse(size * 0.5, size * 0.81, 185, 34, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rounded square chassis
    const bx = 135;
    const by = 180;
    const bw = 370;
    const bh = 275;
    const r = 46;
    const bodyGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    bodyGrad.addColorStop(0, '#52525b');
    bodyGrad.addColorStop(0.4, '#27272a');
    bodyGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Shutter pill
    ctx.fillStyle = '#d4d4d8';
    ctx.beginPath();
    ctx.roundRect(410, 152, 58, 28, 12);
    ctx.fill();

    // Lens outer barrel
    const cx = size * 0.5;
    const cy = by + bh * 0.52;
    const barrel = ctx.createLinearGradient(cx - 125, cy - 125, cx + 125, cy + 125);
    barrel.addColorStop(0, '#e4e4e7');
    barrel.addColorStop(0.4, '#3f3f46');
    barrel.addColorStop(1, '#18181b');
    ctx.fillStyle = barrel;
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();

    // Inner lens ring
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(cx, cy, 94, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Coated glass element
    const glass = ctx.createRadialGradient(cx - 28, cy - 28, 10, cx, cy, 84);
    glass.addColorStop(0, '#a5f3fc');
    glass.addColorStop(0.32, '#0284c7');
    glass.addColorStop(0.68, '#312e81');
    glass.addColorStop(1, '#020617');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(cx, cy, 82, 0, Math.PI * 2);
    ctx.fill();

    // Aperture glow
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(cx - 28, cy - 26, 20, 12, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Failed to generate sample image.'));
          return;
        }
        resolve(new File([blob], preset.filename, { type: 'image/png' }));
      },
      'image/png',
      0.95,
    );
  });
}
