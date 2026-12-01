export interface AcademyCourse {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly isPublished: boolean;
}

export interface AcademyLesson {
  readonly id: string;
  readonly courseId: string;
  readonly title: string;
  readonly content: unknown;
  readonly sequenceNumber: number;
  readonly estimatedDurationMinutes?: number;
  readonly isPublished: boolean;
}

export interface AcademyEnrolment {
  readonly id: string;
  readonly courseId: string;
  readonly status: "ACTIVE" | "COMPLETED" | "CANCELLED";
  readonly enrolledAt: string;
}

export type AcademyLessonProgressStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";

export interface AcademyLessonProgress {
  readonly id: string;
  readonly lessonId: string;
  readonly status: AcademyLessonProgressStatus;
  readonly progressPercent: number;
  readonly lastActivityAt: string;
}

export interface AcademyCertificate {
  readonly id: string;
  readonly courseId: string;
  readonly enrolmentId: string;
  readonly certificateNumber: string;
  readonly issuedAt: string;
}

export type AcademyApiErrorCode =
  | "AUTH_REQUIRED"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NETWORK"
  | "INVALID_RESPONSE"
  | "HTTP_ERROR";

export class AcademyApiError extends Error {
  readonly code: AcademyApiErrorCode;
  readonly status?: number;

  constructor(code: AcademyApiErrorCode, message: string, status?: number) {
    super(message);
    this.name = "AcademyApiError";
    this.code = code;
    this.status = status;
  }
}

export type AccessTokenProvider = () => Promise<string | null>;

type DataEnvelope = { readonly data: unknown };

const asRecord = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy returned an invalid record.");
  }
  return value as Record<string, unknown>;
};

const parseCourse = (value: unknown): AcademyCourse => {
  const row = asRecord(value);
  if (typeof row.id !== "string" || typeof row.title !== "string" ||
      typeof row.description !== "string" || typeof row.isPublished !== "boolean") {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy course payload is invalid.");
  }
  return { id: row.id, title: row.title, description: row.description, isPublished: row.isPublished };
};

const parseLesson = (value: unknown): AcademyLesson => {
  const row = asRecord(value);
  if (typeof row.id !== "string" || typeof row.courseId !== "string" ||
      typeof row.title !== "string" || typeof row.sequenceNumber !== "number" ||
      typeof row.isPublished !== "boolean") {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy lesson payload is invalid.");
  }
  if (row.content !== undefined && (row.content === null || typeof row.content !== "object" || Array.isArray(row.content))) {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy lesson content is invalid.");
  }
  if (row.estimatedDurationMinutes !== undefined && typeof row.estimatedDurationMinutes !== "number") {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy lesson duration is invalid.");
  }
  return {
    id: row.id,
    courseId: row.courseId,
    title: row.title,
    content: row.content ?? {},
    sequenceNumber: row.sequenceNumber,
    ...(typeof row.estimatedDurationMinutes === "number" ? { estimatedDurationMinutes: row.estimatedDurationMinutes } : {}),
    isPublished: row.isPublished,
  };
};

const parseEnrolment = (value: unknown): AcademyEnrolment => {
  const row = asRecord(value);
  if (typeof row.id !== "string" || typeof row.courseId !== "string" ||
      typeof row.enrolledAt !== "string" ||
      !["ACTIVE", "COMPLETED", "CANCELLED"].includes(String(row.status))) {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy enrolment payload is invalid.");
  }
  return {
    id: row.id,
    courseId: row.courseId,
    status: row.status as AcademyEnrolment["status"],
    enrolledAt: row.enrolledAt,
  };
};

const parseProgress = (value: unknown): AcademyLessonProgress => {
  const row = asRecord(value);
  if (typeof row.id !== "string" || typeof row.lessonId !== "string" ||
      typeof row.lastActivityAt !== "string" ||
      !["NOT_STARTED", "IN_PROGRESS", "COMPLETED"].includes(String(row.status)) ||
      typeof row.progressPercent !== "number" || row.progressPercent < 0 || row.progressPercent > 100) {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy lesson progress payload is invalid.");
  }
  return {
    id: row.id,
    lessonId: row.lessonId,
    status: row.status as AcademyLessonProgressStatus,
    progressPercent: row.progressPercent,
    lastActivityAt: row.lastActivityAt,
  };
};

const parseCertificate = (value: unknown): AcademyCertificate => {
  const row = asRecord(value);
  if (typeof row.id !== "string" || typeof row.courseId !== "string" ||
      typeof row.enrolmentId !== "string" || typeof row.certificateNumber !== "string" ||
      typeof row.issuedAt !== "string") {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy certificate payload is invalid.");
  }
  return {
    id: row.id,
    courseId: row.courseId,
    enrolmentId: row.enrolmentId,
    certificateNumber: row.certificateNumber,
    issuedAt: row.issuedAt,
  };
};

export class AcademyApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl: string, private readonly getAccessToken: AccessTokenProvider) {
    const normalized = baseUrl.trim().replace(/\/+$/, "");
    let parsed: URL;
    try {
      parsed = new URL(normalized);
    } catch {
      throw new Error("Nabuuma API base URL must be an absolute HTTP(S) URL.");
    }
    const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(parsed.hostname);
    if (parsed.protocol !== "https:" && !(parsed.protocol === "http:" && isLoopback)) {
      throw new Error("Nabuuma API base URL must use HTTPS outside loopback development.");
    }
    if (parsed.username || parsed.password || parsed.search || parsed.hash || parsed.pathname !== "/") {
      throw new Error("Nabuuma API base URL must not include credentials, path, query, or fragment.");
    }
    this.baseUrl = parsed.origin;
  }

  private async request(path: string, method = "GET", body?: unknown): Promise<unknown> {
    let token: string | null;
    try {
      token = await this.getAccessToken();
    } catch {
      throw new AcademyApiError("UNAUTHENTICATED", "Your session could not be refreshed.");
    }
    if (!token || !token.trim()) {
      throw new AcademyApiError("AUTH_REQUIRED", "Sign in to access Academy.");
    }

    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${token.trim()}`,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new AcademyApiError("NETWORK", "Academy is unavailable. Check your connection.");
    }

    if (response.status === 401) throw new AcademyApiError("UNAUTHENTICATED", "Your session is no longer valid.", 401);
    if (response.status === 403) throw new AcademyApiError("FORBIDDEN", "You do not have access to Academy.", 403);
    if (!response.ok) throw new AcademyApiError("HTTP_ERROR", "Academy request failed.", response.status);

    let envelope: DataEnvelope;
    try {
      envelope = asRecord(await response.json()) as DataEnvelope;
    } catch (error) {
      if (error instanceof AcademyApiError) throw error;
      throw new AcademyApiError("INVALID_RESPONSE", "Academy returned invalid JSON.");
    }
    if (!("data" in envelope)) throw new AcademyApiError("INVALID_RESPONSE", "Academy response shape is invalid.");
    return envelope.data;
  }

  async listPublishedCourses(): Promise<AcademyCourse[]> {
    const data = await this.request("/api/v1/academy/courses");
    if (!Array.isArray(data)) throw new AcademyApiError("INVALID_RESPONSE", "Academy course list is invalid.");
    return data.map(parseCourse);
  }

  async enrolInCourse(courseId: string): Promise<AcademyEnrolment> {
    return parseEnrolment(await this.request(`/api/v1/academy/courses/${encodeURIComponent(courseId)}/enrolments`, "POST"));
  }

  async listLessons(courseId: string): Promise<AcademyLesson[]> {
    const data = await this.request(`/api/v1/academy/courses/${encodeURIComponent(courseId)}/lessons`);
    if (!Array.isArray(data)) throw new AcademyApiError("INVALID_RESPONSE", "Academy lesson list is invalid.");
    return data.map(parseLesson);
  }

  async updateLessonProgress(input: {
    courseId: string;
    enrolmentId: string;
    lessonId: string;
    status: AcademyLessonProgressStatus;
    progressPercent: number;
  }): Promise<AcademyLessonProgress> {
    if (!Number.isInteger(input.progressPercent) || input.progressPercent < 0 || input.progressPercent > 100) {
      throw new Error("Lesson progress must be an integer from 0 to 100.");
    }
    const path = `/api/v1/academy/courses/${encodeURIComponent(input.courseId)}/enrolments/${encodeURIComponent(input.enrolmentId)}/lessons/${encodeURIComponent(input.lessonId)}/progress`;
    return parseProgress(await this.request(path, "PUT", {
      status: input.status,
      progressPercent: input.progressPercent,
    }));
  }

  async completeCourse(courseId: string, enrolmentId: string): Promise<AcademyCertificate> {
    const path = `/api/v1/academy/courses/${encodeURIComponent(courseId)}/enrolments/${encodeURIComponent(enrolmentId)}/completion`;
    return parseCertificate(await this.request(path, "POST"));
  }

  async listCertificates(): Promise<AcademyCertificate[]> {
    const data = await this.request("/api/v1/academy/certificates");
    if (!Array.isArray(data)) throw new AcademyApiError("INVALID_RESPONSE", "Academy certificate list is invalid.");
    return data.map(parseCertificate);
  }
}
