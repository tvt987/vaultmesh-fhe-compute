using VaultMeshFhe.Core.Engines;
using VaultMeshFhe.Core.Models;

namespace VaultMeshFhe.Tests;

public sealed class SecurityEstimatorTests
{
    [Theory]
    [InlineData(4096, 109.0, "HE_STD_128_POST_QUANTUM", true)]
    [InlineData(8192, 218.0, "HE_STD_128_POST_QUANTUM", true)]
    [InlineData(16384, 438.0, "HE_STD_128_POST_QUANTUM", true)]
    [InlineData(16384, 305.0, "HE_STD_192_POST_QUANTUM", true)]
    [InlineData(32768, 476.0, "HE_STD_256_POST_QUANTUM", true)]
    [InlineData(8192, 420.0, "OVER_MODULUS_INSECURE", false)]
    public void SecurityClassification_MatchesHeStandardThresholds(int ringN, double log2Q, string expectedLabel, bool expectedSafe)
    {
        var res = SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest(
            Scheme: FheScheme.CKKS,
            RingDegreeN: ringN,
            Log2Q: log2Q));

        Assert.Equal(expectedLabel, res.SecurityLevelLabel);
        Assert.Equal(expectedSafe, res.IsPostQuantumSafe);
    }

    [Fact]
    public void QuantumSecurityBits_IsAlwaysStrictlyLowerThanClassicalBits()
    {
        var res = SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest(RingDegreeN: 16384, Log2Q: 438.0));
        Assert.True(res.QuantumSecurityBits < res.ClassicalSecurityBits);
        Assert.True(res.BkzBlockSizeBeta >= 400);
        Assert.InRange(res.HermiteRootFactorDelta, 1.001, 1.015);
    }

    [Fact]
    public void ExportCode_ContainsValidMicrosoftSealAndOpenFheDirectives()
    {
        var ckks = SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest(FheScheme.CKKS, 16384, 438.0));
        Assert.Contains("scheme_type::ckks", ckks.MicrosoftSealCpp);
        Assert.Contains("set_poly_modulus_degree(16384)", ckks.MicrosoftSealCpp);
        Assert.Contains("CryptoContextCKKSRNS", ckks.OpenFheCpp);
        Assert.Contains("EvalBootstrapSetup", ckks.OpenFheCpp);

        var bfv = SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest(FheScheme.BFV, 8192, 218.0));
        Assert.Contains("scheme_type::bfv", bfv.MicrosoftSealCpp);
        Assert.Contains("CryptoContextBFVRNS", bfv.OpenFheCpp);

        var tfhe = SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest(FheScheme.TFHE, 4096, 64.0));
        Assert.Contains("BinFHEContext", tfhe.OpenFheCpp);
    }

    [Fact]
    public void FrontierTable_CoversAllFourStandardRingDegrees()
    {
        var res = SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest());
        Assert.Equal(4, res.FrontierTable.Count);
        Assert.Equal(new[] { 4096, 8192, 16384, 32768 }, res.FrontierTable.Select(f => f.RingDegreeN).ToArray());
    }

    [Fact]
    public void InvalidLog2QOrSigma_ThrowsArgumentOutOfRange()
    {
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest(Log2Q: 10.0)));
        Assert.Throws<ArgumentOutOfRangeException>(() =>
            SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest(ErrorStdDevSigma: 0.1)));
    }
}
