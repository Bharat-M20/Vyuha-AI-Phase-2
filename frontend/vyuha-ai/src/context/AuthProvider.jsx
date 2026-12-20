import { useCallback, useEffect, useState } from "react";
import AuthContext from "./authContext";
import api from "../services/api";

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => sessionStorage.getItem("token"));
  const [profile, setProfile] = useState(null);
  const clear = useCallback(() => {
    sessionStorage.removeItem("token");
    setToken(null);
    setProfile(null);
  }, []);
  useEffect(() => {
    if (!token) return;
    let active = true;
    const expire = () => {
      if (active && sessionStorage.getItem("token") === token) clear();
    };
    window.addEventListener("session-expired", expire);
    api
      .get("/auth/profile")
      .then(({ data }) => {
        if (active) setProfile(data.user);
      })
      .catch(expire);
    return () => {
      active = false;
      window.removeEventListener("session-expired", expire);
    };
  }, [token, clear]);
  function login(value, user) {
    sessionStorage.setItem("token", value);
    setToken(value);
    setProfile(user);
  }
  function logout() {
    api.post("/auth/logout").catch(() => {});
    clear();
  }
  if (token && !profile)
    return <p className="p-6 text-slate-400">Checking session…</p>;
  return (
    <AuthContext.Provider
      value={{
        token,
        user: profile,
        profile,
        role: profile?.role,
        login,
        logout,
        clear,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
