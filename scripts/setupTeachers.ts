// scripts/setupTeachers.ts
import { seedTeachersData } from '../utils/seedTeacherData';

const setupInitialTeachers = async () => {
  try {
    console.log('🚀 Starting teacher setup...');
    
    const result = await seedTeachersData();
    
    if (result.success) {
      console.log(`✅ Setup complete! Created ${result.teachersCount} teachers.`);
      console.log('\n📋 Teacher Codes for Students:');
      console.log('- TCH001AJP (T.D.Pawar - Advance Java Programming)');
      console.log('- TCH002PHP (P.B.Mali - PHP Programming)');
      console.log('- TCH003ML (D.V.Agrawal - Machine Learning)');
      console.log('- TCH004ST (D.N.Bhoye - Software Testing)');
      console.log('- TCH005IOM (P.S.Joshi - Industrial Organization Management)');
      console.log('\n🔐 Default teacher password: teacher@123');
    }
    
  } catch (error) {
    console.error('❌ Setup failed:', error);
  }
};

// Run the setup
setupInitialTeachers();
