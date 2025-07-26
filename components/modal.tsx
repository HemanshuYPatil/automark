import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TouchableWithoutFeedback,
  Animated,
  TextInput,
} from "react-native";
import { Octicons } from "@expo/vector-icons";

const PopupModal = ({
  visible,
  onClose,
  title,
  subtitle,
  children,
  showCloseButton = true,
  animationType = "fade",
  backgroundColor = "rgba(0, 0, 0, 0.5)",
  isDarkTheme = false, // New prop for dark theme
}) => {
  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType={animationType}
      statusBarTranslucent={true}
      onRequestClose={onClose}
    >
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={[styles.overlay, { backgroundColor }]}>
          <TouchableWithoutFeedback>
            <View style={[
              styles.modalContainer,
              isDarkTheme && styles.darkModalContainer
            ]}>
              {/* Close Button */}
              {showCloseButton && (
                <TouchableOpacity style={styles.closeButton} onPress={onClose}>
                  <Octicons name="x" size={20} color="#666" />
                </TouchableOpacity>
              )}

              {/* Header Section */}
              {(title || subtitle) && (
                <View style={styles.header}>
                  {title && <Text style={[
                    styles.titleText,
                    isDarkTheme && styles.darkTitleText
                  ]}>{title}</Text>}
                  {subtitle && (
                    <Text style={[
                      styles.subtitleText,
                      isDarkTheme && styles.darkSubtitleText
                    ]}>{subtitle}</Text>
                  )}
                </View>
              )}

              {/* Content */}
              <View style={styles.content}>{children}</View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

// Example usage components
export const ConfirmationModal = ({
  visible,
  onClose,
  onConfirm,
  title,
  message,
}) => {
  return (
    <PopupModal
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={message}
    >
      <View style={styles.buttonContainer}>
        <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.confirmButton} onPress={onConfirm}>
          <Text style={styles.confirmButtonText}>Confirm</Text>
        </TouchableOpacity>
      </View>
    </PopupModal>
  );
};

// New TestEndModal component matching the image design
export const TestEndModal = ({
  visible,
  onClose,
  onSubmit,
  title = "Do you want to end the test??",
  timeRemaining = "You still have 23 second remaining",
  message = "If you want to check your answer again, press cancel button. If you want to end the test and submit your answers you can press submit button.",
}) => {
  return (
    <PopupModal
      visible={visible}
      onClose={onClose}
      showCloseButton={false}
      backgroundColor="rgba(0, 0, 0, 0.7)"
      isDarkTheme={true}
    >
      {/* Title */}
      <Text style={styles.testEndTitle}>{title}</Text>
      
      {/* Time Remaining */}
      <Text style={styles.timeRemaining}>{timeRemaining}</Text>
      
      {/* Instruction Message */}
      <Text style={styles.testEndMessage}>{message}</Text>
      
      {/* Button Container */}
      <View style={styles.testEndButtonContainer}>
        <TouchableOpacity style={styles.testEndCancelButton} onPress={onClose}>
          <Text style={styles.testEndCancelButtonText}>CANCEL</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.testEndSubmitButton} onPress={onSubmit}>
          <Text style={styles.testEndSubmitButtonText}>SUBMIT</Text>
        </TouchableOpacity>
      </View>
    </PopupModal>
  );
};

export const InfoModal = ({
  visible,
  onClose,
  title,
  message,
  buttonText = "Got it",
}) => {
  return (
    <PopupModal
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={message}
    >
      <TouchableOpacity style={styles.primaryButton} onPress={onClose}>
        <Text style={styles.primaryButtonText}>{buttonText}</Text>
      </TouchableOpacity>
    </PopupModal>
  );
};

export const ErrorModal = ({
  visible,
  onClose,
  title,
  message,
  buttonText = "Try Again",
}) => {
  return (
    <PopupModal
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={message}
    >
      <View style={styles.errorIconContainer}>
        <Octicons name="alert" size={48} color="#FF4444" />
      </View>
      <TouchableOpacity style={styles.errorButton} onPress={onClose}>
        <Text style={styles.errorButtonText}>{buttonText}</Text>
      </TouchableOpacity>
    </PopupModal>
  );
};

export const EmailVerificationModal = ({
  visible,
  onClose,
  onResend,
  title = "Email Not Verified",
  message = "Please verify your email address to continue. Check your inbox for the verification link.",
  resendText = "Resend Email",
}) => {
  return (
    <PopupModal
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={message}
    >
      <View style={styles.buttonContainer}>
        <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
          <Text style={styles.cancelButtonText}>Close</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.confirmButton} onPress={onResend}>
          <Text style={styles.confirmButtonText}>{resendText}</Text>
        </TouchableOpacity>
      </View>
    </PopupModal>
  );
};

export const InputModal = ({
  visible,
  onClose,
  onSubmit,
  title,
  subtitle,
  placeholder,
  value,
  onChangeText,
  inputProps = {},
}) => {
  return (
    <PopupModal
      visible={visible}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
    >
      <View style={styles.inputContainer}>
        <View style={styles.inputWrapper}>
          <TextInput
            style={styles.textInput}
            placeholder={placeholder}
            placeholderTextColor="#666"
            value={value}
            onChangeText={onChangeText}
            autoFocus={true}
            {...inputProps}
          />
        </View>
      </View>

      <View style={styles.buttonContainer}>
        <TouchableOpacity style={styles.cancelButton} onPress={onClose}>
          <Text style={styles.cancelButtonText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.confirmButton} onPress={onSubmit}>
          <Text style={styles.confirmButtonText}>Submit</Text>
        </TouchableOpacity>
      </View>
    </PopupModal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  modalContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxWidth: 340,
    position: "relative",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.25,
    shadowRadius: 20,
    elevation: 15,
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  darkModalContainer: {
    backgroundColor: "#2C2C2C",
    borderColor: "#444444",
  },
  closeButton: {
    position: "absolute",
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#F6EFEF",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1,
  },
  header: {
    alignItems: "center",
    marginBottom: 24,
    paddingRight: 40, // Account for close button
  },
  titleText: {
    fontSize: 24,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
    marginBottom: 8,
  },
  darkTitleText: {
    color: "#FFFFFF",
  },
  subtitleText: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    lineHeight: 22,
  },
  darkSubtitleText: {
    color: "#CCCCCC",
  },
  content: {
    alignItems: "center",
  },
  buttonContainer: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  primaryButton: {
    backgroundColor: "#000",
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 32,
    alignItems: "center",
    minWidth: 120,
  },
  primaryButtonText: {
    color: "#F6EFEF",
    fontSize: 16,
    fontFamily: "IBM-Bold",
  },
  confirmButton: {
    flex: 1,
    backgroundColor: "#000",
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: "center",
  },
  confirmButtonText: {
    color: "#F6EFEF",
    fontSize: 16,
    fontFamily: "IBM-Bold",
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
    paddingVertical: 16,
    alignItems: "center",
  },
  cancelButtonText: {
    color: "#000",
    fontSize: 16,
    fontFamily: "IBM-Medium",
  },
  inputContainer: {
    width: "100%",
    marginBottom: 8,
  },
  inputWrapper: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
    paddingHorizontal: 16,
    paddingVertical: 4,
  },
  textInput: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#000",
    paddingVertical: 12,
    textAlign: "center",
  },
  errorIconContainer: {
    marginBottom: 16,
    alignItems: "center",
  },
  errorButton: {
    backgroundColor: "#FF4444",
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 32,
    alignItems: "center",
    minWidth: 120,
  },
  errorButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "IBM-Bold",
  },
  emailIconContainer: {
    marginBottom: 16,
    alignItems: "center",
  },
  // New styles for TestEndModal
  testEndTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
    textAlign: "center",
    marginBottom: 12,
  },
  timeRemaining: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#CCCCCC",
    textAlign: "center",
    marginBottom: 16,
  },
  testEndMessage: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#CCCCCC",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 24,
  },
  testEndButtonContainer: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  testEndCancelButton: {
    flex: 1,
    backgroundColor: "transparent",
    borderRadius: 8,
    borderColor: "#666666",
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: "center",
  },
  testEndCancelButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontFamily: "IBM-Bold",
    letterSpacing: 0.5,
  },
  testEndSubmitButton: {
    flex: 1,
    backgroundColor: "#4A90E2",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  testEndSubmitButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontFamily: "IBM-Bold",
    letterSpacing: 0.5,
  },
});

export default PopupModal;