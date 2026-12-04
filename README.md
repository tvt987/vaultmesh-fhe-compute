# VaultMesh FHE Compute v3.0

**Fully Homomorphic Encryption (CKKS / BFV / TFHE) Blind AI Inference, 3D RLWE Noise-Budget Tower & Post-Quantum Lattice Security Lab**

- **Live Studio:** [https://tvt987.github.io/vaultmesh-fhe-compute/](https://tvt987.github.io/vaultmesh-fhe-compute/)
- **Backend Engine:** `.NET 10` Minimal API (`services/fhe-engine-dotnet/VaultMeshFhe.sln`, `TreatWarningsAsErrors=true`)
- **Frontend Workbench:** React 18 + TypeScript + Vite + Three.js (`web/vaultmesh-studio/`, Strict OWASP CSP, Bilingual `EN / VI`)
- **API Specification:** OpenAPI `3.1.0` (`openapi/openapi.yaml`)

---

## Core Engineering Capabilities

1. **Real RLWE Ring-Polynomial Arithmetic & Noise-Budget Engine (`BFV`, `CKKS`, `TFHE`):**
   - Calibrated to HomomorphicEncryption.org Standard Security Tables across ring degrees $N \in \{4096, 8192, 16384, 32768\}$ ($\log_2 Q \in \{109, 218, 438, 881\}$ at 128-bit classical security).
   - **Live Toy-Ring Cryptographic Proof ($\mathbb{Z}_q[X] / (X^{16} + 1)$):** Exact `BigInteger` / `BigInt` negacyclic BFV convolution + base-16 gadget relinearization proving `Dec(Enc(a) + Enc(b)) == (a + b) mod 17`, `Dec(Enc(a) * Enc(b)) == (a * b) mod 17`, and genuine noise overflow past $Q/(2t)$ on repeated multiplication.
2. **Encrypted Blind AI Inference Lab (Credit Scoring & Medical Triage):**
   - Server evaluates the degree-3 minimax logistic polynomial $\hat{\sigma}_3(z) = 0.5 + 0.197z - 0.004z^3$ strictly over encrypted ciphertext slots (`serverSawPlaintext: false`) with deterministic SHA-256 ciphertext commitments.
   - Multi-pass encrypted ensembles demonstrate real noise-overflow corruption when bootstrapping is disabled versus exact prediction recovery when bootstrapping refresh is armed.
3. **Interactive Three.js 3D Homomorphic Ciphertext Noise-Budget Tower & Circuit Graph:**
   - Translucent modulus cylinder ($\log_2 Q$), glowing cyclotomic lattice rings, orbital 7-gate homomorphic circuit graph, and live noise-level core transitioning Verified Emerald -> Amethyst Cipher -> Overflow Crimson.
   - One-click **TRIGGER BOOTSTRAPPING REFRESH** animates a cyan refresh wave dropping crimson noise back into safe emerald margin. Includes `TOWER / CIRCUIT / TOP` camera presets, safe `replaceChildren()` mounting, and SVG isometric fallback.
4. **Post-Quantum Lattice Security Estimator & C++ Exporter:**
   - Core-SVP BKZ blocksize $\beta$, root Hermite factor $\delta_0$, classical vs quantum security bits, ciphertext expansion ratio, and one-click code generation for **Microsoft SEAL 4.1 (C++)**, **OpenFHE v1.2 (C++)**, and **Audit JSON**.

---

## REST API Surface (`OpenAPI 3.1.0`)

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Service status, version `3.0.0`, supported FHE schemes and ring degrees |
| `POST` | `/api/v1/fhe/scheme-bench` | Compare `BFV`, `CKKS`, `TFHE` across $N \in \{4096, 8192, 16384, 32768\}$ |
| `POST` | `/api/v1/fhe/noise-budget` | Compute RLWE noise growth curve, bootstrapping sawtooth, and live toy-ring exact proof |
| `POST` | `/api/v1/fhe/blind-inference` | Execute blind Credit Scoring or Medical Triage polynomial evaluation |
| `POST` | `/api/v1/fhe/security-estimate` | Estimate classical/quantum BKZ security and export SEAL / OpenFHE C++ contexts |

---

## Quick Start

### Backend (.NET 10)
```bash
cd services/fhe-engine-dotnet
dotnet test VaultMeshFhe.sln -c Release
dotnet run --project src/VaultMeshFhe.Api/VaultMeshFhe.Api.csproj
```

### Frontend (React 18 + Vite + Three.js)
```bash
cd web/vaultmesh-studio
npm ci
npm test
npm run build
```

### Docker Compose
```bash
docker compose up --build
```

---

## Architecture Decision Records

- [ADR-001: RLWE Noise-Budget Accounting, Toy-Ring Exact Verification & Bootstrapping Refresh](docs/ADR-001-RLWE-Noise-Budget-And-Bootstrapping.md)
- [ADR-002: Blind Encrypted AI Inference via Degree-3 Minimax Logistic Polynomial](docs/ADR-002-Encrypted-Polynomial-Inference.md)
