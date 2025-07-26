import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  StatusBar,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
  ActivityIndicator,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { router } from "expo-router";
import {
  sendEmailVerification,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { auth } from "../../db/firebase";
import { EmailVerificationModal, ErrorModal } from "../../components/modal";

export default function LoginScreen() {
  const fontsLoaded = useLoadFonts();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false); // Loading state
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (!fontsLoaded) return null;

  const handleLogin = async () => {
    if (!email || !password) {
      alert("Please enter both email and password");
      return;
    }

    setIsLoading(true); // Start loading
    console.log("🔄 Starting login process...");

    try {
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email,
        password
      );
      const user = userCredential.user;

      console.log("✅ Login successful:", user.email);

    //   if (!user.emailVerified) {
    //     console.log("⚠️ Email not verified, showing verification modal");
    //     setIsLoading(false); // Stop loading
    //     return;
    //   }

      console.log("🏠 Redirecting to home...");
      router.replace("/tabs/home");
      
    } catch (error) {
      console.error("❌ Login error:", error);
      
      if (error instanceof Error) {
        // Handle different error types
        if (error.code === "auth/user-not-found") {
          setErrorMessage("No account found with this email address");
        } else if (error.code === "auth/wrong-password") {
          setErrorMessage("Incorrect password. Please try again");
        } else if (error.code === "auth/invalid-email") {
          setErrorMessage("Please enter a valid email address");
        } else if (error.code === "auth/too-many-requests") {
          setErrorMessage("Too many failed attempts. Please try again later");
        } else {
          setErrorMessage("Login failed. Please check your credentials");
        }

        setShowErrorModal(true);
      } else {
        console.log("Login error:", error);
        setErrorMessage("An unexpected error occurred. Please try again");
        setShowErrorModal(true);
      }
    } finally {
      setIsLoading(false); // Always stop loading
    }
  };

  const handleForgotPassword = () => {
    router.push("/auth/forget");
  };

  const handleSignUp = () => {
    router.push("/auth/register");
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          style={styles.scrollContainer}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header Section */}
          <View style={styles.header}>
            <View style={styles.logoContainer}>
              <View style={styles.logoCircle}>
                <Image
                  source={require("../../assets/images/icon.png")}
                  style={styles.logoIcon}
                  resizeMode="contain"
                />
              </View>
            </View>

            <Text style={styles.welcomeText}>Welcome Back!</Text>
            <Text style={styles.subtitleText}>
              Sign in to continue your assessment journey
            </Text>
          </View>

          {/* Login Form */}
          <View style={styles.formContainer}>
            {/* Email Input */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Email Address</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter your email"
                  placeholderTextColor="#666"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isLoading} // Disable input while loading
                />
                <Octicons
                  name="mail"
                  size={18}
                  color="#666"
                  style={styles.inputIcon}
                />
              </View>
            </View>

            {/* Password Input */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Password</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter your password"
                  placeholderTextColor="#666"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!isPasswordVisible}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isLoading} // Disable input while loading
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setIsPasswordVisible(!isPasswordVisible)}
                  disabled={isLoading} // Disable while loading
                >
                  <Octicons
                    name={isPasswordVisible ? "eye-closed" : "eye"}
                    size={18}
                    color={isLoading ? "#ccc" : "#666"}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Forgot Password */}
            <TouchableOpacity
              style={styles.forgotPasswordContainer}
              onPress={handleForgotPassword}
              disabled={isLoading}
            >
              <Text style={[
                styles.forgotPasswordText,
                isLoading && styles.disabledText
              ]}>
                Forgot Password?
              </Text>
            </TouchableOpacity>

            {/* Login Button with Loading State */}
            <TouchableOpacity 
              style={[
                styles.loginButton,
                isLoading && styles.loginButtonLoading
              ]} 
              onPress={handleLogin}
              disabled={isLoading}
            >
              {isLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="small" color="#F6EFEF" />
                  <Text style={styles.loginButtonText}>Signing In...</Text>
                </View>
              ) : (
                <Text style={styles.loginButtonText}>Sign In</Text>
              )}
            </TouchableOpacity>

            {/* Sign Up Section */}
            <View style={styles.signUpSection}>
              <Text style={styles.signUpPrompt}>Don't have an account?</Text>
              <TouchableOpacity 
                onPress={handleSignUp}
                disabled={isLoading}
              >
                <Text style={[
                  styles.signUpText,
                  isLoading && styles.disabledText
                ]}>
                  Create Account
                </Text>
              </TouchableOpacity>
            </View>

            <ErrorModal
              visible={showErrorModal}
              onClose={() => setShowErrorModal(false)}
              title="Login Error"
              message={errorMessage}
              buttonText="Try Again"
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  header: {
    alignItems: "center",
    paddingTop: 40,
    paddingBottom: 40,
  },
  logoContainer: {
    marginBottom: 24,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#9AE7AF",
    borderColor: "#0000002b",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  logoIcon: {
    width: 50,
    height: 50,
  },
  welcomeText: {
    fontSize: 32,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 8,
    textAlign: "center",
  },
  subtitleText: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    lineHeight: 22,
  },
  formContainer: {
    flex: 1,
    paddingBottom: 30,
  },
  inputContainer: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 8,
  },
  inputWrapper: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#000",
    paddingVertical: 12,
  },
  inputIcon: {
    marginLeft: 8,
  },
  eyeButton: {
    padding: 4,
  },
  forgotPasswordContainer: {
    alignSelf: "flex-end",
    marginBottom: 32,
  },
  forgotPasswordText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#000",
    textDecorationLine: "underline",
  },
  loginButton: {
    backgroundColor: "#000",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 32,
  },
  loginButtonLoading: {
    opacity: 0.8,
  },
  loginButtonText: {
    color: "#F6EFEF",
    fontSize: 18,
    fontFamily: "IBM-Bold",
  },
  loadingContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  signUpSection: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  signUpPrompt: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  signUpText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    textDecorationLine: "underline",
  },
  disabledText: {
    opacity: 0.5,
  },
});
