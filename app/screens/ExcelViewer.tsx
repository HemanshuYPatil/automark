import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import XLSX from "xlsx";
import { Buffer } from "buffer";
import { router, useLocalSearchParams } from "expo-router";

interface ExcelData {
  [key: string]: any;
}

export default function ExcelViewer() {
  const params = useLocalSearchParams<{
    filePath: string;
    fileName: string;
  }>();

  const [loading, setLoading] = useState(true);
  const [excelData, setExcelData] = useState<ExcelData[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [editingFileName, setEditingFileName] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [originalFileName, setOriginalFileName] = useState("");

  useEffect(() => {
    if (params.fileName) {
      const nameWithoutExt = params.fileName.replace(".xlsx", "");
      setOriginalFileName(nameWithoutExt);
      setNewFileName(nameWithoutExt);
    }
    loadExcelData();
  }, []);

  const loadExcelData = async () => {
    try {
      setLoading(true);

      if (!params.filePath) {
        throw new Error("No file path provided");
      }

      // Check if file exists
      const fileInfo = await FileSystem.getInfoAsync(params.filePath);
      if (!fileInfo.exists) {
        throw new Error("File does not exist");
      }

      // Read file as base64
      const base64Data = await FileSystem.readAsStringAsync(params.filePath, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // Convert base64 to array buffer
      const arrayBuffer = Buffer.from(base64Data, "base64");

      // Parse Excel file
      const workbook = XLSX.read(arrayBuffer, { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];

      // Convert to JSON
      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      if (jsonData.length > 0) {
        const headers = jsonData[0] as string[];
        const dataRows = jsonData.slice(1).map((row: any[]) => {
          const rowObject: ExcelData = {};
          headers.forEach((header, index) => {
            rowObject[header] = row[index] || "";
          });
          return rowObject;
        });

        setHeaders(headers);
        setExcelData(dataRows);
      }
    } catch (error) {
      console.error("Error loading Excel data:", error);
      Alert.alert("Error", "Failed to load Excel file");
    } finally {
      setLoading(false);
    }
  };

  const handleRenameFile = async () => {
    if (!newFileName.trim() || newFileName === originalFileName) {
      setEditingFileName(false);
      setNewFileName(originalFileName);
      return;
    }

    try {
      // Simple alphanumeric and spaces, then replace spaces with underscores
      const sanitizedFileName = newFileName
        .trim()
        .replace(/[^a-zA-Z0-9\s]/g, "") // Allow spaces initially
        .replace(/\s+/g, "_") // Replace spaces with underscores
        .replace(/_{2,}/g, "_") // Replace multiple underscores with single
        .replace(/^_+|_+$/g, "") // Remove leading/trailing underscores
        .substring(0, 50);

      if (sanitizedFileName.length < 1) {
        Alert.alert("Invalid Name", "Please enter a valid file name");
        setNewFileName(originalFileName);
        setEditingFileName(false);
        return;
      }

      const newFilePath = `${FileSystem.documentDirectory}${sanitizedFileName}.xlsx`;

      // Check if a file with this exact name already exists
      const existingFileInfo = await FileSystem.getInfoAsync(newFilePath);
      if (existingFileInfo.exists) {
        Alert.alert(
          "File Already Exists",
          `A file named "${sanitizedFileName}.xlsx" already exists. Please choose a different name.`,
          [
            {
              text: "OK",
              onPress: () => {
                setNewFileName(originalFileName);
                setEditingFileName(false);
              },
            },
          ]
        );
        return;
      }

      // Read original file content
      const fileContent = await FileSystem.readAsStringAsync(params.filePath, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // Write to new location with exact name
      await FileSystem.writeAsStringAsync(newFilePath, fileContent, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // Verify new file exists
      const newFileInfo = await FileSystem.getInfoAsync(newFilePath);
      if (!newFileInfo.exists) {
        throw new Error("Failed to create renamed file");
      }

      // Delete original file
      try {
        const originalExists = await FileSystem.getInfoAsync(params.filePath);
        if (originalExists.exists) {
          await FileSystem.deleteAsync(params.filePath, { idempotent: true });
          console.log("Original file deleted successfully");
        }
      } catch (deleteError) {
        console.log(
          "Note: Could not delete original file, but rename succeeded"
        );
      }

      // Update state with the clean name (no timestamp)
      setOriginalFileName(sanitizedFileName);
      setNewFileName(sanitizedFileName);
      setEditingFileName(false);

      Alert.alert("Success", `File renamed to "${sanitizedFileName}.xlsx"`);

      // Update route params
      router.setParams({
        filePath: newFilePath,
        fileName: `${sanitizedFileName}.xlsx`,
      });
    } catch (error) {
      console.error("Error renaming file:", error);
      Alert.alert("Error", "Failed to rename file. Please try again.");
      setNewFileName(originalFileName);
      setEditingFileName(false);
    }
  };

  const handleDownload = async () => {
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(params.filePath, {
          mimeType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          dialogTitle: "Save Excel File",
          UTI: "com.microsoft.excel.xlsx",
        });
      } else {
        Alert.alert("Error", "Sharing is not available on this device");
      }
    } catch (error) {
      console.error("Error sharing file:", error);
      Alert.alert("Error", "Failed to download file");
    }
  };

  const handleDelete = () => {
    Alert.alert(
      "Delete File",
      "Are you sure you want to delete this file? This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await FileSystem.deleteAsync(params.filePath);
              Alert.alert("Success", "File deleted successfully");
              router.back();
            } catch (error) {
              console.error("Error deleting file:", error);
              Alert.alert("Error", "Failed to delete file");
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#000" />
          <Text style={styles.loadingText}>Loading Excel file...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header - Matching Profile Screen Style */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <View style={styles.backButtonCircle}>
            <Octicons name="arrow-left" size={20} color="#000" />
          </View>
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Excel Viewer</Text>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.actionButton}
            onPress={handleDownload}
          >
            <Octicons name="download" size={18} color="#000" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionButton} onPress={handleDelete}>
            <Octicons name="trash" size={18} color="#FF6B47" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* File Info Card - Profile Card Style */}
        <View style={styles.section}>
          <View style={styles.fileCard}>
            <View style={styles.fileIcon}>
              <Text style={styles.fileIconText}>📊</Text>
            </View>

            {editingFileName ? (
              <TextInput
                style={styles.fileNameInput}
                value={newFileName}
                onChangeText={setNewFileName}
                onBlur={handleRenameFile}
                onSubmitEditing={handleRenameFile}
                autoFocus
                selectTextOnFocus
                placeholder="Enter file name"
                placeholderTextColor="#999"
              />
            ) : (
              <TouchableOpacity onPress={() => setEditingFileName(true)}>
                <Text style={styles.fileName}>{originalFileName}</Text>
                <Text style={styles.fileSubtitle}>Tap to edit name</Text>
              </TouchableOpacity>
            )}

            <View style={styles.fileBadge}>
              <Text style={styles.fileBadgeText}>Excel File (.xlsx)</Text>
            </View>
          </View>
        </View>

        {/* File Statistics */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>File Statistics</Text>
          </View>

          <View style={styles.statsContainer}>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{excelData.length}</Text>
              <Text style={styles.statLabel}>Total Rows</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{headers.length}</Text>
              <Text style={styles.statLabel}>Columns</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>
                {excelData.length * headers.length}
              </Text>
              <Text style={styles.statLabel}>Total Cells</Text>
            </View>
          </View>
        </View>

        {/* Excel Data Table */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Data Preview</Text>
          </View>

          <View style={styles.tableCard}>
            {excelData.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={true}
                style={styles.horizontalScroll}
              >
                <View style={styles.table}>
                  {/* Headers */}
                  <View style={styles.tableRow}>
                    {headers.map((header, index) => (
                      <View
                        key={index}
                        style={[styles.tableCell, styles.headerCell]}
                      >
                        <Text style={styles.headerText} numberOfLines={2}>
                          {header || `Column ${index + 1}`}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Data Rows - Show first 10 rows */}
                  {excelData.slice(0, 10).map((row, rowIndex) => (
                    <View
                      key={rowIndex}
                      style={[
                        styles.tableRow,
                        rowIndex % 2 === 1 && styles.alternateRow,
                      ]}
                    >
                      {headers.map((header, cellIndex) => (
                        <View key={cellIndex} style={styles.tableCell}>
                          <Text style={styles.cellText} numberOfLines={2}>
                            {String(row[header] || "")}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}

                  {excelData.length > 10 && (
                    <View style={styles.moreRowsIndicator}>
                      <Text style={styles.moreRowsText}>
                        + {excelData.length - 10} more rows...
                      </Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            ) : (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateIcon}>📄</Text>
                <Text style={styles.emptyStateText}>No Data Found</Text>
                <Text style={styles.emptyStateSubtext}>
                  The Excel file appears to be empty or in an unsupported format
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* File Details */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>File Details</Text>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>📁</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>File Name</Text>
                  <Text style={styles.infoValue}>{params.fileName}</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>📊</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Data Dimensions</Text>
                  <Text style={styles.infoValue}>
                    {excelData.length} rows × {headers.length} columns
                  </Text>
                </View>
              </View>
            </View>
          </View>
        </View>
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
    borderColor: "#0000002b",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
    width: 100,
    justifyContent: "flex-end",
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F6EFEF",
    borderColor: "#0000002b",
    borderWidth: 2,
    justifyContent: "center",
    alignItems: "center",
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
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  fileIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#FF6B47",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  fileIconText: {
    fontSize: 32,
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
  fileNameInput: {
    fontSize: 24,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
    borderBottomWidth: 2,
    borderBottomColor: "#000",
    paddingVertical: 4,
    marginBottom: 16,
    minWidth: 200,
  },
  fileBadge: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 15,
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  fileBadgeText: {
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
  statsContainer: {
    flexDirection: "row",
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    paddingVertical: 20,
    alignItems: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  statNumber: {
    fontSize: 28,
    fontFamily: "IBM-Bold",
    color: "#FF6B47",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
  },
  tableCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    borderColor: "#0000002b",
    borderWidth: 2,
    overflow: "hidden",
  },
  horizontalScroll: {
    maxHeight: 400,
  },
  table: {
    backgroundColor: "#FFFFFF",
    margin: 16,
    borderRadius: 12,
    overflow: "hidden",
  },
  tableRow: {
    flexDirection: "row",
    minHeight: 48,
  },
  alternateRow: {
    backgroundColor: "#FAFAFA",
  },
  tableCell: {
    minWidth: 120,
    maxWidth: 180,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#E5E5E5",
    justifyContent: "center",
  },
  headerCell: {
    backgroundColor: "#F0F9FF",
    minHeight: 48,
  },
  headerText: {
    fontSize: 14,
    fontFamily: "IBM-Bold",
    color: "#000",
    textAlign: "center",
  },
  cellText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#333",
    lineHeight: 18,
  },
  moreRowsIndicator: {
    padding: 16,
    backgroundColor: "#F8F9FA",
    alignItems: "center",
  },
  moreRowsText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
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
});
