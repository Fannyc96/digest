import { useCallback, useEffect, useState } from 'react';
import { fetchFactions } from '../lib/api';
import type { FacEvent, Person, Relation, Tie } from '../lib/types';

/** 國民黨派系分頁的資料：打開分頁時才讀取（民進黨分頁另見 useDpp） */
export function useFactions() {
  const [people, setPeople] = useState<Person[]>([]);
  const [events, setEvents] = useState<FacEvent[]>([]);
  const [relations, setRelations] = useState<Relation[]>([]);
  const [ties, setTies] = useState<Tie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const d = await fetchFactions();
      setPeople(d.people);
      setEvents(d.events);
      setRelations(d.relations);
      setTies(d.ties);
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

  return { people, events, relations, ties, loading, error, reload };
}
