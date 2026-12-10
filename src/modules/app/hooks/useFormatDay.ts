import { useCallback } from 'react';
import useUser from '@modules/user/hooks/useUser';
import { formatDay, DateFormatOption } from '../utils/format-date';

/** Like useFormatDate, the day only. */
export default function useFormatDay() {
  const { user } = useUser();
  const fmt = (user?.dateFormat as DateFormatOption) || 'DD/MM/YYYY';
  const tz = user?.timezone || 'auto';

  return useCallback((date: string | Date) => formatDay(date, fmt, tz), [fmt, tz]);
}
