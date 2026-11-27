let csrfToken = "";
export const getCsrfToken = () => csrfToken;
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      "X-CSRF-Token": csrfToken,
      ...options.headers,
    },
  });
  if (response.status === 204) {
    csrfToken = "";
    return undefined as T;
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Unable to complete request");
  if (data.csrfToken) csrfToken = data.csrfToken;
  return data;
}
