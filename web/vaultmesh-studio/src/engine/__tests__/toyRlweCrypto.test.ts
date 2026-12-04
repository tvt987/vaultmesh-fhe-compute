import { describe, expect, it } from "vitest";
import {
  centeredModBig,
  runToyRlweVerificationProof,
  TOY_DELTA,
  TOY_PLAIN_T,
  toyDecryptAndMeasureNoise,
  toyEncrypt,
  toyHomomorphicAdd,
  toyHomomorphicMultiply,
  toyKeyGen
} from "../toyRlweCrypto";

describe("ToyRlweCryptoEngine — Exact Z_q[X]/(X^16+1) Arithmetic", () => {
  it.each([0, 1, 5, 11, 16])("round-trips fresh encryption/decryption for m=%i", (m) => {
    const keys = toyKeyGen(0x5a17f4e1);
    const ct = toyEncrypt(m, keys, 0x100 + m);
    const res = toyDecryptAndMeasureNoise(ct, keys.secretKey, m);
    expect(res.decryptedConstant).toBe(m);
    expect(res.maxAbsNoise).toBeLessThan(Number(TOY_DELTA) / 2);
    expect(res.noiseBudgetBits).toBeGreaterThan(10);
    expect(res.ratioToHalfQ).toBeLessThan(0.01);
  });

  it.each([
    [5, 3],
    [9, 11],
    [14, 15],
    [0, 7]
  ])("verifies exact homomorphic addition Dec(Enc(%i)+Enc(%i))", (a, b) => {
    const proof = runToyRlweVerificationProof(a, b);
    expect(proof.additiveExact).toBe(true);
    expect(proof.decryptedSum).toBe((a + b) % TOY_PLAIN_T);
  });

  it.each([
    [5, 3],
    [7, 4],
    [11, 13],
    [2, 8]
  ])("verifies exact homomorphic multiplication Dec(Enc(%i)*Enc(%i))", (a, b) => {
    const proof = runToyRlweVerificationProof(a, b);
    expect(proof.multiplicativeExact).toBe(true);
    expect(proof.decryptedProduct).toBe((a * b) % TOY_PLAIN_T);
  });

  it("proves repeated homomorphic multiplication triggers real noise overflow past Q/(2t)", () => {
    const proof = runToyRlweVerificationProof(5, 3);
    expect(proof.depthTrace.length).toBe(6);
    expect(proof.depthTrace[0].exactMatch).toBe(true);
    expect(proof.depthTrace[1].exactMatch).toBe(true);
    expect(proof.overflowAtMultiplicationDepth).toBeGreaterThanOrEqual(2);
    expect(proof.overflowNoiseRatioToHalfQ).toBeGreaterThanOrEqual(1);
  });

  it("proves multiplicative noise strictly exceeds additive and fresh noise", () => {
    const proof = runToyRlweVerificationProof(6, 4);
    expect(proof.afterMulNoiseBits).toBeGreaterThan(proof.freshNoiseBits);
    expect(proof.afterMulNoiseBits).toBeGreaterThan(proof.afterAddNoiseBits);
  });

  it("satisfies commutativity for homomorphic add and multiply", () => {
    const keys = toyKeyGen();
    const ctA = toyEncrypt(6, keys, 111);
    const ctB = toyEncrypt(9, keys, 222);

    const addAB = toyDecryptAndMeasureNoise(toyHomomorphicAdd(ctA, ctB), keys.secretKey, 15);
    const addBA = toyDecryptAndMeasureNoise(toyHomomorphicAdd(ctB, ctA), keys.secretKey, 15);
    expect(addAB.decryptedConstant).toBe(15);
    expect(addBA.decryptedConstant).toBe(15);

    const expectedMul = (6 * 9) % TOY_PLAIN_T;
    const mulAB = toyDecryptAndMeasureNoise(
      toyHomomorphicMultiply(ctA, ctB, keys.rlk),
      keys.secretKey,
      expectedMul
    );
    const mulBA = toyDecryptAndMeasureNoise(
      toyHomomorphicMultiply(ctB, ctA, keys.rlk),
      keys.secretKey,
      expectedMul
    );
    expect(mulAB.decryptedConstant).toBe(expectedMul);
    expect(mulBA.decryptedConstant).toBe(expectedMul);
  });

  it("normalizes centered residues modulo prime modulus", () => {
    expect(centeredModBig(0n, 17n)).toBe(0n);
    expect(centeredModBig(16n, 17n)).toBe(-1n);
    expect(centeredModBig(8n, 17n)).toBe(8n);
    expect(centeredModBig(9n, 17n)).toBe(-8n);
    expect(centeredModBig(-20n, 17n)).toBe(-3n);
  });
});
