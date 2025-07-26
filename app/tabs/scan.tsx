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

export default function ImageScanScreen() {
  const [showInfo, setShowInfo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [isScanning, setIsScanning] = useState(false);
  const [scannedImages, setScannedImages] = useState([]);
  const fontsLoaded = useLoadFonts();

  // Simulate scanning progress
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isScanning && scanProgress < 100) {
      interval = setInterval(() => {
        setScanProgress(prev => {
          if (prev >= 100) {
            setIsScanning(false);
            setShowInfo(true);
            return 100;
          }
          return prev + 2;
        });
      }, 100);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isScanning, scanProgress]);
  const handleStartScan = () => {
    setIsScanning(true);
    setScanProgress(0);
  };

  const handleGallerySelect = () => {
    Alert.alert("Gallery", "Open gallery to select images");
  };

  const handleCameraCapture = () => {
    Alert.alert("Camera", "Open camera to capture images");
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

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.pointsNumber}>Scan</Text>
          <Text style={styles.grabText}>Answer Sheets</Text>
        </View>
        {/* <View style={styles.actionButton}>
          <Text style={styles.actionIcon}>📷</Text>
        </View> */}
      </View>

      <ScrollView 
        style={styles.content} 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Scan Status Card */}
        <View style={styles.section}>
          <View style={styles.scanStatusCard}>
            <View style={styles.scanStatusLeft}>
              <Text style={styles.scanStatusTitle}>
                {isScanning ? "Scanning in Progress..." : "Ready to Scan"}
              </Text>
              <Text style={styles.scanStatusDesc}>
                {isScanning 
                  ? `Processing answer sheets ${scanProgress}%` 
                  : "Upload or capture answer sheets to begin"
                }
              </Text>
              {isScanning && (
                <View style={styles.progressBarContainer}>
                  <View style={styles.progressBar}>
                    <View style={[styles.progressFill, { width: `${scanProgress}%` }]} />
                  </View>
                </View>
              )}
            </View>
            <View style={styles.scanStatusRight}>
              <Text style={styles.scanStatusIcon}>
                {isScanning ? "⏳" : "📋"}
              </Text>
            </View>
          </View>
        </View>

        {/* Upload Options Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Upload Options</Text>
          </View>

          <View style={styles.uploadContainer}>
            <TouchableOpacity 
              style={styles.uploadCard} 
              onPress={handleCameraCapture}
              disabled={isScanning}
            >
              <Text style={styles.uploadIcon}>📸</Text>
              <Text style={styles.uploadTitle}>Camera</Text>
              <Text style={styles.uploadDesc}>Capture directly</Text>
            </TouchableOpacity>

            <TouchableOpacity 
              style={styles.uploadCard} 
              onPress={handleGallerySelect}
              disabled={isScanning}
            >
              <Text style={styles.uploadIcon}>🖼️</Text>
              <Text style={styles.uploadTitle}>Gallery</Text>
              <Text style={styles.uploadDesc}>Select from photos</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Scan Settings Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Scan Settings</Text>
          </View>

          <View style={styles.settingsContainer}>
            <View style={styles.settingCard}>
              <Text style={styles.settingIcon}>🎯</Text>
              <Text style={styles.settingTitle}>Auto Detect</Text>
              <Text style={styles.settingDesc}>Automatic answer detection</Text>
              <View style={styles.settingToggle}>
                <View style={styles.toggleActive} />
              </View>
            </View>

            <View style={styles.settingCard}>
              <Text style={styles.settingIcon}>📊</Text>
              <Text style={styles.settingTitle}>Excel Export</Text>
              <Text style={styles.settingDesc}>Export results to spreadsheet</Text>
              <View style={styles.settingToggle}>
                <View style={styles.toggleActive} />
              </View>
            </View>
          </View>
        </View>

        {/* Recent Scans Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Scans</Text>
          </View>

          <View style={styles.recentContainer}>
            <View style={styles.recentCard}>
              <View style={styles.recentLeft}>
                <Text style={styles.recentTitle}>Math Test - Class 10A</Text>
                <Text style={styles.recentTime}>2 hours ago</Text>
                <Text style={styles.recentCount}>45 sheets processed</Text>
              </View>
              <View style={styles.recentRight}>
                <View style={styles.recentBadge}>
                  <Text style={styles.recentBadgeText}>✅ Complete</Text>
                </View>
              </View>
            </View>

            <View style={styles.recentCard}>
              <View style={styles.recentLeft}>
                <Text style={styles.recentTitle}>Science Quiz - Class 9B</Text>
                <Text style={styles.recentTime}>Yesterday</Text>
                <Text style={styles.recentCount}>32 sheets processed</Text>
              </View>
              <View style={styles.recentRight}>
                <View style={styles.recentBadge}>
                  <Text style={styles.recentBadgeText}>✅ Complete</Text>
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Processing Stats Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Processing Stats</Text>
          </View>

          <View style={styles.statsContainer}>
            <View style={[styles.statCard, { backgroundColor: "#E8F5E8" }]}>
              <Text style={styles.statIcon}>📄</Text>
              <Text style={styles.statNumber}>127</Text>
              <Text style={styles.statLabel}>Sheets Scanned</Text>
            </View>

            <View style={[styles.statCard, { backgroundColor: "#FFF4E6" }]}>
              <Text style={styles.statIcon}>⏱️</Text>
              <Text style={styles.statNumber}>98%</Text>
              <Text style={styles.statLabel}>Accuracy Rate</Text>
            </View>

            <View style={[styles.statCard, { backgroundColor: "#FFE6E6" }]}>
              <Text style={styles.statIcon}>⚡</Text>
              <Text style={styles.statNumber}>2.3s</Text>
              <Text style={styles.statLabel}>Avg Process Time</Text>
            </View>
          </View>
        </View>

        <InfoModal
          visible={showInfo}
          onClose={() => setShowInfo(false)}
          title="Scan Complete!"
          message="Answer sheets have been processed successfully. Results are ready for review."
          buttonText="View Results"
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
    paddingBottom: 120, // Extra padding for floating bottom bar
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
  scanStatusCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  scanStatusLeft: {
    flex: 1,
  },
  scanStatusTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  scanStatusDesc: {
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
  scanStatusRight: {
    width: 60,
    height: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  scanStatusIcon: {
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
  uploadContainer: {
    flexDirection: "row",
    gap: 12,
  },
  uploadCard: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    paddingVertical: 24,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  uploadIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  uploadTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  uploadDesc: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  settingsContainer: {
    gap: 12,
  },
  settingCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  settingIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  settingTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    flex: 1,
  },
  settingDesc: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    flex: 2,
    marginRight: 12,
  },
  settingToggle: {
    width: 40,
    height: 20,
    backgroundColor: "#FF6B47",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "flex-end",
    paddingRight: 2,
  },
  toggleActive: {
    width: 16,
    height: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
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
  recentCount: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  recentRight: {
    alignItems: "flex-end",
  },
  recentBadge: {
    backgroundColor: "#E8F5E8",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  recentBadgeText: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#000",
  },
  statsContainer: {
    flexDirection: "row",
    gap: 8,
  },
  statCard: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  statIcon: {
    fontSize: 24,
    marginBottom: 6,
  },
  statNumber: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 2,
  },
  statLabel: {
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
  scanButton: {
    backgroundColor: "#000",
    borderRadius: 20,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  scanButtonDisabled: {
    backgroundColor: "#666",
  },
  scanButtonIcon: {
    fontSize: 20,
  },
  scanButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "IBM-Medium",
  },
});