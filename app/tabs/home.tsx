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
} from "react-native";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { InfoModal } from "../../components/modal";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../../db/firebase";

interface UserData {
  fullName: string;
  email: string;
  createdAt: string;
  uid: string;
}

export default function Homescreen() {
  const [showInfo, setShowInfo] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const fontsLoaded = useLoadFonts();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("🔄 Auth state changed in HomeScreen:", user?.email || "null");
      
      if (user) {
        setUser(user);
        try {
          // Fetch additional user data from Firestore
          const userDocRef = doc(db, "users", user.uid);
          const userDoc = await getDoc(userDocRef);
          
          if (userDoc.exists()) {
            const data = userDoc.data() as UserData;
            setUserData(data);
            console.log("✅ User data loaded:", data.fullName);
          } else {
            console.log("⚠️ No user document found in Firestore");
            // Fallback to auth data
            setUserData({
              fullName: user.displayName || "User",
              email: user.email || "",
              createdAt: user.metadata.creationTime || "",
              uid: user.uid
            });
          }
        } catch (error) {
          console.error("❌ Error fetching user data:", error);
          // Fallback to auth data
          setUserData({
            fullName: user.displayName || "User",
            email: user.email || "",
            createdAt: user.metadata.creationTime || "",
            uid: user.uid
          });
        }
      } else {
        setUser(null);
        setUserData(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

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

  // Get user's first name for greeting
  const getFirstName = () => {
    if (userData?.fullName) {
      return userData.fullName.split(' ')[0];
    }
    return "User";
  };

  // Get user initials for profile picture
  const getUserInitials = () => {
    if (userData?.fullName) {
      const names = userData.fullName.split(' ');
      if (names.length >= 2) {
        return (names[0][0] + names[1][0]).toUpperCase();
      }
      return names[0][0].toUpperCase();
    }
    return "U";
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.pointsNumber}>Hey,</Text>
          <Text style={styles.grabText}>{userData?.fullName || "Loading..."}</Text>
          <Text style={styles.emailText}>{userData?.email}</Text>
        </View>
        <View style={styles.profilePic}>
          <Text style={styles.profileInitials}>{getUserInitials()}</Text>
        </View>
      </View>

      <ScrollView 
        style={styles.content} 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* User Info Card */}
        <View style={styles.section}>
          <View style={styles.userInfoCard}>
            <View style={styles.userInfoLeft}>
              <Text style={styles.welcomeBackText}>Welcome back, {getFirstName()}!</Text>
              <Text style={styles.memberSinceText}>
                Member since {userData?.createdAt ? 
                  new Date(userData.createdAt).toLocaleDateString('en-US', { 
                    month: 'long', 
                    year: 'numeric' 
                  }) : 
                  'recently'
                }
              </Text>
            </View>
            <View style={styles.userInfoRight}>
              <Text style={styles.userInfoIcon}>👋</Text>
            </View>
          </View>
        </View>

        {/* Assessment Tools Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Assessment Tools</Text>
          </View>

          <View style={styles.progressContainer}>
            <View style={styles.progressCard}>
              <Text style={styles.cardTitle}>Answer Sheet Scanner</Text>
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: "85%" }]} />
              </View>
              <View style={styles.statusBadge}>
                <Text style={styles.statusText}>📄 Active</Text>
              </View>
            </View>

            <View style={styles.progressCard}>
              <Text style={styles.cardTitle}>Excel Auto Entry</Text>
              <View style={styles.progressBar}>
                <View style={[styles.progressFill, { width: "92%" }]} />
              </View>
              <View style={styles.statusBadge}>
                <Text style={styles.statusText}>📊 Synced</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Quick Actions Section */}
        <View style={styles.section}>
          <View style={styles.foxyCard}>
            <View style={styles.foxyLeft}>
              <Text style={styles.questionText}>Generate Question Paper</Text>
              <TouchableOpacity style={styles.askButton} onPress={() => setShowInfo(true)}>
                <Text style={styles.askButtonText}>Create Test</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.foxyRight}>
              <Text style={{ fontSize: 40 }}>📝</Text>
            </View>
          </View>
        </View>

        {/* Assessment Types Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Assessment Types</Text>
          </View>

          <View style={styles.subjectsContainer}>
            <View style={styles.subjectCard}>
              <Text style={styles.subjectIcon}>📋</Text>
              <Text style={styles.subjectTitle}>Periodic Test</Text>
              <Text style={styles.subjectSubtitle}>30 Marks</Text>
            </View>

            <View style={styles.subjectCard}>
              <Text style={styles.subjectIcon}>📚</Text>
              <Text style={styles.subjectTitle}>Final Paper</Text>
              <Text style={styles.subjectSubtitle}>70 Marks</Text>
            </View>
          </View>

          <View style={styles.subjectsContainer}>
            <View style={styles.subjectCard}>
              <Text style={styles.subjectIcon}>🔬</Text>
              <Text style={styles.subjectTitle}>Lab Manual</Text>
              <Text style={styles.subjectSubtitle}>Marks Entry</Text>
            </View>

            <View style={styles.subjectCard}>
              <Text style={styles.subjectIcon}>📈</Text>
              <Text style={styles.subjectTitle}>Progress Graph</Text>
              <Text style={styles.subjectSubtitle}>Analytics</Text>
            </View>
          </View>
        </View>

        {/* Difficulty Levels Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Question Difficulty</Text>
          </View>

          <View style={styles.difficultyContainer}>
            <View style={[styles.difficultyCard, { backgroundColor: "#E8F5E8" }]}>
              <Text style={styles.difficultyIcon}>🟢</Text>
              <Text style={styles.difficultyTitle}>Low Level</Text>
              <Text style={styles.difficultyDesc}>Basic concepts</Text>
            </View>

            <View style={[styles.difficultyCard, { backgroundColor: "#FFF4E6" }]}>
              <Text style={styles.difficultyIcon}>🟡</Text>
              <Text style={styles.difficultyTitle}>Moderate</Text>
              <Text style={styles.difficultyDesc}>Applied knowledge</Text>
            </View>

            <View style={[styles.difficultyCard, { backgroundColor: "#FFE6E6" }]}>
              <Text style={styles.difficultyIcon}>🔴</Text>
              <Text style={styles.difficultyTitle}>Hard Level</Text>
              <Text style={styles.difficultyDesc}>Advanced problems</Text>
            </View>
          </View>

          <InfoModal
            visible={showInfo}
            onClose={() => setShowInfo(false)}
            title="Test Created!"
            message="Your question paper has been generated successfully."
            buttonText="Continue"
          />
        </View>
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
    paddingBottom: 100,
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
  profilePic: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#FF6B47",
    justifyContent: "center",
    alignItems: "center",
  },
  profileInitials: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  content: {
    flex: 1,
  },
  section: {
    marginBottom: 28,
    paddingHorizontal: 20,
    marginTop: 10,

  },
  userInfoCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  userInfoLeft: {
    flex: 1,
  },
  welcomeBackText: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  memberSinceText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  userInfoRight: {
    width: 60,
    height: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  userInfoIcon: {
    fontSize: 40,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  progressContainer: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  progressCard: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 12,
  },
  progressBar: {
    height: 6,
    backgroundColor: "#E5E7EB",
    borderRadius: 3,
    marginBottom: 10,
  },
  progressFill: {
    height: 6,
    backgroundColor: "#FF6B47",
    borderRadius: 3,
  },
  timeLeft: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 12,
  },
  statusBadge: {
    alignSelf: "flex-start",
  },
  statusText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#000",
  },
  foxyCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  foxyLeft: {
    flex: 1,
  },
  questionText: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 12,
  },
  askButton: {
    backgroundColor: "#000",
    paddingHorizontal: 20,
    paddingVertical: 10,
    maxWidth: 130,
    borderRadius: 25,
  },
  askButtonText: {
    color: "#F6EFEF",
    fontSize: 14,
    fontFamily: "IBM-Regular",
  },
  foxyRight: {
    width: 60,
    height: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  subjectsContainer: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 12,
  },
  subjectCard: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    paddingVertical: 20,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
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
  subjectSubtitle: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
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
});
