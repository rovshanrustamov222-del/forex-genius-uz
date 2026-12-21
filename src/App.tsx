import React, { useState, useEffect, useRef } from 'react';
import { 
  Home, BarChart2, Clock, Calculator, User, Shield, Award, Sparkles, 
  Upload, Camera, Copy, Share2, Bookmark, CheckCircle2, AlertTriangle, 
  TrendingUp, TrendingDown, DollarSign, Users, Settings, LogOut, Lock, 
  Key, Send, Bell, Globe, ArrowRight, Zap, RefreshCw, Eye, Check, X, Smartphone, BookOpen, Layers, Bot, Play, Pause, Activity,
  Crown, Phone, Wrench, Megaphone, Rocket
} from 'lucide-react';
import { translations } from './translations';
import AdminPanel from './AdminPanel';
import RazgonCard, { LiveRazgonStatusCard } from './RazgonCard';
import DepozitRazgon from './DepozitRazgon';
import VipPaymentPage, { VipTariffKey } from './VipPaymentPage';
import RazgonEarlyWarning, {
  EarlyWarningModal,
  ActiveEarlyWarning,
  playRazgonAlertSound,
} from './RazgonEarlyWarning';
import {
  getStoredTickers,
  getStoredPriceHistory,
  saveStoredTickers,
  saveStoredPriceHistory,
  fetchPublicLivePrices,
  fetchCryptoPrices,
  buildOneMinuteCandlesFromTicks,
  computeLocalRobotSignal,
  computeLiveRazgonStatus,
  TickerItem,
  PriceTick,
} from './marketData';
import {
  supabase,
  SUPABASE_ANON_KEY,
  DEFAULT_SETTINGS,
  AppSettings,
  RazgonAlertSettings,
  getLocalRazgonAlertSettings,
  isAdminPhone,
  formatPhoneDisplay,
  registerUser,
  loginUser,
  checkPhoneExists,
  createTelegramVerification,
  checkTelegramVerificationStatus,
  fetchSettings,
  checkServerConnection,
  saveSignal,
  incrementUserAnalysesToday,
  isEffectiveVip,
  signInWithGoogle,
  signOutSupabaseAuth,
  findUserByGoogleEmail,
  registerGoogleUser,
  hasSavedPhone,
  normalizePhoneDigits,
  GOOGLE_AUTH_ERROR_UZ_MSG,
} from './supabaseClient';

// All 8 Professional Strategy definitions (no hardcoded prices)
const STRATEGIES_LIST = [
  {
    id: 'SMC / ICT',
    name: 'SMC / ICT (Smart Money Concepts)',
    difficulty: 'Qiyin',
    bestTf: 'H1, H4',
    bestPair: 'XAUUSD',
    desc: 'Bank va yirik investorlarning izidan borish strategiyasi. Order Block, Liquidity, BOS, CHoCH va Fair Value Gap (FVG) zonalarini aniqlashga asoslangan.',
    buyRule: 'Likvidlik yig\'ilgandan so\'ng Order Block zonasidan narx qaytganda va BOS tasdiqlanganda.',
    sellRule: 'Yuqori likvidlik yutilib, CHoCH pastga qarab buzilganda va FVG yopilganda.',
    example: 'XAUUSD H1 grafikida jonli narx Order Block zonasidan tasdiqlanganidan so\'ng kuchli impuls berdi.'
  },
  {
    id: 'Price Action',
    name: 'Price Action (Shamchalar Tahlili)',
    difficulty: 'O\'rta',
    bestTf: 'M15, H1, H4',
    bestPair: 'EURUSD',
    desc: 'Indikatorlarsiz faqat yapon shamchalari (Pin Bar, Engulfing, Doji) va darajalar yordamida savdo qilish.',
    buyRule: 'Qo\'llab-quvvatlash darajasida Bullish Engulfing yoki Pin Bar shakllanganda.',
    sellRule: 'Qarshilik darajasida Bearish Engulfing yoki Shooting Star paydo bo\'lganda.',
    example: 'EURUSD da Doji va Pin Bar hosil bo\'lib, trend o\'zgarishini ko\'rsatdi.'
  },
  {
    id: 'Scalping',
    name: 'Scalping (Tezkor Savdo)',
    difficulty: 'Qiyin',
    bestTf: 'M1, M5',
    bestPair: 'XAUUSD',
    desc: 'Kun davomida kichik harakatlardan tezda foyda olish. Kichik stop-loss va yuqori lot hajmi ishlatiladi.',
    buyRule: 'M1 taymfreymda tezkor impuls va spred past bo\'lganda.',
    sellRule: 'M5 qarshilik zonasidan tezkor qaytish kuzatilganda.',
    example: 'XAUUSD da M1 da jonli tiklar keskin tezlashganda qisqa masofada foyda olindi.'
  },
  {
    id: 'Trend Following',
    name: 'Trend Following (Trend Bo\'ylab)',
    difficulty: 'Oson',
    bestTf: 'H1, H4, D1',
    bestPair: 'USDJPY',
    desc: '"Trend - sizning do\'stingiz". Faqat asosiy trend yo\'nalishida savdo ochish strategiyasi.',
    buyRule: 'O\'sish trendida (Higher Highs & Higher Lows) korreksiyadan so\'ng.',
    sellRule: 'Pasayish trendida qarshilik zonasidan qaytganda.',
    example: 'USDJPY da kuchli o\'sish trendi davomida har bir pasayishdan sotib olindi.'
  },
  {
    id: 'Support / Resistance',
    name: 'Support / Resistance (Qo\'llab-quvvatlash va Qarshilik)',
    difficulty: 'Oson',
    bestTf: 'M30, H1, H4',
    bestPair: 'GBPUSD',
    desc: 'Gorizontal narx darajalari va ulardan sakrash yoki teshib o\'tishga asoslangan klassik strategiya.',
    buyRule: 'Qo\'llab-quvvatlash chizig\'iga kelib sakragan shamni ko\'rganda.',
    sellRule: 'Qarshilik darajasiga tegib pastga qaytganda.',
    example: 'GBPUSD da asosiy qo\'llab-quvvatlash darajasidan uch marta sakrash kuzatildi.'
  },
  {
    id: 'Breakout',
    name: 'Breakout (Darajani Teshish va Retest)',
    difficulty: 'O\'rta',
    bestTf: 'M15, H1',
    bestPair: 'BTCUSD',
    desc: 'Muhim daraja yoki uchburchak shakllanishi buzib o\'tilgach (breakout), retest vaqtida kirish.',
    buyRule: 'Qarshilik darajasi kuchli hajm bilan buzib o\'tilib, qaytib kelib (retest) yana yuqoriga ketganda.',
    sellRule: 'Qo\'llab-quvvatlash darajasi buzilib, pastga retest qilinganda.',
    example: 'BTCUSD da asosiy qarshilik darajasi teshilib, retestdan so\'ng kuchli o\'sish kuzatildi.'
  },
  {
    id: 'RSI + MACD',
    name: 'RSI + MACD (Indikatorlar Dueti)',
    difficulty: 'O\'rta',
    bestTf: 'H1, H4',
    bestPair: 'EURUSD',
    desc: 'Relative Strength Index (RSI) haddan tashqari sotib yuborish/sotish zonalari va MACD kesishmalarini birlashtirish.',
    buyRule: 'RSI 30 dan pastdan yuqoriga kesib o\'tganda va MACD chiziqlari o\'sish kesishmasini berganda.',
    sellRule: 'RSI 70 dan tushganda va MACD pasayish signali berganda.',
    example: 'EURUSD da RSI divergensiyasi va MACD kesishuvi bir vaqtda sodir bo\'ldi.'
  },
  {
    id: 'Gold Special XAUUSD',
    name: 'Gold Special XAUUSD (Oltin Maxsus)',
    difficulty: 'Qiyin',
    bestTf: 'M15, H1',
    bestPair: 'XAUUSD',
    desc: 'Faqat oltin (XAUUSD) uchun London va Nyu-York sessiyalari ochilishidagi o\'zgaruvchanlikka asoslangan strategiya.',
    buyRule: 'London sessiyasi boshida soxta pastlik (sweep) olingach, yuqoriga qaytganda.',
    sellRule: 'Nyu-York sessiyasida yuqori likvidlik olinib, kuchli pasayish shami yopilganda.',
    example: 'XAUUSD London ochilishida soxta pastlik (sweep) qilib, darhol yuqoriga qaytdi.'
  }
];

const APP_LOGO_URL =
  '/assets/aistudio/Meta_AI_934422789_1247915547809968_6685601240206073410_n_20261220_005713_02b6b634.webp';

function BrandLogo({ sizeClass = 'w-12 h-12', pulse = false }: { sizeClass?: string; pulse?: boolean }) {
  return (
    <div
      className={`${sizeClass} rounded-full p-[2px] bg-gradient-to-tr from-amber-600 via-yellow-300 to-amber-500 shadow-[0_0_18px_rgba(245,158,11,0.55)] shrink-0 ${
        pulse ? 'animate-pulse' : ''
      }`}
    >
      <div className="w-full h-full rounded-full overflow-hidden bg-black">
        <img
          src={APP_LOGO_URL}
          alt="FOREX GENIUS UZ"
          className="w-full h-full object-cover object-center scale-[1.06]"
        />
      </div>
    </div>
  );
}

export default function App() {
  // App state
  const [showSplash, setShowSplash] = useState(true);
  const [lang, setLang] = useState<'uz' | 'ru' | 'en'>(() => {
    return (localStorage.getItem('forex_lang') as any) || 'uz';
  });
  const t = translations[lang];

  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 950);
    return () => clearTimeout(timer);
  }, []);

  // Auth state
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(() => {
    return localStorage.getItem('forex_logged_in') === 'true';
  });
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [telegramInput, setTelegramInput] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<{
    email: string;
    name: string;
  } | null>(null);
  const [googlePhoneInput, setGooglePhoneInput] = useState('+998 ');
  const [googleTelegramInput, setGoogleTelegramInput] = useState('');

  // Telegram 4-digit verification state for registration
  const [pendingVerification, setPendingVerification] = useState<{
    name: string;
    phone: string;
    password: string;
    telegram: string;
    code: string;
    alertId?: string | number;
    expiresAt: number;
  } | null>(null);
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyRemainingSec, setVerifyRemainingSec] = useState(600);
  const [verifyCopied, setVerifyCopied] = useState(false);
  const [verifyBotConfirmed, setVerifyBotConfirmed] = useState(false);
  const verifyCompletingRef = useRef(false);

  // User profile (old admin +998901234567 removed completely)
  const [userProfile, setUserProfile] = useState(() => {
    try {
      const saved = localStorage.getItem('forex_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        const rawDigits = String(parsed?.phone || '').replace(/\D/g, '');
        if (rawDigits.includes('998901234567')) {
          return {
            phone: '',
            name: 'Trader',
            email: '',
            telegram: '',
            isVip: false,
            vipUntil: null,
            isAdmin: false,
            freeAnalysesToday: 3,
            lastDate: new Date().toDateString(),
          };
        }
        return {
          ...parsed,
          email: parsed?.email || '',
          telegram: parsed?.telegram || '',
          isAdmin: Boolean(parsed?.isAdmin || isAdminPhone(parsed?.phone || '')),
          isVip: isEffectiveVip({
            is_vip: Boolean(parsed?.isVip),
            vip_until: parsed?.vipUntil || null,
            is_admin: Boolean(parsed?.isAdmin || isAdminPhone(parsed?.phone || '')),
          }),
        };
      }
    } catch {
      // ignore JSON errors
    }
    return {
      phone: '',
      name: 'Trader',
      email: '',
      telegram: '',
      isVip: false,
      vipUntil: null,
      isAdmin: false,
      freeAnalysesToday: 3,
      lastDate: new Date().toDateString(),
    };
  });

  // Version check & clear old stale data synchronously on startup
  const ensureLiveVersion = () => {
    try {
      const ver = localStorage.getItem('forex_version');
      if (ver !== 'v4-live') {
        localStorage.removeItem('forex_robot_signals_v3');
        localStorage.removeItem('forex_history_v6');
        localStorage.setItem('forex_version', 'v4-live');
        return true;
      }
    } catch {
      // ignore storage errors
    }
    return false;
  };
  useState(() => ensureLiveVersion());

  // Navigation tab: 'home' | 'analyze' | 'robot' | 'strategies' | 'history' | 'calculator' | 'profile' | 'admin'
  const [activeTab, setActiveTab] = useState<string>('home');
  const [selectedStrategy, setSelectedStrategy] = useState<string>('SMC / ICT');
  const [activeStrategyDetail, setActiveStrategyDetail] = useState<any | null>(null);

  // Robot State
  const [robotName, setRobotName] = useState('GENIUS ROBOT PRO');
  const [robotActive, setRobotActive] = useState(false);
  const [robotPairs, setRobotPairs] = useState<string[]>(['XAUUSD', 'EURUSD', 'BTCUSD']);
  const [robotStrategy, setRobotStrategy] = useState('SMC / ICT');
  const [robotTf, setRobotTf] = useState('M15');
  const [robotRisk, setRobotRisk] = useState("O'rtacha 2%");
  const [robotLot, setRobotLot] = useState('0.05');
  const [robotInterval, setRobotInterval] = useState('15 daqiqa');
  const [scanStatusText, setScanStatusText] = useState('XAUUSD tekshirilmoqda...');
  const [isRobotAnalyzing, setIsRobotAnalyzing] = useState(false);
  const [isRobotCheckCooldown, setIsRobotCheckCooldown] = useState(false);
  const [robotError, setRobotError] = useState<string>('');
  const [robotHistoryNotice, setRobotHistoryNotice] = useState<string>('');
  const [robotCandles, setRobotCandles] = useState<Array<{ time: string; open: number; high: number; low: number; close: number }>>([]);
  const [robotCandlesPair, setRobotCandlesPair] = useState<string>('XAUUSD');
  const [robotCandlesTf, setRobotCandlesTf] = useState<string>('1m');
  const [robotCandlesSource, setRobotCandlesSource] = useState<string>('Lokal tiklar');
  const [robotCandlesStatus, setRobotCandlesStatus] = useState<'idle' | 'loading' | 'success' | 'building' | 'error'>('idle');
  const [robotCandlesWarning, setRobotCandlesWarning] = useState<string>('');
  const [robotMode, setRobotMode] = useState<'normal' | 'razgon'>('normal');
  const [robotSubTab, setRobotSubTab] = useState<'signal' | 'depozit'>('signal');
  const [analyzeMode, setAnalyzeMode] = useState<'normal' | 'razgon'>('normal');
  const [razgonResult, setRazgonResult] = useState<any | null>(null);
  const lastRazgonStatusRef = useRef<Record<string, string>>({});

  // 🚀 Razgon Early Warning state
  const [earlyWarningSettings, setEarlyWarningSettings] = useState<RazgonAlertSettings>(() =>
    getLocalRazgonAlertSettings()
  );
  const [isEarlyScanning, setIsEarlyScanning] = useState(false);
  const [earlyScanTime, setEarlyScanTime] = useState('');
  const [earlyScanNote, setEarlyScanNote] = useState('');
  const [activeEarlyWarning, setActiveEarlyWarning] = useState<ActiveEarlyWarning | null>(null);
  const earlyCooldownRef = useRef<Record<string, number>>({});
  const earlyRateLimitUntilRef = useRef<number>(0);
  const earlyScanInFlightRef = useRef(false);

  const filterFakeXauSignals = (items: any[]): any[] => {
    if (!Array.isArray(items)) return [];
    return items.filter((item) => {
      const pair = String(item?.pair || '').toUpperCase();
      if (pair.includes('XAUUSD')) {
        const num = parseFloat(String(item?.entry ?? '').replace(/[^0-9.]/g, ''));
        if (!Number.isFinite(num) || num < 3000) return false;
      }
      return true;
    });
  };

  // Robot Signals Feed (No demo signals, remove fake XAUUSD < 3000)
  const [robotSignals, setRobotSignals] = useState<any[]>(() => {
    try {
      if (localStorage.getItem('forex_version') !== 'v4-live') return [];
      const saved = localStorage.getItem('forex_robot_signals_v3');
      if (saved) {
        const cleaned = filterFakeXauSignals(JSON.parse(saved));
        localStorage.setItem('forex_robot_signals_v3', JSON.stringify(cleaned));
        return cleaned;
      }
    } catch {
      // ignore JSON errors
    }
    return [];
  });
  const [topBannerAlert, setTopBannerAlert] = useState<string | null>(null);

  // Live Tickers state (initialized immediately from localStorage if available)
  const [tickers, setTickers] = useState<TickerItem[]>(() => getStoredTickers());

  const [liveStatus, setLiveStatus] = useState<'loading' | 'success' | 'error'>(() => {
    const cached = getStoredTickers();
    return cached.some((t) => typeof t.price === 'number' && Number.isFinite(t.price) && t.price > 0)
      ? 'success'
      : 'loading';
  });
  const [isRefreshingPrices, setIsRefreshingPrices] = useState(false);
  const [lastUpdateTime, setLastUpdateTime] = useState<string>(() => {
    const cached = getStoredTickers();
    return cached.some((t) => t.price !== null) ? 'Saqlangan' : '---';
  });
  const [dataSource, setDataSource] = useState<string>(() => {
    const cached = getStoredTickers();
    return cached.find((t) => t.source && t.source !== '---')?.source || '---';
  });
  const [priceHistory, setPriceHistory] = useState<{ [symbol: string]: PriceTick[] }>(() =>
    getStoredPriceHistory()
  );

  // Analyze page state
  const [selectedPair, setSelectedPair] = useState('XAUUSD');
  const [selectedTimeframe, setSelectedTimeframe] = useState('H1');
  const [chartImage, setChartImage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanStepText, setScanStepText] = useState("AI grafikni o'qiyapti...");
  const [analysisResult, setAnalysisResult] = useState<any>(null);
  const [showVipModal, setShowVipModal] = useState(false);
  const [selectedVipTariff, setSelectedVipTariff] = useState<VipTariffKey | null>(null);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [uploadWarning, setUploadWarning] = useState('');
  const [uploadErrorDetail, setUploadErrorDetail] = useState('');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // History state (remove fake XAUUSD < 3000)
  const [historyList, setHistoryList] = useState<any[]>(() => {
    try {
      if (localStorage.getItem('forex_version') !== 'v4-live') return [];
      const saved = localStorage.getItem('forex_history_v6');
      if (saved) {
        const cleaned = filterFakeXauSignals(JSON.parse(saved));
        localStorage.setItem('forex_history_v6', JSON.stringify(cleaned));
        return cleaned;
      }
    } catch {
      // ignore JSON errors
    }
    return [];
  });
  const [historyFilter, setHistoryFilter] = useState('Hammasi');

  // Calculator state
  const [calcType, setCalcType] = useState<'lot' | 'profit'>('lot');
  const [balance, setBalance] = useState('10000');
  const [riskPct, setRiskPct] = useState('2');
  const [slPips, setSlPips] = useState('30');
  const [calcLotResult, setCalcLotResult] = useState('0.67');

  const [profPair, setProfPair] = useState('XAUUSD');
  const [profLot, setProfLot] = useState('1.0');
  const [entryPrice, setEntryPrice] = useState('');
  const [exitPrice, setExitPrice] = useState('');
  const [calcProfitResult, setCalcProfitResult] = useState('$0.00');

  // Server & Admin Settings state (Supabase + localStorage fallback)
  const [serverConnected, setServerConnected] = useState<boolean>(false);
  const [appSettings, setAppSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [dismissedBroadcastId, setDismissedBroadcastId] = useState<number | null>(null);

  const [vipPrices, setVipPrices] = useState({
    month1: DEFAULT_SETTINGS.vip_1oy,
    month3: DEFAULT_SETTINGS.vip_3oy,
    year1: DEFAULT_SETTINGS.vip_1yil,
  });
  const [freeDailyLimit, setFreeDailyLimit] = useState(DEFAULT_SETTINGS.free_limit);

  // Video / camera ref
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const isAdmin = Boolean(isLoggedIn && (userProfile.isAdmin || isAdminPhone(userProfile.phone || '')));

  const applyAppSettings = (next: AppSettings) => {
    setAppSettings(next);
    setVipPrices({
      month1: next.vip_1oy,
      month3: next.vip_3oy,
      year1: next.vip_1yil,
    });
    setFreeDailyLimit(Number(next.free_limit) || 3);
    setRobotName(next.robot_name || 'GENIUS ROBOT PRO');
    if (next.robot_default_strategy) {
      setRobotStrategy(next.robot_default_strategy);
    }
    if (next.robot_default_interval) {
      setRobotInterval(next.robot_default_interval);
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [settingsRes, connected] = await Promise.all([
        fetchSettings(),
        checkServerConnection(),
      ]);
      if (!mounted) return;
      setServerConnected(Boolean(settingsRes.serverConnected || connected));
      applyAppSettings(settingsRes.settings);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Keep latest freeDailyLimit in a ref so Google session effect doesn't re-run mid-typing
  const freeDailyLimitRef = useRef(freeDailyLimit);
  useEffect(() => {
    freeDailyLimitRef.current = freeDailyLimit;
  }, [freeDailyLimit]);

  const syncedGoogleEmailRef = useRef<string>('');
  const googleSyncInFlightRef = useRef<boolean>(false);

  // Google OAuth session detection on startup & auth state changes
  useEffect(() => {
    let mounted = true;

    const extractGoogleName = (meta: Record<string, any> | undefined, email: string): string => {
      const raw =
        meta?.full_name ||
        meta?.name ||
        meta?.given_name ||
        email.split('@')[0] ||
        'Trader';
      return String(raw).trim() || 'Trader';
    };

    const syncGoogleSession = async (
      sessionUser: { email?: string | null; user_metadata?: Record<string, any> } | null | undefined,
      force = false
    ) => {
      if (!mounted || !sessionUser?.email) return;
      const email = sessionUser.email.trim().toLowerCase();
      if (!force && (googleSyncInFlightRef.current || syncedGoogleEmailRef.current === email)) {
        return;
      }
      googleSyncInFlightRef.current = true;
      syncedGoogleEmailRef.current = email;

      try {
        const googleName = extractGoogleName(sessionUser.user_metadata, email);
        const lookup = await findUserByGoogleEmail(email);
        if (!mounted) return;
        if (lookup.serverConnected) setServerConnected(true);

        if (lookup.blocked) {
          setAuthError('Akkauntingiz bloklangan');
          await signOutSupabaseAuth();
          syncedGoogleEmailRef.current = '';
          setPendingGoogleUser(null);
          setIsLoggedIn(false);
          return;
        }

        if (lookup.user && hasSavedPhone(lookup.user.phone)) {
          const found = lookup.user;
          const usedToday = Number(found.analyses_today || 0);
          const rawTg = found.telegram || '';
          const cleanTg = rawTg
            .replace(/\s*\([^)]*@[^)]*\)\s*$/, '')
            .replace(/@+/g, '')
            .trim();
          setUserProfile({
            phone: found.phone,
            name: found.name || googleName,
            email,
            telegram: cleanTg === email ? '' : cleanTg,
            isVip: isEffectiveVip(found),
            vipUntil: found.vip_until || null,
            isAdmin: Boolean(found.is_admin || isAdminPhone(found.phone)),
            freeAnalysesToday: Math.max(0, freeDailyLimitRef.current - usedToday),
            lastDate: new Date().toDateString(),
          });
          setEarlyWarningSettings((prev) => ({
            ...prev,
            enabled: Boolean(found.razgon_alert),
            telegramUsername: (cleanTg && cleanTg !== email ? cleanTg : prev.telegramUsername),
          }));
          setPendingGoogleUser(null);
          setAuthError('');
          setIsLoggedIn(true);
        } else {
          const existingTg = (lookup.user?.telegram || '')
            .replace(/\s*\([^)]*@[^)]*\)\s*$/, '')
            .replace(/@+/g, '')
            .trim();
          setPendingGoogleUser({ email, name: lookup.user?.name || googleName });
          setGooglePhoneInput('+998 ');
          setGoogleTelegramInput(existingTg === email ? '' : existingTg);
          setAuthError('');
          setIsLoggedIn(false);
        }
      } finally {
        googleSyncInFlightRef.current = false;
      }
    };

    // Detect OAuth error returned in URL parameters if any
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      if (searchParams.get('error') || hashParams.get('error')) {
        setAuthError(GOOGLE_AUTH_ERROR_UZ_MSG);
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    } catch {
      // ignore URL parsing errors
    }

    if (!supabase) return;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (data?.session?.user) {
          void syncGoogleSession(data.session.user);
        }
      })
      .catch(() => {
        // ignore session fetch errors
      });

    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        syncedGoogleEmailRef.current = '';
        return;
      }
      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && session?.user) {
        void syncGoogleSession(session.user);
      }
    });

    return () => {
      mounted = false;
      authListener?.subscription?.unsubscribe();
    };
  }, []);

  // Persist state in localStorage
  useEffect(() => {
    localStorage.setItem('forex_lang', lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('forex_logged_in', isLoggedIn ? 'true' : 'false');
  }, [isLoggedIn]);

  useEffect(() => {
    localStorage.setItem('forex_profile', JSON.stringify(userProfile));
  }, [userProfile]);

  useEffect(() => {
    localStorage.setItem('forex_history_v6', JSON.stringify(historyList));
  }, [historyList]);

  useEffect(() => {
    localStorage.setItem('forex_robot_signals_v3', JSON.stringify(robotSignals));
  }, [robotSignals]);

  const priceFetchInFlightRef = useRef(false);
  const cryptoFetchInFlightRef = useRef(false);
  const lastCryptoFetchTsRef = useRef(0);
  const tickersRef = useRef<TickerItem[]>(tickers);
  useEffect(() => {
    tickersRef.current = tickers;
  }, [tickers]);

  // Direct independent fetch for Gold API & ER-API (never overwrites BTC/ETH with null)
  const fetchLivePrices = async () => {
    if (priceFetchInFlightRef.current) return;
    priceFetchInFlightRef.current = true;
    setIsRefreshingPrices(true);
    try {
      const result = await fetchPublicLivePrices(tickersRef.current);

      const nonCryptoMap = new Map<string, TickerItem>();
      result.tickers.forEach((item) => {
        if (item.symbol !== 'BTCUSD' && item.symbol !== 'ETHUSD') {
          nonCryptoMap.set(item.symbol, item);
        }
      });

      setTickers((prev) => {
        const merged = prev.map((existing) => {
          if (existing.symbol === 'BTCUSD' || existing.symbol === 'ETHUSD') {
            return existing;
          }
          const nextItem = nonCryptoMap.get(existing.symbol);
          if (nextItem && typeof nextItem.price === 'number' && Number.isFinite(nextItem.price) && nextItem.price > 0) {
            return nextItem;
          }
          return existing;
        });
        saveStoredTickers(merged);
        return merged;
      });

      if (result.anyFreshSuccess || result.hasAnyKnownPrice) {
        setLastUpdateTime(result.timeNow);
        setDataSource(result.activeSource);
        setLiveStatus('success');
      } else {
        setLiveStatus((prev) =>
          tickersRef.current.some((t) => typeof t.price === 'number' && t.price > 0) ? 'success' : prev === 'success' ? 'success' : 'error'
        );
      }

      if (result.anyFreshSuccess) {
        const nowTs = Date.now();
        setPriceHistory((prev) => {
          const updated: Record<string, PriceTick[]> = { ...prev };
          result.tickers.forEach((item) => {
            if (
              item.symbol !== 'BTCUSD' &&
              item.symbol !== 'ETHUSD' &&
              typeof item.price === 'number' &&
              Number.isFinite(item.price) &&
              item.price > 0
            ) {
              if (!updated[item.symbol]) updated[item.symbol] = [];
              updated[item.symbol] = [
                ...updated[item.symbol],
                { price: item.price, time: result.timeNow, ts: nowTs },
              ].slice(-200);
            }
          });
          saveStoredPriceHistory(updated);
          return updated;
        });
      }
    } catch (err) {
      console.warn('Live prices fetch issue:', err);
      const hasKnown = tickersRef.current.some(
        (t) => typeof t.price === 'number' && Number.isFinite(t.price) && t.price > 0
      );
      setLiveStatus(hasKnown ? 'success' : 'error');
    } finally {
      priceFetchInFlightRef.current = false;
      setIsRefreshingPrices(false);
    }
  };

  // Separate try/catch for BTCUSD & ETHUSD (CoinGecko -> Kraken fallback) every 30s
  const fetchCryptoLivePrices = async (force = false) => {
    if (cryptoFetchInFlightRef.current) return;
    const now = Date.now();
    if (!force && lastCryptoFetchTsRef.current > 0 && now - lastCryptoFetchTsRef.current < 28000) {
      return;
    }
    cryptoFetchInFlightRef.current = true;
    try {
      const result = await fetchCryptoPrices(tickersRef.current);
      lastCryptoFetchTsRef.current = Date.now();

      if (result.anyFreshSuccess) {
        setTickers((prev) => {
          const merged = prev.map((existing) => {
            if (existing.symbol === 'BTCUSD' && result.updates.BTCUSD) {
              return result.updates.BTCUSD;
            }
            if (existing.symbol === 'ETHUSD' && result.updates.ETHUSD) {
              return result.updates.ETHUSD;
            }
            return existing;
          });
          saveStoredTickers(merged);
          return merged;
        });

        setLastUpdateTime(result.timeNow);
        setLiveStatus('success');

        const nowTs = Date.now();
        setPriceHistory((prev) => {
          const updated: Record<string, PriceTick[]> = { ...prev };
          (['BTCUSD', 'ETHUSD'] as const).forEach((sym) => {
            const item = result.updates[sym];
            if (item && typeof item.price === 'number' && Number.isFinite(item.price) && item.price > 0) {
              if (!updated[sym]) updated[sym] = [];
              updated[sym] = [
                ...updated[sym],
                { price: item.price, time: result.timeNow, ts: nowTs },
              ].slice(-200);
            }
          });
          saveStoredPriceHistory(updated);
          return updated;
        });
      }
    } catch (err) {
      console.warn('Crypto live prices fetch issue:', err);
    } finally {
      cryptoFetchInFlightRef.current = false;
    }
  };

  useEffect(() => {
    fetchLivePrices();
    const interval = setInterval(() => {
      fetchLivePrices();
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    fetchCryptoLivePrices();
    const cryptoInterval = setInterval(() => {
      fetchCryptoLivePrices();
    }, 30000);
    return () => clearInterval(cryptoInterval);
  }, []);

  // Robot scanning text rotation every 3 seconds when ON
  useEffect(() => {
    if (!robotActive) return;
    const scanningMessages = [
      "XAUUSD tekshirilmoqda...",
      "EURUSD tekshirilmoqda...",
      "BTCUSD tekshirilmoqda...",
      "SMC Order Block qidirilmoqda..."
    ];
    let idx = 0;
    const timer = setInterval(() => {
      idx = (idx + 1) % scanningMessages.length;
      setScanStatusText(scanningMessages[idx]);
    }, 3000);
    return () => clearInterval(timer);
  }, [robotActive]);

  const getTicksForPair = (pair: string): PriceTick[] => {
    const sym = pair.toUpperCase();
    const stateTicks = Array.isArray(priceHistory?.[sym]) ? priceHistory[sym] : [];
    const storedTicks = Array.isArray(getStoredPriceHistory()?.[sym]) ? getStoredPriceHistory()[sym] : [];
    return stateTicks.length >= storedTicks.length ? stateTicks : storedTicks;
  };

  const fetchRobotCandles = async (pair: string, _tf?: string) => {
    const ticks = getTicksForPair(pair);
    const candles = buildOneMinuteCandlesFromTicks(pair, ticks);
    setRobotCandles(candles);
    setRobotCandlesPair(pair);
    setRobotCandlesTf('1m');
    setRobotCandlesSource('Lokal 1m shamlar');

    if (candles.length < 21) {
      const msg = `Tarix yig'ilmoqda (${candles.length}/21 sham)`;
      setRobotCandlesStatus('building');
      setRobotCandlesWarning(msg);
      return { candles, source: 'Lokal 1m shamlar' };
    }

    setRobotCandlesStatus('success');
    setRobotCandlesWarning('');
    return { candles, source: 'Lokal 1m shamlar' };
  };

  // Preload 1-minute tick candles when viewing Robot tab or switching pairs/history
  useEffect(() => {
    if (activeTab !== 'robot') return;
    const previewPair = robotPairs[0] || 'XAUUSD';
    fetchRobotCandles(previewPair, '1m');
  }, [activeTab, robotPairs[0], priceHistory]);

  const triggerRobotCheckRef = useRef<() => Promise<void>>(async () => {});

  const triggerRobotCheck = async () => {
    if (isRobotAnalyzing || isRobotCheckCooldown) return;
    setRobotError('');
    setRobotHistoryNotice('');
    setIsRobotCheckCooldown(true);
    setTimeout(() => setIsRobotCheckCooldown(false), 2000);

    if (!appSettings.robot_global_active && !isAdmin) {
      setRobotError("Robot admin tomonidan vaqtincha to'xtatilgan");
      return;
    }

    if (liveStatus !== 'success') {
      setRobotError('Narx yuklanmoqda');
      return;
    }

    const pairsArr = robotPairs.length > 0 ? robotPairs : ['XAUUSD', 'EURUSD'];
    const selectedRobotPair =
      robotMode === 'razgon'
        ? (pairsArr.includes('XAUUSD') ? 'XAUUSD' : pairsArr[0] || 'XAUUSD')
        : pairsArr[Math.floor(Math.random() * pairsArr.length)] || 'XAUUSD';
    const currentTicker = tickers.find((t) => t.symbol === selectedRobotPair);
    const livePrice = currentTicker?.price;

    if (typeof livePrice !== 'number' || !Number.isFinite(livePrice) || livePrice <= 0) {
      setRobotError('Narx yuklanmoqda');
      return;
    }

    setIsRobotAnalyzing(true);

    // 🚀 RAZGON REJIMI (Strict live price + stored 5-minute ticks calculation)
    if (robotMode === 'razgon') {
      if (!userProfile.isVip && !isAdmin) {
        setIsRobotAnalyzing(false);
        setShowVipModal(true);
        return;
      }
      setScanStatusText(`🚀 ${selectedRobotPair} jonli tiklar hisoblanmoqda...`);
      try {
        const liveRz = computeLiveRazgonStatus(selectedRobotPair, tickers, priceHistory);
        if (!liveRz.loaded) {
          setRobotError('Narx yuklanmoqda');
          return;
        }

        const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const hasSignal = liveRz.direction === 'BUY' || liveRz.direction === 'SELL';
        const reasonText = hasSignal
          ? `${liveRz.pair} oxirgi 5 daqiqada ${liveRz.move5mFormatted} harakat qildi (${liveRz.tickCount5m} ta jonli tik). Joriy narx: ${liveRz.currentPrice}, Trigger: ${liveRz.triggerPrice}, SL: ${liveRz.stopLoss}, TP: ${liveRz.takeProfit}.`
          : `${liveRz.pair} oxirgi 5 daqiqalik harakati ${liveRz.move5mFormatted} (chegara: ±${liveRz.threshold}). Yo'nalish: Kutilmoqda.`;

        const newRazgonSig = {
          id: Date.now(),
          isRazgon: true,
          time: nowStr,
          sourceTime: lastUpdateTime,
          pair: liveRz.pair,
          timeframe: '5m Tiklar',
          type: liveRz.direction,
          razgonStatus: liveRz.razgonStatus,
          direction: liveRz.direction,
          currentPrice: liveRz.currentPrice,
          livePrice: liveRz.currentPrice,
          move5m: liveRz.move5mFormatted,
          triggerPrice: liveRz.triggerPrice,
          entry: liveRz.entry,
          stopLoss: liveRz.stopLoss,
          sl: liveRz.stopLoss,
          takeProfit1: liveRz.takeProfit,
          tp1: liveRz.takeProfit,
          takeProfit2: '---',
          tp2: '---',
          takeProfit3: '---',
          tp3: '---',
          bigTarget: liveRz.takeProfit,
          distancePoints: liveRz.move5mFormatted,
          distancePercent: `${liveRz.confidence}%`,
          probability: liveRz.confidence,
          estimatedTime: '5 daq oyna',
          invalidation: liveRz.stopLoss,
          razgonSabablari: [
            `Joriy jonli narx (${liveRz.source}): ${liveRz.currentPrice}`,
            `5 daqiqalik harakat: ${liveRz.move5mFormatted} (${liveRz.tickCount5m} ta tik)`,
            `Yo'nalish: ${liveRz.direction}`,
          ],
          reason: reasonText,
          strategy: robotStrategy,
          status: hasSignal ? liveRz.razgonStatus : 'Kutilmoqda',
        };

        setRobotSignals((prev) => [newRazgonSig, ...prev]);

        if (hasSignal) {
          const historyItem = {
            id: Date.now(),
            date: new Date().toISOString().replace('T', ' ').substring(0, 16),
            pair: newRazgonSig.pair,
            type: newRazgonSig.direction,
            isRazgon: true,
            razgonStatus: newRazgonSig.razgonStatus,
            result: newRazgonSig.razgonStatus,
            profit: 'Ochiq',
            entry: newRazgonSig.triggerPrice,
            tf: '5m Tiklar',
            strategy: newRazgonSig.strategy,
            source: '🚀 Razgon',
          };
          setHistoryList((prev) => [historyItem, ...prev]);

          saveSignal({
            phone: userProfile.phone || '',
            pair: newRazgonSig.pair,
            signal: `🚀 ${newRazgonSig.razgonStatus} ${newRazgonSig.direction}`,
            entry: String(newRazgonSig.entry),
            stop_loss: String(newRazgonSig.sl),
            take_profit: String(newRazgonSig.tp1),
            strategy: newRazgonSig.strategy,
            reason: newRazgonSig.reason,
            confidence: newRazgonSig.probability,
            source: '🚀 Razgon',
          }).then((r) => {
            if (r.serverConnected) setServerConnected(true);
          });

          setTopBannerAlert(`🚀 RAZGON TAYYOR: ${newRazgonSig.pair} ${newRazgonSig.direction}, Trigger ${newRazgonSig.triggerPrice}`);
          setTimeout(() => setTopBannerAlert(null), 6500);
        }
      } finally {
        setIsRobotAnalyzing(false);
      }
      return;
    }

    // 🤖 100% LOCAL INDICATOR SIGNAL ENGINE (No Gemini API, no API key required)
    setScanStatusText(`📊 ${selectedRobotPair} 1m shamlar va indikatorlar hisoblanmoqda...`);
    try {
      const ticks = getTicksForPair(selectedRobotPair);
      const localRes = computeLocalRobotSignal(selectedRobotPair, livePrice, ticks, robotStrategy);

      setRobotCandles(localRes.candles);
      setRobotCandlesPair(selectedRobotPair);
      setRobotCandlesTf('1m');
      setRobotCandlesSource('Lokal 1m shamlar');

      if (!localRes.ready) {
        setRobotCandlesStatus('building');
        setRobotCandlesWarning(localRes.statusMessage);
        setRobotHistoryNotice(localRes.statusMessage);
        setRobotError('');
        return;
      }

      setRobotCandlesStatus('success');
      setRobotCandlesWarning('');
      setRobotHistoryNotice('');

      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const isKutilmoqda = localRes.signal === 'Kutilmoqda';
      const newSig = {
        id: Date.now(),
        time: nowStr,
        pair: localRes.pair,
        timeframe: '1m',
        candleCount: localRes.candleCount,
        type: localRes.signal,
        confidence: localRes.confidence,
        entry: localRes.triggerPrice,
        livePrice: localRes.triggerPrice,
        sl: localRes.stopLoss,
        tp: localRes.takeProfit1,
        tp1: localRes.takeProfit1,
        tp2: localRes.takeProfit2,
        tp3: localRes.takeProfit3,
        riskReward: localRes.riskReward,
        strategy: robotStrategy,
        strategyElements: localRes.strategyElements,
        reason: localRes.reason,
        status: isKutilmoqda ? 'Kutilmoqda' : 'Ochiq',
        sourceTime: lastUpdateTime,
        sourceName: currentTicker?.source || dataSource,
      };

      setRobotSignals((prev) => [newSig, ...prev]);

      const historyItem = {
        id: Date.now(),
        date: new Date().toISOString().replace('T', ' ').substring(0, 16),
        pair: newSig.pair,
        type: newSig.type,
        result: isKutilmoqda ? 'KUTILMOQDA' : 'OCHIQ',
        profit: 'Ochiq',
        entry: newSig.entry,
        tf: '1m',
        strategy: newSig.strategy,
        source: 'Robot 🤖',
      };
      setHistoryList((prev) => [historyItem, ...prev]);

      saveSignal({
        phone: userProfile.phone || '',
        pair: newSig.pair,
        signal: newSig.type,
        entry: String(newSig.entry),
        stop_loss: String(newSig.sl),
        take_profit: String(newSig.tp1),
        strategy: newSig.strategy,
        reason: newSig.reason,
        confidence: newSig.confidence,
        source: 'Robot',
      }).then((res) => {
        if (res.serverConnected) setServerConnected(true);
      });

      if (!isKutilmoqda) {
        setTopBannerAlert(`🤖 Yangi signal: ${newSig.pair} ${newSig.type} (Jonli narx: ${newSig.livePrice})`);
        setTimeout(() => setTopBannerAlert(null), 5000);
      }
    } finally {
      setIsRobotAnalyzing(false);
    }
  };

  triggerRobotCheckRef.current = triggerRobotCheck;

  // Run robot AI check on selected interval timer when ON (faster in Razgon mode)
  useEffect(() => {
    if (!robotActive) return;
    const normalIntervalMap: Record<string, number> = {
      '5 daqiqa': 5 * 60 * 1000,
      '15 daqiqa': 15 * 60 * 1000,
      '30 daqiqa': 30 * 60 * 1000,
      '1 soat': 60 * 60 * 1000,
    };
    const razgonIntervalMap: Record<string, number> = {
      '5 daqiqa': 2 * 60 * 1000,
      '15 daqiqa': 2 * 60 * 1000,
      '30 daqiqa': 3 * 60 * 1000,
      '1 soat': 5 * 60 * 1000,
    };
    const map = robotMode === 'razgon' ? razgonIntervalMap : normalIntervalMap;
    const intervalMs = map[robotInterval] || (robotMode === 'razgon' ? 2 * 60 * 1000 : 15 * 60 * 1000);
    const timer = setInterval(() => {
      triggerRobotCheckRef.current();
    }, intervalMs);
    return () => clearInterval(timer);
  }, [robotActive, robotInterval, robotMode]);

  // 🚀 Razgon Early Warning background monitor (pure live ticks in-app; server razgon-alert handles Telegram)
  const runEarlyWarningScanRef = useRef<(forceAi?: boolean) => Promise<void>>(async () => {});

  const runEarlyWarningScan = async (forceCheck = false) => {
    if (earlyScanInFlightRef.current) return;
    if (!isLoggedIn || (!userProfile.isVip && !isAdmin)) return;
    if (!forceCheck && !earlyWarningSettings.enabled) return;

    const pairsToWatch = earlyWarningSettings.pairs.length > 0 ? earlyWarningSettings.pairs : ['XAUUSD'];
    const startedAt = Date.now();
    earlyScanInFlightRef.current = true;
    setIsEarlyScanning(true);

    try {
      const nowLabel = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      let loadedCount = 0;
      let triggeredCount = 0;

      for (const pairSymbol of pairsToWatch) {
        const liveRz = computeLiveRazgonStatus(pairSymbol, tickers, priceHistory);
        if (!liveRz.loaded) continue;
        loadedCount++;

        if (
          (liveRz.direction === 'BUY' || liveRz.direction === 'SELL') &&
          liveRz.confidence >= earlyWarningSettings.minConfidence
        ) {
          triggeredCount++;
          const cooldownKey = `${pairSymbol}_${liveRz.direction}`;
          const lastSent = earlyCooldownRef.current[cooldownKey] || 0;
          const cooldownMs = 15 * 60 * 1000;

          if (forceCheck || Date.now() - lastSent >= cooldownMs) {
            earlyCooldownRef.current[cooldownKey] = Date.now();

            const warningItem: ActiveEarlyWarning = {
              id: Date.now(),
              pair: pairSymbol,
              status: 'TAYYOR',
              direction: liveRz.direction,
              currentPrice: liveRz.currentPrice,
              triggerPrice: liveRz.triggerPrice,
              entry: liveRz.entry,
              stopLoss: liveRz.stopLoss,
              takeProfit1: liveRz.takeProfit,
              takeProfit2: '---',
              takeProfit3: '---',
              bigTarget: liveRz.takeProfit,
              confidence: liveRz.confidence,
              estimatedMinutes: earlyWarningSettings.warningMinutes,
              reason: `${pairSymbol} oxirgi 5 daqiqalik harakat: ${liveRz.move5mFormatted} (${liveRz.tickCount5m} ta jonli tik). Joriy narx: ${liveRz.currentPrice}.`,
              createdAt: new Date().toISOString(),
            };

            if (earlyWarningSettings.sound) {
              playRazgonAlertSound(true);
            }

            if (earlyWarningSettings.inAppBanner) {
              setActiveEarlyWarning(warningItem);
              setTopBannerAlert(
                `🚀 RAZGON BOSHLANDI! ${pairSymbol} ${liveRz.direction} • Trigger: ${liveRz.triggerPrice}`
              );
              setTimeout(() => setTopBannerAlert(null), 8000);
            }

            const histItem = {
              id: warningItem.id,
              date: new Date().toISOString().replace('T', ' ').substring(0, 16),
              pair: pairSymbol,
              type: liveRz.direction,
              isRazgon: true,
              razgonStatus: 'RAZGON TAYYOR',
              result: `TAYYOR (${liveRz.confidence}%)`,
              profit: 'Ochiq',
              entry: liveRz.triggerPrice,
              tf: '5m Tiklar',
              strategy: 'Razgon Ogohlantirish',
              source: '🚀 Razgon Alert',
            };
            setHistoryList((prev) => [histItem, ...prev]);
          }
        }
      }

      setEarlyScanTime(nowLabel);
      setEarlyScanNote(
        loadedCount === 0
          ? 'Narx yuklanmoqda'
          : triggeredCount > 0
          ? `${loadedCount} ta juftlik tekshirildi (${triggeredCount} ta signal)`
          : `${loadedCount} ta juftlik jonli tiklari tekshirildi — Kutilmoqda`
      );
    } finally {
      const remaining = forceCheck ? Math.max(0, 2000 - (Date.now() - startedAt)) : 0;
      if (remaining > 0) {
        setTimeout(() => {
          earlyScanInFlightRef.current = false;
          setIsEarlyScanning(false);
        }, remaining);
      } else {
        earlyScanInFlightRef.current = false;
        setIsEarlyScanning(false);
      }
    }
  };

  runEarlyWarningScanRef.current = runEarlyWarningScan;

  useEffect(() => {
    if (!isLoggedIn || (!userProfile.isVip && !isAdmin) || !earlyWarningSettings.enabled) return;
    const timer = setInterval(() => {
      runEarlyWarningScanRef.current(false);
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, [isLoggedIn, userProfile.isVip, isAdmin, earlyWarningSettings.enabled, earlyWarningSettings.pairs, earlyWarningSettings.warningMinutes, earlyWarningSettings.minConfidence]);

  const completeVerifiedRegistration = async (payload: {
    name: string;
    phone: string;
    password: string;
    telegram: string;
  }) => {
    if (verifyCompletingRef.current) return;
    verifyCompletingRef.current = true;
    setAuthLoading(true);
    setAuthError('');
    try {
      const res = await registerUser(payload);
      setServerConnected(res.serverConnected);
      if (!res.ok || !res.user) {
        setAuthError(res.error || "Ro'yxatdan o'tishda xatolik");
        return;
      }
      const userTg = res.user.telegram || payload.telegram || '';
      setUserProfile({
        phone: res.user.phone,
        name: res.user.name || 'Trader',
        telegram: userTg,
        isVip: isEffectiveVip(res.user),
        vipUntil: res.user.vip_until || null,
        isAdmin: Boolean(res.user.is_admin),
        freeAnalysesToday: freeDailyLimit,
        lastDate: new Date().toDateString(),
      });
      setEarlyWarningSettings((prev) => ({
        ...prev,
        enabled: Boolean(res.user?.razgon_alert),
        telegramUsername: userTg || prev.telegramUsername,
      }));
      setPendingVerification(null);
      setVerifyCodeInput('');
      setVerifyBotConfirmed(false);
      setIsLoggedIn(true);
      setPassword('');
      setTelegramInput('');
    } finally {
      verifyCompletingRef.current = false;
      setAuthLoading(false);
    }
  };

  // Countdown timer (10 minutes) for Telegram verification code
  useEffect(() => {
    if (!pendingVerification) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((pendingVerification.expiresAt - Date.now()) / 1000));
      setVerifyRemainingSec(left);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [pendingVerification]);

  // Poll Supabase forex_alerts every 5 seconds for confidence === 1 set by Telegram bot
  useEffect(() => {
    if (!pendingVerification) return;
    const poll = async () => {
      if (Date.now() >= pendingVerification.expiresAt) return;
      if (verifyCompletingRef.current) return;
      const status = await checkTelegramVerificationStatus({
        id: pendingVerification.alertId,
        phone: pendingVerification.phone,
        code: pendingVerification.code,
      });
      if (status.serverConnected) setServerConnected(true);
      if (status.verified) {
        setVerifyBotConfirmed(true);
        await completeVerifiedRegistration({
          name: pendingVerification.name,
          phone: pendingVerification.phone,
          password: pendingVerification.password,
          telegram: pendingVerification.telegram,
        });
      }
    };
    const interval = setInterval(poll, 5000);
    return () => clearInterval(interval);
  }, [pendingVerification]);

  const issueVerificationCode = async (payload: {
    name: string;
    phone: string;
    password: string;
    telegram: string;
  }) => {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    const cleanTg = payload.telegram.trim();
    const normalizedTg = cleanTg ? (cleanTg.startsWith('@') ? cleanTg : `@${cleanTg}`) : '';
    const res = await createTelegramVerification({
      phone: payload.phone,
      telegram: normalizedTg,
      code,
    });
    setServerConnected(res.serverConnected);
    setPendingVerification({
      name: payload.name,
      phone: payload.phone,
      password: payload.password,
      telegram: normalizedTg,
      code,
      alertId: res.id,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });
    setVerifyCodeInput('');
    setVerifyRemainingSec(600);
    setVerifyBotConfirmed(false);
    setAuthError('');
  };

  const handleConfirmVerificationCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingVerification) return;
    setAuthError('');

    if (Date.now() >= pendingVerification.expiresAt) {
      setAuthError("Kod muddati tugagan (10 daqiqa). 'Yangi kod olish' tugmasini bosing.");
      return;
    }

    const entered = verifyCodeInput.trim();
    if (!entered) {
      setAuthError("4 xonali kodni kiriting");
      return;
    }
    if (entered !== pendingVerification.code) {
      setAuthError("Kod noto'g'ri, qayta tekshiring");
      return;
    }

    await completeVerifiedRegistration({
      name: pendingVerification.name,
      phone: pendingVerification.phone,
      password: pendingVerification.password,
      telegram: pendingVerification.telegram,
    });
  };

  const handleResendVerificationCode = async () => {
    if (!pendingVerification) return;
    setAuthLoading(true);
    try {
      await issueVerificationCode({
        name: pendingVerification.name,
        phone: pendingVerification.phone,
        password: pendingVerification.password,
        telegram: pendingVerification.telegram,
      });
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authMode === 'register') {
        const cleanDigits = String(phone || '').replace(/\D/g, '');
        if (cleanDigits.length < 9) {
          setAuthError("Telefon raqamni to'liq kiriting");
          return;
        }
        if (password.length < 4) {
          setAuthError("Parol kamida 4 ta belgidan iborat bo'lsin");
          return;
        }

        const requireTgVerify =
          appSettings.telegram_verification !== false && !isAdminPhone(phone);

        if (requireTgVerify) {
          const cleanTg = telegramInput.trim().replace(/^@+/, '');
          if (!cleanTg) {
            setAuthError("Telegram username kiriting (tasdiqlash uchun kerak)");
            return;
          }
          const existsRes = await checkPhoneExists(phone);
          setServerConnected(existsRes.serverConnected);
          if (existsRes.exists) {
            setAuthError("Bu raqam allaqachon ro'yxatdan o'tgan");
            return;
          }
          await issueVerificationCode({
            name: fullName.trim() || 'Trader',
            phone,
            password,
            telegram: `@${cleanTg}`,
          });
          return;
        }

        await completeVerifiedRegistration({
          name: fullName,
          phone,
          password,
          telegram: telegramInput.trim(),
        });
      } else {
        const res = await loginUser({ phone, password });
        setServerConnected(res.serverConnected);
        if (!res.ok || !res.user) {
          setAuthError(res.error || "Telefon raqam yoki parol noto'g'ri");
          return;
        }
        const usedToday = Number(res.user.analyses_today || 0);
        const userTg = res.user.telegram || '';
        setUserProfile({
          phone: res.user.phone,
          name: res.user.name || 'Trader',
          email: '',
          telegram: userTg,
          isVip: isEffectiveVip(res.user),
          vipUntil: res.user.vip_until || null,
          isAdmin: Boolean(res.user.is_admin || isAdminPhone(res.user.phone)),
          freeAnalysesToday: Math.max(0, freeDailyLimit - usedToday),
          lastDate: new Date().toDateString(),
        });
        setEarlyWarningSettings((prev) => ({
          ...prev,
          enabled: Boolean(res.user?.razgon_alert),
          telegramUsername: userTg || prev.telegramUsername,
        }));
        setIsLoggedIn(true);
        setPassword('');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setGoogleLoading(true);
    try {
      const res = await signInWithGoogle();
      if (!res.ok) {
        setAuthError(res.error || GOOGLE_AUTH_ERROR_UZ_MSG);
      }
    } catch {
      setAuthError(GOOGLE_AUTH_ERROR_UZ_MSG);
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSaveGoogleProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleUser) return;
    setAuthError('');
    const cleanDigits = normalizePhoneDigits(googlePhoneInput);
    if (cleanDigits.length < 9 || cleanDigits === '998') {
      setAuthError("Telefon raqamni to'liq kiriting");
      return;
    }

    setAuthLoading(true);
    try {
      const res = await registerGoogleUser({
        name: pendingGoogleUser.name,
        email: pendingGoogleUser.email,
        phone: googlePhoneInput,
        telegram: googleTelegramInput.trim().replace(/@+/g, ''),
      });
      setServerConnected(res.serverConnected);
      if (!res.ok || !res.user) {
        setAuthError(res.error || GOOGLE_AUTH_ERROR_UZ_MSG);
        return;
      }

      const created = res.user;
      const usedToday = Number(created.analyses_today || 0);
      const cleanTg = (created.telegram || '')
        .replace(/\s*\([^)]*@[^)]*\)\s*$/, '')
        .replace(/@+/g, '')
        .trim();
      setUserProfile({
        phone: created.phone,
        name: created.name || pendingGoogleUser.name,
        email: pendingGoogleUser.email,
        telegram: cleanTg === pendingGoogleUser.email ? '' : cleanTg,
        isVip: isEffectiveVip(created),
        vipUntil: created.vip_until || null,
        isAdmin: Boolean(created.is_admin || isAdminPhone(created.phone)),
        freeAnalysesToday: Math.max(0, freeDailyLimit - usedToday),
        lastDate: new Date().toDateString(),
      });
      setEarlyWarningSettings((prev) => ({
        ...prev,
        telegramUsername: cleanTg && cleanTg !== pendingGoogleUser.email ? cleanTg : prev.telegramUsername,
      }));
      setPendingGoogleUser(null);
      setIsLoggedIn(true);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCancelGoogleProfile = async () => {
    syncedGoogleEmailRef.current = '';
    await signOutSupabaseAuth();
    setPendingGoogleUser(null);
    setAuthError('');
  };

  const handleLogout = () => {
    syncedGoogleEmailRef.current = '';
    void signOutSupabaseAuth();
    setIsLoggedIn(false);
    setActiveTab('home');
    setAuthError('');
    setPassword('');
    setPendingVerification(null);
    setPendingGoogleUser(null);
    setUserProfile({
      phone: '',
      name: 'Trader',
      email: '',
      telegram: '',
      isVip: false,
      vipUntil: null,
      isAdmin: false,
      freeAnalysesToday: freeDailyLimit,
      lastDate: new Date().toDateString(),
    });
  };

  const compressChartDataUrl = (dataUrl: string): Promise<{ dataUrl: string; imageBase64: string; mimeType: string }> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1280;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetWidth = Math.max(1, Math.round(img.width * scale));
        const targetHeight = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        const compressedUrl = canvas.toDataURL('image/jpeg', 0.8);
        const imageBase64 = compressedUrl.replace(/^data:[^;]+;base64,/, '');
        resolve({ dataUrl: compressedUrl, imageBase64, mimeType: 'image/jpeg' });
      };
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = dataUrl;
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const rawUrl = event.target?.result as string;
        try {
          const compressed = await compressChartDataUrl(rawUrl);
          setChartImage(compressed.dataUrl);
        } catch {
          setChartImage(rawUrl);
        }
        setAnalysisResult(null);
        setUploadWarning('');
        setUploadErrorDetail('');
      };
      reader.readAsDataURL(file);
    }
  };

  const startCamera = async () => {
    setShowCameraModal(true);
    setUploadWarning('');
    setUploadErrorDetail('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.error("Camera access error:", err);
    }
  };

  const capturePhoto = async () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      const rawW = videoRef.current.videoWidth || 640;
      const rawH = videoRef.current.videoHeight || 480;
      const scale = rawW > 1280 ? 1280 / rawW : 1;
      canvas.width = Math.max(1, Math.round(rawW * scale));
      canvas.height = Math.max(1, Math.round(rawH * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        setChartImage(dataUrl);
        setAnalysisResult(null);
        setUploadWarning('');
        setUploadErrorDetail('');
      }
      const stream = videoRef.current.srcObject as MediaStream;
      stream?.getTracks().forEach(track => track.stop());
      setShowCameraModal(false);
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream?.getTracks().forEach(track => track.stop());
    }
    setShowCameraModal(false);
  };

  const runAiAnalysis = async () => {
    if (analyzeMode === 'razgon' && !userProfile.isVip && !isAdmin) {
      setShowVipModal(true);
      return;
    }

    if (!chartImage && analyzeMode === 'normal') {
      setUploadWarning("Avval grafik skrinshotini yuklang");
      setUploadErrorDetail('');
      return;
    }

    if (analyzeMode === 'razgon') {
      const liveRz = computeLiveRazgonStatus(selectedPair, tickers, priceHistory);
      if (!liveRz.loaded) {
        setUploadWarning('Narx yuklanmoqda');
        setUploadErrorDetail('');
        return;
      }

      if (!userProfile.isVip && !isAdmin && userProfile.freeAnalysesToday <= 0) {
        setShowVipModal(true);
        return;
      }

      setUploadWarning('');
      setUploadErrorDetail('');
      setAnalysisResult(null);

      const hasSignal = liveRz.direction === 'BUY' || liveRz.direction === 'SELL';
      const rz = {
        pair: liveRz.pair,
        isRazgon: true,
        razgonStatus: liveRz.razgonStatus,
        direction: liveRz.direction,
        currentPrice: liveRz.currentPrice,
        livePrice: liveRz.currentPrice,
        move5m: liveRz.move5mFormatted,
        triggerPrice: liveRz.triggerPrice,
        entry: liveRz.entry,
        stopLoss: liveRz.stopLoss,
        takeProfit1: liveRz.takeProfit,
        takeProfit2: '---',
        takeProfit3: '---',
        bigTarget: liveRz.takeProfit,
        distancePoints: liveRz.move5mFormatted,
        distancePercent: `${liveRz.confidence}%`,
        probability: liveRz.confidence,
        estimatedTime: '5 daq oyna',
        invalidation: liveRz.stopLoss,
        razgonSabablari: [
          `Joriy jonli narx (${liveRz.source}): ${liveRz.currentPrice}`,
          `5 daqiqalik harakat: ${liveRz.move5mFormatted} (${liveRz.tickCount5m} ta tik)`,
          `Yo'nalish: ${liveRz.direction}`,
        ],
        reason: hasSignal
          ? `${liveRz.pair} oxirgi 5 daqiqada ${liveRz.move5mFormatted} harakat qildi. Joriy narx: ${liveRz.currentPrice}, Trigger: ${liveRz.triggerPrice}, SL: ${liveRz.stopLoss}, TP: ${liveRz.takeProfit}.`
          : `${liveRz.pair} oxirgi 5 daqiqalik harakati ${liveRz.move5mFormatted} (chegara: ±${liveRz.threshold}). Yo'nalish: Kutilmoqda.`,
        strategy: selectedStrategy,
        sourceTime: lastUpdateTime,
      };
      setRazgonResult(rz);

      if (hasSignal) {
        const historyItem = {
          id: Date.now(),
          date: new Date().toISOString().replace('T', ' ').substring(0, 16),
          pair: rz.pair,
          type: rz.direction,
          isRazgon: true,
          razgonStatus: rz.razgonStatus,
          result: rz.razgonStatus,
          profit: 'Ochiq',
          entry: rz.triggerPrice,
          tf: '5m Tiklar',
          strategy: selectedStrategy,
          source: '🚀 Razgon',
          thumbnail: chartImage || undefined,
        };
        setHistoryList((prev) => [historyItem, ...prev]);

        saveSignal({
          phone: userProfile.phone || '',
          pair: String(rz.pair),
          signal: `🚀 ${rz.razgonStatus} ${rz.direction}`,
          entry: String(rz.entry),
          stop_loss: String(rz.stopLoss),
          take_profit: String(rz.takeProfit1),
          strategy: selectedStrategy,
          reason: String(rz.reason),
          confidence: rz.probability,
          source: '🚀 Razgon',
        }).then((r) => {
          if (r.serverConnected) setServerConnected(true);
        });

        setTopBannerAlert(`🚀 RAZGON TAYYOR: ${rz.pair} ${rz.direction}, Trigger ${rz.triggerPrice}`);
        setTimeout(() => setTopBannerAlert(null), 6500);
      }
      return;
    }

    if (!userProfile.isVip && !isAdmin && userProfile.freeAnalysesToday <= 0) {
      setShowVipModal(true);
      return;
    }

    setUploadWarning('');
    setUploadErrorDetail('');
    setIsScanning(true);
    setAnalysisResult(null);
    setRazgonResult(null);
    setScanStepText("AI grafikni o'qiyapti...");

    if (!userProfile.isVip && !isAdmin) {
      setUserProfile((prev: any) => ({
        ...prev,
        freeAnalysesToday: Math.max(0, prev.freeAnalysesToday - 1)
      }));
    }

    try {
      const { imageBase64, mimeType } = await compressChartDataUrl(chartImage!);

      const res = await fetch('https://ytnkqvbvcedmfoiqlchg.supabase.co/functions/v1/grafik-tahlil', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          apikey: SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          symbol: selectedPair,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      const rawBody = await res.text();
      let data: any = null;
      if (contentType.includes('application/json') || rawBody.trim().startsWith('{')) {
        try {
          data = JSON.parse(rawBody);
        } catch {
          data = null;
        }
      }

      setIsScanning(false);

      if (!res.ok || data?.success === false || data?.error) {
        const serverErr =
          (typeof data?.error === 'string' && data.error) ||
          (typeof data?.message === 'string' && data.message) ||
          (typeof data?.msg === 'string' && data.msg) ||
          rawBody.trim() ||
          res.statusText ||
          'Server error';
        setUploadWarning("Tahlil qilib bo'lmadi, qayta urinib ko'ring");
        setUploadErrorDetail(`HTTP ${res.status}: ${serverErr}`);
        return;
      }

      const textPayload =
        typeof data === 'string'
          ? data
          : typeof data?.analysis === 'string'
          ? data.analysis
          : typeof data?.result === 'string'
          ? data.result
          : typeof data?.text === 'string'
          ? data.text
          : typeof data?.reply === 'string'
          ? data.reply
          : typeof data?.message === 'string'
          ? data.message
          : !data && rawBody.trim()
          ? rawBody.trim()
          : null;

      if (textPayload) {
        const cleanText = textPayload.trim();
        if (!cleanText) {
          setUploadWarning("Tahlil qilib bo'lmadi, qayta urinib ko'ring");
          setUploadErrorDetail(`HTTP ${res.status}: ${rawBody.trim() || "Bo'sh javob"}`);
          return;
        }
        const upper = cleanText.toUpperCase();
        const inferredSignal = upper.includes('BUY') ? 'BUY' : upper.includes('SELL') ? 'SELL' : 'TAHLIL';
        const textResult = {
          pair: selectedPair,
          timeframe: selectedTimeframe,
          strategy: selectedStrategy,
          signal: inferredSignal,
          text: cleanText,
          reason: cleanText,
        };
        setAnalysisResult(textResult);

        const historyItem = {
          id: Date.now(),
          date: new Date().toISOString().replace('T', ' ').substring(0, 16),
          pair: selectedPair,
          type: inferredSignal,
          result: 'OCHIQ',
          profit: 'Ochiq',
          entry: '---',
          tf: selectedTimeframe,
          strategy: selectedStrategy,
          source: 'Manual',
          thumbnail: chartImage,
        };
        setHistoryList((prev) => [historyItem, ...prev]);

        saveSignal({
          phone: userProfile.phone || '',
          pair: selectedPair,
          signal: inferredSignal,
          entry: '---',
          stop_loss: '---',
          take_profit: '---',
          strategy: selectedStrategy,
          reason: cleanText,
          source: 'Manual',
        }).then((r) => {
          if (r.serverConnected) setServerConnected(true);
        });
      } else {
        const obj = data?.analysis && typeof data.analysis === 'object' ? data.analysis : data;
        if (!obj || (typeof obj !== 'object') || (!obj.signal && !obj.reason && !obj.text && !obj.entry)) {
          setUploadWarning("Tahlil qilib bo'lmadi, qayta urinib ko'ring");
          setUploadErrorDetail(`HTTP ${res.status}: ${rawBody.trim() || "Noto'g'ri javob formati"}`);
          return;
        }

        const result = {
          ...obj,
          pair: obj.pair || selectedPair,
          timeframe: obj.timeframe || selectedTimeframe,
          strategy: obj.strategy || selectedStrategy,
          reason: obj.reason || obj.text || '',
        };
        setAnalysisResult(result);

        const historyItem = {
          id: Date.now(),
          date: new Date().toISOString().replace('T', ' ').substring(0, 16),
          pair: result.pair || selectedPair,
          type: result.signal || 'BUY',
          result: 'OCHIQ',
          profit: 'Ochiq',
          entry: result.entry || '---',
          tf: result.timeframe || selectedTimeframe,
          strategy: selectedStrategy,
          source: 'Manual',
          thumbnail: chartImage,
        };
        setHistoryList((prev) => [historyItem, ...prev]);

        saveSignal({
          phone: userProfile.phone || '',
          pair: String(result.pair || selectedPair),
          signal: String(result.signal || 'KUTISH'),
          entry: String(result.entry || '---'),
          stop_loss: String(result.stopLoss || '---'),
          take_profit: String(result.takeProfit1 || result.takeProfit || '---'),
          strategy: selectedStrategy,
          reason: String(result.reason || ''),
          confidence: result.confidence,
          source: 'Manual',
        }).then((r) => {
          if (r.serverConnected) setServerConnected(true);
        });
      }

      if (!userProfile.isVip && !isAdmin && userProfile.phone) {
        const usedToday = Math.max(0, freeDailyLimit - Math.max(0, userProfile.freeAnalysesToday - 1));
        incrementUserAnalysesToday(userProfile.phone, usedToday);
      }
    } catch (err: any) {
      setIsScanning(false);
      setUploadWarning("Tahlil qilib bo'lmadi, qayta urinib ko'ring");
      setUploadErrorDetail(err?.message ? String(err.message) : 'Tarmoq xatosi');
    }
  };

  const copyToClipboard = (text: string, fieldKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const calculateLotSize = () => {
    const bal = parseFloat(balance) || 10000;
    const risk = parseFloat(riskPct) || 2;
    const pips = parseFloat(slPips) || 30;
    const riskAmount = (bal * risk) / 100;
    const lot = riskAmount / (pips * 10);
    setCalcLotResult(Math.max(0.01, lot).toFixed(2));
  };

  const calculateProfitUSD = () => {
    const lot = parseFloat(profLot) || 1;
    const entry = parseFloat(entryPrice) || 0;
    const exit = parseFloat(exitPrice) || 0;
    const diff = Math.abs(exit - entry);
    const profit = diff * lot * (profPair === 'XAUUSD' ? 100 : 100000);
    setCalcProfitResult('$' + profit.toFixed(2));
  };

  const isStrategyUnlocked = (stratName: string) => {
    if (userProfile.isVip || isAdmin) return true;
    if (stratName === 'Price Action' || stratName === 'Support / Resistance') return true;
    return false;
  };

  if (showSplash) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 relative overflow-hidden">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-amber-500/15 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-1/3 left-1/2 -translate-x-1/2 w-80 h-80 bg-purple-600/15 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col items-center gap-4 text-center">
          <BrandLogo sizeClass="w-28 h-28" pulse />
          <div>
            <h1 className="text-2xl font-extrabold tracking-wider bg-gradient-to-r from-amber-200 via-amber-400 to-amber-600 bg-clip-text text-transparent">
              FOREX GENIUS UZ
            </h1>
            <p className="text-[11px] text-zinc-400 font-semibold tracking-[0.2em] mt-1">
              AI FOREX ANALYTICS
            </p>
          </div>
          <div className="w-36 h-1 rounded-full bg-zinc-900 overflow-hidden border border-amber-500/30 mt-2">
            <div className="h-full w-2/3 bg-gradient-to-r from-amber-500 via-yellow-300 to-purple-500 animate-pulse rounded-full"></div>
          </div>
        </div>
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 relative overflow-hidden">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="w-full max-w-md bg-zinc-950/80 backdrop-blur-xl border border-amber-500/30 rounded-3xl p-8 shadow-2xl relative z-10">
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <BrandLogo sizeClass="w-24 h-24" />
            </div>
            <h1 className="text-2xl font-extrabold tracking-wider bg-gradient-to-r from-amber-200 via-amber-400 to-amber-600 bg-clip-text text-transparent">
              FOREX GENIUS UZ
            </h1>
            <p className="text-[11px] text-amber-300/80 mt-1 font-semibold tracking-[0.16em]">
              AI FOREX ANALYTICS
            </p>
            <p className="text-xs text-zinc-400 mt-2 font-medium">
              {authMode === 'login' ? t.loginTitle : t.registerTitle}
            </p>
          </div>

          {pendingGoogleUser ? (
            <form onSubmit={handleSaveGoogleProfile} className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={handleCancelGoogleProfile}
                  className="text-xs font-bold text-zinc-400 hover:text-amber-400 flex items-center gap-1 transition-colors"
                >
                  ← Orqaga
                </button>
                <span className="text-[11px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-0.5 rounded-full">
                  Google ulandi
                </span>
              </div>

              <div className="bg-zinc-900/90 border border-amber-500/30 rounded-2xl p-4 text-center space-y-1">
                <h2 className="text-base font-black text-amber-300">
                  Telefon va Telegramingizni yozing
                </h2>
                <p className="text-xs font-bold text-white">{pendingGoogleUser.name}</p>
                <p className="text-[11px] font-mono text-zinc-400">{pendingGoogleUser.email}</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-amber-300/80 mb-1.5 uppercase tracking-wider">
                  Telefon Raqam
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500">
                    <Smartphone className="w-4 h-4" />
                  </span>
                  <input
                    type="text"
                    value={googlePhoneInput}
                    onChange={(e) => setGooglePhoneInput(e.target.value)}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
                    placeholder="+998 90 123 45 67"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-amber-300/80 mb-1.5 uppercase tracking-wider">
                  Telegram username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 text-sm font-bold">
                    @
                  </span>
                  <input
                    type="text"
                    value={googleTelegramInput}
                    onChange={(e) => setGoogleTelegramInput(e.target.value.replace(/@+/g, ''))}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
                    placeholder="username (masalan: trader_uz)"
                  />
                </div>
              </div>

              {authError && (
                <div className="bg-red-500/15 border border-red-500/40 rounded-xl px-3.5 py-2.5 text-xs font-bold text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-black font-black py-3.5 rounded-xl shadow-lg shadow-amber-500/30 hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{authLoading ? 'Saqlanmoqda...' : 'Saqlash'}</span>
              </button>
            </form>
          ) : pendingVerification ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setPendingVerification(null);
                    setVerifyCodeInput('');
                    setAuthError('');
                  }}
                  className="text-xs font-bold text-zinc-400 hover:text-amber-400 flex items-center gap-1 transition-colors"
                >
                  ← Orqaga
                </button>
                <span
                  className={`text-xs font-mono font-black px-2.5 py-1 rounded-lg border ${
                    verifyRemainingSec > 60
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                      : 'bg-red-500/15 text-red-300 border-red-500/40'
                  }`}
                >
                  {String(Math.floor(verifyRemainingSec / 60)).padStart(2, '0')}:
                  {String(verifyRemainingSec % 60).padStart(2, '0')}
                </span>
              </div>

              <div className="bg-gradient-to-br from-amber-500/20 via-purple-950/35 to-zinc-950 border border-amber-400/50 rounded-2xl p-5 text-center space-y-2 shadow-xl shadow-amber-500/10">
                <p className="text-xs font-bold text-amber-200">
                  Koddi Telegram botga yuboring
                </p>
                <div className="flex items-center justify-center gap-3">
                  <span className="text-4xl font-black font-mono tracking-[0.28em] bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-500 bg-clip-text text-transparent pl-2">
                    {pendingVerification.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(pendingVerification.code);
                      setVerifyCopied(true);
                      setTimeout(() => setVerifyCopied(false), 2000);
                    }}
                    className="p-2 rounded-xl bg-zinc-900 border border-amber-500/40 text-amber-300 hover:bg-amber-500/15 transition-colors"
                    title="Nusxalash"
                  >
                    {verifyCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-zinc-400">
                  {pendingVerification.telegram} • Bot har 5 soniyada avtomatik tekshiriladi
                </p>
              </div>

              <a
                href="https://t.me/forexgeniusuz_bot"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 bg-gradient-to-r from-sky-500 to-blue-600 hover:opacity-95 text-white font-black text-xs rounded-xl shadow-lg shadow-sky-500/25 flex items-center justify-center gap-2 transition-opacity"
              >
                <Send className="w-4 h-4" /> Botga o'tish
              </a>

              {verifyBotConfirmed && (
                <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl px-3.5 py-2.5 text-xs font-bold text-emerald-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Telegram orqali tasdiqlandi! Kirilmoqda...</span>
                </div>
              )}

              <form onSubmit={handleConfirmVerificationCode} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-amber-300/80 mb-1.5 uppercase tracking-wider">
                    Koddi yozing
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={verifyCodeInput}
                    onChange={(e) => setVerifyCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="4 xonali kod"
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-3 text-center text-lg font-mono font-black tracking-[0.35em] text-white focus:outline-none focus:border-amber-500 transition-colors"
                  />
                </div>

                {authError && (
                  <div className="bg-red-500/15 border border-red-500/40 rounded-xl px-3.5 py-2.5 text-xs font-bold text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                {verifyRemainingSec === 0 && (
                  <div className="bg-amber-500/15 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-xs font-bold text-amber-300 text-center">
                    Kod muddati tugagan. Yangi kod oling.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={authLoading || verifyRemainingSec === 0}
                  className="w-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-black font-black py-3.5 rounded-xl shadow-lg shadow-amber-500/30 hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{authLoading ? 'Tekshirilmoqda...' : 'Tasdiqlash'}</span>
                </button>
              </form>

              <button
                type="button"
                disabled={authLoading}
                onClick={handleResendVerificationCode}
                className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-amber-300 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${authLoading ? 'animate-spin' : ''}`} />
                <span>Yangi kod olish</span>
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={googleLoading || authLoading}
                className="w-full bg-white hover:bg-zinc-100 active:scale-[0.98] text-zinc-900 font-bold py-3.5 px-4 rounded-xl shadow-lg shadow-white/10 transition-all flex items-center justify-center gap-3 disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{googleLoading ? 'Ulanmoqda...' : 'Google orqali kirish'}</span>
              </button>

              {authError === GOOGLE_AUTH_ERROR_UZ_MSG && (
                <div className="mt-3 bg-amber-500/15 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-xs font-bold text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                  <span>{authError}</span>
                </div>
              )}

              <div className="flex items-center gap-3 my-4">
                <div className="flex-1 h-px bg-zinc-800" />
                <span className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">yoki</span>
                <div className="flex-1 h-px bg-zinc-800" />
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                {authMode === 'register' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-amber-300/80 mb-1.5 uppercase tracking-wider">
                        Ism / Name
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500">
                          <User className="w-4 h-4" />
                        </span>
                        <input 
                          type="text" 
                          value={fullName} 
                          onChange={(e) => setFullName(e.target.value)} 
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
                          placeholder="Ismingizni kiriting"
                          required 
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-amber-300/80 mb-1.5 uppercase tracking-wider">
                        Telegram {appSettings.telegram_verification !== false ? '*' : '(ixtiyoriy)'}
                      </label>
                      <div className="relative">
                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500 text-sm font-bold">
                          @
                        </span>
                        <input 
                          type="text" 
                          value={telegramInput} 
                          onChange={(e) => setTelegramInput(e.target.value)} 
                          className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
                          placeholder="username (masalan: trader_uz)"
                          required={appSettings.telegram_verification !== false && !isAdminPhone(phone)}
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-amber-300/80 mb-1.5 uppercase tracking-wider">
                    Telefon Raqam / Phone
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500">
                      <Smartphone className="w-4 h-4" />
                    </span>
                    <input 
                      type="text" 
                      value={phone} 
                      onChange={(e) => setPhone(e.target.value)} 
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
                      placeholder={t.phonePlaceholder}
                      required 
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-amber-300/80 mb-1.5 uppercase tracking-wider">
                    Parol / Password
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500">
                      <Lock className="w-4 h-4" />
                    </span>
                    <input 
                      type="password" 
                      value={password} 
                      onChange={(e) => setPassword(e.target.value)} 
                      className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:outline-none focus:border-amber-500 transition-colors"
                      placeholder={t.passwordPlaceholder}
                      required 
                    />
                  </div>
                </div>

                {authError && authError !== GOOGLE_AUTH_ERROR_UZ_MSG && (
                  <div className="bg-red-500/15 border border-red-500/40 rounded-xl px-3.5 py-2.5 text-xs font-bold text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{authError}</span>
                  </div>
                )}

                <button 
                  type="submit"
                  disabled={authLoading}
                  className="w-full mt-6 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-black font-bold py-3.5 rounded-xl shadow-lg shadow-amber-500/30 hover:opacity-95 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <span>{authLoading ? 'Tekshirilmoqda...' : authMode === 'login' ? t.loginBtn : t.registerBtn}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="mt-6 text-center">
                <button 
                  onClick={() => {
                    setAuthMode(authMode === 'login' ? 'register' : 'login');
                    setAuthError('');
                    setPendingVerification(null);
                  }}
                  className="text-xs text-amber-400/80 hover:text-amber-300 font-medium transition-colors"
                >
                  {authMode === 'login' ? t.noAccount : t.hasAccount} <span className="underline font-bold">O'tish</span>
                </button>
              </div>
            </>
          )}

          <div className="mt-6 pt-5 border-t border-zinc-900 text-center space-y-3">
            <div className="text-[11px] text-zinc-400 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
              <Phone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="whitespace-nowrap">Qo'llab-quvvatlash:</span>
              <span className="font-mono font-bold text-amber-300 whitespace-nowrap">{appSettings.support_phone}</span>
            </div>
            <div className="flex justify-center gap-3">
              <button onClick={() => setLang('uz')} className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${lang === 'uz' ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'}`}>O'zbekcha</button>
              <button onClick={() => setLang('ru')} className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${lang === 'ru' ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'}`}>Русский</button>
              <button onClick={() => setLang('en')} className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${lang === 'en' ? 'bg-amber-500 text-black' : 'bg-zinc-900 text-zinc-400'}`}>English</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Maintenance mode screen for non-admin users
  if (appSettings.maintenance && !isAdmin) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 relative overflow-hidden">
        <div className="absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="w-full max-w-md bg-zinc-950 border border-amber-500/40 rounded-3xl p-8 text-center space-y-5 relative z-10 shadow-2xl">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center">
            <Wrench className="w-8 h-8 text-amber-400" />
          </div>
          <h1 className="text-xl font-black text-amber-400">Texnik ishlar ketmoqda, tez orada qaytamiz</h1>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Ilova xizmatlarini yanada yaxshilash uchun profilaktika ishlari olib borilmoqda.
          </p>
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-1">
            <span className="text-[10px] text-zinc-400 uppercase font-bold block">Qo'llab-quvvatlash</span>
            <span className="text-sm font-mono font-black text-amber-300 flex items-center justify-center gap-2">
              <Phone className="w-4 h-4" /> {appSettings.support_phone}
            </span>
          </div>
          <button
            onClick={handleLogout}
            className="w-full py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 text-xs font-bold rounded-xl transition-colors"
          >
            Chiqish
          </button>
        </div>
      </div>
    );
  }

  const activeBroadcast =
    appSettings.broadcast &&
    appSettings.broadcast.id !== dismissedBroadcastId &&
    (appSettings.broadcast.audience === 'Hammaga' ||
      (appSettings.broadcast.audience === 'VIP' && (userProfile.isVip || isAdmin)) ||
      (appSettings.broadcast.audience === 'FREE' && !userProfile.isVip && !isAdmin))
      ? appSettings.broadcast
      : null;

  return (
    <div className="min-h-screen bg-black text-white pb-28 selection:bg-amber-500 selection:text-black">
      {/* Top Banner Alert */}
      {topBannerAlert && (
        <div className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-r from-amber-600 via-amber-500 to-purple-600 text-black font-extrabold text-xs py-3 px-4 text-center shadow-xl flex items-center justify-center gap-2 animate-bounce">
          <Bot className="w-4 h-4" />
          <span>{topBannerAlert}</span>
        </div>
      )}

      {/* Admin Broadcast Banner */}
      {activeBroadcast && (
        <div className="bg-gradient-to-r from-purple-900/90 via-zinc-900 to-amber-900/70 border-b border-amber-500/40 px-4 py-2.5 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Megaphone className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <span className="text-xs font-black text-amber-300 block">{activeBroadcast.title}</span>
              {activeBroadcast.text && (
                <span className="text-[11px] text-zinc-200 block leading-snug">{activeBroadcast.text}</span>
              )}
            </div>
          </div>
          <button
            onClick={() => setDismissedBroadcastId(activeBroadcast.id)}
            className="text-zinc-400 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-zinc-950/90 backdrop-blur-md border-b border-amber-500/20 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <BrandLogo sizeClass="w-12 h-12" />
          <div>
            <h1 className="text-sm font-extrabold tracking-wider bg-gradient-to-r from-amber-200 via-amber-400 to-amber-600 bg-clip-text text-transparent">
              {t.appName}
            </h1>
            <p className="text-[10px] text-zinc-400 font-medium tracking-wide">AI FOREX ANALYTICS</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {userProfile.isVip || isAdmin ? (
            <span className="bg-gradient-to-r from-amber-500 to-amber-300 text-black text-[10px] font-extrabold px-2.5 py-1 rounded-full shadow-lg shadow-amber-500/20 flex items-center gap-1">
              <Award className="w-3 h-3" /> {t.vipBadge}
            </span>
          ) : (
            <button 
              onClick={() => setShowVipModal(true)}
              className="bg-zinc-900 border border-amber-500/40 text-amber-400 text-[10px] font-bold px-2.5 py-1 rounded-full hover:bg-amber-500/10 transition-colors flex items-center gap-1"
            >
              <Zap className="w-3 h-3 text-amber-400" /> {t.freeBadge} ({userProfile.freeAnalysesToday}/{freeDailyLimit})
            </button>
          )}

          <select 
            value={lang} 
            onChange={(e) => setLang(e.target.value as any)}
            className="bg-zinc-900 border border-zinc-800 rounded-lg text-xs px-2 py-1 text-amber-400 font-medium focus:outline-none"
          >
            <option value="uz">UZ</option>
            <option value="ru">RU</option>
            <option value="en">EN</option>
          </select>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-4xl mx-auto p-4 md:p-6">
        {/* ================= HOME TAB (Asosiy) ================= */}
        {activeTab === 'home' && (
          <div className="space-y-6 animate-fadeIn">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-zinc-400 uppercase tracking-widest">{t.liveTickers}</span>
                  <button
                    onClick={() => {
                      fetchLivePrices();
                      fetchCryptoLivePrices(true);
                    }}
                    disabled={isRefreshingPrices}
                    className="p-1.5 hover:bg-zinc-800 rounded-lg text-amber-400 transition-colors disabled:opacity-50"
                    title="Yangilash"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingPrices ? 'animate-spin' : ''}`} />
                  </button>
                  <a
                    href="https://t.me/FOREXGENIUSUZ"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-purple-950/80 to-zinc-900 border border-amber-500/40 hover:border-amber-400 text-amber-300 text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors"
                  >
                    📢 Kanal
                  </a>
                </div>
                <div className="flex items-center gap-1.5 text-[10px]">
                  {liveStatus === 'success' || tickers.some((t) => t.price !== null) ? (
                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                      ● LIVE • Yangilandi: {lastUpdateTime} • Manba: {dataSource}
                    </span>
                  ) : liveStatus === 'loading' ? (
                    <span className="text-amber-400 font-bold flex items-center gap-1">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Yuklanmoqda...
                    </span>
                  ) : (
                    <span className="text-red-400 font-bold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Ulanish xatosi, qayta urinilmoqda...
                    </span>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {tickers.map((item, idx) => (
                  <div key={idx} className="bg-zinc-900/80 backdrop-blur-md border border-zinc-800/80 rounded-2xl p-3 hover:border-amber-500/40 transition-all">
                    <div className="flex items-center justify-between text-xs font-bold text-zinc-300 mb-1">
                      <span>{item.symbol}</span>
                      {item.price !== null && item.change !== null && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${item.isUp ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400'}`}>
                          {item.isUp ? '+' : ''}{Number(item.change).toFixed(2)}%
                        </span>
                      )}
                    </div>
                    <div className="text-base font-extrabold font-mono text-white">
                      {item.price !== null ? item.price.toLocaleString() : '---'}
                    </div>
                    <div className="text-[10px] text-zinc-500 mt-0.5">
                      {item.name}
                      {item.price === null && liveStatus === 'loading'
                        ? ' (Yuklanmoqda...)'
                        : item.source !== '---'
                        ? ` • ${item.source}`
                        : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="relative group my-8">
              <div className="absolute -inset-1 bg-gradient-to-r from-amber-600 via-amber-400 to-purple-600 rounded-3xl blur-md opacity-75 group-hover:opacity-100 transition duration-1000 group-hover:duration-200"></div>
              <button 
                onClick={() => setActiveTab('analyze')}
                className="relative w-full py-5 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-black font-black text-base sm:text-lg rounded-2xl shadow-2xl shadow-amber-500/30 flex items-center justify-center gap-3 transform active:scale-[0.99] transition-all"
              >
                <Camera className="w-6 h-6 animate-bounce" />
                <span>{t.analyzeButton}</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 text-center">
                <div className="text-xl sm:text-2xl font-black text-amber-400 font-mono">78%</div>
                <div className="text-[11px] text-zinc-400 mt-1 font-medium">{t.accuracy}</div>
              </div>
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 text-center">
                <div className="text-xl sm:text-2xl font-black text-white font-mono">24</div>
                <div className="text-[11px] text-zinc-400 mt-1 font-medium">{t.signalsToday}</div>
              </div>
              <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 text-center">
                <div className="text-xl sm:text-2xl font-black text-emerald-400 font-mono">12,450</div>
                <div className="text-[11px] text-zinc-400 mt-1 font-medium">{t.activeTraders}</div>
              </div>
            </div>

            {!userProfile.isVip && !isAdmin && (
              <div className="relative bg-gradient-to-r from-zinc-900 via-zinc-900 to-zinc-950 border border-amber-500/40 rounded-3xl p-6 overflow-hidden shadow-xl">
                <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none"></div>
                <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 text-amber-400 text-xs font-bold mb-1">
                      <Sparkles className="w-4 h-4" /> VIP CLUB
                    </div>
                    <h3 className="text-lg font-bold text-white">{t.vipBannerTitle}</h3>
                    <p className="text-xs text-zinc-400 mt-1 max-w-md">{t.vipBannerDesc}</p>
                  </div>
                  <button 
                    onClick={() => setShowVipModal(true)}
                    className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-amber-500/20 hover:opacity-95 transition-all whitespace-nowrap"
                  >
                    {t.getVipNow}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= ANALYZE TAB (Tahlil) ================= */}
        {activeTab === 'analyze' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-extrabold text-amber-400 uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4" /> Savdo Strategiyasini Tanlang
                </h3>
                <span className="text-[10px] text-zinc-400">Joriy: <strong className="text-amber-400">{selectedStrategy}</strong></span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {STRATEGIES_LIST.map((strat) => {
                  const unlocked = isStrategyUnlocked(strat.id);
                  const isSelected = selectedStrategy === strat.id;
                  return (
                    <button
                      key={strat.id}
                      onClick={() => {
                        if (!unlocked) {
                          setShowVipModal(true);
                          return;
                        }
                        setSelectedStrategy(strat.id);
                      }}
                      className={`relative p-3 rounded-2xl border text-left transition-all flex flex-col justify-between ${
                        isSelected 
                          ? 'bg-amber-500/15 border-amber-500 shadow-lg shadow-amber-500/25 ring-1 ring-amber-500' 
                          : 'bg-zinc-900/70 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      {!unlocked && (
                        <div className="absolute top-2.5 right-2.5 bg-black/80 p-1 rounded-lg border border-amber-500/40 text-amber-400">
                          <Lock className="w-3.5 h-3.5" />
                        </div>
                      )}
                      <div>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          strat.difficulty === 'Oson' ? 'bg-emerald-500/10 text-emerald-400' :
                          strat.difficulty === "O'rta" ? 'bg-amber-500/10 text-amber-400' : 'bg-purple-500/10 text-purple-400'
                        }`}>
                          {strat.difficulty}
                        </span>
                        <h4 className="text-xs font-extrabold text-white mt-2 line-clamp-1">{strat.name}</h4>
                      </div>
                      <span className="text-[10px] text-zinc-400 mt-2 block font-mono">{strat.bestTf}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-5 space-y-4">
              {/* Mode selector: [Oddiy Signal] [🚀 Razgon] */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-zinc-950 border border-zinc-800 rounded-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setAnalyzeMode('normal');
                    setRazgonResult(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all ${
                    analyzeMode === 'normal'
                      ? 'bg-zinc-800 text-amber-300 border border-amber-500/40 shadow'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Oddiy Signal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!userProfile.isVip && !isAdmin) {
                      setShowVipModal(true);
                      return;
                    }
                    setAnalyzeMode('razgon');
                    setAnalysisResult(null);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                    analyzeMode === 'razgon'
                      ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 text-white shadow-[0_0_20px_rgba(245,158,11,0.55)] border border-amber-300/70'
                      : 'text-zinc-300 hover:text-amber-300'
                  }`}
                >
                  <span>🚀 Razgon</span>
                  {!userProfile.isVip && !isAdmin && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                </button>
              </div>

              <h2 className="text-base font-extrabold text-amber-400 flex items-center gap-2">
                {analyzeMode === 'razgon' ? (
                  <>
                    <Rocket className="w-5 h-5 text-orange-400" /> 🚀 Razgon Rejimi (M5 • M15 • H1)
                  </>
                ) : (
                  <>
                    <BarChart2 className="w-5 h-5" /> AI Chart Tahlili ({selectedStrategy})
                  </>
                )}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.pair}</label>
                  <select 
                    value={selectedPair} 
                    onChange={(e) => setSelectedPair(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
                  >
                    <option value="XAUUSD">XAUUSD (Gold)</option>
                    <option value="EURUSD">EURUSD</option>
                    <option value="GBPUSD">GBPUSD</option>
                    <option value="BTCUSD">BTCUSD</option>
                    <option value="USDJPY">USDJPY</option>
                    <option value="AUDUSD">AUDUSD</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.timeframe}</label>
                  <select 
                    value={selectedTimeframe} 
                    onChange={(e) => setSelectedTimeframe(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
                  >
                    <option value="M1">M1</option>
                    <option value="M5">M5</option>
                    <option value="M15">M15</option>
                    <option value="M30">M30</option>
                    <option value="H1">H1</option>
                    <option value="H4">H4</option>
                    <option value="D1">D1</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-400 mb-2">{t.uploadChart}</label>
                {chartImage ? (
                  <div className="relative rounded-2xl overflow-hidden border border-amber-500/40 bg-black aspect-video flex items-center justify-center">
                    <img src={chartImage} alt="Chart preview" className="w-full h-full object-cover" />
                    {isScanning && (
                      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3 p-4">
                        <div className="w-full h-1 bg-amber-400 shadow-[0_0_20px_#fbbf24] animate-scan absolute top-0"></div>
                        <BrandLogo sizeClass="w-14 h-14" pulse />
                        <div className="bg-zinc-900 border border-amber-500/50 px-5 py-2.5 rounded-2xl text-amber-300 text-xs font-extrabold flex items-center gap-2.5 shadow-2xl">
                          <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                          <span>{scanStepText}</span>
                        </div>
                      </div>
                    )}
                    <button 
                      onClick={() => setChartImage(null)}
                      className="absolute top-3 right-3 bg-black/70 hover:bg-red-600 text-white p-2 rounded-xl transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="border-2 border-dashed border-zinc-800 hover:border-amber-500 rounded-2xl p-6 text-center cursor-pointer transition-colors flex flex-col items-center justify-center bg-zinc-950">
                      <Upload className="w-8 h-8 text-amber-400 mb-2" />
                      <span className="text-xs font-bold text-zinc-300">Galeriyadan yuklash</span>
                      <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                    </label>

                    <button 
                      type="button" 
                      onClick={startCamera}
                      className="border-2 border-dashed border-zinc-800 hover:border-amber-500 rounded-2xl p-6 text-center cursor-pointer transition-colors flex flex-col items-center justify-center bg-zinc-950"
                    >
                      <Camera className="w-8 h-8 text-amber-400 mb-2" />
                      <span className="text-xs font-bold text-zinc-300">{t.cameraCapture}</span>
                    </button>
                  </div>
                )}
                {uploadWarning && (
                  <div className="mt-2 space-y-1">
                    <div className={`text-xs font-bold flex items-center gap-1.5 px-3 py-2 rounded-xl border ${
                      uploadWarning === 'Grafik tahlil tez orada'
                        ? 'text-amber-300 bg-amber-500/10 border-amber-500/30'
                        : 'text-red-400 bg-red-950/30 border-red-500/30'
                    }`}>
                      {uploadWarning === 'Grafik tahlil tez orada' ? (
                        <Clock className="w-4 h-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      )}
                      <span>{uploadWarning}</span>
                    </div>
                    {uploadErrorDetail && (
                      <p className="text-[11px] text-zinc-400 px-2 font-mono break-all">
                        {uploadErrorDetail}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {analyzeMode === 'razgon' && (
                <LiveRazgonStatusCard
                  status={computeLiveRazgonStatus(selectedPair, tickers, priceHistory)}
                  lastUpdateTime={lastUpdateTime}
                />
              )}

              <button 
                onClick={runAiAnalysis}
                disabled={isScanning}
                className={`w-full py-4 font-black text-sm sm:text-base rounded-2xl shadow-lg hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-50 ${
                  analyzeMode === 'razgon'
                    ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 text-white shadow-[0_0_22px_rgba(245,158,11,0.45)]'
                    : 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-black shadow-amber-500/25'
                }`}
              >
                {analyzeMode === 'razgon' ? <Rocket className="w-5 h-5" /> : <Sparkles className="w-5 h-5" />}
                <span>{isScanning ? scanStepText : analyzeMode === 'razgon' ? '🚀 RAZGON TAHLIL QILISH' : t.aiAnalyzeBtn}</span>
              </button>
            </div>

            {razgonResult && (
              <RazgonCard
                data={razgonResult}
                copied={copiedField === 'razgon-tahlil'}
                onCopy={(txt) => copyToClipboard(txt, 'razgon-tahlil')}
              />
            )}

            {analysisResult && (
              <div className={`border rounded-3xl p-6 space-y-5 animate-fadeIn shadow-2xl backdrop-blur-md ${
                analysisResult.signal === 'BUY' 
                  ? 'bg-zinc-900/95 border-emerald-500/50 shadow-emerald-500/10' 
                  : analysisResult.signal === 'SELL' 
                  ? 'bg-zinc-900/95 border-red-500/50 shadow-red-500/10' 
                  : 'bg-zinc-900/95 border-amber-500/50 shadow-amber-500/10'
              }`}>
                <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                  <div>
                    <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                      <span>{analysisResult.pair}</span>
                      {analysisResult.timeframe && (
                        <span className="text-xs bg-zinc-800 px-2 py-0.5 rounded text-zinc-300 font-mono">{analysisResult.timeframe}</span>
                      )}
                    </h3>
                    {analysisResult.currentPrice && (
                      <p className="text-xs text-amber-400 font-mono mt-1 font-bold">Grafikdan o'qilgan narx: {analysisResult.currentPrice}</p>
                    )}
                    <div className="mt-1 flex items-center gap-2">
                      <span className="bg-amber-500/20 text-amber-400 border border-amber-500/40 px-2 py-0.5 rounded text-[10px] font-extrabold">
                        Strategiya: {analysisResult.strategy || selectedStrategy}
                      </span>
                    </div>
                  </div>
                  {analysisResult.signal && (
                    <div className={`px-4 py-1.5 rounded-xl font-black text-xs ${
                      analysisResult.signal === 'BUY' 
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40' 
                        : analysisResult.signal === 'SELL' 
                        ? 'bg-red-500/20 text-red-400 border border-red-500/40' 
                        : 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                    }`}>
                      {analysisResult.signal}
                    </div>
                  )}
                </div>

                {analysisResult.text && !analysisResult.entry && !analysisResult.stopLoss ? (
                  <div className="bg-zinc-950/90 p-4 rounded-2xl border border-zinc-800 text-xs sm:text-sm text-zinc-200 leading-relaxed whitespace-pre-line">
                    <div className="flex items-center justify-between mb-2">
                      <strong className="text-amber-400">AI Grafik Tahlili:</strong>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(analysisResult.text, 'full-text')}
                        className="p-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg transition-colors"
                        title="Nusxalash"
                      >
                        {copiedField === 'full-text' ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      </button>
                    </div>
                    {analysisResult.text}
                  </div>
                ) : (
                  <>
                    {(() => {
                      const rawElements = analysisResult.strategyElements;
                      if (!rawElements) return null;
                      const elements = Array.isArray(rawElements) 
                        ? rawElements 
                        : typeof rawElements === 'string'
                        ? rawElements.split(/,|\n/)
                        : [String(rawElements)];

                      return elements.length > 0 ? (
                        <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800 space-y-2">
                          <span className="text-[11px] font-extrabold text-amber-400 block uppercase tracking-wider">Topilgan Strategiya Elementlari:</span>
                          <div className="space-y-1.5">
                            {elements.map((el: any, idx: number) => (
                              <div key={idx} className="flex items-center gap-2 text-xs text-zinc-300 font-medium">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                <span>{typeof el === 'string' ? el.trim() : String(el)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : null;
                    })()}

                    {analysisResult.confidence !== undefined && analysisResult.confidence !== null && (
                      <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800 space-y-2">
                        <div className="flex justify-between text-xs">
                          <span className="text-zinc-400 font-semibold">{t.confidence}</span>
                          <span className="text-amber-400 font-black font-mono">{analysisResult.confidence}%</span>
                        </div>
                        <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden">
                          <div 
                            className="h-full bg-gradient-to-r from-amber-500 to-amber-300 rounded-full transition-all duration-1000"
                            style={{ width: `${analysisResult.confidence}%` }}
                          ></div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      {[
                        { label: t.entryArea, val: analysisResult.entry, key: 'entry' },
                        { label: t.stopLoss, val: analysisResult.stopLoss, key: 'sl', isRed: true },
                        { label: t.riskReward, val: analysisResult.riskReward, key: 'rr' },
                        { label: t.takeProfit1, val: analysisResult.takeProfit1, key: 'tp1', isGreen: true },
                        { label: t.takeProfit2, val: analysisResult.takeProfit2, key: 'tp2', isGreen: true },
                        { label: t.takeProfit3, val: analysisResult.takeProfit3, key: 'tp3', isGreen: true },
                      ].map((item, idx) => (
                        <div key={idx} className="bg-zinc-950 p-3 rounded-xl border border-zinc-800 flex items-center justify-between">
                          <div>
                            <span className="text-zinc-500 block text-[10px]">{item.label}</span>
                            <span className={`font-bold font-mono text-sm ${item.isRed ? 'text-red-400' : item.isGreen ? 'text-emerald-400' : 'text-white'}`}>
                              {item.val || '-'}
                            </span>
                          </div>
                          <button 
                            onClick={() => copyToClipboard(item.val, item.key)}
                            className="p-2 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 rounded-lg transition-colors"
                            title="Nusxalash"
                          >
                            {copiedField === item.key ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                          </button>
                        </div>
                      ))}
                    </div>

                    {analysisResult.reason && (
                      <div className="bg-zinc-950/90 p-4 rounded-2xl border border-zinc-800 text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                        <strong className="text-amber-400 block mb-1">AI Tahlil Sababi:</strong>
                        {analysisResult.reason}
                      </div>
                    )}
                  </>
                )}

                <p className="text-[10px] text-zinc-500 text-center italic">
                  {t.disclaimer}
                </p>
              </div>
            )}
          </div>
        )}

        {/* ================= ROBOT TAB (Center Bot 🤖) ================= */}
        {activeTab === 'robot' && (
          <div className="space-y-6 animate-fadeIn">
            {!userProfile.isVip && !isAdmin ? (
              <div className="bg-zinc-950/90 border border-amber-500/40 rounded-3xl p-8 text-center space-y-6 relative overflow-hidden backdrop-blur-xl">
                <div className="absolute inset-0 bg-black/60 backdrop-blur-md flex flex-col items-center justify-center p-6 z-20">
                  <div className="w-16 h-16 bg-amber-500/20 border border-amber-500/50 rounded-2xl flex items-center justify-center text-amber-400 mb-4 shadow-xl">
                    <Lock className="w-8 h-8" />
                  </div>
                  <h3 className="text-lg font-black text-white">GENIUS ROBOT PRO (VIP)</h3>
                  <p className="text-xs text-zinc-400 mt-2 max-w-xs">
                    Avtomatlashtirilgan savdo botidan foydalanish uchun VIP obuna talab qilinadi.
                  </p>
                  <button 
                    onClick={() => setShowVipModal(true)}
                    className="mt-6 px-6 py-3.5 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-amber-500/30 hover:opacity-95 transition-all"
                  >
                    VIP oling - Robotni yoqish
                  </button>
                </div>

                <div className="opacity-20 filter blur-sm space-y-4">
                  <div className="w-24 h-24 mx-auto bg-amber-500 rounded-full"></div>
                  <h2 className="text-xl font-bold">GENIUS ROBOT PRO</h2>
                  <p className="text-xs">Avto savdo tizimi...</p>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Mode Tabs: [Robot Signal] [🚀 Depozit Razgon] */}
                <div className="grid grid-cols-2 gap-2 p-1.5 bg-zinc-950 border border-amber-500/30 rounded-2xl shadow-lg">
                  <button
                    type="button"
                    onClick={() => setRobotSubTab('signal')}
                    className={`py-3 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                      robotSubTab === 'signal'
                        ? 'bg-zinc-800 text-amber-300 border border-amber-500/50 shadow'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Bot className="w-4 h-4" /> Robot Signal
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!userProfile.isVip && !isAdmin) {
                        setShowVipModal(true);
                        return;
                      }
                      setRobotSubTab('depozit');
                    }}
                    className={`py-3 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                      robotSubTab === 'depozit'
                        ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 text-white shadow-[0_0_20px_rgba(245,158,11,0.5)] border border-amber-300/70'
                        : 'text-zinc-300 hover:text-amber-300'
                    }`}
                  >
                    <span>🚀 Depozit Razgon</span>
                    {!userProfile.isVip && !isAdmin && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                  </button>
                </div>

                {robotSubTab === 'depozit' ? (
                  <DepozitRazgon
                    tickers={tickers}
                    liveStatus={liveStatus}
                    userPhone={userProfile.phone || ''}
                    defaultStrategy={robotStrategy}
                    defaultTf={robotTf}
                    onServerStatusChange={setServerConnected}
                    onSignalFound={(sig) => {
                      const historyItem = {
                        id: Date.now(),
                        date: new Date().toISOString().replace('T', ' ').substring(0, 16),
                        pair: sig.pair,
                        type: sig.signal,
                        isRazgon: true,
                        result: `Ishonch ${sig.confidence}%`,
                        profit: 'Ochiq',
                        entry: sig.entry,
                        tf: sig.timeframe || robotTf,
                        strategy: sig.strategy || robotStrategy,
                        source: '🚀 Depozit Razgon',
                      };
                      setHistoryList((prev) => [historyItem, ...prev]);
                      saveSignal({
                        phone: userProfile.phone || '',
                        pair: sig.pair,
                        signal: `🚀 ${sig.signal} (${sig.confidence}%)`,
                        entry: String(sig.entry),
                        stop_loss: String(sig.stopLoss),
                        take_profit: String(sig.takeProfit1),
                        strategy: `Depozit Razgon • Lot ${sig.recommendedLot}`,
                        reason: String(sig.reason || ''),
                        confidence: sig.confidence,
                        source: '🚀 Depozit Razgon',
                      }).then((r) => {
                        if (r.serverConnected) setServerConnected(true);
                      });
                    }}
                  />
                ) : (
                <>
                <div className="bg-gradient-to-r from-zinc-900 via-zinc-900 to-zinc-950 border border-amber-500/50 rounded-3xl p-6 text-center space-y-4 shadow-2xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
                  
                  <div className="relative w-28 h-28 mx-auto">
                    <div className="absolute inset-0 bg-amber-500/40 rounded-full blur-2xl animate-pulse"></div>
                    <div className="relative w-full h-full bg-black border-2 border-amber-500 rounded-full flex items-center justify-center shadow-2xl shadow-amber-500/40">
                      <Bot className="w-14 h-14 text-amber-400 animate-bounce" />
                    </div>
                  </div>

                  <div>
                    <h2 className="text-xl font-black tracking-wider text-white">{robotName}</h2>
                    <div className="flex items-center justify-center gap-2 mt-2">
                      <span className={`w-3 h-3 rounded-full ${robotActive ? 'bg-emerald-500 animate-ping' : 'bg-red-500'}`}></span>
                      <span className={`text-xs font-extrabold ${robotActive ? 'text-emerald-400' : 'text-red-400'}`}>
                        {robotActive ? (robotMode === 'razgon' ? 'RAZGON FAOL (TEZKOR)' : 'ISHLAYAPTI') : "TO'XTATILGAN"}
                      </span>
                    </div>
                  </div>

                  {/* Mode selector: [Oddiy Signal] [🚀 Razgon] */}
                  <div className="max-w-xs mx-auto grid grid-cols-2 gap-2 p-1 bg-zinc-950 border border-zinc-800 rounded-2xl relative z-10">
                    <button
                      type="button"
                      onClick={() => setRobotMode('normal')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold transition-all ${
                        robotMode === 'normal'
                          ? 'bg-zinc-800 text-amber-300 border border-amber-500/40 shadow'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      Oddiy Signal
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!userProfile.isVip && !isAdmin) {
                          setShowVipModal(true);
                          return;
                        }
                        setRobotMode('razgon');
                      }}
                      className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 ${
                        robotMode === 'razgon'
                          ? 'bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 text-white shadow-[0_0_20px_rgba(245,158,11,0.55)] border border-amber-300/70'
                          : 'text-zinc-300 hover:text-amber-300'
                      }`}
                    >
                      <span>🚀 Razgon</span>
                      {!userProfile.isVip && !isAdmin && <Lock className="w-3.5 h-3.5 text-amber-400" />}
                    </button>
                  </div>

                  {robotMode === 'razgon' && (
                    <div className="space-y-3 text-left">
                      <div className="text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-1.5 inline-flex items-center gap-1.5">
                        <Rocket className="w-3.5 h-3.5 text-orange-400" />
                        <span>Jonli narx + 5 daqiqalik tiklar • Tezkor tekshiruv</span>
                      </div>
                      <LiveRazgonStatusCard
                        status={computeLiveRazgonStatus('XAUUSD', tickers, priceHistory)}
                        lastUpdateTime={lastUpdateTime}
                      />
                    </div>
                  )}

                  <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
                    <button 
                      onClick={() => setRobotActive(!robotActive)}
                      className={`px-8 py-4 rounded-2xl font-black text-sm flex items-center justify-center gap-3 shadow-xl transition-all ${
                        robotActive 
                          ? 'bg-red-600 hover:bg-red-500 text-white shadow-red-600/30' 
                          : 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-black shadow-amber-500/30'
                      }`}
                    >
                      {robotActive ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 fill-current" />}
                      <span>{robotActive ? "🤖 Robotni To'xtatish" : "🤖 Robotni Yoqish"}</span>
                    </button>

                    <button 
                      onClick={triggerRobotCheck}
                      disabled={liveStatus !== 'success' || isRobotAnalyzing || isRobotCheckCooldown}
                      className="px-6 py-4 bg-zinc-900 hover:bg-zinc-800 text-amber-400 border border-amber-500/40 rounded-2xl font-bold text-xs flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-4 h-4 ${isRobotAnalyzing || isRobotCheckCooldown ? 'animate-spin' : ''}`} />
                      <span>
                        {isRobotAnalyzing || isRobotCheckCooldown
                          ? 'Tekshirilmoqda...'
                          : liveStatus === 'success'
                          ? 'Hozir tekshirish'
                          : 'Narx yuklanmoqda'}
                      </span>
                    </button>
                  </div>

                  {isRobotAnalyzing && (
                    <div className="bg-zinc-950 p-4 rounded-2xl border border-amber-500/50 text-xs text-amber-300 font-extrabold flex items-center justify-center gap-3 shadow-lg shadow-amber-500/10 animate-pulse">
                      <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                      <span>🤖 Lokal indikatorlar hisoblanmoqda...</span>
                    </div>
                  )}

                  {robotHistoryNotice && !isRobotAnalyzing && (
                    <div className="bg-amber-500/10 p-3.5 rounded-2xl border border-amber-500/30 text-xs text-amber-300 font-bold flex items-center justify-center gap-2">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>{robotHistoryNotice}</span>
                    </div>
                  )}

                  {robotError && !isRobotAnalyzing && (
                    <div className="bg-amber-500/10 p-3.5 rounded-2xl border border-amber-500/30 text-xs text-amber-300 font-bold flex items-center justify-center gap-2">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>{robotError}</span>
                    </div>
                  )}

                  {robotActive && !isRobotAnalyzing && (
                    <div className="bg-zinc-950 p-3 rounded-2xl border border-amber-500/30 text-xs text-amber-300 font-mono animate-pulse flex items-center justify-center gap-2">
                      <Activity className="w-4 h-4" />
                      <span>{scanStatusText}</span>
                    </div>
                  )}

                  {/* Candle history status badge */}
                  <div className="flex items-center justify-center pt-1">
                    {robotCandlesStatus === 'success' && robotCandles.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold">
                        📊 {Math.min(50, robotCandles.length)} ta 1m sham yuklandi
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-bold">
                        <Clock className="w-3 h-3" /> {`Tarix yig'ilmoqda (${robotCandles.length}/21 sham)`}
                      </span>
                    )}
                  </div>
                </div>

                {/* 🚀 RAZGON OGOHLANTIRISH (Early Warning System - VIP & Admin) */}
                <RazgonEarlyWarning
                  settings={earlyWarningSettings}
                  onSettingsChange={setEarlyWarningSettings}
                  serverConnected={serverConnected}
                  onServerStatusChange={setServerConnected}
                  userPhone={userProfile.phone || ''}
                  isScanning={isEarlyScanning}
                  lastScanTime={earlyScanTime}
                  lastScanNote={earlyScanNote}
                  onManualScan={() => runEarlyWarningScan(true)}
                  liveRazgonStatus={computeLiveRazgonStatus('XAUUSD', tickers, priceHistory)}
                  lastUpdateTime={lastUpdateTime}
                />

                <div className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-6 space-y-4">
                  <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
                    <Settings className="w-4 h-4" /> Robot Sozlamalari
                  </h3>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block text-zinc-400 font-semibold mb-1">Valyuta Juftliklari</label>
                      <div className="grid grid-cols-2 gap-2 bg-zinc-950 p-3 rounded-xl border border-zinc-800">
                        {['XAUUSD', 'EURUSD', 'GBPUSD', 'BTCUSD'].map((pair) => {
                          const checked = robotPairs.includes(pair);
                          return (
                            <label key={pair} className="flex items-center gap-2 cursor-pointer text-white font-bold">
                              <input 
                                type="checkbox" 
                                checked={checked}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    setRobotPairs([...robotPairs, pair]);
                                  } else {
                                    setRobotPairs(robotPairs.filter(p => p !== pair));
                                  }
                                }}
                                className="accent-amber-500 rounded"
                              />
                              <span>{pair}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="block text-zinc-400 font-semibold mb-1">Strategiya</label>
                      <select 
                        value={robotStrategy} 
                        onChange={(e) => setRobotStrategy(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-white font-bold focus:border-amber-500 focus:outline-none"
                      >
                        {STRATEGIES_LIST.map((s, i) => (
                          <option key={i} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-zinc-400 font-semibold mb-1">Taymfreym</label>
                      <select 
                        value={robotTf} 
                        onChange={(e) => setRobotTf(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-white font-bold focus:border-amber-500 focus:outline-none"
                      >
                        <option value="M5">M5</option>
                        <option value="M15">M15</option>
                        <option value="M30">M30</option>
                        <option value="H1">H1</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-zinc-400 font-semibold mb-1">Risk Darajasi</label>
                      <select 
                        value={robotRisk} 
                        onChange={(e) => setRobotRisk(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-white font-bold focus:border-amber-500 focus:outline-none"
                      >
                        <option value="Ehtiyotkor 1%">Ehtiyotkor 1%</option>
                        <option value="O'rtacha 2%">O'rtacha 2%</option>
                        <option value="Agressiv 5%">Agressiv 5%</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-zinc-400 font-semibold mb-1">Lot Hajmi</label>
                      <select 
                        value={robotLot} 
                        onChange={(e) => setRobotLot(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-white font-bold focus:border-amber-500 focus:outline-none"
                      >
                        <option value="0.01">0.01</option>
                        <option value="0.03">0.03</option>
                        <option value="0.05">0.05</option>
                        <option value="0.10">0.10</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-zinc-400 font-semibold mb-1">Signal Oralig'i (Interval)</label>
                      <select 
                        value={robotInterval} 
                        onChange={(e) => setRobotInterval(e.target.value)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-white font-bold focus:border-amber-500 focus:outline-none"
                      >
                        <option value="5 daqiqa">5 daqiqa</option>
                        <option value="15 daqiqa">15 daqiqa</option>
                        <option value="30 daqiqa">30 daqiqa</option>
                        <option value="1 soat">1 soat</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 text-center">
                      <div className="text-xl font-black text-white font-mono">142</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Bugungi signallar</div>
                    </div>
                    <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 text-center">
                      <div className="text-xl font-black text-emerald-400 font-mono">118</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Yutuq</div>
                    </div>
                    <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 text-center">
                      <div className="text-xl font-black text-red-400 font-mono">24</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Zarar</div>
                    </div>
                    <div className="bg-zinc-900 p-4 rounded-2xl border border-zinc-800 text-center">
                      <div className="text-xl font-black text-amber-400 font-mono">83%</div>
                      <div className="text-[10px] text-zinc-400 mt-1">Aniqlik %</div>
                    </div>
                  </div>

                  <div className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-5 flex items-center justify-between">
                    <div>
                      <span className="text-xs text-zinc-400 block">Bugungi foyda</span>
                      <span className="text-2xl font-black text-emerald-400 font-mono mt-1 block">+$145.50</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-zinc-400 block">Jami foyda</span>
                      <span className="text-xl font-bold text-white font-mono mt-1 block">+$2,850.00</span>
                    </div>
                  </div>

                  <div className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-5 space-y-3">
                    <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">Foyda O'sish Grafigi (Profit Growth)</span>
                    <div className="h-28 w-full flex items-end gap-1.5 pt-4">
                      {[40, 55, 48, 65, 72, 85, 80, 95, 110, 105, 130, 145].map((val, i) => (
                        <div key={i} className="flex-1 bg-gradient-to-t from-amber-500/20 to-amber-400 rounded-t-lg transition-all hover:bg-amber-400 relative group" style={{ height: `${val}%` }}>
                          <span className="absolute -top-7 left-1/2 -translate-x-1/2 bg-black text-amber-400 text-[9px] font-mono px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-hidden">
                            +${val * 10}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Mini Candlestick Chart (Last 30 Real Candles) */}
                {(() => {
                  const chartCandles = robotCandles.slice(-30);
                  if (chartCandles.length === 0) return null;
                  const highs = chartCandles.map((c) => c.high);
                  const lows = chartCandles.map((c) => c.low);
                  const maxP = Math.max(...highs);
                  const minP = Math.min(...lows);
                  const range = maxP - minP || 1;
                  const decimals = ['EURUSD', 'GBPUSD', 'AUDUSD'].includes(robotCandlesPair) ? 4 : 2;
                  const width = 360;
                  const height = 140;
                  const padTop = 14;
                  const padBottom = 18;
                  const plotH = height - padTop - padBottom;
                  const stepX = width / chartCandles.length;
                  const bodyW = Math.max(3, stepX * 0.58);
                  const livePriceForPair = tickers.find((t) => t.symbol === robotCandlesPair)?.price;
                  const yFor = (p: number) => padTop + ((maxP - p) / range) * plotH;
                  const liveY =
                    typeof livePriceForPair === 'number' && livePriceForPair >= minP && livePriceForPair <= maxP
                      ? yFor(livePriceForPair)
                      : null;

                  return (
                    <div className="bg-zinc-950/90 border border-amber-500/30 rounded-3xl p-4 space-y-2.5 shadow-xl">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-black text-amber-400 tracking-wide">
                            📊 {robotCandlesPair} • {robotCandlesTf}
                          </span>
                          <span className="text-[10px] text-zinc-400 font-mono">
                            Oxirgi {chartCandles.length} ta sham
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-mono">
                          <span className="text-emerald-400">H: {maxP.toFixed(decimals)}</span>
                          <span className="text-red-400">L: {minP.toFixed(decimals)}</span>
                          {robotCandlesSource && (
                            <span className="text-zinc-500 hidden sm:inline">• {robotCandlesSource}</span>
                          )}
                        </div>
                      </div>

                      <div className="w-full overflow-hidden rounded-2xl bg-black/70 border border-zinc-800/80 p-2">
                        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 sm:h-40 block">
                          {/* Subtle horizontal grid */}
                          {[0.25, 0.5, 0.75].map((ratio, idx) => (
                            <line
                              key={idx}
                              x1={0}
                              y1={padTop + plotH * ratio}
                              x2={width}
                              y2={padTop + plotH * ratio}
                              stroke="rgba(255,255,255,0.06)"
                              strokeDasharray="3 3"
                            />
                          ))}

                          {/* Live price gold dashed line */}
                          {liveY !== null && (
                            <line
                              x1={0}
                              y1={liveY}
                              x2={width}
                              y2={liveY}
                              stroke="rgba(251,191,36,0.75)"
                              strokeWidth={1}
                              strokeDasharray="4 3"
                            />
                          )}

                          {/* Candles */}
                          {chartCandles.map((c, idx) => {
                            const cx = idx * stepX + stepX / 2;
                            const isBull = c.close >= c.open;
                            const color = isBull ? '#10b981' : '#ef4444';
                            const yHigh = yFor(c.high);
                            const yLow = yFor(c.low);
                            const yOpen = yFor(c.open);
                            const yClose = yFor(c.close);
                            const bodyTop = Math.min(yOpen, yClose);
                            const bodyH = Math.max(2, Math.abs(yClose - yOpen));
                            return (
                              <g key={idx}>
                                <line
                                  x1={cx}
                                  y1={yHigh}
                                  x2={cx}
                                  y2={yLow}
                                  stroke={color}
                                  strokeWidth={1.2}
                                />
                                <rect
                                  x={cx - bodyW / 2}
                                  y={bodyTop}
                                  width={bodyW}
                                  height={bodyH}
                                  rx={0.8}
                                  fill={color}
                                />
                              </g>
                            );
                          })}
                        </svg>
                        <div className="flex justify-between text-[9px] text-zinc-500 font-mono mt-1 px-1">
                          <span>{chartCandles[0]?.time}</span>
                          <span>{chartCandles[Math.floor(chartCandles.length / 2)]?.time}</span>
                          <span>{chartCandles[chartCandles.length - 1]?.time}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-white uppercase tracking-wider flex items-center gap-2">
                      <Bot className="w-4 h-4 text-amber-400" /> Robot Signallari Lenta
                    </h3>
                    <button
                      onClick={() => {
                        setRobotSignals([]);
                        localStorage.removeItem('forex_robot_signals_v3');
                      }}
                      className="px-3 py-1.5 bg-red-950/50 hover:bg-red-900/60 border border-red-500/40 text-red-400 text-[11px] font-bold rounded-xl transition-colors"
                    >
                      Tarixni tozalash
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {robotSignals.length === 0 ? (
                      <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-6 text-center text-xs text-zinc-400">
                        Hozircha robot signallari yo'q. "Hozir tekshirish" tugmasini bosing.
                      </div>
                    ) : (
                    robotSignals.map((sig) => {
                      if (sig.isRazgon) {
                        return (
                          <RazgonCard
                            key={sig.id}
                            data={sig}
                            copied={copiedField === sig.id}
                            onCopy={(txt) => copyToClipboard(txt, sig.id)}
                          />
                        );
                      }
                      const sigType = String(sig.type || '').toUpperCase();
                      const badgeCls =
                        sigType === 'BUY'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : sigType === 'SELL'
                          ? 'bg-red-500/20 text-red-400 border border-red-500/40'
                          : 'bg-amber-500/20 text-amber-400 border border-amber-500/40';
                      const cardBorderCls =
                        sigType === 'BUY'
                          ? 'border-emerald-500/30'
                          : sigType === 'SELL'
                          ? 'border-red-500/30'
                          : 'border-amber-500/30';
                      const tp1Val = sig.tp1 || sig.tp || '---';
                      const tp2Val = sig.tp2 || '---';
                      const tp3Val = sig.tp3 || '---';
                      const rawEls = sig.strategyElements;
                      const elements = Array.isArray(rawEls)
                        ? rawEls
                        : typeof rawEls === 'string' && rawEls.trim()
                        ? rawEls.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean)
                        : [];
                      const copyText = `🤖 ${sig.pair} ${sigType}${sig.confidence ? ` (${sig.confidence}%)` : ''}\nEntry: ${sig.entry}\nSL: ${sig.sl}\nTP1: ${tp1Val} | TP2: ${tp2Val} | TP3: ${tp3Val}\nRisk/Mukofot: ${sig.riskReward || '---'}\nStrategiya: ${sig.strategy}\nJonli narx: ${sig.livePrice || sig.entry} • ${sig.sourceTime || sig.time}`;

                      return (
                        <div key={sig.id} className={`bg-zinc-900/90 border ${cardBorderCls} rounded-2xl p-4 space-y-3`}>
                          {/* Header row */}
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-9 h-9 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-center text-amber-400 font-bold text-sm shrink-0">
                                🤖
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-black text-white">{sig.pair}</span>
                                  <span className={`text-[10px] px-2.5 py-0.5 rounded-lg font-black ${badgeCls}`}>
                                    {sigType || 'KUTISH'}
                                  </span>
                                  {sig.confidence !== null && sig.confidence !== undefined && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-lg bg-purple-500/15 text-purple-300 border border-purple-500/30 font-mono font-bold">
                                      Ishonch: {sig.confidence}%
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-amber-400/90 font-mono mt-1">
                                  Jonli narx: {sig.livePrice || sig.entry} • {sig.sourceTime || sig.time}
                                </div>
                              </div>
                            </div>
                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-lg ${
                              sigType === 'KUTISH' || sigType === 'KUTILMOQDA'
                                ? 'text-amber-400 bg-amber-500/10 border border-amber-500/30'
                                : 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/30'
                            }`}>
                              Holat: {sig.status}
                            </span>
                          </div>

                          {/* Levels grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
                            <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                              <span className="text-[10px] text-zinc-500 block">Entry</span>
                              <span className="text-white font-bold">{sig.entry}</span>
                            </div>
                            <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                              <span className="text-[10px] text-zinc-500 block">Stop Loss (SL)</span>
                              <span className="text-red-400 font-bold">{sig.sl}</span>
                            </div>
                            <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                              <span className="text-[10px] text-zinc-500 block">Risk/Mukofot</span>
                              <span className="text-amber-400 font-bold">{sig.riskReward || '---'}</span>
                            </div>
                            <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                              <span className="text-[10px] text-zinc-500 block">TP1</span>
                              <span className="text-emerald-400 font-bold">{tp1Val}</span>
                            </div>
                            <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                              <span className="text-[10px] text-zinc-500 block">TP2</span>
                              <span className="text-emerald-400 font-bold">{tp2Val}</span>
                            </div>
                            <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2">
                              <span className="text-[10px] text-zinc-500 block">TP3</span>
                              <span className="text-emerald-400 font-bold">{tp3Val}</span>
                            </div>
                          </div>

                          {/* Strategy badge + Timeframe/Candle count */}
                          <div className="flex flex-wrap items-center gap-2 text-[10px]">
                            <span className="bg-amber-500/15 text-amber-400 border border-amber-500/30 px-2.5 py-0.5 rounded-lg font-extrabold">
                              Strategiya: {sig.strategy}
                            </span>
                            <span className="bg-zinc-800 text-zinc-200 border border-zinc-700 px-2 py-0.5 rounded-lg font-mono font-bold">
                              {sig.timeframe || robotTf} • {sig.candleCount ? `${sig.candleCount} ta sham` : 'Real tahlil'}
                            </span>
                            <span className="text-zinc-500 font-mono">Vaqt: {sig.time}</span>
                          </div>

                          {elements.length > 0 && (
                            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-1.5">
                              <span className="text-[10px] font-extrabold text-amber-400 uppercase tracking-wider block">
                                Strategiya Elementlari:
                              </span>
                              {elements.map((el: string, i: number) => (
                                <div key={i} className="flex items-start gap-2 text-xs text-zinc-300">
                                  <span className="text-emerald-400 font-bold shrink-0">✓</span>
                                  <span>{el}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {sig.reason && (
                            <div className="bg-zinc-950/90 border border-zinc-800 rounded-xl p-3 text-xs text-zinc-300 leading-relaxed">
                              <strong className="text-amber-400 block mb-1">AI Tahlil Sababi:</strong>
                              {sig.reason}
                            </div>
                          )}

                          {/* Actions */}
                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              onClick={() => copyToClipboard(copyText, sig.id)}
                              className="px-3.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-xs font-bold rounded-lg text-white transition-colors"
                            >
                              {copiedField === sig.id ? 'Nusxalandi!' : 'Nusxalash'}
                            </button>
                            <button
                              onClick={() => {
                                if (navigator.share) {
                                  navigator.share({ title: 'FOREX GENIUS UZ Signal', text: copyText });
                                } else {
                                  copyToClipboard(copyText, sig.id);
                                }
                              }}
                              className="p-2 bg-zinc-800 hover:bg-zinc-700 text-xs font-bold rounded-lg text-white transition-colors"
                              title="Ulashish"
                            >
                              <Share2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                    )}
                  </div>
                </div>

                <p className="text-[10px] text-zinc-500 text-center italic mt-6">
                  Robot foyda kafolatlamaydi. Treydingda risk bor, avval demo hisobda tekshiring.
                </p>
                </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= STRATEGY TAB (Strategiya - All 8 strategies) ================= */}
        {activeTab === 'strategies' && (
          <div className="space-y-6 animate-fadeIn">
            {activeStrategyDetail ? (
              <div className="bg-zinc-900/90 border border-amber-500/40 rounded-3xl p-6 space-y-6 shadow-2xl animate-fadeIn">
                <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
                  <button 
                    onClick={() => setActiveStrategyDetail(null)}
                    className="text-xs text-amber-400 font-bold hover:underline flex items-center gap-1"
                  >
                    &larr; Orqaga qaytish
                  </button>
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                    activeStrategyDetail.difficulty === 'Oson' ? 'bg-emerald-500/10 text-emerald-400' :
                    activeStrategyDetail.difficulty === "O'rta" ? 'bg-amber-500/10 text-amber-400' : 'bg-purple-500/10 text-purple-400'
                  }`}>
                    {activeStrategyDetail.difficulty}
                  </span>
                </div>

                <div>
                  <h2 className="text-xl font-black text-white">{activeStrategyDetail.name}</h2>
                  <div className="flex flex-wrap gap-4 mt-2 text-xs text-zinc-400 font-mono">
                    <span>Taymfreym: <strong className="text-amber-400">{activeStrategyDetail.bestTf}</strong></span>
                    <span>Juftlik: <strong className="text-amber-400">{activeStrategyDetail.bestPair}</strong></span>
                    <span>
                      Jonli narx:{' '}
                      <strong className="text-emerald-400">
                        {(() => {
                          const tkr = tickers.find((t) => t.symbol === activeStrategyDetail.bestPair);
                          return typeof tkr?.price === 'number' ? tkr.price.toLocaleString() : 'Narx yuklanmoqda';
                        })()}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800 space-y-2 text-xs text-zinc-300">
                  <strong className="text-amber-400 block">Strategiya haqida:</strong>
                  <p>{activeStrategyDetail.desc}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="bg-emerald-950/20 p-4 rounded-2xl border border-emerald-500/30 space-y-1">
                    <strong className="text-emerald-400 block font-bold">Qachon SOTIB OLISH (BUY):</strong>
                    <p className="text-zinc-300">{activeStrategyDetail.buyRule}</p>
                  </div>
                  <div className="bg-red-950/20 p-4 rounded-2xl border border-red-500/30 space-y-1">
                    <strong className="text-red-400 block font-bold">Qachon SOTISH (SELL):</strong>
                    <p className="text-zinc-300">{activeStrategyDetail.sellRule}</p>
                  </div>
                </div>

                <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800 space-y-1 text-xs text-zinc-300">
                  <strong className="text-amber-400 block">Amaliy misol:</strong>
                  <p>{activeStrategyDetail.example}</p>
                </div>

                <button 
                  onClick={() => {
                    if (!isStrategyUnlocked(activeStrategyDetail.id)) {
                      setShowVipModal(true);
                      return;
                    }
                    setSelectedStrategy(activeStrategyDetail.id);
                    setActiveStrategyDetail(null);
                    setActiveTab('analyze');
                  }}
                  className="w-full py-4 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-black text-sm rounded-2xl shadow-lg shadow-amber-500/20 hover:opacity-95 transition-all flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-5 h-5" />
                  <span>Shu strategiya bilan tahlil qilish</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-amber-400" /> Professional Savdo Strategiyalari (8 ta)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {STRATEGIES_LIST.map((strat) => {
                    const unlocked = isStrategyUnlocked(strat.id);
                    return (
                      <div 
                        key={strat.id}
                        onClick={() => setActiveStrategyDetail(strat)}
                        className="bg-zinc-900/70 hover:bg-zinc-900 border border-zinc-800 hover:border-amber-500/50 rounded-3xl p-5 cursor-pointer transition-all space-y-3 relative group"
                      >
                        {!unlocked && (
                          <div className="absolute top-4 right-4 bg-black/80 px-2.5 py-1 rounded-xl border border-amber-500/40 text-amber-400 flex items-center gap-1 text-xs font-bold">
                            <Lock className="w-3.5 h-3.5" /> VIP
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            strat.difficulty === 'Oson' ? 'bg-emerald-500/10 text-emerald-400' :
                            strat.difficulty === "O'rta" ? 'bg-amber-500/10 text-amber-400' : 'bg-purple-500/10 text-purple-400'
                          }`}>
                            {strat.difficulty}
                          </span>
                          <span className="text-[11px] text-zinc-500 font-mono">{strat.bestTf}</span>
                        </div>
                        <h3 className="text-base font-extrabold text-white group-hover:text-amber-400 transition-colors">{strat.name}</h3>
                        <p className="text-xs text-zinc-400 line-clamp-2">{strat.desc}</p>
                        <div className="flex items-center justify-between pt-2 border-t border-zinc-800 text-xs font-bold text-amber-400">
                          <span>Batafsil ko'rish</span>
                          <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= HISTORY PAGE (Inside Profil with back button) ================= */}
        {activeTab === 'history' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between">
              <button onClick={() => setActiveTab('profile')} className="text-xs text-amber-400 font-bold hover:underline flex items-center gap-1">
                &larr; Profilga qaytish
              </button>
              <div className="flex gap-1 bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-xs font-medium overflow-x-auto">
                {['Hammasi', '🚀 Razgon', 'BUY', 'SELL', 'WIN', 'LOSS'].map((f, i) => (
                  <button 
                    key={i}
                    onClick={() => setHistoryFilter(f)}
                    className={`shrink-0 px-2.5 py-1.5 rounded-lg transition-colors ${historyFilter === f ? 'bg-amber-500 text-black font-bold' : 'text-zinc-400 hover:text-white'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>

            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-400" /> {t.historyTitle}
            </h2>

            <div className="space-y-3">
              {historyList
                .filter(item => {
                  if (historyFilter === 'Hammasi') return true;
                  if (historyFilter === '🚀 Razgon') return Boolean(item.isRazgon || String(item.source || '').includes('Razgon'));
                  if (historyFilter === 'BUY' || historyFilter === 'SELL') return item.type === historyFilter;
                  if (historyFilter === 'WIN' || historyFilter === 'LOSS') return item.result === historyFilter;
                  return true;
                })
                .map((item) => {
                  const itemIsRazgon = Boolean(item.isRazgon || String(item.source || '').includes('Razgon'));
                  return (
                  <div key={item.id} className={`bg-zinc-900/70 border rounded-2xl p-4 flex items-center justify-between gap-4 ${itemIsRazgon ? 'border-amber-500/40' : 'border-zinc-800'}`}>
                    <div className="flex items-center gap-3">
                      {item.thumbnail ? (
                        <img src={item.thumbnail} alt="Chart thumbnail" className="w-12 h-12 rounded-xl object-cover border border-zinc-700 shrink-0" />
                      ) : (
                        <div className={`w-12 h-12 rounded-xl border flex items-center justify-center text-lg shrink-0 ${itemIsRazgon ? 'bg-gradient-to-br from-amber-500/20 to-red-500/20 border-amber-500/40 text-amber-300' : 'bg-amber-500/10 border-amber-500/30 text-amber-400'}`}>
                          {itemIsRazgon ? '🚀' : '🤖'}
                        </div>
                      )}
                      <div className={`min-w-[44px] px-2 h-10 rounded-xl flex items-center justify-center font-black text-[10px] shrink-0 ${
                        item.type === 'BUY'
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                          : item.type === 'SELL'
                          ? 'bg-red-500/10 text-red-400 border border-red-500/30'
                          : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                      }`}>
                        {item.type}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-extrabold text-white">
                            {itemIsRazgon ? '🚀 ' : ''}{item.pair}
                          </span>
                          <span className="text-[10px] bg-zinc-800 text-zinc-300 px-1.5 py-0.5 rounded font-mono">{item.tf}</span>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${itemIsRazgon ? 'bg-gradient-to-r from-amber-500/20 to-red-500/20 text-amber-300 border border-amber-500/30' : 'bg-amber-500/10 text-amber-400'}`}>
                            {item.source || 'Manual'}
                          </span>
                        </div>
                        <div className="text-[11px] text-zinc-400 mt-0.5 font-mono">
                          {itemIsRazgon ? 'Trigger' : 'Entry'}: {item.entry} • {item.date}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-black text-emerald-400 font-mono">{item.profit}</div>
                      <span className="text-[10px] bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded font-bold">{item.result}</span>
                    </div>
                  </div>
                  );
                })}
            </div>
          </div>
        )}

        {/* ================= CALCULATOR PAGE (Inside Profil with back button) ================= */}
        {activeTab === 'calculator' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex items-center justify-between">
              <button onClick={() => setActiveTab('profile')} className="text-xs text-amber-400 font-bold hover:underline flex items-center gap-1">
                &larr; Profilga qaytish
              </button>
            </div>

            <div className="flex gap-2 bg-zinc-900 p-1.5 rounded-2xl border border-zinc-800">
              <button 
                onClick={() => setCalcType('lot')} 
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${calcType === 'lot' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20' : 'text-zinc-400'}`}
              >
                {t.lotCalculator}
              </button>
              <button 
                onClick={() => setCalcType('profit')} 
                className={`flex-1 py-2.5 rounded-xl text-xs font-bold transition-all ${calcType === 'profit' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20' : 'text-zinc-400'}`}
              >
                {t.profitCalculator}
              </button>
            </div>

            {calcType === 'lot' ? (
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-6 space-y-4">
                <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
                  <Calculator className="w-4 h-4" /> {t.lotCalculator}
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.balance}</label>
                  <input type="number" value={balance} onChange={(e) => setBalance(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.riskPercent}</label>
                  <input type="number" value={riskPct} onChange={(e) => setRiskPct(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.stopLossPips}</label>
                  <input type="number" value={slPips} onChange={(e) => setSlPips(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none" />
                </div>
                <button onClick={calculateLotSize} className="w-full py-3.5 bg-amber-500 text-black font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 hover:bg-amber-400 transition-colors">
                  Hisoblash
                </button>
                <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800 text-center">
                  <span className="text-xs text-zinc-400 block">{t.calculatedLot}</span>
                  <span className="text-2xl font-black text-amber-400 font-mono mt-1 block">{calcLotResult} Lot</span>
                </div>
              </div>
            ) : (
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-6 space-y-4">
                <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
                  <DollarSign className="w-4 h-4" /> {t.profitCalculator}
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.pair}</label>
                  <select value={profPair} onChange={(e) => setProfPair(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none">
                    <option value="XAUUSD">XAUUSD (Gold)</option>
                    <option value="EURUSD">EURUSD</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.lotSize}</label>
                  <input type="number" value={profLot} onChange={(e) => setProfLot(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.entryPrice}</label>
                    <input type="number" value={entryPrice} onChange={(e) => setEntryPrice(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-zinc-400 mb-1">{t.exitPrice}</label>
                    <input type="number" value={exitPrice} onChange={(e) => setExitPrice(e.target.value)} className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none" />
                  </div>
                </div>
                <button onClick={calculateProfitUSD} className="w-full py-3.5 bg-amber-500 text-black font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 hover:bg-amber-400 transition-colors">
                  Hisoblash
                </button>
                <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800 text-center">
                  <span className="text-xs text-zinc-400 block">{t.calculatedProfit}</span>
                  <span className="text-2xl font-black text-emerald-400 font-mono mt-1 block">{calcProfitResult}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= PROFILE TAB (Profil) ================= */}
        {activeTab === 'profile' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-6 text-center space-y-4">
              <div className="flex justify-center">
                <BrandLogo sizeClass="w-24 h-24" />
              </div>
              <div>
                <h2 className="text-lg font-black text-white">{userProfile.name || 'Trader'}</h2>
                {userProfile.email && (
                  <p className="text-xs font-mono text-amber-300/90 mt-0.5">{userProfile.email}</p>
                )}
                {userProfile.phone && userProfile.phone !== userProfile.email && (
                  <p className="text-xs font-mono text-zinc-400 mt-0.5">{formatPhoneDisplay(userProfile.phone)}</p>
                )}
                <div className="flex items-center justify-center gap-2 mt-3 flex-wrap">
                  <span className={`inline-block px-3 py-1 rounded-full text-xs font-bold ${userProfile.isVip || isAdmin ? 'bg-amber-500 text-black' : 'bg-zinc-800 text-zinc-300'}`}>
                    {userProfile.isVip || isAdmin ? t.vipBadge : t.freeBadge}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold border ${
                      serverConnected
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${serverConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`}></span>
                    {serverConnected ? 'Server: ulangan ●' : 'Server: ulanmagan'}
                  </span>
                </div>
              </div>
              <div className="text-xs text-zinc-400">
                {t.remainingFree}: <strong className="text-amber-400">{userProfile.freeAnalysesToday}/{freeDailyLimit}</strong>
              </div>
            </div>

            {/* Telegram ogohlantirish */}
            <div className="bg-gradient-to-br from-zinc-900 via-purple-950/30 to-zinc-950 border border-amber-500/30 rounded-3xl p-5 space-y-3 shadow-xl">
              <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
                <Send className="w-4 h-4" /> Telegram ogohlantirish
              </h3>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Razgon xabarini Telegramda olish uchun botga Start bosing, keyin admin VIP qiladi.
              </p>
              <a
                href="https://t.me/forexgeniusuz_bot"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
              >
                <Send className="w-4 h-4" /> BOTGA OTISH
              </a>
              <a
                href="https://t.me/FOREXGENIUSUZ"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 bg-purple-950/50 hover:bg-purple-900/60 border border-amber-500/40 text-amber-300 font-black text-xs rounded-xl flex items-center justify-center gap-2 transition-colors"
              >
                <Megaphone className="w-4 h-4" /> KANALGA OTISH
              </a>
            </div>

            {/* VIP Plans */}
            {!userProfile.isVip && !isAdmin && (
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-3xl p-6 space-y-4">
                <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
                  <Award className="w-4 h-4" /> {t.vipPlansTitle}
                </h3>
                <div className="space-y-3">
                  {[
                    { key: '1 oy' as VipTariffKey, name: t.month1, price: vipPrices.month1 },
                    { key: '3 oy' as VipTariffKey, name: t.month3, price: vipPrices.month3 },
                    { key: '1 yil' as VipTariffKey, name: t.year1, price: vipPrices.year1 },
                  ].map((plan) => (
                    <div key={plan.key} className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between hover:border-amber-500/50 transition-colors">
                      <div>
                        <h4 className="text-sm font-bold text-white">{plan.name}</h4>
                        <span className="text-xs text-amber-400 font-mono font-bold">{plan.price}</span>
                      </div>
                      <button 
                        onClick={() => {
                          setSelectedVipTariff(plan.key);
                          setShowVipModal(true);
                        }}
                        className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-amber-500/20 hover:opacity-95 transition-all"
                      >
                        {t.buyVip}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Menu Buttons */}
            <div className="space-y-2">
              {isAdmin && (
                <button 
                  onClick={() => setActiveTab('admin')}
                  className="w-full bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-black font-black p-4 rounded-2xl shadow-lg shadow-amber-500/25 text-xs flex items-center justify-between transition-all hover:opacity-95"
                >
                  <span className="flex items-center gap-2">👑 ADMIN PANEL</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <button 
                onClick={() => setActiveTab('history')}
                className="w-full bg-zinc-900 hover:bg-zinc-800 text-white font-bold p-4 rounded-2xl border border-zinc-800 text-xs flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2"><Clock className="w-4 h-4 text-amber-400" /> Tahlillar Tarixi</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button 
                onClick={() => setActiveTab('calculator')}
                className="w-full bg-zinc-900 hover:bg-zinc-800 text-white font-bold p-4 rounded-2xl border border-zinc-800 text-xs flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2"><Calculator className="w-4 h-4 text-amber-400" /> Lot & Foyda Kalkulyatori</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="w-full bg-zinc-900/80 text-zinc-300 font-bold p-4 rounded-2xl border border-zinc-800 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 whitespace-nowrap shrink-0">
                  <Phone className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Qo'llab-quvvatlash</span>
                </span>
                <span className="font-mono text-amber-300 whitespace-nowrap">{appSettings.support_phone}</span>
              </div>

              <button 
                onClick={handleLogout}
                className="w-full bg-zinc-900 hover:bg-red-950/40 text-red-400 font-bold p-4 rounded-2xl border border-zinc-800 text-xs flex items-center justify-between transition-colors"
              >
                <span className="flex items-center gap-2"><LogOut className="w-4 h-4" /> {t.logout}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ================= ADMIN TAB (only visible to Admin) ================= */}
        {activeTab === 'admin' && isAdmin && (
          <AdminPanel
            onBack={() => setActiveTab('profile')}
            serverConnected={serverConnected}
            onServerStatusChange={setServerConnected}
            settings={appSettings}
            onSettingsUpdated={applyAppSettings}
            robotSignals={robotSignals}
            historyList={historyList}
            strategyOptions={STRATEGIES_LIST.map((s) => s.id)}
          />
        )}
      </main>

      {/* ================= BOTTOM NAVIGATION BAR (Exactly 5 items: Asosiy, Tahlil, Robot (center bigger gold glowing circle), Strategiya, Profil) ================= */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-zinc-950/95 backdrop-blur-xl border-t border-amber-500/20 px-2 py-2">
        <div className="max-w-md mx-auto grid grid-cols-5 items-center">
          {/* Item 1: Asosiy */}
          <button 
            onClick={() => setActiveTab('home')}
            className={`flex flex-col items-center justify-center py-1.5 transition-colors ${activeTab === 'home' ? 'text-amber-400 font-bold' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] mt-1">Asosiy</span>
          </button>

          {/* Item 2: Tahlil */}
          <button 
            onClick={() => setActiveTab('analyze')}
            className={`flex flex-col items-center justify-center py-1.5 transition-colors ${activeTab === 'analyze' ? 'text-amber-400 font-bold' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <BarChart2 className="w-5 h-5" />
            <span className="text-[10px] mt-1">Tahlil</span>
          </button>

          {/* Item 3: Robot (Center, bigger, gold glowing circle) */}
          <div className="flex flex-col items-center justify-center relative">
            <button 
              onClick={() => setActiveTab('robot')}
              className="absolute -top-6 w-14 h-14 rounded-full bg-gradient-to-tr from-amber-500 via-amber-400 to-amber-200 text-black flex items-center justify-center shadow-[0_0_25px_#fbbf24] border-2 border-amber-300 transform active:scale-95 transition-transform"
            >
              <Bot className="w-7 h-7 animate-pulse" />
            </button>
            <span className={`text-[10px] mt-8 font-extrabold ${activeTab === 'robot' ? 'text-amber-400' : 'text-zinc-400'}`}>Robot</span>
          </div>

          {/* Item 4: Strategiya */}
          <button 
            onClick={() => setActiveTab('strategies')}
            className={`flex flex-col items-center justify-center py-1.5 transition-colors ${activeTab === 'strategies' ? 'text-amber-400 font-bold' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <BookOpen className="w-5 h-5" />
            <span className="text-[10px] mt-1">Strategiya</span>
          </button>

          {/* Item 5: Profil */}
          <button 
            onClick={() => setActiveTab('profile')}
            className={`flex flex-col items-center justify-center py-1.5 transition-colors ${activeTab === 'profile' ? 'text-amber-400 font-bold' : 'text-zinc-500 hover:text-zinc-300'}`}
          >
            <User className="w-5 h-5" />
            <span className="text-[10px] mt-1">Profil</span>
          </button>
        </div>
      </nav>

      {/* ================= MODALS ================= */}

      {/* 🚀 Razgon Early Warning Full-Screen Alert */}
      {activeEarlyWarning && (
        <EarlyWarningModal
          alert={activeEarlyWarning}
          onClose={() => setActiveEarlyWarning(null)}
          onViewSignal={() => {
            const w = activeEarlyWarning;
            setActiveEarlyWarning(null);
            setActiveTab('robot');
            setRobotSubTab('signal');
            setRobotMode('razgon');
            const newSig = {
              id: Date.now(),
              isRazgon: true,
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              sourceTime: lastUpdateTime,
              pair: w.pair,
              timeframe: 'M1/M5',
              type: w.direction,
              razgonStatus: w.status === 'TAYYOR' ? 'RAZGON TAYYOR' : 'RAZGON YAQIN',
              direction: w.direction,
              currentPrice: w.currentPrice,
              livePrice: w.currentPrice,
              triggerPrice: w.triggerPrice,
              entry: w.entry || w.currentPrice,
              stopLoss: w.stopLoss || '---',
              sl: w.stopLoss || '---',
              takeProfit1: w.takeProfit1 || '---',
              tp1: w.takeProfit1 || '---',
              takeProfit2: w.takeProfit2 || '---',
              tp2: w.takeProfit2 || '---',
              takeProfit3: w.takeProfit3 || '---',
              tp3: w.takeProfit3 || '---',
              bigTarget: w.bigTarget || w.takeProfit3 || '---',
              probability: w.confidence,
              estimatedTime: w.estimatedMinutes ? `~${w.estimatedMinutes} daqiqa` : 'Hozir',
              razgonSabablari: [
                `M1/M5 erta ogohlantirish (${w.confidence}%)`,
                `Trigger narx: ${w.triggerPrice}`,
                `Hozirgi narx: ${w.currentPrice}`,
              ],
              reason: w.reason || "M1/M5 shamlarida kuchli razgon belgilari aniqlandi.",
              strategy: 'Razgon Ogohlantirish',
              status: w.status,
            };
            setRobotSignals((prev) => [newSig, ...prev]);
          }}
        />
      )}

      {/* VIP Payment Page / Modal */}
      {showVipModal && (
        <VipPaymentPage
          settings={appSettings}
          userPhone={userProfile.phone || ''}
          userTelegram={userProfile.telegram || ''}
          initialTariff={selectedVipTariff}
          onClose={() => {
            setShowVipModal(false);
            setSelectedVipTariff(null);
          }}
          onServerStatusChange={setServerConnected}
          onSubmitted={(msg) => {
            setTopBannerAlert(msg);
            setTimeout(() => setTopBannerAlert(null), 5000);
          }}
        />
      )}

      {/* Camera Capture Modal */}
      {showCameraModal && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-4">
          <div className="relative w-full max-w-lg aspect-[3/4] bg-zinc-950 rounded-3xl overflow-hidden border border-amber-500/30 flex flex-col items-center justify-center">
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover"></video>
            <div className="absolute bottom-6 flex gap-4">
              <button onClick={capturePhoto} className="w-16 h-16 rounded-full bg-amber-500 border-4 border-white flex items-center justify-center shadow-lg shadow-amber-500/50 active:scale-95 transition-transform"></button>
              <button onClick={stopCamera} className="w-12 h-12 rounded-full bg-zinc-900/80 text-white flex items-center justify-center">
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
