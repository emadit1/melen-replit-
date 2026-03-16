export interface BusinessHoursConfig {
  start: string;
  end: string;
  days: number[];
}

function parseTime(timeStr: string): { hours: number; minutes: number } {
  const [hours, minutes] = timeStr.split(":").map(Number);
  return { hours, minutes };
}

function isBusinessDay(date: Date, days: number[]): boolean {
  return days.includes(date.getDay());
}

function getBusinessMinutesInDay(start: string, end: string): number {
  const s = parseTime(start);
  const e = parseTime(end);
  return (e.hours * 60 + e.minutes) - (s.hours * 60 + s.minutes);
}

export function calculateBusinessHoursSLA(
  createdAt: Date,
  slaHours: number,
  config: BusinessHoursConfig
): Date {
  const start = parseTime(config.start);
  const end = parseTime(config.end);
  let remainingMinutes = slaHours * 60;

  const cursor = new Date(createdAt);

  if (!isBusinessDay(cursor, config.days)) {
    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(start.hours, start.minutes, 0, 0);
    while (!isBusinessDay(cursor, config.days)) {
      cursor.setDate(cursor.getDate() + 1);
    }
  } else {
    const curMinutes = cursor.getHours() * 60 + cursor.getMinutes();
    const endMinutes = end.hours * 60 + end.minutes;
    const startMinutes = start.hours * 60 + start.minutes;

    if (curMinutes >= endMinutes) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(start.hours, start.minutes, 0, 0);
      while (!isBusinessDay(cursor, config.days)) {
        cursor.setDate(cursor.getDate() + 1);
      }
    } else if (curMinutes < startMinutes) {
      cursor.setHours(start.hours, start.minutes, 0, 0);
    }
  }

  while (remainingMinutes > 0) {
    if (!isBusinessDay(cursor, config.days)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(start.hours, start.minutes, 0, 0);
      continue;
    }

    const curMinutes = cursor.getHours() * 60 + cursor.getMinutes();
    const endMinutes = end.hours * 60 + end.minutes;
    const startMinutes = start.hours * 60 + start.minutes;

    if (curMinutes < startMinutes) {
      cursor.setHours(start.hours, start.minutes, 0, 0);
      continue;
    }

    if (curMinutes >= endMinutes) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(start.hours, start.minutes, 0, 0);
      while (!isBusinessDay(cursor, config.days)) {
        cursor.setDate(cursor.getDate() + 1);
      }
      continue;
    }

    const availableMinutes = endMinutes - curMinutes;

    if (remainingMinutes <= availableMinutes) {
      cursor.setMinutes(cursor.getMinutes() + remainingMinutes);
      remainingMinutes = 0;
    } else {
      remainingMinutes -= availableMinutes;
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(start.hours, start.minutes, 0, 0);
      while (!isBusinessDay(cursor, config.days)) {
        cursor.setDate(cursor.getDate() + 1);
      }
    }
  }

  return cursor;
}

export function getElapsedBusinessHours(
  from: Date,
  to: Date,
  config: BusinessHoursConfig
): number {
  let totalMinutes = 0;
  const cursor = new Date(from);
  const start = parseTime(config.start);
  const end = parseTime(config.end);

  while (cursor < to) {
    if (!isBusinessDay(cursor, config.days)) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(start.hours, start.minutes, 0, 0);
      continue;
    }

    const curMinutes = cursor.getHours() * 60 + cursor.getMinutes();
    const startMinutes = start.hours * 60 + start.minutes;
    const endMinutes = end.hours * 60 + end.minutes;

    if (curMinutes < startMinutes) {
      cursor.setHours(start.hours, start.minutes, 0, 0);
      continue;
    }

    if (curMinutes >= endMinutes) {
      cursor.setDate(cursor.getDate() + 1);
      cursor.setHours(start.hours, start.minutes, 0, 0);
      while (!isBusinessDay(cursor, config.days) && cursor < to) {
        cursor.setDate(cursor.getDate() + 1);
      }
      continue;
    }

    const endOfDay = new Date(cursor);
    endOfDay.setHours(end.hours, end.minutes, 0, 0);

    const effectiveEnd = to < endOfDay ? to : endOfDay;
    const minutesWorked = (effectiveEnd.getTime() - cursor.getTime()) / 60000;
    totalMinutes += minutesWorked;

    cursor.setDate(cursor.getDate() + 1);
    cursor.setHours(start.hours, start.minutes, 0, 0);
    while (!isBusinessDay(cursor, config.days) && cursor < to) {
      cursor.setDate(cursor.getDate() + 1);
    }
  }

  return totalMinutes / 60;
}

export function isWithinBusinessHours(date: Date, config: BusinessHoursConfig): boolean {
  if (!isBusinessDay(date, config.days)) return false;
  const curMinutes = date.getHours() * 60 + date.getMinutes();
  const s = parseTime(config.start);
  const e = parseTime(config.end);
  const startMinutes = s.hours * 60 + s.minutes;
  const endMinutes = e.hours * 60 + e.minutes;
  return curMinutes >= startMinutes && curMinutes < endMinutes;
}
