import { useCallback, useEffect, useState } from 'react';
import { fetchDpp } from '../lib/api';
import type { DppEvent, DppPerson } from '../lib/dpp';

/** 民進黨派系分頁的資料（dpp_people、dpp_events）：打開分頁時才讀取 */
export function useDpp() {
  const [people, setPeople] = useState<DppPerson[]>([]);
  const [events, setEvents] = useState<DppEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const d = await fetchDpp();
      setPeople(d.people);
      setEvents(d.events);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { people, events, loading, error, reload };
}
