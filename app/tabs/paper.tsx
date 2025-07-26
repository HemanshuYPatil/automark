import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  SafeAreaView,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { InfoModal } from "../../components/modal";

export default function PapersScreen() {
  const [showInfo, setShowInfo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState("moderate");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const fontsLoaded = useLoadFonts();

  // Simulate paper generation progress
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isGenerating && generationProgress < 100) {
      interval = setInterval(() => {
        setGenerationProgress(prev => {
          if (prev >= 100) {
            setIsGenerating(false);
            setShowInfo(true);
            return 100;
          }
          return prev + 3;
        });
      }, 150);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isGenerating, generationProgress]);

  const handleGeneratePaper = () => {
    if (!selectedSubject) {
      Alert.alert("Selection Required", "Please select a subject to generate paper");
      return;
    }
    setIsGenerating(true);
    setGenerationProgress(0);
  };

  const handleSubjectSelect = (subject: string) => {
    setSelectedSubject(subject);
  };

  const handleDifficultySelect = (difficulty: string) => {
    setSelectedDifficulty(difficulty);
  };

  if (!fontsLoaded || loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#000" />
          <Text style={styles.loadingText}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const subjects = [
    { id: "math", name: "Mathematics", icon: "📐", chapters: 12 },
    { id: "science", name: "Science", icon: "🔬", chapters: 15 },
    { id: "english", name: "English", icon: "📚", chapters: 8 },
    { id: "history", name: "History", icon: "🏛️", chapters: 10 },
  ];

  const difficulties = [
    { id: "easy", name: "Easy", icon: "🟢", desc: "Basic concepts", color: "#E8F5E8" },
    { id: "moderate", name: "Moderate", icon: "🟡", desc: "Applied knowledge", color: "#FFF4E6" },
    { id: "hard", name: "Hard", icon: "🔴", desc: "Advanced problems", color: "#FFE6E6" },
  ];

  const recentPapers = [
    { subject: "Mathematics", class: "10A", date: "Today", questions: 25, status: "Ready" },
    { subject: "Science", class: "9B", date: "Yesterday", questions: 30, status: "Draft" },
    { subject: "English", class: "10B", date: "2 days ago", questions: 20, status: "Ready" },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.pointsNumber}>Papers</Text>
          <Text style={styles.grabText}>Question Generator</Text>
          
        </View>
       
      </View>

      <ScrollView 
        style={styles.content} 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Generation Status Card */}
        <View style={styles.section}>
          <View style={styles.statusCard}>
            <View style={styles.statusLeft}>
              <Text style={styles.statusTitle}>
                {isGenerating ? "Generating Paper..." : "Paper Generator Ready"}
              </Text>
              <Text style={styles.statusDesc}>
                {isGenerating 
                  ? `Creating questions... ${generationProgress}%` 
                  : "Select subject and difficulty to begin"
                }
              </Text>
              {isGenerating && (
                <View style={styles.progressBarContainer}>
                  <View style={styles.progressBar}>
                    <View style={[styles.progressFill, { width: `${generationProgress}%` }]} />
                  </View>
                </View>
              )}
            </View>
            <View style={styles.statusRight}>
              <Text style={styles.statusIcon}>
                {isGenerating ? "⚡" : "📋"}
              </Text>
            </View>
          </View>
        </View>

        {/* Subject Selection */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Select Subject</Text>
          </View>

          <View style={styles.subjectsGrid}>
            {subjects.map((subject) => (
              <TouchableOpacity
                key={subject.id}
                style={[
                  styles.subjectCard,
                  selectedSubject === subject.id && styles.subjectCardSelected
                ]}
                onPress={() => handleSubjectSelect(subject.id)}
                disabled={isGenerating}
              >
                <Text style={styles.subjectIcon}>{subject.icon}</Text>
                <Text style={styles.subjectTitle}>{subject.name}</Text>
                <Text style={styles.subjectChapters}>{subject.chapters} chapters</Text>
                {selectedSubject === subject.id && (
                  <View style={styles.selectedBadge}>
                    <Text style={styles.selectedBadgeText}>✓</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Difficulty Level */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Difficulty Level</Text>
          </View>

          <View style={styles.difficultyContainer}>
            {difficulties.map((difficulty) => (
              <TouchableOpacity
                key={difficulty.id}
                style={[
                  styles.difficultyCard,
                  { backgroundColor: difficulty.color },
                  selectedDifficulty === difficulty.id && styles.difficultyCardSelected
                ]}
                onPress={() => handleDifficultySelect(difficulty.id)}
                disabled={isGenerating}
              >
                <Text style={styles.difficultyIcon}>{difficulty.icon}</Text>
                <Text style={styles.difficultyTitle}>{difficulty.name}</Text>
                <Text style={styles.difficultyDesc}>{difficulty.desc}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Paper Configuration */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Paper Configuration</Text>
          </View>

          <View style={styles.configContainer}>
            <View style={styles.configCard}>
              <View style={styles.configLeft}>
                <Text style={styles.configIcon}>⏱️</Text>
                <View style={styles.configInfo}>
                  <Text style={styles.configTitle}>Duration</Text>
                  <Text style={styles.configValue}>3 Hours</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.configButton}>
                <Text style={styles.configButtonText}>Change</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.configCard}>
              <View style={styles.configLeft}>
                <Text style={styles.configIcon}>📊</Text>
                <View style={styles.configInfo}>
                  <Text style={styles.configTitle}>Total Marks</Text>
                  <Text style={styles.configValue}>100 Marks</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.configButton}>
                <Text style={styles.configButtonText}>Change</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.configCard}>
              <View style={styles.configLeft}>
                <Text style={styles.configIcon}>❓</Text>
                <View style={styles.configInfo}>
                  <Text style={styles.configTitle}>Question Count</Text>
                  <Text style={styles.configValue}>25 Questions</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.configButton}>
                <Text style={styles.configButtonText}>Change</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Recent Papers */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Papers</Text>
            <TouchableOpacity>
              <Text style={styles.viewAllText}>View All</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.recentContainer}>
            {recentPapers.map((paper, index) => (
              <View key={index} style={styles.recentCard}>
                <View style={styles.recentLeft}>
                  <Text style={styles.recentTitle}>{paper.subject} - Class {paper.class}</Text>
                  <Text style={styles.recentTime}>{paper.date}</Text>
                  <Text style={styles.recentQuestions}>{paper.questions} questions</Text>
                </View>
                <View style={styles.recentRight}>
                  <View style={[
                    styles.recentBadge, 
                    paper.status === "Ready" ? styles.readyBadge : styles.draftBadge
                  ]}>
                    <Text style={styles.recentBadgeText}>
                      {paper.status === "Ready" ? "✅" : "📝"} {paper.status}
                    </Text>
                  </View>
                  <TouchableOpacity style={styles.recentAction}>
                    <Text style={styles.recentActionText}>•••</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* Paper Templates */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Quick Templates</Text>
          </View>

          <View style={styles.templatesContainer}>
            <TouchableOpacity style={styles.templateCard}>
              <Text style={styles.templateIcon}>⚡</Text>
              <Text style={styles.templateTitle}>Quick Test</Text>
              <Text style={styles.templateDesc}>15 mins • 10 questions</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.templateCard}>
              <Text style={styles.templateIcon}>📋</Text>
              <Text style={styles.templateTitle}>Class Test</Text>
              <Text style={styles.templateDesc}>1 hour • 20 questions</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.templateCard}>
              <Text style={styles.templateIcon}>🎓</Text>
              <Text style={styles.templateTitle}>Final Exam</Text>
              <Text style={styles.templateDesc}>3 hours • 50 questions</Text>
            </TouchableOpacity>
          </View>
        </View>

        <InfoModal
          visible={showInfo}
          onClose={() => setShowInfo(false)}
          title="Paper Generated!"
          message="Your question paper has been created successfully and is ready for download."
          buttonText="Download Paper"
        />
      </ScrollView>

    
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  scrollContent: {
    paddingBottom: 120,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  headerLeft: {
    flex: 1,
  },
  pointsNumber: {
    fontSize: 40,
    fontFamily: "IBM-Bold",
    color: "#000",
    lineHeight: 42,
  },
  grabText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginTop: 4,
  },
  emailText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginTop: 2,
  },
  actionButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#FF6B47",
    justifyContent: "center",
    alignItems: "center",
  },
  actionIcon: {
    fontSize: 20,
  },
  content: {
    flex: 1,
  },
  section: {
    marginBottom: 28,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  statusCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  statusLeft: {
    flex: 1,
  },
  statusTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  statusDesc: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 8,
  },
  progressBarContainer: {
    marginTop: 8,
  },
  progressBar: {
    height: 6,
    backgroundColor: "#E5E7EB",
    borderRadius: 3,
  },
  progressFill: {
    height: 6,
    backgroundColor: "#FF6B47",
    borderRadius: 3,
  },
  statusRight: {
    width: 60,
    height: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  statusIcon: {
    fontSize: 40,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  viewAllText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#FF6B47",
  },
  subjectsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  subjectCard: {
    width: "47%",
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    paddingVertical: 20,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
    position: "relative",
  },
  subjectCardSelected: {
    borderColor: "#FF6B47",
    backgroundColor: "#FFF4F0",
  },
  subjectIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  subjectTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  subjectChapters: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  selectedBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    backgroundColor: "#FF6B47",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  selectedBadgeText: {
    fontSize: 12,
    color: "#FFFFFF",
    fontFamily: "IBM-Bold",
  },
  difficultyContainer: {
    flexDirection: "row",
    gap: 8,
  },
  difficultyCard: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  difficultyCardSelected: {
    borderColor: "#FF6B47",
    borderWidth: 2,
  },
  difficultyIcon: {
    fontSize: 24,
    marginBottom: 6,
  },
  difficultyTitle: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
    textAlign: "center",
  },
  difficultyDesc: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
  },
  configContainer: {
    gap: 12,
  },
  configCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  configLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  configIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  configInfo: {
    flex: 1,
  },
  configTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  configValue: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  configButton: {
    backgroundColor: "#FF6B47",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  configButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "IBM-Medium",
  },
  recentContainer: {
    gap: 12,
  },
  recentCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  recentLeft: {
    flex: 1,
  },
  recentTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  recentTime: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 2,
  },
  recentQuestions: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  recentRight: {
    alignItems: "flex-end",
    gap: 8,
  },
  recentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  readyBadge: {
    backgroundColor: "#E8F5E8",
  },
  draftBadge: {
    backgroundColor: "#FFF4E6",
  },
  recentBadgeText: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#000",
  },
  recentAction: {
    padding: 4,
  },
  recentActionText: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#666",
  },
  templatesContainer: {
    flexDirection: "row",
    gap: 8,
  },
  templateCard: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  templateIcon: {
    fontSize: 24,
    marginBottom: 6,
  },
  templateTitle: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
    textAlign: "center",
  },
  templateDesc: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
  },
  floatingBottomBar: {
    position: "absolute",
    bottom: 34,
    left: 20,
    right: 20,
    backgroundColor: "#FFFFFF",
    borderRadius: 25,
    paddingVertical: 12,
    paddingHorizontal: 20,
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 8,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  generateButton: {
    backgroundColor: "#000",
    borderRadius: 20,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  generateButtonDisabled: {
    backgroundColor: "#666",
  },
  generateButtonIcon: {
    fontSize: 20,
  },
  generateButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "IBM-Medium",
  },
});