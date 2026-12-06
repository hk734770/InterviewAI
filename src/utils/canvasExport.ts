/**
 * Generator Scorecard Viral Gen-Z (Format PDF Interaktif dengan Link Aktif Bisa Diklik, JPG, & PNG)
 * - Menghasilkan file PDF dengan anotasi hyperlink asli (/Subtype /Link /URI) sehingga link langsung bisa diklik
 * - Tanpa kotak QR & tanpa bar hijau bawah yang berlebih (sesuai permintaan user)
 * - Desain unik, lucu, penuh warna, dan tombol link super eye-catching
 */

export interface ScorecardData {
  candidateName: string;
  jobTrack: string;
  score: number;
  personaTitle: string;
  personaQuote: string;
  personaEmoji?: string;
  verdict?: string;
  catComment?: string;
  sticker?: string;
  tier?: string;
  situation: number;
  task: number;
  action: number;
  result: number;
  vibeTemplate: 'neon' | 'midnight' | 'sunset';
  showSafeZones?: boolean;
}

export interface CanvasLinkRect {
  x: number;
  y: number;
  w: number;
  h: number;
  url: string;
}

const PROMO_APP_URL = 'https://interview-ai-wheat-one.vercel.app';

/**
 * Ramalan kocak Kucing HRD otomatis sesuai skor untuk membuat kartu makin unik & lucu
 */
export function getFunnyCatPrediction(score: number): string {
  if (score >= 90) {
    return 'Fix diperebutkan 3 Unicorn, tinggal pilih parkir di lobi! 🏎️✨';
  }
  if (score >= 80) {
    return 'HRD senyum-senyum sendiri, dikit lagi auto tanda tangan kontrak! ✍️🔥';
  }
  if (score >= 70) {
    return 'Modal nekat + senyum sopan ternyata ampuh bikin HRD luluh! 😹💼';
  }
  return 'Mental sekuat baja! Latihan 2x lagi dijamin HRD langsung sungkem! 🥊🐾';
}

function encodeAscii(str: string): Uint8Array {
  const bytes = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xff;
  }
  return bytes;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Merakit PDF-1.4 1 halaman full-bleed dengan anotasi hyperlink aktif (/Subtype /Link)
 * sehingga semua tombol link di dalam PDF bisa langsung diklik di HP maupun Laptop.
 */
function buildInteractivePdfFromCanvas(
  canvas: HTMLCanvasElement,
  linkRects: CanvasLinkRect[]
): Uint8Array {
  const canvasW = canvas.width;
  const canvasH = canvas.height;
  const pdfW = 540;
  const pdfH = Number(((canvasH / canvasW) * pdfW).toFixed(2));
  const scaleX = pdfW / canvasW;
  const scaleY = pdfH / canvasH;

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.94);
  const jpegBytes = dataUrlToUint8Array(jpegDataUrl);

  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let currentOffset = 0;

  const pushBytes = (arr: Uint8Array) => {
    chunks.push(arr);
    currentOffset += arr.byteLength;
  };
  const pushStr = (str: string) => pushBytes(encodeAscii(str));

  // Header biner standar ISO PDF-1.4
  pushBytes(
    new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a,
      0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
    ])
  );

  // Objek 1: Catalog
  // Objek 2: Pages
  // Objek 3: Page
  // Objek 4: Content Stream
  // Objek 5: Image XObject
  // Objek 6..(5 + linkRects.length): Link Annotations
  const annotObjIds = linkRects.map((_, idx) => 6 + idx);
  const annotsRefEntry =
    annotObjIds.length > 0
      ? ` /Annots [${annotObjIds.map((id) => `${id} 0 R`).join(' ')}]`
      : '';

  offsets[1] = currentOffset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = currentOffset;
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  offsets[3] = currentOffset;
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfW} ${pdfH}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R${annotsRefEntry} >>\nendobj\n`
  );

  const streamCmd = `q\n${pdfW} 0 0 ${pdfH} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets[4] = currentOffset;
  pushStr(
    `4 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`
  );

  offsets[5] = currentOffset;
  pushStr(
    `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${canvasW} /Height ${canvasH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.byteLength} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // Anotasi Link Aktif (Konversi koordinat Canvas top-down -> PDF bottom-up)
  linkRects.forEach((rect, idx) => {
    const objId = 6 + idx;
    const llx = Math.max(0, rect.x * scaleX).toFixed(2);
    const urx = Math.min(pdfW, (rect.x + rect.w) * scaleX).toFixed(2);
    const ury = Math.min(pdfH, pdfH - rect.y * scaleY).toFixed(2);
    const lly = Math.max(0, pdfH - (rect.y + rect.h) * scaleY).toFixed(2);

    offsets[objId] = currentOffset;
    pushStr(
      `${objId} 0 obj\n<< /Type /Annot /Subtype /Link /Rect [${llx} ${lly} ${urx} ${ury}] /Border [0 0 0] /F 4 /H /I /A << /Type /Action /S /URI /URI (${rect.url}) >> >>\nendobj\n`
    );
  });

  const totalObjects = 6 + linkRects.length;
  const xrefStart = currentOffset;

  pushStr(`xref\n0 ${totalObjects}\n`);
  pushStr('0000000000 65535 f\r\n');
  for (let id = 1; id < totalObjects; id++) {
    const padded = String(offsets[id] || 0).padStart(10, '0');
    pushStr(`${padded} 00000 n\r\n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`
  );

  const merged = new Uint8Array(currentOffset);
  let ptr = 0;
  for (const c of chunks) {
    merged.set(c, ptr);
    ptr += c.byteLength;
  }
  return merged;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3
): string[] {
  const words = (text || '').replace(/\s+/g, ' ').trim().split(' ');
  if (!words.length || !words[0]) return [''];
  const lines: string[] = [];
  let cur = words[0];

  for (let i = 1; i < words.length; i++) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width <= maxWidth) {
      cur = test;
    } else {
      lines.push(cur);
      cur = words[i];
    }
  }
  lines.push(cur);

  if (lines.length > maxLines) {
    const sliced = lines.slice(0, maxLines);
    sliced[maxLines - 1] = sliced[maxLines - 1].replace(/[.,;:\s]+$/, '') + '...';
    return sliced;
  }
  return lines;
}

/**
 * Menggambar Maskot Kucing Bos HRD bermahkota emas, mata bintang berkilau, & papan klip STAR
 */
function drawMascotCatOnCanvas(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  scale = 1.18
) {
  ctx.save();
  ctx.translate(centerX - 100 * scale, centerY - 100 * scale);
  ctx.scale(scale, scale);

  // Outer Rainbow Aura
  const aura = ctx.createRadialGradient(100, 102, 10, 100, 102, 95);
  aura.addColorStop(0, 'rgba(34, 211, 238, 0.45)');
  aura.addColorStop(0.55, 'rgba(168, 85, 247, 0.24)');
  aura.addColorStop(1, 'rgba(30, 27, 75, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(100, 102, 95, 0, Math.PI * 2);
  ctx.fill();

  // Confetti & Sparkles
  const confettiItems = [
    { x: 22, y: 42, w: 7, h: 4.5, rot: 0.43, color: '#f43f5e' },
    { x: 168, y: 34, w: 5.5, h: 7.5, rot: -0.3, color: '#fbbf24' },
    { x: 182, y: 84, w: 5, h: 7, rot: 0.68, color: '#22d3ee' },
    { x: 18, y: 126, w: 7.5, h: 4.5, rot: -0.5, color: '#c084fc' },
  ];
  confettiItems.forEach((c) => {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(0, 0, c.w, c.h);
    ctx.restore();
  });
  drawFourPointStar(ctx, 35, 25, 8, 2.5, '#fde047');
  drawFourPointStar(ctx, 172, 148, 7, 2.2, '#34d399');

  const furGrad = ctx.createLinearGradient(40, 40, 160, 180);
  furGrad.addColorStop(0, '#bae6fd');
  furGrad.addColorStop(0.5, '#60a5fa');
  furGrad.addColorStop(1, '#2563eb');

  // Left & Right Ears
  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.moveTo(48, 46);
  ctx.lineTo(78, 82);
  ctx.lineTo(40, 78);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(244, 114, 182, 0.9)';
  ctx.beginPath();
  ctx.moveTo(51, 52);
  ctx.lineTo(72, 78);
  ctx.lineTo(45, 75);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.moveTo(152, 46);
  ctx.lineTo(160, 78);
  ctx.lineTo(122, 82);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(244, 114, 182, 0.9)';
  ctx.beginPath();
  ctx.moveTo(149, 52);
  ctx.lineTo(155, 75);
  ctx.lineTo(128, 78);
  ctx.closePath();
  ctx.fill();

  // Golden Crown Between Ears
  ctx.save();
  ctx.translate(76, 18);
  ctx.rotate(-0.07);
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 28);
  ctx.lineTo(8, 8);
  ctx.lineTo(18, 19);
  ctx.lineTo(24, 4);
  ctx.lineTo(30, 19);
  ctx.lineTo(40, 8);
  ctx.lineTo(44, 28);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.roundRect(4, 27, 40, 6, 3);
  ctx.fill();

  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(8, 7, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.arc(24, 3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10b981';
  ctx.beginPath();
  ctx.arc(40, 7, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Tail
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(140, 150);
  ctx.quadraticCurveTo(186, 144, 174, 118);
  ctx.stroke();

  // Body & Belly
  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.ellipse(100, 142, 46, 41, 0, 0, Math.PI * 2);
  ctx.fill();

  const bellyGrad = ctx.createLinearGradient(100, 114, 100, 172);
  bellyGrad.addColorStop(0, '#ffffff');
  bellyGrad.addColorStop(1, '#e2e8f0');
  ctx.fillStyle = bellyGrad;
  ctx.beginPath();
  ctx.ellipse(100, 144, 31, 27, 0, 0, Math.PI * 2);
  ctx.fill();

  // Feet
  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.ellipse(79, 177, 14, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(121, 177, 14, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head
  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.arc(100, 96, 48, 0, Math.PI * 2);
  ctx.fill();

  // Blush Cheeks
  ctx.fillStyle = 'rgba(251, 113, 133, 0.65)';
  ctx.beginPath();
  ctx.ellipse(65, 106, 10, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(135, 106, 10, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Anime Sparkling Eyes
  ctx.fillStyle = '#1e1b4b';
  ctx.beginPath();
  ctx.ellipse(78, 94, 10.5, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(122, 94, 10.5, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  drawFourPointStar(ctx, 75, 91, 5.5, 2, '#fde047');
  drawFourPointStar(ctx, 119, 91, 5.5, 2, '#fde047');

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(82, 98, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(126, 98, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Golden HRD Glasses
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(78, 94, 19, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(122, 94, 19, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(97, 93);
  ctx.quadraticCurveTo(100, 89, 103, 93);
  ctx.stroke();

  // Nose, Happy Smile & Cute Fang
  ctx.fillStyle = '#f43f5e';
  ctx.beginPath();
  ctx.moveTo(97, 103);
  ctx.lineTo(103, 103);
  ctx.lineTo(100, 107);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.arc(100, 109, 5, 0, Math.PI);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(102.5, 109);
  ctx.lineTo(105.5, 109);
  ctx.lineTo(104, 113.5);
  ctx.closePath();
  ctx.fill();

  // Collar, Red Tie & Gold HRD Badge
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(87, 127);
  ctx.lineTo(97, 134);
  ctx.lineTo(100, 129);
  ctx.lineTo(103, 134);
  ctx.lineTo(113, 127);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.moveTo(96, 129);
  ctx.lineTo(104, 129);
  ctx.lineTo(108, 163);
  ctx.lineTo(100, 171);
  ctx.lineTo(92, 163);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(95, 136);
  ctx.lineTo(105, 142);
  ctx.moveTo(94, 147);
  ctx.lineTo(106, 153);
  ctx.stroke();

  // Gold HRD Tag
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.roundRect(72, 138, 19, 10, 2.5);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 6.5px "JetBrains Mono", monospace';
  ctx.fillText('HRD', 74.5, 145.5);

  // Waving Left Paw
  ctx.save();
  ctx.translate(43, 113);
  ctx.rotate(-0.48);
  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 11.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f472b6';
  ctx.beginPath();
  ctx.ellipse(0, -1, 6.5, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Right Paw Holding STAR Clipboard
  ctx.save();
  ctx.translate(115, 110);
  ctx.rotate(-0.17);
  ctx.fillStyle = '#0284c7';
  ctx.strokeStyle = '#bae6fd';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(0, 0, 35, 47, 5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(3.5, 6.5, 28, 36, 2.5);
  ctx.fill();

  drawFourPointStar(ctx, 17.5, 3, 6.5, 2.5, '#facc15');

  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(6, 14);
  ctx.lineTo(9, 17);
  ctx.lineTo(14, 11);
  ctx.moveTo(6, 23);
  ctx.lineTo(9, 26);
  ctx.lineTo(14, 20);
  ctx.stroke();

  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(17, 14);
  ctx.lineTo(28, 14);
  ctx.moveTo(17, 23);
  ctx.lineTo(28, 23);
  ctx.stroke();

  ctx.fillStyle = '#e11d48';
  ctx.font = '900 7.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('STAR!', 7, 38);
  ctx.restore();

  ctx.fillStyle = furGrad;
  ctx.beginPath();
  ctx.arc(132, 144, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Menggambar tombol Link Eye-Catching bergaya 3D Glossy Neon Pill
 */
function drawEyeCatchingLinkButton(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  urlLabel: string,
  rightActionBadge: string,
  variant: 'hot-gold' | 'cyber-neon' = 'hot-gold'
) {
  ctx.save();

  // Outer ambient glow shadow
  ctx.shadowColor = variant === 'hot-gold' ? 'rgba(244, 63, 94, 0.55)' : 'rgba(34, 211, 238, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;

  const btnGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  if (variant === 'hot-gold') {
    btnGrad.addColorStop(0, '#f59e0b');
    btnGrad.addColorStop(0.48, '#f43f5e');
    btnGrad.addColorStop(1, '#db2777');
  } else {
    btnGrad.addColorStop(0, '#059669');
    btnGrad.addColorStop(0.5, '#0891b2');
    btnGrad.addColorStop(1, '#2563eb');
  }

  ctx.fillStyle = btnGrad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 24);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Glossy top shine
  const shineGrad = ctx.createLinearGradient(x, y, x, y + h * 0.52);
  shineGrad.addColorStop(0, 'rgba(255, 255, 255, 0.34)');
  shineGrad.addColorStop(1, 'rgba(255, 255, 255, 0.02)');
  ctx.fillStyle = shineGrad;
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 3, w - 8, h * 0.48, 20);
  ctx.fill();

  // Crisp luminous border
  ctx.strokeStyle = variant === 'hot-gold' ? '#fef08a' : '#a5f3fc';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 24);
  ctx.stroke();

  // Right Action Badge (High-contrast white/gold pill)
  ctx.font = '900 20px "Plus Jakarta Sans", sans-serif';
  const badgePadX = 20;
  const badgeW = ctx.measureText(rightActionBadge).width + badgePadX * 2;
  const badgeH = h - 22;
  const badgeX = x + w - badgeW - 14;
  const badgeY = y + 11;

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 16);
  ctx.fill();

  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(rightActionBadge, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);

  // URL Text on Left with Crisp White Underline
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px "JetBrains Mono", monospace';
  const urlX = x + 22;
  const urlCenterY = y + h / 2;
  ctx.fillText(urlLabel, urlX, urlCenterY);

  const urlMeasuredW = Math.min(badgeX - urlX - 16, ctx.measureText(urlLabel).width);
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(urlX + 34, urlCenterY + 15);
  ctx.lineTo(urlX + urlMeasuredW, urlCenterY + 15);
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

export function renderScorecardWithLinks(data: ScorecardData): {
  canvas: HTMLCanvasElement;
  linkRects: CanvasLinkRect[];
} {
  const width = 1080;
  const height = 1920;
  const linkRects: CanvasLinkRect[] = [];

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, linkRects };

  // Outer Phone Frame Background
  ctx.fillStyle = '#020617';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(14, 14, width - 28, height - 28, 86);
  ctx.stroke();

  const screenX = 36;
  const screenY = 36;
  const screenW = width - 72;
  const screenH = height - 72;

  const bgGrad = ctx.createLinearGradient(0, screenY, 0, screenY + screenH);
  if (data.vibeTemplate === 'neon') {
    bgGrad.addColorStop(0, '#070c18');
    bgGrad.addColorStop(0.45, '#0d223a');
    bgGrad.addColorStop(1, '#061220');
  } else if (data.vibeTemplate === 'midnight') {
    bgGrad.addColorStop(0, '#110921');
    bgGrad.addColorStop(0.48, '#22103d');
    bgGrad.addColorStop(1, '#0b0616');
  } else {
    bgGrad.addColorStop(0, '#1b090c');
    bgGrad.addColorStop(0.48, '#311118');
    bgGrad.addColorStop(1, '#0e0508');
  }

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(screenX, screenY, screenW, screenH, 68);
  ctx.clip();

  ctx.fillStyle = bgGrad;
  ctx.fillRect(screenX, screenY, screenW, screenH);

  // Dual Playful Glow Orbs + Star Sparkles
  const blob1 = ctx.createRadialGradient(320, 520, 40, 320, 520, 520);
  blob1.addColorStop(0, data.vibeTemplate === 'sunset' ? 'rgba(249,115,22,0.32)' : 'rgba(34,211,238,0.28)');
  blob1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = blob1;
  ctx.fillRect(screenX, screenY, screenW, screenH);

  const blob2 = ctx.createRadialGradient(820, 1380, 40, 820, 1380, 520);
  blob2.addColorStop(0, 'rgba(236, 72, 153, 0.25)');
  blob2.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = blob2;
  ctx.fillRect(screenX, screenY, screenW, screenH);

  drawFourPointStar(ctx, 110, 340, 12, 4, 'rgba(250, 204, 21, 0.75)');
  drawFourPointStar(ctx, 965, 360, 14, 4.5, 'rgba(56, 189, 248, 0.8)');
  drawFourPointStar(ctx, 135, 1340, 11, 3.5, 'rgba(244, 114, 182, 0.8)');
  drawFourPointStar(ctx, 950, 1335, 13, 4, 'rgba(52, 211, 153, 0.8)');
  ctx.restore();

  // Inner Screen Border
  ctx.strokeStyle =
    data.vibeTemplate === 'sunset'
      ? 'rgba(251, 191, 36, 0.6)'
      : data.vibeTemplate === 'midnight'
      ? 'rgba(192, 132, 252, 0.6)'
      : 'rgba(34, 211, 238, 0.6)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(screenX, screenY, screenW, screenH, 68);
  ctx.stroke();

  // Phone Speaker Notch
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(width / 2 - 140, 42, 280, 38, 19);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(width / 2 - 50, 56, 100, 10, 5);
  ctx.fill();

  // Header Row 1: INTERVIEWAI • GEN-Z VIRAL EDITION & SERTIFIKAT ANTI GROGI
  ctx.fillStyle = '#22d3ee';
  ctx.font = '900 26px "JetBrains Mono", monospace';
  ctx.fillText('INTERVIEWAI', 84, 150);

  ctx.fillStyle = '#f472b6';
  ctx.font = '800 23px "JetBrains Mono", monospace';
  ctx.fillText('• EDISI GAUL VIRAL ✨', 276, 150);

  ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
  ctx.beginPath();
  ctx.roundRect(width - 410, 114, 330, 52, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#34d399';
  ctx.beginPath();
  ctx.arc(width - 382, 140, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '800 21px "JetBrains Mono", monospace';
  ctx.fillText('RESMI DIUJI AI HRD ⚡', width - 362, 148);

  // Header Row 2: Avatar + Name + Role + Tier Pill
  const avatarX = 122;
  const avatarY = 236;
  const avatarGrad = ctx.createLinearGradient(avatarX - 40, avatarY - 40, avatarX + 40, avatarY + 40);
  avatarGrad.addColorStop(0, '#ec4899');
  avatarGrad.addColorStop(0.5, '#6366f1');
  avatarGrad.addColorStop(1, '#06b6d4');
  ctx.fillStyle = avatarGrad;
  ctx.beginPath();
  ctx.arc(avatarX, avatarY, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  const nameText = data.candidateName || 'Johan';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 35px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(nameText.charAt(0).toUpperCase(), avatarX, avatarY + 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(nameText.length > 18 ? nameText.slice(0, 18) + '...' : nameText, 180, 228);

  ctx.fillStyle = '#67e8f9';
  ctx.font = 'bold 21px "JetBrains Mono", monospace';
  ctx.fillText(`ROLE: ${(data.jobTrack || 'ADMINISTRASI').toUpperCase()} • SIAP KERJA`, 180, 262);

  const tierText = data.tier || 'TIER B (PERLU LATIHAN)';
  const tierLabel = `👑 ${tierText}`;
  ctx.font = '900 20px "JetBrains Mono", monospace';
  const measuredTierW = Math.max(290, Math.min(410, ctx.measureText(tierLabel).width + 42));
  const tierX = width - 80 - measuredTierW;

  ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
  ctx.beginPath();
  ctx.roundRect(tierX, 198, measuredTierW, 56, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#fde047';
  ctx.fillText(tierLabel, tierX + 20, 234);

  // ==================== MAIN HERO SCORECARD AREA ====================
  const cardY = 355;
  const cardH = 955;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
  ctx.beginPath();
  ctx.roundRect(76, cardY, width - 152, cardH, 44);
  ctx.fill();

  const mainCardBorder = ctx.createLinearGradient(76, cardY, width - 76, cardY + cardH);
  mainCardBorder.addColorStop(0, 'rgba(34, 211, 238, 0.6)');
  mainCardBorder.addColorStop(0.5, 'rgba(168, 85, 247, 0.5)');
  mainCardBorder.addColorStop(1, 'rgba(244, 63, 94, 0.6)');
  ctx.strokeStyle = mainCardBorder;
  ctx.lineWidth = 3;
  ctx.stroke();

  // Floating Sticker Pill Centered Above Card (Rotated -3 deg)
  const stickerText = data.sticker || '☕ NGOPI DULU GAIS';
  ctx.save();
  ctx.translate(width / 2, cardY - 6);
  ctx.rotate(-0.05);
  const stkGrad = ctx.createLinearGradient(-220, 0, 220, 0);
  stkGrad.addColorStop(0, '#f43f5e');
  stkGrad.addColorStop(0.5, '#ec4899');
  stkGrad.addColorStop(1, '#f59e0b');
  ctx.fillStyle = stkGrad;
  ctx.beginPath();
  ctx.roundRect(-225, -42, 450, 84, 42);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(stickerText, 0, -3);
  ctx.fillStyle = '#fef08a';
  ctx.font = '800 16px "JetBrains Mono", monospace';
  ctx.fillText('★ STIKER RESMI ANAK INTERVIEW ★', 0, 23);
  ctx.restore();
  ctx.textAlign = 'left';

  // Big Score with Gradient Highlight + Fun Trophy Label
  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 20px "JetBrains Mono", monospace';
  ctx.fillText('🏆 SKOR UJI MENTAL AI HRD:', 118, cardY + 84);

  const scoreGrad = ctx.createLinearGradient(118, cardY + 95, 118, cardY + 235);
  scoreGrad.addColorStop(0, '#ffffff');
  scoreGrad.addColorStop(1, '#67e8f9');
  ctx.fillStyle = scoreGrad;
  ctx.font = '900 144px "Plus Jakarta Sans", sans-serif';
  const scoreStr = `${data.score}`;
  ctx.fillText(scoreStr, 114, cardY + 218);
  const scoreW = ctx.measureText(scoreStr).width;

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 46px "JetBrains Mono", monospace';
  ctx.fillText('/100', 114 + scoreW + 10, cardY + 218);

  // Verdict Pill Below Score
  const verdictStr =
    data.verdict ||
    (data.score >= 80
      ? 'Sangat Siap Kerja'
      : data.score >= 70
      ? 'Cukup Siap Kerja'
      : 'Perlu Pendalaman STAR');
  ctx.fillStyle = '#34d399';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`✦ ${verdictStr} • ${tierText} ✦`, 118, cardY + 266);

  // Cute Mascot Cat + Full 2-Line Comic Speech Bubble (Tidak terpotong!)
  const catCenterX = width - 228;
  const catCenterY = cardY + 195;
  drawMascotCatOnCanvas(ctx, catCenterX, catCenterY, 1.15);

  const bubbleText =
    data.catComment || 'Santai bro, jam terbang bikin jago! Latihan lagi yuk 🐾';
  ctx.save();
  ctx.font = '800 17.5px "Plus Jakarta Sans", sans-serif';
  const bubbleLines = wrapCanvasText(ctx, bubbleText, 355, 2);
  const bubbleW = 392;
  const bubbleH = bubbleLines.length > 1 ? 68 : 48;
  const bx = catCenterX - 245;
  const by = catCenterY - 156;

  ctx.fillStyle = '#fef9c3';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, bubbleW, bubbleH, 22);
  ctx.fill();
  ctx.stroke();

  // Segitiga ekor balon komik mengarah ke kucing
  ctx.beginPath();
  ctx.moveTo(bx + bubbleW - 115, by + bubbleH);
  ctx.lineTo(bx + bubbleW - 92, by + bubbleH + 14);
  ctx.lineTo(bx + bubbleW - 82, by + bubbleH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0f172a';
  bubbleLines.forEach((ln, idx) => {
    ctx.fillText(ln, bx + 18, by + 25 + idx * 23);
  });
  ctx.restore();

  // PERSONA BOX (Judul Kocak + Quote)
  const personaY = cardY + 302;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.94)';
  ctx.beginPath();
  ctx.roundRect(112, personaY, width - 224, 182, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const autoBadgeText = `Skor ${data.score}%`;
  ctx.font = 'bold 19px "JetBrains Mono", monospace';
  const autoBadgeW = ctx.measureText(autoBadgeText).width + 30;
  const autoBadgeX = width - 112 - autoBadgeW - 22;
  ctx.fillStyle = 'rgba(245, 158, 11, 0.24)';
  ctx.beginPath();
  ctx.roundRect(autoBadgeX, personaY + 20, autoBadgeW, 36, 10);
  ctx.fill();
  ctx.fillStyle = '#fde047';
  ctx.fillText(autoBadgeText, autoBadgeX + 15, personaY + 45);

  const personaEmoji = data.personaEmoji || (data.score < 70 ? '🥊' : '👑');
  const rawTitle = `${personaEmoji} ${data.personaTitle}`;
  ctx.fillStyle = '#fde047';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  const maxTitleWidth = autoBadgeX - 148;
  let fittedTitle = rawTitle;
  while (ctx.measureText(fittedTitle).width > maxTitleWidth && fittedTitle.length > 10) {
    fittedTitle = fittedTitle.slice(0, -4) + '...';
  }
  ctx.fillText(fittedTitle, 138, personaY + 46);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'italic 22px "Plus Jakarta Sans", sans-serif';
  const quoteLines = wrapCanvasText(ctx, `"${data.personaQuote}"`, width - 280, 2);
  quoteLines.forEach((ql, idx) => {
    ctx.fillText(ql, 138, personaY + 98 + idx * 36);
  });

  // PITA LUCU "RAMALAN KUCING HRD"
  const predY = personaY + 202;
  const predGrad = ctx.createLinearGradient(112, predY, width - 112, predY);
  predGrad.addColorStop(0, 'rgba(139, 92, 246, 0.28)');
  predGrad.addColorStop(0.5, 'rgba(236, 72, 153, 0.26)');
  predGrad.addColorStop(1, 'rgba(245, 158, 11, 0.24)');
  ctx.fillStyle = predGrad;
  ctx.beginPath();
  ctx.roundRect(112, predY, width - 224, 68, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(232, 121, 249, 0.5)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = '#f5d0fe';
  ctx.font = '800 19.5px "Plus Jakarta Sans", sans-serif';
  const predText = `🔮 Ramalan HRD: ${getFunnyCatPrediction(data.score)}`;
  ctx.fillText(predText, 134, predY + 42);

  // 4 STAR PILLARS COMPACT GRID + MINI PROGRESS BAR
  const starY = predY + 90;
  const pillars = [
    { label: 'SITUATION', desc: '⚡ Gercep Parah', val: data.situation, color: '#34d399' },
    { label: 'TASK', desc: '🎯 Anti Drama Club', val: data.task, color: '#60a5fa' },
    { label: 'ACTION', desc: '🚀 Sat-Set Gaspol', val: data.action, color: '#2dd4bf' },
    { label: 'RESULT', desc: '💸 Auto Cuan Bos', val: data.result, color: '#c084fc' },
  ];

  pillars.forEach((p, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const px = 112 + col * 438;
    const py = starY + row * 142;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.94)';
    ctx.beginPath();
    ctx.roundRect(px, py, 418, 124, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 21px "JetBrains Mono", monospace';
    ctx.fillText(p.label, px + 24, py + 38);

    ctx.fillStyle = p.color;
    ctx.font = '900 25px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${p.val}%`, px + 394, py + 38);
    ctx.textAlign = 'left';

    // Mini colored progress bar
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(px + 24, py + 54, 370, 10, 5);
    ctx.fill();

    ctx.fillStyle = p.color;
    const barW = Math.max(14, (370 * Math.max(0, Math.min(100, p.val))) / 100);
    ctx.beginPath();
    ctx.roundRect(px + 24, py + 54, barW, 10, 5);
    ctx.fill();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(p.desc, px + 24, py + 98);
  });

  // ==================== EYE-CATCHING VIRAL CTA LINK CARD (TANPA QR & TANPA BAR HIJAU BAWAH!) ====================
  const ctaX = 76;
  const ctaY = 1350;
  const ctaW = width - 152;
  const ctaH = 335;

  const ctaBg = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY + ctaH);
  ctaBg.addColorStop(0, '#0f172a');
  ctaBg.addColorStop(0.5, '#1e1b4b');
  ctaBg.addColorStop(1, '#172554');
  ctx.fillStyle = ctaBg;
  ctx.beginPath();
  ctx.roundRect(ctaX, ctaY, ctaW, ctaH, 38);
  ctx.fill();

  const ctaBorder = ctx.createLinearGradient(ctaX, ctaY, ctaX + ctaW, ctaY);
  ctaBorder.addColorStop(0, '#facc15');
  ctaBorder.addColorStop(0.5, '#f43f5e');
  ctaBorder.addColorStop(1, '#22d3ee');
  ctx.strokeStyle = ctaBorder;
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // Top Funny Dare Badge Centered
  ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
  ctx.beginPath();
  ctx.roundRect(ctaX + 46, ctaY + 24, ctaW - 92, 50, 25);
  ctx.fill();
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🔥 BERANI ADU MENTAL LAWAN AI HRD? COBA GRATIS! 😂', width / 2, ctaY + 57);
  ctx.textAlign = 'left';

  // Super Eye-Catching 3D Glossy Clickable Link Button (Full Width)
  const linkBtnX = ctaX + 34;
  const linkBtnY = ctaY + 96;
  const linkBtnW = ctaW - 68;
  const linkBtnH = 112;

  drawEyeCatchingLinkButton(
    ctx,
    linkBtnX,
    linkBtnY,
    linkBtnW,
    linkBtnH,
    `🌐 ${PROMO_APP_URL}`,
    '👆 KLIK TES GRATIS! 🚀',
    'hot-gold'
  );

  // Persuasive Witty Subtitle Below Button
  ctx.fillStyle = '#bae6fd';
  ctx.font = '800 21px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    '⚡ Klik Tombol di Atas • Gratis Tanpa Login & Langsung Dapet Kartu Skor Lucu!',
    width / 2,
    ctaY + 252
  );
  ctx.fillStyle = '#34d399';
  ctx.font = '800 18px "JetBrains Mono", monospace';
  ctx.fillText('★ LINK AKTIF: LANGSUNG TAP / KLIK UNTUK BUKA APLIKASI ★', width / 2, ctaY + 292);
  ctx.textAlign = 'left';

  // Daftarkan seluruh kotak CTA bawah sebagai area Link Aktif di PDF!
  linkRects.push({
    x: ctaX,
    y: ctaY,
    w: ctaW,
    h: ctaH,
    url: PROMO_APP_URL,
  });

  // Bottom Watermark
  ctx.fillStyle = '#64748b';
  ctx.font = '600 19px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Terenkripsi & Terverifikasi STAR Matrix v4.2 • AI Interview Simulation System',
    width / 2,
    height - 96
  );
  ctx.textAlign = 'left';

  if (data.showSafeZones) {
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.7)';
    ctx.setLineDash([12, 12]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(screenX, 250);
    ctx.lineTo(screenX + screenW, 250);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(screenX, height - 320);
    ctx.lineTo(screenX + screenW, height - 320);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  return { canvas, linkRects };
}

export function renderScorecardToCanvas(data: ScorecardData): HTMLCanvasElement {
  return renderScorecardWithLinks(data).canvas;
}

/**
 * Merender gabungan Kotak Ringkasan Evaluasi STAR (di atas) + Kartu Visual Scorecard 1080x1920 (di bawah)
 * beserta koordinat Link Aktif agar semua tombol link di dalam PDF langsung bisa diklik!
 */
export function renderWhatsAppCompositeWithLinks(data: ScorecardData): {
  canvas: HTMLCanvasElement;
  linkRects: CanvasLinkRect[];
} {
  const { canvas: scorecardCanvas, linkRects: cardLinks } = renderScorecardWithLinks(data);
  const width = 1080;
  const headerHeight = 890;
  const totalHeight = headerHeight + scorecardCanvas.height;
  const linkRects: CanvasLinkRect[] = [];

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas: scorecardCanvas, linkRects: cardLinks };

  // Latar belakang atas
  const topBg = ctx.createLinearGradient(0, 0, width, headerHeight);
  topBg.addColorStop(0, '#050b14');
  topBg.addColorStop(0.5, '#071524');
  topBg.addColorStop(1, '#090d16');
  ctx.fillStyle = topBg;
  ctx.fillRect(0, 0, width, headerHeight);

  const boxX = 52;
  const boxY = 26;
  const boxW = width - 104;
  const boxH = headerHeight - 48;

  const cardGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY + boxH);
  cardGrad.addColorStop(0, 'rgba(7, 29, 38, 0.98)');
  cardGrad.addColorStop(0.55, 'rgba(13, 25, 48, 0.98)');
  cardGrad.addColorStop(1, 'rgba(15, 23, 42, 0.98)');
  ctx.fillStyle = cardGrad;
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 36);
  ctx.fill();

  const borderGrad = ctx.createLinearGradient(boxX, boxY, boxX + boxW, boxY);
  borderGrad.addColorStop(0, '#34d399');
  borderGrad.addColorStop(0.5, '#22d3ee');
  borderGrad.addColorStop(1, '#f43f5e');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 4;
  ctx.stroke();

  const candidate = data.candidateName || 'Johan Pratama';
  const tierText = data.tier || 'TIER B (PERLU LATIHAN)';
  const stickerText = data.sticker || '☕ NGOPI DULU GAIS';
  const textX = boxX + 42;
  const innerBtnW = boxW - 84;

  // TOMBOL LINK EYE-CATCHING #1 (Paling Atas)
  const topBtnY = boxY + 28;
  const topBtnH = 84;
  drawEyeCatchingLinkButton(
    ctx,
    textX,
    topBtnY,
    innerBtnW,
    topBtnH,
    `🌐 ${PROMO_APP_URL}`,
    '👆 BUKA APLIKASI!',
    'cyber-neon'
  );
  linkRects.push({
    x: textX,
    y: topBtnY,
    w: innerBtnW,
    h: topBtnH + 34,
    url: PROMO_APP_URL,
  });

  ctx.fillStyle = '#fde04a';
  ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    '👆 KLIK TOMBOL DI ATAS BUAT LANGSUNG TES INTERVIEW LAWAN AI GRATIS!',
    textX + 6,
    topBtnY + topBtnH + 28
  );

  // Judul Utama Evaluasi
  ctx.fillStyle = '#34d399';
  ctx.font = '900 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`🔥 SCORECARD EVALUASI INTERVIEW STAR (${candidate})`, textX, boxY + 186);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`⭐ Skor STAR: ${data.score}/100 (${tierText})`, textX, boxY + 236);

  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 23px "Plus Jakarta Sans", sans-serif';
  const titleLine = `👑 Judul: ${data.personaTitle}`;
  ctx.fillText(
    titleLine.length > 66 ? titleLine.slice(0, 64) + '...' : titleLine,
    textX,
    boxY + 276
  );

  ctx.fillStyle = '#fb7185';
  ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`🏷️ Stiker: ${stickerText}`, textX, boxY + 316);

  // Garis pemisah 1
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(textX, boxY + 340);
  ctx.lineTo(boxX + boxW - 42, boxY + 340);
  ctx.stroke();

  // Rincian Nilai STAR
  ctx.fillStyle = '#38bdf8';
  ctx.font = '900 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('📊 Rincian Nilai STAR:', textX, boxY + 378);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 23px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`• Situation: ${data.situation}% (Gercep Parah ⚡)`, textX + 10, boxY + 418);
  ctx.fillText(`• Task: ${data.task}% (Anti Drama Club 🎯)`, textX + 10, boxY + 454);
  ctx.fillText(`• Action: ${data.action}% (Sat-Set Gaspol 🚀)`, textX + 10, boxY + 490);
  ctx.fillText(`• Result: ${data.result}% (Auto Cuan Bos 💸)`, textX + 10, boxY + 526);

  // Garis pemisah 2
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.beginPath();
  ctx.moveTo(textX, boxY + 550);
  ctx.lineTo(boxX + boxW - 42, boxY + 550);
  ctx.stroke();

  // Hook & Tombol Link Eye-Catching #2
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    '🎁 Pengen tau gaya interview lo masuk Tier S+ atau kena roasting Kucing HRD?',
    textX,
    boxY + 590
  );

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 23px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    '👉 Klik Tombol Eye-Catching di Bawah Ini (Gratis Tanpa Login!):',
    textX,
    boxY + 628
  );

  const midBtnY = boxY + 650;
  const midBtnH = 96;
  drawEyeCatchingLinkButton(
    ctx,
    textX,
    midBtnY,
    innerBtnW,
    midBtnH,
    `🌐 ${PROMO_APP_URL}`,
    '🔥 COBA GRATIS!',
    'hot-gold'
  );
  linkRects.push({
    x: textX,
    y: midBtnY - 30,
    w: innerBtnW,
    h: midBtnH + 40,
    url: PROMO_APP_URL,
  });

  // Tempelkan Kartu Visual Scorecard tepat di bawah Kotak Evaluasi
  ctx.drawImage(scorecardCanvas, 0, headerHeight);

  // Geser koordinat link pada kartu bawah sebesar headerHeight
  cardLinks.forEach((lr) => {
    linkRects.push({
      x: lr.x,
      y: lr.y + headerHeight,
      w: lr.w,
      h: lr.h,
      url: lr.url,
    });
  });

  return { canvas, linkRects };
}

export function renderWhatsAppCompositeToCanvas(data: ScorecardData): HTMLCanvasElement {
  return renderWhatsAppCompositeWithLinks(data).canvas;
}

/**
 * Konversi DataURL ke objek File secara 100% sinkron
 */
export function dataUrlToFileSync(
  dataUrl: string,
  fileName: string,
  mimeType = 'image/jpeg'
): File {
  const parts = dataUrl.split(',');
  const byteString = atob(parts[1] || '');
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  return new File([ab], fileName, { type: mimeType });
}

/**
 * Membuat objek File PDF Scorecard Interaktif (Link Aktif Bisa Diklik) secara SINKRON (0ms async)
 * agar langsung kompatibel dengan navigator.share di HandPhone!
 */
export function createScorecardPDFFileSync(
  data: ScorecardData,
  includeTextHeader = true
): File {
  const rendered = includeTextHeader
    ? renderWhatsAppCompositeWithLinks(data)
    : renderScorecardWithLinks(data);
  const pdfBytes = buildInteractivePdfFromCanvas(rendered.canvas, rendered.linkRects);
  const safeName = (data.candidateName || 'Johan').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fileName = `Scorecard_STAR_${safeName}_${data.score || 84}.pdf`;
  return new File([pdfBytes.buffer as ArrayBuffer], fileName, {
    type: 'application/pdf',
  });
}

/**
 * Ekspor & unduh langsung Scorecard dalam format PDF Interaktif (Link Aktif Bisa Diklik)
 */
export function exportScorecardToPDF(
  data: ScorecardData,
  includeTextHeader = true
): void {
  const rendered = includeTextHeader
    ? renderWhatsAppCompositeWithLinks(data)
    : renderScorecardWithLinks(data);
  const pdfBytes = buildInteractivePdfFromCanvas(rendered.canvas, rendered.linkRects);
  const safeName = (data.candidateName || 'Johan').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fileName = `Scorecard_STAR_${safeName}_${data.score || 84}.pdf`;

  const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();

  setTimeout(() => {
    try {
      document.body.removeChild(link);
    } catch (_) {}
  }, 1500);

  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 60000);
}

/**
 * Membuat objek File JPG secara sinkron (untuk kompatibilitas IG Story)
 */
export function createScorecardJPGFileSync(
  data: ScorecardData,
  includeTextHeader = true
): File {
  const canvas = includeTextHeader
    ? renderWhatsAppCompositeToCanvas(data)
    : renderScorecardToCanvas(data);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const fileName = `Scorecard_STAR_${(data.candidateName || 'Johan').replace(/\s+/g, '_')}_${data.score || 84}_1080x1920.jpg`;
  return dataUrlToFileSync(dataUrl, fileName, 'image/jpeg');
}

export function exportScorecardToPNG(data: ScorecardData, includeTextHeader = true): void {
  const canvas = includeTextHeader
    ? renderWhatsAppCompositeToCanvas(data)
    : renderScorecardToCanvas(data);
  const imageURL = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.download = `Scorecard_STAR_${(data.candidateName || 'Johan').replace(/\s+/g, '_')}_${data.score || 84}.png`;
  link.href = imageURL;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    try {
      document.body.removeChild(link);
    } catch (_) {}
  }, 1000);
}

export function exportScorecardToJPG(data: ScorecardData, includeTextHeader = true): string {
  const canvas = includeTextHeader
    ? renderWhatsAppCompositeToCanvas(data)
    : renderScorecardToCanvas(data);
  const jpgURL = canvas.toDataURL('image/jpeg', 0.95);
  const link = document.createElement('a');
  link.download = `Scorecard_STAR_${(data.candidateName || 'Johan').replace(/\s+/g, '_')}_${data.score || 84}.jpg`;
  link.href = jpgURL;
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    try {
      document.body.removeChild(link);
    } catch (_) {}
  }, 1000);
  return jpgURL;
}

/**
 * Menghasilkan preview gambar DataURL + File PDF Interaktif (Link Aktif) + File JPG + Blob PNG
 */
export async function getScorecardJPGData(data: ScorecardData): Promise<{
  dataUrl: string;
  blob: Blob | null;
  pngBlob: Blob | null;
  waCompositeFile: File;
  pdfFile: File;
}> {
  const rendered = renderWhatsAppCompositeWithLinks(data);
  const canvas = rendered.canvas;
  const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
  const safeName = (data.candidateName || 'Johan').replace(/[^a-zA-Z0-9_-]+/g, '_');

  const jpgFileName = `Scorecard_STAR_${safeName}_${data.score || 84}_1080x1920.jpg`;
  const waCompositeFile = dataUrlToFileSync(dataUrl, jpgFileName, 'image/jpeg');

  const pdfBytes = buildInteractivePdfFromCanvas(canvas, rendered.linkRects);
  const pdfFile = new File(
    [pdfBytes.buffer as ArrayBuffer],
    `Scorecard_STAR_${safeName}_${data.score || 84}.pdf`,
    { type: 'application/pdf' }
  );

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.95);
  });

  const pngBlob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png');
  });

  return { dataUrl, blob, pngBlob, waCompositeFile, pdfFile };
}

export async function shareScorecardJPGDirectly(
  data: ScorecardData,
  caption: string
): Promise<{ success: boolean; method: 'web-share' | 'clipboard' | 'download' }> {
  const pdfFile = createScorecardPDFFileSync(data, true);

  if (
    typeof navigator !== 'undefined' &&
    navigator.canShare &&
    navigator.canShare({ files: [pdfFile] })
  ) {
    try {
      await navigator.share({
        text: caption,
        files: [pdfFile],
      });
      return { success: true, method: 'web-share' };
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        return { success: false, method: 'web-share' };
      }
    }
  }

  exportScorecardToPDF(data, true);
  return { success: true, method: 'download' };
}
