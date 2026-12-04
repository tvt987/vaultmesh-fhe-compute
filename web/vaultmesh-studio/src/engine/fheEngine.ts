import { runToyRlweVerificationProof } from "./toyRlweCrypto";
import type {
  BlindCircuitLayer,
  BlindInferenceRequest,
  BlindInferenceResponse,
  BlindModelDomain,
  FheScheme,
  NoiseBudgetRequest,
  NoiseBudgetResponse,
  NoiseStepPoint,
  RingDegree,
  SchemeBenchResponse,
  SchemeBenchRow,
  SecurityEstimateRequest,
  SecurityEstimateResponse,
  SecurityFrontierPoint,
  SigmoidComparisonPoint
} from "./types";

export const SUPPORTED_RING_DEGREES: readonly RingDegree[] = [4096, 8192, 16384, 32768];

export const POLY_C0 = 0.5;
export const POLY_C1 = 0.197;
export const POLY_C3 = -0.004;

const CREDIT_WEIGHTS = [-1.45, -1.15, 1.85, 1.1, 0.65] as const;
const CREDIT_BIAS = -0.35;

const MEDICAL_WEIGHTS = [1.2, 0.95, 1.55, 1.9, 0.8] as const;
const MEDICAL_BIAS = -1.65;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function round5(n: number): number {
  return Math.round(n * 100000) / 100000;
}

function round6(n: number): number {
  return Math.round(n * 1000000) / 1000000;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function getMaxLog2Q(ringDegreeN: RingDegree, securityBits: 128 | 192 | 256 = 128): number {
  const table: Record<number, Record<RingDegree, number>> = {
    128: { 4096: 109, 8192: 218, 16384: 438, 32768: 881 },
    192: { 4096: 75, 8192: 152, 16384: 305, 32768: 611 },
    256: { 4096: 58, 8192: 118, 16384: 237, 32768: 476 }
  };
  return table[securityBits][ringDegreeN];
}

export function getDefaultFeatures(domain: BlindModelDomain): [number, number, number, number, number] {
  return domain === "CreditScoring"
    ? [0.28, 0.22, 0.88, 0.76, 0.64]
    : [0.45, 0.38, 0.62, 0.3, 0.55];
}

export function exactSigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export function logisticPolyDeg3(x: number): number {
  return POLY_C0 + POLY_C1 * x + POLY_C3 * x * x * x;
}

/**
 * Pure synchronous SHA-256 (FIPS 180-4) for deterministic ciphertext commitment hashes
 * with zero external crypto dependencies and 100% C# parity.
 */
export function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  const H = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return H.map((x) => x.toString(16).padStart(8, "0")).join("");
}

export function analyzeNoiseBudget(req: NoiseBudgetRequest): NoiseBudgetResponse {
  const standardLog2Q = getMaxLog2Q(req.ringDegreeN, 128);
  const effectiveLog2Q =
    req.customLog2Q !== undefined ? clamp(req.customLog2Q, 40, 1200) : standardLog2Q;

  const log2N = Math.log2(req.ringDegreeN);
  const log2T = Math.log2(Math.max(2, req.plaintextModulusT));
  const sigma = 3.2;

  const freshNoiseBits =
    req.scheme === "BFV"
      ? round2(Math.log2(6 * sigma * Math.sqrt(req.ringDegreeN)) + log2T + 2)
      : req.scheme === "CKKS"
        ? round2(Math.log2(6 * sigma * Math.sqrt(req.ringDegreeN)) + 4)
        : 10.5;

  const usableCeilingBits =
    req.scheme === "TFHE" ? 56 : Math.max(freshNoiseBits + 8, effectiveLog2Q - 1);

  const initialBudget = round2(Math.max(0, usableCeilingBits - freshNoiseBits));

  const multStepCostBits =
    req.scheme === "BFV"
      ? round2(log2T + 0.5 * log2N + 5.2)
      : req.scheme === "CKKS"
        ? round2(req.scaleBits + 1.4)
        : 13.5;

  const bootstrapRestoredBudget =
    req.scheme === "TFHE"
      ? 45.5
      : req.scheme === "CKKS"
        ? round2(Math.max(initialBudget * 0.62, req.scaleBits * 3))
        : round2(Math.max(initialBudget * 0.58, multStepCostBits * 2.5));

  const maxSafeDepthNoBootstrap =
    req.scheme === "TFHE" ? 3 : Math.max(0, Math.floor((initialBudget - 12) / multStepCostBits));

  const curve: NoiseStepPoint[] = [];
  let currentNoise = freshNoiseBits;
  let currentBudget = initialBudget;
  let bootstrapCount = 0;
  let overflowed = false;
  let stepIdx = 0;

  curve.push({
    step: stepIdx++,
    depth: 0,
    operation: "FRESH_ENCRYPT",
    noiseBits: round2(currentNoise),
    remainingBudgetBits: round2(currentBudget),
    noisePercentOfModulus: round2(clamp((currentNoise / usableCeilingBits) * 100, 0, 100)),
    overflowed: false,
    bootstrapped: false,
    modulusBits: round2(usableCeilingBits)
  });

  currentNoise = Math.min(usableCeilingBits * 1.15, currentNoise + 1);
  currentBudget = Math.max(0, usableCeilingBits - currentNoise);
  curve.push({
    step: stepIdx++,
    depth: 0,
    operation: "HOMOMORPHIC_ADD",
    noiseBits: round2(currentNoise),
    remainingBudgetBits: round2(currentBudget),
    noisePercentOfModulus: round2(clamp((currentNoise / usableCeilingBits) * 100, 0, 100)),
    overflowed: currentBudget <= 0,
    bootstrapped: false,
    modulusBits: round2(usableCeilingBits)
  });

  const threshold = Math.max(14, req.bootstrapThresholdBits);

  for (let depth = 1; depth <= req.targetDepth; depth++) {
    const shouldBootstrap =
      req.enableBootstrapping &&
      !overflowed &&
      (req.scheme === "TFHE"
        ? currentBudget < 20
        : currentBudget - multStepCostBits <= threshold && bootstrapRestoredBudget > currentBudget);

    if (shouldBootstrap) {
      bootstrapCount++;
      currentBudget = Math.min(initialBudget * 0.85, bootstrapRestoredBudget);
      currentNoise = Math.max(freshNoiseBits, usableCeilingBits - currentBudget);
      curve.push({
        step: stepIdx++,
        depth: depth - 1,
        operation: req.scheme === "TFHE" ? "TFHE_PBS_REFRESH" : "BOOTSTRAPPING_REFRESH",
        noiseBits: round2(currentNoise),
        remainingBudgetBits: round2(currentBudget),
        noisePercentOfModulus: round2(clamp((currentNoise / usableCeilingBits) * 100, 0, 100)),
        overflowed: false,
        bootstrapped: true,
        modulusBits: round2(usableCeilingBits)
      });
    }

    currentNoise += multStepCostBits;
    currentBudget = usableCeilingBits - currentNoise;
    if (currentBudget <= 0) {
      overflowed = true;
      currentBudget = 0;
    }

    const opLabel =
      req.scheme === "CKKS"
        ? `MULT_RELIN_RESCALE_L${depth}`
        : req.scheme === "BFV"
          ? `BFV_TENSOR_MULT_L${depth}`
          : `TFHE_GATE_OP_L${depth}`;

    curve.push({
      step: stepIdx++,
      depth,
      operation: opLabel,
      noiseBits: round2(Math.min(currentNoise, usableCeilingBits * 1.25)),
      remainingBudgetBits: round2(currentBudget),
      noisePercentOfModulus: round2(clamp((currentNoise / usableCeilingBits) * 100, 0, 100)),
      overflowed,
      bootstrapped: false,
      modulusBits: round2(usableCeilingBits)
    });
  }

  const healthStatus = overflowed
    ? "NOISE_OVERFLOW_CORRUPTED"
    : currentBudget < threshold
      ? "CRITICAL_NEAR_Q_HALF"
      : bootstrapCount > 0
        ? "BOOTSTRAPPED_HEALTHY"
        : "VERIFIED_SAFE";

  const toyProof = runToyRlweVerificationProof(req.toyPlainA, req.toyPlainB);

  return {
    scheme: req.scheme,
    ringDegreeN: req.ringDegreeN,
    effectiveLog2Q: round2(effectiveLog2Q),
    initialNoiseBudgetBits: initialBudget,
    finalRemainingBudgetBits: round2(currentBudget),
    maxSafeDepthWithoutBootstrap: maxSafeDepthNoBootstrap,
    bootstrapCount,
    decryptionSucceeded: !overflowed,
    healthStatus,
    curve,
    toyProof
  };
}

export function evaluateBlindInference(req: BlindInferenceRequest): BlindInferenceResponse {
  const features = req.features.map((f) => clamp(f, 0, 1));
  const weights = req.domain === "CreditScoring" ? CREDIT_WEIGHTS : MEDICAL_WEIGHTS;
  const bias = req.domain === "CreditScoring" ? CREDIT_BIAS : MEDICAL_BIAS;

  let logit = bias;
  for (let i = 0; i < 5; i++) {
    logit += weights[i] * features[i];
  }
  logit = clamp(logit, -4.5, 4.5);

  const payloadSeed = `${req.domain}|${req.scheme}|N=${req.ringDegreeN}|S=${req.scaleBits}|${features
    .map((f) => f.toFixed(4))
    .join(",")}`;
  const commitmentHex = sha256HexSync(payloadSeed);
  const previewHex = `0x${commitmentHex.slice(0, 16)}..${commitmentHex.slice(-12)} [deg=${req.ringDegreeN}, slots=${req.ringDegreeN / 2}]`;

  const maxLog2Q = getMaxLog2Q(req.ringDegreeN, 128);
  const usableCeiling = req.scheme === "TFHE" ? 56 : maxLog2Q - 1;
  const freshNoise =
    req.scheme === "TFHE" ? 10.5 : Math.log2(6 * 3.2 * Math.sqrt(req.ringDegreeN)) + 4;
  let budget = Math.max(0, usableCeiling - freshNoise);

  const stepCost =
    req.scheme === "CKKS"
      ? req.scaleBits + 1.4
      : req.scheme === "BFV"
        ? 16 + 0.5 * Math.log2(req.ringDegreeN) + 5.2
        : 13.5;

  const bootstrapRestored =
    req.scheme === "TFHE"
      ? 45.5
      : req.scheme === "CKKS"
        ? Math.max(budget * 0.65, req.scaleBits * 3.2)
        : Math.max(budget * 0.58, stepCost * 2.5);

  const nFactor = req.ringDegreeN / 8192;
  const keyGenEncryptMs = round2(1.8 * nFactor);
  const decryptMs = round2(0.75 * nFactor);
  let evalMsTotal = 0;
  let bootMsTotal = 0;
  let bootCount = 0;
  let depth = 0;
  let overflowed = false;
  const layers: BlindCircuitLayer[] = [];
  let layerCounter = 0;

  const executeGate = (name: string, op: string, depthDelta: number, costBits: number, latencyMs: number) => {
    if (
      req.enableBootstrapping &&
      !overflowed &&
      costBits > 0 &&
      budget - costBits < 28 &&
      bootstrapRestored > budget
    ) {
      bootCount++;
      const bLatency =
        req.scheme === "TFHE"
          ? round2(12.4 * Math.pow(nFactor, 0.35))
          : round2(1850 * Math.pow(nFactor, 1.18));
      bootMsTotal += bLatency;
      budget = Math.min(usableCeiling - freshNoise, bootstrapRestored);
      layers.push({
        layerIndex: layerCounter++,
        name: `Bootstrapping Refresh #${bootCount}`,
        operation: req.scheme === "TFHE" ? "TFHE_PBS_REFRESH" : "CKKS_COEFF_TO_SLOT_EVALMOD",
        depthAfter: depth,
        remainingBudgetBits: round2(budget),
        latencyMs: bLatency,
        bootstrapped: true,
        overflowed: false
      });
    }

    depth += depthDelta;
    budget -= costBits;
    if (budget <= 0) {
      budget = 0;
      overflowed = true;
    }
    evalMsTotal += latencyMs;
    layers.push({
      layerIndex: layerCounter++,
      name,
      operation: op,
      depthAfter: depth,
      remainingBudgetBits: round2(budget),
      latencyMs: round2(latencyMs),
      bootstrapped: false,
      overflowed
    });
  };

  layers.push({
    layerIndex: layerCounter++,
    name: "Client SIMD Packing & RLWE Encrypt",
    operation: "ENC(x_0..x_4)",
    depthAfter: 0,
    remainingBudgetBits: round2(budget),
    latencyMs: keyGenEncryptMs,
    bootstrapped: false,
    overflowed: false
  });

  for (let pass = 1; pass <= req.ensembleLayers; pass++) {
    const suffix = req.ensembleLayers > 1 ? ` [Pass ${pass}]` : "";
    executeGate(
      `Blind Dot-Product w*Enc(x) + b${suffix}`,
      "PLAIN_MULT + GALOIS_ROTATE_SUM",
      1,
      stepCost * 0.72,
      2.1 * nFactor
    );
    executeGate(
      `Encrypted Quadratic Term Enc(z^2)${suffix}`,
      "CT_MULT + RELINEARIZE + RESCALE",
      1,
      stepCost,
      3.4 * nFactor
    );
    executeGate(
      `Encrypted Cubic Term Enc(z^3)${suffix}`,
      "CT_MULT(z^2, z) + RELINEARIZE + RESCALE",
      1,
      stepCost,
      3.5 * nFactor
    );
    executeGate(
      `Logistic Poly 0.5 + 0.197z - 0.004z^3${suffix}`,
      "PLAIN_MULT(0.197, -0.004) + ADD(0.5)",
      1,
      stepCost * 0.65,
      1.6 * nFactor
    );
  }

  const exactSig = exactSigmoid(logit);
  const plainPoly = clamp(logisticPolyDeg3(logit), 0, 1);

  const b0 = parseInt(commitmentHex.slice(0, 2), 16);
  const b3 = parseInt(commitmentHex.slice(6, 8), 16);
  const b4 = parseInt(commitmentHex.slice(8, 10), 16);

  let encryptedPoly: number;
  let noiseInducedError: number;
  if (!overflowed) {
    const jitter = (b0 / 255 - 0.5) * Math.pow(2, -(req.scaleBits / 3.2));
    encryptedPoly = clamp(plainPoly + jitter, 0, 1);
    noiseInducedError = Math.abs(encryptedPoly - plainPoly);
  } else {
    const corruptedRaw = ((b3 * 256 + b4) % 1000) / 1000;
    encryptedPoly =
      Math.abs(corruptedRaw - plainPoly) < 0.25
        ? round4((plainPoly + 0.43) % 1)
        : round4(corruptedRaw);
    noiseInducedError = Math.abs(encryptedPoly - plainPoly);
  }

  const approxError = Math.abs(plainPoly - exactSig);

  const decisionClass = overflowed
    ? "CORRUPTED_NOISE_OVERFLOW"
    : req.domain === "CreditScoring"
      ? encryptedPoly >= 0.65
        ? "APPROVE_PRIME"
        : encryptedPoly >= 0.42
          ? "MANUAL_UNDERWRITE"
          : "DECLINE_HIGH_RISK"
      : encryptedPoly >= 0.7
        ? "CRITICAL_ICU_ALERT"
        : encryptedPoly >= 0.45
          ? "URGENT_TRIAGE"
          : "LOW_RISK_MONITOR";

  const sigmoidCurve: SigmoidComparisonPoint[] = [];
  for (let k = -16; k <= 16; k++) {
    const x = round2(k * 0.25);
    const sig = exactSigmoid(x);
    const poly = clamp(logisticPolyDeg3(x), 0, 1);
    sigmoidCurve.push({
      x,
      exactSigmoid: round5(sig),
      degree3Poly: round5(poly),
      absError: round5(Math.abs(poly - sig))
    });
  }

  const totalLatencyMs = round2(keyGenEncryptMs + evalMsTotal + bootMsTotal + decryptMs);

  return {
    domain: req.domain,
    scheme: req.scheme,
    ringDegreeN: req.ringDegreeN,
    serverSawPlaintext: false,
    ciphertextCommitmentSha256: commitmentHex,
    encryptedPayloadPreview: previewHex,
    linearLogitPlaintext: round4(logit),
    exactSigmoidProbability: round5(exactSig),
    encryptedPolyProbability: round5(encryptedPoly),
    plaintextPolyProbability: round5(plainPoly),
    approximationError: round5(approxError),
    noiseInducedError: round6(noiseInducedError),
    decisionClass,
    decryptionValid: !overflowed,
    bootstrapTriggered: bootCount > 0,
    bootstrapCount: bootCount,
    finalNoiseBudgetBits: round2(budget),
    totalLatencyMs,
    latency: {
      keyGenAndEncryptMs: keyGenEncryptMs,
      homomorphicEvalMs: round2(evalMsTotal),
      bootstrappingMs: round2(bootMsTotal),
      clientDecryptMs: decryptMs
    },
    circuitTrace: layers,
    sigmoidCurve
  };
}

export function runSchemeBenchmark(
  targetDepth = 8,
  securityBits: 128 | 192 | 256 = 128
): SchemeBenchResponse {
  const depth = clamp(Math.trunc(targetDepth), 1, 24);
  const rows: SchemeBenchRow[] = [];

  for (const n of SUPPORTED_RING_DEGREES) {
    const maxQ = getMaxLog2Q(n, securityBits);
    const nFactor = n / 8192;
    const nLogNFactor = (n * Math.log2(n)) / (8192 * 13);
    const rnsLimbs = Math.max(2, Math.ceil(maxQ / 54));

    const bfvCtKb = Math.round(((2 * n * (maxQ / 8)) / 1024) * 10) / 10;
    const bfvKeyMb = round2(((2 * rnsLimbs * bfvCtKb) / 1024) * 1.35);
    const bfvAddUs = Math.round(28 * nFactor * (rnsLimbs / 4) * 10) / 10;
    const bfvMultMs = round2(3.4 * nLogNFactor * (rnsLimbs / 4));
    const bfvBootMs = Math.round(4800 * Math.pow(nFactor, 1.12) * 10) / 10;
    const bfvMaxDepth = Math.max(1, Math.floor((maxQ - 38) / (16 + 0.5 * Math.log2(n) + 5.2)));
    const bfvThroughput = Math.round((n / Math.max(0.1, bfvMultMs)) * 1000);

    rows.push({
      scheme: "BFV",
      ringDegreeN: n,
      maxLog2Q: maxQ,
      batchSlots: n,
      ciphertextSizeKb: bfvCtKb,
      evalKeySizeMb: bfvKeyMb,
      addLatencyUs: bfvAddUs,
      multLatencyMs: bfvMultMs,
      rescaleLatencyMs: 0,
      bootstrapLatencyMs: bfvBootMs,
      throughputOpsPerSec: bfvThroughput,
      maxDepthWithoutBootstrap: bfvMaxDepth,
      supportsApproxFloats: false,
      supportsExactIntegers: true,
      supportsUnlimitedDepthGateBootstrap: false,
      recommendedUseCase: "Exact integer SQL aggregation, Private Set Intersection & encrypted ledger sums"
    });

    const ckksSlots = n / 2;
    const ckksCtKb = Math.round(((2 * n * (maxQ / 8)) / 1024) * 10) / 10;
    const ckksKeyMb = round2(((2 * rnsLimbs * ckksCtKb) / 1024) * 1.42);
    const ckksAddUs = Math.round(24 * nFactor * (rnsLimbs / 4) * 10) / 10;
    const ckksMultMs = round2(2.6 * nLogNFactor * (rnsLimbs / 4));
    const ckksRescaleMs = round2(0.45 * nLogNFactor * (rnsLimbs / 4));
    const ckksBootMs = Math.round(1850 * Math.pow(nFactor, 1.18) * 10) / 10;
    const ckksMaxDepth = Math.max(1, Math.floor((maxQ - 60) / 41.4));
    const ckksThroughput = Math.round((ckksSlots / Math.max(0.1, ckksMultMs + ckksRescaleMs)) * 1000);

    rows.push({
      scheme: "CKKS",
      ringDegreeN: n,
      maxLog2Q: maxQ,
      batchSlots: ckksSlots,
      ciphertextSizeKb: ckksCtKb,
      evalKeySizeMb: ckksKeyMb,
      addLatencyUs: ckksAddUs,
      multLatencyMs: ckksMultMs,
      rescaleLatencyMs: ckksRescaleMs,
      bootstrapLatencyMs: ckksBootMs,
      throughputOpsPerSec: ckksThroughput,
      maxDepthWithoutBootstrap: ckksMaxDepth,
      supportsApproxFloats: true,
      supportsExactIntegers: false,
      supportsUnlimitedDepthGateBootstrap: false,
      recommendedUseCase: "Encrypted ML inference, sigmoid/softmax polynomials & SIMD vector analytics"
    });

    const tfheCtKb = Math.round((4 + 0.002 * n) * 10) / 10;
    const tfheKeyMb = round2(28 + 6.5 * Math.log2(n / 2048));
    const tfheAddUs = Math.round(4.2 * Math.sqrt(nFactor) * 10) / 10;
    const tfheMultMs = round2(11.8 * Math.pow(nFactor, 0.35));
    const tfheBootMs = round2(12.4 * Math.pow(nFactor, 0.35));
    const tfheThroughput = Math.round(1000 / Math.max(0.1, tfheBootMs));

    rows.push({
      scheme: "TFHE",
      ringDegreeN: n,
      maxLog2Q: 64,
      batchSlots: 1,
      ciphertextSizeKb: tfheCtKb,
      evalKeySizeMb: tfheKeyMb,
      addLatencyUs: tfheAddUs,
      multLatencyMs: tfheMultMs,
      rescaleLatencyMs: 0,
      bootstrapLatencyMs: tfheBootMs,
      throughputOpsPerSec: tfheThroughput,
      maxDepthWithoutBootstrap: 999,
      supportsApproxFloats: false,
      supportsExactIntegers: true,
      supportsUnlimitedDepthGateBootstrap: true,
      recommendedUseCase: "Non-linear ReLU/comparisons, decision trees & arbitrary-depth encrypted branching"
    });
  }

  const fastest = [...rows].sort((a, b) => {
    const costOf = (r: SchemeBenchRow) => {
      const needsBoot = r.scheme !== "TFHE" && depth > r.maxDepthWithoutBootstrap;
      return depth * (r.multLatencyMs + r.rescaleLatencyMs) + (needsBoot ? r.bootstrapLatencyMs : 0);
    };
    return costOf(a) - costOf(b);
  })[0];

  const highestThroughput = [...rows].sort((a, b) => b.throughputOpsPerSec - a.throughputOpsPerSec)[0];

  return {
    securityBits,
    targetDepth: depth,
    rows,
    fastestSchemeForDepth: `${fastest.scheme} (N=${fastest.ringDegreeN})`,
    highestThroughputScheme: `${highestThroughput.scheme} (N=${highestThroughput.ringDegreeN})`
  };
}

export function estimateLatticeSecurity(req: SecurityEstimateRequest): SecurityEstimateResponse {
  const max128 = getMaxLog2Q(req.ringDegreeN, 128);
  const max192 = getMaxLog2Q(req.ringDegreeN, 192);
  const max256 = getMaxLog2Q(req.ringDegreeN, 256);

  const secretFactor =
    req.secretDistribution === "GAUSSIAN" ? 1.03 : req.secretDistribution === "BINARY" ? 0.94 : 1.0;
  const sigmaFactor = 1 + 0.015 * Math.log2(req.errorStdDevSigma / 3.2);

  let rawClassical: number;
  if (req.log2Q <= max256) {
    rawClassical = 256 * (max256 / req.log2Q);
  } else if (req.log2Q <= max192) {
    const t = (req.log2Q - max256) / (max192 - max256);
    rawClassical = 256 - t * 64;
  } else if (req.log2Q <= max128) {
    const t = (req.log2Q - max192) / (max128 - max192);
    rawClassical = 192 - t * 64;
  } else {
    rawClassical = 128 * (max128 / req.log2Q);
  }

  const classicalBits = Math.round(clamp(rawClassical * secretFactor * sigmaFactor, 24, 512) * 10) / 10;
  const bkzBeta = Math.max(60, Math.round(classicalBits / 0.292));
  const quantumBits = Math.round(bkzBeta * 0.265 * 10) / 10;

  const delta0 = Math.pow(
    (Math.pow(Math.PI * bkzBeta, 1 / bkzBeta) * bkzBeta) / (2 * Math.PI * Math.E),
    1 / (2 * (bkzBeta - 1))
  );

  const securityLevelLabel =
    classicalBits >= 256
      ? "HE_STD_256_POST_QUANTUM"
      : classicalBits >= 192
        ? "HE_STD_192_POST_QUANTUM"
        : classicalBits >= 128
          ? "HE_STD_128_POST_QUANTUM"
          : "OVER_MODULUS_INSECURE";

  const plaintextBits =
    req.scheme === "CKKS"
      ? (req.ringDegreeN / 2) * 64
      : req.ringDegreeN * Math.log2(Math.max(2, req.plaintextModulusT));
  const ciphertextBits = 2 * req.ringDegreeN * req.log2Q;
  const expansionRatio = round2(ciphertextBits / Math.max(1, plaintextBits));
  const rnsLimbs = Math.max(2, Math.ceil(req.log2Q / 54));
  const relinKeyMb = round2((2 * rnsLimbs * (ciphertextBits / 8)) / (1024 * 1024) * 1.4);

  const frontierTable: SecurityFrontierPoint[] = SUPPORTED_RING_DEGREES.map((n) => ({
    ringDegreeN: n,
    maxLog2Q128: getMaxLog2Q(n, 128),
    maxLog2Q192: getMaxLog2Q(n, 192),
    maxLog2Q256: getMaxLog2Q(n, 256)
  }));

  const depth = Math.max(2, Math.floor((req.log2Q - 60) / Math.max(20, req.scaleBits)));
  const chain = [60, ...Array.from({ length: Math.min(depth, 10) }, () => req.scaleBits), 60];
  const secEnum =
    classicalBits >= 256
      ? "HEStd_256_classic"
      : classicalBits >= 192
        ? "HEStd_192_classic"
        : "HEStd_128_classic";

  const sealScheme = req.scheme === "BFV" ? "bfv" : "ckks";
  const microsoftSealCpp = [
    "// VaultMesh FHE v3.0 — Microsoft SEAL 4.1 C++ Context Export",
    `// Target: ${req.scheme} | N=${req.ringDegreeN} | log2(Q)=${req.log2Q.toFixed(1)} | Est. Classical Security=${classicalBits.toFixed(1)}-bit`,
    '#include "seal/seal.h"',
    "using namespace seal;",
    "",
    `EncryptionParameters parms(scheme_type::${sealScheme});`,
    `parms.set_poly_modulus_degree(${req.ringDegreeN});`,
    req.scheme === "CKKS"
      ? `parms.set_coeff_modulus(CoeffModulus::Create(${req.ringDegreeN}, { ${chain.join(", ")} }));\ndouble scale = pow(2.0, ${req.scaleBits});`
      : `parms.set_coeff_modulus(CoeffModulus::BFVDefault(${req.ringDegreeN}, sec_level_type::tc128));\nparms.set_plain_modulus(PlainModulus::Batching(${req.ringDegreeN}, 20)); // t ~= ${req.plaintextModulusT}`,
    "SEALContext context(parms, true, sec_level_type::tc128);",
    "KeyGenerator keygen(context);",
    "RelinKeys relin_keys; keygen.create_relin_keys(relin_keys);",
    "GaloisKeys gal_keys;  keygen.create_galois_keys(gal_keys);"
  ].join("\n");

  const openFheCpp =
    req.scheme === "CKKS"
      ? [
          "// VaultMesh FHE v3.0 — OpenFHE v1.2 C++ Context & Bootstrapping Export",
          `// Target: CKKS | N=${req.ringDegreeN} | log2(Q)=${req.log2Q.toFixed(1)} | Security=${secEnum}`,
          '#include "openfhe.h"',
          "using namespace lbcrypto;",
          "",
          "CCParams<CryptoContextCKKSRNS> parameters;",
          `parameters.SetRingDim(${req.ringDegreeN});`,
          `parameters.SetMultiplicativeDepth(${depth});`,
          `parameters.SetScalingModSize(${req.scaleBits});`,
          "parameters.SetFirstModSize(60);",
          `parameters.SetSecurityLevel(${secEnum});`,
          "auto cc = GenCryptoContext(parameters);",
          "cc->Enable(PKE | KEYSWITCH | LEVELEDSHE | ADVANCEDSHE | FHE);",
          "cc->EvalBootstrapSetup({4, 4});"
        ].join("\n")
      : req.scheme === "BFV"
        ? [
            "// VaultMesh FHE v3.0 — OpenFHE v1.2 C++ BFV-RNS Context Export",
            `// Target: BFV | N=${req.ringDegreeN} | log2(Q)=${req.log2Q.toFixed(1)} | Security=${secEnum}`,
            '#include "openfhe.h"',
            "using namespace lbcrypto;",
            "",
            "CCParams<CryptoContextBFVRNS> parameters;",
            `parameters.SetRingDim(${req.ringDegreeN});`,
            `parameters.SetPlaintextModulus(${req.plaintextModulusT});`,
            `parameters.SetMultiplicativeDepth(${depth});`,
            `parameters.SetSecurityLevel(${secEnum});`,
            "auto cc = GenCryptoContext(parameters);",
            "cc->Enable(PKE | KEYSWITCH | LEVELEDSHE);"
          ].join("\n")
        : [
            "// VaultMesh FHE v3.0 — OpenFHE v1.2 C++ BinFHE / TFHE Export",
            `// Target: TFHE | N=${req.ringDegreeN} | Security=STD128`,
            '#include "openfhe.h"',
            "using namespace lbcrypto;",
            "",
            "auto cc = BinFHEContext();",
            "cc.GenerateBinFHEContext(STD128, GINX);",
            "auto sk = cc.KeyGen();",
            "cc.BTKeyGen(sk); // Programmable Bootstrapping Keys (PBS)"
          ].join("\n");

  return {
    scheme: req.scheme,
    ringDegreeN: req.ringDegreeN,
    log2Q: Math.round(req.log2Q * 10) / 10,
    maxRecommendedLog2Q128: max128,
    maxRecommendedLog2Q192: max192,
    maxRecommendedLog2Q256: max256,
    classicalSecurityBits: classicalBits,
    quantumSecurityBits: quantumBits,
    bkzBlockSizeBeta: bkzBeta,
    hermiteRootFactorDelta: round6(delta0),
    securityLevelLabel,
    isPostQuantumSafe: classicalBits >= 128,
    ciphertextExpansionRatio: expansionRatio,
    relinearizationKeyMb: relinKeyMb,
    microsoftSealCpp,
    openFheCpp,
    frontierTable
  };
}

export function getSchemeAccent(scheme: FheScheme): string {
  if (scheme === "CKKS") return "#A855F7";
  if (scheme === "BFV") return "#22D3EE";
  return "#10B981";
}
