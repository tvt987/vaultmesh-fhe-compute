export type FheScheme = "BFV" | "CKKS" | "TFHE";
export type BlindModelDomain = "CreditScoring" | "MedicalTriage";
export type RingDegree = 4096 | 8192 | 16384 | 32768;
export type Locale = "en" | "vi";
export type CameraPreset = "HERO" | "NOISE_MACRO" | "ALU_CIRCUIT" | "TOP_RING";
export type AluGateId = "CORE" | "ADD" | "MULT" | "RELIN" | "BOOTSTRAP";

export interface NoiseStepPoint {
  step: number;
  depth: number;
  operation: string;
  noiseBits: number;
  remainingBudgetBits: number;
  noisePercentOfModulus: number;
  overflowed: boolean;
  bootstrapped: boolean;
  modulusBits: number;
}

export interface ToyDepthTrace {
  mulDepth: number;
  expectedModT: number;
  decryptedModT: number;
  exactMatch: boolean;
  maxAbsNoise: number;
  noiseBudgetBits: number;
  ratioToHalfQ: number;
}

export interface ToyRlweProof {
  ringDegreeN: number;
  ciphertextModulusQ: number;
  plaintextModulusT: number;
  plainA: number;
  plainB: number;
  decryptedSum: number;
  expectedSum: number;
  additiveExact: boolean;
  decryptedProduct: number;
  expectedProduct: number;
  multiplicativeExact: boolean;
  freshNoiseBits: number;
  afterAddNoiseBits: number;
  afterMulNoiseBits: number;
  overflowAtMultiplicationDepth: number;
  corruptedValueAtOverflow: number;
  overflowNoiseRatioToHalfQ: number;
  depthTrace: ToyDepthTrace[];
}

export interface NoiseBudgetRequest {
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  customLog2Q?: number;
  targetDepth: number;
  scaleBits: number;
  plaintextModulusT: number;
  enableBootstrapping: boolean;
  bootstrapThresholdBits: number;
  toyPlainA: number;
  toyPlainB: number;
}

export interface NoiseBudgetResponse {
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  effectiveLog2Q: number;
  initialNoiseBudgetBits: number;
  finalRemainingBudgetBits: number;
  maxSafeDepthWithoutBootstrap: number;
  bootstrapCount: number;
  decryptionSucceeded: boolean;
  healthStatus: string;
  curve: NoiseStepPoint[];
  toyProof: ToyRlweProof;
}

export interface BlindInferenceRequest {
  domain: BlindModelDomain;
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  features: [number, number, number, number, number];
  ensembleLayers: number;
  enableBootstrapping: boolean;
  scaleBits: number;
}

export interface BlindCircuitLayer {
  layerIndex: number;
  name: string;
  operation: string;
  depthAfter: number;
  remainingBudgetBits: number;
  latencyMs: number;
  bootstrapped: boolean;
  overflowed: boolean;
}

export interface LatencyBreakdown {
  keyGenAndEncryptMs: number;
  homomorphicEvalMs: number;
  bootstrappingMs: number;
  clientDecryptMs: number;
}

export interface SigmoidComparisonPoint {
  x: number;
  exactSigmoid: number;
  degree3Poly: number;
  absError: number;
}

export interface BlindInferenceResponse {
  domain: BlindModelDomain;
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  serverSawPlaintext: boolean;
  ciphertextCommitmentSha256: string;
  encryptedPayloadPreview: string;
  linearLogitPlaintext: number;
  exactSigmoidProbability: number;
  encryptedPolyProbability: number;
  plaintextPolyProbability: number;
  approximationError: number;
  noiseInducedError: number;
  decisionClass: string;
  decryptionValid: boolean;
  bootstrapTriggered: boolean;
  bootstrapCount: number;
  finalNoiseBudgetBits: number;
  totalLatencyMs: number;
  latency: LatencyBreakdown;
  circuitTrace: BlindCircuitLayer[];
  sigmoidCurve: SigmoidComparisonPoint[];
}

export interface SchemeBenchRow {
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  maxLog2Q: number;
  batchSlots: number;
  ciphertextSizeKb: number;
  evalKeySizeMb: number;
  addLatencyUs: number;
  multLatencyMs: number;
  rescaleLatencyMs: number;
  bootstrapLatencyMs: number;
  throughputOpsPerSec: number;
  maxDepthWithoutBootstrap: number;
  supportsApproxFloats: boolean;
  supportsExactIntegers: boolean;
  supportsUnlimitedDepthGateBootstrap: boolean;
  recommendedUseCase: string;
}

export interface SchemeBenchResponse {
  securityBits: number;
  targetDepth: number;
  rows: SchemeBenchRow[];
  fastestSchemeForDepth: string;
  highestThroughputScheme: string;
}

export interface SecurityFrontierPoint {
  ringDegreeN: RingDegree;
  maxLog2Q128: number;
  maxLog2Q192: number;
  maxLog2Q256: number;
}

export interface SecurityEstimateRequest {
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  log2Q: number;
  errorStdDevSigma: number;
  secretDistribution: "TERNARY" | "GAUSSIAN" | "BINARY";
  scaleBits: number;
  plaintextModulusT: number;
}

export interface SecurityEstimateResponse {
  scheme: FheScheme;
  ringDegreeN: RingDegree;
  log2Q: number;
  maxRecommendedLog2Q128: number;
  maxRecommendedLog2Q192: number;
  maxRecommendedLog2Q256: number;
  classicalSecurityBits: number;
  quantumSecurityBits: number;
  bkzBlockSizeBeta: number;
  hermiteRootFactorDelta: number;
  securityLevelLabel: string;
  isPostQuantumSafe: boolean;
  ciphertextExpansionRatio: number;
  relinearizationKeyMb: number;
  microsoftSealCpp: string;
  openFheCpp: string;
  frontierTable: SecurityFrontierPoint[];
}
