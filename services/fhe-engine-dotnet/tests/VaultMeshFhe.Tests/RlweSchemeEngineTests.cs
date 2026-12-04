using VaultMeshFhe.Core.Engines;
using VaultMeshFhe.Core.Models;

namespace VaultMeshFhe.Tests;

public sealed class RlweSchemeEngineTests
{
    [Theory]
    [InlineData(4096, 128, 109.0)]
    [InlineData(8192, 128, 218.0)]
    [InlineData(16384, 128, 438.0)]
    [InlineData(32768, 128, 881.0)]
    [InlineData(16384, 192, 305.0)]
    [InlineData(32768, 256, 476.0)]
    public void StandardLog2Q_MatchesHomomorphicEncryptionOrgTable(int ringN, int secBits, double expectedLog2Q)
    {
        Assert.Equal(expectedLog2Q, RlweSchemeEngine.GetMaxLog2Q(ringN, secBits));
    }

    [Fact]
    public void CkksDeepCircuit_WithoutBootstrap_OverflowsNoiseBudget()
    {
        var resp = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(
            Scheme: FheScheme.CKKS,
            RingDegreeN: 8192,
            TargetDepth: 10,
            ScaleBits: 40,
            EnableBootstrapping: false));

        Assert.False(resp.DecryptionSucceeded);
        Assert.Equal("NOISE_OVERFLOW_CORRUPTED", resp.HealthStatus);
        Assert.Equal(0.0, resp.FinalRemainingBudgetBits);
        Assert.Contains(resp.Curve, p => p.Overflowed);
    }

    [Fact]
    public void CkksDeepCircuit_WithBootstrapping_RestoresBudgetAndSucceeds()
    {
        var resp = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(
            Scheme: FheScheme.CKKS,
            RingDegreeN: 16384,
            TargetDepth: 16,
            ScaleBits: 40,
            EnableBootstrapping: true,
            BootstrapThresholdBits: 48));

        Assert.True(resp.DecryptionSucceeded);
        Assert.True(resp.BootstrapCount >= 1);
        Assert.Equal("BOOTSTRAPPED_HEALTHY", resp.HealthStatus);
        Assert.True(resp.FinalRemainingBudgetBits > 0.0);
        Assert.Contains(resp.Curve, p => p.Bootstrapped);
    }

    [Fact]
    public void BfvShallowCircuit_VerifiesSafelyWithoutBootstrapping()
    {
        var resp = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(
            Scheme: FheScheme.BFV,
            RingDegreeN: 16384,
            TargetDepth: 6,
            PlaintextModulusT: 65537,
            EnableBootstrapping: false));

        Assert.True(resp.DecryptionSucceeded);
        Assert.Equal(0, resp.BootstrapCount);
        Assert.True(resp.FinalRemainingBudgetBits > 100.0);
        Assert.Equal("VERIFIED_SAFE", resp.HealthStatus);
    }

    [Fact]
    public void TfheWithBootstrapping_SustainsArbitraryDepth24()
    {
        var resp = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(
            Scheme: FheScheme.TFHE,
            RingDegreeN: 8192,
            TargetDepth: 24,
            EnableBootstrapping: true));

        Assert.True(resp.DecryptionSucceeded);
        Assert.True(resp.BootstrapCount >= 6);
        Assert.Contains(resp.Curve, p => p.Operation == "TFHE_PBS_REFRESH");
    }

    [Fact]
    public void LargerRingDegree_IncreasesMaxSafeDepthMonotonically()
    {
        var d4 = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(FheScheme.CKKS, 4096, TargetDepth: 4)).MaxSafeDepthWithoutBootstrap;
        var d8 = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(FheScheme.CKKS, 8192, TargetDepth: 4)).MaxSafeDepthWithoutBootstrap;
        var d16 = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(FheScheme.CKKS, 16384, TargetDepth: 4)).MaxSafeDepthWithoutBootstrap;
        var d32 = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(FheScheme.CKKS, 32768, TargetDepth: 4)).MaxSafeDepthWithoutBootstrap;

        Assert.True(d4 < d8);
        Assert.True(d8 < d16);
        Assert.True(d16 < d32);
    }

    [Fact]
    public void InvalidRingDegree_ThrowsArgumentOutOfRange()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(RingDegreeN: 1234)));
    }

    [Fact]
    public void InvalidTargetDepth_ThrowsArgumentOutOfRange()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(TargetDepth: 0)));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(TargetDepth: 30)));
    }

    [Fact]
    public void SchemeBenchmark_ProducesAllTwelveSchemeRingCombinations()
    {
        var bench = RlweSchemeEngine.RunSchemeBenchmark(new SchemeBenchRequest(TargetDepth: 8, SecurityBits: 128));
        Assert.Equal(12, bench.Rows.Count);
        Assert.Equal(4, bench.Rows.Count(r => r.Scheme == FheScheme.BFV));
        Assert.Equal(4, bench.Rows.Count(r => r.Scheme == FheScheme.CKKS));
        Assert.Equal(4, bench.Rows.Count(r => r.Scheme == FheScheme.TFHE));
        Assert.False(string.IsNullOrWhiteSpace(bench.FastestSchemeForDepth));
        Assert.False(string.IsNullOrWhiteSpace(bench.HighestThroughputScheme));
    }

    [Fact]
    public void SchemeBenchmark_CkksSupportsFloats_TfheSupportsUnlimitedGateBootstrap()
    {
        var bench = RlweSchemeEngine.RunSchemeBenchmark(new SchemeBenchRequest(RingDegrees: [16384]));
        var bfv = bench.Rows.Single(r => r.Scheme == FheScheme.BFV);
        var ckks = bench.Rows.Single(r => r.Scheme == FheScheme.CKKS);
        var tfhe = bench.Rows.Single(r => r.Scheme == FheScheme.TFHE);

        Assert.True(bfv.SupportsExactIntegers && !bfv.SupportsApproxFloats);
        Assert.True(ckks.SupportsApproxFloats && ckks.BatchSlots == 8192);
        Assert.True(tfhe.SupportsUnlimitedDepthGateBootstrap && tfhe.BootstrapLatencyMs < ckks.BootstrapLatencyMs);
    }
}
