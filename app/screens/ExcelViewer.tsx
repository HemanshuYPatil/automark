import React, { useState, useEffect, useMemo } from 'react';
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
  useWindowDimensions,
} from 'react-native';
import { Octicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import XLSX from 'xlsx';
import { Buffer } from 'buffer';
import { router, useLocalSearchParams } from 'expo-router';

interface ExcelData {
  [key: string]: any;
}

interface TableColumn {
  key: string;
  label: string;
  width: number;
}

type TableRow = Record<string, any>;

export default function ExcelViewer() {
  const params = useLocalSearchParams<{
    filePath: string;
    fileName: string;
  }>();

  const [loading, setLoading] = useState(true);
  const [excelData, setExcelData] = useState<TableRow[]>([]);
  const [columns, setColumns] = useState<TableColumn[]>([]);
  const [editingFileName, setEditingFileName] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [originalFileName, setOriginalFileName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const windowWidth = useWindowDimensions().width;

  // Ensure all rows have all columns (pad missing values)
  const paddedData = useMemo(() => {
    if (!columns.length || !excelData.length) return [];
    return excelData.map(row => {
      const paddedRow = { ...row };
      columns.forEach(col => {
        if (paddedRow[col.key] === undefined) paddedRow[col.key] = '';
      });
      return paddedRow;
    });
  }, [excelData, columns]);

  // Dynamically calculate column widths based on content
  const updatedColumns = useMemo(() => {
    if (!columns.length || !paddedData.length) return columns;

    // Measure content lengths for each column's header and cell values
    const colWidths = columns.map(col => {
      // Minimum width for readability
      let maxLength = col.label.length;
      paddedData.slice(0, 10).forEach(row => {
        const val = String(row[col.key]) || '';
        maxLength = Math.max(maxLength, val.length);
      });
      // Scale width (empirical, you may tweak)
      return Math.min(Math.max(120, maxLength * 8), 240);
    });

    // Adjust for available screen width
    const usedWidth = colWidths.reduce((sum, w) => sum + w, 0) + 20; // + padding
    const widthRatio = Math.min(1, windowWidth / usedWidth);

    return columns.map((col, idx) => ({
      ...col,
      width: Math.max(100, colWidths[idx] * widthRatio),
    }));
  }, [columns, paddedData, windowWidth]);

  useEffect(() => {
    if (params.fileName) {
      const nameWithoutExt = params.fileName.replace('.xlsx', '');
      setOriginalFileName(nameWithoutExt);
      setNewFileName(nameWithoutExt);
    }
    loadExcelData();
  }, [params.filePath]);

  const loadExcelData = async () => {
    setLoading(true);
    setError(null);
    try {
      if (!params.filePath) throw new Error('No file path provided');

      const fileInfo = await FileSystem.getInfoAsync(params.filePath);
      if (!fileInfo.exists) throw new Error('File does not exist');

      const base64Data = await FileSystem.readAsStringAsync(params.filePath, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const arrayBuffer = Buffer.from(base64Data, 'base64');
      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];

      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      if (jsonData.length === 0) {
        setColumns([]);
        setExcelData([]);
        return;
      }

      // Extract headers (skip empty strings)
      const rawHeaders = (jsonData[0] as string[]).map(h => String(h).trim());
      const uniqueHeaders = rawHeaders
        .map((h, i) => (h ? h : `Column ${i + 1}`))
        .filter((h, i, arr) => arr.indexOf(h) === i); // Remove duplicates

      // Map rows to objects, pad with empty strings for missing columns
      const rows = jsonData.slice(1).map((row: any[]) => {
        const rowObj: Record<string, any> = {};
        uniqueHeaders.forEach((h, idx) => {
          rowObj[h] = row[idx] !== undefined ? String(row[idx]) : '';
        });
        return rowObj;
      });

      // Create columns array with unique headers and initial widths
      const cols = uniqueHeaders.map(key => ({
        key,
        label: key,
        width: 120,
      }));

      setColumns(cols);
      setExcelData(rows);
    } catch (err: any) {
      console.error('Error loading Excel data:', err);
      Alert.alert('Error', 'Failed to load Excel file');
      setError(err.message);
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
      const sanitizedFileName = newFileName
        .trim()
        .replace(/[^a-zA-Z0-9\s]/g, '')
        .replace(/\s+/g, '_')
        .replace(/_{2,}/g, '_')
        .replace(/^_+|_+$/g, '')
        .substring(0, 50);

      if (sanitizedFileName.length < 1) {
        Alert.alert('Invalid Name', 'Please enter a valid file name');
        setNewFileName(originalFileName);
        setEditingFileName(false);
        return;
      }

      const newFilePath = `${FileSystem.documentDirectory}${sanitizedFileName}.xlsx`;
      const existingFileInfo = await FileSystem.getInfoAsync(newFilePath);

      if (existingFileInfo.exists) {
        Alert.alert(
          'File Already Exists',
          `A file named "${sanitizedFileName}.xlsx" already exists. Please choose a different name.`,
          [
            {
              text: 'OK',
              onPress: () => {
                setNewFileName(originalFileName);
                setEditingFileName(false);
              },
            },
          ]
        );
        return;
      }

      const fileContent = await FileSystem.readAsStringAsync(params.filePath, {
        encoding: FileSystem.EncodingType.Base64,
      });

      await FileSystem.writeAsStringAsync(newFilePath, fileContent, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const newFileInfo = await FileSystem.getInfoAsync(newFilePath);
      if (!newFileInfo.exists) throw new Error('Failed to create renamed file');

      // Try to delete original, but proceed even if it fails
      try {
        const originalExists = await FileSystem.getInfoAsync(params.filePath);
        if (originalExists.exists) {
          await FileSystem.deleteAsync(params.filePath, { idempotent: true });
        }
      } catch (deleteError) {
        console.log('Note: Could not delete original file, but rename succeeded');
      }

      setOriginalFileName(sanitizedFileName);
      setNewFileName(sanitizedFileName);
      setEditingFileName(false);
      Alert.alert('Success', `File renamed to "${sanitizedFileName}.xlsx"`);
      router.setParams({
        filePath: newFilePath,
        fileName: `${sanitizedFileName}.xlsx`,
      });
    } catch (err: any) {
      console.error('Error renaming file:', err);
      Alert.alert('Error', 'Failed to rename file. Please try again.');
      setNewFileName(originalFileName);
      setEditingFileName(false);
    }
  };

  const handleDownload = async () => {
    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(params.filePath, {
          mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          dialogTitle: 'Save Excel File',
          UTI: 'com.microsoft.excel.xlsx',
        });
      } else {
        Alert.alert('Error', 'Sharing is not available on this device');
      }
    } catch (err: any) {
      console.error('Error sharing file:', err);
      Alert.alert('Error', 'Failed to download file');
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete File',
      'Are you sure you want to delete this file? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await FileSystem.deleteAsync(params.filePath);
              Alert.alert('Success', 'File deleted successfully');
              router.back();
            } catch (err: any) {
              console.error('Error deleting file:', err);
              Alert.alert('Error', 'Failed to delete file');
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
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <View style={styles.backButtonCircle}>
            <Octicons name="arrow-left" size={20} color="#000" />
          </View>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Excel Viewer</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity style={styles.actionButton} onPress={handleDownload}>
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
                <Text style={styles.fileSubtitle}>(Tap to edit name)</Text>
              </TouchableOpacity>
            )}
            <View style={styles.fileBadge}>
              <Text style={styles.fileBadgeText}>Excel File (.xlsx)</Text>
            </View>
          </View>
        </View>
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>File Statistics</Text>
          </View>
          <View style={styles.statsContainer}>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{paddedData.length}</Text>
              <Text style={styles.statLabel}>Total Rows</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>{columns.length}</Text>
              <Text style={styles.statLabel}>Columns</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statNumber}>
                {paddedData.length * columns.length}
              </Text>
              <Text style={styles.statLabel}>Total Cells</Text>
            </View>
          </View>
        </View>
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Data Preview</Text>
          </View>
          {!!error ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateIcon}>⚠️</Text>
              <Text style={styles.emptyStateText}>Error Loading File</Text>
              <Text style={styles.emptyStateSubtext}>{error}</Text>
            </View>
          ) : columns.length === 0 || paddedData.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateIcon}>📄</Text>
              <Text style={styles.emptyStateText}>No Data Found</Text>
              <Text style={styles.emptyStateSubtext}>
                The Excel file appears to be empty or in an unsupported format
              </Text>
            </View>
          ) : (
            <View style={styles.tableCard}>
              <ScrollView horizontal showsHorizontalScrollIndicator={true} style={styles.horizontalScroll}>
                <View style={styles.table}>
                  <View style={styles.tableRow}>
                    {updatedColumns.map((col, index) => (
                      <View
                        key={index}
                        style={[styles.tableCell, styles.headerCell, { width: col.width }]}
                      >
                        <Text style={styles.headerText} numberOfLines={2}>
                          {col.label}
                        </Text>
                      </View>
                    ))}
                  </View>
                  {paddedData.slice(0, 10).map((row, rowIndex) => (
                    <View
                      key={rowIndex}
                      style={[
                        styles.tableRow,
                        rowIndex % 2 === 1 && styles.alternateRow,
                      ]}
                    >
                      {updatedColumns.map((col, cellIndex) => (
                        <View
                          key={cellIndex}
                          style={[styles.tableCell, { width: col.width }]}
                        >
                          <Text style={styles.cellText} numberOfLines={2}>
                            {typeof row[col.key] === 'undefined' ? '' : row[col.key]}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ))}
                  {paddedData.length > 10 && (
                    <View style={styles.moreRowsIndicator}>
                      <Text style={styles.moreRowsText}>
                        + {paddedData.length - 10} more rows...
                      </Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            </View>
          )}
        </View>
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
                    {paddedData.length} rows × {columns.length} columns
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
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
    backgroundColor: '#F6EFEF',
    borderColor: 'rgba(0, 0, 0, 0.17)',
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
    width: 100,
    justifyContent: 'flex-end',
  },
  actionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F6EFEF',
    borderColor: 'rgba(0, 0, 0, 0.17)',
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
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
    backgroundColor: '#F0F9FF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderColor: 'rgba(0, 0, 0, 0.1)',
    borderWidth: 1,
  },
  fileIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FF6B47',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  fileIconText: {
    fontSize: 32,
  },
  fileName: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 4,
    textAlign: 'center',
  },
  fileSubtitle: {
    fontSize: 16,
    color: '#666',
    marginBottom: 12,
    textAlign: 'center',
  },
  fileNameInput: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#000',
    textAlign: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#000',
    paddingVertical: 4,
    marginBottom: 16,
    minWidth: 200,
  },
  fileBadge: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 15,
    borderColor: 'rgba(0, 0, 0, 0.1)',
    borderWidth: 1,
  },
  fileBadgeText: {
    fontSize: 12,
    color: '#000',
  },
  sectionHeader: {
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#000',
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#F6EFEF',
    borderRadius: 16,
    paddingVertical: 20,
    alignItems: 'center',
    borderColor: 'rgba(0, 0, 0, 0.17)',
    borderWidth: 2,
  },
  statNumber: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FF6B47',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    textAlign: 'center',
  },
  tableCard: {
    backgroundColor: '#F6EFEF',
    borderRadius: 16,
    borderColor: 'rgba(0, 0, 0, 0.17)',
    borderWidth: 2,
    overflow: 'hidden',
  },
  horizontalScroll: {
    maxHeight: 400,
  },
  table: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    margin: 12,
  },
  tableRow: {
    flexDirection: 'row',
    minHeight: 48,
    alignItems: 'center',
  },
  alternateRow: {
    backgroundColor: '#FAFAFA',
  },
  tableCell: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E5E5E5',
    justifyContent: 'center',
  },
  headerCell: {
    backgroundColor: '#F0F9FF',
    minHeight: 48,
  },
  headerText: {
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  cellText: {
    fontSize: 14,
    lineHeight: 18,
    color: '#333',
  },
  moreRowsIndicator: {
    padding: 16,
    backgroundColor: '#F8F9FA',
    alignItems: 'center',
  },
  moreRowsText: {
    fontSize: 14,
    color: '#666',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyStateIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyStateText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#000',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 18,
  },
  infoCard: {
    backgroundColor: '#F6EFEF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderColor: 'rgba(0, 0, 0, 0.17)',
    borderWidth: 2,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  infoLeft: {
    flexDirection: 'row',
    alignItems: 'center',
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
    color: '#666',
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 16,
    color: '#000',
  },
});
