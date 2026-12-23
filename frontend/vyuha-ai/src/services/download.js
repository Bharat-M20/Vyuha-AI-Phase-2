import api from "./api";

export async function download(path, filename) {
  const { data } = await api.get(path, {
    responseType: "text",
    transformResponse: (value) => value,
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([data], { type: "text/plain;charset=utf-8" }),
  );
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
