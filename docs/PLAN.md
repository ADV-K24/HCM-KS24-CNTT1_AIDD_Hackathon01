# Kế hoạch thực hiện `fitslot-booking`

Chia việc thành 5 bước nhỏ, xong bước nào chạy thật kiểm tra bước đó rồi commit.

## Bước 0: Kiểm tra môi trường chạy sẵn có
- Kiểm tra `java -version`, `node -v`, kết nối MySQL và `.env` (`DB_PASSWORD`, giữ nguyên `FITSLOT_TODAY=2026-12-22`).
- Chạy `init.sql`, bật Backend bằng `.\gradlew.bat bootRun`, gọi `curl.exe http://localhost:8080/api/health` để xác nhận trả `"today":"2026-12-22"`.
- Chạy `npm install` và `npm run build` ở `frontend/` để đảm bảo nền sạch trước khi sửa code.

## Bước 1: Chốt tài liệu chuẩn bị
- Hoàn thiện 3 file `AGENTS.md`, `docs/SPEC.md`, `docs/PLAN.md`.
- Kiểm tra lại `git status` chỉ có 3 file tài liệu, chưa sửa code ứng dụng.
- Commit: `docs: add project rules, spec and plan`.

## Bước 2: Làm mục 4.1 (thứ tự danh sách, lọc loại lớp, check-in)
- **Backend**:
  - `BookingRepository.java`: đổi sang `findAllByOrderBySessionDateAscStartTimeAscIdAsc()`.
  - `BookingService.java` & `BookingController.java`: thêm lọc `category` cho `GET /api/bookings` (sai → `400`), thêm `POST /api/bookings/{id}/check-in` (`404` nếu không tồn tại, `409` nếu khác `BOOKED` hoặc khác `TODAY`).
- **Frontend**:
  - `bookingsApi.js` & `App.jsx`: thêm ô chọn loại lớp, nút Check-in trên bảng, bỏ hardcode `trainerId: "1"`.
- **Kiểm tra**:
  - `GET /api/bookings` thấy `#18` (`2026-11-12`) đứng đầu.
  - `GET /api/bookings?category=YOGA&status=BOOKED` đúng kết quả và đúng thứ tự; `category=ABC` → `400`.
  - Check-in `#1` (`2026-12-22`) → `200`; `#2` (khác ngày) → `409`; `#11` (đã check-in) → `409`; `#999` → `404`.
  - Thử lọc và check-in trên UI, chạy `npm run build`.
- Commit: `feat(4.1): fix booking sort order, category filter and check-in`.

## Bước 3: Làm mục 4.2 (đổi lịch có phí và lưu lịch sử)
- **Backend & MySQL**:
  - Thêm entity `RescheduleHistory` (bảng `reschedule_histories`), `RescheduleHistoryRepository`, DTO `RescheduleBookingRequest`.
  - `BookingService.java`: thêm helper tính phí làm tròn nghìn, hàm chọn % theo khung giờ mới (`<12:00` 10%, `12:00–16:59` 20%, `>=17:00` 30%), xử lý `@Transactional rescheduleBooking` (đủ các check `404/409/400`, chặn trùng giờ chỉ xét `BOOKED`/`CHECKED_IN` và bỏ qua chính buổi đó) và `getRescheduleHistory`.
  - `BookingController.java`: thêm `POST /api/bookings/{id}/reschedule` và `GET /api/bookings/{id}/reschedule-history`.
- **Frontend**:
  - `bookingsApi.js`, `App.jsx`, `styles.css`: hiện số lần đổi/phí đổi lịch, thêm form Đổi lịch và khu vực xem Lịch sử đổi lịch của từng buổi.
- **Kiểm tra**:
  - Đổi `#8` (`185.000`) sang `07:00` → phí `19.000`; đổi lần 2 sang `12:00` → phí `37.000`; test thêm khung `16:30` (20%) và `17:00` (30%).
  - Trùng giờ: `#5` sang `12-23 10:00` → `409`; sang `12-23 10:30` (nối tiếp `#4`) → `200`.
  - Buổi đã huỷ không chặn: `#7` sang `12-26 18:00` (trùng `#6` đã `CANCELLED`) → `200`.
  - Lỗi: đổi `#9` lần 3 → `409`; đổi `#1` (hôm nay) → `409`; đổi `#999` → `404`; ngày sai (`2026-12-22`, `2027-01-03`, `2026-02-30`), giờ sai (`21:00` với HLV 90p, `08:15`), trùng lịch cũ → `400`.
  - Kiểm tra bản ghi trong bảng `reschedule_histories` ở MySQL, F5 giao diện xác nhận lịch sử vẫn còn, chạy `npm run build`.
- Commit: `feat(4.2): add rescheduling with fee calculation and MySQL history`.

## Bước 4: Làm mục 4.3 (huỷ buổi, xử lý vắng mặt, báo cáo tháng)
- **Backend**:
  - Thêm DTO `CancelBookingRequest`, `MonthlyCategoryReport`, `MonthlyReportResponse` và `ReportController`.
  - `BookingRepository.java`: thêm `findBySessionDateBetween`.
  - `BookingService.java`: thêm `cancelBooking` (đủ mức phạt `MEMBER` 0%/30%/50%/100% cho quá khứ và `GYM` hoàn cả phí đổi lịch) và `getMonthlyReport` (validate `YYYY-MM`, luôn trả đủ 3 loại, chỉ tính doanh thu cho `CHECKED_IN` và `CANCELLED`).
  - `BookingController.java`: thêm `POST /api/bookings/{id}/cancel`.
- **Frontend**:
  - `bookingsApi.js`, `App.jsx`, `styles.css`: thêm thao tác Huỷ buổi (chọn `MEMBER` hoặc `GYM`), hiển thị phí phạt/tiền hoàn, và thêm bảng Báo cáo theo tháng.
- **Kiểm tra**:
  - `MEMBER` huỷ `#4` (trước 1 ngày) → phạt `66.000`, hoàn `154.000`; `#1` (đúng ngày) → phạt `93.000`, hoàn `92.000`; `#8` (trước `>= 3` ngày) → phạt `0`, hoàn `185.000`.
  - `GYM` huỷ `#9` (có phí đổi lịch `45.000`) → phạt `0`, hoàn `195.000`. Test thêm `MEMBER` huỷ buổi có phí đổi lịch để xác nhận không hoàn phí đổi lịch.
  - Vắng mặt: `MEMBER` huỷ `#14` (`2026-12-19`) → phạt `250.000`, hoàn `0`, sang `CANCELLED`.
  - Sau khi `CANCELLED`, gọi check-in và đổi lịch đều trả `409`.
  - Lỗi: `cancelledBy` sai/thiếu → `400`; huỷ buổi không còn `BOOKED` → `409`; `#999` → `404`.
  - Báo cáo `2026-11`, `2026-12`, `2026-01` (rỗng = 0) đúng số liệu; `month=2026-13` hoặc thiếu `month` → `400`.
  - Thử trên UI, chạy `npm run build`.
- Commit: `feat(4.3): add booking cancellation, no-show rule and monthly report`.

## Bước 5: Chạy lại từ đầu trên `init.sql` gốc, phản biện diff và điền `submission.md`
- Dừng Backend → nạp lại `init.sql` gốc → khởi động lại Backend.
- Chạy lại toàn bộ các ca thành công + ca lỗi (4.1, 4.2, 4.3 và chức năng đặt buổi có sẵn) để ghi bằng chứng chạy thật vào `submission.md`.
- Thao tác trọn vòng 4.1–4.3 trên giao diện, F5 kiểm tra bền dữ liệu, kiểm tra không có lỗi đỏ trên Console, chạy `npm run build`.
- Ghi 3 lỗi của `sample-agent.diff` vào mục 5 của `submission.md` (không sửa `sample-agent.diff`).
- Dán `git log --oneline`, `git diff --stat <commit đầu> HEAD`, `git status`, kết quả `npm run build` vào `submission.md`.
- Commit: `docs: update submission with test evidence and diff review`.
