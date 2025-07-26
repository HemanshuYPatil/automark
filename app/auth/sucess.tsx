import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  SafeAreaView,
  ScrollView,
  Animated,
} from "react-native";
import LottieView from "lottie-react-native";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { router } from "expo-router";

export default function AccountCreatedScreen() {
  const fontsLoaded = useLoadFonts();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;

  useEffect(() => {
    // Animate the content when component mounts
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  if (!fontsLoaded) return null;

  const handleContinue = () => {
    // Navigate to the main app or dashboard
    router.push("/tabs/home");
  };

  const handleBackToLogin = () => {
    // Navigate back to login screen
    router.push("/auth/login");
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <ScrollView
        style={styles.scrollContainer}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          style={[
            styles.content,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Lottie Animation */}
          <View style={styles.animationContainer}>
            <LottieView
              source={require("../../assets/animation/Success.json")}
              autoPlay
              loop={false}
              style={styles.lottieAnimation}
              resizeMode="contain"
            />
          </View>

          {/* Success Message */}
          <View style={styles.messageContainer}>
            <Text style={styles.successTitle}>Account Created!</Text>
            <Text style={styles.successSubtitle}>
              Welcome to our community! Your account has been successfully
              created and you're ready to start your assessment journey.
            </Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={styles.continueButton}
              onPress={handleContinue}
            >
              <Text style={styles.continueButtonText}>Let's Start</Text>
            </TouchableOpacity>

           
          </View>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 40,
  },
  animationContainer: {
    marginBottom: 20,
  },
  lottieAnimation: {
    width: 300,
    height: 300,
  },
  messageContainer: {
    alignItems: "center",
    marginBottom: 60,
    paddingHorizontal: 20,
  },
  successTitle: {
    fontSize: 32,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 16,
    textAlign: "center",
  },
  successSubtitle: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    lineHeight: 24,
    maxWidth: 300,
  },
  buttonContainer: {
    width: "100%",
    paddingHorizontal: 20,
  },
  continueButton: {
    backgroundColor: "#000",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 16,
  },
  continueButtonText: {
    color: "#F6EFEF",
    fontSize: 18,
    fontFamily: "IBM-Bold",
  },
  backButton: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
    paddingVertical: 16,
    alignItems: "center",
  },
  backButtonText: {
    color: "#000",
    fontSize: 16,
    fontFamily: "IBM-Medium",
  },
});
