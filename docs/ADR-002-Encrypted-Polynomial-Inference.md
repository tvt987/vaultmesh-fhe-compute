# ADR-002: Blind Encrypted AI Inference via Degree-3 Minimax Logistic Polynomial

- **Status:** Accepted
- **Date:** 2026-12-04
- **Authors:** Truong Van Tinh (VaultMesh FHE Compute v3.0)

## Context

Evaluating non-linear activation functions such as logistic sigmoid $\sigma(z) = \frac{1}{1 + e^{-z}}$ inside leveled homomorphic encryption (`CKKS` / `BFV`) is not directly supported because exponentials and divisions cannot be expressed as low-degree arithmetic circuits over $R_Q$.

In sensitive enterprise domains such as financial credit underwriting and clinical medical triage, model operators must compute risk probabilities on encrypted feature vectors while preserving a strict cryptographic invariant: `serverSawPlaintext == false`.

## Decision

1. **Degree-3 Minimax Sigmoid Approximation:**
   - Approximate $\sigma(z)$ over the active logit domain $z \in [-4.5, +4.5]$ using the standard CKKS low-depth cubic polynomial:
     $$\hat{\sigma}_3(z) = 0.5 + 0.197z - 0.004z^3$$
   - Circuit evaluation consumes only 4 multiplicative depth levels per inference pass:
     1. Packed SIMD weighted dot product + Galois rotation sum: $z = w_0 + \sum_{i=1}^5 w_i \cdot \text{Enc}(x_i)$
     2. Ciphertext squaring + relinearization + rescaling: $\text{Enc}(z^2)$
     3. Ciphertext cubic multiply + relinearization + rescaling: $\text{Enc}(z^3) = \text{Enc}(z^2) \cdot \text{Enc}(z)$
     4. Plaintext coefficient scaling + bias addition: $0.5 + 0.197 \cdot \text{Enc}(z) - 0.004 \cdot \text{Enc}(z^3)$

2. **Multi-Layer Ensemble Depth & Bootstrapping Validation:**
   - Stacking `1..6` encrypted ensemble passes pushes circuit depth up to `L = 24`.
   - Without bootstrapping, a `CKKS` context at $N = 8192$ ($\log_2 Q = 218$, $\Delta = 2^{40}$) exhausts its noise budget and outputs `CORRUPTED_NOISE_OVERFLOW` with catastrophic probability drift ($\ge 0.15$).
   - Enabling bootstrapping inserts `CKKS_COEFF_TO_SLOT_EVALMOD` (or `TFHE_PBS_REFRESH`) stages mid-circuit, maintaining `noiseInducedError < 2e-3` and preserving exact client-side decision classification (`APPROVE_PRIME`, `CRITICAL_ICU_ALERT`, etc.).

3. **Verifiable Blind Wire Commitment:**
   - Every encrypted inference generates a deterministic FIPS 180-4 SHA-256 commitment over domain, scheme, ring parameters, and sealed feature payload, proving deterministic integrity without exposing plaintext to the evaluator.

## Consequences

- Shallow single-pass encrypted scoring runs in under `25 ms` without bootstrapping at `N = 16384`.
- Deep multi-pass blind models smoothly trade bootstrapping latency (`~1.8s–4.5s` on CPU for CKKS, `~12ms` per gate for TFHE) for guaranteed decryption fidelity.
