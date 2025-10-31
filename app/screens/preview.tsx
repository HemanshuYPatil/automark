// screens/MarksheetScanScreen.tsx (Complete Fixed Code)
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  SafeAreaView,
  Image,
  Alert,
  Dimensions,
  Animated,
  ActivityIndicator,
  Modal,
  ScrollView,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import XLSX from "xlsx";
import { Buffer } from "buffer";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { router, useLocalSearchParams } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import Constants from "expo-constants";
import { getStorage, ref, uploadBytes, getDownloadURL } from "firebase/storage";
import {
  collection,
  addDoc,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "../../db/firebase";
import { useAuth } from "../../hooks/useAuth";

const { width, height } = Dimensions.get("window");

const OPENROUTER_API_KEY = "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";
  // Constants?.expoConfig?.extra?.OPEN_ROUTER;
  
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1/chat/completions";

interface ExtractedMarksData {
  name: string;
  rollNumber?: string;
  department: string;
  subject?: string;
  marks: number;
  totalMarks: number;
  percentage?: number;
  grade?: string;
  date?: string;
  academicYear?: string;
  faculty?: string;
  course?: string;
  teacherCode?: string;
  questionMarks: {
    q1?: { a?: number; b?: number; c?: number };
    q2?: { a?: number; b?: number; c?: number };
    q3?: { a?: number; b?: number; c?: number };
  };
}

interface StudentMarksRow {
  "Roll No": string;
  "Student Name": string;
  Q1_a: number | "";
  Q1_b: number | "";
  Q1_c: number | "";
  Q2_a: number | "";
  Q2_b: number | "";
  Q2_c: number | "";
  Q3_a: number | "";
  Q3_b: number | "";
  Q3_c: number | "";
  Total: number | "";
  Percentage: string;
  Grade: string;
  Date: string;
}

interface TeacherInfo {
  uid: string;
  name: string;
  subject: string;
  subjectCode: string;
  teacherCode: string;
  email: string;
}

export default function MarksheetScanScreen() {
  const { subjectId, subjectName, subjectCode, teacherId, teachercode } =
    useLocalSearchParams();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [showCamera, setShowCamera] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<"back" | "front">("back");
  const [scannedImage, setScannedImage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [extractedData, setExtractedData] = useState<ExtractedMarksData | null>(
    null
  );
  const [showPreview, setShowPreview] = useState(false);
  const [teacherInfo, setTeacherInfo] = useState<TeacherInfo | null>(null);
  const [isReady, setIsReady] = useState(false);

  const { user, isTeacher } = useAuth();
  const fontsLoaded = useLoadFonts();

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;

  // FIXED: Simplified loading logic
  useEffect(() => {
    const initializeScreen = async () => {
      try {
        console.log("🔄 Initializing MarksheetScanScreen...");

        if (!teacherId) {
          console.log("❌ No teacherId provided");
          Alert.alert("Error", "Teacher information missing");
          router.back();
          return;
        }

        await loadTeacherInfo();
        setIsReady(true);
        console.log("✅ MarksheetScanScreen initialized successfully");
      } catch (error) {
        console.error("❌ Initialization error:", error);
        Alert.alert("Error", "Failed to initialize screen");
        router.back();
      }
    };

    initializeScreen();
  }, [teacherId]);

  // FIXED: Simplified animation trigger
  useEffect(() => {
    if (isReady && fontsLoaded) {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 80,
          friction: 12,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isReady, fontsLoaded]);

  // FIXED: Updated loadTeacherInfo to be more robust
  const loadTeacherInfo = async () => {
    try {
      console.log("🔍 Loading teacher info for teacherId:", teacherId);

      if (!teacherId) {
        throw new Error("Teacher ID is required");
      }

      const teacherDocRef = doc(db, "teachers", teacherId as string);
      const teacherDoc = await getDoc(teacherDocRef);

      if (teacherDoc.exists()) {
        const teacherData = teacherDoc.data();
        console.log("✅ Found teacher data:", teacherData);

        setTeacherInfo({
          uid: teacherData.uid,
          name: teacherData.name,
          subject: teacherData.subject,
          subjectCode: teacherData.subjectCode,
          teacherCode: teacherData.teacherCode,
          email: teacherData.email || "",
        });
        return;
      }

      const teachersRef = collection(db, "teachers");
      const teacherQuery = query(teachersRef, where("uid", "==", teacherId));
      const teacherSnapshot = await getDocs(teacherQuery);

      if (!teacherSnapshot.empty) {
        const teacherData = teacherSnapshot.docs[0].data();
        console.log("✅ Found teacher by uid query:", teacherData);

        setTeacherInfo({
          uid: teacherData.uid,
          name: teacherData.name,
          subject: teacherData.subject,
          subjectCode: teacherData.subjectCode,
          teacherCode: teacherData.teacherCode,
          email: teacherData.email || "",
        });
        return;
      }

      throw new Error("Teacher not found");
    } catch (error) {
      console.error("❌ Error loading teacher info:", error);
      throw error;
    }
  };

  const handleTakePhoto = async () => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert(
          "Permission Required",
          "Camera permission is required to scan marksheets"
        );
        return;
      }
    }
    setShowCamera(true);
  };

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]) {
        setScannedImage(result.assets[0].uri);
        extractMarksData(result.assets[0].uri);
      }
    } catch (error) {
      console.error("Error picking image:", error);
      Alert.alert("Error", "Failed to pick image from gallery");
    }
  };

  const toggleCameraFacing = () => {
    setCameraFacing((current) => (current === "back" ? "front" : "back"));
  };

  const takePicture = async () => {
    if (!cameraRef.current) {
      Alert.alert("Error", "Camera not ready");
      return;
    }

    try {
      console.log("📸 Taking picture...");

      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        base64: false,
      });

      console.log("✅ Photo taken successfully:", photo.uri);
      setScannedImage(photo.uri);
      setShowCamera(false);
      extractMarksData(photo.uri);
    } catch (error) {
      console.error("❌ Photo capture error:", error);
      Alert.alert("Error", `Failed to capture photo: ${error.message}`);
    }
  };

  const convertImageToBase64 = async (uri: string): Promise<string> => {
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return base64;
    } catch (error) {
      console.error("Error converting image to base64:", error);
      throw error;
    }
  };

  const extractMarksData = async (imageUri: string) => {
    try {
      setExtracting(true);
      console.log(
        "🔍 Starting enhanced marksheet analysis for question-wise marks..."
      );

      const base64Image = await convertImageToBase64(imageUri);

      const prompt = `
        Analyze this academic answer sheet/exam marksheet image and extract detailed question-wise marks in JSON format.

        Look for marks table with structure like:
        Roll No. | Student Name | Q1 (a, b, c) | Q2 (a, b, c) | Q3 (a, b, c) | Total

        Extract ALL visible question marks and sub-question marks. Total marks should be out of 30 maximum.

        Return JSON in this exact format:
        {
          "name": "student name from sheet",
          "rollNumber": "roll number/student ID",
          "department": "department/course name",
          "subject": "subject name if visible",
          "marks": total_marks_obtained,
          "totalMarks": total_possible_marks,
          "percentage": calculated_percentage,
          "grade": "grade if visible or calculated",
          "date": "date if visible or current date",
          "questionMarks": {
            "q1": {
              "a": marks_for_q1_part_a_or_null,
              "b": marks_for_q1_part_b_or_null,
              "c": marks_for_q1_part_c_or_null
            },
            "q2": {
              "a": marks_for_q2_part_a_or_null,
              "b": marks_for_q2_part_b_or_null,
              "c": marks_for_q2_part_c_or_null
            },
            "q3": {
              "a": marks_for_q3_part_a_or_null,
              "b": marks_for_q3_part_b_or_null,
              "c": marks_for_q3_part_c_or_null
            }
          }
        }

        Instructions:
        - Extract individual sub-question marks (a, b, c parts) for each question
        - If only total marks are visible, distribute them equally across sub-parts
        - Calculate percentage if total marks are available
        - Extract student name and roll number carefully
        - Return only valid JSON without any additional text
        - Total marks should not exceed 30
      `;

      const response = await fetch(OPENROUTER_BASE_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://marksheet-scanner.com",
          "X-Title": "Question-wise Marksheet Scanner",
        },
        body: JSON.stringify({
          model: "meta-llama/llama-4-maverick:free",
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: prompt,
                },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:image/jpeg;base64,${base64Image}`,
                  },
                },
              ],
            },
          ],
          max_tokens: 2000,
          temperature: 0.1,
        }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const data = await response.json();
      const extractedText = data.choices[0]?.message?.content;

      if (!extractedText) {
        throw new Error("No response from AI");
      }

      console.log("📄 AI Response:", extractedText);

      const parsedData = parseMarksData(extractedText);
      if (parsedData) {
        console.log("✅ Successfully extracted marks data");
        setExtractedData(parsedData);
        setShowPreview(true);
      } else {
        throw new Error("Failed to parse marks data");
      }
    } catch (error) {
      console.error("❌ Extraction error:", error);
      Alert.alert(
        "Extraction Failed",
        `Unable to extract marks data: ${error.message}`
      );
    } finally {
      setExtracting(false);
    }
  };

  const parseMarksData = (extractedText: string): ExtractedMarksData | null => {
    try {
      let jsonMatch = extractedText.match(/``````/);
      let jsonString = "";

      if (jsonMatch) {
        jsonString = jsonMatch[1];
      } else {
        const startIndex = extractedText.indexOf("{");
        const lastIndex = extractedText.lastIndexOf("}");

        if (startIndex !== -1 && lastIndex !== -1) {
          jsonString = extractedText.substring(startIndex, lastIndex + 1);
        } else {
          return null;
        }
      }

      jsonString = jsonString
        .replace(/,(\s*[}\]])/g, "$1")
        .replace(/\s+/g, " ")
        .trim();

      const parsedData = JSON.parse(jsonString);

      const cleanedData: ExtractedMarksData = {
        name: parsedData.name || "Unknown Student",
        rollNumber: parsedData.rollNumber || null,
        department: parsedData.department || "Unknown Department",
        subject: parsedData.subject || teacherInfo?.subject || null,
        marks: parseFloat(parsedData.marks) || 0,
        totalMarks: Math.min(parseFloat(parsedData.totalMarks) || 30, 30),
        percentage: parsedData.percentage
          ? parseFloat(parsedData.percentage)
          : null,
        grade: parsedData.grade || calculateGrade(parsedData.percentage || 0),
        date: parsedData.date || new Date().toLocaleDateString(),
        teacherCode: teacherInfo?.teacherCode,
        questionMarks: parsedData.questionMarks || {
          q1: { a: null, b: null, c: null },
          q2: { a: null, b: null, c: null },
          q3: { a: null, b: null, c: null },
        },
      };

      if (!cleanedData.percentage && cleanedData.totalMarks > 0) {
        cleanedData.percentage =
          Math.round((cleanedData.marks / cleanedData.totalMarks) * 100 * 100) /
          100;
      }

      return cleanedData;
    } catch (parseError) {
      console.error("❌ JSON parsing error:", parseError);
      return null;
    }
  };

  const calculateGrade = (percentage: number): string => {
    if (percentage >= 90) return "A+";
    if (percentage >= 80) return "A";
    if (percentage >= 70) return "B+";
    if (percentage >= 60) return "B";
    if (percentage >= 50) return "C";
    if (percentage >= 40) return "D";
    return "F";
  };

  const createMarksheetExcel = (
    existingData: StudentMarksRow[],
    newStudentData: ExtractedMarksData
  ): XLSX.WorkBook => {
    const workbook = XLSX.utils.book_new();

    const newRow: StudentMarksRow = {
      "Roll No": newStudentData.rollNumber || "N/A",
      "Student Name": newStudentData.name,
      Q1_a: newStudentData.questionMarks?.q1?.a ?? "",
      Q1_b: newStudentData.questionMarks?.q1?.b ?? "",
      Q1_c: newStudentData.questionMarks?.q1?.c ?? "",
      Q2_a: newStudentData.questionMarks?.q2?.a ?? "",
      Q2_b: newStudentData.questionMarks?.q2?.b ?? "",
      Q2_c: newStudentData.questionMarks?.q2?.c ?? "",
      Q3_a: newStudentData.questionMarks?.q3?.a ?? "",
      Q3_b: newStudentData.questionMarks?.q3?.b ?? "",
      Q3_c: newStudentData.questionMarks?.q3?.c ?? "",
      Total: newStudentData.marks || "",
      Percentage: newStudentData.percentage
        ? `${newStudentData.percentage}%`
        : "",
      Grade: newStudentData.grade || "",
      Date: newStudentData.date || new Date().toLocaleDateString(),
    };

    const existingStudentIndex = existingData.findIndex(
      (row) =>
        row["Roll No"] === newRow["Roll No"] &&
        newRow["Roll No"] !== "N/A" &&
        newRow["Roll No"] !== ""
    );

    let updatedData: StudentMarksRow[];
    if (existingStudentIndex !== -1 && newRow["Roll No"] !== "N/A") {
      updatedData = [...existingData];
      updatedData[existingStudentIndex] = newRow;
      console.log(`Updated existing student: ${newRow["Roll No"]}`);
    } else {
      updatedData = [...existingData, newRow];
      console.log(
        `Added new student: ${newRow["Student Name"]} (${newRow["Roll No"]})`
      );
    }

    const worksheet = XLSX.utils.aoa_to_sheet([]);

    const headers = [
      [
        `${teacherInfo?.subject} - Question-wise Marksheet Tracker (${
          teacherInfo?.teacherCode
        }) - Updated: ${new Date().toLocaleString()}`,
      ],
      ["", "", "Q1", "", "", "Q2", "", "", "Q3", "", "", "", "", "", ""],
      [
        "Roll No",
        "Student Name",
        "a",
        "b",
        "c",
        "a",
        "b",
        "c",
        "a",
        "b",
        "c",
        "Total",
        "Percentage",
        "Grade",
        "Date",
      ],
    ];

    XLSX.utils.sheet_add_aoa(worksheet, headers, { origin: "A1" });

    const dataForSheet = updatedData
      .sort((a, b) => a["Roll No"].localeCompare(b["Roll No"]))
      .map((row) => [
        row["Roll No"],
        row["Student Name"],
        row["Q1_a"],
        row["Q1_b"],
        row["Q1_c"],
        row["Q2_a"],
        row["Q2_b"],
        row["Q2_c"],
        row["Q3_a"],
        row["Q3_b"],
        row["Q3_c"],
        row["Total"],
        row["Percentage"],
        row["Grade"],
        row["Date"],
      ]);

    XLSX.utils.sheet_add_aoa(worksheet, dataForSheet, { origin: "A4" });

    worksheet["!cols"] = [
      { wch: 12 },
      { wch: 20 },
      { wch: 8 },
      { wch: 8 },
      { wch: 8 },
      { wch: 8 },
      { wch: 8 },
      { wch: 8 },
      { wch: 8 },
      { wch: 8 },
      { wch: 8 },
      { wch: 10 },
      { wch: 12 },
      { wch: 8 },
      { wch: 12 },
    ];

    worksheet["!merges"] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 14 } },
      { s: { r: 1, c: 2 }, e: { r: 1, c: 4 } },
      { s: { r: 1, c: 5 }, e: { r: 1, c: 7 } },
      { s: { r: 1, c: 8 }, e: { r: 1, c: 10 } },
      { s: { r: 1, c: 0 }, e: { r: 2, c: 0 } },
      { s: { r: 1, c: 1 }, e: { r: 2, c: 1 } },
      { s: { r: 1, c: 11 }, e: { r: 2, c: 11 } },
      { s: { r: 1, c: 12 }, e: { r: 2, c: 12 } },
      { s: { r: 1, c: 13 }, e: { r: 2, c: 13 } },
      { s: { r: 1, c: 14 }, e: { r: 2, c: 14 } },
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, "Question-wise Marks");

    const summaryData = [
      { Metric: "Total Students", Value: updatedData.length },
      { Metric: "Subject", Value: teacherInfo?.subject || "N/A" },
      { Metric: "Teacher", Value: teacherInfo?.name || "N/A" },
      { Metric: "Teacher Code", Value: teacherInfo?.teacherCode },
      { Metric: "Last Updated", Value: new Date().toLocaleString() },
      { Metric: "Average Marks", Value: calculateAverageMarks(updatedData) },
    ];

    const summaryWorksheet = XLSX.utils.json_to_sheet(summaryData);
    XLSX.utils.book_append_sheet(workbook, summaryWorksheet, "Summary");

    return workbook;
  };

  const calculateAverageMarks = (data: StudentMarksRow[]): number => {
    const validMarks = data
      .map((row) =>
        typeof row.Total === "number"
          ? row.Total
          : parseFloat(String(row.Total)) || 0
      )
      .filter((mark) => mark > 0);

    if (validMarks.length === 0) return 0;
    return (
      Math.round(
        (validMarks.reduce((sum, mark) => sum + mark, 0) / validMarks.length) *
          100
      ) / 100
    );
  };

  const uploadToFirebase = async (
    base64Data: string,
    fileName: string
  ): Promise<string> => {
    try {
      const tempUri = `${FileSystem.documentDirectory}temp_${fileName}`;
      await FileSystem.writeAsStringAsync(tempUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = () => resolve(xhr.response);
        xhr.onerror = () => reject(new TypeError("Network failed"));
        xhr.responseType = "blob";
        xhr.open("GET", tempUri, true);
        xhr.send(null);
      });

      const storage = getStorage();
      const folderPath = `teacher-files/${teacherInfo?.teacherCode}/marksheets/${fileName}`;
      const fileRef = ref(storage, folderPath);

      await uploadBytes(fileRef, blob);

      blob.close && blob.close();
      await FileSystem.deleteAsync(tempUri, { idempotent: true });

      return await getDownloadURL(fileRef);
    } catch (error) {
      console.error("Upload error:", error);
      throw error;
    }
  };

  const uploadImageToFirebase = async (imageUri: string): Promise<string> => {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const imageName = `marksheet_${timestamp}.jpg`;

      const base64Image = await convertImageToBase64(imageUri);
      const tempUri = `${FileSystem.documentDirectory}temp_${imageName}`;
      await FileSystem.writeAsStringAsync(tempUri, base64Image, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = () => resolve(xhr.response);
        xhr.onerror = () => reject(new TypeError("Network failed"));
        xhr.responseType = "blob";
        xhr.open("GET", tempUri, true);
        xhr.send(null);
      });

      const storage = getStorage();
      const imageRef = ref(
        storage,
        `teacher-files/${teacherInfo?.teacherCode}/marksheet-images/${imageName}`
      );

      await uploadBytes(imageRef, blob);
      blob.close && blob.close();
      await FileSystem.deleteAsync(tempUri, { idempotent: true });

      return await getDownloadURL(imageRef);
    } catch (error) {
      console.error("Image upload error:", error);
      throw error;
    }
  };

  const handleSubmitMarksheet = async () => {
    if (!extractedData || !scannedImage || !teacherInfo) {
      Alert.alert("Error", "Missing required data for submission");
      return;
    }

    setSubmitting(true);

    try {
      console.log("📤 Processing marksheet submission...");

      const fileName = `${teacherInfo.teacherCode}_Marksheet_Tracker.xlsx`;
      let existingData: StudentMarksRow[] = [];

      try {
        const storage = getStorage();
        const filePath = `teacher-files/${teacherInfo.teacherCode}/marksheets/${fileName}`;
        const fileRef = ref(storage, filePath);
        const fileUrl = await getDownloadURL(fileRef);

        const response = await fetch(fileUrl);
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const workbook = XLSX.read(buffer, { type: "array" });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];

        const rawData = XLSX.utils.sheet_to_json(worksheet, {
          range: 3,
          header: [
            "Roll No",
            "Student Name",
            "Q1_a",
            "Q1_b",
            "Q1_c",
            "Q2_a",
            "Q2_b",
            "Q2_c",
            "Q3_a",
            "Q3_b",
            "Q3_c",
            "Total",
            "Percentage",
            "Grade",
            "Date",
          ],
          defval: "",
        });

        existingData = rawData
          .filter((row: any) => row["Roll No"] || row["Student Name"])
          .map((row: any) => ({
            "Roll No": row["Roll No"] || "",
            "Student Name": row["Student Name"] || "",
            Q1_a: row["Q1_a"] === "" ? "" : Number(row["Q1_a"]) || "",
            Q1_b: row["Q1_b"] === "" ? "" : Number(row["Q1_b"]) || "",
            Q1_c: row["Q1_c"] === "" ? "" : Number(row["Q1_c"]) || "",
            Q2_a: row["Q2_a"] === "" ? "" : Number(row["Q2_a"]) || "",
            Q2_b: row["Q2_b"] === "" ? "" : Number(row["Q2_b"]) || "",
            Q2_c: row["Q2_c"] === "" ? "" : Number(row["Q2_c"]) || "",
            Q3_a: row["Q3_a"] === "" ? "" : Number(row["Q3_a"]) || "",
            Q3_b: row["Q3_b"] === "" ? "" : Number(row["Q3_b"]) || "",
            Q3_c: row["Q3_c"] === "" ? "" : Number(row["Q3_c"]) || "",
            Total: row["Total"] === "" ? "" : Number(row["Total"]) || "",
            Percentage: row["Percentage"] || "",
            Grade: row["Grade"] || "",
            Date: row["Date"] || "",
          })) as StudentMarksRow[];
      } catch (loadError) {
        console.log("Creating new marksheet file");
      }

      const workbook = createMarksheetExcel(existingData, extractedData);
      const base64Excel = XLSX.write(workbook, {
        bookType: "xlsx",
        type: "base64",
      });

      const [excelUrl, imageUrl] = await Promise.all([
        uploadToFirebase(base64Excel, fileName),
        uploadImageToFirebase(scannedImage),
      ]);

      const isUpdate = existingData.some(
        (row) =>
          row["Roll No"] === extractedData.rollNumber &&
          extractedData.rollNumber !== "N/A"
      );
      const totalStudents = isUpdate
        ? existingData.length
        : existingData.length + 1;

      const submissionData = {
        submissionId: `MARKSHEET_${Date.now()}`,
        studentName: extractedData.name,
        rollNumber: extractedData.rollNumber || "",
        subject: extractedData.subject || teacherInfo.subject,
        marks: extractedData.marks,
        totalMarks: extractedData.totalMarks,
        percentage: extractedData.percentage || 0,
        grade: extractedData.grade || "",
        teacherCode: teacherInfo.teacherCode,
        teacherName: teacherInfo.name,
        teacherId: teacherInfo.uid,
        submittedAt: serverTimestamp(),
        imageUrl,
        excelFileUrl: excelUrl,
        processed: true,
        questionMarks: extractedData.questionMarks,
        submittedBy: user?.uid || "",
        submitterRole: isTeacher ? "teacher" : "student",
        updateType: isUpdate ? "update" : "new",
        totalStudentsInFile: totalStudents,
        documentType: "marksheet_question_wise",
      };

      await addDoc(
        collection(
          db,
          `teacher-submissions/${teacherInfo.teacherCode}/marksheets`
        ),
        submissionData
      );

      let questionBreakdown = "";
      if (extractedData.questionMarks) {
        const q1Total =
          (extractedData.questionMarks.q1?.a || 0) +
          (extractedData.questionMarks.q1?.b || 0) +
          (extractedData.questionMarks.q1?.c || 0);
        const q2Total =
          (extractedData.questionMarks.q2?.a || 0) +
          (extractedData.questionMarks.q2?.b || 0) +
          (extractedData.questionMarks.q2?.c || 0);
        const q3Total =
          (extractedData.questionMarks.q3?.a || 0) +
          (extractedData.questionMarks.q3?.b || 0) +
          (extractedData.questionMarks.q3?.c || 0);

        questionBreakdown = `\n\n📝 Question-wise Breakdown:\n• Q1: ${q1Total} (a:${
          extractedData.questionMarks.q1?.a || 0
        }, b:${extractedData.questionMarks.q1?.b || 0}, c:${
          extractedData.questionMarks.q1?.c || 0
        })\n• Q2: ${q2Total} (a:${extractedData.questionMarks.q2?.a || 0}, b:${
          extractedData.questionMarks.q2?.b || 0
        }, c:${extractedData.questionMarks.q2?.c || 0})\n• Q3: ${q3Total} (a:${
          extractedData.questionMarks.q3?.a || 0
        }, b:${extractedData.questionMarks.q3?.b || 0}, c:${
          extractedData.questionMarks.q3?.c || 0
        })`;
      }

      Alert.alert(
        "✅ Marksheet Data Added!",
        `Student marks successfully ${
          isUpdate ? "updated in" : "added to"
        } Excel tracker!\n\n📊 Student Details:\n• Name: ${
          extractedData.name
        }\n• Roll No: ${extractedData.rollNumber || "N/A"}\n• Subject: ${
          teacherInfo.subject
        }\n• Total Marks: ${extractedData.marks}/${
          extractedData.totalMarks
        }\n• Percentage: ${extractedData.percentage}%\n• Grade: ${
          extractedData.grade
        }${questionBreakdown}\n\n📁 File: ${fileName}\n👥 Total students: ${totalStudents}\n🔄 Action: ${
          isUpdate ? "Updated" : "Added"
        }\n\n💾 All question-wise marks saved permanently to teacher's Excel tracker.`,
        [
          {
            text: "📷 Scan Another",
            onPress: () => {
              setScannedImage(null);
              setExtractedData(null);
              setShowPreview(false);
            },
          },
          {
            text: "✅ Done",
            onPress: () => router.back(),
          },
        ]
      );
    } catch (error) {
      console.error("❌ Submission error:", error);
      Alert.alert("Submission Failed", `Error: ${error.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  // FIXED: Updated render conditions
  if (!fontsLoaded) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#00B386" />
          <Text style={styles.loadingText}>Loading fonts...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!isReady || !teacherInfo) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#00B386" />
          <Text style={styles.loadingText}>Loading teacher information...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!permission) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#00B386" />
          <Text style={styles.loadingText}>
            Requesting camera permission...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.permissionText}>Camera permission required</Text>
          <TouchableOpacity
            style={styles.permissionButton}
            onPress={async () => {
              const result = await requestPermission();
              if (!result.granted) {
                Alert.alert(
                  "Permission Required",
                  "Camera permission is needed to scan marksheets"
                );
              }
            }}
          >
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <Animated.View style={[styles.header, { opacity: fadeAnim }]}>
        <TouchableOpacity onPress={() => router.back()}>
          <Octicons name="chevron-left" size={28} color="#000" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Question-wise Marksheet Scanner</Text>
        <View style={{ width: 28 }} />
      </Animated.View>

      <Animated.View
        style={[
          styles.content,
          { opacity: fadeAnim, transform: [{ scale: scaleAnim }] },
        ]}
      >
        <View style={styles.subjectCard}>
          <View style={styles.subjectIcon}>
            <Octicons name="file-text" size={24} color="#00B386" />
          </View>
          <View style={styles.subjectInfo}>
            <Text style={styles.subjectName}>{teacherInfo.subject}</Text>
            <Text style={styles.teacherName}>👨‍🏫 {teacherInfo.name}</Text>
            <Text style={styles.scanInfo}>
              📋 Question-wise Marks (Q1-Q3: a,b,c)
            </Text>
            <Text style={styles.teacherCode}>🏷️ {teacherInfo.teacherCode}</Text>
          </View>
        </View>

        <View style={styles.scanSection}>
          <Text style={styles.sectionTitle}>📷 Scan Answer Sheet</Text>
          <Text style={styles.sectionSubtitle}>
            Scan marksheets with question-wise breakdown (Q1-a, Q1-b, Q1-c,
            Q2-a, Q2-b, Q2-c, Q3-a, Q3-b, Q3-c)
          </Text>

          <View style={styles.scanOptions}>
            <TouchableOpacity
              style={styles.scanOption}
              onPress={handleTakePhoto}
              disabled={processing || extracting}
            >
              <View
                style={[
                  styles.scanOptionIcon,
                  { backgroundColor: "#00B38620" },
                ]}
              >
                <Octicons name="device-camera" size={32} color="#00B386" />
              </View>
              <Text style={styles.scanOptionText}>Take Photo</Text>
              <Text style={styles.scanOptionSubtext}>Use camera to scan</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.scanOption}
              onPress={handlePickImage}
              disabled={processing || extracting}
            >
              <View
                style={[
                  styles.scanOptionIcon,
                  { backgroundColor: "#FF950020" },
                ]}
              >
                <Octicons name="image" size={32} color="#FF9500" />
              </View>
              <Text style={styles.scanOptionText}>Pick Image</Text>
              <Text style={styles.scanOptionSubtext}>Choose from gallery</Text>
            </TouchableOpacity>
          </View>
        </View>

        {scannedImage && (
          <View style={styles.imageSection}>
            <Text style={styles.sectionTitle}>📸 Scanned Marksheet</Text>
            <View style={styles.imageContainer}>
              <Image
                source={{ uri: scannedImage }}
                style={styles.scannedImage}
              />
              {extracting && (
                <View style={styles.extractingOverlay}>
                  <ActivityIndicator size="large" color="#00B386" />
                  <Text style={styles.extractingText}>
                    Extracting question-wise marks...
                  </Text>
                </View>
              )}
            </View>
          </View>
        )}

        {(processing || extracting) && (
          <View style={styles.processingCard}>
            <ActivityIndicator size="small" color="#00B386" />
            <Text style={styles.processingText}>
              {extracting
                ? "🔍 Analyzing marksheet..."
                : "📤 Updating Excel..."}
            </Text>
          </View>
        )}
      </Animated.View>

      {/* Camera Modal */}
      <Modal
        visible={showCamera}
        animationType="slide"
        onRequestClose={() => setShowCamera(false)}
      >
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing={cameraFacing}
          mode="picture"
        >
          <View style={styles.cameraOverlay}>
            <View style={styles.cameraHeader}>
              <TouchableOpacity
                style={styles.cameraCloseButton}
                onPress={() => setShowCamera(false)}
              >
                <Octicons name="x" size={24} color="#FFF" />
              </TouchableOpacity>
              <Text style={styles.cameraTitle}>Scan Marksheet</Text>
              <TouchableOpacity
                style={styles.cameraFlipButton}
                onPress={toggleCameraFacing}
              >
                <Octicons name="sync" size={24} color="#FFF" />
              </TouchableOpacity>
            </View>
            <View style={styles.scanFrame} />
            <View style={styles.cameraFooter}>
              <TouchableOpacity
                style={styles.captureButton}
                onPress={takePicture}
              >
                <View style={styles.captureButtonInner} />
              </TouchableOpacity>
            </View>
          </View>
        </CameraView>
      </Modal>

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
              <Text style={styles.modalTitle}>📋 Marksheet Preview</Text>
              <TouchableOpacity onPress={() => setShowPreview(false)}>
                <Octicons name="x" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            {extractedData && (
              <ScrollView style={styles.previewContent}>
                <View style={styles.previewSection}>
                  <Text style={styles.previewSectionTitle}>
                    👨‍🎓 Student Information
                  </Text>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Name:</Text>
                    <Text style={styles.previewValue}>
                      {extractedData.name}
                    </Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Roll No:</Text>
                    <Text style={styles.previewValue}>
                      {extractedData.rollNumber || "N/A"}
                    </Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Department:</Text>
                    <Text style={styles.previewValue}>
                      {extractedData.department}
                    </Text>
                  </View>
                </View>

                <View style={styles.previewSection}>
                  <Text style={styles.previewSectionTitle}>
                    📊 Overall Marks
                  </Text>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Total Marks:</Text>
                    <Text
                      style={[
                        styles.previewValue,
                        { color: "#00B386", fontWeight: "bold" },
                      ]}
                    >
                      {extractedData.marks}/{extractedData.totalMarks}
                    </Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Percentage:</Text>
                    <Text style={styles.previewValue}>
                      {extractedData.percentage}%
                    </Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Grade:</Text>
                    <Text style={styles.previewValue}>
                      {extractedData.grade}
                    </Text>
                  </View>
                </View>

                {extractedData.questionMarks && (
                  <View style={styles.previewSection}>
                    <Text style={styles.previewSectionTitle}>
                      📝 Question-wise Breakdown
                    </Text>
                    <View style={styles.questionGrid}>
                      <View style={styles.questionCard}>
                        <Text style={styles.questionTitle}>Q1</Text>
                        <Text style={styles.questionMarks}>
                          a: {extractedData.questionMarks.q1?.a || 0}, b:{" "}
                          {extractedData.questionMarks.q1?.b || 0}, c:{" "}
                          {extractedData.questionMarks.q1?.c || 0}
                        </Text>
                      </View>
                      <View style={styles.questionCard}>
                        <Text style={styles.questionTitle}>Q2</Text>
                        <Text style={styles.questionMarks}>
                          a: {extractedData.questionMarks.q2?.a || 0}, b:{" "}
                          {extractedData.questionMarks.q2?.b || 0}, c:{" "}
                          {extractedData.questionMarks.q2?.c || 0}
                        </Text>
                      </View>
                      <View style={styles.questionCard}>
                        <Text style={styles.questionTitle}>Q3</Text>
                        <Text style={styles.questionMarks}>
                          a: {extractedData.questionMarks.q3?.a || 0}, b:{" "}
                          {extractedData.questionMarks.q3?.b || 0}, c:{" "}
                          {extractedData.questionMarks.q3?.c || 0}
                        </Text>
                      </View>
                    </View>
                  </View>
                )}
              </ScrollView>
            )}

            <View style={styles.previewActions}>
              <TouchableOpacity
                style={[styles.actionButton, styles.editButton]}
                onPress={() => setShowPreview(false)}
              >
                <Octicons name="pencil" size={16} color="#666" />
                <Text style={styles.editButtonText}>Edit</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.actionButton,
                  styles.submitButton,
                  submitting && styles.submitButtonDisabled,
                ]}
                onPress={handleSubmitMarksheet}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Octicons name="upload" size={16} color="#FFF" />
                    <Text style={styles.submitButtonText}>Add to Excel</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  loadingText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  permissionText: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
    marginBottom: 20,
  },
  permissionButton: {
    backgroundColor: "#00B386",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  permissionButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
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
  headerTitle: { fontSize: 18, fontFamily: "IBM-Bold", color: "#000" },
  content: { flex: 1, paddingHorizontal: 20 },
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E8F8F5",
    borderRadius: 16,
    padding: 16,
    marginVertical: 20,
    borderWidth: 1,
    borderColor: "#00B386",
  },
  subjectIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#00B386",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  subjectInfo: { flex: 1 },
  subjectName: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  teacherName: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#00B386",
    marginBottom: 2,
  },
  scanInfo: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 2,
  },
  teacherCode: { fontSize: 11, fontFamily: "IBM-Regular", color: "#999" },
  scanSection: { marginBottom: 30 },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 8,
  },
  sectionSubtitle: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 20,
    lineHeight: 20,
  },
  scanOptions: { flexDirection: "row", gap: 16 },
  scanOption: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#0000002b",
  },
  scanOptionIcon: {
    width: 64,
    height: 64,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  scanOptionText: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  scanOptionSubtext: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
  },
  imageSection: { marginBottom: 30 },
  imageContainer: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#F8F9FA",
    position: "relative",
  },
  scannedImage: { width: "100%", height: 200, resizeMode: "cover" },
  extractingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  extractingText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
    marginTop: 12,
  },
  processingCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E8F8F5",
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    gap: 12,
  },
  processingText: { fontSize: 14, fontFamily: "IBM-Medium", color: "#00B386" },
  camera: { flex: 1 },
  cameraOverlay: { flex: 1, backgroundColor: "transparent" },
  cameraHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 60,
    paddingBottom: 20,
  },
  cameraCloseButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  cameraTitle: { fontSize: 18, fontFamily: "IBM-Bold", color: "#FFFFFF" },
  cameraFlipButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  scanFrame: {
    flex: 1,
    marginHorizontal: 40,
    marginVertical: 60,
    borderWidth: 2,
    borderColor: "#00B386",
    borderRadius: 16,
    backgroundColor: "transparent",
    borderStyle: "dashed",
  },
  cameraFooter: { alignItems: "center", paddingBottom: 60 },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#00B386",
  },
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
  modalTitle: { fontSize: 20, fontFamily: "IBM-Bold", color: "#000" },
  previewContent: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    maxHeight: 400,
  },
  previewSection: { marginBottom: 24 },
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
  questionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  questionCard: {
    backgroundColor: "#F0F9FF",
    padding: 12,
    borderRadius: 8,
    minWidth: "30%",
  },
  questionTitle: {
    fontSize: 14,
    fontFamily: "IBM-Bold",
    color: "#00B386",
    marginBottom: 4,
  },
  questionMarks: { fontSize: 12, fontFamily: "IBM-Regular", color: "#666" },
  previewActions: {
    flexDirection: "row",
    paddingHorizontal: 24,
    paddingBottom: 24,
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
  editButton: {
    backgroundColor: "#F8F9FA",
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  editButtonText: { fontSize: 16, fontFamily: "IBM-Medium", color: "#666" },
  submitButton: { backgroundColor: "#00B386" },
  submitButtonDisabled: { backgroundColor: "#999", opacity: 0.6 },
  submitButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },
});
