import * as THREE from "three";

export interface DisposableResource {
  dispose(): void;
}

export class DisposableRegistry {
  private readonly resources = new Set<DisposableResource>();
  private trackedTextures = 0;

  public track<T extends DisposableResource>(resource: T): T {
    if (!this.resources.has(resource)) {
      this.resources.add(resource);
      if (resource instanceof THREE.Texture) {
        this.trackedTextures += 1;
      }
    }
    return resource;
  }

  public trackMany(items: readonly DisposableResource[]): void {
    for (const item of items) {
      this.track(item);
    }
  }

  public get count(): number {
    return this.resources.size;
  }

  public get textureCount(): number {
    return this.trackedTextures;
  }

  public disposeAll(): void {
    for (const res of this.resources) {
      res.dispose();
    }
    this.resources.clear();
    this.trackedTextures = 0;
  }
}

export interface PbrTextureStack {
  readonly id: string;
  readonly size: number;
  readonly map: THREE.DataTexture;
  readonly normalMap: THREE.DataTexture;
  readonly roughnessMap: THREE.DataTexture;
  readonly metalnessMap?: THREE.DataTexture;
  readonly emissiveMap?: THREE.DataTexture;
  setRepeat(rx: number, ry: number): PbrTextureStack;
  dispose(): void;
}

export interface PbrGeneratorOptions {
  readonly size?: 128 | 256 | 512;
  readonly seed?: number;
  readonly repeatX?: number;
  readonly repeatY?: number;
  readonly normalStrength?: number;
  readonly registry?: DisposableRegistry;
}

export type BrushedMetalPreset =
  | "burnished-copper"
  | "fluted-bronze"
  | "brushed-titanium"
  | "smoked-amethyst-obsidian";

function hash2DPeriodic(ix: number, iy: number, period: number, seed: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967295;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function valueNoisePeriodic(u: number, v: number, freq: number, seed: number): number {
  const period = Math.max(1, Math.round(freq));
  const fx = u * period;
  const fy = v * period;
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const tx = fade(fx - x0);
  const ty = fade(fy - y0);

  const v00 = hash2DPeriodic(x0, y0, period, seed);
  const v10 = hash2DPeriodic(x0 + 1, y0, period, seed);
  const v01 = hash2DPeriodic(x0, y0 + 1, period, seed);
  const v11 = hash2DPeriodic(x0 + 1, y0 + 1, period, seed);

  const nx0 = v00 + (v10 - v00) * tx;
  const nx1 = v01 + (v11 - v01) * tx;
  return nx0 + (nx1 - nx0) * ty;
}

function fbmPeriodic(
  u: number,
  v: number,
  baseFreq: number,
  octaves: number,
  seed: number,
  gain = 0.5
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoisePeriodic(u, v, freq, seed + i * 97);
    norm += amp;
    freq *= 2;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

function worleyPeriodic(
  u: number,
  v: number,
  cells: number,
  seed: number
): { f1: number; f2MinusF1: number; cellId: number } {
  const period = Math.max(1, Math.round(cells));
  const fx = u * period;
  const fy = v * period;
  const cx = Math.floor(fx);
  const cy = Math.floor(fy);

  let d1 = 9.0;
  let d2 = 9.0;
  let bestId = 0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const gx = cx + ox;
      const gy = cy + oy;
      const jx = hash2DPeriodic(gx, gy, period, seed + 17);
      const jy = hash2DPeriodic(gx, gy, period, seed + 53);
      const dist = Math.hypot(gx + jx - fx, gy + jy - fy);
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
        bestId = hash2DPeriodic(gx, gy, period, seed + 131);
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }
  return { f1: Math.min(1, d1), f2MinusF1: Math.min(1, d2 - d1), cellId: bestId };
}

function clampByte(v: number): number {
  const n = Math.round(v * 255);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createRgbaBuffer(size: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array(new ArrayBuffer(size * size * 4));
}

function buildNormalBufferFromHeight(
  height: Float32Array,
  size: number,
  strength: number
): Uint8Array<ArrayBuffer> {
  // Rule 2: Cap normalStrength <= 0.65 so micro-normals never create harsh moire or zebra banding
  const cappedStrength = Math.min(0.65, Math.max(0.08, strength));
  const out = createRgbaBuffer(size);
  const mask = size - 1;
  const isPow2 = (size & mask) === 0;
  const sample = (x: number, y: number): number => {
    const wx = isPow2 ? x & mask : ((x % size) + size) % size;
    const wy = isPow2 ? y & mask : ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * cappedStrength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * cappedStrength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);

      const idx = (y * size + x) * 4;
      out[idx] = clampByte(nx * invLen * 0.5 + 0.5);
      out[idx + 1] = clampByte(ny * invLen * 0.5 + 0.5);
      out[idx + 2] = clampByte(nz * invLen * 0.5 + 0.5);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function wrapDataTexture(
  data: Uint8Array<ArrayBuffer>,
  size: number,
  colorSpace: THREE.ColorSpace,
  repeatX: number,
  repeatY: number
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(Math.max(0.35, repeatX), Math.max(0.35, repeatY));
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function finalizePbrStack(
  id: string,
  size: number,
  albedoRgba: Uint8Array<ArrayBuffer>,
  height: Float32Array,
  roughRgba: Uint8Array<ArrayBuffer>,
  options: PbrGeneratorOptions,
  metalRgba?: Uint8Array<ArrayBuffer>,
  emissiveRgba?: Uint8Array<ArrayBuffer>
): PbrTextureStack {
  const repeatX = Math.max(0.35, options.repeatX ?? 1);
  const repeatY = Math.max(0.35, options.repeatY ?? 1);
  const normalStrength = Math.min(0.65, options.normalStrength ?? 0.52);

  const normalRgba = buildNormalBufferFromHeight(height, size, normalStrength);
  const map = wrapDataTexture(albedoRgba, size, THREE.SRGBColorSpace, repeatX, repeatY);
  const normalMap = wrapDataTexture(normalRgba, size, THREE.NoColorSpace, repeatX, repeatY);
  const roughnessMap = wrapDataTexture(roughRgba, size, THREE.NoColorSpace, repeatX, repeatY);
  const metalnessMap = metalRgba
    ? wrapDataTexture(metalRgba, size, THREE.NoColorSpace, repeatX, repeatY)
    : undefined;
  const emissiveMap = emissiveRgba
    ? wrapDataTexture(emissiveRgba, size, THREE.SRGBColorSpace, repeatX, repeatY)
    : undefined;

  const allTex: THREE.DataTexture[] = [map, normalMap, roughnessMap];
  if (metalnessMap) allTex.push(metalnessMap);
  if (emissiveMap) allTex.push(emissiveMap);

  if (options.registry) {
    options.registry.trackMany(allTex);
  }

  const stack: PbrTextureStack = {
    id,
    size,
    map,
    normalMap,
    roughnessMap,
    metalnessMap,
    emissiveMap,
    setRepeat(rx: number, ry: number): PbrTextureStack {
      const safeX = Math.max(0.35, rx);
      const safeY = Math.max(0.35, ry);
      for (const tex of allTex) {
        tex.repeat.set(safeX, safeY);
      }
      return stack;
    },
    dispose(): void {
      for (const tex of allTex) {
        tex.dispose();
      }
    }
  };
  return stack;
}

/**
 * Rule 2: World-space box/planar UV normalizer for LatheGeometry & ExtrudeGeometry
 * so top slabs and vertical side faces share identical texel density (zero stretched aprons).
 */
export function normalizeWorldBoxUvs(geometry: THREE.BufferGeometry, texelScale = 0.5): THREE.BufferGeometry {
  const pos = geometry.getAttribute("position");
  if (!pos) return geometry;
  if (!geometry.getAttribute("normal")) {
    geometry.computeVertexNormals();
  }
  const norm = geometry.getAttribute("normal");
  const uvs = new Float32Array(pos.count * 2);

  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(norm ? norm.getX(i) : 0);
    const ny = Math.abs(norm ? norm.getY(i) : 1);
    const nz = Math.abs(norm ? norm.getZ(i) : 0);

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = px * texelScale;
      v = pz * texelScale;
    } else if (nx >= nz) {
      u = pz * texelScale;
      v = py * texelScale;
    } else {
      u = px * texelScale;
      v = py * texelScale;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geometry;
}

export interface BrushedMetalOptions extends PbrGeneratorOptions {
  readonly preset?: BrushedMetalPreset;
  readonly flutedRibs?: number;
}

export function createBrushedMetalPbr(options: BrushedMetalOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 303;
  const preset = options.preset ?? "burnished-copper";
  const flutedRibs = options.flutedRibs ?? (preset === "fluted-bronze" ? 20 : 0);

  const palettes: Record<
    BrushedMetalPreset,
    { base: readonly [number, number, number]; metal: number; roughBase: number }
  > = {
    "burnished-copper": { base: [0.80, 0.50, 0.34], metal: 0.94, roughBase: 0.26 },
    "fluted-bronze": { base: [0.66, 0.48, 0.32], metal: 0.92, roughBase: 0.30 },
    "brushed-titanium": { base: [0.72, 0.75, 0.82], metal: 0.94, roughBase: 0.24 },
    "smoked-amethyst-obsidian": { base: [0.16, 0.13, 0.23], metal: 0.84, roughBase: 0.32 }
  };

  const cfg = palettes[preset];
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const streak = fbmPeriodic(u * 10, v * 0.4, 8, 4, seed, 0.52);
      const fine = valueNoisePeriodic(u * 36, v * 1.5, 4, seed + 41);
      const flute = flutedRibs > 0 ? 0.5 + 0.5 * Math.cos(u * flutedRibs * Math.PI * 2) : 0.5;
      const patina = fbmPeriodic(u, v, 4, 3, seed + 83, 0.5);

      const shade = 0.88 + streak * 0.16 + (flute - 0.5) * 0.12 - (1 - patina) * 0.05;
      const idx = (y * size + x) * 4;
      albedo[idx] = clampByte(cfg.base[0] * shade);
      albedo[idx + 1] = clampByte(cfg.base[1] * shade);
      albedo[idx + 2] = clampByte(cfg.base[2] * shade);
      albedo[idx + 3] = 255;

      const rg = clamp01(cfg.roughBase + (streak - 0.5) * 0.12 + (fine - 0.5) * 0.06 + (1 - flute) * 0.06);
      const rb = clampByte(rg);
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(clamp01(cfg.metal - (1 - patina) * 0.06));
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = clamp01(0.46 + flute * 0.36 + (streak - 0.5) * 0.12);
    }
  }

  return finalizePbrStack(
    `brushed-metal-${preset}`,
    size,
    albedo,
    height,
    rough,
    { normalStrength: flutedRibs > 0 ? 0.62 : 0.48, ...options },
    metal
  );
}

export interface ForgedCarbonOptions extends PbrGeneratorOptions {
  readonly pattern?: "forged" | "twill";
}

export function createForgedCarbonPbr(options: ForgedCarbonOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 505;
  const pattern = options.pattern ?? "twill";
  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let sheen = 0.5;
      let h = 0.5;

      if (pattern === "twill") {
        const tx = Math.floor(u * 32);
        const ty = Math.floor(v * 32);
        const diag = (tx + ty) % 4 < 2;
        const fx = (u * 32) % 1;
        const fy = (v * 32) % 1;
        const crown = diag ? Math.sin(fx * Math.PI) : Math.sin(fy * Math.PI);
        sheen = (diag ? 0.36 : 0.72) * (0.66 + 0.34 * crown);
        h = 0.38 + crown * 0.48;
      } else {
        const w1 = worleyPeriodic(u, v, 12, seed);
        const w2 = worleyPeriodic(u + 0.37, v + 0.61, 18, seed + 43);
        const angle = w1.cellId * Math.PI * 2;
        const proj = u * Math.cos(angle) + v * Math.sin(angle);
        const fiber = 0.5 + 0.5 * Math.sin(proj * 96);
        const flakeTone = w1.cellId * 0.55 + w2.cellId * 0.45;
        sheen = clamp01(0.24 + flakeTone * 0.5 + fiber * 0.14);
        h = clamp01(0.42 + w1.f2MinusF1 * 0.32 + fiber * 0.16);
      }

      const idx = (y * size + x) * 4;
      const lum = lerp(0.08, 0.22, sheen);
      albedo[idx] = clampByte(lum * 1.04);
      albedo[idx + 1] = clampByte(lum * 0.96);
      albedo[idx + 2] = clampByte(lum * 1.18);
      albedo[idx + 3] = 255;

      const rb = clampByte(lerp(0.18, 0.44, 1 - sheen));
      rough[idx] = rb;
      rough[idx + 1] = rb;
      rough[idx + 2] = rb;
      rough[idx + 3] = 255;

      const mb = clampByte(0.28 + sheen * 0.32);
      metal[idx] = mb;
      metal[idx + 1] = mb;
      metal[idx + 2] = mb;
      metal[idx + 3] = 255;

      height[y * size + x] = h;
    }
  }

  return finalizePbrStack(
    `forged-carbon-${pattern}`,
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.48, ...options },
    metal
  );
}

export interface OpticalBreadboardOptions extends PbrGeneratorOptions {
  readonly holesPerTile?: number;
}

export function createOpticalBreadboardPbr(options: OpticalBreadboardOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 707;
  const holes = options.holesPerTile ?? 6;

  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const lv = ((v * holes) % 1) - 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const lu = ((u * holes) % 1) - 0.5;
      const dist = Math.hypot(lu, lv);

      const brush = fbmPeriodic(u * 2, v * 12, 6, 3, seed, 0.5);
      const isHole = dist < 0.12;
      const isChamfer = !isHole && dist < 0.175;

      const idx = (y * size + x) * 4;
      if (isHole) {
        albedo[idx] = clampByte(0.04);
        albedo[idx + 1] = clampByte(0.035);
        albedo[idx + 2] = clampByte(0.06);
        albedo[idx + 3] = 255;
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.84);
        rough[idx + 3] = 255;
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.25);
        metal[idx + 3] = 255;
        height[y * size + x] = 0.08;
      } else if (isChamfer) {
        // Burnished copper-steel beveled counterbore lip
        albedo[idx] = clampByte(0.68);
        albedo[idx + 1] = clampByte(0.49);
        albedo[idx + 2] = clampByte(0.38);
        albedo[idx + 3] = 255;
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.24);
        rough[idx + 3] = 255;
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.92);
        metal[idx + 3] = 255;
        height[y * size + x] = 0.34 + ((dist - 0.12) / 0.055) * 0.46;
      } else {
        // Smoked amethyst-obsidian anodized optical bench deck
        const tone = 0.11 + brush * 0.045;
        albedo[idx] = clampByte(tone * 1.06);
        albedo[idx + 1] = clampByte(tone * 0.94);
        albedo[idx + 2] = clampByte(tone * 1.24);
        albedo[idx + 3] = 255;
        const rb = clampByte(0.34 + brush * 0.1);
        rough[idx] = rough[idx + 1] = rough[idx + 2] = rb;
        rough[idx + 3] = 255;
        const mb = clampByte(0.78);
        metal[idx] = metal[idx + 1] = metal[idx + 2] = mb;
        metal[idx + 3] = 255;
        height[y * size + x] = 0.82 + (brush - 0.5) * 0.04;
      }
    }
  }

  return finalizePbrStack(
    "optical-breadboard-amethyst",
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.56, ...options },
    metal
  );
}

export interface CopperPcbOptions extends PbrGeneratorOptions {
  readonly solderMask?: "amethyst-obsidian" | "obsidian";
}

export function createCopperPcbPbr(options: CopperPcbOptions = {}): PbrTextureStack {
  const size = options.size ?? 256;
  const seed = options.seed ?? 808;
  const maskTone = options.solderMask ?? "amethyst-obsidian";
  const maskRgb: readonly [number, number, number] =
    maskTone === "amethyst-obsidian" ? [0.09, 0.07, 0.15] : [0.06, 0.09, 0.14];

  const albedo = createRgbaBuffer(size);
  const rough = createRgbaBuffer(size);
  const metal = createRgbaBuffer(size);
  const emissive = createRgbaBuffer(size);
  const height = new Float32Array(size * size);

  const grid = 12;
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const gy = Math.floor(v * grid);
    const lv = (v * grid) % 1;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const gx = Math.floor(u * grid);
      const lu = (u * grid) % 1;

      const cellRand = hash2DPeriodic(gx, gy, grid, seed);
      const traceH = cellRand > 0.35 && Math.abs(lv - 0.5) < 0.09;
      const traceV = cellRand < 0.62 && Math.abs(lu - 0.5) < 0.09;
      const diagTrace = cellRand > 0.72 && Math.abs(lu - lv) < 0.08;
      const viaDist = Math.hypot(lu - 0.5, lv - 0.5);
      const isViaPad = cellRand > 0.58 && viaDist < 0.24 && viaDist > 0.09;
      const isViaDrill = cellRand > 0.58 && viaDist <= 0.09;
      const isTrace = !isViaDrill && (traceH || traceV || diagTrace);
      const isActiveBus = cellRand > 0.82 && isTrace;

      const idx = (y * size + x) * 4;
      if (isViaDrill) {
        albedo[idx] = albedo[idx + 1] = albedo[idx + 2] = clampByte(0.02);
        albedo[idx + 3] = 255;
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.8);
        rough[idx + 3] = 255;
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.1);
        metal[idx + 3] = 255;
        emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        emissive[idx + 3] = 255;
        height[y * size + x] = 0.06;
      } else if (isViaPad) {
        // Burnished ENIG copper-gold via pad
        albedo[idx] = clampByte(0.86);
        albedo[idx + 1] = clampByte(0.58);
        albedo[idx + 2] = clampByte(0.36);
        albedo[idx + 3] = 255;
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.2);
        rough[idx + 3] = 255;
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.95);
        metal[idx + 3] = 255;
        emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        emissive[idx + 3] = 255;
        height[y * size + x] = 0.86;
      } else if (isTrace) {
        albedo[idx] = clampByte(maskRgb[0] + 0.26);
        albedo[idx + 1] = clampByte(maskRgb[1] + 0.16);
        albedo[idx + 2] = clampByte(maskRgb[2] + 0.10);
        albedo[idx + 3] = 255;
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.26);
        rough[idx + 3] = 255;
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.76);
        metal[idx + 3] = 255;
        if (isActiveBus) {
          // Luminous amethyst-quartz active ciphertext bus
          emissive[idx] = clampByte(0.62);
          emissive[idx + 1] = clampByte(0.34);
          emissive[idx + 2] = clampByte(0.96);
        } else {
          emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        }
        emissive[idx + 3] = 255;
        height[y * size + x] = 0.72;
      } else {
        const weave = valueNoisePeriodic(u * 28, v * 28, 4, seed + 19) * 0.03;
        albedo[idx] = clampByte(maskRgb[0] + weave);
        albedo[idx + 1] = clampByte(maskRgb[1] + weave);
        albedo[idx + 2] = clampByte(maskRgb[2] + weave);
        albedo[idx + 3] = 255;
        rough[idx] = rough[idx + 1] = rough[idx + 2] = clampByte(0.42);
        rough[idx + 3] = 255;
        metal[idx] = metal[idx + 1] = metal[idx + 2] = clampByte(0.16);
        metal[idx + 3] = 255;
        emissive[idx] = emissive[idx + 1] = emissive[idx + 2] = 0;
        emissive[idx + 3] = 255;
        height[y * size + x] = 0.42 + weave;
      }
    }
  }

  return finalizePbrStack(
    `copper-pcb-${maskTone}`,
    size,
    albedo,
    height,
    rough,
    { normalStrength: 0.58, ...options },
    metal,
    emissive
  );
}
