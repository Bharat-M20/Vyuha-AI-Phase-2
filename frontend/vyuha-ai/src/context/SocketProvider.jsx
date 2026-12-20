import { useEffect } from "react";
import { useAuth } from "../hooks/useAuth";
import SocketContext from "./socketContext";
import socket from "../services/socketService";

export default function SocketProvider({ children }) {
  const { token, clear } = useAuth();
  useEffect(() => {
    if (!token) return;
    socket.auth = { token };
    function disconnected(reason) {
      if (reason === "io server disconnect") clear();
    }
    function denied(error) {
      if (error.message === "Unauthorized") clear();
    }
    socket.on("disconnect", disconnected);
    socket.on("connect_error", denied);
    socket.connect();
    return () => {
      socket.off("disconnect", disconnected);
      socket.off("connect_error", denied);
      socket.disconnect();
      socket.auth = {};
    };
  }, [token, clear]);
  return (
    <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>
  );
}
