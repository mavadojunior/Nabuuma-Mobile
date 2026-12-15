import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Button,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  AcademyApiClient,
  AcademyApiError,
  type AcademyLessonContent,
  type KnowledgeSnapshot,
  type KnowledgeUnit,
} from "../api/academy-client";

interface KnowledgeReaderProps {
  readonly createClient: () => AcademyApiClient;
  readonly onBack: () => void;
}

function renderContent(content: AcademyLessonContent) {
  if (content.blocks.length === 0) {
    return <Text style={styles.muted}>This knowledge unit has no readable content blocks.</Text>;
  }
  return content.blocks.map((block, index) => {
    if (block.type === "heading") return <Text key={index} style={block.level === 2 ? styles.heading : styles.subheading}>{block.text}</Text>;
    if (block.type === "paragraph") return <Text key={index} style={styles.paragraph}>{block.text}</Text>;
    if (block.type === "list") return (
      <View key={index} style={styles.list}>
        {block.items.map((item, itemIndex) => <Text key={itemIndex} style={styles.paragraph}>{(block.ordered ? String(itemIndex + 1) + ". " : "• ") + item}</Text>)}
      </View>
    );
    return (
      <View key={index} style={block.tone === "CAUTION" ? styles.caution : styles.callout}>
        {block.title ? <Text style={styles.calloutTitle}>{block.title}</Text> : null}
        <Text style={styles.paragraph}>{block.text}</Text>
      </View>
    );
  });
}

export function KnowledgeReader({ createClient, onBack }: KnowledgeReaderProps) {
  const [snapshot, setSnapshot] = useState<KnowledgeSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<KnowledgeUnit[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<KnowledgeUnit | null>(null);

  const loadCurrent = async () => {
    setLoading(true);
    setError(null);
    setSelectedUnit(null);
    setSearchResults(null);
    try {
      setSnapshot(await createClient().getCurrentKnowledgeSnapshot());
    } catch (requestError) {
      setError(requestError instanceof AcademyApiError ? requestError.message : "Knowledge could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCurrent();
  }, []);

  const runSearch = async () => {
    const term = searchText.trim();
    if (!term) {
      setSearchResults(null);
      setError(null);
      return;
    }
    setSearching(true);
    setError(null);
    setSelectedUnit(null);
    try {
      setSearchResults(await createClient().searchKnowledge(term));
    } catch (requestError) {
      setError(requestError instanceof AcademyApiError ? requestError.message : "Knowledge search failed. Try again.");
      setSearchResults(null);
    } finally {
      setSearching(false);
    }
  };

  const visibleUnits = searchResults ?? snapshot?.units ?? [];
  return (
    <View style={styles.container}>
      <View style={styles.backButton}><Button title="Back to Academy" color="#475569" onPress={onBack} /></View>
      <Text style={styles.title}>Knowledge</Text>
      <Text style={styles.muted}>Published Academy knowledge · authenticated learner access</Text>
      {selectedUnit ? (
        <View style={styles.unitPanel}>
          <View style={styles.backButton}><Button title="Back to knowledge list" color="#475569" onPress={() => setSelectedUnit(null)} /></View>
          <Text style={styles.unitTitle}>{selectedUnit.title}</Text>
          <Text style={styles.summary}>{selectedUnit.summary}</Text>
          <Text style={styles.meta}>{selectedUnit.learnerLevel} · {selectedUnit.language} · Version {selectedUnit.contentVersion}</Text>
          <Text style={styles.sectionHeading}>Learning objectives</Text>
          {selectedUnit.learningObjectives.map((objective, index) => <Text key={index} style={styles.paragraph}>• {objective}</Text>)}
          <Text style={styles.sectionHeading}>Study content</Text>
          {renderContent(selectedUnit.content)}
          <View style={styles.provenance}>
            <Text style={styles.calloutTitle}>Source provenance</Text>
            <Text style={styles.provenanceText}>{selectedUnit.source.sourceTitle} — {selectedUnit.source.sourceEdition} ({selectedUnit.source.sourceVersion})</Text>
            <Text style={styles.provenanceText}>{selectedUnit.source.chapterPath.join(" / ")} · {selectedUnit.source.sectionAnchor}</Text>
            <Text style={styles.provenanceHash}>Source SHA-256: {selectedUnit.source.sourceSha256}</Text>
            <Text style={styles.provenanceHash}>Excerpt SHA-256: {selectedUnit.source.excerptSha256}</Text>
          </View>
        </View>
      ) : (
        <>
          <View style={styles.searchPanel}>
            <TextInput accessibilityLabel="Search published knowledge" placeholder="Search published knowledge" placeholderTextColor="#64748B" value={searchText} onChangeText={setSearchText} onSubmitEditing={() => { void runSearch(); }} returnKeyType="search" maxLength={160} style={styles.searchInput} />
            <View style={styles.searchButton}><Button title={searching ? "Searching..." : "Search"} color="#0F766E" disabled={searching || loading || searchText.trim().length === 0} onPress={() => { void runSearch(); }} /></View>
            {searchResults !== null ? <View style={styles.clearButton}><Button title="Clear search" color="#475569" onPress={() => setSearchResults(null)} /></View> : null}
          </View>
          {loading || searching ? <View style={styles.statePanel}><ActivityIndicator size="large" color="#0F766E" /><Text style={styles.muted}>{searching ? "Searching published knowledge..." : "Loading current publication..."}</Text></View> : null}
          {error ? <View style={styles.statePanel}><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Button title="Try again" color="#0F766E" onPress={() => { void (searchText.trim() ? runSearch() : loadCurrent()); }} /></View> : null}
          {!loading && !error && searchResults === null && snapshot === null ? <View style={styles.statePanel}><Text style={styles.sectionHeading}>No published knowledge yet</Text><Text style={styles.muted}>The Academy has not activated a learner knowledge snapshot for this organisation.</Text><Button title="Refresh" color="#0F766E" onPress={() => { void loadCurrent(); }} /></View> : null}
          {!loading && !error && searchResults === null && snapshot && snapshot.units.length === 0 ? <View style={styles.statePanel}><Text style={styles.sectionHeading}>This publication is empty</Text><Text style={styles.muted}>No learner-visible knowledge units are included in the current snapshot.</Text></View> : null}
          {!loading && !error && searchResults !== null && searchResults.length === 0 ? <View style={styles.statePanel}><Text style={styles.sectionHeading}>No results found</Text><Text style={styles.muted}>Try another term or clear your search to browse the publication.</Text></View> : null}
          {!loading && !error && visibleUnits.length > 0 ? (
            <View style={styles.unitList}>
              <Text style={styles.sectionHeading}>{searchResults === null ? "Browse current publication" : "Search results"}</Text>
              {visibleUnits.map((unit) => (
                <View key={unit.contentId + "@" + unit.contentVersion} style={styles.unitCard}>
                  <Text style={styles.unitTitle}>{unit.title}</Text>
                  <Text style={styles.summary}>{unit.summary}</Text>
                  <Text style={styles.meta}>{unit.learnerLevel} · {unit.language} · {unit.taxonomy.join(" / ")}</Text>
                  <View style={styles.openButton}><Button title="Open knowledge" color="#0F766E" onPress={() => setSelectedUnit(unit)} /></View>
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", alignItems: "stretch", marginBottom: 24 },
  backButton: { width: "100%", maxWidth: 320, alignSelf: "center", marginTop: 8 },
  title: { marginTop: 12, color: "#0F172A", fontSize: 24, fontWeight: "700" },
  muted: { marginTop: 6, color: "#64748B", fontSize: 13, lineHeight: 19 },
  error: { color: "#B91C1C", fontSize: 14, lineHeight: 20, marginBottom: 12 },
  searchPanel: { marginTop: 16, padding: 14, borderRadius: 12, backgroundColor: "#FFFFFF" },
  searchInput: { minHeight: 46, paddingHorizontal: 12, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 8, color: "#0F172A", fontSize: 15 },
  searchButton: { marginTop: 10 },
  clearButton: { marginTop: 6 },
  statePanel: { marginTop: 16, padding: 16, borderRadius: 12, backgroundColor: "#FFFFFF", alignItems: "center" },
  unitList: { marginTop: 16 },
  unitCard: { marginTop: 10, padding: 16, borderRadius: 12, backgroundColor: "#FFFFFF" },
  unitPanel: { marginTop: 8, padding: 16, borderRadius: 12, backgroundColor: "#FFFFFF" },
  unitTitle: { marginTop: 8, color: "#0F172A", fontSize: 18, fontWeight: "700" },
  summary: { marginTop: 6, color: "#475569", fontSize: 14, lineHeight: 20 },
  meta: { marginTop: 8, color: "#64748B", fontSize: 12 },
  openButton: { marginTop: 10 },
  sectionHeading: { marginTop: 14, marginBottom: 6, color: "#0F172A", fontSize: 16, fontWeight: "700" },
  heading: { marginTop: 12, marginBottom: 6, color: "#0F172A", fontSize: 18, fontWeight: "700" },
  subheading: { marginTop: 10, marginBottom: 5, color: "#1E293B", fontSize: 16, fontWeight: "600" },
  paragraph: { marginTop: 7, color: "#334155", fontSize: 14, lineHeight: 21 },
  list: { marginTop: 4, marginLeft: 8 },
  callout: { marginTop: 12, padding: 12, borderLeftWidth: 3, borderLeftColor: "#0F766E", backgroundColor: "#F1F5F9" },
  caution: { marginTop: 12, padding: 12, borderLeftWidth: 3, borderLeftColor: "#B45309", backgroundColor: "#FFFBEB" },
  calloutTitle: { color: "#0F172A", fontSize: 14, fontWeight: "700" },
  provenance: { marginTop: 20, padding: 12, borderRadius: 8, backgroundColor: "#F1F5F9" },
  provenanceText: { marginTop: 5, color: "#334155", fontSize: 12, lineHeight: 18 },
  provenanceHash: { marginTop: 5, color: "#64748B", fontSize: 10 },
});
