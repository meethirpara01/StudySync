
import { io } from 'socket.io-client';

// Use the local backend during development and the deployed API in production.
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (window.location.hostname === 'localhost'
    ? 'http://localhost:5001'
    : import.meta.env.VITE_API_URL || window.location.origin);

const socket = io(SOCKET_URL, {
  autoConnect: false,
  withCredentials: true,
});

export default socket;
