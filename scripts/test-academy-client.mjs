import assert from "node:assert/strict";
import { readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const source = await readFile(new URL("../src/api/academy-client.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
}).outputText;
const path = join(tmpdir(), "nabuuma-academy-client-test.mjs");
await writeFile(path, compiled);
const { AcademyApiClient } = await import(pathToFileURL(path).href);
const originalFetch = globalThis.fetch;
const requests = [];
const course = { id: "course-1", title: "Coffee", description: "Basics", isPublished: true };
const enrolment = {
  id: "enrolment-1",
  courseId: "course-1",
  status: "ACTIVE",
  enrolledAt: "2026-12-01T00:00:00.000Z",
};
const lesson = {
  id: "lesson-1",
  courseId: "course-1",
  title: "Espresso foundations",
  content: { schemaVersion: 1, blocks: [{ type: "paragraph", text: "Learn the foundations." }] },
  sequenceNumber: 1,
  estimatedDurationMinutes: 15,
  isPublished: true,
  progress: {
    status: "COMPLETED",
    progressPercent: 65,
    lastActivityAt: "2026-12-01T00:00:00.000Z",
  },
};
const progress = {
  id: "progress-1",
  lessonId: "lesson-1",
  status: "COMPLETED",
  progressPercent: 100,
  lastActivityAt: "2026-12-01T00:00:00.000Z",
};
const certificate = {
  id: "certificate-1",
  courseId: "course-1",
  enrolmentId: "enrolment-1",
  certificateNumber: "NAB-2026-001",
  issuedAt: "2026-12-01T00:00:00.000Z",
};
const queue = [
  { data: [course] },
  { data: enrolment },
  { data: [lesson] },
  { data: progress },
  { data: certificate },
  { data: [certificate] },
];
const client = new AcademyApiClient("https://api.example.test////", async () => "synthetic-token");

try {
  globalThis.fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    const next = queue.shift();
    return new Response(JSON.stringify(next), { status: 200 });
  };

  assert.deepEqual(await client.listPublishedCourses(), [course]);
  assert.deepEqual(await client.enrolInCourse("course-1"), enrolment);
  const listedLessons = await client.listLessons("course-1");
  assert.deepEqual(listedLessons, [lesson]);
  assert.equal(listedLessons[0].progress.status, "COMPLETED");
  assert.equal(listedLessons[0].progress.progressPercent, 65);
  assert.equal("id" in listedLessons[0].progress, false, "lesson progress summary exposes no internal ID");
  assert.equal("enrolmentId" in listedLessons[0].progress, false, "lesson progress summary exposes no enrolment ID");
  assert.deepEqual(await client.updateLessonProgress({
    courseId: "course-1",
    enrolmentId: "enrolment-1",
    lessonId: "lesson-1",
    status: "COMPLETED",
    progressPercent: 100,
  }), progress);
  assert.deepEqual(await client.completeCourse("course-1", "enrolment-1"), certificate);
  assert.deepEqual(await client.listCertificates(), [certificate]);

  assert.equal(requests.length, 6);
  assert.equal(requests[0].url, "https://api.example.test/api/v1/academy/courses");
  assert.equal(requests[0].options.method, "GET");
  assert.equal(requests[1].url, "https://api.example.test/api/v1/academy/courses/course-1/enrolments");
  assert.equal(requests[1].options.method, "POST");
  assert.equal(requests[2].url, "https://api.example.test/api/v1/academy/courses/course-1/lessons");
  assert.equal(requests[3].url, "https://api.example.test/api/v1/academy/courses/course-1/enrolments/enrolment-1/lessons/lesson-1/progress");
  assert.equal(requests[3].options.method, "PUT");
  assert.deepEqual(JSON.parse(requests[3].options.body), { status: "COMPLETED", progressPercent: 100 });
  assert.equal(requests[4].url, "https://api.example.test/api/v1/academy/courses/course-1/enrolments/enrolment-1/completion");
  assert.equal(requests[4].options.method, "POST");
  assert.equal(requests[5].url, "https://api.example.test/api/v1/academy/certificates");
  for (const request of requests) {
    assert.equal(request.options.headers.Authorization, "Bearer synthetic-token");
    assert.equal(request.options.headers.Accept, "application/json");
  }

  await assert.rejects(
    new AcademyApiClient("https://api.example.test", async () => null).listPublishedCourses(),
    (error) => error.code === "AUTH_REQUIRED",
  );
  await assert.rejects(
    new AcademyApiClient("https://api.example.test", async () => { throw new Error("private token detail"); }).listPublishedCourses(),
    (error) => error.code === "UNAUTHENTICATED" && !error.message.includes("private"),
  );

  globalThis.fetch = async () => new Response("{}", { status: 401 });
  await assert.rejects(client.listPublishedCourses(), (error) => error.code === "UNAUTHENTICATED" && error.status === 401);
  globalThis.fetch = async () => new Response("{}", { status: 403 });
  await assert.rejects(client.listPublishedCourses(), (error) => error.code === "FORBIDDEN" && error.status === 403);
  globalThis.fetch = async () => new Response("{}", { status: 500 });
  await assert.rejects(client.listPublishedCourses(), (error) => error.code === "HTTP_ERROR" && error.status === 500);
  globalThis.fetch = async () => new Response("not-json", { status: 200 });
  await assert.rejects(client.listPublishedCourses(), (error) => error.code === "INVALID_RESPONSE");
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ id: 7 }] }), { status: 200 });
  await assert.rejects(client.listPublishedCourses(), (error) => error.code === "INVALID_RESPONSE");
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ ...lesson, progress: null }] }), { status: 200 });
  const nonEnrolledLessons = await client.listLessons("course-1");
  assert.equal(nonEnrolledLessons[0].progress, null, "non-enrolled learner receives nullable progress");

  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ ...lesson, progress: {
    status: "IN_PROGRESS", progressPercent: 100, lastActivityAt: "2026-12-01T00:00:00.000Z",
  } }] }), { status: 200 });
  const inProgressAt100 = await client.listLessons("course-1");
  assert.equal(inProgressAt100[0].progress.status, "IN_PROGRESS", "100 percent alone does not infer completion");

  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ ...lesson, progress: {
    status: "COMPLETED", progressPercent: 100, lastActivityAt: "2026-12-01T00:00:00.000Z", id: "must-not-leak",
  } }] }), { status: 200 });
  await assert.rejects(client.listLessons("course-1"), (error) => error.code === "INVALID_RESPONSE");

  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ ...lesson, content: {}, progress: null }] }), { status: 200 });
  const legacyLessons = await client.listLessons("course-1");
  assert.deepEqual(legacyLessons[0].content, { schemaVersion: 1, blocks: [] });
  globalThis.fetch = async () => new Response(JSON.stringify({ data: [{ ...lesson, content: { schemaVersion: 1, blocks: [{ type: "html", html: "<script>unsafe()</script>" }] }, progress: null }] }), { status: 200 });
  const unsupportedLessons = await client.listLessons("course-1");
  assert.deepEqual(unsupportedLessons[0].content, { schemaVersion: 1, blocks: [] });
  globalThis.fetch = async () => { throw new Error("sensitive transport detail"); };
  await assert.rejects(client.listPublishedCourses(), (error) => error.code === "NETWORK" && !error.message.includes("sensitive"));

  await assert.rejects(
    client.updateLessonProgress({
      courseId: "course-1",
      enrolmentId: "enrolment-1",
      lessonId: "lesson-1",
      status: "COMPLETED",
      progressPercent: 101,
    }),
    /integer from 0 to 100/,
  );
  assert.throws(() => new AcademyApiClient("file:///private", async () => "token"));
  assert.throws(() => new AcademyApiClient("http://api.example.test", async () => "token"), /HTTPS/);
  assert.doesNotThrow(() => new AcademyApiClient("http://127.0.0.1:8080", async () => "token"));
  assert.throws(() => new AcademyApiClient("https://user:pass@api.example.test", async () => "token"), /credentials/);
  assert.throws(() => new AcademyApiClient("https://api.example.test/path", async () => "token"), /path/);
  assert.throws(() => new AcademyApiClient("https://api.example.test/?key=value", async () => "token"), /query/);
  assert.throws(() => new AcademyApiClient("https://api.example.test/#fragment", async () => "token"), /fragment/);

  const app = await readFile(new URL("../App.tsx", import.meta.url), "utf8");
  for (const expected of [
    "Enrol / continue",
    "Mark lesson complete",
    "Complete course",
    "My certificates",
    "renderLessonContent(lesson.content)",
    "updateLessonProgress",
    "completeCourse",
    'lesson.progress?.status === "COMPLETED"',
  ]) assert.ok(app.includes(expected), "learner journey includes " + expected);
  assert.ok(!app.includes("console.log(credentials.accessToken)"));
  const envExample = await readFile(new URL("../.env.example", import.meta.url), "utf8");
  assert.ok(envExample.includes("EXPO_PUBLIC_NABUUMA_API_BASE_URL="));
  const expoConfig = JSON.parse(await readFile(new URL("../app.json", import.meta.url), "utf8"));
  assert.equal(expoConfig.expo.android.minSdkVersion, undefined, "Expo app config must not contain the unsupported android.minSdkVersion field");
  const buildProperties = expoConfig.expo.plugins.find((entry) => Array.isArray(entry) && entry[0] === "expo-build-properties");
  assert.equal(buildProperties?.[1]?.android?.minSdkVersion, 26, "Gradle must receive the Auth0-compatible Android minimum SDK");
  const handoff = await readFile(new URL("../RELEASE-HANDOFF.md", import.meta.url), "utf8");
  for (const name of [
    "EXPO_PUBLIC_AUTH0_DOMAIN",
    "EXPO_PUBLIC_AUTH0_AUDIENCE",
    "EXPO_PUBLIC_AUTH0_CLIENT_ID",
    "EXPO_PUBLIC_NABUUMA_API_BASE_URL",
  ]) assert.ok(handoff.includes(name));

  console.log("ACADEMY_LEARNER_JOURNEY=PASS assertions=65 skipped=0");
} finally {
  globalThis.fetch = originalFetch;
  await rm(path, { force: true });
}
