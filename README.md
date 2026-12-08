# Web For HaiHa

Website tĩnh dùng HTML, CSS và JavaScript, đồng bộ dữ liệu qua Supabase.

## Cấu trúc thư mục

```text
.
├── index.html                 # Trang chính
├── assets/
│   ├── css/
│   │   ├── style.css          # Bố cục và giao diện chính
│   │   └── themes.css         # Các bảng màu
│   └── js/
│       ├── config.js          # Cấu hình Supabase cho frontend
│       ├── cloud.js           # Xác thực, lưu trữ và đồng bộ
│       ├── script.js          # Logic ứng dụng chính
│       ├── dreams.js          # Tính năng ước mơ
│       ├── notifications.js   # Thông báo trong trang
│       ├── theme.js           # Chọn và khôi phục bảng màu
│       └── ui.js              # Tương tác giao diện
├── supabase/
│   ├── setup.sql              # Thiết lập database, RLS và Storage
│   └── tests/
│       └── notifications.sql # Kiểm thử SQL trong Supabase
├── tests/                    # Kiểm thử JavaScript bằng Node.js
├── docs/
│   └── SUPABASE_SETUP.md      # Hướng dẫn thiết lập và triển khai
└── claude.md                 # Hướng dẫn làm việc với mã nguồn
```

## Chạy website

1. Làm theo [hướng dẫn Supabase](docs/SUPABASE_SETUP.md).
2. Điền Project URL và anon/public key vào `assets/js/config.js`.
3. Phục vụ thư mục gốc bằng một HTTP server tĩnh, ví dụ Live Server trong VS Code, rồi mở `index.html` qua server.

Khi triển khai, giữ `index.html` và thư mục `assets/` cùng cấp. Website không cần bước build.

## Sửa chữ trực tiếp

Sau khi đăng nhập, bấm **Chỉnh sửa** và chạm vào các vùng chữ có viền nét đứt. Bấm **Xong chỉnh sửa** để lưu vào Supabase và đồng bộ sang thiết bị khác. Bản nháp được giữ trên thiết bị khi lưu lỗi hoặc tải lại trang; đăng xuất sẽ xóa bản nháp.

Nội dung được lưu trong khóa `site-texts` của bảng `shared_data`, dùng quyền truy cập hiện có. Bộ đếm, điểm quiz và thông báo trạng thái không sửa trực tiếp. Topbar không có chức năng Cài đặt. Chữ ngày sinh trên hồ sơ được chỉnh riêng.

## Quản lý nội dung

Album tiết kiệm băng thông: trang chủ chỉ tải một ảnh bìa mỗi album. Khi mở album, website tải ảnh đang xem rồi tải trước tối đa hai ảnh tiếp theo, không tải trước toàn bộ album. Ảnh đã tải được dùng lại khi còn hợp lệ. URL ảnh được nhớ trong cùng tab tối đa 50 phút, tách theo dự án/tài khoản và xóa khi đăng xuất, giúp trình duyệt có thể tái sử dụng cache sau khi tải lại trang. Tính năng này không gỡ hạn chế hạn mức đã phát sinh trên Supabase.

- **Chỉnh sửa chữ:** thanh Lưu tất cả / Hủy thay đổi, đếm vùng đã sửa, khôi phục chữ mặc định vào bản nháp; chọn rõ phiên bản khi có xung đột.
- **Câu chuyện:** sắp xếp theo ngày, ghim kỷ niệm, xem trước chữ và ảnh trước khi thêm, khôi phục câu chuyện đã xóa trong chế độ chỉnh sửa.
- **Album:** bật Chỉnh sửa rồi mở Quản lý ảnh; sửa chú thích, chọn bìa, đổi thứ tự, lọc ngày tải, chọn nhiều ảnh để xóa và khôi phục ảnh đã tải lên. Ảnh xóa mềm vẫn giữ tệp lưu trữ. Cảnh báo trùng dựa trên tên và dung lượng tệp; không so sánh nội dung ảnh. Ảnh tải từ trước khi có metadata dung lượng/ngày tải không hỗ trợ hai phép kiểm tra đó.
- **Ước mơ:** thêm và sửa điều ước trong bóng bay, đánh dấu hoàn thành và xóa như trước. Đã hoàn tác nâng cấp ngày dự kiến, ghi chú, ảnh hoàn thành và bộ lọc.
- **Quiz:** quản lý câu hỏi trong chế độ chỉnh sửa, gồm câu mặc định và câu tự thêm; 2–6 đáp án, chọn đáp án đúng cho quiz thường.
- **Độ ăn ý:** hai người trả lời riêng rồi xem kết quả so sánh; đã gỡ phần thiết lập và lịch sử kết quả.
- **Vòng quay:** nhập lựa chọn trực tiếp và quay; các ô hiện tại vẫn được nhớ trên trình duyệt. Đã gỡ phần bộ lựa chọn đã lưu.
- **Trải nghiệm:** mục đã xóa được giữ trong phần khôi phục, từ thời điểm nâng cấp này.
- **Ngày quan trọng:** sử dụng cấu hình đã lưu trước đây hoặc giá trị mặc định trong `management-core.js`; giao diện chỉnh cài đặt đã được gỡ bỏ. Chọn theme thủ công trong ngày vẫn có ưu tiên cao nhất.
- **Đồng bộ:** đã gỡ dòng trạng thái đồng bộ trên topbar. Khi xung đột, so sánh hai bản trước khi chọn. Tệp mới tải lên nhưng chưa lưu thành công được dọn dẹp và cần tải lại.

Các phần mới nằm trong `management-core.js`, `management-ui.js`, `content-management.js`, `media-management.js`, `games-management.js` và `management.css`; tiếp tục sử dụng bảng `shared_data` và quyền hiện có.

### Nâng cấp thông báo Supabase

Với database đã cài trước đây, chạy **`supabase/management-upgrade.sql`** trong Supabase SQL Editor để thêm thông tin mục thay đổi và cập nhật trigger. Thông báo mới sẽ phân biệt thêm/sửa/xóa từng mục, mở đúng câu chuyện, ảnh hoặc ước mơ còn tồn tại. Mục đã xóa và thông báo cũ vẫn dẫn tới khu vực tương ứng. `supabase/setup.sql` đã bao gồm nâng cấp cho database cài mới.

Không chạy SQL nâng cấp thì website vẫn dùng thông báo cũ theo khu vực. Kiểm thử Node không thay thế việc kiểm thử trigger trên Supabase thực tế.

## Kiểm thử

Topbar ban đêm có viền ánh sao chạy chậm, ánh trăng khi hover/chạm và sao lóe khi bấm. Mức Nhẹ giảm số tia và tốc độ viền; Tắt hoặc giảm chuyển động sẽ ngừng cả ba hiệu ứng. Hiệu ứng cũng dừng khi mở album, chỉnh sửa nội dung hoặc rời tab.

Chạy từ thư mục gốc với Node.js có hỗ trợ `node:test`:

```sh
node --test
```

Kiểm thử SQL chạy riêng trong Supabase SQL Editor theo hướng dẫn trong `docs/SUPABASE_SETUP.md`.
