// screens/ImageViewer.tsx
import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  Alert,
  ActivityIndicator,
  Dimensions,
  ScrollView,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as FileSystem from "expo-file-system";
import * as MediaLibrary from "expo-media-library";
import * as Sharing from "expo-sharing";

const { width: screenWidth, height: screenHeight } = Dimensions.get("window");

interface ImageViewerParams {
  imageUrl: string;
  title?: string;
  studentName?: string;
  subject?: string;
  rollNumber?: string;
  marks?: string;
  teacherName?: string;
}

export default function ImageViewer() {
  const params = useLocalSearchParams<ImageViewerParams>();
  const { 
    imageUrl, 
    title, 
    studentName, 
    subject, 
    rollNumber,
    marks,
    teacherName 
  } = params;

  const [loading, setLoading] = useState(true);
  const [imageError, setImageError] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);

  const handleImageLoad = () => {
    setLoading(false);
    setImageError(false);
  };
  const handleImageError = () => {
    setLoading(false);
    setImageError(true);
  };

  const downloadImage = async () => {
    try {
      setDownloading(true);
      
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Please grant storage permission to download the image.');
        return;
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${studentName || 'student'}_${subject || 'assignment'}_${timestamp}.jpg`;
      const fileUri = `${FileSystem.documentDirectory}${filename}`;

      const downloadResult = await FileSystem.downloadAsync(imageUrl, fileUri);
      
      if (downloadResult.status === 200) {
        const asset = await MediaLibrary.createAssetAsync(downloadResult.uri);
        await MediaLibrary.createAlbumAsync('Assignment Scanner', asset, false);
        
        Alert.alert(
          '✅ Download Complete',
          `Image saved to your photo gallery as "${filename}"`,
          [{ text: 'OK' }]
        );
      } else {
        throw new Error('Download failed');
      }
    } catch (error) {
      console.error('Download error:', error);
      Alert.alert('Download Failed', 'Unable to download the image. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  const shareImage = async () => {
    try {
      setSharing(true);
      
      const filename = `${studentName || 'student'}_${subject || 'assignment'}.jpg`;
      const fileUri = `${FileSystem.cacheDirectory}${filename}`;
      
      const downloadResult = await FileSystem.downloadAsync(imageUrl, fileUri);
      
      if (downloadResult.status === 200) {
        await Sharing.shareAsync(downloadResult.uri, {
          mimeType: 'image/jpeg',
          dialogTitle: title || 'Assignment Image',
        });
      } else {
        throw new Error('Failed to prepare image for sharing');
      }
    } catch (error) {
      console.error('Share error:', error);
      Alert.alert('Share Failed', 'Unable to share the image. Please try again.');
    } finally {
      setSharing(false);
    }
  };

  if (!imageUrl) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.errorContainer}>
          <Octicons name="image" size={64} color="#CCC" />
          <Text style={styles.errorText}>No image URL provided</Text>
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000" />
      
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerButton} onPress={() => router.back()}>
          <Octicons name="chevron-left" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        
        <View style={styles.headerTitle}>
          <Text style={styles.titleText} numberOfLines={1}>
            {title || 'Assignment Image'}
          </Text>
          {studentName && (
            <Text style={styles.subtitleText} numberOfLines={1}>
              {studentName} • {subject}
            </Text>
          )}
        </View>
        
        <View style={styles.headerActions}>
          <TouchableOpacity 
            style={styles.headerButton} 
            onPress={shareImage}
            disabled={sharing}
          >
            {sharing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Octicons name="share" size={20} color="#FFFFFF" />
            )}
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.headerButton} 
            onPress={downloadImage}
            disabled={downloading}
          >
            {downloading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Octicons name="download" size={20} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Image Container */}
      <View style={styles.imageContainer}>
        {loading && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.loadingText}>Loading image...</Text>
          </View>
        )}

        {imageError ? (
          <View style={styles.errorContainer}>
            <Octicons name="alert" size={64} color="#FF6B6B" />
            <Text style={styles.errorText}>Failed to load image</Text>
            <Text style={styles.errorSubtext}>Check your internet connection</Text>
            <TouchableOpacity 
              style={styles.retryButton} 
              onPress={() => {
                setImageError(false);
                setLoading(true);
              }}
            >
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <ScrollView
            style={styles.scrollContainer}
            contentContainerStyle={styles.scrollContent}
            maximumZoomScale={3}
            minimumZoomScale={1}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
          >
            <Image
              source={{ uri: imageUrl }}
              style={styles.image}
              contentFit="contain"
              onLoad={handleImageLoad}
              onError={handleImageError}
              placeholder={null}
              transition={300}
            />
          </ScrollView>
        )}
      </View>

      {/* Details Panel */}
      {(studentName || rollNumber || marks || teacherName) && (
        <View style={styles.detailsPanel}>
          <View style={styles.detailsHeader}>
            <Octicons name="info" size={16} color="#666" />
            <Text style={styles.detailsHeaderText}>Submission Details</Text>
          </View>
          
          <View style={styles.detailsContent}>
            {studentName && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Student:</Text>
                <Text style={styles.detailValue}>{studentName}</Text>
              </View>
            )}
            
            {rollNumber && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Roll No:</Text>
                <Text style={styles.detailValue}>{rollNumber}</Text>
              </View>
            )}
            
            {subject && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Subject:</Text>
                <Text style={styles.detailValue}>{subject}</Text>
              </View>
            )}
            
            {marks && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Marks:</Text>
                <Text style={styles.detailValue}>{marks}</Text>
              </View>
            )}
            
            {teacherName && (
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Teacher:</Text>
                <Text style={styles.detailValue}>{teacherName}</Text>
              </View>
            )}
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  
  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
  },
  headerButton: {
    padding: 8,
  },
  headerTitle: {
    flex: 1,
    marginHorizontal: 16,
  },
  titleText: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
  },
  subtitleText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#CCCCCC",
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    gap: 8,
  },

  // Image Container
  imageContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  image: {
    width: screenWidth,
    height: screenHeight * 0.6,
  },

  // Loading
  loadingContainer: {
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#FFFFFF",
    marginTop: 12,
  },

  // Error
  errorContainer: {
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  errorText: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#FFFFFF",
    marginTop: 16,
    textAlign: "center",
  },
  errorSubtext: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#CCCCCC",
    marginTop: 8,
    textAlign: "center",
  },
  retryButton: {
    backgroundColor: "#4A90E2",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 20,
  },
  retryButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },
  backButton: {
    backgroundColor: "#666666",
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 20,
  },
  backButtonText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },

  // Details Panel
  detailsPanel: {
    backgroundColor: "#1A1A1A",
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    maxHeight: 200,
  },
  detailsHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    gap: 8,
  },
  detailsHeaderText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  detailsContent: {
    gap: 8,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  detailLabel: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#999",
    flex: 1,
  },
  detailValue: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
    flex: 2,
    textAlign: "right",
  },
});
