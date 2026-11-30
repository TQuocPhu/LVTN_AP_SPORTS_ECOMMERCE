'use client';

import { useEffect, useState } from 'react';

interface VietnamClockState {
  timeText: string;
  dateText: string;
  isReady: boolean;
}

/**
 * Custom Hook cung cấp đồng hồ thời gian thực chuẩn múi giờ Việt Nam (Asia/Ho_Chi_Minh - UTC+7).
 * Khởi tạo trong useEffect để đảm bảo an toàn SSR Hydration trên Next.js.
 */
export function useVietnamClock(): VietnamClockState {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  if (!now) {
    return {
      timeText: '--:--:--',
      dateText: '',
      isReady: false,
    };
  }

  const timeText = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now);

  const weekday = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'short',
  }).format(now);

  const datePart = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(now);

  return {
    timeText,
    dateText: `${weekday}, ${datePart}`,
    isReady: true,
  };
}
