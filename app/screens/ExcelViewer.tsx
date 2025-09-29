import React, { useState, useEffect, useMemo } from 'react';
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
} from 'react-native';
import { Octicons } from '@expo/vector-icons';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import XLSX from 'xlsx';
import { Buffer } from 'buffer';
import { router, useLocalSearchParams } from 'expo-router';

// Firebase imports
import {
  getStorage,
  ref,
  deleteObject,
  getDownloadURL,
  getBlob,
  uploadBytes,
} from 'firebase/storage';
import { auth } from '../../db/firebase';

interface TableColumn {
  key: string;
  label: string;
  width: number;
}

type TableRow = Record<string, any>;

export default function FirebaseExcelViewer() {
  const params = useLocalSearchParams<{
    downloadURL: string;
    fileName: string;
    fileSize: string;
    timeCreated: string;
  }>();

  const [loading, setLoading] = useState(true);
  const [excelData, setExcelData] = useState<TableRow[]>([]);
  const [columns, setColumns] = useState<TableColumn[]>([]);
  const [originalFileName, setOriginalFileName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fileStats, setFileStats] = useState({
    size: 0,
    created: '',
  });
  const [downloadProgress, setDownloadProgress] = useState(0);

  // Editing states
  const [isEditing, setIsEditing] = useState(false);
  const [editingFileName, setEditingFileName] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [editingCell, setEditingCell] = useState<{rowIndex: number, columnKey: string} | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [hasChanges, setHasChanges] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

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

    const colWidths = columns.map(col => {
      let maxLength = col.label.length;
      paddedData.slice(0, 10).forEach(row => {
        const val = String(row[col.key]) || '';
        maxLength = Math.max(maxLength, val.length);
      });
      return Math.min(Math.max(120, maxLength * 8), 240);
    });

    const usedWidth = colWidths.reduce((sum, w) => sum + w, 0) + 20;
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
    
    if (params.fileSize) {
      setFileStats({
        size: parseInt(params.fileSize),
        created: params.timeCreated || '',
      });
    }
    
    loadFirebaseExcelData();
  }, [params.fileName]);

  // Process Excel data from ArrayBuffer
  const processExcelData = async (arrayBuffer: ArrayBuffer) => {
    try {
      console.log('📊 Processing Excel data...');

      const workbook = XLSX.read(arrayBuffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];

      console.log(`📈 Processing sheet: ${firstSheetName}`);

      const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

      if (jsonData.length === 0) {
        console.log('⚠️ No data found in Excel sheet');
        setColumns([]);
        setExcelData([]);
        return;
      }

      // Process headers and data
      const rawHeaders = (jsonData[0] as string[]).map(h => String(h).trim());
      const uniqueHeaders = rawHeaders
        .map((h, i) => (h ? h : `Column ${i + 1}`))
        .filter((h, i, arr) => arr.indexOf(h) === i);

      const rows = jsonData.slice(1).map((row: any[]) => {
        const rowObj: Record<string, any> = {};
        uniqueHeaders.forEach((h, idx) => {
          rowObj[h] = row[idx] !== undefined ? String(row[idx]) : '';
        });
        return rowObj;
      });

      const cols = uniqueHeaders.map(key => ({
        key,
        label: key,
        width: 120,
      }));

      setColumns(cols);
      setExcelData(rows);
      
      console.log(`✅ Excel data processed: ${rows.length} rows, ${cols.length} columns`);
    } catch (err: any) {
      console.error('❌ Error processing Excel data:', err);
      throw new Error('Failed to process Excel file. The file may be corrupted.');
    }
  };

  // Load Firebase Excel data (existing methods remain the same)
  const loadFirebaseExcelDataDirect = async () => {
    try {
      console.log('📥 Loading Excel file directly from Cloud Storage...');
      
      if (!auth.currentUser) {
        throw new Error('User not authenticated. Please log in first.');
      }

      const storage = getStorage();
      const fileRef = ref(storage, `excel-files/${params.fileName}`);
      
      console.log('📁 File reference:', `excel-files/${params.fileName}`);
      setDownloadProgress(25);

      const freshDownloadURL = await getDownloadURL(fileRef);
      console.log('🔗 Fresh download URL obtained');
      setDownloadProgress(50);

      const response = await fetch(freshDownloadURL, {
        method: 'GET',
        headers: {
          'Cache-Control': 'no-cache',
          'Accept': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      setDownloadProgress(75);
      const arrayBuffer = await response.arrayBuffer();
      console.log(`✅ Downloaded ${arrayBuffer.byteLength} bytes`);

      await processExcelData(arrayBuffer);
      setDownloadProgress(100);

    } catch (err: any) {
      console.error('❌ Direct Firebase download error:', err);
      
      if (err.message.includes('400') || err.message.includes('403')) {
        console.log('🔄 Trying alternative download method...');
        await loadFirebaseExcelDataAlternative();
      } else {
        throw err;
      }
    }
  };

  const loadFirebaseExcelDataAlternative = async () => {
    try {
      console.log('📥 Using alternative Firebase download method...');
      
      const storage = getStorage();
      const fileRef = ref(storage, `excel-files/${params.fileName}`);
      
      const blob = await getBlob(fileRef);
      console.log(`✅ Got blob: ${blob.size} bytes`);
      
      const arrayBuffer = await blob.arrayBuffer();
      await processExcelData(arrayBuffer);

    } catch (err: any) {
      console.error('❌ Alternative download error:', err);
      
      console.log('🔄 Trying XMLHttpRequest method...');
      await loadFirebaseExcelDataXHR();
    }
  };

  const loadFirebaseExcelDataXHR = async () => {
    try {
      console.log('📥 Using XMLHttpRequest download method...');
      
      const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        
        xhr.onload = () => {
          if (xhr.status === 200) {
            resolve(xhr.response);
          } else {
            reject(new Error(`XMLHttpRequest failed: ${xhr.status}`));
          }
        };
        
        xhr.onerror = () => reject(new Error('Network error'));
        xhr.responseType = 'arraybuffer';
        
        xhr.open('GET', params.downloadURL, true);
        xhr.setRequestHeader('Cache-Control', 'no-cache');
        xhr.send();
      });

      console.log(`✅ XMLHttpRequest downloaded: ${arrayBuffer.byteLength} bytes`);
      await processExcelData(arrayBuffer);

    } catch (err: any) {
      console.error('❌ XMLHttpRequest download error:', err);
      throw new Error('All download methods failed. Please check your internet connection and try again.');
    }
  };

  const loadFirebaseExcelData = async () => {
    try {
      setLoading(true);
      setError(null);
      setDownloadProgress(0);

      await loadFirebaseExcelDataDirect();

    } catch (err: any) {
      console.error('❌ Error loading Firebase Excel data:', err);
      setError(err.message);
      
      let errorMessage = 'Failed to load Excel file from Cloud Storage.';
      
      if (err.message.includes('400')) {
        errorMessage = 'Invalid request. The file may have been moved or deleted.';
      } else if (err.message.includes('403')) {
        errorMessage = 'Access denied. Please check your permissions.';
      } else if (err.message.includes('404')) {
        errorMessage = 'File not found. The file may have been deleted.';
      } else if (err.message.includes('auth')) {
        errorMessage = 'Authentication required. Please log in and try again.';
      }

      Alert.alert('Download Error', errorMessage, [
        { text: 'Retry', onPress: () => loadFirebaseExcelData() },
        { text: 'Go Back', onPress: () => router.back() }
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Edit functions
  const handleCellEdit = (rowIndex: number, columnKey: string, currentValue: string) => {
    setEditingCell({ rowIndex, columnKey });
    setEditingValue(currentValue);
    setShowEditModal(true);
  };

  const saveCellEdit = () => {
    if (editingCell) {
      const newData = [...excelData];
      newData[editingCell.rowIndex][editingCell.columnKey] = editingValue;
      setExcelData(newData);
      setHasChanges(true);
      setEditingCell(null);
      setEditingValue('');
      setShowEditModal(false);
    }
  };

  const cancelCellEdit = () => {
    setEditingCell(null);
    setEditingValue('');
    setShowEditModal(false);
  };

  const addNewRow = () => {
    const newRow: Record<string, any> = {};
    columns.forEach(col => {
      newRow[col.key] = '';
    });
    setExcelData([...excelData, newRow]);
    setHasChanges(true);
  };

  const deleteRow = (rowIndex: number) => {
    Alert.alert(
      'Delete Row',
      'Are you sure you want to delete this row?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            const newData = excelData.filter((_, index) => index !== rowIndex);
            setExcelData(newData);
            setHasChanges(true);
          },
        },
      ]
    );
  };

  const saveChangesToFirebase = async () => {
    try {
      setLoading(true);
      console.log('💾 Saving changes to Firebase...');

      // Create new workbook with updated data
      const workbook = XLSX.utils.book_new();
      const worksheet = XLSX.utils.json_to_sheet(excelData);
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sheet1');

      // Generate Excel file
      const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });

      // Create blob using XMLHttpRequest pattern
      const tempUri = `${FileSystem.documentDirectory}temp_updated_${params.fileName}`;
      const base64Data = Buffer.from(excelBuffer).toString('base64');
      
      await FileSystem.writeAsStringAsync(tempUri, base64Data, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const blob = await new Promise<Blob>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.onload = () => resolve(xhr.response);
        xhr.onerror = () => reject(new Error('Failed to create blob'));
        xhr.responseType = 'blob';
        xhr.open('GET', tempUri, true);
        xhr.send();
      });

      // Upload to Firebase
      const storage = getStorage();
      let finalFileName = params.fileName;

      // Handle filename change
      if (newFileName !== originalFileName) {
        const sanitizedName = newFileName.trim()
          .replace(/[^a-zA-Z0-9\s_-]/g, '')
          .replace(/\s+/g, '_')
          .substring(0, 50);
        
        finalFileName = `${sanitizedName}.xlsx`;
        
        // Delete old file
        try {
          const oldFileRef = ref(storage, `excel-files/${params.fileName}`);
          await deleteObject(oldFileRef);
        } catch (error) {
          console.log('Old file deletion failed, but continuing...');
        }
      }

      const fileRef = ref(storage, `excel-files/${finalFileName}`);
      await uploadBytes(fileRef, blob);

      // Clean up
      blob.close && blob.close();
      await FileSystem.deleteAsync(tempUri, { idempotent: true });

      setHasChanges(false);
      setIsEditing(false);
      setOriginalFileName(newFileName);

      Alert.alert(
        'Success!',
        `Changes saved to Firebase Storage successfully!${finalFileName !== params.fileName ? `\nFile renamed to: ${finalFileName}` : ''}`,
        [
          { text: 'OK', onPress: () => {
            // Update params if filename changed
            if (finalFileName !== params.fileName) {
              router.setParams({ fileName: finalFileName });
            }
          }}
        ]
      );

    } catch (error) {
      console.error('❌ Error saving changes:', error);
      Alert.alert('Error', 'Failed to save changes to Firebase Storage');
    } finally {
      setLoading(false);
    }
  };

  const discardChanges = () => {
    Alert.alert(
      'Discard Changes',
      'Are you sure you want to discard all changes? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            setIsEditing(false);
            setHasChanges(false);
            setNewFileName(originalFileName);
            loadFirebaseExcelData(); // Reload original data
          },
        },
      ]
    );
  };

  const handleDownload = async () => {
    try {
      Alert.alert(
        'Download File',
        'Download this file to your device for offline access?',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Download',
            onPress: async () => {
              try {
                setLoading(true);
                
                const storage = getStorage();
                const fileRef = ref(storage, `excel-files/${params.fileName}`);
                const blob = await getBlob(fileRef);
                
                const arrayBuffer = await blob.arrayBuffer();
                const base64Data = Buffer.from(arrayBuffer).toString('base64');
                
                const localPath = `${FileSystem.documentDirectory}${params.fileName}`;
                await FileSystem.writeAsStringAsync(localPath, base64Data, {
                  encoding: FileSystem.EncodingType.Base64,
                });
                
                console.log('✅ File saved locally:', localPath);
                
                const isAvailable = await Sharing.isAvailableAsync();
                if (isAvailable) {
                  await Sharing.shareAsync(localPath, {
                    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    dialogTitle: 'Save Excel File',
                    UTI: 'com.microsoft.excel.xlsx',
                  });
                } else {
                  Alert.alert('Success', `File downloaded successfully!`);
                }
              } catch (downloadError) {
                console.error('❌ Download error:', downloadError);
                Alert.alert('Error', 'Failed to download file');
              } finally {
                setLoading(false);
              }
            },
          },
        ]
      );
    } catch (err: any) {
      console.error('❌ Error initiating download:', err);
      Alert.alert('Error', 'Failed to initiate download');
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete File',
      'Are you sure you want to delete this file from Cloud Storage? This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              console.log('🗑️ Deleting file from Cloud Storage...');
              
              const storage = getStorage();
              const fileRef = ref(storage, `excel-files/${params.fileName}`);
              
              await deleteObject(fileRef);
              
              console.log('✅ File deleted from Cloud Storage');
              Alert.alert('Success', 'File deleted from Cloud Storage', [
                { text: 'OK', onPress: () => router.back() }
              ]);
            } catch (err: any) {
              console.error('❌ Error deleting from Firebase:', err);
              Alert.alert('Error', 'Failed to delete file from Cloud Storage');
            }
          },
        },
      ]
    );
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return "0 Bytes";
    const k = 1024;
    const sizes = ["Bytes", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  const formatDate = (dateString: string): string => {
    if (!dateString) return 'Unknown';
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4A90E2" />
          <Text style={styles.loadingText}>
            {downloadProgress > 0 
              ? `Loading... ${downloadProgress}%`
              : 'Loading Excel file from Firebase...'
            }
          </Text>
          {downloadProgress > 0 && (
            <View style={styles.progressBar}>
              <View style={[styles.progressFill, { width: `${downloadProgress}%` }]} />
            </View>
          )}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => {
          if (hasChanges) {
            Alert.alert(
              'Unsaved Changes',
              'You have unsaved changes. What would you like to do?',
              [
                { text: 'Discard', style: 'destructive', onPress: () => router.back() },
                { text: 'Save & Exit', onPress: () => saveChangesToFirebase().then(() => router.back()) },
                { text: 'Cancel', style: 'cancel' }
              ]
            );
          } else {
            router.back();
          }
        }}>
          <View style={styles.backButtonCircle}>
            <Octicons name="arrow-left" size={20} color="#000" />
          </View>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isEditing ? 'Editing' : 'Preview'}
          {hasChanges && ' *'}
        </Text>
        <View style={styles.headerActions}>
          {!isEditing ? (
            <>
              <TouchableOpacity style={styles.actionButton} onPress={() => setIsEditing(true)}>
                <Octicons name="pencil" size={18} color="#4A90E2" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={handleDownload}>
                <Octicons name="download" size={18} color="#4A90E2" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={handleDelete}>
                <Octicons name="trash" size={18} color="#FF6B47" />
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity 
                style={[styles.actionButton, hasChanges && styles.saveButton]} 
                onPress={saveChangesToFirebase}
                disabled={!hasChanges}
              >
                <Octicons name="check" size={18} color={hasChanges ? "#FFF" : "#999"} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.actionButton} onPress={discardChanges}>
                <Octicons name="x" size={18} color="#FF6B47" />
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
        {/* File Info Card */}
        <View style={styles.section}>
          <View style={styles.fileCard}>
            <View style={styles.fileIcon}>
              <Octicons name="cloud" size={32} color="#FFFFFF" />
            </View>
            {editingFileName ? (
              <TextInput
                style={styles.fileNameInput}
                value={newFileName}
                onChangeText={(text) => {
                  setNewFileName(text);
                  setHasChanges(true);
                }}
                onBlur={() => setEditingFileName(false)}
                onSubmitEditing={() => setEditingFileName(false)}
                autoFocus
                selectTextOnFocus
                placeholder="Enter file name"
                placeholderTextColor="#999"
              />
            ) : (
              <TouchableOpacity 
                onPress={() => isEditing && setEditingFileName(true)}
                disabled={!isEditing}
              >
                <Text style={styles.fileName}>{newFileName}</Text>
                {isEditing && <Text style={styles.editHint}>(Tap to edit)</Text>}
              </TouchableOpacity>
            )}
            <Text style={styles.fileSubtitle}>Cloud Storage</Text>
            <View style={styles.fileBadge}>
              <Text style={styles.fileBadgeText}>Excel File (.xlsx)</Text>
            </View>
          </View>
        </View>

        {/* Statistics */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>File Statistics</Text>
            {isEditing && (
              <TouchableOpacity style={styles.addRowButton} onPress={addNewRow}>
                <Octicons name="plus" size={16} color="#4A90E2" />
                <Text style={styles.addRowText}>Add Row</Text>
              </TouchableOpacity>
            )}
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

        {/* Data Preview/Editor */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {isEditing ? 'Edit Data' : 'Data Preview'}
            </Text>
          </View>
          {!!error ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyStateIcon}>⚠️</Text>
              <Text style={styles.emptyStateText}>Error Loading File</Text>
              <Text style={styles.emptyStateSubtext}>{error}</Text>
              <TouchableOpacity style={styles.retryButton} onPress={loadFirebaseExcelData}>
                <Octicons name="sync" size={16} color="#FFFFFF" />
                <Text style={styles.retryButtonText}>Retry Download</Text>
              </TouchableOpacity>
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
                    {isEditing && <View style={[styles.tableCell, styles.headerCell, { width: 50 }]} />}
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
                  {paddedData.slice(0, 20).map((row, rowIndex) => (
                    <View
                      key={rowIndex}
                      style={[
                        styles.tableRow,
                        rowIndex % 2 === 1 && styles.alternateRow,
                      ]}
                    >
                      {isEditing && (
                        <View style={[styles.tableCell, { width: 50 }]}>
                          <TouchableOpacity 
                            style={styles.deleteRowButton}
                            onPress={() => deleteRow(rowIndex)}
                          >
                            <Octicons name="trash" size={14} color="#FF6B47" />
                          </TouchableOpacity>
                        </View>
                      )}
                      {updatedColumns.map((col, cellIndex) => (
                        <TouchableOpacity
                          key={cellIndex}
                          style={[styles.tableCell, { width: col.width }]}
                          onPress={() => isEditing && handleCellEdit(rowIndex, col.key, row[col.key] || '')}
                          disabled={!isEditing}
                        >
                          <Text style={[styles.cellText, isEditing && styles.editableCellText]} numberOfLines={2}>
                            {typeof row[col.key] === 'undefined' ? '' : row[col.key]}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  ))}
                  {paddedData.length > 20 && (
                    <View style={styles.moreRowsIndicator}>
                      <Text style={styles.moreRowsText}>
                        + {paddedData.length - 20} more rows...
                      </Text>
                    </View>
                  )}
                </View>
              </ScrollView>
            </View>
          )}
        </View>

        {/* File Details */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>File Details</Text>
          </View>
          
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>☁️</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Storage Location</Text>
                  <Text style={styles.infoValue}>Cloud Storage</Text>
                </View>
              </View>
            </View>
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
                <Text style={styles.infoIcon}>📏</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>File Size</Text>
                  <Text style={styles.infoValue}>{formatFileSize(fileStats.size)}</Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoLeft}>
                <Text style={styles.infoIcon}>📅</Text>
                <View style={styles.infoContent}>
                  <Text style={styles.infoLabel}>Created</Text>
                  <Text style={styles.infoValue}>{formatDate(fileStats.created)}</Text>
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
              <Text style={styles.editModalTitle}>Edit Cell</Text>
              <TouchableOpacity onPress={cancelCellEdit}>
                <Octicons name="x" size={20} color="#666" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.editModalInput}
              value={editingValue}
              onChangeText={setEditingValue}
              placeholder="Enter value"
              multiline
              autoFocus
            />
            <View style={styles.editModalActions}>
              <TouchableOpacity style={styles.editModalCancel} onPress={cancelCellEdit}>
                <Text style={styles.editModalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.editModalSave} onPress={saveCellEdit}>
                <Text style={styles.editModalSaveText}>Save</Text>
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
    backgroundColor: '#FFFFFF',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    fontFamily: 'IBM-Regular',
  },
  progressBar: {
    width: '80%',
    height: 4,
    backgroundColor: '#E5E5E5',
    borderRadius: 2,
    marginTop: 16,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#4A90E2',
    borderRadius: 2,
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
    fontFamily: 'IBM-Bold',
    color: '#000',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
    width: 130,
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
  saveButton: {
    backgroundColor: '#4A90E2',
    borderColor: '#4A90E2',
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
    backgroundColor: '#4A90E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  fileName: {
    fontSize: 24,
    fontFamily: 'IBM-Bold',
    color: '#000',
    marginBottom: 4,
    textAlign: 'center',
  },
  fileNameInput: {
    fontSize: 24,
    fontFamily: 'IBM-Bold',
    color: '#000',
    textAlign: 'center',
    borderBottomWidth: 2,
    borderBottomColor: '#4A90E2',
    paddingVertical: 4,
    marginBottom: 8,
    minWidth: 200,
  },
  editHint: {
    fontSize: 12,
    fontFamily: 'IBM-Regular',
    color: '#4A90E2',
    textAlign: 'center',
    marginBottom: 8,
  },
  fileSubtitle: {
    fontSize: 16,
    fontFamily: 'IBM-Regular',
    color: '#666',
    marginBottom: 12,
    textAlign: 'center',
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
    fontFamily: 'IBM-Regular',
    color: '#000',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: 'IBM-Bold',
    color: '#000',
  },
  addRowButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F9FF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 15,
    gap: 4,
  },
  addRowText: {
    fontSize: 12,
    fontFamily: 'IBM-Medium',
    color: '#4A90E2',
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
    fontFamily: 'IBM-Bold',
    color: '#4A90E2',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontFamily: 'IBM-Regular',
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
    maxHeight: 500,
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
    fontFamily: 'IBM-Bold',
    textAlign: 'center',
  },
  cellText: {
    fontSize: 14,
    fontFamily: 'IBM-Regular',
    lineHeight: 18,
    color: '#333',
  },
  editableCellText: {
    backgroundColor: '#F8F9FA',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  deleteRowButton: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreRowsIndicator: {
    padding: 16,
    backgroundColor: '#F8F9FA',
    alignItems: 'center',
  },
  moreRowsText: {
    fontSize: 14,
    fontFamily: 'IBM-Regular',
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
    fontFamily: 'IBM-Bold',
    color: '#000',
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyStateSubtext: {
    fontSize: 14,
    fontFamily: 'IBM-Regular',
    color: '#666',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#4A90E2',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    gap: 8,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontFamily: 'IBM-Bold',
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
    fontFamily: 'IBM-Regular',
    color: '#666',
    marginBottom: 2,
  },
  infoValue: {
    fontSize: 16,
    fontFamily: 'IBM-Medium',
    color: '#000',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  editModal: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxWidth: 400,
  },
  editModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  editModalTitle: {
    fontSize: 18,
    fontFamily: 'IBM-Bold',
    color: '#000',
  },
  editModalInput: {
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    padding: 12,
    fontSize: 16,
    fontFamily: 'IBM-Regular',
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 20,
  },
  editModalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  editModalCancel: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#F5F5F5',
  },
  editModalCancelText: {
    fontSize: 16,
    fontFamily: 'IBM-Medium',
    color: '#666',
  },
  editModalSave: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: '#4A90E2',
  },
  editModalSaveText: {
    fontSize: 16,
    fontFamily: 'IBM-Medium',
    color: '#FFFFFF',
  },
});