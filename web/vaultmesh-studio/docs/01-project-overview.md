# 01 — Tổng Quan Dự Án / Project Overview

## 1. Bối Cảnh Bài Toán Thực Tế / Real-World Domain Problem

### Tiếng Việt
Trong các ngành dữ liệu nhạy cảm cao như **thẩm định tín dụng ngân hàng (Credit Scoring)** và **phân loại cấp cứu y tế (Medical Triage)**, doanh nghiệp luôn đối mặt với một nghịch lý bảo mật cốt lõi: để chạy mô hình trí tuệ nhân tạo (AI/ML) trên đám mây, dữ liệu khách hàng thường phải được giải mã thành bản rõ (plaintext) trong bộ nhớ RAM của máy chủ. Ngay cả khi kết nối truyền tải dùng TLS và đĩa cứng được mã hóa ở trạng thái nghỉ (encryption-at-rest), dữ liệu đang được tính toán (data-in-use) vẫn có nguy cơ lộ lọt trước quản trị viên độc hại, lỗ hổng bộ nhớ hoặc tấn công chuỗi cung ứng.

**Mã hóa đồng cấu toàn phần (Fully Homomorphic Encryption — FHE)** dựa trên bài toán mạng tinh thể hậu lượng tử **Ring-LWE (RLWE)** giải quyết triệt để bài toán này bằng cách cho phép máy chủ thực thi phép cộng, phép nhân và đa thức suy luận AI trực tiếp trên bản mã (`serverSawPlaintext: false`) mà không bao giờ sở hữu khóa bí mật. Tuy nhiên, triển khai FHE thực tế có ba rào cản kỹ thuật lớn:

1. **Cạn kiệt dư địa nhiễu (Noise-Budget Exhaustion):** Mỗi phép nhân đồng cấu làm biên độ nhiễu bên trong bản mã tăng vọt; nếu vượt ngưỡng giải mã `Q/2` (hoặc `Q/(2t)` trong BFV), kết quả giải mã sẽ bị hỏng hoàn toàn do tràn mô-đun.
2. **Đánh đổi phức tạp giữa hệ mã và độ sâu mạch:** Lựa chọn sai giữa `CKKS` (số thực xấp xỉ SIMD), `BFV` (số nguyên chính xác) và `TFHE` (Programmable Bootstrapping từng cổng) hoặc chọn sai bậc vành đa thức `N in {4096, 8192, 16384, 32768}` dễ dẫn đến vi phạm chuẩn bảo mật hậu lượng tử 128-bit hoặc độ trễ tính toán vượt ngân sách.
3. **Khó trực quan hóa cơ chế toán học:** Kỹ sư và kiến trúc sư bảo mật cần một bản sao số (Digital Twin) có khả năng vừa mô phỏng chính xác đường cong răng cưa Bootstrapping, vừa chạy chứng minh mật mã học thực bằng số nguyên lớn (`BigInteger` / `BigInt`) trước khi xuất cấu hình C++ cho **Microsoft SEAL 4.1** hoặc **OpenFHE v1.2**.

### English
In regulated domains such as **financial credit underwriting** and **clinical medical triage**, organizations face the data-in-use security gap: cloud AI models traditionally require decrypting sensitive customer records into server RAM before scoring. **Fully Homomorphic Encryption (FHE)** over post-quantum **Ring-LWE (RLWE)** lattices eliminates plaintext exposure by allowing untrusted compute nodes to evaluate arithmetic circuits directly on ciphertexts (`serverSawPlaintext: false`).

**VaultMesh FHE Compute v3.0** is an interactive dual-runtime engineering studio and `.NET 10` cryptographic engine built to model, verify, and visualize RLWE noise growth, proactive Bootstrapping refresh, blind polynomial AI inference, SIMD scheme trade-offs, and Core-SVP post-quantum lattice security before teams commit parameters to production C++ runtimes.

---

## 2. Mục Tiêu Hệ Thống / System Goals

| Mục Tiêu / Goal | Triển Khai Thực Tế Trong VaultMesh / Concrete Implementation |
| :--- | :--- |
| **Zero-Plaintext Blind Compute Proof** | Đảm bảo bất biến `serverSawPlaintext === false` kèm băm cam kết FIPS 180-4 SHA-256 xác định trên mọi phiên suy luận AI mù. |
| **Dual-Layer Mathematical Verification** | Kết hợp mô hình tham số chuẩn `HomomorphicEncryption.org` (`N = 4096..32768`) với mạch chứng minh toán học thực trên vành thu nhỏ `Z_q[X] / (X^16 + 1)` (`t = 17`, `Delta = 2^18`, `q = 4,456,448`). |
| **Bit-for-Bit Dual-Runtime Parity** | Đồng bộ tuyệt đối kết quả giữa backend `.NET 10` (`VaultMeshFhe.Core`) và studio trình duyệt React/TypeScript qua `tests/golden_vectors.json` và bộ sinh ngẫu nhiên xác định LCG (`1664525 / 1013904223`). |
| **Interactive 3D Cryo-Modulus Twin** | Biến khái niệm nhiễu RLWE, mạch ALU 4 cổng (`ADD / MULT / RELIN / BOOTSTRAP`) và chu trình Living World 4 pha thành buồng phản ứng 3D thạch anh-đồng chạy mượt 60 FPS kể cả trên SwiftShader. |
| **Production C++ Context Export** | Sinh trực tiếp mã nguồn khởi tạo ngữ cảnh cho **Microsoft SEAL 4.1**, **OpenFHE v1.2**, và **Audit JSON** kèm kiểm định giới hạn hậu lượng tử 128/192/256-bit. |

---

## 3. Các Năng Lực Cốt Lõi / Flagship Capabilities

### 3.1 Buồng Lõi Cryo-Modulus 3D & Chứng Minh Vành Thực (`Noise & Toy Ring`)
- **Mô phỏng dư địa nhiễu RLWE (`analyzeNoiseBudget`):** Theo dõi đường cong suy giảm dư địa nhiễu (bit) qua từng tầng nhân sâu `L = 1..24`, tự động chèn nhịp làm mới răng cưa (`BOOTSTRAPPING_REFRESH` cho `CKKS/BFV` hoặc `TFHE_PBS_REFRESH` cho `TFHE`) khi dự trữ chạm ngưỡng an toàn.
- **Chứng minh mật mã thực `Z_q[X] / (X^16 + 1)` (`toyRlweCrypto.ts` & `ToyRlweCryptoEngine.cs`):** Thực hiện nhân chập đối xứng âm (negacyclic convolution) bằng `BigInt` / `BigInteger` cùng khóa tái tuyến tính cơ số 16 (`GADGET_BASE = 16`, `6` chữ số). Kiểm chứng trực tiếp:
  - `Dec(Enc(a) + Enc(b)) == (a + b) mod 17`
  - `Dec(Enc(a) * Enc(b)) == (a * b) mod 17`
  - Quan sát hỏng giải mã thật tại độ sâu `L = 3` khi nhiễu vượt tỷ số `1.0x Q/(2t)`.

### 3.2 Phòng Thí Nghiệm Suy Luận AI Mù (`Blind AI Lab`)
- **Hai bài toán thực tế:** **Credit Scoring** (5 đặc trưng: tỷ lệ nợ/thu nhập, dùng hạn mức thẻ, lịch sử thanh toán, ổn định thu nhập, thâm niên tài khoản) và **Medical Triage** (5 đặc trưng lâm sàng: lệch huyết áp tâm thu, rủi ro nhịp tim, chỉ số viêm CRP, thiếu oxy SpO2, hệ số độ tuổi).
- **Xấp xỉ đa thức Sigmoid bậc 3 minimax:** Máy chủ đánh giá `sigma_3(z) = 0.5 + 0.197z - 0.004z^3` trong miền `z in [-4.5, +4.5]`, tiêu tốn đúng 4 tầng độ sâu nhân cho mỗi lượt ensemble (`1..6` tầng, tổng độ sâu lên tới `L = 24`).
- **So sánh trực diện có/không có Bootstrapping:** Tắt Bootstrapping ở cấu hình sâu làm nổ nhiễu (`CORRUPTED_NOISE_OVERFLOW`, sai số xác suất vọt `>= 0.15`); bật Bootstrapping khôi phục sai số nhiễu về `< 2e-3` và giữ nguyên quyết định (`APPROVE_PRIME`, `CRITICAL_ICU_ALERT`, v.v.).

### 3.3 Ma Trận So Sánh Hệ Mã & Thông Lượng SIMD (`Scheme Bench`)
- Đối chiếu đầy đủ 12 cấu hình (`BFV`, `CKKS`, `TFHE` trên `N in {4096, 8192, 16384, 32768}`) theo 3 mức bảo mật `128 / 192 / 256-bit` của chuẩn HomomorphicEncryption.org.
- Tự động tính kích thước bản mã (KB), kích thước khóa đánh giá (MB), độ trễ `ADD` (micro giây), `MULT + RESCALE` (ms), độ trễ `Bootstrap` (ms), số khe SIMD (`N` cho BFV, `N/2` cho CKKS, `1` cho TFHE) và thông lượng chuẩn hóa (`ops/s`).

### 3.4 Ước Lượng Bảo Mật Hậu Lượng Tử & Xuất Mã C++ (`Security & SEAL`)
- Tính độ bảo mật cổ điển và lượng tử theo mô hình **Core-SVP BKZ** (kích thước khối `beta`, hệ số căn Hermite `delta_0`, phân phối khóa bí mật `TERNARY / GAUSSIAN / BINARY`, độ lệch chuẩn lỗi `sigma = 1.0..8.0`).
- Biểu đồ biên an toàn `N vs log2(Q)` và bộ xuất mã một chạm cho **OpenFHE 1.2 C++**, **Microsoft SEAL 4.1 C++**, **Audit JSON**, và xuất báo cáo **Print A4 PDF**.

---

## 4. Hệ Sinh Thái 3D Sống Động / Cryo-Modulus Interactive Robotics & Actors

Bên cạnh trụ phản ứng Cryo-Modulus và 4 cổng ALU (`ADD`, `MULT`, `RELIN`, `BOOTSTRAP`), tầng `src/graphics/livingFheActors.ts` kết hợp bộ điều phối `src/engines/fheActivityDirector.ts` tái hiện toàn bộ vòng đời tính toán mật mã ngay trên sân khấu 3D bằng hệ thống robot quang học chuyên biệt:

| Thành Phần 3D / 3D Actor | Vai Trò & Hành Vi Động / Role & Choreographed Behavior |
| :--- | :--- |
| **Twin Articulated Cryo-Laser Bootstrapping Emitter Arms** | Cặp tháp laser lạnh đồng-vàng & obsidian đa trục (`Arm Alpha` cạnh bệ đo nhiễu phía Tây, `Arm Beta` trên bệ phía Đông) tự động xoay góc phương vị, khớp vai-khuỷu bám quỹ đạo quả cầu bản mã và bắn tia laser PBS xanh ngọc quét sạch nhiễu trong Pha 03 (`encrypt-dispatch`, `track-homomorphic`, `laser-bootstrap`, `seal-verify`). |
| **3 Orbiting Noise-Scrubber Micro-Satellites & Ciphertext Transport Shuttle** | 3 vệ tinh quét nhiễu đa diện thạch anh-vàng bay quanh các vòng Ring-LWE phát vòng bảo vệ đồng tâm, phối hợp cùng tàu con thoi vận chuyển bản mã mang khung kẹp từ tính đưa bản mã tím-vàng vào lõi và hồi bến xanh ngọc. |
| **Ciphertext Noise-Budget Monolith** | Bệ điều khiển 3D nối cầu vật lý vào đế lò phản ứng, gắn màn hình CanvasTexture `RLWE NOISE BUDGET // PBS`, 8 thanh đo nhiễu 3D thời gian thực, đĩa phóng bản mã và nút kích hoạt Bootstrap màu xanh lơ. |
| **6 Sealed Violet-Gold Ciphertext Orbs** | 6 quả cầu bản mã kín màu tím-vàng di chuyển theo đường cong `CatmullRomCurve3` từ bệ điều khiển vào lõi, hòa trộn trong vòng tính toán vàng, được tia laser quét sạch sang xanh ngọc rồi quay về bến giải mã. |
| **Golden Homomorphic Fusion Rings** | Hai vòng số học đồng cấu quay ngược chiều quanh lõi khi thực hiện nhân bản mã mù ở Pha 02. |
| **5 Noise-Level Rings & Cyan PBS Laser** | 5 vòng đo mức nhiễu đồng tâm đổi màu từ hổ phách sang xanh ngọc khi vòng laser dọc xanh lơ (kèm 4 lưỡi phát tia đứng) quét từ đỉnh xuống đáy trụ thạch anh. |
| **Zero-Plaintext Exposure Crown** | Ấn bảo mật lục giác màu xanh ngọc nổi trên đỉnh buồng phản ứng, phát sáng cực đại ở Pha 04 xác nhận `0B plaintext` rò rỉ ra máy chủ. |

---

## 5. Giá Trị Kinh Doanh & Hiệu Quả Kỹ Thuật / Business & Engineering ROI

- **Giảm rủi ro sai tham số mật mã trước khi lập trình C++:** Phát hiện sớm tràn nhiễu `Q/2` hoặc cấu hình vượt trần `log2(Q)` bảo mật 128-bit chỉ trong vài giây thay vì mất nhiều ngày biên dịch và thử nghiệm thủ công trên SEAL/OpenFHE.
- **Tăng tốc thẩm định kiến trúc Privacy-Enhancing Technologies (PETs):** Cung cấp bằng chứng trực quan kèm báo cáo A4 PDF và mã C++ sẵn sàng bàn giao cho đội Risk, Compliance và Security Audit trong tài chính — y tế.
- **Kiến trúc tĩnh không chi phí vận hành đám mây cho bản demo:** Studio frontend chạy 100% cục bộ trong trình duyệt với OWASP CSP nghiêm ngặt và không gửi bản rõ ra mạng, đồng thời sẵn sàng ghép nối với dịch vụ `.NET 10` Minimal API (`docker compose up --build`, cổng `5080`) cho triển khai doanh nghiệp.
