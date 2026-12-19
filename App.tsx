import { useEffect, useState, type ReactNode } from "react";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  AppState,
  Button,
  Image,
  Linking,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  AcademyApiClient,
  AcademyApiError,
  type AcademyCertificate,
  type AcademyCourse,
  type AcademyEnrolment,
  type AcademyLesson,
  type AcademyLessonContent,
} from "./src/api/academy-client";
import { Auth0Provider, useAuth0 } from "react-native-auth0";

const AUTH0_DOMAIN = process.env.EXPO_PUBLIC_AUTH0_DOMAIN?.trim();
const AUTH0_CLIENT_ID = process.env.EXPO_PUBLIC_AUTH0_CLIENT_ID?.trim();
const AUTH0_AUDIENCE = process.env.EXPO_PUBLIC_AUTH0_AUDIENCE?.trim();
const NABUUMA_API_BASE_URL = process.env.EXPO_PUBLIC_NABUUMA_API_BASE_URL?.trim();

const requireConfiguration = (value: string | undefined, name: string): string => {
  if (!value) throw new Error("Missing required environment variable: " + name);
  return value;
};

const domain = requireConfiguration(AUTH0_DOMAIN, "EXPO_PUBLIC_AUTH0_DOMAIN");
const clientId = requireConfiguration(AUTH0_CLIENT_ID, "EXPO_PUBLIC_AUTH0_CLIENT_ID");
const audience = requireConfiguration(AUTH0_AUDIENCE, "EXPO_PUBLIC_AUTH0_AUDIENCE");
const AUTH0_CALLBACK_URI = "nabuuma://dev-lhgi27ewkdcqtyek.us.auth0.com/android/com.nabuuma.app/callback";

type AuthDiagnosticStage =
  | "idle"
  | "authorize_requested"
  | "external_handoff_observed"
  | "callback_return_observed"
  | "authorize_completed"
  | "rejected_before_handoff"
  | "rejected_after_handoff"
  | "rejected_after_callback";

const sanitizeAuthDiagnostic = (value: unknown): string => {
  if (typeof value !== "string" || !value.trim()) return "unavailable";
  return value
    .replace(/Bearer\s+[^\s,;]+/gi, "Bearer [REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, "[REDACTED_TOKEN]")
    .replace(/((?:access_token|id_token|refresh_token|client_id|clientId|authorization|code|state)=)[^&#\s]*/gi, "$1[REDACTED]")
    .replace(/(authorization\s*[:=]\s*)[^\s,;]+/gi, "$1[REDACTED]")
    .replace(clientId, "[REDACTED_CLIENT_ID]")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 240);
};

const renderLessonContent = (content: AcademyLessonContent): ReactNode => {
  if (content.blocks.length === 0) {
    return <Text style={styles.mutedText}>Lesson content is not available in this format yet.</Text>;
  }

  return content.blocks.map((block, index) => {
    if (block.type === "heading") {
      return (
        <Text key={index} style={block.level === 2 ? styles.lessonHeading : styles.lessonSubheading}>
          {block.text}
        </Text>
      );
    }
    if (block.type === "paragraph") {
      return <Text key={index} style={styles.lessonParagraph}>{block.text}</Text>;
    }
    if (block.type === "list") {
      return (
        <View key={index} style={styles.lessonList}>
          {block.items.map((item, itemIndex) => (
            <Text key={index + "-" + itemIndex} style={styles.lessonParagraph}>
              {(block.ordered ? (itemIndex + 1) + ". " : "• ") + item}
            </Text>
          ))}
        </View>
      );
    }
    return (
      <View key={index} style={block.tone === "CAUTION" ? styles.calloutCaution : styles.callout}>
        {block.title ? <Text style={styles.calloutTitle}>{block.title}</Text> : null}
        <Text style={styles.lessonParagraph}>{block.text}</Text>
      </View>
    );
  });
};

function HomeScreen() {
  const { authorize, clearSession, getCredentials, error, isLoading, user } = useAuth0();
  const [authDiagnosticStage, setAuthDiagnosticStage] = useState<AuthDiagnosticStage>("idle");

  useEffect(() => {
    if (!__DEV__) return;

    const appStateSubscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "background") {
        setAuthDiagnosticStage((current) =>
          current === "authorize_requested" ? "external_handoff_observed" : current,
        );
      }
    });
    const callbackSubscription = Linking.addEventListener("url", ({ url }) => {
      const callbackWithoutQuery = url.split(/[?#]/, 1)[0].replace(/\/$/, "");
      if (callbackWithoutQuery === AUTH0_CALLBACK_URI) {
        setAuthDiagnosticStage((current) =>
          current === "authorize_requested" || current === "external_handoff_observed"
            ? "callback_return_observed"
            : current,
        );
      }
    });

    void Linking.getInitialURL()
      .then((url) => {
        if (url && url.split(/[?#]/, 1)[0].replace(/\/$/, "") === AUTH0_CALLBACK_URI) {
          setAuthDiagnosticStage("callback_return_observed");
        }
      })
      .catch(() => undefined);

    return () => {
      appStateSubscription.remove();
      callbackSubscription.remove();
    };
  }, []);
  const [courses, setCourses] = useState<AcademyCourse[]>([]);
  const [hasLoadedCourses, setHasLoadedCourses] = useState(false);
  const [activeCourse, setActiveCourse] = useState<AcademyCourse | null>(null);
  const [activeEnrolment, setActiveEnrolment] = useState<AcademyEnrolment | null>(null);
  const [lessons, setLessons] = useState<AcademyLesson[]>([]);
  const [completedLessonIds, setCompletedLessonIds] = useState<string[]>([]);
  const [certificates, setCertificates] = useState<AcademyCertificate[]>([]);
  const [issuedCertificate, setIssuedCertificate] = useState<AcademyCertificate | null>(null);
  const [showCertificates, setShowCertificates] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [academyError, setAcademyError] = useState<string | null>(null);

  const getClient = (): AcademyApiClient => {
    if (!NABUUMA_API_BASE_URL) {
      throw new Error("Academy API is not configured for this build.");
    }
    return new AcademyApiClient(NABUUMA_API_BASE_URL, async () => {
      try {
        const credentials = await getCredentials();
        return credentials.accessToken || null;
      } catch {
        return null;
      }
    });
  };

  const errorMessage = (value: unknown): string => {
    if (value instanceof AcademyApiError) return value.message;
    if (value instanceof Error && value.message === "Academy API is not configured for this build.") return value.message;
    return "Academy could not complete that request. Please try again.";
  };

  const handleLoadCourses = async (): Promise<void> => {
    setBusyAction("courses");
    setAcademyError(null);
    try {
      setCourses(await getClient().listPublishedCourses());
      setHasLoadedCourses(true);
      setShowCertificates(false);
    } catch (requestError) {
      setAcademyError(errorMessage(requestError));
      setHasLoadedCourses(true);
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenCourse = async (course: AcademyCourse): Promise<void> => {
    setBusyAction("course");
    setAcademyError(null);
    setIssuedCertificate(null);
    try {
      const client = getClient();
      const enrolment = await client.enrolInCourse(course.id);
      if (enrolment.status === "CANCELLED") {
        throw new Error("This enrolment is cancelled. Contact the Academy team for assistance.");
      }
      const publishedLessons = await client.listLessons(course.id);
      setActiveCourse(course);
      setActiveEnrolment(enrolment);
      setLessons(publishedLessons.sort((left, right) => left.sequenceNumber - right.sequenceNumber));
      setCompletedLessonIds([]);
      setShowCertificates(false);
      if (enrolment.status === "COMPLETED") {
        const learnerCertificates = await client.listCertificates();
        setIssuedCertificate(learnerCertificates.find((item) => item.courseId === course.id) ?? null);
      }
    } catch (requestError) {
      setAcademyError(errorMessage(requestError));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCompleteLesson = async (lesson: AcademyLesson): Promise<void> => {
    if (!activeCourse || !activeEnrolment) return;
    setBusyAction("lesson:" + lesson.id);
    setAcademyError(null);
    try {
      await getClient().updateLessonProgress({
        courseId: activeCourse.id,
        enrolmentId: activeEnrolment.id,
        lessonId: lesson.id,
        status: "COMPLETED",
        progressPercent: 100,
      });
      setCompletedLessonIds((current) => current.includes(lesson.id) ? current : [...current, lesson.id]);
    } catch (requestError) {
      setAcademyError(errorMessage(requestError));
    } finally {
      setBusyAction(null);
    }
  };

  const handleCompleteCourse = async (): Promise<void> => {
    if (!activeCourse || !activeEnrolment || lessons.length === 0 || completedLessonIds.length !== lessons.length) return;
    setBusyAction("completion");
    setAcademyError(null);
    try {
      const certificate = await getClient().completeCourse(activeCourse.id, activeEnrolment.id);
      setIssuedCertificate(certificate);
      setActiveEnrolment({ ...activeEnrolment, status: "COMPLETED" });
      setCertificates(await getClient().listCertificates());
    } catch (requestError) {
      setAcademyError(errorMessage(requestError));
    } finally {
      setBusyAction(null);
    }
  };

  const handleLoadCertificates = async (): Promise<void> => {
    setBusyAction("certificates");
    setAcademyError(null);
    try {
      setCertificates(await getClient().listCertificates());
      setShowCertificates(true);
      setActiveCourse(null);
      setActiveEnrolment(null);
    } catch (requestError) {
      setAcademyError(errorMessage(requestError));
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackToCourses = (): void => {
    setActiveCourse(null);
    setActiveEnrolment(null);
    setLessons([]);
    setCompletedLessonIds([]);
    setIssuedCertificate(null);
    setShowCertificates(false);
    setAcademyError(null);
  };

  const handleLogin = async (): Promise<void> => {
    if (__DEV__) setAuthDiagnosticStage("authorize_requested");
    try {
      await authorize({ audience, scope: "openid profile email" }, { customScheme: "nabuuma" });
      if (__DEV__) setAuthDiagnosticStage("authorize_completed");
    } catch {
      if (__DEV__) {
        setAuthDiagnosticStage((current) =>
          current === "callback_return_observed"
            ? "rejected_after_callback"
            : current === "external_handoff_observed"
              ? "rejected_after_handoff"
              : "rejected_before_handoff",
        );
      }
      // Authentication state/error is exposed by useAuth0().
    }
  };

  const handleLogout = async (): Promise<void> => {
    try {
      await clearSession({}, { customScheme: "nabuuma" });
      setCourses([]);
      setActiveCourse(null);
      setActiveEnrolment(null);
      setCertificates([]);
      setCompletedLessonIds([]);
    } catch {
      // Authentication state/error is exposed by useAuth0().
    }
  };

  if (isLoading) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#0F766E" />
        <Text style={styles.mutedText}>Loading Nabuuma...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        <Text style={styles.title}>Nabuuma</Text>
        {error ? <Text accessibilityRole="alert" style={styles.errorText}>Authentication failed. Please try again.</Text> : null}
        {__DEV__ && error ? (
          <View style={styles.authDiagnostic} accessibilityLabel="Development authentication diagnostics">
            <Text style={styles.authDiagnosticTitle}>Auth0 development diagnostics</Text>
            <Text style={styles.authDiagnosticText}>Phase: {authDiagnosticStage}</Text>
            <Text style={styles.authDiagnosticText}>Error code: {sanitizeAuthDiagnostic(error.code)}</Text>
            <Text style={styles.authDiagnosticText}>Error message: {sanitizeAuthDiagnostic(error.message)}</Text>
          </View>
        ) : null}

        {user ? (
          <View style={styles.profileContainer}>
            {user.picture ? <Image source={{ uri: user.picture }} style={styles.avatar} /> : null}
            <Text style={styles.welcomeText}>Welcome{user.name ? ", " + user.name : ""}</Text>
            {user.email ? <Text style={styles.emailText}>{user.email}</Text> : null}
            {academyError ? <Text accessibilityRole="alert" style={styles.errorText}>{academyError}</Text> : null}

            {activeCourse ? (
              <View style={styles.academySection}>
                <View style={styles.inlineButton}>
                  <Button title="Back to courses" color="#475569" onPress={handleBackToCourses} />
                </View>
                <Text style={styles.sectionTitle}>{activeCourse.title}</Text>
                <Text style={styles.courseDescription}>{activeCourse.description}</Text>
                <Text style={styles.mutedText}>Enrolment: {activeEnrolment?.status ?? "Loading"}</Text>
                {lessons.map((lesson) => {
                  const isComplete = completedLessonIds.includes(lesson.id);
                  return (
                    <View key={lesson.id} style={styles.lessonCard}>
                      <Text style={styles.lessonHeading}>{lesson.sequenceNumber + ". " + lesson.title}</Text>
                      {lesson.estimatedDurationMinutes ? <Text style={styles.mutedText}>{lesson.estimatedDurationMinutes} min</Text> : null}
                      {renderLessonContent(lesson.content)}
                      {activeEnrolment?.status === "ACTIVE" ? (
                        <View style={styles.inlineButton}>
                          <Button
                            title={isComplete ? "Lesson completed" : busyAction === "lesson:" + lesson.id ? "Saving..." : "Mark lesson complete"}
                            color={isComplete ? "#64748B" : "#0F766E"}
                            disabled={isComplete || busyAction !== null}
                            onPress={() => { void handleCompleteLesson(lesson); }}
                          />
                        </View>
                      ) : null}
                    </View>
                  );
                })}
                {lessons.length === 0 ? <Text style={styles.mutedText}>No published lessons are available for this course yet.</Text> : null}
                {activeEnrolment?.status === "ACTIVE" && lessons.length > 0 ? (
                  <View style={styles.inlineButton}>
                    <Button
                      title={busyAction === "completion" ? "Submitting..." : "Complete course (" + completedLessonIds.length + "/" + lessons.length + ")"}
                      color="#0F766E"
                      disabled={busyAction !== null || completedLessonIds.length !== lessons.length}
                      onPress={() => { void handleCompleteCourse(); }}
                    />
                  </View>
                ) : null}
                {issuedCertificate ? (
                  <View style={styles.certificateCard}>
                    <Text style={styles.certificateTitle}>Course completed</Text>
                    <Text style={styles.certificateNumber}>{issuedCertificate.certificateNumber}</Text>
                    <Text style={styles.mutedText}>Issued {new Date(issuedCertificate.issuedAt).toLocaleDateString()}</Text>
                  </View>
                ) : null}
              </View>
            ) : showCertificates ? (
              <View style={styles.academySection}>
                <View style={styles.inlineButton}>
                  <Button title="Back to courses" color="#475569" onPress={handleBackToCourses} />
                </View>
                <Text style={styles.sectionTitle}>My certificates</Text>
                {certificates.length === 0 ? <Text style={styles.mutedText}>No certificates have been issued to this account.</Text> : null}
                {certificates.map((certificate) => (
                  <View key={certificate.id} style={styles.certificateCard}>
                    <Text style={styles.certificateTitle}>{certificate.certificateNumber}</Text>
                    <Text style={styles.mutedText}>Issued {new Date(certificate.issuedAt).toLocaleDateString()}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.academySection}>
                <Text style={styles.sectionTitle}>Academy courses</Text>
                <View style={styles.inlineButton}>
                  <Button
                    title={busyAction === "courses" ? "Loading courses..." : "Browse courses"}
                    color="#0F766E"
                    disabled={busyAction !== null}
                    onPress={() => { void handleLoadCourses(); }}
                  />
                </View>
                <View style={styles.inlineButton}>
                  <Button
                    title={busyAction === "certificates" ? "Loading certificates..." : "My certificates"}
                    color="#475569"
                    disabled={busyAction !== null}
                    onPress={() => { void handleLoadCertificates(); }}
                  />
                </View>
                {busyAction ? <ActivityIndicator size="small" color="#0F766E" style={styles.courseLoader} /> : null}
                {hasLoadedCourses && courses.length === 0 && !academyError ? <Text style={styles.mutedText}>No published courses are available at the moment.</Text> : null}
                {courses.map((course) => (
                  <View key={course.id} style={styles.courseCard}>
                    <Text style={styles.courseTitle}>{course.title}</Text>
                    <Text style={styles.courseDescription}>{course.description}</Text>
                    <View style={styles.inlineButton}>
                      <Button
                        title={busyAction === "course" ? "Opening..." : "Enrol / continue"}
                        color="#0F766E"
                        disabled={busyAction !== null}
                        onPress={() => { void handleOpenCourse(course); }}
                      />
                    </View>
                  </View>
                ))}
              </View>
            )}

            <View style={styles.inlineButton}>
              <Button title="Log out" color="#B91C1C" onPress={() => { void handleLogout(); }} />
            </View>
          </View>
        ) : (
          <View style={styles.loginContainer}>
            <Text style={styles.subtitle}>Sign in to your Nabuuma hospitality workspace.</Text>
            <View style={styles.inlineButton}>
              <Button title="Log in" color="#0F766E" onPress={() => { void handleLogin(); }} />
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <Auth0Provider domain={domain} clientId={clientId}>
      <HomeScreen />
    </Auth0Provider>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F8FAFC" },
  screen: { flexGrow: 1, alignItems: "center", padding: 24, paddingBottom: 48 },
  loadingScreen: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#F8FAFC" },
  title: { marginBottom: 20, color: "#0F172A", fontSize: 28, fontWeight: "700" },
  subtitle: { marginBottom: 30, color: "#475569", fontSize: 16, textAlign: "center" },
  errorText: { marginVertical: 12, color: "#B91C1C", fontSize: 14, textAlign: "center" },
  authDiagnostic: { width: "100%", marginVertical: 12, padding: 12, borderRadius: 8, backgroundColor: "#E2E8F0" },
  authDiagnosticTitle: { color: "#0F172A", fontSize: 13, fontWeight: "700" },
  authDiagnosticText: { marginTop: 4, color: "#334155", fontSize: 12 },
  profileContainer: { width: "100%", maxWidth: 520, alignItems: "center" },
  academySection: { width: "100%", alignItems: "stretch", marginBottom: 20 },
  sectionTitle: { marginTop: 12, marginBottom: 8, color: "#0F172A", fontSize: 20, fontWeight: "700" },
  courseLoader: { marginTop: 12 },
  mutedText: { marginTop: 6, color: "#64748B", fontSize: 13 },
  avatar: { width: 88, height: 88, marginBottom: 16, borderRadius: 44 },
  welcomeText: { marginBottom: 8, color: "#0F172A", fontSize: 22, fontWeight: "600" },
  emailText: { marginBottom: 20, color: "#475569", fontSize: 15 },
  courseCard: { width: "100%", marginVertical: 8, padding: 16, borderRadius: 12, backgroundColor: "#FFFFFF" },
  courseTitle: { color: "#0F172A", fontSize: 17, fontWeight: "600" },
  courseDescription: { marginTop: 6, color: "#475569", fontSize: 14 },
  lessonCard: { width: "100%", marginVertical: 8, padding: 16, borderRadius: 12, backgroundColor: "#FFFFFF" },
  lessonHeading: { marginTop: 8, marginBottom: 6, color: "#0F172A", fontSize: 16, fontWeight: "700" },
  lessonSubheading: { marginTop: 7, marginBottom: 4, color: "#1E293B", fontSize: 15, fontWeight: "600" },
  lessonParagraph: { marginTop: 6, color: "#334155", fontSize: 14, lineHeight: 21 },
  lessonList: { marginTop: 4, marginLeft: 8 },
  callout: { marginTop: 10, padding: 12, borderLeftWidth: 3, borderLeftColor: "#0F766E", backgroundColor: "#F1F5F9" },
  calloutCaution: { marginTop: 10, padding: 12, borderLeftWidth: 3, borderLeftColor: "#B45309", backgroundColor: "#FFFBEB" },
  calloutTitle: { color: "#0F172A", fontWeight: "700" },
  certificateCard: { width: "100%", marginVertical: 8, padding: 16, borderRadius: 12, backgroundColor: "#ECFDF5" },
  certificateTitle: { color: "#065F46", fontSize: 16, fontWeight: "700" },
  certificateNumber: { marginTop: 6, color: "#064E3B", fontSize: 18, fontWeight: "700" },
  loginContainer: { width: "100%", alignItems: "center" },
  inlineButton: { width: "100%", maxWidth: 320, alignSelf: "center", marginTop: 10 },
});
