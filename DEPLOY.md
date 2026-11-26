# Đưa BangBang lên VPS để chơi chung

Cấu trúc repo (thư mục gốc repo = thư mục game):

```
index.html  hub.js  hub.css  feat.js  online.js  net.js  meta.js  island.js  roster.js  gltf_lite.js
(các file model quái 50 con của bạn, để nguyên chỗ cũ)
server/
  server.js  admin.html  package.json
.gitignore
```

Server vừa chạy game (phục vụ file tĩnh) vừa chạy phần chơi mạng, nên **chỉ cần một tiến trình Node trên VPS**.
Mở game bằng địa chỉ VPS thì tự bật chế độ online. Mở bằng GitHub Pages thì vẫn chơi một mình như cũ.

---

## 1. Đẩy file lên GitHub

### Cách dễ nhất (giao diện web, giống lúc bạn đã up)
1. Vào repo `fisher9126/list_monster` → **Add file → Upload files**.
2. Kéo thả vào: `index.html`, `hub.js`, `hub.css`, `feat.js`, `online.js`, `net.js`, `meta.js`, `island.js`, `.gitignore`, `DEPLOY.md`. File nào trùng tên thì GitHub tự ghi đè.
3. Kéo **cả thư mục `server`** (chứa `server.js`, `admin.html`, `package.json`) vào cùng lúc. Trình duyệt sẽ giữ cấu trúc thư mục.
4. Bấm **Commit changes**.

### Cách dùng dòng lệnh (nếu máy bạn có git)
```bash
git clone https://github.com/fisher9126/list_monster.git
cd list_monster
# chép các file mới vào đây rồi:
git add -A
git commit -m "Them server choi chung"
git push
```

> Không bao giờ commit thư mục `server/data/` (chứa mật khẩu đã băm, dữ liệu người chơi). File `.gitignore` đã chặn sẵn.

---

## 2. Cài trên VPS (Ubuntu/Debian)

```bash
# Node 20
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs git nginx

# lấy code
cd /opt
sudo git clone https://github.com/fisher9126/list_monster.git bangbang
sudo chown -R $USER:$USER /opt/bangbang
cd /opt/bangbang/server
npm install --omit=dev
```

### Chạy thử
```bash
cd /opt/bangbang/server
node server.js
```
Lần chạy đầu tiên, terminal in ra **mật khẩu admin** (một chuỗi ngẫu nhiên). Chép lại ngay.
Muốn tự đặt: `ADMIN_PASSWORD='matkhau-cua-ban' node server.js` (chỉ có tác dụng ở lần tạo đầu tiên).

Mở `http://IP-VPS:3000/` để chơi, `http://IP-VPS:3000/admin` để vào trang quản trị. Nhớ mở cổng 3000 trong firewall nếu thử trực tiếp.

### Chạy nền, tự khởi động lại bằng pm2
```bash
sudo npm i -g pm2
cd /opt/bangbang/server
PORT=3000 TRUST_PROXY=1 pm2 start server.js --name bangbang
pm2 save
pm2 startup        # chạy đúng lệnh mà nó in ra
pm2 logs bangbang  # xem log
```

---

## 3. Tên miền + HTTPS (nên làm)

Trình duyệt chỉ cho dùng WebSocket an toàn (`wss://`) khi trang chạy bằng `https://`. Có tên miền thì làm như sau, giả sử `game.tenmien.com` đã trỏ về IP VPS.

`/etc/nginx/sites-available/bangbang`:
```nginx
server {
  listen 80;
  server_name game.tenmien.com;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 3600s;
  }
}
```
```bash
sudo ln -s /etc/nginx/sites-available/bangbang /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo apt-get install -y certbot python3-certbot-nginx
sudo certbot --nginx -d game.tenmien.com
sudo ufw allow 80,443/tcp      # nếu dùng ufw
```
Xong vào `https://game.tenmien.com/`. Có nginx rồi thì không cần mở cổng 3000 ra ngoài, và bắt buộc đặt `TRUST_PROXY=1` (để giới hạn tốc độ tính đúng IP người chơi).

> Không có tên miền thì chơi bằng `http://IP:3000/`, mọi thứ vẫn chạy, chỉ là không có HTTPS.

---

## 4. Cập nhật khi sửa code

Sửa file, đẩy lên GitHub, rồi trên VPS:
```bash
cd /opt/bangbang && git pull
pm2 restart bangbang        # chỉ cần khi đổi server/server.js
```
File game (html/js/css) chỉ cần `git pull`, người chơi tải lại trang (Ctrl+Shift+R) là có bản mới.

---

## 5. Trang admin

Địa chỉ: `https://game.tenmien.com/admin` (hoặc `http://IP:3000/admin`). Đăng nhập bằng mật khẩu admin.

- **Tổng quan**: số người đang online, tổng tài khoản, số phòng.
- **Người chơi**: tìm theo tên, xem chi tiết, **đổi mật khẩu**, sửa Bạc/Xu Khóa/Kim Cương/cấp/EXP, tặng quà, khoá, cấm chat, kick, xoá, xem dữ liệu thô.
- **Tặng quà**: gửi cho một người hoặc `*` (tất cả). Quà vào **Thư** của người chơi, họ vào game bấm Nhận (có cả thông báo "có thư mới" nếu đang online).
- **Thông báo**: bắn thông báo ra toàn bộ người đang online.
- **Phòng đang mở**: xem và đóng phòng.
- **Cài đặt**: đổi mật khẩu admin.

Quên mật khẩu admin:
```bash
pm2 stop bangbang
cd /opt/bangbang/server && node server.js --set-admin-password 'mat-khau-moi'
pm2 start bangbang
```
(phải dừng server trước, nếu không server đang chạy sẽ ghi đè lại dữ liệu cũ).

---

## 6. Sao lưu

Toàn bộ dữ liệu nằm ở `/opt/bangbang/server/data/db.json`. Sao lưu mỗi ngày bằng cron:
```bash
crontab -e
0 4 * * * cp /opt/bangbang/server/data/db.json /opt/bangbang-backup-$(date +\%F).json
```
Muốn đặt dữ liệu chỗ khác: `DATA_DIR=/var/lib/bangbang`.

---

## 7. Cách chơi chung

1. Hai người đăng ký tài khoản ở màn đăng nhập (tên tài khoản cũng là tên hiển thị).
2. Vào **BẠN BÈ → Thêm bạn**, gửi lời mời theo tên. Bên kia vào tab **Lời mời** để chấp nhận.
3. **Mời / Solo**: ở danh sách bạn, bấm **MỜI** (vào phòng của bạn) hoặc **SOLO** (tạo phòng 1v1 rồi mời luôn).
4. **Phòng ĐẤU** (nút bên trái trang chủ hoặc toà Đấu Trường trên đảo): tạo phòng, chọn cỡ 1v1/2v2/3v3, số hạ gục để thắng, thời gian. Chủ phòng bấm **+ BOT** ở ô trống để thêm bot, **KHOÁ** để đóng ô, ✕ để đuổi người.
5. Chủ phòng bấm **BẮT ĐẦU** → mọi người sang màn **chọn tank** (30 giây) → bấm **XÁC NHẬN** → đủ xác nhận (hoặc hết giờ) thì đếm **3 · 2 · 1** → vào trận.
6. Hết trận mọi người quay về phòng chờ.

## 8. Giới hạn hiện tại (nói thật)

- Trận chạy theo kiểu **chủ phòng tính toán toàn bộ**, người khác gửi phím bấm lên và nhận hình ảnh về. Chủ phòng mượt nhất, người còn lại có độ trễ bằng ping tới VPS. Ping dưới 80ms thì chơi ổn. Chủ phòng thoát giữa trận thì trận bị huỷ.
- Chiêu thức vẽ trên máy người không phải chủ phòng được dựng lại đơn giản hơn từ sự kiện chủ phòng gửi.
- Dữ liệu tiến trình (tiền, quái) do máy người chơi gửi lên, **server tin client**. Chưa chống cheat chuyên sâu.
- Dữ liệu lưu bằng 1 file JSON, đủ cho vài trăm người. Nhiều hơn thì nên chuyển sang SQLite/PostgreSQL.
- Ghép trận xếp hạng tự động và Guild chưa có trên server (mới là giao diện).
