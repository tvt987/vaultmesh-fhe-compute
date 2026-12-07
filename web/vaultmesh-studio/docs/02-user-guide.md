# 02 — Hướng Dẫn Sử Dụng / Interactive User Guide

## 1. Bố Cục Giao Diện Tổng Thể / Studio Layout Overview

### Tiếng Việt
**VaultMesh FHE Studio** được tổ chức theo cấu trúc 3 tầng mạch lạc giúp kỹ sư thao tác tức thì từ trên xuống dưới mà không bị che khuất góc nhìn 3D:

1. **Thanh Tiêu Đề Trên Cùng (`Masthead Header`):** Chứa nhận diện `VAULTMESH FHE`, hai nhãn trạng thái (`DETERMINISTIC TWIN`, `LWE 128-BIT PQ`), nút cuộn nhanh xuống phòng thí nghiệm (`Sections`), nút mở tài liệu kỹ thuật (`Docs & Tech`), bảng phím tắt (`? Keys`) và nút chuyển đổi ngôn ngữ song ngữ tức thì (`VI / EN`).
2. **Tầng Hero 2 Cột (`3D Cryo-Modulus Reactor Chamber` + `Cryo-Modulus Control Rail`):** Cột trái là sân khấu WebGL 3D tương tác kèm HUD góc máy, ánh sáng và thanh chu trình sống 4 pha; cột phải là bảng điều khiển tham số RLWE (`Scheme`, `N`, `Depth L`, `Scale`, `Auto-Bootstrap`, `ALU Gate`) và 4 chỉ số KPI thời gian thực.
3. **Tầng Phòng Thí Nghiệm Chuyên Sâu (`Deep Cryptographic Workbench`):** Được nạp trì hoãn (lazy-loaded) ngay bên dưới tầng Hero gồm 4 phân khu độc lập (`01 Noise & Toy Ring`, `02 Blind AI Lab`, `03 Scheme Bench`, `04 Security & SEAL`) cùng nút `PRINT A4 PDF`.

### English
The studio flows cleanly from top to bottom: the **Masthead Header** provides bilingual switching (`EN / VI`), shortcuts (`?`), and this embedded documentation dossier (`Docs & Tech`); the **Hero Stage** pairs the interactive Three.js 3D Cryo-Modulus Reactor with the live RLWE parameter inspector rail; and the deferred **Deep Workbench** below delivers exact BigInt toy-ring verification, blind AI inference, SIMD benchmarking, and post-quantum C++ code generation.

---

## 2. Điều Khiển Sân Khấu 3D / 3D Cryo-Modulus Stage Controls

### 2.1 Camera, Phóng Thu & Chế Độ Mặt Cắt / Camera, Zoom & Cutaway
- **4 góc máy cài sẵn (`Camera Presets`):**
  - `Reactor` (`HERO`): Toàn cảnh trụ lõi thạch anh, cặp tay laser lạnh đồng-vàng và bệ giám sát dư địa nhiễu ở vị trí `pos = [0.22, 2.62, 11.45]`.
  - `Macro` (`NOISE_MACRO`): Cận cảnh cột chất lỏng nhiễu plasma và cột tinh thể bên trong.
  - `Circuit` (`ALU_CIRCUIT`): Góc nghiêng toàn cảnh mạch quang học kết nối 4 cổng `ADD / MULT / RELIN / BOOTSTRAP`.
  - `Top Ring` (`TOP_RING`): Nhìn từ đỉnh xuống 3 vòng toán tử Ring-LWE đồng tâm, các vệ tinh quét nhiễu và ấn lục giác xanh ngọc.
- **Xoay quỹ đạo tự do (`Orbit Drag`):** Kéo chuột trái trên sân khấu 3D để xoay ngang (`yawOffset`) và điều chỉnh độ cao góc nhìn (`pitchOffset`). Bấm nút `Reset` hoặc phím `R` để đưa góc máy về vị trí gốc.
- **Phóng to / Thu nhỏ chống kẹt cuộn trang (`Anti-Scroll-Trap Zoom`):** Cuộn chuột thông thường luôn ưu tiên cuộn trang web mượt mà (0 độ trễ). Để phóng/thu sân khấu 3D, giữ phím `Ctrl` (hoặc `Cmd` / `Alt`) kết hợp cuộn chuột, hoặc bấm nút `+` / `-` trên thanh HUD.
- **Mở mặt cắt 112 độ (`Cutaway`):** Bấm nút `Cutaway` để kích hoạt shader `SectionCutawayGLSL` và `QuartzCryoGlassGLSL`, cắt mở một khe 112 độ ở mặt trước vỏ thạch anh và tự động đưa góc máy sang `Macro` để quan sát trực tiếp lõi tinh thể đa thức và vách ngăn ALU bên trong.
- **3 Bầu Khí Quyển Ánh Sáng PMREM (`Lighting Presets`):** Chuyển đổi tức thì giữa `Amethyst` (`amethyst-lab`), `Golden Copper` (`copper-forge`) và `Cryo Night` (`cryo-indigo`) với chi phí 0ms trong vòng lặp dựng hình nhờ bản đồ phản xạ PMREM đã nướng sẵn.
- **Tạm dừng GPU (`Pause / Play`):** Bấm `Pause` hoặc phím `Space` để đưa bộ dựng hình về trạng thái `PAUSED | 0 GPU`.

### 2.2 Tương Tác Trực Tiếp Trên Vật Thể 3D / Direct 3D Raycast Picking
Di chuột lên bất kỳ cụm thiết bị nào trên sân khấu để hiện thẻ chú thích động (Single Precision Callout), và **nhấp chuột trực tiếp** để kích hoạt hành động tương ứng:

| Vật Thể 3D / 3D Target | `pickId` | Hành Động Khi Nhấp Chuột / Click Action |
| :--- | :--- | :--- |
| Trụ lõi thạch anh (`Reactor Core`) | `reactor-core` | Bắn xung laser **Bootstrap Refresh** làm sạch nhiễu |
| Bệ đo nhiễu (`Noise Monolith`) | `noise-console` | Kích hoạt pha **03 Bootstrap Scrub** & bắn laser làm mới |
| Cặp tay laser lạnh (`Cryo-Laser Alpha / Beta`) | `cryo-laser-alpha` / `cryo-laser-beta` | Kích hoạt tia laser PBS quét sạch nhiễu tích lũy |
| Vệ tinh quét nhiễu (`Noise-Scrubber Pod`) | `scrubber-satellite` | Tập trung chú thích kiểm tra trạng thái Zero-Plaintext |
| Tàu con thoi bản mã (`Ciphertext Shuttle`) | `ciphertext-shuttle` | Cộng thêm `+1` phép cộng đồng cấu (`+1 Add`) |
| Vòng Ring-LWE trong / Cổng `MULT` | `ring-lwe-0` / `alu-mult` | Tăng thêm `+1` độ sâu nhân (`+1 Multiply`) |
| Cổng `ADD` | `alu-add` | Cộng thêm `+1` phép cộng đồng cấu (`+1 Add`) |
| Cổng `RELIN` / Vòng Ring-LWE ngoài | `alu-relin` / `ring-lwe-1..2` | Bật hoặc tắt chế độ mặt cắt `Cutaway` |
| Cổng `BOOTSTRAP` | `alu-bootstrap` | Bắn tia laser tái tạo dư địa nhiễu |

---

## 3. Thanh Chu Trình Sống 4 Pha / Living World Activity Choreography Bar

Thanh điều khiển nằm ở cạnh dưới sân khấu 3D (`FHE LIVING COMPUTE`) cho phép quan sát hoặc tự chọn từng pha trong quy trình tính toán đồng cấu khép kín:

1. **Pha 01 — `Blind Encrypt` / `Mã Hóa Dữ Liệu Mù` (7.5s, tím `#c084fc`):** Tàu con thoi và các vệ tinh quét nhiễu phóng 6 quả cầu bản mã tím-vàng vào lõi trong khi cặp tay laser hiệu chuẩn khóa mục tiêu (`encrypt-dispatch`). Khuyến nghị cổng `ADD`.
2. **Pha 02 — `Homomorphic Op` / `Tính Toán Trên Bản Mã` (8.0s, hổ phách `#f59e0b`):** Cặp tháp laser lạnh bám sát quỹ đạo (`track-homomorphic`), các quả cầu bản mã quay hội tụ và hòa trộn trong hai vòng số học vàng trong khi 5 vòng mức nhiễu dâng màu hổ phách. Khuyến nghị cổng `MULT`.
3. **Pha 03 — `Bootstrap Scrub` / `Tái Tạo Ngân Sách Nhiễu` (7.5s, xanh lơ `#22d3ee`):** Cặp tay laser lạnh đồng loạt khai hỏa tia PBS xanh ngọc (`laser-bootstrap`), 3 vệ tinh áp sát cột thạch anh cùng vòng laser dọc quét từ đỉnh xuống đáy trụ, chuyển các thanh nhiễu và vòng đo từ hổ phách về xanh ngọc.
4. **Pha 04 — `Zero-Exposure` / `Bảo Mật Toàn Trình 100%` (7.5s, xanh ngọc `#34d399`):** Ấn lục giác xanh ngọc trên đỉnh trụ phát sáng cực đại (`seal-verify`), tàu con thoi và các quả cầu kết quả xanh ngọc-vàng bay theo tuyến hồi tiếp về bệ điều khiển phía khách hàng — xác nhận `0 byte bản rõ` bị lộ.

- Nhấp vào bất kỳ nút pha nào (`01..04`) để khóa thủ công vào pha đó (tự tắt `Auto`).
- Bấm nút `Auto: ON / OFF` để bật lại hoặc tạm dừng chu trình tự động lặp 30.5 giây.

---

## 4. Bảng Điều Khiển Tham Số RLWE / Cryo-Modulus Control Rail

Các thanh trượt và nút ở cột phải cập nhật đồng thời cả trụ lõi 3D lẫn đồ thị ở phòng thí nghiệm:

1. **Chọn hệ mã (`FHE Scheme`):** `CKKS` (mặc định, số thực xấp xỉ SIMD), `BFV` (số nguyên chính xác), hoặc `TFHE` (Programmable Bootstrapping từng cổng).
2. **Chọn bậc vành (`Ring Degree N`):** `4K` (`4096`), `8K` (`8192`), `16K` (`16384`, mặc định), `32K` (`32768`). Giá trị `log2(Q)` tự động hiệu chỉnh theo bảng chuẩn 128-bit (`109 / 218 / 438 / 881` bit).
3. **Độ sâu nhân (`Mult Depth L`):** Kéo từ `1` đến `24` để tăng số tầng nhân liên tiếp.
4. **Tỷ lệ chính xác (`Scale log2(Delta)`):** Kéo từ `24` đến `54` bit (bước nhảy 2 bit) — chi phí mỗi phép nhân `CKKS` tăng tỷ lệ thuận theo `scaleBits + 1.4`.
5. **Công tắc `Auto-Bootstrap`:** Bật để hệ thống tự động chèn nhịp làm mới răng cưa khi dư địa sắp tụt dưới ngưỡng 44 bit; tắt để quan sát hiện tượng cạn kiệt nhiễu thực tế.
6. **Các nút tác vụ nhanh:**
   - `Bootstrap Laser`: Bật Auto-Bootstrap, xóa cộng dồn phụ và bắn sóng laser quét trục.
   - `+1 Multiply` / `+1 Add`: Thêm từng phép nhân hoặc phép cộng đồng cấu.
   - `Inject Q/2 Fault`: Nạp nhanh kịch bản thử tải khắc nghiệt (`CKKS`, `N = 8192`, `L = 12`, tắt Bootstrapping, ánh sáng `copper-forge`) để quan sát cảnh báo tràn `Q/2 OVERFLOW` đỏ rực và mở tab `Blind AI Lab`.
   - `Reset`: Khôi phục toàn bộ cấu hình về trạng thái mặc định an toàn (`CKKS`, `N = 16384`, `L = 11`, `Scale = 40b`, `Auto-Bootstrap = ON`).

---

## 5. Quy Trình Thực Hành 4 Phân Khu Workbench / Deep Workbench Workflows

### Phân khu 01 — `Noise & Toy Ring`
- Quan sát biểu đồ răng cưa `RLWE NOISE-BUDGET SAWTOOTH` so sánh đường dư địa còn lại (xanh ngọc) và đường nhiễu tích lũy (tím/đỏ) so với ngưỡng kích hoạt 44 bit.
- Kéo hai thanh trượt `Plaintext a (mod 17)` và `Plaintext b (mod 17)` (từ `1..16`) để chạy lại bộ mật mã BFV `BigInt` thực sự trên vành `X^16 + 1`. Kiểm tra kết quả `EXACT MATCH` ở độ sâu `L0..L2` và thời điểm tràn bảng ở `L3` (`Ratio Q/2t > 1.0x`).

### Phân khu 02 — `Blind AI Lab`
- Chuyển đổi giữa **Credit Scoring** và **Medical Triage**, kéo 5 thanh trượt đặc trưng (`0.00..1.00`) và quan sát mã cam kết `CIPHERTEXT SHA-256` cập nhật xác định ngay lập tức trong khi `SERVER PLAINTEXT: FALSE`.
- Thử tăng `Ensemble Passes` lên `4..6` tầng (`depth 16..24`) ở `N = 8192` rồi bật/tắt `Enable Bootstrapping`: quan sát biểu đồ đối chiếu `Sigmoid vs Degree-3 Polynomial` và nhật ký từng cổng `HOMOMORPHIC CIRCUIT LAYER TRACE` khi hệ thống chuyển từ `CORRUPTED_NOISE_OVERFLOW` về kết quả phân loại chính xác.

### Phân khu 03 — `Scheme Bench`
- Chọn mục tiêu bảo mật (`128 / 192 / 256-bit`) và độ sâu mạch mục tiêu `L = 1..24`.
- Xem hệ thống tự đề xuất `FASTEST FOR DEPTH L` và `PEAK SIMD THROUGHPUT`, kết hợp biểu đồ thang log và bảng ma trận 12 cấu hình chi tiết.

### Phân khu 04 — `Security & SEAL`
- Tinh chỉnh `Modulus Chain log2(Q)` (`50..1000` bit), `Error Sigma` (`1.0..8.0`) và `Secret Distribution` (`TERNARY / GAUSSIAN / BINARY`). Nếu vượt đường biên 128-bit trên đồ thị `Security Frontier`, nhãn trạng thái lập tức chuyển đỏ `OVER_MODULUS_INSECURE`.
- Chọn tab `OPENFHE 1.2 C++`, `SEAL 4.1 C++` hoặc `AUDIT JSON`, bấm `COPY` để sao chép hoặc `EXPORT FILE` để tải tệp `.cpp` / `.json`, hoặc bấm `PRINT A4 PDF` ở thanh điều hướng trên để in hồ sơ kỹ thuật.

---

## 6. Phím Tắt Nhanh / Keyboard Shortcuts

| Phím / Key | Chức Năng / Action |
| :--- | :--- |
| `1` - `4` | Chuyển nhanh giữa 4 phân khu Deep Workbench (`Noise`, `Blind AI`, `Bench`, `Security`) |
| `Space` | Tạm dừng / tiếp tục vòng lặp mô phỏng 3D (`0 GPU` khi tạm dừng) |
| `R` | Đặt lại góc máy 3D về chế độ `HERO` mặc định |
| `L` | Chuyển đổi nhanh giao diện song ngữ `EN / VI` |
| `?` | Mở / đóng hộp chú thích phím tắt |
| `Esc` | Đóng hộp phím tắt hoặc đóng cửa sổ Tài Liệu Dự Án (`Docs & Tech`) |
