# 03 — Công Nghệ Bên Trong / Tech Stack & Architecture

## 1. Bảng Công Nghệ Chính Xác / Exact Technology Stack

Toàn bộ phiên bản dưới đây được trích xuất trực tiếp từ `web/vaultmesh-studio/package.json`, `services/fhe-engine-dotnet/*.csproj`, `Directory.Build.props`, `Dockerfile` và `openapi/openapi.yaml`:

| Tầng / Layer | Công Nghệ & Phiên Bản / Technology & Exact Version | Vai Trò Trong Hệ Thống / System Role |
| :--- | :--- | :--- |
| **Frontend UI** | `React 18.3.1`, `React DOM 18.3.1`, `TypeScript 5.7.2` (`strict: true`) | Giao diện điều khiển song ngữ `EN/VI`, quản lý trạng thái tham số FHE và cổng đọc tài liệu thuần JSX |
| **Build & Test** | `Vite 6.0.5`, `@vitejs/plugin-react 4.3.4`, `Vitest 2.1.8` | Đóng gói ES2022 với chiến lược tách chunk thủ công (`manualChunks`) và kiểm thử đơn vị tốc độ cao |
| **3D & Shaders** | `Three.js 0.170.0`, `@types/three 0.170.0`, custom GLSL WebGL2 | Buồng lõi Cryo-Modulus, 5 shader GLSL chuyên dụng, 7 bộ vật liệu PBR sinh thủ tục và Living World 3D |
| **Icons** | `lucide-react 0.468.0` | Hệ thống biểu tượng vector sắc nét thay thế hoàn toàn emoji UI |
| **Backend API** | `.NET 10.0` (`net10.0`) ASP.NET Core Minimal API (`VaultMeshFhe.Api`) | 5 điểm cuối REST chuẩn `OpenAPI 3.1.0` phục vụ tính toán mật mã phía máy chủ |
| **Backend Core** | `VaultMeshFhe.Core` (`C# latest`, `TreatWarningsAsErrors=true`, `Deterministic=true`) | Các động cơ `RlweSchemeEngine`, `ToyRlweCryptoEngine`, `BlindInferenceEngine`, `SecurityEstimatorEngine` |
| **Backend Tests** | `xUnit 2.9.3`, `Microsoft.AspNetCore.Mvc.Testing 10.0.0`, `coverlet.collector 6.0.4` | Kiểm thử tích hợp HTTP API, kiểm thử toán học `BigInteger` và đối chiếu Golden Vectors |
| **Containerization** | Docker multi-stage (`sdk:10.0` -> `aspnet:10.0`, non-root `USER $APP_UID`), Docker Compose | Triển khai dịch vụ backend cô lập trên cổng `5080` kèm `HEALTHCHECK /health` |

---

## 2. Kiến Trúc Bản Sao Số Hai Nền Tảng / Dual-Runtime Digital Twin Architecture

```text
+-----------------------------------------------------------------------------+
|                         VaultMesh FHE Compute v3.0                          |
+-------------------------------------+---------------------------------------+
|  Browser Studio (web/vaultmesh-     |  Backend Service (services/fhe-       |
|  studio — React 18 + Vite + Three)  |  engine-dotnet — .NET 10 Minimal API) |
+-------------------------------------+---------------------------------------+
| src/engine/fheEngine.ts             | VaultMeshFhe.Core/Engines/            |
|   - analyzeNoiseBudget()            |   - RlweSchemeEngine.cs               |
|   - evaluateBlindInference()        |   - BlindInferenceEngine.cs           |
|   - runSchemeBenchmark()            |   - SecurityEstimatorEngine.cs        |
|   - estimateLatticeSecurity()       |                                       |
|   - sha256HexSync() (FIPS 180-4)    |                                       |
| src/engine/toyRlweCrypto.ts         |   - ToyRlweCryptoEngine.cs            |
|   - BigInt Z_q[X]/(X^16+1) BFV      |   - BigInteger Z_q[X]/(X^16+1) BFV    |
|   - LCG PRNG (1664525 / 1013904223) |   - LCG PRNG (1664525 / 1013904223)   |
+------------------+------------------+-------------------+-------------------+
                   |                                      |
                   +------> Shared Contract Parity <------+
                            tests/golden_vectors.json
                            openapi/openapi.yaml (3.1.0)
```

### 2.1 Cơ Chế Đồng Bộ Toán Học Bit-for-Bit / Deterministic Cross-Runtime Parity
- **Vành đa thức BFV thực (`Z_q[X] / (X^16 + 1)`):** Cả TypeScript (`BigInt`) và C# (`System.Numerics.BigInteger`) dùng chung hằng số `TOY_RING_N = 16`, `TOY_PLAIN_T = 17`, `TOY_DELTA = 262,144 (2^18)`, `TOY_MOD_Q = 4,456,448`, cơ số tái tuyến tính `GADGET_BASE = 16` (`6` chữ số) và phép chia làm tròn cân tâm (`centeredModBig`, `roundDivBig`).
- **Bộ sinh số giả ngẫu nhiên xác định (`DeterministicPrng`):** Sử dụng LCG 32-bit không dấu (`state = (state * 1664525 + 1013904223) >>> 0`) với hạt giống cố định (`0x5a17f4e1`, `0x11a2b3c4`, `0x22d4e5f6`) đảm bảo bản mã, khóa tái tuyến tính và dấu vết độ sâu `L0..L5` khớp chính xác từng đơn vị nhiễu giữa C# và TypeScript.
- **Băm cam kết đồng bộ không phụ thuộc thư viện ngoài (`sha256HexSync`):** Triển khai thuần FIPS 180-4 trên `Uint32Array` để tạo chuỗi hex SHA-256 giống hệt `SHA256.HashData` trong `.NET 10` ngay trong luồng đồng bộ của React `useMemo`.

### 2.2 Bề Mặt REST API (`OpenAPI 3.1.0`, Cổng `5080`)
- `GET /health` — Trạng thái dịch vụ, phiên bản `3.0.0`, danh sách hệ mã `["BFV", "CKKS", "TFHE"]` và bậc vành hỗ trợ.
- `POST /api/v1/fhe/scheme-bench` — Ma trận so sánh 12 cấu hình theo mục tiêu bảo mật `128 / 192 / 256-bit`.
- `POST /api/v1/fhe/noise-budget` — Đường cong răng cưa nhiễu RLWE và kết quả chứng minh Toy-Ring thực.
- `POST /api/v1/fhe/blind-inference` — Đánh giá đa thức logistic bậc 3 `0.5 + 0.197z - 0.004z^3` trên bản mã mù.
- `POST /api/v1/fhe/security-estimate` — Ước lượng Core-SVP BKZ (`beta`, `delta_0`) và sinh mã C++ cho SEAL 4.1 / OpenFHE 1.2.

---

## 3. Phân Tách Mô-Đun Frontend & Chiến Lược Tách Chunk / Modularity & Chunking

Cấu hình `vite.config.ts` đặt `base: "./"`, chuẩn hóa đường dẫn Windows (`id.split("\\").join("/")`) và chia bundle thành các gói độc lập nhằm tối ưu thời gian dựng khung đầu tiên:

| Chunk / Module | Thành Phần Bên Trong / Included Modules | Chiến Lược Nạp / Loading Strategy |
| :--- | :--- | :--- |
| `react-vendor` | `react`, `react-dom`, `scheduler` | Tải lõi ban đầu |
| `three-vendor` | `node_modules/three` | Tải trì hoãn cùng `NoiseTower3D` |
| `graphics-aaa` | `src/graphics/*`, `src/components/NoiseTower3D.tsx` | `React.lazy` + `<Suspense>` cho sân khấu Hero |
| `workbench-deep` | `src/workbench/*`, `src/tabs/*`, 4 biểu đồ SVG (`NoiseGrowthChart`, `SigmoidChart`, `BenchChart`, `SecurityFrontierChart`) | Trì hoãn bằng `startTransition` + cửa sổ ổn định cuộn `280ms` (không va chạm khi người dùng đang cuộn trang) |
| `ProjectDocsDrawer` | `src/components/ProjectDocsDrawer.tsx`, `src/docs/projectDocsData.ts` + 4 tệp `.md?raw` | `React.lazy` chỉ nạp khi người dùng mở nút `Docs & Tech` |

---

## 4. Kiến Trúc Đồ Họa 3D & 5 Shader GLSL Chuyên Dụng / 3D Rendering & GLSL Pipeline

### 4.1 Hệ Thống 5 Shader GLSL (6 thực thể `tvtCustomShader`)
Định nghĩa tập trung trong `src/graphics/glslShaderLibrary.ts`:

1. **`FheNoiseFluidGLSL`:** Chất lỏng plasma nhiễu RLWE xoay xoắn ốc 2 tầng (`fbm2` giải tích, không dùng `5x fbm3` sai phân hữu hạn) đổi màu tuyến tính từ chàm sâu -> thạch anh tím -> hổ phách/đỏ thẫm gần ngưỡng `Q/2`, tích hợp dải sóng laser Bootstrap quét dọc `uBootstrapSweepY`.
2. **`QuartzCryoGlassGLSL`:** Thành trụ thạch anh mờ có viền Fresnel sắc sai, vạch chia độ khắc laser (`majorTicks`, `minorTicks`), dải cảnh báo đỏ `Q/2` và thuật toán cắt góc `112 độ` (`abs(angle) < 0.98` -> `discard`) kèm viền đồng đánh bóng.
3. **`SectionCutawayGLSL`:** Áp dụng cho nắp trao đổi nhiệt và lớp giáp phía sau, tạo mặt cắt đặc có vân gạch chéo (`poche`) ở mặt trong `!gl_FrontFacing` và viền đồng nổi bật.
4. **`VolumetricFieldGLSL` (2 chế độ):** `fresnel-barrier` (lưới lục giác `hexLattice` cho màn chắn laser Bootstrap) và `streamline-ribbon` (dòng xung quang học chạy liên tục dọc đường ống nối 4 cổng ALU).
5. **`LatticeCorePrismGLSL`:** Lõi tinh thể đa thức bên trong trụ và 4 khối bát diện pha lê tại các cổng `ADD / MULT / RELIN / BOOTSTRAP` phát sáng theo `uActiveBoost`.

### 4.2 Xưởng Vật Liệu PBR Thủ Tục, PMREM & Kỷ Luật Ánh Sáng (`0 PointLights`)
- **`proceduralPbrFoundry.ts`:** Tạo 7 bộ vật liệu PBR tất định (`burnished-copper`, `fluted-bronze`, `brushed-titanium`, `smoked-amethyst-obsidian`, `forged-carbon twill`, `optical-breadboard`, `copper-pcb`) với `>= 24` kết cấu `THREE.DataTexture` độc lập, giới hạn `normalStrength <= 0.65`, chuẩn hóa UV không gian thế giới (`normalizeWorldBoxUvs`) và quản lý thu hồi bộ nhớ GPU qua `DisposableRegistry`.
- **`ObsidianLabPMREM` (`proceduralPmrem.ts`):** Nướng sẵn 3 bản đồ môi trường IBL (`amethyst-lab`, `copper-forge`, `cryo-indigo`) đúng một lần khi khởi tạo và kiểm tra thay đổi (`dirty-check`) trước khi gán `scene.environment`, triệt tiêu 100% chi phí biên dịch lại vật liệu trong `rAF`.
- **Tuyệt đối 0 `PointLight`:** Toàn cảnh chỉ dùng 1 `HemisphereLight` + 2 `DirectionalLight` (đèn chính đổ bóng và đèn viền không đổ bóng). Các thành phần lặp lại dùng `THREE.InstancedMesh` (12 cột tường, 12 bu-lông bệ, 6 thanh giằng titan, răng cưa trên 3 vòng Ring-LWE và 48 viên bản mã bay).

---

## 5. Chiến Lược Chống Giật 60 FPS Trên SwiftShader & GPU Thực / 60 FPS Anti-Lag Strategy

Lớp `StudioStageRuntime` (`src/graphics/studioStageRuntime.ts`) thực thi đầy đủ các quy tắc ổn định khung hình:

- **Phân tầng tự động (`detectRenderTier`):** Kiểm tra `WEBGL_debug_renderer_info` để tách `high-gpu` (bóng `2048px`, `PCFSoftShadowMap`, `maxDpr <= 2`, thích ứng tự hạ bậc `stepDownHardwareQuality()` nếu có chuỗi 6 khung > 24ms) và `balanced-swiftshader` (bóng `512px` nướng tĩnh `shadowAutoUpdate = false`, `swiftshaderMaxDpr = 0.72`, chuyển bộ lọc kết cấu sang `LinearMipmapNearestFilter` với `anisotropy = 1`).
- **Không khóa chụp ảnh màn hình:** Khởi tạo `WebGLRenderer` với `preserveDrawingBuffer: false` để tránh treo lệnh đọc bộ đệm trên SwiftShader.
- **Đồng bộ hàng rào WebGL2 không chặn (`fenceSync`):** Chèn `gl2.fenceSync(SYNC_GPU_COMMANDS_COMPLETE, 0)` sau mỗi lần dựng hình trên SwiftShader và kiểm tra `clientWaitSync(..., 0, 0)` (hết hạn tối đa `180ms`) trước khi dựng khung tiếp theo, kết hợp khoảng nghỉ `setTimeout(>= 125ms)` thay vì quay vòng `rAF` rỗng 60Hz.
- **Nhường GPU khi cuộn & khi mở cửa sổ tài liệu:**
  - Bộ lắng nghe cuộn bị động (`{ passive: true }`) kích hoạt vùng nhường GPU `240ms` (`scrollingUntilMs`) bỏ qua `renderer.render()` trong lúc người dùng cuộn trang.
  - Khi mở cửa sổ `ProjectDocsDrawer`, sự kiện `window.dispatchEvent(new CustomEvent("tvt:pause-bg-webgl", { detail: { paused: true } }))` lập tức đặt `isModalPaused = true`, đưa mức dùng GPU nền về **0%** trong suốt thời gian đọc tài liệu.
  - Tự động tạm dừng hoàn toàn khi chuyển tab (`visibilitychange`), cuộn khỏi khung nhìn (`IntersectionObserver`), bật `prefers-reduced-motion: reduce`, hoặc bấm nút `Pause`.
- **Cấp phát bằng 0 trong vòng lặp khung hình:** Toàn bộ tính toán vector/ma trận/raycast tái sử dụng `StageScratchPool` khởi tạo một lần, và cập nhật thẻ chú thích (`vm-callout-pin`) + đồng hồ FPS trực tiếp qua DOM ref thay vì gọi React `setState` trong `rAF`.
- **Chống kẹt cuộn (Rule 12):** Sự kiện `wheel` không bị động (`{ passive: false }`) chỉ được gắn tạm thời khi người dùng giữ `Ctrl / Meta / Alt` để zoom, tháo bỏ ngay khi nhả phím.

---

## 6. Bảo Mật OWASP Strict CSP & Vệ Sinh Mã Nguồn / Security & OWASP CSP

`web/vaultmesh-studio/index.html` áp đặt chính sách bảo mật nội dung nghiêm ngặt:

```text
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
font-src 'self';
img-src 'self' data: blob:;
connect-src 'self';
object-src 'none';
base-uri 'self';
form-action 'self';
```

- **Không CDN ngoài, không font ngoài, không `'unsafe-eval'`:** Mọi tài nguyên, phông chữ dự phòng hệ thống và dữ liệu mật mã đều đóng gói cục bộ.
- **Không bơm HTML thô:** Gắn canvas WebGL bằng `container.replaceChildren(canvas)` có dự phòng SVG khi WebGL lỗi; trình đọc tài liệu `ProjectDocsDrawer` phân tích cú pháp Markdown sang cây React JSX thuần (tuyệt đối không dùng các sink chèn HTML thô hay đánh giá chuỗi động) và được kiểm tra tự động qua `hygieneAndI18n.test.ts`.
- **Không dùng `backdrop-filter` trong CSS:** Đảm bảo không phát sinh bề mặt compositing mờ gây tụt khung hình trên SwiftShader hoặc GPU tích hợp.
