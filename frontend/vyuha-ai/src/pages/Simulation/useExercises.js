import { useEffect, useState, useCallback, useRef } from "react";
import { useSocket } from "../../hooks/useSocket";
import api from "../../services/api";

// Clients only interpolate progress. Transitions and deadlines come from MongoDB.
export function useExercises(mine = false) {
  const socket = useSocket();
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState(false);
  const [now, setNow] = useState(0);
  const serial = useRef(0);
  const offset = useRef(0);
  const reload = useCallback(async () => {
    const stamp = ++serial.current;
    try {
      const { data } = await api.get(
        "/simulation/runs" + (mine ? "?mine=1" : ""),
      );
      if (stamp !== serial.current) return;
      offset.current = data.now - Date.now();
      setNow(data.now);
      setRuns(data.runs);
      setError(false);
    } catch {
      if (stamp === serial.current) setError(true);
    }
  }, [mine]);
  useEffect(() => {
    const requests = serial;
    reload();
    const timer = setInterval(reload, 30000);
    socket.on("connect", reload);
    socket.on("exercise:changed", reload);
    window.addEventListener("focus", reload);
    return () => {
      requests.current++;
      clearInterval(timer);
      socket.off("connect", reload);
      socket.off("exercise:changed", reload);
      window.removeEventListener("focus", reload);
    };
  }, [socket, reload]);
  useEffect(() => {
    if (!runs.length) return;
    const timer = setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => clearInterval(timer);
  }, [runs.length]);
  return { runs, now, error, reload };
}
