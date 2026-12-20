import api from "./api";

const getHeaders = () => ({
  headers: {
    Authorization: `Bearer ${sessionStorage.getItem("token")}`,
  },
});

export const getDashboardStats = async () => {
  const response = await api.get(
    "/dashboard",
    getHeaders()
  );

  return response.data;
};

export const getRecentActivities = async () => {
  const response = await api.get(
    "/dashboard/activities",
    getHeaders()
  );

  return response.data;
};