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
  apiKey: "AIzaSyBnrRYdUDDlb2tKddtcWeMa9flXPy0qlcA",
  authDomain: "syllo-b0f0b.firebaseapp.com",
  projectId: "syllo-b0f0b",
  storageBucket: "syllo-b0f0b.firebasestorage.app",
  messagingSenderId: "898882178615",
  appId: "1:898882178615:web:abaaf65056b18a8c9b39b2",
  measurementId: "G-CV0N2LVF5S"
};

// Initialize app
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];

// Initialize Auth with AsyncStorage persistence
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage),
});

const db = getFirestore(app);

export { auth, db };
