export interface AcademyCourse {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly isPublished: boolean;
}

export type AcademyLessonContentBlock =
  | { readonly type: "heading"; readonly level: 2 | 3; readonly text: string }
  | { readonly type: "paragraph"; readonly text: string }
  | { readonly type: "list"; readonly ordered: boolean; readonly items: readonly string[] }
  | { readonly type: "callout"; readonly tone: "NOTE" | "KEY_POINT" | "CAUTION"; readonly title?: string; readonly text: string };

export interface AcademyLessonContent {
  readonly schemaVersion: 1;
  readonly blocks: readonly AcademyLessonContentBlock[];
}

export interface KnowledgeSourceProvenance {
  readonly sourceId: string;
  readonly sourceTitle: string;
  readonly sourceEdition: string;
  readonly sourceVersion: string;
  readonly sourceSha256: string;
  readonly language: string;
  readonly chapterPath: readonly string[];
  readonly sectionAnchor: string;
  readonly excerptSha256: string;
}

export interface KnowledgeUnit {
  readonly contentId: string;
  readonly contentVersion: number;
  readonly title: string;
  readonly summary: string;
  readonly language: string;
  readonly taxonomy: readonly string[];
  readonly learnerLevel: "FOUNDATION" | "INTERMEDIATE" | "ADVANCED";
  readonly learningObjectives: readonly string[];
  readonly content: AcademyLessonContent;
  readonly source: KnowledgeSourceProvenance;
}

export interface KnowledgeSnapshot {
  readonly snapshotId: string;
  readonly sourceId: string;
  readonly sourceSha256: string;
  readonly manifestSha256: string;
  readonly createdAt: string;
  readonly units: readonly KnowledgeUnit[];
}

export interface AcademyLesson {
  readonly id: string;
  readonly courseId: string;
  readonly title: string;
  readonly content: AcademyLessonContent;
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

const EMPTY_ACADEMY_LESSON_CONTENT: AcademyLessonContent = {
  schemaVersion: 1,
  blocks: [],
};

const isLessonText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.trim().length <= 10_000;

const hasOnlyKeys = (row: Record<string, unknown>, keys: readonly string[]): boolean =>
  Object.keys(row).every((key) => keys.includes(key));

const parseLessonContent = (value: unknown): AcademyLessonContent => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return EMPTY_ACADEMY_LESSON_CONTENT;
  }
  const row = value as Record<string, unknown>;
  if (row.schemaVersion !== 1 || !Array.isArray(row.blocks) || row.blocks.length > 80 ||
      !hasOnlyKeys(row, ["schemaVersion", "blocks"])) {
    return EMPTY_ACADEMY_LESSON_CONTENT;
  }

  const blocks: AcademyLessonContentBlock[] = [];
  for (const value of row.blocks) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return EMPTY_ACADEMY_LESSON_CONTENT;
    }
    const block = value as Record<string, unknown>;
    if (block.type === "heading" && (block.level === 2 || block.level === 3) &&
        isLessonText(block.text) && hasOnlyKeys(block, ["type", "level", "text"])) {
      blocks.push({ type: "heading", level: block.level, text: block.text.trim() });
      continue;
    }
    if (block.type === "paragraph" && isLessonText(block.text) &&
        hasOnlyKeys(block, ["type", "text"])) {
      blocks.push({ type: "paragraph", text: block.text.trim() });
      continue;
    }
    if (block.type === "list" && typeof block.ordered === "boolean" &&
        Array.isArray(block.items) && block.items.length >= 1 && block.items.length <= 40 &&
        block.items.every(isLessonText) && hasOnlyKeys(block, ["type", "ordered", "items"])) {
      blocks.push({ type: "list", ordered: block.ordered, items: block.items.map((item: string) => item.trim()) });
      continue;
    }
    if (block.type === "callout" && ["NOTE", "KEY_POINT", "CAUTION"].includes(String(block.tone)) &&
        isLessonText(block.text) &&
        (block.title === undefined || isLessonText(block.title)) &&
        hasOnlyKeys(block, ["type", "tone", "title", "text"])) {
      blocks.push({
        type: "callout",
        tone: block.tone as "NOTE" | "KEY_POINT" | "CAUTION",
        ...(typeof block.title === "string" ? { title: block.title.trim() } : {}),
        text: block.text.trim(),
      });
      continue;
    }
    return EMPTY_ACADEMY_LESSON_CONTENT;
  }

  return { schemaVersion: 1, blocks };
};

const parseLesson = (value: unknown): AcademyLesson => {
  const row = asRecord(value);
  if (typeof row.id !== "string" || typeof row.courseId !== "string" ||
      typeof row.title !== "string" || typeof row.sequenceNumber !== "number" ||
      typeof row.isPublished !== "boolean") {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy lesson payload is invalid.");
  }
  if (row.estimatedDurationMinutes !== undefined && typeof row.estimatedDurationMinutes !== "number") {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy lesson duration is invalid.");
  }
  return {
    id: row.id,
    courseId: row.courseId,
    title: row.title,
    content: parseLessonContent(row.content),
    sequenceNumber: row.sequenceNumber,
    ...(typeof row.estimatedDurationMinutes === "number" ? { estimatedDurationMinutes: row.estimatedDurationMinutes } : {}),
    isPublished: row.isPublished,
  };
};

const parseKnowledgeUnit = (value: unknown): KnowledgeUnit => {
  const row = asRecord(value);
  const source = asRecord(row.source);
  const isStringArray = (candidate: unknown): candidate is string[] =>
    Array.isArray(candidate) && candidate.every((item) => typeof item === "string" && item.trim().length > 0);
  if (typeof row.contentId !== "string" || typeof row.contentVersion !== "number" ||
      !Number.isInteger(row.contentVersion) || row.contentVersion < 1 ||
      typeof row.title !== "string" || typeof row.summary !== "string" ||
      typeof row.language !== "string" ||
      !["FOUNDATION", "INTERMEDIATE", "ADVANCED"].includes(String(row.learnerLevel)) ||
      !isStringArray(row.taxonomy) || row.taxonomy.length < 1 ||
      !isStringArray(row.learningObjectives) || row.learningObjectives.length < 1 ||
      typeof source.sourceId !== "string" || typeof source.sourceTitle !== "string" ||
      typeof source.sourceEdition !== "string" || typeof source.sourceVersion !== "string" ||
      typeof source.sourceSha256 !== "string" || !/^[a-f0-9]{64}$/.test(source.sourceSha256) ||
      typeof source.language !== "string" ||
      !isStringArray(source.chapterPath) || source.chapterPath.length < 1 ||
      typeof source.sectionAnchor !== "string" ||
      typeof source.excerptSha256 !== "string" || !/^[a-f0-9]{64}$/.test(source.excerptSha256)) {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy knowledge unit payload is invalid.");
  }
  return {
    contentId: row.contentId,
    contentVersion: row.contentVersion,
    title: row.title,
    summary: row.summary,
    language: row.language,
    taxonomy: row.taxonomy,
    learnerLevel: row.learnerLevel as KnowledgeUnit["learnerLevel"],
    learningObjectives: row.learningObjectives,
    content: parseLessonContent(row.content),
    source: {
      sourceId: source.sourceId,
      sourceTitle: source.sourceTitle,
      sourceEdition: source.sourceEdition,
      sourceVersion: source.sourceVersion,
      sourceSha256: source.sourceSha256,
      language: source.language,
      chapterPath: source.chapterPath,
      sectionAnchor: source.sectionAnchor,
      excerptSha256: source.excerptSha256,
    },
  };
};

const parseKnowledgeSnapshot = (value: unknown): KnowledgeSnapshot | null => {
  if (value === null) return null;
  const row = asRecord(value);
  if (typeof row.snapshotId !== "string" || typeof row.sourceId !== "string" ||
      typeof row.sourceSha256 !== "string" || !/^[a-f0-9]{64}$/.test(row.sourceSha256) ||
      typeof row.manifestSha256 !== "string" || !/^[a-f0-9]{64}$/.test(row.manifestSha256) ||
      typeof row.createdAt !== "string" || !Array.isArray(row.units)) {
    throw new AcademyApiError("INVALID_RESPONSE", "Academy knowledge snapshot payload is invalid.");
  }
  return {
    snapshotId: row.snapshotId,
    sourceId: row.sourceId,
    sourceSha256: row.sourceSha256,
    manifestSha256: row.manifestSha256,
    createdAt: row.createdAt,
    units: row.units.map(parseKnowledgeUnit),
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
    const isLoopback = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname);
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

  async getCurrentKnowledgeSnapshot(): Promise<KnowledgeSnapshot | null> {
    return parseKnowledgeSnapshot(await this.request("/api/v1/knowledge/current"));
  }

  async searchKnowledge(query: string): Promise<KnowledgeUnit[]> {
    const term = query.trim();
    if (!term || term.length > 160) {
      throw new Error("Knowledge search must contain 1 to 160 characters.");
    }
    const data = await this.request("/api/v1/knowledge/search?q=" + encodeURIComponent(term));
    if (!Array.isArray(data)) {
      throw new AcademyApiError("INVALID_RESPONSE", "Academy knowledge search response is invalid.");
    }
    return data.map(parseKnowledgeUnit);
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
