using VaultMeshFhe.Core.Models;

namespace VaultMeshFhe.Core.Engines;

/// <summary>
/// RLWE Noise-Budget & FHE Scheme Comparator Engine (BFV / CKKS / TFHE).
/// Calibrated to HomomorphicEncryption.org Standard Security Tables (128/192/256-bit classical).
/// </summary>
public static class RlweSchemeEngine
{
    public static readonly int[] SupportedRingDegrees = [4096, 8192, 16384, 32768];

    public static bool IsValidRingDegree(int n)
        => n is 4096 or 8192 or 16384 or 32768;

    /// <summary>
    /// Maximum ciphertext modulus bit-length log2(Q) per HomomorphicEncryption.org ternary-secret standard.
    /// </summary>
    public static double GetMaxLog2Q(int ringDegreeN, int securityBits = 128)
    {
        return (ringDegreeN, securityBits) switch
        {
            (4096, 128) => 109.0,
            (8192, 128) => 218.0,
            (16384, 128) => 438.0,
            (32768, 128) => 881.0,

            (4096, 192) => 75.0,
            (8192, 192) => 152.0,
            (16384, 192) => 305.0,
            (32768, 192) => 611.0,

            (4096, 256) => 58.0,
            (8192, 256) => 118.0,
            (16384, 256) => 237.0,
            (32768, 256) => 476.0,

            _ => throw new ArgumentOutOfRangeException(nameof(ringDegreeN),
                $"Unsupported ringDegreeN={ringDegreeN} or securityBits={securityBits}.")
        };
    }

    public static NoiseBudgetResponse AnalyzeNoiseBudget(NoiseBudgetRequest req)
    {
        if (!IsValidRingDegree(req.RingDegreeN))
            throw new ArgumentOutOfRangeException(nameof(req.RingDegreeN), "RingDegreeN must be in {4096, 8192, 16384, 32768}.");
        if (req.TargetDepth < 1 || req.TargetDepth > 24)
            throw new ArgumentOutOfRangeException(nameof(req.TargetDepth), "TargetDepth must be between 1 and 24.");
        if (req.ScaleBits < 20 || req.ScaleBits > 60)
            throw new ArgumentOutOfRangeException(nameof(req.ScaleBits), "ScaleBits must be between 20 and 60.");
        if (req.PlaintextModulusT < 2 || req.PlaintextModulusT > 1_048_576)
            throw new ArgumentOutOfRangeException(nameof(req.PlaintextModulusT), "PlaintextModulusT out of range.");

        var standardLog2Q = GetMaxLog2Q(req.RingDegreeN, 128);
        var effectiveLog2Q = req.CustomLog2Q.HasValue
            ? Math.Clamp(req.CustomLog2Q.Value, 40.0, 1200.0)
            : standardLog2Q;

        var log2N = Math.Log2(req.RingDegreeN);
        var log2T = Math.Log2(req.PlaintextModulusT);
        const double sigma = 3.2;

        // Initial fresh ciphertext noise (in bits)
        var freshNoiseBits = req.Scheme switch
        {
            FheScheme.BFV => Math.Round(Math.Log2(6.0 * sigma * Math.Sqrt(req.RingDegreeN)) + log2T + 2.0, 2),
            FheScheme.CKKS => Math.Round(Math.Log2(6.0 * sigma * Math.Sqrt(req.RingDegreeN)) + 4.0, 2),
            FheScheme.TFHE => 10.5, // LWE/TRLWE fresh variance in 64-bit torus representation
            _ => 18.0
        };

        var usableCeilingBits = req.Scheme == FheScheme.TFHE
            ? 56.0
            : Math.Max(freshNoiseBits + 8.0, effectiveLog2Q - 1.0);

        var initialBudget = Math.Round(Math.Max(0.0, usableCeilingBits - freshNoiseBits), 2);

        // Multiplicative noise/modulus cost per depth level
        var multStepCostBits = req.Scheme switch
        {
            FheScheme.BFV => Math.Round(log2T + 0.5 * log2N + 5.2, 2),
            FheScheme.CKKS => Math.Round(req.ScaleBits + 1.4, 2), // Rescaling consumes ~ScaleBits modulus prime
            FheScheme.TFHE => 13.5, // Programmable gate bootstrapping resets every gate
            _ => 40.0
        };

        // Post-bootstrap restored remaining budget
        var bootstrapRestoredBudget = req.Scheme switch
        {
            FheScheme.TFHE => 45.5, // TFHE Programmable Bootstrapping (PBS) refreshes completely per gate
            FheScheme.CKKS => Math.Round(Math.Max(initialBudget * 0.62, req.ScaleBits * 3.0), 2),
            FheScheme.BFV => Math.Round(Math.Max(initialBudget * 0.58, multStepCostBits * 2.5), 2),
            _ => initialBudget * 0.6
        };

        var maxSafeDepthNoBootstrap = req.Scheme == FheScheme.TFHE
            ? 3
            : Math.Max(0, (int)Math.Floor((initialBudget - 12.0) / multStepCostBits));

        var curve = new List<NoiseStepPoint>();
        var currentNoise = freshNoiseBits;
        var currentBudget = initialBudget;
        var bootstrapCount = 0;
        var overflowed = false;
        var stepIdx = 0;

        curve.Add(new NoiseStepPoint(
            Step: stepIdx++,
            Depth: 0,
            Operation: "FRESH_ENCRYPT",
            NoiseBits: Math.Round(currentNoise, 2),
            RemainingBudgetBits: Math.Round(currentBudget, 2),
            NoisePercentOfModulus: Math.Round(Math.Clamp(currentNoise / usableCeilingBits * 100.0, 0.0, 100.0), 2),
            Overflowed: false,
            Bootstrapped: false,
            ModulusBits: Math.Round(usableCeilingBits, 2)));

        // Additive warm-up step (+1.0 bit noise)
        currentNoise = Math.Min(usableCeilingBits * 1.15, currentNoise + 1.0);
        currentBudget = Math.Max(0.0, usableCeilingBits - currentNoise);
        curve.Add(new NoiseStepPoint(
            Step: stepIdx++,
            Depth: 0,
            Operation: "HOMOMORPHIC_ADD",
            NoiseBits: Math.Round(currentNoise, 2),
            RemainingBudgetBits: Math.Round(currentBudget, 2),
            NoisePercentOfModulus: Math.Round(Math.Clamp(currentNoise / usableCeilingBits * 100.0, 0.0, 100.0), 2),
            Overflowed: currentBudget <= 0.0,
            Bootstrapped: false,
            ModulusBits: Math.Round(usableCeilingBits, 2)));

        var threshold = Math.Max(14.0, req.BootstrapThresholdBits);

        for (var depth = 1; depth <= req.TargetDepth; depth++)
        {
            // Trigger bootstrapping refresh BEFORE overflow if enabled and approaching threshold
            var shouldBootstrap = req.EnableBootstrapping && !overflowed &&
                (req.Scheme == FheScheme.TFHE
                    ? currentBudget < 20.0
                    : currentBudget - multStepCostBits <= threshold && bootstrapRestoredBudget > currentBudget);

            if (shouldBootstrap)
            {
                bootstrapCount++;
                currentBudget = Math.Min(initialBudget * 0.85, bootstrapRestoredBudget);
                currentNoise = Math.Max(freshNoiseBits, usableCeilingBits - currentBudget);
                curve.Add(new NoiseStepPoint(
                    Step: stepIdx++,
                    Depth: depth - 1,
                    Operation: req.Scheme == FheScheme.TFHE ? "TFHE_PBS_REFRESH" : "BOOTSTRAPPING_REFRESH",
                    NoiseBits: Math.Round(currentNoise, 2),
                    RemainingBudgetBits: Math.Round(currentBudget, 2),
                    NoisePercentOfModulus: Math.Round(Math.Clamp(currentNoise / usableCeilingBits * 100.0, 0.0, 100.0), 2),
                    Overflowed: false,
                    Bootstrapped: true,
                    ModulusBits: Math.Round(usableCeilingBits, 2)));
            }

            currentNoise += multStepCostBits;
            currentBudget = usableCeilingBits - currentNoise;
            if (currentBudget <= 0.0)
            {
                overflowed = true;
                currentBudget = 0.0;
            }

            var opLabel = req.Scheme switch
            {
                FheScheme.CKKS => $"MULT_RELIN_RESCALE_L{depth}",
                FheScheme.BFV => $"BFV_TENSOR_MULT_L{depth}",
                FheScheme.TFHE => $"TFHE_GATE_OP_L{depth}",
                _ => $"MULT_L{depth}"
            };

            curve.Add(new NoiseStepPoint(
                Step: stepIdx++,
                Depth: depth,
                Operation: opLabel,
                NoiseBits: Math.Round(Math.Min(currentNoise, usableCeilingBits * 1.25), 2),
                RemainingBudgetBits: Math.Round(currentBudget, 2),
                NoisePercentOfModulus: Math.Round(Math.Clamp(currentNoise / usableCeilingBits * 100.0, 0.0, 100.0), 2),
                Overflowed: overflowed,
                Bootstrapped: false,
                ModulusBits: Math.Round(usableCeilingBits, 2)));
        }

        var healthStatus = overflowed
            ? "NOISE_OVERFLOW_CORRUPTED"
            : currentBudget < threshold
                ? "CRITICAL_NEAR_Q_HALF"
                : bootstrapCount > 0
                    ? "BOOTSTRAPPED_HEALTHY"
                    : "VERIFIED_SAFE";

        var toyProof = ToyRlweCryptoEngine.RunExactVerificationProof(req.ToyPlainA, req.ToyPlainB);

        return new NoiseBudgetResponse(
            Scheme: req.Scheme,
            RingDegreeN: req.RingDegreeN,
            EffectiveLog2Q: Math.Round(effectiveLog2Q, 2),
            InitialNoiseBudgetBits: initialBudget,
            FinalRemainingBudgetBits: Math.Round(currentBudget, 2),
            MaxSafeDepthWithoutBootstrap: maxSafeDepthNoBootstrap,
            BootstrapCount: bootstrapCount,
            DecryptionSucceeded: !overflowed,
            HealthStatus: healthStatus,
            Curve: curve,
            ToyProof: toyProof);
    }

    public static SchemeBenchResponse RunSchemeBenchmark(SchemeBenchRequest req)
    {
        var securityBits = req.SecurityBits is 128 or 192 or 256 ? req.SecurityBits : 128;
        var targetDepth = Math.Clamp(req.TargetDepth, 1, 24);
        var degrees = req.RingDegrees is { Length: > 0 }
            ? req.RingDegrees.Where(IsValidRingDegree).Distinct().OrderBy(x => x).ToArray()
            : SupportedRingDegrees;

        if (degrees.Length == 0)
            throw new ArgumentException("At least one valid ring degree in {4096, 8192, 16384, 32768} is required.");

        var rows = new List<SchemeBenchRow>();
        foreach (var n in degrees)
        {
            var maxQ = GetMaxLog2Q(n, securityBits);
            var nFactor = n / 8192.0;
            var nLogNFactor = (n * Math.Log2(n)) / (8192.0 * 13.0);
            var rnsLimbs = Math.Max(2, (int)Math.Ceiling(maxQ / 54.0));

            // 1. BFV
            var bfvCtKb = Math.Round(2.0 * n * (maxQ / 8.0) / 1024.0, 1);
            var bfvKeyMb = Math.Round(2.0 * rnsLimbs * bfvCtKb / 1024.0 * 1.35, 2);
            var bfvAddUs = Math.Round(28.0 * nFactor * (rnsLimbs / 4.0), 1);
            var bfvMultMs = Math.Round(3.4 * nLogNFactor * (rnsLimbs / 4.0), 2);
            var bfvBootMs = Math.Round(4800.0 * Math.Pow(nFactor, 1.12), 1);
            var bfvMaxDepth = Math.Max(1, (int)Math.Floor((maxQ - 38.0) / (16.0 + 0.5 * Math.Log2(n) + 5.2)));
            var bfvThroughput = Math.Round((n / Math.Max(0.1, bfvMultMs)) * 1000.0, 0);

            rows.Add(new SchemeBenchRow(
                Scheme: FheScheme.BFV,
                RingDegreeN: n,
                MaxLog2Q: maxQ,
                BatchSlots: n,
                CiphertextSizeKb: bfvCtKb,
                EvalKeySizeMb: bfvKeyMb,
                AddLatencyUs: bfvAddUs,
                MultLatencyMs: bfvMultMs,
                RescaleLatencyMs: 0.0,
                BootstrapLatencyMs: bfvBootMs,
                ThroughputOpsPerSec: bfvThroughput,
                MaxDepthWithoutBootstrap: bfvMaxDepth,
                SupportsApproxFloats: false,
                SupportsExactIntegers: true,
                SupportsUnlimitedDepthGateBootstrap: false,
                RecommendedUseCase: "Exact integer SQL aggregation, Private Set Intersection & encrypted ledger sums"));

            // 2. CKKS
            var ckksSlots = n / 2;
            var ckksCtKb = Math.Round(2.0 * n * (maxQ / 8.0) / 1024.0, 1);
            var ckksKeyMb = Math.Round(2.0 * rnsLimbs * ckksCtKb / 1024.0 * 1.42, 2);
            var ckksAddUs = Math.Round(24.0 * nFactor * (rnsLimbs / 4.0), 1);
            var ckksMultMs = Math.Round(2.6 * nLogNFactor * (rnsLimbs / 4.0), 2);
            var ckksRescaleMs = Math.Round(0.45 * nLogNFactor * (rnsLimbs / 4.0), 2);
            var ckksBootMs = Math.Round(1850.0 * Math.Pow(nFactor, 1.18), 1);
            var ckksMaxDepth = Math.Max(1, (int)Math.Floor((maxQ - 60.0) / 41.4));
            var ckksThroughput = Math.Round((ckksSlots / Math.Max(0.1, ckksMultMs + ckksRescaleMs)) * 1000.0, 0);

            rows.Add(new SchemeBenchRow(
                Scheme: FheScheme.CKKS,
                RingDegreeN: n,
                MaxLog2Q: maxQ,
                BatchSlots: ckksSlots,
                CiphertextSizeKb: ckksCtKb,
                EvalKeySizeMb: ckksKeyMb,
                AddLatencyUs: ckksAddUs,
                MultLatencyMs: ckksMultMs,
                RescaleLatencyMs: ckksRescaleMs,
                BootstrapLatencyMs: ckksBootMs,
                ThroughputOpsPerSec: ckksThroughput,
                MaxDepthWithoutBootstrap: ckksMaxDepth,
                SupportsApproxFloats: true,
                SupportsExactIntegers: false,
                SupportsUnlimitedDepthGateBootstrap: false,
                RecommendedUseCase: "Encrypted ML inference, sigmoid/softmax polynomials & SIMD vector analytics"));

            // 3. TFHE
            var tfheCtKb = Math.Round(4.0 + 0.002 * n, 1);
            var tfheKeyMb = Math.Round(28.0 + 6.5 * Math.Log2(n / 2048.0), 2);
            var tfheAddUs = Math.Round(4.2 * Math.Sqrt(nFactor), 1);
            var tfheMultMs = Math.Round(11.8 * Math.Pow(nFactor, 0.35), 2);
            var tfheBootMs = Math.Round(12.4 * Math.Pow(nFactor, 0.35), 2); // Programmable Bootstrap per LUT/gate
            var tfheThroughput = Math.Round(1000.0 / Math.Max(0.1, tfheBootMs), 0);

            rows.Add(new SchemeBenchRow(
                Scheme: FheScheme.TFHE,
                RingDegreeN: n,
                MaxLog2Q: 64.0,
                BatchSlots: 1,
                CiphertextSizeKb: tfheCtKb,
                EvalKeySizeMb: tfheKeyMb,
                AddLatencyUs: tfheAddUs,
                MultLatencyMs: tfheMultMs,
                RescaleLatencyMs: 0.0,
                BootstrapLatencyMs: tfheBootMs,
                ThroughputOpsPerSec: tfheThroughput,
                MaxDepthWithoutBootstrap: 999, // Unlimited via gate-level PBS
                SupportsApproxFloats: false,
                SupportsExactIntegers: true,
                SupportsUnlimitedDepthGateBootstrap: true,
                RecommendedUseCase: "Non-linear ReLU/comparisons, decision trees & arbitrary-depth encrypted branching"));
        }

        // Choose fastest scheme capable of TargetDepth
        var fastest = rows
            .OrderBy(r =>
            {
                var needsBoot = r.Scheme != FheScheme.TFHE && targetDepth > r.MaxDepthWithoutBootstrap;
                var totalEvalMs = targetDepth * (r.MultLatencyMs + r.RescaleLatencyMs)
                    + (needsBoot ? r.BootstrapLatencyMs : 0.0);
                return totalEvalMs;
            })
            .First();

        var highestThroughput = rows.OrderByDescending(r => r.ThroughputOpsPerSec).First();

        return new SchemeBenchResponse(
            SecurityBits: securityBits,
            TargetDepth: targetDepth,
            Rows: rows,
            FastestSchemeForDepth: $"{fastest.Scheme} (N={fastest.RingDegreeN})",
            HighestThroughputScheme: $"{highestThroughput.Scheme} (N={highestThroughput.RingDegreeN})");
    }
}
