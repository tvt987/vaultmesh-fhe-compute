import type { ToyDepthTrace, ToyRlweProof } from "./types";

/**
 * Exact bit-for-bit TypeScript mirror of VaultMeshFhe.Core.Engines.ToyRlweCryptoEngine.
 * Genuine Ring-LWE (BFV) arithmetic over Z_q[X] / (X^16 + 1) using BigInt negacyclic convolution
 * and base-16 relinearization keys.
 */
export const TOY_RING_N = 16;
export const TOY_PLAIN_T = 17;
export const TOY_DELTA = 262_144n; // 2^18
export const TOY_MOD_Q = BigInt(TOY_PLAIN_T) * TOY_DELTA; // 4,456,448n
const GADGET_BASE = 16n;
const GADGET_DIGITS = 6;

class DeterministicPrng {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  nextUInt(): number {
    this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
    return this.state;
  }

  nextModQ(): bigint {
    const hi = BigInt(this.nextUInt());
    const raw = hi % TOY_MOD_Q;
    return centeredModBig(raw, TOY_MOD_Q);
  }

  nextSmallError(): bigint {
    const r = this.nextUInt() % 4;
    if (r === 0) return -1n;
    if (r === 1) return 1n;
    return 0n;
  }
}

export interface ToyCiphertext {
  c0: bigint[];
  c1: bigint[];
}

export interface ToyRelinearizationKey {
  rlk0: bigint[][];
  rlk1: bigint[][];
}

export interface ToyKeyPair {
  secretKey: bigint[];
  pk0: bigint[];
  pk1: bigint[];
  rlk: ToyRelinearizationKey;
}

export function centeredModBig(value: bigint, modulus: bigint): bigint {
  let r = value % modulus;
  if (r < 0n) r += modulus;
  if (r > modulus / 2n) r -= modulus;
  return r;
}

function polyAddModQ(a: bigint[], b: bigint[]): bigint[] {
  const res = new Array<bigint>(TOY_RING_N);
  for (let i = 0; i < TOY_RING_N; i++) {
    res[i] = centeredModBig(a[i] + b[i], TOY_MOD_Q);
  }
  return res;
}

function polyNegModQ(a: bigint[]): bigint[] {
  const res = new Array<bigint>(TOY_RING_N);
  for (let i = 0; i < TOY_RING_N; i++) {
    res[i] = centeredModBig(-a[i], TOY_MOD_Q);
  }
  return res;
}

function polyMulExact(a: bigint[], b: bigint[]): bigint[] {
  const res = new Array<bigint>(TOY_RING_N).fill(0n);
  for (let i = 0; i < TOY_RING_N; i++) {
    const ai = a[i];
    if (ai === 0n) continue;
    for (let j = 0; j < TOY_RING_N; j++) {
      const bj = b[j];
      if (bj === 0n) continue;
      const prod = ai * bj;
      const idx = i + j;
      if (idx < TOY_RING_N) {
        res[idx] += prod;
      } else {
        res[idx - TOY_RING_N] -= prod;
      }
    }
  }
  return res;
}

function polyMulModQ(a: bigint[], b: bigint[]): bigint[] {
  const exact = polyMulExact(a, b);
  const res = new Array<bigint>(TOY_RING_N);
  for (let i = 0; i < TOY_RING_N; i++) {
    res[i] = centeredModBig(exact[i], TOY_MOD_Q);
  }
  return res;
}

function roundDivBig(num: bigint, den: bigint): bigint {
  const half = den / 2n;
  return num >= 0n ? (num + half) / den : (num - half) / den;
}

export function toyKeyGen(seed = 0x5a17f4e1): ToyKeyPair {
  const rng = new DeterministicPrng(seed);
  const s = new Array<bigint>(TOY_RING_N).fill(0n);
  s[0] = 1n;
  s[3] = -1n;
  s[7] = 1n;
  s[11] = -1n;

  const a = new Array<bigint>(TOY_RING_N);
  const e = new Array<bigint>(TOY_RING_N);
  for (let i = 0; i < TOY_RING_N; i++) {
    a[i] = rng.nextModQ();
    e[i] = rng.nextSmallError();
  }

  const pk0 = polyNegModQ(polyAddModQ(polyMulModQ(a, s), e));
  const s2 = polyMulModQ(s, s);
  const rlk0: bigint[][] = [];
  const rlk1: bigint[][] = [];
  let basePow = 1n;

  for (let d = 0; d < GADGET_DIGITS; d++) {
    const ai = new Array<bigint>(TOY_RING_N);
    const ei = new Array<bigint>(TOY_RING_N);
    for (let i = 0; i < TOY_RING_N; i++) {
      ai[i] = rng.nextModQ();
      ei[i] = rng.nextSmallError();
    }
    const term = polyNegModQ(polyAddModQ(polyMulModQ(ai, s), ei));
    for (let i = 0; i < TOY_RING_N; i++) {
      term[i] = centeredModBig(term[i] + basePow * s2[i], TOY_MOD_Q);
    }
    rlk0.push(term);
    rlk1.push(ai);
    basePow *= GADGET_BASE;
  }

  return { secretKey: s, pk0, pk1: a, rlk: { rlk0, rlk1 } };
}

export function toyEncrypt(plaintext: number, keys: ToyKeyPair, seed: number): ToyCiphertext {
  const m = BigInt(((plaintext % TOY_PLAIN_T) + TOY_PLAIN_T) % TOY_PLAIN_T);
  const rng = new DeterministicPrng(seed);

  const u = new Array<bigint>(TOY_RING_N).fill(0n);
  for (let k = 0; k < 4; k++) {
    const idx = rng.nextUInt() % TOY_RING_N;
    u[idx] = (rng.nextUInt() & 1) === 0 ? 1n : -1n;
  }

  const e1 = new Array<bigint>(TOY_RING_N);
  const e2 = new Array<bigint>(TOY_RING_N);
  for (let i = 0; i < TOY_RING_N; i++) {
    e1[i] = rng.nextSmallError();
    e2[i] = rng.nextSmallError();
  }

  const c0 = polyAddModQ(polyMulModQ(keys.pk0, u), e1);
  c0[0] = centeredModBig(c0[0] + TOY_DELTA * m, TOY_MOD_Q);
  const c1 = polyAddModQ(polyMulModQ(keys.pk1, u), e2);
  return { c0, c1 };
}

export function toyHomomorphicAdd(a: ToyCiphertext, b: ToyCiphertext): ToyCiphertext {
  return {
    c0: polyAddModQ(a.c0, b.c0),
    c1: polyAddModQ(a.c1, b.c1)
  };
}

export function toyHomomorphicMultiply(
  a: ToyCiphertext,
  b: ToyCiphertext,
  rlk: ToyRelinearizationKey
): ToyCiphertext {
  const d0Exact = polyMulExact(a.c0, b.c0);
  const d1PartA = polyMulExact(a.c0, b.c1);
  const d1PartB = polyMulExact(a.c1, b.c0);
  const d2Exact = polyMulExact(a.c1, b.c1);

  const d0 = new Array<bigint>(TOY_RING_N);
  const d1 = new Array<bigint>(TOY_RING_N);
  const d2 = new Array<bigint>(TOY_RING_N);

  for (let i = 0; i < TOY_RING_N; i++) {
    d0[i] = centeredModBig(roundDivBig(d0Exact[i], TOY_DELTA), TOY_MOD_Q);
    d1[i] = centeredModBig(roundDivBig(d1PartA[i] + d1PartB[i], TOY_DELTA), TOY_MOD_Q);
    d2[i] = centeredModBig(roundDivBig(d2Exact[i], TOY_DELTA), TOY_MOD_Q);
  }

  let c0New = [...d0];
  let c1New = [...d1];
  const rem = [...d2];

  for (let digit = 0; digit < GADGET_DIGITS; digit++) {
    const slice = new Array<bigint>(TOY_RING_N);
    for (let i = 0; i < TOY_RING_N; i++) {
      const r = centeredModBig(rem[i], GADGET_BASE);
      slice[i] = r;
      rem[i] = (rem[i] - r) / GADGET_BASE;
    }
    c0New = polyAddModQ(c0New, polyMulModQ(slice, rlk.rlk0[digit]));
    c1New = polyAddModQ(c1New, polyMulModQ(slice, rlk.rlk1[digit]));
  }

  return { c0: c0New, c1: c1New };
}

export function toyDecryptAndMeasureNoise(
  ct: ToyCiphertext,
  secretKey: bigint[],
  expectedPlaintextModT: number
): { decryptedConstant: number; maxAbsNoise: number; noiseBudgetBits: number; ratioToHalfQ: number } {
  const phase = polyAddModQ(ct.c0, polyMulModQ(ct.c1, secretKey));
  const rounded = Number(roundDivBig(phase[0], TOY_DELTA));
  const decryptedConstant = ((rounded % TOY_PLAIN_T) + TOY_PLAIN_T) % TOY_PLAIN_T;

  const exp = BigInt(((expectedPlaintextModT % TOY_PLAIN_T) + TOY_PLAIN_T) % TOY_PLAIN_T);
  let maxAbsNoiseBig = 0n;
  for (let i = 0; i < TOY_RING_N; i++) {
    const expectedScaled = i === 0 ? TOY_DELTA * exp : 0n;
    let err = centeredModBig(phase[i] - expectedScaled, TOY_MOD_Q);
    if (err < 0n) err = -err;
    if (err > maxAbsNoiseBig) maxAbsNoiseBig = err;
  }

  const maxAbsNoise = Number(maxAbsNoiseBig);
  const halfDelta = Number(TOY_DELTA) / 2;
  const ratio = maxAbsNoise / halfDelta;
  const budgetBits =
    maxAbsNoise === 0 ? Math.log2(halfDelta) : Math.max(0, Math.log2(halfDelta / maxAbsNoise));

  return {
    decryptedConstant,
    maxAbsNoise,
    noiseBudgetBits: Math.round(budgetBits * 100) / 100,
    ratioToHalfQ: Math.round(ratio * 10000) / 10000
  };
}

export function runToyRlweVerificationProof(plainA: number, plainB: number): ToyRlweProof {
  const a = ((Math.trunc(plainA) % TOY_PLAIN_T) + TOY_PLAIN_T) % TOY_PLAIN_T;
  const b = ((Math.trunc(plainB) % TOY_PLAIN_T) + TOY_PLAIN_T) % TOY_PLAIN_T;

  const keys = toyKeyGen(0x5a17f4e1);
  const ctA = toyEncrypt(a, keys, 0x11a2b3c4);
  const ctB = toyEncrypt(b, keys, 0x22d4e5f6);

  const fresh = toyDecryptAndMeasureNoise(ctA, keys.secretKey, a);

  const ctSum = toyHomomorphicAdd(ctA, ctB);
  const expectedSum = (a + b) % TOY_PLAIN_T;
  const sumRes = toyDecryptAndMeasureNoise(ctSum, keys.secretKey, expectedSum);

  const ctProd = toyHomomorphicMultiply(ctA, ctB, keys.rlk);
  const expectedProd = (a * b) % TOY_PLAIN_T;
  const mulRes = toyDecryptAndMeasureNoise(ctProd, keys.secretKey, expectedProd);

  const depthTrace: ToyDepthTrace[] = [];
  let current = ctA;
  let expectedAcc = a;
  let overflowDepth = -1;
  let corruptedAtOverflow = -1;
  let overflowRatio = 0;

  const multOperandVal = b === 0 ? 2 : b;
  const multOperandCt = b === 0 ? toyEncrypt(2, keys, 0x33e5f607) : ctB;

  for (let depth = 0; depth <= 5; depth++) {
    if (depth > 0) {
      current = toyHomomorphicMultiply(current, multOperandCt, keys.rlk);
      expectedAcc = (expectedAcc * multOperandVal) % TOY_PLAIN_T;
    }

    const step = toyDecryptAndMeasureNoise(current, keys.secretKey, expectedAcc);
    const exact = step.decryptedConstant === expectedAcc && step.ratioToHalfQ < 1;

    depthTrace.push({
      mulDepth: depth,
      expectedModT: expectedAcc,
      decryptedModT: step.decryptedConstant,
      exactMatch: exact,
      maxAbsNoise: step.maxAbsNoise,
      noiseBudgetBits: step.noiseBudgetBits,
      ratioToHalfQ: step.ratioToHalfQ
    });

    if (!exact && overflowDepth === -1) {
      overflowDepth = depth;
      corruptedAtOverflow = step.decryptedConstant;
      overflowRatio = step.ratioToHalfQ;
    }
  }

  const toNoiseBits = (noise: number) =>
    noise <= 0 ? 0 : Math.round(Math.log2(noise) * 100) / 100;

  return {
    ringDegreeN: TOY_RING_N,
    ciphertextModulusQ: Number(TOY_MOD_Q),
    plaintextModulusT: TOY_PLAIN_T,
    plainA: a,
    plainB: b,
    decryptedSum: sumRes.decryptedConstant,
    expectedSum,
    additiveExact: sumRes.decryptedConstant === expectedSum,
    decryptedProduct: mulRes.decryptedConstant,
    expectedProduct: expectedProd,
    multiplicativeExact: mulRes.decryptedConstant === expectedProd,
    freshNoiseBits: toNoiseBits(fresh.maxAbsNoise),
    afterAddNoiseBits: toNoiseBits(sumRes.maxAbsNoise),
    afterMulNoiseBits: toNoiseBits(mulRes.maxAbsNoise),
    overflowAtMultiplicationDepth: overflowDepth,
    corruptedValueAtOverflow: corruptedAtOverflow,
    overflowNoiseRatioToHalfQ: overflowRatio,
    depthTrace
  };
}
