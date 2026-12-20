import { io } from "socket.io-client";

const SOCKET_URL = window.location.origin;

const socket = io(SOCKET_URL, {
  autoConnect: false,
  transports: ["websocket"],
  reconnection: true,
  reconnectionDelay: 1000,
});

export default socket;