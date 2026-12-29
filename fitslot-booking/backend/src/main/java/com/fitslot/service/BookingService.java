package com.fitslot.service;

import com.fitslot.dto.CancelBookingRequest;
import com.fitslot.dto.CreateBookingRequest;
import com.fitslot.dto.MonthlyCategoryReport;
import com.fitslot.dto.MonthlyReportResponse;
import com.fitslot.dto.RescheduleBookingRequest;
import com.fitslot.dto.RescheduleBookingResponse;
import com.fitslot.exception.ApiException;
import com.fitslot.model.Booking;
import com.fitslot.model.BookingStatus;
import com.fitslot.model.CancelledBy;
import com.fitslot.model.ClassCategory;
import com.fitslot.model.RescheduleHistory;
import com.fitslot.model.Trainer;
import com.fitslot.repository.BookingRepository;
import com.fitslot.repository.RescheduleHistoryRepository;
import com.fitslot.repository.TrainerRepository;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookingService {
  public static final LocalTime OPENING_TIME = LocalTime.of(6, 0);
  public static final LocalTime CLOSING_TIME = LocalTime.of(22, 0);
  public static final int MAX_RESCHEDULE_COUNT = 2;
  public static final int MAX_RESCHEDULE_DAYS_LATER = 7;
  private static final List<BookingStatus> ACTIVE_STATUSES = List.of(BookingStatus.BOOKED, BookingStatus.CHECKED_IN);

  private final BookingRepository bookingRepository;
  private final TrainerRepository trainerRepository;
  private final RescheduleHistoryRepository rescheduleHistoryRepository;
  private final String configuredToday;

  public BookingService(
      BookingRepository bookingRepository,
      TrainerRepository trainerRepository,
      RescheduleHistoryRepository rescheduleHistoryRepository,
      @Value("${fitslot.today:2026-12-22}") String configuredToday) {
    this.bookingRepository = bookingRepository;
    this.trainerRepository = trainerRepository;
    this.rescheduleHistoryRepository = rescheduleHistoryRepository;
    this.configuredToday = configuredToday;
  }

  public LocalDate getToday() {
    return LocalDate.parse(configuredToday);
  }

  public LocalDate parseStrictDate(String rawDate, String fieldName) {
    if (rawDate == null || !rawDate.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " must be a valid YYYY-MM-DD date");
    }
    try {
      return LocalDate.parse(rawDate);
    } catch (DateTimeParseException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " is not a valid calendar date");
    }
  }

  /** HH:mm, minutes 00 or 30, the session starts at 06:00 or later and ends at 22:00 or earlier. */
  public LocalTime parseStartTime(String rawTime, String fieldName, int sessionMinutes) {
    if (rawTime == null || !rawTime.matches("^\\d{2}:\\d{2}$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " must be a valid HH:mm time");
    }
    LocalTime time;
    try {
      time = LocalTime.parse(rawTime);
    } catch (DateTimeParseException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " is not a valid time");
    }
    if (time.getMinute() != 0 && time.getMinute() != 30) {
      throw new ApiException(HttpStatus.BAD_REQUEST, fieldName + " must start on the hour or half hour");
    }
    if (time.isBefore(OPENING_TIME) || time.isAfter(CLOSING_TIME.minusMinutes(sessionMinutes))) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "The session must start at 06:00 or later and end by 22:00");
    }
    return time;
  }

  /** Each session runs from its start (included) to its end (excluded): 08:00-09:00 and 09:00-10:00 do not overlap. */
  public static boolean timesOverlap(LocalTime startA, LocalTime endA, LocalTime startB, LocalTime endB) {
    return startA.isBefore(endB) && startB.isBefore(endA);
  }

  /** Calculates percentage fee rounded to the nearest 1,000 VND (500 VND and above rounds up). */
  public static int roundPercentFee(int price, int percent) {
    return (int) ((((long) price * percent + 50_000L) / 100_000L) * 1_000L);
  }

  /** Reschedule fee percentage by new start time: before 12:00 -> 10%, 12:00-16:59 -> 20%, from 17:00 -> 30%. */
  public static int reschedulePercent(LocalTime newStartTime) {
    if (newStartTime.isBefore(LocalTime.of(12, 0))) return 10;
    if (newStartTime.isBefore(LocalTime.of(17, 0))) return 20;
    return 30;
  }

  public List<Trainer> listTrainers() {
    return trainerRepository.findAllByOrderByIdAsc();
  }

  /** Sessions are listed by session date, then start time (earliest first), then id. */
  public List<Booking> listBookings(String statusFilter, String categoryFilter) {
    BookingStatus status = null;
    if (statusFilter != null && !statusFilter.isEmpty()) {
      try {
        status = BookingStatus.valueOf(statusFilter);
      } catch (IllegalArgumentException ex) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid status filter");
      }
    }

    ClassCategory category = null;
    if (categoryFilter != null && !categoryFilter.isEmpty()) {
      try {
        category = ClassCategory.valueOf(categoryFilter);
      } catch (IllegalArgumentException ex) {
        throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid category filter");
      }
    }

    List<Booking> bookings = bookingRepository.findAllByOrderBySessionDateAscStartTimeAscIdAsc();
    if (status != null) {
      final BookingStatus targetStatus = status;
      bookings = bookings.stream().filter(b -> b.getStatus() == targetStatus).toList();
    }
    if (category != null) {
      final ClassCategory targetCategory = category;
      bookings = bookings.stream().filter(b -> b.getTrainer().getCategory() == targetCategory).toList();
    }
    return bookings;
  }

  private Booking findBookingOrThrow(Long bookingId) {
    return bookingRepository.findById(bookingId)
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Booking not found"));
  }

  public Booking checkInBooking(Long bookingId) {
    Booking booking = findBookingOrThrow(bookingId);
    if (booking.getStatus() != BookingStatus.BOOKED) {
      throw new ApiException(HttpStatus.CONFLICT, "Only BOOKED sessions can be checked in");
    }
    if (!booking.getSessionDate().equals(getToday())) {
      throw new ApiException(HttpStatus.CONFLICT, "Check-in is only allowed on the session date");
    }
    booking.setStatus(BookingStatus.CHECKED_IN);
    return bookingRepository.save(booking);
  }

  public Map<String, Object> getRescheduleHistory(Long bookingId) {
    Booking booking = findBookingOrThrow(bookingId);
    List<RescheduleHistory> history = rescheduleHistoryRepository.findByBookingIdOrderByIdAsc(bookingId);
    return Map.of("booking", booking, "history", history);
  }

  @Transactional
  public RescheduleBookingResponse rescheduleBooking(Long bookingId, RescheduleBookingRequest request) {
    Booking booking = findBookingOrThrow(bookingId);
    if (booking.getStatus() != BookingStatus.BOOKED) {
      throw new ApiException(HttpStatus.CONFLICT, "Only BOOKED sessions can be rescheduled");
    }

    LocalDate today = getToday();
    if (!booking.getSessionDate().isAfter(today)) {
      throw new ApiException(HttpStatus.CONFLICT, "Rescheduling must be done at least 1 day before the session");
    }
    if (booking.getRescheduleCount() >= MAX_RESCHEDULE_COUNT) {
      throw new ApiException(HttpStatus.CONFLICT, "Maximum reschedule limit (2) reached");
    }

    String rawNewDate = request != null ? request.getNewDate() : null;
    String rawNewStartTime = request != null ? request.getNewStartTime() : null;

    LocalDate newDate = parseStrictDate(rawNewDate, "newDate");
    if (!newDate.isAfter(today)) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "newDate must be after today");
    }
    if (newDate.isAfter(booking.getSessionDate().plusDays(MAX_RESCHEDULE_DAYS_LATER))) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "newDate cannot be more than 7 days after the current session date");
    }

    Trainer trainer = booking.getTrainer();
    LocalTime newStartTime = parseStartTime(rawNewStartTime, "newStartTime", trainer.getSessionMinutes());
    if (newDate.equals(booking.getSessionDate()) && newStartTime.equals(booking.getStartTime())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "New date and start time must differ from the current schedule");
    }

    LocalTime newEndTime = newStartTime.plusMinutes(trainer.getSessionMinutes());
    boolean trainerBusy = bookingRepository
        .findByTrainerIdAndSessionDateAndStatusIn(trainer.getId(), newDate, ACTIVE_STATUSES)
        .stream()
        .filter(other -> !other.getId().equals(booking.getId()))
        .anyMatch(other -> timesOverlap(newStartTime, newEndTime, other.getStartTime(), other.getEndTime()));
    if (trainerBusy) {
      throw new ApiException(HttpStatus.CONFLICT, "The trainer already has another session at the new time");
    }

    int fee = roundPercentFee(booking.getPrice(), reschedulePercent(newStartTime));
    LocalDate oldDate = booking.getSessionDate();
    LocalTime oldStartTime = booking.getStartTime();

    booking.setSessionDate(newDate);
    booking.setStartTime(newStartTime);
    booking.setRescheduleCount(booking.getRescheduleCount() + 1);
    booking.setRescheduleFee(booking.getRescheduleFee() + fee);
    Booking saved = bookingRepository.save(booking);

    RescheduleHistory entry = new RescheduleHistory();
    entry.setBookingId(bookingId);
    entry.setOldDate(oldDate);
    entry.setOldStartTime(oldStartTime);
    entry.setNewDate(newDate);
    entry.setNewStartTime(newStartTime);
    entry.setFee(fee);
    entry.setRescheduledDate(today);
    rescheduleHistoryRepository.save(entry);

    List<RescheduleHistory> history = rescheduleHistoryRepository.findByBookingIdOrderByIdAsc(bookingId);
    return new RescheduleBookingResponse(saved, fee, history);
  }

  public Booking cancelBooking(Long bookingId, CancelBookingRequest request) {
    Booking booking = findBookingOrThrow(bookingId);
    if (booking.getStatus() != BookingStatus.BOOKED) {
      throw new ApiException(HttpStatus.CONFLICT, "Only BOOKED sessions can be cancelled");
    }

    String rawCancelledBy = request != null ? request.getCancelledBy() : null;
    if (rawCancelledBy == null || rawCancelledBy.isBlank()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "cancelledBy is required and must be MEMBER or GYM");
    }
    CancelledBy cancelledBy;
    try {
      cancelledBy = CancelledBy.valueOf(rawCancelledBy);
    } catch (IllegalArgumentException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "cancelledBy must be MEMBER or GYM");
    }

    LocalDate today = getToday();
    long daysBefore = ChronoUnit.DAYS.between(today, booking.getSessionDate());

    int cancelFee;
    int refundAmount;
    if (cancelledBy == CancelledBy.GYM) {
      cancelFee = 0;
      refundAmount = booking.getPrice() + booking.getRescheduleFee();
    } else {
      if (daysBefore >= 3) {
        cancelFee = 0;
        refundAmount = booking.getPrice();
      } else if (daysBefore >= 1) {
        cancelFee = roundPercentFee(booking.getPrice(), 30);
        refundAmount = booking.getPrice() - cancelFee;
      } else if (daysBefore == 0) {
        cancelFee = roundPercentFee(booking.getPrice(), 50);
        refundAmount = booking.getPrice() - cancelFee;
      } else {
        // Past-date BOOKED session (member no-show): 100% penalty, 0 refund.
        cancelFee = booking.getPrice();
        refundAmount = 0;
      }
    }

    booking.setStatus(BookingStatus.CANCELLED);
    booking.setCancelledBy(cancelledBy);
    booking.setCancelledDate(today);
    booking.setCancelFee(cancelFee);
    booking.setRefundAmount(refundAmount);
    return bookingRepository.save(booking);
  }

  public YearMonth parseStrictMonth(String rawMonth) {
    if (rawMonth == null || !rawMonth.matches("^\\d{4}-\\d{2}$")) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "month must be a valid YYYY-MM value");
    }
    try {
      return YearMonth.parse(rawMonth);
    } catch (DateTimeParseException ex) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "month is not a valid calendar month");
    }
  }

  public MonthlyReportResponse getMonthlyReport(String rawMonth) {
    YearMonth yearMonth = parseStrictMonth(rawMonth);
    LocalDate start = yearMonth.atDay(1);
    LocalDate end = yearMonth.atEndOfMonth();

    Map<ClassCategory, int[]> counts = new EnumMap<>(ClassCategory.class);
    Map<ClassCategory, Long> revenues = new EnumMap<>(ClassCategory.class);
    for (ClassCategory category : ClassCategory.values()) {
      counts.put(category, new int[] {0, 0}); // [checkedInCount, cancelledCount]
      revenues.put(category, 0L);
    }

    List<Booking> bookings = bookingRepository.findBySessionDateBetween(start, end);
    for (Booking booking : bookings) {
      BookingStatus status = booking.getStatus();
      if (status != BookingStatus.CHECKED_IN && status != BookingStatus.CANCELLED) {
        continue;
      }
      ClassCategory category = booking.getTrainer().getCategory();
      int[] catCounts = counts.get(category);
      if (status == BookingStatus.CHECKED_IN) {
        catCounts[0]++;
      } else {
        catCounts[1]++;
      }
      long sessionRevenue = (long) booking.getPrice() + booking.getRescheduleFee() - booking.getRefundAmount();
      revenues.put(category, revenues.get(category) + sessionRevenue);
    }

    List<MonthlyCategoryReport> categoryReports = new ArrayList<>();
    int totalCheckedIn = 0;
    int totalCancelled = 0;
    long totalRevenue = 0L;
    for (ClassCategory category : ClassCategory.values()) {
      int checkedIn = counts.get(category)[0];
      int cancelled = counts.get(category)[1];
      long revenue = revenues.get(category);
      categoryReports.add(new MonthlyCategoryReport(category, checkedIn, cancelled, revenue));
      totalCheckedIn += checkedIn;
      totalCancelled += cancelled;
      totalRevenue += revenue;
    }

    return new MonthlyReportResponse(
        yearMonth.toString(),
        categoryReports,
        totalCheckedIn,
        totalCancelled,
        totalRevenue);
  }

  private boolean trainerIsBusy(Trainer trainer, LocalDate date, LocalTime start) {
    LocalTime end = start.plusMinutes(trainer.getSessionMinutes());
    return bookingRepository.findByTrainerIdAndSessionDateAndStatusIn(trainer.getId(), date, ACTIVE_STATUSES).stream()
        .anyMatch(other -> timesOverlap(start, end, other.getStartTime(), other.getEndTime()));
  }

  public Booking createBooking(CreateBookingRequest request) {
    if (request == null || request.getMemberName() == null || request.getMemberName().isBlank()) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "memberName is required");
    }
    if (request.getTrainerId() == null) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "trainerId is required");
    }
    Trainer trainer = trainerRepository.findById(request.getTrainerId())
        .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Trainer not found"));
    LocalDate sessionDate = parseStrictDate(request.getSessionDate(), "sessionDate");
    if (sessionDate.isBefore(getToday())) {
      throw new ApiException(HttpStatus.BAD_REQUEST, "sessionDate cannot be in the past");
    }
    LocalTime startTime = parseStartTime(request.getStartTime(), "startTime", trainer.getSessionMinutes());
    if (trainerIsBusy(trainer, sessionDate, startTime)) {
      throw new ApiException(HttpStatus.CONFLICT, "The trainer already has a session at this time");
    }

    Booking booking = new Booking();
    booking.setTrainer(trainer);
    booking.setMemberName(request.getMemberName().trim());
    booking.setSessionDate(sessionDate);
    booking.setStartTime(startTime);
    booking.setPrice(trainer.getSessionPrice());
    booking.setStatus(BookingStatus.BOOKED);
    return bookingRepository.save(booking);
  }
}
