# Kịch bản Race Update #2 (~75 giây) & Bản nháp Superteam VN Instagrant — SolCheck VN v2.4

- **Link quay trực tiếp:** `https://tuananh810-fake.github.io/solana-winter-demo/`
- **Phiên bản đồng bộ:** `v2.4` (`21/21` unit test xanh trên CI, Desktop `1280×800` & Mobile `375×812` `0px` overflow)
- **Chuẩn bị trước khi bấm quay:** Mở link live ở zoom 100%, đợi 2 giây cho chấm xanh `Mainnet • ... ms`, số dư `561.40 USDC` và khung `Quét SPL rác & Ủy quyền (Delegate)` hiện chữ `Browser RPC Fallback · 3 ATA` rồi cuộn tới đầu Mục 3.

---

## Phần 1: Lời thoại quay màn hình Race Update #2 (~75 giây)

### 0:00 – 0:15 · Vấn đề còn kẹt từ bản trước
> *[Thao tác: Đứng ngay ở Mục 3 trên trang live, chỉ vào nhãn `v2.4` trên thanh topbar và khung `Quét SPL rác & Ủy quyền (Delegate)` đang hiện `Browser RPC Fallback · 3 ATA`]*
>
> "Chào anh em Superteam Vietnam! Đây là Race Update số 2 của SolCheck VN bản v2.4. Ở bản trước mình mới tự tính ATA để đọc được 3 đồng stablecoin chính thôi, còn đống token rác hay quyền ủy quyền delegate ẩn trong ví thì chịu, không quét nổi trên trình duyệt."

### 0:15 – 0:38 · Hai chỗ vướng thực tế & cách xử lý bằng Cloudflare Worker (177 dòng)
> *[Thao tác: Mở nhẹ dòng `Tùy chọn nâng cao: Cloudflare Worker Proxy (Helius Free DAS) & RPC riêng`, chỉ vào ô nhập Proxy URL rồi chuyển nhanh sang tab GitHub mở file `worker/helius-das-proxy.js` trong 3–4 giây]*
>
> "Lúc lắp Helius Free DAS vào mình vướng đúng hai chuyện. Thứ nhất, nhét API key vào thẳng frontend thì ai bấm F12 cũng lấy mất key ngay. Thứ hai, nếu để GitHub Pages tự gọi đại đường dẫn `/api` thì mở trang lên sẽ dính lỗi 404 đỏ lòm.
>
> Nên mình tách ra một file Cloudflare Worker proxy dài đúng 177 dòng chạy gói free. Key Helius nằm hoàn toàn phía server, có khóa CORS theo đúng domain, chặn địa chỉ ví sai và giới hạn lượt gọi theo IP. Còn khi chạy tĩnh trên GitHub Pages chưa gắn Worker thì trang tự về fallback 100% bằng Browser RPC, không bắn một request lỗi nào."

### 0:38 – 0:58 · Demo trực tiếp cảnh báo SPL rác & Delegate Drainer
> *[Thao tác: Quay lại trang live → bấm nút `Xem mẫu cảnh báo DAS` → dừng 2 giây chỉ lần lượt dòng `CRITICAL` ủy quyền `USDC` (`Hạn mức: 561.4`) và 2 dòng `HIGH` token giả mạo `USDC` / `JUP-DROP` → bấm `Quay lại dữ liệu thật`]*
>
> "Để anh em xem trước luồng cảnh báo mà chưa cần tự dựng Worker, mình làm sẵn nút Xem mẫu cảnh báo DAS ngay đây. Bấm vào là thấy bộ lọc chỉ thẳng mặt ba kiểu bẫy hay gặp nhất: quyền delegate đang mở trọn 561.4 USDC mức nguy hiểm, token giả ký hiệu USDC nhét link lừa đảo `sol-drop.xyz` kèm trạng thái frozen, với token rác kiểu voucher airdrop. Bấm phát nữa là quay lại dữ liệu thật ngay trên Mainnet."

### 0:58 – 1:15 · Minh bạch hiện trạng & lời mời góp ý
> *[Thao tác: Kéo nhẹ xem lại bảng giao dịch hoặc mở nhanh trang GitHub Actions có dấu tích xanh `SolCheck VN v2.4 CI`]*
>
> "Thẳng thắn luôn là phần Worker proxy mình đã viết xong và chạy xanh đủ 21 bài test bảo mật trên CI, nhưng chưa bật endpoint công khai để đợi gắn key Helius free riêng. Phần kế tiếp mình dự tính deploy Worker chạy thật và thêm bước ký lệnh Revoke trực tiếp bằng Phantom hay Solflare. Anh em dùng thử trên cả máy tính lẫn điện thoại rồi góp ý giúp mình nhé!"

---

## Phần 2: Bản nháp ngắn đề xuất Superteam Vietnam Instagrant (2,500 USDC — 3 Milestones)

Bản tóm tắt ngắn gọn để dán vào phần *Project Summary & Milestones* trên form Superteam Earn Grants (đồng bộ 100% hiện trạng `v2.4`, không thổi phồng số liệu):

- **Tên dự án:** SolCheck VN — Công cụ kiểm tra an toàn ví Solana (Helius DAS) & so sánh phí nhận USDC cho freelancer Việt Nam (`v2.4`)
- **Live Demo & Mã nguồn:** `https://tuananh810-fake.github.io/solana-winter-demo/` · `https://github.com/tuananh810-fake/solana-winter-demo`
- **Mức đề xuất:** **2,500 USDC** (3 mốc nghiệm thu kỹ thuật trong 4 tuần)
- **Đã chạy thật & kiểm chứng sẵn (v2.4):**
  - Ứng dụng tĩnh chạy 0 lỗi console/network (Desktop `1280×800` & Mobile `375×812` `0px` overflow): so sánh thực nhận VND (SWIFT / Payoneer-Wise / Solana USDC), vẽ QR SVG Solana Pay offline, đọc số dư Mainnet SOL/USDC/USDT/PYUSD bằng Ed25519 ATA PDA không cần key, phân tích múi giờ UTC+7 và mô phỏng Token-2022 Confidential.
  - Đã có mã nguồn Cloudflare Worker proxy gọi Helius Free DAS (`worker/helius-das-proxy.js`, `177 LOC`) + bộ phân tích SPL rác/giả mạo & delegate (`js/risk-analyzer.js`) + `21/21` unit test xanh trên GitHub Actions CI. Chưa đo traction cộng đồng công khai (mục tiêu đặt ở Milestone 3).

### 3 Milestone kỹ thuật (Tổng 2,500 USDC)
1. **Milestone 1 (Tuần 1–2 · 800 USDC) — Hạ tầng Helius DAS chạy thật & Thu hồi Delegate an toàn:**
   - Deploy chính thức `worker/helius-das-proxy.js` lên Cloudflare Workers (bật edge cache + 1 rule WAF Rate Limiting gói free) để người dùng VN quét toàn bộ SPL token mà không cần tự cấu hình.
   - Mở danh sách quy tắc nhận diện token rác/lừa đảo tiếng Việt có thể đối chiếu công khai trên GitHub.
   - Bổ sung luồng tạo giao dịch SPL Token `Revoke` qua Phantom/Solflare (người dùng tự ký trên ví, app không giữ khóa riêng) để gỡ ngay quyền delegate nguy hiểm.
2. **Milestone 2 (Tuần 3 · 900 USDC) — Tỷ giá minh bạch, Wallet Adapter & Báo cáo chia sẻ:**
   - Tích hợp nguồn tỷ giá USD/VND tham chiếu có ghi rõ nguồn và thời điểm cập nhật cho bảng so sánh kiều hối.
   - Hoàn thiện kết nối ví chỉ đọc (Phantom/Solflare), tối ưu link chia sẻ báo cáo an toàn ví (`?wallet=...`) và mở rộng kiểm tra các extension của Token-2022 trên tài khoản Mainnet thật.
3. **Milestone 3 (Tuần 4 · 800 USDC) — Tài liệu MIT, Regression CI trình duyệt & Traction cộng đồng thật:**
   - Phát hành hướng dẫn tự triển khai mã nguồn mở MIT (1 lệnh Wrangler) cùng bộ test trình duyệt tự động kiểm tra hồi quy Desktop + Mobile `375px`.
   - Triển khai chiến dịch kiểm tra ví cùng cộng đồng Solana Việt Nam đạt **50–100 lượt quét thực tế được xác minh** và công bố báo cáo phản hồi minh bạch ngay trên GitHub.
