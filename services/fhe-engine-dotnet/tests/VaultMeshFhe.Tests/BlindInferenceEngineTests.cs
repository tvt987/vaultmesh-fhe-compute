using VaultMeshFhe.Core.Engines;
using VaultMeshFhe.Core.Models;

namespace VaultMeshFhe.Tests;

public sealed class BlindInferenceEngineTests
{
    [Fact]
    public void LogisticPolyDeg3_MatchesFormulaExactly()
    {
        Assert.Equal(0.5, BlindInferenceEngine.LogisticPolyDeg3(0.0), 6);
        var x = 1.5;
        var expected = 0.5 + 0.197 * x - 0.004 * x * x * x;
        Assert.Equal(expected, BlindInferenceEngine.LogisticPolyDeg3(x), 8);
    }

    [Fact]
    public void CreditScoring_BlindInference_NeverSeesPlaintextAndApproximatesSigmoidClosely()
    {
        var resp = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(
            Domain: BlindModelDomain.CreditScoring,
            Scheme: FheScheme.CKKS,
            RingDegreeN: 16384,
            Features: [0.20, 0.15, 0.92, 0.85, 0.78],
            EnsembleLayers: 1,
            EnableBootstrapping: false,
            ScaleBits: 40));

        Assert.False(resp.ServerSawPlaintext);
        Assert.True(resp.DecryptionValid);
        Assert.Equal(64, resp.CiphertextCommitmentSha256.Length);
        Assert.True(resp.ApproximationError < 0.04);
        Assert.True(resp.NoiseInducedError < 0.002);
        Assert.Equal("APPROVE_PRIME", resp.DecisionClass);
        Assert.Equal(33, resp.SigmoidCurve.Count);
    }

    [Fact]
    public void MedicalTriage_HighRiskFeatures_TriggersCriticalAlert()
    {
        var resp = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(
            Domain: BlindModelDomain.MedicalTriage,
            Scheme: FheScheme.CKKS,
            RingDegreeN: 16384,
            Features: [0.92, 0.85, 0.95, 0.88, 0.80],
            EnsembleLayers: 1,
            EnableBootstrapping: true));

        Assert.False(resp.ServerSawPlaintext);
        Assert.True(resp.DecryptionValid);
        Assert.Equal("CRITICAL_ICU_ALERT", resp.DecisionClass);
        Assert.True(resp.EncryptedPolyProbability >= 0.70);
    }

    [Fact]
    public void MedicalTriage_LowRiskFeatures_ReturnsLowRiskMonitor()
    {
        var resp = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(
            Domain: BlindModelDomain.MedicalTriage,
            Scheme: FheScheme.CKKS,
            RingDegreeN: 16384,
            Features: [0.10, 0.12, 0.08, 0.05, 0.15],
            EnsembleLayers: 1,
            EnableBootstrapping: false));

        Assert.True(resp.DecryptionValid);
        Assert.Equal("LOW_RISK_MONITOR", resp.DecisionClass);
    }

    [Fact]
    public void DeepEnsembleWithoutBootstrapping_OverflowsAndCorruptsPrediction()
    {
        var resp = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(
            Domain: BlindModelDomain.CreditScoring,
            Scheme: FheScheme.CKKS,
            RingDegreeN: 8192,
            Features: [0.22, 0.18, 0.90, 0.82, 0.75],
            EnsembleLayers: 4,
            EnableBootstrapping: false,
            ScaleBits: 40));

        Assert.False(resp.DecryptionValid);
        Assert.Equal("CORRUPTED_NOISE_OVERFLOW", resp.DecisionClass);
        Assert.Equal(0.0, resp.FinalNoiseBudgetBits);
        Assert.True(resp.NoiseInducedError >= 0.15);
    }

    [Fact]
    public void DeepEnsembleWithBootstrapping_RestoresNoiseBudgetAndRecoversExactPrediction()
    {
        var resp = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(
            Domain: BlindModelDomain.CreditScoring,
            Scheme: FheScheme.CKKS,
            RingDegreeN: 16384,
            Features: [0.22, 0.18, 0.90, 0.82, 0.75],
            EnsembleLayers: 5,
            EnableBootstrapping: true,
            ScaleBits: 40));

        Assert.True(resp.DecryptionValid);
        Assert.True(resp.BootstrapTriggered);
        Assert.True(resp.BootstrapCount >= 1);
        Assert.True(resp.FinalNoiseBudgetBits > 0.0);
        Assert.True(resp.NoiseInducedError < 0.002);
        Assert.True(resp.Latency.BootstrappingMs > 0.0);
    }

    [Fact]
    public void CommitmentHash_ChangesDeterministicallyWhenFeaturesChange()
    {
        var a = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(Features: [0.1, 0.2, 0.3, 0.4, 0.5]));
        var b = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(Features: [0.1, 0.2, 0.3, 0.4, 0.5]));
        var c = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(Features: [0.9, 0.2, 0.3, 0.4, 0.5]));

        Assert.Equal(a.CiphertextCommitmentSha256, b.CiphertextCommitmentSha256);
        Assert.NotEqual(a.CiphertextCommitmentSha256, c.CiphertextCommitmentSha256);
    }

    [Fact]
    public void InvalidEnsembleLayers_ThrowsArgumentOutOfRange()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            BlindInferenceEngine.Evaluate(new BlindInferenceRequest(EnsembleLayers: 0)));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            BlindInferenceEngine.Evaluate(new BlindInferenceRequest(EnsembleLayers: 9)));
    }

    [Fact]
    public void TfheBlindInference_UsesProgrammableBootstrapping()
    {
        var resp = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(
            Domain: BlindModelDomain.MedicalTriage,
            Scheme: FheScheme.TFHE,
            RingDegreeN: 8192,
            EnsembleLayers: 2,
            EnableBootstrapping: true));

        Assert.True(resp.DecryptionValid);
        Assert.True(resp.BootstrapTriggered);
        Assert.Contains(resp.CircuitTrace, l => l.Operation == "TFHE_PBS_REFRESH");
    }

    [Fact]
    public void LatencyBreakdown_SumsToTotalLatencyMs()
    {
        var resp = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(EnsembleLayers: 3, EnableBootstrapping: true));
        var sum = resp.Latency.KeyGenAndEncryptMs + resp.Latency.HomomorphicEvalMs + resp.Latency.BootstrappingMs + resp.Latency.ClientDecryptMs;
        Assert.Equal(resp.TotalLatencyMs, sum, 1);
    }
}
