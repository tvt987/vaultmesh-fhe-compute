using System.Text.Json.Serialization;

namespace VaultMeshFhe.Core.Models;

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum FheScheme
{
    BFV,
    CKKS,
    TFHE
}

[JsonConverter(typeof(JsonStringEnumConverter))]
public enum BlindModelDomain
{
    CreditScoring,
    MedicalTriage
}

public sealed record NoiseStepPoint(
    int Step,
    int Depth,
    string Operation,
    double NoiseBits,
    double RemainingBudgetBits,
    double NoisePercentOfModulus,
    bool Overflowed,
    bool Bootstrapped,
    double ModulusBits);

public sealed record ToyDepthTrace(
    int MulDepth,
    int ExpectedModT,
    int DecryptedModT,
    bool ExactMatch,
    long MaxAbsNoise,
    double NoiseBudgetBits,
    double RatioToHalfQ);

public sealed record ToyRlweProof(
    int RingDegreeN,
    long CiphertextModulusQ,
    int PlaintextModulusT,
    int PlainA,
    int PlainB,
    int DecryptedSum,
    int ExpectedSum,
    bool AdditiveExact,
    int DecryptedProduct,
    int ExpectedProduct,
    bool MultiplicativeExact,
    double FreshNoiseBits,
    double AfterAddNoiseBits,
    double AfterMulNoiseBits,
    int OverflowAtMultiplicationDepth,
    int CorruptedValueAtOverflow,
    double OverflowNoiseRatioToHalfQ,
    IReadOnlyList<ToyDepthTrace> DepthTrace);

public sealed record NoiseBudgetRequest(
    FheScheme Scheme = FheScheme.CKKS,
    int RingDegreeN = 16384,
    double? CustomLog2Q = null,
    int TargetDepth = 8,
    int ScaleBits = 40,
    int PlaintextModulusT = 65537,
    bool EnableBootstrapping = false,
    int BootstrapThresholdBits = 42,
    int ToyPlainA = 5,
    int ToyPlainB = 3);

public sealed record NoiseBudgetResponse(
    FheScheme Scheme,
    int RingDegreeN,
    double EffectiveLog2Q,
    double InitialNoiseBudgetBits,
    double FinalRemainingBudgetBits,
    int MaxSafeDepthWithoutBootstrap,
    int BootstrapCount,
    bool DecryptionSucceeded,
    string HealthStatus,
    IReadOnlyList<NoiseStepPoint> Curve,
    ToyRlweProof ToyProof);

public sealed record BlindInferenceRequest(
    BlindModelDomain Domain = BlindModelDomain.CreditScoring,
    FheScheme Scheme = FheScheme.CKKS,
    int RingDegreeN = 16384,
    double[]? Features = null,
    int EnsembleLayers = 1,
    bool EnableBootstrapping = true,
    int ScaleBits = 40);

public sealed record BlindCircuitLayer(
    int LayerIndex,
    string Name,
    string Operation,
    int DepthAfter,
    double RemainingBudgetBits,
    double LatencyMs,
    bool Bootstrapped,
    bool Overflowed);

public sealed record LatencyBreakdown(
    double KeyGenAndEncryptMs,
    double HomomorphicEvalMs,
    double BootstrappingMs,
    double ClientDecryptMs);

public sealed record SigmoidComparisonPoint(
    double X,
    double ExactSigmoid,
    double Degree3Poly,
    double AbsError);

public sealed record BlindInferenceResponse(
    BlindModelDomain Domain,
    FheScheme Scheme,
    int RingDegreeN,
    bool ServerSawPlaintext,
    string CiphertextCommitmentSha256,
    string EncryptedPayloadPreview,
    double LinearLogitPlaintext,
    double ExactSigmoidProbability,
    double EncryptedPolyProbability,
    double PlaintextPolyProbability,
    double ApproximationError,
    double NoiseInducedError,
    string DecisionClass,
    bool DecryptionValid,
    bool BootstrapTriggered,
    int BootstrapCount,
    double FinalNoiseBudgetBits,
    double TotalLatencyMs,
    LatencyBreakdown Latency,
    IReadOnlyList<BlindCircuitLayer> CircuitTrace,
    IReadOnlyList<SigmoidComparisonPoint> SigmoidCurve);

public sealed record SchemeBenchRequest(
    int[]? RingDegrees = null,
    int TargetDepth = 8,
    int SecurityBits = 128);

public sealed record SchemeBenchRow(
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
    int MaxDepthWithoutBootstrap,
    bool SupportsApproxFloats,
    bool SupportsExactIntegers,
    bool SupportsUnlimitedDepthGateBootstrap,
    string RecommendedUseCase);

public sealed record SchemeBenchResponse(
    int SecurityBits,
    int TargetDepth,
    IReadOnlyList<SchemeBenchRow> Rows,
    string FastestSchemeForDepth,
    string HighestThroughputScheme);

public sealed record SecurityEstimateRequest(
    FheScheme Scheme = FheScheme.CKKS,
    int RingDegreeN = 16384,
    double Log2Q = 438.0,
    double ErrorStdDevSigma = 3.2,
    string SecretDistribution = "TERNARY",
    int ScaleBits = 40,
    int PlaintextModulusT = 65537);

public sealed record SecurityFrontierPoint(
    int RingDegreeN,
    double MaxLog2Q128,
    double MaxLog2Q192,
    double MaxLog2Q256);

public sealed record SecurityEstimateResponse(
    FheScheme Scheme,
    int RingDegreeN,
    double Log2Q,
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
    double RelinearizationKeyMb,
    string MicrosoftSealCpp,
    string OpenFheCpp,
    IReadOnlyList<SecurityFrontierPoint> FrontierTable);
