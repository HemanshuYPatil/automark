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
  FlatList,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import XLSX from "xlsx";
import { Buffer } from "buffer";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { router, useLocalSearchParams } from "expo-router";
import LottieView from "lottie-react-native";

// Firebase imports
import {
  getStorage,
  ref,
  uploadBytes,
  getDownloadURL,
  listAll,
  getMetadata,
} from "firebase/storage";

const { width, height } = Dimensions.get("window");

// OpenRouter API Configuration
const OPENROUTER_API_KEY =
  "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";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1/chat/completions";

interface ExtractedData {
  name: string;
  rollNumber?: string;
  department: string;
  subject?: string;
  marks: number;
  totalMarks: number;
  percentage?: number;
  grade?: string;
  date?: string;
}

interface FirebaseExcelFile {
  name: string;
  downloadURL: string;
  size: number;
  timeCreated: string;
  fullPath: string;
}

export default function ImagePreviewScreen() {
  const params = useLocalSearchParams<{
    imageUri: string;
    fromCamera: string;
  }>();

  const imageUri = params.imageUri;
  const isFromCamera = params.fromCamera === "true";
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [extractedData, setExtractedData] = useState<ExtractedData | null>(null);
  const [showFileSelector, setShowFileSelector] = useState(false);
  const [excelFiles, setExcelFiles] = useState<FirebaseExcelFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const fontsLoaded = useLoadFonts();

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.95)).current;
  const slideUpAnim = useRef(new Animated.Value(50)).current;

  useEffect(() => {
    if (!imageUri) {
      console.error("No image URI provided");
      Alert.alert("Error", "No image was provided. Please try again.", [
        { text: "OK", onPress: () => router.back() },
      ]);
      return;
    }

    if (fontsLoaded) {
      const timeout = setTimeout(() => {
        if (!imageLoaded) {
          console.log("Image loading timeout, proceeding anyway");
          setLoading(false);
        }
      }, 3000);

      return () => clearTimeout(timeout);
    }
  }, [fontsLoaded, imageLoaded, imageUri]);

  useEffect(() => {
    if (fontsLoaded && imageLoaded) {
      setLoading(false);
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
        Animated.timing(slideUpAnim, {
          toValue: 0,
          duration: 500,
          delay: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [fontsLoaded, imageLoaded, fadeAnim, scaleAnim, slideUpAnim]);

  // Load Excel files from Firebase Storage
  const loadFirebaseExcelFiles = async () => {
    try {
      setLoadingFiles(true);
      const storage = getStorage();
      const excelFilesRef = ref(storage, "excel-files/");

      console.log("Loading Excel files from Firebase...");

      const listResult = await listAll(excelFilesRef);
      console.log(`Found ${listResult.items.length} files in Firebase Storage`);

      const fileDetails: FirebaseExcelFile[] = [];

      // Get metadata and download URLs for each file
      for (const itemRef of listResult.items) {
        try {
          // Only process .xlsx files
          if (itemRef.name.endsWith(".xlsx")) {
            const [metadata, downloadURL] = await Promise.all([
              getMetadata(itemRef),
              getDownloadURL(itemRef),
            ]);

            fileDetails.push({
              name: itemRef.name,
              downloadURL,
              size: metadata.size,
              timeCreated: metadata.timeCreated,
              fullPath: itemRef.fullPath,
            });
          }
        } catch (error) {
          console.error(`Error getting info for file ${itemRef.name}:`, error);
        }
      }

      // Sort by creation time (newest first)
      fileDetails.sort(
        (a, b) =>
          new Date(b.timeCreated).getTime() - new Date(a.timeCreated).getTime()
      );

      setExcelFiles(fileDetails);
      console.log(`Processed ${fileDetails.length} Excel files from Firebase`);
    } catch (error) {
      console.error("Error loading Excel files from Firebase:", error);
      Alert.alert(
        "Error",
        "Failed to load Excel files from Firebase Storage. Please check your internet connection."
      );
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleImageLoad = () => {
    console.log("Image loaded successfully");
    setImageLoaded(true);
  };

  const handleImageError = (error: any) => {
    console.error("Failed to load image:", imageUri, error);
    setImageLoaded(true);
    Alert.alert(
      "Image Load Warning",
      "There was an issue loading the image, but you can still proceed.",
      [
        {
          text: "Continue",
          onPress: () => setLoading(false),
        },
        {
          text: "Go Back",
          onPress: () => router.back(),
        },
      ]
    );
  };

  // Convert image to base64
  const convertImageToBase64 = async (uri: string): Promise<string> => {
    try {
      console.log("Converting image to base64...");
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      console.log("Image converted to base64 successfully");
      return base64;
    } catch (error) {
      console.error("Error converting image to base64:", error);
      throw error;
    }
  };

  // Extract data using OpenRouter API
  const extractDataFromImage = async (): Promise<ExtractedData | null> => {
    try {
      setExtracting(true);
      console.log("Starting data extraction...");

      const base64Image = await convertImageToBase64(imageUri);

      const prompt = `
        Analyze this answer sheet image and extract the following information in JSON format:
        {
          "name": "student name",
          "rollNumber": "roll number if visible",
          "department": "department/course name", 
          "subject": "subject name if visible",
          "marks": "obtained marks as number",
          "totalMarks": "total marks as number",
          "percentage": "percentage if calculable",
          "grade": "grade if visible",
          "date": "date if visible"
        }
        
        Look for student name, department, marks obtained, total marks, and calculate percentage.
        Return only valid JSON format without any additional text.
        `;

      console.log("Sending request to OpenRouter...");

      const response = await fetch(OPENROUTER_BASE_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://your-app.com",
          "X-Title": "Answer Sheet Processor",
        },
        body: JSON.stringify({
          model: "google/gemma-3-27b-it:free",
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
          max_tokens: 1000,
          temperature: 0.1,
        }),
      });

      console.log("Response status:", response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error("OpenRouter API error:", errorText);
        throw new Error(
          `OpenRouter API error: ${response.status} - ${errorText}`
        );
      }

      const data = await response.json();
      console.log("API response received:", data);

      const extractedText = data.choices[0]?.message?.content;

      if (!extractedText) {
        throw new Error("No response from OpenRouter API");
      }

      console.log("Extracted text:", extractedText);

      // Parse JSON response
      try {
        const jsonMatch = extractedText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsedData = JSON.parse(jsonMatch[0]);
          console.log("Parsed data:", parsedData);

          const cleanedData: ExtractedData = {
            name: parsedData.name || "Unknown Student",
            rollNumber: parsedData.rollNumber || null,
            department: parsedData.department || "Unknown Department",
            subject: parsedData.subject || null,
            marks: parseFloat(parsedData.marks) || 0,
            totalMarks: parseFloat(parsedData.totalMarks) || 100,
            percentage: parsedData.percentage
              ? parseFloat(parsedData.percentage)
              : null,
            grade: parsedData.grade || null,
            date: parsedData.date || new Date().toLocaleDateString(),
          };

          if (!cleanedData.percentage && cleanedData.totalMarks > 0) {
            cleanedData.percentage =
              Math.round(
                (cleanedData.marks / cleanedData.totalMarks) * 100 * 100
              ) / 100;
          }

          console.log("Cleaned data:", cleanedData);
          return cleanedData;
        } else {
          throw new Error("Invalid JSON response format");
        }
      } catch (parseError) {
        console.error("JSON parsing error:", parseError);
        throw new Error("Failed to parse extracted data");
      }
    } catch (error) {
      console.error("Error extracting data:", error);
      throw error;
    } finally {
      setExtracting(false);
    }
  };

  // Upload Excel file to Firebase Storage using XMLHttpRequest blob pattern (like reference code)
  const uploadExcelToFirebase = async (base64Data: string, fileName: string) => {
    try {
      console.log('Creating temporary file and uploading to Firebase...');

      // Create temporary file from base64
      const tempUri = `${FileSystem.documentDirectory}temp_${fileName}`;
      await FileSystem.writeAsStringAsync(tempUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      console.log(`Created temporary file: ${tempUri}`);

      // Create blob using XMLHttpRequest (same pattern as reference code)
      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = function () {
          resolve(xhr.response);
        };
        xhr.onerror = function (e) {
          console.log(e);
          reject(new TypeError("Network request failed"));
        };
        xhr.responseType = "blob";
        xhr.open("GET", tempUri, true);
        xhr.send(null);
      });

      console.log(`Blob created successfully, size: ${blob.size} bytes`);

      // Upload to Firebase Storage
      const storage = getStorage();
      const fileRef = ref(storage, `excel-files/${fileName}`);
      
      console.log(`Uploading ${fileName} to Firebase Storage...`);
      const result = await uploadBytes(fileRef, blob);

      // Clean up
      blob.close && blob.close(); // Close blob if method exists
      await FileSystem.deleteAsync(tempUri, { idempotent: true });

      // Get download URL
      const downloadURL = await getDownloadURL(fileRef);
      console.log(`File uploaded successfully. Download URL: ${downloadURL}`);
      
      return downloadURL;
    } catch (error) {
      console.error('Firebase upload error:', error);
      throw error;
    }
  };

  // Download Excel file from Firebase and process it
  const downloadAndProcessFirebaseFile = async (
    file: FirebaseExcelFile
  ): Promise<any[]> => {
    try {
      console.log(`Downloading ${file.name} from Firebase...`);

      // Download the file
      const response = await fetch(file.downloadURL);
      const arrayBuffer = await response.arrayBuffer();

      // Convert ArrayBuffer to Buffer for XLSX processing
      const buffer = Buffer.from(arrayBuffer);
      const workbook = XLSX.read(buffer, { type: "array" });

      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];

      // Convert to JSON
      const existingData = XLSX.utils.sheet_to_json(worksheet);
      console.log(
        `Downloaded and processed ${file.name}, found ${existingData.length} rows`
      );

      return existingData;
    } catch (error) {
      console.error("Error downloading/processing Firebase file:", error);
      throw error;
    }
  };

  // Export data to new Excel file and upload to Firebase
  const exportToNewFirebaseExcel = async (data: ExtractedData) => {
    try {
      setProcessing(true);
      console.log("Starting Firebase Excel export...");

      const workbook = XLSX.utils.book_new();

      const excelData = [
        {
          "Student Name": data.name,
          "Roll Number": data.rollNumber || "N/A",
          Department: data.department,
          Subject: data.subject || "N/A",
          "Marks Obtained": data.marks,
          "Total Marks": data.totalMarks,
          Percentage: data.percentage ? `${data.percentage}%` : "N/A",
          Grade: data.grade || "N/A",
          Date: data.date || new Date().toLocaleDateString(),
          "Processed On": new Date().toLocaleString(),
        },
      ];

      const worksheet = XLSX.utils.json_to_sheet(excelData);
      XLSX.utils.book_append_sheet(workbook, worksheet, "Answer Sheet Data");

      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const fileName = `answer_sheet_${timestamp}.xlsx`;

      // Generate Excel as base64
      const base64Excel = XLSX.write(workbook, {
        bookType: "xlsx",
        type: "base64",
      });

      console.log('Generated Excel file, uploading to Firebase...');

      // Upload to Firebase using XMLHttpRequest blob method (like reference code)
      const downloadURL = await uploadExcelToFirebase(base64Excel, fileName);

      Alert.alert(
        "Success!",
        `New Excel file uploaded to Firebase successfully!\n\nData Extracted:\n• Student: ${data.name}\n• Department: ${data.department}\n• Marks: ${data.marks}/${data.totalMarks} (${data.percentage}%)\n\nFile: ${fileName}`,
        [
          {
            text: "View Another",
            onPress: () => router.replace("/tabs/scan"),
          },
          {
            text: "Done",
            onPress: () => router.replace("/"),
          },
        ]
      );
    } catch (error) {
      console.error("Firebase Excel export error:", error);
      Alert.alert(
        "Error",
        `Failed to upload Excel file to Firebase: ${error.message}`
      );
    } finally {
      setProcessing(false);
    }
  };

  // Add data to existing Firebase Excel file
  const addToExistingFirebaseExcel = async (
    data: ExtractedData,
    selectedFile: FirebaseExcelFile
  ) => {
    try {
      setProcessing(true);
      console.log("Adding to existing Firebase Excel file...");

      // Download and process existing file
      const existingData = await downloadAndProcessFirebaseFile(selectedFile);

      // Add new data
      const newRowData = {
        "Student Name": data.name,
        "Roll Number": data.rollNumber || "N/A",
        Department: data.department,
        Subject: data.subject || "N/A",
        "Marks Obtained": data.marks,
        "Total Marks": data.totalMarks,
        Percentage: data.percentage ? `${data.percentage}%` : "N/A",
        Grade: data.grade || "N/A",
        Date: data.date || new Date().toLocaleDateString(),
        "Processed On": new Date().toLocaleString(),
      };

      existingData.push(newRowData);

      // Create new workbook with updated data
      const workbook = XLSX.utils.book_new();
      const newWorksheet = XLSX.utils.json_to_sheet(existingData);
      XLSX.utils.book_append_sheet(workbook, newWorksheet, "Answer Sheet Data");

      // Generate updated Excel as base64
      const updatedBase64 = XLSX.write(workbook, {
        bookType: "xlsx",
        type: "base64",
      });

      console.log('Updated Excel file, uploading to Firebase...');

      // Upload updated file to Firebase (overwrites existing)
      await uploadExcelToFirebase(updatedBase64, selectedFile.name);

      Alert.alert(
        "Success!",
        `Data added to ${selectedFile.name} in Firebase!\n\nStudent: ${data.name}\nDepartment: ${data.department}\nMarks: ${data.marks}/${data.totalMarks} (${data.percentage}%)`,
        [
          {
            text: "View Another",
            onPress: () => router.replace("/tabs/scan"),
          },
          {
            text: "Done",
            onPress: () => router.replace("/"),
          },
        ]
      );
    } catch (error) {
      console.error("Error adding to Firebase Excel:", error);
      Alert.alert("Error", `Failed to update Firebase file: ${error.message}`);
    } finally {
      setProcessing(false);
      setShowFileSelector(false);
    }
  };

  // Main processing function
  const handleProcessData = async () => {
    try {
      console.log("Starting data processing...");

      const data = await extractDataFromImage();

      if (data) {
        console.log("Data extracted successfully:", data);
        setExtractedData(data);

        // Show file selection options
        Alert.alert(
          "Data Extracted Successfully!",
          `Student: ${data.name}\nDepartment: ${data.department}\nMarks: ${data.marks}/${data.totalMarks}\nPercentage: ${data.percentage}%\n\nChoose how to save this data:`,
          [
            {
              text: "Cancel",
              style: "cancel",
            },
            {
              text: "New Excel File",
              onPress: () => exportToNewFirebaseExcel(data),
            },
            {
              text: "Add to Existing File",
              onPress: () => {
                loadFirebaseExcelFiles();
                setShowFileSelector(true);
              },
            },
          ]
        );
      } else {
        Alert.alert(
          "Error",
          "No data could be extracted from the image. Please try with a clearer image."
        );
      }
    } catch (error) {
      console.error("Processing error:", error);
      Alert.alert(
        "Processing Error",
        `Failed to process the image: ${error.message}\n\nPlease check your internet connection and try again.`
      );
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
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const renderFileItem = ({ item }: { item: FirebaseExcelFile }) => (
    <TouchableOpacity
      style={styles.fileItem}
      onPress={() => {
        if (extractedData) {
          addToExistingFirebaseExcel(extractedData, item);
        }
      }}
      activeOpacity={0.7}
    >
      <View style={styles.fileIconContainer}>
        <Octicons name="cloud" size={24} color="#00B386" />
      </View>
      <View style={styles.fileDetails}>
        <Text style={styles.fileNameText} numberOfLines={1}>
          {item.name.replace(".xlsx", "")}
        </Text>
        <Text style={styles.fileMetaText}>
          {formatFileSize(item.size)} • {formatDate(item.timeCreated)} •
          Firebase
        </Text>
      </View>
      <Octicons name="chevron-right" size={20} color="#666" />
    </TouchableOpacity>
  );

  const handleRetake = () => {
    router.back();
  };

  const handleClose = () => {
    router.replace("/tabs/scan");
  };

  // Loading state
  if (!fontsLoaded || loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FDF2F2" />
        <View style={styles.loadingContainer}>
          <LottieView
            source={require("../../assets/animation/loading.json")}
            autoPlay
            loop
            style={styles.loadingLottie}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FDF2F2" />

      {/* Header */}
      <Animated.View
        style={[
          styles.header,
          {
            opacity: fadeAnim,
          },
        ]}
      >
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleClose}
          activeOpacity={0.7}
        >
          <Octicons name="arrow-left" size={24} color="#000" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          {isFromCamera ? "Answer Sheet Captured" : "Answer Sheet Selected"}
        </Text>

        <TouchableOpacity
          style={styles.retakeButton}
          onPress={handleRetake}
          activeOpacity={0.7}
        >
          <Octicons name="sync" size={20} color="#666" />
        </TouchableOpacity>
      </Animated.View>

      {/* Main Content Area */}
      <View style={styles.mainContent}>
        {/* Image Preview */}
        <Animated.View
          style={[
            styles.imageContainer,
            {
              opacity: fadeAnim,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <Image
            source={{ uri: imageUri }}
            style={styles.previewImage}
            onLoad={handleImageLoad}
            onError={handleImageError}
            resizeMode="cover"
          />

          {/* Status Badge */}
          <View style={styles.statusBadge}>
            <Octicons name="cloud-upload" size={16} color="#A8E6A3" />
            <Text style={styles.statusText}>
              {extractedData ? "Data Extracted" : "Ready for Firebase Upload"}
            </Text>
          </View>

          {/* Processing Overlay */}
          {(extracting || processing) && (
            <View style={styles.processingOverlay}>
              <ActivityIndicator size="large" color="#FFFFFF" />
              <Text style={styles.processingText}>
                {extracting ? "Extracting Data..." : "Uploading to Firebase..."}
              </Text>
            </View>
          )}
        </Animated.View>

        {/* Info Text */}
        <Animated.View
          style={[
            styles.infoContainer,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideUpAnim }],
            },
          ]}
        >
          <Text style={styles.infoTitle}>Firebase Answer Sheet Analysis</Text>
          <Text style={styles.infoSubtitle}>
            {extractedData
              ? `Extracted: ${extractedData.name} - ${extractedData.marks}/${extractedData.totalMarks} marks (${extractedData.percentage}%)`
              : "Tap the button below to extract student data and save it to Firebase Storage."}
          </Text>
        </Animated.View>
      </View>

      {/* Bottom Action Card */}
      <Animated.View
        style={[
          styles.bottomCard,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideUpAnim }],
          },
        ]}
      >
        <View style={styles.primaryActions}>
          <TouchableOpacity
            style={[
              styles.primaryButton,
              styles.analyzeButton,
              (extracting || processing) && styles.disabledButton,
            ]}
            onPress={handleProcessData}
            activeOpacity={0.8}
            disabled={extracting || processing}
          >
            {extracting || processing ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Octicons name="cloud-upload" size={20} color="#FFF" />
            )}
            <Text style={styles.primaryButtonText}>
              {extracting
                ? "Extracting..."
                : processing
                ? "Uploading..."
                : "Extract & Save to Firebase"}
            </Text>
          </TouchableOpacity>
        </View>
      </Animated.View>

      {/* File Selection Modal */}
      <Modal
        visible={showFileSelector}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowFileSelector(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              style={styles.modalCloseButton}
              onPress={() => setShowFileSelector(false)}
            >
              <Octicons name="x" size={24} color="#000" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>Select Firebase Excel File</Text>
            <View style={styles.modalSpacer} />
          </View>

          <View style={styles.modalContent}>
            <Text style={styles.modalSubtitle}>
              Choose an existing Excel file from Firebase Storage to add this
              student's data
            </Text>

            {loadingFiles ? (
              <View style={styles.modalLoading}>
                <ActivityIndicator size="large" color="#000" />
                <Text style={styles.modalLoadingText}>
                  Loading files from Firebase...
                </Text>
              </View>
            ) : excelFiles.length > 0 ? (
              <FlatList
                data={excelFiles}
                renderItem={renderFileItem}
                keyExtractor={(item) => item.fullPath}
                style={styles.filesList}
                showsVerticalScrollIndicator={false}
              />
            ) : (
              <View style={styles.emptyFilesState}>
                <Octicons name="cloud" size={48} color="#CCC" />
                <Text style={styles.emptyFilesTitle}>No Excel Files Found</Text>
                <Text style={styles.emptyFilesText}>
                  Create a new Excel file in Firebase instead
                </Text>
                <TouchableOpacity
                  style={styles.createNewButton}
                  onPress={() => {
                    setShowFileSelector(false);
                    if (extractedData) {
                      exportToNewFirebaseExcel(extractedData);
                    }
                  }}
                >
                  <Octicons name="plus" size={20} color="#FFF" />
                  <Text style={styles.createNewButtonText}>
                    Create New Firebase File
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

// Styles remain exactly the same as before
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FDF2F2",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FDF2F2",
  },
  loadingLottie: {
    width: 200,
    height: 200,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "transparent",
  },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
    flex: 1,
  },
  retakeButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 22,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  mainContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  imageContainer: {
    width: "100%",
    height: height * 0.45,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
    position: "relative",
  },
  previewImage: {
    width: "100%",
    height: "100%",
  },
  statusBadge: {
    position: "absolute",
    top: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statusText: {
    marginLeft: 6,
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#333",
  },
  processingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  processingText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },
  infoContainer: {
    paddingTop: 32,
    paddingBottom: 20,
    alignItems: "center",
  },
  infoTitle: {
    fontSize: 24,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
    marginBottom: 12,
  },
  infoSubtitle: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    lineHeight: 22,
    paddingHorizontal: 20,
  },
  bottomCard: {
    backgroundColor: "#A8E6A3",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 32,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 8,
  },
  primaryActions: {
    flexDirection: "row",
    gap: 16,
  },
  primaryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 25,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 6,
  },
  analyzeButton: {
    backgroundColor: "#000",
  },
  disabledButton: {
    backgroundColor: "#666",
    opacity: 0.7,
  },
  primaryButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFF",
  },
  // Modal styles
  modalContainer: {
    flex: 1,
    backgroundColor: "#FDF2F2",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    justifyContent: "center",
    alignItems: "center",
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  modalSpacer: {
    width: 40,
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  modalSubtitle: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 22,
  },
  modalLoading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  modalLoadingText: {
    marginTop: 12,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  filesList: {
    flex: 1,
  },
  fileItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  fileIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#E8F8F5",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  fileDetails: {
    flex: 1,
  },
  fileNameText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  fileMetaText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  emptyFilesState: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyFilesTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#333",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyFilesText: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    marginBottom: 32,
  },
  createNewButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#000",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 25,
    gap: 8,
  },
  createNewButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFF",
  },
});
