import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  Dimensions,
  Animated,
} from "react-native";
import { CameraView, CameraType, useCameraPermissions } from "expo-camera";
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { Octicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { InfoModal } from "../../components/modal";

const { width, height } = Dimensions.get('window');

interface FoodCameraScreenProps {
  navigation?: any;
}

export default function FoodCameraScreen({ navigation }: FoodCameraScreenProps) {
  const [showInfo, setShowInfo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [imageCapturing, setImageCapturing] = useState(false);
  const [cameraType, setCameraType] = useState<CameraType>('back');
  const [flashMode, setFlashMode] = useState<'off' | 'on'>('off');
  const [capturedPhotoUri, setCapturedPhotoUri] = useState<string | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const fontsLoaded = useLoadFonts();
  const cameraRef = useRef<CameraView>(null);
  const {teachercode,teacherId} = useLocalSearchParams();
  // Animation values
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const captureAnim = useRef(new Animated.Value(1)).current;

  // Check permissions on component mount
  useEffect(() => {
    setLoading(false);
  }, [permission]);

  // Pulse animation for capture button
  useEffect(() => {
    let pulseAnimation: Animated.CompositeAnimation;
    
    if (permission?.granted && !imageCapturing) {
      pulseAnimation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.05,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
          }),
        ])
      );
      pulseAnimation.start();
    }
    
    return () => {
      if (pulseAnimation) {
        pulseAnimation.stop();
      }
    };
  }, [pulseAnim, permission?.granted, imageCapturing]);

  // Helper function to copy image to persistent storage
  const copyImageToPersistentStorage = async (sourceUri: string): Promise<string> => {
    try {
      const timestamp = Date.now();
      const fileName = `food_photo_${timestamp}.jpg`;
      const destinationUri = `${FileSystem.documentDirectory}${fileName}`;
      
      console.log('Copying image from:', sourceUri);
      console.log('Copying image to:', destinationUri);
      
      await FileSystem.copyAsync({
        from: sourceUri,
        to: destinationUri,
      });
      
      // Verify the file exists
      const fileInfo = await FileSystem.getInfoAsync(destinationUri);
      if (fileInfo.exists) {
        console.log('Image copied successfully:', destinationUri);
        return destinationUri;
      } else {
        throw new Error('Failed to verify copied file');
      }
    } catch (error) {
      console.error('Error copying image:', error);
      throw error;
    }
  };

  const handleCaptureImage = async () => {
    if (!cameraRef.current || imageCapturing) return;
    
    setImageCapturing(true);
    
    // Capture animation
    Animated.sequence([
      Animated.timing(captureAnim, {
        toValue: 0.9,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.timing(captureAnim, {
        toValue: 1,
        duration: 100,
        useNativeDriver: true,
      }),
    ]).start();

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.85,
        skipProcessing: false,
        exif: false,
      });
      
      console.log('Photo taken:', photo.uri);
      
      // Copy image to persistent storage
      const persistentUri = await copyImageToPersistentStorage(photo.uri);
      setCapturedPhotoUri(persistentUri);
      
      console.log(teachercode);
      // Navigate to ImagePreview with persistent URI
      setTimeout(() => {
        setImageCapturing(false);
        router.push({
          pathname: '/screens/preview',
          params: {
            imageUri: persistentUri,
            fromCamera: 'true',
            teachercode
          }
        });
      }, 300);
      
      
    } catch (error) {
      console.error('Failed to capture or save photo:', error);
      setImageCapturing(false);
      Alert.alert('Error', 'Failed to capture photo. Please try again.');
    }
  };

  const handleClose = () => {
    router.back();
  };

  const handleGallerySelect = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      
      if (status !== 'granted') {
        Alert.alert('Permission Required', 'Sorry, we need camera roll permissions to select images.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]) {
        console.log('Image selected from gallery:', result.assets[0].uri);
        
        try {
          // Copy gallery image to persistent storage
          const persistentUri = await copyImageToPersistentStorage(result.assets[0].uri);
          
          // Navigate to ImagePreview with persistent URI
          router.push({
            pathname: '/screens/preview',
            params: {
              imageUri: persistentUri,
              fromCamera: 'false',
              teachercode,
              teacherId
            }
          });
        } catch (error) {
          console.error('Failed to copy gallery image:', error);
          Alert.alert('Error', 'Failed to process selected image. Please try again.');
        }
      }
    } catch (error) {
      console.error('Gallery selection error:', error);
      Alert.alert('Error', 'Failed to open gallery');
    }
  };

  const handleInfoModalClose = () => {
    setShowInfo(false);
    setCapturedPhotoUri(null);
  };

  const handleViewPhoto = () => {
    if (capturedPhotoUri) {
      console.log('Viewing photo:', capturedPhotoUri);
      
      router.push({
        pathname: '/screens/preview',
        params: {
          imageUri: capturedPhotoUri,
          fromCamera: 'true',
        }
      });
    }
    handleInfoModalClose();
  };

  // Loading state
  if (!fontsLoaded || loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text style={styles.loadingText}>Loading Camera...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Permission states
  if (!permission) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <Text style={styles.loadingText}>Loading permissions...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        <View style={styles.permissionContainer}>
          <Octicons name="device-camera" size={48} color="#FFFFFF" style={{ marginBottom: 20 }} />
          <Text style={styles.permissionText}>
            Camera permission is required to take photos
          </Text>
          <TouchableOpacity 
            style={styles.permissionButton}
            onPress={requestPermission}
          >
            <Octicons name="check" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.permissionButtonText}>Grant Permission</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            style={[styles.permissionButton, { backgroundColor: '#666' }]}
            onPress={handleClose}
          >
            <Octicons name="arrow-left" size={16} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.permissionButtonText}>Go Back</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#000000" />

      {/* Camera View */}
      <View style={styles.cameraContainer}>
        <CameraView
          ref={cameraRef}
          style={styles.camera}
          facing={cameraType}
          flash={flashMode}
          autofocus="on"
        >
          
          {/* Clean Camera Area */}
          {imageCapturing && <View style={styles.captureFlash} />}

          {/* Bottom Controls */}
          <View style={styles.bottomControls}>
            <View style={styles.controlsRow}>
              {/* Gallery Button */}
              <TouchableOpacity 
                style={styles.galleryButton}
                onPress={handleGallerySelect}
                activeOpacity={0.7}
              >
                <Octicons name="image" size={24} color="#FFFFFF" />
              </TouchableOpacity>

              {/* Main Capture Button */}
              <TouchableOpacity 
                style={styles.captureButton} 
                onPress={handleCaptureImage}
                disabled={imageCapturing}
                activeOpacity={0.8}
              >
                <Animated.View 
                  style={[
                    styles.captureButtonInner,
                    { 
                      transform: [
                        { 
                          scale: imageCapturing ? captureAnim : pulseAnim 
                        }
                      ],
                      opacity: imageCapturing ? 0.7 : 1
                    }
                  ]}
                >
                  <View style={styles.captureButtonCenter}>
                    {imageCapturing && (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    )}
                  </View>
                </Animated.View>
              </TouchableOpacity>

              {/* Camera Flip Button */}
              <TouchableOpacity 
                style={styles.flipButton}
                onPress={() => setCameraType(cameraType === 'back' ? 'front' : 'back')}
                activeOpacity={0.7}
              >
                <Octicons name="sync" size={24} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* Instruction Text */}
            <Text style={styles.instructionText}>
              Tap to capture or select from gallery
            </Text>
          </View>
        </CameraView>
      </View>
{/* 
      <InfoModal
        visible={showInfo}
        onClose={handleInfoModalClose}
        title="Photo Selected!"
        message="Your food photo has been selected successfully."
        buttonText="View Photo"
        onButtonPress={handleViewPhoto}
      /> */}
    </SafeAreaView>
  );
}

// Styles (keeping the same styles from before)
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000000",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#FFFFFF",
  },
  permissionContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#000000",
    paddingHorizontal: 40,
  },
  permissionText: {
    fontSize: 18,
    fontFamily: "IBM-Regular",
    color: "#FFFFFF",
    textAlign: "center",
    marginBottom: 30,
    lineHeight: 24,
  },
  permissionButton: {
    backgroundColor: "#333333",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "IBM-Regular",
  },
  cameraContainer: {
    flex: 1,
  },
  camera: {
    flex: 1,
  },
  topControls: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingTop: 15,
    paddingBottom: 15,
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  topLeft: {
    flex: 1,
  },
  closeButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  captureFlash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#FFFFFF",
    opacity: 0.8,
    pointerEvents: "none",
  },
  bottomControls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 40,
    paddingBottom: 120,
    alignItems: "center",
    zIndex: 10,
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    marginBottom: 15,
  },
  galleryButton: {
    width: 56,
    height: 56,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  flipButton: {
    width: 56,
    height: 56,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    borderRadius: 28,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
  },
  captureButton: {
    width: 80,
    height: 80,
    justifyContent: "center",
    alignItems: "center",
  },
  captureButtonInner: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 3,
    borderColor: "#FFFFFF",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 10,
  },
  captureButtonCenter: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#FF6B6B",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#FF6B6B",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 5,
  },
  instructionText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "rgba(255, 255, 255, 0.8)",
    textAlign: "center",
    backgroundColor: "rgba(0, 0, 0, 0.3)",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
});
