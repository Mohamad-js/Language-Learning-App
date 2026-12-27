import { openDB } from 'idb';
import quizData from "@/../database/quiz.json";   // ← new

const QUIZ_LIST = quizData[0].data;                // ← new

const normalizeQuiz = (quiz) => {
   if (!quiz) return quiz;
   const multi = quiz.quizData?.multi ?? quiz.multi;
   return multi ? { ...quiz, quizData: { ...quiz.quizData, multi } } : quiz;
};

const findQuizContent = (quizNumber) => {          // ← new
   const found = QUIZ_LIST.find(q => q.quizNumber === quizNumber);
   return found ? normalizeQuiz({ ...found }) : null;
};


export const initDB = async () => {

   return openDB('VocabularyDB', 19, {
      upgrade(db) {
         // Clean up deprecated stores safely
         if (db.objectStoreNames.contains('words')) {
            db.deleteObjectStore('words');
         }

         // Establish 'levels' store securely
         if (!db.objectStoreNames.contains('levels')) {
            const store = db.createObjectStore('levels', {
               keyPath: 'level',
            });

            store.createIndex('level', 'level', { unique: true });
            store.createIndex('status', 'status', { unique: false });
         }

         // Quizzes Store — never delete, or user progress stored on these records is wiped
         if (!db.objectStoreNames.contains('quizzes')) {
            db.createObjectStore('quizzes', {
               keyPath: 'quizNumber',
            });
         }

         // Quiz Results Store
         if (!db.objectStoreNames.contains('quizResults')) {
            db.createObjectStore('quizResults');
         }
      },
   });
};





export const getWordsByLevelAndCategory = async (levelName, categoryName) => {

   const db = await initDB();

   const level = await db.get("levels", levelName);

   if (!level) {
      return [];
   }

   const lesson = level.content.find(
      item => item.category === categoryName
   );

   return lesson?.words || [];
};




export const getAllCategoriesByLevel = async (levelName) => {
   const db = await initDB();

   const level = await db.get("levels", levelName);

   if (!level) {
      return [];
   }

   return level.content.map(
      lesson => lesson.category
   );
};





export const getLessonsByLevel = async (levelName) => {
   const db = await initDB();

   const level = await db.get("levels", levelName);

   if (!level) {
      return [];
   }

   // 1. Create a safe sort key
   // If it's a review (e.g., lessons: "1-5"), grab the "5" and add 0.5 so it sorts as 5.5
   // Create a sort key for every content type
   const getSortKey = (item) => {
      switch (item.type) {

         case "studying":
            return item.lesson;

         case "review": {
            const endLesson = Number(item.lessons.split("-")[1].trim());
            return endLesson + 0.5;
         }

         case "chest":
            // Appears after the review and before the next lesson
            return item.nextLesson - 0.25;

         default:
            return Number.MAX_SAFE_INTEGER;
      }
   };

   // Sort the mixed array of lessons and reviews
   const lessons = [...level.content].sort((a, b) => getSortKey(a) - getSortKey(b));

   // 2. Safely evaluate the 'done' status
   const finalLessons = lessons.map((item) => {
      let isFullyStudied = false;

      if (item.type === 'review') {
         // Reviews don't have a 'words' array. Check their explicit DB status instead.
         isFullyStudied = item.status?.toLowerCase() === 'done';
      } else if (item.words) {
         // Standard lessons check the 'words' array
         isFullyStudied = item.words.every(
            (word) => word.status === "known" || word.status === "unknown"
         );
      }

      // Return the item. If it's fully studied, mark it 'done'. 
      // Otherwise, pass its current status or default to 'waiting'.
      // (Your Words.js UI will upgrade the correct 'waiting' item to 'ready').
      return {
         ...item,
         status: isFullyStudied ? "done" : (item.status?.toLowerCase() || "waiting"),
      };
   });

   return finalLessons;
};






export const getReviewByNumber = async (levelName, reviewNumber) => {
   const db = await initDB();

   const level = await db.get("levels", levelName);

   if (!level || !level.content) {
      return null;
   }

   // Convert the parameter to a number in case it comes in as a string from the URL
   const targetReviewNum = parseInt(reviewNumber, 10);

   // Find the exact item that is both a review and matches the target number
   const reviewData = level.content.find(
      (item) => item.type === "review" && item.review === targetReviewNum
   );

   return reviewData || null;
};






export const updateInteractionStatus = async ({ level, lesson, words = null }) => {

   const db = await initDB();

   const levelData = await db.get("levels", level);

   if (!levelData) {
      throw new Error(`Level "${level}" not found`);
   }

   const lessonIndex = levelData.content.findIndex(
      l => l.lesson === lesson
   );

   if (lessonIndex === -1) {
      throw new Error(`Lesson ${lesson} not found`);
   }

   const lessonData = levelData.content[lessonIndex];

   // Save every word's latest status
   if (words) lessonData.words = words;

   // Lesson is completed
   lessonData.status = "done";


   // Update overall level status
   const completedLessons = levelData.content.filter(
      item => item.status === "done"
   ).length;

   if (completedLessons === levelData.content.length) {
      levelData.status = "done";
   } else if (levelData.status === "waiting") {
      levelData.status = "ready";
   }

   await db.put("levels", levelData);

   return true;
};






export const updateReviewStatus = async ({
   level,
   review,
}) => {

   const db = await initDB();
   
   const levelData = await db.get("levels", level);
   
   if (!levelData) {
      throw new Error(`Level "${level}" not found`);
   }
   
   const reviewData = levelData.content.find(
      item =>
         item.type === "review" &&
         Number(item.review) === Number(review)
   );

   if (!reviewData) {
      throw new Error(
         `Review "${review}" not found in level "${level}"`
      );
   }
   
   reviewData.status = "done";
   console.log("Saving review:", structuredClone(levelData.content));
   
   await db.put("levels", levelData);

   return true;
};






export const getLessonByNumber = async (levelName, lessonNumber) => {

   const db = await initDB();

   const level = await db.get("levels", levelName);

   if (!level) {
      return null;
   }

   const num = Number(lessonNumber);

   return (
      level.content.find(
         item => Number(item.lesson) === num
      ) || null
   );
};




export const resetAllProgress = async () => {

   const db = await initDB();

   const tx = db.transaction("levels", "readwrite");
   const store = tx.objectStore("levels");

   const levels = await store.getAll();

   for (const level of levels) {

      level.status = "waiting";

      for (const item of level.content) {

         item.status = "waiting";

         if (item.type === "studying") {

            for (const word of item.words) {

               word.status = "waiting";

               // Future notes support
               if ("note" in word) {
                  word.note = "";
               }

               if ("notes" in word) {
                  word.notes = [];
               }
            }

         } else if (item.type === "review") {

            // Future review progress reset
            // if ("score" in item) item.score = 0;
            // if ("attempts" in item) item.attempts = 0;
            // if ("completedAt" in item) item.completedAt = null;

         }
      }

      await store.put(level);
   }

   await tx.done;

   return true;
};





export const resetLevelProgress = async (levelName) => {

   const db = await initDB();

   const level = await db.get("levels", levelName);

   if (!level) {
      throw new Error(`Level "${levelName}" not found`);
   }

   level.status = "waiting";

   for (const item of level.content) {

      item.status = "waiting";

      if (item.type === "studying") {

         for (const word of item.words) {

            word.status = "waiting";

            // Future notes support
            if ("note" in word) {
               word.note = "";
            }

            if ("notes" in word) {
               word.notes = [];
            }
         }

      } else if (item.type === "review") {

         // Reserved for future review-specific progress.
         // Example:
         // item.score = 0;
         // item.completedExercises = [];
      }
   }

   await db.put("levels", level);

   return true;
};






export const getAllWordsReview = async () => {
   const db = await initDB();

   const words = await db.getAll('words');

   return words.map(word => ({
      ...word,
      status: word.status || 'waiting'
   }));
};






export const getAllQuizzes = async () => {
   await seedQuizzes()
   const db = await initDB();
   const quizzes = await db.getAll("quizzes");
   return quizzes.sort((a, b) => a.quizNumber - b.quizNumber);
};





export const saveQuizProgress = async (quizNumber, answers) => {
   const db = await initDB()
   const tx = db.transaction("quizzes", "readwrite")
   const store = tx.objectStore("quizzes")

   let quiz = await store.get(quizNumber)

   if (!quiz) {
      quiz = findQuizContent(quizNumber)
      if (!quiz) {
         await tx.done
         throw new Error(`Quiz ${quizNumber} not found in quiz.json`)
      }
   }

   quiz.draftAnswers = answers
   await store.put(quiz)

   await tx.done
   return true
}

export const saveQuizResult = async (quizNumber, userAnswers, userId = null) => {
   const db = await initDB()
   const tx = db.transaction(userId ? ["quizzes", "quizResults"] : ["quizzes"], "readwrite")
   const store = tx.objectStore("quizzes")

   let quiz = await store.get(quizNumber)

   if (!quiz) {
      quiz = findQuizContent(quizNumber)
      if (!quiz) {
         await tx.done
         throw new Error(`Quiz ${quizNumber} not found in quiz.json`)
      }
   }

   quiz.userAnswers = userAnswers
   delete quiz.draftAnswers
   await store.put(quiz)

   // Commit the result and its upload together so closing the PWA cannot lose it.
   if (userId) {
      const attemptId = crypto.randomUUID()
      await tx.objectStore("quizResults").put({
         attemptId, userId, quizNumber, result: userAnswers,
      }, attemptId)
   }

   await tx.done
}

export const queueQuizResult = async (quizNumber, result, userId) => {
   const db = await initDB()
   const attemptId = crypto.randomUUID()
   await db.put("quizResults", { attemptId, userId, quizNumber, result }, attemptId)
}

export const getPendingQuizResults = async (userId) => {
   const db = await initDB()
   const attempts = await db.getAll("quizResults")
   return attempts.filter(attempt => attempt.userId === userId)
}

export const removePendingQuizResult = async (attemptId) => {
   const db = await initDB()
   await db.delete("quizResults", attemptId)
}






// Start a retake in one transaction; there must be no moment when server
// restoration can mistake the quiz for an empty cache and mark it done again.
export const restartQuizProgress = async (quizNumber) => {
   const db = await initDB()
   const tx = db.transaction("quizzes", "readwrite")
   const store = tx.objectStore("quizzes")
   const storedQuiz = await store.get(quizNumber)
   const content = findQuizContent(quizNumber)
   const quiz = normalizeQuiz(storedQuiz ? { ...(content || {}), ...storedQuiz } : content)
   if (!quiz) throw new Error(`Quiz ${quizNumber} not found in quiz.json`)

   delete quiz.userAnswers
   quiz.draftAnswers = {}
   await store.put(quiz)
   await tx.done
}

// Recheck progress inside the write transaction, after any answer/restart
// already saved on this device. Downloaded history must never finalize a draft.
export const restoreQuizResult = async (quizNumber, userAnswers) => {
   const db = await initDB()
   const tx = db.transaction("quizzes", "readwrite")
   const store = tx.objectStore("quizzes")
   const quiz = await store.get(quizNumber) ?? findQuizContent(quizNumber)
   if (!quiz) throw new Error(`Quiz ${quizNumber} not found in quiz.json`)

   if (quiz.draftAnswers || (quiz.userAnswers && new Date(quiz.userAnswers.date) > new Date(userAnswers.date))) {
      await tx.done
      return false
   }

   quiz.userAnswers = userAnswers
   await store.put(quiz)
   await tx.done
   return true
}





export const resetQuizProgress = async (quizNumber) => {
   const db = await initDB()
   const tx = db.transaction("quizzes", "readwrite")
   const store = tx.objectStore("quizzes")

   const quiz = await store.get(quizNumber)

   if (!quiz) {
      await tx.done
      return true
   }

   let changed = false
   if (quiz.userAnswers) { delete quiz.userAnswers; changed = true }
   if (quiz.draftAnswers) { delete quiz.draftAnswers; changed = true }
   if (changed) await store.put(quiz)

   await tx.done
   return true
}





let seedPromise = null;

export const seedQuizzes = async () => {
   if (seedPromise) return seedPromise;

   seedPromise = (async () => {
      const db = await initDB();
      const tx = db.transaction("quizzes", "readwrite");
      const store = tx.objectStore("quizzes");

      const validNumbers = new Set(QUIZ_LIST.map(q => q.quizNumber));

      for (const quiz of QUIZ_LIST) {
         const existing = await store.get(quiz.quizNumber);
         const content = normalizeQuiz(quiz);
         const merged = existing
             ? { ...content, userAnswers: existing.userAnswers, draftAnswers: existing.draftAnswers }
             : content;
         await store.put(merged);
      }

      const allStored = await store.getAll();
      for (const stored of allStored) {
         if (!validNumbers.has(stored.quizNumber)) {
            await store.delete(stored.quizNumber);
         }
      }

      await tx.done;
   })();

   return seedPromise;
};
