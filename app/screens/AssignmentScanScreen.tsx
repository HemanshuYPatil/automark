// screens/ManualScanScreen.tsx (Complete Fixed Code with Enhanced JSON Parsing)
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  ActivityIndicator,
  Image,
  ScrollView,
  Modal,
  Dimensions,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system";
import XLSX from "xlsx";
import { Buffer } from "buffer";
import Constants from "expo-constants";
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from "firebase/storage";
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
import { useLoadFonts } from "../../hooks/useLoadFonts";

const { width, height } = Dimensions.get("window");

// const OPENROUTER_API_KEY = Constants?.expoConfig?.extra?.OPEN_ROUTER ?? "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";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1/chat/completions";
const OPENROUTER_API_KEY = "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";

interface ManualData {
  studentName: string;
  rollNumber: string;
  academicYear: string;
  programme: string;
  nameOfFaculty: string;
  courseCode: string;
  practicalNumber: number;
  dateOfPerformance: string;
  dateOfCompletion: string;
  marks: number;
  subject: string;
}

interface Student14PracticalRow {
  "Roll No": string;
  "Student Name": string;
  "Practical 1": number | "";
  "Practical 2": number | "";
  "Practical 3": number | "";
  "Practical 4": number | "";
  "Practical 5": number | "";
  "Practical 6": number | "";
  "Practical 7": number | "";
  "Practical 8": number | "";
  "Practical 9": number | "";
  "Practical 10": number | "";
  "Practical 11": number | "";
  "Practical 12": number | "";
  "Practical 13": number | "";
  "Practical 14": number | "";
  "Total": number | "";
  "Average": string;
  "Grade": string;
  "Last Updated": string;
}

interface TeacherInfo {
  uid: string;
  name: string;
  subject: string;
  subjectCode: string;
  teacherCode: string;
  email: string;
}

export default function ManualScanScreen() {
  const { subjectId, subjectName, subjectCode, teacherId, teachercode } = useLocalSearchParams();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [showCamera, setShowCamera] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'back' | 'front'>('back');
  const [scannedImage, setScannedImage] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [extractedData, setExtractedData] = useState<ManualData | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [teacherInfo, setTeacherInfo] = useState<TeacherInfo | null>(null);
  const [completeStudentData, setCompleteStudentData] = useState<Student14PracticalRow | null>(null);

  const { user, isTeacher } = useAuth();
  const fontsLoaded = useLoadFonts();

  useEffect(() => {
    if (teacherId) {
      loadTeacherInfo();
    }
  }, [teacherId]);

  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

  const loadTeacherInfo = async () => {
    try {
      console.log("🔍 Loading teacher info for teacherId:", teacherId);
      
      const teacherDocRef = doc(db, 'teachers', teacherId as string);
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
          email: teacherData.email || '',
        });
        return;
      }

      const teachersRef = collection(db, 'teachers');
      const teacherQuery = query(teachersRef, where('uid', '==', teacherId));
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
          email: teacherData.email || '',
        });
        return;
      }

      console.log("⚠️ No teacher found");
      Alert.alert("Error", "Teacher information not found.");
      router.back();
      
    } catch (error) {
      console.error('❌ Error loading teacher info:', error);
      Alert.alert("Error", "Failed to load teacher information.");
      router.back();
    }
  };

  const sanitizeFirebaseData = (data: any): any => {
    const cleaned: any = {};
    Object.keys(data).forEach(key => {
      const value = data[key];
      if (value !== undefined && value !== null && value !== '') {
        cleaned[key] = value;
      }
    });
    return cleaned;
  };

  const handleTakePhoto = async () => {
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        Alert.alert('Permission Required', 'Camera permission is required to scan manuals');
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
        extractManualData(result.assets[0].uri);
      }
    } catch (error) {
      console.error('Error picking image:', error);
      Alert.alert('Error', 'Failed to pick image from gallery');
    }
  };

  const toggleCameraFacing = () => {
    setCameraFacing(current => (current === 'back' ? 'front' : 'back'));
  };

  const takePicture = async () => {
    if (!cameraRef.current) {
      Alert.alert('Error', 'Camera not ready');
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
      extractManualData(photo.uri);
      
    } catch (error) {
      console.error('❌ Photo capture error:', error);
      Alert.alert('Error', `Failed to capture photo: ${error.message}`);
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

  // ENHANCED: Manual data extraction as fallback
  const extractDataManually = (text: string): any | null => {
    try {
      console.log("🔄 Attempting manual data extraction...");
      
      const nameMatch = text.match(/"studentName":\s*"([^"]+)"/);
      const rollMatch = text.match(/"rollNumber":\s*"([^"]+)"/);
      const yearMatch = text.match(/"academicYear":\s*"([^"]+)"/);
      const programMatch = text.match(/"programme":\s*"([^"]+)"/);
      const facultyMatch = text.match(/"nameOfFaculty":\s*"([^"]+)"/);
      const courseMatch = text.match(/"courseCode":\s*"([^"]+)"/);
      const subjectMatch = text.match(/"subject":\s*"([^"]+)"/);
      
      const marksPattern = /"practicalNumber":\s*(\d+),\s*"marks":\s*(\d+)/g;
      const allMarks: any[] = [];
      let match;
      
      while ((match = marksPattern.exec(text)) !== null) {
        allMarks.push({
          practicalNumber: parseInt(match[1]),
          marks: parseInt(match[2]),
          dateOfPerformance: "N/A",
          dateOfCompletion: "N/A"
        });
      }

      if (allMarks.length > 0) {
        const totalMarks = allMarks.reduce((sum, mark) => sum + mark.marks, 0);
        
        const manualData = {
          studentName: nameMatch?.[1] || "Unknown Student",
          rollNumber: rollMatch?.[1] || "N/A",
          academicYear: yearMatch?.[1] || "2025-26",
          programme: programMatch?.[1] || "INFORMATION TECHNOLOGY",
          nameOfFaculty: facultyMatch?.[1] || "Faculty",
          courseCode: courseMatch?.[1] || "CODE",
          subject: subjectMatch?.[1] || "Subject",
          allMarks: allMarks,
          totalMarks: totalMarks,
          averageMarks: totalMarks / allMarks.length
        };
        
        console.log(`✅ Manual extraction successful: ${allMarks.length} marks found`);
        return manualData;
      }
      
      console.log("❌ Manual extraction failed - no marks found");
      return null;
      
    } catch (error) {
      console.error("❌ Manual extraction error:", error);
      return null;
    }
  };

  // ENHANCED: Alternative parsing for malformed JSON
  const tryAlternativeParsing = (text: string): any | null => {
    try {
      console.log("🔄 Trying alternative parsing methods...");
      
      let fixedJson = text
        .replace(/``````/g, '')
        .replace(/,\s*}/g, '}')
        .replace(/,\s*]/g, ']')
        .replace(/(\w+):/g, '"$1":')
        .trim();

      const startIdx = fixedJson.indexOf('{');
      const endIdx = fixedJson.lastIndexOf('}');
      
      if (startIdx !== -1 && endIdx !== -1) {
        fixedJson = fixedJson.substring(startIdx, endIdx + 1);
        
        try {
          const parsed = JSON.parse(fixedJson);
          if (parsed.allMarks && Array.isArray(parsed.allMarks)) {
            console.log("✅ Alternative parsing successful");
            return parsed;
          }
        } catch (e) {
          console.log("❌ Alternative parsing failed:", e);
        }
      }

      return extractDataManually(text);
      
    } catch (error) {
      console.error("❌ Alternative parsing error:", error);
      return null;
    }
  };

  // FIXED: Enhanced JSON parsing with complete response handling
  const parseCompleteMarksData = (extractedText: string): any | null => {
    try {
      console.log("📄 Full AI Response length:", extractedText.length);
      
      let jsonMatch = extractedText.match(/``````/);
      let jsonString = "";
      
      if (jsonMatch) {
        jsonString = jsonMatch[1];
        console.log("✅ Found JSON in code block");
      } else {
        const startIndex = extractedText.indexOf('{');
        const lastIndex = extractedText.lastIndexOf('}');
        
        if (startIndex !== -1 && lastIndex !== -1 && lastIndex > startIndex) {
          jsonString = extractedText.substring(startIndex, lastIndex + 1);
          console.log("✅ Found JSON between braces");
        } else {
          console.log("⚠️ No complete JSON structure found");
          return null;
        }
      }

      jsonString = jsonString
        .replace(/,(\s*[}\]])/g, '$1')
        .replace(/\s+/g, ' ')
        .replace(/"\s*:\s*([^",}\]]+),/g, '": "$1",')
        .trim();

      console.log("🔧 Cleaned JSON length:", jsonString.length);
      console.log("🔧 First 200 chars:", jsonString.substring(0, 200));
      console.log("🔧 Last 200 chars:", jsonString.substring(jsonString.length - 200));

      if (!jsonString.startsWith('{') || !jsonString.endsWith('}')) {
        console.log("❌ Invalid JSON structure - missing braces");
        return null;
      }

      const openBraces = (jsonString.match(/{/g) || []).length;
      const closeBraces = (jsonString.match(/}/g) || []).length;
      
      if (openBraces !== closeBraces) {
        console.log(`❌ Mismatched braces: ${openBraces} open, ${closeBraces} close`);
        return tryAlternativeParsing(extractedText);
      }

      const parsedData = JSON.parse(jsonString);
      
      if (!parsedData.allMarks || !Array.isArray(parsedData.allMarks)) {
        console.log("⚠️ Invalid marks structure - missing allMarks array");
        return tryAlternativeParsing(extractedText);
      }

      if (parsedData.allMarks.length === 0) {
        console.log("⚠️ Empty marks array");
        return tryAlternativeParsing(extractedText);
      }

      const validMarks = parsedData.allMarks.filter((mark: any) => 
        mark.practicalNumber && 
        typeof mark.marks === 'number' && 
        mark.marks > 0
      );

      if (validMarks.length === 0) {
        console.log("⚠️ No valid marks found");
        return tryAlternativeParsing(extractedText);
      }

      console.log(`✅ Successfully parsed ${validMarks.length} valid marks`);
      parsedData.allMarks = validMarks;
      
      return parsedData;

    } catch (parseError) {
      console.error("❌ JSON parsing error:", parseError);
      console.log("❌ Failed to parse JSON string:", jsonString?.substring(0, 500));
      
      return tryAlternativeParsing(extractedText);
    }
  };

  const extractManualData = async (imageUri: string) => {
    const models = [
      "meta-llama/llama-4-maverick:free",
      "google/gemma-3-27b-it:free", 
      "google/gemini-2.0-flash-exp:free",
      "qwen/qwen-2-vl-7b-instruct:free"
    ];

    try {
      setExtracting(true);
      console.log("🔍 Starting complete practical manual extraction...");

      const base64Image = await convertImageToBase64(imageUri);

      for (let modelIndex = 0; modelIndex < models.length; modelIndex++) {
        const model = models[modelIndex];
        console.log(`🤖 Trying model ${modelIndex + 1}/${models.length}: ${model}`);

        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            console.log(`📡 Attempt ${attempt}/3 for ${model}`);

            const prompt = `
              Analyze this practical manual INDEX page and extract ALL marks from the table.
              
              IMPORTANT: Return the COMPLETE JSON object with ALL 14 practicals.
              
              Expected JSON format (return ONLY this structure):
              {
                "studentName": "exact student name from header",
                "rollNumber": "exact roll number from header",
                "academicYear": "academic year from header", 
                "programme": "programme name from header",
                "nameOfFaculty": "faculty name from header",
                "courseCode": "course code from header",
                "allMarks": [
                  {"practicalNumber": 1, "marks": 18, "dateOfPerformance": "21/7/23", "dateOfCompletion": "9/11/23"},
                  {"practicalNumber": 2, "marks": 19, "dateOfPerformance": "9/7/23", "dateOfCompletion": "9/7/23"},
                  {"practicalNumber": 3, "marks": 19, "dateOfPerformance": "16/7/23", "dateOfCompletion": "23/7/23"},
                  {"practicalNumber": 4, "marks": 20, "dateOfPerformance": "16/7/23", "dateOfCompletion": "30/7/23"},
                  {"practicalNumber": 5, "marks": 20, "dateOfPerformance": "31/7/23", "dateOfCompletion": "6/8/23"},
                  {"practicalNumber": 6, "marks": 20, "dateOfPerformance": "06/08/23", "dateOfCompletion": "20/8/23"},
                  {"practicalNumber": 7, "marks": 20, "dateOfPerformance": "21/8/23", "dateOfCompletion": "2/9/23"},
                  {"practicalNumber": 8, "marks": 20, "dateOfPerformance": "2/9/23", "dateOfCompletion": "9/9/23"},
                  {"practicalNumber": 9, "marks": 18, "dateOfPerformance": "9/9/23", "dateOfCompletion": "16/9/23"},
                  {"practicalNumber": 10, "marks": 20, "dateOfPerformance": "16/9/23", "dateOfCompletion": "23/9/23"},
                  {"practicalNumber": 11, "marks": 19, "dateOfPerformance": "23/9/23", "dateOfCompletion": "30/9/23"},
                  {"practicalNumber": 12, "marks": 20, "dateOfPerformance": "30/9/23", "dateOfCompletion": "30/9/23"},
                  {"practicalNumber": 13, "marks": 18, "dateOfPerformance": "30/9/23", "dateOfCompletion": "30/9/23"},
                  {"practicalNumber": 14, "marks": 17, "dateOfPerformance": "30/9/23", "dateOfCompletion": "30/9/23"}
                ],
                "totalMarks": 268,
                "averageMarks": 19.14,
                "subject": "subject name from header"
              }

              Extract ALL 14 practical marks from the table. Return ONLY the JSON object.
            `;

            const response = await fetch(OPENROUTER_BASE_URL, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${OPENROUTER_API_KEY}`,
                "Content-Type": "application/json",
                "HTTP-Referer": "https://manual-scanner.com",
                "X-Title": "Manual Scanner AI",
              },
              body: JSON.stringify({
                model: model,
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
                max_tokens: 3000,
                temperature: 0.1,
              }),
            });

            if (response.status === 503) {
              console.warn(`⚠️ Model ${model} is overloaded (503), waiting before retry...`);
              await sleep(Math.pow(2, attempt) * 1000);
              continue;
            }

            if (!response.ok) {
              throw new Error(`API error: ${response.status}`);
            }

            const data = await response.json();
            const extractedText = data.choices[0]?.message?.content;

            if (!extractedText) {
              throw new Error("No response from AI");
            }

            console.log("📄 AI Response length:", extractedText.length);
            console.log("📄 AI Response preview:", extractedText.substring(0, 500));

            const parsedData = parseCompleteMarksData(extractedText);
            if (parsedData) {
              console.log(`✅ Successfully extracted ALL marks using ${model}`);
              await processAllMarks(parsedData);
              return;
            }

          } catch (error) {
            console.error(`❌ Error with ${model} (attempt ${attempt}):`, error);
            if (attempt === 3) {
              console.log(`⚠️ Failed all attempts with ${model}, trying next model...`);
            } else {
              await sleep(1000 * attempt);
            }
          }
        }
      }

      showManualEntryFallback();

    } catch (error) {
      console.error("❌ Extraction error:", error);
      Alert.alert("Extraction Failed", `Unable to extract manual data: ${error.message}`);
    } finally {
      setExtracting(false);
    }
  };

  const processAllMarks = async (completeData: any) => {
    try {
      console.log("📊 Processing all practical marks...");
      
      const studentData: Student14PracticalRow = {
        "Roll No": String(completeData.rollNumber || "N/A").trim(),
        "Student Name": String(completeData.studentName || "Unknown Student").trim(),
        "Practical 1": "",
        "Practical 2": "",
        "Practical 3": "",
        "Practical 4": "",
        "Practical 5": "",
        "Practical 6": "",
        "Practical 7": "",
        "Practical 8": "",
        "Practical 9": "",
        "Practical 10": "",
        "Practical 11": "",
        "Practical 12": "",
        "Practical 13": "",
        "Practical 14": "",
        "Total": 0,
        "Average": "0.00",
        "Grade": "F",
        "Last Updated": new Date().toLocaleDateString(),
      };

      let totalMarks = 0;
      let validMarksCount = 0;

      completeData.allMarks.forEach((markEntry: any) => {
        const practicalNum = parseInt(markEntry.practicalNumber);
        const marks = parseFloat(markEntry.marks) || 0;
        
        if (practicalNum >= 1 && practicalNum <= 14 && marks > 0) {
          const practicalKey = `Practical ${practicalNum}` as keyof Student14PracticalRow;
          studentData[practicalKey] = marks;
          totalMarks += marks;
          validMarksCount++;
        }
      });

      studentData["Total"] = totalMarks;
      studentData["Average"] = validMarksCount > 0 ? (totalMarks / validMarksCount).toFixed(2) : "0.00";
      studentData["Grade"] = calculateGrade(parseFloat(studentData["Average"]));

      console.log("✅ Complete student data:", studentData);

      const previewData: ManualData = {
        studentName: studentData["Student Name"],
        rollNumber: studentData["Roll No"],
        academicYear: String(completeData.academicYear || "2025-26"),
        programme: String(completeData.programme || "INFORMATION TECHNOLOGY"),
        nameOfFaculty: String(completeData.nameOfFaculty || teacherInfo?.name || "Faculty"),
        courseCode: String(completeData.courseCode || teacherInfo?.subjectCode || "CODE"),
        practicalNumber: validMarksCount,
        dateOfPerformance: "Multiple dates",
        dateOfCompletion: "Multiple dates", 
        marks: totalMarks,
        subject: String(completeData.subject || teacherInfo?.subject || "Subject"),
      };

      setExtractedData(previewData);
      setCompleteStudentData(studentData);
      setShowPreview(true);

    } catch (error) {
      console.error("❌ Error processing all marks:", error);
      Alert.alert("Processing Error", "Failed to process all practical marks");
    }
  };

  const showManualEntryFallback = () => {
    Alert.alert(
      "📝 Manual Entry Required",
      "AI extraction failed. Would you like to enter the practical manual data manually?",
      [
        {
          text: "Manual Entry",
          onPress: () => {
            const sampleData: ManualData = {
              studentName: "Student Name",
              rollNumber: "Roll Number",
              academicYear: "2025-26",
              programme: "INFORMATION TECHNOLOGY",
              nameOfFaculty: teacherInfo?.name || "Faculty Name",
              courseCode: teacherInfo?.subjectCode || "IT",
              practicalNumber: 1,
              dateOfPerformance: new Date().toLocaleDateString('en-GB'),
              dateOfCompletion: new Date().toLocaleDateString('en-GB'),
              marks: 0,
              subject: teacherInfo?.subject || "Subject",
            };
            setExtractedData(sampleData);
            setShowPreview(true);
          }
        },
        {
          text: "Try Different Image",
          onPress: () => {
            setScannedImage(null);
            setExtractedData(null);
          }
        },
        { text: "Cancel", style: "cancel" }
      ]
    );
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

  const createCompleteExcel = (existingData: Student14PracticalRow[], completeRow: Student14PracticalRow): XLSX.WorkBook => {
    const workbook = XLSX.utils.book_new();

    const existingIndex = existingData.findIndex(
      row => row["Roll No"] === completeRow["Roll No"]
    );

    let updatedData: Student14PracticalRow[];
    
    if (existingIndex !== -1) {
      updatedData = [...existingData];
      updatedData[existingIndex] = { ...completeRow };
    } else {
      updatedData = [...existingData, completeRow];
    }

    const worksheet = XLSX.utils.aoa_to_sheet([]);

    const headers = [
      [`${completeRow["Student Name"]} - Practical Manual - Complete Records (${teacherInfo?.teacherCode || 'TEACHER'})`],
      ['Roll No', 'Student Name', 'Pr1', 'Pr2', 'Pr3', 'Pr4', 'Pr5', 'Pr6', 'Pr7', 'Pr8', 'Pr9', 'Pr10', 'Pr11', 'Pr12', 'Pr13', 'Pr14', 'Total', 'Average', 'Grade', 'Last Updated'],
    ];

    XLSX.utils.sheet_add_aoa(worksheet, headers, { origin: 'A1' });

    const dataForSheet = updatedData.map(row => [
      row["Roll No"], row["Student Name"],
      row["Practical 1"], row["Practical 2"], row["Practical 3"], row["Practical 4"],
      row["Practical 5"], row["Practical 6"], row["Practical 7"], row["Practical 8"],
      row["Practical 9"], row["Practical 10"], row["Practical 11"], row["Practical 12"],
      row["Practical 13"], row["Practical 14"],
      row["Total"], row["Average"], row["Grade"], row["Last Updated"]
    ]);

    XLSX.utils.sheet_add_aoa(worksheet, dataForSheet, { origin: 'A3' });

    worksheet['!cols'] = [
      { wch: 12 }, { wch: 20 },
      { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 },
      { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 }, { wch: 8 },
      { wch: 12 }, { wch: 12 }, { wch: 8 }, { wch: 15 }
    ];

    worksheet['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: 19 } },
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, "Complete Practical Marks");
    return workbook;
  };

  const uploadToFirebase = async (base64Data: string, fileName: string): Promise<string> => {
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
      const fileRef = storageRef(storage, `teacher-files/${teacherInfo?.teacherCode}/practicals/${fileName}`);
      
      await uploadBytes(fileRef, blob);
      blob.close && blob.close();
      await FileSystem.deleteAsync(tempUri, { idempotent: true });

      return await getDownloadURL(fileRef);
    } catch (error) {
      console.error('Upload error:', error);
      throw error;
    }
  };

  const uploadImageToFirebase = async (imageUri: string): Promise<string> => {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const imageName = `practical_${timestamp}.jpg`;
      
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
      const imageRef = storageRef(storage, `teacher-files/${teacherInfo?.teacherCode}/practical-images/${imageName}`);
      
      await uploadBytes(imageRef, blob);
      blob.close && blob.close();
      await FileSystem.deleteAsync(tempUri, { idempotent: true });

      return await getDownloadURL(imageRef);
    } catch (error) {
      console.error('Image upload error:', error);
      throw error;
    }
  };

  const handleSubmitManual = async () => {
    if (!extractedData || !scannedImage || !teacherInfo || !completeStudentData) {
      Alert.alert("Error", "Missing required data for submission");
      return;
    }

    setSubmitting(true);

    try {
      console.log("📤 Submitting complete practical manual data...");

      const fileName = `${teacherInfo.teacherCode}_Practical_Manual_Tracker.xlsx`;
      let existingData: Student14PracticalRow[] = [];

      try {
        const storage = getStorage();
        const fileRef = storageRef(storage, `teacher-files/${teacherInfo.teacherCode}/practicals/${fileName}`);
        const fileUrl = await getDownloadURL(fileRef);
        
        const response = await fetch(fileUrl);
        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        const workbook = XLSX.read(buffer, { type: "array" });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        
        const rawData = XLSX.utils.sheet_to_json(worksheet, { 
          range: 2,
          header: ['Roll No', 'Student Name', 'Practical 1', 'Practical 2', 'Practical 3', 'Practical 4',
                  'Practical 5', 'Practical 6', 'Practical 7', 'Practical 8', 'Practical 9', 'Practical 10',
                  'Practical 11', 'Practical 12', 'Practical 13', 'Practical 14',
                  'Total', 'Average', 'Grade', 'Last Updated'],
          defval: ''
        });
        
        existingData = rawData
          .filter((row: any) => row['Roll No'] || row['Student Name'])
          .map((row: any) => ({
            "Roll No": row['Roll No'] || '',
            "Student Name": row['Student Name'] || '',
            "Practical 1": row['Practical 1'] === '' ? '' : Number(row['Practical 1']) || '',
            "Practical 2": row['Practical 2'] === '' ? '' : Number(row['Practical 2']) || '',
            "Practical 3": row['Practical 3'] === '' ? '' : Number(row['Practical 3']) || '',
            "Practical 4": row['Practical 4'] === '' ? '' : Number(row['Practical 4']) || '',
            "Practical 5": row['Practical 5'] === '' ? '' : Number(row['Practical 5']) || '',
            "Practical 6": row['Practical 6'] === '' ? '' : Number(row['Practical 6']) || '',
            "Practical 7": row['Practical 7'] === '' ? '' : Number(row['Practical 7']) || '',
            "Practical 8": row['Practical 8'] === '' ? '' : Number(row['Practical 8']) || '',
            "Practical 9": row['Practical 9'] === '' ? '' : Number(row['Practical 9']) || '',
            "Practical 10": row['Practical 10'] === '' ? '' : Number(row['Practical 10']) || '',
            "Practical 11": row['Practical 11'] === '' ? '' : Number(row['Practical 11']) || '',
            "Practical 12": row['Practical 12'] === '' ? '' : Number(row['Practical 12']) || '',
            "Practical 13": row['Practical 13'] === '' ? '' : Number(row['Practical 13']) || '',
            "Practical 14": row['Practical 14'] === '' ? '' : Number(row['Practical 14']) || '',
            "Total": row['Total'] === '' ? '' : Number(row['Total']) || '',
            "Average": row['Average'] || '0.00',
            "Grade": row['Grade'] || '',
            "Last Updated": row['Last Updated'] || '',
          })) as Student14PracticalRow[];
        
        console.log(`✅ Loaded ${existingData.length} existing records`);
      } catch (error) {
        console.log('📄 No existing file found, creating new one');
      }

      const workbook = createCompleteExcel(existingData, completeStudentData);
      const base64Excel = XLSX.write(workbook, { bookType: "xlsx", type: "base64" });
      
      const [excelUrl, imageUrl] = await Promise.all([
        uploadToFirebase(base64Excel, fileName),
        uploadImageToFirebase(scannedImage)
      ]);

      const submissionData = sanitizeFirebaseData({
        submissionId: `PRACTICAL_COMPLETE_${Date.now()}`,
        studentName: extractedData.studentName,
        rollNumber: extractedData.rollNumber,
        academicYear: extractedData.academicYear,
        programme: extractedData.programme,
        subject: extractedData.subject,
        courseCode: extractedData.courseCode,
        allPracticalsCompleted: true,
        totalMarks: completeStudentData["Total"],
        averageMarks: parseFloat(completeStudentData["Average"]),
        grade: completeStudentData["Grade"],
        practicalCount: 14,
        teacherCode: teacherInfo.teacherCode,
        teacherName: teacherInfo.name,
        teacherId: teacherInfo.uid,
        facultyName: extractedData.nameOfFaculty,
        submittedAt: serverTimestamp(),
        imageUrl,
        excelFileUrl: excelUrl,
        processed: true,
        scanMethod: 'AI_Complete_Table_Recognition',
        submittedBy: user?.uid || '',
        submitterRole: isTeacher ? 'teacher' : 'student',
      });

      await addDoc(collection(db, `teacher-submissions/${teacherInfo.teacherCode}/practicals`), submissionData);

      const isUpdate = existingData.some(row => row["Roll No"] === extractedData.rollNumber);
      const totalStudents = isUpdate ? existingData.length : existingData.length + 1;

      Alert.alert(
        "✅ Complete Practical Manual Submitted!",
        `ALL practical marks successfully ${isUpdate ? 'updated' : 'added'}!\n\n📊 Complete Details:\n• Student: ${extractedData.studentName}\n• Roll No: ${extractedData.rollNumber}\n• Total Marks: ${completeStudentData["Total"]}\n• Average: ${completeStudentData["Average"]}\n• Grade: ${completeStudentData["Grade"]}\n• Practicals: All 14 completed\n• Teacher: ${teacherInfo.name}\n• Programme: ${extractedData.programme}\n\n📁 File: ${fileName}\n👥 Total students: ${totalStudents}`,
        [
          {
            text: "📷 Scan Another",
            onPress: () => {
              setScannedImage(null);
              setExtractedData(null);
              setCompleteStudentData(null);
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

  if (!fontsLoaded || !permission || !permission.granted || !teacherInfo) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#9B59B6" />
          <Text style={styles.loadingText}>Loading Manual Scanner...</Text>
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
        <Text style={styles.headerTitle}>Practical Manual Scanner</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.subjectCard}>
          <View style={styles.subjectIcon}>
            <Octicons name="book" size={24} color="#9B59B6" />
          </View>
          <View style={styles.subjectInfo}>
            <Text style={styles.subjectName}>{teacherInfo.subject}</Text>
            <Text style={styles.teacherName}>👨‍🏫 {teacherInfo.name}</Text>
            <Text style={styles.assignmentTracking}>📋 14 Practical Tracking</Text>
            <Text style={styles.teacherCode}>🏷️ {teacherInfo.teacherCode}</Text>
          </View>
        </View>

        <View style={styles.scanSection}>
          <Text style={styles.sectionTitle}>📷 Scan Practical Manual</Text>
          <Text style={styles.sectionSubtitle}>
            Scan practical manual index pages to automatically extract marks for practicals 1-14
          </Text>

          <View style={styles.scanOptions}>
            <TouchableOpacity
              style={styles.scanOption}
              onPress={handleTakePhoto}
              disabled={processing || extracting}
            >
              <View style={[styles.scanOptionIcon, { backgroundColor: "#9B59B620" }]}>
                <Octicons name="device-camera" size={32} color="#9B59B6" />
              </View>
              <Text style={styles.scanOptionText}>Take Photo</Text>
              <Text style={styles.scanOptionSubtext}>Use camera to scan</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.scanOption}
              onPress={handlePickImage}
              disabled={processing || extracting}
            >
              <View style={[styles.scanOptionIcon, { backgroundColor: "#FF950020" }]}>
                <Octicons name="image" size={32} color="#FF9500" />
              </View>
              <Text style={styles.scanOptionText}>Pick Image</Text>
              <Text style={styles.scanOptionSubtext}>Choose from gallery</Text>
            </TouchableOpacity>
          </View>
        </View>

        {scannedImage && (
          <View style={styles.imageSection}>
            <Text style={styles.sectionTitle}>📸 Scanned Manual</Text>
            <View style={styles.imageContainer}>
              <Image source={{ uri: scannedImage }} style={styles.scannedImage} />
              {extracting && (
                <View style={styles.extractingOverlay}>
                  <ActivityIndicator size="large" color="#9B59B6" />
                  <Text style={styles.extractingText}>Extracting practical manual data...</Text>
                </View>
              )}
            </View>
          </View>
        )}

        {(processing || extracting) && (
          <View style={styles.processingCard}>
            <ActivityIndicator size="small" color="#9B59B6" />
            <Text style={styles.processingText}>
              {extracting ? "🔍 Extracting practical data..." : "📤 Processing..."}
            </Text>
          </View>
        )}

        <View style={styles.featuresSection}>
          <Text style={styles.sectionTitle}>✨ Features</Text>
          <View style={styles.featuresList}>
            <View style={styles.featureItem}>
              <Octicons name="number" size={16} color="#9B59B6" />
              <Text style={styles.featureText}>Tracks 14 practicals per student (1,2,3...14)</Text>
            </View>
            <View style={styles.featureItem}>
              <Octicons name="graph" size={16} color="#00B386" />
              <Text style={styles.featureText}>Auto-calculates totals and averages</Text>
            </View>
            <View style={styles.featureItem}>
              <Octicons name="cloud-upload" size={16} color="#FF9500" />
              <Text style={styles.featureText}>Stores in teacher's Excel file</Text>
            </View>
            <View style={styles.featureItem}>
              <Octicons name="cpu" size={16} color="#4A90E2" />
              <Text style={styles.featureText}>AI-powered data extraction</Text>
            </View>
          </View>
        </View>
      </ScrollView>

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
              <Text style={styles.cameraTitle}>Scan Practical Manual</Text>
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

      <Modal
        visible={showPreview}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowPreview(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.previewModal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>📋 Practical Manual Preview</Text>
              <TouchableOpacity onPress={() => setShowPreview(false)}>
                <Octicons name="x" size={24} color="#666" />
              </TouchableOpacity>
            </View>

            {extractedData && (
              <ScrollView style={styles.previewContent}>
                <View style={styles.previewSection}>
                  <Text style={styles.previewSectionTitle}>👨‍🎓 Student Information</Text>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Name:</Text>
                    <Text style={styles.previewValue}>{extractedData.studentName}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Roll No:</Text>
                    <Text style={styles.previewValue}>{extractedData.rollNumber}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Programme:</Text>
                    <Text style={styles.previewValue}>{extractedData.programme}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Academic Year:</Text>
                    <Text style={styles.previewValue}>{extractedData.academicYear}</Text>
                  </View>
                </View>

                <View style={styles.previewSection}>
                  <Text style={styles.previewSectionTitle}>📋 Practical Details</Text>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Practical Number:</Text>
                    <Text style={styles.previewValue}>{extractedData.practicalNumber}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Faculty:</Text>
                    <Text style={styles.previewValue}>{extractedData.nameOfFaculty}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Course Code:</Text>
                    <Text style={styles.previewValue}>{extractedData.courseCode}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Performance Date:</Text>
                    <Text style={styles.previewValue}>{extractedData.dateOfPerformance}</Text>
                  </View>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Completion Date:</Text>
                    <Text style={styles.previewValue}>{extractedData.dateOfCompletion}</Text>
                  </View>
                </View>

                <View style={styles.previewSection}>
                  <Text style={styles.previewSectionTitle}>📊 Marks</Text>
                  <View style={styles.previewRow}>
                    <Text style={styles.previewLabel}>Total Marks:</Text>
                    <Text style={[styles.previewValue, { color: '#9B59B6', fontWeight: 'bold' }]}>
                      {extractedData.marks}
                    </Text>
                  </View>
                  {completeStudentData && (
                    <>
                      <View style={styles.previewRow}>
                        <Text style={styles.previewLabel}>Average:</Text>
                        <Text style={styles.previewValue}>{completeStudentData["Average"]}</Text>
                      </View>
                      <View style={styles.previewRow}>
                        <Text style={styles.previewLabel}>Grade:</Text>
                        <Text style={styles.previewValue}>{completeStudentData["Grade"]}</Text>
                      </View>
                    </>
                  )}
                </View>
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
                style={[styles.actionButton, styles.submitButton, submitting && styles.submitButtonDisabled]}
                onPress={handleSubmitManual}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Octicons name="upload" size={16} color="#FFF" />
                    <Text style={styles.submitButtonText}>Submit to Excel</Text>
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
    marginTop: 12,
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
  subjectCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F5F0FF",
    borderRadius: 16,
    padding: 16,
    margin: 20,
    borderWidth: 1,
    borderColor: "#9B59B6",
  },
  subjectIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#9B59B6",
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
    color: "#9B59B6",
    marginBottom: 2,
  },
  assignmentTracking: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 2,
  },
  teacherCode: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#999",
  },
  scanSection: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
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
  scanOptions: {
    flexDirection: "row",
    gap: 16,
  },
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
  imageSection: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  imageContainer: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#F8F9FA",
    position: "relative",
  },
  scannedImage: {
    width: "100%",
    height: 200,
    resizeMode: "cover",
  },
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
    backgroundColor: "#F5F0FF",
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 20,
    marginBottom: 20,
    gap: 12,
  },
  processingText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#9B59B6",
  },
  featuresSection: {
    paddingHorizontal: 20,
    marginBottom: 30,
  },
  featuresList: {
    gap: 12,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  featureText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#333",
  },
  camera: {
    flex: 1,
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: "transparent",
  },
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
  cameraTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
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
    borderColor: "#9B59B6",
    borderRadius: 16,
    backgroundColor: "transparent",
    borderStyle: "dashed",
  },
  cameraFooter: {
    alignItems: "center",
    paddingBottom: 60,
  },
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
    backgroundColor: "#9B59B6",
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
  editButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  submitButton: {
    backgroundColor: "#9B59B6",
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
});
