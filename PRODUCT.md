# Vòng quay Noel

## Người dùng

Khách hàng tự điền thông tin, quay một lần trên mỗi số điện thoại và nhận thông tin quà qua Fanpage Messenger. Nhân viên vận hành đăng nhập để theo dõi và tải danh sách phát voucher.

## Luồng

Họ tên, số điện thoại và năm sinh được lưu cùng kết quả do máy chủ chọn. Sau vòng quay, khách gửi mã nhận quà cho Fanpage qua Messenger. Webhook Pancake nhận sự kiện, website kiểm tra tin nhắn trong hội thoại, ghi PSID và gửi phản hồi qua Pancake. Quảng cáo có thể cung cấp Ad ID. Trang quản trị xuất cả hai ID cùng dữ liệu khách hàng và quà.

## Giả định

Giao diện tiếng Việt, ưu tiên điện thoại. Bản thử dùng năm phần quà mẫu. Trang quản trị và dữ liệu khách hàng yêu cầu xác thực.
