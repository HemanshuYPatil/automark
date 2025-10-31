// hooks/useAuth.ts (Enhanced with Paper Generation Permissions)
import { useState, useEffect, createContext, useContext } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  User
} from 'firebase/auth';
import { 
  doc, 
  setDoc, 
  getDoc, 
  collection, 
  query, 
  where, 
  getDocs 
} from 'firebase/firestore';
import { auth, db } from '../db/firebase';

interface UserProfile {
  uid: string;
  email: string;
  fullName?: string;
  name?: string;
  subject?: string;
  department?: string;
  teacherCode?: string;
  userType: 'student' | 'teacher';
  createdAt: Date;
  canCreatePapers?: boolean;
  canViewPapers?: boolean;
}

interface AuthContextType {
  user: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, profile: Partial<UserProfile>) => Promise<void>;
  logout: () => Promise<void>;
  isTeacher: boolean;
  isStudent: boolean;
  canCreatePapers: boolean;
  canViewPapers: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        await loadUserProfile(user);
      } else {
        setUserProfile(null);
      }
      setUser(user);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const loadUserProfile = async (user: User) => {
    try {
      // First, check if user is a teacher
      const teachersRef = collection(db, 'teachers');
      const teacherQuery = query(teachersRef, where('uid', '==', user.uid));
      const teacherSnapshot = await getDocs(teacherQuery);
      
      if (!teacherSnapshot.empty) {
        const teacherData = teacherSnapshot.docs[0].data();
        setUserProfile({
          uid: user.uid,
          email: teacherData.email,
          name: teacherData.name,
          subject: teacherData.subject,
          department: teacherData.department,
          teacherCode: teacherData.teacherCode,
          userType: 'teacher',
          createdAt: new Date(teacherData.createdAt),
          canCreatePapers: true,
          canViewPapers: true,
        });
        return;
      }
      
      // If not a teacher, check regular users collection (students)
      const userDoc = await getDoc(doc(db, 'users', user.uid));
      if (userDoc.exists()) {
        const userData = userDoc.data();
        setUserProfile({
          uid: user.uid,
          email: userData.email,
          fullName: userData.fullName,
          userType: 'student',
          createdAt: new Date(userData.createdAt),
          canCreatePapers: false,
          canViewPapers: true,
        });
      }
    } catch (error) {
      console.error('Error loading user profile:', error);
    }
  };

  const login = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    }
  };

  const register = async (email: string, password: string, profile: Partial<UserProfile>) => {
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      
      const userProfile = {
        fullName: profile.fullName || '',
        email,
        createdAt: new Date().toISOString(),
        userType: 'student',
        canCreatePapers: false,
        canViewPapers: true,
      };

      await setDoc(doc(db, 'users', userCredential.user.uid), userProfile);
    } catch (error) {
      console.error('Registration error:', error);
      throw error;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
      throw error;
    }
  };

  const isTeacher = userProfile?.userType === 'teacher';
  const isStudent = userProfile?.userType === 'student';
  const canCreatePapers = userProfile?.canCreatePapers === true;
  const canViewPapers = userProfile?.canViewPapers === true;

  return (
    <AuthContext.Provider value={{
      user,
      userProfile,
      loading,
      login,
      register,
      logout,
      isTeacher,
      isStudent,
      canCreatePapers,
      canViewPapers,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
