// utils/seedTeacherData.ts
import { collection, doc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { auth, db } from '../db/firebase';

const TEACHERS_SEED_DATA = [
  {
    name: "T.D.Pawar",
    email: "td.pawar@college.edu",
    subject: "Advance Java Programming",
    subjectCode: "AJP", 
    department: "Computer Science",
    teacherCode: "TCH001AJP",
    password: "teacher@123", // Default password
    createdAt: new Date().toISOString(),
    isActive: true
  },
  {
    name: "P.B.Mali",
    email: "pb.mali@college.edu",
    subject: "PHP Programming", 
    subjectCode: "PHP",
    department: "Computer Science",
    teacherCode: "TCH002PHP",
    password: "teacher@123",
    createdAt: new Date().toISOString(),
    isActive: true
  },
  {
    name: "D.V.Agrawal",
    email: "dv.agrawal@college.edu",
    subject: "Machine Learning",
    subjectCode: "ML",
    department: "Computer Science",
    teacherCode: "TCH003ML", 
    password: "teacher@123",
    createdAt: new Date().toISOString(),
    isActive: true
  },
  {
    name: "D.N.Bhoye",
    email: "dn.bhoye@college.edu",
    subject: "Software Testing",
    subjectCode: "ST",
    department: "Computer Science",
    teacherCode: "TCH004ST",
    password: "teacher@123",
    createdAt: new Date().toISOString(),
    isActive: true
  },
  {
    name: "P.S.Joshi",
    email: "ps.joshi@college.edu", 
    subject: "Industrial Organization Management",
    subjectCode: "IOM",
    department: "Management",
    teacherCode: "TCH005IOM",
    password: "teacher@123",
    createdAt: new Date().toISOString(),
    isActive: true
  }
];

const SUBJECTS_SEED_DATA = [
  {
    subjectCode: "AJP",
    subjectName: "Advance Java Programming",
    department: "Computer Science",
    semester: 5,
    credits: 4,
    type: "Theory + Practical",
    teacherId: "TCH001AJP"
  },
  {
    subjectCode: "PHP",
    subjectName: "PHP Programming", 
    department: "Computer Science",
    semester: 5,
    credits: 4,
    type: "Theory + Practical",
    teacherId: "TCH002PHP"
  },
  {
    subjectCode: "ML",
    subjectName: "Machine Learning",
    department: "Computer Science",
    semester: 6,
    credits: 4,
    type: "Theory + Practical", 
    teacherId: "TCH003ML"
  },
  {
    subjectCode: "ST",
    subjectName: "Software Testing",
    department: "Computer Science",
    semester: 6,
    credits: 3,
    type: "Theory + Practical",
    teacherId: "TCH004ST"
  },
  {
    subjectCode: "IOM",
    subjectName: "Industrial Organization Management",
    department: "Management", 
    semester: 5,
    credits: 3,
    type: "Theory",
    teacherId: "TCH005IOM"
  }
];

export const seedTeachersData = async () => {
  try {
    console.log('Starting teacher data seeding...');
    
    // Create batch for Firestore operations
    const batch = writeBatch(db);
    
    // Process each teacher
    for (const teacherData of TEACHERS_SEED_DATA) {
      try {
        // Create Firebase Auth user
        const userCredential = await createUserWithEmailAndPassword(
          auth,
          teacherData.email,
          teacherData.password
        );
        
        // Prepare teacher document data (without password)
        const { password, ...teacherDocData } = teacherData;
        const teacherWithUid = {
          ...teacherDocData,
          uid: userCredential.user.uid
        };
        
        // Add to batch
        const teacherRef = doc(db, 'teachers', userCredential.user.uid);
        batch.set(teacherRef, teacherWithUid);
        
        console.log(`✅ Created teacher: ${teacherData.name} (${teacherData.teacherCode})`);
        
      } catch (error) {
        console.error(`❌ Error creating teacher ${teacherData.name}:`, error);
      }
    }
    
    // Add subjects to batch
    SUBJECTS_SEED_DATA.forEach((subject, index) => {
      const subjectRef = doc(db, 'subjects', `subject_${index + 1}`);
      batch.set(subjectRef, subject);
    });
    
    // Commit batch
    await batch.commit();
    
    console.log('✅ Successfully seeded all teacher and subject data!');
    return { success: true, teachersCount: TEACHERS_SEED_DATA.length };
    
  } catch (error) {
    console.error('❌ Error seeding teacher data:', error);
    throw error;
  }
};

export const getTeacherByCode = async (teacherCode: string) => {
  try {
    const teachersRef = collection(db, 'teachers');
    const q = query(teachersRef, where('teacherCode', '==', teacherCode));
    const querySnapshot = await getDocs(q);
    
    if (!querySnapshot.empty) {
      const teacherDoc = querySnapshot.docs[0];
      return { id: teacherDoc.id, ...teacherDoc.data() };
    }
    
    return null;
  } catch (error) {
    console.error('Error getting teacher by code:', error);
    throw error;
  }
};

export const getAllTeachers = async () => {
  try {
    const teachersRef = collection(db, 'teachers');
    const q = query(teachersRef, where('isActive', '==', true));
    const querySnapshot = await getDocs(q);
    
    return querySnapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));
  } catch (error) {
    console.error('Error getting all teachers:', error);
    throw error;
  }
};
