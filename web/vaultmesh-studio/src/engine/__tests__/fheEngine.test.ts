import { describe, expect, it } from "vitest";
import {
  analyzeNoiseBudget,
  estimateLatticeSecurity,
  evaluateBlindInference,
  exactSigmoid,
  getDefaultFeatures,
  getMaxLog2Q,
  logisticPolyDeg3,
  runSchemeBenchmark,
  sha256HexSync
} from "../fheEngine";

describe("VaultMesh FHE Digital Twin Engine", () => {
  it.each([
    [4096, 128, 109],
    [8192, 128, 218],
    [16384, 128, 438],
    [32768, 128, 881],
    [16384, 192, 305],
    [32768, 256, 476]
  ] as const)("matches HomomorphicEncryption.org max log2(Q) for N=%i at %i-bit", (n, sec, expected) => {
    expect(getMaxLog2Q(n, sec)).toBe(expected);
  });

  it("matches NIST FIPS 180-4 SHA-256 test vector exactly", () => {
    expect(sha256HexSync("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });

  it("overflows noise budget on deep CKKS circuit without bootstrapping", () => {
    const res = analyzeNoiseBudget({
      scheme: "CKKS",
      ringDegreeN: 8192,
      targetDepth: 10,
      scaleBits: 40,
      plaintextModulusT: 65537,
      enableBootstrapping: false,
      bootstrapThresholdBits: 42,
      toyPlainA: 5,
      toyPlainB: 3
    });
    expect(res.decryptionSucceeded).toBe(false);
    expect(res.healthStatus).toBe("NOISE_OVERFLOW_CORRUPTED");
    expect(res.finalRemainingBudgetBits).toBe(0);
    expect(res.curve.some((p) => p.overflowed)).toBe(true);
  });

  it("restores noise budget when bootstrapping refresh is enabled", () => {
    const res = analyzeNoiseBudget({
      scheme: "CKKS",
      ringDegreeN: 16384,
      targetDepth: 16,
      scaleBits: 40,
      plaintextModulusT: 65537,
      enableBootstrapping: true,
      bootstrapThresholdBits: 48,
      toyPlainA: 5,
      toyPlainB: 3
    });
    expect(res.decryptionSucceeded).toBe(true);
    expect(res.bootstrapCount).toBeGreaterThanOrEqual(1);
    expect(res.healthStatus).toBe("BOOTSTRAPPED_HEALTHY");
    expect(res.finalRemainingBudgetBits).toBeGreaterThan(0);
    expect(res.curve.some((p) => p.bootstrapped)).toBe(true);
  });

  it("verifies shallow BFV circuit cleanly without bootstrapping", () => {
    const res = analyzeNoiseBudget({
      scheme: "BFV",
      ringDegreeN: 16384,
      targetDepth: 6,
      scaleBits: 40,
      plaintextModulusT: 65537,
      enableBootstrapping: false,
      bootstrapThresholdBits: 42,
      toyPlainA: 7,
      toyPlainB: 4
    });
    expect(res.decryptionSucceeded).toBe(true);
    expect(res.bootstrapCount).toBe(0);
    expect(res.healthStatus).toBe("VERIFIED_SAFE");
    expect(res.finalRemainingBudgetBits).toBeGreaterThan(100);
  });

  it("sustains TFHE depth 24 using Programmable Bootstrapping (PBS)", () => {
    const res = analyzeNoiseBudget({
      scheme: "TFHE",
      ringDegreeN: 8192,
      targetDepth: 24,
      scaleBits: 40,
      plaintextModulusT: 65537,
      enableBootstrapping: true,
      bootstrapThresholdBits: 42,
      toyPlainA: 5,
      toyPlainB: 3
    });
    expect(res.decryptionSucceeded).toBe(true);
    expect(res.bootstrapCount).toBeGreaterThanOrEqual(6);
    expect(res.curve.some((p) => p.operation === "TFHE_PBS_REFRESH")).toBe(true);
  });

  it("increases max safe multiplicative depth monotonically with ring degree N", () => {
    const depths = ([4096, 8192, 16384, 32768] as const).map(
      (n) =>
        analyzeNoiseBudget({
          scheme: "CKKS",
          ringDegreeN: n,
          targetDepth: 4,
          scaleBits: 40,
          plaintextModulusT: 65537,
          enableBootstrapping: false,
          bootstrapThresholdBits: 42,
          toyPlainA: 5,
          toyPlainB: 3
        }).maxSafeDepthWithoutBootstrap
    );
    expect(depths[0]).toBeLessThan(depths[1]);
    expect(depths[1]).toBeLessThan(depths[2]);
    expect(depths[2]).toBeLessThan(depths[3]);
  });

  it("evaluates degree-3 minimax logistic polynomial 0.5 + 0.197x - 0.004x^3 accurately", () => {
    expect(logisticPolyDeg3(0)).toBeCloseTo(0.5, 6);
    expect(logisticPolyDeg3(1.5)).toBeCloseTo(0.5 + 0.197 * 1.5 - 0.004 * 3.375, 8);
    expect(Math.abs(logisticPolyDeg3(1.2) - exactSigmoid(1.2))).toBeLessThan(0.04);
  });

  it("evaluates blind credit scoring with zero plaintext exposure", () => {
    const res = evaluateBlindInference({
      domain: "CreditScoring",
      scheme: "CKKS",
      ringDegreeN: 16384,
      features: [0.2, 0.15, 0.92, 0.85, 0.78],
      ensembleLayers: 1,
      enableBootstrapping: false,
      scaleBits: 40
    });
    expect(res.serverSawPlaintext).toBe(false);
    expect(res.decryptionValid).toBe(true);
    expect(res.ciphertextCommitmentSha256).toHaveLength(64);
    expect(res.decisionClass).toBe("APPROVE_PRIME");
    expect(res.approximationError).toBeLessThan(0.04);
    expect(res.noiseInducedError).toBeLessThan(0.002);
    expect(res.sigmoidCurve).toHaveLength(33);
  });

  it("classifies high-risk medical triage accurately under blind CKKS inference", () => {
    const res = evaluateBlindInference({
      domain: "MedicalTriage",
      scheme: "CKKS",
      ringDegreeN: 16384,
      features: [0.92, 0.85, 0.95, 0.88, 0.8],
      ensembleLayers: 1,
      enableBootstrapping: true,
      scaleBits: 40
    });
    expect(res.serverSawPlaintext).toBe(false);
    expect(res.decryptionValid).toBe(true);
    expect(res.decisionClass).toBe("CRITICAL_ICU_ALERT");
    expect(res.encryptedPolyProbability).toBeGreaterThanOrEqual(0.7);
  });

  it("classifies low-risk medical triage cleanly", () => {
    const res = evaluateBlindInference({
      domain: "MedicalTriage",
      scheme: "CKKS",
      ringDegreeN: 16384,
      features: [0.1, 0.12, 0.08, 0.05, 0.15],
      ensembleLayers: 1,
      enableBootstrapping: false,
      scaleBits: 40
    });
    expect(res.decryptionValid).toBe(true);
    expect(res.decisionClass).toBe("LOW_RISK_MONITOR");
  });

  it("corrupts deep ensemble prediction when bootstrapping is disabled", () => {
    const res = evaluateBlindInference({
      domain: "CreditScoring",
      scheme: "CKKS",
      ringDegreeN: 8192,
      features: [0.22, 0.18, 0.9, 0.82, 0.75],
      ensembleLayers: 4,
      enableBootstrapping: false,
      scaleBits: 40
    });
    expect(res.decryptionValid).toBe(false);
    expect(res.decisionClass).toBe("CORRUPTED_NOISE_OVERFLOW");
    expect(res.finalNoiseBudgetBits).toBe(0);
    expect(res.noiseInducedError).toBeGreaterThanOrEqual(0.15);
  });

  it("recovers exact blind inference accuracy on deep ensemble with bootstrapping", () => {
    const res = evaluateBlindInference({
      domain: "CreditScoring",
      scheme: "CKKS",
      ringDegreeN: 16384,
      features: [0.22, 0.18, 0.9, 0.82, 0.75],
      ensembleLayers: 5,
      enableBootstrapping: true,
      scaleBits: 40
    });
    expect(res.decryptionValid).toBe(true);
    expect(res.bootstrapTriggered).toBe(true);
    expect(res.bootstrapCount).toBeGreaterThanOrEqual(1);
    expect(res.noiseInducedError).toBeLessThan(0.002);
    expect(res.latency.bootstrappingMs).toBeGreaterThan(0);
  });

  it("produces deterministic commitment digest that changes when inputs change", () => {
    const base = evaluateBlindInference({
      domain: "CreditScoring",
      scheme: "CKKS",
      ringDegreeN: 16384,
      features: getDefaultFeatures("CreditScoring"),
      ensembleLayers: 1,
      enableBootstrapping: false,
      scaleBits: 40
    });
    const same = evaluateBlindInference({
      domain: "CreditScoring",
      scheme: "CKKS",
      ringDegreeN: 16384,
      features: getDefaultFeatures("CreditScoring"),
      ensembleLayers: 1,
      enableBootstrapping: false,
      scaleBits: 40
    });
    const diff = evaluateBlindInference({
      domain: "CreditScoring",
      scheme: "CKKS",
      ringDegreeN: 16384,
      features: [0.95, 0.22, 0.88, 0.76, 0.64],
      ensembleLayers: 1,
      enableBootstrapping: false,
      scaleBits: 40
    });
    expect(base.ciphertextCommitmentSha256).toBe(same.ciphertextCommitmentSha256);
    expect(base.ciphertextCommitmentSha256).not.toBe(diff.ciphertextCommitmentSha256);
  });

  it("benchmarks all 12 BFV/CKKS/TFHE x RingDegree combinations accurately", () => {
    const bench = runSchemeBenchmark(8, 128);
    expect(bench.rows).toHaveLength(12);
    expect(bench.rows.filter((r) => r.scheme === "BFV")).toHaveLength(4);
    expect(bench.rows.filter((r) => r.scheme === "CKKS")).toHaveLength(4);
    expect(bench.rows.filter((r) => r.scheme === "TFHE")).toHaveLength(4);

    const ckks16 = bench.rows.find((r) => r.scheme === "CKKS" && r.ringDegreeN === 16384)!;
    const tfhe16 = bench.rows.find((r) => r.scheme === "TFHE" && r.ringDegreeN === 16384)!;
    expect(ckks16.supportsApproxFloats).toBe(true);
    expect(ckks16.batchSlots).toBe(8192);
    expect(tfhe16.supportsUnlimitedDepthGateBootstrap).toBe(true);
    expect(tfhe16.bootstrapLatencyMs).toBeLessThan(ckks16.bootstrapLatencyMs);
  });

  it.each([
    [4096, 109, "HE_STD_128_POST_QUANTUM", true],
    [16384, 305, "HE_STD_192_POST_QUANTUM", true],
    [32768, 476, "HE_STD_256_POST_QUANTUM", true],
    [8192, 420, "OVER_MODULUS_INSECURE", false]
  ] as const)("classifies RLWE lattice security for N=%i, log2Q=%i", (n, q, label, safe) => {
    const est = estimateLatticeSecurity({
      scheme: "CKKS",
      ringDegreeN: n,
      log2Q: q,
      errorStdDevSigma: 3.2,
      secretDistribution: "TERNARY",
      scaleBits: 40,
      plaintextModulusT: 65537
    });
    expect(est.securityLevelLabel).toBe(label);
    expect(est.isPostQuantumSafe).toBe(safe);
    expect(est.quantumSecurityBits).toBeLessThan(est.classicalSecurityBits);
  });

  it("generates valid Microsoft SEAL and OpenFHE C++ snippets for CKKS, BFV, and TFHE", () => {
    const ckks = estimateLatticeSecurity({
      scheme: "CKKS",
      ringDegreeN: 16384,
      log2Q: 438,
      errorStdDevSigma: 3.2,
      secretDistribution: "TERNARY",
      scaleBits: 40,
      plaintextModulusT: 65537
    });
    expect(ckks.microsoftSealCpp).toContain("scheme_type::ckks");
    expect(ckks.openFheCpp).toContain("CryptoContextCKKSRNS");
    expect(ckks.openFheCpp).toContain("EvalBootstrapSetup");

    const bfv = estimateLatticeSecurity({
      scheme: "BFV",
      ringDegreeN: 8192,
      log2Q: 218,
      errorStdDevSigma: 3.2,
      secretDistribution: "TERNARY",
      scaleBits: 40,
      plaintextModulusT: 65537
    });
    expect(bfv.microsoftSealCpp).toContain("scheme_type::bfv");
    expect(bfv.openFheCpp).toContain("CryptoContextBFVRNS");

    const tfhe = estimateLatticeSecurity({
      scheme: "TFHE",
      ringDegreeN: 4096,
      log2Q: 64,
      errorStdDevSigma: 3.2,
      secretDistribution: "TERNARY",
      scaleBits: 40,
      plaintextModulusT: 65537
    });
    expect(tfhe.openFheCpp).toContain("BinFHEContext");
  });
});
