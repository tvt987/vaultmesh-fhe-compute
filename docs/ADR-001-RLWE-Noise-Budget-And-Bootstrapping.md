# ADR-001: RLWE Noise-Budget Accounting, Toy-Ring Exact Verification & Bootstrapping Refresh

- **Status:** Accepted
- **Date:** 2026-12-04
- **Authors:** Truong Van Tinh (VaultMesh FHE Compute v3.0)

## Context

In Ring Learning With Errors (RLWE) Fully Homomorphic Encryption schemes (`BFV`, `CKKS`, `TFHE`), every fresh ciphertext embeds a small discrete Gaussian or ternary error polynomial $e \in R_Q = \mathbb{Z}_Q[X] / (X^N + 1)$. While homomorphic addition grows error linearly ($\|e_1 + e_2\|_\infty \le \|e_1\|_\infty + \|e_2\|_\infty$), homomorphic ciphertext-ciphertext multiplication scales error multiplicatively by the plaintext modulus $t$ (in BFV) or consumes a prime limb of bit-length $\log_2(\Delta)$ during rescaling (in CKKS).

Once accumulated noise crosses the decryption boundary ($t \|v\|_\infty \ge Q/2$ in BFV or remaining modulus drops below the scaling precision in CKKS), decryption silently wraps modulo $Q$ and corrupts the recovered plaintext.

## Decision

1. **Dual-Layer Verification Architecture:**
   - **Production Parameter Model (`RlweSchemeEngine`):** Calibrated directly against the HomomorphicEncryption.org Standard Security Tables for ternary secrets across $N \in \{4096, 8192, 16384, 32768\}$ ($\log_2 Q \in \{109, 218, 438, 881\}$ at 128-bit classical security). Models fresh noise, multiplicative depth cost per scheme (`BFV`, `CKKS`, `TFHE`), and sawtooth bootstrapping refresh restoration.
   - **Exact Toy-Ring Cryptographic Proof (`ToyRlweCryptoEngine`):** Implements genuine negacyclic polynomial arithmetic over $\mathbb{Z}_q[X] / (X^{16} + 1)$ ($t = 17$, $\Delta = 2^{18}$, $q = 17 \cdot 2^{18}$) using exact `BigInteger` / `BigInt` convolution and base-$16$ gadget relinearization keys. Proves `Dec(Enc(a) + Enc(b)) == (a + b) mod t` and `Dec(Enc(a) * Enc(b)) == (a * b) mod t`, and deterministically drives repeated multiplication until infinity-norm noise genuinely crosses $\Delta / 2$ (ratio $\ge 1.0$) causing observable bit-flip corruption.

2. **Bootstrapping Trigger Policy:**
   - For leveled `CKKS` and `BFV` circuits, bootstrapping (`CoeffToSlot -> EvalMod -> SlotToCoeff`) is triggered proactively whenever remaining budget minus next multiplication cost drops below `BootstrapThresholdBits`, restoring a fresh sawtooth noise margin at the cost of a single bootstrapping latency spike.
   - For `TFHE`, gate-level Programmable Bootstrapping (`PBS`) refreshes ciphertext variance after each non-linear LUT operation, enabling unbounded multiplicative depth at lower SIMD slot density (`1 slot`).

3. **Cross-Runtime Digital Twin Parity:**
   - Identical deterministic PRNG (`LCG 1664525 / 1013904223`), exact `BigInteger`/`BigInt` arithmetic, and identical noise/security formulas are shared between the `.NET 10` Minimal API backend and the client-side React/TypeScript workbench, verified by 110 automated CI tests.

## Consequences

- Engineers can inspect real polynomial noise exhaustion and visually verify bootstrapping recovery in 3D before committing parameter sets to Microsoft SEAL or OpenFHE C++ builds.
- The browser studio operates 100% locally with zero plaintext ever transmitted to external servers.
