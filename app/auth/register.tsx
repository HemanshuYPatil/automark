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
import { createUserWithEmailAndPassword } from "firebase/auth";
import { doc, setDoc } from "firebase/firestore";
import { auth, db } from "../../db/firebase"; 

export default function RegisterScreen() {
  const fontsLoaded = useLoadFonts();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false); // Loading state

  if (!fontsLoaded) return null;

  const handleRegister = async () => {
    if (password !== confirmPassword) {
      alert("Passwords do not match");
      return;
    }

    if (!fullName || !email || !password) {
      alert("Please fill in all fields");
      return;
    }

    setIsLoading(true); // Start loading
    console.log("🔄 Starting registration process...");

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      console.log("✅ User created:", user.email);

      // Store extra user info in Firestore
      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        fullName,
        email,
        createdAt: new Date().toISOString(),
      });

      console.log("💾 User data saved to Firestore");
      alert("Account created successfully!");
      router.replace("/tabs/sucess");

    } catch (error) {
      console.error("❌ Registration error:", error);
      
      if (error instanceof Error) {
        // Handle different Firebase error codes
        let errorMessage = "";
        
        switch (error.code) {
          case "auth/email-already-in-use":
            errorMessage = "This email is already registered. Please use a different email or sign in.";
            break;
          case "auth/invalid-email":
            errorMessage = "Please enter a valid email address.";
            break;
          case "auth/weak-password":
            errorMessage = "Password is too weak. Please use at least 6 characters.";
            break;
          case "auth/operation-not-allowed":
            errorMessage = "Email/password accounts are not enabled. Please contact support.";
            break;
          default:
            errorMessage = error.message || "Registration failed. Please try again.";
        }
        
        alert(errorMessage);
      } else {
        console.log("Registration error:", error);
        alert("An unknown error occurred. Please try again.");
      }
    } finally {
      setIsLoading(false); // Always stop loading
    }
  };

  const handleSignIn = () => {
    router.push("/auth/login");
  };

  const handlegoback = () => {
    router.back();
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
            <TouchableOpacity 
              style={styles.backButton} 
              onPress={handlegoback}
              disabled={isLoading}
            >
              <View style={[
                styles.backButtonCircle,
                isLoading && styles.disabledButton
              ]}>
                <Octicons 
                  name="arrow-left" 
                  size={20} 
                  color={isLoading ? "#ccc" : "#000"} 
                />
              </View>
            </TouchableOpacity>

            <Text style={styles.welcomeText}>Create Account</Text>
            <Text style={styles.subtitleText}>
              Join us and start your assessment journey today
            </Text>
          </View>

          {/* Register Form */}
          <View style={styles.formContainer}>
            {/* Full Name Input */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Full Name</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Enter your full name"
                  placeholderTextColor="#666"
                  value={fullName}
                  onChangeText={setFullName}
                  autoCapitalize="words"
                  autoCorrect={false}
                  editable={!isLoading} // Disable input while loading
                />
                <Octicons
                  name="person"
                  size={18}
                  color={isLoading ? "#ccc" : "#666"}
                  style={styles.inputIcon}
                />
              </View>
            </View>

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
                  color={isLoading ? "#ccc" : "#666"}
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
                  placeholder="Create a password"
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

            {/* Confirm Password Input */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Confirm Password</Text>
              <View style={styles.inputWrapper}>
                <TextInput
                  style={styles.textInput}
                  placeholder="Confirm your password"
                  placeholderTextColor="#666"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry={!isConfirmPasswordVisible}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isLoading} // Disable input while loading
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() =>
                    setIsConfirmPasswordVisible(!isConfirmPasswordVisible)
                  }
                  disabled={isLoading} // Disable while loading
                >
                  <Octicons
                    name={isConfirmPasswordVisible ? "eye-closed" : "eye"}
                    size={18}
                    color={isLoading ? "#ccc" : "#666"}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Register Button with Loading State */}
            <TouchableOpacity
              style={[
                styles.registerButton,
                isLoading && styles.registerButtonLoading
              ]}
              onPress={handleRegister}
              disabled={isLoading}
            >
              {isLoading ? (
                <View style={styles.loadingContainer}>
                  <ActivityIndicator size="small" color="#F6EFEF" />
                  <Text style={styles.registerButtonText}>Creating Account...</Text>
                </View>
              ) : (
                <Text style={styles.registerButtonText}>Create Account</Text>
              )}
            </TouchableOpacity>

            {/* Sign In Section */}
            <View style={styles.signInSection}>
              <Text style={styles.signInPrompt}>Already have an account?</Text>
              <TouchableOpacity 
                onPress={handleSignIn}
                disabled={isLoading}
              >
                <Text style={[
                  styles.signInText,
                  isLoading && styles.disabledText
                ]}>
                  Sign In
                </Text>
              </TouchableOpacity>
            </View>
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
    paddingTop: 20,
    paddingBottom: 40,
    position: "relative",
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
    marginTop: 60,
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
  registerButton: {
    backgroundColor: "#000",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 32,
  },
  registerButtonLoading: {
    opacity: 0.8,
  },
  registerButtonText: {
    color: "#F6EFEF",
    fontSize: 18,
    fontFamily: "IBM-Bold",
  },
  loadingContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  signInSection: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  signInPrompt: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  signInText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    textDecorationLine: "underline",
  },
  backButton: {
    position: "absolute",
    left: 0,
    top: 20,
    zIndex: 1,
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
  disabledButton: {
    opacity: 0.5,
  },
  disabledText: {
    opacity: 0.5,
  },
});
