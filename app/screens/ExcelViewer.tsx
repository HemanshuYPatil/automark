// screens/EnhancedExcelViewer.tsx (Fixed Save Function)
import React, { useState, useEffect, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
  TextInput,
  Modal,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import * as Sharing from "expo-sharing";
import * as FileSystem from "expo-file-system";
import XLSX from "xlsx";
import { Buffer } from "buffer";
import { router, useLocalSearchParams } from "expo-router";

// Firebase imports
import {
  getStorage,
  ref,
  deleteObject,
  getDownloadURL,
  getBlob,
  uploadBytes,
  getMetadata,
} from "firebase/storage";
import { 
  auth, 
  db 
} from "../../db/firebase";
import { 
  doc, 
  getDoc, 
  collection, 
  query, 
  where, 
  getDocs 
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import type { User } from "firebase/auth";

interface TableColumn {
  key: string;
  label: string;
  width: number;
  type?: 'text' | 'number' | 'grade' | 'date';
}

type TableRow = Record<string, any>;

interface UserProfile {
  uid: string;
  email: string;
  fullName?: string;
  name?: string;
  subject?: string;
  department?: string;
  teacherCode?: string;
  userType: 'student' | 'teacher';
  createdAt: string;
}

interface FileOwnership {
  teacherCode: string;
  teacherName: string;
  subject: string;
  isOwner: boolean;
  fileType: 'practical' | 'assignment' | 'marksheet';
}

export default function EnhancedExcelViewer() {
  const params = useLocalSearchParams<{
    downloadURL: string;
    fileName: string;
    fileSize: string;
    timeCreated: string;
    teacherCode?: string;
  }>();

  const [loading, setLoading] = useState(true);
  const [excelData, setExcelData] = useState<TableRow[]>([]);
  const [columns, setColumns] = useState<TableColumn[]>([]);
  const [originalFileName, setOriginalFileName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [fileStats, setFileStats] = useState({
    size: 0,
    created: "",
  });

  const [downloadProgress, setDownloadProgress] = useState(0);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [fileOwnership, setFileOwnership] = useState<FileOwnership | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Editing states
  const [isEditing, setIsEditing] = useState(false);
  const [editingCell, setEditingCell] = useState<{
    rowIndex: number;
    columnKey: string;
  } | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [hasChanges, setHasChanges] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  const windowWidth = useWindowDimensions().width;
const TEACHER_PRACTICAL_COUNTS = {
  'TCH001AJP': 14,
  'TCH002PHP': 10, 
  'TCH003ML': 12,
  'TCH004ST': 11,
  'TCH005IOM': 10,
};

  // Enhanced user authentication and role detection
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      console.log("🔄 Auth state changed in ExcelViewer:", user?.email || "null");

      if (user) {
        await loadUserProfile(user);
      } else {
        setUserProfile(null);
        setFileOwnership(null);
      }
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Load complete user profile with role detection
  const loadUserProfile = async (user: User) => {
    try {
      // First, check if user is a teacher
      const teachersRef = collection(db, 'teachers');
      const teacherQuery = query(teachersRef, where('uid', '==', user.uid));
      const teacherSnapshot = await getDocs(teacherQuery);
      
      if (!teacherSnapshot.empty) {
        const teacherData = teacherSnapshot.docs[0].data();
        const profile: UserProfile = {
          uid: user.uid,
          email: teacherData.email,
          name: teacherData.name,
          subject: teacherData.subject,
          department: teacherData.department,
          teacherCode: teacherData.teacherCode,
          userType: 'teacher',
          createdAt: teacherData.createdAt,
        };
        setUserProfile(profile);
        console.log("✅ Teacher profile loaded:", teacherData.name);
        return;
      }
      
      // If not a teacher, check regular users collection (students)
      const userDocRef = doc(db, "users", user.uid);
      const userDoc = await getDoc(userDocRef);
      
      if (userDoc.exists()) {
        const userData = userDoc.data();
        const profile: UserProfile = {
          uid: user.uid,
          email: userData.email,
          fullName: userData.fullName,
          userType: 'student',
          createdAt: userData.createdAt,
        };
        setUserProfile(profile);
        console.log("✅ Student profile loaded:", userData.fullName);
      } else {
        // Default fallback
        const profile: UserProfile = {
          uid: user.uid,
          email: user.email || "",
          fullName: user.displayName || "User",
          userType: 'student',
          createdAt: new Date().toISOString(),
        };
        setUserProfile(profile);
      }
    } catch (error) {
      console.error("❌ Error loading user profile:", error);
    }
  };

  // Determine file ownership and permissions
  useEffect(() => {
    if (userProfile && params.fileName) {
      determineFileOwnership();
    }
  }, [userProfile, params.fileName]);

  const determineFileOwnership = async () => {
    try {
      let fileTeacherCode = params.teacherCode;
      let fileType: 'practical' | 'assignment' = 'practical';

      // Determine file type from filename
      if (params.fileName.includes("Assignment") || params.fileName.includes("assignment")) {
        fileType = 'assignment';
      } else if (params.fileName.includes("Practical") || params.fileName.includes("practical")) {
        fileType = 'practical';
      }

      // Try to find teacher code from current user
      if (!fileTeacherCode) {
        try {
          const currentEmail = auth.currentUser?.email || userProfile?.email;
          if (currentEmail) {
            const teachersRef = collection(db, "teachers");
            const emailQuery = query(teachersRef, where("email", "==", currentEmail));
            const emailSnapshot = await getDocs(emailQuery);
            if (!emailSnapshot.empty) {
              const teacherData = emailSnapshot.docs[0].data();
              fileTeacherCode = teacherData.teacherCode;
              console.log("🔎 Found teacherCode by email:", fileTeacherCode);
            }
          }

          // Fallback to teacherCode from loaded profile
          if (!fileTeacherCode && userProfile?.teacherCode) {
            fileTeacherCode = userProfile.teacherCode;
            console.log("🔎 Using teacherCode from userProfile:", fileTeacherCode);
          }
        } catch (err) {
          console.error("❌ Error finding teacherCode by email:", err);
        }
      }
      
      // Extract teacher code from filename pattern
      if (!fileTeacherCode && params.fileName) {
        const teacherCodeMatch = params.fileName.match(/^(TCH\d+\w+)_/);
        if (teacherCodeMatch) {
          fileTeacherCode = teacherCodeMatch[1];
        }
      }

      if (fileTeacherCode) {
        // Get teacher information for this file
        const teachersRef = collection(db, 'teachers');
        const teacherQuery = query(teachersRef, where('teacherCode', '==', fileTeacherCode));
        const teacherSnapshot = await getDocs(teacherQuery);
        
        if (!teacherSnapshot.empty) {
          const teacherData = teacherSnapshot.docs[0].data();
          const isOwner = userProfile?.userType === 'teacher' && 
                         userProfile?.teacherCode === fileTeacherCode;
          
          setFileOwnership({
            teacherCode: fileTeacherCode,
            teacherName: teacherData.name,
            subject: teacherData.subject,
            isOwner,
            fileType,
          });

          console.log(`📁 File ownership determined: ${fileType} file, Teacher ${teacherData.name}, User is owner: ${isOwner}`);
        }
      } else {
        // Fallback: assume current user is owner if they're a teacher
        const isOwner = userProfile?.userType === 'teacher';
        setFileOwnership({
          teacherCode: userProfile?.teacherCode || 'UNKNOWN',
          teacherName: userProfile?.name || 'Unknown Teacher',
          subject: userProfile?.subject || 'Unknown Subject',
          isOwner,
          fileType,
        });
      }
    } catch (error) {
      console.error("❌ Error determining file ownership:", error);
    }
  };

  // Initialize file data
  useEffect(() => {
    if (params.fileName && !authLoading) {
      const nameWithoutExt = params.fileName.replace(".xlsx", "");
      setOriginalFileName(nameWithoutExt);
      
      if (params.fileSize) {
        setFileStats({
          size: parseInt(params.fileSize),
          created: params.timeCreated || "",
        });
      }

      loadExcelData();
    }
  }, [params.fileName, authLoading, userProfile]);

  // Check if user has edit permissions
  const canEdit = useMemo(() => {
    return userProfile?.userType === 'teacher' && fileOwnership?.isOwner === true;
  }, [userProfile, fileOwnership]);

  const canView = useMemo(() => {
    return true; // Students can view files but with read-only access
  }, [userProfile, fileOwnership]);

  // UNIFIED: Column structures for both file types
  const getColumnStructure = (fileType: 'practical' | 'marksheet'): TableColumn[] => {
    if (fileType === 'marksheet') {
        return [
    { key: "Roll No", label: "Roll No", width: 100, type: "text" },
    { key: "Student Name", label: "Student Name", width: 150, type: "text" },
    { key: "Q1_a", label: "Q1-a", width: 70, type: "number" },
    { key: "Q1_b", label: "Q1-b", width: 70, type: "number" },
    { key: "Q1_c", label: "Q1-c", width: 70, type: "number" },
    { key: "Q2_a", label: "Q2-a", width: 70, type: "number" },
    { key: "Q2_b", label: "Q2-b", width: 70, type: "number" },
    { key: "Q2_c", label: "Q2-c", width: 70, type: "number" },
    { key: "Q3_a", label: "Q3-a", width: 70, type: "number" },
    { key: "Q3_b", label: "Q3-b", width: 70, type: "number" },
    { key: "Q3_c", label: "Q3-c", width: 70, type: "number" },
    { key: "Total", label: "Total", width: 100, type: "number" },
    { key: "Percentage", label: "Percentage", width: 100, type: "number" },
    { key: "Grade", label: "Grade", width: 80, type: "grade" },
    { key: "Date", label: "Date", width: 120, type: "date" }
  ];

    } else {
      // Practical columns (14 practicals)
      return [
        { key: "Roll No", label: "Roll No", width: 100, type: 'text' },
        { key: "Student Name", label: "Student Name", width: 150, type: 'text' },
        { key: "Practical 1", label: "Pr1", width: 70, type: 'number' },
        { key: "Practical 2", label: "Pr2", width: 70, type: 'number' },
        { key: "Practical 3", label: "Pr3", width: 70, type: 'number' },
        { key: "Practical 4", label: "Pr4", width: 70, type: 'number' },
        { key: "Practical 5", label: "Pr5", width: 70, type: 'number' },
        { key: "Practical 6", label: "Pr6", width: 70, type: 'number' },
        { key: "Practical 7", label: "Pr7", width: 70, type: 'number' },
        { key: "Practical 8", label: "Pr8", width: 70, type: 'number' },
        { key: "Practical 9", label: "Pr9", width: 70, type: 'number' },
        { key: "Practical 10", label: "Pr10", width: 70, type: 'number' },
        { key: "Practical 11", label: "Pr11", width: 70, type: 'number' },
        { key: "Practical 12", label: "Pr12", width: 70, type: 'number' },
        { key: "Practical 13", label: "Pr13", width: 70, type: 'number' },
        { key: "Practical 14", label: "Pr14", width: 70, type: 'number' },
        { key: "Total", label: "Total", width: 100, type: 'number' },
        { key: "Average", label: "Average", width: 100, type: 'number' },
        { key: "Grade", label: "Grade", width: 80, type: 'grade' },
        { key: "Last Updated", label: "Last Updated", width: 120, type: 'date' }
      ];
    }
  };

  // Ensure all rows have all columns (pad missing values)
  const paddedData = useMemo(() => {
    if (!columns.length || !excelData.length) return [];
    return excelData.map((row) => {
      const paddedRow = { ...row };
      columns.forEach((col) => {
        if (paddedRow[col.key] === undefined || paddedRow[col.key] === null) {
          paddedRow[col.key] = "";
        }
      });
      return paddedRow;
    });
  }, [excelData, columns]);

  // UNIFIED: Enhanced Excel data loading with retry mechanism
  const loadExcelData = async (isRetry: boolean = false) => {
    if (!canView && !isRetry) {
      setError("You don't have permission to view this file.");
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      setDownloadProgress(0);

      await loadFirebaseExcelDataSecure();
      setRetryCount(0); // Reset retry count on success
    } catch (err: any) {
      console.error("❌ Error loading Excel data:", err);
      handleLoadError(err);
    } finally {
      setLoading(false);
    }
  };

  // UNIFIED: Enhanced file loading with multiple path fallbacks
  const loadFirebaseExcelDataSecure = async () => {
    try {
      console.log("📥 Loading Excel file with multi-path fallback...");

      if (!auth.currentUser) throw new Error("User not authenticated.");

      setDownloadProgress(25);

      const storage = getStorage();
      const fileType = fileOwnership?.fileType || 'practical';
      const folderName = fileType === 'assignment' ? 'assignments' : 'practicals';
      
      const possiblePaths = [
        `teacher-files/${fileOwnership?.teacherCode}/${folderName}/${params.fileName}`,
        `teacher-files/${fileOwnership?.teacherCode}/excel-files/${params.fileName}`,
        `teacher-files/${fileOwnership?.teacherCode}/marksheets/${params.fileName}`,

        `teacher-files/${fileOwnership?.teacherCode}/${params.fileName}`,
        // Fallback for different file structures
        `${folderName}/${params.fileName}`,
        `excel-files/${params.fileName}`,
      ];

      console.log(`🔎 Trying multiple paths for ${fileType} file:`, params.fileName);

      let fileRef;
      let downloadURL: string | null = null;
      let fileFound = false;

      for (const path of possiblePaths) {
        try {
          console.log("🔍 Trying path:", path);
          fileRef = ref(storage, path);
          const metadata = await getMetadata(fileRef);
          console.log("✅ Found file at path:", path);
          downloadURL = await getDownloadURL(fileRef);
          fileFound = true;
          break;
        } catch (err: any) {
          console.warn(`⚠️ Path ${path} not found:`, err.code);
          continue;
        }
      }

      if (!fileFound || !downloadURL) {
        throw new Error("File not found in any expected location. The file may have been moved or deleted.");
      }

      setDownloadProgress(50);
      
      // Enhanced fetch with timeout and retry
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

      try {
        const response = await fetch(downloadURL, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        setDownloadProgress(75);
        const arrayBuffer = await response.arrayBuffer();
        console.log(`✅ Downloaded ${arrayBuffer.byteLength} bytes`);
        
        await processUnifiedExcelData(arrayBuffer);
        setDownloadProgress(100);
      } catch (fetchError: any) {
        clearTimeout(timeoutId);
        throw fetchError;
      }
    } catch (err: any) {
      console.error("❌ Secure download error:", err);
      throw err;
    }
  };

  // UNIFIED: Process Excel data for both practical and assignment files
  const processUnifiedExcelData = async (arrayBuffer: ArrayBuffer) => {
    try {
      console.log("📊 Processing Excel data...");

      const workbook = XLSX.read(arrayBuffer, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];

      console.log(`📈 Processing sheet: ${firstSheetName}`);

      // Use proper range to skip title row
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
        header: 1,
        range: 1, // Skip first row (title)
        defval: ""
      });

      if (jsonData.length === 0) {
        console.log("⚠️ No data found in Excel sheet");
        setColumns([]);
        setExcelData([]);
        return;
      }

      // Process headers
      const rawHeaders = (jsonData[0] as string[]).map((h) => String(h || "").trim());
      console.log("📋 Raw headers:", rawHeaders);

      // Determine file type and set appropriate columns
      const isAssignmentFile = params.fileName.includes("Marksheet") || 
                              rawHeaders.some(h => h.includes("Asgn") || h.includes("Marksheet"));
      
      const fileType: 'practical' | 'marksheet' = isAssignmentFile ? 'marksheet' : 'practical';
      const expectedColumns = getColumnStructure(fileType);
      
      setColumns(expectedColumns);
      console.log(`✅ Using ${fileType} column structure with ${expectedColumns.length} columns`);
      
      // Process data with expected structure
      const rows = jsonData.slice(1).map((row: any[]) => {
        const rowObj: Record<string, any> = {};
        expectedColumns.forEach((col, idx) => {
          let value = row[idx];
          
          // Handle different data types
          if (col.type === 'number' && value !== undefined && value !== null && value !== "") {
            const numValue = parseFloat(String(value));
            rowObj[col.key] = isNaN(numValue) ? "" : numValue;
          } else {
            rowObj[col.key] = value !== undefined && value !== null ? String(value).trim() : "";
          }
        });
        return rowObj;
      }).filter(row => row["Roll No"] || row["Student Name"]); // Filter out empty rows

      setExcelData(rows);
      console.log(`✅ ${fileType} Excel processed: ${rows.length} rows, ${expectedColumns.length} columns`);
      
      // Update file ownership with correct type
      if (fileOwnership) {
        setFileOwnership({
          ...fileOwnership,
          fileType
        });
      }
    } catch (err: any) {
      console.error("❌ Error processing Excel data:", err);
      throw new Error("Failed to process Excel file. The file may be corrupted or in an unsupported format.");
    }
  };

  // Enhanced error handling with retry logic
  const handleLoadError = (err: any) => {
    let errorMessage = "Failed to load Excel file.";
    let canRetry = true;

    if (err.message.includes("400")) {
      errorMessage = "Invalid request. The file may have been moved or deleted.";
    } else if (err.message.includes("403")) {
      errorMessage = "Access denied. You don't have permission to view this file.";
      canRetry = false;
    } else if (err.message.includes("404") || err.message.includes("not found")) {
      errorMessage = "File not found. The file may have been deleted or moved.";
    } else if (err.message.includes("auth")) {
      errorMessage = "Authentication required. Please log in and try again.";
      canRetry = false;
    } else if (err.message.includes("timeout") || err.message.includes("aborted")) {
      errorMessage = "Request timed out. Please check your internet connection and try again.";
    } else if (err.message.includes("network") || err.message.includes("fetch")) {
      errorMessage = "Network error. Please check your internet connection.";
    }

    setError(errorMessage);
    console.log(`❌ Load error (attempt ${retryCount + 1}): ${errorMessage}`);
  };

  // Enhanced retry function
  const handleRetry = async () => {
    setRetryCount(prev => prev + 1);
    console.log(`🔄 Retrying file load (attempt ${retryCount + 1})`);
    await loadExcelData(true);
  };

  // Cell editing with type validation
  const handleCellEdit = (rowIndex: number, columnKey: string, currentValue: string) => {
    if (!canEdit) {
      Alert.alert(
        "Permission Denied", 
        "Only the file owner (teacher) can edit this Excel file."
      );
      return;
    }

    setEditingCell({ rowIndex, columnKey });
    setEditingValue(String(currentValue || ""));
    setShowEditModal(true);
  };

  const saveCellEdit = () => {
    if (editingCell && canEdit) {
      const newData = [...excelData];
      const column = columns.find(col => col.key === editingCell.columnKey);
      
      let processedValue = editingValue.trim();
      
      // Type validation based on column type
      if (column?.type === 'number' && processedValue) {
        const numValue = parseFloat(processedValue);
        processedValue = isNaN(numValue) ? "" : numValue.toString();
      }
      
      newData[editingCell.rowIndex][editingCell.columnKey] = processedValue;
      
      // Auto-calculate totals for assignment/practical files
      if (fileOwnership?.fileType === 'assignment') {
        recalculateAssignmentTotals(newData, editingCell.rowIndex);
      } else if (fileOwnership?.fileType === 'practical') {
        recalculatePracticalTotals(newData, editingCell.rowIndex);
      }
      
      setExcelData(newData);
      setHasChanges(true);
      setEditingCell(null);
      setEditingValue("");
      setShowEditModal(false);
    }
  };

  // Auto-calculate totals for assignment rows
  const recalculateAssignmentTotals = (data: TableRow[], rowIndex: number) => {
    const row = data[rowIndex];
    const assignmentMarks = [
      "Assignment 1", "Assignment 2", "Assignment 3",
      "Assignment 4", "Assignment 5", "Assignment 6"
    ].map(key => parseFloat(row[key]) || 0).filter(mark => mark > 0);
    
    const total = assignmentMarks.reduce((sum, mark) => sum + mark, 0);
    const average = assignmentMarks.length > 0 ? total / assignmentMarks.length : 0;
    
    row["Total"] = total;
    row["Average"] = average.toFixed(2);
    row["Grade"] = calculateGrade(average);
    row["Last Updated"] = new Date().toLocaleDateString();
  };

  // Auto-calculate totals for practical rows
  const recalculatePracticalTotals = (data: TableRow[], rowIndex: number) => {
    const row = data[rowIndex];
    const practicalMarks = Array.from({length: 14}, (_, i) => `Practical ${i + 1}`)
      .map(key => parseFloat(row[key]) || 0).filter(mark => mark > 0);
    
    const total = practicalMarks.reduce((sum, mark) => sum + mark, 0);
    const average = practicalMarks.length > 0 ? total / practicalMarks.length : 0;
    
    row["Total"] = total;
    row["Average"] = average.toFixed(2);
    row["Grade"] = calculateGrade(average);
    row["Last Updated"] = new Date().toLocaleDateString();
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

  const cancelCellEdit = () => {
    setEditingCell(null);
    setEditingValue("");
    setShowEditModal(false);
  };

  const addNewRow = () => {
    if (!canEdit) {
      Alert.alert("Permission Denied", "Only teachers can edit this file.");
      return;
    }

    const newRow: Record<string, any> = {};
    columns.forEach((col) => {
      newRow[col.key] = "";
    });
    newRow["Last Updated"] = new Date().toLocaleDateString();
    setExcelData([...excelData, newRow]);
    setHasChanges(true);
  };

  const deleteRow = (rowIndex: number) => {
    if (!canEdit) {
      Alert.alert("Permission Denied", "Only teachers can edit this file.");
      return;
    }

    Alert.alert("Delete Row", "Are you sure you want to delete this row?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          const newData = excelData.filter((_, index) => index !== rowIndex);
          setExcelData(newData);
          setHasChanges(true);
        },
      },
    ]);
  };

  // FIXED: Enhanced save function that overwrites the same file
  const saveChangesToFirebase = async () => {
    if (!canEdit) {
      Alert.alert("Permission Denied", "Only teachers can save changes to this file.");
      return;
    }

    if (!hasChanges) {
      Alert.alert("No Changes", "No changes have been made to save.");
      return;
    }

    try {
      setLoading(true);
      console.log(`💾 Saving ${fileOwnership?.fileType} changes to EXACT SAME FILE...`);

      // **CRITICAL**: Find the exact file path where the original file is stored
      const storage = getStorage();
      const fileType = fileOwnership?.fileType || 'practical';
      const folderName = fileType === 'assignment' ? 'assignments' : 'practicals';
      
      // Try to find the exact original file path
      let originalFilePath = `teacher-files/${fileOwnership?.teacherCode}/${folderName}/${params.fileName}`;
      
      // Verify the file exists at this path
      try {
        const testRef = ref(storage, originalFilePath);
        await getDownloadURL(testRef);
        console.log(`✅ Confirmed original file location: ${originalFilePath}`);
      } catch (testError) {
        // Try alternative paths if the standard path doesn't work
        const alternatePaths = [
          `teacher-files/${fileOwnership?.teacherCode}/excel-files/${params.fileName}`,
          `teacher-files/${fileOwnership?.teacherCode}/${params.fileName}`,
          `${folderName}/${params.fileName}`,
        `teacher-files/${fileOwnership?.teacherCode}/marksheets/${params.fileName}`,

          `excel-files/${params.fileName}`,
        ];
        
        let found = false;
        for (const altPath of alternatePaths) {
          try {
            const altRef = ref(storage, altPath);
            await getDownloadURL(altRef);
            originalFilePath = altPath;
            console.log(`✅ Found file at alternative path: ${altPath}`);
            found = true;
            break;
          } catch (altError) {
            continue;
          }
        }
        
        if (!found) {
          throw new Error("Could not locate the original file to overwrite");
        }
      }

      // Create new workbook with updated data
      const workbook = XLSX.utils.book_new();
      
      // Create worksheet with title row
      const fileTypeLabel = fileOwnership?.fileType === 'assignment' ? 'Assignment Tracking' : 'Practical Manual';
      const worksheetData = [
        [`${fileOwnership?.subject || 'Subject'} - ${fileTypeLabel} (${fileOwnership?.teacherCode || 'TEACHER'}) - Updated: ${new Date().toLocaleString()}`],
        columns.map(col => col.label), // Headers
        ...excelData.map(row => columns.map(col => row[col.key] || "")) // Data
      ];
      
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      
      // Set column widths
      worksheet['!cols'] = columns.map(col => ({ wch: col.width / 8 }));
      
      // Merge title row
      worksheet['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: columns.length - 1 } }
      ];
      
      const sheetName = fileOwnership?.fileType === 'assignment' ? "Assignment Marks" : "Practical Marks";
      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);

      // Add summary sheet
      const summaryData = [
        { "Metric": "Total Students", "Value": excelData.length },
        { "Metric": "Last Updated", "Value": new Date().toLocaleString() },
        { "Metric": "Updated By", "Value": userProfile?.name || userProfile?.fullName || "Unknown" },
        { "Metric": "Teacher", "Value": fileOwnership?.teacherName || "Unknown" },
        { "Metric": "Subject", "Value": fileOwnership?.subject || "Unknown" },
        { "Metric": "Teacher Code", "Value": fileOwnership?.teacherCode || "Unknown" },
        { "Metric": "File Type", "Value": fileTypeLabel },
        { "Metric": "Original File", "Value": params.fileName },
        { "Metric": "File Path", "Value": originalFilePath }
      ];
      
      const summaryWorksheet = XLSX.utils.json_to_sheet(summaryData);
      XLSX.utils.book_append_sheet(workbook, summaryWorksheet, "Summary");

      // Generate Excel file
      console.log("📝 Generating updated Excel file...");
      const excelBuffer = XLSX.write(workbook, {
        bookType: "xlsx",
        type: "array",
      });

      // Create blob and upload to the EXACT SAME PATH
      const tempUri = `${FileSystem.documentDirectory}temp_updated_${params.fileName}`;
      const base64Data = Buffer.from(excelBuffer).toString("base64");

      await FileSystem.writeAsStringAsync(tempUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = () => resolve(xhr.response);
        xhr.onerror = () => reject(new Error("Failed to create blob"));
        xhr.responseType = "blob";
        xhr.open("GET", tempUri, true);
        xhr.send();
      });

      // **CRITICAL**: Upload to the EXACT SAME path to overwrite the original file
      console.log(`☁️ Overwriting original file at: ${originalFilePath}`);
      const fileRef = ref(storage, originalFilePath);
      
      await uploadBytes(fileRef, blob);
      console.log(`✅ Successfully overwrote file at: ${originalFilePath}`);

      // Clean up
      blob.close && blob.close();
      await FileSystem.deleteAsync(tempUri, { idempotent: true });

      setHasChanges(false);
      setIsEditing(false);

      Alert.alert(
        "✅ File Updated Successfully!",
        `${fileTypeLabel} file has been updated and saved!\n\n📁 File: ${params.fileName}\n👥 Students: ${excelData.length}\n✏️ Updated by: ${userProfile?.name || userProfile?.fullName}\n📅 Last updated: ${new Date().toLocaleString()}\n\n💾 All changes have been permanently saved to the same file. When you or others open this file again, the updated data will be displayed.`,
        [{ text: "OK" }]
      );
    } catch (error) {
      console.error("❌ Error saving changes:", error);
      Alert.alert(
        "❌ Save Failed", 
        `Failed to save changes to the file.\n\nError: ${error.message}\n\nThe file may be in use by another user or there may be a network issue. Please try again.`
      );
    } finally {
      setLoading(false);
    }
  };

  const discardChanges = () => {
    Alert.alert(
      "Discard Changes",
      "Are you sure you want to discard all changes? This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Discard",
          style: "destructive",
          onPress: () => {
            setIsEditing(false);
            setHasChanges(false);
            loadExcelData(); // Reload original data
          },
        },
      ]
    );
  };

  const handleDownload = async () => {
    try {
      const fileTypeLabel = fileOwnership?.fileType === 'assignment' ? 'assignment tracking' : 'practical manual';
      Alert.alert(
        "Download File",
        `Download this ${fileTypeLabel} file to your device?`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Download",
            onPress: async () => {
              try {
                setLoading(true);

                const storage = getStorage();
                const folderName = fileOwnership?.fileType === 'assignment' ? 'assignments' : 'practicals';
                const filePath = `teacher-files/${fileOwnership?.teacherCode}/${folderName}/${params.fileName}`;
                const fileRef = ref(storage, filePath);
                const blob = await getBlob(fileRef);

                const arrayBuffer = await blob.arrayBuffer();
                const base64Data = Buffer.from(arrayBuffer).toString("base64");

                const localPath = `${FileSystem.documentDirectory}${params.fileName}`;
                await FileSystem.writeAsStringAsync(localPath, base64Data, {
                  encoding: FileSystem.EncodingType.Base64,
                });

                console.log("✅ File saved locally:", localPath);

                const isAvailable = await Sharing.isAvailableAsync();
                if (isAvailable) {
                  await Sharing.shareAsync(localPath, {
                    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                    dialogTitle: `Save ${fileTypeLabel} Excel File`,
                    UTI: "com.microsoft.excel.xlsx",
                  });
                } else {
                  Alert.alert("Success", `${fileTypeLabel} file downloaded successfully!`);
                }
              } catch (downloadError) {
                console.error("❌ Download error:", downloadError);
                Alert.alert("Error", "Failed to download file");
              } finally {
                setLoading(false);
              }
            },
          },
        ]
      );
    } catch (err: any) {
      console.error("❌ Error initiating download:", err);
      Alert.alert("Error", "Failed to initiate download");
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatDate = (dateString: string): string => {
    if (!dateString) return "Unknown";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatCellValue = (value: any, column: TableColumn): string => {
    if (value === undefined || value === null || value === "") return "";
    
    if (column.type === 'number') {
      const num = parseFloat(String(value));
      return isNaN(num) ? "" : num.toString();
    }
    
    return String(value);
  };

  if (authLoading || loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#00B386" />
          <Text style={styles.loadingText}>
            {downloadProgress > 0
              ? `Loading... ${downloadProgress}%`
              : authLoading
              ? "Checking permissions..."
              : "Loading Excel file..."}
          </Text>
          {downloadProgress > 0 && (
            <View style={styles.progressBar}>
              <View
                style={[styles.progressFill, { width: `${downloadProgress}%` }]}
              />
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      
      {/* Enhanced Header with Save Indicator */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            if (hasChanges) {
              Alert.alert(
                "⚠️ Unsaved Changes",
                "You have unsaved changes that will be lost. What would you like to do?",
                [
                  {
                    text: "Discard & Exit",
                    style: "destructive",
                    onPress: () => router.back(),
                  },
                  {
                    text: "Save & Exit",
                    onPress: async () => {
                      await saveChangesToFirebase();
                      router.back();
                    },
                  },
                  { text: "Cancel", style: "cancel" },
                ]
              );
            } else {
              router.back();
            }
          }}
        >
          <View style={styles.backButtonCircle}>
            <Octicons name="arrow-left" size={20} color="#000" />
          </View>
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>
            {fileOwnership?.fileType === 'marksheet' ? 'Marksheet Tracker' : 'Manual Tracker'}
            {hasChanges && " • Modified"}
          </Text>
          <Text style={styles.headerSubtitle}>
            {canEdit ? "Edit Mode Available" : "Read-Only Mode"}
          </Text>
        </View>

        <View style={styles.headerActions}>
          {!isEditing ? (
            <>
              {canEdit && (
                <TouchableOpacity
                  style={[styles.actionButton, styles.editButton]}
                  onPress={() => setIsEditing(true)}
                >
                  <Octicons name="pencil" size={18} color="#FFF" />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.actionButton}
                onPress={handleDownload}
              >
                <Octicons name="download" size={18} color="#00B386" />
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity
                style={[
                  styles.actionButton, 
                  hasChanges ? styles.saveButton : styles.disabledButton
                ]}
                onPress={saveChangesToFirebase}
                disabled={!hasChanges}
              >
                {loading ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Octicons
                    name="check"
                    size={18}
                    color={hasChanges ? "#FFF" : "#999"}
                  />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.actionButton, styles.cancelButton]}
                onPress={discardChanges}
              >
                <Octicons name="x" size={18} color="#FFF" />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* File Info Card with Edit Status */}
        <View style={styles.section}>
          <View style={[
            styles.fileCard, 
            canEdit ? styles.teacherFileCard : styles.studentFileCard
          ]}>
            <View style={[
              styles.fileIcon, 
              canEdit ? styles.teacherFileIcon : styles.studentFileIcon
            ]}>
              <Octicons name="file-excel" size={32} color="#FFFFFF" />
            </View>
            
            <Text style={styles.fileName}>{originalFileName}</Text>
            <Text style={styles.fileSubtitle}>
              {fileOwnership ? 
                `${fileOwnership.subject} • ${fileOwnership.teacherName}` : 
                `${fileOwnership?.fileType === 'assignment' ? 'Assignment' : 'Practical'} Tracking File`
              }
            </Text>
            
            <View style={[
              styles.fileBadge,
              hasChanges ? styles.modifiedBadge : canEdit ? styles.teacherBadge : styles.studentBadge
            ]}>
              <Text style={styles.fileBadgeText}>
                {hasChanges ? "⚠️ Modified" : canEdit ? "✏️ Editable" : "👁️ Read-Only"}
              </Text>
            </View>

            {canEdit && isEditing && (
              <TouchableOpacity
                style={styles.addRowButton}
                onPress={addNewRow}
              >
                <Octicons name="plus" size={16} color="#00B386" />
                <Text style={styles.addRowText}>Add Student</Text>
              </TouchableOpacity>
            )}

            {hasChanges && (
              <View style={styles.changesIndicator}>
                <Text style={styles.changesText}>
                  💾 You have unsaved changes. Click the checkmark to save permanently.
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Data Table - Same as before but with updated save functionality */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {isEditing ? "Edit Data" : `${fileOwnership?.fileType === 'marksheet' ? 'Marksheet' : 'Practical'} Tracker`}
            </Text>
            <Text style={styles.sectionSubtitle}>
              {paddedData.length} students × {columns.length} columns
            </Text>
          </View>

          {!!error ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateIcon}>⚠️</Text>
              <Text style={styles.emptyStateText}>Error Loading Excel File</Text>
              <Text style={styles.emptyStateSubtext}>{error}</Text>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleRetry}
              >
                <Octicons name="sync" size={16} color="#FFFFFF" />
                <Text style={styles.retryButtonText}>
                  Retry {retryCount > 0 && `(${retryCount})`}
                </Text>
              </TouchableOpacity>
            </View>
          ) : columns.length === 0 || paddedData.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateIcon}>📄</Text>
              <Text style={styles.emptyStateText}>No Data Found</Text>
              <Text style={styles.emptyStateSubtext}>
                The Excel file appears to be empty
              </Text>
            </View>
          ) : (
            <View style={styles.tableCard}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={true}
                style={styles.horizontalScroll}
              >
                <View style={styles.table}>
                  {/* Table Header */}
                  <View style={styles.tableRow}>
                    {canEdit && isEditing && (
                      <View
                        style={[
                          styles.tableCell,
                          styles.headerCell,
                          { width: 50 },
                        ]}
                      >
                        <Text style={styles.headerText}>Del</Text>
                      </View>
                    )}
                    {columns.map((col, index) => (
                      <View
                        key={index}
                        style={[
                          styles.tableCell,
                          styles.headerCell,
                          { width: col.width },
                        ]}
                      >
                        <Text style={styles.headerText} numberOfLines={2}>
                          {col.label}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Table Rows */}
                  {paddedData.slice(0, 100).map((row, rowIndex) => (
                    <View
                      key={rowIndex}
                      style={[
                        styles.tableRow,
                        rowIndex % 2 === 1 && styles.alternateRow,
                      ]}
                    >
                      {canEdit && isEditing && (
                        <View style={[styles.tableCell, { width: 50 }]}>
                          <TouchableOpacity
                            style={styles.deleteRowButton}
                            onPress={() => deleteRow(rowIndex)}
                          >
                            <Octicons name="trash" size={14} color="#FF6B47" />
                          </TouchableOpacity>
                        </View>
                      )}
                      {columns.map((col, cellIndex) => (
                        <TouchableOpacity
                          key={cellIndex}
                          style={[
                            styles.tableCell, 
                            { width: col.width },
                            col.type === 'number' && styles.numberCell,
                            canEdit && isEditing && styles.editableCell
                          ]}
                          onPress={() =>
                            canEdit && isEditing &&
                            handleCellEdit(
                              rowIndex,
                              col.key,
                              row[col.key] || ""
                            )
                          }
                          disabled={!canEdit || !isEditing}
                        >
                          <Text
                            style={[
                              styles.cellText,
                              col.type === 'number' && styles.numberCellText,
                              col.type === 'grade' && styles.gradeCellText,
                              canEdit && isEditing && styles.editableCellText,
                            ]}
                            numberOfLines={2}
                          >
                            {formatCellValue(row[col.key], col)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ))}
                  
                  {paddedData.length > 100 && (
                    <View style={styles.moreRowsIndicator}>
                      <Text style={styles.moreRowsText}>
                        + {paddedData.length - 100} more students...
                      </Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            </View>
          )}
        </View>

        {/* File Details with Save Status */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>File Details</Text>
          </View>

          <View style={styles.infoGrid}>
            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>👨‍🏫</Text>
              <Text style={styles.infoLabel}>Teacher</Text>
              <Text style={styles.infoValue}>
                {fileOwnership?.teacherName || "Unknown"}
              </Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>📚</Text>
              <Text style={styles.infoLabel}>Subject</Text>
              <Text style={styles.infoValue}>
                {fileOwnership?.subject || "Unknown"}
              </Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>🎓</Text>
              <Text style={styles.infoLabel}>Students</Text>
              <Text style={styles.infoValue}>
                {paddedData.length} enrolled
              </Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>📊</Text>
              <Text style={styles.infoLabel}>Type</Text>
              <Text style={styles.infoValue}>
                {fileOwnership?.fileType === 'marksheet' ? 'Marksheet' : 'Practical'}
              </Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>💾</Text>
              <Text style={styles.infoLabel}>Status</Text>
              <Text style={styles.infoValue}>
                {hasChanges ? "Modified" : "Saved"}
              </Text>
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.infoIcon}>🔒</Text>
              <Text style={styles.infoLabel}>Access</Text>
              <Text style={styles.infoValue}>
                {canEdit ? "Full Access" : "Read Only"}
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Cell Edit Modal */}
      <Modal
        visible={showEditModal}
        transparent={true}
        animationType="slide"
        onRequestClose={cancelCellEdit}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.editModal}>
            <View style={styles.editModalHeader}>
              <Text style={styles.editModalTitle}>Edit Cell Value</Text>
              <TouchableOpacity onPress={cancelCellEdit}>
                <Octicons name="x" size={20} color="#666" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.editModalInput}
              value={editingValue}
              onChangeText={setEditingValue}
              placeholder="Enter value"
              keyboardType={
                editingCell && columns.find(col => col.key === editingCell.columnKey)?.type === 'number' 
                  ? 'numeric' 
                  : 'default'
              }
              multiline={false}
              autoFocus
            />
            <View style={styles.editModalActions}>
              <TouchableOpacity
                style={styles.editModalCancel}
                onPress={cancelCellEdit}
              >
                <Text style={styles.editModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.editModalSave}
                onPress={saveCellEdit}
              >
                <Text style={styles.editModalSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// Enhanced styles with additional indicators
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 40,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    fontFamily: "IBM-Regular",
  },
  progressBar: {
    width: "80%",
    height: 4,
    backgroundColor: "#E5E5E5",
    borderRadius: 2,
    marginTop: 16,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: "#00B386",
    borderRadius: 2,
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
  },
  backButtonCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F6EFEF",
    borderColor: "rgba(0, 0, 0, 0.17)",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  headerSubtitle: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
    width: 120,
    justifyContent: "flex-end",
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F6EFEF",
    borderColor: "rgba(0, 0, 0, 0.17)",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  editButton: {
    backgroundColor: "#00B386",
    borderColor: "#00B386",
  },
  saveButton: {
    backgroundColor: "#00B386",
    borderColor: "#00B386",
  },
  cancelButton: {
    backgroundColor: "#FF6B47",
    borderColor: "#FF6B47",
  },
  disabledButton: {
    backgroundColor: "#E5E5E5",
    borderColor: "#E5E5E5",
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
  fileCard: {
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    borderColor: "rgba(0, 0, 0, 0.1)",
    borderWidth: 1,
  },
  teacherFileCard: {
    backgroundColor: "#F0FDF4",
  },
  studentFileCard: {
    backgroundColor: "#F0F9FF",
  },
  fileIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  teacherFileIcon: {
    backgroundColor: "#00B386",
  },
  studentFileIcon: {
    backgroundColor: "#4A90E2",
  },
  fileName: {
    fontSize: 24,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
    textAlign: "center",
  },
  fileSubtitle: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 12,
    textAlign: "center",
  },
  fileBadge: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 15,
    marginBottom: 16,
  },
  teacherBadge: {
    backgroundColor: "#00B386",
  },
  studentBadge: {
    backgroundColor: "#4A90E2",
  },
  modifiedBadge: {
    backgroundColor: "#FF9500",
  },
  fileBadgeText: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },
  addRowButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    borderWidth: 1,
    borderColor: "#00B386",
    marginBottom: 12,
  },
  addRowText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#00B386",
  },
  changesIndicator: {
    backgroundColor: "#FFF9E6",
    borderColor: "#FFD700",
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    alignItems: "center",
  },
  changesText: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#B8860B",
    textAlign: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  sectionSubtitle: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  tableCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    borderColor: "rgba(0, 0, 0, 0.17)",
    borderWidth: 2,
    overflow: "hidden",
  },
  horizontalScroll: {
    maxHeight: 600,
  },
  table: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    overflow: "hidden",
    margin: 12,
  },
  tableRow: {
    flexDirection: "row",
    minHeight: 48,
    alignItems: "center",
  },
  alternateRow: {
    backgroundColor: "#FAFAFA",
  },
  tableCell: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#E5E5E5",
    justifyContent: "center",
  },
  numberCell: {
    alignItems: "center",
  },
  editableCell: {
    backgroundColor: "#F8F9FA",
  },
  headerCell: {
    backgroundColor: "#F0F9FF",
    minHeight: 48,
  },
  headerText: {
    fontSize: 12,
    fontFamily: "IBM-Bold",
    textAlign: "center",
    color: "#000",
  },
  cellText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    lineHeight: 16,
    color: "#333",
    textAlign: "left",
  },
  numberCellText: {
    textAlign: "center",
    fontFamily: "IBM-Medium",
  },
  gradeCellText: {
    textAlign: "center",
    fontFamily: "IBM-Bold",
    color: "#00B386",
  },
  editableCellText: {
    backgroundColor: "#F8F9FA",
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: "#00B386",
  },
  deleteRowButton: {
    padding: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  moreRowsIndicator: {
    padding: 16,
    backgroundColor: "#F8F9FA",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#E5E5E5",
  },
  moreRowsText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyStateIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyStateText: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 8,
    textAlign: "center",
  },
  emptyStateSubtext: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 16,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#00B386",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 8,
  },
  retryButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontFamily: "IBM-Bold",
  },
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  infoCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
    borderColor: "rgba(0, 0, 0, 0.17)",
    borderWidth: 2,
    width: "48%",
  },
  infoIcon: {
    fontSize: 24,
    marginBottom: 8,
  },
  infoLabel: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 4,
    textAlign: "center",
  },
  infoValue: {
    fontSize: 14,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  editModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 20,
    width: "100%",
    maxWidth: 400,
  },
  editModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  editModalTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  editModalInput: {
    borderWidth: 1,
    borderColor: "#E5E5E5",
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    minHeight: 48,
    marginBottom: 20,
  },
  editModalActions: {
    flexDirection: "row",
    gap: 12,
  },
  editModalCancel: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 10,
    backgroundColor: "#F5F5F5",
  },
  editModalCancelText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  editModalSave: {
    flex: 1,
    paddingVertical: 12,
    alignItems: "center",
    borderRadius: 10,
    backgroundColor: "#00B386",
  },
  editModalSaveText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },
});
