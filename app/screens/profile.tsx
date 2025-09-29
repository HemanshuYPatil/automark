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
  Linking,
} from "react-native";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { onAuthStateChanged, User, signOut } from "firebase/auth";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { auth, db } from "../../db/firebase";
import { router } from "expo-router";
import { Octicons } from "@expo/vector-icons";

interface UserData {
  fullName: string;
  email: string;
  createdAt: string;
  uid: string;
  phoneNumber?: string;
  institution?: string;
  subject?: string;
}

export default function ProfileScreen({ navigation }: any) {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const fontsLoaded = useLoadFonts();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("🔄 Auth state changed in ProfileScreen:", user?.email || "null");
      
      if (user) {
        setUser(user);
        try {
          const userDocRef = doc(db, "users", user.uid);
          const userDoc = await getDoc(userDocRef);
          
          if (userDoc.exists()) {
            const data = userDoc.data() as UserData;
            setUserData(data);
            console.log("✅ User data loaded:", data.fullName);
          } else {
            console.log("⚠️ No user document found in Firestore");
            setUserData({
              fullName: user.displayName || "User",
              email: user.email || "",
              createdAt: user.metadata.creationTime || "",
              uid: user.uid
            });
          }
        } catch (error) {
          console.error("❌ Error fetching user data:", error);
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

  const handleSignOut = () => {
    Alert.alert(
      "Sign Out",
      "Are you sure you want to sign out?",
      [
        {
          text: "Cancel",
          style: "cancel"
        },
        {
          text: "Sign Out",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut(auth);
              console.log("✅ User signed out successfully");
              router.replace("auth/login");
            } catch (error) {
              console.error("❌ Error signing out:", error);
              Alert.alert("Error", "Failed to sign out. Please try again.");
            }
          }
        }
      ]
    );
  };

  const handleEmailDeveloper = (name: string) => {
    Alert.alert(
      "Contact Developer",
      `Send an email to ${name}?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Send Email",
          onPress: () => {
            const email = "support@answersheet.app"; // You can customize this
            Linking.openURL(`mailto:${email}?subject=Regarding Answer Sheet App&body=Hello ${name},`);
          }
        }
      ]
    );
  };

  if (!fontsLoaded || loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#000" />
          <Text style={styles.loadingText}>Loading Profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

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

  const getJoinDate = () => {
    if (userData?.createdAt) {
      return new Date(userData.createdAt).toLocaleDateString('en-US', { 
        day: 'numeric',
        month: 'long', 
        year: 'numeric' 
      });
    }
    return 'Recently';
  };

  const developers = [
    { name: "Ghotekar Hrudyeshvar Laxman", role: "Lead Developer" },
    { name: "Ghule Adity Annasaheb", role: "Frontend Developer" },
    { name: "Dixit Sanskruti Audumbar", role: "UI/UX Designer" },
    { name: "Borade Shreya Santosh", role: "Backend Developer" }
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
       <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
              <View style={styles.backButtonCircle}>
                <Octicons name="arrow-left" size={20} color="#000" />
              </View>
            </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView 
        style={styles.content} 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Profile Card */}
        <View style={styles.section}>
          <View style={styles.profileCard}>
            <View style={styles.profilePicLarge}>
              <Text style={styles.profileInitialsLarge}>{getUserInitials()}</Text>
            </View>
            <Text style={styles.profileName}>{userData?.fullName || "Loading..."}</Text>
            <Text style={styles.profileEmail}>{userData?.email}</Text>
            <View style={styles.joinedBadge}>
              <Text style={styles.joinedText}>Joined {getJoinDate()}</Text>
            </View>
          </View>
        </View>

        {/* Account Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Account Information</Text>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>👤</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Full Name</Text>
                  <Text style={styles.infoValue}>{userData?.fullName || "Not set"}</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>📧</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Email Address</Text>
                  <Text style={styles.infoValue}>{userData?.email || "Not set"}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* App Version
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>App Information</Text>
          </View>

          <View style={styles.versionCard}>
            <View style={styles.versionHeader}>
              <View style={styles.appIconContainer}>
                <Text style={styles.appIcon}>📊</Text>
              </View>
              <View style={styles.versionInfo}>
                <Text style={styles.versionNumber}>Version 1.0.0</Text>
                <Text style={styles.buildInfo}>Build 2025.09.29</Text>
              </View>
            </View>
            
           
          </View>
        </View> */}

        {/* About & Developers */}
        <View style={styles.section}>
          {/* <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>About & Development Team</Text>
          </View>

          <View style={styles.aboutCard}>
            <View style={styles.aboutHeader}>
              <Text style={styles.aboutIcon}>🎓</Text>
              <Text style={styles.aboutTitle}>Academic Project</Text>
            </View>
            <Text style={styles.aboutDescription}>
              This Answer Sheet Processing App was developed as an academic project to automate 
              the evaluation and data extraction process from answer sheets using AI and cloud storage.
            </Text>
          </View> */}

          {/* Developers Section */}
          <View style={styles.developersSection}>
            <Text style={styles.developersTitle}>Developed By</Text>
            
            {developers.map((developer, index) => (
              <TouchableOpacity
                key={index}
                style={styles.developerCard}
                // onPress={() => handleEmailDeveloper(developer.name)}
                activeOpacity={0.7}
              >
                <View style={styles.developerLeft}>
                  <View style={styles.developerAvatar}>
                    <Text style={styles.developerInitials}>
                      {developer.name.split(' ').map(n => n[0]).join('').substring(0, 2)}
                    </Text>
                  </View>
                  <View style={styles.developerInfo}>
                    <Text style={styles.developerName}>{developer.name}</Text>
                    {/* <Text style={styles.developerRole}>{developer.role}</Text> */}
                  </View>
                </View>
                {/* <View style={styles.developerRight}>
                  <Octicons name="mail" size={18} color="#4A90E2" />
                </View> */}
              </TouchableOpacity>
            ))}
          </View>

          {/* Project Info */}
          {/* <View style={styles.projectCard}>
            <View style={styles.projectHeader}>
              <Text style={styles.projectIcon}>🏫</Text>
              <View style={styles.projectInfo}>
                <Text style={styles.projectTitle}>Project Information</Text>
                <Text style={styles.projectSubtitle}>Academic Development Project</Text>
              </View>
            </View>
            
            <View style={styles.projectDetails}>
              <View style={styles.projectDetailRow}>
                <Text style={styles.projectDetailLabel}>Technologies Used</Text>
                <Text style={styles.projectDetailValue}>React Native, Expo, Firebase, OpenRouter AI</Text>
              </View>
              <View style={styles.projectDetailRow}>
                <Text style={styles.projectDetailLabel}>Features</Text>
                <Text style={styles.projectDetailValue}>AI-powered OCR, Cloud Storage, Excel Export</Text>
              </View>
              <View style={styles.projectDetailRow}>
                <Text style={styles.projectDetailLabel}>Development Period</Text>
                <Text style={styles.projectDetailValue}>August - September 2025</Text>
              </View>
            </View>
          </View> */}
        </View>

        {/* Sign Out */}
        <View style={styles.section}>
          <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
            <Text style={styles.signOutButtonText}>Sign Out</Text>
          </TouchableOpacity>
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F6EFEF",
    justifyContent: "center",
    alignItems: "center",
  },
  backButtonText: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  headerRight: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  section: {
    marginBottom: 28,
    paddingHorizontal: 20,
  },
  profileCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  profilePicLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FF6B47",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  profileInitialsLarge: {
    fontSize: 28,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  profileName: {
    fontSize: 24,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 12,
  },
  joinedBadge: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 15,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  joinedText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#000",
  },
  sectionHeader: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  infoCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  infoLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  infoIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
  },
  // Version Card Styles
  versionCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 15,
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  versionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  appIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 12,
    backgroundColor: "#4A90E2",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  appIcon: {
    fontSize: 24,
  },
  versionInfo: {
    flex: 1,
  },
  appName: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 2,
  },
  versionNumber: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#4A90E2",
    marginBottom: 2,
  },
  buildInfo: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  versionDetails: {
    borderTopWidth: 1,
    borderTopColor: "#0000001a",
    paddingTop: 16,
  },
  versionDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  versionDetailLabel: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  versionDetailValue: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    textAlign: "right",
    flex: 1,
    marginLeft: 16,
  },
  // About Card Styles
  aboutCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  aboutHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  aboutIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  aboutTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  aboutDescription: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    lineHeight: 20,
  },
  // Developers Section
  developersSection: {
    marginBottom: 16,
  },
  developersTitle: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 12,
  },
  developerCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000001a",
    borderWidth: 1,
  
  },
  developerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  developerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#4A90E2",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  developerInitials: {
    fontSize: 14,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  developerInfo: {
    flex: 1,
  },
  developerName: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  developerRole: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  developerRight: {
    padding: 8,
  },
  // Project Card Styles
  projectCard: {
    backgroundColor: "#E8F5E8",
    borderRadius: 16,
    padding: 20,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  projectHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  projectIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  projectInfo: {
    flex: 1,
  },
  projectTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 2,
  },
  projectSubtitle: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  projectDetails: {
    borderTopWidth: 1,
    borderTopColor: "#0000001a",
    paddingTop: 16,
  },
  projectDetailRow: {
    marginBottom: 12,
  },
  projectDetailLabel: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 4,
  },
  projectDetailValue: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    lineHeight: 18,
  },
  signOutButton: {
    backgroundColor: "#FF6B47",
    paddingVertical: 16,
    borderRadius: 25,
    alignItems: "center",
  },
  signOutButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  backButtonCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F6EFEF",
    borderColor: "#0000002b",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
});
