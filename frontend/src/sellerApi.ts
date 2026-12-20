export async function sellerRequest<T>(
  api: string,
  token: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const isForm = init.body instanceof FormData;
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...init.headers,
      Authorization: `Bearer ${token}`,
    },
  });
  const responseText = await response.text();
  let data: unknown = null;
  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      data = responseText;
    }
  }
  if (!response.ok) {
    throw new Error(
      errorMessage(data, `Request failed (${response.status} ${response.statusText}).`),
    );
  }
  return data as T;
}

function errorMessage(data: unknown, fallback: string): string {
  if (typeof data === "object" && data !== null) {
    const record = data as Record<string, unknown>;
    if (typeof record.detail === "string") return record.detail;
    if (Array.isArray(record.detail)) {
      const details = record.detail
        .map((item) => {
          if (typeof item !== "object" || item === null) return null;
          const issue = item as Record<string, unknown>;
          if (typeof issue.msg !== "string") return null;
          const location = Array.isArray(issue.loc)
            ? issue.loc.filter((part) => part !== "body").join(".")
            : "";
          return location ? `${location}: ${issue.msg}` : issue.msg;
        })
        .filter((message): message is string => message !== null);
      if (details.length) return details.join(" ");
    }
    if (typeof record.message === "string") return record.message;
  }
  if (typeof data === "string" && !data.trimStart().startsWith("<")) {
    const message = data.trim();
    if (message) return message.slice(0, 240);
  }
  return fallback;
}
