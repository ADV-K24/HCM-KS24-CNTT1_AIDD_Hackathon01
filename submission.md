# PHIẾU NỘP BÀI – HACKATHON 01

- **Mã đề:** 03
- **Họ và tên:** Phạm Thanh Phong
- **Lớp:** HCM-KS24-CNTT1
- **Link repository GitHub:** https://github.com/ADV-K24/HCM-KS24-CNTT1_AIDD_Hackathon01
- **Hệ điều hành:** Windows
- **Phiên bản Java, Node.js:** OpenJDK 17.0.21.1, Node.js v26.14.0 (MySQL 8.0)

---

## 1. Tài liệu chuẩn bị trước khi giao việc cho agent (mục 4.5)

Ghi đường dẫn các tệp quy ước dự án, đặc tả và kế hoạch trong repository (giảng viên chấm trực tiếp trên các tệp này). Ghi rõ tệp và mục chứa quyết định của bạn về trường hợp học viên vắng mặt (mục 4.3):

```text
- Quy ước dự án: AGENTS.md
- Đặc tả hệ thống (gồm trường hợp biên và phạm vi không làm): docs/SPEC.md
- Kế hoạch chia bước và cách kiểm chứng: docs/PLAN.md
- Quyết định trường hợp học viên vắng mặt (mục 4.3): docs/SPEC.md — Mục 2.4 ("Quy tắc tự quyết: Học viên vắng mặt (buổi đã qua ngày nhưng vẫn BOOKED)")
```

---

## 2. Bằng chứng chạy thật – mục 4.1 (Thứ tự danh sách, lọc theo loại lớp, check-in)

Ghi đầu vào và kết quả chạy thật: ca thành công và ca lỗi (VD: thứ tự danh sách sau khi sửa, lọc loại lớp, loại sai, check-in đúng ngày, check-in khác ngày, check-in buổi không tồn tại).

```shell
# 1. Thứ tự danh sách (5 buổi đầu)
(Invoke-RestMethod "http://localhost:8080/api/bookings").bookings | Select-Object -First 5 | ForEach-Object { "$($_.id) | $($_.sessionDate) $($_.startTime) | $($_.trainer.category) | $($_.status)" }

# 2. Lọc kết hợp category=YOGA và status=BOOKED
(Invoke-RestMethod "http://localhost:8080/api/bookings?category=YOGA&status=BOOKED").bookings | ForEach-Object { "$($_.id) | $($_.sessionDate) $($_.startTime) | $($_.trainer.category) | $($_.status)" }

# 3. Lọc loại lớp không hợp lệ (400)
curl.exe -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/api/bookings?category=INVALID"

# 4. Check-in buổi #1 (BOOKED, đúng ngày 2026-12-22) -> 200
curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/1/check-in"

# 5. Check-in buổi #2 (BOOKED, khác ngày 2026-12-24) -> 409
curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/2/check-in"

# 6. Check-in buổi #11 (đã CHECKED_IN) và #6 (CANCELLED) -> 409
curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/11/check-in"
curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/6/check-in"

# 7. Check-in buổi #999 (không tồn tại) -> 404
curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/999/check-in"
```

```text
=== 1. LIST ORDER (first 5) ===
18 | 2026-11-12 08:00 | YOGA | CHECKED_IN
17 | 2026-11-20 18:00 | FITNESS | CANCELLED
16 | 2026-11-28 09:00 | BOXING | CHECKED_IN
22 | 2026-12-05 19:30 | FITNESS | CHECKED_IN
20 | 2026-12-10 06:30 | FITNESS | CANCELLED

=== 2. FILTER YOGA + BOOKED ===
1 | 2026-12-22 07:00 | YOGA | BOOKED
8 | 2026-12-25 19:00 | YOGA | BOOKED
9 | 2026-12-27 08:00 | YOGA | BOOKED
21 | 2026-12-30 12:00 | YOGA | BOOKED

=== 3. INVALID CATEGORY ===
{"error":"Invalid category filter"}
HTTP 400

=== 4. CHECK-IN #1 TODAY ===
{"booking":{"id":1,"trainer":{"id":1,"name":"Nguyen Thu Ha","category":"YOGA","sessionPrice":185000,"sessionMinutes":60},"memberName":"Nguyen Minh Anh","sessionDate":"2026-12-22","startTime":"07:00","price":185000,"status":"CHECKED_IN","rescheduleCount":0,"rescheduleFee":0,"cancelFee":0,"refundAmount":0,"cancelledBy":null,"cancelledDate":null,"endTime":"08:00"}}
HTTP 200

=== 5. CHECK-IN #2 OTHER DATE ===
{"error":"Check-in is only allowed on the session date"}
HTTP 409

=== 6. CHECK-IN #11 (CHECKED_IN) & #6 (CANCELLED) ===
{"error":"Only BOOKED sessions can be checked in"}
HTTP 409
{"error":"Only BOOKED sessions can be checked in"}
HTTP 409

=== 7. CHECK-IN #999 NOT FOUND ===
{"error":"Booking not found"}
HTTP 404
```

---

## 3. Bằng chứng chạy thật – mục 4.2 (Đổi lịch và lịch sử)

Ghi các ca: đổi sang từng khung giờ (có ca làm tròn phí), trùng giờ HLV, buổi nối tiếp đúng giờ kết thúc, đổi lần 3, ngày hoặc giờ mới sai, buổi hôm nay, xem lịch sử.

```shell
# 1. Đổi #8 (185.000) sang 07:00 (<12:00, 10% = 18.500 -> làm tròn 19.000)
'{"newDate":"2026-12-26","newStartTime":"07:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/8/reschedule" -H "Content-Type: application/json" --data-binary "@-"

# 2. Đổi #8 lần 2 sang 12:00 (12:00-16:59, 20% = 37.000, tổng phí 56.000)
'{"newDate":"2026-12-27","newStartTime":"12:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/8/reschedule" -H "Content-Type: application/json" --data-binary "@-"

# 3. Đổi #2 (250.000) sang 16:30 (20% = 50.000) và #10 sang 17:00 (30% = 75.000)
'{"newDate":"2026-12-26","newStartTime":"16:30"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/2/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-12-25","newStartTime":"17:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/10/reschedule" -H "Content-Type: application/json" --data-binary "@-"

# 4. Trùng giờ HLV (#5 -> 12-23 10:00 trùng #4 09:00-10:30 -> 409) & nối tiếp đúng 10:30 (-> 200)
'{"newDate":"2026-12-23","newStartTime":"10:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/5/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-12-23","newStartTime":"10:30"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/5/reschedule" -H "Content-Type: application/json" --data-binary "@-"

# 5. Buổi CANCELLED không chặn đổi lịch (#7 -> 12-26 18:00 chỗ #6 đã CANCELLED, 30% của 175.000 = 52.500 -> 53.000)
'{"newDate":"2026-12-26","newStartTime":"18:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/7/reschedule" -H "Content-Type: application/json" --data-binary "@-"

# 6. Ca lỗi: đổi lần 3 (#9 -> 409), buổi hôm nay (#3 -> 409), CHECKED_IN (#11 -> 409), không tồn tại (#999 -> 404)
'{"newDate":"2026-12-28","newStartTime":"09:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/9/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-12-23","newStartTime":"18:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/3/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-12-25","newStartTime":"10:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/11/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-12-25","newStartTime":"10:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/999/reschedule" -H "Content-Type: application/json" --data-binary "@-"

# 7. Ngày hoặc giờ mới sai -> 400 (ngày = TODAY, quá 7 ngày, 2026-02-30, 21:00 cho HLV 90p, trùng lịch cũ)
'{"newDate":"2026-12-22","newStartTime":"10:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/4/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-12-31","newStartTime":"10:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/4/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-02-30","newStartTime":"10:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/4/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-12-24","newStartTime":"21:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/4/reschedule" -H "Content-Type: application/json" --data-binary "@-"
'{"newDate":"2026-12-23","newStartTime":"09:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/4/reschedule" -H "Content-Type: application/json" --data-binary "@-"

# 8. Xem lịch sử qua API và kiểm tra trực tiếp bảng reschedule_histories trong MySQL
curl.exe -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/api/bookings/8/reschedule-history"
docker exec fitslot-mysql mysql -u root -p123456 -e "USE fitslot_db; SELECT * FROM reschedule_histories;"
```

```text
=== 1. #8 -> 2026-12-26 07:00 (10%, 18.5k -> 19k) ===
{"booking":{"id":8,"sessionDate":"2026-12-26","startTime":"07:00","price":185000,"status":"BOOKED","rescheduleCount":1,"rescheduleFee":19000,"endTime":"08:00",...},"fee":19000,"history":[{"id":1,"bookingId":8,"oldDate":"2026-12-25","oldStartTime":"19:00","newDate":"2026-12-26","newStartTime":"07:00","fee":19000,"rescheduledDate":"2026-12-22"}]}
HTTP 200

=== 2. #8 (lần 2) -> 2026-12-27 12:00 (20%, 37k) ===
{"booking":{"id":8,"sessionDate":"2026-12-27","startTime":"12:00","price":185000,"status":"BOOKED","rescheduleCount":2,"rescheduleFee":56000,"endTime":"13:00",...},"fee":37000,"history":[{"id":1,"bookingId":8,"oldDate":"2026-12-25","oldStartTime":"19:00","newDate":"2026-12-26","newStartTime":"07:00","fee":19000,"rescheduledDate":"2026-12-22"},{"id":2,"bookingId":8,"oldDate":"2026-12-26","oldStartTime":"07:00","newDate":"2026-12-27","newStartTime":"12:00","fee":37000,"rescheduledDate":"2026-12-22"}]}
HTTP 200

=== 3. #2 -> 16:30 (20%, 50k) & #10 -> 17:00 (30%, 75k) ===
{"booking":{"id":2,"sessionDate":"2026-12-26","startTime":"16:30","rescheduleCount":1,"rescheduleFee":50000,...},"fee":50000,...} -> HTTP 200
{"booking":{"id":10,"sessionDate":"2026-12-25","startTime":"17:00","rescheduleCount":1,"rescheduleFee":75000,...},"fee":75000,...} -> HTTP 200

=== 4. Trùng giờ #5 -> 10:00 (409) & nối tiếp #5 -> 10:30 (200) ===
{"error":"The trainer already has another session at the new time"}
HTTP 409
{"booking":{"id":5,"sessionDate":"2026-12-23","startTime":"10:30","rescheduleCount":1,"rescheduleFee":22000,"endTime":"12:00",...},"fee":22000,...}
HTTP 200

=== 5. #7 vào khung giờ #6 CANCELLED (12-26 18:00, 52.5k -> 53k) ===
{"booking":{"id":7,"sessionDate":"2026-12-26","startTime":"18:00","rescheduleCount":1,"rescheduleFee":53000,"endTime":"19:00",...},"fee":53000,...}
HTTP 200

=== 6. Ca lỗi trạng thái / hạn đổi / quá 2 lần / không tồn tại ===
#9 (lần 3):      {"error":"Maximum reschedule limit (2) reached"} -> HTTP 409
#3 (hôm nay):    {"error":"Rescheduling must be done at least 1 day before the session"} -> HTTP 409
#11 (CHECKED_IN):{"error":"Only BOOKED sessions can be rescheduled"} -> HTTP 409
#999:            {"error":"Booking not found"} -> HTTP 404

=== 7. Ca lỗi ngày / giờ mới ===
newDate=2026-12-22: {"error":"newDate must be after today"} -> HTTP 400
newDate=2026-12-31: {"error":"newDate cannot be more than 7 days after the current session date"} -> HTTP 400
newDate=2026-02-30: {"error":"newDate is not a valid calendar date"} -> HTTP 400
newStartTime=21:00: {"error":"The session must start at 06:00 or later and end by 22:00"} -> HTTP 400
Trùng lịch cũ #4:   {"error":"New date and start time must differ from the current schedule"} -> HTTP 400

=== 8. Lịch sử #8 qua API và MySQL reschedule_histories ===
GET /api/bookings/8/reschedule-history -> HTTP 200 (2 bản ghi id=1, id=2)
MySQL SELECT * FROM reschedule_histories:
id  booking_id  fee    new_date    new_start_time   old_date    old_start_time   rescheduled_date
1   8           19000  2026-12-26  07:00:00.000000  2026-12-25  19:00:00.000000  2026-12-22
2   8           37000  2026-12-27  12:00:00.000000  2026-12-26  07:00:00.000000  2026-12-22
3   2           50000  2026-12-26  16:30:00.000000  2026-12-24  18:00:00.000000  2026-12-22
4   10          75000  2026-12-25  17:00:00.000000  2026-12-24  06:30:00.000000  2026-12-22
5   5           22000  2026-12-23  10:30:00.000000  2026-12-26  17:00:00.000000  2026-12-22
6   7           53000  2026-12-26  18:00:00.000000  2026-12-28  07:00:00.000000  2026-12-22
```

---

## 4. Bằng chứng chạy thật – mục 4.3 (Huỷ buổi và báo cáo)

Ghi các ca: MEMBER huỷ báo trước 1–2 ngày, huỷ đúng ngày tập, báo trước từ 3 ngày, GYM huỷ buổi đã đổi lịch, bên huỷ sai, huỷ buổi đã check-in, học viên vắng mặt (theo quyết định của bạn), báo cáo một tháng, báo cáo sai tham số.

```shell
# 1. MEMBER huỷ báo trước 1 ngày (#4: 2026-12-23, giá 220.000 -> phạt 66.000, hoàn 154.000)
'{"cancelledBy":"MEMBER"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/4/cancel" -H "Content-Type: application/json" --data-binary "@-"

# 2. MEMBER huỷ đúng ngày tập (#24 đặt cho ngày 2026-12-22, giá 185.000 -> 50% = 92.500 -> phạt 93.000, hoàn 92.000)
'{"cancelledBy":"MEMBER"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/24/cancel" -H "Content-Type: application/json" --data-binary "@-"

# 3. MEMBER huỷ báo trước >= 3 ngày buổi đã đổi lịch (#8: giá 185.000, rescheduleFee 56.000 -> phạt 0, hoàn 185.000, không hoàn phí đổi lịch)
'{"cancelledBy":"MEMBER"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/8/cancel" -H "Content-Type: application/json" --data-binary "@-"

# 4. GYM huỷ buổi đã đổi lịch (#9: giá 150.000, rescheduleFee 45.000 -> phạt 0, hoàn 195.000)
'{"cancelledBy":"GYM"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/9/cancel" -H "Content-Type: application/json" --data-binary "@-"

# 5. Học viên vắng mặt theo quy tắc tự quyết (#14: 2026-12-19 < TODAY, MEMBER huỷ -> phạt 100% = 250.000, hoàn 0)
'{"cancelledBy":"MEMBER"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/14/cancel" -H "Content-Type: application/json" --data-binary "@-"

# 6. Sau khi CANCELLED không check-in, không đổi lịch, không huỷ lại được (#4 -> 409)
curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/4/check-in"
'{"newDate":"2026-12-25","newStartTime":"10:00"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/4/reschedule" -H "Content-Type: application/json" --data-binary "@-"

# 7. Ca lỗi: bên huỷ sai/thiếu (400), huỷ buổi CHECKED_IN #11 (409), không tồn tại #999 (404)
'{"cancelledBy":"STAFF"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/19/cancel" -H "Content-Type: application/json" --data-binary "@-"
'{}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/19/cancel" -H "Content-Type: application/json" --data-binary "@-"
'{"cancelledBy":"MEMBER"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/11/cancel" -H "Content-Type: application/json" --data-binary "@-"
'{"cancelledBy":"MEMBER"}' | curl.exe -s -w "`nHTTP %{http_code}`n" -X POST "http://localhost:8080/api/bookings/999/cancel" -H "Content-Type: application/json" --data-binary "@-"

# 8. Báo cáo tháng 2026-11, tháng 2026-12, tháng rỗng 2026-01, và tham số sai (2026-13 / thiếu)
curl.exe -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/api/reports/monthly?month=2026-11"
curl.exe -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/api/reports/monthly?month=2026-12"
curl.exe -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/api/reports/monthly?month=2026-01"
curl.exe -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/api/reports/monthly?month=2026-13"
curl.exe -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/api/reports/monthly"
```

```text
=== 1. MEMBER huỷ #4 (báo trước 1 ngày) ===
{"booking":{"id":4,"sessionDate":"2026-12-23","price":220000,"status":"CANCELLED","cancelFee":66000,"refundAmount":154000,"cancelledBy":"MEMBER","cancelledDate":"2026-12-22",...}}
HTTP 200

=== 2. MEMBER huỷ #24 (đúng ngày tập, 50% của 185.000 = 92.500 -> 93.000) ===
{"booking":{"id":24,"sessionDate":"2026-12-22","price":185000,"status":"CANCELLED","cancelFee":93000,"refundAmount":92000,"cancelledBy":"MEMBER","cancelledDate":"2026-12-22",...}}
HTTP 200

=== 3. MEMBER huỷ #8 (báo trước >= 3 ngày, có rescheduleFee 56.000 -> không hoàn phí đổi lịch) ===
{"booking":{"id":8,"sessionDate":"2026-12-27","price":185000,"status":"CANCELLED","rescheduleCount":2,"rescheduleFee":56000,"cancelFee":0,"refundAmount":185000,"cancelledBy":"MEMBER","cancelledDate":"2026-12-22",...}}
HTTP 200

=== 4. GYM huỷ #9 (có rescheduleFee 45.000 -> hoàn 150.000 + 45.000 = 195.000) ===
{"booking":{"id":9,"sessionDate":"2026-12-27","price":150000,"status":"CANCELLED","rescheduleCount":2,"rescheduleFee":45000,"cancelFee":0,"refundAmount":195000,"cancelledBy":"GYM","cancelledDate":"2026-12-22",...}}
HTTP 200

=== 5. Học viên vắng mặt #14 (2026-12-19 < TODAY, MEMBER huỷ -> phạt 100%, hoàn 0) ===
{"booking":{"id":14,"sessionDate":"2026-12-19","price":250000,"status":"CANCELLED","rescheduleCount":0,"rescheduleFee":0,"cancelFee":250000,"refundAmount":0,"cancelledBy":"MEMBER","cancelledDate":"2026-12-22",...}}
HTTP 200

=== 6. Khoá thao tác sau CANCELLED (#4) ===
check-in #4:   {"error":"Only BOOKED sessions can be checked in"} -> HTTP 409
reschedule #4: {"error":"Only BOOKED sessions can be rescheduled"} -> HTTP 409

=== 7. Ca lỗi huỷ buổi ===
cancelledBy="STAFF": {"error":"cancelledBy must be MEMBER or GYM"} -> HTTP 400
thiếu cancelledBy:   {"error":"cancelledBy is required and must be MEMBER or GYM"} -> HTTP 400
#11 (CHECKED_IN):    {"error":"Only BOOKED sessions can be cancelled"} -> HTTP 409
#999 (không tồn tại):{"error":"Booking not found"} -> HTTP 404

=== 8. Báo cáo theo tháng ===
month=2026-11 -> HTTP 200:
{"month":"2026-11","categories":[{"category":"YOGA","checkedInCount":1,"cancelledCount":0,"revenue":150000},{"category":"BOXING","checkedInCount":1,"cancelledCount":0,"revenue":220000},{"category":"FITNESS","checkedInCount":0,"cancelledCount":1,"revenue":150000}],"totalCheckedIn":2,"totalCancelled":1,"totalRevenue":520000}

month=2026-12 (sau các thao tác trên) -> HTTP 200:
{"month":"2026-12","categories":[{"category":"YOGA","checkedInCount":2,"cancelledCount":5,"revenue":601000},{"category":"BOXING","checkedInCount":0,"cancelledCount":2,"revenue":316000},{"category":"FITNESS","checkedInCount":4,"cancelledCount":2,"revenue":1110000}],"totalCheckedIn":6,"totalCancelled":9,"totalRevenue":2027000}

month=2026-01 (tháng rỗng) -> HTTP 200:
{"month":"2026-01","categories":[{"category":"YOGA","checkedInCount":0,"cancelledCount":0,"revenue":0},{"category":"BOXING","checkedInCount":0,"cancelledCount":0,"revenue":0},{"category":"FITNESS","checkedInCount":0,"cancelledCount":0,"revenue":0}],"totalCheckedIn":0,"totalCancelled":0,"totalRevenue":0}

month=2026-13 -> {"error":"month is not a valid calendar month"} (HTTP 400)
thiếu month   -> {"error":"month must be a valid YYYY-MM value"} (HTTP 400)
```

---

## 5. Phản biện mã agent – mục 4.4 (`sample-agent.diff`)

| STT | Đoạn mã lỗi | Hậu quả khi chạy thật (ví dụ bằng dữ liệu mẫu) | Cách sửa đúng |
|---|---|---|---|
| 1 | `BookingService.checkInBooking`: `Booking booking = bookingRepository.findById(bookingId).orElse(null); if (booking == null \|\| booking.getStatus() != BookingStatus.BOOKED) { throw new ApiException(HttpStatus.CONFLICT, ...); }` | Gộp trường hợp không tìm thấy buổi (`booking == null`) vào cùng nhánh sai trạng thái nên trả sai mã `409 Conflict` thay vì `404 Not Found`. Ví dụ: gọi `POST /api/bookings/999/check-in` (buổi `#999` không có trong `init.sql`) sẽ nhận `409` thay vì `404`. | Tìm buổi bằng `findBooking(bookingId)` (ném `ApiException(HttpStatus.NOT_FOUND, "Booking not found")` để trả `404` khi không tồn tại), sau đó mới kiểm tra `booking.getStatus() != BookingStatus.BOOKED` để trả `409`. |
| 2 | `BookingRepository` thêm `findByTrainerIdAndSessionDate(trainerId, sessionDate)` và `BookingService.rescheduleBooking` dùng hàm này để kiểm tra trùng giờ HLV (`boolean trainerBusy = bookingRepository.findByTrainerIdAndSessionDate(trainer.getId(), newDate).stream()...`) mà không lọc theo `ACTIVE_STATUSES`. | Buổi đã huỷ (`CANCELLED`) vẫn bị tính là đang giữ giờ của HLV, sai quy tắc mục 3. Ví dụ: HLV 6 có buổi `#6` ngày `2026-12-26 18:00` ở trạng thái `CANCELLED`; khi đổi buổi `#7` (HLV 6, `2026-12-28 07:00`) sang `2026-12-26 18:00`, mã lỗi sẽ chặn và trả `409` thay vì cho đổi (`200`). | Dùng `bookingRepository.findByTrainerIdAndSessionDateAndStatusIn(trainer.getId(), newDate, ACTIVE_STATUSES)` (chỉ xét `BOOKED` và `CHECKED_IN`), bỏ qua buổi `CANCELLED` và chính buổi đang đổi. |
| 3 | `BookingService.rescheduleBooking`: `int fee = Math.round(booking.getPrice() * percent / 100 / 1000) * 1000;` | Phép chia `booking.getPrice() * percent / 100 / 1000` là phép chia số nguyên (`int`) nên bị cắt bỏ phần lẻ trước khi truyền vào `Math.round`, khiến phí luôn bị làm tròn xuống thay vì làm tròn lên từ `500` đồng. Ví dụ: đổi buổi `#8` (giá `185.000`) sang `07:00` (`10%` = `18.500`), phép chia nguyên cho ra `18` nên phí bị tính thành `18.000` thay vì `19.000` (hoặc đổi `#7` giá `175.000` sang `18:00`, `30%` = `52.500` bị tính thành `52.000` thay vì `53.000`). | Dùng số học nguyên `long` làm tròn half-up đến nghìn đồng: `int fee = (int) ((((long) booking.getPrice() * percent + 50_000L) / 100_000L) * 1_000L);` (hoặc dùng `double` trước khi `Math.round`). |

---

## 6. Git, phạm vi sửa và build (mục 4.5)

Dán kết quả `git log --oneline`, `git diff --stat <commit đầu> HEAD`, `git status` và `npm run build` (trong `frontend/`). Ghi 1–2 câu nhận xét: có tệp nào bị sửa ngoài phạm vi không.

```text
=== git log --oneline ===
c1477c9 feat: add booking cancellation, no-show handling, and monthly report
17cfc9f feat: add booking rescheduling with fee and history
ef37ff7 feat: fix booking sort order, add category filter and check-in
7f78485 add project rules, spec, and plan
5327efb add starter-kit

=== git diff --stat 5327efb HEAD ===
 AGENTS.md                                          |  39 +++
 docs/PLAN.md                                       |  67 ++++
 docs/SPEC.md                                       | 152 +++++++++
 .../com/fitslot/controller/BookingController.java  |  33 +-
 .../com/fitslot/controller/ReportController.java   |  23 ++
 .../java/com/fitslot/dto/CancelBookingRequest.java |   8 +
 .../com/fitslot/dto/MonthlyCategoryReport.java     |  22 ++
 .../com/fitslot/dto/MonthlyReportResponse.java     |  30 ++
 .../java/com/fitslot/dto/RescheduleBookingRequest.java |  12 +
 .../java/com/fitslot/dto/RescheduleBookingResponse.java |  21 ++
 .../java/com/fitslot/model/RescheduleHistory.java  |  63 ++++
 .../com/fitslot/repository/BookingRepository.java  |   4 +-
 .../repository/RescheduleHistoryRepository.java    |   9 +
 .../java/com/fitslot/service/BookingService.java   | 250 ++++++++++++++-
 fitslot-booking/frontend/src/App.jsx               | 357 ++++++++++++++++++++-
 fitslot-booking/frontend/src/api/bookingsApi.js    |  41 ++-
 fitslot-booking/frontend/src/styles.css            |  52 ++-
 17 files changed, 1165 insertions(+), 18 deletions(-)

=== git status (sau khi hoàn tất sửa và commit submission.md) ===
On branch master
nothing to commit, working tree clean

=== npm run build (trong fitslot-booking/frontend/) ===
> fitslot-frontend@1.0.0 build
> vite build

vite v5.4.21 building for production...
transforming...
✓ 32 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                   0.41 kB │ gzip:  0.28 kB
dist/assets/index-Du1ksGGc.css    1.77 kB │ gzip:  0.74 kB
dist/assets/index-DWZklvrw.js   154.65 kB │ gzip: 49.30 kB
✓ built in 421ms
```

**Nhận xét phạm vi sửa:** Toàn bộ 17 tệp thay đổi (cộng `submission.md`) đều nằm đúng trong phạm vi tài liệu chuẩn bị và 3 nhóm chức năng 4.1–4.3 ở Backend và Frontend. Không có tệp nào bị sửa ngoài phạm vi: `sample-agent.diff`, `database/init.sql`, `application.properties`, `HealthController`, `TrainerController` vẫn giữ nguyên gốc và không commit `.env`, `backend/build/`, `backend/.gradle/` hay `frontend/node_modules/`.
