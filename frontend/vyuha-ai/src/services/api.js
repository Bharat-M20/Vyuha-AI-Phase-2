import axios from "axios";

const api = axios.create({ baseURL: "/api", timeout: 15000 });
api.interceptors.request.use(
  (config) => {
    const token = sessionStorage.getItem("token");
    if (token) config.headers.Authorization = "Bearer " + token;
    return config;
  },
  undefined,
  { synchronous: true },
);
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (
      error.response?.status === 401 &&
      error.config.url !== "/auth/login" &&
      error.config.headers.Authorization ===
        "Bearer " + sessionStorage.getItem("token")
    ) {
      window.dispatchEvent(new Event("session-expired"));
    }
    return Promise.reject(error);
  },
);
export default api;
