# Test nhận quà qua Messenger trên máy local

## Gửi và đối chiếu một lượt thật

1. Khi web và ngrok đang chạy, mở Pancake bằng tài khoản quản trị của Fanpage. Vào **Cài đặt → Công cụ → Webhook**, dán URL đầy đủ từ tệp `data/pancake-webhook-url.txt`, chọn sự kiện **Messaging / Tin nhắn**, xác minh và lưu. Nếu Fanpage đang chuyển sự kiện tới một hệ thống khác, phối hợp với người quản lý để chuyển tiếp sự kiện đến cả hai nơi. Pancake tính một slot kết nối khi bật webhook cho một trang. [Tài liệu webhook Pancake](https://developer.pancake.biz/webhook)
2. Mở [trò chơi với Ad ID mẫu](http://127.0.0.1:3000/?ad_id=123456789#hop-qua), dùng số điện thoại mới, rồi mở hộp hoặc quay. Nếu màn hình đang hiện quà của lượt trước, bấm **Dùng số điện thoại khác**. Lưu mã `NOEL-…` trên màn hình. Nếu đã có mã thử từ lượt vừa tạo, dùng luôn mã đó.
3. Bấm **Sao chép**, mở Messenger từ màn hình kết quả. Dùng tài khoản Facebook cá nhân gửi một tin nhắn chỉ gồm mã đó vào hộp thư của Fanpage. Kiểm tra tin trả lời có đúng tên quà và mã nhận. [Mở Messenger của Fanpage thử](https://m.me/368869689876590)
4. Vào trang quản trị, đăng nhập bằng mật khẩu trong `.env`. Tìm theo **mã nhận**, bấm **Áp dụng bộ lọc**. Sau khi Pancake xác nhận gửi, dòng này phải có PSID, trạng thái **Đã gửi** và đúng phần quà. Có thể bấm lại **Áp dụng bộ lọc** để làm mới. [Mở trang quản trị](http://127.0.0.1:3000/admin)
5. Bấm **Tải CSV phát voucher** khi bộ lọc vẫn đang áp dụng. CSV phải có một dòng dữ liệu khớp mã nhận, PSID, Ad ID, trạng thái `sent` và thời điểm gửi. Trong Excel, nhập bằng **Data → From Text/CSV** và chọn kiểu **Text** cho SĐT, PSID và Ad ID để giữ nguyên các chữ số.

Với link mẫu ở bước 2, kết quả mong đợi là Ad ID `123456789`, nguồn `url`. Để thử nguồn `messenger`, dùng một lượt mới trong cửa sổ riêng tư và vào web qua link thường. Pancake cần có dữ liệu lần nhấp quảng cáo của đúng tài khoản gửi mã trong 24 giờ trước lúc chơi. Nếu không có lần nhấp phù hợp, PSID vẫn có thể được lưu và Ad ID để trống.

## Chạy lại sau khi tắt máy hoặc đổi cấu hình

Chạy các lệnh bên dưới từ `D:\Noel_web`. Web cần Node.js 24 trở lên và đọc `.env` lúc khởi động. Khi chỉ đưa webhook ra HTTPS qua ngrok, giữ `HOST=127.0.0.1` và để trống `PUBLIC_ORIGIN` để tiếp tục chơi và quản trị trên máy.

1. Mở PowerShell ở thư mục dự án. Nếu `node --version` là 24 trở lên, chạy `npm.cmd start`. Trên máy thử đang dùng Node 22 mặc định, có thể chạy bằng Node 24 đã cài kèm Codex:

   ```powershell
   $nodeNoel = 'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe'
   & $nodeNoel --env-file=.env server/local.mjs
   ```

2. Mở cửa sổ PowerShell thứ hai ở thư mục dự án và chạy ngrok. Chính sách đi kèm chỉ chuyển tiếp đường dẫn webhook. Giữ cả hai tiến trình chạy trong lúc test.

   ```powershell
   ngrok http http://127.0.0.1:3000 --inspect=false --traffic-policy-file tools/pancake-webhook.ngrok.yml
   ```

3. Trong cửa sổ PowerShell thứ ba, chạy đoạn sau để kiểm tra URL hiện tại, lưu tệp URL riêng trên máy và sao chép URL vào clipboard. Dán URL này vào Pancake ở bước 1 nếu địa chỉ hoặc khóa đã thay đổi.

   ```powershell
   $configNoel = Get-Content .env | ConvertFrom-StringData
   $tunnelNoel = (Invoke-RestMethod http://127.0.0.1:4040/api/tunnels).tunnels |
     Where-Object { $_.public_url -like 'https://*' -and $_.config.addr -eq 'http://127.0.0.1:3000' } |
     Select-Object -First 1
   if (!$tunnelNoel -or !$configNoel.PANCAKE_WEBHOOK_TOKEN) { throw 'Kiểm tra ngrok và khóa webhook trong .env.' }
   $urlNoel = $tunnelNoel.public_url + '/api/pancake/webhook?key=' + [uri]::EscapeDataString($configNoel.PANCAKE_WEBHOOK_TOKEN)
   $responseNoel = Invoke-WebRequest -UseBasicParsing -Uri $urlNoel -UserAgent 'Noel-webhook-check/1.0'
   if ($responseNoel.Content.Trim() -cne 'OK') { throw 'Webhook chưa trả OK.' }
   Set-Content -LiteralPath data/pancake-webhook-url.txt -Value $urlNoel -NoNewline
   Set-Clipboard -Value $urlNoel
   ```

URL trong tệp có chứa khóa webhook. Chỉ dán vào phần cấu hình dành cho quản trị viên. Khi test xong bằng một webhook tạm, phối hợp với người quản lý Fanpage để ngừng chuyển sự kiện tới URL thử trước khi tắt ngrok.

## Nếu đã gửi mã mà chưa thấy phản hồi

| Quan sát | Cách kiểm tra |
| --- | --- |
| Web chưa có nút Messenger | Mở [cấu hình đang chạy](http://127.0.0.1:3000/api/config). Trường `messengerEnabled` cần là `true`. Kiểm tra ba giá trị `PANCAKE_…` trong `.env` rồi khởi động lại web nếu vừa đổi cấu hình. |
| Quản trị vẫn **Chờ xác nhận** | Kiểm tra tin nhắn đến trong hộp thư Pancake, đúng Fanpage và đúng mã. Xác nhận webhook đã lưu, có sự kiện Messaging, web và ngrok còn chạy. Xác minh URL chỉ kiểm tra kết nối. |
| Quản trị báo **Lỗi gửi** | Kiểm tra token và quyền trả lời hội thoại của Fanpage. Sau khi xử lý, dùng chính tài khoản đó gửi lại mã rồi làm mới danh sách. |
