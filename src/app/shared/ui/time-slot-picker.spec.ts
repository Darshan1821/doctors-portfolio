import { TestBed } from '@angular/core/testing';
import { TimeSlotPicker, groupSlots } from './time-slot-picker';

describe('TimeSlotPicker', () => {
  it('groups slots by part of day', () => {
    const groups = groupSlots([
      { start: '09:30', available: true },
      { start: '13:00', available: true },
      { start: '18:15', available: false },
    ]);
    expect(groups.map((g) => g.label)).toEqual(['Morning', 'Afternoon', 'Evening']);
  });

  it('selects an available slot and disables booked ones', async () => {
    const fixture = TestBed.createComponent(TimeSlotPicker);
    fixture.componentRef.setInput('slots', [
      { start: '10:00', available: true },
      { start: '10:30', available: false },
    ]);
    await fixture.whenStable();
    const [free, booked] = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(free.textContent).toContain('10:00 AM');
    expect(booked.disabled).toBe(true);
    free.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.selected()).toBe('10:00');
    expect(free.getAttribute('aria-pressed')).toBe('true');
  });
});
