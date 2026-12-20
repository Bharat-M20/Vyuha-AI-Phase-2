import api from "./api";

export const getActivities =
  async () => {

    const token =
      sessionStorage.getItem("token");

    const response =
      await api.get(
        "/dashboard/activities",
        {
          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        }
      );

    return response.data;
  };