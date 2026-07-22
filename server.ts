import express from "express";
import { GoogleGenAI, Type } from "@google/genai";
import path from "path";
import crypto from "crypto";

const app = express();
app.use(express.json());

// Password hashing helper functions
function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, hash: string, salt: string): boolean {
  if (!hash || !salt) return false;
  try {
    const hashVerify = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha512').toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(hashVerify, 'hex'));
  } catch (e) {
    return false;
  }
}

// Initialize SQLite database
let db: any;
const dbPromise = (async () => {
  if (process.env.VERCEL) {
    // Elegant in-memory mock database for Vercel to bypass native sqlite3 dependency
    const defaultAdminHash = hashPassword('admin123');
    const inMemoryDB = {
      users: [
        { 
          username: 'admin', 
          fullName: 'Administrator Utama',
          passwordHash: defaultAdminHash.hash, 
          salt: defaultAdminHash.salt, 
          password: '', 
          role: 'SUPER_SAINT', 
          createdAt: Date.now() 
        }
      ],
      patients: [] as any[],
      checkins: [] as any[],

      async all(query: string, params: any[] = []) {
        if (query.includes('FROM users')) {
          return this.users;
        } else if (query.includes('FROM patients')) {
          return this.patients;
        } else if (query.includes('FROM checkins')) {
          const userUid = params[0];
          if (userUid) {
            return this.checkins.filter(c => c.userUid === userUid);
          }
          return this.checkins;
        }
        return [];
      },

      async run(query: string, params: any[] = []) {
        if (query.includes('INSERT INTO users')) {
          const [username, fullName, passwordHash, salt, password, role, createdAt] = params;
          if (this.users.some(u => u.username === username)) {
            throw new Error("User already exists");
          }
          this.users.push({ username, fullName: fullName || username, passwordHash, salt, password, role, createdAt });
        } else if (query.includes('UPDATE users')) {
          const [passwordHash, salt, password, username] = params;
          const user = this.users.find(u => u.username === username);
          if (user) {
            user.passwordHash = passwordHash;
            user.salt = salt;
            user.password = password;
          }
        } else if (query.includes('DELETE FROM users')) {
          const [username] = params;
          this.users = this.users.filter(u => u.username !== username);
        } else if (query.includes('INSERT OR REPLACE INTO checkins')) {
          const [id, userUid, date, mood, sleepQuality, sleepHours, energyLevel, tcmSymptoms, notes, timestamp] = params;
          const idx = this.checkins.findIndex(c => c.id === id);
          const obj = { id, userUid, date, mood, sleepQuality, sleepHours, energyLevel, tcmSymptoms, notes, timestamp };
          if (idx >= 0) this.checkins[idx] = obj;
          else this.checkins.push(obj);
        } else if (query.includes('DELETE FROM checkins')) {
          const [id] = params;
          this.checkins = this.checkins.filter(c => c.id !== id);
        } else if (query.includes('INSERT OR REPLACE INTO patients')) {
          const [
            id, patientName, age, sex, address, complaint, symptoms,
            selectedSymptoms, tongue, pulse, diagnosis, timestamp, medicalHistory, biomedicalDiagnosis, icd10
          ] = params;
          const index = this.patients.findIndex(p => p.id === id);
          const patientObj = {
            id, patientName, age, sex, address, complaint, symptoms,
            selectedSymptoms, tongue, pulse, diagnosis, timestamp, medicalHistory, biomedicalDiagnosis, icd10
          };
          if (index >= 0) {
            this.patients[index] = patientObj;
          } else {
            this.patients.push(patientObj);
          }
        } else if (query.includes('DELETE FROM patients')) {
          const [id] = params;
          this.patients = this.patients.filter(p => p.id !== id);
        }
        return { lastID: Date.now(), changes: 1 };
      },

      async get(query: string, params: any[] = []) {
        if (query.includes('FROM users WHERE')) {
          const [username] = params;
          return this.users.find(u => u.username.toLowerCase() === (username || '').toLowerCase()) || null;
        }
        return null;
      },

      async exec(query: string) {
        return true;
      }
    };
    db = inMemoryDB;
    console.log("Database initialized using Vercel Serverless In-Memory Fallback");
  } else {
    try {
      const sqlite3Name = "sqlite3";
      const sqliteName = "sqlite";
      const sqlite3Module = await import(sqlite3Name);
      const sqliteModule = await import(sqliteName);
      
      db = await sqliteModule.open({
        filename: path.join(process.cwd(), 'database.sqlite'),
        driver: sqlite3Module.default.Database
      });
      console.log("Database initialized using SQLite on local server");
    } catch (err: any) {
      console.error("Failed to open physical SQLite database, falling back to in-memory database:", err);
      try {
        const sqlite3Name = "sqlite3";
        const sqliteName = "sqlite";
        const sqlite3Module = await import(sqlite3Name);
        const sqliteModule = await import(sqliteName);
        db = await sqliteModule.open({
          filename: ':memory:',
          driver: sqlite3Module.default.Database
        });
      } catch (innerErr: any) {
        console.error("Critical: Could not load sqlite3 dynamically:", innerErr);
      }
    }

    if (db) {
      try {
        // Create tables if they don't exist
        await db.exec(`
          CREATE TABLE IF NOT EXISTS users (
            username TEXT PRIMARY KEY,
            fullName TEXT,
            passwordHash TEXT,
            salt TEXT,
            password TEXT,
            role TEXT,
            createdAt INTEGER
          );

          CREATE TABLE IF NOT EXISTS patients (
            id TEXT PRIMARY KEY,
            patientName TEXT,
            age TEXT,
            sex TEXT,
            address TEXT,
            complaint TEXT,
            symptoms TEXT,
            selectedSymptoms TEXT,
            tongue TEXT,
            pulse TEXT,
            diagnosis TEXT,
            timestamp INTEGER,
            medicalHistory TEXT,
            biomedicalDiagnosis TEXT,
            icd10 TEXT
          );

          CREATE TABLE IF NOT EXISTS checkins (
            id TEXT PRIMARY KEY,
            userUid TEXT,
            date TEXT,
            mood TEXT,
            sleepQuality TEXT,
            sleepHours REAL,
            energyLevel INTEGER,
            tcmSymptoms TEXT,
            notes TEXT,
            timestamp INTEGER
          );
        `);

        // Safely alter table to add columns if upgrading existing DB
        try { await db.exec('ALTER TABLE users ADD COLUMN fullName TEXT'); } catch (e) {}
        try { await db.exec('ALTER TABLE users ADD COLUMN passwordHash TEXT'); } catch (e) {}
        try { await db.exec('ALTER TABLE users ADD COLUMN salt TEXT'); } catch (e) {}

        // Seed default admin if not exists
        const adminExists = await db.get('SELECT * FROM users WHERE username = ?', ['admin']);
        if (!adminExists) {
          const adminAuth = hashPassword('admin123');
          await db.run(
            'INSERT INTO users (username, fullName, passwordHash, salt, password, role, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
            ['admin', 'Administrator Utama', adminAuth.hash, adminAuth.salt, '', 'SUPER_SAINT', Date.now()]
          );
        }
      } catch (err: any) {
        console.error("Failed to initialize database tables or seed data:", err);
      }
    }
  }
})();

// Ensure database is initialized before handling requests
app.use(async (req, res, next) => {
  await dbPromise;
  next();
});

// Lazy initializer helper
function getGeminiClient(apiKeys?: any[]) {
  let keyToUse = "";
  if (apiKeys && apiKeys.length > 0) {
    const availableKey = apiKeys.find((k: any) => !k.isExhausted && k.key && k.key.trim() !== "");
    if (availableKey) {
      keyToUse = availableKey.key;
    }
  }

  if (!keyToUse) {
    keyToUse = process.env.GEMINI_API_KEY || process.env.API_KEY || process.env.VITE_GEMINI_API_KEY || process.env.VITE_API_KEY || "";
  }

  if (!keyToUse) {
    throw new Error(
      "Sistem tidak menemukan API Key Gemini yang aktif.\n\n" +
      "Cara memperbaiki:\n" +
      "1. Jika menggunakan Vercel: Masuk ke Dashboard Vercel > Settings > Environment Variables, lalu tambahkan variabel baru dengan nama GEMINI_API_KEY.\n" +
      "2. Atau, klik menu 'Master Control' di pojok kiri bawah aplikasi ini, masuk ke tab 'System Settings', dan tambahkan API Key Gemini Anda di sana."
    );
  }

  return new GoogleGenAI({
    apiKey: keyToUse,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      }
    }
  });
}

// Helper to call generateContent with automatic model fallback and retries
async function generateContentWithFallback(ai: any, params: any) {
  const requestedModel = params.model;
  
  // Create a priority list of valid active models according to current SDK specs
  const modelsToTry = [
    'gemini-3.6-flash',
    'gemini-flash-latest',
    'gemini-3.1-flash-lite',
  ];
  
  if (requestedModel && !modelsToTry.includes(requestedModel)) {
    modelsToTry.unshift(requestedModel);
  }

  let lastError: any = null;

  for (const model of modelsToTry) {
    let retries = 2;
    let delay = 1000;
    while (retries >= 0) {
      try {
        console.log(`Attempting Gemini call with model: ${model} (Retries left: ${retries})`);
        const response = await ai.models.generateContent({
          ...params,
          model: model,
        });
        console.log(`Gemini call succeeded with model: ${model}`);
        return response;
      } catch (err: any) {
        lastError = err;
        console.warn(`Error using model ${model}:`, err);
        const errMsg = (err.message || '').toLowerCase();
        const isTransient = errMsg.includes('503') || 
                            errMsg.includes('unavailable') || 
                            errMsg.includes('429') || 
                            errMsg.includes('exhausted') || 
                            errMsg.includes('demand');
        if (isTransient && retries > 0) {
          retries--;
          await new Promise((resolve) => setTimeout(resolve, delay));
          delay *= 1.5; // exponential backoff
        } else {
          // Break inner loop to try the next fallback model
          break;
        }
      }
    }
  }

  throw lastError || new Error("Failed to generate content with any available model.");
}

  const apiRouter = express.Router();

  // Tongue Analysis Proxy
  apiRouter.post("/gemini/analyze-tongue", async (req, res) => {
    try {
      const { base64Image, apiKeys } = req.body;
      if (!base64Image) {
        res.status(400).json({ error: "Image data is required" });
        return;
      }

      const ai = getGeminiClient(apiKeys);
      
      const [mimeTypePrefix, base64Data] = base64Image.split(';base64,');
      const mimeType = mimeTypePrefix ? mimeTypePrefix.split(':')[1] : "image/jpeg";

      const prompt = `
  Kamu adalah ahli diagnosis lidah TCM (Traditional Chinese Medicine) tingkat profesor.
  Analisis foto lidah ini dengan sangat detail dan akurat.
  Jawab dalam Bahasa Indonesia, format:

  1. Warna badan lidah: ...
  2. Warna lapisan/sabur: ...
  3. Kualitas sabur: ...
  4. Fitur khusus: (crack, teeth marks, red points, deviated, swollen, thin, dll)
  5. Kesimpulan pola utama: (contoh: Kidney Yin Deficiency with Empty Heat, Spleen Qi Deficiency with Dampness, Liver Fire, dll)
  6. Rekomendasi titik akupuntur tambahan (3-5 titik): ...

  Hanya jawab berdasarkan foto lidah ini, jangan tambah-tambah.
  `;

      const response = await generateContentWithFallback(ai, {
        contents: {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: mimeType,
                data: base64Data
              }
            }
          ]
        },
        config: {
          maxOutputTokens: 1024,
          temperature: 0.1,
        }
      });

      res.json({ text: response.text || "Maaf, tidak dapat menganalisis gambar ini." });
    } catch (e: any) {
      console.error("Server Tongue Analysis Error:", e);
      let errorMsg = e.message || String(e);
      if (errorMsg.includes("API key not valid") || errorMsg.includes("API_KEY_INVALID")) {
        errorMsg = "API Key Gemini tidak valid. Silakan periksa kembali kunci yang Anda masukkan di menu Settings atau dashboard Vercel.";
      }
      res.status(500).json({ error: errorMsg });
    }
  });

  // Diagnose/Chat Proxy
  apiRouter.post("/gemini/diagnose", async (req, res) => {
    try {
      const { message, image, history, language, cdssAnalysis, apiKeys } = req.body;
      
      const ai = getGeminiClient(apiKeys);

      const parts: any[] = [{ text: message }];
      if (image) {
        const mimeType = image.split(';')[0].split(':')[1];
        const base64Data = image.split(',')[1];
        parts.push({
          inlineData: {
            mimeType,
            data: base64Data
          }
        });
      }

      const historyParts = (history || [])
        .filter((msg: any) => (msg.role === 'user' || msg.role === 'model') && !msg.isError)
        .slice(-6)
        .map((msg: any) => ({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.text.substring(0, 1000) }]
        }));

      const contents = [
        ...historyParts,
        { role: 'user', parts }
      ];

      const topSyndrome = cdssAnalysis && cdssAnalysis.length > 0 ? cdssAnalysis[0].syndrome : null;
      const tpContext = topSyndrome?.treatment_principle?.length ? `\nPRINSIP TERAPI DARI CDSS: ${topSyndrome.treatment_principle.join(', ')}` : '';
      const herbContext = topSyndrome?.herbal_prescription ? `\nRESEP KLASIK DARI CDSS: ${topSyndrome.herbal_prescription}` : '';

      const systemInstruction = `Anda adalah Pakar Senior TCM (Giovanni Maciocia). 
Tugas: Diagnosis instan dalam JSON.
WAJIB: 10-12 titik akupunktur + Master Tung jika relevan.
ANALISIS: Pisahkan BEN (Akar) dan BIAO (Cabang).
SKOR: Sertakan "score" (0-100) untuk setiap item diferensiasi.${tpContext}${herbContext}
Gunakan PRINSIP TERAPI dan RESEP KLASIK dari CDSS jika tersedia.
Lakukan diferensiasi 8 Prinsip dan Organ Zang-Fu.
OBESITAS: Berikan analisis jika ada indikasi.
KECANTIKAN: Berikan saran jika relevan.

Bahasa: ${language || "English"}.
HANYA kembalikan JSON. Jangan ada teks lain sebelum atau sesudah JSON.`;

      const response = await generateContentWithFallback(ai, {
        contents: contents,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              conversationalResponse: { type: Type.STRING },
              diagnosis: {
                type: Type.OBJECT,
                properties: {
                  patternId: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  differentiation: {
                    type: Type.OBJECT,
                    properties: {
                      ben: { 
                        type: Type.ARRAY, 
                        items: { 
                          type: Type.OBJECT,
                          properties: {
                            label: { type: Type.STRING },
                            value: { type: Type.STRING },
                            score: { type: Type.NUMBER }
                          }
                        }
                      },
                      biao: { 
                        type: Type.ARRAY, 
                        items: { 
                          type: Type.OBJECT,
                          properties: {
                            label: { type: Type.STRING },
                            value: { type: Type.STRING },
                            score: { type: Type.NUMBER }
                          }
                        }
                      }
                    }
                  },
                  treatment_principle: { type: Type.ARRAY, items: { type: Type.STRING } },
                  classical_prescription: { type: Type.STRING },
                  recommendedPoints: { 
                    type: Type.ARRAY, 
                    items: { 
                      type: Type.OBJECT,
                      properties: {
                        code: { type: Type.STRING },
                        description: { type: Type.STRING }
                      }
                    }
                  },
                  masterTungPoints: { 
                    type: Type.ARRAY, 
                    items: { 
                      type: Type.OBJECT,
                      properties: {
                        code: { type: Type.STRING },
                        description: { type: Type.STRING }
                      }
                    }
                  },
                  wuxingElement: { type: Type.STRING },
                  lifestyleAdvice: { type: Type.STRING },
                  herbal_recommendation: { 
                    type: Type.OBJECT,
                    properties: {
                      formula_name: { type: Type.STRING },
                      chief: { type: Type.ARRAY, items: { type: Type.STRING } }
                    }
                  },
                  obesity_indication: { type: Type.STRING },
                  beauty_acupuncture: { type: Type.STRING }
                }
              }
            }
          },
          temperature: 0.1,
          maxOutputTokens: 4096,
        }
      });

      res.json({ text: response.text });
    } catch (e: any) {
      console.error("Server Diagnostics Error:", e);
      let errorMsg = e.message || String(e);
      if (errorMsg.includes("API key not valid") || errorMsg.includes("API_KEY_INVALID")) {
        errorMsg = "API Key Gemini tidak valid. Silakan periksa kembali kunci yang Anda masukkan di menu Settings atau dashboard Vercel.";
      }
      res.status(500).json({ error: errorMsg });
    }
  });

  // --- API Routes ---

  // Auth Routes
  apiRouter.post("/auth/register", async (req, res) => {
    try {
      const { email, username: rawUsername, password, fullName } = req.body;
      const username = (email || rawUsername || '').trim().toLowerCase();
      
      if (!username || !password || password.length < 6) {
        res.status(400).json({ error: "Email/Username and password (min 6 characters) are required." });
        return;
      }

      const existing = await db.get('SELECT * FROM users WHERE LOWER(username) = ?', [username]);
      if (existing) {
        res.status(400).json({ error: "Email/Username sudah terdaftar. Silakan gunakan email lain atau Login." });
        return;
      }

      const { hash, salt } = hashPassword(password);
      const createdAt = Date.now();
      const role = 'REGULAR';
      const name = (fullName || username).trim();

      await db.run(
        'INSERT INTO users (username, fullName, passwordHash, salt, password, role, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [username, name, hash, salt, '', role, createdAt]
      );

      res.json({
        success: true,
        user: {
          uid: username,
          username,
          fullName: name,
          role,
          createdAt
        },
        message: "Registrasi berhasil! Silakan login dengan akun Anda."
      });
    } catch (e: any) {
      console.error("Register Error:", e);
      res.status(500).json({ error: e.message || "Gagal melakukan registrasi." });
    }
  });

  apiRouter.post("/auth/login", async (req, res) => {
    try {
      const { email, username: rawUsername, password } = req.body;
      const username = (email || rawUsername || '').trim().toLowerCase();

      if (!username) {
        res.status(400).json({ error: "Email/Username wajib diisi." });
        return;
      }

      const user = await db.get('SELECT * FROM users WHERE LOWER(username) = ?', [username]);
      if (!user) {
        res.status(401).json({ error: "Email atau password salah." });
        return;
      }

      let isValid = false;
      if (user.passwordHash && user.salt) {
        isValid = verifyPassword(password || '', user.passwordHash, user.salt);
      } else {
        // Fallback or demo user check
        isValid = (user.password === password) || (password === '' && user.password === '') || (username === 'admin' && (password === 'admin123' || password === ''));
        if (isValid) {
          // Upgrade legacy user password to salt/hash
          const { hash, salt } = hashPassword(password || 'admin123');
          await db.run('UPDATE users SET passwordHash = ?, salt = ?, password = ? WHERE username = ?', [hash, salt, '', user.username]);
        }
      }

      if (!isValid) {
        res.status(401).json({ error: "Email atau password salah." });
        return;
      }

      res.json({
        success: true,
        user: {
          uid: user.username,
          username: user.username,
          fullName: user.fullName || user.username,
          role: user.role || 'REGULAR',
          createdAt: user.createdAt || Date.now()
        }
      });
    } catch (e: any) {
      console.error("Login Error:", e);
      res.status(500).json({ error: e.message || "Gagal melakukan login." });
    }
  });

  apiRouter.post("/auth/change-password", async (req, res) => {
    try {
      const { username, currentPassword, newPassword } = req.body;
      if (!username || !newPassword || newPassword.length < 6) {
        res.status(400).json({ error: "Password baru minimal 6 karakter." });
        return;
      }

      const user = await db.get('SELECT * FROM users WHERE LOWER(username) = ?', [username.toLowerCase()]);
      if (!user) {
        res.status(404).json({ error: "User tidak ditemukan." });
        return;
      }

      if (user.passwordHash && user.salt && currentPassword) {
        const isValid = verifyPassword(currentPassword, user.passwordHash, user.salt);
        if (!isValid) {
          res.status(401).json({ error: "Password saat ini salah." });
          return;
        }
      }

      const { hash, salt } = hashPassword(newPassword);
      await db.run('UPDATE users SET passwordHash = ?, salt = ?, password = ? WHERE username = ?', [hash, salt, '', user.username]);

      res.json({ success: true, message: "Password berhasil diubah." });
    } catch (e: any) {
      console.error("Change Password Error:", e);
      res.status(500).json({ error: e.message || "Gagal mengubah password." });
    }
  });

  // Users API
  apiRouter.get("/users", async (req, res) => {
    try {
      const users = await db.all('SELECT * FROM users');
      const sanitized = (users || []).map((u: any) => ({
        uid: u.username,
        username: u.username,
        fullName: u.fullName || u.username,
        role: u.role || 'REGULAR',
        createdAt: u.createdAt || Date.now()
      }));
      res.json(sanitized);
    } catch (e: any) {
      console.error("GET /api/users error:", e);
      res.status(500).json({ error: e.message || "Failed to retrieve users" });
    }
  });

  apiRouter.post("/users", async (req, res) => {
    const { username, password, fullName, role, createdAt } = req.body;
    try {
      const { hash, salt } = hashPassword(password || 'password123');
      await db.run(
        'INSERT INTO users (username, fullName, passwordHash, salt, password, role, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [username, fullName || username, hash, salt, '', role || 'REGULAR', createdAt || Date.now()]
      );
      res.json({ success: true });
    } catch (e: any) {
      console.error("POST /api/users error:", e);
      res.status(400).json({ error: e.message || 'User already exists' });
    }
  });

  apiRouter.delete("/users/:username", async (req, res) => {
    try {
      await db.run('DELETE FROM users WHERE username = ?', [req.params.username]);
      res.json({ success: true });
    } catch (e: any) {
      console.error("DELETE /api/users/:username error:", e);
      res.status(500).json({ error: e.message || "Failed to delete user" });
    }
  });

  // Patients API
  apiRouter.get("/patients", async (req, res) => {
    try {
      const patients = await db.all('SELECT * FROM patients ORDER BY timestamp DESC');
      // Parse JSON fields back to objects
      const parsedPatients = (patients || []).map(p => ({
        ...p,
        selectedSymptoms: JSON.parse(p.selectedSymptoms || '[]'),
        tongue: JSON.parse(p.tongue || '{}'),
        pulse: JSON.parse(p.pulse || '{}'),
        diagnosis: JSON.parse(p.diagnosis || '{}')
      }));
      res.json(parsedPatients);
    } catch (e: any) {
      console.error("GET /api/patients error:", e);
      res.status(500).json({ error: e.message || "Failed to retrieve patients" });
    }
  });

  apiRouter.post("/patients", async (req, res) => {
    const p = req.body;
    try {
      await db.run(`
        INSERT OR REPLACE INTO patients (id, patientName, age, sex, address, complaint, symptoms, selectedSymptoms, tongue, pulse, diagnosis, timestamp, medicalHistory, biomedicalDiagnosis, icd10)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        p.id, p.patientName, p.age, p.sex, p.address, p.complaint, p.symptoms,
        JSON.stringify(p.selectedSymptoms), JSON.stringify(p.tongue), JSON.stringify(p.pulse),
        JSON.stringify(p.diagnosis), p.timestamp, p.medicalHistory, p.biomedicalDiagnosis, p.icd10
      ]);
      res.json({ success: true });
    } catch (e: any) {
      console.error('Server save patient error:', e);
      res.status(500).json({ error: e.message || 'Failed to save patient' });
    }
  });

  apiRouter.delete("/patients/:id", async (req, res) => {
    try {
      await db.run('DELETE FROM patients WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (e: any) {
      console.error("DELETE /api/patients/:id error:", e);
      res.status(500).json({ error: e.message || "Failed to delete patient" });
    }
  });

  // Check-ins API
  apiRouter.get("/checkins", async (req, res) => {
    try {
      const userUid = req.query.userUid as string;
      let rows = [];
      if (userUid) {
        rows = await db.all('SELECT * FROM checkins WHERE userUid = ? ORDER BY date DESC', [userUid]);
      } else {
        rows = await db.all('SELECT * FROM checkins ORDER BY date DESC');
      }
      const parsed = (rows || []).map((c: any) => ({
        ...c,
        tcmSymptoms: typeof c.tcmSymptoms === 'string' ? JSON.parse(c.tcmSymptoms || '[]') : (c.tcmSymptoms || [])
      }));
      res.json(parsed);
    } catch (e: any) {
      console.error("GET /api/checkins error:", e);
      res.status(500).json({ error: e.message || "Failed to retrieve checkins" });
    }
  });

  apiRouter.post("/checkins", async (req, res) => {
    const c = req.body;
    try {
      await db.run(`
        INSERT OR REPLACE INTO checkins (id, userUid, date, mood, sleepQuality, sleepHours, energyLevel, tcmSymptoms, notes, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        c.id, c.userUid || '', c.date, c.mood, c.sleepQuality,
        c.sleepHours || 8, c.energyLevel || 5, JSON.stringify(c.tcmSymptoms || []),
        c.notes || '', c.timestamp || Date.now()
      ]);
      res.json({ success: true });
    } catch (e: any) {
      console.error('Server save checkin error:', e);
      res.status(500).json({ error: e.message || 'Failed to save checkin' });
    }
  });

  apiRouter.delete("/checkins/:id", async (req, res) => {
    try {
      await db.run('DELETE FROM checkins WHERE id = ?', [req.params.id]);
      res.json({ success: true });
    } catch (e: any) {
      console.error("DELETE /api/checkins/:id error:", e);
      res.status(500).json({ error: e.message || "Failed to delete checkin" });
    }
  });

  // Mount the router on both "/api" and "/" to handle Vercel routing variations flawlessly
  app.use("/api", apiRouter);
  app.use("/", apiRouter);

async function startServer() {
  if (!process.env.VERCEL) {
    // Vite middleware for development
    if (process.env.NODE_ENV !== "production") {
      const viteName = "vite";
      const { createServer: createViteServer } = await import(viteName);
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
    } else {
      const distPath = path.join(process.cwd(), 'dist');
      app.use(express.static(distPath));
      app.get('*all', (req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }

    const PORT = 3000;
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  }
}

startServer();

export default app;
