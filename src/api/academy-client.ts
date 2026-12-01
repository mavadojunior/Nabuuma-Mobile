export interface AcademyCourse {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly isPublished: boolean;
}
export type AcademyApiErrorCode = "AUTH_REQUIRED" | "UNAUTHENTICATED" | "FORBIDDEN" | "NETWORK" | "INVALID_RESPONSE" | "HTTP_ERROR";
export class AcademyApiError extends Error {
  readonly code: AcademyApiErrorCode;
  readonly status?: number;
  constructor(code: AcademyApiErrorCode, message: string, status?: number) {
    super(message); this.name = "AcademyApiError"; this.code = code; this.status = status;
  }
}
export type AccessTokenProvider = () => Promise<string | null>;
const parseCourse = (value: unknown): AcademyCourse => {
  if (!value || typeof value !== "object") throw new AcademyApiError("INVALID_RESPONSE", "Academy response is invalid.");
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || typeof row.title !== "string" || typeof row.description !== "string" || typeof row.isPublished !== "boolean") throw new AcademyApiError("INVALID_RESPONSE", "Academy course payload is invalid.");
  return { id: row.id, title: row.title, description: row.description, isPublished: row.isPublished };
};
export class AcademyApiClient {
  private readonly baseUrl: string;
  constructor(baseUrl: string, private readonly getAccessToken: AccessTokenProvider) {
    let normalized = baseUrl.trim();
    while (normalized.endsWith("/")) normalized = normalized.slice(0, -1);
    let parsed: URL;
    try { parsed = new URL(normalized); } catch { throw new Error("Nabuuma API base URL must be an absolute HTTP(S) URL."); }
    const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) throw new Error("Nabuuma API base URL must use HTTPS outside loopback development.");
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") throw new Error("Nabuuma API base URL must not include credentials, path, query, or fragment.");
    this.baseUrl = parsed.origin;
  }
  async listPublishedCourses(): Promise<AcademyCourse[]> {
    let token: string | null;
    try { token = await this.getAccessToken(); }
    catch { throw new AcademyApiError("UNAUTHENTICATED", "Your session could not be refreshed."); }
    if (!token || !token.trim()) throw new AcademyApiError("AUTH_REQUIRED", "Sign in to access Academy.");
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}/api/v1/academy/courses`, {
        method: "GET",
        headers: { Accept: "application/json", Authorization: `Bearer ${token.trim()}` },
      });
    } catch {
      throw new AcademyApiError("NETWORK", "Academy is unavailable. Check your connection.");
    }
    if (response.status === 401) throw new AcademyApiError("UNAUTHENTICATED", "Your session is no longer valid.", 401);
    if (response.status === 403) throw new AcademyApiError("FORBIDDEN", "You do not have access to Academy.", 403);
    if (!response.ok) throw new AcademyApiError("HTTP_ERROR", "Academy request failed.", response.status);
    let body: unknown;
    try { body = await response.json(); } catch { throw new AcademyApiError("INVALID_RESPONSE", "Academy returned invalid JSON."); }
    if (!body || typeof body !== "object" || !Array.isArray((body as Record<string, unknown>).data)) throw new AcademyApiError("INVALID_RESPONSE", "Academy response shape is invalid.");
    return ((body as { data: unknown[] }).data).map(parseCourse);
  }
}
