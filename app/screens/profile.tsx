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
              {/* <TouchableOpacity style={styles.editButton}>
                <Text style={styles.editButtonText}>Edit</Text>
              </TouchableOpacity> */}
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
  editButton: {
    backgroundColor: "#000",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 15,
  },
  editButtonText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#FFFFFF",
  },
  verifiedBadge: {
    backgroundColor: "#E8F5E8",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  verifiedText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#000",
  },
  professionalContainer: {
    flexDirection: "row",
    gap: 12,
  },
  professionalCard: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  professionalIcon: {
    fontSize: 28,
    marginBottom: 8,
  },
  professionalTitle: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  professionalValue: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    marginBottom: 12,
  },
  updateButton: {
    backgroundColor: "#000",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 15,
  },
  updateButtonText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#FFFFFF",
  },
  statsContainer: {
    flexDirection: "row",
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    paddingVertical: 20,
    alignItems: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  statNumber: {
    fontSize: 28,
    fontFamily: "IBM-Bold",
    color: "#FF6B47",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
  },
  settingsContainer: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
    overflow: "hidden",
  },
  settingItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#0000001a",
  },
  settingLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  settingIcon: {
    fontSize: 18,
    marginRight: 12,
  },
  settingTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
  },
  settingArrow: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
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
  //  backButton: {
  //   position: "absolute",
  //   left: 0,
  //   top: 20,
  //   zIndex: 1,
  // },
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