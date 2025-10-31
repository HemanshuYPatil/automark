import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  StatusBar,
  SafeAreaView,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Dimensions,
} from "react-native";
import { Octicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import * as Sharing from "expo-sharing";
import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
  where,
} from "firebase/firestore";
import { db, auth } from "../../db/firebase";
import { useLoadFonts } from "../../hooks/useLoadFonts";
import { InfoModal } from "../../components/modal";
import { router } from "expo-router";
import * as Print from "expo-print";
import Constants from "expo-constants";
import { useAuth } from "../../hooks/useAuth";

const { width, height } = Dimensions.get("window");

// OpenRouter API Configuration
const OPENROUTER_API_KEY =
  Constants?.expoConfig?.extra?.OPEN_ROUTER ?? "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";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1/chat/completions";

// Rate Limiting Class
class APIRateLimiter {
  private requestQueue: (() => Promise<any>)[] = [];
  private isProcessing = false;
  private readonly requestsPerMinute: number;
  private readonly delayBetweenRequests: number;
  private requestCount = 0;
  private lastMinuteReset = Date.now();

  constructor(requestsPerMinute = 12) {
    this.requestsPerMinute = requestsPerMinute;
    this.delayBetweenRequests = (60 * 1000) / requestsPerMinute;
  }

  async execute<T>(apiCall: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.requestQueue.push(async () => {
        try {
          await this.checkRateLimit();
          const result = await apiCall();
          this.requestCount++;
          resolve(result);
        } catch (error) {
          reject(error);
        }
      });

      this.processQueue();
    });
  }

  private async checkRateLimit() {
    const now = Date.now();
    if (now - this.lastMinuteReset > 60000) {
      this.requestCount = 0;
      this.lastMinuteReset = now;
    }

    if (this.requestCount >= this.requestsPerMinute) {
      const waitTime = 60000 - (now - this.lastMinuteReset);
      console.log(`Rate limit reached. Waiting ${waitTime}ms...`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
      this.requestCount = 0;
      this.lastMinuteReset = Date.now();
    }
  }

  private async processQueue() {
    if (this.isProcessing || this.requestQueue.length === 0) return;

    this.isProcessing = true;

    while (this.requestQueue.length > 0) {
      const request = this.requestQueue.shift();
      if (request) {
        await request();
        await new Promise(resolve => setTimeout(resolve, this.delayBetweenRequests));
      }
    }

    this.isProcessing = false;
  }
}

// Exponential Backoff Retry Function
async function retryWithExponentialBackoff<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  baseDelayMs = 2000
): Promise<T> {
  let attempt = 1;

  const execute = async (): Promise<T> => {
    try {
      return await fn();
    } catch (error: any) {
      if (error.message?.includes('429') && attempt < maxAttempts) {
        const delayMs = baseDelayMs * Math.pow(2, attempt - 1) + Math.random() * 1000;
        console.log(`Rate limit hit. Retrying attempt ${attempt} after ${delayMs}ms`);
        
        await new Promise(resolve => setTimeout(resolve, delayMs));
        attempt++;
        return execute();
      }
      throw error;
    }
  };

  return execute();
}

// Fallback Models Array
const FALLBACK_MODELS = [
  'deepseek/deepseek-chat-v3-0324:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'google/gemini-2.0-flash-thinking-exp:free'
];

// Global Rate Limiter Instance
const rateLimiter = new APIRateLimiter(12);

interface Module {
  id: string;
  name: string;
  topics: string[];
  weightage: string;
  description?: string;
}

interface StoredSyllabus {
  id: string;
  title: string;
  modules: Module[];
  content: string;
  createdAt: any;
  userId: string;
}

interface GeneratedPaper {
  id: string;
  title: string;
  modules: string[];
  difficulty: string;
  questions: Question[];
  totalMarks: number;
  duration: string;
  questionPattern: string;
  createdAt: any;
  userId: string;
  syllabusId: string;
  sourceFile?: {
    name: string;
    type: string;
    size: number;
    processedAt: string;
  };
  processingMetadata?: {
    aiModel: string;
    extractionMethod: string;
    modulesCount: number;
    questionsCount: number;
  };
}

interface Question {
  id: string;
  question: string;
  type: "short" | "medium" | "long";
  marks: number;
  module: string;
  difficulty: string;
  questionNumber: string;
  subQuestion: string;
}

// Protected Component for Teacher-only access
const ProtectedTeacherComponent = ({ children, fallback = null }) => {
  const { isTeacher } = useAuth();
  
  if (!isTeacher) {
    return fallback || (
      <View style={styles.noAccessContainer}>
        {/* <Text style={styles.noAccessIcon}>🚫</Text>
        <Text style={styles.noAccessTitle}>Teacher Access Required</Text>
        <Text style={styles.noAccessText}>
          Only teachers can access this feature. Students can view generated papers in the "Recent Papers" section.
        </Text> */}
      </View>
    );
  }
  
  return <>{children}</>;
};

// Student Papers List Component
const StudentPapersList = ({ papers }) => {
  return (
    <View style={styles.studentContainer}>
      <View style={styles.studentHeader}>
        <Text style={styles.studentTitle}>📚 Available Question Papers</Text>
        <Text style={styles.studentSubtitle}>
          View papers generated by your teachers
        </Text>
      </View>
      
      {papers.length > 0 ? (
        papers.map((paper) => (
          <TouchableOpacity
            key={paper.id}
            style={styles.studentPaperCard}
            onPress={() => {
              // Open paper in read-only mode for students
              // You can add navigation to a read-only paper view here
            }}
          >
            <View style={styles.paperLeft}>
              <Text style={styles.paperTitle}>{paper.title}</Text>
              <Text style={styles.paperInfo}>
                {paper.totalMarks} marks • {paper.duration}
              </Text>
              <Text style={styles.paperSubjects}>
                Pattern: {paper.questionPattern}
              </Text>
            </View>
            <View style={styles.paperRight}>
              <View style={styles.viewOnlyBadge}>
                <Text style={styles.badgeText}>VIEW ONLY</Text>
              </View>
              <Octicons name="eye" size={20} color="#666" />
            </View>
          </TouchableOpacity>
        ))
      ) : (
        <View style={styles.emptyState}>
          <Text style={styles.emptyText}>No question papers available</Text>
          <Text style={styles.emptySubtext}>
            Your teachers haven't generated any papers yet
          </Text>
        </View>
      )}
    </View>
  );
};

export default function SyllabusBasedPapersScreen() {
  const [showInfo, setShowInfo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [selectedModules, setSelectedModules] = useState<string[]>([]);
  const [selectedDifficulty, setSelectedDifficulty] = useState("moderate");
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [generationStatus, setGenerationStatus] = useState("");
  const [syllabusUploaded, setSyllabusUploaded] = useState(false);
  const [modules, setModules] = useState<Module[]>([]);
  const [generatedPaper, setGeneratedPaper] = useState<GeneratedPaper | null>(null);
  const [showPaperModal, setShowPaperModal] = useState(false);
  const [recentPapers, setRecentPapers] = useState<GeneratedPaper[]>([]);
  const [totalMarks, setTotalMarks] = useState(70);
  const [duration, setDuration] = useState("2.5");
  const [lastUploadedFile, setLastUploadedFile] = useState(null);
  const [currentSyllabusId, setCurrentSyllabusId] = useState("");
  const [syllabusContent, setSyllabusContent] = useState("");
  const [storedSyllabi, setStoredSyllabi] = useState<StoredSyllabus[]>([]);
  const [showSyllabiModal, setShowSyllabiModal] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [showDurationModal, setShowDurationModal] = useState(false);
  const [showMarksModal, setShowMarksModal] = useState(false);
  const [tempDuration, setTempDuration] = useState("2.5");
  const [tempMarks, setTempMarks] = useState("70");
  const { isTeacher } = useAuth();
  const fontsLoaded = useLoadFonts();
  
  console.log("User is teacher:", isTeacher);

  useEffect(() => {
    loadRecentPapers();
    if (isTeacher) {
      loadStoredSyllabi();
    }
  }, [isTeacher]);

  useEffect(() => {
    if (totalMarks <= 30) {
      setDuration("1");
    } else {
      setDuration("2.5");
    }
  }, [totalMarks]);

  // Enhanced API Request Function with Rate Limiting and Retry Logic
  const makeOpenRouterRequest = async (prompt: string, modelIndex = 0): Promise<any> => {
    const model = FALLBACK_MODELS[modelIndex] || FALLBACK_MODELS[0];
    
    return rateLimiter.execute(async () => {
      return retryWithExponentialBackoff(async () => {
        console.log(`Making API request with model: ${model}`);
        
        const response = await fetch(OPENROUTER_BASE_URL, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${OPENROUTER_API_KEY}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://your-app.com',
            'X-Title': 'Question Paper Generator',
          },
          body: JSON.stringify({
            model: model,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 4000,
            temperature: 0.1,
          }),
        });

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }

        return response.json();
      }, 3, 2000);
    });
  };

  // Try Multiple Models Function
  const tryMultipleModels = async (prompt: string): Promise<any> => {
    for (let i = 0; i < FALLBACK_MODELS.length; i++) {
      try {
        console.log(`Trying model ${i + 1}/${FALLBACK_MODELS.length}: ${FALLBACK_MODELS[i]}`);
        return await makeOpenRouterRequest(prompt, i);
      } catch (error: any) {
        console.log(`Model ${FALLBACK_MODELS[i]} failed:`, error.message);
        
        if (error.message?.includes('429')) {
          if (i < FALLBACK_MODELS.length - 1) {
            console.log(`Rate limit hit for ${FALLBACK_MODELS[i]}, trying next model...`);
            // Add extra delay before trying next model
            await new Promise(resolve => setTimeout(resolve, 3000));
            continue;
          }
        }
        
        if (i === FALLBACK_MODELS.length - 1) {
          throw error;
        }
      }
    }
    throw new Error('All models failed');
  };

  // Enhanced utility function to remove undefined values from objects
  const removeUndefinedValues = (obj: any): any => {
    if (obj === null || obj === undefined) {
      return null;
    }

    if (Array.isArray(obj)) {
      return obj
        .map((item) => removeUndefinedValues(item))
        .filter((item) => item !== undefined && item !== null);
    }

    if (typeof obj === "object") {
      const cleaned: any = {};
      Object.keys(obj).forEach((key) => {
        const value = obj[key];
        if (value !== undefined && value !== null) {
          if (typeof value === "object" && !Array.isArray(value)) {
            const cleanedNested = removeUndefinedValues(value);
            if (
              cleanedNested !== null &&
              Object.keys(cleanedNested).length > 0
            ) {
              cleaned[key] = cleanedNested;
            }
          } else if (Array.isArray(value)) {
            const cleanedArray = removeUndefinedValues(value);
            if (cleanedArray.length > 0) {
              cleaned[key] = cleanedArray;
            }
          } else {
            cleaned[key] = value;
          }
        }
      });
      return cleaned;
    }

    return obj;
  };

  // Convert file to base64
  const convertFileToBase64 = async (fileUri: string) => {
    try {
      const base64String = await FileSystem.readAsStringAsync(fileUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return base64String;
    } catch (error) {
      console.error("Error converting file to base64:", error);
      throw error;
    }
  };

  // Enhanced Process PDF with Rate Limiting
  const processPDFWithAI = async (base64String: string, fileName: string) => {
    try {
      setGenerationStatus("Extracting text from PDF...");

      const prompt = `
      I have a PDF document (${fileName}) containing syllabus content encoded in base64. 
      Please extract all the text content from this PDF and return it as plain text.
      Focus on extracting:
      - Module/Chapter names
      - Topics and subtopics
      - Learning objectives
      - Any structured content related to curriculum
      
      Base64 PDF Content: ${base64String.substring(0, 50000)} ${base64String.length > 50000 ? "...[truncated]" : ""}
      
      Return only the extracted text content without any additional formatting or explanations.
      `;

      const data = await tryMultipleModels(prompt);
      const extractedText = data.choices[0]?.message?.content;

      if (!extractedText) {
        throw new Error("No response from AI");
      }

      return extractedText;
    } catch (error) {
      console.error("Error processing PDF with AI:", error);
      throw error;
    }
  };

  // Enhanced Process DOC/DOCX files with Rate Limiting
  const processDocumentWithAI = async (base64String: string, fileName: string, mimeType: string) => {
    try {
      setGenerationStatus("Extracting text from document...");

      const prompt = `
      I have a document (${fileName}) of type ${mimeType} containing syllabus content encoded in base64.
      Please extract all the text content and return it as plain text.
      
      Base64 Document Content: ${base64String.substring(0, 50000)} ${base64String.length > 50000 ? "...[truncated]" : ""}
      
      Return only the extracted text content.
      `;

      const data = await tryMultipleModels(prompt);
      return data.choices[0]?.message?.content || "";
    } catch (error) {
      console.error("Error processing document with AI:", error);
      throw error;
    }
  };

  // Enhanced Extract modules from syllabus with Rate Limiting
  const extractModulesFromSyllabus = async (syllabusContent: string) => {
    try {
      setGenerationStatus("Analyzing syllabus and extracting modules...");

      const prompt = `
      Analyze this syllabus content and extract modules/subjects with their topics in JSON format:
      
      [
        {
          "id": "mod1",
          "name": "Subject/Module Name (like DSA, CNS, etc.)",
          "topics": ["Topic 1", "Topic 2", "Topic 3"],
          "weightage": "XX%",
          "description": "Brief description"
        }
      ]
      
      Focus on identifying subject names like:
      - DSA (Data Structures and Algorithms)
      - CNS (Computer Network Security)
      - DBMS (Database Management System)
      - OS (Operating System)
      - TOC (Theory of Computation)
      - etc.
      
      Syllabus Content:
      ${syllabusContent}
      
      Return only valid JSON array without any additional text.
      `;

      const data = await tryMultipleModels(prompt);
      const extractedText = data.choices[0]?.message?.content;

      if (!extractedText) {
        throw new Error("No response from AI");
      }

      const jsonMatch = extractedText.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsedModules = JSON.parse(jsonMatch[0]);
        return parsedModules.map((module: any, index: number) => ({
          id: module.id || `mod${index + 1}`,
          name: module.name || `Module ${index + 1}`,
          topics: Array.isArray(module.topics) ? module.topics : [],
          weightage: module.weightage || "10%",
          description: module.description || "",
        }));
      } else {
        throw new Error("Invalid JSON response");
      }
    } catch (error) {
      console.error("Error extracting modules:", error);
      throw error;
    }
  };

  // Enhanced Generate questions with comprehensive rate limiting
  const generateQuestions = async (selectedModuleIds: string[], difficulty: string) => {
    try {
      if (!selectedModuleIds || selectedModuleIds.length === 0) {
        throw new Error("No modules selected");
      }

      const selectedModuleData = modules.filter(
        (m) => m && m.id && selectedModuleIds.includes(m.id)
      );
      if (selectedModuleData.length === 0) {
        throw new Error("No valid modules found");
      }

      setGenerationStatus("Setting up question paper pattern...");

      // Determine pattern based on total marks
      const is30MarksPattern = totalMarks <= 30;
      const is70MarksPattern = totalMarks > 30;

      let questionStructure: any;
      let totalQuestions: number;

      if (is30MarksPattern) {
        questionStructure = {
          totalQuestions: 4,
          pattern: "OR",
          marksDistribution: [15, 15, 15, 15],
          subQuestions: {
            Q1: [8, 7],
            Q2: [5, 5, 5],
            Q3: [5, 6, 4],
            Q4: [7, 4, 4],
          },
        };
        totalQuestions = 4;
      } else {
        questionStructure = {
          totalQuestions: 8,
          pattern: "OR",
          marksDistribution: [17, 17, 18, 18, 18, 18, 17, 17],
          subQuestions: {
            Q1: [9, 8],
            Q2: [9, 8],
            Q3: [10, 8],
            Q4: [6, 6, 6],
            Q5: [6, 8, 4],
            Q6: [6, 8, 4],
            Q7: [8, 9],
            Q8: [8, 9],
          },
        };
        totalQuestions = 8;
      }

      const allQuestions: any[] = [];
      let questionCounter = 1;

      setGenerationStatus("Generating questions with rate limiting...");

      // Generate questions for each module following the PDF pattern
      for (let i = 0; i < totalQuestions; i++) {
        const moduleIndex = i % selectedModuleData.length;
        const module = selectedModuleData[moduleIndex];
        const questionNumber = `Q${questionCounter}`;
        const subQuestionMarks = questionStructure.subQuestions[questionNumber] || [10];

        setGenerationStatus(`Generating ${questionNumber}... (Rate limited)`);

        for (let subIndex = 0; subIndex < subQuestionMarks.length; subIndex++) {
          const subQuestionLetter = String.fromCharCode(97 + subIndex);
          const marks = subQuestionMarks[subIndex];

          try {
            const prompt = `
            Generate a university exam question for "${module.name}" subject following this exact pattern:

            Subject: ${module.name}
            Topics: ${Array.isArray(module.topics) ? module.topics.join(", ") : "General topics"}
            Question Type: ${questionNumber}) ${subQuestionLetter})
            Marks: [${marks}]
            Difficulty: ${difficulty || "moderate"}
            
            Context from Syllabus: ${syllabusContent || "Standard curriculum"}

            Generate a question that matches university exam standards like:
            - For Theory of Computation: "Construct a PDA equivalent to following CFG", "Design a Turing machine for...", "Prove that LHS RE is equivalent to RHS RE"
            - For DSA: "Implement a binary search tree", "Analyze the time complexity of quicksort"
            - For DBMS: "Normalize the given relation", "Write SQL queries for the given schema"
            - For other subjects: Create appropriate theoretical/practical questions

            Question Structure Required:
            ${questionNumber}) ${subQuestionLetter}) [Question text here] [${marks}]

            Return only the question text without any additional formatting, explanations, or JSON structure.
            The question should be academic, clear, and worth ${marks} marks.
            `;

            const data = await tryMultipleModels(prompt);
            const generatedQuestion = data.choices[0]?.message?.content?.trim();

            if (generatedQuestion) {
              // Clean and format the question
              let cleanQuestion = generatedQuestion;

              // Ensure proper format if not already formatted
              if (!cleanQuestion.includes(`${questionNumber}) ${subQuestionLetter})`)) {
                cleanQuestion = `${questionNumber}) ${subQuestionLetter}) ${cleanQuestion}`;
              }

              // Add marks notation if missing
              if (!cleanQuestion.includes(`[${marks}]`)) {
                cleanQuestion += ` [${marks}]`;
              }

              allQuestions.push({
                id: `${questionNumber}_${subQuestionLetter}`,
                question: cleanQuestion,
                type: marks <= 4 ? "short" : marks <= 8 ? "medium" : "long",
                marks: marks,
                module: String(module.name),
                difficulty: String(difficulty || "moderate"),
                questionNumber: questionNumber,
                subQuestion: subQuestionLetter,
              });
            } else {
              // Fallback if no response
              allQuestions.push({
                id: `${questionNumber}_${subQuestionLetter}`,
                question: `${questionNumber}) ${subQuestionLetter}) Discuss the fundamental concepts of ${module.name}. [${marks}]`,
                type: marks <= 4 ? "short" : marks <= 8 ? "medium" : "long",
                marks: marks,
                module: String(module.name),
                difficulty: String(difficulty || "moderate"),
                questionNumber: questionNumber,
                subQuestion: subQuestionLetter,
              });
            }

            // Add longer delay between questions to avoid rate limiting
            await new Promise((resolve) => setTimeout(resolve, 2000));

          } catch (subQuestionError) {
            console.error(`Error generating ${questionNumber}${subQuestionLetter}:`, subQuestionError);
            
            // Add fallback question
            allQuestions.push({
              id: `${questionNumber}_${subQuestionLetter}`,
              question: `${questionNumber}) ${subQuestionLetter}) Analyze the key aspects of ${module.name}. [${marks}]`,
              type: marks <= 4 ? "short" : marks <= 8 ? "medium" : "long",
              marks: marks,
              module: String(module.name),
              difficulty: String(difficulty || "moderate"),
              questionNumber: questionNumber,
              subQuestion: subQuestionLetter,
            });
          }
        }

        questionCounter++;
      }

      setGenerationStatus("Finalizing question paper...");

      // Final cleanup to ensure no undefined values
      const cleanQuestions = allQuestions
        .map((q) => removeUndefinedValues(q))
        .filter((q) => q && q.question);

      console.log(`Generated ${cleanQuestions.length} questions following PDF pattern`);
      return cleanQuestions;
    } catch (error) {
      console.error("Error generating questions:", error);
      
      // Return absolute fallback questions in PDF format
      return selectedModuleIds.map((moduleId, index) => ({
        id: `fallback_${index}`,
        question: `Q${index + 1}) a) Write about the fundamental concepts of ${moduleId}. [10]`,
        type: "medium",
        marks: 10,
        module: String(moduleId),
        difficulty: String(difficulty || "moderate"),
        questionNumber: `Q${index + 1}`,
        subQuestion: "a",
      }));
    }
  };

  // Check authentication
  const checkAuthentication = () => {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert("Authentication Required", "Please log in to continue");
      router.push("/login");
      return false;
    }
    return true;
  };

  // Save syllabus to Firestore
  const saveSyllabusToFirestore = async (content: string, modules: Module[], title: string) => {
    try {
      if (!checkAuthentication()) return;

      const user = auth.currentUser;

      const syllabusData = removeUndefinedValues({
        title: title || `Syllabus - ${new Date().toLocaleDateString()}`,
        content: content || "",
        modules: modules || [],
        userId: user!.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const docRef = await addDoc(collection(db, "syllabus"), syllabusData);
      return docRef.id;
    } catch (error) {
      console.error("Error saving syllabus to Firestore:", error);
      throw error;
    }
  };

  // Load stored syllabi from Firestore
  const loadStoredSyllabi = async () => {
    try {
      if (!checkAuthentication()) return;

      const user = auth.currentUser;
      const q = query(
        collection(db, "syllabus"),
        where("userId", "==", user!.uid),
        orderBy("createdAt", "desc")
      );

      const querySnapshot = await getDocs(q);
      const syllabi: StoredSyllabus[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        syllabi.push({
          id: doc.id,
          ...data,
        } as StoredSyllabus);
      });

      setStoredSyllabi(syllabi);
    } catch (error) {
      console.error("Error loading stored syllabi:", error);
    }
  };

  // Load recent papers from Firestore
  const loadRecentPapers = async () => {
    try {
      if (!checkAuthentication()) return;

      // If student, load all papers from all users
      // If teacher, load only their own papers
      const user = auth.currentUser;
      let q;
      
      if (isTeacher) {
        q = query(
          collection(db, "generatedPapers"),
          where("userId", "==", user!.uid),
          orderBy("createdAt", "desc")
        );
      } else {
        // Students can see all papers (or you can filter by school/class)
        q = query(
          collection(db, "generatedPapers"),
          orderBy("createdAt", "desc")
        );
      }

      const querySnapshot = await getDocs(q);
      const papers: any[] = [];

      querySnapshot.forEach((doc) => {
        const data = doc.data();
        papers.push({
          id: doc.id,
          ...data,
        });
      });

      setRecentPapers(papers.slice(0, 5));
    } catch (error) {
      console.error("Error loading recent papers:", error);
    }
  };

  // Enhanced save function with comprehensive null checks
  const savePaperToFirestore = async (paper: any, originalFile = null) => {
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("User not authenticated");

      setGenerationStatus("Saving paper to database...");

      const cleanPaper = {
        title: paper.title || `Question Paper - ${new Date().toLocaleDateString()}`,
        modules: Array.isArray(paper.modules) ? paper.modules.filter((m: any) => m) : [],
        difficulty: paper.difficulty || "moderate",
        questions: Array.isArray(paper.questions) ? paper.questions.filter((q: any) => q && q.question) : [],
        totalMarks: typeof paper.totalMarks === "number" ? paper.totalMarks : 70,
        duration: paper.duration || "2.5 Hours",
        questionPattern: paper.questionPattern || (paper.totalMarks <= 30 ? "30 Marks (Insem)" : "70 Marks (Semester)"),
        generatedAt: paper.generatedAt || new Date().toISOString(),
        version: paper.version || "2.0",
        userId: user.uid,
        syllabusId: currentSyllabusId || "",
        createdAt: serverTimestamp(),
      };

      // Only add sourceFile if all required properties exist
      if (originalFile && originalFile.name && originalFile.mimeType) {
        cleanPaper.sourceFile = {
          name: String(originalFile.name),
          type: String(originalFile.mimeType),
          size: typeof originalFile.size === "number" ? originalFile.size : 0,
          processedAt: new Date().toISOString(),
        };
      }

      // Add processing metadata with guaranteed values
      cleanPaper.processingMetadata = {
        aiModel: "Multiple Models with Fallback",
        extractionMethod: originalFile && originalFile.mimeType === "application/pdf" ? "pdf-base64" : "text",
        modulesCount: cleanPaper.modules.length,
        questionsCount: cleanPaper.questions.length,
        pattern: cleanPaper.questionPattern,
      };

      // Apply the cleaning function to remove any remaining undefined values
      const finalCleanPaper = removeUndefinedValues(cleanPaper);

      // Validate that no undefined values exist
      const hasUndefined = JSON.stringify(finalCleanPaper).includes("undefined");
      if (hasUndefined) {
        throw new Error("Paper data still contains undefined values");
      }

      const docRef = await addDoc(collection(db, "generatedPapers"), finalCleanPaper);
      console.log("Paper saved successfully with ID:", docRef.id);
      return docRef.id;
    } catch (error) {
      console.error("Error saving paper to Firestore:", error);
      throw error;
    }
  };

  // Enhanced syllabus upload handler with better error handling
  const handleSyllabusUpload = async () => {
    try {
      setLoading(true);

      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "application/pdf",
          "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "text/plain",
        ],
        copyToCacheDirectory: true,
      });

      if (result.canceled) {
        setLoading(false);
        return;
      }

      const file = result.assets[0];
      setLastUploadedFile(file);
      let content = "";

      try {
        if (file.mimeType === "text/plain") {
          content = await FileSystem.readAsStringAsync(file.uri);
        } else if (file.mimeType === "application/pdf") {
          const base64String = await convertFileToBase64(file.uri);
          content = await processPDFWithAI(base64String, file.name);
        } else {
          const base64String = await convertFileToBase64(file.uri);
          content = await processDocumentWithAI(base64String, file.name, file.mimeType);
        }

        setSyllabusContent(content);
        const extractedModules = await extractModulesFromSyllabus(content);
        setModules(extractedModules);

        const syllabusTitle = `${file.name} - ${new Date().toLocaleDateString()}`;
        const syllabusId = await saveSyllabusToFirestore(content, extractedModules, syllabusTitle);
        setCurrentSyllabusId(syllabusId);

        setSyllabusUploaded(true);

        // Refresh stored syllabi
        await loadStoredSyllabi();

        Alert.alert(
          "Success",
          `Syllabus processed and ${extractedModules.length} modules extracted and saved to database!`
        );
      } catch (processingError: any) {
        console.error("Error processing file:", processingError);
        
        if (processingError.message?.includes('429')) {
          Alert.alert(
            "Rate Limit Error", 
            "API rate limit reached. Please wait a few minutes before trying again. Consider upgrading to paid models for better reliability."
          );
        } else {
          Alert.alert("Error", `Failed to process file: ${processingError.message}`);
        }
      }
    } catch (error: any) {
      console.error("Error uploading syllabus:", error);
      Alert.alert("Error", "Failed to upload file. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Load existing syllabus
  const handleLoadExistingSyllabus = (syllabus: StoredSyllabus) => {
    setSyllabusContent(syllabus.content);
    setModules(syllabus.modules);
    setCurrentSyllabusId(syllabus.id);
    setSyllabusUploaded(true);
    setSelectedModules([]);
    setShowSyllabiModal(false);

    Alert.alert("Success", `Loaded syllabus with ${syllabus.modules.length} modules!`);
  };

  // Updated generate paper function with enhanced error handling
  const handleGeneratePaper = async () => {
    if (!syllabusUploaded || selectedModules.length === 0) {
      Alert.alert("Requirements Missing", "Please upload syllabus and select modules first");
      return;
    }

    try {
      setIsGenerating(true);
      setGenerationProgress(0);
      setGenerationStatus("Initializing paper generation with rate limiting...");

      // Enhanced progress tracking
      const progressSteps = [
        { progress: 10, status: "Validating modules..." },
        { progress: 20, status: "Setting up question pattern..." },
        { progress: 40, status: "Generating questions with rate limiting..." },
        { progress: 80, status: "Formatting questions..." },
        { progress: 90, status: "Saving to database..." },
        { progress: 100, status: "Paper generated successfully!" },
      ];

      let currentStep = 0;
      const progressInterval = setInterval(() => {
        if (currentStep < progressSteps.length) {
          setGenerationProgress(progressSteps[currentStep].progress);
          setGenerationStatus(progressSteps[currentStep].status);
          currentStep++;
        } else {
          clearInterval(progressInterval);
        }
      }, 2000); // Slower progress updates due to rate limiting

      console.log("Starting question generation for modules:", selectedModules);
      const questions = await generateQuestions(selectedModules, selectedDifficulty);

      if (!questions || questions.length === 0) {
        throw new Error("No questions were generated");
      }

      // Create paper with guaranteed valid values
      const paper = {
        title: `Question Paper - ${new Date().toLocaleDateString()}`,
        modules: selectedModules.filter((m) => m),
        difficulty: selectedDifficulty || "moderate",
        questions: questions,
        totalMarks: totalMarks || 70,
        duration: `${duration || "2.5"} Hours`,
        questionPattern: totalMarks <= 30 ? "30 Marks (Insem)" : "70 Marks (Semester)",
        createdAt: new Date(),
        userId: auth.currentUser?.uid || "",
        generatedAt: new Date().toISOString(),
        version: "2.0",
      };

      console.log("Paper object before saving:", paper);

      const paperId = await savePaperToFirestore(paper, lastUploadedFile);

      clearInterval(progressInterval);
      setGeneratedPaper({ ...paper, id: paperId });
      setGenerationProgress(100);
      setGenerationStatus("Paper generated successfully!");

      setTimeout(() => {
        setIsGenerating(false);
        setShowPaperModal(true);
        loadRecentPapers();
      }, 1000);
    } catch (error: any) {
      console.error("Error generating paper:", error);
      
      if (error.message?.includes('429')) {
        Alert.alert(
          "Rate Limit Error", 
          "API rate limit reached. Please wait a few minutes before trying again. Consider using fewer modules or upgrading to paid models."
        );
      } else {
        Alert.alert("Error", `Failed to generate paper: ${error.message}`);
      }
      
      setIsGenerating(false);
      setGenerationProgress(0);
      setGenerationStatus("");
    }
  };

  const handleModuleSelect = (moduleId: string) => {
    setSelectedModules((prev) =>
      prev.includes(moduleId)
        ? prev.filter((id) => id !== moduleId)
        : [...prev, moduleId]
    );
  };

  const formatDate = (date: any) => {
    if (!date) return "Unknown";
    const d = date.toDate ? date.toDate() : new Date(date);
    return d.toLocaleDateString();
  };

  // Configuration handlers
  const handleDurationChange = () => {
    setDuration(tempDuration);
    setShowDurationModal(false);
  };

  const handleMarksChange = () => {
    setTotalMarks(parseInt(tempMarks));
    setShowMarksModal(false);
  };

  // Generate HTML content for PDF
  const generateHTMLContent = (paper: GeneratedPaper) => {
    const currentDate = new Date().toLocaleDateString("en-GB");
    const currentTime = new Date().toLocaleTimeString("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
    });

    // Group questions by main question number
    const groupedQuestions = paper.questions.reduce((acc: any, question) => {
      const qNum = question.questionNumber || "Q1";
      if (!acc[qNum]) acc[qNum] = [];
      acc[qNum].push(question);
      return acc;
    }, {});

    let questionsHTML = "";
    Object.entries(groupedQuestions).forEach(([questionNumber, questions]: [string, any]) => {
      questions.forEach((question: any, index: number) => {
        questionsHTML += `
          <div class="question-item">
            <p class="question-text">${question.question}</p>
          </div>
        `;
      });

      // Add OR separator for pattern matching
      if (
        questionNumber === "Q1" ||
        questionNumber === "Q3" ||
        questionNumber === "Q5" ||
        questionNumber === "Q7"
      ) {
        questionsHTML += `<div class="or-separator">OR</div>`;
      }
    });

    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="UTF-8">
        <title>${paper.title}</title>
        <style>
            @page {
                size: A4;
                margin: 20mm;
            }
            
            body {
                font-family: 'Times New Roman', serif;
                font-size: 12pt;
                line-height: 1.4;
                color: #000;
                margin: 0;
                padding: 0;
            }
            
            .header {
                text-align: center;
                margin-bottom: 30px;
                border-bottom: 2px solid #000;
                padding-bottom: 15px;
            }
            
            .university-name {
                font-size: 18pt;
                font-weight: bold;
                margin-bottom: 5px;
            }
            
            .exam-details {
                font-size: 14pt;
                margin: 5px 0;
            }
            
            .paper-info {
                display: flex;
                justify-content: space-between;
                margin: 20px 0;
                font-size: 11pt;
            }
            
            .instructions {
                background-color: #f9f9f9;
                border: 1px solid #ddd;
                padding: 15px;
                margin: 20px 0;
                border-radius: 5px;
            }
            
            .instructions-title {
                font-weight: bold;
                font-size: 13pt;
                margin-bottom: 10px;
                text-decoration: underline;
            }
            
            .instruction-item {
                margin: 5px 0;
                padding-left: 15px;
            }
            
            .questions-section {
                margin-top: 30px;
            }
            
            .question-item {
                margin: 15px 0;
                page-break-inside: avoid;
            }
            
            .question-text {
                font-size: 12pt;
                line-height: 1.6;
                margin: 10px 0;
                text-align: justify;
            }
            
            .or-separator {
                text-align: center;
                font-weight: bold;
                font-size: 14pt;
                margin: 20px 0;
                padding: 10px;
                background-color: #f0f0f0;
                border: 1px solid #ccc;
                border-radius: 5px;
            }
            
            .footer {
                position: fixed;
                bottom: 0;
                left: 0;
                right: 0;
                text-align: center;
                font-size: 10pt;
                color: #666;
                border-top: 1px solid #ddd;
                padding-top: 5px;
                background-color: white;
            }
            
            @media print {
                .page-break {
                    page-break-before: always;
                }
            }
        </style>
    </head>
    <body>
        <div class="header">
            <div class="university-name">UNIVERSITY EXAMINATION</div>
            <div class="exam-details">${paper.questionPattern}</div>
            <div class="exam-details">${paper.title}</div>
        </div>
        
        <div class="paper-info">
            <div><strong>Time:</strong> ${paper.duration}</div>
            <div><strong>Date:</strong> ${currentDate}</div>
            <div><strong>Max. Marks:</strong> ${paper.totalMarks}</div>
        </div>
        
        <div class="instructions">
            <div class="instructions-title">Instructions to the candidates:</div>
            <div class="instruction-item">1) ${
              paper.totalMarks <= 30
                ? "Answer the question of 1 or 2, 3 or 4."
                : "Answer Q1 or Q2, Q3 or Q4, Q5 or Q6, Q7 or Q8."
            }</div>
            <div class="instruction-item">2) Neat diagrams must be drawn wherever necessary.</div>
            <div class="instruction-item">3) Figures to the right side indicate full marks.</div>
            <div class="instruction-item">4) Assume suitable data, if necessary.</div>
        </div>
        
        <div class="questions-section">
            ${questionsHTML}
        </div>
        
        <div class="footer">
            Generated on ${currentDate} at ${currentTime} | AI Question Paper Generator
        </div>
    </body>
    </html>
    `;
  };

  // Download paper as PDF
  const downloadAsPDF = async (paper: GeneratedPaper) => {
    try {
      setIsDownloading(true);

      const htmlContent = generateHTMLContent(paper);
      const fileName = `${paper.title.replace(/[^a-zA-Z0-9]/g, "_")}_${Date.now()}.pdf`;

      // Use expo-print instead of react-native-html-to-pdf
      const { uri } = await Print.printToFileAsync({
        html: htmlContent,
        base64: false,
      });

      // Copy to a permanent location
      const fileUri = FileSystem.documentDirectory + fileName;
      await FileSystem.copyAsync({
        from: uri,
        to: fileUri,
      });

      // Share the file
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, {
          mimeType: "application/pdf",
          dialogTitle: "Download Question Paper",
          UTI: "com.adobe.pdf",
        });
      }

      Alert.alert("Success", "Question paper downloaded successfully!");
    } catch (error) {
      console.error("Error downloading PDF:", error);
      Alert.alert("Error", "Failed to download PDF. Please try again.");
    } finally {
      setIsDownloading(false);
      setShowDownloadModal(false);
    }
  };

  // Download paper as DOCX (HTML format that can be opened in Word)
  const downloadAsDOCX = async (paper: GeneratedPaper) => {
    try {
      setIsDownloading(true);

      const htmlContent = generateHTMLContent(paper);
      const fileName = `${paper.title.replace(/[^a-zA-Z0-9]/g, "_")}_${Date.now()}.html`;
      const fileUri = FileSystem.documentDirectory + fileName;

      await FileSystem.writeAsStringAsync(fileUri, htmlContent);

      await Sharing.shareAsync(fileUri, {
        mimeType: "text/html",
        dialogTitle: "Download Question Paper (HTML - can be opened in Word)",
      });

      Alert.alert(
        "Success",
        "Question paper downloaded as HTML file. You can open this file in Microsoft Word to convert it to DOCX format."
      );
    } catch (error) {
      console.error("Error downloading DOCX:", error);
      Alert.alert("Error", "Failed to download file. Please try again.");
    } finally {
      setIsDownloading(false);
      setShowDownloadModal(false);
    }
  };

  const difficulties = [
    {
      id: "easy",
      name: "Easy",
      icon: "🟢",
      desc: "Basic concepts",
      color: "#E8F5E8",
    },
    {
      id: "moderate",
      name: "Moderate",
      icon: "🟡",
      desc: "Applied knowledge",
      color: "#FFF4E6",
    },
    {
      id: "hard",
      name: "Hard",
      icon: "🔴",
      desc: "Advanced problems",
      color: "#FFE6E6",
    },
  ];

  if (!fontsLoaded || loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#000" />
          <Text style={styles.loadingText}>
            {loading ? "Processing..." : "Loading..."}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.pointsNumber}>
            {isTeacher ? 'Teacher' : 'Student'} Portal
          </Text>
          <Text style={styles.grabText}>AI Question Paper Generator</Text>
        </View>
        <View style={styles.headerRight}>
          <View style={styles.roleBadge}>
            <Text style={styles.roleText}>{isTeacher ? '🧑‍🏫 TEACHER' : '👨‍🎓 STUDENT'}</Text>
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.content}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Generation Status Card */}
        <View style={styles.section}>
          <View style={styles.statusCard}>
            <View style={styles.statusLeft}>
              <Text style={styles.statusTitle}>
                {isGenerating
                  ? "Generating Paper..."
                  : syllabusUploaded
                  ? "Ready to Generate"
                  : isTeacher
                  ? "Upload or Select Syllabus"
                  : "View Available Papers"}
              </Text>
              <Text style={styles.statusDesc}>
                {isGenerating
                  ? generationStatus ||
                    `AI is creating questions... ${generationProgress}%`
                  : syllabusUploaded
                  ? `${modules.length} modules found • ${selectedModules.length} selected`
                  : isTeacher
                  ? "Upload new syllabus or select from previously uploaded ones"
                  : "Browse question papers generated by your teachers"}
              </Text>
              {isGenerating && (
                <View style={styles.progressBarContainer}>
                  <View style={styles.progressBar}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${generationProgress}%` },
                      ]}
                    />
                  </View>
                  <Text style={styles.progressText}>{generationProgress}%</Text>
                </View>
              )}
            </View>
            <View style={styles.statusRight}>
              <Text style={styles.statusIcon}>
                {isGenerating ? "⚡" : syllabusUploaded ? "🤖" : isTeacher ? "📋" : "👀"}
              </Text>
            </View>
          </View>
        </View>

        {/* Teacher-only sections */}
        <ProtectedTeacherComponent>
          {/* Syllabus Upload Section */}
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Syllabus Content</Text>
              {storedSyllabi.length > 0 && (
                <TouchableOpacity onPress={() => setShowSyllabiModal(true)}>
                  <Text style={styles.viewAllText}>
                    View Saved ({storedSyllabi.length})
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {!syllabusUploaded ? (
              <View style={styles.uploadContainer}>
                <TouchableOpacity
                  style={styles.uploadCard}
                  onPress={handleSyllabusUpload}
                  disabled={isGenerating}
                >
                  <Text style={styles.uploadIcon}>📁</Text>
                  <Text style={styles.uploadTitle}>Upload New Syllabus</Text>
                  <Text style={styles.uploadDesc}>PDF, DOC, or TXT format</Text>
                  <View style={styles.uploadButton}>
                    <Text style={styles.uploadButtonText}>Choose File</Text>
                  </View>
                </TouchableOpacity>

                {storedSyllabi.length > 0 && (
                  <TouchableOpacity
                    style={styles.selectStoredCard}
                    onPress={() => setShowSyllabiModal(true)}
                    disabled={isGenerating}
                  >
                    <Text style={styles.selectStoredIcon}>📚</Text>
                    <Text style={styles.selectStoredTitle}>
                      Use Saved Syllabus
                    </Text>
                    <Text style={styles.selectStoredDesc}>
                      {storedSyllabi.length} syllabi available
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : (
              <View style={styles.uploadedCard}>
                <View style={styles.uploadedLeft}>
                  <Text style={styles.uploadedIcon}>🤖</Text>
                  <View style={styles.uploadedInfo}>
                    <Text style={styles.uploadedTitle}>
                      AI Processed Syllabus
                    </Text>
                    <Text style={styles.uploadedDesc}>
                      {modules.length} modules extracted • Saved to Database
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.changeButton}
                  onPress={() => {
                    setSyllabusUploaded(false);
                    setModules([]);
                    setSelectedModules([]);
                    setCurrentSyllabusId("");
                    setSyllabusContent("");
                  }}
                >
                  <Text style={styles.changeButtonText}>Change</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Module Selection */}
          {syllabusUploaded && modules.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Select Subjects/Modules</Text>
                <Text style={styles.selectedCount}>
                  {selectedModules.length} selected
                </Text>
              </View>

              <View style={styles.modulesContainer}>
                {modules.map((module) => (
                  <TouchableOpacity
                    key={module.id}
                    style={[
                      styles.moduleCard,
                      selectedModules.includes(module.id) &&
                        styles.moduleCardSelected,
                    ]}
                    onPress={() => handleModuleSelect(module.id)}
                    disabled={isGenerating}
                  >
                    <View style={styles.moduleLeft}>
                      <Text style={styles.moduleTitle}>{module.name}</Text>
                      <Text style={styles.moduleDetails}>
                        {module.topics.length} topics • {module.weightage}{" "}
                        weightage
                      </Text>
                      {module.description && (
                        <Text style={styles.moduleDescription} numberOfLines={2}>
                          {module.description}
                        </Text>
                      )}
                    </View>
                    <View style={styles.moduleRight}>
                      {selectedModules.includes(module.id) && (
                        <View style={styles.selectedCheckbox}>
                          <Text style={styles.selectedCheckboxText}>✓</Text>
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={styles.selectAllButton}
                onPress={() => setSelectedModules(modules.map((m) => m.id))}
                disabled={isGenerating}
              >
                <Text style={styles.selectAllText}>Select All Modules</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Difficulty Level */}
          {syllabusUploaded && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Difficulty Level</Text>
              </View>

              <View style={styles.difficultyContainer}>
                {difficulties.map((difficulty) => (
                  <TouchableOpacity
                    key={difficulty.id}
                    style={[
                      styles.difficultyCard,
                      { backgroundColor: difficulty.color },
                      selectedDifficulty === difficulty.id &&
                        styles.difficultyCardSelected,
                    ]}
                    onPress={() => setSelectedDifficulty(difficulty.id)}
                    disabled={isGenerating}
                  >
                    <Text style={styles.difficultyIcon}>{difficulty.icon}</Text>
                    <Text style={styles.difficultyTitle}>{difficulty.name}</Text>
                    <Text style={styles.difficultyDesc}>{difficulty.desc}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {/* Paper Configuration */}
          {syllabusUploaded && selectedModules.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Paper Configuration</Text>
              </View>

              <View style={styles.configContainer}>
                <View style={styles.configCard}>
                  <View style={styles.configLeft}>
                    <Text style={styles.configIcon}>⏱️</Text>
                    <View style={styles.configInfo}>
                      <Text style={styles.configTitle}>Duration</Text>
                      <Text style={styles.configValue}>
                        {totalMarks <= 30 ? "1 Hour" : "2½ Hours"}
                      </Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={styles.configButton}
                    onPress={() => {
                      setTempDuration(totalMarks <= 30 ? "1" : "2.5");
                      setShowDurationModal(true);
                    }}
                  >
                    <Text style={styles.configButtonText}>Change</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.configCard}>
                  <View style={styles.configLeft}>
                    <Text style={styles.configIcon}>📊</Text>
                    <View style={styles.configInfo}>
                      <Text style={styles.configTitle}>Total Marks</Text>
                      <Text style={styles.configValue}>{totalMarks} Marks</Text>
                    </View>
                  </View>
                  <TouchableOpacity
                    style={styles.configButton}
                    onPress={() => {
                      setTempMarks(totalMarks.toString());
                      setShowMarksModal(true);
                    }}
                  >
                    <Text style={styles.configButtonText}>Change</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.configCard}>
                  <View style={styles.configLeft}>
                    <Text style={styles.configIcon}>📋</Text>
                    <View style={styles.configInfo}>
                      <Text style={styles.configTitle}>Paper Pattern</Text>
                      <Text style={styles.configValue}>
                        {totalMarks <= 30
                          ? "30 Marks (Insem)"
                          : "70 Marks (Semester)"}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.patternBadge}>
                    <Text style={styles.patternBadgeText}>
                      {totalMarks <= 30 ? "4 Questions" : "8 Questions"}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* Generate Paper Button */}
          {syllabusUploaded && selectedModules.length > 0 && (
            <View style={styles.section}>
              <TouchableOpacity
                style={[
                  styles.normalGenerateButton,
                  isGenerating && styles.generateButtonDisabled,
                ]}
                onPress={handleGeneratePaper}
                disabled={isGenerating}
              >
                <Text style={styles.generateButtonIcon}>
                  {isGenerating ? "⚡" : "🤖"}
                </Text>
                <Text style={styles.generateButtonText}>
                  {isGenerating ? "Generating Paper..." : "Generate Paper"}
                </Text>
              </TouchableOpacity>

              {/* Rate Limiting Notice */}
              <View style={styles.rateLimitNotice}>
                <Text style={styles.rateLimitText}>
                  ⚠️ Using rate-limited free models. Generation may take 2-3 minutes per question.
                </Text>
              </View>
            </View>
          )}
        </ProtectedTeacherComponent>

        {/* Student view for papers */}
        {!isTeacher && (
          <StudentPapersList papers={recentPapers} />
        )}

        {/* Recent Papers - Both teachers and students can see */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {isTeacher ? "Recent Papers" : "Question Papers"}
            </Text>
            <TouchableOpacity onPress={loadRecentPapers}>
              <Octicons name="sync" size={16} color="#333" />
            </TouchableOpacity>
          </View>

          <View style={styles.recentContainer}>
            {recentPapers.length > 0 ? (
              recentPapers.map((paper) => (
                <TouchableOpacity
                  key={paper.id}
                  style={styles.recentCard}
                  onPress={() => {
                    setGeneratedPaper(paper);
                    setShowPaperModal(true);
                  }}
                >
                  <View style={styles.recentLeft}>
                    <Text style={styles.recentTitle}>{paper.title}</Text>
                    <Text style={styles.recentModules}>
                      Pattern:{" "}
                      {paper.questionPattern ||
                        (paper.totalMarks <= 30 ? "30 Marks" : "70 Marks")}
                    </Text>
                    <Text style={styles.recentTime}>
                      {formatDate(paper.createdAt)} •{" "}
                      {paper.questions?.length || 0} questions •{" "}
                      {paper.totalMarks} marks
                    </Text>
                  </View>
                  <View style={styles.recentRight}>
                    <View style={styles.readyBadge}>
                      <Text style={styles.recentBadgeText}>
                        {isTeacher ? "✅ Ready" : "👀 View"}
                      </Text>
                    </View>
                    <TouchableOpacity style={styles.recentAction}>
                      <Octicons name="chevron-right" size={16} color="#666" />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              ))
            ) : (
              <View style={styles.emptyRecentState}>
                <Text style={styles.emptyRecentText}>
                  {isTeacher ? "No papers generated yet" : "No papers available"}
                </Text>
                <Text style={styles.emptyRecentSubtext}>
                  {isTeacher 
                    ? "Create your first question paper by uploading a syllabus" 
                    : "Your teachers haven't generated any papers yet"}
                </Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Generation Progress Modal */}
      <Modal
        visible={isGenerating}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {}}
      >
        <View style={styles.generationModalOverlay}>
          <View style={styles.generationModal}>
            <View style={styles.generationContent}>
              <Text style={styles.generationIcon}>🤖</Text>
              <Text style={styles.generationTitle}>
                Generating Question Paper
              </Text>
              <Text style={styles.generationStatus}>{generationStatus}</Text>

              <View style={styles.generationProgressContainer}>
                <View style={styles.generationProgressBar}>
                  <View
                    style={[
                      styles.generationProgressFill,
                      { width: `${generationProgress}%` },
                    ]}
                  />
                </View>
                <Text style={styles.generationProgressText}>
                  {generationProgress}%
                </Text>
              </View>

              <ActivityIndicator
                size="large"
                color="#FF6B47"
                style={styles.generationLoader}
              />

              <Text style={styles.rateLimitWarning}>
                Using rate-limited API. Please be patient...
              </Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* Download Format Selection Modal */}
      <Modal
        visible={showDownloadModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDownloadModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.downloadModal}>
            <Text style={styles.downloadModalTitle}>
              Download Question Paper
            </Text>
            <Text style={styles.downloadModalDesc}>
              {isTeacher ? "Choose your preferred format:" : "View only - Download not available for students"}
            </Text>

            {isTeacher && (
              <>
                <TouchableOpacity
                  style={styles.downloadOption}
                  onPress={() => downloadAsPDF(generatedPaper!)}
                  disabled={isDownloading}
                >
                  <Text style={styles.downloadOptionIcon}>📄</Text>
                  <View style={styles.downloadOptionInfo}>
                    <Text style={styles.downloadOptionTitle}>PDF Format</Text>
                    <Text style={styles.downloadOptionDesc}>
                      Professional formatted document
                    </Text>
                  </View>
                  {isDownloading && (
                    <ActivityIndicator size="small" color="#FF6B47" />
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.downloadOption}
                  onPress={() => downloadAsDOCX(generatedPaper!)}
                  disabled={isDownloading}
                >
                  <Text style={styles.downloadOptionIcon}>📝</Text>
                  <View style={styles.downloadOptionInfo}>
                    <Text style={styles.downloadOptionTitle}>DOCX Format</Text>
                    <Text style={styles.downloadOptionDesc}>
                      Editable Word document
                    </Text>
                  </View>
                  {isDownloading && (
                    <ActivityIndicator size="small" color="#FF6B47" />
                  )}
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={styles.downloadCancelButton}
              onPress={() => setShowDownloadModal(false)}
              disabled={isDownloading}
            >
              <Text style={styles.downloadCancelText}>
                {isTeacher ? "Cancel" : "Close"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Stored Syllabi Modal */}
      <Modal
        visible={showSyllabiModal}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowSyllabiModal(false)}
      >
        <SafeAreaView style={styles.modalContainer}>
          <StatusBar barStyle="dark-content" backgroundColor="#F0F9FF" />

          <View style={styles.modalHeader}>
            <TouchableOpacity
              style={styles.modalBackButton}
              onPress={() => setShowSyllabiModal(false)}
            >
              <Octicons name="arrow-left" size={24} color="#000" />
            </TouchableOpacity>

            <Text style={styles.modalTitle}>Saved Syllabi</Text>

            <View style={styles.modalRightSpace} />
          </View>

          <ScrollView style={styles.modalContent}>
            {storedSyllabi.map((syllabus) => (
              <TouchableOpacity
                key={syllabus.id}
                style={styles.syllabusCard}
                onPress={() => handleLoadExistingSyllabus(syllabus)}
              >
                <View style={styles.syllabusCardLeft}>
                  <Text style={styles.syllabusCardIcon}>📚</Text>
                  <View style={styles.syllabusCardInfo}>
                    <Text style={styles.syllabusCardTitle}>
                      {syllabus.title}
                    </Text>
                    <Text style={styles.syllabusCardModules}>
                      {syllabus.modules.length} modules:{" "}
                      {syllabus.modules.map((m) => m.name).join(", ")}
                    </Text>
                    <Text style={styles.syllabusCardDate}>
                      Uploaded: {formatDate(syllabus.createdAt)}
                    </Text>
                  </View>
                </View>
                <View style={styles.syllabusCardRight}>
                  <Octicons name="chevron-right" size={20} color="#666" />
                </View>
              </TouchableOpacity>
            ))}

            {storedSyllabi.length === 0 && (
              <View style={styles.emptyState}>
                <Text style={styles.emptyStateText}>
                  No saved syllabi found
                </Text>
                <Text style={styles.emptyStateDesc}>
                  Upload a syllabus to see it here
                </Text>
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Configuration Modals */}
      {/* Duration Modal */}
      <Modal
        visible={showDurationModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDurationModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.configModal}>
            <Text style={styles.configModalTitle}>Set Duration (Hours)</Text>
            <TextInput
              style={styles.configInput}
              value={tempDuration}
              onChangeText={setTempDuration}
              keyboardType="numeric"
              placeholder="Enter hours"
            />
            <View style={styles.configModalButtons}>
              <TouchableOpacity
                style={styles.configCancelButton}
                onPress={() => setShowDurationModal(false)}
              >
                <Text style={styles.configCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.configSaveButton}
                onPress={handleDurationChange}
              >
                <Text style={styles.configSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Marks Modal */}
      <Modal
        visible={showMarksModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowMarksModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.configModal}>
            <Text style={styles.configModalTitle}>Set Total Marks</Text>
            <TextInput
              style={styles.configInput}
              value={tempMarks}
              onChangeText={setTempMarks}
              keyboardType="numeric"
              placeholder="Enter total marks"
            />
            <View style={styles.configModalButtons}>
              <TouchableOpacity
                style={styles.configCancelButton}
                onPress={() => setShowMarksModal(false)}
              >
                <Text style={styles.configCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.configSaveButton}
                onPress={handleMarksChange}
              >
                <Text style={styles.configSaveText}>Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Full-Screen Paper Viewer Modal */}
      <Modal
        visible={showPaperModal}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={() => setShowPaperModal(false)}
      >
        <SafeAreaView style={styles.paperModalContainer}>
          <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

          <View style={styles.paperHeader}>
            <TouchableOpacity
              style={styles.paperBackButton}
              onPress={() => setShowPaperModal(false)}
            >
              <Octicons name="arrow-left" size={24} color="#000" />
            </TouchableOpacity>

            <Text style={styles.paperTitle}>Generated Question Paper</Text>

            {/* {isTeacher && ( */}
              <TouchableOpacity
                style={styles.paperDownloadButton}
                onPress={() => setShowDownloadModal(true)}
              >
                <Octicons name="download" size={20} color="#000" />
              </TouchableOpacity>
            {/* )} */}
            {/* {!isTeacher && <View style={styles.paperDownloadButton} />} */}
          </View>

          {generatedPaper && (
            <ScrollView
              style={styles.paperContent}
              showsVerticalScrollIndicator={false}
            >
              {/* Paper Header Info */}
              <View style={styles.paperInfoCard}>
                <Text style={styles.paperInfoTitle}>
                  {generatedPaper.title}
                </Text>
                <View style={styles.paperInfoRow}>
                  <Text style={styles.paperInfoLabel}>Duration:</Text>
                  <Text style={styles.paperInfoValue}>
                    {generatedPaper.duration}
                  </Text>
                </View>
                <View style={styles.paperInfoRow}>
                  <Text style={styles.paperInfoLabel}>Total Marks:</Text>
                  <Text style={styles.paperInfoValue}>
                    {generatedPaper.totalMarks}
                  </Text>
                </View>
                <View style={styles.paperInfoRow}>
                  <Text style={styles.paperInfoLabel}>Pattern:</Text>
                  <Text style={styles.paperInfoValue}>
                    {generatedPaper.questionPattern ||
                      (generatedPaper.totalMarks <= 30
                        ? "30 Marks (Insem)"
                        : "70 Marks (Semester)")}
                  </Text>
                </View>
                <View style={styles.paperInfoRow}>
                  <Text style={styles.paperInfoLabel}>Difficulty:</Text>
                  <Text style={styles.paperInfoValue}>
                    {generatedPaper.difficulty}
                  </Text>
                </View>
                {!isTeacher && (
                  <View style={styles.studentNotice}>
                    <Text style={styles.studentNoticeText}>
                      👀 Student View - Read Only
                    </Text>
                  </View>
                )}
              </View>

              {/* Instructions */}
              <View style={styles.instructionsCard}>
                <Text style={styles.instructionsTitle}>
                  Instructions to the candidates:
                </Text>
                <Text style={styles.instructionText}>
                  1){" "}
                  {generatedPaper.totalMarks <= 30
                    ? "Answer the question of 1 or 2, 3 or 4."
                    : "Answer Q1 or Q2, Q3 or Q4, Q5 or Q6, Q7 or Q8."}
                </Text>
                <Text style={styles.instructionText}>
                  2) Neat diagrams must be drawn wherever necessary.
                </Text>
                <Text style={styles.instructionText}>
                  3) Figures to the right side indicate full marks.
                </Text>
                <Text style={styles.instructionText}>
                  4) Assume suitable data, if necessary.
                </Text>
              </View>

              {/* Questions - Grouped by main question number */}
              <View style={styles.questionsContainer}>
                {Object.entries(
                  generatedPaper.questions.reduce((acc: any, question) => {
                    const qNum = question.questionNumber || "Q1";
                    if (!acc[qNum]) acc[qNum] = [];
                    acc[qNum].push(question);
                    return acc;
                  }, {})
                ).map(([questionNumber, questions]: [string, any]) => (
                  <View key={questionNumber} style={styles.mainQuestionGroup}>
                    {questions.map((question: any, index: number) => (
                      <View key={question.id} style={styles.questionCard}>
                        <Text style={styles.questionText}>
                          {question.question}
                        </Text>

                        <View style={styles.questionFooter}>
                          <Text style={styles.questionModule}>
                            Subject: {question.module}
                          </Text>
                          <Text style={styles.questionDifficulty}>
                            Type: {question.type}
                          </Text>
                        </View>
                      </View>
                    ))}

                    {/* Add OR separator for pattern matching */}
                    {(questionNumber === "Q1" ||
                      questionNumber === "Q3" ||
                      questionNumber === "Q5" ||
                      questionNumber === "Q7") && (
                      <Text style={styles.orSeparator}>OR</Text>
                    )}
                  </View>
                ))}
              </View>
            </ScrollView>
          )}
        </SafeAreaView>
      </Modal>

      <InfoModal
        visible={showInfo}
        onClose={() => setShowInfo(false)}
        title="Paper Generated!"
        message="Your AI-generated question paper is ready with questions from selected modules."
        buttonText="View Paper"
        onButtonPress={() => {
          setShowInfo(false);
          setShowPaperModal(true);
        }}
      />
    </SafeAreaView>
  );
}

// Complete StyleSheet with all the necessary styles
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  scrollContent: {
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 12,
  },
  headerLeft: {
    flex: 1,
  },
  headerRight: {
    alignItems: "flex-end",
  },
  roleBadge: {
    backgroundColor: "#FF6B47",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  roleText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "IBM-Bold",
  },
  pointsNumber: {
    fontSize: 32,
    fontFamily: "IBM-Bold",
    color: "#000",
    lineHeight: 36,
  },
  grabText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginTop: 4,
  },
  content: {
    flex: 1,
  },
  section: {
    marginBottom: 43,
    paddingHorizontal: 20,
    marginTop: 10,
  },
  statusCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  statusLeft: {
    flex: 1,
  },
  statusTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  statusDesc: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 8,
    lineHeight: 20,
  },
  progressBarContainer: {
    marginTop: 8,
  },
  progressBar: {
    height: 6,
    backgroundColor: "#E5E7EB",
    borderRadius: 3,
    marginBottom: 4,
  },
  progressFill: {
    height: 6,
    backgroundColor: "#FF6B47",
    borderRadius: 3,
  },
  progressText: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#FF6B47",
    textAlign: "right",
  },
  statusRight: {
    width: 60,
    height: 60,
    justifyContent: "center",
    alignItems: "center",
  },
  statusIcon: {
    fontSize: 40,
  },
  
  // No Access Container styles
  noAccessContainer: {
    backgroundColor: "#FFF3E0",

  },
  noAccessIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  noAccessTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#E65100",
    marginBottom: 8,
    textAlign: "center",
  },
  noAccessText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#E65100",
    textAlign: "center",
    lineHeight: 20,
  },

  // Student components
  studentContainer: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
  },
  studentHeader: {
    alignItems: "center",
    marginBottom: 16,
  },
  studentTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 4,
  },
  studentSubtitle: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
  },
  studentPaperCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  paperLeft: {
    flex: 1,
  },
  paperTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  paperInfo: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 2,
  },
  paperSubjects: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#FF6B47",
  },
  paperRight: {
    alignItems: "center",
    gap: 8,
  },
  viewOnlyBadge: {
    backgroundColor: "#E3F2FD",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 10,
    fontFamily: "IBM-Bold",
    color: "#1976D2",
  },
  emptyText: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#666",
    marginBottom: 8,
    textAlign: "center",
  },
  emptySubtext: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#999",
    textAlign: "center",
  },

  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  selectedCount: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#FF6B47",
  },
  viewAllText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#FF6B47",
  },
  uploadContainer: {
    flexDirection: "row",
    gap: 12,
  },
  uploadCard: {
    flex: 1,
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000002b",
    borderWidth: 2,
    borderStyle: "dashed",
  },
  uploadIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  uploadTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
    textAlign: "center",
  },
  uploadDesc: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    marginBottom: 12,
  },
  uploadButton: {
    backgroundColor: "#FF6B47",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
  },
  uploadButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "IBM-Medium",
  },
  selectStoredCard: {
    flex: 1,
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    paddingVertical: 24,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  selectStoredIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  selectStoredTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
    textAlign: "center",
  },
  selectStoredDesc: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
  },
  uploadedCard: {
    backgroundColor: "#E8F5E8",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#4CAF50",
    borderWidth: 2,
  },
  uploadedLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  uploadedIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  uploadedInfo: {
    flex: 1,
  },
  uploadedTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  uploadedDesc: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  changeButton: {
    backgroundColor: "#FF6B47",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  changeButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "IBM-Medium",
  },
  modulesContainer: {
    gap: 12,
  },
  moduleCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  moduleCardSelected: {
    borderColor: "#FF6B47",
    backgroundColor: "#FFF4F0",
  },
  moduleLeft: {
    flex: 1,
  },
  moduleTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  moduleDetails: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 4,
  },
  moduleDescription: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#999",
    fontStyle: "italic",
  },
  moduleRight: {
    width: 24,
    height: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  selectedCheckbox: {
    width: 20,
    height: 20,
    backgroundColor: "#FF6B47",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  selectedCheckboxText: {
    fontSize: 12,
    color: "#FFFFFF",
    fontFamily: "IBM-Bold",
  },
  selectAllButton: {
    backgroundColor: "#000",
    borderRadius: 16,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 8,
  },
  selectAllText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontFamily: "IBM-Medium",
  },
  difficultyContainer: {
    flexDirection: "row",
    gap: 8,
  },
  difficultyCard: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    borderColor: "#0000001a",
    borderWidth: 1,
  },
  difficultyCardSelected: {
    borderColor: "#FF6B47",
    borderWidth: 2,
  },
  difficultyIcon: {
    fontSize: 24,
    marginBottom: 6,
  },
  difficultyTitle: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
    textAlign: "center",
  },
  difficultyDesc: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
  },
  configContainer: {
    gap: 12,
  },
  configCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  configLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  configIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  configInfo: {
    flex: 1,
  },
  configTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  configValue: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  configButton: {
    backgroundColor: "#FF6B47",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  configButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontFamily: "IBM-Medium",
  },
  patternBadge: {
    backgroundColor: "#E8F5E8",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  patternBadgeText: {
    fontSize: 12,
    fontFamily: "IBM-Medium",
    color: "#4CAF50",
  },
  recentContainer: {
    gap: 12,
    marginBottom: 50
  },
  recentCard: {
    backgroundColor: "#F6EFEF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: "#0000002b",
    borderWidth: 2,
  },
  recentLeft: {
    flex: 1,
  },
  recentTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  recentModules: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#FF6B47",
    marginBottom: 2,
  },
  recentTime: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  recentRight: {
    alignItems: "flex-end",
    gap: 8,
  },
  recentBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  readyBadge: {
    backgroundColor: "#E8F5E8",
  },
  recentBadgeText: {
    fontSize: 10,
    fontFamily: "IBM-Regular",
    color: "#000",
  },
  recentAction: {
    padding: 4,
  },
  emptyRecentState: {
    alignItems: "center",
    paddingVertical: 40,
  },
  emptyRecentText: {
    fontSize: 16,
    fontFamily: "IBM-Regular",
    color: "#999",
  },
  emptyRecentSubtext: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#999",
    textAlign: "center",
    marginTop: 4,
  },

  // Normal Generate Button
  normalGenerateButton: {
    backgroundColor: "#000",
    borderRadius: 20,
    paddingVertical: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
  },
   generateButtonDisabled: {
    backgroundColor: "#999",
    opacity: 0.6,
  },
  generateButtonIcon: {
    fontSize: 20,
  },
  generateButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontFamily: "IBM-Medium",
  },
  
  // Rate Limiting Notice
  rateLimitNotice: {
    backgroundColor: "#FFF4E6",
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#FFB74D",
  },
  rateLimitText: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#E65100",
    textAlign: "center",
    lineHeight: 16,
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContainer: {
    flex: 1,
    backgroundColor: "#F0F9FF",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
  },
  modalBackButton: {
    padding: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
  },
  modalRightSpace: {
    width: 40,
  },
  modalContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },

  // Generation Modal
  generationModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  generationModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 30,
    marginHorizontal: 40,
    alignItems: "center",
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  generationContent: {
    alignItems: "center",
  },
  generationIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  generationTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 8,
    textAlign: "center",
  },
  generationStatus: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 20,
  },
  generationProgressContainer: {
    width: 200,
    marginBottom: 20,
  },
  generationProgressBar: {
    height: 8,
    backgroundColor: "#E5E7EB",
    borderRadius: 4,
    marginBottom: 8,
  },
  generationProgressFill: {
    height: 8,
    backgroundColor: "#FF6B47",
    borderRadius: 4,
  },
  generationProgressText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#FF6B47",
    textAlign: "center",
  },
  generationLoader: {
    marginBottom: 16,
  },
  rateLimitWarning: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#E65100",
    textAlign: "center",
    fontStyle: "italic",
  },

  // Download Modal
  downloadModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    marginHorizontal: 40,
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  downloadModalTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 8,
    textAlign: "center",
  },
  downloadModalDesc: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#666",
    marginBottom: 24,
    textAlign: "center",
    lineHeight: 20,
  },
  downloadOption: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F6EFEF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  downloadOptionIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  downloadOptionInfo: {
    flex: 1,
  },
  downloadOptionTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 2,
  },
  downloadOptionDesc: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  downloadCancelButton: {
    backgroundColor: "#E0E0E0",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    marginTop: 8,
  },
  downloadCancelText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#666",
  },

  // Configuration Modals
  configModal: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    marginHorizontal: 40,
    elevation: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  configModalTitle: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 16,
    textAlign: "center",
  },
  configInput: {
    borderWidth: 2,
    borderColor: "#E0E0E0",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    fontFamily: "IBM-Regular",
    marginBottom: 20,
    backgroundColor: "#F9F9F9",
  },
  configModalButtons: {
    flexDirection: "row",
    gap: 12,
  },
  configCancelButton: {
    flex: 1,
    backgroundColor: "#E0E0E0",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  configCancelText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  configSaveButton: {
    flex: 1,
    backgroundColor: "#FF6B47",
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  configSaveText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#FFFFFF",
  },

  // Syllabi Modal
  syllabusCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#E0E0E0",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  syllabusCardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  syllabusCardIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  syllabusCardInfo: {
    flex: 1,
  },
  syllabusCardTitle: {
    fontSize: 16,
    fontFamily: "IBM-Medium",
    color: "#000",
    marginBottom: 4,
  },
  syllabusCardModules: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#FF6B47",
    marginBottom: 2,
    numberOfLines: 2,
  },
  syllabusCardDate: {
    fontSize: 11,
    fontFamily: "IBM-Regular",
    color: "#666",
  },
  syllabusCardRight: {
    padding: 4,
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyStateText: {
    fontSize: 18,
    fontFamily: "IBM-Medium",
    color: "#999",
    marginBottom: 8,
  },
  emptyStateDesc: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#999",
    textAlign: "center",
  },

  // Paper Modal Styles
  paperModalContainer: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  paperHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E0E0E0",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  paperBackButton: {
    padding: 8,
  },
  paperDownloadButton: {
    padding: 8,
    backgroundColor: "#F0F0F0",
    borderRadius: 12,
  },
  paperContent: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
  },

  // Paper Info Card
  paperInfoCard: {
    backgroundColor: "#F0F9FF",
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#E0E0E0",
  },
  paperInfoTitle: {
    fontSize: 20,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 16,
    textAlign: "center",
  },
  paperInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  paperInfoLabel: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#666",
  },
  paperInfoValue: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#000",
  },
  studentNotice: {
    backgroundColor: "#E3F2FD",
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
    alignItems: "center",
  },
  studentNoticeText: {
    fontSize: 14,
    fontFamily: "IBM-Medium",
    color: "#1976D2",
  },

  // Instructions Card
  instructionsCard: {
    backgroundColor: "#FFF4E6",
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#FFB74D",
  },
  instructionsTitle: {
    fontSize: 16,
    fontFamily: "IBM-Bold",
    color: "#000",
    marginBottom: 12,
    textDecorationLine: "underline",
  },
  instructionText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#000",
    marginBottom: 8,
    lineHeight: 20,
  },

  // Questions Container
  questionsContainer: {
    marginBottom: 40,
  },
  mainQuestionGroup: {
    marginBottom: 24,
  },
  questionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: "#E0E0E0",
    elevation: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  questionText: {
    fontSize: 14,
    fontFamily: "IBM-Regular",
    color: "#000",
    lineHeight: 22,
    marginBottom: 12,
    textAlign: "justify",
  },
  questionFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
  },
  questionModule: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#FF6B47",
  },
  questionDifficulty: {
    fontSize: 12,
    fontFamily: "IBM-Regular",
    color: "#666",
    textTransform: "capitalize",
  },
  orSeparator: {
    fontSize: 18,
    fontFamily: "IBM-Bold",
    color: "#FF6B47",
    textAlign: "center",
    backgroundColor: "#FFF4E6",
    paddingVertical: 12,
    paddingHorizontal: 20,
    marginVertical: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FFB74D",
    overflow: "hidden",
  },
});
