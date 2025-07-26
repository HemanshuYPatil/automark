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
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { router } from "expo-router";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "../../db/firebase"; 

export default function ForgotPasswordScreen() {
  const fontsLoaded = useLoadFonts();
  const [email, setEmail] = useState("");
  const [isEmailSent, setIsEmailSent] = useState(false);

  if (!fontsLoaded) return null;

const handleResetPassword = async () => {
  if (!email) {
    alert("Please enter your email address");
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    setIsEmailSent(true);
  } catch (error) {
    if (error instanceof Error) {
      console.log("Reset error:", error.message);
      alert("Error: " + error.message);
    } else {
      console.log("Reset error:", error);
      alert("An unknown error occurred.");
    }
  }
};


  const handleBackToLogin = () => {
    router.back();
  };

  const handleResendEmail = () => {
    // Handle resend email logic here
    console.log("Resend email pressed");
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
            <TouchableOpacity style={styles.backButton} onPress={handleBackToLogin}>
              <View style={styles.backButtonCircle}>
                <Octicons name="arrow-left" size={20} color="#000" />
              </View>
            </TouchableOpacity>

            <Text style={styles.welcomeText}>
              {isEmailSent ? "Check Your Email" : "Forgot Password?"}
            </Text>
            <Text style={styles.subtitleText}>
              {isEmailSent
                ? "We've sent password reset instructions to your email address"
                : "Don't worry! Enter your email and we'll send you reset instructions"}
            </Text>
          </View>

          {/* Form */}
          <View style={styles.formContainer}>
            {!isEmailSent ? (
              <>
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
                    />
                    <Octicons
                      name="mail"
                      size={18}
                      color="#666"
                      style={styles.inputIcon}
                    />
                  </View>
                </View>

                {/* Reset Password Button */}
                <TouchableOpacity 
                  style={styles.resetButton} 
                  onPress={handleResetPassword}
                >
                  <Text style={styles.resetButtonText}>Send Reset Link</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                {/* Email Sent State */}
                <View style={styles.emailSentContainer}>
                  <View style={styles.emailSentIcon}>
                    <Octicons name="check-circle" size={40} color="#000" />
                  </View>
                  <View style={styles.emailInfoContainer}>
                    <Octicons name="mail" size={24} color="#666" />
                    <Text style={styles.emailSentText}>
                      Reset link sent to:
                    </Text>
                    <Text style={styles.emailAddressText}>{email}</Text>
                  </View>

                  <Text style={styles.instructionsText}>
                    Please check your email and click the reset link to create a new password. 
                    The link will expire in 15 minutes.
                  </Text>

                  {/* Resend Email Button */}
                  <TouchableOpacity 
                    style={styles.resendButton} 
                    onPress={handleResendEmail}
                  >
                    <Text style={styles.resendButtonText}>Resend Email</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

          
         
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
    paddingHorizontal: 10,
  },
  formContainer: {
    flex: 1,
    paddingBottom: 30,
  },
  inputContainer: {
    marginBottom: 32,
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
  resetButton: {
    backgroundColor: "#000",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
    marginBottom: 32,
  },
  resetButtonText: {
    color: "#F6EFEF",
    fontSize: 18,
    fontFamily: "IBM-Bold",
  },
  emailSentContainer: {
    alignItems: "center",
    marginBottom: 32,
  },
  emailSentIcon: {
    marginBottom: 20,
  },
  emailInfoContainer: {
    alignItems: "center",
    marginBottom: 24,
  },
  emailSentText: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginTop: 12,
    marginBottom: 4,
  },
  emailAddressText: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  instructionsText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
    paddingHorizontal: 10,
  },
  resendButton: {
    backgroundColor: "#F6EFEF",
    borderColor: "#0000002b",
    borderWidth: 2,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignItems: "center",
  },
  resendButtonText: {
    color: "#000",
    fontSize: 16,
    fontFamily: "IBM-Medium",
  },
  backToLoginSection: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  backToLoginPrompt: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  backToLoginText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    textDecorationLine: "underline",
  },
});