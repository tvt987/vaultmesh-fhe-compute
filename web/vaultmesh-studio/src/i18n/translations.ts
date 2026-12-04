import type { Locale } from "../engine/types";

export interface TranslationPack {
  brandTitle: string;
  brandSubtitle: string;
  badgeVersion: string;
  badgeZeroPlaintext: string;
  badgePostQuantum: string;
  langToggleLabel: string;
  tab01: string;
  tab02: string;
  tab03: string;
  tab04: string;
  kpiNoiseBudget: string;
  kpiMaxSafeDepth: string;
  kpiBootstraps: string;
  kpiDecryptionStatus: string;
  statusVerifiedSafe: string;
  statusBootstrapped: string;
  statusCritical: string;
  statusOverflow: string;
  camTower: string;
  camCircuit: string;
  camTop: string;
  btnTriggerBootstrap: string;
  btnStepMult: string;
  btnStepAdd: string;
  btnResetTower: string;
  schemeLabel: string;
  ringDegreeLabel: string;
  targetDepthLabel: string;
  scaleBitsLabel: string;
  autoBootstrapLabel: string;
  toyProofTitle: string;
  toyProofSub: string;
  toyPlainA: string;
  toyPlainB: string;
  toyAddCheck: string;
  toyMulCheck: string;
  toyOverflowAt: string;
  toyPass: string;
  toyCorrupted: string;
  noiseChartTitle: string;
  noiseChartSub: string;
  noiseLegendBudget: string;
  noiseLegendNoise: string;
  noiseLegendThreshold: string;
  noiseLegendBootstrap: string;
  tower3dTitle: string;
  tower3dSub: string;
  fallbackNotice: string;
  blindTitle: string;
  blindSub: string;
  domainCredit: string;
  domainMedical: string;
  ensembleLayersLabel: string;
  enableBootstrapInference: string;
  serverBlindGuarantee: string;
  serverPlaintextFlag: string;
  commitmentDigest: string;
  wirePayload: string;
  exactSigmoidLabel: string;
  encryptedPolyLabel: string;
  approxErrLabel: string;
  noiseErrLabel: string;
  decisionLabel: string;
  totalLatencyLabel: string;
  circuitTraceTitle: string;
  sigmoidChartTitle: string;
  sigmoidChartSub: string;
  creditFeatures: [string, string, string, string, string];
  medicalFeatures: [string, string, string, string, string];
  benchTitle: string;
  benchSub: string;
  securityLevelLabel: string;
  benchFastest: string;
  benchHighestTp: string;
  benchTableScheme: string;
  benchTableRing: string;
  benchTableMaxQ: string;
  benchTableSlots: string;
  benchTableCtSize: string;
  benchTableMult: string;
  benchTableBootstrap: string;
  benchTableThroughput: string;
  benchTableMaxDepth: string;
  benchChartTitle: string;
  secTitle: string;
  secSub: string;
  secModulusLabel: string;
  secSigmaLabel: string;
  secDistLabel: string;
  secClassical: string;
  secQuantum: string;
  secBkzBeta: string;
  secHermite: string;
  secExpansion: string;
  secRelinKey: string;
  secFrontierTitle: string;
  exportSealTab: string;
  exportOpenFheTab: string;
  exportJsonTab: string;
  btnCopyCode: string;
  btnCopied: string;
  btnDownloadExport: string;
  footerStack: string;
  footerRights: string;
  loadingModule: string;
  hudPause: string;
  hudPlay: string;
  hudResetCam: string;
  hudPausedGpu: string;
  hudReducedGpu: string;
  shortcutsBtn: string;
  shortcutsTitle: string;
  shortcutTabs: string;
  shortcutPlayPause: string;
  shortcutResetCam: string;
  shortcutLocale: string;
  shortcutLegend: string;
  shortcutClose: string;
}

export const TRANSLATIONS: Record<Locale, TranslationPack> = {
  en: {
    brandTitle: "VAULTMESH FHE",
    brandSubtitle: "CKKS / BFV / TFHE Blind AI Inference & RLWE Noise-Budget Lab",
    badgeVersion: "v3.0 VIP PRO",
    badgeZeroPlaintext: "ZERO-PLAINTEXT SERVER",
    badgePostQuantum: "LWE POST-QUANTUM",
    langToggleLabel: "VI",
    tab01: "01 // 3D FHE NOISE TOWER & CIRCUIT",
    tab02: "02 // BLIND ENCRYPTED AI INFERENCE LAB",
    tab03: "03 // BFV vs CKKS vs TFHE PARAMETER BENCH",
    tab04: "04 // HOMOMORPHIC SECURITY & SEAL/OPENFHE EXPORT",
    kpiNoiseBudget: "REMAINING NOISE BUDGET",
    kpiMaxSafeDepth: "MAX SAFE DEPTH (NO BOOTSTRAP)",
    kpiBootstraps: "BOOTSTRAPPING REFRESHES",
    kpiDecryptionStatus: "DECRYPTION INTEGRITY",
    statusVerifiedSafe: "VERIFIED SAFE",
    statusBootstrapped: "BOOTSTRAPPED HEALTHY",
    statusCritical: "CRITICAL NEAR Q/2",
    statusOverflow: "NOISE OVERFLOW CORRUPTED",
    camTower: "TOWER",
    camCircuit: "CIRCUIT",
    camTop: "TOP",
    btnTriggerBootstrap: "TRIGGER BOOTSTRAPPING REFRESH",
    btnStepMult: "+1 CT MULT (DEPTH)",
    btnStepAdd: "+1 CT ADD",
    btnResetTower: "RESET CIRCUIT",
    schemeLabel: "FHE Scheme",
    ringDegreeLabel: "Polynomial Ring Degree N",
    targetDepthLabel: "Multiplicative Depth L",
    scaleBitsLabel: "CKKS Scale Bits log2(Delta)",
    autoBootstrapLabel: "Auto-Bootstrap Refresh",
    toyProofTitle: "LIVE RLWE RING PROOF — Z_q[X] / (X^16 + 1)",
    toyProofSub: "Exact BigInt negacyclic BFV convolution + base-16 relinearization until noise exceeds Q/(2t)",
    toyPlainA: "Plaintext a (mod 17)",
    toyPlainB: "Plaintext b (mod 17)",
    toyAddCheck: "Dec(Enc(a) + Enc(b))",
    toyMulCheck: "Dec(Enc(a) * Enc(b))",
    toyOverflowAt: "Observed Overflow Depth",
    toyPass: "EXACT MATCH",
    toyCorrupted: "CORRUPTED (> Q/2t)",
    noiseChartTitle: "RLWE NOISE-BUDGET GROWTH & BOOTSTRAPPING SAWTOOTH CURVE",
    noiseChartSub: "Remaining noise budget (bits) vs ciphertext noise envelope inside modulus Q",
    noiseLegendBudget: "Remaining Budget (bits)",
    noiseLegendNoise: "Accumulated Noise (bits)",
    noiseLegendThreshold: "Bootstrap Trigger Margin",
    noiseLegendBootstrap: "Bootstrap Refresh Wave",
    tower3dTitle: "3D HOMOMORPHIC CIPHERTEXT NOISE-BUDGET TOWER & CIRCUIT GRAPH",
    tower3dSub: "Transparent modulus cylinder log2(Q), glowing polynomial lattice rings, and live noise-level core",
    fallbackNotice: "WebGL unavailable — interactive SVG isometric lattice fallback active",
    blindTitle: "BLIND ENCRYPTED AI INFERENCE — DEGREE-3 LOGISTIC POLYNOMIAL",
    blindSub: "Server evaluates sigma(z) ~= 0.5 + 0.197z - 0.004z^3 purely over encrypted CKKS slots without ever seeing plaintext",
    domainCredit: "CREDIT SCORING",
    domainMedical: "MEDICAL TRIAGE",
    ensembleLayersLabel: "Encrypted Ensemble Depth Passes",
    enableBootstrapInference: "Enable Bootstrapping Refresh",
    serverBlindGuarantee: "ZERO-KNOWLEDGE BLIND COMPUTE PROOF",
    serverPlaintextFlag: "SERVER SAW PLAINTEXT",
    commitmentDigest: "CIPHERTEXT COMMITMENT (SHA-256)",
    wirePayload: "ENCRYPTED WIRE PAYLOAD",
    exactSigmoidLabel: "EXACT SIGMOID (CLIENT REF)",
    encryptedPolyLabel: "ENCRYPTED POLY OUTPUT",
    approxErrLabel: "POLY APPROX ERROR",
    noiseErrLabel: "NOISE-INDUCED ERROR",
    decisionLabel: "DECRYPTED DECISION CLASS",
    totalLatencyLabel: "END-TO-END LATENCY",
    circuitTraceTitle: "HOMOMORPHIC CIRCUIT LAYER TRACE",
    sigmoidChartTitle: "SIGMOID vs DEGREE-3 POLYNOMIAL APPROXIMATION (0.5 + 0.197x - 0.004x^3)",
    sigmoidChartSub: "Client plaintext reference curve vs encrypted minimax cubic polynomial evaluated in ciphertext",
    creditFeatures: [
      "Debt-to-Income Ratio",
      "Credit Utilization",
      "Payment History Score",
      "Income Stability Index",
      "Account Tenure Ratio"
    ],
    medicalFeatures: [
      "Systolic BP Deviation",
      "Heart Rate Variability Risk",
      "Biomarker CRP Index",
      "SpO2 Oxygen Deficit",
      "Age Risk Factor"
    ],
    benchTitle: "BFV vs CKKS vs TFHE PARAMETER & PERFORMANCE BENCHMARK",
    benchSub: "HomomorphicEncryption.org standard modulus bounds across ring degrees N in {4096, 8192, 16384, 32768}",
    securityLevelLabel: "Security Target (Classical)",
    benchFastest: "FASTEST FOR TARGET DEPTH",
    benchHighestTp: "PEAK SIMD THROUGHPUT",
    benchTableScheme: "Scheme",
    benchTableRing: "Ring N",
    benchTableMaxQ: "Max log2(Q)",
    benchTableSlots: "SIMD Slots",
    benchTableCtSize: "CT Size",
    benchTableMult: "Mult + Rescale",
    benchTableBootstrap: "Bootstrap",
    benchTableThroughput: "Throughput (ops/s)",
    benchTableMaxDepth: "Max Depth",
    benchChartTitle: "LOG-SCALE BOOTSTRAP LATENCY & MULTIPLICATIVE THROUGHPUT COMPARISON",
    secTitle: "LATTICE SECURITY ESTIMATOR & SEAL / OPENFHE C++ EXPORTER",
    secSub: "Core-SVP BKZ blocksize estimation, root Hermite factor delta_0, and production C++ context generation",
    secModulusLabel: "Ciphertext Modulus Chain log2(Q)",
    secSigmaLabel: "Discrete Gaussian Error Sigma",
    secDistLabel: "Secret Key Distribution",
    secClassical: "CLASSICAL SECURITY",
    secQuantum: "QUANTUM CORE-SVP",
    secBkzBeta: "BKZ BLOCKSIZE BETA",
    secHermite: "ROOT HERMITE DELTA_0",
    secExpansion: "CIPHERTEXT EXPANSION",
    secRelinKey: "RELIN KEY FOOTPRINT",
    secFrontierTitle: "HOMOMORPHICENCRYPTION.ORG SECURITY FRONTIER (N vs log2(Q))",
    exportSealTab: "MICROSOFT SEAL (C++)",
    exportOpenFheTab: "OPENFHE v1.2 (C++)",
    exportJsonTab: "AUDIT JSON",
    btnCopyCode: "COPY SNIPPET",
    btnCopied: "COPIED",
    btnDownloadExport: "EXPORT FILE",
    footerStack: "VaultMesh FHE Compute v3.0 · .NET 10 Minimal API + React 18 + Three.js RLWE Digital Twin",
    footerRights: "Zero-Server Client Cryptographic Sandbox · Strict OWASP CSP · 100% OpenAPI 3.1.0",
    loadingModule: "INITIALIZING CRYPTOGRAPHIC MODULE...",
    hudPause: "PAUSE",
    hudPlay: "PLAY",
    hudResetCam: "RESET",
    hudPausedGpu: "PAUSED | 0 GPU",
    hudReducedGpu: "REDUCED | 0 GPU",
    shortcutsBtn: "KEYS",
    shortcutsTitle: "FHE STUDIO SHORTCUTS",
    shortcutTabs: "Switch cryptographic workbenches",
    shortcutPlayPause: "Play / Pause 3D noise tower",
    shortcutResetCam: "Reset 3D camera smoothly",
    shortcutLocale: "Toggle EN / VI language",
    shortcutLegend: "Toggle shortcut legend",
    shortcutClose: "Close legend"
  },
  vi: {
    brandTitle: "VAULTMESH FHE",
    brandSubtitle: "Phòng Lab AI Mù Mã Hóa Đồng Cấu CKKS / BFV / TFHE & Tháp Nhiễu RLWE",
    badgeVersion: "v3.0 VIP PRO",
    badgeZeroPlaintext: "SERVER MÙ BẢN RÕ 100%",
    badgePostQuantum: "HẬU LƯỢNG TỬ LWE",
    langToggleLabel: "EN",
    tab01: "01 // THÁP NHIỄU 3D FHE & MẠCH ĐỒNG CẤU",
    tab02: "02 // PHÒNG LAB SUY LUẬN AI MÙ MÃ HÓA",
    tab03: "03 // ĐỐI SÁNH THAM SỐ BFV vs CKKS vs TFHE",
    tab04: "04 // BẢO MẬT MẠNG TINH THỂ & XUẤT SEAL/OPENFHE",
    kpiNoiseBudget: "NGÂN SÁCH NHIỄU CÒN LẠI",
    kpiMaxSafeDepth: "ĐỘ SÂU AN TOÀN TỐI ĐA",
    kpiBootstraps: "SỐ LẦN LÀM MỚI BOOTSTRAP",
    kpiDecryptionStatus: "TOÀN VẸN GIẢI MÃ",
    statusVerifiedSafe: "AN TOÀN XÁC THỰC",
    statusBootstrapped: "ĐÃ LÀM MỚI BOOTSTRAP",
    statusCritical: "CẢNH BÁO SÁT NGƯỠNG Q/2",
    statusOverflow: "TRÀN NHIỄU - HỎNG BẢN MÃ",
    camTower: "THÁP 3D",
    camCircuit: "MẠCH CỔNG",
    camTop: "TRÊN ĐỈNH",
    btnTriggerBootstrap: "KÍCH HOẠT LÀM MỚI BOOTSTRAPPING",
    btnStepMult: "+1 PHÉP NHÂN CT",
    btnStepAdd: "+1 PHÉP CỘNG CT",
    btnResetTower: "ĐẶT LẠI MẠCH",
    schemeLabel: "Hệ mã FHE",
    ringDegreeLabel: "Bậc vành đa thức N",
    targetDepthLabel: "Độ sâu nhân L",
    scaleBitsLabel: "Tỷ lệ CKKS log2(Delta)",
    autoBootstrapLabel: "Tự động Bootstrapping",
    toyProofTitle: "CHỨNG MINH VÀNH RLWE THỰC TẾ — Z_q[X] / (X^16 + 1)",
    toyProofSub: "Nhân đa thức BFV BigInt chính xác + khóa tái tuyến tính cơ số 16 cho tới khi nhiễu vượt Q/(2t)",
    toyPlainA: "Bản rõ a (mod 17)",
    toyPlainB: "Bản rõ b (mod 17)",
    toyAddCheck: "Dec(Enc(a) + Enc(b))",
    toyMulCheck: "Dec(Enc(a) * Enc(b))",
    toyOverflowAt: "Độ sâu tràn nhiễu thực đo",
    toyPass: "KHỚP CHÍNH XÁC",
    toyCorrupted: "LỖI TRÀN (> Q/2t)",
    noiseChartTitle: "ĐƯỜNG CONG RĂNG CƯA NGÂN SÁCH NHIỄU RLWE & BOOTSTRAPPING",
    noiseChartSub: "Ngân sách nhiễu còn lại (bit) so với biên độ nhiễu tích lũy trong mô-đun Q",
    noiseLegendBudget: "Ngân sách còn lại (bit)",
    noiseLegendNoise: "Nhiễu tích lũy (bit)",
    noiseLegendThreshold: "Ngưỡng kích hoạt Bootstrap",
    noiseLegendBootstrap: "Sóng làm mới Bootstrap",
    tower3dTitle: "THÁP NGÂN SÁCH NHIỄU 3D & ĐỒ THỊ MẠCH ĐỒNG CẤU",
    tower3dSub: "Trụ mô-đun log2(Q) trong suốt, vòng mạng đa thức phát sáng và lõi nhiễu biến đổi theo độ sâu",
    fallbackNotice: "Không có WebGL — đang chạy chế độ đồ họa SVG đẳng cự dự phòng",
    blindTitle: "SUY LUẬN AI MÙ MÃ HÓA — ĐA THỨC LOGISTIC BẬC 3",
    blindSub: "Máy chủ tính sigma(z) ~= 0.5 + 0.197z - 0.004z^3 hoàn toàn trên bản mã CKKS mà không hề thấy dữ liệu bản rõ",
    domainCredit: "CHẤM ĐIỂM TÍN DỤNG",
    domainMedical: "PHÂN LOẠI Y TẾ",
    ensembleLayersLabel: "Số tầng Ensemble mã hóa",
    enableBootstrapInference: "Bật làm mới Bootstrapping",
    serverBlindGuarantee: "CHỨNG CHỈ TÍNH TOÁN MÙ ZERO-PLAINTEXT",
    serverPlaintextFlag: "SERVER THẤY BẢN RÕ",
    commitmentDigest: "MÃ CAM KẾT BẢN MÃ (SHA-256)",
    wirePayload: "GÓI BẢN MÃ TRUYỀN TẢI",
    exactSigmoidLabel: "SIGMOID CHUẨN (CLIENT)",
    encryptedPolyLabel: "KẾT QUẢ ĐA THỨC MÃ HÓA",
    approxErrLabel: "SAI SỐ XẤP XỈ ĐA THỨC",
    noiseErrLabel: "SAI SỐ DO NHIỄU",
    decisionLabel: "NHÃN QUYẾT ĐỊNH GIẢI MÃ",
    totalLatencyLabel: "TỔNG ĐỘ TRỄ XỬ LÝ",
    circuitTraceTitle: "NHẬT KÝ TỪNG TẦNG MẠCH ĐỒNG CẤU",
    sigmoidChartTitle: "ĐƯỜNG CONG SIGMOID vs ĐA THỨC BẬC 3 (0.5 + 0.197x - 0.004x^3)",
    sigmoidChartSub: "Đối chiếu hàm kích hoạt Sigmoid chuẩn với đa thức bậc 3 tính trực tiếp trên bản mã",
    creditFeatures: [
      "Tỷ lệ Nợ trên Thu nhập",
      "Mức sử dụng hạn mức thẻ",
      "Điểm lịch sử thanh toán",
      "Chỉ số ổn định thu nhập",
      "Thâm niên tài khoản"
    ],
    medicalFeatures: [
      "Độ lệch Huyết áp tâm thu",
      "Rủi ro biến thiên nhịp tim",
      "Chỉ số viêm sinh học CRP",
      "Mức thiếu hụt oxy SpO2",
      "Hệ số rủi ro độ tuổi"
    ],
    benchTitle: "ĐỐI SÁNH THAM SỐ & HIỆU NĂNG BFV vs CKKS vs TFHE",
    benchSub: "Biên mô-đun chuẩn HomomorphicEncryption.org trên các bậc vành N thuộc {4096, 8192, 16384, 32768}",
    securityLevelLabel: "Mục tiêu bảo mật (Cổ điển)",
    benchFastest: "NHANH NHẤT CHO ĐỘ SÂU L",
    benchHighestTp: "THÔNG LƯỢNG SIMD CAO NHẤT",
    benchTableScheme: "Hệ mã",
    benchTableRing: "Bậc N",
    benchTableMaxQ: "log2(Q) tối đa",
    benchTableSlots: "Khe SIMD",
    benchTableCtSize: "Cỡ bản mã",
    benchTableMult: "Nhân + Rescale",
    benchTableBootstrap: "Bootstrap",
    benchTableThroughput: "Thông lượng (ops/s)",
    benchTableMaxDepth: "Độ sâu tối đa",
    benchChartTitle: "SO SÁNH ĐỘ TRỄ BOOTSTRAP (THANG LOG) & THÔNG LƯỢNG ĐỒNG CẤU",
    secTitle: "ƯỚC LƯỢNG BẢO MẬT LATTICE & XUẤT CẤU HÌNH SEAL / OPENFHE C++",
    secSub: "Tính toán khối BKZ Core-SVP, hệ số Hermite gốc delta_0 và sinh mã khởi tạo C++ chuẩn sản xuất",
    secModulusLabel: "Chuỗi mô-đun bản mã log2(Q)",
    secSigmaLabel: "Độ lệch chuẩn nhiễu Gaussian Sigma",
    secDistLabel: "Phân phối khóa bí mật",
    secClassical: "BẢO MẬT CỔ ĐIỂN",
    secQuantum: "BẢO MẬT LƯỢNG TỬ",
    secBkzBeta: "KÍCH THƯỚC KHỐI BKZ",
    secHermite: "HỆ SỐ HERMITE DELTA_0",
    secExpansion: "HỆ SỐ PHÌNH BẢN MÃ",
    secRelinKey: "DUNG LƯỢNG KHÓA RELIN",
    secFrontierTitle: "BIÊN BẢO MẬT HOMOMORPHICENCRYPTION.ORG (N vs log2(Q))",
    exportSealTab: "MICROSOFT SEAL (C++)",
    exportOpenFheTab: "OPENFHE v1.2 (C++)",
    exportJsonTab: "BÁO CÁO JSON",
    btnCopyCode: "SAO CHÉP MÃ",
    btnCopied: "ĐÃ SAO CHÉP",
    btnDownloadExport: "TẢI TỆP XUẤT",
    footerStack: "VaultMesh FHE Compute v3.0 · .NET 10 Minimal API + React 18 + Three.js Bản sao số RLWE",
    footerRights: "Môi trường mật mã chạy 100% tại trình duyệt · Chính sách OWASP CSP nghiêm ngặt · OpenAPI 3.1.0",
    loadingModule: "ĐANG KHỞI TẠO MÔ-ĐUN MẬT MÃ...",
    hudPause: "TẠM DỪNG",
    hudPlay: "CHẠY",
    hudResetCam: "ĐẶT LẠI",
    hudPausedGpu: "TẠM DỪNG | 0 GPU",
    hudReducedGpu: "GIẢM CHUYỂN ĐỘNG | 0 GPU",
    shortcutsBtn: "PHÍM TẮT",
    shortcutsTitle: "PHÍM TẮT STUDIO FHE",
    shortcutTabs: "Chuyển đổi 4 tab mật mã",
    shortcutPlayPause: "Tạm dừng / chạy tháp nhiễu 3D",
    shortcutResetCam: "Đặt lại góc camera 3D mượt",
    shortcutLocale: "Chuyển đổi ngôn ngữ EN / VI",
    shortcutLegend: "Bật / tắt bảng phím tắt",
    shortcutClose: "Đóng bảng phím tắt"
  }
};
