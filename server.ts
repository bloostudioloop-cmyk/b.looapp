import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// Lazy-initialize Gemini API to prevent crashes on startup if GEMINI_API_KEY is missing
let aiClient: GoogleGenAI | null = null;
function getAI(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        }
      }
    });
  }
  return aiClient;
}

// Fallback database / definitions for Birthday Flowers
const BIRTHDAY_FLOWERS = [
  {
    flowerName: "藍色繡球花 (Blue Hydrangea)",
    flowerLanguage: "永恆的美滿、謙遜的希望、溫潤的理解",
    personalityDescription: "你擁有一顆如同清晨雨後繡球花般溫潤細膩的心。不愛誇張耀眼，卻在安靜的角落流露着難以忽視的療癒感。在群體中，你是天生的傾聽者，擁有將他人浮躁情緒撫平的溫柔力量。",
    advantages: ["同理心極強，深諳傾聽與陪伴的藝術", "觀察力敏銳，能發現生活中細微的美好", "情感豐富且真實，具有獨特的審美與文藝氣質"],
    growthAdvice: "有時過度在意他人的步伐，會讓你忘記自己呼吸的節奏。在飲食中，你容易將焦慮吞下。試著在感到疲憊時，為自己泡一杯熱茶，什麼都先別想，只專注感受茶湯滑過喉嚨的溫度。",
    soulLesson: "學會對世界溫柔的同時，也把這份溫柔毫無保留地留給自己。"
  },
  {
    flowerName: "滿天星 (Baby's Breath)",
    flowerLanguage: "純潔的愛、默默的守護、清雅的小確幸",
    personalityDescription: "你的存在就像滿天星一樣，輕盈、溫柔、不可或缺。你抗拒宏大敘事與刻意雕琢的精緻，更喜歡自然流淌的善意。懂得在平凡的日子裡釀造幸福，是你不凡的超能力。",
    advantages: ["內心純粹，保持著對世界善意的赤子之心", "隨和體貼，能讓相處的每個人都感到放鬆", "善於營造生活儀式感，在細節處發現閃光點"],
    growthAdvice: "因為善於為他人著想，你常常忽略自己胃部的微小抗議。今天，試著放下手機、關掉電視，把第一口米飯嚼足二十下。聽聽胃的聲音，它是否在對你道謝？",
    soulLesson: "你的微小綻放，本身就是一片宇宙；不需依附於任何人，你已足夠閃耀。"
  },
  {
    flowerName: "白鬱金香 (White Tulip)",
    flowerLanguage: "純潔的情誼、睿智的留白、剛柔並濟的力量",
    personalityDescription: "你擁有高雅簡潔的氣質，像一株生長在北歐陶罐裡的白色鬱金香。你崇尚簡約，懂得「留白」的主張。在複雜的環境中仍能保持獨立思考與平靜的內在核心。",
    advantages: ["思維清晰，能在繁冗中迅速理出乾淨的條理", "品味極佳，崇尚極簡、自然與有質感的極致美學", "外柔內剛，遇事沉著，是朋友心中最信賴的港灣"],
    growthAdvice: "對於完美的追求有時會轉化為飲食時的無形緊繃。當你感到事情失控，試著輕輕撫摸自己的腹部，深呼吸三次。告訴自己：『沒關係，現在這樣就很好了。』",
    soulLesson: "學會接納不完美，讓生命像鬱金香一樣隨四季自然展翼。"
  },
  {
    flowerName: "金盞花 (Marigold)",
    flowerLanguage: "溫暖的晨光、自我修復、澄澈的生命力",
    personalityDescription: "你天生帶有一種陽光灑在亞麻床單上的融融暖意。金盞花象徵強大的修復力，你在經歷挫折後，總能像朝陽般重新升起，擁有自行癒合甚至療癒他人的澄澈能量。",
    advantages: ["韌性極強，逆境中總能找到療癒與復原的養分", "具有天然的幽默感與樂觀，像和煦的小暖爐", "直覺靈敏，能與動植物及自然環境建立和諧共振"],
    growthAdvice: "熱情積極的你，生活步調也容易變快。你可能常在忙碌中把餐食塞得太急。今天試著把餐具放慢，每吃一口，都對大地與製作這頓飯的自己致意，這就是最好的自我照顧。",
    soulLesson: "你的陽光不僅照亮別人，更是一生滋養自己內在花園的泉源。"
  }
];

const LUCKY_FLOWERS = [
  {
    flowerName: "洋甘菊 (Chamomile)",
    flowerLanguage: "在逆境中的堅毅、溫柔的安撫、與焦慮和解",
    emotionReminder: "今天若有些許疲憊，不妨像洋甘菊一樣，深深呼吸，將緊繃的肩膀放鬆。你已經做得非常好了。",
    fortune: {
      relationship: "適合與親近的人訴說感謝，一句簡單的訊息就能為彼此帶來整天的暖意。",
      work: "無須焦躁地推進進度，今天適合整理舊檔案或寫下隨筆，慢工會精細生巧。",
      finance: "財務運勢平穩。今天適合把預算花在提升生活品質的小物上，如一束小黃花或好喝的草本茶。"
    },
    mindfulEatingAdvice: "今天容易因為工作壓力或匆忙而加速進食。試著在餐前喝三口溫水，閉上眼睛靜心十秒，讓身心都準備好迎接食物，這能大大溫柔你的腸胃。",
    luckyColor: "#FBFBF9" // Cream White
  },
  {
    flowerName: "粉櫻花 (Cherry Blossom)",
    flowerLanguage: "生命的絢爛、活在當下的珍貴、溫婉的綻放",
    emotionReminder: "美好的事物往往無須強求。今天允許自己慢下來，去林蔭下或窗邊看一眼隨風飄落的綠葉，生活正悄悄為你準備驚喜。",
    fortune: {
      relationship: "展現你最自然、不刻意的一面。你的不完美反而是最吸引他人的可愛之處。",
      work: "創意的靈感如同春天綻放的櫻花。不要害怕拋出不成熟的點子，它們會激發深層對話。",
      finance: "可能會有溫暖的社交開銷。與喜愛的朋友共享一份漂亮的茶點，在笑聲中，金錢會化為美妙的能量迴圈。"
    },
    mindfulEatingAdvice: "享受每一口甜美與幸福。今天在吃水果或甜點時，仔細觀察它的色澤，嗅聞它的香氣，再用舌尖細細品嚐酸甜度。這種百分百的專注會讓心靈無比富足。",
    luckyColor: "#FFF0F5" // Lavender Blush
  },
  {
    flowerName: "雛菊 (Daisy)",
    flowerLanguage: "純真、心中深藏的美意、生活的詩意覺察",
    emotionReminder: "像雛菊一樣在大地上自由呼吸吧。不去攀比高度，只是安心地在自己的花期裡，以最乾淨的姿態綻放。",
    fortune: {
      relationship: "平淡中見真情。試著為伴侶或家人倒一杯溫水，這樣平實的體貼最能打動人心。",
      work: "今天適合專注於微小而具體的日常工作。一件件安靜地寫完，會帶給你踏實的成就感。",
      finance: "生活中的小確幸花費能讓你心情開朗。買一份簡單天然的麵包或一份文具，這都是很有力量的自我犒賞。"
    },
    mindfulEatingAdvice: "今天試著練習「首口覺察」。當第一口食物送入嘴中時，先不要嚼，閉上眼睛，感受它的質地、溫度：是柔軟、酥脆、溫熱還是清涼？用這個儀式開啟一頓美好的午餐吧。",
    luckyColor: "#D4E2F0" // Baby Blue
  }
];

// Helper: safe JSON response parsing
function safeParseJSON(text: string, fallback: any) {
  try {
    // Basic parser cleanup
    let cleanText = text.replace(/```json/gi, "").replace(/```/g, "").trim();
    return JSON.parse(cleanText);
  } catch (error) {
    console.error("JSON parsing failed, returning fallback:", error);
    return fallback;
  }
}

// REST API Endpoints For Gemini Proxy
app.post("/api/generate-birthday-flower", async (req, res) => {
  const { birthDate, birthTime, gender, userName } = req.body;
  const ai = getAI();

  if (!ai) {
    // Mock Fallback with highly robust parsing for any user-typed manual string
    let birthDateParsedNum = 1;
    if (birthDate) {
      const parsedDate = new Date(birthDate);
      if (!isNaN(parsedDate.getTime())) {
        birthDateParsedNum = parsedDate.getDate();
      } else {
        // Fallback: parse numbers from the typed string
        const numbers = birthDate.match(/\d+/g);
        if (numbers && numbers.length > 0) {
          birthDateParsedNum = parseInt(numbers[numbers.length - 1], 10) || 1;
        } else {
          let hash = 0;
          for (let i = 0; i < birthDate.length; i++) {
            hash = birthDate.charCodeAt(i) + ((hash << 5) - hash);
          }
          birthDateParsedNum = Math.abs(hash) || 1;
        }
      }
    }
    const idx = Math.abs(birthDateParsedNum) % BIRTHDAY_FLOWERS.length;
    const randomFlower = BIRTHDAY_FLOWERS[isNaN(idx) ? 0 : idx];

    return res.json({
      ...randomFlower,
      source: "local-craft-database"
    });
  }

  try {
    const prompt = `
      Please act as an upscale Korean-style therapist, floriography expert, and mindful eating guide. 
      Analyze this birth metadata for User ${userName || "Dear Visitor"}:
      - Birthdate: ${birthDate}
      - Birthtime: ${birthTime || "Not provided"}
      - Gender: ${gender || "Not provided"}

      Generate their custom Korean editorial custom "b'loo Birthday Flower". Make it highly artistic, poetic, matching high-end Korean brands (like Matin Kim, Tamburins, Olive Young). 
      Format the output STRICTLY as a raw JSON string (no enclosing markdown code block other than plain text structure, or single json code block) with the following exact keys:
      {
        "flowerName": "Name of the Birthday Flower in Chinese & English",
        "flowerLanguage": "Floriography of this flower matching 'Bloom with Love' concepts",
        "personalityDescription": "Poetic personal character analysis (Korean magazine tone, extremely warm, gentle, empathetic)",
        "advantages": ["Advantage 1", "Advantage 2", "Advantage 3"],
        "growthAdvice": "Gentle, non-judgmental food and life balance advice. No diet or calorie focus.",
        "soulLesson": "A philosophical soul lesson or life question to walk with."
      }
      Respond ONLY with this valid JSON object, written in elegant Traditional Chinese.
    `;

    const result = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });

    const parsedData = safeParseJSON(result.text, BIRTHDAY_FLOWERS[0]);
    res.json({
      ...parsedData,
      source: "gemini-3.5-flash"
    });
  } catch (err) {
    console.error("Gemini Error:", err);
    const randomFlower = BIRTHDAY_FLOWERS[0];
    res.json({
      ...randomFlower,
      source: "fallback-after-error"
    });
  }
});

app.post("/api/draw-lucky-flower", async (req, res) => {
  const { birthDate, constellation, userName } = req.body;
  const ai = getAI();

  if (!ai) {
    // Mock Fallback
    const randomIndex = Math.floor(Math.random() * LUCKY_FLOWERS.length);
    return res.json({
      ...LUCKY_FLOWERS[randomIndex],
      source: "local-craft-database"
    });
  }

  try {
    const prompt = `
      You are b'loo, a therapeutic Korean app. Generate a dynamic "Lucky Flower Oracle" for today.
      User Profile: Name ${userName || "User"}, Birthdate: ${birthDate || "Unrecorded"}, Constellation: ${constellation || "Cosmic Node"}.
      
      Choose a beautiful healing flower (like lavender, daisy, poppy, cherry blossom, dandelion, lily of the valley, morning glory). 
      Format output strictly as a JSON object in Traditional Chinese with this structure:
      {
        "flowerName": "Flower Name (English & Chinese)",
        "flowerLanguage": "Poetic floral message of love",
        "emotionReminder": "Empathetic comforting message",
        "fortune": {
          "relationship": "How to treat yourself and loved ones today",
          "work": "Inspirational guidance on tasks & focus",
          "finance": "Healthy abundance flow tips"
        },
        "mindfulEatingAdvice": "Warm, reassuring advice regarding mindful eating and self-awareness (e.g. 'If your schedule is packed, pause for 1 minute before lunch to check if you are physically or emotionally hungry.')",
        "luckyColor": "Hex color code matching the aesthetic (pastel/Korean, like #D4E2F0, #FFF0F5, #F5F5DC)"
      }
      Respond only with this JSON. No extra text outside the JSON.
    `;

    const result = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });

    const parsedData = safeParseJSON(result.text, LUCKY_FLOWERS[0]);
    res.json({
      ...parsedData,
      source: "gemini-3.5-flash"
    });
  } catch (err) {
    console.error("Gemini Drawing Error:", err);
    const fallbackFlower = LUCKY_FLOWERS[Math.floor(Math.random() * LUCKY_FLOWERS.length)];
    res.json({
      ...fallbackFlower,
      source: "fallback-after-error"
    });
  }
});

app.post("/api/analyze-eating-diary", async (req, res) => {
  const { mealTitle, mealDescription, emoji, eatingSpeed } = req.body;
  const ai = getAI();

  if (!ai) {
    // Fallback response helper
    return res.json({
      mindfulInsight: `吃下「${mealTitle || "美味的一餐"}」時，你選擇了「${emoji || "平靜"}」的情緒。以「${eatingSpeed === "quick" ? "比較匆忙" : eatingSpeed === "slow" ? "細嚼慢嚥" : "均速"}」的速度進食。
      這是一個極好的自我覺察起點。不論吃得快或慢、多或少，你的每一次記錄都是與身體重新連結的小小練習。今天，試著在晚餐後散步三分鐘，感受風的力量，相信自己的內在花朵正在悄悄茁壯。`,
      selfCareTips: [
        "在吃下下一口食物前，將手上的餐具放下五秒鐘，體會手部的放鬆",
        "今天睡前，輕輕按揉手心，向辛苦一天的四肢道謝"
      ],
      gardenConnection: "這頓具有覺察力的一餐，往你的花園裡注入了一股純淨乾淨的晨露溪水。你的生日花正散發出溫暖的金邊光芒。",
      mindfulnessPoints: eatingSpeed === "slow" ? 40 : 25,
      source: "local-craft-database"
    });
  }

  try {
    const prompt = `
      You are the b'loo Mindful Eating & Inner Floriography companion. 
      Analyze the user's meal log and provide warm, Korean-style poetic, non-diet therapeutic feedback:
      - Meal Title: ${mealTitle}
      - Meal Feeling/Description: ${mealDescription || "No description provided"}
      - Selected State: ${emoji}
      - Eating speed category: ${eatingSpeed}

      Remember, we DO NOT care about fitness, calories, fat, or sizing. We focus solely on mindful eating, loving self-care, and understanding the emotional connection with eating (e.g. eating because of boredom, stress, fatigue, or genuine physical hunger). High-end Korean magazine style (Matin Kim, Tamburins).
      
      Format output strictly as a JSON object in Traditional Chinese:
      {
        "mindfulInsight": "Warm therapeutic insight about this meal and emotional state. Validate their feelings (100-150 words).",
        "selfCareTips": ["Actionable warm self-care tip 1", "Actionable warm self-care tip 2"],
        "gardenConnection": "A delightful floral line describing how this meal has nourished their digital garden.",
        "mindfulnessPoints": 20
      }
      Respond only with this JSON.
    `;

    const result = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json"
      }
    });

    const parsedData = safeParseJSON(result.text, {
      mindfulInsight: "每一餐都是與身體對話的珍貴瞬間。你的飲食記錄蘊含著珍視自我的光澤。加油，慢慢來。",
      selfCareTips: ["睡前深呼吸兩分鐘", "喝一口白開水，感受它洗滌體內的安靜"],
      gardenConnection: "溫和的水分滋養了向日葵，這是一首獻給大地的歌。",
      mindfulnessPoints: 30
    });

    res.json({
      ...parsedData,
      source: "gemini-3.5-flash"
    });
  } catch (err) {
    console.error("Gemini Eating Diary Error:", err);
    res.json({
      mindfulInsight: `吃完「${mealTitle}」後能靜下心寫日記，這本身就是一場無與倫比的自我灌溉。不論當下的情緒是慌亂還是平靜，在 b’loo 的花園裡，每一步都算數。`,
      selfCareTips: [
        "洗手時感受冷水流過指縫的觸覺，帶走多餘的雜念",
        "閉上眼睛，做一次超長呼氣，卸下全身的防備"
      ],
      gardenConnection: "溫柔的泥土包裹著花瓣，這場飲食日記為你的花園帶來一股生機蓬勃的和暖微風。",
      mindfulnessPoints: 20,
      source: "fallback-after-error"
    });
  }
});

// Configure Vite integration for developer hot reload or production asset delivery
async function startServer() {
  // Vite Server middleware or Static delivery
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`b'loo Backend Server running secure on Port ${PORT}`);
  });
}

startServer();
