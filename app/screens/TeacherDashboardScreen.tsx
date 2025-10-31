// screens/TeacherDashboardScreen.tsx
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  SafeAreaView,
  FlatList,
  Dimensions,
  RefreshControl,
} from 'react-native';
import { Octicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/useAuth';
import { 
  collection, 
  query, 
  orderBy, 
  onSnapshot, 
  doc,
  getDoc,
  deleteDoc 
} from 'firebase/firestore';
import { 
  getStorage, 
  ref, 
  listAll, 
  getDownloadURL, 
  deleteObject 
} from 'firebase/storage';
import { db } from '../../db/firebase';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const { width } = Dimensions.get('window');

interface SubmissionData {
  id: string;
  studentName: string;
  rollNumber: string;
  subject: string;
  marks: number;
  totalMarks: number;
  percentage: number;
  documentType: string;
  submittedAt: Date;
  excelFileUrl?: string;
  imageUrl?: string;
}

interface ExcelFileData {
  name: string;
  downloadURL: string;
  size: number;
  timeCreated: string;
  fullPath: string;
}

export default function TeacherDashboardScreen() {
  const { teacherProfile, logoutTeacher } = useAuth();
  const [submissions, setSubmissions] = useState<SubmissionData[]>([]);
  const [excelFiles, setExcelFiles] = useState<ExcelFileData[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'submissions' | 'files'>('submissions');

  useEffect(() => {
    if (teacherProfile?.teacherCode) {
      loadTeacherData();
    }
  }, [teacherProfile?.teacherCode]);

  const loadTeacherData = async () => {
    if (!teacherProfile?.teacherCode) return;

    try {
      setLoading(true);
      await Promise.all([
        loadSubmissions(),
        loadExcelFiles(),
      ]);
    } catch (error) {
      console.error('Error loading teacher data:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadSubmissions = async () => {
    if (!teacherProfile?.teacherCode) return;

    try {
      const submissionsRef = collection(db, `teacher-submissions/${teacherProfile.teacherCode}/submissions`);
      const q = query(submissionsRef, orderBy('submittedAt', 'desc'));

      const unsubscribe = onSnapshot(q, (snapshot) => {
        const submissionsData = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data(),
          submittedAt: doc.data().submittedAt?.toDate() || new Date(),
        })) as SubmissionData[];

        setSubmissions(submissionsData);
      });

      return unsubscribe;
    } catch (error) {
      console.error('Error loading submissions:', error);
    }
  };

  const loadExcelFiles = async () => {
    if (!teacherProfile?.teacherCode) return;

    try {
      const storage = getStorage();
      const excelFilesRef = ref(storage, `teacher-files/${teacherProfile.teacherCode}/excel-files/`);

      const listResult = await listAll(excelFilesRef);
      const fileDetails: ExcelFileData[] = [];

      for (const itemRef of listResult.items) {
        if (itemRef.name.endsWith('.xlsx')) {
          try {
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
          } catch (error) {
            console.error(`Error getting file info for ${itemRef.name}:`, error);
          }
        }
      }

      fileDetails.sort((a, b) => 
        new Date(b.timeCreated).getTime() - new Date(a.timeCreated).getTime()
      );

      setExcelFiles(fileDetails);
    } catch (error) {
      console.error('Error loading Excel files:', error);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadTeacherData();
    setRefreshing(false);
  };

  const downloadExcelFile = async (file: ExcelFileData) => {
    try {
      Alert.alert(
        'Download Excel File',
        `Download ${file.name}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Download',
            onPress: async () => {
              try {
                const fileUri = FileSystem.documentDirectory + file.name;
                const downloadResult = await FileSystem.downloadAsync(file.downloadURL, fileUri);
                
                if (downloadResult.status === 200) {
                  await Sharing.shareAsync(downloadResult.uri);
                } else {
                  throw new Error('Download failed');
                }
              } catch (error) {
                Alert.alert('Error', 'Failed to download file');
              }
            }
          }
        ]
      );
    } catch (error) {
      console.error('Download error:', error);
      Alert.alert('Error', 'Failed to download file');
    }
  };

  const deleteSubmission = async (submission: SubmissionData) => {
    Alert.alert(
      'Delete Submission',
      `Delete submission from ${submission.studentName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteDoc(doc(db, `teacher-submissions/${teacherProfile?.teacherCode}/submissions`, submission.id));
              Alert.alert('Success', 'Submission deleted successfully');
            } catch (error) {
              Alert.alert('Error', 'Failed to delete submission');
            }
          }
        }
      ]
    );
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (date: Date): string => {
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderSubmissionItem = ({ item }: { item: SubmissionData }) => (
    <TouchableOpacity
      style={styles.submissionCard}
      onLongPress={() => deleteSubmission(item)}
      activeOpacity={0.7}
    >
      <View style={styles.submissionHeader}>
        <View style={styles.submissionTypeIcon}>
          <Octicons 
            name={item.documentType === 'practical_record' ? 'book' : 'file-text'} 
            size={20} 
            color="#00B386" 
          />
        </View>
        <View style={styles.submissionInfo}>
          <Text style={styles.studentName}>{item.studentName}</Text>
          <Text style={styles.submissionMeta}>
            {item.rollNumber && `${item.rollNumber} • `}{item.subject}
          </Text>
        </View>
        <Text style={styles.submissionDate}>{formatDate(item.submittedAt)}</Text>
      </View>
      
      <View style={styles.submissionDetails}>
        <View style={styles.marksContainer}>
          <Text style={styles.marksText}>
            {item.marks}/{item.totalMarks} ({item.percentage.toFixed(1)}%)
          </Text>
          <Text style={styles.documentTypeText}>
            {item.documentType === 'practical_record' ? 'Practical Record' : 'Answer Sheet'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );

  const renderExcelFileItem = ({ item }: { item: ExcelFileData }) => (
    <TouchableOpacity
      style={styles.fileCard}
      onPress={() => downloadExcelFile(item)}
      activeOpacity={0.7}
    >
      <View style={styles.fileIconContainer}>
        <Octicons name="file-excel" size={24} color="#00B386" />
      </View>
      <View style={styles.fileDetails}>
        <Text style={styles.fileName} numberOfLines={2}>
          {item.name.replace('.xlsx', '')}
        </Text>
        <Text style={styles.fileMeta}>
          {formatFileSize(item.size)} • {formatDate(new Date(item.timeCreated))}
        </Text>
      </View>
      <TouchableOpacity style={styles.downloadButton}>
        <Octicons name="download" size={20} color="#666" />
      </TouchableOpacity>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Teacher Dashboard</Text>
          <Text style={styles.headerSubtitle}>
            {teacherProfile?.name} • {teacherProfile?.teacherCode}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={logoutTeacher}
          activeOpacity={0.7}
        >
          <Octicons name="sign-out" size={20} color="#FF4444" />
        </TouchableOpacity>
      </View>

      {/* Tab Navigation */}
      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[
            styles.tabButton,
            activeTab === 'submissions' && styles.activeTabButton
          ]}
          onPress={() => setActiveTab('submissions')}
        >
          <Text style={[
            styles.tabButtonText,
            activeTab === 'submissions' && styles.activeTabButtonText
          ]}>
            Submissions ({submissions.length})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tabButton,
            activeTab === 'files' && styles.activeTabButton
          ]}
          onPress={() => setActiveTab('files')}
        >
          <Text style={[
            styles.tabButtonText,
            activeTab === 'files' && styles.activeTabButtonText
          ]}>
            Excel Files ({excelFiles.length})
          </Text>
        </TouchableOpacity>
      </View>

      {/* Content */}
      <View style={styles.content}>
        {activeTab === 'submissions' ? (
          <FlatList
            data={submissions}
            renderItem={renderSubmissionItem}
            keyExtractor={(item) => item.id}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                colors={['#00B386']}
              />
            }
            contentContainerStyle={styles.listContainer}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Octicons name="inbox" size={48} color="#CCC" />
                <Text style={styles.emptyTitle}>No Submissions Yet</Text>
                <Text style={styles.emptyText}>
                  Student submissions will appear here
                </Text>
              </View>
            }
          />
        ) : (
          <FlatList
            data={excelFiles}
            renderItem={renderExcelFileItem}
            keyExtractor={(item) => item.fullPath}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                colors={['#00B386']}
              />
            }
            contentContainerStyle={styles.listContainer}
            showsVerticalScrollIndicator={false}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Octicons name="file-excel" size={48} color="#CCC" />
                <Text style={styles.emptyTitle}>No Excel Files</Text>
                <Text style={styles.emptyText}>
                  Generated Excel files will appear here
                </Text>
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FDF2F2',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontFamily: 'IBM-Bold',
    color: '#000',
  },
  headerSubtitle: {
    fontSize: 14,
    fontFamily: 'IBM-Regular',
    color: '#666',
    marginTop: 2,
  },
  logoutButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 20,
    backgroundColor: '#FFF5F5',
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  tabButton: {
    flex: 1,
    paddingVertical: 15,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  activeTabButton: {
    borderBottomColor: '#00B386',
  },
  tabButtonText: {
    fontSize: 16,
    fontFamily: 'IBM-Medium',
    color: '#666',
  },
  activeTabButtonText: {
    color: '#00B386',
  },
  content: {
    flex: 1,
  },
  listContainer: {
    padding: 20,
  },
  submissionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  submissionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  submissionTypeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#E8F8F5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  submissionInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 16,
    fontFamily: 'IBM-Medium',
    color: '#000',
  },
  submissionMeta: {
    fontSize: 14,
    fontFamily: 'IBM-Regular',
    color: '#666',
    marginTop: 2,
  },
  submissionDate: {
    fontSize: 12,
    fontFamily: 'IBM-Regular',
    color: '#999',
  },
  submissionDetails: {
    borderTopWidth: 1,
    borderTopColor: '#F0F0F0',
    paddingTop: 12,
  },
  marksContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  marksText: {
    fontSize: 16,
    fontFamily: 'IBM-Bold',
    color: '#00B386',
  },
  documentTypeText: {
    fontSize: 12,
    fontFamily: 'IBM-Regular',
    color: '#666',
    textTransform: 'uppercase',
  },
  fileCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  fileIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#E8F8F5',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  fileDetails: {
    flex: 1,
  },
  fileName: {
    fontSize: 16,
    fontFamily: 'IBM-Medium',
    color: '#000',
    marginBottom: 4,
  },
  fileMeta: {
    fontSize: 14,
    fontFamily: 'IBM-Regular',
    color: '#666',
  },
  downloadButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: 'IBM-Bold',
    color: '#333',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    fontFamily: 'IBM-Regular',
    color: '#666',
    textAlign: 'center',
  },
});
