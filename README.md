# Dyeing Plan & Production Dashboard (VI / EN / KO)

Web app dashboard theo dõi **Kế hoạch & Tiến độ Sản xuất Nhuộm**, thiết kế để đẩy lên **GitHub Pages** mà **tuyệt đối không lộ API Key hay địa chỉ IP ERP nội bộ** trên GitHub.

## Kiến trúc bảo mật ("Móc trung gian")

```
[ERP Nội bộ (chỉ trong mạng công ty)]
            │  (API Key & IP nằm riêng trong proxy/.env — gitignored)
            ▼
[proxy/server.js — chạy trên PC công ty, cổng 8787]
            │  (Localhost hoặc Cloudflare Tunnel HTTPS + X-Proxy-Token)
            ▼
[web/ — Dashboard tĩnh đẩy lên GitHub Pages]
```

- Toàn bộ mã nguồn đẩy lên GitHub (`web/`, `proxy/server.js`, `proxy/.env.example`) **không chứa API Key, không chứa IP nội bộ, không chứa dữ liệu thật**.
- Khi mở link GitHub Pages mà chưa kết nối Proxy, giao diện tự hiển thị **dữ liệu mẫu (Demo)**; khi kết nối tới Proxy nội bộ (hoặc nhập file `.csv` / `.json` thủ công), toàn bộ 5 phân hệ hiển thị dữ liệu thật từ ERP.

## 5 Phân hệ báo cáo chính

1. **Tổng quan đơn hàng**: Tổng đơn hàng (`WgtWorksheet`), **Hàng giao may** (`WgtInboundWHSW`), tỉ lệ hoàn thành; **Kho vải & Cân đối đơn hàng** (`PFP21430` — chuyển đổi `Theo mã PO` / `Theo Mã hàng ProductCode`, chia cuộn nguyên cho vải `FABRIC`, cảnh báo tồn ngoài đơn & thiếu vải, biểu đồ Top 10 tồn kho); tổng hợp **Hàng đã nhuộm chưa giao may** & **Hàng quá hạn (−9 ngày + Chờ vải)**; biểu đồ tròn **PD / YD**, **Nhóm màu Trắng**, **Hàng Xuất Hàn**, **Bông tắm** và **GSM** tích hợp kho vải.
2. **Buyer (Đơn hàng, PD/YD & Kho vải)**: Tổng hợp sản lượng PD (Nhuộm sau) / YD (Nhuộm trước), Hàng giao may, Kho vải, Thiếu vải & Tồn ngoài đơn theo từng Buyer; mở rộng chi tiết từng đợt xuất (`Đợt 1, Đợt 2...`) theo ngày xuất & loại sợi `PileYarn`.
3. **Cảnh báo quá hạn (−9 ngày & Chờ vải)**: Phân tách `PD`, `YD`, `Đơn hàng Loop` (`CheckLoop = 1`), `Hàng máy Best` (`CheckAutoSewing = 1`) và **`Chờ vải (Thiếu vải)`**; biểu đồ 3 màu (Tím Chờ vải · Đỏ Quá hạn · Vàng Nguy cơ trễ) và bảng chi tiết kèm cột Kho vải & Chờ vải.
4. **Hàng đã nhuộm nhưng chưa may**: Đối chiếu `WgtProduct` vs `WgtFinishCard` vs **Hàng giao may** (`WgtInboundWHSW`), lọc nhanh đơn gấp `≤ 9 ngày` chưa giao may, chuyển đổi giữa biểu đồ 3 cột và biểu đồ điểm nghẽn (`Chờ Finish Card` / `Chờ giao may`).
5. **Báo cáo theo Thời gian (Ngày / Tháng / Quý / Năm)**: Chuyển đổi 4 mốc ngày (`OrderShippingDate`, `DateDyeingEnd`, `DateDyeingStart`, `DateRequestDyeing`), tích hợp **Kho vải & Thiếu vải** theo kỳ, biểu đồ nhập kho vải (`PFP21430`) và tỷ trọng `PD / YD`.

Hỗ trợ **3 ngôn ngữ**: Tiếng Việt (`VI`) · English (`EN`) · 한국어 (`KO`).

---

## Hướng dẫn chạy & đẩy lên GitHub Pages

### Bước 1: Chạy Proxy trung gian trên máy tính trong mạng công ty
1. Sao chép `proxy/.env.example` thành `proxy/.env` (file `.env` đã nằm trong `.gitignore`).
2. Điền `ERP_BASE_URL` và `ERP_API_KEY` của phòng bạn vào `proxy/.env`.
3. Chạy nhanh bằng cách nhấp đúp `proxy/start-proxy.bat` (hoặc chạy `node proxy/server.js`).
4. *(Tùy chọn xem từ điện thoại / máy khác qua HTTPS)*: Đặt `PROXY_ACCESS_TOKEN` trong `proxy/.env` rồi chạy `proxy/start-tunnel.bat` để lấy link `https://...trycloudflare.com`.

### Bước 2: Đẩy lên GitHub & bật GitHub Pages
```bash
git init
git add .
git status   # Kiểm tra chắc chắn KHÔNG có proxy/.env trong danh sách commit!
git commit -m "Initial Dyeing Plan Dashboard"
git branch -M main
git remote add origin https://github.com/<USERNAME>/<REPO>.git
git push -u origin main
```
Trên GitHub vào **Settings → Pages → Source: GitHub Actions**. Workflow `.github/workflows/deploy.yml` sẽ tự build và xuất bản dashboard.

### Bước 3: Kết nối trên trình duyệt
1. Mở link GitHub Pages của bạn.
2. Nhấn **Kết nối Proxy** → nhập `http://127.0.0.1:8787` (hoặc link Cloudflare Tunnel HTTPS) → nhấn **Kiểm tra & Tải dữ liệu thật**.
3. URL Proxy chỉ lưu trên trình duyệt của bạn (`localStorage`), không lưu lên GitHub.
