// Utilitas Speech-to-Text Real-Time Ultra-Peka untuk Browser HandPhone (Android & iOS) & Desktop
// Menangani:
// 1. Penggabungan interimResults + finalResults secara live kata demi kata (0% kata terbuang)
// 2. Deduplikasi otomatis bug kumulatif webkitSpeechRecognition di Android Chrome (continuous: true)
// 3. Pemilihan alternatif transkrip terbaik (maxAlternatives) agar suara pelan di HP tetap tertangkap
// 4. Streamer progresif kata demi kata agar teks mengalir mulus secara live saat user berbicara

export const isHandPhoneBrowser = (): boolean => {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || navigator.vendor || (window as any).opera || '';
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|MiuiBrowser|SamsungBrowser/i.test(ua);
  const isCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isSmallScreen =
    typeof window.screen !== 'undefined' &&
    Math.min(window.screen.width || 9999, window.screen.height || 9999) <= 900;
  const hasTouch =
    'ontouchstart' in window || Boolean(navigator.maxTouchPoints && navigator.maxTouchPoints > 1);
  return Boolean(isMobileUA || (hasTouch && (isCoarsePointer || isSmallScreen)));
};

export const getSpeechRecognitionCtor = (): any | null => {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
};

const normalizeWord = (word: string): string =>
  word
    .toLowerCase()
    .replace(/^[.,!?;:'"()[\]{}\-–—]+|[.,!?;:'"()[\]{}\-–—]+$/g, '')
    .trim();

const toNormalizedWords = (text: string): string[] =>
  text
    .trim()
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

// Daftar kata ulang Bahasa Indonesia umum yang valid bila diucapkan berurutan
const INDONESIAN_REDUPLICATED_WORDS = new Set([
  'rata',
  'hati',
  'masing',
  'tiba',
  'pelan',
  'sama',
  'kadang',
  'terus',
  'benar',
  'baik',
  'cepat',
  'lama',
  'kecil',
  'besar',
  'satu',
  'dua',
  'pagi',
  'malam',
  'hari',
  'jalan',
  'lihat',
  'pikir',
  'kira',
  'ragu',
  'sia',
  'pura',
]);

/**
 * Menggabungkan dua potongan transkrip tanpa menduplikasi kalimat pada Android Chrome
 * (di mana event.results[i+1] sering mengulang isi event.results[i] secara kumulatif),
 * sekaligus tetap menampilkan seluruh kata interim terbaru secara live.
 */
export const mergeSmartSpeechSegments = (prevText: string, nextSegment: string): string => {
  const prev = prevText.replace(/\s+/g, ' ').trim();
  const next = nextSegment.replace(/\s+/g, ' ').trim();

  if (!prev) return next;
  if (!next) return prev;

  const prevRawWords = prev.split(/\s+/);
  const nextRawWords = next.split(/\s+/);
  const prevNorm = prevRawWords.map(normalizeWord);
  const nextNorm = nextRawWords.map(normalizeWord);

  if (prevNorm.length === 0) return next;
  if (nextNorm.length === 0) return prev;

  // Kasus 1 (Android Chrome Cumulative Mode):
  // next diawali seluruh kata dari prev (contoh: prev="saya bekerja", next="saya bekerja di gudang")
  if (nextNorm.length >= prevNorm.length) {
    let nextStartsWithAllPrev = true;
    for (let i = 0; i < prevNorm.length; i++) {
      if (prevNorm[i] !== nextNorm[i]) {
        nextStartsWithAllPrev = false;
        break;
      }
    }
    if (nextStartsWithAllPrev) {
      // Jika sama persis 1 kata dan bukan echo sesi, cegah duplikasi tunggal seperti "Halo" -> "Halo"
      return next;
    }
  }

  // Kasus 2: Echo mundur pada Android (next lebih pendek namun merupakan prefix identik dari akhir/awal sesi yang baru saja masuk)
  if (
    prevNorm.length > nextNorm.length &&
    nextNorm.length >= 2 &&
    nextNorm.every((w, i) => prevNorm[prevNorm.length - nextNorm.length + i] === w)
  ) {
    return prev;
  }

  // Kasus 3: Echo 1 kata identik bukan kata ulang Bahasa Indonesia pada batas segmen
  if (
    prevNorm.length === 1 &&
    nextNorm.length === 1 &&
    prevNorm[0] === nextNorm[0] &&
    !INDONESIAN_REDUPLICATED_WORDS.has(prevNorm[0])
  ) {
    return prev;
  }

  // Kasus 4: Overlap beberapa kata di ujung prev dan awal next (>= 2 kata)
  // Contoh: prev="waktu itu saya mengelola stok", next="mengelola stok barang masuk"
  const maxOverlap = Math.min(prevNorm.length, nextNorm.length, 16);
  for (let k = maxOverlap; k >= 2; k--) {
    let matches = true;
    for (let j = 0; j < k; j++) {
      if (prevNorm[prevNorm.length - k + j] !== nextNorm[j]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      const remainder = nextRawWords.slice(k).join(' ');
      return remainder ? `${prev} ${remainder}` : prev;
    }
  }

  return `${prev} ${next}`;
};

/**
 * Memilih alternatif transkrip terbaik dari SpeechRecognitionResult
 * agar suara pelan/bisikan di HandPhone tetap tertangkap meskipun alternatif ke-0 kosong.
 */
export const pickBestTranscriptAlternative = (resultItem: any): string => {
  if (!resultItem) return '';
  const primary = (resultItem[0]?.transcript || '').trim();
  if (primary) return primary;

  const len = typeof resultItem.length === 'number' ? resultItem.length : 0;
  for (let a = 1; a < len; a++) {
    const alt = (resultItem[a]?.transcript || '').trim();
    if (alt) return alt;
  }
  return '';
};

export interface LiveSessionTranscript {
  sessionFullText: string;
  sessionFinalText: string;
  liveInterimText: string;
}

/**
 * Mengekstrak teks penuh (final + interim live) dari event.results tanpa membuang interim di HandPhone.
 */
export const extractLiveSessionTranscript = (results: any): LiveSessionTranscript => {
  if (!results || typeof results.length !== 'number') {
    return { sessionFullText: '', sessionFinalText: '', liveInterimText: '' };
  }

  let mergedAll = '';
  let mergedFinal = '';
  let mergedInterim = '';

  for (let i = 0; i < results.length; i++) {
    const res = results[i];
    const piece = pickBestTranscriptAlternative(res);
    if (!piece) continue;

    mergedAll = mergeSmartSpeechSegments(mergedAll, piece);
    if (res.isFinal) {
      mergedFinal = mergeSmartSpeechSegments(mergedFinal, piece);
    } else {
      mergedInterim = mergeSmartSpeechSegments(mergedInterim, piece);
    }
  }

  // Jika di Android Chrome mergedInterim bersifat kumulatif (mengandung mergedFinal di depannya),
  // ambil hanya ekor kata baru yang sedang diucapkan secara live untuk highlight kata aktif
  let cleanInterimTail = mergedInterim;
  if (mergedFinal && mergedInterim) {
    const finalWords = toNormalizedWords(mergedFinal);
    const interimRaw = mergedInterim.trim().split(/\s+/);
    const interimNorm = interimRaw.map(normalizeWord);
    if (
      interimNorm.length >= finalWords.length &&
      finalWords.every((w, idx) => interimNorm[idx] === w)
    ) {
      cleanInterimTail = interimRaw.slice(finalWords.length).join(' ').trim();
    }
  }

  return {
    sessionFullText: mergedAll.trim(),
    sessionFinalText: mergedFinal.trim(),
    liveInterimText: cleanInterimTail.trim(),
  };
};

/**
 * Streamer kata demi kata secara live:
 * - Jika bertambah 1 kata atau koreksi suku kata: langsung tampil 0ms (instan).
 * - Jika engine STT di HP mengirimkan paket 2-6 kata sekaligus: mengalirkan kata demi kata
 *   setiap 30ms agar user melihat setiap kata muncul berurutan secara live saat berbicara.
 */
export class WordByWordLiveStreamer {
  private displayedText = '';
  private targetText = '';
  private timerId: ReturnType<typeof setInterval> | null = null;
  private onDisplayUpdate: (text: string, isStreamingWords: boolean) => void;
  private stepMs: number;

  constructor(
    onDisplayUpdate: (text: string, isStreamingWords: boolean) => void,
    stepMs = 30
  ) {
    this.onDisplayUpdate = onDisplayUpdate;
    this.stepMs = stepMs;
  }

  public reset(initialText = ''): void {
    this.stopTimer();
    this.displayedText = initialText;
    this.targetText = initialText;
  }

  public pushTarget(nextText: string): void {
    const cleanNext = nextText.replace(/\s+/g, ' ').trim();
    this.targetText = cleanNext;

    if (!cleanNext) {
      this.stopTimer();
      this.displayedText = '';
      this.onDisplayUpdate('', false);
      return;
    }

    const curWords = this.displayedText ? this.displayedText.split(/\s+/) : [];
    const nextWords = cleanNext.split(/\s+/);

    // Jika hanya 1 kata baru atau revisi kata terakhir (misal "ber" -> "bertanggung"), update instan 0ms!
    const delta = nextWords.length - curWords.length;
    if (delta <= 1) {
      this.stopTimer();
      this.displayedText = cleanNext;
      this.onDisplayUpdate(cleanNext, false);
      return;
    }

    // Cek apakah prefix kata sebelumnya masih sejalan (kecuali kata terakhir yang mungkin direvisi dari interim)
    const checkLen = Math.max(0, curWords.length - 1);
    let prefixAligned = true;
    for (let i = 0; i < checkLen; i++) {
      if (normalizeWord(curWords[i]) !== normalizeWord(nextWords[i])) {
        prefixAligned = false;
        break;
      }
    }

    if (!prefixAligned) {
      this.stopTimer();
      this.displayedText = cleanNext;
      this.onDisplayUpdate(cleanNext, false);
      return;
    }

    // Majukan langsung 1 kata pertama pada tick ini (0ms), lalu alirkan sisanya tiap 30ms kata demi kata
    const nextCount = Math.min(nextWords.length, curWords.length + 1);
    this.displayedText = nextWords.slice(0, nextCount).join(' ');
    this.onDisplayUpdate(this.displayedText, nextCount < nextWords.length);

    if (nextCount < nextWords.length && !this.timerId) {
      this.timerId = setInterval(() => {
        const targetWords = this.targetText ? this.targetText.split(/\s+/) : [];
        const shownWords = this.displayedText ? this.displayedText.split(/\s+/) : [];

        if (shownWords.length >= targetWords.length) {
          this.displayedText = this.targetText;
          this.stopTimer();
          this.onDisplayUpdate(this.displayedText, false);
          return;
        }

        const stepCount = Math.min(targetWords.length, shownWords.length + 1);
        this.displayedText = targetWords.slice(0, stepCount).join(' ');
        const stillMore = stepCount < targetWords.length;
        if (!stillMore) {
          this.stopTimer();
        }
        this.onDisplayUpdate(this.displayedText, stillMore);
      }, this.stepMs);
    }
  }

  public flushImmediate(): string {
    this.stopTimer();
    this.displayedText = this.targetText;
    this.onDisplayUpdate(this.displayedText, false);
    return this.displayedText;
  }

  public destroy(): void {
    this.stopTimer();
  }

  private stopTimer(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }
}
