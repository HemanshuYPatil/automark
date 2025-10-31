// db/firebase.ts
import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  initializeAuth,
  getReactNativePersistence,
} from "firebase/auth";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyClXyfvLKs1aEkZIKk5UKoVuSPUjIxx4sw",
  authDomain: "chatbuddy-9d4f4.firebaseapp.com",
  databaseURL: "https://chatbuddy-9d4f4-default-rtdb.firebaseio.com",
  projectId: "chatbuddy-9d4f4",
  storageBucket: "chatbuddy-9d4f4.appspot.com",
  messagingSenderId: "1034615009491",
  appId: "1:1034615009491:web:2c5d1170c63daf2e0a2426",
  measurementId: "G-1KVJEYFK0M",
};

// Initialize app
const app =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

// Initialize Auth with AsyncStorage persistence
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});

const db = getFirestore(app);

export { auth, db };
