async function parseResponse(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function fetchHealth() {
  return parseResponse(await fetch("/api/health"));
}

export async function fetchTrainers() {
  return parseResponse(await fetch("/api/trainers"));
}

export async function fetchBookings({ status = "", category = "" } = {}) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (category) params.set("category", category);
  const query = params.toString();
  return parseResponse(await fetch(`/api/bookings${query ? `?${query}` : ""}`));
}

export async function createBooking(payload) {
  return parseResponse(
    await fetch("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function checkInBooking(bookingId) {
  return parseResponse(
    await fetch(`/api/bookings/${bookingId}/check-in`, {
      method: "POST",
    })
  );
}

export async function rescheduleBooking(bookingId, payload) {
  return parseResponse(
    await fetch(`/api/bookings/${bookingId}/reschedule`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
  );
}

export async function fetchRescheduleHistory(bookingId) {
  return parseResponse(await fetch(`/api/bookings/${bookingId}/reschedule-history`));
}

export async function cancelBooking(bookingId, cancelledBy) {
  return parseResponse(
    await fetch(`/api/bookings/${bookingId}/cancel`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cancelledBy }),
    })
  );
}

export async function fetchMonthlyReport(month) {
  const params = new URLSearchParams();
  if (month) params.set("month", month);
  return parseResponse(await fetch(`/api/reports/monthly?${params.toString()}`));
}
