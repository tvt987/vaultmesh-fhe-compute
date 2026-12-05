import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  analyzeNoiseBudget,
  estimateLatticeSecurity,
  evaluateBlindInference,
  getMaxLog2Q,
  runSchemeBenchmark
} from "../fheEngine";
import {
  runToyRlweVerificationProof,
  TOY_DELTA,
  TOY_MOD_Q,
  TOY_PLAIN_T,
  TOY_RING_N
} from "../toyRlweCrypto";
import type {
  BlindInferenceRequest,
  NoiseBudgetRequest,
  RingDegree,
  SecurityEstimateRequest
} from "../types";

interface GoldenVectorsFile {
  schemaVersion: string;
  project: string;
  toyRingConstants: {
    ringDegreeN: number;
    plaintextModulusT: number;
    delta: number;
    ciphertextModulusQ: number;
  };
  securityFrontierTable: Array<{
    ringDegreeN: RingDegree;
    securityBits: 128 | 192 | 256;
    expectedMaxLog2Q: number;
  }>;
  toyRlweProofs: Array<{
    id: string;
    input: { plainA: number; plainB: number };
    expected: ReturnType<typeof runToyRlweVerificationProof>;
  }>;
  noiseBudgetScenarios: Array<{
    id: string;
    input: NoiseBudgetRequest;
    expected: {
      effectiveLog2Q: number;
      initialNoiseBudgetBits: number;
      finalRemainingBudgetBits: number;
      maxSafeDepthWithoutBootstrap: number;
      bootstrapCount: number;
      decryptionSucceeded: boolean;
      healthStatus: string;
      curveLength: number;
      freshNoiseBits: number;
      afterAddNoiseBits: number;
      afterAddRemainingBits: number;
      firstBootstrapStep: {
        step: number;
        depth: number;
        operation: string;
        noiseBits: number;
        remainingBudgetBits: number;
        bootstrapped: boolean;
      } | null;
      lastStep: {
        step: number;
        depth: number;
        operation: string;
        noiseBits: number;
        remainingBudgetBits: number;
        overflowed: boolean;
      };
    };
  }>;
  securityEstimates: Array<{
    id: string;
    input: SecurityEstimateRequest;
    expected: {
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
    };
  }>;
  schemeBenchmarks: Array<{
    id: string;
    input: { targetDepth: number; securityBits: 128 | 192 | 256 };
    expected: {
      fastestSchemeForDepth: string;
      highestThroughputScheme: string;
      rows: Array<{
        scheme: string;
        ringDegreeN: number;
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
      }>;
    };
  }>;
  blindInferenceScenarios: Array<{
    id: string;
    input: BlindInferenceRequest;
    expected: {
      serverSawPlaintext: boolean;
      ciphertextCommitmentSha256: string;
      linearLogitPlaintext: number;
      exactSigmoidProbability: number;
      plaintextPolyProbability: number;
      encryptedPolyProbability: number;
      approximationError: number;
      noiseInducedError: number;
      decisionClass: string;
      decryptionValid: boolean;
      bootstrapTriggered: boolean;
      bootstrapCount: number;
      finalNoiseBudgetBits: number;
      totalLatencyMs: number;
      circuitLayerCount: number;
    };
  }>;
}

const GOLDEN_PATH = resolve(process.cwd(), "../../tests/golden_vectors.json");
const GOLDEN: GoldenVectorsFile = JSON.parse(readFileSync(GOLDEN_PATH, "utf8"));

describe("Shared tests/golden_vectors.json Cross-Language Parity (FE Vitest <-> .NET 10 xUnit)", () => {
  it("locks canonical Toy-Ring Z_q[X]/(X^16+1) cryptographic constants", () => {
    expect(GOLDEN.project).toBe("vaultmesh-fhe-compute");
    expect(TOY_RING_N).toBe(GOLDEN.toyRingConstants.ringDegreeN);
    expect(TOY_PLAIN_T).toBe(GOLDEN.toyRingConstants.plaintextModulusT);
    expect(Number(TOY_DELTA)).toBe(GOLDEN.toyRingConstants.delta);
    expect(Number(TOY_MOD_Q)).toBe(GOLDEN.toyRingConstants.ciphertextModulusQ);
  });

  describe("HomomorphicEncryption.org Security Frontier Table (128/192/256-bit)", () => {
    it.each(GOLDEN.securityFrontierTable)(
      "matches max log2(Q) for N=$ringDegreeN at $securityBits-bit => $expectedMaxLog2Q",
      ({ ringDegreeN, securityBits, expectedMaxLog2Q }) => {
        expect(getMaxLog2Q(ringDegreeN, securityBits)).toBe(expectedMaxLog2Q);
      }
    );
  });

  describe("Exact BigInt Toy-Ring Z_q[X]/(X^16+1) Homomorphic Proofs & Overflow Corruption", () => {
    it.each(GOLDEN.toyRlweProofs)(
      "matches exact Toy-Ring proof $id (a=$input.plainA, b=$input.plainB)",
      ({ input, expected }) => {
        const actual = runToyRlweVerificationProof(input.plainA, input.plainB);
        expect(actual.ringDegreeN).toBe(expected.ringDegreeN);
        expect(actual.ciphertextModulusQ).toBe(expected.ciphertextModulusQ);
        expect(actual.plaintextModulusT).toBe(expected.plaintextModulusT);
        expect(actual.decryptedSum).toBe(expected.decryptedSum);
        expect(actual.expectedSum).toBe(expected.expectedSum);
        expect(actual.additiveExact).toBe(true);
        expect(actual.decryptedProduct).toBe(expected.decryptedProduct);
        expect(actual.expectedProduct).toBe(expected.expectedProduct);
        expect(actual.multiplicativeExact).toBe(true);
        expect(actual.freshNoiseBits).toBeCloseTo(expected.freshNoiseBits, 2);
        expect(actual.afterAddNoiseBits).toBeCloseTo(expected.afterAddNoiseBits, 2);
        expect(actual.afterMulNoiseBits).toBeCloseTo(expected.afterMulNoiseBits, 2);
        expect(actual.overflowAtMultiplicationDepth).toBe(expected.overflowAtMultiplicationDepth);
        expect(actual.corruptedValueAtOverflow).toBe(expected.corruptedValueAtOverflow);
        expect(actual.overflowNoiseRatioToHalfQ).toBeCloseTo(expected.overflowNoiseRatioToHalfQ, 3);
        expect(actual.depthTrace).toHaveLength(expected.depthTrace.length);
        for (let i = 0; i < expected.depthTrace.length; i++) {
          const act = actual.depthTrace[i];
          const exp = expected.depthTrace[i];
          expect(act.mulDepth).toBe(exp.mulDepth);
          expect(act.expectedModT).toBe(exp.expectedModT);
          expect(act.decryptedModT).toBe(exp.decryptedModT);
          expect(act.exactMatch).toBe(exp.exactMatch);
          expect(act.maxAbsNoise).toBe(exp.maxAbsNoise);
          expect(act.noiseBudgetBits).toBeCloseTo(exp.noiseBudgetBits, 2);
          expect(act.ratioToHalfQ).toBeCloseTo(exp.ratioToHalfQ, 3);
        }
      }
    );
  });

  describe("BFV / CKKS / TFHE Noise-Budget Growth & Sawtooth Bootstrapping Vectors", () => {
    it.each(GOLDEN.noiseBudgetScenarios)(
      "matches noise-budget trajectory for $id",
      ({ input, expected }) => {
        const actual = analyzeNoiseBudget(input);
        expect(actual.effectiveLog2Q).toBeCloseTo(expected.effectiveLog2Q, 2);
        expect(actual.initialNoiseBudgetBits).toBeCloseTo(expected.initialNoiseBudgetBits, 2);
        expect(actual.finalRemainingBudgetBits).toBeCloseTo(expected.finalRemainingBudgetBits, 2);
        expect(actual.maxSafeDepthWithoutBootstrap).toBe(expected.maxSafeDepthWithoutBootstrap);
        expect(actual.bootstrapCount).toBe(expected.bootstrapCount);
        expect(actual.decryptionSucceeded).toBe(expected.decryptionSucceeded);
        expect(actual.healthStatus).toBe(expected.healthStatus);
        expect(actual.curve).toHaveLength(expected.curveLength);
        expect(actual.curve[0].noiseBits).toBeCloseTo(expected.freshNoiseBits, 2);
        expect(actual.curve[1].noiseBits).toBeCloseTo(expected.afterAddNoiseBits, 2);
        expect(actual.curve[1].remainingBudgetBits).toBeCloseTo(expected.afterAddRemainingBits, 2);

        const actualBoot = actual.curve.find((p) => p.bootstrapped) ?? null;
        if (expected.firstBootstrapStep === null) {
          expect(actualBoot).toBeNull();
        } else {
          expect(actualBoot).not.toBeNull();
          expect(actualBoot!.step).toBe(expected.firstBootstrapStep.step);
          expect(actualBoot!.depth).toBe(expected.firstBootstrapStep.depth);
          expect(actualBoot!.operation).toBe(expected.firstBootstrapStep.operation);
          expect(actualBoot!.remainingBudgetBits).toBeCloseTo(
            expected.firstBootstrapStep.remainingBudgetBits,
            2
          );
        }

        const last = actual.curve[actual.curve.length - 1];
        expect(last.step).toBe(expected.lastStep.step);
        expect(last.depth).toBe(expected.lastStep.depth);
        expect(last.operation).toBe(expected.lastStep.operation);
        expect(last.overflowed).toBe(expected.lastStep.overflowed);
      }
    );
  });

  describe("Core-SVP BKZ Lattice Security Estimator Vectors", () => {
    it.each(GOLDEN.securityEstimates)(
      "matches lattice security estimate for $id",
      ({ input, expected }) => {
        const actual = estimateLatticeSecurity(input);
        expect(actual.maxRecommendedLog2Q128).toBe(expected.maxRecommendedLog2Q128);
        expect(actual.maxRecommendedLog2Q192).toBe(expected.maxRecommendedLog2Q192);
        expect(actual.maxRecommendedLog2Q256).toBe(expected.maxRecommendedLog2Q256);
        expect(actual.classicalSecurityBits).toBeCloseTo(expected.classicalSecurityBits, 1);
        expect(actual.quantumSecurityBits).toBeCloseTo(expected.quantumSecurityBits, 1);
        expect(actual.bkzBlockSizeBeta).toBe(expected.bkzBlockSizeBeta);
        expect(actual.hermiteRootFactorDelta).toBeCloseTo(expected.hermiteRootFactorDelta, 5);
        expect(actual.securityLevelLabel).toBe(expected.securityLevelLabel);
        expect(actual.isPostQuantumSafe).toBe(expected.isPostQuantumSafe);
        expect(actual.ciphertextExpansionRatio).toBeCloseTo(expected.ciphertextExpansionRatio, 2);
        expect(actual.relinearizationKeyMb).toBeCloseTo(expected.relinearizationKeyMb, 2);
      }
    );
  });

  describe("SIMD Batch Slot Throughput & Bootstrapping Latency Benchmark Vectors", () => {
    it.each(GOLDEN.schemeBenchmarks)(
      "matches all 12 scheme benchmark rows for $id",
      ({ input, expected }) => {
        const actual = runSchemeBenchmark(input.targetDepth, input.securityBits);
        expect(actual.fastestSchemeForDepth).toBe(expected.fastestSchemeForDepth);
        expect(actual.highestThroughputScheme).toBe(expected.highestThroughputScheme);
        expect(actual.rows).toHaveLength(expected.rows.length);

        for (let i = 0; i < expected.rows.length; i++) {
          const act = actual.rows[i];
          const exp = expected.rows[i];
          expect(act.scheme).toBe(exp.scheme);
          expect(act.ringDegreeN).toBe(exp.ringDegreeN);
          expect(act.maxLog2Q).toBe(exp.maxLog2Q);
          expect(act.batchSlots).toBe(exp.batchSlots);
          expect(act.ciphertextSizeKb).toBeCloseTo(exp.ciphertextSizeKb, 1);
          expect(act.evalKeySizeMb).toBeCloseTo(exp.evalKeySizeMb, 2);
          expect(act.addLatencyUs).toBeCloseTo(exp.addLatencyUs, 1);
          expect(act.multLatencyMs).toBeCloseTo(exp.multLatencyMs, 2);
          expect(act.rescaleLatencyMs).toBeCloseTo(exp.rescaleLatencyMs, 2);
          expect(act.bootstrapLatencyMs).toBeCloseTo(exp.bootstrapLatencyMs, 1);
          expect(act.throughputOpsPerSec).toBe(exp.throughputOpsPerSec);
          expect(act.maxDepthWithoutBootstrap).toBe(exp.maxDepthWithoutBootstrap);
        }
      }
    );
  });

  describe("Blind Encrypted AI Inference Commitment & Polynomial Evaluation Vectors", () => {
    it.each(GOLDEN.blindInferenceScenarios)(
      "matches blind encrypted inference vector $id",
      ({ input, expected }) => {
        const actual = evaluateBlindInference(input);
        expect(actual.serverSawPlaintext).toBe(false);
        expect(actual.ciphertextCommitmentSha256).toBe(expected.ciphertextCommitmentSha256);
        expect(actual.linearLogitPlaintext).toBeCloseTo(expected.linearLogitPlaintext, 4);
        expect(actual.exactSigmoidProbability).toBeCloseTo(expected.exactSigmoidProbability, 4);
        expect(actual.plaintextPolyProbability).toBeCloseTo(expected.plaintextPolyProbability, 4);
        expect(actual.encryptedPolyProbability).toBeCloseTo(expected.encryptedPolyProbability, 4);
        expect(actual.approximationError).toBeCloseTo(expected.approximationError, 4);
        expect(actual.noiseInducedError).toBeCloseTo(expected.noiseInducedError, 5);
        expect(actual.decisionClass).toBe(expected.decisionClass);
        expect(actual.decryptionValid).toBe(expected.decryptionValid);
        expect(actual.bootstrapTriggered).toBe(expected.bootstrapTriggered);
        expect(actual.bootstrapCount).toBe(expected.bootstrapCount);
        expect(actual.finalNoiseBudgetBits).toBeCloseTo(expected.finalNoiseBudgetBits, 2);
        expect(actual.totalLatencyMs).toBeCloseTo(expected.totalLatencyMs, 1);
        expect(actual.circuitTrace).toHaveLength(expected.circuitLayerCount);
      }
    );
  });
});
