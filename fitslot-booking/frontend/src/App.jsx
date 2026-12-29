import { useEffect, useState } from "react";
import {
  checkInBooking,
  createBooking,
  fetchBookings,
  fetchHealth,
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

  async function refreshList(nextFilters = filters) {
    try {
      const [healthData, bookingsData] = await Promise.all([fetchHealth(), fetchBookings(nextFilters)]);
      setToday(healthData.today);
      setBookings(bookingsData.bookings);
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
  }

  useEffect(() => {
    refreshList();
    fetchTrainers()
      .then((data) => {
        setTrainers(data.trainers);
        if (data.trainers.length > 0) {
          setForm((prev) => {
            const exists = data.trainers.some((t) => String(t.id) === String(prev.trainerId));
            return exists ? prev : { ...prev, trainerId: String(data.trainers[0].id) };
          });
        }
      })
      .catch((err) => setBanner({ type: "err", text: err.message }));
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
    try {
      const data = await fetchRescheduleHistory(bookingId);
      setHistoryPanel({ booking: data.booking, history: data.history });
    } catch (err) {
      setBanner({ type: "err", text: err.message });
    }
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
              <th>ID</th><th>Huấn luyện viên</th><th>Loại</th><th>Học viên</th><th>Ngày</th><th>Giờ</th><th>Giá buổi</th><th>Đổi lịch</th><th>Trạng thái</th><th>Thao tác</th>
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
                <td className="actions">
                  {booking.status === "BOOKED" && (
                    <>
                      <button type="button" className="small" onClick={() => handleCheckIn(booking.id)}>
                        Check-in
                      </button>
                      <button type="button" className="small secondary" onClick={() => openReschedule(booking)}>
                        Đổi lịch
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
