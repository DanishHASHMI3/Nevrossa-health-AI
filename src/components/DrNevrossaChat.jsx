import React, { useState, useEffect, useRef } from 'react';

// Multilingual Clinical Knowledge Base with native clinical terminology
const KNOWLEDGE_RESPONSES = {
  'en-US': {
    welcome:
      'Hello Alex. I am Dr. Nevrossa AI, your clinical intelligence officer. I monitor your cardiac telemetry, biomechanics, lab biomarkers, and medical claims in real time. Speak or type in any language—I will automatically detect it. How may I assist your health or performance today?',
    fatigue:
      'Clinical correlation found: Your 7-day HRV (RMSSD) is 48ms against a 55ms baseline, pointing to accumulated autonomic nervous system fatigue.<br><br><strong>Clinical Prescription:</strong><br>• Limit today to 50 min Zone 2 aerobic volume (Target HR 138-148 bpm).<br>• 0% incline on soft gravel or rubber track.<br>• Target 3L fluid intake with 500mg sodium / potassium electrolytes.<br>• Avoid caffeine after 14:00 to protect deep sleep architecture.',
    knee:
      '<strong>Clinical Differential Assessment (Knee Pain):</strong><br>1. <em>Primary Suspect:</em> Iliotibial Band Friction Syndrome (ICD-10: M76.31). Typical presentation: Lateral pain peaking during foot-strike at ~30° flexion.<br>2. <em>Secondary Differential:</em> Lateral meniscus tear or patellofemoral tracking syndrome.<br><br><strong>Immediate Action Plan:</strong> Cease downhill running for 72 hours. Do NOT take NSAIDs if tendon healing is prioritized. Perform Ober stretch and foam-roll the tensor fasciae latae (TFL).',
    insurance:
      'Your <strong>BlueCross BlueShield PPO</strong> is active and in-network.<br>• Current Deductible Met: <strong>$450 / $1,500</strong> (30%).<br>• Out-of-Pocket Max: <strong>$1,240 / $5,000</strong>.<br>• Office Copay (CPT 99214): <strong>$37.00</strong>.<br>• Preventive care & Annual screenings: <strong>100% Covered ($0 copay)</strong>.',
    labs:
      'Your Comprehensive Metabolic Panel shows optimal glycemic regulation (HbA1c: 5.2%) and favorable lipids (Total Cholesterol: 178 mg/dL). Note: <strong>Vitamin D is borderline at 32 ng/mL</strong>. Supplementing 2,000 IU Vitamin D3 daily with dietary fats is clinically recommended for bone density and muscle power.',
    redFlag:
      '<strong class="text-rose-600"><i class="fa-solid fa-triangle-exclamation mr-1"></i>RED FLAG CLINICAL EMERGENCY:</strong><br>Your description indicates potential acute cardiorespiratory distress. Stop all exertion immediately. Call Emergency Services (911 / 112) or proceed to the nearest emergency department. Telemetry event logged.',
    default:
      'I have cross-referenced your patient file (ID: #NV-2847193), continuous Lead II ECG, and lab history. To provide precise clinical guidance, could you specify the location, onset, and severity (0-10) of any symptoms you are experiencing?',
  },
  'ur-PK': {
    welcome:
      'السلام علیکم Alex! میں ڈاکٹر نیوروسا AI ہوں۔ میں آپ کے کارڈیک ڈیٹا، ای سی جی، لیب ٹیسٹ اور انشورنس کا خودکار تجزیہ کر رہا ہوں۔ آپ کسی بھی زبان میں بول سکتے ہیں، میں زبان کی خودکار شناخت کروں گا۔ میں آپ کی کیا مدد کر سکتا ہوں؟',
    fatigue:
      'آپ کی تھکاوٹ ڈیٹا کے عین مطابق ہے: آپ کی 7 روزہ HRV کم ہو کر 48ms ہو گئی ہے (نارمل بیس لائن: 55ms)۔<br><br><strong>طبی نسخہ:</strong><br>• آج صرف زون 2 میں 50 منٹ ہلکی جاگنگ کریں (دل کی دھڑکن 138-148 BPM تک محدود رکھیں)۔<br>• ڈھلوان پر دوڑنے سے گریز کریں۔<br>• پانی اور الیکٹرولائٹس کا زیادہ استعمال کریں۔<br>• دوپہر 2 بجے کے بعد کیفین سے پرہیز کریں تاکہ گہری نیند محفوظ رہے۔',
    knee:
      '<strong>گھٹنے کے درد کی طبی تشخیص:</strong><br>1. <em>بنیادی شبہ:</em> آئیلیوٹبیل بینڈ سنڈروم (ICD-10: M76.31)۔ پاؤں زمین پر پڑنے اور 30 ڈگری موڑ پر باہر کی طرف درد۔<br>2. <em>ثانوی امکان:</em> مینسکس یا پیٹیلوفیمورل جوڑ کا دباؤ۔<br><br><strong>فوری تدابیر:</strong> ڈھلوان پر دوڑنا 72 گھنٹوں کے لیے روک دیں، برف کی ٹکور کریں اور TFL پٹھوں کی اسٹریچنگ کریں۔',
    insurance:
      'آپ کا <strong>BlueCross BlueShield PPO</strong> انشورنس فعال ہے:<br>• سالانہ ڈیکٹیبل: $450 ادا ہو چکا ہے ($1,500 میں سے)۔<br>• آؤٹ آف پاکٹ حد: $1,240 / $5,000۔<br>• ڈاکٹر کے چیک اپ (CPT 99214) کا کوپے صرف <strong>$37.00</strong> ہے۔<br>• حفاظتی ٹیسٹ 100 فیصد مفت ہیں۔',
    labs:
      'آپ کے میٹابولک بلڈ پینل کے نتائج اچھے ہیں: شوگر (HbA1c: 5.2%) بالکل نارمل ہے۔ لیکن <strong>وٹامن ڈی 32 ng/mL پر بارڈر لائن ہے</strong>۔ روزانہ 2,000 IU وٹامن D3 لینا تجویز کیا جاتا ہے۔',
    redFlag:
      '<strong class="text-rose-600"><i class="fa-solid fa-triangle-exclamation mr-1"></i>ہنگامی طبی انتباہ (ریڈ فلیگ):</strong><br>سینے میں شدید درد، سانس پھولنا یا بے ہوشی دل کی نالیوں کی ایمرجنسی کی علامت ہو سکتی ہے۔ فوراً تمام سرگرمیاں روکیں اور ایمرجنسی سروسز (911 / 112) سے رابطہ کریں یا قریبی ہسپتال پہنچیں۔',
    default:
      'میں نے آپ کا میڈیکل ریکارڈ چیک کر لیا ہے۔ براہ کرم اپنی علامات، ان کا آغاز اور شدت (0 سے 10 تک) بتائیں تاکہ درست رہنمائی کی جا سکے۔',
  },
  'hi-IN': {
    welcome:
      'नमस्ते Alex! मैं डॉ. नेवरोसा AI हूँ। मैं आपके विटल्स, लीड II ईसीजी, लैब बायोमार्कर और बीमा क्लेम की वास्तविक समय में निगरानी कर रहा हूँ। आप किसी भी भाषा में बोल सकते हैं, भाषा अपने आप पहचानी जाएगी।',
    fatigue:
      'आपकी थकान आपके शारीरिक डेटा से मेल खाती है: आपकी 7-दिवसीय HRV घटकर 48ms रह गई है (सामान्य: 55ms)।<br><br><strong>चिकित्सीय सलाह:</strong><br>• आज केवल 50 मिनट ज़ोन 2 में हल्का कार्डियो करें (हृदय गति 138-148 BPM)।<br>• पर्याप्त पानी और इलेक्ट्रोलाइट्स लें।<br>• रात को पूरी 8 घंटे की नींद लें।',
    knee:
      '<strong>घुटने के दर्द का निदान:</strong><br>1. <em>मुख्य संभावना:</em> इलियोटिबियल बैंड सिंड्रोम (ICD-10: M76.31)।<br>2. <em>अन्य संभावना:</em> मेनिस्कस खिंचाव।<br><br><strong>उपचार:</strong> 72 घंटे तक ढलान पर दौड़ने से बचें और बर्फ लगाएं।',
    insurance:
      'आपका <strong>BlueCross BlueShield PPO</strong> बीमा सक्रिय है। डॉक्टर विज़िट का खर्च केवल <strong>$37.00</strong> है और वार्षिक स्क्रीनिंग 100% कवर्ड है।',
    labs:
      'आपके रक्त परीक्षण में ब्लड शुगर (HbA1c 5.2%) बिल्कुल ठीक है। <strong>विटामिन डी 32 ng/mL</strong> पर कम है, दैनिक सप्लीमेंट लेना अनुशंसित है।',
    redFlag:
      '<strong class="text-rose-600"><i class="fa-solid fa-triangle-exclamation mr-1"></i>आपातकालीन चिकित्सा चेतावनी:</strong><br>छाती में दबाव या सांस लेने में अत्यधिक कठिनाई दिल के दौरे का संकेत हो सकती है। तुरंत 108/911 पर कॉल करें या नजदीकी आपातकालीन कक्ष में जाएं।',
    default:
      'मैंने आपकी मेडिकल फ़ाइल देख ली है। कृपया अपने दर्द की जगह और तीव्रता (0-10) विस्तार से बताएं।',
  },
  'de-DE': {
    welcome:
      'Guten Tag Alex. Ich bin Dr. Nevrossa KI, Ihre medizinische Überwachungsintelligenz. Sprechen oder schreiben Sie in jeder Sprache – ich erkenne sie automatisch. Wie kann ich heute helfen?',
    fatigue:
      'Klinischer Befund bestätigt: Ihre 7-Tage-HRV (RMSSD) liegt bei 48ms gegenüber 55ms Baseline. Dies zeigt eine vegetative Erschöpfung des Nervensystems.<br><br><strong>Klinische Verschreibung:</strong><br>• Heute maximal 50 Minuten Zone 2 Grundlagentraining (Puls 138-148 bpm).<br>• Keine Steigungen laufen.<br>• 3 Liter Flüssigkeit mit Elektrolyten zuführen.',
    knee:
      '<strong>Differentialdiagnostik Knieschmerz:</strong><br>1. <em>Hauptverdacht:</em> Iliotibiales Bandsyndrom (ICD-10: M76.31). Typischer Schmerz an der Knieaußenseite bei 30° Beugung.<br>2. <em>Sekundär:</em> Meniskusläsion.<br><br><strong>Sofortmaßnahme:</strong> 72 Stunden kein Bergablaufen, TFL dehnen und kühlen.',
    insurance:
      'Ihre <strong>BlueCross BlueShield PPO</strong> Versicherung ist aktiv und im Netzwerk.<br>• Eigenanteil Praxisbesuch (CPT 99214): <strong>37,00 $</strong>.<br>• Vorsorgeuntersuchungen: <strong>100 % erstattet</strong>.',
    labs:
      'Ihr Stoffwechselprofil ist stabil (HbA1c: 5,2 %, Cholesterin: 178 mg/dL). <strong>Vitamin D ist mit 32 ng/mL grenzwertig</strong>. Eine tägliche Supplementierung von 2.000 IE D3 wird empfohlen.',
    redFlag:
      '<strong class="text-rose-600"><i class="fa-solid fa-triangle-exclamation mr-1"></i>KLINISCHER NOTFALL:</strong><br>Ihre Symptome deuten auf ein akutes kardiopulmonales Ereignis hin. Brechen Sie jede Anstrengung sofort ab. Rufen Sie den Notruf (112 / 911) an.',
    default:
      'Ihre Vitalwerte und Befunde sind geladen. Bitte beschreiben Sie Lokalisation, Dauer und Stärke (0-10) Ihrer Beschwerden.',
  },
  'es-ES': {
    welcome:
      'Hola Alex. Soy la Dra. Nevrossa IA. Detecto automáticamente tu idioma materno en voz o texto. ¿En qué te ayudo hoy con tu salud o entrenamiento?',
    fatigue:
      'Tu fatiga coincide con tus datos fisiológicos: Tu VFC (HRV) bajó a 48 ms (línea base: 55 ms). <strong>Prescripción:</strong> Hoy solo carrera suave en Zona 2 (FC 138-148 bpm) por 50 min. Duerme 8 horas.',
    knee:
      '<strong>Evaluación de rodilla:</strong> Alta probabilidad de Síndrome de la Banda Iliotibial (CIE-10: M76.31). Suspende carreras en bajada por 72 horas y aplica hielo.',
    insurance:
      'Tu seguro BlueCross PPO está activo. Copago por consulta médica: $37.00. Deducible cubierto al 30%.',
    labs:
      'Perfil metabólico óptimo (HbA1c: 5.2%). <strong>Vitamina D en 32 ng/mL</strong> (límite bajo). Se aconseja suplementar con 2.000 UI diarias.',
    redFlag:
      '<strong class="text-rose-600"><i class="fa-solid fa-triangle-exclamation mr-1"></i>EMERGENCIA CLÍNICA:</strong><br>Dolor en el pecho o asfixia repentina requiere atención hospitalaria urgente. Llama al 911 o 112 de inmediato.',
    default:
      'He revisado tu expediente médico. Por favor describe tus síntomas específicos para una orientación precisa.',
  },
  'fr-FR': {
    welcome:
      'Bonjour Alex. Je suis Dr. Nevrossa IA. La détection linguistique automatique est active. Comment puis-je vous aider aujourd’hui?',
    fatigue:
      'Votre HRV a diminué à 48ms (normale: 55ms). <strong>Prescription:</strong> Entraînement aérobie modéré Zone 2 aujourd’hui (50 min, FC 138-148 bpm).',
    knee:
      "Douleur au genou: Forte suspicion du syndrome de l'essuie-glace (CIM-10: M76.31). Repos relatif et étirements du TFL.",
    insurance:
      'Votre assurance BlueCross PPO est active. Quote-part consultation: $37.00.',
    labs:
      'Bilan biologique optimal. Vitamine D limite à 32 ng/mL. Prise recommandée de 2 000 UI par jour.',
    redFlag:
      '<strong class="text-rose-600"><i class="fa-solid fa-triangle-exclamation mr-1"></i>URGENCE MÉDICALE:</strong><br>Douleur thoracique intense ou détresse respiratoire. Composez le 15 / 112 / 911 immédiatement.',
    default:
      'Votre dossier médical est à jour. Décrivez vos symptômes pour une prise en charge rapide.',
  },
  'zh-CN': {
    welcome:
      '您好 Alex。我是 Nevrossa 博士临床 AI 助理。已启用语音与文本全自动语言识别。今天有什么可以帮助您？',
    fatigue:
      '生理数据提示：您的 7 天 HRV 降至 48ms（基线 55ms）。<strong>临床建议：</strong>今日仅进行 50 分钟 2 区慢跑（心率 138-148 bpm），注意电解质补充。',
    knee:
      '膝痛评估：疑似髂胫束综合征（ICD-10: M76.31）。建议停止下坡跑步 72 小时，并加强臀中肌训练。',
    insurance:
      '您的 BlueCross PPO 保险正常生效。门诊自付费用为 $37.00。',
    labs:
      '您的代谢指标良好（HbA1c 5.2%）。<strong>维生素 D 处于临界值 32 ng/mL</strong>，建议每日补充 2,000 IU。',
    redFlag:
      '<strong class="text-rose-600"><i class="fa-solid fa-triangle-exclamation mr-1"></i>紧急医疗预警:</strong><br>胸痛或呼吸急促可能提示急性心肺事件。请立即拨打急救电话（120 / 911）或前往急诊。',
    default:
      '我已核对您的病例记录。请告诉我您目前的具体症状或疑问。',
  },
  'ar-SA': {
    welcome:
      'مرحباً Alex. أنا الدكتورة نيفروزا للذكاء الاصطناعي الطبي. نظام الكشف التلقائي عن اللغة مفعّل بالكامل بالصوت والكتابة. كيف يمكنني مساعدتك؟',
    fatigue:
      'إجهادك متوافق مع البيانات: معدل تقلب نبضات القلب (HRV) انخفض إلى 48ms. <strong>العلاج:</strong> تمارين زون 2 خفيفة لمدة 50 دقيقة فقط اليوم.',
    knee:
      'ألم الركبة: يرجح متلازمة الشريحة الحرقفية الظنبوبية (ICD-10: M76.31). تجنب الجري على المنحدرات لمدة 72 ساعة.',
    insurance:
      'تأمين BlueCross PPO الخاص بك سارٍ. الدفع المشترك للزيارة هو 37 دولاراً فقط.',
    labs:
      'الفحوصات الحيوية جيدة. مستوى فيتامين د عند 32 ng/mL (قريب من الحد الأدنى)، ينصح بمكمل يومي.',
    redFlag:
      '<strong class="text-rose-600"><i class="fa-solid fa-triangle-exclamation mr-1"></i>طوارئ طبية حرجة:</strong><br>ألم حاد في الصدر أو ضيق في التنفس يستدعي التدخل الفوري. اتصل بالإسعاف (997 / 911) حالاً.',
    default:
      'لقد اطلعت على سجلك الطبي. يرجى توضيح الأعراض بدقة لمساعدتك.',
  },
};

// Language Metadata Table
const LANGUAGE_META = {
  'ur-PK': { name: 'Urdu', native: 'اردو', flag: '🇵🇰', dir: 'rtl', voiceLang: 'ur-PK' },
  'hi-IN': { name: 'Hindi', native: 'हिन्दी', flag: '🇮🇳', dir: 'ltr', voiceLang: 'hi-IN' },
  'de-DE': { name: 'German', native: 'Deutsch', flag: '🇩🇪', dir: 'ltr', voiceLang: 'de-DE' },
  'en-US': { name: 'English', native: 'English', flag: '🇺🇸', dir: 'ltr', voiceLang: 'en-US' },
  'es-ES': { name: 'Spanish', native: 'Español', flag: '🇪🇸', dir: 'ltr', voiceLang: 'es-ES' },
  'fr-FR': { name: 'French', native: 'Français', flag: '🇫🇷', dir: 'ltr', voiceLang: 'fr-FR' },
  'zh-CN': { name: 'Chinese', native: '中文', flag: '🇨🇳', dir: 'ltr', voiceLang: 'zh-CN' },
  'ar-SA': { name: 'Arabic', native: 'العربية', flag: '🇸🇦', dir: 'rtl', voiceLang: 'ar-SA' },
};

/**
 * Robust Neural Automatic Language Detector
 * Analyzes Unicode scripts, n-grams, and clinical vocabulary without needing any manual language buttons
 */
export function autoDetectLanguage(text) {
  if (!text || typeof text !== 'string') return 'en-US';
  const t = text.trim();
  const lower = t.toLowerCase();

  // 1. Urdu (Arabic script with Urdu-specific phonemes or typical Urdu clinical phrasing)
  if (/[\u0600-\u06FF]/.test(t)) {
    if (
      /[ٹڈڑںےھچپگ]/.test(t) ||
      /تھک|گھٹن|درد|کیا|کیسے|ہوں|ہے|نہیں|والا|آپ|مجھے|علاج|نسخہ|سینے|سانس|کمزوری|بخار|دوائی/.test(t)
    ) {
      return 'ur-PK';
    }
    // Arabic script without specific Urdu indicators
    return 'ar-SA';
  }

  // 2. Hindi (Devanagari script)
  if (/[\u0900-\u097F]/.test(t)) {
    return 'hi-IN';
  }

  // 3. Chinese (Hanzi)
  if (/[\u4E00-\u9FFF]/.test(t)) {
    return 'zh-CN';
  }

  // 4. German (Umlauts & typical medical/grammatical German vocabulary)
  if (
    /[äöüß]/.test(lower) ||
    /\b(ich|habe|schmerz|schmerzen|knie|müde|erschöpft|behandlung|arzt|klinik|krankenhaus|wie|geht|nicht|mein|meine|atemnot|brustschmerz|versicherung|zuzahlung|befund|blutbild)\b/i.test(lower)
  ) {
    return 'de-DE';
  }

  // 5. Spanish (Inverted punctuation, accents, or Spanish clinical terms)
  if (
    /[¿¡ñáéíóú]/.test(lower) ||
    /\b(dolor|rodilla|fatiga|cansado|pecho|seguro|copago|medico|doctor|tengo|como|hacer|siento|salud|espalda|respirar|farmacia)\b/i.test(lower)
  ) {
    return 'es-ES';
  }

  // 6. French (Accented characters & French terms)
  if (
    /[àâçèêëîïôûù]/.test(lower) ||
    /\b(douleur|genou|fatigue|medecin|hopital|assurance|sante|je|suis|mal|que|faire|coeur|souffle|ordonnance)\b/i.test(lower)
  ) {
    return 'fr-FR';
  }

  // 7. Romanized Urdu / Hindi (e.g., "mujhe ghutne me dard hai", "bahut thakan ho rahi hai")
  if (
    /\b(dard|ghutne|thakan|bukhar|dawa|ilaj|mera|meri|mujhe|kya|kese|kaise|hai|hain|nhi|nahi|seene|saans|tabiyat|kamzori)\b/i.test(lower)
  ) {
    return 'ur-PK';
  }

  return 'en-US';
}

export default function DrNevrossaChat({
  isOpen,
  setIsOpen,
  externalQuery,
  onShowToast,
}) {
  const [messages, setMessages] = useState([]);
  const [inputVal, setInputVal] = useState('');
  const [detectedLang, setDetectedLang] = useState('en-US');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [availableVoices, setAvailableVoices] = useState([]);

  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);

  // Initialize Speech Synthesis Voices
  useEffect(() => {
    if ('speechSynthesis' in window) {
      const updateVoices = () => {
        const v = window.speechSynthesis.getVoices();
        if (v && v.length > 0) setAvailableVoices(v);
      };
      updateVoices();
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Initial welcome message (auto-detects with initial English, updates gracefully if user speaks)
  useEffect(() => {
    const pack = KNOWLEDGE_RESPONSES[detectedLang] || KNOWLEDGE_RESPONSES['en-US'];
    setMessages([
      {
        id: 'msg-welcome',
        sender: 'ai',
        text: pack.welcome,
        canSpeak: true,
        lang: detectedLang,
      },
    ]);
  }, []);

  // Handle external queries
  useEffect(() => {
    if (externalQuery) {
      if (!isOpen) setIsOpen(true);
      sendMessage(externalQuery);
    }
  }, [externalQuery]);

  // Voice API: Speech Synthesis with Automatic Voice Selection
  const speakText = (text, targetLang) => {
    if (!('speechSynthesis' in window) || !voiceEnabled) return;
    window.speechSynthesis.cancel();

    const langCode = targetLang || detectedLang;
    const clean = text.replace(/<[^>]*>/g, '').replace(/&[^;]+;/g, ' ');
    const utter = new SpeechSynthesisUtterance(clean);

    utter.lang = langCode;
    utter.rate = 1.0;
    utter.pitch = 1.0;

    // Pick best matching native voice from OS
    if (availableVoices.length > 0) {
      const prefix = langCode.split('-')[0].toLowerCase();
      const matchedVoice = availableVoices.find(
        (v) => v.lang.toLowerCase() === langCode.toLowerCase() || v.lang.toLowerCase().startsWith(prefix)
      );
      if (matchedVoice) {
        utter.voice = matchedVoice;
      }
    }

    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utter);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  };

  const resolveAIResponse = (query, currentLang) => {
    const q = query.toLowerCase();
    const pack = KNOWLEDGE_RESPONSES[currentLang] || KNOWLEDGE_RESPONSES['en-US'];

    // Red flag emergency trigger across languages
    if (
      q.includes('chest pain') ||
      q.includes('short of breath') ||
      q.includes('collapse') ||
      q.includes('faint') ||
      q.includes('سینے میں درد') ||
      q.includes('سانس پھول') ||
      q.includes('बेहोश') ||
      q.includes('छाती में दर्द') ||
      q.includes('brustschmerz') ||
      q.includes('atemnot') ||
      q.includes('dolor de pecho')
    ) {
      return pack.redFlag || KNOWLEDGE_RESPONSES['en-US'].redFlag;
    }

    if (
      q.includes('fatigue') ||
      q.includes('tired') ||
      q.includes('exhaust') ||
      q.includes('thak') ||
      q.includes('تھک') ||
      q.includes('थकान') ||
      q.includes('müde') ||
      q.includes('erschöpft') ||
      q.includes('fatiga') ||
      q.includes('cansad')
    ) {
      return pack.fatigue;
    }

    if (
      q.includes('knee') ||
      q.includes('shin') ||
      q.includes('pain') ||
      q.includes('hurt') ||
      q.includes('درد') ||
      q.includes('گھٹن') ||
      q.includes('दर्द') ||
      q.includes('घुटने') ||
      q.includes('knie') ||
      q.includes('rodilla') ||
      q.includes('genou')
    ) {
      return pack.knee;
    }

    if (
      q.includes('insurance') ||
      q.includes('claim') ||
      q.includes('copay') ||
      q.includes('deductible') ||
      q.includes('انشورنس') ||
      q.includes('کوپے') ||
      q.includes('बीमा') ||
      q.includes('versicherung') ||
      q.includes('seguro')
    ) {
      return pack.insurance;
    }

    if (
      q.includes('lab') ||
      q.includes('blood') ||
      q.includes('vitamin') ||
      q.includes('ferritin') ||
      q.includes('cholesterol') ||
      q.includes('ٹیسٹ') ||
      q.includes('خون') ||
      q.includes('रक्त') ||
      q.includes('blut')
    ) {
      return pack.labs;
    }

    return pack.default;
  };

  const sendMessage = (textToSend) => {
    const text = (textToSend || inputVal).trim();
    if (!text) return;
    setInputVal('');

    // Automatically detect language from the user's spoken or typed prompt
    const detected = autoDetectLanguage(text);
    setDetectedLang(detected);

    const userMsgId = `user-${Date.now()}`;
    const aiMsgId = `ai-${Date.now() + 1}`;

    const newMsgs = [
      ...messages,
      { id: userMsgId, sender: 'user', text, lang: detected },
    ];
    setMessages(newMsgs);

    // Fast AI reaction in the detected language
    setTimeout(() => {
      const reply = resolveAIResponse(text, detected);
      setMessages((prev) => [
        ...prev,
        { id: aiMsgId, sender: 'ai', text: reply, canSpeak: true, lang: detected },
      ]);
      if (voiceEnabled) {
        speakText(reply, detected);
      }
    }, 120);
  };

  // Voice API: Speech Recognition with Live Automatic Language Detection
  const toggleSpeechRecognition = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      onShowToast?.('Speech recognition requires Chrome, Edge, or Safari.', 'error');
      return;
    }

    if (isListening) {
      if (recognitionRef.current) recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SR();

    // Use current detected language or browser's language hint
    recognition.lang = detectedLang || navigator.language || 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => {
      setIsListening(true);
      onShowToast?.('Voice Engine active. Speak naturally in any language...', 'info');
    };

    recognition.onresult = (e) => {
      let finalTranscript = '';
      for (let i = e.resultIndex; i < e.results.length; ++i) {
        if (e.results[i].isFinal) {
          finalTranscript += e.results[i][0].transcript;
        } else {
          setInputVal(e.results[i][0].transcript);
        }
      }

      if (finalTranscript) {
        // Auto-detect language immediately from voice transcript
        const detected = autoDetectLanguage(finalTranscript);
        setDetectedLang(detected);
        sendMessage(finalTranscript);
      }
    };

    recognition.onerror = (e) => {
      setIsListening(false);
      if (e.error !== 'no-speech') {
        onShowToast?.(`Microphone note: ${e.error}`, 'info');
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const toggleVoiceSpeech = () => {
    const next = !voiceEnabled;
    setVoiceEnabled(next);
    if (!next) {
      stopSpeaking();
    }
    onShowToast?.(next ? 'Voice Speech Synthesis enabled' : 'Voice audio muted', 'info');
  };

  const clearChat = () => {
    stopSpeaking();
    const pack = KNOWLEDGE_RESPONSES[detectedLang] || KNOWLEDGE_RESPONSES['en-US'];
    setMessages([
      { id: 'msg-welcome', sender: 'ai', text: pack.welcome, canSpeak: true, lang: detectedLang },
    ]);
    onShowToast?.('Chat transcript cleared', 'info');
  };

  const currentMeta = LANGUAGE_META[detectedLang] || LANGUAGE_META['en-US'];
  const isRtl = currentMeta.dir === 'rtl';

  return (
    <>
      {/* Floating Action Button */}
      <button
        className="chat-fab"
        onClick={() => setIsOpen(!isOpen)}
        title="Open Voice Clinical AI Agent"
        aria-label="Open Clinical AI Assistant"
      >
        <i className={isOpen ? 'fa-solid fa-xmark' : 'fa-solid fa-user-doctor'} />
      </button>

      {/* Floating Chat Window */}
      {isOpen && (
        <div className="chat-window">
          {/* Header */}
          <div className="chat-header">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-500 to-teal-400 flex items-center justify-center font-bold text-white text-xs shadow-md">
                  <i className="fa-solid fa-stethoscope" />
                </div>
                <div>
                  <h3 className="font-bold text-sm tracking-tight text-white leading-tight flex items-center gap-2">
                    <span>Dr. Nevrossa AI</span>
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  </h3>
                  <p className="text-[10px] text-teal-300 font-medium">
                    Multilingual Voice Intelligence
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {isSpeaking && (
                  <button
                    onClick={stopSpeaking}
                    className="text-amber-300 hover:text-white p-1 text-xs"
                    title="Stop Voice Playback"
                  >
                    <i className="fa-solid fa-circle-stop" />
                  </button>
                )}
                <button
                  onClick={clearChat}
                  className="text-white/70 hover:text-white p-1"
                  title="Clear Chat"
                >
                  <i className="fa-solid fa-rotate-right text-xs" />
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="text-white/70 hover:text-white p-1"
                >
                  <i className="fa-solid fa-xmark text-sm" />
                </button>
              </div>
            </div>

            {/* AUTOMATIC LANGUAGE DETECTION BADGE (Zero manual buttons!) */}
            <div className="flex items-center justify-between bg-black/25 px-2.5 py-1.5 rounded-xl border border-white/10 text-[11px] text-slate-200">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping" />
                <span className="text-slate-300 font-medium">Auto-Detect:</span>
                <span className="font-bold text-white flex items-center gap-1 bg-white/10 px-2 py-0.5 rounded-full font-sans">
                  <span>{currentMeta.flag}</span>
                  <span>{currentMeta.name}</span>
                  <span className="text-[10px] text-teal-300">({currentMeta.native})</span>
                </span>
              </div>
              <span className="font-mono text-[10px] text-teal-400 flex items-center gap-1">
                <i className="fa-solid fa-microphone-lines text-xs" />
                Voice API
              </span>
            </div>
          </div>

          {/* Messages List */}
          <div className="chat-messages">
            {messages.map((m) => {
              const msgMeta = LANGUAGE_META[m.lang || detectedLang] || currentMeta;
              const msgIsRtl = msgMeta.dir === 'rtl';

              return (
                <div key={m.id} className={`message ${m.sender}`}>
                  {m.sender === 'ai' && (
                    <div className="w-7 h-7 rounded-full bg-gradient-to-tr from-blue-600 to-teal-400 text-white flex items-center justify-center text-xs flex-shrink-0 mt-1 shadow-sm">
                      <i className="fa-solid fa-user-doctor" />
                    </div>
                  )}
                  <div
                    className="message-bubble"
                    dir={msgIsRtl ? 'rtl' : 'ltr'}
                  >
                    <div dangerouslySetInnerHTML={{ __html: m.text }} />

                    {m.canSpeak && (
                      <div className="flex items-center gap-2 mt-2 pt-1 border-t border-slate-100">
                        <button
                          onClick={() => speakText(m.text, m.lang || detectedLang)}
                          className="inline-flex items-center gap-1.5 text-[11px] text-teal-600 hover:text-teal-700 font-bold hover:underline"
                        >
                          <i className="fa-solid fa-volume-high text-xs" />
                          <span>Speak ({msgMeta.name})</span>
                        </button>
                        {isSpeaking && (
                          <span className="text-[10px] text-teal-500 font-medium animate-pulse flex items-center gap-1">
                            <i className="fa-solid fa-waveform" /> Playing
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>

          {/* Voice Listening Wave Indicator */}
          {isListening && (
            <div className="bg-gradient-to-r from-rose-500/10 via-teal-500/10 to-blue-500/10 border-t border-rose-300/40 p-2 text-center text-xs text-rose-700 font-bold flex items-center justify-center gap-2 animate-pulse">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <span>Listening to voice... Auto-detecting speech in real time</span>
            </div>
          )}

          {/* Input Area with Full Voice APIs */}
          <div className="chat-input-area">
            <div className="flex items-center gap-2 bg-slate-100 rounded-xl px-2.5 py-1.5 border border-slate-200 focus-within:border-blue-500 focus-within:bg-white transition">
              {/* Voice Input Microphone */}
              <button
                type="button"
                onClick={toggleSpeechRecognition}
                className={`voice-btn ${isListening ? 'listening bg-rose-500 text-white shadow-lg animate-pulse' : 'text-slate-600 hover:text-teal-600'}`}
                title={isListening ? 'Click to stop listening' : 'Speak in any language (Voice API)'}
              >
                <i className={`fa-solid ${isListening ? 'fa-microphone-slash' : 'fa-microphone'}`} />
              </button>

              <input
                type="text"
                value={inputVal}
                onChange={(e) => {
                  setInputVal(e.target.value);
                  // Real-time detection while typing
                  if (e.target.value.trim().length >= 2) {
                    const d = autoDetectLanguage(e.target.value);
                    if (d !== detectedLang) setDetectedLang(d);
                  }
                }}
                onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                placeholder="Speak via mic or type in Urdu, Hindi, German, English..."
                className="bg-transparent flex-1 text-xs focus:outline-none py-1"
                dir={isRtl ? 'rtl' : 'ltr'}
              />

              {/* Text-to-Speech Toggle */}
              <button
                type="button"
                onClick={toggleVoiceSpeech}
                className={`voice-btn ${voiceEnabled ? 'text-teal-600' : 'text-slate-400'}`}
                title={voiceEnabled ? 'Voice read-aloud active' : 'Voice read-aloud muted'}
              >
                <i className={voiceEnabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark'} />
              </button>

              {/* Send Button */}
              <button
                type="button"
                onClick={() => sendMessage()}
                className="w-8 h-8 rounded-lg bg-gradient-to-r from-blue-600 to-teal-500 text-white flex items-center justify-center hover:opacity-90 transition flex-shrink-0 shadow-sm"
                title="Send clinical prompt"
              >
                <i className="fa-solid fa-paper-plane text-xs" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
