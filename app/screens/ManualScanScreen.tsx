// screens/ManualScanScreen.tsx
import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  TextInput,
  Alert,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { useLocalSearchParams, router } from "expo-router";
import { 
  collection, 
  addDoc, 
  serverTimestamp,
  doc,
  getDoc,
  getDocs,
  query,
  where
} from "firebase/firestore";
import { db, auth } from "../../db/firebase";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { useAuth } from "../../hooks/useAuth";
import { 
  getStorage, 
  ref as storageRef, 
  uploadString, 
  getDownloadURL 
} from "firebase/storage";
import * as FileSystem from "expo-file-system";
import XLSX from "xlsx";
import { Buffer } from "buffer";

interface ManualEntryData {
  studentName: string;
  rollNumber: string;
  assignmentNumber: number;
  assignmentTitle: string;
  assignmentType: 'practical' | 'theory' | 'project' | 'presentation';
  marks: number;
  totalMarks: number;
  percentage: number;
  grade: string;
  feedback?: string;
  documentType: 'assignment' | 'practical_record';
}

interface StudentAssignmentRow {
  "Roll No": string;
  "Student Name": string;
  "Assignment 1": number | "";
  "Assignment 2": number | "";
  "Assignment 3": number | "";
  "Assignment 4": number | "";
  "Assignment 5": number | "";
  "Assignment 6": number | "";
  "Assignment 7": number | "";
  "Assignment 8": number | "";
  "Assignment 9": number | "";
  "Assignment 10": number | "";
  "Total": number | "";
  "Average": string;
  "Grade": string;
  "Date": string;
}

export default function ManualScanScreen() {
  const { subjectId, subjectName, subjectCode, teacherId } = useLocalSearchParams();
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [teacherInfo, setTeacherInfo] = useState<any>(null);
  
  // Form data states
  const [formData, setFormData] = useState<ManualEntryData>({
    studentName: '',
    rollNumber: '',
    assignmentNumber: 1,
    assignmentTitle: '',
    assignmentType: 'theory',
    marks: 0,
    totalMarks: 100,
    percentage: 0,
    grade: '',
    feedback: '',
    documentType: 'assignment',
  });

  const fontsLoaded = useLoadFonts();
  const { user, isTeacher } = useAuth();
  const teacherCode = teacherId || user?.teacherCode || 'TCH005IOM';

  useEffect(() => {
    loadTeacherInfo();
  }, []);

  // Auto-calculate percentage and grade when marks change
  useEffect(() => {
    if (formData.marks && formData.totalMarks) {
      const percentage = Math.round((formData.marks / formData.totalMarks) * 100 * 100) / 100;
      const grade = calculateGrade(percentage);
      
      setFormData(prev => ({
        ...prev,
        percentage,
        grade
      }));
    }
  }, [formData.marks, formData.totalMarks]);

  const loadTeacherInfo = async () => {
    try {
      if (isTeacher && user) {
        const userDocRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userDocRef);
        
        if (userDoc.exists()) {
          const userData = userDoc.data();
          setTeacherInfo({ 
            id: userDoc.id, 
            name: userData.fullName || userData.displayName,
            subject: userData.subject || 'General',
            teacherCode: userData.teacherCode || teacherCode,
            ...userData 
          });
          return;
        }
      }
      
      // Fallback teacher info
      setTeacherInfo({
        name: 'Teacher',
        subject: subjectName || 'Subject',
        teacherCode: teacherCode,
        id: 'default'
      });
    } catch (error) {
      console.error('Error loading teacher info:', error);
      setTeacherInfo({
        name: 'Teacher',
        subject: subjectName || 'Subject',
        teacherCode: teacherCode,
        id: 'fallback'
      });
    }
  };

  const calculateGrade = (percentage: number): string => {
    if (percentage >= 90) return 'A+';
    if (percentage >= 80) return 'A';
    if (percentage >= 70) return 'B+';
    if (percentage >= 60) return 'B';
    if (percentage >= 50) return 'C';
    if (percentage >= 40) return 'D';
    return 'F';
  };

  const sanitizeFirebaseData = (data: any): any => {
    const cleaned: any = {};
    
    Object.keys(data).forEach(key => {
      const value = data[key];
      
      if (value === undefined) {
        return;
      }
      
      if (value === null) {
        cleaned[key] = null;
        return;
      }
      
      if (typeof value === 'string' && value.trim() === '') {
        return;
      }
      
      cleaned[key] = value;
    });
    
    return cleaned;
  };

  const validateForm = (): boolean => {
    if (!formData.studentName.trim()) {
      Alert.alert("Error", "Please enter student name");
      return false;
    }
    
    if (!formData.rollNumber.trim()) {
      Alert.alert("Error", "Please enter roll number");
      return false;
    }
    
    if (formData.assignmentNumber < 1 || formData.assignmentNumber > 10) {
      Alert.alert("Error", "Assignment number must be between 1 and 10");
      return false;
    }
    
    if (formData.marks < 0 || formData.marks > formData.totalMarks) {
      Alert.alert("Error", "Marks must be between 0 and total marks");
      return false;
    }
    
    if (formData.totalMarks <= 0) {
      Alert.alert("Error", "Total marks must be greater than 0");
      return false;
    }
    
    return true;
  };

  const uploadTeacherExcelToFirebase = async (base64Data: string, fileName: string) => {
    try {
      const tempUri = `${FileSystem.documentDirectory}temp_${fileName}`;
      await FileSystem.writeAsStringAsync(tempUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = function () {
          resolve(xhr.response);
        };
        xhr.onerror = function (e) {
          reject(new TypeError("Network request failed"));
        };
        xhr.responseType = "blob";
        xhr.open("GET", tempUri, true);
        xhr.send(null);
      });

      const storage = getStorage();
      const fileRef = storageRef(storage, `teacher-files/${teacherCode}/excel-files/${fileName}`);
      
      const result = await uploadBytes(fileRef, blob);
      blob.close && blob.close();
      await FileSystem.deleteAsync(tempUri, { idempotent: true });

      const downloadURL = await getDownloadURL(fileRef);
      return downloadURL;
    } catch (error) {
      console.error('Manual entry upload error:', error);
      throw error;
    }
  };

  const createAssignmentExcelFormat = (existingData: StudentAssignmentRow[], newStudentData: ManualEntryData): XLSX.WorkBook => {
    const workbook = XLSX.utils.book_new();

    const existingStudentIndex = existingData.findIndex(
      row => row["Roll No"] === newStudentData.rollNumber
    );

    let updatedData: StudentAssignmentRow[];
    
    if (existingStudentIndex !== -1) {
      updatedData = [...existingData];
      const existingRow = updatedData[existingStudentIndex];
      
      if (newStudentData.assignmentNumber <= 10) {
        const assignmentKey = `Assignment ${newStudentData.assignmentNumber}` as keyof StudentAssignmentRow;
        existingRow[assignmentKey] = newStudentData.marks;
      }
      
      const assignmentMarks = [
        existingRow["Assignment 1"], existingRow["Assignment 2"], existingRow["Assignment 3"],
        existingRow["Assignment 4"], existingRow["Assignment 5"], existingRow["Assignment 6"],
        existingRow["Assignment 7"], existingRow["Assignment 8"], existingRow["Assignment 9"],
        existingRow["Assignment 10"]
      ].filter(mark => typeof mark === 'number' && mark > 0) as number[];
      
      existingRow["Total"] = assignmentMarks.reduce((sum, mark) => sum + mark, 0);
      existingRow["Average"] = assignmentMarks.length > 0 ? 
        `${(existingRow["Total"] as number / assignmentMarks.length).toFixed(2)}` : "0.00";
      existingRow["Grade"] = newStudentData.grade;
      existingRow["Date"] = new Date().toLocaleDateString();
      
      updatedData[existingStudentIndex] = existingRow;
    } else {
      const newRow: StudentAssignmentRow = {
        "Roll No": newStudentData.rollNumber,
        "Student Name": newStudentData.studentName,
        "Assignment 1": "",
        "Assignment 2": "",
        "Assignment 3": "",
        "Assignment 4": "",
        "Assignment 5": "",
        "Assignment 6": "",
        "Assignment 7": "",
        "Assignment 8": "",
        "Assignment 9": "",
        "Assignment 10": "",
        "Total": "",
        "Average": "0.00",
        "Grade": newStudentData.grade,
        "Date": new Date().toLocaleDateString(),
      };

      if (newStudentData.assignmentNumber <= 10) {
        const assignmentKey = `Assignment ${newStudentData.assignmentNumber}` as keyof StudentAssignmentRow;
        newRow[assignmentKey] = newStudentData.marks;
        newRow["Total"] = newStudentData.marks;
        newRow["Average"] = newStudentData.marks.toFixed(2);
      }

      updatedData = [...existingData, newRow];
    }

    const worksheet = XLSX.utils.aoa_to_sheet([]);
    const customHeaders = [
      ['', '', 'Assignments', '', '', '', '', '', '', '', '', '', '', '', ''],
      ['Roll No.', 'Student Name', 'Assgn 1', 'Assgn 2', 'Assgn 3', 'Assgn 4', 'Assgn 5', 'Assgn 6', 'Assgn 7', 'Assgn 8', 'Assgn 9', 'Assgn 10', 'Total', 'Average', 'Grade', 'Date'],
    ];

    XLSX.utils.sheet_add_aoa(worksheet, customHeaders, { origin: 'A1' });

    const dataForSheet = updatedData.map(row => [
      row["Roll No"], row["Student Name"], row["Assignment 1"], row["Assignment 2"],
      row["Assignment 3"], row["Assignment 4"], row["Assignment 5"], row["Assignment 6"],
      row["Assignment 7"], row["Assignment 8"], row["Assignment 9"], row["Assignment 10"],
      row["Total"], row["Average"], row["Grade"], row["Date"]
    ]);

    XLSX.utils.sheet_add_aoa(worksheet, dataForSheet, { origin: 'A3' });
    worksheet['!cols'] = Array(16).fill({ wch: 12 });
    worksheet['!merges'] = [{ s: { r: 0, c: 2 }, e: { r: 0, c: 11 } }];
    worksheet['!ref'] = XLSX.utils.encode_range({ s: { c: 0, r: 0 }, e: { c: 15, r: 1 + updatedData.length } });

    XLSX.utils.book_append_sheet(workbook, worksheet, "Assignment Marks");

    const summaryData = [
      { "Metric": "Total Students", "Value": updatedData.length },
      { "Metric": "Subject", "Value": teacherInfo?.subject || "N/A" },
      { "Metric": "Teacher", "Value": teacherInfo?.name || "N/A" },
      { "Metric": "Teacher Code", "Value": teacherCode },
      { "Metric": "Last Updated", "Value": new Date().toLocaleString() },
      { "Metric": "Entry Method", "Value": "Manual Entry" },
    ];
    
    const summaryWorksheet = XLSX.utils.json_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(workbook, summaryWorksheet, "Summary");

    return workbook;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setSubmitting(true);

    try {
      console.log("Processing manual entry submission...");

      const masterFileName = `${teacherCode}_Assignment_Marks.xlsx`;
      let existingData: StudentAssignmentRow[] = [];

      try {
        const storage = getStorage();
        const masterFileRef = storageRef(storage, `teacher-files/${teacherCode}/excel-files/${masterFileName}`);
        const masterFileUrl = await getDownloadURL(masterFileRef);
        
        const response = await fetch(masterFileUrl);
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const workbook = XLSX.read(buffer, { type: "array" });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        
        const rawData = XLSX.utils.sheet_to_json(worksheet, { 
          range: 2,
          header: ['Roll No', 'Student Name', 'Assignment 1', 'Assignment 2', 'Assignment 3', 'Assignment 4', 
                  'Assignment 5', 'Assignment 6', 'Assignment 7', 'Assignment 8', 'Assignment 9', 'Assignment 10', 
                  'Total', 'Average', 'Grade', 'Date'],
          defval: ''
        });
        
        existingData = rawData
          .filter((row: any) => row['Roll No'] || row['Student Name'])
          .map((row: any) => ({
            "Roll No": row['Roll No'] || '',
            "Student Name": row['Student Name'] || '',
            "Assignment 1": row['Assignment 1'] === '' ? '' : (typeof row['Assignment 1'] === 'number' ? row['Assignment 1'] : ''),
            "Assignment 2": row['Assignment 2'] === '' ? '' : (typeof row['Assignment 2'] === 'number' ? row['Assignment 2'] : ''),
            "Assignment 3": row['Assignment 3'] === '' ? '' : (typeof row['Assignment 3'] === 'number' ? row['Assignment 3'] : ''),
            "Assignment 4": row['Assignment 4'] === '' ? '' : (typeof row['Assignment 4'] === 'number' ? row['Assignment 4'] : ''),
            "Assignment 5": row['Assignment 5'] === '' ? '' : (typeof row['Assignment 5'] === 'number' ? row['Assignment 5'] : ''),
            "Assignment 6": row['Assignment 6'] === '' ? '' : (typeof row['Assignment 6'] === 'number' ? row['Assignment 6'] : ''),
            "Assignment 7": row['Assignment 7'] === '' ? '' : (typeof row['Assignment 7'] === 'number' ? row['Assignment 7'] : ''),
            "Assignment 8": row['Assignment 8'] === '' ? '' : (typeof row['Assignment 8'] === 'number' ? row['Assignment 8'] : ''),
            "Assignment 9": row['Assignment 9'] === '' ? '' : (typeof row['Assignment 9'] === 'number' ? row['Assignment 9'] : ''),
            "Assignment 10": row['Assignment 10'] === '' ? '' : (typeof row['Assignment 10'] === 'number' ? row['Assignment 10'] : ''),
            "Total": row['Total'] === '' ? '' : (typeof row['Total'] === 'number' ? row['Total'] : ''),
            "Average": row['Average'] || '0.00',
            "Grade": row['Grade'] || '',
            "Date": row['Date'] || '',
          })) as StudentAssignmentRow[];
        
        console.log(`✅ Loaded ${existingData.length} existing records`);
      } catch (error) {
        console.log('📄 No existing file found, creating new one');
      }

      const workbook = createAssignmentExcelFormat(existingData, formData);
      const base64Excel = XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
      const downloadURL = await uploadTeacherExcelToFirebase(base64Excel, masterFileName);

      const submissionData = sanitizeFirebaseData({
        submissionId: `SUB_${Date.now()}`,
        studentName: formData.studentName,
        rollNumber: formData.rollNumber,
        subject: teacherInfo?.subject || subjectName,
        marks: formData.marks,
        totalMarks: formData.totalMarks,
        percentage: formData.percentage,
        documentType: formData.documentType,
        assignmentNumber: formData.assignmentNumber,
        assignmentTitle: formData.assignmentTitle,
        assignmentType: formData.assignmentType,
        grade: formData.grade,
        feedback: formData.feedback,
        teacherCode,
        teacherName: teacherInfo?.name || '',
        teacherId: user?.uid || '',
        submittedAt: serverTimestamp(),
        excelFileUrl: downloadURL,
        processed: true,
        entryMethod: 'manual',
        submittedBy: user?.uid || '',
        submitterRole: isTeacher ? 'teacher' : 'student',
        academicYear: new Date().getFullYear().toString(),
        semester: Math.ceil((new Date().getMonth() + 1) / 6),
      });

      await addDoc(collection(db, `teacher-submissions/${teacherCode}/submissions`), submissionData);

      Alert.alert(
        "✅ Manual Entry Submitted!",
        `Assignment marks successfully added to Excel file!\n\n📊 Student Details:\n• Name: ${formData.studentName}\n• Roll No: ${formData.rollNumber}\n• Assignment: ${formData.assignmentNumber}${formData.assignmentTitle ? ` - ${formData.assignmentTitle}` : ''}\n• Marks: ${formData.marks}/${formData.totalMarks} (${formData.percentage}%)\n• Grade: ${formData.grade}\n\n📁 Stored in: ${teacherCode} account`,
        [
          {
            text: "➕ Add Another",
            onPress: () => {
              setFormData({
                studentName: '',
                rollNumber: '',
                assignmentNumber: 1,
                assignmentTitle: '',
                assignmentType: 'theory',
                marks: 0,
                totalMarks: 100,
                percentage: 0,
                grade: '',
                feedback: '',
                documentType: 'assignment',
              });
            },
          },
          {
            text: "✅ Done",
            onPress: () => router.back(),
          },
        ]
      );

    } catch (error) {
      console.error("Manual entry submission error:", error);
      Alert.alert("❌ Submission Error", `Failed to submit manual entry: ${error.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreview = () => {
    if (!validateForm()) return;
    setShowPreview(true);
  };

  if (!fontsLoaded) {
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

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Octicons name="chevron-left" size={28} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Manual Entry</Text>
        <TouchableOpacity onPress={handlePreview} disabled={submitting}>
          <Octicons name="eye" size={24} color="#666" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={styles.content}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Subject Info Card */}
          <View style={styles.subjectCard}>
            <View style={styles.subjectIcon}>
              <Octicons name="book" size={24} color="#4A90E2" />
            </View>
            <View style={styles.subjectInfo}>
              <Text style={styles.subjectName}>{subjectName}</Text>
              <Text style={styles.teacherName}>👨‍🏫 {teacherInfo?.name || 'Teacher'}</Text>
              <Text style={styles.teacherCode}>🏷️ {teacherCode}</Text>
            </View>
          </View>

          {/* Manual Entry Form */}
          <View style={styles.formSection}>
            <Text style={styles.sectionTitle}>📝 Assignment Details</Text>

            {/* Student Information */}
            <View style={styles.formCard}>
              <Text style={styles.cardTitle}>👨‍🎓 Student Information</Text>
              
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Student Name *</Text>
                <TextInput
                  style={styles.textInput}
                  value={formData.studentName}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, studentName: text }))}
                  placeholder="Enter student full name"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Roll Number *</Text>
                <TextInput
                  style={styles.textInput}
                  value={formData.rollNumber}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, rollNumber: text }))}
                  placeholder="Enter roll number"
                  placeholderTextColor="#999"
                />
              </View>
            </View>

            {/* Assignment Information */}
            <View style={styles.formCard}>
              <Text style={styles.cardTitle}>📋 Assignment Information</Text>
              
              <View style={styles.inputRow}>
                <View style={styles.inputHalf}>
                  <Text style={styles.inputLabel}>Assignment No. *</Text>
                  <TextInput
                    style={styles.textInput}
                    value={formData.assignmentNumber.toString()}
                    onChangeText={(text) => setFormData(prev => ({ 
                      ...prev, 
                      assignmentNumber: parseInt(text) || 1 
                    }))}
                    keyboardType="numeric"
                    placeholder="1-10"
                    placeholderTextColor="#999"
                  />
                </View>
                
                <View style={styles.inputHalf}>
                  <Text style={styles.inputLabel}>Document Type</Text>
                  <View style={styles.segmentedControl}>
                    <TouchableOpacity
                      style={[
                        styles.segmentButton,
                        formData.documentType === 'assignment' && styles.segmentButtonActive
                      ]}
                      onPress={() => setFormData(prev => ({ ...prev, documentType: 'assignment' }))}
                    >
                      <Text style={[
                        styles.segmentText,
                        formData.documentType === 'assignment' && styles.segmentTextActive
                      ]}>
                        Assignment
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.segmentButton,
                        formData.documentType === 'practical_record' && styles.segmentButtonActive
                      ]}
                      onPress={() => setFormData(prev => ({ ...prev, documentType: 'practical_record' }))}
                    >
                      <Text style={[
                        styles.segmentText,
                        formData.documentType === 'practical_record' && styles.segmentTextActive
                      ]}>
                        Practical
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Assignment Title</Text>
                <TextInput
                  style={styles.textInput}
                  value={formData.assignmentTitle}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, assignmentTitle: text }))}
                  placeholder="Enter assignment title (optional)"
                  placeholderTextColor="#999"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Assignment Type</Text>
                <View style={styles.typeContainer}>
                  {['theory', 'practical', 'project', 'presentation'].map((type) => (
                    <TouchableOpacity
                      key={type}
                      style={[
                        styles.typeButton,
                        formData.assignmentType === type && styles.typeButtonActive
                      ]}
                      onPress={() => setFormData(prev => ({ 
                        ...prev, 
                        assignmentType: type as any 
                      }))}
                    >
                      <Text style={[
                        styles.typeButtonText,
                        formData.assignmentType === type && styles.typeButtonTextActive
                      ]}>
                        {type.charAt(0).toUpperCase() + type.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            {/* Marks Information */}
            <View style={styles.formCard}>
              <Text style={styles.cardTitle}>📊 Marks & Grading</Text>
              
              <View style={styles.inputRow}>
                <View style={styles.inputHalf}>
                  <Text style={styles.inputLabel}>Marks Obtained *</Text>
                  <TextInput
                    style={styles.textInput}
                    value={formData.marks.toString()}
                    onChangeText={(text) => setFormData(prev => ({ 
                      ...prev, 
                      marks: parseFloat(text) || 0 
                    }))}
                    keyboardType="numeric"
                    placeholder="0"
                    placeholderTextColor="#999"
                  />
                </View>
                
                <View style={styles.inputHalf}>
                  <Text style={styles.inputLabel}>Total Marks *</Text>
                  <TextInput
                    style={styles.textInput}
                    value={formData.totalMarks.toString()}
                    onChangeText={(text) => setFormData(prev => ({ 
                      ...prev, 
                      totalMarks: parseFloat(text) || 100 
                    }))}
                    keyboardType="numeric"
                    placeholder="100"
                    placeholderTextColor="#999"
                  />
                </View>
              </View>

              {/* Auto-calculated fields */}
              <View style={styles.calculatedFields}>
                <View style={styles.calculatedField}>
                  <Text style={styles.calculatedLabel}>Percentage</Text>
                  <Text style={styles.calculatedValue}>{formData.percentage.toFixed(2)}%</Text>
                </View>
                <View style={styles.calculatedField}>
                  <Text style={styles.calculatedLabel}>Grade</Text>
                  <Text style={[
                    styles.calculatedValue, 
                    styles.gradeValue,
                    { color: formData.percentage >= 60 ? '#00B386' : '#FF6B6B' }
                  ]}>
                    {formData.grade}
                  </Text>
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Feedback (Optional)</Text>
                <TextInput
                  style={[styles.textInput, styles.textArea]}
                  value={formData.feedback}
                  onChangeText={(text) => setFormData(prev => ({ ...prev, feedback: text }))}
                  placeholder="Enter feedback for student..."
                  placeholderTextColor="#999"
                  multiline
                  numberOfLines={3}
                  textAlignVertical="top"
                />
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Bottom Actions */}
        <View style={styles.bottomActions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.previewButton]}
            onPress={handlePreview}
            disabled={submitting}
          >
            <Octicons name="eye" size={16} color="#4A90E2" />
            <Text style={styles.previewButtonText}>Preview</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.submitButton, submitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <>
                <Octicons name="upload" size={16} color="#FFF" />
                <Text style={styles.submitButtonText}>Submit Entry</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Preview Modal */}
      <Modal
        visible={showPreview}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowPreview(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.previewModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>📋 Entry Preview</Text>
              <TouchableOpacity onPress={() => setShowPreview(false)}>
                <Octicons name="x" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.previewContent}>
              <View style={styles.previewSection}>
                <Text style={styles.previewSectionTitle}>👨‍🎓 Student Details</Text>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Name:</Text>
                  <Text style={styles.previewValue}>{formData.studentName || 'Not entered'}</Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Roll No:</Text>
                  <Text style={styles.previewValue}>{formData.rollNumber || 'Not entered'}</Text>
                </View>
              </View>

              <View style={styles.previewSection}>
                <Text style={styles.previewSectionTitle}>📋 Assignment Details</Text>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Assignment:</Text>
                  <Text style={styles.previewValue}>
                    {formData.assignmentNumber}
                    {formData.assignmentTitle ? ` - ${formData.assignmentTitle}` : ''}
                  </Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Type:</Text>
                  <Text style={styles.previewValue}>
                    {formData.assignmentType.charAt(0).toUpperCase() + formData.assignmentType.slice(1)} {formData.documentType}
                  </Text>
                </View>
              </View>

              <View style={styles.previewSection}>
                <Text style={styles.previewSectionTitle}>📊 Marks & Grade</Text>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Marks:</Text>
                  <Text style={styles.previewValue}>{formData.marks}/{formData.totalMarks}</Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Percentage:</Text>
                  <Text style={styles.previewValue}>{formData.percentage.toFixed(2)}%</Text>
                </View>
                <View style={styles.previewRow}>
                  <Text style={styles.previewLabel}>Grade:</Text>
                  <Text style={[
                    styles.previewValue, 
                    { color: formData.percentage >= 60 ? '#00B386' : '#FF6B6B' }
                  ]}>
                    {formData.grade}
                  </Text>
                </View>
                {formData.feedback && (
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Feedback:</Text>
                    <Text style={styles.previewValue}>{formData.feedback}</Text>
                  </View>
                )}
              </View>
            </ScrollView>

            <View style={styles.previewActions}>
              <TouchableOpacity
                style={[styles.actionButton, styles.editButton]}
                onPress={() => setShowPreview(false)}
              >
                <Octicons name="pencil" size={16} color="#666" />
                <Text style={styles.editButtonText}>Edit</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.actionButton, styles.submitButton]}
                onPress={() => {
                  setShowPreview(false);
                  handleSubmit();
                }}
              >
                <Octicons name="check" size={16} color="#FFF" />
                <Text style={styles.submitButtonText}>Confirm & Submit</Text>
              </TouchableOpacity>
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
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  content: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  
  // Subject Card
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0F9FF",
    borderRadius: 16,
    padding: 16,
    marginTop: 20,
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "#4A90E2",
  },
  subjectIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#4A90E2",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  subjectInfo: {
    flex: 1,
  },
  subjectName: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  teacherName: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#4A90E2",
    marginBottom: 2,
  },
  teacherCode: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },

  // Form Section
  formSection: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 24,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 20,
  },
  formCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    borderWidth: 2,
    borderColor: "#0000002b",
  },
  cardTitle: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
  },
  inputHalf: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#E0E0E0",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    backgroundColor: "#FFFFFF",
    color: "#000",
  },
  textArea: {
    minHeight: 80,
    textAlignVertical: "top",
  },

  // Segmented Control
  segmentedControl: {
    flexDirection: "row",
    backgroundColor: "#F0F0F0",
    borderRadius: 8,
    padding: 2,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignItems: "center",
  },
  segmentButtonActive: {
    backgroundColor: "#000",
  },
  segmentText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  segmentTextActive: {
    color: "#FFF",
  },

  // Type Buttons
  typeContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  typeButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    backgroundColor: "#FFFFFF",
  },
  typeButtonActive: {
    backgroundColor: "#4A90E2",
    borderColor: "#4A90E2",
  },
  typeButtonText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  typeButtonTextActive: {
    color: "#FFFFFF",
  },

  // Calculated Fields
  calculatedFields: {
    flexDirection: "row",
    backgroundColor: "#E8F8F5",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    gap: 20,
  },
  calculatedField: {
    alignItems: "center",
  },
  calculatedLabel: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 4,
  },
  calculatedValue: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#00B386",
  },
  gradeValue: {
    fontSize: 24,
  },

  // Bottom Actions
  bottomActions: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 12,
    gap: 8,
  },
  previewButton: {
    backgroundColor: "#F0F9FF",
    borderWidth: 1,
    borderColor: "#4A90E2",
  },
  previewButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#4A90E2",
  },
  submitButton: {
    backgroundColor: "#00B386",
  },
  submitButtonDisabled: {
    backgroundColor: "#999",
    opacity: 0.6,
  },
  submitButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  previewModal: {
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
  previewContent: {
    paddingHorizontal: 24,
    paddingVertical: 20,
  },
  previewSection: {
    marginBottom: 24,
  },
  previewSectionTitle: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 12,
  },
  previewRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  previewLabel: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    flex: 1,
  },
  previewValue: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    flex: 2,
    textAlign: "right",
  },
  previewActions: {
    flexDirection: "row",
    paddingHorizontal: 24,
    paddingBottom: 24,
    gap: 12,
  },
  editButton: {
    backgroundColor: "#F8F9FA",
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  editButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
});
