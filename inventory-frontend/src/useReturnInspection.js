import { useEffect, useState } from 'react';
import axios from 'axios';
import { LARAVEL_API_URLS } from './api';

export default function useReturnInspection(assignmentId) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const id = Number(assignmentId) || 0;
  const key = `${id}:${attempt}`;
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    axios.get(LARAVEL_API_URLS.inspections, { withCredentials: true, signal: controller.signal,
      params: { action: 'detail', inspection_assignment_id: id },
    }).then(response => {
      if (!controller.signal.aborted) setResult({ key, data: response.data });
    }).catch(error => {
      if (!controller.signal.aborted) setResult({ key, error: error.response?.data?.message || 'Unable to load inspection findings. Please try again.' });
    });
    return () => controller.abort();
  }, [id, key]);
  const current = result?.key === key ? result : null;
  return { data: current?.data, error: current?.error, loading: Boolean(id && !current), retry: () => setAttempt(value => value + 1) };
}
