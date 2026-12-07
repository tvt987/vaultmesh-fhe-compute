import type { Locale } from "../engine/types";

export interface TranslationPack {
  brandTitle: string;
  brandSubtitle: string;
  badgeTwin: string;
  badgePostQuantum: string;
  langToggleLabel: string;
  jumpWorkbench: string;
  workbenchSectionNoise: string;
  workbenchSectionBlind: string;
  workbenchSectionBench: string;
  workbenchSectionSecurity: string;
  inspectorTitle: string;
  kpiNoiseBudget: string;
  kpiMaxSafeDepth: string;
  kpiBootstraps: string;
  kpiDecryptionStatus: string;
  statusVerifiedSafe: string;
  statusBootstrapped: string;
  statusCritical: string;
  statusOverflow: string;
  camHero: string;
  camMacro: string;
  camCircuit: string;
  camTop: string;
  btnCutaway: string;
  cutawayOpen: string;
  cutawaySealed: string;
  atmoAmethyst: string;
  atmoCopper: string;
  atmoCryo: string;
  hudZoomIn: string;
  hudZoomOut: string;
  hudZoomHint: string;
  hudBudgetLabel: string;
  aluGateLabel: string;
  btnTriggerBootstrap: string;
  btnStepMult: string;
  btnStepAdd: string;
  btnOverflowStress: string;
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
  btnExportPdf: string;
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
  livingBarTitle: string;
  livingAutoOn: string;
  livingAutoOff: string;
  livingBarAria: string;
  docsLauncherBtn: string;
  docsDrawerTitle: string;
  docsQuickJump: string;
  docsCopyMd: string;
  docsCopiedMd: string;
  docsCloseLabel: string;
  btnTour: string;
  tourLabelPrefix: string;
  tourCancelHint: string;
  btnSoundOff: string;
  btnSoundOn: string;
  soundAriaLabel: string;
}

export const TRANSLATIONS: Record<Locale, TranslationPack> = {
  en: {
    brandTitle: "VAULTMESH FHE",
    brandSubtitle: "Cryo-Modulus RLWE Compute Chamber",
    badgeTwin: "DETERMINISTIC TWIN",
    badgePostQuantum: "LWE 128-BIT PQ",
    langToggleLabel: "VI",
    jumpWorkbench: "Sections ↓",
    workbenchSectionNoise: "01 // Noise & Toy Ring",
    workbenchSectionBlind: "02 // Blind AI Lab",
    workbenchSectionBench: "03 // Scheme Bench",
    workbenchSectionSecurity: "04 // Security & SEAL",
    inspectorTitle: "CRYO-MODULUS CONTROL",
    kpiNoiseBudget: "NOISE BUDGET",
    kpiMaxSafeDepth: "SAFE DEPTH",
    kpiBootstraps: "BOOTSTRAPS",
    kpiDecryptionStatus: "INTEGRITY",
    statusVerifiedSafe: "VERIFIED SAFE",
    statusBootstrapped: "BOOTSTRAPPED",
    statusCritical: "NEAR Q/2 LIMIT",
    statusOverflow: "Q/2 OVERFLOW",
    camHero: "Reactor",
    camMacro: "Macro",
    camCircuit: "Circuit",
    camTop: "Top Ring",
    btnCutaway: "Cutaway",
    cutawayOpen: "CUTAWAY OPEN",
    cutawaySealed: "SHROUD SEALED",
    atmoAmethyst: "Amethyst",
    atmoCopper: "Golden Copper",
    atmoCryo: "Cryo Night",
    hudZoomIn: "Zoom In",
    hudZoomOut: "Zoom Out",
    hudZoomHint: "Ctrl+Scroll Zoom",
    hudBudgetLabel: "BUDGET",
    aluGateLabel: "Active Homomorphic ALU",
    btnTriggerBootstrap: "Bootstrap Laser",
    btnStepMult: "+1 Multiply",
    btnStepAdd: "+1 Add",
    btnOverflowStress: "Inject Q/2 Fault",
    btnResetTower: "Reset",
    schemeLabel: "FHE Scheme",
    ringDegreeLabel: "Ring Degree N",
    targetDepthLabel: "Mult Depth L",
    scaleBitsLabel: "Scale log2(Delta)",
    autoBootstrapLabel: "Auto-Bootstrap",
    toyProofTitle: "LIVE TOY-RING PROOF — Z_q[X] / (X^16 + 1)",
    toyProofSub: "Exact BigInt BFV negacyclic convolution + base-16 relinearization until noise breaches Q/(2t)",
    toyPlainA: "Plaintext a (mod 17)",
    toyPlainB: "Plaintext b (mod 17)",
    toyAddCheck: "Dec(Enc(a)+Enc(b))",
    toyMulCheck: "Dec(Enc(a)*Enc(b))",
    toyOverflowAt: "Overflow Depth",
    toyPass: "EXACT MATCH",
    toyCorrupted: "CORRUPTED (> Q/2t)",
    noiseChartTitle: "RLWE NOISE-BUDGET SAWTOOTH & BOOTSTRAPPING CURVE",
    noiseChartSub: "Remaining noise budget (bits) vs ciphertext noise envelope inside modulus Q",
    noiseLegendBudget: "Remaining Budget (bits)",
    noiseLegendNoise: "Accumulated Noise (bits)",
    noiseLegendThreshold: "Bootstrap Margin",
    noiseLegendBootstrap: "Bootstrap Laser Refresh",
    tower3dTitle: "3D Alchemical Quartz-Glass Cryo-Modulus FHE Reactor Column",
    fallbackNotice: "WebGL unavailable — interactive SVG cryo-modulus fallback active",
    blindTitle: "BLIND ENCRYPTED AI INFERENCE — CUBIC LOGISTIC POLYNOMIAL",
    blindSub: "Server evaluates sigma(z) ~= 0.5 + 0.197z - 0.004z^3 purely on encrypted CKKS slots without plaintext",
    domainCredit: "CREDIT SCORING",
    domainMedical: "MEDICAL TRIAGE",
    ensembleLayersLabel: "Ensemble Passes",
    enableBootstrapInference: "Enable Bootstrapping",
    serverBlindGuarantee: "ZERO-PLAINTEXT COMPUTE PROOF",
    serverPlaintextFlag: "SERVER PLAINTEXT",
    commitmentDigest: "CIPHERTEXT SHA-256",
    wirePayload: "WIRE PAYLOAD",
    exactSigmoidLabel: "EXACT SIGMOID",
    encryptedPolyLabel: "ENCRYPTED POLY",
    approxErrLabel: "APPROX ERROR",
    noiseErrLabel: "NOISE ERROR",
    decisionLabel: "DECRYPTED CLASS",
    totalLatencyLabel: "END-TO-END LATENCY",
    circuitTraceTitle: "HOMOMORPHIC CIRCUIT LAYER TRACE",
    sigmoidChartTitle: "SIGMOID vs DEGREE-3 POLYNOMIAL (0.5 + 0.197x - 0.004x^3)",
    sigmoidChartSub: "Client plaintext reference curve vs encrypted minimax cubic polynomial",
    creditFeatures: [
      "Debt-to-Income Ratio",
      "Credit Utilization",
      "Payment History Score",
      "Income Stability Index",
      "Account Tenure Ratio"
    ],
    medicalFeatures: [
      "Systolic BP Deviation",
      "Heart Rate Risk",
      "Biomarker CRP Index",
      "SpO2 Oxygen Deficit",
      "Age Risk Factor"
    ],
    benchTitle: "BFV vs CKKS vs TFHE PARAMETER & SIMD BENCHMARK",
    benchSub: "HomomorphicEncryption.org modulus bounds across ring degrees N in {4096, 8192, 16384, 32768}",
    securityLevelLabel: "Security Target",
    benchFastest: "FASTEST FOR DEPTH L",
    benchHighestTp: "PEAK SIMD THROUGHPUT",
    benchTableScheme: "Scheme",
    benchTableRing: "Ring N",
    benchTableMaxQ: "Max log2(Q)",
    benchTableSlots: "SIMD Slots",
    benchTableCtSize: "CT Size",
    benchTableMult: "Mult+Rescale",
    benchTableBootstrap: "Bootstrap",
    benchTableThroughput: "Throughput",
    benchTableMaxDepth: "Max Depth",
    benchChartTitle: "LOG-SCALE BOOTSTRAP LATENCY & SIMD THROUGHPUT",
    secTitle: "LATTICE SECURITY & SEAL / OPENFHE C++ EXPORTER",
    secSub: "Core-SVP BKZ blocksize estimation, root Hermite delta_0, and production C++ context generation",
    secModulusLabel: "Modulus Chain log2(Q)",
    secSigmaLabel: "Error Sigma",
    secDistLabel: "Secret Distribution",
    secClassical: "CLASSICAL SEC",
    secQuantum: "QUANTUM SVP",
    secBkzBeta: "BKZ BETA",
    secHermite: "HERMITE DELTA_0",
    secExpansion: "CT EXPANSION",
    secRelinKey: "RELIN KEY MB",
    secFrontierTitle: "HOMOMORPHICENCRYPTION.ORG SECURITY FRONTIER (N vs log2(Q))",
    exportSealTab: "SEAL 4.1 C++",
    exportOpenFheTab: "OPENFHE 1.2 C++",
    exportJsonTab: "AUDIT JSON",
    btnCopyCode: "COPY",
    btnCopied: "COPIED",
    btnDownloadExport: "EXPORT FILE",
    btnExportPdf: "PRINT A4 PDF",
    footerStack: "VaultMesh FHE Compute · .NET 10 Minimal API + React 18 + Three.js Wave 11 Cryo-Modulus Twin",
    footerRights: "Zero-Plaintext Cryptographic Sandbox · Strict OWASP CSP · Shared Golden Vectors",
    loadingModule: "MOUNTING CRYPTOGRAPHIC WORKBENCH...",
    hudPause: "Pause",
    hudPlay: "Play",
    hudResetCam: "Reset",
    hudPausedGpu: "PAUSED | 0 GPU",
    hudReducedGpu: "REDUCED | 0 GPU",
    shortcutsBtn: "Keys",
    shortcutsTitle: "FHE STUDIO SHORTCUTS",
    shortcutTabs: "Focus workbench section (1-4)",
    shortcutPlayPause: "Play / Pause 3D reactor",
    shortcutResetCam: "Reset 3D camera orbit",
    shortcutLocale: "Toggle EN / VI language",
    shortcutLegend: "Toggle shortcut legend",
    shortcutClose: "Close",
    livingBarTitle: "FHE LIVING COMPUTE",
    livingAutoOn: "Auto: ON",
    livingAutoOff: "Auto: OFF",
    livingBarAria: "FHE Reactor Living Compute Phases",
    docsLauncherBtn: "Docs & Tech",
    docsDrawerTitle: "VAULTMESH FHE // ENGINEERING DOSSIER",
    docsQuickJump: "QUICK SECTION JUMP",
    docsCopyMd: "Copy MD",
    docsCopiedMd: "Copied",
    docsCloseLabel: "Close project documentation",
    btnTour: "Tour",
    tourLabelPrefix: "TOUR",
    tourCancelHint: "Drag to exit tour",
    btnSoundOff: "Sound: OFF",
    btnSoundOn: "Sound: ON",
    soundAriaLabel: "Toggle procedural FHE reactor foley audio"
  },
  vi: {
    brandTitle: "VAULTMESH FHE",
    brandSubtitle: "Buồng Lõi RLWE Mã Hóa Đồng Cấu",
    badgeTwin: "BẢN SAO XÁC ĐỊNH",
    badgePostQuantum: "HẬU LƯỢNG TỬ LWE",
    langToggleLabel: "EN",
    jumpWorkbench: "Mục Lab ↓",
    workbenchSectionNoise: "01 // Nhiễu & Vành",
    workbenchSectionBlind: "02 // AI Mù FHE",
    workbenchSectionBench: "03 // So Sánh Hệ",
    workbenchSectionSecurity: "04 // Bảo Mật C++",
    inspectorTitle: "ĐIỀU KHIỂN LÕI MODULUS",
    kpiNoiseBudget: "DƯ ĐỊA NHIỄU",
    kpiMaxSafeDepth: "ĐỘ SÂU AN TOÀN",
    kpiBootstraps: "LẦN BOOTSTRAP",
    kpiDecryptionStatus: "TOÀN VẸN",
    statusVerifiedSafe: "AN TOÀN",
    statusBootstrapped: "ĐÃ LÀM MỚI",
    statusCritical: "SÁT NGƯỠNG Q/2",
    statusOverflow: "TRÀN Q/2",
    camHero: "Trụ Lõi",
    camMacro: "Cận Cảnh",
    camCircuit: "Mạch ALU",
    camTop: "Trên Đỉnh",
    btnCutaway: "Mặt Cắt",
    cutawayOpen: "MỞ MẶT CẮT",
    cutawaySealed: "VỎ KÍN",
    atmoAmethyst: "Thạch Anh",
    atmoCopper: "Đồng Đỏ",
    atmoCryo: "Lạnh Sâu",
    hudZoomIn: "Phóng To",
    hudZoomOut: "Thu Nhỏ",
    hudZoomHint: "Ctrl+Cuộn Zoom",
    hudBudgetLabel: "DƯ ĐỊA",
    aluGateLabel: "Cổng ALU Đồng Cấu",
    btnTriggerBootstrap: "Laser Làm Mới",
    btnStepMult: "+1 Nhân",
    btnStepAdd: "+1 Cộng",
    btnOverflowStress: "Thử Tràn Q/2",
    btnResetTower: "Đặt Lại",
    schemeLabel: "Hệ Mã FHE",
    ringDegreeLabel: "Bậc Vành N",
    targetDepthLabel: "Độ Sâu Nhân L",
    scaleBitsLabel: "Tỷ Lệ log2(Delta)",
    autoBootstrapLabel: "Tự Động Bootstrap",
    toyProofTitle: "CHỨNG MINH VÀNH THỰC — Z_q[X] / (X^16 + 1)",
    toyProofSub: "Nhân đa thức BFV BigInt chính xác + khóa tái tuyến tính cơ số 16 tới khi tràn ngưỡng Q/(2t)",
    toyPlainA: "Bản rõ a (mod 17)",
    toyPlainB: "Bản rõ b (mod 17)",
    toyAddCheck: "Dec(Enc(a)+Enc(b))",
    toyMulCheck: "Dec(Enc(a)*Enc(b))",
    toyOverflowAt: "Độ Sâu Tràn",
    toyPass: "KHỚP TUYỆT ĐỐI",
    toyCorrupted: "LỖI TRÀN (> Q/2t)",
    noiseChartTitle: "ĐƯỜNG CONG RĂNG CƯA DƯ ĐỊA NHIỄU RLWE & BOOTSTRAP",
    noiseChartSub: "Dư địa nhiễu còn lại (bit) so với biên độ nhiễu tích lũy trong mô-đun Q",
    noiseLegendBudget: "Dư địa còn lại (bit)",
    noiseLegendNoise: "Nhiễu tích lũy (bit)",
    noiseLegendThreshold: "Ngưỡng kích hoạt",
    noiseLegendBootstrap: "Laser Bootstrap",
    tower3dTitle: "Trụ Lõi Thạch Anh Cryo-Modulus FHE 3D",
    fallbackNotice: "Không có WebGL — đang hiển thị đồ họa SVG dự phòng",
    blindTitle: "SUY LUẬN AI MÙ MÃ HÓA — ĐA THỨC LOGISTIC BẬC 3",
    blindSub: "Máy chủ tính sigma(z) ~= 0.5 + 0.197z - 0.004z^3 trên bản mã CKKS không thấy bản rõ",
    domainCredit: "TÍN DỤNG",
    domainMedical: "Y TẾ KHẨN",
    ensembleLayersLabel: "Tầng Ensemble",
    enableBootstrapInference: "Bật Bootstrap",
    serverBlindGuarantee: "CHỨNG CHỈ MÙ BẢN RÕ 100%",
    serverPlaintextFlag: "THẤY BẢN RÕ",
    commitmentDigest: "MÃ CAM KẾT SHA-256",
    wirePayload: "GÓI BẢN MÃ",
    exactSigmoidLabel: "SIGMOID CHUẨN",
    encryptedPolyLabel: "ĐA THỨC MÃ HÓA",
    approxErrLabel: "SAI SỐ XẤP XỈ",
    noiseErrLabel: "SAI SỐ NHIỄU",
    decisionLabel: "NHÃN QUYẾT ĐỊNH",
    totalLatencyLabel: "TỔNG ĐỘ TRỄ",
    circuitTraceTitle: "NHẬT KÝ TỪNG TẦNG MẠCH ĐỒNG CẤU",
    sigmoidChartTitle: "SIGMOID vs ĐA THỨC BẬC 3 (0.5 + 0.197x - 0.004x^3)",
    sigmoidChartSub: "Đối chiếu Sigmoid chuẩn với đa thức bậc 3 tính trực tiếp trên bản mã",
    creditFeatures: [
      "Tỷ lệ Nợ / Thu nhập",
      "Dùng hạn mức thẻ",
      "Lịch sử thanh toán",
      "Ổn định thu nhập",
      "Thâm niên tài khoản"
    ],
    medicalFeatures: [
      "Lệch Huyết áp",
      "Rủi ro nhịp tim",
      "Chỉ số viêm CRP",
      "Thiếu oxy SpO2",
      "Hệ số độ tuổi"
    ],
    benchTitle: "SO SÁNH THAM SỐ & THÔNG LƯỢNG BFV vs CKKS vs TFHE",
    benchSub: "Biên mô-đun chuẩn HomomorphicEncryption.org trên N thuộc {4096, 8192, 16384, 32768}",
    securityLevelLabel: "Mục tiêu bảo mật",
    benchFastest: "NHANH NHẤT Ở ĐỘ SÂU L",
    benchHighestTp: "THÔNG LƯỢNG SIMD ĐỈNH",
    benchTableScheme: "Hệ mã",
    benchTableRing: "Bậc N",
    benchTableMaxQ: "log2(Q) max",
    benchTableSlots: "Khe SIMD",
    benchTableCtSize: "Cỡ CT",
    benchTableMult: "Nhân+Rescale",
    benchTableBootstrap: "Bootstrap",
    benchTableThroughput: "Thông lượng",
    benchTableMaxDepth: "Độ sâu max",
    benchChartTitle: "ĐỘ TRỄ BOOTSTRAP (THANG LOG) & THÔNG LƯỢNG SIMD",
    secTitle: "BẢO MẬT MẠNG LATTICE & XUẤT MÃ SEAL / OPENFHE C++",
    secSub: "Ước lượng khối BKZ Core-SVP, hệ số Hermite delta_0 và sinh cấu hình C++ chuẩn sản xuất",
    secModulusLabel: "Chuỗi mô-đun log2(Q)",
    secSigmaLabel: "Độ lệch Sigma",
    secDistLabel: "Phân phối khóa",
    secClassical: "CỔ ĐIỂN",
    secQuantum: "LƯỢNG TỬ",
    secBkzBeta: "KHỐI BKZ",
    secHermite: "HERMITE DELTA_0",
    secExpansion: "PHÌNH BẢN MÃ",
    secRelinKey: "KHÓA RELIN",
    secFrontierTitle: "BIÊN BẢO MẬT HOMOMORPHICENCRYPTION.ORG (N vs log2(Q))",
    exportSealTab: "SEAL 4.1 C++",
    exportOpenFheTab: "OPENFHE 1.2 C++",
    exportJsonTab: "BÁO CÁO JSON",
    btnCopyCode: "SAO CHÉP",
    btnCopied: "ĐÃ CHÉP",
    btnDownloadExport: "TẢI TỆP",
    btnExportPdf: "IN PDF A4",
    footerStack: "VaultMesh FHE Compute · .NET 10 Minimal API + React 18 + Three.js Bản Sao Cryo-Modulus Wave 11",
    footerRights: "Môi trường mật mã chạy 100% tại trình duyệt · OWASP CSP nghiêm ngặt · Golden Vectors Đồng Bộ",
    loadingModule: "ĐANG NẠP PHÒNG LAB MẬT MÃ...",
    hudPause: "Dừng",
    hudPlay: "Chạy",
    hudResetCam: "Gốc",
    hudPausedGpu: "TẠM DỪNG | 0 GPU",
    hudReducedGpu: "GIẢM ĐỘNG | 0 GPU",
    shortcutsBtn: "Phím",
    shortcutsTitle: "PHÍM TẮT STUDIO FHE",
    shortcutTabs: "Chuyển phân khu Lab (1-4)",
    shortcutPlayPause: "Dừng / chạy lõi 3D",
    shortcutResetCam: "Đặt lại góc máy 3D",
    shortcutLocale: "Đổi ngôn ngữ EN / VI",
    shortcutLegend: "Bật / tắt bảng phím",
    shortcutClose: "Đóng",
    livingBarTitle: "MÔ PHỎNG FHE SỐNG",
    livingAutoOn: "Tự Động: BẬT",
    livingAutoOff: "Tự Động: TẮT",
    livingBarAria: "Chu trình hoạt động lõi FHE",
    docsLauncherBtn: "Tài Liệu",
    docsDrawerTitle: "VAULTMESH FHE // HỒ SƠ KỸ THUẬT",
    docsQuickJump: "MỤC LỤC NHANH",
    docsCopyMd: "Chép MD",
    docsCopiedMd: "Đã Chép",
    docsCloseLabel: "Đóng tài liệu dự án",
    btnTour: "Tham Quan",
    tourLabelPrefix: "THAM QUAN",
    tourCancelHint: "Kéo để thoát tour",
    btnSoundOff: "Âm Thanh: TẮT",
    btnSoundOn: "Âm Thanh: BẬT",
    soundAriaLabel: "Bật hoặc tắt âm thanh mô phỏng lõi FHE"
  }
};
