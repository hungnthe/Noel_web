# Cài minigame Noel trên VPS Linux

Gói chứa mã ứng dụng từ commit `e0e7e76`, các migration SQLite và mẫu cấu hình cho Fanpage `368869689876590`. Các lệnh dưới đây dùng tài khoản SSH chạy ứng dụng, Node.js 24 trở lên và trình giải nén ZIP.

## Cài lần đầu

1. Chép `Noel_web-e0e7e76-vps.zip` lên thư mục home của tài khoản SSH. Giải nén vào một thư mục riêng.

   ```sh
   mkdir -p "$HOME/noel-web"
   cd "$HOME/noel-web"
   unzip "$HOME/Noel_web-e0e7e76-vps.zip"
   node --version
   ```

2. Thay tên miền ví dụ bằng tên miền HTTPS thật và chạy lệnh từ thư mục vừa giải nén.

   ```sh
   node init-env.mjs https://noel.example.com
   nano .env
   ```

   Lệnh tạo `.env` với quyền `600`, điền `PUBLIC_ORIGIN`, sinh mật khẩu quản trị và khóa webhook độc lập. Nếu đã có `.env`, lệnh dừng để giữ cấu hình cũ. Điền `PANCAKE_PAGE_TOKEN` từ Pancake cho đúng Fanpage, lưu tệp, rồi dùng `ADMIN_PASSWORD` trong tệp để đăng nhập quản trị.

3. Khởi động ứng dụng từ cùng thư mục.

   ```sh
   node --env-file=.env server/local.mjs
   ```

   Máy chủ VPS dùng thư viện có sẵn của Node.js. Lần đầu khởi động, nó tạo SQLite và tự áp dụng các tệp SQL trong `drizzle/`. Với cấu trúc trên, dữ liệu nằm tại `$HOME/noel-web-data/noel.sqlite`. Tài khoản chạy ứng dụng cần quyền ghi vào thư mục dữ liệu. Khi chạy lâu dài, cấu hình trình quản lý tiến trình của VPS dùng cùng lệnh, tài khoản và thư mục làm việc.

## Đưa web ra HTTPS và kiểm tra

Trỏ DNS của tên miền về VPS, cấu hình chứng chỉ TLS và reverse proxy từ tên miền trong `PUBLIC_ORIGIN` đến `http://127.0.0.1:3000`. Trong phiên SSH thứ hai, chạy `curl -fsS http://127.0.0.1:3000/api/config`. Kiểm tra lại qua `https://TEN-MIEN/api/config`. Khi đã điền đủ các biến Pancake, ứng dụng trả `messengerEnabled: true`.

Trong Pancake, đăng ký sự kiện **Messaging** với URL `https://TEN-MIEN/api/pancake/webhook?key=KHOA_WEBHOOK`. Thay phần cuối bằng giá trị `PANCAKE_WEBHOOK_TOKEN` từ `.env` trên VPS. Mở trang chơi bằng một số điện thoại thử, gửi mã nhận cho Fanpage bằng Messenger cá nhân, rồi tìm cùng mã ở `/admin`. Khi Pancake gửi thành công, dòng này có PSID và trạng thái **Đã gửi**. Tải CSV theo bộ lọc để đối chiếu.

Khi cập nhật phiên bản, sao lưu SQLite và giữ lại `.env` cùng thư mục dữ liệu hiện có trước khi khởi động mã mới. Sau khi sửa `.env`, khởi động lại tiến trình Node để nạp cấu hình.
