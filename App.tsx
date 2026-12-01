import { useState } from "react";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  Button,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { AcademyApiClient, AcademyApiError, type AcademyCourse } from "./src/api/academy-client";
import {
  Auth0Provider,
  useAuth0,
} from "react-native-auth0";

const AUTH0_DOMAIN =
  process.env.EXPO_PUBLIC_AUTH0_DOMAIN?.trim();

const AUTH0_CLIENT_ID =
  process.env.EXPO_PUBLIC_AUTH0_CLIENT_ID?.trim();

const AUTH0_AUDIENCE =
  process.env.EXPO_PUBLIC_AUTH0_AUDIENCE?.trim();

const NABUUMA_API_BASE_URL =
  process.env.EXPO_PUBLIC_NABUUMA_API_BASE_URL?.trim();

const requireConfiguration = (
  value: string | undefined,
  name: string,
): string => {
  if (!value) {
    throw new Error(
      `Missing required environment variable: ${name}`,
    );
  }

  return value;
};

const domain = requireConfiguration(
  AUTH0_DOMAIN,
  "EXPO_PUBLIC_AUTH0_DOMAIN",
);

const clientId = requireConfiguration(
  AUTH0_CLIENT_ID,
  "EXPO_PUBLIC_AUTH0_CLIENT_ID",
);

const audience = requireConfiguration(
  AUTH0_AUDIENCE,
  "EXPO_PUBLIC_AUTH0_AUDIENCE",
);

function HomeScreen() {
  const {
    authorize,
    clearSession,
    getCredentials,
    error,
    isLoading,
    user,
  } = useAuth0();

  const [courses, setCourses] = useState<AcademyCourse[]>([]);
  const [academyLoading, setAcademyLoading] = useState(false);
  const [academyError, setAcademyError] = useState<string | null>(null);
  const [hasLoadedCourses, setHasLoadedCourses] = useState(false);

  const handleLoadCourses = async (): Promise<void> => {
    setAcademyLoading(true);
    setAcademyError(null);
    setHasLoadedCourses(false);
    try {
      const apiBaseUrl = NABUUMA_API_BASE_URL;
      if (!apiBaseUrl) {
        setAcademyError("Academy API is not configured for this build.");
        return;
      }
      const client = new AcademyApiClient(apiBaseUrl, async () => {
        try {
          const credentials = await getCredentials();
          return credentials.accessToken || null;
        } catch {
          return null;
        }
      });
      setCourses(await client.listPublishedCourses());
    } catch (requestError) {
      setCourses([]);
      setAcademyError(
        requestError instanceof AcademyApiError
          ? requestError.message
          : "Academy could not be loaded. Please try again.",
      );
    } finally {
      setAcademyLoading(false);
      setHasLoadedCourses(true);
    }
  };

  const handleLogin = async (): Promise<void> => {
    try {
      await authorize(
        {
          audience,
          scope: "openid profile email",
        },
        {
          customScheme: "nabuuma",
        },
      );
    } catch {
      // Authentication state/error is exposed by useAuth0().
    }
  };

  const handleLogout = async (): Promise<void> => {
    try {
      await clearSession(
        {},
        {
          customScheme: "nabuuma",
        },
      );
    } catch {
      // Authentication state/error is exposed by useAuth0().
    }
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator
          size="large"
          color="#0F766E"
        />

        <Text style={styles.loadingText}>
          Loading Nabuuma...
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <Text style={styles.title}>
        Nabuuma
      </Text>

      {error ? (
        <Text style={styles.errorText}>
          Authentication failed. Please try again.
        </Text>
      ) : null}

      {user ? (
        <View style={styles.profileContainer}>
          {user.picture ? (
            <Image
              source={{
                uri: user.picture,
              }}
              style={styles.avatar}
            />
          ) : null}

          <Text style={styles.welcomeText}>
            Welcome
            {user.name
              ? `, ${user.name}`
              : ""}
          </Text>
          {user.email ? (
            <Text style={styles.emailText}>
              {user.email}
            </Text>
          ) : null}

          <View style={styles.academySection}>
            <Text style={styles.sectionTitle}>Academy courses</Text>
            <View style={styles.buttonContainer}>
              <Button
                title={academyLoading ? "Loading courses..." : "Browse courses"}
                color="#0F766E"
                disabled={academyLoading}
                onPress={() => {
                  void handleLoadCourses();
                }}
              />
            </View>
            {academyLoading ? (
              <ActivityIndicator
                size="small"
                color="#0F766E"
                style={styles.courseLoader}
              />
            ) : null}
            {academyError ? (
              <Text accessibilityRole="alert" style={styles.errorText}>
                {academyError}
              </Text>
            ) : null}
            {hasLoadedCourses && !academyError && courses.length === 0 ? (
              <Text style={styles.emptyText}>
                No published courses are available at the moment.
              </Text>
            ) : null}
            <ScrollView
              style={styles.courseList}
              contentContainerStyle={styles.courseListContent}
              keyboardShouldPersistTaps="handled"
            >
              {courses.map((course) => (
                <View key={course.id} style={styles.courseCard}>
                  <Text style={styles.courseTitle}>{course.title}</Text>
                  <Text style={styles.courseDescription}>
                    {course.description}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>

          <View style={styles.buttonContainer}>
            <Button
              title="Log Out"
              color="#B91C1C"
              onPress={() => {
                void handleLogout();
              }}
            />
          </View>
        </View>
      ) : (
        <View style={styles.loginContainer}>
          <Text style={styles.subtitle}>
            Sign in to your Nabuuma hospitality workspace.
          </Text>

          <View style={styles.buttonContainer}>
            <Button
              title="Log In"
              color="#0F766E"
              onPress={() => {
                void handleLogin();
              }}
            />
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <Auth0Provider
      domain={domain}
      clientId={clientId}
    >
      <HomeScreen />
    </Auth0Provider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "#F8FAFC",
  },

  title: {
    marginBottom: 20,
    color: "#0F172A",
    fontSize: 28,
    fontWeight: "700",
  },

  subtitle: {
    marginBottom: 30,
    color: "#475569",
    fontSize: 16,
    textAlign: "center",
  },

  loadingText: {
    marginTop: 10,
    color: "#475569",
    fontSize: 16,
  },

  errorText: {
    marginBottom: 20,
    color: "#B91C1C",
    fontSize: 14,
    textAlign: "center",
  },

  profileContainer: {
    width: "100%",
    alignItems: "center",
  },

  academySection: {
    width: "100%",
    maxWidth: 460,
    alignItems: "center",
    marginBottom: 20,
  },

  sectionTitle: {
    alignSelf: "flex-start",
    marginTop: 8,
    marginBottom: 4,
    color: "#0F172A",
    fontSize: 20,
    fontWeight: "700",
  },

  courseLoader: {
    marginTop: 12,
  },

  courseList: {
    width: "100%",
    maxHeight: 360,
    marginTop: 8,
  },

  courseListContent: {
    paddingBottom: 8,
  },

  emptyText: {
    marginTop: 14,
    color: "#475569",
    fontSize: 14,
    textAlign: "center",
  },

  avatar: {
    width: 100,
    height: 100,
    marginBottom: 20,
    borderRadius: 50,
  },

  welcomeText: {
    marginBottom: 8,
    color: "#0F172A",
    fontSize: 22,
    fontWeight: "600",
  },

  emailText: {
    marginBottom: 30,
    color: "#475569",
    fontSize: 16,
  },

  courseCard: {
    width: "100%",
    maxWidth: 420,
    marginVertical: 8,
    padding: 14,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },

  courseTitle: {
    color: "#0F172A",
    fontSize: 16,
    fontWeight: "600",
  },

  courseDescription: {
    marginTop: 6,
    color: "#475569",
    fontSize: 14,
  },

  loginContainer: {
    alignItems: "center",
  },

  buttonContainer: {
    width: 200,
    marginTop: 10,
  },
});
