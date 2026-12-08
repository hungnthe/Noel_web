# Docker trên VPS 14.225.168.98

Gói `Noel_web-e0e7e76-docker1.tar.gz` gồm Docker image Linux amd64, mã ứng dụng, migration SQLite, Compose, mẫu môi trường và lệnh tạo `.env` trên VPS. Phiên bản này dùng mã gốc `e0e7e76` cộng cấu hình Docker và hỗ trợ mã lượt chơi khi truy cập HTTP qua IP. Địa chỉ thử là `http://14.225.168.98:3000`.

## Chuyển gói từ Windows

Mở PowerShell trên máy có gói và chạy:

```powershell
scp "D:\Noel_web\dist\deploy\Noel_web-e0e7e76-docker1.tar.gz" root@14.225.168.98:/root/
ssh root@14.225.168.98
```

SSH sẽ dùng khóa đã cấu hình hoặc hỏi mật khẩu của VPS.

## Chuẩn bị trên VPS

Các lệnh dưới đây chạy trong phiên SSH. Kiểm tra kiến trúc và Docker:

```sh
uname -m
docker --version
docker compose version
```

Image đóng sẵn dành cho `x86_64`. Nếu máy là `aarch64`, dùng mã kèm theo để chạy `docker compose build --pull` thay cho `docker load`. Nếu VPS Ubuntu hoặc Debian còn thiếu Docker, có thể cài bằng trình cài chính thức:

```sh
curl -fsSL https://get.docker.com -o /tmp/install-noel-docker.sh
sh /tmp/install-noel-docker.sh
docker compose version
```

Giải nén vào thư mục của phiên bản này. Khi thư mục đã có, kiểm tra bản đang chạy trước khi tiếp tục.

```sh
mkdir /opt/noel-web-e0e7e76-docker1
cd /opt/noel-web-e0e7e76-docker1
tar -xzf /root/Noel_web-e0e7e76-docker1.tar.gz
sha256sum -c SHA256SUMS
docker load -i noel-web-image.tar
```

Tạo mật khẩu quản trị và khóa webhook trực tiếp trên VPS, rồi mở cấu hình để điền `PANCAKE_PAGE_TOKEN` của Fanpage:

```sh
docker run --rm --user 0:0 \
  --mount type=bind,src="$PWD",dst=/config \
  --workdir /config --entrypoint node \
  noel-web:e0e7e76-docker1 init-env.mjs http://14.225.168.98:3000
nano .env
```

Lệnh tạo tệp với quyền `600`, sinh hai khóa độc lập và dừng nếu `.env` đã có. Mẫu đã điền Fanpage `368869689876590`. Khi điền token, giữ định dạng `TEN_BIEN=GIA_TRI` trên một dòng.

## Chạy và kiểm tra

```sh
docker compose up -d --no-build --wait --wait-timeout 90
docker compose ps
curl -fsS http://127.0.0.1:3000/api/config
docker compose logs --tail=50 web
```

Nếu cổng `3000` đã có dịch vụ sử dụng, đổi `NOEL_PORT` và cả cổng trong `PUBLIC_ORIGIN` sang cùng giá trị trước khi chạy. Ứng dụng tạo SQLite và áp dụng migration lúc khởi động. Volume tên `noel-web-data` giữ dữ liệu qua các lần tạo lại container. `docker compose down` dừng ứng dụng và giữ volume.

Mở `http://14.225.168.98:3000/?ad_id=123456789#hop-qua` để chơi và `http://14.225.168.98:3000/admin` để quản trị. Dùng `ADMIN_PASSWORD` trên VPS để đăng nhập. Với chế độ HTTP thử, dữ liệu đăng nhập đi qua kết nối chưa mã hóa. Sau khi có tên miền và HTTPS, đổi `PUBLIC_ORIGIN` sang địa chỉ HTTPS, đặt `NOEL_BIND=127.0.0.1` khi reverse proxy nằm trên cùng VPS, rồi chạy lại `docker compose up -d --no-build`.

Docker đã công bố cổng `3000` trên VPS. Nếu từ bên ngoài vẫn không kết nối được, kiểm tra quy tắc inbound cổng TCP 3000 trong bảng điều khiển VPS và dịch vụ đang dùng cổng này.

## Kiểm tra Pancake

Mở cấu hình Webhook của đúng Fanpage, dùng URL `http://14.225.168.98:3000/api/pancake/webhook?key=KHOA_TREN_VPS`, thay khóa bằng `PANCAKE_WEBHOOK_TOKEN` trong `.env`, rồi thử xác minh và chọn sự kiện Messaging. Cần nhận được xác nhận thành công từ Pancake. Nếu bảng cấu hình yêu cầu HTTPS, dùng một địa chỉ HTTPS chuyển tiếp đến đúng container này, sau đó đăng ký lại URL webhook.

Dùng số điện thoại thử mới để mở hộp hoặc quay, sao chép mã `NOEL-…` và dùng Messenger cá nhân gửi mã cho Fanpage. Đối chiếu quà trả lời, PSID và trạng thái **Đã gửi** tại `/admin`, rồi tải CSV theo mã nhận. Việc có token trong `.env` chỉ bật kết nối. Cần thực hiện bước gửi mã thật để xác nhận toàn bộ luồng.

## Vận hành

Sau khi sửa cấu hình, chạy `docker compose up -d --no-build --wait`. Xem lỗi bằng `docker compose logs --tail=100 web`. Trước khi nâng cấp, có thể dừng ứng dụng và sao lưu volume nhất quán:

```sh
mkdir -p /root/noel-backups
docker compose stop web
docker run --rm --user 0:0 \
  --mount type=volume,src=noel-web-data,dst=/data,readonly \
  --mount type=bind,src=/root/noel-backups,dst=/backup \
  --entrypoint tar noel-web:e0e7e76-docker1 \
  -czf "/backup/noel-$(date +%Y%m%d-%H%M%S).tar.gz" -C /data .
docker compose start web
```

Giữ `.env` trên VPS và volume `noel-web-data` khi chuyển phiên bản. Bản sao lưu có dữ liệu khách, cần giữ trong khu vực quản trị của VPS.
