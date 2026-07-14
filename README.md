# GrindMusic 🎵

Dự án phân cụm dữ liệu âm nhạc (Spotify) sử dụng K-Means và xây dựng giao diện gợi ý nhạc chuyên nghiệp.

## Cài đặt lần đầu (Chỉ chạy khi mới tải dự án/chuyển sang máy mới)
Cài đặt tất cả các thư viện cần thiết:
```bash
pip install -r requirements.txt
```

## Các lệnh chạy dự án

### 1. Tiền xử lý dữ liệu (Data Processing)
*Bạn chỉ cần chạy lệnh này MỘT LẦN DUY NHẤT để hệ thống đọc file `.csv`, chạy thuật toán K-Means phân cụm và tạo ra file cơ sở dữ liệu `music.db`. Nếu bạn thay file `.csv` dữ liệu mới, hãy chạy lại lệnh này.*

```bash
python processor.py
```

### 2. Mở ứng dụng Web (Chạy Web Server)
*Chạy lệnh này MỖI KHI bạn muốn mở giao diện ứng dụng nghe nhạc và bảng quản trị.*

```bash
python app.py
```

Sau khi chạy lệnh trên, bạn mở trình duyệt web và truy cập vào địa chỉ:
👉 **[http://127.0.0.1:8000](http://127.0.0.1:8000)**

---

**Các đường dẫn trực tiếp:**
- Trang chủ (Chọn vai trò): `http://127.0.0.1:8000/`
- Giao diện người dùng (User Portal): `http://127.0.0.1:8000/app`
- Giao diện quản trị viên (Admin Dashboard): `http://127.0.0.1:8000/admin`
- Tài liệu API (Swagger UI): `http://127.0.0.1:8000/docs`
