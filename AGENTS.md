# Quy ước dự án `fitslot-booking`

Một vài quy tắc bắt buộc khi làm việc trên repo này để code sạch, đúng nghiệp vụ và không đụng nhầm file ngoài phạm vi.

## File không được sửa và file không commit
- Không sửa `sample-agent.diff` (chỉ đọc để làm phần nhận xét) và không sửa `fitslot-booking/database/init.sql`.
- Giữ nguyên `FITSLOT_TODAY=2026-12-22` trong `.env` và `application.properties`.
- Không commit `.env`, `backend/build/`, `backend/.gradle/`, `frontend/node_modules/`, `frontend/dist/`. Trước khi commit luôn kiểm tra `git status`.

## Backend (Java 17 + Spring Boot 3 + MySQL 8)
- Đặt tên mọi file, class, biến, hàm, bảng và cột mới bằng tiếng Anh rõ nghĩa (`RescheduleHistory`, `reschedule_histories`, `ReportController`, ...).
- Không viết cứng `id`, ngày, giờ hay số tiền mẫu trong code vì bài sẽ chạy thử trên bộ dữ liệu khác. Ngày hiện tại luôn lấy qua `BookingService.getToday()`.
- Bảng mới (lưu lịch sử đổi lịch) phải tạo bằng JPA `@Entity` để Hibernate (`ddl-auto=update`) tự sinh lại mỗi lần reset DB bằng `init.sql`.
- Giữ đúng cấu trúc hiện có:
  - `controller`: chỉ nhận request, gọi service, trả kết quả.
  - `service`: xử lý toàn bộ kiểm tra đầu vào, nghiệp vụ và dùng `@Transactional` khi ghi từ 2 bảng trở lên (như đổi lịch vừa update `bookings` vừa insert lịch sử).
  - `repository`: query dữ liệu qua Spring Data JPA.
  - `dto`: tách class request/response rõ ràng.
- Tiền tính bằng số nguyên VND (`int`). Khi tính phí theo phần trăm và làm tròn đến nghìn đồng (`>= 500` làm tròn lên, `< 500` bỏ), dùng chung 1 hàm helper tính bằng `long` để tránh lỗi chia nguyên hay sai số float:
  ```java
  public static int roundPercentFee(int price, int percent) {
    return (int) ((((long) price * percent + 50_000L) / 100_000L) * 1_000L);
  }
  ```
- Trả lỗi qua `ApiException` để `GlobalExceptionHandler` xuất JSON `{ "error": "..." }`:
  - `400`: dữ liệu hoặc tham số đầu vào sai.
  - `404`: không tìm thấy buổi tập hoặc HLV theo `id` (luôn kiểm tra `404` trước khi check trạng thái `409`).
  - `409`: sai trạng thái hoặc vi phạm quy tắc nghiệp vụ (check-in sai ngày, đổi lịch muộn, quá 2 lần, trùng giờ HLV).

## Frontend (React + Vite)
- Gom tất cả lời gọi `/api/...` vào `fitslot-booking/frontend/src/api/bookingsApi.js`, không gọi `fetch` trực tiếp trong `App.jsx`.
- Khi load xong danh sách HLV từ API, nếu `trainerId` hiện tại không có trong danh sách thì chọn HLV đầu tiên (tránh gán cứng `id = "1"`).
- Sau mỗi thao tác (đặt buổi, check-in, đổi lịch, huỷ buổi), gọi lại API để làm mới bảng và báo cáo tháng đang mở. Hiện thông báo lỗi trả về từ server lên banner, không để lỗi đỏ trên Console.
- Mỗi lần sửa Frontend xong phải chạy `npm run build` trong `fitslot-booking/frontend/` đảm bảo build qua.

## Cách làm và kiểm tra
- Làm lần lượt từng nhóm chức năng theo `docs/PLAN.md` (Backend + MySQL + React rồi mới qua phần tiếp theo).
- Xong bước nào tự chạy thật bằng `curl.exe` (cả case đúng lẫn case lỗi `400/404/409`) và bấm thử trên trình duyệt (kể cả F5 tải lại trang) rồi mới commit bước đó.
- Trước mỗi commit chạy `git diff --stat` để chắc chắn không sửa lan ra file ngoài kế hoạch.
