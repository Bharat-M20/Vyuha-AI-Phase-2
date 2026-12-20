import api from "./api";

export const getAlerts = async () => {
  const token =
    sessionStorage.getItem("token");

  const response =
    await api.get("/alerts", {
      headers: {
        Authorization:
          `Bearer ${token}`,
      },
    });

  return response.data;
};

export const resolveAlert =
  async (id) => {
    const token =
      sessionStorage.getItem("token");

    const response =
      await api.put(
        `/alerts/${id}/resolve`,
        {},
        {
          headers: {
            Authorization:
              `Bearer ${token}`,
          },
        }
      );

    return response.data;
  };