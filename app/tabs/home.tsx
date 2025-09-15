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
import * as FileSystem from "expo-file-system";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { InfoModal } from "../../components/modal";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../../db/firebase";
import { router } from "expo-router";

interface UserData {
  fullName: string;
  email: string;
  createdAt: string;
  uid: string;
}

interface ExcelFile {
  name: string;
  path: string;
  size: number;
  modificationTime: number;
  uri: string;
}

export default function Homescreen() {
  const [showInfo, setShowInfo] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [excelFiles, setExcelFiles] = useState<ExcelFile[]>([]);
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

  // Load Excel files from device
  useEffect(() => {
    if (!loading) {
      loadExcelFiles();
    }
  }, [loading]);

  const loadExcelFiles = async () => {

  
    try {
      setLoadingFiles(true);
      const documentsDir = FileSystem.documentDirectory;

      if (!documentsDir) {
        console.log("No documents directory available");
        return;
      }

      const files = await FileSystem.readDirectoryAsync(documentsDir);
      const excelFiles = files.filter((file) => file.endsWith(".xlsx"));

      const fileDetails: ExcelFile[] = [];

      for (const file of excelFiles) {
        const filePath = `${documentsDir}${file}`;
        try {
          const fileInfo = await FileSystem.getInfoAsync(filePath);
          if (fileInfo.exists && !fileInfo.isDirectory) {
            fileDetails.push({
              name: file,
              path: filePath,
              size: fileInfo.size || 0,
              modificationTime: fileInfo.modificationTime || 0,
              uri: filePath,
            });
          }
        } catch (error) {
          console.error(`Error getting info for file ${file}:`, error);
        }
      }

      // Sort by modification time (newest first)
      fileDetails.sort((a, b) => b.modificationTime - a.modificationTime);

      setExcelFiles(fileDetails);
      console.log(`Found ${fileDetails.length} Excel files`);
    } catch (error) {
      console.error("Error loading Excel files:", error);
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

  const formatDate = (timestamp: number): string => {
    return new Date(timestamp).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleFilePress = (file: ExcelFile) => {
    router.push({
      pathname: "/screens/ExcelViewer",
      params: {
        filePath: file.path,
        fileName: file.name,
      },
    });
  };

  const handleDeleteFile = (file: ExcelFile) => {
    Alert.alert(
      "Delete File",
      `Are you sure you want to delete "${file.name}"?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await FileSystem.deleteAsync(file.path);
              loadExcelFiles(); // Refresh the list
              Alert.alert("Success", "File deleted successfully");
            } catch (error) {
              console.error("Error deleting file:", error);
              Alert.alert("Error", "Failed to delete file");
            }
          },
        },
      ]
    );
  };

  const renderExcelFile = ({ item }: { item: ExcelFile }) => (
    <TouchableOpacity
      style={styles.fileCard}
      onPress={() => handleFilePress(item)}
      activeOpacity={0.7}
    >
      <View style={styles.fileIcon}>
        <Octicons name="file-zip" size={24} color="#00B386" />
      </View>
      <View style={styles.fileInfo}>
        <Text style={styles.fileName} numberOfLines={1}>
          {item.name.replace(".xlsx", "")}
        </Text>
        <Text style={styles.fileDetails}>
          {formatFileSize(item.size)} • {formatDate(item.modificationTime)}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.fileOptions}
        onPress={() => handleDeleteFile(item)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Octicons name="trash" size={18} color="#FF6B6B" />
      </TouchableOpacity>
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
          {/* <Text style={styles.emailText}>{userData?.email}</Text> */}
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
              <Text style={styles.questionText}>Scan answer sheets and autofill Excel</Text>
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
        {/* Excel Files Section */}
        {
          userData?.userType === "teacher" && (
              <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Saved Files</Text>
            <TouchableOpacity
              onPress={loadExcelFiles}
              style={styles.refreshButton}
            >
              <Octicons name="sync" size={18} color="#666" />
            </TouchableOpacity>
          </View>

          <View style={styles.filesContainer}>
            {loadingFiles ? (
              <View style={styles.filesLoading}>
                <ActivityIndicator size="small" color="#666" />
                <Text style={styles.filesLoadingText}>Loading files...</Text>
              </View>
            ) : excelFiles.length > 0 ? (
              <FlatList
                data={excelFiles}
                renderItem={renderExcelFile}
                keyExtractor={(item) => item.path}
                scrollEnabled={false}
                showsVerticalScrollIndicator={false}
              />
            ) : (
              <View style={styles.emptyState}>
                <Octicons name="file" size={48} color="#CCC" />
                <Text style={styles.emptyStateTitle}>No Files Yet</Text>
                <Text style={styles.emptyStateText}>
                  Your exported Excel files will appear here
                </Text>
              </View>
            )}
          </View>
        </View>
          )
        }
      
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
    backgroundColor: "#F6EFEF",
    borderRadius: 3,
    marginBottom: 10,
  },
  // Excel Files Section Styles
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
  fileOptions: {
    padding: 8,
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
