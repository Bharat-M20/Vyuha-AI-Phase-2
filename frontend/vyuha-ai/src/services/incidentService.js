import api from "./api";

export const getIncidents = async () => {
  const token =
    sessionStorage.getItem("token");

  const response =
    await api.get("/incidents", {
      headers: {
        Authorization:
          `Bearer ${token}`,
      },
    });

  return response.data;
};

export const resolveIncident =
  async (id) => {
    const token =
      sessionStorage.getItem("token");

    const response =
      await api.put(
        `/incidents/${id}/resolve`,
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