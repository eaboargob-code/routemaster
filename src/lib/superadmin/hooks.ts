import { useEffect, useState } from "react";
import type { School } from "./types";
import { getSchoolsSummary } from "./functions";

interface UseSchoolsResult {
  data: School[];
  loading: boolean;
  error: Error | null;
}

// Loads schools via callable summary with SuperAdmin authorization.
export function useSchools(): UseSchoolsResult {
  const [data, setData] = useState<School[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await getSchoolsSummary();
        if (res.ok && Array.isArray(res.schools)) {
          const list: School[] = res.schools.map((s: any) => ({ id: s.id, name: s.name, status: s.status, city: s.city, state: s.state }));
          setData(list);
          setLoading(false);
        } else {
          setError(new Error(res.error || "Failed to load schools"));
          setData([]);
          setLoading(false);
        }
      } catch (e: any) {
        setError(e);
        setData([]);
        setLoading(false);
      }
    };
    load();
  }, []);

  return { data, loading, error };
}
