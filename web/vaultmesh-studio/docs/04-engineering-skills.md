# 04 — Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix

## 1. Tổng Quan Năng Lực Kiến Trúc & Kỹ Thuật / Competency Overview

### Tiếng Việt
Dự án **VaultMesh FHE Compute v3.0** minh chứng năng lực thiết kế và thực thi trọn vẹn từ toán học mật mã hậu lượng tử, kiến trúc dịch vụ `.NET 10`, đồ họa 3D GLSL thời gian thực cho đến kỷ luật bảo mật OWASP và tự động hóa CI/CD. Mọi kỹ năng dưới đây đều gắn trực tiếp với mã nguồn, bài kiểm thử và hiện vật có thể kiểm chứng ngay trong kho mã.

### English
**VaultMesh FHE Compute v3.0** demonstrates end-to-end Solution Architect and Principal/Senior engineering depth spanning applied post-quantum cryptography, `.NET 10` Minimal API design, procedural Three.js/GLSL 3D systems, 60 FPS software-GPU hardening, strict OWASP security hygiene, and multi-runtime automated verification.

---

## 2. Ma Trận Kỹ Năng Theo Lĩnh Vực / Domain Skills Matrix

| Nhóm Kỹ Năng / Skill Pillar | Kỹ Thuật Cụ Thể Đã Triển Khai / Concrete Techniques Demonstrated | Minh Chứng Mã Nguồn / Codebase Evidence |
| :--- | :--- | :--- |
| **Mật Mã Học Ứng Dụng & Hậu Lượng Tử (Applied FHE / RLWE)** | Nhân chập đa thức đối xứng âm trên vành `Z_q[X] / (X^16 + 1)` bằng `BigInt`/`BigInteger`; khóa tái tuyến tính cơ số 16 (`gadget decomposition`); hạch toán dư địa nhiễu `BFV / CKKS / TFHE`; xấp xỉ đa thức minimax Sigmoid bậc 3 (`0.5 + 0.197z - 0.004z^3`); ước lượng bảo mật Core-SVP BKZ (`beta`, `delta_0`) theo bảng chuẩn HomomorphicEncryption.org; tự cài đặt đồng bộ FIPS 180-4 SHA-256. | `src/engine/toyRlweCrypto.ts`, `src/engine/fheEngine.ts`, `VaultMeshFhe.Core/Engines/ToyRlweCryptoEngine.cs`, `RlweSchemeEngine.cs`, `BlindInferenceEngine.cs`, `SecurityEstimatorEngine.cs` |
| **Kiến Trúc Hệ Thống Hai Nền Tảng (Solution Architecture)** | Thiết kế **Deterministic Digital Twin** đảm bảo khớp kết quả từng bit giữa `.NET 10` backend và React/TypeScript frontend qua bộ dữ liệu chuẩn chung `tests/golden_vectors.json`; thiết kế hướng hợp đồng **OpenAPI 3.1.0**; ghi chép quyết định kiến trúc chuẩn hóa (`ADR-001`, `ADR-002`); sinh mã tích hợp sẵn cho **Microsoft SEAL 4.1** và **OpenFHE v1.2**. | `openapi/openapi.yaml`, `tests/golden_vectors.json`, `docs/ADR-001-*.md`, `docs/ADR-002-*.md`, `VaultMeshFhe.Api/Program.cs` |
| **Đồ Họa 3D Thời Gian Thực & GLSL (Graphics Engineering)** | Viết 5 shader GLSL tùy biến (`FheNoiseFluidGLSL`, `QuartzCryoGlassGLSL`, `SectionCutawayGLSL`, `VolumetricFieldGLSL`, `LatticeCorePrismGLSL`); tổng hợp 7 bộ kết cấu PBR tất định (`>= 24 DataTexture`); nướng IBL môi trường đa bầu khí quyển (`ObsidianLabPMREM`); điều phối cặp tay laser lạnh đa trục, vệ tinh quét nhiễu, tàu con thoi bản mã và quy trình 4 pha (`fheActivityDirector.ts`); dò tia raycast và chiếu thẻ chú thích 2D. | `src/graphics/glslShaderLibrary.ts`, `proceduralPbrFoundry.ts`, `proceduralPmrem.ts`, `fheReactorScene.ts`, `livingFheActors.ts`, `spatialToolsOverlay.ts`, `src/engines/fheActivityDirector.ts` |
| **Kỹ Nghệ Hiệu Năng WebGL & Trình Duyệt (Performance Engineering)** | Phân tầng `high-gpu` vs `balanced-swiftshader`; đồng bộ không chặn **WebGL2 `fenceSync`**; nướng bóng tĩnh `512px`; kỷ luật **0 `PointLight`**; tái sử dụng bộ nhớ `StageScratchPool` (0 cấp phát trong `rAF`); nhường GPU `240ms` khi cuộn; chống kẹt cuộn `Ctrl+Scroll`; tạm dừng `0 GPU` qua sự kiện `tvt:pause-bg-webgl`, `visibilitychange`, `IntersectionObserver`; tách bundle `manualChunks` + `startTransition`. | `src/graphics/studioStageRuntime.ts`, `src/utils/studioMotion.ts`, `src/components/NoiseTower3D.tsx`, `vite.config.ts`, `src/App.tsx` |
| **UI/UX Kỹ Thuật & Song Ngữ (Frontend Architecture)** | Hệ thống giao diện tối đối chiếu cao (Smoked-Amethyst & Burnished-Copper), không dùng `backdrop-filter`, responsive 0px tràn ngang trên Desktop `1440x900` và Mobile `390x844`; hỗ trợ song ngữ đối xứng 100% `EN / VI`; hệ thống phím tắt VIP bỏ qua ô nhập liệu; trình đọc tài liệu Markdown sang React JSX thuần (`createPortal`, Quick Section Jump, Copy Markdown); chế độ in báo cáo A4 PDF. | `src/styles/app.css`, `src/i18n/translations.ts`, `src/components/ProjectDocsDrawer.tsx`, `src/docs/projectDocsData.ts`, `src/workbench/DeepWorkbenchSuite.tsx` |
| **Bảo Mật, Kiểm Thử & DevOps CI/CD (Quality & DevSecOps)** | Chính sách **OWASP Strict CSP** không CDN ngoài và không `'unsafe-eval'`; kiểm thử SAST tự động chặn sink chèn HTML thô và emoji UI; kiểm thử đối chiếu Golden Vectors hai chiều (C# xUnit + TypeScript Vitest); thiết lập `.NET 10` `TreatWarningsAsErrors=true`; container Docker đa tầng chạy quyền non-root `USER $APP_UID`; quy trình GitHub Actions 3 job tự động kiểm định trước khi phát hành GitHub Pages. | `index.html`, `src/engine/__tests__/hygieneAndI18n.test.ts`, `wave11FieldHardening.test.ts`, `goldenVectorsParity.test.ts`, `services/fhe-engine-dotnet/Directory.Build.props`, `Dockerfile`, `.github/workflows/ci-and-deploy.yml` |

---

## 3. Các Mẫu Thiết Kế & Quyết Định Kiến Trúc Nổi Bật / Key Architectural Patterns

### 3.1 Bộ Điều Phối Trạng Thái Thuần Khiết Tách Rời Khỏi Three.js (`fheActivityDirector.ts`)
Thay vì trộn logic thời gian và chuyển pha trực tiếp vào đối tượng 3D, toàn bộ chu trình 4 pha (`blind-encrypt` -> `homomorphic-op` -> `bootstrap-scrub` -> `zero-exposure`) được xây dựng dưới dạng **hàm thuần bất biến (pure immutable state machine)** (`advanceFheActivityState`, `sampleFheChoreography`, `selectFheActivityPhase`). Kiến trúc này cho phép kiểm thử đơn vị toàn bộ nhịp biên đạo trong môi trường Node mà không cần WebGL, đồng thời giữ lớp `LivingFheActorsAssembly` hoàn toàn sạch sẽ và chỉ tiêu thụ mẫu `FheChoreographySample`.

### 3.2 Bộ Giải Mã Markdown Thuần JSX An Toàn Tuyệt Đối (`ProjectDocsDrawer.tsx`)
Để nhúng trọn bộ 4 tài liệu kỹ thuật trực tiếp vào ứng dụng mà vẫn vượt qua toàn bộ quy tắc bảo mật OWASP CSP và bài kiểm thử SAST `hygieneAndI18n.test.ts`:
- Tệp tài liệu `.md` độc lập được nhập ở thời điểm đóng gói qua cơ chế `?raw` của Vite và tách vào chunk `React.lazy`.
- Bộ phân tích `parseMarkdownDocument` biến đổi văn bản Markdown thành cấu trúc AST có kiểu tĩnh (`heading`, `paragraph`, `unordered-list`, `ordered-list`, `code-block`, `table`, `blockquote`, `hr`) rồi dựng hoàn toàn bằng phần tử React chuẩn.
- Liên kết ngoài được kiểm duyệt giao thức nghiêm ngặt (chỉ chấp nhận `https://` hoặc `http://`) và gắn `rel="noopener noreferrer"`.

### 3.3 Chuẩn Hóa Kiểm Thử Đa Tầng / Multi-Layer Verification Rigor

| Tầng Kiểm Định / Verification Layer | Công Cụ / Tooling | Phạm Vi Bảo Phủ / Coverage Scope |
| :--- | :--- | :--- |
| **Backend Unit & API Integration** | `dotnet test VaultMeshFhe.sln -c Release` (`xUnit 2.9.3`) | `RlweSchemeEngineTests`, `ToyRlweCryptoTests`, `BlindInferenceEngineTests`, `SecurityEstimatorTests`, `GoldenVectorsParityTests`, `FheApiIntegrationTests` |
| **Frontend Crypto & Parity Suite** | `vitest run` (`src/engine/__tests__/*`, `src/engines/__tests__/*`) | Kiểm thử Toy-Ring BigInt (17 test), động cơ FHE (25 test), đối chiếu Golden Vectors (43 test), bộ điều phối Living World (6 test) |
| **Graphics, Smoothness & SAST Gates** | `wave9Smoothness.test.ts`, `wave11FieldHardening.test.ts`, `hygieneAndI18n.test.ts`, `projectDocs.test.ts` | Khóa cứng 5 shader GLSL, `>= 24` PBR texture, 0 `PointLight`, 0 `backdrop-filter`, OWASP CSP, đối xứng `EN/VI`, 0 emoji UI, toàn vẹn 4 tài liệu nhúng |
| **Playwright Visual & Layout QA** | Chromium SwiftShader (`1440x900` Desktop & `390x844` Mobile) | Xác minh `0` lỗi console/pageerror, `0px` tràn ngang desktop & mobile, nút mở tài liệu không che HUD, chuyển mượt cả 4 tab tài liệu |

---

## 4. Quy Trình CI/CD & Đóng Gói Sản Xuất / CI/CD & Production Delivery

Quy trình `.github/workflows/ci-and-deploy.yml` thực thi tự động trên mọi lần đẩy mã và Pull Request tới nhánh `main`:

1. **Job 1 (`backend-dotnet-test`):** Cài đặt `.NET 10.0.x`, khôi phục giải pháp và chạy `dotnet test VaultMeshFhe.sln -c Release` với `TreatWarningsAsErrors=true`.
2. **Job 2 (`frontend-test-and-build`):** Cài đặt Node 22, chạy `npm ci`, toàn bộ suite `npm test` (Vitest) và biên dịch TypeScript + Vite (`tsc -b && vite build`), sau đó đóng gói artifact cho GitHub Pages.
3. **Job 3 (`deploy-pages`):** Chỉ phát hành lên GitHub Pages khi cả hai cổng kiểm định backend và frontend đều đạt **100% xanh**.
