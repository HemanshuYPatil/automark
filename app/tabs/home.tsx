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
  FlatList,
  Alert,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { InfoModal } from "../../components/modal";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../../db/firebase";
import { router } from "expo-router";

// Firebase Storage imports
import {
  getStorage,
  ref,
  listAll,
  getMetadata,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";

interface UserData {
  fullName: string;
  email: string;
  createdAt: string;
  uid: string;
  userType?: string;
}

interface FirebaseExcelFile {
  name: string;
  downloadURL: string;
  size: number;
  timeCreated: string;
  fullPath: string;
  ref: any; // Firebase storage reference for operations
}

export default function Homescreen() {
  const [showInfo, setShowInfo] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [excelFiles, setExcelFiles] = useState<FirebaseExcelFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const fontsLoaded = useLoadFonts();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log(
        "🔄 Auth state changed in HomeScreen:",
        user?.email || "null"
      );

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
              uid: user.uid,
            });
          }
        } catch (error) {
          console.error("❌ Error fetching user data:", error);
          setUserData({
            fullName: user.displayName || "User",
            email: user.email || "",
            createdAt: user.metadata.creationTime || "",
            uid: user.uid,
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

  // Load Excel files from Firebase Storage
  useEffect(() => {
    if (!loading && user) {
      loadFirebaseExcelFiles();
    }
  }, [loading, user]);

  const loadFirebaseExcelFiles = async () => {
    try {
      setLoadingFiles(true);
      console.log("🔄 Loading Excel files from Firebase Storage...");

      const storage = getStorage();
      const excelFilesRef = ref(storage, "excel-files/");

      const listResult = await listAll(excelFilesRef);
      console.log(`📁 Found ${listResult.items.length} files in Firebase Storage`);

      const fileDetails: FirebaseExcelFile[] = [];

      // Get metadata and download URLs for each file
      for (const itemRef of listResult.items) {
        try {
          // Only process .xlsx files
          if (itemRef.name.endsWith(".xlsx")) {
            const [metadata, downloadURL] = await Promise.all([
              getMetadata(itemRef),
              getDownloadURL(itemRef),
            ]);

            fileDetails.push({
              name: itemRef.name,
              downloadURL,
              size: metadata.size,
              timeCreated: metadata.timeCreated,
              fullPath: itemRef.fullPath,
              ref: itemRef, // Store reference for operations like delete
            });
          }
        } catch (error) {
          console.error(`❌ Error getting info for file ${itemRef.name}:`, error);
        }
      }

      // Sort by creation time (newest first)
      fileDetails.sort(
        (a, b) =>
          new Date(b.timeCreated).getTime() - new Date(a.timeCreated).getTime()
      );

      setExcelFiles(fileDetails);
      console.log(`✅ Loaded ${fileDetails.length} Excel files from Firebase`);
    } catch (error) {
      console.error("❌ Error loading Excel files from Firebase:", error);
      Alert.alert(
        "Error",
        "Failed to load files from Firebase Storage. Please check your internet connection."
      );
    } finally {
      setLoadingFiles(false);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleFilePress = (file: FirebaseExcelFile) => {
    // Navigate to Firebase Excel viewer with download URL
    router.push({
      pathname: "/screens/ExcelViewer",
      params: {
        downloadURL: file.downloadURL,
        fileName: file.name,
        fileSize: file.size.toString(),
        timeCreated: file.timeCreated,
      },
    });
  };

  const handleDeleteFile = (file: FirebaseExcelFile) => {
    Alert.alert(
      "Delete File",
      `Are you sure you want to delete "${file.name}" from Firebase Storage?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              console.log(`🗑️ Deleting ${file.name} from Firebase...`);
              
              // Delete from Firebase Storage
              await deleteObject(file.ref);
              
              // Refresh the list
              await loadFirebaseExcelFiles();
              
              Alert.alert("Success", "File deleted from Firebase Storage successfully");
              console.log(`✅ Successfully deleted ${file.name}`);
            } catch (error) {
              console.error("❌ Error deleting file from Firebase:", error);
              Alert.alert("Error", "Failed to delete file from Firebase Storage");
            }
          },
        },
      ]
    );
  };

  const handleDownloadFile = async (file: FirebaseExcelFile) => {
    try {
      console.log(`⬇️ Downloading ${file.name}...`);
      
      Alert.alert(
        "Download File",
        `Download "${file.name}" to view offline?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Download",
            onPress: async () => {
              try {
                // You can implement local download logic here
                // For now, just open the download URL
                Alert.alert(
                  "Download URL",
                  `File URL: ${file.downloadURL}`,
                  [
                    { text: "OK" },
                    {
                      text: "Copy URL",
                      onPress: () => {
                        // Copy to clipboard if needed
                        console.log("Download URL:", file.downloadURL);
                      },
                    },
                  ]
                );
              } catch (error) {
                console.error("❌ Error downloading file:", error);
                Alert.alert("Error", "Failed to download file");
              }
            },
          },
        ]
      );
    } catch (error) {
      console.error("❌ Error initiating download:", error);
      Alert.alert("Error", "Failed to initiate download");
    }
  };

  const renderExcelFile = ({ item }: { item: FirebaseExcelFile }) => (
    <TouchableOpacity
      style={styles.fileCard}
      onPress={() => handleFilePress(item)}
      activeOpacity={0.7}
    >
      <View style={styles.fileIcon}>
        <Octicons name="cloud" size={24} color="#00B386" />
      </View>
      <View style={styles.fileInfo}>
        <Text style={styles.fileName} numberOfLines={1}>
          {item.name.replace(".xlsx", "")}
        </Text>
        <Text style={styles.fileDetails}>
          {formatFileSize(item.size)} • {formatDate(item.timeCreated)} • Firebase
        </Text>
      </View>
      <View style={styles.fileActions}>
        <TouchableOpacity
          style={styles.fileAction}
          onPress={() => handleDownloadFile(item)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Octicons name="download" size={16} color="#4A90E2" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.fileAction}
          onPress={() => handleDeleteFile(item)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Octicons name="trash" size={16} color="#FF6B6B" />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );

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

  const getFirstName = () => {
    if (userData?.fullName) {
      return userData.fullName.split(" ")[0];
    }
    return "User";
  };

  const getUserInitials = () => {
    if (userData?.fullName) {
      const names = userData.fullName.split(" ");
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
          <Text style={styles.grabText}>
            {userData?.fullName || "Loading..."}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.profilePic}
          onPress={() => router.push("/screens/profile")}
        >
          <Text style={styles.profileInitials}>{getUserInitials()}</Text>
        </TouchableOpacity>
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
              <Text style={styles.welcomeBackText}>
                Welcome back, {getFirstName()}!
              </Text>
              <Text style={styles.memberSinceText}>
                Member since{" "}
                {userData?.createdAt
                  ? new Date(userData.createdAt).toLocaleDateString("en-US", {
                      month: "long",
                      year: "numeric",
                    })
                  : "recently"}
              </Text>
            </View>
            <View style={styles.userInfoRight}>
              <Text style={styles.userInfoIcon}>👋</Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Tools</Text>
          </View>
          <View style={styles.foxyCard}>
            <View style={styles.foxyLeft}>
              <Text style={styles.questionText}>
                Scan answer sheets and autofill Excel
              </Text>
              <TouchableOpacity
                style={styles.askButton}
                onPress={() => router.push("/tabs/scan")}
              >
                <Text style={styles.askButtonText}>Scan Now</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.foxyRight}>
              <Text style={{ fontSize: 40 }}>⛶</Text>
            </View>
          </View>
        </View>

        {/* Firebase Excel Files Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              All Files ({excelFiles.length})
            </Text>
            <TouchableOpacity
              onPress={loadFirebaseExcelFiles}
              style={styles.refreshButton}
            >
              <Octicons name="sync" size={18} color="#666" />
            </TouchableOpacity>
          </View>

          <View style={styles.filesContainer}>
            {loadingFiles ? (
              <View style={styles.filesLoading}>
                <ActivityIndicator size="small" color="#666" />
                <Text style={styles.filesLoadingText}>
                  Loading files ...
                </Text>
              </View>
            ) : excelFiles.length > 0 ? (
              <FlatList
                data={excelFiles}
                renderItem={renderExcelFile}
                keyExtractor={(item) => item.fullPath}
                scrollEnabled={false}
                showsVerticalScrollIndicator={false}
              />
            ) : (
              <View style={styles.emptyState}>
                <Octicons name="cloud" size={48} color="#CCC" />
                <Text style={styles.emptyStateTitle}>No Files in Found</Text>
                <Text style={styles.emptyStateText}>
                  Your Excel files uploaded will appear here
                </Text>
                <TouchableOpacity
                  style={styles.scanButton}
                  onPress={() => router.push("/tabs/scan")}
                >
                  <Octicons name="plus" size={16} color="#FFF" />
                  <Text style={styles.scanButtonText}>Create First File</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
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
    paddingTop: 30,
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
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  refreshButton: {
    padding: 8,
  },
  // Firebase Files Section Styles
  filesContainer: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  filesLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
  },
  filesLoadingText: {
    marginLeft: 12,
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  fileCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  fileIcon: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: "#E8F8F5",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  fileDetails: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  fileActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  fileAction: {
    padding: 8,
    marginLeft: 4,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 40,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#666",
    marginTop: 12,
    marginBottom: 4,
  },
  emptyStateText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#999",
    textAlign: "center",
    marginBottom: 20,
  },
  scanButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#000",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  scanButtonText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#FFF",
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
    fontSize: 15,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 12,
  },
  askButton: {
    backgroundColor: "#000",
    paddingHorizontal: 20,
    paddingVertical: 10,
    maxWidth: 105,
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
});
