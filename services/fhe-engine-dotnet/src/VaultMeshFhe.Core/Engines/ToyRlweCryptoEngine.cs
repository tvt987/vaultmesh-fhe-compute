using System.Numerics;
using VaultMeshFhe.Core.Models;

namespace VaultMeshFhe.Core.Engines;

/// <summary>
/// Genuine Ring-LWE (BFV) exact arithmetic over R_q = Z_q[X] / (X^n + 1).
/// Uses BigInteger negacyclic polynomial convolution and base-B relinearization keys
/// to demonstrate exact homomorphic addition/multiplication and observable noise overflow beyond Q/(2t).
/// </summary>
public static class ToyRlweCryptoEngine
{
    public const int RingN = 16;
    public const int PlainT = 17;
    public const long Delta = 262_144L; // 2^18
    public const long ModQ = PlainT * Delta; // 4,456,448
    private const int GadgetBase = 16;
    private const int GadgetDigits = 6; // 16^6 = 16,777,216 > ModQ

    private sealed class DeterministicPrng
    {
        private uint _state;
        public DeterministicPrng(uint seed) => _state = seed;

        public uint NextUInt()
        {
            _state = unchecked(_state * 1664525u + 1013904223u);
            return _state;
        }

        public long NextModQ()
        {
            var hi = (ulong)NextUInt();
            var raw = (long)(hi % (ulong)ModQ);
            return CenteredMod(raw, ModQ);
        }

        public long NextSmallError()
        {
            // Centered ternary error in {-1, 0, 1}
            var r = NextUInt() % 4u;
            return r switch
            {
                0 => -1L,
                1 => 1L,
                _ => 0L
            };
        }
    }

    public sealed record Ciphertext(long[] C0, long[] C1);
    public sealed record RelinearizationKey(long[][] Rlk0, long[][] Rlk1);
    public sealed record KeyPair(long[] SecretKey, long[] Pk0, long[] Pk1, RelinearizationKey Rlk);

    public static long CenteredMod(long value, long modulus)
    {
        var r = value % modulus;
        if (r < 0) r += modulus;
        if (r > modulus / 2) r -= modulus;
        return r;
    }

    private static long CenteredModBig(BigInteger value, long modulus)
    {
        var mod = new BigInteger(modulus);
        var r = value % mod;
        if (r.Sign < 0) r += mod;
        if (r > mod / 2) r -= mod;
        return (long)r;
    }

    private static long[] PolyAddModQ(long[] a, long[] b)
    {
        var res = new long[RingN];
        for (var i = 0; i < RingN; i++)
            res[i] = CenteredMod(a[i] + b[i], ModQ);
        return res;
    }

    private static long[] PolyNegModQ(long[] a)
    {
        var res = new long[RingN];
        for (var i = 0; i < RingN; i++)
            res[i] = CenteredMod(-a[i], ModQ);
        return res;
    }

    /// <summary>
    /// Exact negacyclic convolution in Z[X]/(X^n + 1) using BigInteger to prevent overflow.
    /// </summary>
    private static BigInteger[] PolyMulExact(long[] a, long[] b)
    {
        var res = new BigInteger[RingN];
        for (var i = 0; i < RingN; i++)
        {
            if (a[i] == 0) continue;
            var ai = new BigInteger(a[i]);
            for (var j = 0; j < RingN; j++)
            {
                if (b[j] == 0) continue;
                var prod = ai * new BigInteger(b[j]);
                var idx = i + j;
                if (idx < RingN)
                    res[idx] += prod;
                else
                    res[idx - RingN] -= prod;
            }
        }
        return res;
    }

    private static long[] PolyMulModQ(long[] a, long[] b)
    {
        var exact = PolyMulExact(a, b);
        var res = new long[RingN];
        for (var i = 0; i < RingN; i++)
            res[i] = CenteredModBig(exact[i], ModQ);
        return res;
    }

    private static long RoundDiv(BigInteger num, long den)
    {
        var bDen = new BigInteger(den);
        var half = bDen / 2;
        var q = num.Sign >= 0
            ? (num + half) / bDen
            : (num - half) / bDen;
        return (long)q;
    }

    public static KeyPair KeyGen(uint seed = 0x5A17F4E1u)
    {
        var rng = new DeterministicPrng(seed);

        // Sparse ternary secret key s with Hamming weight 4
        var s = new long[RingN];
        s[0] = 1;
        s[3] = -1;
        s[7] = 1;
        s[11] = -1;

        var a = new long[RingN];
        var e = new long[RingN];
        for (var i = 0; i < RingN; i++)
        {
            a[i] = rng.NextModQ();
            e[i] = rng.NextSmallError();
        }

        // pk0 = -(a*s + e) mod q, pk1 = a
        var asProd = PolyMulModQ(a, s);
        var pk0 = PolyNegModQ(PolyAddModQ(asProd, e));

        // Relinearization keys for s^2 using gadget base B=16
        var s2 = PolyMulModQ(s, s);
        var rlk0 = new long[GadgetDigits][];
        var rlk1 = new long[GadgetDigits][];
        long basePow = 1;
        for (var d = 0; d < GadgetDigits; d++)
        {
            var ai = new long[RingN];
            var ei = new long[RingN];
            for (var i = 0; i < RingN; i++)
            {
                ai[i] = rng.NextModQ();
                ei[i] = rng.NextSmallError();
            }

            var ais = PolyMulModQ(ai, s);
            var term = PolyNegModQ(PolyAddModQ(ais, ei));
            for (var i = 0; i < RingN; i++)
                term[i] = CenteredMod(term[i] + basePow * s2[i], ModQ);

            rlk0[d] = term;
            rlk1[d] = ai;
            basePow *= GadgetBase;
        }

        return new KeyPair(s, pk0, a, new RelinearizationKey(rlk0, rlk1));
    }

    public static Ciphertext Encrypt(int plaintext, KeyPair keys, uint seed)
    {
        var m = ((plaintext % PlainT) + PlainT) % PlainT;
        var rng = new DeterministicPrng(seed);

        var u = new long[RingN];
        // Sparse ternary ephemeral mask u (weight 4)
        for (var k = 0; k < 4; k++)
        {
            var idx = (int)(rng.NextUInt() % (uint)RingN);
            u[idx] = (rng.NextUInt() & 1u) == 0 ? 1L : -1L;
        }

        var e1 = new long[RingN];
        var e2 = new long[RingN];
        for (var i = 0; i < RingN; i++)
        {
            e1[i] = rng.NextSmallError();
            e2[i] = rng.NextSmallError();
        }

        var c0 = PolyAddModQ(PolyMulModQ(keys.Pk0, u), e1);
        c0[0] = CenteredMod(c0[0] + Delta * m, ModQ);
        var c1 = PolyAddModQ(PolyMulModQ(keys.Pk1, u), e2);

        return new Ciphertext(c0, c1);
    }

    public static Ciphertext HomomorphicAdd(Ciphertext a, Ciphertext b)
        => new(PolyAddModQ(a.C0, b.C0), PolyAddModQ(a.C1, b.C1));

    /// <summary>
    /// Exact BFV homomorphic multiplication with t/q scaling and base-16 relinearization.
    /// </summary>
    public static Ciphertext HomomorphicMultiply(Ciphertext a, Ciphertext b, RelinearizationKey rlk)
    {
        var d0Exact = PolyMulExact(a.C0, b.C0);
        var d1PartA = PolyMulExact(a.C0, b.C1);
        var d1PartB = PolyMulExact(a.C1, b.C0);
        var d2Exact = PolyMulExact(a.C1, b.C1);

        var d0 = new long[RingN];
        var d1 = new long[RingN];
        var d2 = new long[RingN];

        // Scale by t / q = 1 / Delta with nearest-integer rounding
        for (var i = 0; i < RingN; i++)
        {
            d0[i] = CenteredMod(RoundDiv(d0Exact[i], Delta), ModQ);
            d1[i] = CenteredMod(RoundDiv(d1PartA[i] + d1PartB[i], Delta), ModQ);
            d2[i] = CenteredMod(RoundDiv(d2Exact[i], Delta), ModQ);
        }

        // Balanced base-B decomposition of d2 for relinearization
        var c0New = (long[])d0.Clone();
        var c1New = (long[])d1.Clone();
        var rem = (long[])d2.Clone();

        for (var digit = 0; digit < GadgetDigits; digit++)
        {
            var slice = new long[RingN];
            for (var i = 0; i < RingN; i++)
            {
                var r = CenteredMod(rem[i], GadgetBase);
                slice[i] = r;
                rem[i] = (rem[i] - r) / GadgetBase;
            }

            var prod0 = PolyMulModQ(slice, rlk.Rlk0[digit]);
            var prod1 = PolyMulModQ(slice, rlk.Rlk1[digit]);
            c0New = PolyAddModQ(c0New, prod0);
            c1New = PolyAddModQ(c1New, prod1);
        }

        return new Ciphertext(c0New, c1New);
    }

    public static (int DecryptedConstant, long MaxAbsNoise, double NoiseBudgetBits, double RatioToHalfQ) DecryptAndMeasureNoise(
        Ciphertext ct, long[] secretKey, int expectedPlaintextModT)
    {
        var c1s = PolyMulModQ(ct.C1, secretKey);
        var phase = PolyAddModQ(ct.C0, c1s);

        // Decrypt constant coefficient: round(phase[0] * t / q) mod t = round(phase[0] / Delta) mod t
        var rounded = RoundDiv(new BigInteger(phase[0]), Delta);
        var decrypted = (int)(((rounded % PlainT) + PlainT) % PlainT);

        // Compute exact infinity-norm noise across all ring coefficients
        var exp = ((expectedPlaintextModT % PlainT) + PlainT) % PlainT;
        long maxAbsNoise = 0;
        for (var i = 0; i < RingN; i++)
        {
            var expectedScaled = i == 0 ? Delta * exp : 0L;
            var err = Math.Abs(CenteredMod(phase[i] - expectedScaled, ModQ));
            if (err > maxAbsNoise) maxAbsNoise = err;
        }

        // BFV decryption boundary is |v| < Delta / 2 (equivalently t*|v| < Q / 2)
        var halfDelta = Delta / 2.0;
        var ratio = maxAbsNoise / halfDelta;
        var budgetBits = maxAbsNoise == 0
            ? Math.Log2(halfDelta)
            : Math.Max(0.0, Math.Log2(halfDelta / maxAbsNoise));

        return (decrypted, maxAbsNoise, Math.Round(budgetBits, 2), Math.Round(ratio, 4));
    }

    public static ToyRlweProof RunExactVerificationProof(int plainA, int plainB)
    {
        var a = ((plainA % PlainT) + PlainT) % PlainT;
        var b = ((plainB % PlainT) + PlainT) % PlainT;

        var keys = KeyGen(0x5A17F4E1u);
        var ctA = Encrypt(a, keys, 0x11A2B3C4u);
        var ctB = Encrypt(b, keys, 0x22D4E5F6u);

        var (_, freshNoise, freshBudget, _) = DecryptAndMeasureNoise(ctA, keys.SecretKey, a);

        // 1. Homomorphic Addition: Dec(Enc(a) + Enc(b)) == (a + b) mod t
        var ctSum = HomomorphicAdd(ctA, ctB);
        var expectedSum = (a + b) % PlainT;
        var (decSum, addNoise, _, _) = DecryptAndMeasureNoise(ctSum, keys.SecretKey, expectedSum);

        // 2. Homomorphic Multiplication: Dec(Enc(a) * Enc(b)) == (a * b) mod t
        var ctProd = HomomorphicMultiply(ctA, ctB, keys.Rlk);
        var expectedProd = (a * b) % PlainT;
        var (decProd, mulNoise, _, _) = DecryptAndMeasureNoise(ctProd, keys.SecretKey, expectedProd);

        // 3. Repeated homomorphic multiplications until noise exceeds Q/(2t) (decryption boundary)
        var depthTrace = new List<ToyDepthTrace>();
        var current = ctA;
        var expectedAcc = a;
        var overflowDepth = -1;
        var corruptedAtOverflow = -1;
        var overflowRatio = 0.0;

        // Multiplier operand: ensure non-trivial progression using ctB (or Enc(2) if b==0)
        var multOperandVal = b == 0 ? 2 : b;
        var multOperandCt = b == 0 ? Encrypt(2, keys, 0x33E5F607u) : ctB;

        for (var depth = 0; depth <= 5; depth++)
        {
            if (depth > 0)
            {
                current = HomomorphicMultiply(current, multOperandCt, keys.Rlk);
                expectedAcc = (expectedAcc * multOperandVal) % PlainT;
            }

            var (decVal, maxNoise, budgetBits, ratio) = DecryptAndMeasureNoise(current, keys.SecretKey, expectedAcc);
            var exact = decVal == expectedAcc && ratio < 1.0;

            depthTrace.Add(new ToyDepthTrace(
                MulDepth: depth,
                ExpectedModT: expectedAcc,
                DecryptedModT: decVal,
                ExactMatch: exact,
                MaxAbsNoise: maxNoise,
                NoiseBudgetBits: budgetBits,
                RatioToHalfQ: ratio));

            if (!exact && overflowDepth == -1)
            {
                overflowDepth = depth;
                corruptedAtOverflow = decVal;
                overflowRatio = ratio;
            }
        }

        double ToNoiseBits(long noise) => noise <= 0 ? 0.0 : Math.Round(Math.Log2(noise), 2);

        return new ToyRlweProof(
            RingDegreeN: RingN,
            CiphertextModulusQ: ModQ,
            PlaintextModulusT: PlainT,
            PlainA: a,
            PlainB: b,
            DecryptedSum: decSum,
            ExpectedSum: expectedSum,
            AdditiveExact: decSum == expectedSum,
            DecryptedProduct: decProd,
            ExpectedProduct: expectedProd,
            MultiplicativeExact: decProd == expectedProd,
            FreshNoiseBits: ToNoiseBits(freshNoise),
            AfterAddNoiseBits: ToNoiseBits(addNoise),
            AfterMulNoiseBits: ToNoiseBits(mulNoise),
            OverflowAtMultiplicationDepth: overflowDepth,
            CorruptedValueAtOverflow: corruptedAtOverflow,
            OverflowNoiseRatioToHalfQ: overflowRatio,
            DepthTrace: depthTrace);
    }
}
