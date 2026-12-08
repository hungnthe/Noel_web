# Vòng quay Quà Noel

Người chơi chọn quay vòng quay hoặc mở một trong ba hộp quà. Hai cách chơi dùng chung danh sách quà và trọng số trong `server/prizes.mjs`. Máy chủ chọn quà và lưu mã nhận vào SQLite. Mỗi số di động Việt Nam có một lượt chung cho cả hai cách chơi. Số bắt đầu bằng `0`, `+84`, `0084` và `84` được quy về cùng một định dạng.

## Chạy từ thư mục dự án

Cần Node.js 24 trở lên. Khi thiết lập trên máy khác, sao chép `.env.example` thành `.env` và đặt `ADMIN_PASSWORD` cùng `PANCAKE_WEBHOOK_TOKEN` cho máy đó. `.env` chứa mật khẩu và token riêng của máy chủ, được Git bỏ qua.

```powershell
npm.cmd start
```

Mở `http://127.0.0.1:3000` để chơi và `http://127.0.0.1:3000/admin` để quản trị bằng `ADMIN_PASSWORD` trong `.env`. Nếu chưa đặt mật khẩu, bản chạy thử trên localhost in mật khẩu tạm khi khởi động. Dữ liệu nằm tại `data/noel.sqlite` trừ khi thay `DATA_DIR`. Dùng một `DATA_DIR` riêng nếu muốn tách lượt quay thử khỏi chiến dịch.

Trang quản trị có tìm kiếm, lọc trạng thái, phân trang và tải CSV UTF-8 theo bộ lọc hiện tại. CSV gồm tên, SĐT, năm sinh, PSID, Ad ID, nguồn Ad ID, quà, mã nhận, trạng thái Messenger, cách chơi và hộp đã chọn. Các lượt đã có trước khi bổ sung hộp quà được hiển thị là vòng quay. Khi nhập vào Excel, đặt kiểu **Văn bản** cho SĐT, PSID và Ad ID để giữ số 0 ở đầu và chữ số của ID dài.

## Gửi tin nhận quà qua Pancake

Để thử bằng Messenger cá nhân, xem [hướng dẫn test webhook, tin nhắn phản hồi và CSV](TEST-PANCAKE.md).

1. Trong `.env`, điền `PANCAKE_PAGE_ID` bằng dãy số ở mục **Tính minh bạch của Trang** trên Facebook. Điền `PANCAKE_PAGE_TOKEN` bằng **Token API công khai** trong **Pancake → Fanpage → Cài đặt → Công cụ**. Dùng token hiện có nếu trang đã cấp token cho API.
2. Giữ `PANCAKE_WEBHOOK_TOKEN` đã tạo, hoặc dùng chuỗi ngẫu nhiên 32–128 ký tự gồm chữ, số, dấu gạch ngang hoặc gạch dưới khi thiết lập máy khác. Để Pancake gọi được webhook, đưa máy chủ này ra một URL HTTPS trên hạ tầng của bạn. Ví dụ, dùng reverse proxy HTTPS chuyển tiếp đến cổng Node. Đặt `PUBLIC_ORIGIN` trong `.env` bằng địa chỉ gốc HTTPS đó rồi khởi động lại Node. Khi proxy và Node chạy cùng máy có thể giữ `HOST=127.0.0.1`.
3. Mở **Pancake → Fanpage → Cài đặt → Công cụ → Webhook**. Nhập `https://TEN-MIEN-CUA-BAN/api/pancake/webhook?key=CHUOI_NGAU_NHIEN` với giá trị `PANCAKE_WEBHOOK_TOKEN` trong `.env`. Bật sự kiện **Messaging / Tin nhắn** rồi xác minh và lưu. Nếu Fanpage đã có webhook phục vụ hệ thống khác, xác định cách chuyển tiếp sự kiện trước khi thay URL. Giữ URL đầy đủ trong cài đặt Webhook vì nó có khóa xác thực.
4. Quay một lượt thử. Từ màn hình kết quả, sao chép mã `NOEL-…`, mở Messenger và gửi mã cho Fanpage. Website kiểm tra tin nhắn trong hội thoại Pancake, lưu PSID của người gửi và trả lời thông tin quà trong cùng hội thoại. Đối chiếu tin nhắn trong Pancake, trạng thái **Đã gửi** và PSID trong CSV. Nếu báo lỗi gửi, khách có thể gửi lại mã để thử lại.

Với quảng cáo dẫn thẳng đến web, truyền `ad_id={{ad.id}}` trong URL quảng cáo. Trước khi khách chơi, trình duyệt nhớ Ad ID hợp lệ gần nhất của chiến dịch Noel, kể cả khi khách đóng trang rồi quay lại bằng link thường. Khi khách quay hoặc mở hộp, trang quản trị và CSV ghi Ad ID đó với nguồn `url`. Bấm một quảng cáo khác sau khi đã chơi vẫn giữ nguyên nguồn của lượt đã ghi. Việc ghi nhớ giữa các lần truy cập cần cùng trình duyệt, cùng địa chỉ web và quyền lưu dữ liệu trang.

Nếu lượt chơi thiếu Ad ID, khi khách xác nhận quà qua Messenger, website kiểm tra lượt nhấp quảng cáo của chính khách đó mà Pancake ghi nhận trong 24 giờ trước khi chơi. Nếu có, CSV dùng Ad ID gần nhất với nguồn `messenger`. Ad ID để trống khi không có dữ liệu nguồn.

Bản thử chưa cấu hình Pancake vẫn chạy vòng quay và xuất CSV. Tài liệu [Công cụ trong Pancake](https://docs.pancake.biz/pancake/st-f7/st-p6?lang=vi), [Pancake API](https://developer.pancake.biz/) và [Pancake Webhook](https://developer.pancake.biz/webhook).

## Hình nền

`public/noel.webp` được tạo bằng ImageGen tích hợp và nén WebP. Đề bài hình ảnh dùng cành thông, quả châu vàng, ruy băng đỏ và hộp quà chụp tĩnh vật trên nền giấy ngà, để trống vùng giữa dành cho nội dung, không có chữ hoặc vòng quay trong ảnh.
