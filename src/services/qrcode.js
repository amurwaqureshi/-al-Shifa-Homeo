// ============================================================================
// ZERO-DEPENDENCY OFFLINE QR CODE GENERATOR (ISO/IEC 18004, BYTE MODE, ECC-L)
// Supports Versions 1–6 (up to 134 UTF-8 bytes — ideal for clinic portal URLs).
// Renders crisp SVG path data with 0 external requests.
// ============================================================================

const VERSION_SPECS = [
  null,
  { size: 21, dataCodewords: 19, ecCodewords: 7, align: [] },
  { size: 25, dataCodewords: 34, ecCodewords: 10, align: [6, 18] },
  { size: 29, dataCodewords: 55, ecCodewords: 15, align: [6, 22] },
  { size: 33, dataCodewords: 80, ecCodewords: 20, align: [6, 26] },
  { size: 37, dataCodewords: 108, ecCodewords: 26, align: [6, 30] },
  { size: 41, dataCodewords: 136, ecCodewords: 18, blocks: 2, align: [6, 34] }
];

// GF(256) log/exp tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    for (let j = 0; j < ecCount - 1; j++) res[j] = res[j + 1];
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return Array.from(res);
}

function encodeBytes(text) {
  if (typeof TextEncoder !== 'undefined') {
    return Array.from(new TextEncoder().encode(text));
  }
  const out = [];
  for (let i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 0xff);
  return out;
}

export function generateQrSvgData(text) {
  const bytes = encodeBytes(String(text || ''));
  let version = 1;
  while (version <= 5 && bytes.length + 2 > VERSION_SPECS[version].dataCodewords) {
    version++;
  }
  const spec = VERSION_SPECS[version];
  if (!spec || bytes.length + 2 > spec.dataCodewords) return null;

  // Build bitstream: mode (0100) + length (8 bits) + data + terminator + pad bytes
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  bytes.forEach(b => pushBits(b, 8));
  const maxBits = spec.dataCodewords * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    codewords.push(b);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (codewords.length < spec.dataCodewords) {
    codewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  const numBlocks = spec.blocks || 1;
  const dataBlocks = [];
  const ecBlocks = [];
  const blockSize = Math.floor(codewords.length / numBlocks);
  let offset = 0;
  for (let b = 0; b < numBlocks; b++) {
    const len = b === numBlocks - 1 ? codewords.length - offset : blockSize;
    const slice = codewords.slice(offset, offset + len);
    offset += len;
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEc(slice, spec.ecCodewords));
  }

  const allCodewords = [];
  const maxDataLen = Math.max(...dataBlocks.map(b => b.length));
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i < dataBlocks[b].length) allCodewords.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.ecCodewords; i++) {
    for (let b = 0; b < numBlocks; b++) {
      if (i < ecBlocks[b].length) allCodewords.push(ecBlocks[b][i]);
    }
  }
  const allBits = [];
  allCodewords.forEach(cw => {
    for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1);
  });

  const size = spec.size;
  const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setModule = (r, c, val, fn = true) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    grid[r][c] = val ? 1 : 0;
    if (fn) isFunc[r][c] = 1;
  };

  // Finder patterns + separators
  const placeFinder = (row, col) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        setModule(rr, cc, inside && (onBorder || inCenter), true);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setModule(6, i, i % 2 === 0, true);
    setModule(i, 6, i % 2 === 0, true);
  }

  // Alignment patterns (Version >= 2)
  if (spec.align.length >= 2) {
    const pos = spec.align[1];
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        setModule(pos + r, pos + c, dark, true);
      }
    }
  }

  // Dark module & reserve format info areas
  setModule(size - 8, 8, 1, true);
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
  }
  for (let i = size - 8; i < size; i++) {
    isFunc[8][i] = 1;
    isFunc[i][8] = 1;
  }

  // Place data bits in upward/downward zigzag with Mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (isFunc[r][c]) continue;
        const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
        const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit;
        grid[r][c] = masked;
      }
    }
    upward = !upward;
  }

  // Format info for ECC-L (01) + Mask 0 (000) -> 15-bit BCH + XOR 0x5412 = 0x77c4 (111011111000100)
  const formatBits = 0b111011111000100;
  const fBit = idx => (formatBits >> (14 - idx)) & 1;

  for (let i = 0; i <= 5; i++) grid[8][i] = fBit(i);
  grid[8][7] = fBit(6);
  grid[8][8] = fBit(7);
  grid[7][8] = fBit(8);
  for (let i = 9; i < 15; i++) grid[14 - i][8] = fBit(i);

  for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = fBit(i);
  for (let i = 7; i < 15; i++) grid[8][size - 15 + i] = fBit(i);

  // Build compact SVG path (1 unit per module, quiet zone = 2)
  const quiet = 2;
  const viewSize = size + quiet * 2;
  const parts = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === 1) {
        parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }
  return { viewSize, pathD: parts.join('') };
}

export function generateQrDataUrl(text, size = 200) {
  try {
    const res = generateQrSvgData(text);
    if (!res || !res.viewSize || !res.pathD) return '';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${res.viewSize} ${res.viewSize}" width="${size}" height="${size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><path d="${res.pathD}" fill="#0f172a"/></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  } catch {
    return '';
  }
}
