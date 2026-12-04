using System.Text.Json.Serialization;
using VaultMeshFhe.Core.Engines;
using VaultMeshFhe.Core.Models;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod());
});

var app = builder.Build();
app.UseCors();

app.MapGet("/health", () => Results.Ok(new
{
    status = "healthy",
    service = "vaultmesh-fhe-engine-dotnet",
    version = "3.0.0",
    schemes = new[] { "BFV", "CKKS", "TFHE" },
    ringDegrees = RlweSchemeEngine.SupportedRingDegrees
}));

app.MapPost("/api/v1/fhe/scheme-bench", (SchemeBenchRequest? request) =>
{
    try
    {
        var result = RlweSchemeEngine.RunSchemeBenchmark(request ?? new SchemeBenchRequest());
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/fhe/noise-budget", (NoiseBudgetRequest? request) =>
{
    try
    {
        var result = RlweSchemeEngine.AnalyzeNoiseBudget(request ?? new NoiseBudgetRequest());
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/fhe/blind-inference", (BlindInferenceRequest? request) =>
{
    try
    {
        var result = BlindInferenceEngine.Evaluate(request ?? new BlindInferenceRequest());
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.MapPost("/api/v1/fhe/security-estimate", (SecurityEstimateRequest? request) =>
{
    try
    {
        var result = SecurityEstimatorEngine.Estimate(request ?? new SecurityEstimateRequest());
        return Results.Ok(result);
    }
    catch (ArgumentException ex)
    {
        return Results.BadRequest(new { error = ex.Message });
    }
});

app.Run();

public partial class Program;
