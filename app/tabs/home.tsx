// screens/Homescreen.tsx (Enhanced with Compact and List Views for Student Submissions)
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
  Image,
  Dimensions,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { InfoModal } from "../../components/modal";
import { onAuthStateChanged, User } from "firebase/auth";
import { 
  doc, 
  getDoc, 
  collection, 
  query, 
  where, 
  orderBy, 
  getDocs,
  onSnapshot 
} from "firebase/firestore";
import { auth, db } from "../../db/firebase";
import { router } from "expo-router";
import {
  getStorage,
  ref,
  listAll,
  getMetadata,
  getDownloadURL,
  deleteObject,
} from "firebase/storage";

const { width } = Dimensions.get("window");

interface UserData {
  fullName: string;
  email: string;
  createdAt: string;
  uid: string;
  userType?: 'student' | 'teacher';
  teacherCode?: string; // For teachers
  name?: string; // For teachers
  subject?: string; // For teachers
  department?: string; // For teachers
}

interface StudentSubmission {
  id: string;
  submissionId: string;
  studentName: string;
  rollNumber: string;
  subject: string;
  marks: number;
  totalMarks: number;
  percentage: number;
  documentType: string;
  teacherCode: string;
  teacherName: string;
  submittedAt: Date;
  imageUrl?: string;
  excelFileUrl?: string;
  processed: boolean;
  questionMarks?: {
    q1?: { a?: number; b?: number; c?: number };
    q2?: { a?: number; b?: number; c?: number };
    q3?: { a?: number; b?: number; c?: number };
  };
}

interface TeacherExcelFile {
  name: string;
  downloadURL: string;
  size: number;
  timeCreated: string;
  fullPath: string;
  studentCount?: number;
}

type ViewMode = 'compact' | 'list';

export default function Homescreen() {
  const [showInfo, setShowInfo] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  
  // Student-specific states
  const [studentSubmissions, setStudentSubmissions] = useState<StudentSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('list'); // New state for view mode
  
  // Teacher-specific states  
  const [teacherExcelFiles, setTeacherExcelFiles] = useState<TeacherExcelFile[]>([]);
  const [loadingTeacherFiles, setLoadingTeacherFiles] = useState(false);
  const [teacherSubmissions, setTeacherSubmissions] = useState<StudentSubmission[]>([]);
  
  const fontsLoaded = useLoadFonts();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("🔄 Auth state changed in HomeScreen:", user?.email || "null");

      if (user) {
        setUser(user);
        await loadUserData(user);
      } else {
        setUser(null);
        setUserData(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Load data based on user role
  useEffect(() => {
    if (!loading && userData) {
      if (userData.userType === 'student') {
        loadStudentSubmissions();
      } else if (userData.userType === 'teacher') {
        loadTeacherData();
      }
    }
  }, [loading, userData]);

  const loadUserData = async (user: User) => {
    try {
      // First, check if user is a teacher
      const teachersRef = collection(db, 'teachers');
      const teacherQuery = query(teachersRef, where('uid', '==', user.uid));
      const teacherSnapshot = await getDocs(teacherQuery);
      
      if (!teacherSnapshot.empty) {
        // User is a teacher
        const teacherData = teacherSnapshot.docs[0].data();
        setUserData({
          fullName: teacherData.name,
          email: teacherData.email,
          createdAt: teacherData.createdAt,
          uid: user.uid,
          userType: 'teacher',
          teacherCode: teacherData.teacherCode,
          name: teacherData.name,
          subject: teacherData.subject,
          department: teacherData.department,
        });
        console.log("✅ Teacher data loaded:", teacherData.name);
        return;
      }
      
      // If not a teacher, check regular users collection (students)
      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);

      if (userDoc.exists()) {
        const data = userDoc.data();
        setUserData({
          ...data as UserData,
          userType: 'student',
        });
        console.log("✅ Student data loaded:", data.fullName);
      } else {
        // Default fallback for new users
        setUserData({
          fullName: user.displayName || "User",
          email: user.email || "",
          createdAt: user.metadata.creationTime || "",
          uid: user.uid,
          userType: 'student',
        });
      }
    } catch (error) {
      console.error("❌ Error fetching user data:", error);
      setUserData({
        fullName: user.displayName || "User",
        email: user.email || "",
        createdAt: user.metadata.creationTime || "",
        uid: user.uid,
        userType: 'student',
      });
    }
  };

  // Load student's own submissions only
  const loadStudentSubmissions = async () => {
    if (!userData || userData.userType !== 'student') return;
    
    try {
      setLoadingSubmissions(true);
      console.log("🔄 Loading student submissions for:", userData.fullName);

      // Query all teacher submissions to find this student's data
      const teachersRef = collection(db, 'teachers');
      const teachersSnapshot = await getDocs(teachersRef);
      
      let allStudentSubmissions: StudentSubmission[] = [];

      for (const teacherDoc of teachersSnapshot.docs) {
        const teacherData = teacherDoc.data();
        const teacherCode = teacherData.teacherCode;
        try {
          const paths = [
            `teacher-submissions/${teacherCode}/submissions`,
            `teacher-submissions/${teacherCode}/practicals`,
          ];

          for (const path of paths) {
            const submissionsRef = collection(db, path);
            const studentQuery = query(
              submissionsRef,
              where("submittedBy", "==", user?.uid)
            );
            const submissionsSnapshot = await getDocs(studentQuery);

            const teacherSubmissions = submissionsSnapshot.docs.map((d) => ({
              id: d.id,
              ...d.data(),
              submittedAt: d.data().submittedAt?.toDate() || new Date(),
            })) as StudentSubmission[];

            allStudentSubmissions = [...allStudentSubmissions, ...teacherSubmissions];
          }
        } catch (error) {
          // ignore errors for this teacher's subcollections
        }
      }

      // Sort all submissions by date
      allStudentSubmissions.sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
      
      setStudentSubmissions(allStudentSubmissions);
      console.log(`✅ Loaded ${allStudentSubmissions.length} submissions for student`);
    } catch (error) {
      console.error("❌ Error loading student submissions:", error);
    } finally {
      setLoadingSubmissions(false);
    }
  };

  // Load teacher's Excel files and submissions
const loadTeacherData = async () => {
  if (!userData || userData.userType !== "teacher" || !userData.teacherCode) return;

  try {
    setLoadingTeacherFiles(true);
    console.log("🔄 Loading teacher data for:", userData.teacherCode);

    const storage = getStorage();
    const basePath = `teacher-files/${userData.teacherCode}`;
    const excelFolders = ["excel-files", "practicals", "marksheets"]; // ✅ check both

    const fileDetails: TeacherExcelFile[] = [];

    for (const folder of excelFolders) {
      const folderRef = ref(storage, `${basePath}/${folder}/`);

      try {
        const listResult = await listAll(folderRef);

        for (const itemRef of listResult.items) {
          if (itemRef.name.endsWith(".xlsx")) {
            try {
              const [metadata, downloadURL] = await Promise.all([
                getMetadata(itemRef),
                getDownloadURL(itemRef),
              ]);

              // Count students only for master-type files
              let studentCount = 0;
              if (
                itemRef.name.includes("Master.xlsx") ||
                itemRef.name.includes("Marks_Sheet.xlsx") ||
                itemRef.name.includes("Manual_Tracker.xlsx")  
              ) {
                studentCount = await getStudentCountFromExcel(downloadURL);
              }

              fileDetails.push({
                name: itemRef.name,
                downloadURL,
                size: metadata.size,
                timeCreated: metadata.timeCreated,
                fullPath: itemRef.fullPath,
                folderName: folder, // optional if you want to label which folder it's from
                studentCount,
              });
            } catch (error) {
              console.error(`Error getting file info for ${itemRef.name}:`, error);
            }
          }
        }
      } catch (folderError) {
        console.warn(`⚠️ Skipping folder ${folder}:`, folderError);
      }
    }

    // Sort files by creation time (latest first)
    fileDetails.sort(
      (a, b) => new Date(b.timeCreated).getTime() - new Date(a.timeCreated).getTime()
    );

    setTeacherExcelFiles(fileDetails);

    // ✅ Load submissions
    const submissionsRef = collection(db, `teacher-submissions/${userData.teacherCode}/submissions`);
    const submissionsQuery = query(submissionsRef, orderBy("submittedAt", "desc"));

    const unsubscribeSubmissions = onSnapshot(submissionsQuery, (snapshot) => {
      const submissions = snapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
        submittedAt: doc.data().submittedAt?.toDate() || new Date(),
      })) as StudentSubmission[];

      setTeacherSubmissions(submissions);
    });

    console.log(`✅ Loaded ${fileDetails.length} total Excel files for teacher`);
    return unsubscribeSubmissions;
  } catch (error) {
    console.error("❌ Error loading teacher data:", error);
  } finally {
    setLoadingTeacherFiles(false);
  }
};



  const getStudentCountFromExcel = async (downloadURL: string): Promise<number> => {
    try {
      // For now, return a placeholder count based on file analysis
      // You can implement XLSX parsing here if needed
      return Math.floor(Math.random() * 50) + 1; // Placeholder
    } catch (error) {
      return 0;
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatDate = (dateString: string | Date): string => {
    const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatDateCompact = (dateString: string | Date): string => {
    const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
    return date.toLocaleDateString("en-US", {
      month: "numeric",
      day: "numeric",
    });
  };

  const getGradeColor = (percentage: number): string => {
    if (percentage >= 90) return "#00B386"; // A grade - Green
    if (percentage >= 80) return "#4A90E2"; // B grade - Blue
    if (percentage >= 70) return "#FF9500"; // C grade - Orange
    if (percentage >= 60) return "#FF6B47"; // D grade - Red-Orange
    return "#FF6B6B"; // F grade - Red
  };

  const handleFilePress = (file: TeacherExcelFile) => {
    router.push({
      pathname: "/screens/ExcelViewer",
      params: {
        downloadURL: file.downloadURL,
        fileName: file.name,
        fileSize: file.size.toString(),
        timeCreated: file.timeCreated,
      },
    });
  };

  const handleSubmissionPress = (submission: StudentSubmission) => {
    let questionBreakdown = '';
    if (submission.questionMarks) {
      const q1Total = (submission.questionMarks.q1?.a || 0) + (submission.questionMarks.q1?.b || 0) + (submission.questionMarks.q1?.c || 0);
      const q2Total = (submission.questionMarks.q2?.a || 0) + (submission.questionMarks.q2?.b || 0) + (submission.questionMarks.q2?.c || 0);
      const q3Total = (submission.questionMarks.q3?.a || 0) + (submission.questionMarks.q3?.b || 0) + (submission.questionMarks.q3?.c || 0);
      
      questionBreakdown = `\n\nQuestion-wise Marks:\n• Q1: ${q1Total} (${submission.questionMarks.q1?.a || 0}, ${submission.questionMarks.q1?.b || 0}, ${submission.questionMarks.q1?.c || 0})\n• Q2: ${q2Total} (${submission.questionMarks.q2?.a || 0}, ${submission.questionMarks.q2?.b || 0}, ${submission.questionMarks.q2?.c || 0})\n• Q3: ${q3Total} (${submission.questionMarks.q3?.a || 0}, ${submission.questionMarks.q3?.b || 0}, ${submission.questionMarks.q3?.c || 0})`;
    }


  Alert.alert(
  "📊 Submission Details",
  `🎓 Student: ${submission.studentName}\n🎫 Roll No: ${submission.rollNumber || 'N/A'}\n📚 Subject: ${submission.subject}\n👨‍🏫 Teacher: ${submission.teacherName}\n📊 Marks: ${submission.marks}/${submission.totalMarks} (${submission.percentage}%)\n📄 Document: ${submission.documentType === 'practical_record' ? 'Practical Record' : 'Answer Sheet'}\n📅 Submitted: ${formatDate(submission.submittedAt)}${questionBreakdown}`,
  [
    { text: "OK" },
    // submission.imageUrl ? {
    //   text: "View Image",
    //   onPress: () => {
    //     router.push({
    //       pathname: "/screens/ImageViewer",
    //       params: {
    //         imageUrl: submission.imageUrl,
    //         title: `${submission.studentName} - ${submission.subject}`,
    //         studentName: submission.studentName,
    //         subject: submission.subject,
    //         rollNumber: submission.rollNumber || 'N/A',
    //         marks: `${submission.marks}/${submission.totalMarks} (${submission.percentage.toFixed(1)}%)`,
    //         teacherName: submission.teacherName,
    //       },
    //     });
    //   }
    // } : undefined,
  ].filter(Boolean)
);

  };

  const handleDeleteTeacherFile = (file: TeacherExcelFile) => {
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
              const storage = getStorage();
              const fileRef = ref(storage, file.fullPath);
              await deleteObject(fileRef);
              
              // Refresh teacher data
              await loadTeacherData();
              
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

  // COMPACT VIEW - Student Submission Render Function
  const renderStudentSubmissionCompact = ({ item }: { item: StudentSubmission }) => (
    <TouchableOpacity
      style={styles.compactCard}
      onPress={() => handleSubmissionPress(item)}
      activeOpacity={0.7}
    >
      <View style={styles.compactHeader}>
        <View style={[styles.compactGradeCircle, { backgroundColor: getGradeColor(item.percentage) }]}>
          <Text style={styles.compactGradeText}>
            {item.percentage >= 90 ? 'A' : 
             item.percentage >= 80 ? 'B' : 
             item.percentage >= 70 ? 'C' : 
             item.percentage >= 60 ? 'D' : 'F'}
          </Text>
        </View>
        <View style={styles.compactInfo}>
          <Text style={styles.compactSubject} numberOfLines={1}>{item.subject}</Text>
          <Text style={styles.compactTeacher} numberOfLines={1}>👨‍🏫 {item.teacherName}</Text>
        </View>
        <Text style={styles.compactDate}>{formatDateCompact(item.submittedAt)}</Text>
      </View>
      
      <View style={styles.compactFooter}>
        <Text style={styles.compactMarks}>
          {item.marks}/{item.totalMarks}
        </Text>
        <Text style={styles.compactPercentage}>
          {item.percentage}%
        </Text>
        {item.documentType === 'practical_record' && (
          <View style={styles.compactBadge}>
            <Text style={styles.compactBadgeText}>LAB</Text>
          </View>
        )}
        {item.imageUrl && (
          <Octicons name="image" size={12} color="#999" />
        )}
      </View>
    </TouchableOpacity>
  );

  // LIST VIEW - Student Submission Render Function
  const renderStudentSubmissionList = ({ item }: { item: StudentSubmission }) => (
    <TouchableOpacity
      style={styles.submissionCard}
      onPress={() => handleSubmissionPress(item)}
      activeOpacity={0.7}
    >
      <View style={styles.submissionHeader}>
        <View style={styles.submissionTypeIcon}>
          <Octicons 
            name={item.documentType === 'practical_record' ? 'book' : 'file-text'} 
            size={20} 
            color="#00B386" 
          />
        </View>
        <View style={styles.submissionInfo}>
          <Text style={styles.submissionSubject}>{item.subject}</Text>
          <Text style={styles.submissionTeacher}>👨‍🏫 {item.teacherName}</Text>
          {item.rollNumber && (
            <Text style={styles.submissionRollNo}>🎫 Roll: {item.rollNumber}</Text>
          )}
        </View>
        {/* <View style={styles.submissionRight}>
          <Text style={styles.submissionDate}>{formatDate(item.submittedAt)}</Text>
          <View style={[styles.gradeIndicator, { backgroundColor: getGradeColor(item.percentage) }]}>
            <Text style={styles.gradeIndicatorText}>
              {item.percentage >= 90 ? 'A' : 
               item.percentage >= 80 ? 'B' : 
               item.percentage >= 70 ? 'C' : 
               item.percentage >= 60 ? 'D' : 'F'}
            </Text>
          </View>
        </View> */}
      </View>
      
      <View style={styles.submissionDetails}>
        <View style={styles.marksContainer}>
          {/* <Text style={[styles.marksText, { color: getGradeColor(item.percentage) }]}>
            {item.marks}/{item.totalMarks} ({item.percentage.toFixed(1)}%)
          </Text>
          <Text style={styles.documentTypeText}>
            {item.documentType === 'practical_record' ? '🧪 Practical Record' : '📝 Answer Sheet'}
          </Text> */}
        </View>
        
        {/* Question-wise marks display */}
        {item.questionMarks && (
          <View style={styles.questionMarksContainer}>
            <Text style={styles.questionMarksTitle}>Question-wise Marks:</Text>
            <View style={styles.questionMarksRow}>
              {item.questionMarks.q1 && (
                <Text style={styles.questionMarkItem}>
                  Q1: {(item.questionMarks.q1.a || 0) + (item.questionMarks.q1.b || 0) + (item.questionMarks.q1.c || 0)}
                </Text>
              )}
              {item.questionMarks.q2 && (
                <Text style={styles.questionMarkItem}>
                  Q2: {(item.questionMarks.q2.a || 0) + (item.questionMarks.q2.b || 0) + (item.questionMarks.q2.c || 0)}
                </Text>
              )}
              {item.questionMarks.q3 && (
                <Text style={styles.questionMarkItem}>
                  Q3: {(item.questionMarks.q3.a || 0) + (item.questionMarks.q3.b || 0) + (item.questionMarks.q3.c || 0)}
                </Text>
              )}
            </View>
          </View>
        )}
        
        {item.imageUrl && (
          <View style={styles.imageIndicator}>
            <Octicons name="image" size={14} color="#666" />
            <Text style={styles.imageIndicatorText}>Image Available</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  const renderTeacherFile = ({ item }: { item: TeacherExcelFile }) => (
    <TouchableOpacity
      style={styles.fileCard}
      onPress={() => handleFilePress(item)}
      activeOpacity={0.7}
    >
      <View style={styles.fileIcon}>
        <Octicons name="file-excel" size={24} color="#00B386" />
      </View>
      <View style={styles.fileInfo}>
        <Text style={styles.fileName} numberOfLines={1}>
          {item.name.replace(".xlsx", "")}
        </Text>
        <Text style={styles.fileDetails}>
          {formatFileSize(item.size)} • {formatDate(item.timeCreated)}
          {item.studentCount !== undefined && ` • ${item.studentCount} students`}
        </Text>
      </View>
      <View style={styles.fileActions}>
        <TouchableOpacity
          style={styles.fileAction}
          onPress={() => handleFilePress(item)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Octicons name="eye" size={16} color="#4A90E2" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.fileAction}
          onPress={() => handleDeleteTeacherFile(item)}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Octicons name="trash" size={16} color="#FF6B6B" />
        </TouchableOpacity>
      </View>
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
    if (userData?.name) {
      return userData.name.split(" ")[0];
    }
    return "User";
  };

  const getUserInitials = () => {
    const name = userData?.fullName || userData?.name || "User";
    const names = name.split(" ");
    if (names.length >= 2) {
      return (names[0][0] + names[1][0]).toUpperCase();
    }
    return names[0][0].toUpperCase();
  };

  const getUserDisplayName = () => {
    return userData?.fullName || userData?.name || "Loading...";
  };

  const isTeacher = userData?.userType === 'teacher';
  const isStudent = userData?.userType === 'student';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.pointsNumber}>Hey,</Text>
          <Text style={styles.grabText}>
            {getUserDisplayName()}
          </Text>
          {isTeacher && (
            <Text style={styles.roleText}>
              👨‍🏫 Teacher • {userData?.subject}
            </Text>
          )}
          {isStudent && (
            <Text style={styles.roleText}>🎓 Student</Text>
          )}
        </View>
        <TouchableOpacity
          style={[styles.profilePic, isTeacher && styles.teacherProfilePic]}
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
          <View style={[styles.userInfoCard, isTeacher && styles.teacherInfoCard]}>
            <View style={styles.userInfoLeft}>
              <Text style={styles.welcomeBackText}>
                Welcome back, {getFirstName()}!
              </Text>
              <Text style={styles.memberSinceText}>
                {isTeacher ? `👨‍🏫 Teacher Code: ${userData?.teacherCode}` : 
                 `🎓 Member since ${userData?.createdAt
                   ? new Date(userData.createdAt).toLocaleDateString("en-US", {
                       month: "long",
                       year: "numeric",
                     })
                   : "recently"}`}
              </Text>
            </View>
            <View style={styles.userInfoRight}>
              <Text style={styles.userInfoIcon}>
                {isTeacher ? "👨‍🏫" : "🎓"}
              </Text>
            </View>
          </View>
        </View>

        {/* Student Submissions Section (Students Only) */}
        {isStudent && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                📊 My Submissions ({studentSubmissions.length})
              </Text>
              <View style={styles.sectionHeaderRight}>
                {/* View Mode Toggle */}
                <View style={styles.viewToggle}>
                  <TouchableOpacity
                    style={[styles.viewToggleButton, viewMode === 'compact' && styles.viewToggleButtonActive]}
                    onPress={() => setViewMode('compact')}
                  >
                    <Octicons name="apps" size={16} color={viewMode === 'compact' ? '#FFF' : '#666'} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.viewToggleButton, viewMode === 'list' && styles.viewToggleButtonActive]}
                    onPress={() => setViewMode('list')}
                  >
                    <Octicons name="list-unordered" size={16} color={viewMode === 'list' ? '#FFF' : '#666'} />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  onPress={loadStudentSubmissions}
                  style={styles.refreshButton}
                >
                  <Octicons name="sync" size={18} color="#666" />
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.filesContainer}>
              {loadingSubmissions ? (
                <View style={styles.filesLoading}>
                  <ActivityIndicator size="small" color="#666" />
                  <Text style={styles.filesLoadingText}>
                    Loading your submissions...
                  </Text>
                </View>
              ) : studentSubmissions.length > 0 ? (
                <FlatList
                  data={studentSubmissions}
                  renderItem={viewMode === 'compact' ? renderStudentSubmissionCompact : renderStudentSubmissionList}
                  keyExtractor={(item) => item.id}
                  scrollEnabled={false}
                  showsVerticalScrollIndicator={false}
                  numColumns={viewMode === 'compact' ? 2 : 1}
                  key={viewMode} // Force re-render when view mode changes
                  columnWrapperStyle={viewMode === 'compact' ? styles.compactRow : undefined}
                />
              ) : (
                <View style={styles.emptyState}>
                  <Octicons name="inbox" size={48} color="#CCC" />
                  <Text style={styles.emptyStateTitle}>No Submissions Yet</Text>
                  <Text style={styles.emptyStateText}>
                    Your submitted exam sheets will appear here
                  </Text>
                  <TouchableOpacity
                    style={styles.scanButton}
                    onPress={() => router.push("/tabs/scan")}
                  >
                    <Octicons name="plus" size={16} color="#FFF" />
                    <Text style={styles.scanButtonText}>Submit First Exam</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}

        {/* Teacher Excel Files Section (Teachers Only) */}
        {isTeacher && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>
                📁 My Excel Files ({teacherExcelFiles.length})
              </Text>
              <TouchableOpacity
                onPress={loadTeacherData}
                style={styles.refreshButton}
              >
                <Octicons name="sync" size={18} color="#666" />
              </TouchableOpacity>
            </View>

            <View style={styles.filesContainer}>
              {loadingTeacherFiles ? (
                <View style={styles.filesLoading}>
                  <ActivityIndicator size="small" color="#666" />
                  <Text style={styles.filesLoadingText}>
                    Loading your Excel files...
                  </Text>
                </View>
              ) : teacherExcelFiles.length > 0 ? (
                <FlatList
                  data={teacherExcelFiles}
                  renderItem={renderTeacherFile}
                  keyExtractor={(item) => item.fullPath}
                  scrollEnabled={false}
                  showsVerticalScrollIndicator={false}
                />
              ) : (
                <View style={styles.emptyState}>
                  <Octicons name="file-excel" size={48} color="#CCC" />
                  <Text style={styles.emptyStateTitle}>No Excel Files Yet</Text>
                  <Text style={styles.emptyStateText}>
                    Student submissions will generate Excel files here
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// Enhanced styles with compact and list view support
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
  roleText: {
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
  teacherProfilePic: {
    backgroundColor: "#00B386",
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
  teacherInfoCard: {
    backgroundColor: "#F0FDF4",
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
  sectionHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  viewToggle: {
    flexDirection: "row",
    backgroundColor: "#F0F0F0",
    borderRadius: 8,
    padding: 2,
  },
  viewToggleButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  viewToggleButtonActive: {
    backgroundColor: "#000",
  },
  refreshButton: {
    padding: 8,
  },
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

  // COMPACT VIEW STYLES
  compactRow: {
    justifyContent: "space-between",
  },
  compactCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderColor: "#0000001a",
    borderWidth: 1,
    width: (width - 72) / 2, // Account for padding and gap
  },
  compactHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  compactGradeCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 8,
  },
  compactGradeText: {
    fontSize: 12,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  compactInfo: {
    flex: 1,
  },
  compactSubject: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  compactTeacher: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  compactDate: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#999",
  },
  compactFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  compactMarks: {
    fontSize: 11,
    fontFamily: "IBM-Medium",
    color: "#000",
  },
  compactPercentage: {
    fontSize: 11,
    fontFamily: "IBM-Bold",
    color: "#00B386",
  },
  compactBadge: {
    backgroundColor: "#FF6B47",
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  compactBadgeText: {
    fontSize: 8,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },

  // LIST VIEW STYLES (Enhanced)
  submissionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  submissionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  submissionTypeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#E8F8F5",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  submissionInfo: {
    flex: 1,
  },
  submissionSubject: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  submissionTeacher: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 2,
  },
  submissionRollNo: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#999",
  },
  submissionRight: {
    alignItems: "flex-end",
  },
  submissionDate: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#999",
    marginBottom: 4,
  },
  gradeIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },
  gradeIndicatorText: {
    fontSize: 12,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  submissionDetails: {
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
    paddingTop: 12,
  },
  marksContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  marksText: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
  },
  documentTypeText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  questionMarksContainer: {
    backgroundColor: "#F8F9FA",
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
  },
  questionMarksTitle: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#333",
    marginBottom: 4,
  },
  questionMarksRow: {
    flexDirection: "row",
    gap: 12,
  },
  questionMarkItem: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  imageIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  imageIndicatorText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },

  // COMMON STYLES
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
  fileActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  fileAction: {
    padding: 8,
    marginLeft: 4,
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
    marginBottom: 20,
  },
  scanButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#000",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  scanButtonText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#FFF",
  },
});
