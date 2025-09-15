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

// Custom Radio Button Component
interface RadioButtonProps {
  label: string;
  isSelected: boolean;
  onPress: () => void;
  disabled?: boolean;
}

const RadioButton: React.FC<RadioButtonProps> = ({ 
  label, 
  isSelected, 
  onPress, 
  disabled = false 
}) => {
  return (
    <TouchableOpacity
      style={[
        styles.radioButtonContainer,
        disabled && styles.disabledRadioContainer
      ]}
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
    >
      <View style={[
        styles.radioButton,
        disabled && styles.disabledRadio
      ]}>
        {isSelected && (
          <View style={[
            styles.radioButtonSelected,
            disabled && styles.disabledRadioSelected
          ]} />
        )}
      </View>
      <Text style={[
        styles.radioButtonLabel,
        disabled && styles.disabledRadioLabel
      ]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
};

// User Type enum for better type safety
enum UserType {
  STUDENT = "student",
  TEACHER = "teacher"
}

export default function RegisterScreen() {
  const fontsLoaded = useLoadFonts();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [userType, setUserType] = useState<UserType | null>(null);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [isConfirmPasswordVisible, setIsConfirmPasswordVisible] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  if (!fontsLoaded) return null;

  const handleRegister = async () => {
    // Validation checks
    if (password !== confirmPassword) {
      alert("Passwords do not match");
      return;
    }

    if (!fullName || !email || !password) {
      alert("Please fill in all fields");
      return;
    }

    if (!userType) {
      alert("Please select whether you are a student or teacher");
      return;
    }

    setIsLoading(true);
    console.log("🔄 Starting registration process...");

    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      console.log("✅ User created:", user.email);

      // Store extra user info in Firestore with user type
      await setDoc(doc(db, "users", user.uid), {
        uid: user.uid,
        fullName,
        email,
        userType, // This will store either 'student' or 'teacher'
        createdAt: new Date().toISOString(),
        // Additional fields based on user type
        ...(userType === UserType.STUDENT && {
          enrolledCourses: [],
          academicLevel: "",
          studentId: "",
        }),
        ...(userType === UserType.TEACHER && {
          department: "",
          subjects: [],
          teacherId: "",
          qualifications: [],
        }),
      });

      console.log("💾 User data saved to Firestore with type:", userType);
      router.replace("/auth/sucess");

    } catch (error: any) {
      console.error("❌ Registration error:", error);
      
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
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignIn = () => {
    router.push("/auth/login");
  };

  const handleGoBack = () => {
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
              onPress={handleGoBack}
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
                  editable={!isLoading}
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
                  editable={!isLoading}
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
                  editable={!isLoading}
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setIsPasswordVisible(!isPasswordVisible)}
                  disabled={isLoading}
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
                  editable={!isLoading}
                />
                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() =>
                    setIsConfirmPasswordVisible(!isConfirmPasswordVisible)
                  }
                  disabled={isLoading}
                >
                  <Octicons
                    name={isConfirmPasswordVisible ? "eye-closed" : "eye"}
                    size={18}
                    color={isLoading ? "#ccc" : "#666"}
                  />
                </TouchableOpacity>
              </View>
            </View>

  {/* User Type Selection */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>I am a</Text>
              <View style={styles.userTypeContainer}>
                <RadioButton
                  label="Student"
                  isSelected={userType === UserType.STUDENT}
                  onPress={() => setUserType(UserType.STUDENT)}
                  disabled={isLoading}
                />
                <RadioButton
                  label="Teacher"
                  isSelected={userType === UserType.TEACHER}
                  onPress={() => setUserType(UserType.TEACHER)}
                  disabled={isLoading}
                />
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
  
  // User Type Selection Styles
  userTypeContainer: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
    paddingHorizontal: 16,
    paddingVertical: 16,
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
  },
  
  // Radio Button Styles
  radioButtonContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  radioButton: {
    height: 24,
    width: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: "#000",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
  },
  radioButtonSelected: {
    height: 12,
    width: 12,
    borderRadius: 6,
    backgroundColor: "#000",
  },
  radioButtonLabel: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
  },
  
  // Disabled Radio Button Styles
  disabledRadioContainer: {
    opacity: 0.5,
  },
  disabledRadio: {
    borderColor: "#ccc",
  },
  disabledRadioSelected: {
    backgroundColor: "#ccc",
  },
  disabledRadioLabel: {
    color: "#ccc",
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
