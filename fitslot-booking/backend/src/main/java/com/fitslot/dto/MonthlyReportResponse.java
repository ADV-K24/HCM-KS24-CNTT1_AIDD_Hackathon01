package com.fitslot.dto;

import java.util.List;

public class MonthlyReportResponse {
  private final String month;
  private final List<MonthlyCategoryReport> categories;
  private final int totalCheckedIn;
  private final int totalCancelled;
  private final long totalRevenue;

  public MonthlyReportResponse(
      String month,
      List<MonthlyCategoryReport> categories,
      int totalCheckedIn,
      int totalCancelled,
      long totalRevenue) {
    this.month = month;
    this.categories = categories;
    this.totalCheckedIn = totalCheckedIn;
    this.totalCancelled = totalCancelled;
    this.totalRevenue = totalRevenue;
  }

  public String getMonth() { return month; }
  public List<MonthlyCategoryReport> getCategories() { return categories; }
  public int getTotalCheckedIn() { return totalCheckedIn; }
  public int getTotalCancelled() { return totalCancelled; }
  public long getTotalRevenue() { return totalRevenue; }
}
