package com.fitslot.dto;

import com.fitslot.model.ClassCategory;

public class MonthlyCategoryReport {
  private final ClassCategory category;
  private final int checkedInCount;
  private final int cancelledCount;
  private final long revenue;

  public MonthlyCategoryReport(ClassCategory category, int checkedInCount, int cancelledCount, long revenue) {
    this.category = category;
    this.checkedInCount = checkedInCount;
    this.cancelledCount = cancelledCount;
    this.revenue = revenue;
  }

  public ClassCategory getCategory() { return category; }
  public int getCheckedInCount() { return checkedInCount; }
  public int getCancelledCount() { return cancelledCount; }
  public long getRevenue() { return revenue; }
}
