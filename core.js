/**
 * core.js — Замороженное ядро Email Studio
 * - PureGifEncoder (GIF89a, LZW 7/8-бит, Disposal Method 2, 256-цветный квантователь, addCanvasFrame)
 * - Утилиты цвета и управления Blob-ресурсами (+ контроль лимита 100 КБ)
 * - Безопасный localStorage (try/catch + санитизация + откат в RAM для iframe Google Sites / Safari)
 * - Двойное копирование в буфер обмена (navigator.clipboard.writeText + execCommand fallback)
 * - debounce(fn, 300) и общие UI-хелперы
 */

export const STORAGE_KEY = 'cio_email_gif_gen_v42_state';
export const GIF_SIZE_WARN_BYTES = 100 * 1024; // 100 КБ

export const SEG_ACTIVE = 'bg-[#1D1F28] text-white shadow-sm';
export const SEG_INACTIVE = 'text-[#7D8194] hover:text-[#D4D7E3]';

/* =========================================================================
   1. GIF89a ENCODER & 15-BIT SATURATION-WEIGHTED 256-COLOR QUANTIZER
   ========================================================================= */

export function quantizeRgbaFrames(framesRgba, hasTransparency = false, maxColors = 256) {
  const usableSlots = Math.max(2, Math.min(256, maxColors)) - 1;
  const weights = new Float64Array(32768);
  const rSum = new Float64Array(32768);
  const gSum = new Float64Array(32768);
  const bSum = new Float64Array(32768);
  const counts = new Uint32Array(32768);

  const frameStep = framesRgba.length > 30 ? 2 : 1;
  for (let f = 0; f < framesRgba.length; f += frameStep) {
    const data = framesRgba[f];
    for (let p = 0; p < data.length; p += 4) {
      const a = data[p + 3];
      if (hasTransparency && a < 85) continue;
      const r = data[p];
      const g = data[p + 1];
      const b = data[p + 2];
      const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
      const w = 1 + sat * sat * 9;

      weights[key] += w;
      rSum[key] += r;
      gSum[key] += g;
      bSum[key] += b;
      counts[key]++;
    }
  }

  const activeBuckets = [];
  for (let k = 0; k < 32768; k++) {
    if (counts[k] > 0) {
      const c = counts[k];
      activeBuckets.push({
        key: k,
        weight: weights[k],
        rgb: [
          Math.round(rSum[k] / c),
          Math.round(gSum[k] / c),
          Math.round(bSum[k] / c)
        ]
      });
    }
  }

  activeBuckets.sort((a, b) => b.weight - a.weight);

  const totalSlots = usableSlots + 1;
  const palette = new Array(totalSlots);
  palette[0] = [0, 0, 0];
  const picked = [];

  const thresholds = [26 * 26, 14 * 14, 7 * 7, 0];
  const usedBucket = new Uint8Array(activeBuckets.length);

  for (let tIdx = 0; tIdx < thresholds.length && picked.length < usableSlots; tIdx++) {
    const minDistSq = thresholds[tIdx];
    for (let i = 0; i < activeBuckets.length && picked.length < usableSlots; i++) {
      if (usedBucket[i]) continue;
      const cand = activeBuckets[i].rgb;
      let tooClose = false;
      if (minDistSq > 0) {
        for (let j = 0; j < picked.length; j++) {
          const p = picked[j];
          const dr = cand[0] - p[0];
          const dg = cand[1] - p[1];
          const db = cand[2] - p[2];
          if (dr * dr + dg * dg + db * db < minDistSq) {
            tooClose = true;
            break;
          }
        }
      }
      if (!tooClose) {
        picked.push(cand);
        usedBucket[i] = 1;
      }
    }
  }

  for (let i = 0; i < usableSlots; i++) {
    palette[1 + i] = picked[i] || (picked[0] ? picked[0] : [255, 51, 36]);
  }

  const actualCount = Math.max(1, picked.length);
  const lut = new Uint8Array(32768);
  const lutReady = new Uint8Array(32768);

  const mapRgbToIndex = (r, g, b) => {
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (lutReady[key]) return lut[key];
    const cr = (r & 0xF8) | 4;
    const cg = (g & 0xF8) | 4;
    const cb = (b & 0xF8) | 4;
    let bestIdx = 1;
    let bestDist = 1e9;
    for (let i = 1; i <= actualCount; i++) {
      const p = palette[i];
      const dr = cr - p[0];
      const dg = cg - p[1];
      const db = cb - p[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
        if (d === 0) break;
      }
    }
    lut[key] = bestIdx;
    lutReady[key] = 1;
    return bestIdx;
  };

  return { palette, actualCount, mapRgbToIndex };
}

export class PureGifEncoder {
  constructor(width, height, paletteRGB = null, options = {}) {
    this.width = width;
    this.height = height;
    this.delayCs = options.delayCs || 5;
    this.transparent = Boolean(options.transparent);
    this.transparentIndex = typeof options.transparentIndex === 'number' ? options.transparentIndex : 0;
    this.colorDepth = options.colorDepth === 7 ? 7 : 8; // поддержка 7-бит (128 цв.) и 8-бит (256 цв.) LZW
    this.paletteSize = 1 << this.colorDepth;
    this.bytes = [];
    this._headerWritten = false;
    this._pendingRgbaFrames = [];
    this._directLut = null;
    this._directLutReady = null;
    this._paletteRGB = null;

    if (Array.isArray(paletteRGB) && paletteRGB.length > 0) {
      this._initPaletteAndHeader(paletteRGB);
    }
  }

  _initPaletteAndHeader(paletteRGB) {
    this._paletteRGB = paletteRGB;
    this.palette = new Uint8Array(this.paletteSize * 3);
    const count = Math.min(this.paletteSize, paletteRGB.length);
    for (let i = 0; i < count; i++) {
      this.palette[i * 3] = paletteRGB[i][0];
      this.palette[i * 3 + 1] = paletteRGB[i][1];
      this.palette[i * 3 + 2] = paletteRGB[i][2];
    }
    this._writeHeader();
    this._headerWritten = true;
  }

  _writeByte(b) {
    this.bytes.push(b & 0xFF);
  }

  _writeShort(v) {
    this.bytes.push(v & 0xFF, (v >> 8) & 0xFF);
  }

  _writeString(str) {
    for (let i = 0; i < str.length; i++) {
      this.bytes.push(str.charCodeAt(i));
    }
  }

  _writeHeader() {
    this._writeString('GIF89a');
    this._writeShort(this.width);
    this._writeShort(this.height);
    const gctPacked = 0x80 | ((this.colorDepth - 1) << 4) | (this.colorDepth - 1); // 0xF7 (8-бит) или 0xE6/0xF6 (7-бит)
    this._writeByte(this.colorDepth === 7 ? 0xF6 : gctPacked);
    this._writeByte(this.transparent ? this.transparentIndex : 0);
    this._writeByte(0);

    for (let i = 0; i < this.palette.length; i++) {
      this.bytes.push(this.palette[i]);
    }

    // Netscape 2.0 Infinite Loop Application Extension
    this._writeByte(0x21);
    this._writeByte(0xFF);
    this._writeByte(0x0B);
    this._writeString('NETSCAPE2.0');
    this._writeByte(0x03);
    this._writeByte(0x01);
    this._writeShort(0);
    this._writeByte(0x00);
  }

  _mapDirectRgb(r, g, b) {
    if (!this._directLut) {
      this._directLut = new Uint8Array(32768);
      this._directLutReady = new Uint8Array(32768);
    }
    const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
    if (this._directLutReady[key]) return this._directLut[key];

    const start = this.transparent ? 1 : 0;
    const maxIdx = Math.min(this.paletteSize, this._paletteRGB.length);
    let bestIdx = start;
    let bestDist = 1e9;

    for (let i = start; i < maxIdx; i++) {
      if (this.transparent && i === this.transparentIndex) continue;
      const p = this._paletteRGB[i];
      const dr = r - p[0];
      const dg = g - p[1];
      const db = b - p[2];
      const d = dr * dr + dg * dg + db * db;
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
        if (d === 0) break;
      }
    }

    this._directLut[key] = bestIdx;
    this._directLutReady[key] = 1;
    return bestIdx;
  }

  addFrame(indexedPixels, frameDelayCs = this.delayCs) {
    if (!this._headerWritten) {
      throw new Error('PureGifEncoder: для addFrame() передайте палитру в конструктор или используйте addCanvasFrame().');
    }

    this._writeByte(0x21);
    this._writeByte(0xF9);
    this._writeByte(0x04);

    // Disposal Method 2 (0x08) + Transparency Flag (0x01) = 0x09 для прозрачных кадров; 0x04 для непрозрачных
    const packed = this.transparent ? 0x09 : 0x04;
    this._writeByte(packed);
    this._writeShort(frameDelayCs);
    this._writeByte(this.transparent ? this.transparentIndex : 0);
    this._writeByte(0x00);

    this._writeByte(0x2C);
    this._writeShort(0);
    this._writeShort(0);
    this._writeShort(this.width);
    this._writeShort(this.height);
    this._writeByte(0x00);

    const minCodeSize = this.colorDepth;
    this._writeByte(minCodeSize);
    this._lzwEncode(indexedPixels, minCodeSize);
    this._writeByte(0x00);
  }

  /**
   * Универсальный захват кадра напрямую из Canvas 2D контекста или HTMLCanvasElement.
   * Поддерживает как заранее заданную палитру, так и автоматическую 256-цветную квантизацию при вызове finish().
   * @param {CanvasRenderingContext2D|HTMLCanvasElement} ctxOrCanvas
   * @param {number} [delayCs] — задержка кадра в сотых долях секунды (по умолчанию this.delayCs)
   * @param {Object} [options] — { matteHex, matteRgb, alphaThreshold = 85, sx = 0, sy = 0 }
   */
  addCanvasFrame(ctxOrCanvas, delayCs = this.delayCs, options = {}) {
    const ctx = (ctxOrCanvas && typeof ctxOrCanvas.getImageData === 'function')
      ? ctxOrCanvas
      : (ctxOrCanvas && typeof ctxOrCanvas.getContext === 'function'
        ? ctxOrCanvas.getContext('2d', { willReadFrequently: true })
        : null);

    if (!ctx) {
      throw new Error('PureGifEncoder.addCanvasFrame: ожидался CanvasRenderingContext2D или HTMLCanvasElement.');
    }

    const sx = options.sx || 0;
    const sy = options.sy || 0;
    const alphaThreshold = typeof options.alphaThreshold === 'number' ? options.alphaThreshold : 85;
    const matteRgb = options.matteRgb
      || (options.matteHex ? hexToRgb(options.matteHex) : null);

    const imgData = ctx.getImageData(sx, sy, this.width, this.height);
    const d = imgData.data;
    const pixelCount = this.width * this.height;
    const rgba = new Uint8Array(pixelCount * 4);

    for (let p = 0; p < d.length; p += 4) {
      const a = d[p + 3];
      if (this.transparent && a < alphaThreshold) {
        rgba[p + 3] = 0;
      } else if (matteRgb && a < 255) {
        const af = a / 255;
        rgba[p] = Math.round(d[p] * af + matteRgb[0] * (1 - af));
        rgba[p + 1] = Math.round(d[p + 1] * af + matteRgb[1] * (1 - af));
        rgba[p + 2] = Math.round(d[p + 2] * af + matteRgb[2] * (1 - af));
        rgba[p + 3] = 255;
      } else {
        rgba[p] = d[p];
        rgba[p + 1] = d[p + 1];
        rgba[p + 2] = d[p + 2];
        rgba[p + 3] = 255;
      }
    }

    if (this._headerWritten) {
      const indexed = new Uint8Array(pixelCount);
      for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
        if (this.transparent && rgba[p + 3] < alphaThreshold) {
          indexed[i] = this.transparentIndex;
        } else {
          indexed[i] = this._mapDirectRgb(rgba[p], rgba[p + 1], rgba[p + 2]);
        }
      }
      this.addFrame(indexed, delayCs);
    } else {
      this._pendingRgbaFrames.push({
        rgba,
        delayCs: typeof delayCs === 'number' ? delayCs : this.delayCs,
        alphaThreshold
      });
    }
  }

  _lzwEncode(pixels, minCodeSize) {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;

    const dictStride = 1 << minCodeSize;
    const dict = new Int32Array(4096 * dictStride);
    dict.fill(-1);

    let bitBuffer = 0;
    let bitCount = 0;
    const subBlock = [];

    const flushSubBlock = () => {
      if (subBlock.length > 0) {
        this._writeByte(subBlock.length);
        for (let i = 0; i < subBlock.length; i++) {
          this.bytes.push(subBlock[i]);
        }
        subBlock.length = 0;
      }
    };

    const emitCode = (code) => {
      bitBuffer |= (code << bitCount);
      bitCount += codeSize;
      while (bitCount >= 8) {
        subBlock.push(bitBuffer & 0xFF);
        if (subBlock.length === 255) flushSubBlock();
        bitBuffer >>= 8;
        bitCount -= 8;
      }
    };

    emitCode(clearCode);

    if (pixels.length === 0) {
      emitCode(eoiCode);
      if (bitCount > 0) subBlock.push(bitBuffer & 0xFF);
      flushSubBlock();
      return;
    }

    const mask = dictStride - 1;
    let prefix = pixels[0] & mask;

    for (let i = 1; i < pixels.length; i++) {
      const suffix = pixels[i] & mask;
      const key = (prefix << minCodeSize) | suffix;
      const found = dict[key];

      if (found !== -1) {
        prefix = found;
      } else {
        emitCode(prefix);
        if (nextCode < 4096) {
          dict[key] = nextCode;
          if (nextCode === (1 << codeSize) && codeSize < 12) {
            codeSize++;
          }
          nextCode++;
        } else {
          emitCode(clearCode);
          dict.fill(-1);
          codeSize = minCodeSize + 1;
          nextCode = eoiCode + 1;
        }
        prefix = suffix;
      }
    }

    emitCode(prefix);
    emitCode(eoiCode);

    if (bitCount > 0) {
      subBlock.push(bitBuffer & 0xFF);
    }
    flushSubBlock();
  }

  finish() {
    if (!this._headerWritten) {
      const rawFrames = this._pendingRgbaFrames.map(item => item.rgba);
      const { palette, mapRgbToIndex } = quantizeRgbaFrames(
        rawFrames,
        this.transparent,
        this.paletteSize
      );
      this._initPaletteAndHeader(palette);

      const pixelCount = this.width * this.height;
      const indexed = new Uint8Array(pixelCount);

      for (let f = 0; f < this._pendingRgbaFrames.length; f++) {
        const { rgba, delayCs, alphaThreshold } = this._pendingRgbaFrames[f];
        for (let i = 0, p = 0; i < pixelCount; i++, p += 4) {
          if (this.transparent && rgba[p + 3] < alphaThreshold) {
            indexed[i] = this.transparentIndex;
          } else {
            indexed[i] = mapRgbToIndex(rgba[p], rgba[p + 1], rgba[p + 2]);
          }
        }
        this.addFrame(indexed, delayCs);
      }
      this._pendingRgbaFrames.length = 0;
    }

    this._writeByte(0x3B);
    return new Uint8Array(this.bytes);
  }
}

export function encodeRgbaFramesToGif(framesRgba, width, height, delayCs, hasTransparency = false) {
  const { palette, mapRgbToIndex } = quantizeRgbaFrames(framesRgba, hasTransparency, 256);
  const encoder = new PureGifEncoder(width, height, palette, {
    delayCs,
    transparent: hasTransparency,
    transparentIndex: 0
  });

  const indexed = new Uint8Array(width * height);
  for (let f = 0; f < framesRgba.length; f++) {
    const data = framesRgba[f];
    for (let i = 0, p = 0; i < width * height; i++, p += 4) {
      if (hasTransparency && data[p + 3] < 85) {
        indexed[i] = 0;
      } else {
        indexed[i] = mapRgbToIndex(data[p], data[p + 1], data[p + 2]);
      }
    }
    encoder.addFrame(indexed, delayCs);
  }

  return encoder.finish();
}

/* =========================================================================
   2. COLOR & PALETTE UTILITIES
   ========================================================================= */

export function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0
    ];
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return [255, 51, 36];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(rgb) {
  const toHex = (c) => Math.max(0, Math.min(255, Math.round(c || 0))).toString(16).padStart(2, '0');
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`.toUpperCase();
}

export function rgbToCss(rgb) {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function rgbaString(rgb, alpha) {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

export function clamp(v, min, max) {
  return v < min ? min : (v > max ? max : v);
}

export function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerpColor(c1, c2, t) {
  const ct = clamp01(t);
  return [
    Math.round(lerp(c1[0], c2[0], ct)),
    Math.round(lerp(c1[1], c2[1], ct)),
    Math.round(lerp(c1[2], c2[2], ct))
  ];
}

export function deriveUnifiedBarColors(baseHex) {
  const baseRgb = hexToRgb(baseHex);
  const isWarm = baseRgb[0] >= baseRgb[2] && baseRgb[0] > 140;
  const deepRgb = lerpColor(baseRgb, [14, 10, 22], 0.44);
  const warmShiftTarget = isWarm ? [255, 212, 128] : [225, 245, 255];
  const midGlowRgb = lerpColor(baseRgb, warmShiftTarget, 0.48);
  const softPeakRgb = lerpColor(midGlowRgb, [255, 248, 232], 0.44);
  return { baseRgb, deepRgb, midGlowRgb, softPeakRgb, isWarm };
}

export function buildGradientPalette(stops) {
  const palette = [[0, 0, 0]];
  for (let i = 1; i < 256; i++) {
    const t = (i - 1) / 254;
    let c = stops[stops.length - 1].rgb;
    for (let s = 0; s < stops.length - 1; s++) {
      const s0 = stops[s];
      const s1 = stops[s + 1];
      if (t >= s0.pos && t <= s1.pos) {
        const localT = (t - s0.pos) / Math.max(0.0001, s1.pos - s0.pos);
        c = lerpColor(s0.rgb, s1.rgb, localT);
        break;
      }
    }
    palette.push(c);
  }
  return palette;
}

/* =========================================================================
   3. BLOB ASSET MANAGER & >100 KB WEIGHT PROTECTION
   ========================================================================= */

const activeBlobUrls = {};

export function uint8ToBase64DataUrl(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, sub);
  }
  return 'data:image/gif;base64,' + btoa(binary);
}

export function bytesToKb(byteLength) {
  return (byteLength / 1024).toFixed(1) + ' КБ';
}

export function createManagedGifAsset(bytes, filename, dims, bucket = 'default') {
  if (!activeBlobUrls[bucket]) {
    activeBlobUrls[bucket] = [];
  }
  const dataUrl = uint8ToBase64DataUrl(bytes);
  const blob = new Blob([bytes], { type: 'image/gif' });
  const blobUrl = URL.createObjectURL(blob);
  activeBlobUrls[bucket].push(blobUrl);

  const byteLength = bytes.byteLength;
  const isOverLimit = byteLength > GIF_SIZE_WARN_BYTES;

  return {
    dataUrl,
    blobUrl,
    size: bytesToKb(byteLength),
    byteLength,
    isOverLimit,
    dims,
    filename
  };
}

export function clearManagedBlobs(bucket = 'default') {
  const list = activeBlobUrls[bucket];
  if (!list) return;
  while (list.length > 0) {
    try {
      URL.revokeObjectURL(list.pop());
    } catch (e) {}
  }
}

export function formatAssetSizeHtml(asset) {
  if (!asset) return '';
  const safeSize = escapeHtmlText(asset.size);
  if (asset.isOverLimit) {
    return `<span class="text-[#F59E0B] font-medium" title="Вес GIF превышает рекомендуемые 100 КБ для email-рассылок">${safeSize} (&gt;100 КБ)</span>`;
  }
  return safeSize;
}

export function updateAssetSummary(descEl, assetsList) {
  if (!descEl) return;
  const valid = (assetsList || []).filter(Boolean);
  if (valid.length === 0) {
    descEl.textContent = '';
    return;
  }
  const countWord = valid.length === 1 ? '1 файл' : `${valid.length} файла`;
  const sizesText = valid.map(a => a.size).join(' + ');
  const anyOver = valid.some(a => a.isOverLimit);

  if (anyOver) {
    descEl.className = 'text-[11px] text-[#F59E0B] mono font-medium';
    descEl.textContent = `${countWord} • ${sizesText} • >100 КБ`;
    descEl.title = 'Один или несколько GIF весят больше рекомендуемых 100 КБ';
  } else {
    descEl.className = 'text-[11px] text-[#6C7082] mono';
    descEl.textContent = `${countWord} • ${sizesText}`;
    descEl.removeAttribute('title');
  }
}

/* =========================================================================
   4. SAFE LOCALSTORAGE (TRY/CATCH + RAM FALLBACK + SANITIZATION)
   ========================================================================= */

const ramStorage = new Map();

export function safeStorageGet(key) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const val = window.localStorage.getItem(key);
      if (val !== null) {
        ramStorage.set(key, val);
        return val;
      }
    }
  } catch (e) {}
  return ramStorage.has(key) ? ramStorage.get(key) : null;
}

export function safeStorageSet(key, value) {
  const strVal = String(value);
  ramStorage.set(key, strVal);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, strVal);
    }
  } catch (e) {}
}

export function safeStorageRemove(key) {
  ramStorage.delete(key);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch (e) {}
}

export function loadJsonState(key = STORAGE_KEY, fallback = null) {
  const raw = safeStorageGet(key);
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch (e) {}
  return fallback;
}

export function saveJsonState(key, dataObj) {
  try {
    safeStorageSet(key, JSON.stringify(dataObj));
  } catch (e) {}
}

export function readSectionState(sectionKey, fallback = null) {
  const root = loadJsonState(STORAGE_KEY, null);
  if (!root || !(sectionKey in root)) return fallback;
  return root[sectionKey];
}

export function writeSectionState(sectionKey, sectionData) {
  const root = loadJsonState(STORAGE_KEY, {}) || {};
  root[sectionKey] = sectionData;
  saveJsonState(STORAGE_KEY, root);
}

export function sanitizeHex(val, fallback = '#FFFFFF') {
  const str = String(val || '').trim();
  const withHash = str.startsWith('#') ? str : `#${str}`;
  if (/^#[0-9A-Fa-f]{6}$/.test(withHash)) {
    return withHash.toUpperCase();
  }
  return fallback.toUpperCase();
}

export function sanitizeInt(val, min, max, fallback = 0) {
  const parsed = parseInt(val, 10);
  if (Number.isNaN(parsed)) return fallback;
  return clamp(parsed, min, max);
}

export function sanitizeEnum(val, allowedValues, fallback) {
  return Array.isArray(allowedValues) && allowedValues.includes(val) ? val : fallback;
}

export function sanitizeStr(val, maxLen = 32, fallback = '') {
  if (typeof val !== 'string') return fallback;
  return val.replace(/[\u0000-\u001F\u007F]/g, '').slice(0, maxLen);
}

export function sanitizeUrl(val, maxLen = 512) {
  if (typeof val !== 'string') return '';
  const cleaned = val.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
  if (/^(javascript|vbscript|data:text\/html):/i.test(cleaned)) {
    return '';
  }
  return cleaned;
}

/* =========================================================================
   5. CLIPBOARD (CLIPBOARD API + TEXTAREA EXECCOMMAND FALLBACK) & DEBOUNCE
   ========================================================================= */

function fallbackExecCommandCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.top = '0';
  ta.style.left = '-9999px';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, ta.value.length);

  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (e) {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

export async function copyTextToClipboard(code, labelEl = null) {
  const str = String(code || '');
  let copied = false;

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(str);
      copied = true;
    } catch (e) {
      copied = false;
    }
  }

  if (!copied) {
    copied = fallbackExecCommandCopy(str);
  }

  if (labelEl) {
    const orig = labelEl.dataset.origLabel || labelEl.textContent;
    labelEl.dataset.origLabel = orig;
    labelEl.textContent = copied ? 'Скопировано' : 'Не удалось';
    clearTimeout(labelEl._copyTimer);
    labelEl._copyTimer = setTimeout(() => {
      labelEl.textContent = orig;
    }, 1800);
  }

  return copied;
}

export function debounce(fn, delay = 300) {
  let timer = null;
  let lastArgs = null;
  let lastThis = null;

  const debounced = function (...args) {
    lastArgs = args;
    lastThis = this;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      const a = lastArgs;
      const ctx = lastThis;
      lastArgs = null;
      lastThis = null;
      fn.apply(ctx, a);
    }, delay);
  };

  debounced.cancel = () => {
    clearTimeout(timer);
    timer = null;
    lastArgs = null;
    lastThis = null;
  };

  debounced.flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
      const a = lastArgs;
      const ctx = lastThis;
      lastArgs = null;
      lastThis = null;
      fn.apply(ctx, a);
    }
  };

  return debounced;
}

/* =========================================================================
   6. HTML STRING HELPERS, URL_GIF GUARD & SHARED UI CONTROLS
   ========================================================================= */

export function escapeHtmlText(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function indentBlock(text, spaces) {
  const pad = ' '.repeat(spaces);
  return String(text || '')
    .split('\n')
    .map(line => (line.trim().length ? pad + line : line))
    .join('\n');
}

export function hasPlaceholderUrls(htmlCode) {
  return /URL_GIF_[A-Z0-9_]+/.test(String(htmlCode || ''));
}

export function syncCopyUrlWarning(htmlCode, warningEl) {
  if (!warningEl) return;
  const hasPlaceholders = hasPlaceholderUrls(htmlCode);
  warningEl.classList.toggle('hidden', !hasPlaceholders);
  warningEl.classList.toggle('inline-flex', hasPlaceholders);
}

export function formatHtmlForInbox(htmlCode) {
  const minified = String(htmlCode || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ')
    .replace(/>\s+</g, '><')
    .replace(/<style>\s+/g, '<style>')
    .replace(/\s+<\/style>/g, '</style>')
    .trim();
  return JSON.stringify(minified).slice(1, -1);
}

export function syncCodePreWrapping(codeEl, isInbox) {
  const preEl = codeEl && codeEl.parentElement;
  if (!preEl) return;
  preEl.classList.toggle('whitespace-pre-wrap', Boolean(isInbox));
  preEl.classList.toggle('break-all', Boolean(isInbox));
}

export function setRenderStatus(text) {
  const badgeEl = document.getElementById('renderStatusBadge');
  if (badgeEl) badgeEl.textContent = text;
}

export function syncSegmentedGroup(selector, attr, currentVal, baseCls) {
  document.querySelectorAll(selector).forEach(btn => {
    const match = String(btn.getAttribute(attr)) === String(currentVal);
    btn.className = `${baseCls} ${match ? SEG_ACTIVE : SEG_INACTIVE}`;
  });
}

export function highlightBgGroup(selector, attrName, activeHex) {
  const upper = String(activeHex || '').toUpperCase();
  const clsName = selector.startsWith('.') ? selector.slice(1) : selector;
  document.querySelectorAll(selector).forEach(btn => {
    const isMatch = String(btn.getAttribute(attrName) || '').toUpperCase() === upper;
    btn.className = isMatch
      ? `${clsName} px-2 py-1 rounded-md text-[11px] mono border border-[#2F3342] bg-[#1C1E28] text-white cursor-pointer`
      : `${clsName} px-2 py-1 rounded-md text-[11px] mono border border-[#1B1D26] bg-[#090A0D] text-[#7D8194] hover:text-white cursor-pointer`;
  });
}

export function activatePresetChip(groupSelector, clickedBtn) {
  const clsName = groupSelector.startsWith('.') ? groupSelector.slice(1) : groupSelector;
  document.querySelectorAll(groupSelector).forEach(btn => {
    if (btn === clickedBtn) {
      btn.className = `${clsName} inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#2A2D3A] bg-[#161821] text-white transition cursor-pointer`;
    } else {
      btn.className = `${clsName} inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[#1C1E26] bg-[#101116] text-[#9CA0B0] hover:text-white transition cursor-pointer`;
    }
  });
}

export function bindColorPair(pickerId, hexId, targetState, stateKey, onUpdate) {
  const picker = document.getElementById(pickerId);
  const hexInp = document.getElementById(hexId);
  if (!picker || !hexInp) return;

  picker.addEventListener('input', (e) => {
    const val = e.target.value.toUpperCase();
    hexInp.value = val;
    targetState[stateKey] = val;
    onUpdate();
  });

  hexInp.addEventListener('input', (e) => {
    let val = e.target.value.trim();
    if (!val.startsWith('#')) val = '#' + val;
    if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
      const upper = val.toUpperCase();
      picker.value = upper;
      targetState[stateKey] = upper;
      onUpdate();
    }
  });
}
