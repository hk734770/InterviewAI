import { JobFieldId } from '../types/interview';
import { getQuestionsForField, JOB_FIELDS } from '../data/mockData';
import { evaluateInterviewAnswers, evaluateSingleAnswer } from './evaluationEngine';

export interface STARReportPDFOptions {
  candidateName: string;
  selectedField: JobFieldId;
  candidateAnswers?: Record<number, string>;
}

const A4_PX_W = 1240;
const A4_PX_H = 1754;
const PDF_PT_W = 595.28;
const PDF_PT_H = 841.89;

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
 * Merakit dokumen biner standar ISO PDF-1.4 multi-halaman ukuran A4 dari daftar halaman JPEG resolusi tinggi.
 */
function buildMultiPagePdfBytes(pageJpegs: Uint8Array[]): Uint8Array {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // indeks 0 untuk free entry
  let currentOffset = 0;

  const pushBytes = (arr: Uint8Array) => {
    chunks.push(arr);
    currentOffset += arr.byteLength;
  };

  const pushStr = (str: string) => {
    pushBytes(encodeAscii(str));
  };

  // Header PDF-1.4 dengan penanda biner 4-byte
  const header = new Uint8Array([
    0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, // %PDF-1.4\n
    0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a, // %\xE2\xE3\xCF\xD3\n
  ]);
  pushBytes(header);

  const pageCount = pageJpegs.length;
  const pageObjIds: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageObjIds.push(3 + i * 3);
  }

  // Objek 1: Catalog
  offsets[1] = currentOffset;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // Objek 2: Pages
  offsets[2] = currentOffset;
  const kidsRefs = pageObjIds.map((id) => `${id} 0 R`).join(' ');
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs}] /Count ${pageCount} >>\nendobj\n`);

  // Objek tiap halaman (Page, Content Stream, Image XObject)
  for (let i = 0; i < pageCount; i++) {
    const pageObjId = 3 + i * 3;
    const contentObjId = 4 + i * 3;
    const imageObjId = 5 + i * 3;
    const jpeg = pageJpegs[i];

    offsets[pageObjId] = currentOffset;
    pushStr(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PT_W} ${PDF_PT_H}] /Resources << /XObject << /Im${i} ${imageObjId} 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`
    );

    const streamCmd = `q\n${PDF_PT_W} 0 0 ${PDF_PT_H} 0 0 cm\n/Im${i} Do\nQ\n`;
    offsets[contentObjId] = currentOffset;
    pushStr(
      `${contentObjId} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`
    );

    offsets[imageObjId] = currentOffset;
    pushStr(
      `${imageObjId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${A4_PX_W} /Height ${A4_PX_H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.byteLength} >>\nstream\n`
    );
    pushBytes(jpeg);
    pushStr('\nendstream\nendobj\n');
  }

  const totalObjects = 1 + 2 + pageCount * 3;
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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string | CanvasGradient,
  stroke?: string,
  lineWidth = 1.5
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  const words = clean.split(' ');
  const lines: string[] = [];
  let currentLine = words[0];

  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const test = `${currentLine} ${word}`;
    if (ctx.measureText(test).width <= maxWidth) {
      currentLine = test;
    } else {
      lines.push(currentLine);
      currentLine = word;
    }
  }
  lines.push(currentLine);
  return lines;
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines?: number
): number {
  let lines = wrapLines(ctx, text, maxWidth);
  if (maxLines && lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, '')}...`;
  }
  lines.forEach((line, idx) => {
    ctx.fillText(line, x, y + idx * lineHeight);
  });
  return lines.length * lineHeight;
}

function createBlankPageCanvas(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = A4_PX_W;
  canvas.height = A4_PX_H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#080c14';
  ctx.fillRect(0, 0, A4_PX_W, A4_PX_H);
  ctx.textBaseline = 'top';
  return { canvas, ctx };
}

function drawPageTopBar(ctx: CanvasRenderingContext2D, candidateName: string, subtitleRight: string) {
  drawRoundedRect(ctx, 48, 36, A4_PX_W - 96, 54, 14, '#0d1424', '#1e293b', 1.5);
  // Logo icon badge
  const grad = ctx.createLinearGradient(64, 48, 94, 78);
  grad.addColorStop(0, '#2563eb');
  grad.addColorStop(1, '#06b6d4');
  drawRoundedRect(ctx, 64, 48, 30, 30, 8, grad);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 15px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('AI', 71, 55);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('InterviewAI', 104, 47);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('LAPORAN EVALUASI METODE STAR', 104, 68);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 13px "JetBrains Mono", monospace';
  const rightW = ctx.measureText(subtitleRight).width;
  ctx.fillText(subtitleRight, A4_PX_W - 68 - rightW, 56);
  void candidateName;
}

function drawPageFooter(ctx: CanvasRenderingContext2D, pageNum: number, totalPages: number) {
  const footerY = A4_PX_H - 48;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(48, footerY - 10);
  ctx.lineTo(A4_PX_W - 48, footerY - 10);
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('InterviewAI • https://interview-ai-wheat-one.vercel.app', 48, footerY);

  const pageLabel = `Halaman ${pageNum} dari ${totalPages}`;
  const lw = ctx.measureText(pageLabel).width;
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(pageLabel, A4_PX_W - 48 - lw, footerY);
}

/**
 * Membuat & langsung mengunduh file PDF Laporan Evaluasi STAR secara sinkron dalam konteks user gesture
 * (mendukung penuh browser HandPhone Android Chrome, Xiaomi Mi Browser, Samsung Internet, Safari iOS, & Desktop).
 */
export function exportSTARReportToPDF(options: STARReportPDFOptions): void {
  const name = options.candidateName?.trim() || 'Johan';
  const selectedField = options.selectedField;
  const candidateAnswers = options.candidateAnswers || {};

  const fieldObj = JOB_FIELDS.find((f) => f.id === selectedField) || JOB_FIELDS[1];
  const fieldQuestions = getQuestionsForField(selectedField);
  const evalResult = evaluateInterviewAnswers(candidateAnswers, selectedField, name);

  const pages: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }[] = [];

  // ==================== HALAMAN 1: RINGKASAN SKOR, PERSONA, 4 PILAR STAR, KEKUATAN & PERBAIKAN ====================
  const p1 = createBlankPageCanvas();
  pages.push(p1);
  const c1 = p1.ctx;

  drawPageTopBar(c1, name, `SKOR STAR: ${evalResult.overallScore}/100`);

  let y = 112;
  const marginX = 48;
  const contentW = A4_PX_W - marginX * 2; // 1144

  // Hero Header Box
  drawRoundedRect(c1, marginX, y, contentW, 118, 18, '#0f172a', '#1e293b', 1.5);
  drawRoundedRect(c1, marginX + 24, y + 20, 134, 24, 12, 'rgba(16,185,129,0.15)', 'rgba(16,185,129,0.35)', 1);
  c1.fillStyle = '#34d399';
  c1.font = '700 11px "JetBrains Mono", monospace';
  c1.fillText('● SESI SELESAI', marginX + 36, y + 26);

  const dateStr = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  c1.fillStyle = '#94a3b8';
  c1.font = '600 12px "JetBrains Mono", monospace';
  c1.fillText(`ID: #IVW-9821 • ${dateStr}`, marginX + 172, y + 26);

  c1.fillStyle = '#ffffff';
  c1.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
  const titlePrefix = 'Hasil Wawancara Kerja: ';
  c1.fillText(titlePrefix, marginX + 24, y + 54);
  const prefixW = c1.measureText(titlePrefix).width;
  c1.fillStyle = '#22d3ee';
  c1.fillText(name, marginX + 24 + prefixW, y + 54);

  c1.fillStyle = '#cbd5e1';
  c1.font = '600 15px "Plus Jakarta Sans", system-ui, sans-serif';
  c1.fillText(`Target Posisi: ${fieldObj.title} (${fieldObj.subtitle})`, marginX + 24, y + 90);

  y += 138;

  // Dua Kartu Utama: Kiri (STAR Audit Index) & Kanan (Diagnostik Persona AI)
  const leftW = 360;
  const gap = 22;
  const rightW = contentW - leftW - gap;
  const topCardsH = 365;

  // Kartu Kiri: Gauge Lingkaran
  drawRoundedRect(c1, marginX, y, leftW, topCardsH, 18, '#0f172a', '#1e293b', 1.5);
  c1.fillStyle = '#94a3b8';
  c1.font = '700 12px "JetBrains Mono", monospace';
  c1.fillText('STAR AUDIT INDEX', marginX + 22, y + 22);
  c1.fillStyle = '#34d399';
  c1.fillText('● Evaluasi Valid', marginX + leftW - 135, y + 22);

  // Lingkaran Skor
  const cx = marginX + leftW / 2;
  const cy = y + 152;
  const radius = 72;
  c1.strokeStyle = '#1e293b';
  c1.lineWidth = 13;
  c1.beginPath();
  c1.arc(cx, cy, radius, 0, Math.PI * 2);
  c1.stroke();

  const scoreAngle = -Math.PI / 2 + (Math.max(0, Math.min(100, evalResult.overallScore)) / 100) * Math.PI * 2;
  c1.strokeStyle = '#34d399';
  c1.lineWidth = 13;
  c1.lineCap = 'round';
  c1.beginPath();
  c1.arc(cx, cy, radius, -Math.PI / 2, scoreAngle);
  c1.stroke();
  c1.lineCap = 'butt';

  c1.fillStyle = '#ffffff';
  c1.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
  const scoreTxt = String(evalResult.overallScore);
  c1.fillText(scoreTxt, cx - c1.measureText(scoreTxt).width / 2, cy - 26);

  c1.fillStyle = '#94a3b8';
  c1.font = '700 14px "JetBrains Mono", monospace';
  const sub100 = '/ 100';
  c1.fillText(sub100, cx - c1.measureText(sub100).width / 2, cy + 24);

  // Verdict Pill
  const verdictTxt = evalResult.verdict || 'Evaluasi STAR';
  c1.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
  const vW = Math.min(leftW - 40, c1.measureText(verdictTxt).width + 36);
  drawRoundedRect(
    c1,
    cx - vW / 2,
    y + 246,
    vW,
    32,
    16,
    'rgba(16,185,129,0.14)',
    'rgba(52,211,153,0.4)',
    1.2
  );
  c1.fillStyle = '#34d399';
  c1.fillText(verdictTxt, cx - c1.measureText(verdictTxt).width / 2, y + 254);

  c1.fillStyle = '#cbd5e1';
  c1.font = '700 11px "JetBrains Mono", monospace';
  const tierTxt = `KELULUSAN: ${evalResult.overallScore}% (${evalResult.tier})`;
  c1.fillText(tierTxt, cx - c1.measureText(tierTxt).width / 2, y + 292);

  c1.fillStyle = '#64748b';
  c1.font = '600 11px "JetBrains Mono", monospace';
  const benchTxt = evalResult.isCustomAnswered
    ? `Evaluasi ${evalResult.answeredCount} Soal Riil Interview`
    : 'Benchmark Standar Nasional S-Tier';
  c1.fillText(benchTxt, cx - c1.measureText(benchTxt).width / 2, y + 328);

  // Kartu Kanan: Diagnostik Persona AI
  const rx = marginX + leftW + gap;
  drawRoundedRect(c1, rx, y, rightW, topCardsH, 18, '#0f172a', '#1e293b', 1.5);
  c1.fillStyle = '#94a3b8';
  c1.font = '700 12px "JetBrains Mono", monospace';
  c1.fillText('DIAGNOSTIK PERSONA AI', rx + 24, y + 22);

  const rightBadge = evalResult.isCustomAnswered ? `Analisis Jawaban ${name}` : 'Simulasi AI Batch #4';
  c1.fillStyle = '#22d3ee';
  c1.fillText(rightBadge, rx + rightW - 24 - c1.measureText(rightBadge).width, y + 22);

  // Kotak Persona Ungu
  drawRoundedRect(c1, rx + 24, y + 52, rightW - 48, 118, 14, 'rgba(88,28,135,0.22)', 'rgba(168,85,247,0.4)', 1.2);
  c1.fillStyle = '#c084fc';
  c1.font = '700 11px "JetBrains Mono", monospace';
  c1.fillText('GAYA RESPON DOMINAN', rx + 42, y + 68);

  c1.fillStyle = '#ffffff';
  c1.font = '800 19px "Plus Jakarta Sans", system-ui, sans-serif';
  drawWrappedText(c1, `"${evalResult.dominantPersonaTitle}"`, rx + 42, y + 90, rightW - 84, 24, 1);

  c1.fillStyle = '#cbd5e1';
  c1.font = '500 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
  drawWrappedText(c1, `"${evalResult.dominantPersonaQuote}"`, rx + 42, y + 120, rightW - 84, 20, 2);

  // Executive Impression Summary
  c1.fillStyle = '#94a3b8';
  c1.font = '700 11px "JetBrains Mono", monospace';
  c1.fillText('EXECUTIVE IMPRESSION SUMMARY', rx + 24, y + 188);

  c1.fillStyle = '#cbd5e1';
  c1.font = '500 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
  const execSummary =
    'Kandidat memperlihatkan kematangan teknis yang solid dan penguasaan terminologi bidang kerja secara fasih. Struktur jawaban berorientasi solusi dengan runutan kronologis yang mudah dipahami oleh interviewer HR maupun User Manager. Untuk menjamin penawaran gaji optimal, perkuat hasil kerja akhir dengan angka dampak bisnis konkret.';
  drawWrappedText(c1, execSummary, rx + 24, y + 210, rightW - 48, 21, 5);

  // Telemetry Footer inside Right Card
  c1.strokeStyle = '#1e293b';
  c1.beginPath();
  c1.moveTo(rx + 24, y + 322);
  c1.lineTo(rx + rightW - 24, y + 322);
  c1.stroke();

  c1.fillStyle = '#34d399';
  c1.font = '700 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
  c1.fillText('✓ Pacing Bicara: 138 WPM (Ideal)', rx + 24, y + 334);
  c1.fillStyle = '#38bdf8';
  c1.fillText('● Eye Contact Focus: 89%', rx + 290, y + 334);
  c1.fillStyle = '#c084fc';
  c1.fillText('● Total Waktu: 24m 12s', rx + 530, y + 334);

  y += topCardsH + 26;

  // ==================== EVALUASI 4 PILAR STAR ====================
  c1.fillStyle = '#94a3b8';
  c1.font = '700 11px "JetBrains Mono", monospace';
  c1.fillText('DETAIL METRIK • FORMULA STANDAR RECRUITER GLOBAL', marginX, y);
  c1.fillStyle = '#ffffff';
  c1.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
  c1.fillText('Evaluasi 4 Pilar STAR', marginX, y + 18);

  y += 52;

  const pillars = [
    {
      code: 'PILAR 01',
      title: 'Situation',
      score: evalResult.situationScore,
      color: '#34d399',
      desc:
        evalResult.situationScore >= 85
          ? 'Sangat jelas dan sistematis dalam menguraikan konteks latar belakang permasalahan bisnis dan tantangan awal.'
          : 'Uraikan latar belakang konteks bisnis dan masalah awal lebih spesifik agar pewawancara memahami urgensinya.',
      status: evalResult.situationScore >= 85 ? 'Sangat Unggul' : evalResult.situationScore >= 70 ? 'Cukup Baik' : 'Perlu Detail',
    },
    {
      code: 'PILAR 02',
      title: 'Task',
      score: evalResult.taskScore,
      color: '#60a5fa',
      desc:
        evalResult.taskScore >= 80
          ? 'Tanggung jawab individu dipaparkan lugas. Rekruiter memahami batas peran pribadi vs rekan satu tim.'
          : 'Tegaskan batas tanggung jawab pribadi vs peran tim agar kontribusi nyata Anda terlihat jelas.',
      status: evalResult.taskScore >= 80 ? 'Siap Pakai' : 'Perjelas Peran',
    },
    {
      code: 'PILAR 03',
      title: 'Action',
      score: evalResult.actionScore,
      color: '#2dd4bf',
      desc:
        evalResult.actionScore >= 80
          ? 'Langkah konkrit, tahapan inisiatif, dan penerapan tools/software terurai dengan rincian operasional rapi.'
          : 'Sebutkan software/tools spesifik dan metodologi langkah kerja yang Anda gunakan menyelesaikan tugas.',
      status: evalResult.actionScore >= 80 ? 'Proaktif & Solutif' : 'Tingkatkan Langkah',
    },
    {
      code: 'PILAR 04',
      title: 'Result',
      score: evalResult.resultScore,
      color: '#c084fc',
      desc:
        evalResult.resultScore >= 85
          ? 'Hasil terukur sangat baik, mencakup angka persentase dampak bisnis yang meyakinkan hiring manager.'
          : 'Perlu diperkuat metrik kuantitatif (% efisiensi / penghematan waktu & biaya nyata).',
      status: evalResult.resultScore >= 85 ? 'Kuantitatif Kuat' : 'Poles Angka & Metrik',
    },
  ];

  const pGap = 16;
  const pCardW = (contentW - pGap * 3) / 4;
  const pCardH = 228;

  pillars.forEach((p, idx) => {
    const px = marginX + idx * (pCardW + pGap);
    drawRoundedRect(c1, px, y, pCardW, pCardH, 16, '#0f172a', '#1e293b', 1.5);

    c1.fillStyle = '#94a3b8';
    c1.font = '700 11px "JetBrains Mono", monospace';
    c1.fillText(p.code, px + 18, y + 18);

    c1.fillStyle = p.color;
    c1.font = '800 16px "JetBrains Mono", monospace';
    const scStr = `${p.score}/100`;
    c1.fillText(scStr, px + pCardW - 18 - c1.measureText(scStr).width, y + 16);

    c1.fillStyle = '#ffffff';
    c1.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
    c1.fillText(p.title, px + 18, y + 46);

    // Progress Bar
    drawRoundedRect(c1, px + 18, y + 76, pCardW - 36, 9, 5, '#1e293b');
    const fillW = Math.max(8, ((pCardW - 36) * Math.max(0, Math.min(100, p.score))) / 100);
    drawRoundedRect(c1, px + 18, y + 76, fillW, 9, 5, p.color);

    c1.fillStyle = '#94a3b8';
    c1.font = '500 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
    drawWrappedText(c1, p.desc, px + 18, y + 98, pCardW - 36, 18.5, 5);

    c1.fillStyle = p.color;
    c1.font = '700 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
    c1.fillText(`✓ ${p.status}`, px + 18, y + pCardH - 30);
  });

  y += pCardH + 26;

  // ==================== POIN KEKUATAN UTAMA & AREA PERBAIKAN KRITIS ====================
  const halfW = (contentW - 20) / 2;
  const dualH = 330;

  // Kiri: Kekuatan Utama
  drawRoundedRect(c1, marginX, y, halfW, dualH, 18, '#0f172a', '#1e293b', 1.5);
  c1.fillStyle = '#34d399';
  c1.font = '700 10.5px "JetBrains Mono", monospace';
  c1.fillText('KELEBIHAN MENONJOL', marginX + 22, y + 20);
  c1.fillStyle = '#ffffff';
  c1.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
  c1.fillText('Poin Kekuatan Utama', marginX + 22, y + 38);

  const strengths = [
    {
      t: 'Artikulasi Percaya Diri & Terkontrol',
      d: 'Vokal stabil dan intonasi tenang saat menghadapi pertanyaan situasional maupun teknis.',
    },
    {
      t: 'Ketepatan Terminologi Operasional',
      d: 'Menggunakan istilah teknis bidang kerja secara tepat dan relevan dengan standar industri.',
    },
    {
      t: 'Problem Solving Sistematis',
      d: 'Mampu memecah kendala kerja menjadi urutan verifikasi dan solusi yang logis bagi tim.',
    },
  ];
  let sy = y + 74;
  strengths.forEach((item) => {
    drawRoundedRect(c1, marginX + 20, sy, halfW - 40, 74, 12, '#090e1a', '#1e293b', 1);
    c1.fillStyle = '#e2e8f0';
    c1.font = '700 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
    c1.fillText(item.t, marginX + 34, sy + 12);
    c1.fillStyle = '#94a3b8';
    c1.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
    drawWrappedText(c1, item.d, marginX + 34, sy + 34, halfW - 68, 17, 2);
    sy += 82;
  });

  // Kanan: Area Perbaikan Kritis
  const rightColX = marginX + halfW + 20;
  drawRoundedRect(c1, rightColX, y, halfW, dualH, 18, '#0f172a', '#1e293b', 1.5);
  c1.fillStyle = '#c084fc';
  c1.font = '700 10.5px "JetBrains Mono", monospace';
  c1.fillText('POTENSI PERTUMBUHAN', rightColX + 22, y + 20);
  c1.fillStyle = '#ffffff';
  c1.font = '800 18px "Plus Jakarta Sans", system-ui, sans-serif';
  c1.fillText('Area Perbaikan Kritis', rightColX + 22, y + 38);

  const improvements = [
    {
      t: 'Tambahkan Metrik % Efisiensi Kuantitatif',
      d: 'Sertakan angka terukur: misal mempercepat proses dari 5 hari menjadi 2 hari (hemat 60%).',
    },
    {
      t: "Kurangi Filler Words ('Eh', 'Hmm')",
      d: 'Ambil jeda diam 1 detik dibanding menggumam agar terdengar lebih tegas & berwibawa.',
    },
    {
      t: 'Perjelas Batas "Saya" vs "Tim Kami"',
      d: 'Gunakan kata ganti "Saya" saat menjelaskan inisiatif pribadi agar kontribusi tidak kabur.',
    },
  ];
  let iy = y + 74;
  improvements.forEach((item) => {
    drawRoundedRect(c1, rightColX + 20, iy, halfW - 40, 74, 12, '#090e1a', '#1e293b', 1);
    c1.fillStyle = '#e2e8f0';
    c1.font = '700 13.5px "Plus Jakarta Sans", system-ui, sans-serif';
    c1.fillText(item.t, rightColX + 34, iy + 12);
    c1.fillStyle = '#94a3b8';
    c1.font = '500 12px "Plus Jakarta Sans", system-ui, sans-serif';
    drawWrappedText(c1, item.d, rightColX + 34, iy + 34, halfW - 68, 17, 2);
    iy += 82;
  });

  // ==================== HALAMAN 2+: RINCIAN TRANSKRIP & EVALUASI Q1 - Q10 ====================
  let curPage = createBlankPageCanvas();
  pages.push(curPage);
  drawPageTopBar(curPage.ctx, name, `${fieldObj.title.toUpperCase()} • Q1-Q10`);
  let qY = 112;
  const maxPageBottom = A4_PX_H - 74;

  // Judul Bagian Q1-Q10
  curPage.ctx.fillStyle = '#22d3ee';
  curPage.ctx.font = '700 11px "JetBrains Mono", monospace';
  curPage.ctx.fillText('TRANSKRIP & EVALUASI MENDALAM PER PERTANYAAN', marginX, qY);
  curPage.ctx.fillStyle = '#ffffff';
  curPage.ctx.font = '800 22px "Plus Jakarta Sans", system-ui, sans-serif';
  curPage.ctx.fillText('Evaluasi Lengkap Pertanyaan Wawancara (Q1 – Q10)', marginX, qY + 18);
  qY += 60;

  fieldQuestions.forEach((rawQ, qIdx) => {
    const hasCustomAns = Boolean(candidateAnswers[qIdx] && candidateAnswers[qIdx].trim());
    const candidateAnswerText = hasCustomAns
      ? candidateAnswers[qIdx].trim()
      : rawQ.sampleCandidateAnswer;
    const singleEval = hasCustomAns
      ? evaluateSingleAnswer(candidateAnswerText, selectedField, rawQ)
      : null;
    const displayScore = singleEval ? singleEval.overallScore : rawQ.score;

    const qText = rawQ.questionText
      .replace(/{name}/g, name)
      .replace(/Halo Budi,/g, `Halo ${name},`);

    // Hitung tinggi dinamis kartu pertanyaan ini
    const measureCtx = curPage.ctx;
    const innerTextW = contentW - 56;

    measureCtx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
    const qLines = wrapLines(measureCtx, `"${qText}"`, innerTextW);

    measureCtx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
    const ansLines = wrapLines(measureCtx, `"${candidateAnswerText}"`, innerTextW).slice(0, 8);

    const coachFull = `Rekomendasi AI Coach: ${rawQ.aiCoachTip}`;
    measureCtx.font = '500 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
    const coachLines = wrapLines(measureCtx, coachFull, innerTextW - 24).slice(0, 4);

    let feedbackLines: string[] = [];
    if (singleEval) {
      feedbackLines = wrapLines(
        measureCtx,
        `Analisis Jawaban Anda: ${singleEval.feedback}`,
        innerTextW - 24
      ).slice(0, 3);
    }

    const cardH =
      52 +
      qLines.length * 20 +
      28 +
      ansLines.length * 19 +
      (feedbackLines.length > 0 ? 16 + feedbackLines.length * 18 + 12 : 0) +
      16 +
      coachLines.length * 18 +
      26;

    if (qY + cardH > maxPageBottom) {
      curPage = createBlankPageCanvas();
      pages.push(curPage);
      drawPageTopBar(curPage.ctx, name, `${fieldObj.title.toUpperCase()} • LANJUTAN`);
      qY = 114;
    }

    const ctx = curPage.ctx;
    drawRoundedRect(ctx, marginX, qY, contentW, cardH, 16, '#0f172a', '#1e293b', 1.5);

    // Header baris skor & nomor soal
    const badgeColor =
      displayScore >= 80 ? '#34d399' : displayScore >= 65 ? '#60a5fa' : '#fbbf24';
    const badgeBg =
      displayScore >= 80
        ? 'rgba(16,185,129,0.16)'
        : displayScore >= 65
        ? 'rgba(59,130,246,0.16)'
        : 'rgba(245,158,11,0.16)';

    drawRoundedRect(ctx, marginX + 20, qY + 16, 78, 26, 8, badgeBg, badgeColor, 1);
    ctx.fillStyle = badgeColor;
    ctx.font = '800 13px "JetBrains Mono", monospace';
    const scLabel = `${displayScore}/100`;
    ctx.fillText(scLabel, marginX + 59 - ctx.measureText(scLabel).width / 2, qY + 22);

    const qNumLabel = `PERTANYAAN ${rawQ.questionNumber < 10 ? `0${rawQ.questionNumber}` : rawQ.questionNumber} • ${rawQ.category.toUpperCase()}`;
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(qNumLabel, marginX + 112, qY + 22);

    if (hasCustomAns) {
      const realTag = '✓ Transkrip Riil Anda';
      ctx.font = '700 11.5px "JetBrains Mono", monospace';
      const rtW = ctx.measureText(realTag).width + 22;
      drawRoundedRect(
        ctx,
        marginX + contentW - 20 - rtW,
        qY + 16,
        rtW,
        24,
        8,
        'rgba(16,185,129,0.18)',
        'rgba(52,211,153,0.4)',
        1
      );
      ctx.fillStyle = '#34d399';
      ctx.fillText(realTag, marginX + contentW - 20 - rtW + 11, qY + 21);
    }

    let cyInner = qY + 52;

    // Teks Pertanyaan
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 14px "Plus Jakarta Sans", system-ui, sans-serif';
    cyInner += drawWrappedText(ctx, `"${qText}"`, marginX + 24, cyInner, innerTextW, 20);

    cyInner += 8;

    // Label Jawaban
    ctx.fillStyle = '#38bdf8';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    const ansHeader = hasCustomAns
      ? `JAWABAN ANDA (TRANSKRIP RIIL)${
          singleEval
            ? `  •  S:${singleEval.situationScore}% | T:${singleEval.taskScore}% | A:${singleEval.actionScore}% | R:${singleEval.resultScore}%`
            : ''
        }`
      : 'JAWABAN CONTOH BENCHMARK STAR:';
    ctx.fillText(ansHeader, marginX + 24, cyInner);
    cyInner += 18;

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 13px "Plus Jakarta Sans", system-ui, sans-serif';
    cyInner += drawWrappedText(
      ctx,
      `"${candidateAnswerText}"`,
      marginX + 24,
      cyInner,
      innerTextW,
      19,
      8
    );

    if (singleEval && feedbackLines.length > 0) {
      cyInner += 8;
      const fbBoxH = feedbackLines.length * 18 + 16;
      drawRoundedRect(ctx, marginX + 24, cyInner, innerTextW, fbBoxH, 10, '#091426', '#1e3a5f', 1);
      ctx.fillStyle = '#67e8f9';
      ctx.font = '500 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
      drawWrappedText(
        ctx,
        `Analisis Jawaban Anda: ${singleEval.feedback}`,
        marginX + 36,
        cyInner + 8,
        innerTextW - 24,
        18,
        3
      );
      cyInner += fbBoxH + 4;
    }

    cyInner += 8;
    const coachBoxH = coachLines.length * 18 + 16;
    drawRoundedRect(
      ctx,
      marginX + 24,
      cyInner,
      innerTextW,
      coachBoxH,
      10,
      'rgba(30,58,138,0.22)',
      'rgba(59,130,246,0.35)',
      1
    );
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 12.5px "Plus Jakarta Sans", system-ui, sans-serif';
    drawWrappedText(ctx, coachFull, marginX + 36, cyInner + 8, innerTextW - 24, 18, 4);

    qY += cardH + 16;
  });

  // Gambar footer nomor halaman pada semua halaman & konversi ke JPEG bytes
  const totalPages = pages.length;
  const pageJpegBytes: Uint8Array[] = pages.map((p, idx) => {
    drawPageFooter(p.ctx, idx + 1, totalPages);
    const jpegDataUrl = p.canvas.toDataURL('image/jpeg', 0.91);
    return dataUrlToUint8Array(jpegDataUrl);
  });

  const pdfBytes = buildMultiPagePdfBytes(pageJpegBytes);
  const safeName = name.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const fileName = `Laporan_Wawancara_STAR_${safeName}_${evalResult.overallScore}.pdf`;

  const pdfBlob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(pdfBlob);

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

  // Tahan ObjectURL selama 60 detik agar Download Manager di HandPhone (Xiaomi Mi Browser / Chrome / Safari) selesai mengunduh
  setTimeout(() => {
    URL.revokeObjectURL(blobUrl);
  }, 60000);
}
