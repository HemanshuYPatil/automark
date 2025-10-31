import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  StatusBar,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { useLocalSearchParams, router } from "expo-router";
import { 
  collection, 
  getDocs, 
  query, 
  where, 
  addDoc, 
  updateDoc, 
  doc, 
  orderBy, 
  serverTimestamp,
  onSnapshot 
} from "firebase/firestore";
import { db, auth } from "../../db/firebase";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { useAuth } from "../../hooks/useAuth";

interface QueryItem {
  id: string;
  studentName: string;
  rollNo: string;
  message: string;
  status: 'pending' | 'resolved' | 'rejected';
  queryType: 'marks_change' | 'general' | 'attendance' | 'technical';
  priority: 'low' | 'medium' | 'high';
  createdAt: Date;
  updatedAt: Date;
  teacherResponse?: string;
  studentId: string;
  subjectId: string;
  teacherId: string;
  currentMarks?: number;
  requestedMarks?: number;
  reason?: string;
}

interface QueryFormData {
  queryType: QueryItem['queryType'];
  message: string;
  priority: QueryItem['priority'];
  currentMarks?: string;
  requestedMarks?: string;
  reason?: string;
}

function ScanScreen() {
  const { subjectId, subjectName, subjectCode, teacherId ,teachercode} = useLocalSearchParams();
  const [loading, setLoading] = useState(true);
  const [queries, setQueries] = useState<QueryItem[]>([]);
  const [showQueryModal, setShowQueryModal] = useState(false);
  const [showResponseModal, setShowResponseModal] = useState(false);
  const [selectedQuery, setSelectedQuery] = useState<QueryItem | null>(null);
  const [teacherResponse, setTeacherResponse] = useState("");
  const [submittingQuery, setSubmittingQuery] = useState(false);
  const [respondingToQuery, setRespondingToQuery] = useState(false);
  
  // Query form states
  const [queryForm, setQueryForm] = useState<QueryFormData>({
    queryType: 'general',
    message: '',
    priority: 'medium',
    currentMarks: '',
    requestedMarks: '',
    reason: '',
  });

  const fontsLoaded = useLoadFonts();
  const { user, isTeacher } = useAuth();

  useEffect(() => {
    loadQueries();
  }, []);

  const loadQueries = async () => {
    try {
      const queriesRef = collection(db, "queries");
      let q;
      console.log(subjectId);
      if (isTeacher) {
        // Teachers see all queries for their subject
        q = query(
          queriesRef,
          where("teacherId", "==", subjectId),
          // where("teacherId", "==", teacherId),
          orderBy("createdAt", "desc")
        );
      } else {
        // Students see only their own queries for this subject
        q = query(
          queriesRef,
          where("subjectId", "==", subjectId),
          where("studentId", "==", user?.uid),
          orderBy("createdAt", "desc")
        );
      }

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const data = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
          createdAt: doc.data().createdAt?.toDate() || new Date(),
          updatedAt: doc.data().updatedAt?.toDate() || new Date(),
        })) as QueryItem[];
        
        setQueries(data);
        setLoading(false);
      });

      return unsubscribe;
    } catch (error) {
      console.error("❌ Error loading queries:", error);
      Alert.alert("Error", "Failed to load queries");
      setLoading(false);
    }
  };

  const handleViewMarks = () => {
    router.push({
      pathname: "/screens/teacherMarks",
      params: { subjectId, subjectName, teacherId },
    });
  };
  const handleScanMarksheet = () => {

    router.push({
      pathname: "/screens/scan",
      params: { subjectId, subjectName, teacherId ,teachercode},
    });
  };

  const handleManualScan = () => {
    router.push({
      pathname: "/screens/AssignmentScanScreen",
      params: { subjectId, subjectName, teacherId,teachercode },
    });
  };

  const handleSubmitQuery = async () => {
  if (!queryForm.message.trim()) {
    Alert.alert("Error", "Please enter your query message");
    return;
  }

  if (queryForm.queryType === 'marks_change' && (!queryForm.currentMarks || !queryForm.requestedMarks)) {
    Alert.alert("Error", "Please fill in current and requested marks for marks change queries");
    return;
  }

  setSubmittingQuery(true);

  try {
    // FIXED: Clean the data to remove undefined values
    const queryData: any = {
      studentName: user?.displayName || user?.email || "Student",
      rollNo: user?.rollNo || "N/A",
      message: queryForm.message.trim(),
      queryType: queryForm.queryType,
      status: 'pending',
      priority: queryForm.priority,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      studentId: user?.uid || "",
      subjectId: subjectId as string,
      teacherId: teacherId as string,
    };

    // FIXED: Only add optional fields if they have valid values
    if (queryForm.currentMarks && queryForm.currentMarks.trim() !== '') {
      queryData.currentMarks = parseFloat(queryForm.currentMarks);
    }

    if (queryForm.requestedMarks && queryForm.requestedMarks.trim() !== '') {
      queryData.requestedMarks = parseFloat(queryForm.requestedMarks);
    }

    if (queryForm.reason && queryForm.reason.trim() !== '') {
      queryData.reason = queryForm.reason.trim();
    }

    // FIXED: Remove any undefined values before sending to Firebase
    const cleanedData = Object.keys(queryData).reduce((acc, key) => {
      if (queryData[key] !== undefined && queryData[key] !== null) {
        acc[key] = queryData[key];
      }
      return acc;
    }, {} as any);

    console.log("Submitting query data:", cleanedData); // For debugging

    await addDoc(collection(db, "queries"), cleanedData);

    Alert.alert(
      "✅ Query Submitted",
      `Your ${getQueryTypeLabel(queryForm.queryType)} query has been submitted to the teacher. You'll be notified when they respond.`,
      [{ text: "OK", onPress: () => setShowQueryModal(false) }]
    );

    // Reset form
    setQueryForm({
      queryType: 'general',
      message: '',
      priority: 'medium',
      currentMarks: '',
      requestedMarks: '',
      reason: '',
    });

  } catch (error) {
    console.error("Error submitting query:", error);
    Alert.alert("Error", "Failed to submit query. Please try again.");
  } finally {
    setSubmittingQuery(false);
  }
};


  const handleRespondToQuery = async (newStatus: QueryItem['status']) => {
    if (!selectedQuery) return;

    if (newStatus === 'resolved' && !teacherResponse.trim()) {
      Alert.alert("Error", "Please provide a response before resolving the query");
      return;
    }

    setRespondingToQuery(true);

    try {
      const queryRef = doc(db, "queries", selectedQuery.id);
      await updateDoc(queryRef, {
        status: newStatus,
        teacherResponse: teacherResponse.trim() || undefined,
        updatedAt: serverTimestamp(),
      });

      Alert.alert(
        "✅ Query Updated",
        `Query has been marked as ${newStatus}. The student will be notified.`,
        [{ text: "OK", onPress: () => setShowResponseModal(false) }]
      );

      setTeacherResponse("");
      setSelectedQuery(null);

    } catch (error) {
      console.error("Error updating query:", error);
      Alert.alert("Error", "Failed to update query. Please try again.");
    } finally {
      setRespondingToQuery(false);
    }
  };

  const getQueryTypeLabel = (type: QueryItem['queryType']): string => {
    const labels = {
      'marks_change': 'Marks Change Request',
      'general': 'General Query',
      'attendance': 'Attendance Issue',
      'technical': 'Technical Issue',
    };
    return labels[type] || 'Query';
  };

  const getStatusColor = (status: QueryItem['status']): string => {
    const colors = {
      'pending': '#FF9500',
      'resolved': '#00B386',
      'rejected': '#FF6B6B',
    };
    return colors[status] || '#666';
  };

  const handleQueryPress = (query: QueryItem) => {
    if (isTeacher) {
      setSelectedQuery(query);
      setShowResponseModal(true);
    } else {
      // Student view query details
      Alert.alert(
        `📋 ${getQueryTypeLabel(query.queryType)}`,
        `Status: ${query.status.toUpperCase()}\nSubmitted: ${query.createdAt.toLocaleDateString()}\n\n📝 Your Message:\n${query.message}${
          query.queryType === 'marks_change' && query.currentMarks && query.requestedMarks 
            ? `\n\n📊 Marks Change:\nCurrent: ${query.currentMarks}\nRequested: ${query.requestedMarks}` 
            : ''
        }${
          query.reason ? `\n\n💭 Reason:\n${query.reason}` : ''
        }${
          query.teacherResponse ? `\n\n👨‍🏫 Teacher Response:\n${query.teacherResponse}` : '\n\n⏳ Waiting for teacher response...'
        }`,
        [{ text: "OK" }]
      );
    }
  };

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

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Octicons name="chevron-left" size={28} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{subjectName}</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {
          !isTeacher && (
            <View style={styles.quickActionsCard}>
          <TouchableOpacity style={styles.quickAction} onPress={handleScanMarksheet}>
            <View style={[styles.quickIcon, { backgroundColor: "#4A90E220" }]}>
              <Octicons name="device-camera" size={24} color="#4A90E2" />
            </View>
            <Text style={styles.quickText}>Marksheet Scan</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.quickAction} onPress={handleManualScan}>
            <View style={[styles.quickIcon, { backgroundColor: "#9B59B620" }]}>
              <Octicons name="note" size={24} color="#9B59B6" />
            </View>
            <Text style={styles.quickText}>Manual Scan</Text>
          </TouchableOpacity>

          
        </View>
          )
        }

        {/* Queries Section */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderWithButton}>
            <Text style={styles.sectionTitle}>
              {isTeacher ? `Student Queries (${queries.length})` : `My Queries (${queries.length})`}
            </Text>
            {/* Plus button for students only */}
            {!isTeacher && (
              <TouchableOpacity
                style={styles.addQueryButton}
                onPress={() => setShowQueryModal(true)}
              >
                <Octicons name="plus" size={20} color="#FFF" />
              </TouchableOpacity>
            )}
          </View>

          {queries.length === 0 ? (
            <View style={styles.emptyState}>
              <Octicons name="comment-discussion" size={40} color="#CCC" />
              <Text style={styles.emptyText}>
                {isTeacher ? "No student queries yet" : "No queries submitted yet"}
              </Text>
              {!isTeacher && (
                <TouchableOpacity
                  style={styles.submitFirstQueryButton}
                  onPress={() => setShowQueryModal(true)}
                >
                  <Octicons name="plus" size={16} color="#FFF" />
                  <Text style={styles.submitFirstQueryText}>Submit First Query</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            queries.map((q) => (
              <TouchableOpacity
                key={q.id}
                style={styles.queryCard}
                onPress={() => handleQueryPress(q)}
                activeOpacity={0.7}
              >
                <View style={styles.queryLeft}>
                  <Text style={styles.queryName}>
                    {isTeacher ? `${q.studentName} (${q.rollNo})` : getQueryTypeLabel(q.queryType)}
                  </Text>
                  <Text style={styles.queryMsg} numberOfLines={2}>
                    {q.message}
                  </Text>
                  {q.teacherResponse && !isTeacher && (
                    <View style={styles.responsePreview}>
                      <Text style={styles.responseLabel}>👨‍🏫 Response:</Text>
                      <Text style={styles.responseText} numberOfLines={1}>
                        {q.teacherResponse}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.queryRight}>
                  <View
                    style={[
                      styles.queryStatus,
                      { backgroundColor: getStatusColor(q.status) + "20" },
                    ]}
                  >
                    <Text
                      style={[
                        styles.queryStatusText,
                        { color: getStatusColor(q.status) },
                      ]}
                    >
                      {q.status.toUpperCase()}
                    </Text>
                  </View>
                  {q.queryType === 'marks_change' && q.currentMarks && q.requestedMarks && (
                    <Text style={styles.marksChange}>
                      {q.currentMarks} → {q.requestedMarks}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      </ScrollView>

      {/* Student Query Submission Modal */}
      <Modal
        visible={showQueryModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowQueryModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.queryModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>📝 Submit Query</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowQueryModal(false)}
              >
                <Octicons name="x" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
              {/* Query Type Selection */}
              <Text style={styles.formLabel}>Query Type *</Text>
              <View style={styles.queryTypeContainer}>
                {[
                  { type: 'marks_change', label: 'Marks Change', icon: 'number' },
                  { type: 'general', label: 'General Query', icon: 'comment-discussion' },
                  { type: 'attendance', label: 'Attendance', icon: 'calendar' },
                  { type: 'technical', label: 'Technical Issue', icon: 'tools' },
                ].map((option) => (
                  <TouchableOpacity
                    key={option.type}
                    style={[
                      styles.queryTypeOption,
                      queryForm.queryType === option.type && styles.queryTypeOptionSelected
                    ]}
                    onPress={() => setQueryForm(prev => ({ ...prev, queryType: option.type as QueryItem['queryType'] }))}
                  >
                    <Octicons 
                      name={option.icon as any} 
                      size={16} 
                      color={queryForm.queryType === option.type ? '#FFF' : '#666'} 
                    />
                    <Text style={[
                      styles.queryTypeText,
                      queryForm.queryType === option.type && styles.queryTypeTextSelected
                    ]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Marks Change Specific Fields */}
              {queryForm.queryType === 'marks_change' && (
                <View style={styles.marksChangeSection}>
                  <View style={styles.marksRow}>
                    <View style={styles.marksField}>
                      <Text style={styles.formLabel}>Current Marks *</Text>
                      <TextInput
                        style={styles.formInput}
                        value={queryForm.currentMarks}
                        onChangeText={(text) => setQueryForm(prev => ({ ...prev, currentMarks: text }))}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={styles.marksField}>
                      <Text style={styles.formLabel}>Requested Marks *</Text>
                      <TextInput
                        style={styles.formInput}
                        value={queryForm.requestedMarks}
                        onChangeText={(text) => setQueryForm(prev => ({ ...prev, requestedMarks: text }))}
                        placeholder="0"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>
                  
                  <Text style={styles.formLabel}>Reason for Change *</Text>
                  <TextInput
                    style={styles.reasonInput}
                    value={queryForm.reason}
                    onChangeText={(text) => setQueryForm(prev => ({ ...prev, reason: text }))}
                    placeholder="Please explain why you believe your marks should be changed..."
                    multiline
                    numberOfLines={3}
                  />
                </View>
              )}

              {/* Priority Selection */}
              <Text style={styles.formLabel}>Priority Level</Text>
              <View style={styles.priorityContainer}>
                {[
                  { priority: 'low', label: 'Low', color: '#00B386' },
                  { priority: 'medium', label: 'Medium', color: '#FF9500' },
                  { priority: 'high', label: 'High', color: '#FF6B6B' },
                ].map((option) => (
                  <TouchableOpacity
                    key={option.priority}
                    style={[
                      styles.priorityOption,
                      { borderColor: option.color },
                      queryForm.priority === option.priority && { backgroundColor: option.color }
                    ]}
                    onPress={() => setQueryForm(prev => ({ ...prev, priority: option.priority as QueryItem['priority'] }))}
                  >
                    <Text style={[
                      styles.priorityOptionText,
                      queryForm.priority === option.priority && { color: '#FFF' }
                    ]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Message Input */}
              <Text style={styles.formLabel}>Your Message *</Text>
              <TextInput
                style={styles.messageInput}
                value={queryForm.message}
                onChangeText={(text) => setQueryForm(prev => ({ ...prev, message: text }))}
                placeholder="Describe your query in detail..."
                multiline
                numberOfLines={4}
              />

              {/* Submit Button */}
              <TouchableOpacity
                style={[styles.submitButton, submittingQuery && styles.submitButtonDisabled]}
                onPress={handleSubmitQuery}
                disabled={submittingQuery}
              >
                {submittingQuery ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Octicons name="paper-airplane" size={16} color="#FFF" />
                    <Text style={styles.submitButtonText}>Submit Query</Text>
                  </>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Teacher Response Modal */}
      <Modal
        visible={showResponseModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowResponseModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.responseModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>📨 Respond to Query</Text>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setShowResponseModal(false)}
              >
                <Octicons name="x" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            {selectedQuery && (
              <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
                {/* Query Details */}
                <View style={styles.queryDetails}>
                  <Text style={styles.queryDetailTitle}>
                    {getQueryTypeLabel(selectedQuery.queryType)}
                  </Text>
                  <Text style={styles.queryDetailStudent}>
                    👨‍🎓 {selectedQuery.studentName} ({selectedQuery.rollNo})
                  </Text>
                  <Text style={styles.queryDetailDate}>
                    📅 {selectedQuery.createdAt.toLocaleDateString()}
                  </Text>
                  
                  {selectedQuery.queryType === 'marks_change' && (
                    <View style={styles.marksChangeInfo}>
                      <Text style={styles.marksChangeLabel}>📊 Requested Change:</Text>
                      <Text style={styles.marksChangeValue}>
                        {selectedQuery.currentMarks} → {selectedQuery.requestedMarks}
                      </Text>
                      {selectedQuery.reason && (
                        <>
                          <Text style={styles.marksChangeLabel}>💭 Reason:</Text>
                          <Text style={styles.marksChangeReason}>{selectedQuery.reason}</Text>
                        </>
                      )}
                    </View>
                  )}
                  
                  <Text style={styles.queryMessage}>{selectedQuery.message}</Text>
                </View>

                {/* Response Input */}
                <Text style={styles.formLabel}>Your Response</Text>
                <TextInput
                  style={styles.responseInput}
                  value={teacherResponse}
                  onChangeText={setTeacherResponse}
                  placeholder="Type your response to the student..."
                  multiline
                  numberOfLines={4}
                />

                {/* Action Buttons */}
                <View style={styles.responseActions}>
                  <TouchableOpacity
                    style={[styles.actionButton, styles.rejectButton]}
                    onPress={() => handleRespondToQuery('rejected')}
                    disabled={respondingToQuery}
                  >
                    <Octicons name="x" size={16} color="#FFF" />
                    <Text style={styles.actionButtonText}>Reject</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.actionButton, styles.resolveButton, respondingToQuery && styles.actionButtonDisabled]}
                    onPress={() => handleRespondToQuery('resolved')}
                    disabled={respondingToQuery}
                  >
                    {respondingToQuery ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <>
                        <Octicons name="check" size={16} color="#FFF" />
                        <Text style={styles.actionButtonText}>Resolve</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFF" },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: { marginTop: 10, fontFamily: "IBM-Regular", fontSize: 16, color: "#666" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 100 },
  quickActionsCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 2,
    borderColor: "#0000002b",
  },
  quickAction: { flex: 1, alignItems: "center" },
  quickIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 6,
  },
  quickText: { fontFamily: "IBM-Medium", color: "#000", fontSize: 14 },
  section: { marginBottom: 28 },
  sectionHeaderWithButton: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontFamily: "IBM-Bold", fontSize: 18, color: "#000" },
  addQueryButton: {
    backgroundColor: "#FF6B47",
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  queryCard: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    backgroundColor: "#FFF",
    borderWidth: 1,
    borderColor: "#0000001a",
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
  },
  queryLeft: { flex: 1, marginRight: 8 },
  queryName: { fontFamily: "IBM-Bold", color: "#000", fontSize: 14, marginBottom: 4 },
  queryMsg: { fontFamily: "IBM-Regular", color: "#666", fontSize: 13, marginBottom: 4 },
  queryRight: { alignItems: "flex-end" },
  queryStatus: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: "flex-start",
    marginBottom: 4,
  },
  queryStatusText: { fontFamily: "IBM-Medium", fontSize: 12 },
  marksChange: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#FF6B47",
  },
  responsePreview: {
    backgroundColor: "#F0FDF4",
    borderRadius: 6,
    padding: 6,
    marginTop: 4,
  },
  responseLabel: {
    fontSize: 10,
    fontFamily: "IBM-Medium",
    color: "#00B386",
    marginBottom: 2,
  },
  responseText: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#333",
  },
  emptyState: { alignItems: "center", paddingVertical: 30 },
  emptyText: { fontFamily: "IBM-Regular", fontSize: 14, color: "#666", marginTop: 8, marginBottom: 16 },
  submitFirstQueryButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FF6B47",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  submitFirstQueryText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#FFF",
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  queryModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    marginHorizontal: 20,
    maxHeight: "90%",
    width: "90%",
  },
  responseModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    marginHorizontal: 20,
    maxHeight: "80%",
    width: "90%",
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
  formLabel: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 8,
    marginTop: 16,
  },
  queryTypeContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  queryTypeOption: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F8F9FA",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    gap: 6,
  },
  queryTypeOptionSelected: {
    backgroundColor: "#FF6B47",
    borderColor: "#FF6B47",
  },
  queryTypeText: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  queryTypeTextSelected: {
    color: "#FFF",
  },
  marksChangeSection: {
    backgroundColor: "#FFF9E6",
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#FFE082",
  },
  marksRow: {
    flexDirection: "row",
    gap: 12,
  },
  marksField: {
    flex: 1,
  },
  formInput: {
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontFamily: "IBM-Regular",
    backgroundColor: "#FFFFFF",
  },
  reasonInput: {
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontFamily: "IBM-Regular",
    backgroundColor: "#FFFFFF",
    textAlignVertical: "top",
    minHeight: 80,
  },
  priorityContainer: {
    flexDirection: "row",
    gap: 8,
  },
  priorityOption: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: "center",
  },
  priorityOptionText: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  messageInput: {
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontFamily: "IBM-Regular",
    backgroundColor: "#FFFFFF",
    textAlignVertical: "top",
    minHeight: 100,
    marginBottom: 20,
  },
  submitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FF6B47",
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  submitButtonDisabled: {
    backgroundColor: "#999",
    opacity: 0.6,
  },
  submitButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFF",
  },

  // Response Modal Styles
  queryDetails: {
    marginBottom: 20,
  },
  queryDetailTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 8,
  },
  queryDetailStudent: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#666",
    marginBottom: 4,
  },
  queryDetailDate: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#999",
    marginBottom: 12,
  },
  marksChangeInfo: {
    backgroundColor: "#FFF9E6",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  marksChangeLabel: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#E65100",
    marginBottom: 4,
  },
  marksChangeValue: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 8,
  },
  marksChangeReason: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#333",
    lineHeight: 18,
  },
  queryMessage: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#333",
    lineHeight: 20,
    backgroundColor: "#F8F9FA",
    padding: 12,
    borderRadius: 8,
  },
  responseInput: {
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontFamily: "IBM-Regular",
    backgroundColor: "#FFFFFF",
    textAlignVertical: "top",
    minHeight: 100,
    marginBottom: 20,
  },
  responseActions: {
    flexDirection: "row",
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 8,
    gap: 6,
  },
  actionButtonDisabled: {
    opacity: 0.6,
  },
  actionButtonText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#FFF",
  },
  rejectButton: {
    backgroundColor: "#FF6B6B",
  },
  resolveButton: {
    backgroundColor: "#00B386",
  },
});

export default ScanScreen;
