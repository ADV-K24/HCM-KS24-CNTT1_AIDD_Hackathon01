import { useEffect, useState } from "react";
import {
  cancelBooking,
  checkInBooking,
  createBooking,
  fetchBookings,
  fetchHealth,
  fetchMonthlyReport,
  fetchRescheduleHistory,
  fetchTrainers,
  rescheduleBooking,
} from "./api/bookingsApi";

const INITIAL_FORM = {
  trainerId: "",
  memberName: "",
  sessionDate: "2026-12-24",
  startTime: "09:00",
};

const STATUS_LABELS = {
  BOOKED: "Đã đặt",
  CHECKED_IN: "Đã đến tập",
  CANCELLED: "Đã huỷ",
};

const CATEGORY_LABELS = {
  YOGA: "Yoga",
  BOXING: "Boxing",
  FITNESS: "Thể hình",
};

const money = (value) => `${Number(value || 0).toLocaleString("vi-VN")} VND`;

export default function App() {
  const [today, setToday] = useState("...");
  const [trainers, setTrainers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [form, setForm] = useState(INITIAL_FORM);
  const [filters, setFilters] = useState({ status: "", category: "" });
  const [banner, setBanner] = useState(null);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({ newDate: "", newStartTime: "" });
  const [rescheduleError, setRescheduleError] = useState("");
  const [historyPanel, setHistoryPanel] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelBy, setCancelBy] = useState("MEMBER");
  const [cancelError, setCancelError] = useState("");
  const [reportMonth, setReportMonth] = useState("2026-12");
  const [report, setReport] = useState(null);
  const [reportError, setReportError] = useState("");

  async function loadReport(monthValue = reportMonth) {
    setReportError("");
    try {
      const data = await fetchMonthlyReport(monthValue);
      setReport(data);
    } catch (err) {
      setReport(null);
      setReportError(err.message);
    }
  }

  async function refreshList(nextFilters = filters, refreshReportMonth = reportMonth) {
    try {
      const [healthData, bookingsData] = await Promise.all([fetchHealth(), fetchBookings(nextFilters)]);
      setToday(healthData.today);
      setBookings(bookingsData.bookings);
      if (refreshReportMonth) {
        await loadReport(refreshReportMonth);
      }
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const [healthData, bookingsData, trainersData] = await Promise.all([
          fetchHealth(),
          fetchBookings(filters),
          fetchTrainers(),
        ]);
        const initialMonth = healthData.today ? healthData.today.slice(0, 7) : "2026-12";
        setToday(healthData.today);
        setBookings(bookingsData.bookings);
        setTrainers(trainersData.trainers);
        setReportMonth(initialMonth);
        if (trainersData.trainers.length > 0) {
          setForm((prev) => {
            const exists = trainersData.trainers.some((t) => String(t.id) === String(prev.trainerId));
            return exists ? prev : { ...prev, trainerId: String(trainersData.trainers[0].id) };
          });
        }
        await loadReport(initialMonth);
      } catch (err) {
        setBanner({ type: "err", text: err.message });
      }
    })();
  }, []);

  async function handleCreate(event) {
    event.preventDefault();
    try {
      const data = await createBooking({ ...form, trainerId: Number(form.trainerId) });
      setBanner({ type: "ok", text: `Đã đặt buổi #${data.booking.id}` });
      setForm((prev) => ({ ...INITIAL_FORM, trainerId: trainers[0] ? String(trainers[0].id) : prev.trainerId }));
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  async function handleCheckIn(bookingId) {
    try {
      const data = await checkInBooking(bookingId);
      setBanner({ type: "ok", text: `Đã check-in buổi #${data.booking.id}` });
      await refreshList();
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  function openReschedule(booking) {
    setHistoryPanel(null);
    setCancelTarget(null);
    setRescheduleError("");
    setRescheduleTarget(booking);
    setRescheduleForm({
      newDate: booking.sessionDate,
      newStartTime: booking.startTime,
    });
  }

  async function handleRescheduleSubmit(event) {
    event.preventDefault();
    if (!rescheduleTarget) return;
    setRescheduleError("");
    try {
      const data = await rescheduleBooking(rescheduleTarget.id, rescheduleForm);
      setBanner({
        type: "ok",
        text: `Đã đổi lịch buổi #${data.booking.id} sang ${data.booking.sessionDate} ${data.booking.startTime} (phí lần này: ${money(data.fee)})`,
      });
      setRescheduleTarget(null);
      setHistoryPanel({ booking: data.booking, history: data.history });
      await refreshList();
    } catch (err) {
      setRescheduleError(err.message);
      setBanner({ type: "err", text: err.message });
    }
  }

  async function handleViewHistory(bookingId) {
    setRescheduleTarget(null);
    setCancelTarget(null);
    try {
      const data = await fetchRescheduleHistory(bookingId);
      setHistoryPanel({ booking: data.booking, history: data.history });
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  function openCancel(booking) {
    setRescheduleTarget(null);
    setHistoryPanel(null);
    setCancelError("");
    setCancelBy("MEMBER");
    setCancelTarget(booking);
  }

  async function handleCancelSubmit(event) {
    event.preventDefault();
    if (!cancelTarget) return;
    setCancelError("");
    try {
      const data = await cancelBooking(cancelTarget.id, cancelBy);
      const b = data.booking;
      setBanner({
        type: "ok",
        text: `Đã huỷ buổi #${b.id} (${b.cancelledBy}) — phí phạt: ${money(b.cancelFee)}, hoàn tiền: ${money(b.refundAmount)}`,
      });
      setCancelTarget(null);
      await refreshList();
    } catch (err) {
      setCancelError(err.message);
      setBanner({ type: "err", text: err.message });
    }
  }

  function handleReportSubmit(event) {
    event.preventDefault();
    loadReport(reportMonth);
  }

  function changeFilter(field, value) {
    const next = { ...filters, [field]: value };
    setFilters(next);
    refreshList(next);
  }

  return (
    <div>
      <h1>FitSlot</h1>
      <div className="meta">Quản lý đặt buổi tập với huấn luyện viên · Ngày hệ thống: {today}</div>

      {banner && <div className={`banner ${banner.type}`}>{banner.text}</div>}

      <div className="card">
        <h3>Đặt buổi tập</h3>
        <form className="form-grid" onSubmit={handleCreate}>
          <select value={form.trainerId} onChange={(e) => setForm({ ...form, trainerId: e.target.value })}>
            {trainers.map((trainer) => (
              <option key={trainer.id} value={trainer.id}>
                {trainer.name} - {CATEGORY_LABELS[trainer.category]} ({money(trainer.sessionPrice)}, {trainer.sessionMinutes} phút)
              </option>
            ))}
          </select>
          <input
            placeholder="Tên học viên"
            value={form.memberName}
            onChange={(e) => setForm({ ...form, memberName: e.target.value })}
          />
          <span />
          <label>
            Ngày tập <input type="date" value={form.sessionDate} onChange={(e) => setForm({ ...form, sessionDate: e.target.value })} />
          </label>
          <label>
            Giờ bắt đầu <input type="time" step="1800" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} />
          </label>
          <button type="submit">Đặt buổi</button>
        </form>
      </div>

      <div className="card">
        <div className="filter-row">
          <select value={filters.status} onChange={(e) => changeFilter("status", e.target.value)}>
            <option value="">Tất cả trạng thái</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select value={filters.category} onChange={(e) => changeFilter("category", e.target.value)}>
            <option value="">Tất cả loại lớp</option>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
        <table>
          <thead>
            <tr>
              <th>ID</th><th>Huấn luyện viên</th><th>Loại</th><th>Học viên</th><th>Ngày</th><th>Giờ</th><th>Giá buổi</th><th>Đổi lịch</th><th>Trạng thái</th><th>Huỷ / Hoàn</th><th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((booking) => (
              <tr key={booking.id}>
                <td>{booking.id}</td>
                <td>{booking.trainer?.name}</td>
                <td>{CATEGORY_LABELS[booking.trainer?.category]}</td>
                <td>{booking.memberName}</td>
                <td>{booking.sessionDate}</td>
                <td>{booking.startTime} - {booking.endTime}</td>
                <td>{money(booking.price)}</td>
                <td>
                  {booking.rescheduleCount > 0
                    ? `${booking.rescheduleCount} lần (${money(booking.rescheduleFee)})`
                    : "0"}
                </td>
                <td>{STATUS_LABELS[booking.status] || booking.status}</td>
                <td>
                  {booking.status === "CANCELLED"
                    ? `${booking.cancelledBy} · Phạt ${money(booking.cancelFee)} · Hoàn ${money(booking.refundAmount)}`
                    : "—"}
                </td>
                <td className="actions">
                  {booking.status === "BOOKED" && (
                    <>
                      <button type="button" className="small" onClick={() => handleCheckIn(booking.id)}>
                        Check-in
                      </button>
                      <button type="button" className="small secondary" onClick={() => openReschedule(booking)}>
                        Đổi lịch
                      </button>
                      <button type="button" className="small danger" onClick={() => openCancel(booking)}>
                        Huỷ
                      </button>
                    </>
                  )}
                  <button type="button" className="small secondary" onClick={() => handleViewHistory(booking.id)}>
                    Lịch sử
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>Báo cáo theo tháng</h3>
        <form className="filter-row" onSubmit={handleReportSubmit}>
          <input
            type="month"
            value={reportMonth}
            onChange={(e) => setReportMonth(e.target.value)}
          />
          <button type="submit">Xem báo cáo</button>
        </form>
        {reportError && <div className="banner err">{reportError}</div>}
        {report && (
          <table>
            <thead>
              <tr>
                <th>Loại lớp</th><th>Số buổi đã tập</th><th>Số buổi bị huỷ</th><th>Doanh thu</th>
              </tr>
            </thead>
            <tbody>
              {report.categories.map((row) => (
                <tr key={row.category}>
                  <td>{CATEGORY_LABELS[row.category] || row.category}</td>
                  <td>{row.checkedInCount}</td>
                  <td>{row.cancelledCount}</td>
                  <td>{money(row.revenue)}</td>
                </tr>
              ))}
              <tr className="summary-row">
                <td>Tổng cộng ({report.month})</td>
                <td>{report.totalCheckedIn}</td>
                <td>{report.totalCancelled}</td>
                <td>{money(report.totalRevenue)}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>

      {cancelTarget && (
        <div className="modal-backdrop" onClick={() => setCancelTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h3>
                Huỷ buổi #{cancelTarget.id} — {cancelTarget.memberName}
              </h3>
              <button type="button" className="small secondary" onClick={() => setCancelTarget(null)}>
                Đóng
              </button>
            </div>
            <div className="meta">
              Ngày tập: {cancelTarget.sessionDate} lúc {cancelTarget.startTime} · Giá buổi: {money(cancelTarget.price)}
              {cancelTarget.rescheduleFee > 0 ? ` · Phí đổi lịch đã trả: ${money(cancelTarget.rescheduleFee)}` : ""}
            </div>
            {today !== "..." && cancelTarget.sessionDate < today && (
              <div className="banner err">
                Buổi đã qua ngày tập (vắng mặt): nếu MEMBER huỷ sẽ phạt 100% ({money(cancelTarget.price)}) và hoàn 0 VND; nếu GYM huỷ sẽ miễn phạt và hoàn đủ.
              </div>
            )}
            {cancelError && <div className="banner err">{cancelError}</div>}
            <form className="modal-form" onSubmit={handleCancelSubmit}>
              <label>
                Bên huỷ
                <select value={cancelBy} onChange={(e) => setCancelBy(e.target.value)}>
                  <option value="MEMBER">Học viên huỷ (MEMBER)</option>
                  <option value="GYM">Phòng tập huỷ (GYM)</option>
                </select>
              </label>
              <div className="modal-actions">
                <button type="button" className="secondary" onClick={() => setCancelTarget(null)}>
                  Đóng
                </button>
                <button type="submit" className="danger">Xác nhận huỷ buổi</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {rescheduleTarget && (
        <div className="modal-backdrop" onClick={() => setRescheduleTarget(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h3>
                Đổi lịch buổi #{rescheduleTarget.id} — {rescheduleTarget.memberName}
              </h3>
              <button type="button" className="small secondary" onClick={() => setRescheduleTarget(null)}>
                Đóng
              </button>
            </div>
            <div className="meta">
              HLV: {rescheduleTarget.trainer?.name} ({rescheduleTarget.trainer?.sessionMinutes} phút) · Lịch hiện tại:{" "}
              {rescheduleTarget.sessionDate} lúc {rescheduleTarget.startTime} - {rescheduleTarget.endTime} · Đã đổi{" "}
              {rescheduleTarget.rescheduleCount}/2 lần
            </div>
            {rescheduleError && <div className="banner err">{rescheduleError}</div>}
            <form className="modal-form" onSubmit={handleRescheduleSubmit}>
              <label>
                Ngày mới
                <input
                  type="date"
                  value={rescheduleForm.newDate}
                  onChange={(e) => setRescheduleForm({ ...rescheduleForm, newDate: e.target.value })}
                  required
                />
              </label>
              <label>
                Giờ bắt đầu mới
                <input
                  type="time"
                  step="1800"
                  value={rescheduleForm.newStartTime}
                  onChange={(e) => setRescheduleForm({ ...rescheduleForm, newStartTime: e.target.value })}
                  required
                />
              </label>
              <div className="modal-actions">
                <button type="button" className="secondary" onClick={() => setRescheduleTarget(null)}>
                  Huỷ
                </button>
                <button type="submit">Xác nhận đổi lịch</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {historyPanel && (
        <div className="modal-backdrop" onClick={() => setHistoryPanel(null)}>
          <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <h3>
                Lịch sử đổi lịch buổi #{historyPanel.booking.id} — {historyPanel.booking.memberName}
              </h3>
              <button type="button" className="small secondary" onClick={() => setHistoryPanel(null)}>
                Đóng
              </button>
            </div>
            <div className="meta">
              Tổng số lần đổi: {historyPanel.booking.rescheduleCount} · Tổng phí đổi lịch:{" "}
              {money(historyPanel.booking.rescheduleFee)}
            </div>
            {historyPanel.history.length === 0 ? (
              <div>Chưa có bản ghi đổi lịch nào trong hệ thống.</div>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Lần</th><th>Lịch cũ</th><th>Lịch mới</th><th>Phí đổi lịch</th><th>Ngày thực hiện</th>
                  </tr>
                </thead>
                <tbody>
                  {historyPanel.history.map((item, idx) => (
                    <tr key={item.id}>
                      <td>{idx + 1}</td>
                      <td>{item.oldDate} {item.oldStartTime}</td>
                      <td>{item.newDate} {item.newStartTime}</td>
                      <td>{money(item.fee)}</td>
                      <td>{item.rescheduledDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
