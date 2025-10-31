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
  Modal,
  TextInput,
  Keyboard,
} from "react-native";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { 
  onAuthStateChanged, 
  User, 
  signOut, 
  updatePassword,
  updateEmail,
  reauthenticateWithCredential,
  EmailAuthProvider
} from "firebase/auth";
import { doc, getDoc, updateDoc, addDoc, collection, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../../db/firebase";
import { router } from "expo-router";
import { Octicons } from "@expo/vector-icons";

interface UserData {
  fullName: string;
  email: string;
  createdAt: string;
  uid: string;
  role: 'student' | 'teacher' | 'admin';
  phoneNumber?: string;
  institution?: string;
  subject?: string;
}

interface TeacherData {
  name: string;
  email: string;
  subject: string;
  subjectCode: string;
  teacherCode: string;
  uid: string;
  department: string;
  isActive: boolean;
  createdAt: any;
}

interface EmailChangeRequest {
  userId: string;
  currentEmail: string;
  newEmail: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: any;
  requestedBy: string;
  userType: 'student' | 'teacher';
}

export default function ProfileScreen({ navigation }: any) {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [teacherData, setTeacherData] = useState<TeacherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [isTeacher, setIsTeacher] = useState(false);
  
  // Password Change Modal States
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  
  // Email Change Modal States
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailReason, setEmailReason] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [emailLoading, setEmailLoading] = useState(false);
  
  // Email Change Request Modal States
  const [showEmailRequestModal, setShowEmailRequestModal] = useState(false);
  const [requestReason, setRequestReason] = useState("");
  const [requestLoading, setRequestLoading] = useState(false);

  const fontsLoaded = useLoadFonts();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("🔄 Auth state changed in ProfileScreen:", user?.email || "null");

      if (user) {
        setUser(user);
        await loadUserData(user);
      } else {
        setUser(null);
        setUserData(null);
        setTeacherData(null);
        setIsTeacher(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const loadUserData = async (user: User) => {
    try {
      // First, try to get teacher data
      console.log("🔍 Checking if user is a teacher...");
      const teacherDocRef = doc(db, "teachers", user.uid);
      const teacherDoc = await getDoc(teacherDocRef);

      if (teacherDoc.exists()) {
        // User is a teacher
        const teacherInfo = teacherDoc.data() as TeacherData;
        setTeacherData(teacherInfo);
        setIsTeacher(true);
        console.log("✅ Teacher data loaded:", teacherInfo.name, "Code:", teacherInfo.teacherCode);
        
        // Set userData from teacher data for consistency
        setUserData({
          fullName: teacherInfo.name,
          email: teacherInfo.email,
          createdAt: teacherInfo.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
          uid: teacherInfo.uid,
          role: 'teacher',
          subject: teacherInfo.subject,
        });
        return;
      }

      // If not a teacher, check users collection (students)
      console.log("🔍 Checking users collection...");
      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);

      if (userDoc.exists()) {
        const data = userDoc.data() as UserData;
        setUserData(data);
        setIsTeacher(false);
        console.log("✅ Student data loaded:", data.fullName, "Role:", data.role);
      } else {
        // Fallback for users not in either collection
        console.log("⚠️ No user document found in either collection");
        setUserData({
          fullName: user.displayName || "User",
          email: user.email || "",
          createdAt: user.metadata.creationTime || "",
          uid: user.uid,
          role: 'student' // Default role
        });
        setIsTeacher(false);
      }
    } catch (error) {
      console.error("❌ Error fetching user data:", error);
      // Set fallback data
      setUserData({
        fullName: user.displayName || "User",
        email: user.email || "",
        createdAt: user.metadata.creationTime || "",
        uid: user.uid,
        role: 'student'
      });
      setIsTeacher(false);
    }
  };

  // Check if user can change email directly (only teachers with teacherCode)
  const canChangeEmailDirectly = () => {
    return isTeacher && teacherData?.teacherCode;
  };

  // Handle Password Change
  const handlePasswordChange = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      Alert.alert("Error", "Please fill in all password fields");
      return;
    }

    if (newPassword !== confirmPassword) {
      Alert.alert("Error", "New passwords don't match");
      return;
    }

    if (newPassword.length < 6) {
      Alert.alert("Error", "Password must be at least 6 characters long");
      return;
    }

    if (!user) {
      Alert.alert("Error", "User not authenticated");
      return;
    }

    setPasswordLoading(true);

    try {
      // Re-authenticate user
      const credential = EmailAuthProvider.credential(user.email!, currentPassword);
      await reauthenticateWithCredential(user, credential);

      // Update password
      await updatePassword(user, newPassword);

      Alert.alert("Success", "Password updated successfully!", [
        {
          text: "OK",
          onPress: () => {
            setShowPasswordModal(false);
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
          }
        }
      ]);

    } catch (error: any) {
      console.error("Password change error:", error);
      let errorMessage = "Failed to update password";
      
      if (error.code === 'auth/wrong-password') {
        errorMessage = "Current password is incorrect";
      } else if (error.code === 'auth/weak-password') {
        errorMessage = "Password is too weak";
      } else if (error.code === 'auth/requires-recent-login') {
        errorMessage = "Please sign out and sign in again before changing password";
      }
      
      Alert.alert("Error", errorMessage);
    } finally {
      setPasswordLoading(false);
    }
  };

  // Handle Email Change (Teachers only)
  const handleEmailChange = async () => {
    if (!newEmail || !emailPassword) {
      Alert.alert("Error", "Please fill in all fields");
      return;
    }

    if (!user) {
      Alert.alert("Error", "User not authenticated");
      return;
    }

    setEmailLoading(true);

    try {
      // Re-authenticate user
      const credential = EmailAuthProvider.credential(user.email!, emailPassword);
      await reauthenticateWithCredential(user, credential);

      // Update email in Firebase Auth
      await updateEmail(user, newEmail);

      // Update email in teachers collection
      if (isTeacher && teacherData) {
        const teacherDocRef = doc(db, "teachers", user.uid);
        await updateDoc(teacherDocRef, {
          email: newEmail,
          updatedAt: serverTimestamp()
        });
      }

      // Update email in users collection if exists
      try {
        const userDocRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          await updateDoc(userDocRef, {
            email: newEmail,
            updatedAt: serverTimestamp()
          });
        }
      } catch (userUpdateError) {
        console.log("User doc doesn't exist in users collection, skipping update");
      }

      Alert.alert("Success", "Email updated successfully!", [
        {
          text: "OK",
          onPress: () => {
            setShowEmailModal(false);
            setNewEmail("");
            setEmailPassword("");
            setEmailReason("");
            // Refresh user data
            if (isTeacher && teacherData) {
              setTeacherData({ ...teacherData, email: newEmail });
            }
            setUserData(prev => prev ? { ...prev, email: newEmail } : null);
          }
        }
      ]);

    } catch (error: any) {
      console.error("Email change error:", error);
      let errorMessage = "Failed to update email";
      
      if (error.code === 'auth/wrong-password') {
        errorMessage = "Password is incorrect";
      } else if (error.code === 'auth/email-already-in-use') {
        errorMessage = "This email is already in use";
      } else if (error.code === 'auth/invalid-email') {
        errorMessage = "Invalid email address";
      } else if (error.code === 'auth/requires-recent-login') {
        errorMessage = "Please sign out and sign in again before changing email";
      }
      
      Alert.alert("Error", errorMessage);
    } finally {
      setEmailLoading(false);
    }
  };

  // Handle Email Change Request (Students)
  const handleEmailChangeRequest = async () => {
    if (!newEmail || !requestReason.trim()) {
      Alert.alert("Error", "Please fill in all fields");
      return;
    }

    if (!user || !userData) {
      Alert.alert("Error", "User not authenticated");
      return;
    }

    setRequestLoading(true);

    try {
      const emailChangeRequest: EmailChangeRequest = {
        userId: user.uid,
        currentEmail: user.email!,
        newEmail: newEmail,
        reason: requestReason.trim(),
        status: 'pending',
        requestedAt: serverTimestamp(),
        requestedBy: userData.fullName,
        userType: 'student'
      };

      await addDoc(collection(db, "emailChangeRequests"), emailChangeRequest);

      Alert.alert(
        "Request Submitted", 
        "Your email change request has been submitted to the admin for approval. You will be notified once it's reviewed.", 
        [
          {
            text: "OK",
            onPress: () => {
              setShowEmailRequestModal(false);
              setNewEmail("");
              setRequestReason("");
            }
          }
        ]
      );

    } catch (error: any) {
      console.error("Email change request error:", error);
      Alert.alert("Error", "Failed to submit email change request");
    } finally {
      setRequestLoading(false);
    }
  };

  const handleSignOut = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      {
        text: "Cancel",
        style: "cancel",
      },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: async () => {
          try {
            await signOut(auth);
            console.log("✅ User signed out successfully");
            router.replace("auth/login");
          } catch (error) {
            console.error("❌ Error signing out:", error);
            Alert.alert("Error", "Failed to sign out. Please try again.");
          }
        },
      },
    ]);
  };

  if (!fontsLoaded || loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#000" />
          <Text style={styles.loadingText}>Loading Profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const getUserInitials = () => {
    const name = isTeacher ? teacherData?.name : userData?.fullName;
    if (name) {
      const names = name.split(" ");
      if (names.length >= 2) {
        return (names[0][0] + names[1][0]).toUpperCase();
      }
      return names[0][0].toUpperCase();
    }
    return "U";
  };

  const getDisplayName = () => {
    return isTeacher ? teacherData?.name : userData?.fullName;
  };

  const getDisplayEmail = () => {
    return isTeacher ? teacherData?.email : userData?.email;
  };

  const getJoinDate = () => {
    if (isTeacher && teacherData?.createdAt) {
      return new Date(teacherData.createdAt).toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    } else if (userData?.createdAt) {
      return new Date(userData.createdAt).toLocaleDateString("en-US", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    }
    return "Recently";
  };

  const getRoleBadgeColor = () => {
    if (isTeacher) return '#4CAF50';
    return userData?.role === 'admin' ? '#FF6B47' : '#2196F3';
  };

  const getRoleIcon = () => {
    if (isTeacher) return '🧑‍🏫';
    return userData?.role === 'admin' ? '👑' : '👨‍🎓';
  };

  const getRoleText = () => {
    if (isTeacher) return 'TEACHER';
    return userData?.role?.toUpperCase() || 'STUDENT';
  };

  const developers = [
    { name: "Ghule Adity Annasaheb", role: "Frontend Developer" },
    { name: "Ghotekar Hrudyeshvar Laxman", role: "Lead Developer" },
    { name: "Dixit Sanskruti Audumbar", role: "UI/UX Designer" },
    { name: "Borade Shreya Santosh", role: "Backend Developer" },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <View style={styles.backButtonCircle}>
            <Octicons name="arrow-left" size={20} color="#000" />
          </View>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Profile Card */}
        <View style={styles.section}>
          <View style={styles.profileCard}>
            <View style={styles.profilePicLarge}>
              <Text style={styles.profileInitialsLarge}>
                {getUserInitials()}
              </Text>
            </View>
            <Text style={styles.profileName}>
              {getDisplayName() || "Loading..."}
            </Text>
            <Text style={styles.profileEmail}>{getDisplayEmail()}</Text>
            
            {/* Role Badge */}
            <View style={[styles.roleBadge, { backgroundColor: getRoleBadgeColor() }]}>
              <Text style={styles.roleIcon}>{getRoleIcon()}</Text>
              <Text style={styles.roleText}>
                {getRoleText()}
              </Text>
            </View>
            
            {/* Teacher Code Badge */}
            {isTeacher && teacherData?.teacherCode && (
              <View style={styles.teacherCodeBadge}>
                <Text style={styles.teacherCodeText}>
                  Code: {teacherData.teacherCode}
                </Text>
              </View>
            )}
            
            <View style={styles.joinedBadge}>
              <Text style={styles.joinedText}>Joined {getJoinDate()}</Text>
            </View>
          </View>
        </View>

        {/* Account Information */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Account Information</Text>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>👤</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Full Name</Text>
                  <Text style={styles.infoValue}>
                    {getDisplayName() || "Not set"}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>📧</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Email Address</Text>
                  <Text style={styles.infoValue}>
                    {getDisplayEmail() || "Not set"}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                style={styles.changeButton}
                onPress={() => {
                  if (canChangeEmailDirectly()) {
                    setShowEmailModal(true);
                  } else {
                    setShowEmailRequestModal(true);
                  }
                }}
              >
                <Text style={styles.changeButtonText}>
                  {canChangeEmailDirectly() ? "Change" : "Request"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Teacher-specific information */}
          {isTeacher && teacherData && (
            <>
              <View style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <View style={styles.infoLeft}>
                    <Text style={styles.infoIcon}>📚</Text>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>Subject</Text>
                      <Text style={styles.infoValue}>
                        {teacherData.subject} ({teacherData.subjectCode})
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <View style={styles.infoLeft}>
                    <Text style={styles.infoIcon}>🏫</Text>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>Department</Text>
                      <Text style={styles.infoValue}>
                        {teacherData.department || "Not set"}
                      </Text>
                    </View>
                  </View>
                </View>
              </View>

              <View style={styles.infoCard}>
                <View style={styles.infoRow}>
                  <View style={styles.infoLeft}>
                    <Text style={styles.infoIcon}>🏷️</Text>
                    <View style={styles.infoContent}>
                      <Text style={styles.infoLabel}>Teacher Code</Text>
                      <Text style={styles.infoValue}>
                        {teacherData.teacherCode}
                      </Text>
                    </View>
                  </View>
                  <View style={[styles.statusBadge, { 
                    backgroundColor: teacherData.isActive ? '#4CAF50' : '#FF6B6B' 
                  }]}>
                    <Text style={styles.statusText}>
                      {teacherData.isActive ? 'Active' : 'Inactive'}
                    </Text>
                  </View>
                </View>
              </View>
            </>
          )}

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>📱</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Role</Text>
                  <Text style={styles.infoValue}>
                    {getRoleText()}
                  </Text>
                </View>
              </View>
              <View style={[styles.roleMiniCBadge, { backgroundColor: getRoleBadgeColor() }]}>
                <Text style={styles.roleMiniText}>{getRoleIcon()}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Security Settings */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Security Settings</Text>
          </View>

          <TouchableOpacity
            style={styles.securityCard}
            onPress={() => setShowPasswordModal(true)}
          >
            <View style={styles.securityLeft}>
              <Text style={styles.securityIcon}>🔒</Text>
              <View style={styles.securityContent}>
                <Text style={styles.securityLabel}>Change Password</Text>
                <Text style={styles.securityDesc}>
                  Update your account password for better security
                </Text>
              </View>
            </View>
            <Octicons name="chevron-right" size={16} color="#666" />
          </TouchableOpacity>

          {/* Permission Notice */}
          <View style={styles.permissionNotice}>
            <Text style={styles.permissionIcon}>ℹ️</Text>
            <View style={styles.permissionContent}>
              <Text style={styles.permissionTitle}>Access Control Policy</Text>
              <Text style={styles.permissionText}>
                {canChangeEmailDirectly() 
                  ? "As a teacher, you can change your email address directly without admin approval." 
                  : "Students need admin approval to change email addresses. Teachers can change their email directly."
                }
              </Text>
            </View>
          </View>
        </View>

        {/* Developers Section */}
        <View style={styles.section}>
          <View style={styles.developersSection}>
            <Text style={styles.developersTitle}>Developed By</Text>

            {developers.map((developer, index) => (
              <TouchableOpacity
                key={index}
                style={styles.developerCard}
                activeOpacity={0.7}
              >
                <View style={styles.developerLeft}>
                  <View style={styles.developerAvatar}>
                    <Text style={styles.developerInitials}>
                      {developer.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .substring(0, 2)}
                    </Text>
                  </View>
                  <View style={styles.developerInfo}>
                    <Text style={styles.developerName}>{developer.name}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Sign Out */}
        <View style={styles.section}>
          <TouchableOpacity
            style={styles.signOutButton}
            onPress={handleSignOut}
          >
            <Text style={styles.signOutButtonText}>Sign Out</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Password Change Modal */}
      <Modal
        visible={showPasswordModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowPasswordModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.passwordModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change Password</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowPasswordModal(false)}
              >
                <Octicons name="x" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalContent}>
              <Text style={styles.modalDescription}>
                Enter your current password and choose a new one
              </Text>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Current Password</Text>
                <TextInput
                  style={styles.passwordInput}
                  value={currentPassword}
                  onChangeText={setCurrentPassword}
                  secureTextEntry
                  placeholder="Enter current password"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>New Password</Text>
                <TextInput
                  style={styles.passwordInput}
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  placeholder="Enter new password (min 6 characters)"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Confirm New Password</Text>
                <TextInput
                  style={styles.passwordInput}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  placeholder="Confirm new password"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setShowPasswordModal(false)}
                  disabled={passwordLoading}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.updateButton, passwordLoading && styles.updateButtonDisabled]}
                  onPress={handlePasswordChange}
                  disabled={passwordLoading}
                >
                  {passwordLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.updateButtonText}>Update Password</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Email Change Modal (Teachers only) */}
      <Modal
        visible={showEmailModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowEmailModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.passwordModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Change Email</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowEmailModal(false)}
              >
                <Octicons name="x" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalContent}>
              <Text style={styles.modalDescription}>
                Enter your new email address and current password
              </Text>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>New Email Address</Text>
                <TextInput
                  style={styles.passwordInput}
                  value={newEmail}
                  onChangeText={setNewEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="Enter new email address"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Current Password</Text>
                <TextInput
                  style={styles.passwordInput}
                  value={emailPassword}
                  onChangeText={setEmailPassword}
                  secureTextEntry
                  placeholder="Enter your current password"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Reason for Change (Optional)</Text>
                <TextInput
                  style={styles.reasonInput}
                  value={emailReason}
                  onChangeText={setEmailReason}
                  multiline
                  numberOfLines={3}
                  placeholder="Briefly explain why you're changing your email"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setShowEmailModal(false)}
                  disabled={emailLoading}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.updateButton, emailLoading && styles.updateButtonDisabled]}
                  onPress={handleEmailChange}
                  disabled={emailLoading}
                >
                  {emailLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.updateButtonText}>Update Email</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Email Change Request Modal (Students) */}
      <Modal
        visible={showEmailRequestModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowEmailRequestModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.passwordModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Request Email Change</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowEmailRequestModal(false)}
              >
                <Octicons name="x" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.modalContent}>
              <Text style={styles.modalDescription}>
                Submit a request to change your email address. Admin approval is required.
              </Text>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Current Email</Text>
                <Text style={styles.currentEmailText}>{getDisplayEmail()}</Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>New Email Address</Text>
                <TextInput
                  style={styles.passwordInput}
                  value={newEmail}
                  onChangeText={setNewEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="Enter new email address"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Reason for Change *</Text>
                <TextInput
                  style={styles.reasonInput}
                  value={requestReason}
                  onChangeText={setRequestReason}
                  multiline
                  numberOfLines={4}
                  placeholder="Please explain why you need to change your email address. This will help the admin process your request."
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.requestNotice}>
                <Text style={styles.requestNoticeText}>
                  📝 Your request will be reviewed by an admin. You'll be notified once it's approved or rejected.
                </Text>
              </View>

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => setShowEmailRequestModal(false)}
                  disabled={requestLoading}
                >
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.requestButton, requestLoading && styles.updateButtonDisabled]}
                  onPress={handleEmailChangeRequest}
                  disabled={requestLoading}
                >
                  {requestLoading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.updateButtonText}>Submit Request</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>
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
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F6EFEF",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  headerRight: {
    width: 40,
  },
  content: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 100,
  },
  section: {
    marginBottom: 28,
    paddingHorizontal: 20,
  },
  profileCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  profilePicLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FF6B47",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  profileInitialsLarge: {
    fontSize: 28,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  profileName: {
    fontSize: 24,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 12,
  },
  roleBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginBottom: 8,
  },
  roleIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  roleText: {
    fontSize: 12,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  teacherCodeBadge: {
    backgroundColor: "#E8F5E8",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: "#4CAF50",
    marginBottom: 8,
  },
  teacherCodeText: {
    fontSize: 12,
    fontFamily: "IBM-Bold",
    color: "#4CAF50",
  },
  joinedBadge: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 15,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  joinedText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#000",
  },
  sectionHeader: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  infoCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  infoLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  infoIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  infoContent: {
    flex: 1,
  },
  infoLabel: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
  },
  changeButton: {
    backgroundColor: "#FF6B47",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  changeButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "IBM-Medium",
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  roleMiniCBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
  },
  roleMiniText: {
    fontSize: 14,
  },
  securityCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  securityLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  securityIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  securityContent: {
    flex: 1,
  },
  securityLabel: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  securityDesc: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  permissionNotice: {
    backgroundColor: "#E3F2FD",
    borderRadius: 12,
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: "#BBDEFB",
  },
  permissionIcon: {
    fontSize: 16,
    marginRight: 12,
    marginTop: 2,
  },
  permissionContent: {
    flex: 1,
  },
  permissionTitle: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#1976D2",
    marginBottom: 4,
  },
  permissionText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#1976D2",
    lineHeight: 16,
  },
  developersSection: {
    marginBottom: 16,
  },
  developersTitle: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 12,
  },
  developerCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  developerLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  developerAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#4A90E2",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  developerInitials: {
    fontSize: 14,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  developerInfo: {
    flex: 1,
  },
  developerName: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  signOutButton: {
    backgroundColor: "#FF6B47",
    paddingVertical: 16,
    borderRadius: 25,
    alignItems: "center",
  },
  signOutButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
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

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  passwordModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    marginHorizontal: 20,
    maxHeight: "80%",
    width: "90%",
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  closeButton: {
    padding: 4,
  },
  modalContent: {
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  modalDescription: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 24,
    lineHeight: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 8,
  },
  passwordInput: {
    borderWidth: 2,
    borderColor: "#E0E0E0",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    backgroundColor: "#F9F9F9",
  },
  reasonInput: {
    borderWidth: 2,
    borderColor: "#E0E0E0",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 14,
    fontFamily: "IBM-Regular",
    backgroundColor: "#F9F9F9",
    textAlignVertical: "top",
    minHeight: 80,
  },
  currentEmailText: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    backgroundColor: "#F0F0F0",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  requestNotice: {
    backgroundColor: "#FFF3E0",
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#FFB74D",
  },
  requestNoticeText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#E65100",
    lineHeight: 16,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    paddingTop: 16,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#E0E0E0",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
  },
  cancelButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  updateButton: {
    flex: 1,
    backgroundColor: "#FF6B47",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
  },
  updateButtonDisabled: {
    backgroundColor: "#999",
    opacity: 0.6,
  },
  updateButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },
  requestButton: {
    flex: 1,
    backgroundColor: "#2196F3",
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
  },
});
