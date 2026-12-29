# Đặc tả chức năng `fitslot-booking`

## 1. Quy ước chung của hệ thống
- Ngày hiện tại của hệ thống là `TODAY = 2026-12-22` (lấy từ `FITSLOT_TODAY` trong `.env`).
- Giờ mở cửa phòng tập: `06:00` – `22:00`. Giờ bắt đầu có dạng `HH:mm`, phút là `00` hoặc `30`. Giờ kết thúc = giờ bắt đầu + `trainer.sessionMinutes` (60 hoặc 90 phút), không được muộn hơn `22:00`.
- Trùng giờ HLV: hai buổi cùng HLV trong cùng ngày bị trùng khi `startA < endB && startB < endA`. Hai buổi nối tiếp nhau (VD kết thúc `10:30` và bắt đầu `10:30`) thì không trùng.
- Chỉ buổi `BOOKED` và `CHECKED_IN` giữ giờ HLV; buổi `CANCELLED` không giữ giờ.
- Tiền là số nguyên VND. Làm tròn đến nghìn đồng: phần lẻ từ `500` trở lên làm tròn lên, dưới `500` thì bỏ (VD `18.500` → `19.000`, `37.000` giữ nguyên).
- Lỗi API trả về `{ "error": "..." }` với mã `400`, `404` hoặc `409`.

---

## 2. Chi tiết các chức năng cần làm

### 2.1. Sửa thứ tự danh sách, lọc theo loại lớp và Check-in

**Danh sách và bộ lọc (`GET /api/bookings`)**
- Nhận thêm query `category` (`YOGA`, `BOXING`, `FITNESS`), kết hợp được với `status` (`BOOKED`, `CHECKED_IN`, `CANCELLED`). Nếu `category` hoặc `status` không hợp lệ thì trả `400`.
- Sửa query repository từ xếp theo `startTime` trước thành xếp theo: `sessionDate` tăng dần → `startTime` tăng dần → `id` tăng dần (giữ nguyên thứ tự này cả khi lọc).
- Giao diện: thêm ô chọn loại lớp cạnh ô chọn trạng thái.

**Check-in (`POST /api/bookings/{id}/check-in`)**
- Không tìm thấy buổi → `404`.
- Buổi không ở trạng thái `BOOKED` → `409`.
- Ngày tập không phải hôm nay (`!sessionDate.equals(TODAY)`) → `409`.
- Hợp lệ: đổi sang `CHECKED_IN`, lưu DB và trả về `{ "booking": ... }`.
- Giao diện: thêm nút Check-in trên dòng buổi đang `BOOKED`.

---

### 2.2. Đổi lịch có tính phí và lưu lịch sử

**Bảng lịch sử trong MySQL (`reschedule_histories`)**
Tạo entity `RescheduleHistory` để Hibernate tự tạo bảng khi khởi động:
- `id` (`BIGINT`, PK, auto increment)
- `booking_id` (`BIGINT`, FK tới `bookings.id`, not null)
- `old_date` (`DATE`, not null), `old_start_time` (`TIME`, not null)
- `new_date` (`DATE`, not null), `new_start_time` (`TIME`, not null)
- `fee` (`INT`, not null)
- `rescheduled_date` (`DATE`, not null — lưu `TODAY`)

**API đổi lịch (`POST /api/bookings/{id}/reschedule`)**
- Body: `{ "newDate": "YYYY-MM-DD", "newStartTime": "HH:mm" }`. HLV và giá buổi giữ nguyên.
- Kiểm tra:
  1. Không tìm thấy buổi → `404`.
  2. Không phải `BOOKED` → `409`.
  3. Buổi hôm nay hoặc đã qua (`sessionDate <= TODAY`) → `409`.
  4. Đã đổi đủ 2 lần (`rescheduleCount >= 2`) → `409`.
  5. `newDate` thiếu, sai định dạng, không phải ngày thật, `<= TODAY`, hoặc `> sessionDate + 7 ngày` → `400`.
  6. `newStartTime` thiếu, sai định dạng `HH:mm`, phút khác `00`/`30`, trước `06:00`, hoặc kết thúc sau `22:00` → `400`.
  7. Ngày và giờ mới giống hệt ngày và giờ cũ → `400`.
  8. Trùng giờ với buổi khác của cùng HLV trong `newDate` (chỉ tính các buổi `BOOKED`/`CHECKED_IN`, bỏ qua chính buổi này và bỏ qua buổi `CANCELLED`) → `409`.
- Phí đổi lịch tính theo `newStartTime` trên `price` (làm tròn nghìn):
  - Trước `12:00`: `10%`
  - Từ `12:00` đến trước `17:00`: `20%`
  - Từ `17:00` trở đi: `30%`
- Khi đổi thành công (trong `@Transactional`): cập nhật `sessionDate`, `startTime`, tăng `rescheduleCount` thêm 1, cộng `fee` vào `rescheduleFee`, lưu 1 dòng mới vào `reschedule_histories`.
- Trả về: `{ "booking": ..., "fee": <phí lần này>, "history": [ ...danh sách lịch sử xếp theo id tăng dần ] }`.

**API xem lịch sử (`GET /api/bookings/{id}/reschedule-history`)**
- Không tìm thấy buổi → `404`.
- Trả về `{ "booking": ..., "history": [...] }`.

**Giao diện**
- Hiện thêm số lần đổi và tổng phí đổi lịch trên bảng.
- Có nút Đổi lịch (nhập ngày mới, giờ mới) và nút xem Lịch sử đổi lịch của từng buổi; tải lại trang vẫn xem được dữ liệu từ MySQL.

---

### 2.3. Huỷ buổi có phí phạt và báo cáo theo tháng

**API huỷ buổi (`POST /api/bookings/{id}/cancel`)**
- Body: `{ "cancelledBy": "MEMBER" | "GYM" }`.
- Kiểm tra: không tồn tại → `404`; trạng thái khác `BOOKED` → `409`; `cancelledBy` thiếu hoặc khác `MEMBER`/`GYM` → `400`.
- Tính `daysBefore = sessionDate - TODAY`:
  - `GYM` huỷ: không phạt (`cancelFee = 0`), hoàn `price + rescheduleFee`.
  - `MEMBER` huỷ (không hoàn phí đổi lịch đã trả):
    - `daysBefore >= 3`: phạt `0%`, hoàn `price`.
    - `daysBefore == 1` hoặc `2`: phạt `30%` (làm tròn nghìn), hoàn `price - cancelFee`.
    - `daysBefore == 0` (đúng ngày tập): phạt `50%` (làm tròn nghìn), hoàn `price - cancelFee`.
    - `daysBefore < 0` (đã qua ngày tập – xem mục 2.4): phạt `100%` (`cancelFee = price`), hoàn `0`.
- Lưu `cancelFee`, `refundAmount`, `cancelledBy`, `cancelledDate = TODAY`, đổi trạng thái sang `CANCELLED` và trả về `{ "booking": ... }`.
- Sau khi `CANCELLED`, gọi check-in hoặc đổi lịch đều trả `409`.

**Báo cáo theo tháng (`GET /api/reports/monthly?month=YYYY-MM`)**
- Thiếu `month` hoặc sai định dạng `YYYY-MM` (VD `2026-13`, `2026-1`) → `400`.
- Lọc các buổi có `sessionDate` rơi trong tháng `month`, gom theo 3 loại `YOGA`, `BOXING`, `FITNESS` (luôn trả đủ cả 3, loại nào không có buổi thì các số bằng `0`).
- Mỗi loại gồm:
  - `checkedInCount`: số buổi `CHECKED_IN`
  - `cancelledCount`: số buổi `CANCELLED`
  - `revenue`: tổng `price + rescheduleFee - refundAmount` của các buổi `CHECKED_IN` và `CANCELLED` (bỏ qua buổi `BOOKED`).
- Trả thêm tổng `totalCheckedIn`, `totalCancelled`, `totalRevenue` để tiện hiển thị trên UI.
- Giao diện: thêm khu vực chọn tháng (`YYYY-MM`) và hiển thị bảng báo cáo 3 loại lớp.

---

### 2.4. Quy tắc tự quyết: Học viên vắng mặt (buổi đã qua ngày nhưng vẫn `BOOKED`)

- **Vấn đề đề chưa quy định**: Với buổi tập có `sessionDate < TODAY` mà trạng thái vẫn là `BOOKED` và chưa check-in (ví dụ buổi `#14`, ngày `2026-12-19`, giá `250.000`), hệ thống xử lý bằng cách nào, có phạt không, phạt bao nhiêu và chuyển sang trạng thái gì?
- **Quyết định**:
  - Xử lý trực tiếp bằng thao tác **Huỷ buổi** (`POST /api/bookings/{id}/cancel`, hoặc bấm nút Huỷ trên giao diện), chuyển buổi sang trạng thái `CANCELLED` và ghi `cancelledDate = TODAY`.
  - Nếu chọn `cancelledBy = MEMBER` (học viên vắng mặt không đến tập): phạt **100% giá buổi** (`cancelFee = price`), hoàn **0 VND** (`refundAmount = 0`), không hoàn phí đổi lịch đã trả.
  - Nếu chọn `cancelledBy = GYM` (phòng tập/HLV có sự cố nhưng lễ tân cập nhật muộn): vẫn theo quy tắc phòng tập huỷ (`cancelFee = 0`, hoàn `price + rescheduleFee`).
  - Các thao tác check-in và đổi lịch cho buổi quá khứ vẫn bị chặn (`409`).
- **Lý do**:
  - Học viên bỏ buổi khiến HLV bị trống lịch đột xuất nên phạt 100% là hợp lý; trường hợp lỗi phía phòng tập vẫn có đường `GYM` để hoàn đủ tiền.
  - Giữ nguyên 3 trạng thái `BOOKED / CHECKED_IN / CANCELLED` sẵn có, không làm rối bộ lọc và khớp luôn công thức báo cáo tháng: buổi vắng mặt sau khi lễ tân huỷ phía `MEMBER` sẽ có `refundAmount = 0`, nên doanh thu tháng tự tính đủ `price + rescheduleFee - 0` thay vì bị bỏ sót ở trạng thái `BOOKED`.
- **Ca kiểm thử (dữ liệu mẫu `init.sql`, `TODAY = 2026-12-22`)**:
  - Gọi `POST /api/bookings/14/cancel` với `{ "cancelledBy": "MEMBER" }` (buổi `#14`: `2026-12-19`, `BOOKED`, giá `250.000`, `rescheduleFee = 0`).
  - Kết quả mong đợi: `200 OK`, `status = "CANCELLED"`, `cancelledBy = "MEMBER"`, `cancelledDate = "2026-12-22"`, `cancelFee = 250000`, `refundAmount = 0`. Khi xem báo cáo tháng `2026-12`, nhóm `BOXING` tăng thêm `1` buổi huỷ và `250.000` doanh thu. Gọi lại check-in hoặc huỷ lần nữa trên `#14` đều trả `409`.

---

## 3. Các trường hợp biên cần kiểm tra kỹ

- **Sắp xếp & lọc**:
  - Danh sách không lọc phải có `#18` (`2026-11-12 08:00`) ở đầu, không phải `#12` (`2026-12-23 06:00`).
  - Cùng ngày và cùng giờ bắt đầu thì xếp theo `id` tăng dần.
  - `category=yoga` (chữ thường) hoặc `category=PILATES` → `400`.
- **Check-in**:
  - Buổi không tồn tại (`#999`) phải trả `404`, không nhầm sang `409`.
  - Buổi `BOOKED` nhưng ngày tập là hôm qua (`#14`) hoặc ngày mai (`#2`) → `409`.
  - Buổi đã `CHECKED_IN` (`#11`) hoặc `CANCELLED` (`#6`) → `409`.
- **Đổi lịch**:
  - Mốc khung giờ phí: `06:00` và `11:30` tính `10%`; `12:00` và `16:30` tính `20%`; `17:00` trở đi tính `30%`.
  - Làm tròn nghìn: `#8` (`185.000`) đổi sang `07:00` → `18.500` làm tròn thành `19.000`; sang `12:00` → `37.000`; sang `17:00` → `55.500` thành `56.000`.
  - Giờ kết thúc tối đa: HLV 60 phút bắt đầu muộn nhất `21:00` (`21:30` → `400`); HLV 90 phút muộn nhất `20:30` (`21:00` → `400`). Phút lẻ như `08:15` → `400`.
  - Mốc ngày: `newDate = TODAY` → `400`; `newDate = sessionDate + 7` hợp lệ (VD `12-26` → `2027-01-02`), `sessionDate + 8` (`2027-01-03`) → `400`; ngày không tồn tại (`2026-02-30`) → `400`.
  - Đổi sang đúng ngày và giờ cũ → `400`.
  - Đổi buổi hôm nay (`#1`) hoặc quá khứ (`#14`) → `409`.
  - Đổi lần thứ 3 (`#9` đã đổi 2 lần) → `409`.
  - Trùng giờ HLV: `#5` sang `12-23 10:00` (dính `#4` `09:00–10:30`) → `409`; sang `12-23 10:30` (nối tiếp) → `200`.
  - Buổi `CANCELLED` không chặn: `#7` (HLV 6) đổi sang `12-26 18:00` (chỗ của `#6` đã huỷ) → `200`.
  - Đổi cùng ngày sang khung giờ giao với giờ cũ của chính buổi đó → vẫn cho phép (không tự chặn chính mình).
- **Huỷ buổi & báo cáo**:
  - `MEMBER` huỷ đúng ngày (`#1`, `185.000`): `50% = 92.500` → phạt `93.000`, hoàn `92.000`.
  - `MEMBER` huỷ trước 1 ngày (`#4`, `220.000`): phạt `66.000`, hoàn `154.000`.
  - `MEMBER` huỷ trước `>= 3` ngày (`#8`, `185.000`): phạt `0`, hoàn `185.000`.
  - `MEMBER` huỷ buổi đã đổi lịch: không hoàn `rescheduleFee`. `GYM` huỷ (`#9`): phạt `0`, hoàn `150.000 + 45.000 = 195.000`.
  - `cancelledBy` thiếu hoặc sai giá trị → `400`. Huỷ buổi không còn `BOOKED` → `409`.
  - Báo cáo tháng không có buổi nào (VD `2026-01`): vẫn trả đủ 3 loại `YOGA`, `BOXING`, `FITNESS` với các số bằng `0`.
  - Báo cáo tháng `2026-12`: không cộng các buổi đang `BOOKED`.

---

## 4. Phạm vi không làm
- Không làm đăng nhập, phân quyền hay quản lý tài khoản.
- Không thêm CRUD cho HLV hay học viên.
- Không thêm trạng thái buổi tập mới ngoài `BOOKED`, `CHECKED_IN`, `CANCELLED`.
- Không chạy cron/job tự động huỷ buổi vắng mặt; lễ tân chủ động thao tác.
- Không thêm thanh toán online, gửi thông báo hay xuất Excel/PDF.
- Không sửa `fitslot-booking/database/init.sql`, `sample-agent.diff` và không đổi chức năng đặt buổi có sẵn.
