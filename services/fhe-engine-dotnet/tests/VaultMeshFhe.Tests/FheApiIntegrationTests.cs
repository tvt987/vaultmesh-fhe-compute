using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc.Testing;
using VaultMeshFhe.Core.Models;

namespace VaultMeshFhe.Tests;

public sealed class FheApiIntegrationTests : IClassFixture<WebApplicationFactory<Program>>
{
    private readonly HttpClient _client;
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    public FheApiIntegrationTests(WebApplicationFactory<Program> factory)
    {
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task HealthEndpoint_ReturnsHealthyV3Payload()
    {
        var response = await _client.GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("vaultmesh-fhe-engine-dotnet", body);
        Assert.Contains("3.0.0", body);
    }

    [Fact]
    public async Task SchemeBenchEndpoint_ReturnsAllBenchmarkRows()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/scheme-bench",
            new SchemeBenchRequest(TargetDepth: 8, SecurityBits: 128), JsonOpts);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var data = await response.Content.ReadFromJsonAsync<SchemeBenchResponse>(JsonOpts);
        Assert.NotNull(data);
        Assert.Equal(12, data.Rows.Count);
    }

    [Fact]
    public async Task NoiseBudgetEndpoint_ReturnsCurveAndExactToyProof()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/noise-budget",
            new NoiseBudgetRequest(FheScheme.CKKS, 16384, TargetDepth: 10, EnableBootstrapping: true, ToyPlainA: 5, ToyPlainB: 3),
            JsonOpts);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var data = await response.Content.ReadFromJsonAsync<NoiseBudgetResponse>(JsonOpts);
        Assert.NotNull(data);
        Assert.True(data.DecryptionSucceeded);
        Assert.True(data.ToyProof.AdditiveExact);
        Assert.True(data.ToyProof.MultiplicativeExact);
    }

    [Fact]
    public async Task NoiseBudgetEndpoint_RejectsInvalidRingDegreeWith400()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/noise-budget",
            new NoiseBudgetRequest(RingDegreeN: 999), JsonOpts);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task BlindInferenceEndpoint_EvaluatesCreditModelWithoutPlaintext()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/blind-inference",
            new BlindInferenceRequest(BlindModelDomain.CreditScoring, FheScheme.CKKS, 16384, [0.25, 0.20, 0.90, 0.80, 0.70], 2, true, 40),
            JsonOpts);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var data = await response.Content.ReadFromJsonAsync<BlindInferenceResponse>(JsonOpts);
        Assert.NotNull(data);
        Assert.False(data.ServerSawPlaintext);
        Assert.True(data.DecryptionValid);
        Assert.InRange(data.EncryptedPolyProbability, 0.0, 1.0);
    }

    [Fact]
    public async Task BlindInferenceEndpoint_RejectsInvalidEnsembleLayersWith400()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/blind-inference",
            new BlindInferenceRequest(EnsembleLayers: 99), JsonOpts);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task SecurityEstimateEndpoint_ReturnsPostQuantumMetricsAndExports()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/security-estimate",
            new SecurityEstimateRequest(FheScheme.CKKS, 16384, 438.0), JsonOpts);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var data = await response.Content.ReadFromJsonAsync<SecurityEstimateResponse>(JsonOpts);
        Assert.NotNull(data);
        Assert.True(data.IsPostQuantumSafe);
        Assert.Contains("SEALContext", data.MicrosoftSealCpp);
        Assert.Contains("CryptoContextCKKSRNS", data.OpenFheCpp);
    }

    [Fact]
    public async Task SecurityEstimateEndpoint_RejectsInvalidLog2QWith400()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/security-estimate",
            new SecurityEstimateRequest(Log2Q: 5.0), JsonOpts);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task SchemeBenchEndpoint_RejectsEmptyValidRingDegreesWith400()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/scheme-bench",
            new SchemeBenchRequest(RingDegrees: [123, 456]), JsonOpts);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task BlindInferenceEndpoint_EvaluatesMedicalTriageDomain()
    {
        var response = await _client.PostAsJsonAsync("/api/v1/fhe/blind-inference",
            new BlindInferenceRequest(BlindModelDomain.MedicalTriage, FheScheme.CKKS, 16384, [0.85, 0.80, 0.90, 0.75, 0.70], 1, true, 40),
            JsonOpts);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var data = await response.Content.ReadFromJsonAsync<BlindInferenceResponse>(JsonOpts);
        Assert.NotNull(data);
        Assert.Equal(BlindModelDomain.MedicalTriage, data.Domain);
        Assert.True(data.DecryptionValid);
    }
}
