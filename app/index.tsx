// FoxwiseScreen.tsx
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  Dimensions,
} from "react-native";
import LottieView from "lottie-react-native";
import { useLoadFonts } from "../hooks/useLoadFonts";
import { router } from "expo-router";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "../db/firebase";
import Constants from "expo-constants";

const { width, height } = Dimensions.get("window");

export default function FoxwiseScreen() {
  const fontsLoaded = useLoadFonts();
  const [authCheckComplete, setAuthCheckComplete] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    console.log("🚀 Starting auth state check in FoxwiseScreen...");

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      console.log("🔄 Auth state changed in FoxwiseScreen:");
      console.log("  - User:", user ? `${user.email} (${user.uid})` : "null");

      setUser(user);

      if (user) {
        // User is already logged in, prepare for navigation
        console.log("✅ User already logged in, preparing to redirect...");
        setIsNavigating(true);

        // Navigate after a brief moment to show loading feedback
        router.replace("/tabs/home");
      } else {
        console.log("❌ No user logged in, will show welcome screen");
        // Only mark auth check as complete when we're sure there's no user
        setAuthCheckComplete(true);
      }
    });


    // Cleanup subscription on unmount
    return () => {
      console.log("🧹 Cleaning up auth observer in FoxwiseScreen");
      unsubscribe();
    };
  }, []);

  // Show loading until:
  // 1. Fonts are loaded AND
  // 2. Auth check is complete (no user found) OR user is navigating
  const shouldShowLoading =
    !fontsLoaded || (!authCheckComplete && !isNavigating);

  if (shouldShowLoading) {
    return (
      <View style={styles.loadingContainer}>
        <LottieView
          source={require("../assets/animation/loading.json")}
          autoPlay
          loop
          style={styles.loadinglottie}
        />
      </View>
    );
  }

  // Only show the welcome screen if we're certain there's no authenticated user
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F5F0F0" />

      <View style={styles.logoContainer}>
        <Text style={styles.logo}>Automark.</Text>
      </View>

      <View style={styles.mainContent}>
        <LottieView
          source={require("../assets/animation/Searching (1).json")}
          autoPlay
          loop
          style={styles.lottie}
        />
      </View>

      <View style={styles.bottomCard}>
        <Text style={styles.cardTitle}>Smart Scanning{"\n"}Tool</Text>
        <Text style={styles.cardSubtitle}>
          Scan answersheet, auto-fill Excel,{"\n"}track progress & create tests.
        </Text>

        <TouchableOpacity
          style={styles.continueButton}
          onPress={() => {
            console.log("📱 Continue button pressed, navigating to login");
            router.replace("/auth/login");
          }}
        >
          <Text style={styles.continueButtonText}>Get Started</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FDF2F2",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FDF2F2",
  },
  loadingText: {
    marginTop: 20,
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#666",
    textAlign: "center",
  },
  logoContainer: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  logo: {
    fontSize: 32,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  mainContent: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
    marginTop: -50,
  },
  bottomCard: {
    backgroundColor: "#A8E6A3",
    borderRadius: 24,
    paddingHorizontal: 32,
    paddingVertical: 40,
    alignItems: "center",
  },
  cardTitle: {
    fontSize: 28,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
    marginBottom: 16,
    lineHeight: 32,
  },
  cardSubtitle: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#333",
    textAlign: "center",
    marginBottom: 32,
    lineHeight: 22,
  },
  continueButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#000",
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 25,
    minWidth: 180,
  },
  continueButtonText: {
    color: "#FFF",
    fontSize: 16,
    fontFamily: "IBM-Medium",
    textAlign: "center",
  },
  lottie: {
    width: 300,
    height: 450,
  },
  loadinglottie: {
    width: 200,
    height: 200,
  },
});
