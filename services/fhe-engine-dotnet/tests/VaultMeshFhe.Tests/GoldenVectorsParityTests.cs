using System.Text.Json;
using System.Text.Json.Serialization;
using VaultMeshFhe.Core.Engines;
using VaultMeshFhe.Core.Models;

namespace VaultMeshFhe.Tests;

public sealed class GoldenVectorsParityTests
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter() }
    };

    private static readonly GoldenVectorsDocument Golden = LoadGoldenVectors();

    private static GoldenVectorsDocument LoadGoldenVectors()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                var json = File.ReadAllText(candidate);
                return JsonSerializer.Deserialize<GoldenVectorsDocument>(json, JsonOpts)
                    ?? throw new InvalidOperationException("Failed to deserialize tests/golden_vectors.json.");
            }
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json upwards from " + AppContext.BaseDirectory);
    }

    public static IEnumerable<object[]> FrontierCases()
        => Golden.SecurityFrontierTable.Select(c => new object[] { c.RingDegreeN, c.SecurityBits, c.ExpectedMaxLog2Q });

    public static IEnumerable<object[]> ToyProofCases()
        => Golden.ToyRlweProofs.Select(c => new object[] { c.Id });

    public static IEnumerable<object[]> NoiseBudgetCases()
        => Golden.NoiseBudgetScenarios.Select(c => new object[] { c.Id });

    public static IEnumerable<object[]> SecurityEstimateCases()
        => Golden.SecurityEstimates.Select(c => new object[] { c.Id });

    public static IEnumerable<object[]> SchemeBenchmarkCases()
        => Golden.SchemeBenchmarks.Select(c => new object[] { c.Id });

    public static IEnumerable<object[]> BlindInferenceCases()
        => Golden.BlindInferenceScenarios.Select(c => new object[] { c.Id });

    [Fact]
    public void SharedGoldenVectors_MatchesToyRingConstantsExactly()
    {
        Assert.Equal("vaultmesh-fhe-compute", Golden.Project);
        Assert.Equal(ToyRlweCryptoEngine.RingN, Golden.ToyRingConstants.RingDegreeN);
        Assert.Equal(ToyRlweCryptoEngine.PlainT, Golden.ToyRingConstants.PlaintextModulusT);
        Assert.Equal(ToyRlweCryptoEngine.Delta, Golden.ToyRingConstants.Delta);
        Assert.Equal(ToyRlweCryptoEngine.ModQ, Golden.ToyRingConstants.CiphertextModulusQ);
    }

    [Theory]
    [MemberData(nameof(FrontierCases))]
    public void SecurityFrontierTable_MatchesGoldenVector(int ringDegreeN, int securityBits, double expectedMaxLog2Q)
    {
        Assert.Equal(expectedMaxLog2Q, RlweSchemeEngine.GetMaxLog2Q(ringDegreeN, securityBits));
    }

    [Theory]
    [MemberData(nameof(ToyProofCases))]
    public void ToyRlweProof_MatchesGoldenVectorBitForBit(string caseId)
    {
        var vec = Golden.ToyRlweProofs.Single(x => x.Id == caseId);
        var actual = ToyRlweCryptoEngine.RunExactVerificationProof(vec.Input.PlainA, vec.Input.PlainB);
        var exp = vec.Expected;

        Assert.Equal(exp.RingDegreeN, actual.RingDegreeN);
        Assert.Equal(exp.CiphertextModulusQ, actual.CiphertextModulusQ);
        Assert.Equal(exp.PlaintextModulusT, actual.PlaintextModulusT);
        Assert.Equal(exp.DecryptedSum, actual.DecryptedSum);
        Assert.Equal(exp.ExpectedSum, actual.ExpectedSum);
        Assert.True(actual.AdditiveExact);
        Assert.Equal(exp.DecryptedProduct, actual.DecryptedProduct);
        Assert.Equal(exp.ExpectedProduct, actual.ExpectedProduct);
        Assert.True(actual.MultiplicativeExact);
        Assert.InRange(Math.Abs(actual.FreshNoiseBits - exp.FreshNoiseBits), 0.0, 0.02);
        Assert.InRange(Math.Abs(actual.AfterAddNoiseBits - exp.AfterAddNoiseBits), 0.0, 0.02);
        Assert.InRange(Math.Abs(actual.AfterMulNoiseBits - exp.AfterMulNoiseBits), 0.0, 0.02);
        Assert.Equal(exp.OverflowAtMultiplicationDepth, actual.OverflowAtMultiplicationDepth);
        Assert.Equal(exp.CorruptedValueAtOverflow, actual.CorruptedValueAtOverflow);
        Assert.InRange(Math.Abs(actual.OverflowNoiseRatioToHalfQ - exp.OverflowNoiseRatioToHalfQ), 0.0, 0.001);
        Assert.Equal(exp.DepthTrace.Count, actual.DepthTrace.Count);

        for (var i = 0; i < exp.DepthTrace.Count; i++)
        {
            var actStep = actual.DepthTrace[i];
            var expStep = exp.DepthTrace[i];
            Assert.Equal(expStep.MulDepth, actStep.MulDepth);
            Assert.Equal(expStep.ExpectedModT, actStep.ExpectedModT);
            Assert.Equal(expStep.DecryptedModT, actStep.DecryptedModT);
            Assert.Equal(expStep.ExactMatch, actStep.ExactMatch);
            Assert.Equal(expStep.MaxAbsNoise, actStep.MaxAbsNoise);
            Assert.InRange(Math.Abs(actStep.NoiseBudgetBits - expStep.NoiseBudgetBits), 0.0, 0.02);
            Assert.InRange(Math.Abs(actStep.RatioToHalfQ - expStep.RatioToHalfQ), 0.0, 0.001);
        }
    }

    [Theory]
    [MemberData(nameof(NoiseBudgetCases))]
    public void NoiseBudgetScenario_MatchesGoldenVector(string caseId)
    {
        var vec = Golden.NoiseBudgetScenarios.Single(x => x.Id == caseId);
        var actual = RlweSchemeEngine.AnalyzeNoiseBudget(new NoiseBudgetRequest(
            Scheme: vec.Input.Scheme,
            RingDegreeN: vec.Input.RingDegreeN,
            CustomLog2Q: vec.Input.CustomLog2Q,
            TargetDepth: vec.Input.TargetDepth,
            ScaleBits: vec.Input.ScaleBits,
            PlaintextModulusT: vec.Input.PlaintextModulusT,
            EnableBootstrapping: vec.Input.EnableBootstrapping,
            BootstrapThresholdBits: vec.Input.BootstrapThresholdBits,
            ToyPlainA: vec.Input.ToyPlainA,
            ToyPlainB: vec.Input.ToyPlainB));

        var exp = vec.Expected;
        Assert.InRange(Math.Abs(actual.EffectiveLog2Q - exp.EffectiveLog2Q), 0.0, 0.02);
        Assert.InRange(Math.Abs(actual.InitialNoiseBudgetBits - exp.InitialNoiseBudgetBits), 0.0, 0.02);
        Assert.InRange(Math.Abs(actual.FinalRemainingBudgetBits - exp.FinalRemainingBudgetBits), 0.0, 0.05);
        Assert.Equal(exp.MaxSafeDepthWithoutBootstrap, actual.MaxSafeDepthWithoutBootstrap);
        Assert.Equal(exp.BootstrapCount, actual.BootstrapCount);
        Assert.Equal(exp.DecryptionSucceeded, actual.DecryptionSucceeded);
        Assert.Equal(exp.HealthStatus, actual.HealthStatus);
        Assert.Equal(exp.CurveLength, actual.Curve.Count);
        Assert.InRange(Math.Abs(actual.Curve[0].NoiseBits - exp.FreshNoiseBits), 0.0, 0.02);
        Assert.InRange(Math.Abs(actual.Curve[1].NoiseBits - exp.AfterAddNoiseBits), 0.0, 0.02);
        Assert.InRange(Math.Abs(actual.Curve[1].RemainingBudgetBits - exp.AfterAddRemainingBits), 0.0, 0.02);

        var actualBoot = actual.Curve.FirstOrDefault(p => p.Bootstrapped);
        if (exp.FirstBootstrapStep is null)
        {
            Assert.Null(actualBoot);
        }
        else
        {
            Assert.NotNull(actualBoot);
            Assert.Equal(exp.FirstBootstrapStep.Step, actualBoot.Step);
            Assert.Equal(exp.FirstBootstrapStep.Depth, actualBoot.Depth);
            Assert.Equal(exp.FirstBootstrapStep.Operation, actualBoot.Operation);
            Assert.InRange(Math.Abs(actualBoot.RemainingBudgetBits - exp.FirstBootstrapStep.RemainingBudgetBits), 0.0, 0.05);
        }

        var last = actual.Curve[^1];
        Assert.Equal(exp.LastStep.Step, last.Step);
        Assert.Equal(exp.LastStep.Depth, last.Depth);
        Assert.Equal(exp.LastStep.Operation, last.Operation);
        Assert.Equal(exp.LastStep.Overflowed, last.Overflowed);
    }

    [Theory]
    [MemberData(nameof(SecurityEstimateCases))]
    public void SecurityEstimate_MatchesGoldenVector(string caseId)
    {
        var vec = Golden.SecurityEstimates.Single(x => x.Id == caseId);
        var actual = SecurityEstimatorEngine.Estimate(new SecurityEstimateRequest(
            Scheme: vec.Input.Scheme,
            RingDegreeN: vec.Input.RingDegreeN,
            Log2Q: vec.Input.Log2Q,
            ErrorStdDevSigma: vec.Input.ErrorStdDevSigma,
            SecretDistribution: vec.Input.SecretDistribution,
            ScaleBits: vec.Input.ScaleBits,
            PlaintextModulusT: vec.Input.PlaintextModulusT));

        var exp = vec.Expected;
        Assert.Equal(exp.MaxRecommendedLog2Q128, actual.MaxRecommendedLog2Q128);
        Assert.Equal(exp.MaxRecommendedLog2Q192, actual.MaxRecommendedLog2Q192);
        Assert.Equal(exp.MaxRecommendedLog2Q256, actual.MaxRecommendedLog2Q256);
        Assert.InRange(Math.Abs(actual.ClassicalSecurityBits - exp.ClassicalSecurityBits), 0.0, 0.2);
        Assert.InRange(Math.Abs(actual.QuantumSecurityBits - exp.QuantumSecurityBits), 0.0, 0.3);
        Assert.InRange(Math.Abs(actual.BkzBlockSizeBeta - exp.BkzBlockSizeBeta), 0, 1);
        Assert.InRange(Math.Abs(actual.HermiteRootFactorDelta - exp.HermiteRootFactorDelta), 0.0, 0.00005);
        Assert.Equal(exp.SecurityLevelLabel, actual.SecurityLevelLabel);
        Assert.Equal(exp.IsPostQuantumSafe, actual.IsPostQuantumSafe);
        Assert.InRange(Math.Abs(actual.CiphertextExpansionRatio - exp.CiphertextExpansionRatio), 0.0, 0.02);
        Assert.InRange(Math.Abs(actual.RelinearizationKeyMb - exp.RelinearizationKeyMb), 0.0, 0.02);
    }

    [Theory]
    [MemberData(nameof(SchemeBenchmarkCases))]
    public void SchemeBenchmark_MatchesGoldenVector(string caseId)
    {
        var vec = Golden.SchemeBenchmarks.Single(x => x.Id == caseId);
        var actual = RlweSchemeEngine.RunSchemeBenchmark(new SchemeBenchRequest(
            TargetDepth: vec.Input.TargetDepth,
            SecurityBits: vec.Input.SecurityBits));

        var exp = vec.Expected;
        Assert.Equal(exp.FastestSchemeForDepth, actual.FastestSchemeForDepth);
        Assert.Equal(exp.HighestThroughputScheme, actual.HighestThroughputScheme);
        Assert.Equal(exp.Rows.Count, actual.Rows.Count);

        for (var i = 0; i < exp.Rows.Count; i++)
        {
            var actRow = actual.Rows[i];
            var expRow = exp.Rows[i];
            Assert.Equal(expRow.Scheme, actRow.Scheme);
            Assert.Equal(expRow.RingDegreeN, actRow.RingDegreeN);
            Assert.Equal(expRow.MaxLog2Q, actRow.MaxLog2Q);
            Assert.Equal(expRow.BatchSlots, actRow.BatchSlots);
            Assert.InRange(Math.Abs(actRow.CiphertextSizeKb - expRow.CiphertextSizeKb), 0.0, 0.2);
            Assert.InRange(Math.Abs(actRow.EvalKeySizeMb - expRow.EvalKeySizeMb), 0.0, 0.02);
            Assert.InRange(Math.Abs(actRow.AddLatencyUs - expRow.AddLatencyUs), 0.0, 0.2);
            Assert.InRange(Math.Abs(actRow.MultLatencyMs - expRow.MultLatencyMs), 0.0, 0.02);
            Assert.InRange(Math.Abs(actRow.RescaleLatencyMs - expRow.RescaleLatencyMs), 0.0, 0.02);
            Assert.InRange(Math.Abs(actRow.BootstrapLatencyMs - expRow.BootstrapLatencyMs), 0.0, 0.2);
            Assert.InRange(Math.Abs(actRow.ThroughputOpsPerSec - expRow.ThroughputOpsPerSec), 0.0, 2.0);
            Assert.Equal(expRow.MaxDepthWithoutBootstrap, actRow.MaxDepthWithoutBootstrap);
        }
    }

    [Theory]
    [MemberData(nameof(BlindInferenceCases))]
    public void BlindInferenceScenario_MatchesGoldenVector(string caseId)
    {
        var vec = Golden.BlindInferenceScenarios.Single(x => x.Id == caseId);
        var actual = BlindInferenceEngine.Evaluate(new BlindInferenceRequest(
            Domain: vec.Input.Domain,
            Scheme: vec.Input.Scheme,
            RingDegreeN: vec.Input.RingDegreeN,
            Features: vec.Input.Features,
            EnsembleLayers: vec.Input.EnsembleLayers,
            EnableBootstrapping: vec.Input.EnableBootstrapping,
            ScaleBits: vec.Input.ScaleBits));

        var exp = vec.Expected;
        Assert.False(actual.ServerSawPlaintext);
        Assert.Equal(exp.CiphertextCommitmentSha256, actual.CiphertextCommitmentSha256);
        Assert.InRange(Math.Abs(actual.LinearLogitPlaintext - exp.LinearLogitPlaintext), 0.0, 0.0002);
        Assert.InRange(Math.Abs(actual.ExactSigmoidProbability - exp.ExactSigmoidProbability), 0.0, 0.0001);
        Assert.InRange(Math.Abs(actual.PlaintextPolyProbability - exp.PlaintextPolyProbability), 0.0, 0.0001);
        Assert.InRange(Math.Abs(actual.EncryptedPolyProbability - exp.EncryptedPolyProbability), 0.0, 0.0002);
        Assert.InRange(Math.Abs(actual.ApproximationError - exp.ApproximationError), 0.0, 0.0001);
        Assert.InRange(Math.Abs(actual.NoiseInducedError - exp.NoiseInducedError), 0.0, 0.0001);
        Assert.Equal(exp.DecisionClass, actual.DecisionClass);
        Assert.Equal(exp.DecryptionValid, actual.DecryptionValid);
        Assert.Equal(exp.BootstrapTriggered, actual.BootstrapTriggered);
        Assert.Equal(exp.BootstrapCount, actual.BootstrapCount);
        Assert.InRange(Math.Abs(actual.FinalNoiseBudgetBits - exp.FinalNoiseBudgetBits), 0.0, 0.05);
        Assert.InRange(Math.Abs(actual.TotalLatencyMs - exp.TotalLatencyMs), 0.0, 0.1);
        Assert.Equal(exp.CircuitLayerCount, actual.CircuitTrace.Count);
    }

    private sealed record GoldenVectorsDocument(
        string SchemaVersion,
        string Project,
        ToyRingConstantsDto ToyRingConstants,
        List<FrontierVectorDto> SecurityFrontierTable,
        List<ToyProofCaseDto> ToyRlweProofs,
        List<NoiseBudgetCaseDto> NoiseBudgetScenarios,
        List<SecurityEstimateCaseDto> SecurityEstimates,
        List<SchemeBenchmarkCaseDto> SchemeBenchmarks,
        List<BlindInferenceCaseDto> BlindInferenceScenarios);

    private sealed record ToyRingConstantsDto(
        int RingDegreeN,
        int PlaintextModulusT,
        long Delta,
        long CiphertextModulusQ);

    private sealed record FrontierVectorDto(int RingDegreeN, int SecurityBits, double ExpectedMaxLog2Q);

    private sealed record ToyProofInputDto(int PlainA, int PlainB);
    private sealed record ToyProofCaseDto(string Id, ToyProofInputDto Input, ToyRlweProof Expected);

    private sealed record NoiseBudgetInputDto(
        FheScheme Scheme,
        int RingDegreeN,
        double? CustomLog2Q,
        int TargetDepth,
        int ScaleBits,
        int PlaintextModulusT,
        bool EnableBootstrapping,
        int BootstrapThresholdBits,
        int ToyPlainA,
        int ToyPlainB);

    private sealed record NoiseStepShortDto(
        int Step,
        int Depth,
        string Operation,
        double NoiseBits,
        double RemainingBudgetBits,
        bool Overflowed,
        bool Bootstrapped);

    private sealed record NoiseBudgetExpectedDto(
        double EffectiveLog2Q,
        double InitialNoiseBudgetBits,
        double FinalRemainingBudgetBits,
        int MaxSafeDepthWithoutBootstrap,
        int BootstrapCount,
        bool DecryptionSucceeded,
        string HealthStatus,
        int CurveLength,
        double FreshNoiseBits,
        double AfterAddNoiseBits,
        double AfterAddRemainingBits,
        NoiseStepShortDto? FirstBootstrapStep,
        NoiseStepShortDto LastStep);

    private sealed record NoiseBudgetCaseDto(string Id, NoiseBudgetInputDto Input, NoiseBudgetExpectedDto Expected);

    private sealed record SecurityInputDto(
        FheScheme Scheme,
        int RingDegreeN,
        double Log2Q,
        double ErrorStdDevSigma,
        string SecretDistribution,
        int ScaleBits,
        int PlaintextModulusT);

    private sealed record SecurityExpectedDto(
        double MaxRecommendedLog2Q128,
        double MaxRecommendedLog2Q192,
        double MaxRecommendedLog2Q256,
        double ClassicalSecurityBits,
        double QuantumSecurityBits,
        int BkzBlockSizeBeta,
        double HermiteRootFactorDelta,
        string SecurityLevelLabel,
        bool IsPostQuantumSafe,
        double CiphertextExpansionRatio,
        double RelinearizationKeyMb);

    private sealed record SecurityEstimateCaseDto(string Id, SecurityInputDto Input, SecurityExpectedDto Expected);

    private sealed record BenchInputDto(int TargetDepth, int SecurityBits);
    private sealed record BenchRowExpectedDto(
        FheScheme Scheme,
        int RingDegreeN,
        double MaxLog2Q,
        int BatchSlots,
        double CiphertextSizeKb,
        double EvalKeySizeMb,
        double AddLatencyUs,
        double MultLatencyMs,
        double RescaleLatencyMs,
        double BootstrapLatencyMs,
        double ThroughputOpsPerSec,
        int MaxDepthWithoutBootstrap);

    private sealed record BenchExpectedDto(
        string FastestSchemeForDepth,
        string HighestThroughputScheme,
        List<BenchRowExpectedDto> Rows);

    private sealed record SchemeBenchmarkCaseDto(string Id, BenchInputDto Input, BenchExpectedDto Expected);

    private sealed record BlindInputDto(
        BlindModelDomain Domain,
        FheScheme Scheme,
        int RingDegreeN,
        double[] Features,
        int EnsembleLayers,
        bool EnableBootstrapping,
        int ScaleBits);

    private sealed record BlindExpectedDto(
        bool ServerSawPlaintext,
        string CiphertextCommitmentSha256,
        double LinearLogitPlaintext,
        double ExactSigmoidProbability,
        double PlaintextPolyProbability,
        double EncryptedPolyProbability,
        double ApproximationError,
        double NoiseInducedError,
        string DecisionClass,
        bool DecryptionValid,
        bool BootstrapTriggered,
        int BootstrapCount,
        double FinalNoiseBudgetBits,
        double TotalLatencyMs,
        int CircuitLayerCount);

    private sealed record BlindInferenceCaseDto(string Id, BlindInputDto Input, BlindExpectedDto Expected);
}
