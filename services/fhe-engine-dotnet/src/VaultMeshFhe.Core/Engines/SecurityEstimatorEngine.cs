using System.Globalization;
using System.Text;
using VaultMeshFhe.Core.Models;

namespace VaultMeshFhe.Core.Engines;

/// <summary>
/// RLWE Lattice Security Estimator (Core-SVP BKZ approximation calibrated to HomomorphicEncryption.org Standard)
/// and Microsoft SEAL / OpenFHE C++ Production Configuration Exporter.
/// </summary>
public static class SecurityEstimatorEngine
{
    public static SecurityEstimateResponse Estimate(SecurityEstimateRequest req)
    {
        if (!RlweSchemeEngine.IsValidRingDegree(req.RingDegreeN))
            throw new ArgumentOutOfRangeException(nameof(req.RingDegreeN), "RingDegreeN must be in {4096, 8192, 16384, 32768}.");
        if (req.Log2Q < 32.0 || req.Log2Q > 1400.0)
            throw new ArgumentOutOfRangeException(nameof(req.Log2Q), "Log2Q must be between 32 and 1400.");
        if (req.ErrorStdDevSigma < 0.5 || req.ErrorStdDevSigma > 16.0)
            throw new ArgumentOutOfRangeException(nameof(req.ErrorStdDevSigma), "ErrorStdDevSigma must be between 0.5 and 16.0.");

        var max128 = RlweSchemeEngine.GetMaxLog2Q(req.RingDegreeN, 128);
        var max192 = RlweSchemeEngine.GetMaxLog2Q(req.RingDegreeN, 192);
        var max256 = RlweSchemeEngine.GetMaxLog2Q(req.RingDegreeN, 256);

        // Secret distribution modifier (Uniform ternary is standard baseline; Gaussian adds slight hardness margin)
        var secretFactor = string.Equals(req.SecretDistribution, "GAUSSIAN", StringComparison.OrdinalIgnoreCase)
            ? 1.03
            : string.Equals(req.SecretDistribution, "BINARY", StringComparison.OrdinalIgnoreCase)
                ? 0.94
                : 1.00;

        var sigmaFactor = 1.0 + 0.015 * Math.Log2(req.ErrorStdDevSigma / 3.2);

        // Calibrated piecewise linear/inverse interpolation to HomomorphicEncryption.org Standard Table:
        // At log2Q == max128 -> ~128 bits, at max192 -> ~192 bits, at max256 -> ~256 bits.
        double rawClassical;
        if (req.Log2Q <= max256)
        {
            rawClassical = 256.0 * (max256 / req.Log2Q);
        }
        else if (req.Log2Q <= max192)
        {
            var t = (req.Log2Q - max256) / (max192 - max256);
            rawClassical = 256.0 - t * 64.0;
        }
        else if (req.Log2Q <= max128)
        {
            var t = (req.Log2Q - max192) / (max128 - max192);
            rawClassical = 192.0 - t * 64.0;
        }
        else
        {
            rawClassical = 128.0 * (max128 / req.Log2Q);
        }

        var classicalBits = Math.Round(Math.Clamp(rawClassical * secretFactor * sigmaFactor, 24.0, 512.0), 1);
        // Core-SVP: classical ~ 0.292 * beta, quantum ~ 0.265 * beta (ratio 0.9075)
        var bkzBeta = Math.Max(60, (int)Math.Round(classicalBits / 0.292));
        var quantumBits = Math.Round(bkzBeta * 0.265, 1);

        // Root Hermite factor delta_0 ≈ ((pi * beta)^(1/beta) * beta / (2 * pi * e))^(1 / (2*(beta - 1)))
        var delta0 = Math.Pow(
            Math.Pow(Math.PI * bkzBeta, 1.0 / bkzBeta) * bkzBeta / (2.0 * Math.PI * Math.E),
            1.0 / (2.0 * (bkzBeta - 1.0)));

        var levelLabel = classicalBits >= 256.0
            ? "HE_STD_256_POST_QUANTUM"
            : classicalBits >= 192.0
                ? "HE_STD_192_POST_QUANTUM"
                : classicalBits >= 128.0
                    ? "HE_STD_128_POST_QUANTUM"
                    : "OVER_MODULUS_INSECURE";

        var isSafe = classicalBits >= 128.0;

        // Ciphertext expansion: 2 ring polynomials of size N * log2(Q) bits vs N/2 slots * 64-bit plaintext
        var plaintextBits = req.Scheme == FheScheme.CKKS ? (req.RingDegreeN / 2.0) * 64.0 : req.RingDegreeN * Math.Log2(Math.Max(2, req.PlaintextModulusT));
        var ciphertextBits = 2.0 * req.RingDegreeN * req.Log2Q;
        var expansionRatio = Math.Round(ciphertextBits / Math.Max(1.0, plaintextBits), 2);

        var rnsLimbs = Math.Max(2, (int)Math.Ceiling(req.Log2Q / 54.0));
        var relinKeyMb = Math.Round(2.0 * rnsLimbs * (ciphertextBits / 8.0) / (1024.0 * 1024.0) * 1.4, 2);

        var frontier = RlweSchemeEngine.SupportedRingDegrees
            .Select(n => new SecurityFrontierPoint(
                RingDegreeN: n,
                MaxLog2Q128: RlweSchemeEngine.GetMaxLog2Q(n, 128),
                MaxLog2Q192: RlweSchemeEngine.GetMaxLog2Q(n, 192),
                MaxLog2Q256: RlweSchemeEngine.GetMaxLog2Q(n, 256)))
            .ToList();

        var sealCpp = GenerateMicrosoftSealCpp(req, classicalBits);
        var openFheCpp = GenerateOpenFheCpp(req, classicalBits);

        return new SecurityEstimateResponse(
            Scheme: req.Scheme,
            RingDegreeN: req.RingDegreeN,
            Log2Q: Math.Round(req.Log2Q, 1),
            MaxRecommendedLog2Q128: max128,
            MaxRecommendedLog2Q192: max192,
            MaxRecommendedLog2Q256: max256,
            ClassicalSecurityBits: classicalBits,
            QuantumSecurityBits: quantumBits,
            BkzBlockSizeBeta: bkzBeta,
            HermiteRootFactorDelta: Math.Round(delta0, 6),
            SecurityLevelLabel: levelLabel,
            IsPostQuantumSafe: isSafe,
            CiphertextExpansionRatio: expansionRatio,
            RelinearizationKeyMb: relinKeyMb,
            MicrosoftSealCpp: sealCpp,
            OpenFheCpp: openFheCpp,
            FrontierTable: frontier);
    }

    private static string GenerateMicrosoftSealCpp(SecurityEstimateRequest req, double classicalBits)
    {
        var depth = Math.Max(2, (int)Math.Floor((req.Log2Q - 60.0) / Math.Max(20, req.ScaleBits)));
        var chain = new List<int> { 60 };
        for (var i = 0; i < Math.Min(depth, 10); i++)
            chain.Add(req.ScaleBits);
        chain.Add(60);

        var sb = new StringBuilder();
        sb.AppendLine("// VaultMesh FHE v3.0 — Microsoft SEAL 4.1 C++ Context Export");
        sb.AppendLine(string.Format(CultureInfo.InvariantCulture,
            "// Target: {0} | N={1} | log2(Q)={2:F1} | Est. Classical Security={3:F1}-bit",
            req.Scheme, req.RingDegreeN, req.Log2Q, classicalBits));
        sb.AppendLine("#include \"seal/seal.h\"");
        sb.AppendLine("using namespace seal;");
        sb.AppendLine();
        sb.AppendLine("EncryptionParameters parms(scheme_type::" + (req.Scheme == FheScheme.BFV ? "bfv" : "ckks") + ");");
        sb.AppendLine($"parms.set_poly_modulus_degree({req.RingDegreeN});");
        if (req.Scheme == FheScheme.CKKS)
        {
            sb.AppendLine($"parms.set_coeff_modulus(CoeffModulus::Create({req.RingDegreeN}, {{ {string.Join(", ", chain)} }}));");
            sb.AppendLine($"double scale = pow(2.0, {req.ScaleBits});");
        }
        else
        {
            sb.AppendLine($"parms.set_coeff_modulus(CoeffModulus::BFVDefault({req.RingDegreeN}, sec_level_type::tc128));");
            sb.AppendLine($"parms.set_plain_modulus(PlainModulus::Batching({req.RingDegreeN}, 20)); // t ~= {req.PlaintextModulusT}");
        }
        sb.AppendLine("SEALContext context(parms, true, sec_level_type::tc128);");
        sb.AppendLine("KeyGenerator keygen(context);");
        sb.AppendLine("RelinKeys relin_keys; keygen.create_relin_keys(relin_keys);");
        sb.AppendLine("GaloisKeys gal_keys;  keygen.create_galois_keys(gal_keys);");
        return sb.ToString();
    }

    private static string GenerateOpenFheCpp(SecurityEstimateRequest req, double classicalBits)
    {
        var depth = Math.Max(2, (int)Math.Floor((req.Log2Q - 60.0) / Math.Max(20, req.ScaleBits)));
        var secEnum = classicalBits >= 256 ? "HEStd_256_classic"
            : classicalBits >= 192 ? "HEStd_192_classic"
            : "HEStd_128_classic";

        var sb = new StringBuilder();
        sb.AppendLine("// VaultMesh FHE v3.0 — OpenFHE v1.2 C++ Context & Bootstrapping Export");
        sb.AppendLine(string.Format(CultureInfo.InvariantCulture,
            "// Target: {0} | N={1} | log2(Q)={2:F1} | Security={3}",
            req.Scheme, req.RingDegreeN, req.Log2Q, secEnum));
        sb.AppendLine("#include \"openfhe.h\"");
        sb.AppendLine("using namespace lbcrypto;");
        sb.AppendLine();

        if (req.Scheme == FheScheme.CKKS)
        {
            sb.AppendLine("CCParams<CryptoContextCKKSRNS> parameters;");
            sb.AppendLine($"parameters.SetRingDim({req.RingDegreeN});");
            sb.AppendLine($"parameters.SetMultiplicativeDepth({depth});");
            sb.AppendLine($"parameters.SetScalingModSize({req.ScaleBits});");
            sb.AppendLine("parameters.SetFirstModSize(60);");
            sb.AppendLine($"parameters.SetSecurityLevel({secEnum});");
            sb.AppendLine("auto cc = GenCryptoContext(parameters);");
            sb.AppendLine("cc->Enable(PKE | KEYSWITCH | LEVELEDSHE | ADVANCEDSHE | FHE);");
            sb.AppendLine("cc->EvalBootstrapSetup({4, 4});");
        }
        else if (req.Scheme == FheScheme.BFV)
        {
            sb.AppendLine("CCParams<CryptoContextBFVRNS> parameters;");
            sb.AppendLine($"parameters.SetRingDim({req.RingDegreeN});");
            sb.AppendLine($"parameters.SetPlaintextModulus({req.PlaintextModulusT});");
            sb.AppendLine($"parameters.SetMultiplicativeDepth({depth});");
            sb.AppendLine($"parameters.SetSecurityLevel({secEnum});");
            sb.AppendLine("auto cc = GenCryptoContext(parameters);");
            sb.AppendLine("cc->Enable(PKE | KEYSWITCH | LEVELEDSHE);");
        }
        else
        {
            sb.AppendLine("auto cc = BinFHEContext();");
            sb.AppendLine("cc.GenerateBinFHEContext(STD128, GINX);");
            sb.AppendLine("auto sk = cc.KeyGen();");
            sb.AppendLine("cc.BTKeyGen(sk); // Programmable Bootstrapping Keys (PBS)");
        }

        return sb.ToString();
    }
}
