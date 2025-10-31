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
  Dimensions,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { onAuthStateChanged, User } from "firebase/auth";
import { 
  doc, 
  getDoc, 
  collection, 
  query, 
  where, 
  getDocs,
  orderBy
} from "firebase/firestore";
import { auth, db } from "../../db/firebase";
import { router } from "expo-router";
import { useAuth } from "../../hooks/useAuth";

const { width } = Dimensions.get("window");

interface UserData {
  fullName: string;
  email: string;
  createdAt: string;
  uid: string;
  userType?: 'student' | 'teacher';
  teacherCode?: string;
  role?: 'student' | 'teacher' | 'admin';
}

interface Subject {
  id: string;
  name: string;
  code: string;
  teacherName: string;
  class: string;
  totalStudents: number;
  totalSubmissions: number;
  pendingSubmissions: number;
  pendingQueries: number;
  lastUpdated: string;
  color: string;
  teacherId: string;
  teacherCode: string;
  department: string;
  semester: string;
}

interface TeacherStats {
  totalSubjects: number;
  totalStudents: number;
  totalSubmissions: number;
  pendingQueries: number;
  pendingSubmissions: number;
}

type ViewMode = 'grid' | 'list';

function SubmissionScreen() {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<UserData | null>(null);
  const [loading, setLoading] = useState(true);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [teacherStats, setTeacherStats] = useState<TeacherStats | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  
  const fontsLoaded = useLoadFonts();
  const { isTeacher } = useAuth();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("🔄 Auth state changed in SubmissionScreen:", user?.email || "null");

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

  // Load user data and determine role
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
          role: 'teacher',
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
          role: 'student',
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
          role: 'student',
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
        role: 'student',
      });
    }
  };

  // Load subjects based on user role
  useEffect(() => {
    if (!loading && userData) {
      if (userData.userType === 'teacher') {
        loadTeacherSubjects();
        loadTeacherStats();
      } else {
        loadAllSubjects(); // Students see all teachers
      }
    }
  }, [loading, userData]);

  // Load teacher's own subjects only
  const loadTeacherSubjects = async () => {
  try {
    setLoadingSubjects(true);
    console.log("🔄 Loading subjects for teacher:", userData?.teacherCode);

    if (!userData?.teacherCode) {
      console.log("⚠️ No teacher code found");
      setSubjects([]);
      return;
    }

    // Query teachers collection to get teacher's subject information
    const teachersRef = collection(db, 'teachers');
    const teacherQuery = query(teachersRef, where('teacherCode', '==', userData.teacherCode));
    const teacherSnapshot = await getDocs(teacherQuery);

    if (teacherSnapshot.empty) {
      console.log("⚠️ No teacher found with code:", userData.teacherCode);
      setSubjects([]);
      return;
    }

    const teacherData = teacherSnapshot.docs[0].data();
    console.log("✅ Teacher data loaded:", teacherData);

    // Get counts for this teacher
    const submissionsRef = collection(db, 'teacher-submissions');
    const submissionsQuery = query(
      submissionsRef, 
      where('teacherCode', '==', userData.teacherCode)
    );
    const submissionsSnapshot = await getDocs(submissionsQuery);
    const totalSubmissions = submissionsSnapshot.size;

    // Get pending queries count
    const queriesRef = collection(db, 'queries');
    const queriesQuery = query(
      queriesRef,
      where('teacherCode', '==', userData.teacherCode),
      where('status', '==', 'pending')
    );
    const queriesSnapshot = await getDocs(queriesQuery);
    const pendingQueries = queriesSnapshot.size;

    // Get unique students count from submissions
    const studentsSet = new Set();
    submissionsSnapshot.docs.forEach(doc => {
      const data = doc.data();
      if (data.submittedBy) {
        studentsSet.add(data.submittedBy);
      }
    });
    const totalStudents = studentsSet.size;

    // Create subject object from teacher data
    const subject: Subject = {
      id: teacherSnapshot.docs[0].id,
      name: teacherData.subject || "Subject",
      code: teacherData.subjectCode || "CODE",
      teacherName: teacherData.name || "Teacher",
      class: teacherData.department || "Department",
      totalStudents: totalStudents,
      totalSubmissions: totalSubmissions,
      pendingSubmissions: 0, // Calculate if needed
      pendingQueries: pendingQueries,
      lastUpdated: teacherData.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
      color: getColorForSubject(teacherData.subjectCode || ""),
      teacherId: teacherData.uid,
      teacherCode: teacherData.teacherCode,
      department: teacherData.department || "Department",
      semester: "VII", // Add semester field to teacher doc if needed
    };

    setSubjects([subject]);
    console.log(`✅ Loaded subject for teacher:`, subject.name);

  } catch (error) {
    console.error("❌ Error loading teacher subjects:", error);
    Alert.alert("Error", "Failed to load your subjects. Please try again.");
    setSubjects([]);
  } finally {
    setLoadingSubjects(false);
  }
};


  const loadAllSubjects = async () => {
  try {
    setLoadingSubjects(true);
    console.log("🔄 Loading all subjects for student...");

    // Get all teachers from Firebase
    const teachersRef = collection(db, 'teachers');
    const teachersQuery = query(teachersRef, where('isActive', '==', true));
    const teachersSnapshot = await getDocs(teachersQuery);

    if (teachersSnapshot.empty) {
      console.log("⚠️ No active teachers found");
      setSubjects([]);
      return;
    }

    console.log(`📚 Found ${teachersSnapshot.size} active teachers`);

    // Process each teacher into a subject
    const subjectsPromises = teachersSnapshot.docs.map(async (teacherDoc) => {
      const teacherData = teacherDoc.data();
      
      try {
        // Get submissions count for this teacher
        const submissionsRef = collection(db, 'teacher-submissions');
        const submissionsQuery = query(
          submissionsRef,
          where('teacherCode', '==', teacherData.teacherCode)
        );
        const submissionsSnapshot = await getDocs(submissionsQuery);
        const totalSubmissions = submissionsSnapshot.size;

        // Get pending queries count
        const queriesRef = collection(db, 'queries');
        const queriesQuery = query(
          queriesRef,
          where('teacherCode', '==', teacherData.teacherCode),
          where('status', '==', 'pending')
        );
        const queriesSnapshot = await getDocs(queriesQuery);
        const pendingQueries = queriesSnapshot.size;

        // Get unique students count
        const studentsSet = new Set();
        submissionsSnapshot.docs.forEach(doc => {
          const data = doc.data();
          if (data.submittedBy) {
            studentsSet.add(data.submittedBy);
          }
        });
        const totalStudents = studentsSet.size;

        return {
          id: teacherDoc.id,
          name: teacherData.subject || "Subject",
          code: teacherData.subjectCode || "CODE",
          teacherName: teacherData.name || "Teacher",
          class: teacherData.department || "Department",
          totalStudents: totalStudents,
          totalSubmissions: totalSubmissions,
          pendingSubmissions: 0,
          pendingQueries: pendingQueries,
          lastUpdated: teacherData.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
          color: getColorForSubject(teacherData.subjectCode || ""),
          teacherId: teacherData.uid,
          teacherCode: teacherData.teacherCode,
          department: teacherData.department || "Department",
          semester: "VII",
        } as Subject;
      } catch (error) {
        console.error(`❌ Error processing teacher ${teacherData.name}:`, error);
        // Return basic subject info even if stats fail
        return {
          id: teacherDoc.id,
          name: teacherData.subject || "Subject",
          code: teacherData.subjectCode || "CODE",
          teacherName: teacherData.name || "Teacher",
          class: teacherData.department || "Department",
          totalStudents: 0,
          totalSubmissions: 0,
          pendingSubmissions: 0,
          pendingQueries: 0,
          lastUpdated: teacherData.createdAt?.toDate?.()?.toISOString() || new Date().toISOString(),
          color: getColorForSubject(teacherData.subjectCode || ""),
          teacherId: teacherData.uid,
          teacherCode: teacherData.teacherCode,
          department: teacherData.department || "Department",
          semester: "VII",
        } as Subject;
      }
    });

    const allSubjects = await Promise.all(subjectsPromises);
    
    // Sort by name
    allSubjects.sort((a, b) => a.name.localeCompare(b.name));

    setSubjects(allSubjects);
    console.log(`✅ Loaded ${allSubjects.length} subjects from Firebase`);

  } catch (error) {
    console.error("❌ Error loading subjects:", error);
    Alert.alert("Error", "Failed to load subjects. Please check your internet connection.");
    setSubjects([]);
  } finally {
    setLoadingSubjects(false);
  }
};

const getColorForSubject = (subjectCode: string): string => {
  const colors: { [key: string]: string } = {
    'AJP': '#4A90E2',
    'PHP': '#FF6B6B',
    'ML': '#00B386',
    'ST': '#9B59B6',
    'IOM': '#FF9F43',
  };

  // Extract the subject abbreviation from subjectCode (e.g., "ST" from "ST401")
  const codePrefix = subjectCode.replace(/\d+/g, '');
  return colors[codePrefix] || '#4A90E2'; // Default to blue if not found
};

  // Load teacher statistics
  const loadTeacherStats = async () => {
    if (userData?.userType !== 'teacher') return;

    try {
      // Calculate stats for teacher
      const stats: TeacherStats = {
        totalSubjects: 1, // Based on teacher's subjects
        totalStudents: 40,
        totalSubmissions: 102,
        pendingQueries: 5,
        pendingSubmissions: 12,
      };

      setTeacherStats(stats);
    } catch (error) {
      console.error("❌ Error loading teacher stats:", error);
    }
  };

  const formatDate = (dateString: string): string => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return "Today";
    } else if (diffDays === 1) {
      return "Yesterday";
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    }
  };


  const handleSubjectPress = (subject: Subject) => {
    // Navigate to subject details/submissions page
    router.push({
      pathname: "/screens/ScanScreen",
      params: {
        subjectId: subject.id,
        subjectName: subject.name,
        subjectCode: subject.code,
        teacherId: subject.teacherId,
        teachercode: subject.teacherCode,
      },
    });
  };

  // Grid view render function
  const renderSubjectGrid = ({ item }: { item: Subject }) => (
    <TouchableOpacity
      style={styles.gridCard}
      onPress={() => handleSubjectPress(item)}
      activeOpacity={0.7}
    >
      <View style={[styles.gridIcon, { backgroundColor: `${item.color}20` }]}>
        <Octicons name="book" size={24} color={item.color} />
      </View>
      <Text style={styles.gridSubjectName} numberOfLines={2}>
        {item.name}
      </Text>
      <Text style={styles.gridTeacher} numberOfLines={1}>
        👨‍🏫 {item.teacherName}
      </Text>
      <Text style={styles.gridCode}>{item.code}</Text>
      
      <View style={styles.gridStats}>
        <View style={styles.gridStatItem}>
          <Text style={styles.gridStatNumber}>{item.totalStudents}</Text>
          <Text style={styles.gridStatLabel}>Students</Text>
        </View>
        {item.pendingQueries > 0 && (
          <View style={styles.gridPendingBadge}>
            <Text style={styles.gridPendingText}>{item.pendingQueries} queries</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  // List view render function
  const renderSubjectList = ({ item }: { item: Subject }) => (
    <TouchableOpacity
      style={styles.subjectCard}
      onPress={() => handleSubjectPress(item)}
      activeOpacity={0.7}
    >
      <View style={[styles.subjectIcon, { backgroundColor: `${item.color}20` }]}>
        <Octicons name="book" size={24} color={item.color} />
      </View>
      <View style={styles.subjectInfo}>
        <Text style={styles.subjectName} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={styles.subjectTeacher}>👨‍🏫 Prof. {item.teacherName}</Text>
        <Text style={styles.subjectCode}>{item.code} • {item.department}</Text>
        
       
      </View>
      <View style={styles.subjectArrow}>
        <Octicons name="chevron-right" size={20} color="#999" />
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

  const getUserInitials = () => {
    if (userData?.fullName) {
      const names = userData.fullName.split(" ");
      if (names.length >= 2) {
        return (names[0][0] + names[1][0]).toUpperCase();
      }
      return names[0][0].toUpperCase();
    }
    return "U";
  };

  const isTeacherRole = userData?.userType === 'teacher';
  const isStudentRole = userData?.userType === 'student';

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.pointsNumber}>
            {isTeacherRole ? "My Subjects" : "All Subjects"}
          </Text>
          <Text style={styles.grabText}>
            {isTeacherRole ? "Your teaching subjects" : "Browse all teachers and subjects"}
          </Text>
          <Text style={styles.roleIndicator}>
            {isTeacherRole ? "👨‍🏫 Teacher Portal" : "🎓 Student Portal"}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.profilePic, isTeacherRole && styles.teacherProfilePic]}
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
        {/* Teacher Stats Card */}
        {/* {isTeacherRole && teacherStats && (
          <View style={styles.section}>
            <View style={styles.statsCard}>
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{teacherStats.totalSubjects}</Text>
                <Text style={styles.statLabel}>Subjects</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{teacherStats.totalStudents}</Text>
                <Text style={styles.statLabel}>Students</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={styles.statNumber}>{teacherStats.totalSubmissions}</Text>
                <Text style={styles.statLabel}>Submissions</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statBox}>
                <Text style={[styles.statNumber, styles.pendingNumber]}>
                  {teacherStats.pendingQueries}
                </Text>
                <Text style={styles.statLabel}>Pending</Text>
              </View>
            </View>
          </View>
        )} */}

        {/* Teacher Quick Actions */}
        {/* {isTeacherRole && (
          <View style={styles.section}>
            <View style={styles.quickActionsCard}>
              <TouchableOpacity 
                style={styles.quickAction}
                onPress={() => router.push("/screens/scan")}
              >
                <View style={styles.quickActionIcon}>
                  <Octicons name="device-camera" size={20} color="#FFF" />
                </View>
                <Text style={styles.quickActionText}>Scan Sheets</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.quickAction}
                onPress={() => router.push("/screens/submissions")}
              >
                <View style={styles.quickActionIcon}>
                  <Octicons name="upload" size={20} color="#FFF" />
                </View>
                <Text style={styles.quickActionText}>View Submissions</Text>
              </TouchableOpacity>

              <TouchableOpacity 
                style={styles.quickAction}
                onPress={() => router.push("/screens/queries")}
              >
                <View style={styles.quickActionIcon}>
                  <Octicons name="comment-discussion" size={20} color="#FFF" />
                </View>
                <Text style={styles.quickActionText}>Student Queries</Text>
              </TouchableOpacity>
            </View>
          </View>
        )} */}
        
        {/* Subjects List */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {isTeacherRole 
                ? `📚 My Subjects (${subjects.length})` 
                : `👨‍🏫 All Teachers (${subjects.length})`
              }
            </Text>
            <View style={styles.sectionHeaderRight}>
              {/* View Mode Toggle */}
              <View style={styles.viewToggle}>
                <TouchableOpacity
                  style={[styles.viewToggleButton, viewMode === 'grid' && styles.viewToggleButtonActive]}
                  onPress={() => setViewMode('grid')}
                >
                  <Octicons name="apps" size={16} color={viewMode === 'grid' ? '#FFF' : '#666'} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.viewToggleButton, viewMode === 'list' && styles.viewToggleButtonActive]}
                  onPress={() => setViewMode('list')}
                >
                  <Octicons name="list-unordered" size={16} color={viewMode === 'list' ? '#FFF' : '#666'} />
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.subjectsContainer}>
            {loadingSubjects ? (
              <View style={styles.subjectsLoading}>
                <ActivityIndicator size="small" color="#666" />
                <Text style={styles.subjectsLoadingText}>
                  Loading {isTeacherRole ? "your subjects" : "all subjects"}...
                </Text>
              </View>
            ) : subjects.length > 0 ? (
              <FlatList
                data={subjects}
                renderItem={viewMode === 'grid' ? renderSubjectGrid : renderSubjectList}
                keyExtractor={(item) => item.id}
                scrollEnabled={false}
                showsVerticalScrollIndicator={false}
                numColumns={viewMode === 'grid' ? 2 : 1}
                key={viewMode}
                columnWrapperStyle={viewMode === 'grid' ? styles.gridRow : undefined}
              />
            ) : (
              <View style={styles.emptyState}>
                <Octicons name="book" size={48} color="#CCC" />
                <Text style={styles.emptyStateTitle}>
                  {isTeacherRole ? "No Subjects Assigned" : "No Subjects Found"}
                </Text>
                <Text style={styles.emptyStateText}>
                  {isTeacherRole 
                    ? "Your assigned subjects will appear here" 
                    : "Available subjects will appear here"
                  }
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Student Info Card */}
        {isStudentRole && (
          <View style={styles.section}>
            <View style={styles.infoCard}>
              <View style={styles.infoIcon}>
                <Octicons name="info" size={20} color="#4A90E2" />
              </View>
              <View style={styles.infoContent}>
                <Text style={styles.infoTitle}>📝 How to Submit</Text>
                <Text style={styles.infoText}>
                  Tap on any subject to view that teacher's portal. You can submit assignments, 
                  ask queries about marks, and track your submissions.
                </Text>
              </View>
            </View>
          </View>
        )}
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
  roleIndicator: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginTop: 4,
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

  // Stats Card
  statsCard: {
    backgroundColor: "#F0FDF4",
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#00B386",
    borderWidth: 2,
  },
  statBox: {
    flex: 1,
    alignItems: "center",
  },
  statNumber: {
    fontSize: 28,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  pendingNumber: {
    color: "#FF6B6B",
  },
  statLabel: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  statDivider: {
    width: 1,
    height: 40,
    backgroundColor: "#00B38650",
  },

  // Quick Actions
  quickActionsCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
    flexDirection: "row",
    gap: 12,
  },
  quickAction: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  quickActionIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#000",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  quickActionText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
  },

  // Subjects Container
  subjectsContainer: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  subjectsLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 20,
  },
  subjectsLoadingText: {
    marginLeft: 12,
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },

  // GRID VIEW STYLES
  gridRow: {
    justifyContent: "space-between",
  },
  gridCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderColor: "#0000001a",
    borderWidth: 1,
    width: (width - 72) / 2, // Account for padding and gap
  },
  gridIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
    alignSelf: "center",
  },
  gridSubjectName: {
    fontSize: 14,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
    marginBottom: 6,
    minHeight: 36,
  },
  gridTeacher: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    marginBottom: 4,
  },
  gridCode: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#999",
    textAlign: "center",
    marginBottom: 12,
  },
  gridStats: {
    alignItems: "center",
    gap: 6,
  },
  gridStatItem: {
    alignItems: "center",
  },
  gridStatNumber: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  gridStatLabel: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  gridPendingBadge: {
    backgroundColor: "#FF6B6B",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  gridPendingText: {
    fontSize: 9,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },

  // LIST VIEW STYLES
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  subjectIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  subjectInfo: {
    flex: 1,
  },
  subjectName: {
    fontSize: 15,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 2,
  },
  subjectTeacher: {
    fontSize: 13,
    fontFamily: "IBM-Medium",
    color: "#4A90E2",
    marginBottom: 2,
  },
  subjectCode: {
    fontSize: 13,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 6,
  },
  statsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  statItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  statText: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  pendingBadge: {
    backgroundColor: "#FFF5F5",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  pendingText: {
    fontSize: 11,
    fontFamily: "IBM-Medium",
    color: "#FF6B6B",
  },
  subjectArrow: {
    marginLeft: 8,
  },

  // Info Card (Students)
  infoCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "flex-start",
    borderColor: "#4A90E2",
    borderWidth: 1,
  },
  infoIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#E3F2FD",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  infoContent: {
    flex: 1,
  },
  infoTitle: {
    fontSize: 14,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  infoText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    lineHeight: 16,
  },

  // Empty State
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
  },
});

export default SubmissionScreen;
