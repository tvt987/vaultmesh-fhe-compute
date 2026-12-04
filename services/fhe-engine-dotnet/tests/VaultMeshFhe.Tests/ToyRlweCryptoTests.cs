using VaultMeshFhe.Core.Engines;

namespace VaultMeshFhe.Tests;

public sealed class ToyRlweCryptoTests
{
    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [InlineData(5)]
    [InlineData(12)]
    [InlineData(16)]
    public void FreshEncryptDecrypt_RoundTripsAllPlaintextsExactly(int plaintext)
    {
        var keys = ToyRlweCryptoEngine.KeyGen(0x5A17F4E1u);
        var ct = ToyRlweCryptoEngine.Encrypt(plaintext, keys, (uint)(0x100 + plaintext));
        var (decrypted, maxNoise, budgetBits, ratio) = ToyRlweCryptoEngine.DecryptAndMeasureNoise(ct, keys.SecretKey, plaintext);

        Assert.Equal(plaintext, decrypted);
        Assert.True(maxNoise < ToyRlweCryptoEngine.Delta / 2);
        Assert.True(budgetBits > 10.0);
        Assert.True(ratio < 0.01);
    }

    [Theory]
    [InlineData(5, 3)]
    [InlineData(9, 11)]
    [InlineData(14, 15)]
    [InlineData(0, 7)]
    public void HomomorphicAdd_MatchesPlaintextSumModT(int a, int b)
    {
        var proof = ToyRlweCryptoEngine.RunExactVerificationProof(a, b);
        Assert.True(proof.AdditiveExact);
        Assert.Equal((a + b) % ToyRlweCryptoEngine.PlainT, proof.DecryptedSum);
        Assert.Equal(proof.ExpectedSum, proof.DecryptedSum);
    }

    [Theory]
    [InlineData(5, 3)]
    [InlineData(7, 4)]
    [InlineData(11, 13)]
    [InlineData(2, 8)]
    public void HomomorphicMultiply_MatchesPlaintextProductModT(int a, int b)
    {
        var proof = ToyRlweCryptoEngine.RunExactVerificationProof(a, b);
        Assert.True(proof.MultiplicativeExact);
        Assert.Equal((a * b) % ToyRlweCryptoEngine.PlainT, proof.DecryptedProduct);
        Assert.Equal(proof.ExpectedProduct, proof.DecryptedProduct);
    }

    [Fact]
    public void RepeatedMultiplication_CausesGenuineNoiseOverflowPastHalfQ()
    {
        var proof = ToyRlweCryptoEngine.RunExactVerificationProof(5, 3);

        Assert.True(proof.DepthTrace.Count >= 5);
        Assert.True(proof.DepthTrace[0].ExactMatch);
        Assert.True(proof.DepthTrace[1].ExactMatch);
        Assert.True(proof.OverflowAtMultiplicationDepth >= 2);
        Assert.True(proof.OverflowNoiseRatioToHalfQ >= 1.0);
    }

    [Fact]
    public void NoiseGrowsStrictlyFromFreshToMultiply()
    {
        var proof = ToyRlweCryptoEngine.RunExactVerificationProof(6, 4);
        Assert.True(proof.AfterMulNoiseBits > proof.FreshNoiseBits);
        Assert.True(proof.AfterMulNoiseBits > proof.AfterAddNoiseBits);
    }

    [Fact]
    public void HomomorphicAdd_IsCommutative()
    {
        var keys = ToyRlweCryptoEngine.KeyGen();
        var ctA = ToyRlweCryptoEngine.Encrypt(6, keys, 111u);
        var ctB = ToyRlweCryptoEngine.Encrypt(9, keys, 222u);

        var sumAB = ToyRlweCryptoEngine.HomomorphicAdd(ctA, ctB);
        var sumBA = ToyRlweCryptoEngine.HomomorphicAdd(ctB, ctA);

        var (decAB, _, _, _) = ToyRlweCryptoEngine.DecryptAndMeasureNoise(sumAB, keys.SecretKey, 15);
        var (decBA, _, _, _) = ToyRlweCryptoEngine.DecryptAndMeasureNoise(sumBA, keys.SecretKey, 15);
        Assert.Equal(15, decAB);
        Assert.Equal(decAB, decBA);
    }

    [Fact]
    public void CenteredMod_NormalizesNegativeAndPositiveResidues()
    {
        Assert.Equal(0, ToyRlweCryptoEngine.CenteredMod(0, 17));
        Assert.Equal(-1, ToyRlweCryptoEngine.CenteredMod(16, 17));
        Assert.Equal(8, ToyRlweCryptoEngine.CenteredMod(8, 17));
        Assert.Equal(-8, ToyRlweCryptoEngine.CenteredMod(9, 17));
        Assert.Equal(-3, ToyRlweCryptoEngine.CenteredMod(-20, 17));
    }
}
