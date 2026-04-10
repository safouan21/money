/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Routes, Route, NavLink, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { ChevronRight, ChevronLeft, Home, ShoppingCart, Zap, Phone, Plane, PlusCircle, Calculator, LayoutDashboard, Trash2, Plus, Wallet, BarChart3, FileText, Pencil, X, AlertTriangle, AlertOctagon, Banknote, Coins, TrendingUp, TrendingDown, ArrowRightLeft, Download, Settings, Car, Coffee, Utensils, Gift, Heart, Briefcase, Monitor, Book, Music, Camera, Dumbbell, Shirt, Wrench, Bus, Train, CreditCard, ShoppingBag, Truck, Tv, Smartphone, Wifi, Scissors, Target, PiggyBank, Star, Search, Calendar, Menu, Info, Edit2, Users, Moon, Sun, Printer, List, Repeat } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Line, LineChart, PieChart, Pie, Cell, Brush } from 'recharts';
import ChatAssistant from './components/ChatAssistant';
import { auth, db, isFirebaseEnabled } from './firebase';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp, getDocFromServer, Timestamp } from 'firebase/firestore';
import { Cloud, RefreshCw, Database, Upload, Scan } from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';
import confetti from 'canvas-confetti';

enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string;
    email?: string | null;
    emailVerified?: boolean;
    isAnonymous?: boolean;
    tenantId?: string | null;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth?.currentUser?.uid,
      email: auth?.currentUser?.email,
      emailVerified: auth?.currentUser?.emailVerified,
      isAnonymous: auth?.currentUser?.isAnonymous,
      tenantId: auth?.currentUser?.tenantId,
      providerInfo: auth?.currentUser?.providerData.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        email: provider.email,
        photoUrl: provider.photoURL
      })) || []
    },
    operationType,
    path
  }
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  if (isFirebaseEnabled) {
    throw new Error(JSON.stringify(errInfo));
  }
}

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean, errorInfo: string | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorInfo: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, errorInfo: error.message };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("ErrorBoundary caught an error", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let displayMessage = "حدث خطأ ما. يرجى إعادة تحميل الصفحة.";
      try {
        const parsed = JSON.parse(this.state.errorInfo || "");
        if (parsed.error && parsed.error.includes("insufficient permissions")) {
          displayMessage = "ليس لديك صلاحيات كافية للقيام بهذه العملية.";
        }
      } catch (e) {
        // Not a JSON error
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4" dir="rtl">
          <div className="bg-white p-8 rounded-2xl shadow-xl max-w-md w-full text-center border border-red-100">
            <AlertOctagon className="w-16 h-16 text-red-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-slate-900 mb-2">عذراً، حدث خطأ</h2>
            <p className="text-slate-600 mb-6">{displayMessage}</p>
            <button 
              onClick={() => window.location.reload()}
              className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold hover:bg-indigo-700 transition-colors"
            >
              إعادة تحميل التطبيق
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export const AVAILABLE_ICONS: Record<string, React.ElementType> = {
  Home, ShoppingCart, Zap, Phone, Plane, PlusCircle,
  Car, Coffee, Utensils, Gift, Heart, Briefcase, Monitor, Book, Music, Camera, Dumbbell, Shirt, Wrench, Bus, Train, CreditCard, ShoppingBag, Truck, Tv, Smartphone, Wifi, Scissors,
  Target, PiggyBank, Star
};

type SavingsGoal = {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  color: string;
  iconName: string;
};

type Transaction = {
  id: string;
  date: string;
  description: string;
  amount: number;
  unitPrice?: number;
  quantity?: number;
  unitType?: string;
};

type Transfer = {
  id: string;
  date: string;
  fromCategoryId: string;
  toCategoryId: string;
  fromExternalName?: string;
  toExternalName?: string;
  amount: number;
  description: string;
};

type Income = {
  id: string;
  source: string;
  amount: number;
};

type CategoryData = {
  allocated: number | '';
  transactions: Transaction[];
};

type MonthData = {
  incomes: Income[];
  categories: Record<string, CategoryData>;
  transfers: Transfer[];
};

type AppData = Record<string, MonthData>;

type CategoryConfig = {
  id: string;
  label: string;
  iconName: string;
  color: string;
  bg: string;
  hex: string;
  quickExpenses?: string[];
  warningThreshold1?: number;
  warningThreshold2?: number;
};

const MONTHS = [
  "جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان",
  "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
];

const DEFAULT_CATEGORIES: CategoryConfig[] = [
  { id: 'rent', label: 'كراء', iconName: 'Home', color: '#3b82f6', bg: '#eff6ff', hex: '#3b82f6', quickExpenses: ['إيجار الشهر', 'رسوم صيانة', 'عمولة'], warningThreshold1: 80, warningThreshold2: 100 },
  { id: 'monthlyExpenses', label: 'مصاريف شهرية', iconName: 'ShoppingCart', color: '#10b981', bg: '#ecfdf5', hex: '#10b981', quickExpenses: ['بقالة', 'لحوم', 'خضار وفواكه', 'منظفات'], warningThreshold1: 80, warningThreshold2: 100 },
  { id: 'utilities', label: 'كهرباء / غاز / ماء', iconName: 'Zap', color: '#f59e0b', bg: '#fffbeb', hex: '#f59e0b', quickExpenses: ['فاتورة الكهرباء', 'فاتورة الماء', 'فاتورة الغاز', 'اشتراك الإنترنت'], warningThreshold1: 80, warningThreshold2: 100 },
  { id: 'phone', label: 'هاتف', iconName: 'Phone', color: '#6366f1', bg: '#eef2ff', hex: '#6366f1', quickExpenses: ['رصيد مكالمات', 'باقة إنترنت', 'شريحة جديدة'], warningThreshold1: 80, warningThreshold2: 100 },
  { id: 'trips', label: 'رحلات', iconName: 'Plane', color: '#0ea5e9', bg: '#f0f9ff', hex: '#0ea5e9', quickExpenses: ['تذكرة سفر', 'وقود', 'فندق', 'وجبات', 'مواصلات'], warningThreshold1: 80, warningThreshold2: 100 },
  { id: 'additional', label: 'مصاريف إضافية', iconName: 'PlusCircle', color: '#f43f5e', bg: '#fff1f2', hex: '#f43f5e', quickExpenses: ['طوارئ', 'هدايا', 'ملابس', 'طبيب', 'أدوية'], warningThreshold1: 80, warningThreshold2: 100 },
];

const QUICK_INCOMES = ['الراتب الأساسي', 'عمل حر', 'مكافأة', 'أرباح تجارة', 'إيجار عقار'];

export default function App() {
  const currentDate = new Date();

  // Test Firestore connection on boot
  useEffect(() => {
    if (!isFirebaseEnabled || !db) return;
    const testConnection = async () => {
      try {
        // Try to get a non-existent document to test connectivity
        await getDocFromServer(doc(db, '_internal_', 'connectivity_test'));
        console.log("Firebase connection verified.");
      } catch (error) {
        if (error instanceof Error && (error.message.includes('offline') || error.message.includes('permission-denied'))) {
          console.error("Firebase connection issue:", error.message);
        }
      }
    };
    testConnection();
  }, []);

  // Sync user profile to Firestore
  const syncUserProfile = async (user: User) => {
    if (!isFirebaseEnabled || !db) return;
    try {
      const userRef = doc(db, 'users', user.uid);
      await setDoc(userRef, {
        displayName: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
        lastLogin: serverTimestamp(),
        role: 'user' // Default role
      }, { merge: true });
      console.log("User profile synced to Firestore.");
    } catch (error) {
      console.error("Error syncing user profile:", error);
    }
  };
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth());
  const navigate = useNavigate();
  const location = useLocation();
  
  // Get active tab from URL
  const activeTab = location.pathname.startsWith('/category/') 
    ? location.pathname.split('/')[2] 
    : (location.pathname.split('/')[1] || 'overview');
  const [data, setData] = useState<AppData>({});
  
  const allDescriptions = useMemo(() => {
    const descriptions = new Set<string>();
    Object.values(data).forEach(monthData => {
      Object.values(monthData.categories).forEach(cat => {
        cat.transactions.forEach(tx => {
          if (tx.description) descriptions.add(tx.description);
        });
      });
    });
    return Array.from(descriptions);
  }, [data]);

  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>(() => {
    const saved = localStorage.getItem('financialTrackerSavingsGoals');
    return saved ? JSON.parse(saved) : [];
  });
  const [isLoaded, setIsLoaded] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('financialTrackerDarkMode') === 'true';
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('financialTrackerDarkMode', isDarkMode.toString());
  }, [isDarkMode]);

  // Comparison State
  const [compareYear1, setCompareYear1] = useState(currentDate.getMonth() === 0 ? currentDate.getFullYear() - 1 : currentDate.getFullYear());
  const [compareMonth1, setCompareMonth1] = useState(currentDate.getMonth() === 0 ? 11 : currentDate.getMonth() - 1);
  const [compareYear2, setCompareYear2] = useState(currentDate.getFullYear());
  const [compareMonth2, setCompareMonth2] = useState(currentDate.getMonth());

  // Advanced Comparison State
  const [comparisonMode, setComparisonMode] = useState<'single' | 'range'>('single');
  const [compareStartMonth1, setCompareStartMonth1] = useState(0);
  const [compareStartYear1, setCompareStartYear1] = useState(currentDate.getFullYear());
  const [compareEndMonth1, setCompareEndMonth1] = useState(currentDate.getMonth());
  const [compareEndYear1, setCompareEndYear1] = useState(currentDate.getFullYear());

  const [compareStartMonth2, setCompareStartMonth2] = useState(0);
  const [compareStartYear2, setCompareStartYear2] = useState(currentDate.getFullYear() - 1);
  const [compareEndMonth2, setCompareEndMonth2] = useState(11);
  const [compareEndYear2, setCompareEndYear2] = useState(currentDate.getFullYear() - 1);

  // Advanced Analytics State
  const [analyticsYear, setAnalyticsYear] = useState(currentDate.getFullYear());
  const [analyticsCategory, setAnalyticsCategory] = useState('all');
  const [analyticsPeriod, setAnalyticsPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [priceAnalyticsItem, setPriceAnalyticsItem] = useState<string>('');

  const [categories, setCategories] = useState<CategoryConfig[]>(() => {
    const saved = localStorage.getItem('financialTrackerCategories');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed.map((c: any) => {
          const defaultCat = DEFAULT_CATEGORIES.find(d => d.id === c.id);
          const fallbackHex = c.hex || defaultCat?.hex || '#3b82f6';
          const fallbackBg = defaultCat?.bg || '#eff6ff';
          return {
            ...c,
            color: c.color?.startsWith('text-') ? fallbackHex : c.color,
            bg: c.bg?.startsWith('bg-') ? fallbackHex + '20' : (c.bg || fallbackBg),
            hex: c.hex || fallbackHex,
            quickExpenses: c.quickExpenses || defaultCat?.quickExpenses || [],
            warningThreshold1: c.warningThreshold1 ?? defaultCat?.warningThreshold1 ?? 80,
            warningThreshold2: c.warningThreshold2 ?? defaultCat?.warningThreshold2 ?? 100
          };
        });
      } catch (e) {
        return DEFAULT_CATEGORIES;
      }
    }
    return DEFAULT_CATEGORIES;
  });

  useEffect(() => {
    if (isLoaded) {
      setData(prev => {
        let changed = false;
        const newData = { ...prev };
        Object.keys(newData).forEach(monthKey => {
          const monthData = newData[monthKey];
          if (!monthData.categories) monthData.categories = {};
          
          categories.forEach(cat => {
            if (!monthData.categories[cat.id]) {
              monthData.categories[cat.id] = { allocated: '', transactions: [] };
              changed = true;
            }
          });
        });
        return changed ? newData : prev;
      });
    }
  }, [categories, isLoaded]);

  useEffect(() => {
    localStorage.setItem('financialTrackerCategories', JSON.stringify(categories));
  }, [categories]);

  useEffect(() => {
    localStorage.setItem('financialTrackerSavingsGoals', JSON.stringify(savingsGoals));
  }, [savingsGoals]);

  // Reports State
  const [reportStartDate, setReportStartDate] = useState('');
  const [reportEndDate, setReportEndDate] = useState('');
  const [reportCategories, setReportCategories] = useState<string[]>(categories.map(c => c.id));

  // Transaction Form State
  const [txDate, setTxDate] = useState(currentDate.toISOString().split('T')[0]);
  const [txDesc, setTxDesc] = useState('');
  const [txAmount, setTxAmount] = useState('');
  const [txUnitPrice, setTxUnitPrice] = useState<string>('');
  const [txQuantity, setTxQuantity] = useState<string>('');
  const [txUnitType, setTxUnitType] = useState<string>('كغ');
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [txManualOrder, setTxManualOrder] = useState<string[]>([]);

  // Income Form State
  const [incSource, setIncSource] = useState('');
  const [incAmount, setIncAmount] = useState('');
  const [isDistributing, setIsDistributing] = useState(false);
  const [distStartMonth, setDistStartMonth] = useState(currentDate.getMonth());
  const [distEndMonth, setDistEndMonth] = useState(currentDate.getMonth());
  const [distYear, setDistYear] = useState(currentDate.getFullYear());
  const [distributionType, setDistributionType] = useState<'repeat' | 'split'>('repeat');

  // Quick Add State
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [quickAddCat, setQuickAddCat] = useState('');
  const [quickAddDate, setQuickAddDate] = useState(currentDate.toISOString().split('T')[0]);
  const [quickAddDesc, setQuickAddDesc] = useState('');
  const [quickAddAmount, setQuickAddAmount] = useState('');
  const [quickAddUnitPrice, setQuickAddUnitPrice] = useState<string>('');
  const [quickAddQuantity, setQuickAddQuantity] = useState<string>('');
  const [quickAddUnitType, setQuickAddUnitType] = useState<string>('كغ');
  const [quickAddManualOrder, setQuickAddManualOrder] = useState<string[]>([]);

  const updateManualOrder = (field: string, setOrder: React.Dispatch<React.SetStateAction<string[]>>) => {
    setOrder(prev => {
      const filtered = prev.filter(f => f !== field);
      return [...filtered, field];
    });
  };

  const calculateCircular = (
    field: 'amount' | 'price' | 'quantity',
    value: string,
    manualOrder: string[],
    setAmount: (v: string) => void,
    setPrice: (v: string) => void,
    setQuantity: (v: string) => void,
    currentAmount: string,
    currentPrice: string,
    currentQuantity: string
  ) => {
    const numVal = parseFloat(value);
    if (!value || isNaN(numVal) || numVal <= 0) return;

    const a = field === 'amount' ? numVal : parseFloat(currentAmount);
    const p = field === 'price' ? numVal : parseFloat(currentPrice);
    const q = field === 'quantity' ? numVal : parseFloat(currentQuantity);

    // manualOrder contains the history of edited fields.
    // We want to find the most recent field that is NOT the current one.
    const lastEdited = manualOrder.slice().reverse().find(f => f !== field);

    if (field === 'amount') {
      // If we just changed amount, we update either price or quantity
      // based on which one was edited most recently.
      if (lastEdited === 'quantity' && q > 0) {
        setPrice(parseFloat((numVal / q).toFixed(2)).toString());
      } else if (p > 0) {
        setQuantity(parseFloat((numVal / p).toFixed(3)).toString());
      } else if (q > 0) {
        setPrice(parseFloat((numVal / q).toFixed(2)).toString());
      }
    } else if (field === 'price') {
      if (lastEdited === 'quantity' && q > 0) {
        setAmount(parseFloat((numVal * q).toFixed(2)).toString());
      } else if (a > 0) {
        setQuantity(parseFloat((a / numVal).toFixed(3)).toString());
      } else if (q > 0) {
        setAmount(parseFloat((numVal * q).toFixed(2)).toString());
      }
    } else if (field === 'quantity') {
      if (lastEdited === 'price' && p > 0) {
        setAmount(parseFloat((numVal * p).toFixed(2)).toString());
      } else if (a > 0) {
        setPrice(parseFloat((a / numVal).toFixed(2)).toString());
      } else if (p > 0) {
        setAmount(parseFloat((numVal * p).toFixed(2)).toString());
      }
    }
  };

  // Category Addition State
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryLabel, setNewCategoryLabel] = useState('');

  // Import Preview State
  const [importPreview, setImportPreview] = useState<any>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState(false);

  // Transfer State
  const [editingTransferId, setEditingTransferId] = useState<string | null>(null);
  const [isTransferOpen, setIsTransferOpen] = useState(false);
  const [transferSource, setTransferSource] = useState('');
  const [transferDest, setTransferDest] = useState('');
  const [transferSourceName, setTransferSourceName] = useState('');
  const [transferDestName, setTransferDestName] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDesc, setTransferDesc] = useState('تحويل بين الأظرفة');

  // Bulk Fill State
  const [isBulkFillOpen, setIsBulkFillOpen] = useState(false);
  const [bulkFillCat, setBulkFillCat] = useState('');
  
  // Confirmation Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    type: 'danger' | 'warning' | 'info';
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
    type: 'info'
  });

  const [bulkFillAmount, setBulkFillAmount] = useState('');
  const [bulkFillStartMonth, setBulkFillStartMonth] = useState(currentDate.getMonth());
  const [bulkFillEndMonth, setBulkFillEndMonth] = useState(currentDate.getMonth());
  const [bulkFillYear, setBulkFillYear] = useState(currentDate.getFullYear());

  // Firebase Backup State
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null);
  const [autoBackupEnabled, setAutoBackupEnabled] = useState(() => {
    return localStorage.getItem('financialTrackerAutoBackup') === 'true';
  });
  const [darkMode, setDarkMode] = useState(() => {
    return localStorage.getItem('financialTrackerDarkMode') === 'true';
  });
  const [txSearchQuery, setTxSearchQuery] = useState('');
  const [txSortOrder, setTxSortOrder] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>('date-desc');

  // Seasonal Price Alerts Logic
  const spentToday = useMemo(() => {
    const today = new Date().toISOString().split('T')[0];
    let total = 0;
    Object.values(data).forEach(monthData => {
      Object.values(monthData.categories).forEach(cat => {
        cat.transactions.forEach(tx => {
          if (tx.date === today) {
            total += tx.amount;
          }
        });
      });
    });
    return total;
  }, [data]);

  const seasonalAlerts = useMemo(() => {
    const alerts: { item: string; month: number; avgPrice: number; normalAvg: number; type: 'current' | 'upcoming' }[] = [];
    const itemPrices: Record<string, Record<number, number[]>> = {};

    // Collect all unit prices grouped by item and month
    Object.keys(data).forEach(monthKey => {
      const monthData = data[monthKey];
      const monthIndex = parseInt(monthKey.split('-')[1], 10);
      Object.values(monthData.categories).forEach(catData => {
        catData.transactions.forEach(tx => {
          if (tx.unitPrice && tx.unitPrice > 0) {
            const desc = tx.description.trim().toLowerCase();
            if (!itemPrices[desc]) itemPrices[desc] = {};
            if (!itemPrices[desc][monthIndex]) itemPrices[desc][monthIndex] = [];
            itemPrices[desc][monthIndex].push(tx.unitPrice);
          }
        });
      });
    });

    const currentMonth = new Date().getMonth();
    const nextMonth = (currentMonth + 1) % 12;

    Object.entries(itemPrices).forEach(([item, months]) => {
      const allPrices = Object.values(months).flat();
      if (allPrices.length < 3) return;

      const annualAvg = allPrices.reduce((a, b) => a + b, 0) / allPrices.length;
      
      [currentMonth, nextMonth].forEach(m => {
        if (months[m] && months[m].length > 0) {
          const monthAvg = months[m].reduce((a, b) => a + b, 0) / months[m].length;
          // If price in this month is > 15% higher than annual average
          if (monthAvg > annualAvg * 1.15) {
            if (!alerts.some(a => a.item === item)) {
              alerts.push({
                item,
                month: m,
                avgPrice: monthAvg,
                normalAvg: annualAvg,
                type: m === currentMonth ? 'current' : 'upcoming'
              });
            }
          }
        }
      });
    });

    return alerts;
  }, [data]);

  const budgetAlerts = useMemo(() => {
    const alerts: { category: string; percentage: number; type: 'warning' | 'danger' }[] = [];
    const monthData = getMonthData(selectedYear, selectedMonth);
    
    categories.forEach(cat => {
      const catData = monthData.categories[cat.id];
      if (!catData || !catData.allocated) return;
      
      const allocated = Number(catData.allocated);
      if (allocated <= 0) return;
      
      const spent = catData.transactions.reduce((sum, tx) => sum + tx.amount, 0);
      const percentage = (spent / allocated) * 100;
      
      if (percentage >= cat.warningThreshold2!) {
        alerts.push({ category: cat.label, percentage, type: 'danger' });
      } else if (percentage >= cat.warningThreshold1!) {
        alerts.push({ category: cat.label, percentage, type: 'warning' });
      }
    });
    
    return alerts;
  }, [data, selectedYear, selectedMonth, categories]);

  useEffect(() => {
    if (!isFirebaseEnabled || !auth) {
      setIsAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    localStorage.setItem('financialTrackerAutoBackup', autoBackupEnabled.toString());
  }, [autoBackupEnabled]);

  useEffect(() => {
    localStorage.setItem('financialTrackerDarkMode', darkMode.toString());
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  useEffect(() => {
    const v4Data = localStorage.getItem('financialTrackerDataV4');
    if (v4Data) {
      try {
        setData(JSON.parse(v4Data));
      } catch (e) {
        console.error("Failed to parse V4 data");
      }
    } else {
      // Migrate from V3 if exists
      const v3Data = localStorage.getItem('financialTrackerDataV3');
      if (v3Data) {
        try {
          const parsedV3 = JSON.parse(v3Data);
          const migrated: AppData = {};
          Object.keys(parsedV3).forEach(key => {
            migrated[key] = {
              incomes: [],
              categories: parsedV3[key],
              transfers: []
            };
          });
          setData(migrated);
        } catch (e) {
          console.error("Failed to migrate V3 data");
        }
      }
    }
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem('financialTrackerDataV4', JSON.stringify(data));
    }
  }, [data, isLoaded]);

  const handleLogin = async () => {
    if (!isFirebaseEnabled || !auth) {
      alert('الخدمات السحابية غير متوفرة حالياً.');
      return;
    }
    const provider = new GoogleAuthProvider();
    try {
      const result = await signInWithPopup(auth, provider);
      if (result.user) {
        await syncUserProfile(result.user);
      }
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = async () => {
    if (!isFirebaseEnabled || !auth) return;
    try {
      await signOut(auth);
      setLastBackupTime(null);
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const backupData = async (manual = false) => {
    if (!isFirebaseEnabled || !db || !user || !isAuthReady) return;
    if (manual) setIsBackingUp(true);
    const path = `users/${user.uid}/backups/latest`;
    try {
      const backupRef = doc(db, 'users', user.uid, 'backups', 'latest');
      await setDoc(backupRef, {
        uid: user.uid,
        data: JSON.stringify(data),
        categories: JSON.stringify(categories),
        savingsGoals: JSON.stringify(savingsGoals),
        updatedAt: serverTimestamp()
      });
      setLastBackupTime(new Date().toLocaleString('ar-DZ'));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      if (manual) setIsBackingUp(false);
    }
  };

  const restoreData = async () => {
    if (!isFirebaseEnabled || !db || !user || !isAuthReady) return;
    setIsRestoring(true);
    const path = `users/${user.uid}/backups/latest`;
    try {
      const backupRef = doc(db, 'users', user.uid, 'backups', 'latest');
      const docSnap = await getDoc(backupRef);
      if (docSnap.exists()) {
        const backup = docSnap.data();
        if (backup.data) {
          setData(JSON.parse(backup.data));
        }
        if (backup.categories) {
          setCategories(JSON.parse(backup.categories));
        }
        if (backup.savingsGoals) {
          setSavingsGoals(JSON.parse(backup.savingsGoals));
        }
        if (backup.updatedAt) {
          setLastBackupTime(backup.updatedAt.toDate().toLocaleString('ar-DZ'));
        }
        alert("تم استعادة البيانات بنجاح!");
      } else {
        alert("لا توجد نسخة احتياطية سابقة.");
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    } finally {
      setIsRestoring(false);
    }
  };

  const handleExportData = () => {
    const exportObj = {
      data,
      categories,
      savingsGoals,
      version: 'V4',
      exportDate: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `finance_tracker_backup_${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type !== 'application/json' && !file.name.endsWith('.json')) {
      setImportError('صيغة الملف غير صالحة. يرجى اختيار ملف JSON.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const imported = JSON.parse(event.target?.result as string);
        
        if (!imported || typeof imported !== 'object') {
          throw new Error('Invalid JSON structure');
        }

        if (!imported.data || typeof imported.data !== 'object') {
          setImportError('الملف لا يحتوي على بيانات صالحة (مفقود: هيكل البيانات الأساسي).');
          return;
        }

        if (!Array.isArray(imported.categories)) {
          setImportError('الملف لا يحتوي على بيانات صالحة (مفقود: الأقسام).');
          return;
        }

        // Calculate additional stats for preview
        let totalTransactions = 0;
        let totalIncomes = 0;
        let totalTransfers = 0;

        Object.values(imported.data).forEach((month: any) => {
          if (month.categories) {
            Object.values(month.categories).forEach((cat: any) => {
              if (Array.isArray(cat.transactions)) {
                totalTransactions += cat.transactions.length;
              }
            });
          }
          if (Array.isArray(month.incomes)) {
            totalIncomes += month.incomes.length;
          }
          if (Array.isArray(month.transfers)) {
            totalTransfers += month.transfers.length;
          }
        });

        setImportPreview({
          ...imported,
          stats: {
            totalTransactions,
            totalIncomes,
            totalTransfers
          }
        });
        setImportError(null);
      } catch (err) {
        setImportError('حدث خطأ أثناء قراءة الملف. تأكد من أنه ملف JSON صالح وغير تالف.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmImport = () => {
    if (!importPreview) return;
    setData(importPreview.data);
    setCategories(importPreview.categories);
    if (importPreview.savingsGoals) setSavingsGoals(importPreview.savingsGoals);
    setImportPreview(null);
    setImportSuccess(true);
    setTimeout(() => setImportSuccess(false), 3000);
  };

  useEffect(() => {
    if (isLoaded && autoBackupEnabled && user) {
      const timeoutId = setTimeout(() => {
        backupData(false);
      }, 5000); // debounce 5 seconds
      return () => clearTimeout(timeoutId);
    }
  }, [data, categories, savingsGoals, autoBackupEnabled, user, isLoaded]);

  // --- Savings Goal Handlers ---
  const handleAddSavingsGoal = (goal: Omit<SavingsGoal, 'id'>) => {
    const newGoal: SavingsGoal = {
      ...goal,
      id: Math.random().toString(36).substring(2, 9)
    };
    setSavingsGoals(prev => [...prev, newGoal]);
  };

  const handleDeleteSavingsGoal = (id: string) => {
    setSavingsGoals(prev => prev.filter(g => g.id !== id));
  };

  const handleUpdateSavingsGoal = (id: string, amount: number) => {
    setSavingsGoals(prev => prev.map(goal => {
      if (goal.id === id) {
        const isReached = amount >= goal.targetAmount && goal.currentAmount < goal.targetAmount;
        if (isReached) {
          confetti({
            particleCount: 150,
            spread: 70,
            origin: { y: 0.6 },
            colors: [goal.color, '#ffffff', '#facc15']
          });
        }
        return { ...goal, currentAmount: amount };
      }
      return goal;
    }));
  };

  const handleAddCategory = () => {
    if (!newCategoryLabel.trim()) return;
    const id = 'cat_' + Math.random().toString(36).substring(2, 9);
    const newCat: CategoryConfig = {
      id,
      label: newCategoryLabel.trim(),
      iconName: 'PlusCircle',
      color: '#6366f1',
      bg: '#eef2ff',
      hex: '#6366f1',
      quickExpenses: [],
      warningThreshold1: 80,
      warningThreshold2: 100
    };
    setCategories(prev => [...prev, newCat]);
    setNewCategoryLabel('');
    setIsAddingCategory(false);
  };

  function getMonthData(year: number, month: number): MonthData {
    const key = `${year}-${month}`;
    if (data[key]) return data[key];
    
    // Default empty structure
    const newMonth: MonthData = { incomes: [], categories: {}, transfers: [] };
    categories.forEach(c => {
      newMonth.categories[c.id] = { allocated: '', transactions: [] };
    });
    return newMonth;
  }

  const currentMonthData = getMonthData(selectedYear, selectedMonth);

  const exportToCSV = () => {
    const rows: string[][] = [];
    const monthName = MONTHS[selectedMonth];
    
    // Header
    rows.push([`التقرير المالي لشهر ${monthName} ${selectedYear}`]);
    rows.push([]); // Empty row
    
    // Summary Section
    const totalIncomeFromIncomes = currentMonthData.incomes.reduce((sum, inc) => sum + inc.amount, 0);
    const totalBorrowed = (currentMonthData.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
    const totalRepaid = (currentMonthData.transfers || []).filter(t => t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
    
    const totalIncome = totalIncomeFromIncomes + totalBorrowed;
    
    const totalSpentFromTransactions = categories.reduce((sum, cat) => {
      const catData = currentMonthData.categories[cat.id];
      return sum + (catData?.transactions?.reduce((s, tx) => s + tx.amount, 0) || 0);
    }, 0);
    
    const totalSpent = totalSpentFromTransactions + totalRepaid;
    
    rows.push(['ملخص الشهر']);
    rows.push(['إجمالي الدخل (شامل الاستدانة)', totalIncome.toLocaleString()]);
    rows.push(['إجمالي المصاريف (شامل التسديد)', totalSpent.toLocaleString()]);
    rows.push(['الرصيد المتبقي', (totalIncome - totalSpent).toLocaleString()]);
    rows.push([]); // Empty row
    
    // Incomes Section
    rows.push(['قائمة المداخيل']);
    rows.push(['المصدر', 'المبلغ']);
    currentMonthData.incomes.forEach(income => {
      rows.push([income.source, income.amount.toString()]);
    });
    rows.push([]); // Empty row
    
    // Expenses Section
    rows.push(['قائمة المصاريف حسب الأقسام']);
    rows.push(['القسم', 'المبلغ المخصص', 'المصاريف الفعلية', 'المتبقي']);
    
    categories.forEach(cat => {
      const catData = currentMonthData.categories[cat.id];
      const allocated = catData?.allocated || 0;
      const spent = catData?.transactions?.reduce((s, tx) => s + tx.amount, 0) || 0;
      rows.push([cat.label, allocated.toString(), spent.toString(), (allocated - spent).toString()]);
    });
    rows.push([]); // Empty row
    
    // Detailed Transactions
    rows.push(['تفاصيل الحركات']);
    rows.push(['التاريخ', 'القسم', 'البيان', 'المبلغ']);
    
    categories.forEach(cat => {
      const catData = currentMonthData.categories[cat.id];
      if (catData && catData.transactions) {
        catData.transactions.forEach(tx => {
          rows.push([tx.date, cat.label, tx.description, tx.amount.toString()]);
        });
      }
    });
    
    const csvContent = "\uFEFF" + rows.map(e => e.map(cell => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `تقرير_مالي_${selectedYear}_${selectedMonth + 1}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear(y => y - 1);
    } else {
      setSelectedMonth(m => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear(y => y + 1);
    } else {
      setSelectedMonth(m => m + 1);
    }
  };

  // --- Income Handlers ---
  const handleAddIncome = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incSource || !incAmount) return;

    const amountValue = Number(incAmount);
    
    if (isDistributing) {
      const start = Math.min(distStartMonth, distEndMonth);
      const end = Math.max(distStartMonth, distEndMonth);
      const monthsCount = end - start + 1;
      const amountPerMonth = distributionType === 'split' ? amountValue / monthsCount : amountValue;

      setData(prev => {
        const newData = { ...prev };
        for (let m = start; m <= end; m++) {
          const key = `${distYear}-${m}`;
          const monthData = newData[key] || getMonthData(distYear, m);
          
          const newInc: Income = {
            id: Math.random().toString(36).substring(2, 9),
            source: incSource + (monthsCount > 1 ? ` (${m - start + 1}/${monthsCount})` : ''),
            amount: amountPerMonth
          };
          
          newData[key] = {
            ...monthData,
            incomes: [...(monthData.incomes || []), newInc]
          };
        }
        return newData;
      });
    } else {
      const key = `${selectedYear}-${selectedMonth}`;
      const newInc: Income = {
        id: Math.random().toString(36).substring(2, 9),
        source: incSource,
        amount: amountValue
      };
      
      setData(prev => {
        const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
        return {
          ...prev,
          [key]: {
            ...monthData,
            incomes: [...(monthData.incomes || []), newInc]
          }
        };
      });
    }

    setIncSource('');
    setIncAmount('');
    setIsDistributing(false);
  };

  const handleDeleteIncome = (id: string) => {
    setConfirmModal({
      isOpen: true,
      title: 'حذف مصدر الدخل',
      message: 'هل أنت متأكد من حذف مصدر الدخل هذا؟ سيؤثر هذا على إجمالي الميزانية المتوفرة.',
      type: 'danger',
      onConfirm: () => {
        const key = `${selectedYear}-${selectedMonth}`;
        setData(prev => {
          const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
          return {
            ...prev,
            [key]: {
              ...monthData,
              incomes: monthData.incomes.filter(inc => inc.id !== id)
            }
          };
        });
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const [isScanning, setIsScanning] = useState(false);
  const [scannedReceipt, setScannedReceipt] = useState<{ amount: string, date: string, description: string, isQuickAdd: boolean } | null>(null);

  const handleScanReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64Data = (event.target?.result as string).split(',')[1];
        const mimeType = file.type;

        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: {
            parts: [
              {
                inlineData: {
                  data: base64Data,
                  mimeType: mimeType,
                },
              },
              {
                text: "Extract the following information from this receipt: total amount, date (in YYYY-MM-DD format), and a short description of the purchase. If you can't find a date, use today's date. If you can't find a description, use 'مشتريات'.",
              },
            ],
          },
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                amount: { type: Type.NUMBER, description: "Total amount on the receipt" },
                date: { type: Type.STRING, description: "Date of the receipt in YYYY-MM-DD format" },
                description: { type: Type.STRING, description: "Short description of the receipt items" },
              },
              required: ["amount", "date", "description"],
            },
          },
        });

        if (response.text) {
          const result = JSON.parse(response.text);
          setScannedReceipt({
            amount: result.amount ? result.amount.toString() : '',
            date: result.date || '',
            description: result.description || '',
            isQuickAdd: false
          });
        }
        setIsScanning(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Error scanning receipt:", error);
      alert("حدث خطأ أثناء مسح الإيصال.");
      setIsScanning(false);
    }
    e.target.value = '';
  };

  // --- Transaction Handlers ---
  const handleSaveTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!txDesc || !txAmount || !txDate || activeTab === 'overview' || activeTab === 'incomes') return;

    const key = `${selectedYear}-${selectedMonth}`;
    setData(prev => {
      const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
      const catData = monthData.categories[activeTab] || { allocated: '', transactions: [] };
      
      let newTransactions;
      const txDataObj = {
        date: txDate,
        description: txDesc,
        amount: Number(txAmount),
        unitPrice: txUnitPrice ? Number(txUnitPrice) : undefined,
        quantity: txQuantity ? Number(txQuantity) : undefined,
        unitType: txUnitType || undefined
      };

      if (editingTxId) {
        newTransactions = catData.transactions.map(tx => 
          tx.id === editingTxId 
            ? { ...tx, ...txDataObj }
            : tx
        );
      } else {
        const newTx: Transaction = {
          id: Math.random().toString(36).substring(2, 9),
          ...txDataObj
        };
        newTransactions = [...catData.transactions, newTx];
      }

      return {
        ...prev,
        [key]: {
          ...monthData,
          categories: {
            ...monthData.categories,
            [activeTab]: {
              ...catData,
              transactions: newTransactions
            }
          }
        }
      };
    });

    setTxDesc('');
    setTxAmount('');
    setTxUnitPrice('');
    setTxQuantity('');
    setTxUnitType('كغ');
    setEditingTxId(null);
    setTxManualOrder([]);
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferSource || !transferDest || !transferAmount || (transferSource === transferDest && transferSource !== '__EXTERNAL__')) return;

    const amount = Number(transferAmount);
    const date = new Date().toISOString().split('T')[0];
    const key = `${selectedYear}-${selectedMonth}`;

    setData(prev => {
      const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
      const transfers = monthData.transfers || [];
      
      let updatedTransfers;
      if (editingTransferId) {
        updatedTransfers = transfers.map(t => 
          t.id === editingTransferId 
            ? { 
                ...t, 
                fromCategoryId: transferSource, 
                toCategoryId: transferDest, 
                fromExternalName: transferSource === '__EXTERNAL__' ? transferSourceName : undefined,
                toExternalName: transferDest === '__EXTERNAL__' ? transferDestName : undefined,
                amount, 
                description: transferDesc 
              } 
            : t
        );
      } else {
        const newTransfer: Transfer = {
          id: Math.random().toString(36).substring(2, 9),
          date,
          fromCategoryId: transferSource,
          toCategoryId: transferDest,
          fromExternalName: transferSource === '__EXTERNAL__' ? transferSourceName : undefined,
          toExternalName: transferDest === '__EXTERNAL__' ? transferDestName : undefined,
          amount: amount,
          description: transferDesc
        };
        updatedTransfers = [...transfers, newTransfer];
      }

      return {
        ...prev,
        [key]: {
          ...monthData,
          transfers: updatedTransfers
        }
      };
    });

    setIsTransferOpen(false);
    setEditingTransferId(null);
    setTransferAmount('');
    setTransferSource('');
    setTransferDest('');
    setTransferSourceName('');
    setTransferDestName('');
    setTransferDesc('عملية تحويل/استدانة');
  };

  const handleDeleteCategory = (id: string) => {
    if (categories.length <= 1) {
      alert('يجب أن يكون هناك ظرف واحد على الأقل.');
      return;
    }
    const category = categories.find(c => c.id === id);
    setConfirmModal({
      isOpen: true,
      title: 'حذف الظرف',
      message: `هل أنت متأكد من حذف ظرف "${category?.label}"؟ سيتم حذف جميع بياناته المرتبطة.`,
      type: 'danger',
      onConfirm: () => {
        setCategories(prev => prev.filter(c => c.id !== id));
        if (activeTab === id) navigate('/overview');
        setConfirmModal(prev => ({ ...prev, isOpen: false }));
      }
    });
  };

  const handleEditClick = (tx: Transaction) => {
    setTxDate(tx.date);
    setTxDesc(tx.description);
    setTxAmount(tx.amount.toString());
    setTxUnitPrice(tx.unitPrice?.toString() || '');
    setTxQuantity(tx.quantity?.toString() || '');
    setTxUnitType(tx.unitType || 'كغ');
    setEditingTxId(tx.id);
  };

  const handleCancelEdit = () => {
    setTxDesc('');
    setTxAmount('');
    setTxUnitPrice('');
    setTxQuantity('');
    setTxUnitType('كغ');
    setEditingTxId(null);
    setTxManualOrder([]);
  };

  const handleQuickScanReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsScanning(true);
    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64Data = (event.target?.result as string).split(',')[1];
        const mimeType = file.type;

        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const response = await ai.models.generateContent({
          model: "gemini-3-flash-preview",
          contents: {
            parts: [
              {
                inlineData: {
                  data: base64Data,
                  mimeType: mimeType,
                },
              },
              {
                text: "Extract the following information from this receipt: total amount, date (in YYYY-MM-DD format), and a short description of the purchase. If you can't find a date, use today's date. If you can't find a description, use 'مشتريات'.",
              },
            ],
          },
          config: {
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                amount: { type: Type.NUMBER, description: "Total amount on the receipt" },
                date: { type: Type.STRING, description: "Date of the receipt in YYYY-MM-DD format" },
                description: { type: Type.STRING, description: "Short description of the receipt items" },
              },
              required: ["amount", "date", "description"],
            },
          },
        });

        if (response.text) {
          const result = JSON.parse(response.text);
          setScannedReceipt({
            amount: result.amount ? result.amount.toString() : '',
            date: result.date || '',
            description: result.description || '',
            isQuickAdd: true
          });
        }
        setIsScanning(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error("Error scanning receipt:", error);
      alert("حدث خطأ أثناء مسح الإيصال.");
      setIsScanning(false);
    }
    e.target.value = '';
  };

  const handleQuickAddTransaction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAddDesc || !quickAddAmount || !quickAddDate || !quickAddCat) return;

    const key = `${selectedYear}-${selectedMonth}`;
    setData(prev => {
      const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
      const catData = monthData.categories[quickAddCat] || { allocated: '', transactions: [] };
      
      const newTx: Transaction = {
        id: Math.random().toString(36).substring(2, 9),
        date: quickAddDate,
        description: quickAddDesc,
        amount: Number(quickAddAmount),
        unitPrice: quickAddUnitPrice ? Number(quickAddUnitPrice) : undefined,
        quantity: quickAddQuantity ? Number(quickAddQuantity) : undefined,
        unitType: quickAddUnitType || undefined
      };

      return {
        ...prev,
        [key]: {
          ...monthData,
          categories: {
            ...monthData.categories,
            [quickAddCat]: {
              ...catData,
              transactions: [...catData.transactions, newTx]
            }
          }
        }
      };
    });

    setQuickAddDesc('');
    setQuickAddAmount('');
    setQuickAddUnitPrice('');
    setQuickAddQuantity('');
    setQuickAddUnitType('كغ');
    setQuickAddManualOrder([]);
    setIsQuickAddOpen(false);
  };

  const handleDeleteTransaction = (txId: string, categoryId?: string) => {
    const targetCategory = categoryId || activeTab;
    if (targetCategory === 'overview' || targetCategory === 'incomes' || targetCategory === 'all-expenses') return;
    const key = `${selectedYear}-${selectedMonth}`;
    
    setData(prev => {
      const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
      const catData = monthData.categories[targetCategory] || { allocated: '', transactions: [] };
      return {
        ...prev,
        [key]: {
          ...monthData,
          categories: {
            ...monthData.categories,
            [targetCategory]: {
              ...catData,
              transactions: catData.transactions.filter(tx => tx.id !== txId)
            }
          }
        }
      };
    });
  };

  const handleUpdateAllocated = (val: string) => {
    if (activeTab === 'overview' || activeTab === 'incomes') return;
    const numVal = val === '' ? '' : Number(val);
    const key = `${selectedYear}-${selectedMonth}`;
    
    setData(prev => {
      const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
      const catData = monthData.categories[activeTab] || { allocated: '', transactions: [] };
      return {
        ...prev,
        [key]: {
          ...monthData,
          categories: {
            ...monthData.categories,
            [activeTab]: {
              ...catData,
              allocated: numVal
            }
          }
        }
      };
    });
  };

  const handleBulkFill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkFillCat || bulkFillAmount === '') return;
    
    const amount = Number(bulkFillAmount);
    const start = Math.min(bulkFillStartMonth, bulkFillEndMonth);
    const end = Math.max(bulkFillStartMonth, bulkFillEndMonth);
    
    setData(prev => {
      const newData = { ...prev };
      for (let m = start; m <= end; m++) {
        const key = `${bulkFillYear}-${m}`;
        const monthData = newData[key] || getMonthData(bulkFillYear, m);
        const catData = monthData.categories[bulkFillCat] || { allocated: '', transactions: [] };
        
        newData[key] = {
          ...monthData,
          categories: {
            ...monthData.categories,
            [bulkFillCat]: {
              ...catData,
              allocated: amount
            }
          }
        };
      }
      return newData;
    });
    
    setIsBulkFillOpen(false);
    setBulkFillAmount('');
  };

  const getChartData = () => {
    return MONTHS.map((monthName, index) => {
      const mData = getMonthData(selectedYear, index);
      const dataPoint: any = { name: monthName };
      categories.forEach(c => {
        const cd = mData.categories[c.id] || { allocated: '', transactions: [] };
        let spent = cd.transactions.reduce((sum, tx) => sum + tx.amount, 0);
        
        // Add external repayments from this category
        spent += (mData.transfers || []).filter(t => t.fromCategoryId === c.id && t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
        
        dataPoint[c.id] = spent;
      });
      return dataPoint;
    });
  };

  const getPreviousBalance = (year: number, month: number, categoryId: string) => {
    let balance = 0;
    Object.keys(data).forEach(key => {
      const [yStr, mStr] = key.split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);
      
      if (y < year || (y === year && m < month)) {
        const monthData = data[key];
        const catData = monthData.categories[categoryId];
        if (catData) {
          const mAllocated = Number(catData.allocated) || 0;
          const mSpent = catData.transactions.reduce((sum, tx) => sum + tx.amount, 0);
          
          // Add transfers to this category
          const transfersTo = (monthData.transfers || []).filter(t => t.toCategoryId === categoryId).reduce((sum, t) => sum + t.amount, 0);
          // Subtract transfers from this category
          const transfersFrom = (monthData.transfers || []).filter(t => t.fromCategoryId === categoryId).reduce((sum, t) => sum + t.amount, 0);
          
          balance += (mAllocated + transfersTo - transfersFrom - mSpent);
        }
      }
    });
    return balance;
  };

  const getAccumulatedTotals = (year: number, month: number) => {
    let totalIncome = 0;
    let totalAllocated = 0;
    let totalSpent = 0;
    Object.keys(data).forEach(key => {
      const [yStr, mStr] = key.split('-');
      const y = parseInt(yStr, 10);
      const m = parseInt(mStr, 10);
      
      if (y < year || (y === year && m <= month)) {
        const monthData = data[key];
        totalIncome += monthData.incomes.reduce((sum, inc) => sum + inc.amount, 0);
        
        // Add external borrowing to income
        totalIncome += (monthData.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
        
        // Add external repayment to spent
        totalSpent += (monthData.transfers || []).filter(t => t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

        categories.forEach(c => {
          const catData = monthData.categories[c.id];
          if (catData) {
            totalAllocated += Number(catData.allocated) || 0;
            totalSpent += catData.transactions.reduce((sum, tx) => sum + tx.amount, 0);
          }
        });
      }
    });
    return { totalIncome, totalAllocated, totalSpent };
  };

  const getTrendChartData = () => {
    return MONTHS.map((monthName, index) => {
      const mData = getMonthData(selectedYear, index);
      
      let mTotalIncome = mData.incomes.reduce((sum, inc) => sum + inc.amount, 0);
      // Add external borrowing to income
      mTotalIncome += (mData.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

      let mTotalSpent = 0;
      categories.forEach(c => {
        const cd = mData.categories[c.id] || { allocated: '', transactions: [] };
        mTotalSpent += cd.transactions.reduce((sum, tx) => sum + tx.amount, 0);
      });
      // Add external repayment to spent
      mTotalSpent += (mData.transfers || []).filter(t => t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

      const balanceRemaining = mTotalIncome - mTotalSpent;

      const { totalIncome: accInc, totalSpent: accSp } = getAccumulatedTotals(selectedYear, index);
      const accumulatedSavings = accInc - accSp;

      return {
        name: monthName,
        'الرصيد المتبقي': balanceRemaining,
        'المدخرات المتراكمة': accumulatedSavings
      };
    });
  };

  const getYearlyAnalyticsData = (year: number) => {
    return MONTHS.map((monthName, index) => {
      const mData = getMonthData(year, index);
      let income = mData.incomes.reduce((sum, inc) => sum + inc.amount, 0);
      // Add external borrowing to income
      income += (mData.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

      let spent = 0;
      categories.forEach(c => {
        const cd = mData.categories[c.id] || { allocated: '', transactions: [] };
        spent += cd.transactions.reduce((sum, tx) => sum + tx.amount, 0);
      });
      // Add external repayment to spent
      spent += (mData.transfers || []).filter(t => t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

      return {
        name: monthName,
        'المداخيل': income,
        'المصروفات': spent,
        'الصافي': income - spent
      };
    });
  };

  const getMultiYearTrendData = () => {
    const years = [];
    const currentYear = new Date().getFullYear();
    for (let i = currentYear - 4; i <= currentYear; i++) {
      let yearlyIncome = 0;
      let yearlySpent = 0;
      for (let m = 0; m < 12; m++) {
        const mData = getMonthData(i, m);
        yearlyIncome += mData.incomes.reduce((sum, inc) => sum + inc.amount, 0);
        // Add external borrowing
        yearlyIncome += (mData.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
        // Add external repayment
        yearlySpent += (mData.transfers || []).filter(t => t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

        categories.forEach(c => {
          const cd = mData.categories[c.id] || { allocated: '', transactions: [] };
          yearlySpent += cd.transactions.reduce((sum, tx) => sum + tx.amount, 0);
        });
      }
      years.push({
        name: i.toString(),
        'المداخيل': yearlyIncome,
        'المصروفات': yearlySpent,
        'الصافي': yearlyIncome - yearlySpent
      });
    }
    return years;
  };

  const getCategoryTrendData = (categoryId: string, year: number) => {
    return MONTHS.map((monthName, index) => {
      const mData = getMonthData(year, index);
      const catData = mData.categories[categoryId] || { allocated: '', transactions: [] };
      let spent = catData.transactions.reduce((sum, tx) => sum + tx.amount, 0);
      
      // Add external repayments from this category
      spent += (mData.transfers || []).filter(t => t.fromCategoryId === categoryId && t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
      
      const allocated = Number(catData.allocated) || 0;
      
      // Add external borrowing to this category (increases available, but maybe we should show it as 'Allocated' or just ignore for trend?)
      // Usually trend shows Allocated vs Spent.
      // If I borrow 100 to 'Food', it's like extra allocation.
      const borrowedToCat = (mData.transfers || []).filter(t => t.toCategoryId === categoryId && t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

      return {
        name: monthName,
        'المخصص': allocated + borrowedToCat,
        'المصروف': spent
      };
    });
  };

  const getPriceTrendData = (itemDescription: string) => {
    if (!itemDescription) return [];
    const trendData: { date: string, unitPrice: number, monthName: string, fullDate: string }[] = [];
    
    Object.keys(data).forEach(monthKey => {
      const [year, month] = monthKey.split('-').map(Number);
      const monthData = data[monthKey];
      Object.keys(monthData.categories).forEach(catId => {
        const catData = monthData.categories[catId];
        catData.transactions.forEach(tx => {
          // Use exact match for the tracker to be precise
          if (tx.description === itemDescription && tx.unitPrice) {
            trendData.push({
              date: tx.date,
              unitPrice: tx.unitPrice,
              monthName: `${MONTHS[month]} ${year}`,
              fullDate: tx.date
            });
          }
        });
      });
    });
    
    return trendData.sort((a, b) => new Date(a.fullDate).getTime() - new Date(b.fullDate).getTime());
  };

  const getUniqueItemsWithPrices = () => {
    const items = new Set<string>();
    Object.values(data).forEach(monthData => {
      Object.values(monthData.categories).forEach(catData => {
        catData.transactions.forEach(tx => {
          if (tx.unitPrice) {
            items.add(tx.description);
          }
        });
      });
    });
    return Array.from(items);
  };

  const getAveragePriceForItem = (desc: string) => {
    if (!desc) return null;
    const cleanDesc = desc.trim().toLowerCase();
    const prices: number[] = [];
    Object.values(data).forEach(monthData => {
      Object.values(monthData.categories).forEach(catData => {
        catData.transactions.forEach(tx => {
          if (tx.description.trim().toLowerCase() === cleanDesc && tx.unitPrice) {
            prices.push(tx.unitPrice);
          }
        });
      });
    });
    if (prices.length === 0) return null;
    return prices.reduce((a, b) => a + b, 0) / prices.length;
  };

  const getRangeData = (startYear: number, startMonth: number, endYear: number, endMonth: number) => {
    let totalIncome = 0;
    let totalSpent = 0;
    const categorySpending: { [id: string]: number } = {};
    
    categories.forEach(c => categorySpending[c.id] = 0);

    for (let y = startYear; y <= endYear; y++) {
      const mStart = (y === startYear) ? startMonth : 0;
      const mEnd = (y === endYear) ? endMonth : 11;
      
      for (let m = mStart; m <= mEnd; m++) {
        const mData = getMonthData(y, m);
        totalIncome += mData.incomes.reduce((sum, inc) => sum + inc.amount, 0);
        // Add external borrowing
        totalIncome += (mData.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

        categories.forEach(c => {
          const cd = mData.categories[c.id] || { allocated: '', transactions: [] };
          let s = cd.transactions.reduce((sum, tx) => sum + tx.amount, 0);
          
          // Add external repayments from this category
          s += (mData.transfers || []).filter(t => t.fromCategoryId === c.id && t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
          
          totalSpent += s;
          categorySpending[c.id] += s;
        });
      }
    }
    
    return { totalIncome, totalSpent, categorySpending };
  };

  const generateReport = () => {
    let filteredTransactions: (Transaction & { categoryId: string, categoryLabel: string })[] = [];
    
    Object.keys(data).forEach(key => {
      const monthData = data[key];
      
      // Add regular transactions
      categories.forEach(cat => {
        if (reportCategories.includes(cat.id)) {
          const catData = monthData.categories[cat.id];
          if (catData && catData.transactions) {
            catData.transactions.forEach(tx => {
              let include = true;
              if (reportStartDate && tx.date < reportStartDate) include = false;
              if (reportEndDate && tx.date > reportEndDate) include = false;
              
              if (include) {
                filteredTransactions.push({
                  ...tx,
                  categoryId: cat.id,
                  categoryLabel: cat.label
                });
              }
            });
          }
        }
      });

      // Add external repayments as expenses in the report
      (monthData.transfers || []).forEach(t => {
        if (t.toCategoryId === '__EXTERNAL__') {
          // If it's from a category we are tracking in the report
          if (reportCategories.includes(t.fromCategoryId)) {
            let include = true;
            if (reportStartDate && t.date < reportStartDate) include = false;
            if (reportEndDate && t.date > reportEndDate) include = false;

            if (include) {
              filteredTransactions.push({
                id: t.id,
                date: t.date,
                description: `تسديد دين: ${t.description || t.toExternalName}`,
                amount: t.amount,
                categoryId: t.fromCategoryId,
                categoryLabel: categories.find(c => c.id === t.fromCategoryId)?.label || 'قسم محذوف'
              });
            }
          }
        }
      });
    });

    filteredTransactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    return filteredTransactions;
  };

  const handleExportCSV = () => {
    const reportTxs = generateReport();
    if (reportTxs.length === 0) return;

    const rows: string[][] = [];
    
    // Header
    rows.push(['تقرير الحركات المفصل']);
    rows.push([`تاريخ التصدير: ${new Date().toLocaleDateString('ar-DZ')}`]);
    rows.push([]); // Empty row

    // Filters context (if any)
    if (reportCategories.length < categories.length || reportStartDate || reportEndDate) {
      rows.push(['الفلاتر المستخدمة:']);
      if (reportCategories.length < categories.length) {
        rows.push(['الأقسام المختارة', reportCategories.map(id => categories.find(c => c.id === id)?.label).join(' - ')]);
      }
      if (reportStartDate) rows.push(['من تاريخ', reportStartDate]);
      if (reportEndDate) rows.push(['إلى تاريخ', reportEndDate]);
      rows.push([]); // Empty row
    }

    // Summary
    const totalAmount = reportTxs.reduce((sum, tx) => sum + tx.amount, 0);
    rows.push(['ملخص التقرير']);
    rows.push(['إجمالي عدد الحركات', reportTxs.length.toString()]);
    rows.push(['إجمالي المبلغ', totalAmount.toLocaleString()]);
    rows.push([]); // Empty row

    // Data
    rows.push(['التاريخ', 'القسم', 'البيان', 'المبلغ']);
    reportTxs.forEach(tx => {
      rows.push([tx.date, tx.categoryLabel, tx.description, tx.amount.toString()]);
    });

    const csvContent = "\uFEFF" + rows.map(e => e.map(cell => `"${cell.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `تقرير_مفصل_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (!isLoaded) return null;

  // Calculate Overview Totals
  let totalAllocated = 0;
  let totalSpent = 0;
  const totalIncomeFromIncomes = currentMonthData.incomes.reduce((sum, inc) => sum + inc.amount, 0);
  const totalBorrowed = (currentMonthData.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
  const totalRepaid = (currentMonthData.transfers || []).filter(t => t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
  
  const totalIncome = totalIncomeFromIncomes + totalBorrowed;

  categories.forEach(c => {
    const cd = currentMonthData.categories[c.id] || { allocated: '', transactions: [] };
    totalAllocated += Number(cd.allocated) || 0;
    totalSpent += cd.transactions.reduce((sum, tx) => sum + tx.amount, 0);
  });
  
  totalSpent += totalRepaid;
  
  const totalRemaining = totalIncome - totalSpent;
  const unallocatedIncome = totalIncome - totalAllocated;

  const { totalIncome: accIncome, totalAllocated: accAllocated, totalSpent: accSpent } = getAccumulatedTotals(selectedYear, selectedMonth);
  const accUnallocated = accIncome - accAllocated;
  const accSavings = accIncome - accSpent;

  return (
    <ErrorBoundary>
      <div className="flex flex-col md:flex-row min-h-screen bg-slate-50 font-sans relative" dir="rtl">
      
      {/* Mobile Header */}
      <div className="md:hidden flex items-center justify-between p-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30 shadow-sm">
        <div className="flex items-center gap-2">
          <Calculator className="w-6 h-6 text-indigo-600" />
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">المتابعة المالية</h1>
        </div>
        <div className="flex items-center gap-3">
          {spentToday > 0 && (
            <div className="flex flex-col items-end bg-rose-50 dark:bg-rose-900/20 px-3 py-1 rounded-xl border border-rose-100 dark:border-rose-900/30">
              <span className="text-[10px] font-bold text-rose-500 dark:text-rose-400 uppercase tracking-tighter">صرف اليوم</span>
              <span className="text-sm font-black text-rose-600 dark:text-rose-300" dir="ltr">{spentToday.toLocaleString()}</span>
            </div>
          )}
          <button 
            onClick={() => setIsDarkMode(!isDarkMode)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            {isDarkMode ? <Sun className="w-6 h-6 text-amber-400" /> : <Moon className="w-6 h-6 text-slate-600" />}
          </button>
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
          >
            {isSidebarOpen ? <X className="w-6 h-6 text-slate-400" /> : <Menu className="w-6 h-6 text-slate-600" />}
          </button>
        </div>
      </div>

      {/* Sidebar Navigation Overlay for Mobile */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="md:hidden fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40"
          />
        )}
      </AnimatePresence>

      {/* Sidebar Navigation */}
      <div className={`
        fixed md:sticky top-0 right-0 h-full md:h-screen w-72 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shrink-0 flex flex-col shadow-xl md:shadow-sm z-50 md:z-10 transition-transform duration-300 ease-in-out
        ${isSidebarOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}
      `}>
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 hidden md:flex items-center justify-between bg-gradient-to-r from-indigo-50 to-white dark:from-slate-900 dark:to-slate-800">
          <div className="flex items-center gap-3">
            <Calculator className="w-8 h-8 text-indigo-600" />
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">المتابعة المالية</h1>
          </div>
          <div className="flex items-center gap-4">
            {spentToday > 0 && (
              <div className="flex flex-col items-end bg-rose-50 dark:bg-rose-900/20 px-3 py-1 rounded-xl border border-rose-100 dark:border-rose-900/30">
                <span className="text-[10px] font-bold text-rose-500 dark:text-rose-400 uppercase tracking-tighter">صرف اليوم</span>
                <span className="text-sm font-black text-rose-600 dark:text-rose-300" dir="ltr">{spentToday.toLocaleString()}</span>
              </div>
            )}
            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
              title={isDarkMode ? "تفعيل المظهر الفاتح" : "تفعيل المظهر الداكن"}
            >
              {isDarkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5 text-slate-600" />}
            </button>
          </div>
        </div>

        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
          <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={handlePrevMonth} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors">
            <ChevronRight className="w-5 h-5 text-slate-600 dark:text-slate-400" />
          </motion.button>
          <div className="font-bold text-slate-800 dark:text-white">
            {MONTHS[selectedMonth]} {selectedYear}
          </div>
          <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={handleNextMonth} className="p-2 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors">
            <ChevronLeft className="w-5 h-5 text-slate-600 dark:text-slate-400" />
          </motion.button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              setQuickAddCat(categories[0]?.id || '');
              setIsQuickAddOpen(true);
              setIsSidebarOpen(false);
            }}
            className="flex items-center justify-center gap-2 px-4 py-3 mb-2 rounded-xl transition-all whitespace-nowrap bg-indigo-600 text-white font-bold shadow-sm hover:bg-indigo-700 hover:shadow-md"
          >
            <Plus className="w-5 h-5" />
            إضافة مصروف سريع
          </motion.button>

          <NavLink
            to="/overview"
            onClick={() => setIsSidebarOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${
              isActive 
                ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 font-bold shadow-sm' 
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <LayoutDashboard className="w-5 h-5" />
            نظرة عامة
          </NavLink>

          <NavLink
            to="/incomes"
            onClick={() => setIsSidebarOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${
              isActive 
                ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-400 font-bold shadow-sm' 
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <Banknote className="w-5 h-5" />
            مصادر الدخل
          </NavLink>

          <NavLink
            to="/all-expenses"
            onClick={() => setIsSidebarOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${
              isActive 
                ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-400 font-bold shadow-sm' 
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <List className="w-5 h-5" />
            جميع المصروفات
          </NavLink>
          
          <NavLink
            to="/comparison"
            onClick={() => setIsSidebarOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${
              isActive 
                ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 font-bold shadow-sm' 
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <ArrowRightLeft className="w-5 h-5" />
            مقارنة
          </NavLink>

          <NavLink
            to="/reports"
            onClick={() => setIsSidebarOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${
              isActive 
                ? 'bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 font-bold shadow-sm' 
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <FileText className="w-5 h-5" />
            تقارير مخصصة
          </NavLink>

          <NavLink
            to="/analytics"
            onClick={() => setIsSidebarOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${
              isActive 
                ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-400 font-bold shadow-sm' 
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <TrendingUp className="w-5 h-5" />
            تحليلات متقدمة
          </NavLink>

          <NavLink
            to="/transfers"
            onClick={() => setIsSidebarOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${
              isActive 
                ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 font-bold shadow-sm' 
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <ArrowRightLeft className="w-5 h-5" />
            سجل الاستدانة
          </NavLink>
          
          <NavLink
            to="/settings"
            onClick={() => setIsSidebarOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${
              isActive 
                ? 'bg-slate-800 dark:bg-slate-700 text-white font-bold shadow-sm' 
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
            }`}
          >
            <Settings className="w-5 h-5" />
            الإعدادات
          </NavLink>
          
          <div className="mt-8 mb-4 px-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-100 dark:bg-slate-800"></div>
            <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] whitespace-nowrap">الأظرفة (الأقسام)</span>
            <div className="h-px flex-1 bg-slate-100 dark:bg-slate-800"></div>
          </div>
          
          <div className="grid grid-cols-1 gap-3 px-2 pb-8">
            {categories.map(cat => {
              const Icon = AVAILABLE_ICONS[cat.iconName] || Home;
              const isActive = location.pathname === `/category/${cat.id}`;
              
              const catData = currentMonthData.categories[cat.id] || { allocated: '', transactions: [] };
              const allocatedThisMonth = Number(catData.allocated) || 0;
              const transactionsSpent = catData.transactions.reduce((sum, tx) => sum + tx.amount, 0);
              const transfersToThisMonth = (currentMonthData.transfers || []).filter(t => t.toCategoryId === cat.id).reduce((sum, t) => sum + t.amount, 0);
              const transfersFromThisMonth = (currentMonthData.transfers || []).filter(t => t.fromCategoryId === cat.id).reduce((sum, t) => sum + t.amount, 0);
              const spentThisMonth = transactionsSpent + transfersFromThisMonth;
              const previousBalance = getPreviousBalance(selectedYear, selectedMonth, cat.id);
              const totalAvailable = previousBalance + allocatedThisMonth + transfersToThisMonth;
              const currentBalance = totalAvailable - spentThisMonth;

              return (
                <NavLink
                  key={cat.id}
                  to={`/category/${cat.id}`}
                  onClick={() => setIsSidebarOpen(false)}
                  className={`group relative flex flex-col p-4 rounded-2xl transition-all border ${
                    isActive 
                      ? 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 shadow-md ring-1 ring-slate-100 dark:ring-slate-700' 
                      : 'bg-slate-50/50 dark:bg-slate-800/40 border-transparent hover:bg-white dark:hover:bg-slate-800 hover:border-slate-200 dark:hover:border-slate-700 hover:shadow-md'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div 
                        className="p-2.5 rounded-xl shadow-sm group-hover:scale-110 transition-transform duration-300" 
                        style={{ backgroundColor: cat.bg, color: cat.color }}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className={`text-sm font-bold truncate max-w-[120px] ${isActive ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-200'}`}>
                        {cat.label}
                      </span>
                    </div>
                    {isActive && (
                      <div className="flex items-center gap-1">
                        <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ backgroundColor: cat.color }}></div>
                      </div>
                    )}
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div className="flex flex-col">
                      <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 uppercase tracking-wider mb-0.5">الرصيد المتوفر</span>
                      <div className={`text-base font-black tracking-tight ${currentBalance < 0 ? 'text-rose-500 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`} dir="ltr">
                        {currentBalance.toLocaleString()}
                      </div>
                    </div>
                    <div className={`p-1.5 rounded-lg bg-slate-100/50 dark:bg-slate-700/50 transition-all ${isActive ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-2 group-hover:opacity-100 group-hover:translate-x-0'}`}>
                      <ChevronLeft className="w-3.5 h-3.5 text-slate-400 dark:text-slate-400" />
                    </div>
                  </div>

                  {/* Progress mini-bar */}
                  <div className="mt-3 w-full bg-slate-100 dark:bg-slate-700 h-1 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(Math.max((spentThisMonth / (totalAvailable || 1)) * 100, 0), 100)}%` }}
                      className="h-full rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                  </div>
                </NavLink>
              );
            })}
          </div>

          <div className="mt-auto pt-4 border-t border-slate-100">
            <div className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold ${isFirebaseEnabled ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
              <div className={`w-2 h-2 rounded-full ${isFirebaseEnabled ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></div>
              {isFirebaseEnabled ? 'الوضع السحابي متصل' : 'وضع العمل المحلي فقط'}
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-4 md:p-8 overflow-y-auto">
        <AnimatePresence mode="wait">
          {activeTab === 'overview' ? (
            /* OVERVIEW TAB - BENTO GRID DESIGN */
            <motion.div 
              key="overview"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="max-w-6xl mx-auto space-y-6"
            >
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
                <div className="flex items-center gap-4">
                  <div className="p-3 sm:p-4 rounded-2xl bg-indigo-600 shadow-lg shadow-indigo-200">
                    <LayoutDashboard className="w-6 h-6 sm:w-8 h-8 text-white" />
                  </div>
                  <div>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">لوحة التحكم</h2>
                    <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base font-medium">ملخص شهر {MONTHS[selectedMonth]} {selectedYear}</p>
                  </div>
                </div>
                <div className="flex w-full sm:w-auto gap-2">
                  <button
                    onClick={() => setIsTransferOpen(true)}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold transition-all shadow-sm hover:shadow-md text-sm sm:text-base"
                  >
                    <ArrowRightLeft className="w-4 h-4" />
                    <span>استدانة</span>
                  </button>
                  <button
                    onClick={handleExportData}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-slate-800 hover:bg-black text-white rounded-xl font-bold transition-all shadow-sm hover:shadow-md text-sm sm:text-base"
                    title="تصدير نسخة احتياطية كاملة (JSON)"
                  >
                    <Database className="w-4 h-4" />
                    <span>نسخة كاملة</span>
                  </button>
                  <div className="relative flex-1 sm:flex-none">
                    <input 
                      type="file" 
                      accept=".json"
                      onChange={handleImportData}
                      className="absolute inset-0 opacity-0 cursor-pointer z-10"
                    />
                    <button
                      className="w-full flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold transition-all shadow-sm hover:shadow-md text-sm sm:text-base"
                    >
                      <Upload className="w-4 h-4" />
                      <span>استيراد</span>
                    </button>
                  </div>
                  <button
                    onClick={exportToCSV}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold transition-all shadow-sm hover:shadow-md text-sm sm:text-base"
                    title="تصدير تقرير الشهر الحالي (CSV)"
                  >
                    <FileText className="w-4 h-4" />
                    <span className="hidden sm:inline">تقرير CSV</span>
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold transition-all shadow-sm hover:shadow-md text-sm sm:text-base"
                    title="طباعة التقرير (PDF)"
                  >
                    <Printer className="w-4 h-4" />
                    <span className="hidden sm:inline">طباعة PDF</span>
                  </button>
                </div>
              </div>

              {/* Budget Alerts */}
              {budgetAlerts.length > 0 && (
                <div className="space-y-3 mb-6">
                  {budgetAlerts.map((alert, idx) => (
                    <motion.div 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.1 }}
                      key={`budget-alert-${alert.category}`}
                      className={`p-4 rounded-2xl border flex items-center gap-4 ${
                        alert.type === 'danger' 
                          ? 'bg-red-50 border-red-100 text-red-800' 
                          : 'bg-amber-50 border-amber-100 text-amber-800'
                      }`}
                    >
                      <div className={`p-2 rounded-xl ${alert.type === 'danger' ? 'bg-red-100' : 'bg-amber-100'}`}>
                        <AlertTriangle className={`w-5 h-5 ${alert.type === 'danger' ? 'text-red-600' : 'text-amber-600'}`} />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm">تنبيه الميزانية: {alert.category}</h4>
                        <p className={`text-xs mt-1 ${alert.type === 'danger' ? 'text-red-600' : 'text-amber-600'}`}>
                          لقد استهلكت {alert.percentage.toFixed(1)}% من الميزانية المخصصة لهذا القسم.
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}

              {/* Seasonal Price Alerts */}
              {seasonalAlerts.length > 0 && (
                <div className="space-y-3">
                  {seasonalAlerts.map((alert, idx) => (
                    <motion.div 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: idx * 0.1 }}
                      key={`${alert.item}-${alert.month}`}
                      className={`p-4 rounded-2xl border flex items-center gap-4 ${
                        alert.type === 'current' 
                          ? 'bg-rose-50 border-rose-100 text-rose-800' 
                          : 'bg-amber-50 border-amber-100 text-amber-800'
                      }`}
                    >
                      <div className={`p-2 rounded-xl ${alert.type === 'current' ? 'bg-rose-100' : 'bg-amber-100'}`}>
                        <AlertTriangle className={`w-5 h-5 ${alert.type === 'current' ? 'text-rose-600' : 'text-amber-600'}`} />
                      </div>
                      <div className="flex-1">
                        <p className="text-sm font-bold">
                          تنبيه أسعار: <span className="underline">{alert.item}</span>
                        </p>
                        <p className="text-xs opacity-80">
                          {alert.type === 'current' 
                            ? `تاريخياً، يرتفع سعر هذا الغرض في شهر ${MONTHS[alert.month]}. السعر الحالي المتوقع قد يصل لـ ${alert.avgPrice.toFixed(2)} مقارنة بمتوسط ${alert.normalAvg.toFixed(2)}.`
                            : `استعد! تاريخياً يرتفع سعر هذا الغرض في شهر ${MONTHS[alert.month]}. ننصح بالشراء المسبق إذا أمكن.`
                          }
                        </p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              )}

              {/* Bento Grid Layout */}
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
                
                {/* Main Stats Card */}
                <div className="md:col-span-2 lg:col-span-2 bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col justify-between relative overflow-hidden group">
                  <div className="absolute -right-10 -top-10 w-40 h-40 bg-indigo-50 dark:bg-indigo-900/20 rounded-full opacity-50 group-hover:scale-110 transition-transform duration-500"></div>
                  <div className="relative z-10">
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 font-bold mb-4">
                      <Wallet className="w-5 h-5 text-indigo-500" /> الرصيد المتبقي
                    </div>
                    <div className={`text-4xl sm:text-6xl font-black tracking-tighter ${totalRemaining < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`} dir="ltr">
                      {totalRemaining.toLocaleString()}
                    </div>
                    <div className="mt-4 flex items-center gap-2">
                      <span className={`px-2 py-1 rounded-lg text-xs font-bold ${totalRemaining < 0 ? 'bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300' : 'bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'}`}>
                        {totalRemaining < 0 ? 'تجاوزت الميزانية' : 'ضمن الميزانية'}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 text-xs font-medium">مقارنة بالمداخيل الكلية</span>
                    </div>
                  </div>
                </div>

                {/* Income Card */}
                <div className="bg-emerald-500 p-8 rounded-3xl shadow-lg shadow-emerald-100 text-white flex flex-col justify-between group">
                  <div className="flex items-center justify-between mb-4">
                    <TrendingUp className="w-8 h-8 opacity-80" />
                    <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm">
                      <Plus className="w-4 h-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-emerald-100 font-bold text-sm mb-1">إجمالي المداخيل</div>
                    <div className="text-4xl font-black tracking-tighter">{totalIncome.toLocaleString()}</div>
                  </div>
                </div>

                {/* Expenses Card */}
                <div className="bg-rose-500 p-8 rounded-3xl shadow-lg shadow-rose-100 text-white flex flex-col justify-between group">
                  <div className="flex items-center justify-between mb-4">
                    <TrendingDown className="w-8 h-8 opacity-80" />
                    <div className="bg-white/20 p-2 rounded-xl backdrop-blur-sm">
                      <Trash2 className="w-4 h-4" />
                    </div>
                  </div>
                  <div>
                    <div className="text-rose-100 font-bold text-sm mb-1">إجمالي المصروفات</div>
                    <div className="text-4xl font-black tracking-tighter">{totalSpent.toLocaleString()}</div>
                  </div>
                </div>

                {/* Accumulated Savings Card - Wide */}
                <div className="md:col-span-3 lg:col-span-3 bg-slate-900 p-6 sm:p-8 rounded-3xl shadow-xl text-white relative overflow-hidden">
                  <div className="absolute right-0 top-0 w-full h-full opacity-10 pointer-events-none">
                    <Coins className="w-64 h-64 absolute -bottom-20 -right-20 transform rotate-12" />
                  </div>
                  <div className="flex flex-col lg:flex-row items-center justify-between gap-6 sm:gap-8 relative z-10">
                    <div className="space-y-2 text-center lg:text-right">
                      <div className="flex items-center justify-center lg:justify-start gap-2 text-slate-400 font-bold">
                        <PiggyBank className="w-5 h-5 text-emerald-400" /> إجمالي المدخرات المتراكمة
                      </div>
                      <div className="text-4xl sm:text-6xl font-black tracking-tighter text-emerald-400" dir="ltr">
                        {accSavings.toLocaleString()}
                      </div>
                      <p className="text-slate-500 text-xs sm:text-sm font-medium">مجموع كل المداخيل ناقص كل المصروفات المسجلة</p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
                      <div className="bg-white/5 border border-white/10 p-3 sm:p-4 rounded-2xl backdrop-blur-sm text-center min-w-[120px] sm:min-w-[140px]">
                        <div className="text-slate-400 text-[10px] sm:text-xs mb-1">الميزانية الموزعة</div>
                        <div className="text-lg sm:text-xl font-bold">{totalAllocated.toLocaleString()}</div>
                      </div>
                      <div className="bg-white/5 border border-white/10 p-3 sm:p-4 rounded-2xl backdrop-blur-sm text-center min-w-[120px] sm:min-w-[140px]">
                        <div className="text-slate-400 text-[10px] sm:text-xs mb-1">غير الموزع</div>
                        <div className="text-lg sm:text-xl font-bold text-amber-400">{unallocatedIncome.toLocaleString()}</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Savings Goals Card */}
                <div className="md:col-span-1 lg:col-span-1 bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col group">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      <Target className="w-5 h-5 text-indigo-500" /> أهداف الادخار
                    </h3>
                    <button 
                      onClick={() => navigate('/settings')}
                      className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors"
                    >
                      <Plus className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                    </button>
                  </div>
                  <div className="space-y-4 flex-1">
                    {savingsGoals.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center p-4">
                        <Star className="w-8 h-8 text-slate-200 dark:text-slate-700 mb-2" />
                        <p className="text-xs text-slate-400 dark:text-slate-500 font-medium">لا توجد أهداف محددة بعد</p>
                      </div>
                    ) : (
                      savingsGoals.slice(0, 3).map(goal => {
                        const progress = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
                        const Icon = AVAILABLE_ICONS[goal.iconName] || Target;
                        return (
                          <div key={goal.id} className="space-y-2">
                            <div className="flex justify-between items-center text-xs">
                              <div className="flex items-center gap-2">
                                <Icon className="w-3 h-3" style={{ color: goal.color }} />
                                <span className="font-bold text-slate-700 dark:text-slate-300">{goal.title}</span>
                              </div>
                              <span className="font-medium text-slate-400 dark:text-slate-500">{progress.toFixed(0)}%</span>
                            </div>
                            <div className="w-full bg-slate-100 dark:bg-slate-800 h-2 rounded-full overflow-hidden">
                              <motion.div 
                                initial={{ width: 0 }}
                                animate={{ width: `${progress}%` }}
                                className="h-full rounded-full"
                                style={{ backgroundColor: goal.color }}
                              ></motion.div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Categories Grid - Wide */}
                <div className="md:col-span-3 lg:col-span-4 bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-8">
                    <h3 className="text-xl font-black text-slate-900 dark:text-white">المدخرات المتراكمة حسب القسم</h3>
                    <div className="text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">تراكمي</div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                    {categories.map(cat => {
                      const catData = currentMonthData.categories[cat.id] || { allocated: '', transactions: [] };
                      const allocatedThisMonth = Number(catData.allocated) || 0;
                      const spentThisMonth = catData.transactions.reduce((sum, tx) => sum + tx.amount, 0);
                      
                      // Transfers for current month
                      const transfersToThisMonth = (currentMonthData.transfers || []).filter(t => t.toCategoryId === cat.id).reduce((sum, t) => sum + t.amount, 0);
                      const transfersFromThisMonth = (currentMonthData.transfers || []).filter(t => t.fromCategoryId === cat.id).reduce((sum, t) => sum + t.amount, 0);
                      
                      const previousBalance = getPreviousBalance(selectedYear, selectedMonth, cat.id);
                      const catAccSavings = previousBalance + allocatedThisMonth + transfersToThisMonth - transfersFromThisMonth - spentThisMonth;
                      const Icon = AVAILABLE_ICONS[cat.iconName] || Home;

                      return (
                        <motion.div 
                          whileHover={{ y: -4 }}
                          key={cat.id} 
                          className={`flex flex-col p-5 rounded-2xl border transition-all cursor-pointer ${
                            catAccSavings < 0 
                              ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-900/20 hover:bg-rose-50 dark:hover:bg-rose-900/30 hover:shadow-rose-100 dark:hover:shadow-none' 
                              : 'border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 hover:shadow-md dark:hover:shadow-none'
                          }`}
                          onClick={() => navigate(`/${cat.id}`)}
                        >
                          <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-3">
                              <div className="p-2.5 rounded-xl shadow-sm" style={{ backgroundColor: cat.bg, color: cat.color }}>
                                <Icon className="w-5 h-5" />
                              </div>
                              <span className="font-bold text-slate-700 dark:text-slate-200 text-sm">{cat.label}</span>
                            </div>
                            {catAccSavings < 0 && (
                              <AlertTriangle className="w-4 h-4 text-rose-500 animate-pulse" />
                            )}
                          </div>
                          <div className={`text-xl font-black ${catAccSavings < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white'}`} dir="ltr">
                            {catAccSavings.toLocaleString()}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>

                {/* Charts Section - Bento Grid Style */}
                <div className="md:col-span-2 lg:col-span-2 bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-sm border border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-3 mb-8">
                    <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-900/30">
                      <BarChart3 className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                    </div>
                    <h2 className="text-xl font-black text-slate-900 dark:text-white">المصروفات السنوية</h2>
                  </div>
                  <div className="h-72 w-full" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={getChartData()} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', textAlign: 'right', direction: 'rtl', padding: '12px' }}
                          cursor={{ fill: '#f8fafc' }}
                          formatter={(value: number, name: string) => [value.toLocaleString(), name]}
                        />
                        {categories.map((cat) => (
                          <Bar key={cat.id} dataKey={cat.id} name={cat.label} stackId="a" fill={cat.hex} radius={[2, 2, 0, 0]} />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="md:col-span-2 lg:col-span-2 bg-white p-8 rounded-3xl shadow-sm border border-slate-200">
                  <div className="flex items-center gap-3 mb-8">
                    <div className="p-3 rounded-2xl bg-emerald-50">
                      <TrendingUp className="w-6 h-6 text-emerald-600" />
                    </div>
                    <h2 className="text-xl font-black text-slate-900">تطور المدخرات</h2>
                  </div>
                  <div className="h-72 w-full" dir="ltr">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={getTrendChartData()} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fill: '#94a3b8', fontSize: 10, fontWeight: 700 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', textAlign: 'right', direction: 'rtl', padding: '12px' }}
                          cursor={{ stroke: '#f8fafc', strokeWidth: 2 }}
                          formatter={(value: number, name: string) => [value.toLocaleString(), name]}
                        />
                        <Line type="monotone" dataKey="الرصيد المتبقي" stroke="#6366f1" strokeWidth={4} dot={false} activeDot={{ r: 6, strokeWidth: 0 }} />
                        <Line type="monotone" dataKey="المدخرات المتراكمة" stroke="#10b981" strokeWidth={4} dot={false} activeDot={{ r: 6, strokeWidth: 0 }} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

              </div>

              {unallocatedIncome < 0 && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="bg-amber-50 border border-amber-200 text-amber-800 px-6 py-4 rounded-3xl flex items-center gap-4 shadow-sm"
                >
                  <div className="p-2 bg-amber-100 rounded-xl">
                    <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />
                  </div>
                  <p className="font-bold">تنبيه: إجمالي الميزانيات الموزعة ({totalAllocated.toLocaleString()}) يتجاوز إجمالي المداخيل ({totalIncome.toLocaleString()}) لهذا الشهر!</p>
                </motion.div>
              )}
            </motion.div>
          ) : activeTab === 'all-expenses' ? (
            /* ALL EXPENSES TAB */
            <motion.div 
              key="all-expenses"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="max-w-5xl mx-auto space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                <div className="flex items-center gap-4">
                  <div className="p-3 sm:p-4 rounded-2xl bg-rose-50 border border-rose-200">
                    <List className="w-6 h-6 sm:w-8 h-8 text-rose-600" />
                  </div>
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-slate-800">جميع المصروفات</h2>
                    <p className="text-slate-500 text-sm sm:text-base">سجل بجميع المصروفات المسجلة في هذا الشهر</p>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="p-5 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <h3 className="text-lg font-bold text-slate-800">سجل المصروفات</h3>
                  <div className="flex items-center gap-2 flex-1 max-w-md">
                    <div className="relative flex-1">
                      <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        type="text"
                        placeholder="بحث في جميع المصروفات..."
                        value={txSearchQuery}
                        onChange={(e) => setTxSearchQuery(e.target.value)}
                        className="w-full pr-9 pl-3 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-500 transition-all"
                      />
                    </div>
                    <select 
                      value={txSortOrder}
                      onChange={(e) => setTxSortOrder(e.target.value as any)}
                      className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-rose-500 transition-all font-bold text-slate-600"
                    >
                      <option value="date-desc">الأحدث أولاً</option>
                      <option value="date-asc">الأقدم أولاً</option>
                      <option value="amount-desc">الأعلى سعراً</option>
                      <option value="amount-asc">الأقل سعراً</option>
                    </select>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-6 py-4 text-sm font-bold text-slate-600">البيان والقسم</th>
                        <th className="px-6 py-4 text-sm font-bold text-slate-600 w-48">المبلغ والتفاصيل</th>
                        <th className="px-6 py-4 text-sm font-bold text-slate-600 w-24 text-center">إجراء</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const allTxs = categories.flatMap(cat => {
                          const catData = currentMonthData.categories[cat.id] || { transactions: [] };
                          return catData.transactions.map(tx => ({ ...tx, categoryId: cat.id, categoryName: cat.label, categoryIcon: cat.iconName, categoryColor: cat.color, categoryBg: cat.bg }));
                        });

                        const filtered = allTxs.filter(tx => 
                          tx.description.toLowerCase().includes(txSearchQuery.toLowerCase()) ||
                          tx.amount.toString().includes(txSearchQuery) ||
                          tx.categoryName.toLowerCase().includes(txSearchQuery.toLowerCase())
                        );

                        const sorted = [...filtered].sort((a, b) => {
                          if (txSortOrder === 'date-desc') return b.date.localeCompare(a.date);
                          if (txSortOrder === 'date-asc') return a.date.localeCompare(b.date);
                          if (txSortOrder === 'amount-desc') return b.amount - a.amount;
                          if (txSortOrder === 'amount-asc') return a.amount - b.amount;
                          return 0;
                        });

                        if (sorted.length === 0) {
                          return (
                            <tr>
                              <td colSpan={3} className="px-6 py-12 text-center text-slate-500">
                                <div className="flex flex-col items-center justify-center gap-3">
                                  <div className="p-4 bg-slate-100 rounded-full">
                                    <Search className="w-8 h-8 text-slate-400" />
                                  </div>
                                  <p>{txSearchQuery ? 'لم يتم العثور على نتائج للبحث.' : 'لا توجد مصروفات مسجلة بعد في هذا الشهر.'}</p>
                                </div>
                              </td>
                            </tr>
                          );
                        }

                        const grouped = sorted.reduce((acc, tx) => {
                          if (!acc[tx.date]) acc[tx.date] = [];
                          acc[tx.date].push(tx);
                          return acc;
                        }, {} as Record<string, typeof sorted>);

                        const sortedDates = Object.keys(grouped).sort((a, b) => {
                          if (txSortOrder === 'date-asc') return a.localeCompare(b);
                          return b.localeCompare(a);
                        });

                        return sortedDates.map(date => {
                          const dayTxs = grouped[date];
                          if (txSortOrder === 'amount-desc') {
                            dayTxs.sort((a, b) => b.amount - a.amount);
                          } else if (txSortOrder === 'amount-asc') {
                            dayTxs.sort((a, b) => a.amount - b.amount);
                          }

                          return (
                            <React.Fragment key={date}>
                              <tr className="bg-slate-100/80 dark:bg-slate-800/50 border-y border-slate-200 dark:border-slate-800">
                                <td colSpan={3} className="px-6 py-3 text-sm font-bold text-slate-700 dark:text-slate-200">
                                  <div className="flex items-center gap-2">
                                    <Calendar className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                                    {date}
                                  </div>
                                </td>
                              </tr>
                              {dayTxs.map(tx => {
                                const Icon = AVAILABLE_ICONS[tx.categoryIcon] || Home;
                                return (
                                  <tr key={tx.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors">
                                    <td className="px-6 py-4">
                                      <div className="flex items-center gap-4">
                                        <div 
                                          className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 cursor-pointer hover:opacity-80 transition-all shadow-sm"
                                          style={{ backgroundColor: tx.categoryBg, color: tx.categoryColor }}
                                          onClick={() => navigate(`/${tx.categoryId}`)}
                                          title={tx.categoryName}
                                        >
                                          <Icon className="w-6 h-6" />
                                        </div>
                                        <div>
                                          <div className="text-base font-bold text-slate-900 dark:text-white">{tx.description}</div>
                                          <div className="text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">{tx.categoryName}</div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-6 py-4">
                                      <div className="flex flex-col items-end justify-center">
                                        <span className="text-lg font-black text-rose-600 dark:text-rose-400">{tx.amount.toLocaleString()}</span>
                                        {tx.unitPrice && tx.quantity && (
                                          <span className="text-xs text-slate-500 dark:text-slate-300 font-bold mt-1 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md">
                                            {tx.quantity} {tx.unitType} × {tx.unitPrice.toLocaleString()}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                      <div className="flex items-center justify-center gap-2">
                                        <motion.button 
                                          whileHover={{ scale: 1.1 }}
                                          whileTap={{ scale: 0.9 }}
                                          onClick={() => handleDeleteTransaction(tx.id, tx.categoryId)} 
                                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors inline-flex"
                                          title="حذف"
                                        >
                                          <Trash2 className="w-5 h-5" />
                                        </motion.button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </React.Fragment>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          ) : activeTab === 'incomes' ? (
            /* INCOMES TAB */
            <motion.div 
              key="incomes"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="max-w-5xl mx-auto space-y-6"
            >
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-8">
              <div className="p-3 sm:p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800">
                <Banknote className="w-6 h-6 sm:w-8 h-8 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-white">مصادر الدخل</h2>
                <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base">إدارة المداخيل والميزانية المتوفرة لشهر {MONTHS[selectedMonth]}</p>
              </div>
            </div>

            <div className="bg-emerald-600 p-6 sm:p-8 rounded-2xl shadow-sm text-white flex flex-col lg:flex-row items-center justify-between gap-6 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
                <Coins className="w-64 h-64 absolute -top-10 -left-10 transform -rotate-12" />
              </div>
              <div className="relative z-10 text-center lg:text-right">
                <div className="text-emerald-100 font-medium mb-2 text-base sm:text-lg">إجمالي المداخيل لهذا الشهر</div>
                <div className="text-4xl sm:text-5xl font-bold">{totalIncome.toLocaleString()}</div>
              </div>
              <div className="relative z-10 flex flex-col gap-3 w-full lg:w-auto">
                <div className="bg-white/20 px-4 sm:px-6 py-3 sm:py-4 rounded-xl backdrop-blur-sm text-center min-w-[180px] sm:min-w-[200px]">
                  <div className="text-emerald-50 text-xs sm:text-sm mb-1">الميزانية غير الموزعة (هذا الشهر)</div>
                  <div className="text-xl sm:text-2xl font-bold" dir="ltr">{unallocatedIncome.toLocaleString()}</div>
                </div>
                <div className="bg-emerald-800/40 px-4 sm:px-6 py-2 sm:py-3 rounded-xl backdrop-blur-sm text-center min-w-[180px] sm:min-w-[200px]">
                  <div className="text-emerald-100 text-[10px] sm:text-xs mb-1">إجمالي الميزانية غير الموزعة المتراكمة</div>
                  <div className="text-lg sm:text-xl font-bold text-emerald-50" dir="ltr">{accUnallocated.toLocaleString()}</div>
                </div>
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 mt-6">
              <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
                <PlusCircle className="w-5 h-5 text-emerald-500 dark:text-emerald-400" />
                إضافة مصدر دخل جديد
              </h3>

              <div className="mb-4">
                <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">إضافة سريعة:</p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_INCOMES.map(source => (
                    <button
                      key={source}
                      type="button"
                      onClick={() => {
                        setIncSource(source);
                        document.getElementById('incAmountInput')?.focus();
                      }}
                      className="px-3 py-1.5 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 text-slate-600 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-emerald-400 rounded-full transition-colors border border-transparent hover:border-emerald-200 dark:hover:border-emerald-800"
                    >
                      {source}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddIncome} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                  <div className="md:col-span-7">
                    <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">المصدر / البيان</label>
                    <motion.input 
                      whileFocus={{ scale: 1.01 }}
                      type="text" 
                      required 
                      value={incSource} 
                      onChange={e => setIncSource(e.target.value)} 
                      placeholder="مثال: الراتب الأساسي، عمل حر..." 
                      className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-2 focus:ring-emerald-500 outline-none bg-slate-50 dark:bg-slate-800 transition-all dark:text-white" 
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">المبلغ</label>
                    <motion.input 
                      whileFocus={{ scale: 1.01 }}
                      id="incAmountInput"
                      type="number" 
                      min="0" 
                      required 
                      value={incAmount} 
                      onChange={e => setIncAmount(e.target.value)} 
                      placeholder="0" 
                      className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-2 focus:ring-emerald-500 outline-none bg-slate-50 dark:bg-slate-800 transition-all dark:text-white" 
                    />
                  </div>
                  <div className="md:col-span-2">
                    <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-3 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-sm h-[50px]">
                      <Plus className="w-5 h-5" />
                      إضافة
                    </motion.button>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-3 mb-4">
                    <input 
                      type="checkbox" 
                      id="distributeCheck"
                      checked={isDistributing}
                      onChange={e => setIsDistributing(e.target.checked)}
                      className="w-5 h-5 text-emerald-600 rounded focus:ring-emerald-500"
                    />
                    <label htmlFor="distributeCheck" className="text-sm font-bold text-slate-700 dark:text-slate-300 cursor-pointer">توزيع / تكرار هذا الدخل على عدة أشهر</label>
                  </div>

                  <AnimatePresence>
                    {isDistributing && (
                      <motion.div 
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200 mt-2">
                          <div>
                            <label className="block text-xs font-bold text-slate-500 mb-2">من شهر</label>
                            <select 
                              value={distStartMonth}
                              onChange={e => setDistStartMonth(parseInt(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                            >
                              {MONTHS.map((m, i) => (
                                <option key={i} value={i}>{m}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-500 mb-2">إلى شهر</label>
                            <select 
                              value={distEndMonth}
                              onChange={e => setDistEndMonth(parseInt(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                            >
                              {MONTHS.map((m, i) => (
                                <option key={i} value={i}>{m}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-500 mb-2">في عام</label>
                            <select 
                              value={distYear}
                              onChange={e => setDistYear(parseInt(e.target.value))}
                              className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                            >
                              {[distYear - 1, distYear, distYear + 1, distYear + 2].map(y => (
                                <option key={y} value={y}>{y}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="mt-4">
                          <label className="block text-xs font-bold text-slate-500 mb-2">طريقة التوزيع</label>
                          <div className="flex bg-white rounded-lg border border-slate-300 p-1 max-w-xs">
                            <button 
                              type="button"
                              onClick={() => setDistributionType('repeat')}
                              className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${distributionType === 'repeat' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}
                            >
                              تكرار المبلغ
                            </button>
                            <button 
                              type="button"
                              onClick={() => setDistributionType('split')}
                              className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${distributionType === 'split' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-50'}`}
                            >
                              تقسيم المبلغ
                            </button>
                          </div>
                        </div>

                        <p className="text-[10px] text-slate-400 mt-3">
                          {(() => {
                            const start = Math.min(distStartMonth, distEndMonth);
                            const end = Math.max(distStartMonth, distEndMonth);
                            const count = end - start + 1;
                            return distributionType === 'repeat' 
                              ? `سيتم إضافة ${Number(incAmount).toLocaleString()} في كل شهر من ${MONTHS[start]} إلى ${MONTHS[end]} عام ${distYear}.` 
                              : `سيتم تقسيم ${Number(incAmount).toLocaleString()} على ${count} أشهر (بواقع ${(Number(incAmount) / count).toLocaleString()} لكل شهر).`;
                          })()}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </form>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mt-6">
              <div className="p-5 border-b border-slate-200 bg-slate-50/50">
                <h3 className="text-lg font-bold text-slate-800">سجل المداخيل</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600">المصدر</th>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600 w-40">المبلغ</th>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600 w-24 text-center">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {currentMonthData.incomes.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-6 py-12 text-center text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-3">
                            <div className="p-4 bg-slate-100 rounded-full">
                              <Banknote className="w-8 h-8 text-slate-400" />
                            </div>
                            <p>لا توجد مصادر دخل مسجلة بعد في هذا الشهر.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      currentMonthData.incomes.map(inc => (
                        <tr key={inc.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-6 py-4 text-base font-medium text-slate-900">{inc.source}</td>
                          <td className="px-6 py-4 text-base font-bold text-emerald-600">{inc.amount.toLocaleString()}</td>
                          <td className="px-6 py-4 text-center">
                            <motion.button 
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              onClick={() => handleDeleteIncome(inc.id)} 
                              className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors inline-flex"
                              title="حذف"
                            >
                              <Trash2 className="w-5 h-5" />
                            </motion.button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        ) : activeTab === 'comparison' ? (
          /* COMPARISON TAB */
          <motion.div 
            key="comparison"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="max-w-5xl mx-auto space-y-6"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
              <div className="flex items-center gap-4">
                <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800">
                  <ArrowRightLeft className="w-8 h-8 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-slate-800 dark:text-white">مقارنة الفترات</h2>
                  <p className="text-slate-500 dark:text-slate-400">قارن بين المصروفات والمداخيل لفترتين زمنيتين</p>
                </div>
              </div>
              <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
                <button 
                  onClick={() => setComparisonMode('single')}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${comparisonMode === 'single' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                >
                  شهر واحد
                </button>
                <button 
                  onClick={() => setComparisonMode('range')}
                  className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${comparisonMode === 'range' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
                >
                  فترة مخصصة
                </button>
              </div>
            </div>

            {comparisonMode === 'single' ? (
              <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="flex gap-2 items-center">
                  <select 
                    value={compareMonth1} 
                    onChange={e => setCompareMonth1(Number(e.target.value))}
                    className="border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 bg-slate-50 dark:bg-slate-800 outline-none focus:ring-2 focus:ring-amber-500 dark:text-white"
                  >
                    {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
                  </select>
                  <input 
                    type="number" 
                    value={compareYear1} 
                    onChange={e => setCompareYear1(Number(e.target.value))}
                    className="border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 w-24 bg-slate-50 dark:bg-slate-800 outline-none focus:ring-2 focus:ring-amber-500 dark:text-white"
                  />
                </div>
                <div className="text-slate-400 dark:text-slate-500 font-bold">VS</div>
                <div className="flex gap-2 items-center">
                  <select 
                    value={compareMonth2} 
                    onChange={e => setCompareMonth2(Number(e.target.value))}
                    className="border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 bg-slate-50 dark:bg-slate-800 outline-none focus:ring-2 focus:ring-amber-500 dark:text-white"
                  >
                    {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
                  </select>
                  <input 
                    type="number" 
                    value={compareYear2} 
                    onChange={e => setCompareYear2(Number(e.target.value))}
                    className="border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 w-24 bg-slate-50 dark:bg-slate-800 outline-none focus:ring-2 focus:ring-amber-500 dark:text-white"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-4">الفترة الأولى</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">من</label>
                      <div className="flex gap-1">
                        <select value={compareStartMonth1} onChange={e => setCompareStartMonth1(Number(e.target.value))} className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm bg-white dark:bg-slate-800 dark:text-white">
                          {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
                        </select>
                        <input type="number" value={compareStartYear1} onChange={e => setCompareStartYear1(Number(e.target.value))} className="w-20 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm bg-white dark:bg-slate-800 dark:text-white" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">إلى</label>
                      <div className="flex gap-1">
                        <select value={compareEndMonth1} onChange={e => setCompareEndMonth1(Number(e.target.value))} className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm bg-white dark:bg-slate-800 dark:text-white">
                          {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
                        </select>
                        <input type="number" value={compareEndYear1} onChange={e => setCompareEndYear1(Number(e.target.value))} className="w-20 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm bg-white dark:bg-slate-800 dark:text-white" />
                      </div>
                    </div>
                  </div>
                </div>
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
                  <h3 className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-4">الفترة الثانية</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">من</label>
                      <div className="flex gap-1">
                        <select value={compareStartMonth2} onChange={e => setCompareStartMonth2(Number(e.target.value))} className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm bg-white dark:bg-slate-800 dark:text-white">
                          {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
                        </select>
                        <input type="number" value={compareStartYear2} onChange={e => setCompareStartYear2(Number(e.target.value))} className="w-20 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm bg-white dark:bg-slate-800 dark:text-white" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">إلى</label>
                      <div className="flex gap-1">
                        <select value={compareEndMonth2} onChange={e => setCompareEndMonth2(Number(e.target.value))} className="w-full border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm bg-white dark:bg-slate-800 dark:text-white">
                          {MONTHS.map((m, i) => <option key={i} value={i}>{m}</option>)}
                        </select>
                        <input type="number" value={compareEndYear2} onChange={e => setCompareEndYear2(Number(e.target.value))} className="w-20 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-sm bg-white dark:bg-slate-800 dark:text-white" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Comparison Charts and Data */}
            {(() => {
              let income1 = 0, income2 = 0, spent1 = 0, spent2 = 0;
              let chartData: any[] = [];
              let label1 = "", label2 = "";

              if (comparisonMode === 'single') {
                const data1 = getMonthData(compareYear1, compareMonth1);
                const data2 = getMonthData(compareYear2, compareMonth2);
                
                const inc1 = data1.incomes.reduce((sum, inc) => sum + inc.amount, 0);
                const bor1 = (data1.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
                income1 = inc1 + bor1;

                const inc2 = data2.incomes.reduce((sum, inc) => sum + inc.amount, 0);
                const bor2 = (data2.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
                income2 = inc2 + bor2;

                label1 = `${MONTHS[compareMonth1]} ${compareYear1}`;
                label2 = `${MONTHS[compareMonth2]} ${compareYear2}`;

                chartData = categories.map(cat => {
                  let s1 = (data1.categories[cat.id]?.transactions || []).reduce((sum, tx) => sum + tx.amount, 0);
                  s1 += (data1.transfers || []).filter(t => t.fromCategoryId === cat.id && t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

                  let s2 = (data2.categories[cat.id]?.transactions || []).reduce((sum, tx) => sum + tx.amount, 0);
                  s2 += (data2.transfers || []).filter(t => t.fromCategoryId === cat.id && t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);

                  spent1 += s1;
                  spent2 += s2;
                  return {
                    name: cat.label,
                    [label1]: s1,
                    [label2]: s2,
                  };
                });
              } else {
                const res1 = getRangeData(compareStartYear1, compareStartMonth1, compareEndYear1, compareEndMonth1);
                const res2 = getRangeData(compareStartYear2, compareStartMonth2, compareEndYear2, compareEndMonth2);
                income1 = res1.totalIncome;
                income2 = res2.totalIncome;
                spent1 = res1.totalSpent;
                spent2 = res2.totalSpent;
                label1 = "الفترة الأولى";
                label2 = "الفترة الثانية";

                chartData = categories.map(cat => {
                  return {
                    name: cat.label,
                    [label1]: res1.categorySpending[cat.id],
                    [label2]: res2.categorySpending[cat.id],
                  };
                });
              }

              return (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                      <h3 className="text-lg font-bold text-slate-800 mb-4">{label1}</h3>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500">المداخيل:</span>
                          <span className="font-bold text-emerald-600">{income1.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500">المصروفات:</span>
                          <span className="font-bold text-rose-600">{spent1.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center pt-3 border-t border-slate-100">
                          <span className="text-slate-500">الصافي:</span>
                          <span className={`font-bold ${income1 - spent1 >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {(income1 - spent1).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                      <h3 className="text-lg font-bold text-slate-800 mb-4">{label2}</h3>
                      <div className="space-y-3">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500">المداخيل:</span>
                          <span className="font-bold text-emerald-600">{income2.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="text-slate-500">المصروفات:</span>
                          <span className="font-bold text-rose-600">{spent2.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center pt-3 border-t border-slate-100">
                          <span className="text-slate-500">الصافي:</span>
                          <span className={`font-bold ${income2 - spent2 >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {(income2 - spent2).toLocaleString()}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                    <h3 className="text-lg font-bold text-slate-800 mb-6">مقارنة المصروفات حسب الأقسام</h3>
                    <div className="h-96 w-full" dir="ltr">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                          <Tooltip
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', textAlign: 'right', direction: 'rtl' }}
                            cursor={{ fill: '#f8fafc' }}
                            formatter={(value: number, name: string) => [value.toLocaleString(), name]}
                          />
                          <Legend wrapperStyle={{ paddingTop: '20px', fontSize: '14px' }} />
                          <Bar dataKey={label1} fill="#94a3b8" radius={[4, 4, 0, 0]} />
                          <Bar dataKey={label2} fill="#6366f1" radius={[4, 4, 0, 0]} />
                          <Brush dataKey="name" height={30} stroke="#94a3b8" fill="#f8fafc" />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </>
              );
            })()}
          </motion.div>
        ) : activeTab === 'reports' ? (
          /* REPORTS TAB */
          <motion.div 
            key="reports"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="max-w-5xl mx-auto space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
              <div className="flex items-center gap-4">
                <div className="p-3 sm:p-4 rounded-2xl bg-purple-50 border border-purple-200">
                  <FileText className="w-6 h-6 sm:w-8 h-8 text-purple-600" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-800">تقارير مخصصة</h2>
                  <p className="text-slate-500 text-sm sm:text-base">توليد تقارير مفصلة وتصديرها</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">من تاريخ</label>
                  <input 
                    type="date" 
                    value={reportStartDate} 
                    onChange={e => setReportStartDate(e.target.value)} 
                    className="w-full border border-slate-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500 outline-none bg-slate-50" 
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">إلى تاريخ</label>
                  <input 
                    type="date" 
                    value={reportEndDate} 
                    onChange={e => setReportEndDate(e.target.value)} 
                    className="w-full border border-slate-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-purple-500 outline-none bg-slate-50" 
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-3">الأقسام</label>
                <div className="flex flex-wrap gap-3">
                  {categories.map(cat => {
                    const isSelected = reportCategories.includes(cat.id);
                    return (
                      <button
                        key={cat.id}
                        onClick={() => {
                          if (isSelected) {
                            setReportCategories(prev => prev.filter(id => id !== cat.id));
                          } else {
                            setReportCategories(prev => [...prev, cat.id]);
                          }
                        }}
                        className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors border ${
                          isSelected 
                            ? 'bg-purple-100 text-purple-700 border-purple-200' 
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {(() => {
              const reportTxs = generateReport();
              const totalReportSpent = reportTxs.reduce((sum, tx) => sum + tx.amount, 0);

              const trendData = (() => {
                const dataPoints: Record<string, { name: string, spent: number, income: number }> = {};
                
                Object.keys(data).forEach(key => {
                  const [yearStr, monthStr] = key.split('-');
                  const year = parseInt(yearStr);
                  const month = parseInt(monthStr);
                  
                  const monthStart = new Date(year, month, 1).toISOString().split('T')[0];
                  const monthEnd = new Date(year, month + 1, 0).toISOString().split('T')[0];
                  
                  let include = true;
                  if (reportStartDate && monthEnd < reportStartDate) include = false;
                  if (reportEndDate && monthStart > reportEndDate) include = false;
                  
                  if (include) {
                    const monthData = data[key];
                    const spent = Object.values(monthData.categories).reduce((sum, cat) => 
                      sum + cat.transactions.reduce((s, tx) => s + tx.amount, 0), 0
                    );
                    const income = monthData.incomes.reduce((sum, inc) => sum + inc.amount, 0);
                    
                    dataPoints[key] = {
                      name: `${MONTHS[month]} ${year}`,
                      spent,
                      income
                    };
                  }
                });
                
                return Object.values(dataPoints).sort((a, b) => {
                  const [ma, ya] = a.name.split(' ');
                  const [mb, yb] = b.name.split(' ');
                  const ia = MONTHS.indexOf(ma);
                  const ib = MONTHS.indexOf(mb);
                  if (ya !== yb) return parseInt(ya) - parseInt(yb);
                  return ia - ib;
                });
              })();

              const categoryBreakdown = categories
                .filter(cat => reportCategories.includes(cat.id))
                .map(cat => {
                  const total = reportTxs.filter(tx => tx.categoryId === cat.id).reduce((sum, tx) => sum + tx.amount, 0);
                  
                  let totalAllocated = 0;
                  Object.keys(data).forEach(key => {
                    const [yearStr, monthStr] = key.split('-');
                    const year = parseInt(yearStr);
                    const month = parseInt(monthStr);
                    
                    const monthStart = new Date(year, month, 1).toISOString().split('T')[0];
                    const monthEnd = new Date(year, month + 1, 0).toISOString().split('T')[0];
                    
                    let include = true;
                    if (reportStartDate && monthEnd < reportStartDate) include = false;
                    if (reportEndDate && monthStart > reportEndDate) include = false;
                    
                    if (include) {
                      const catData = data[key].categories[cat.id];
                      if (catData && catData.allocated) {
                        totalAllocated += Number(catData.allocated);
                      }
                    }
                  });

                  return {
                    id: cat.id,
                    name: cat.label,
                    value: total,
                    allocated: totalAllocated,
                    warningThreshold1: cat.warningThreshold1 || 80,
                    warningThreshold2: cat.warningThreshold2 || 100,
                    color: cat.hex,
                    bg: cat.bg,
                    textColor: cat.color,
                    iconName: cat.iconName
                  };
                })
                .filter(item => item.value > 0 || item.allocated > 0)
                .sort((a, b) => b.value - a.value);

              return (
                <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-bold text-slate-800 dark:text-white">نتائج التقرير</h3>
                      <p className="text-sm text-slate-500 dark:text-slate-400">إجمالي المصروفات: <span className="font-bold text-rose-600 dark:text-rose-400">{totalReportSpent.toLocaleString()}</span></p>
                    </div>
                    <div className="flex gap-2">
                      <motion.button 
                        whileHover={{ scale: 1.02 }} 
                        whileTap={{ scale: 0.98 }} 
                        onClick={() => window.print()}
                        className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
                      >
                        <Printer className="w-5 h-5" />
                        طباعة
                      </motion.button>
                      <motion.button 
                        whileHover={{ scale: 1.02 }} 
                        whileTap={{ scale: 0.98 }} 
                        onClick={handleExportCSV}
                        disabled={reportTxs.length === 0}
                        className="bg-purple-600 hover:bg-purple-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white px-4 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
                      >
                        <Download className="w-5 h-5" />
                        تصدير CSV
                      </motion.button>
                    </div>
                  </div>

                  {trendData.length > 1 && (
                    <div className="p-6 border-b border-slate-200 dark:border-slate-800">
                      <h4 className="text-md font-bold text-slate-800 dark:text-white mb-6 flex items-center gap-2">
                        <TrendingUp className="w-5 h-5 text-indigo-500" /> اتجاه المصروفات والدخل
                      </h4>
                      <div className="w-full h-80">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={trendData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                            <XAxis dataKey="name" stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} />
                            <YAxis stroke="#94a3b8" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => val.toLocaleString()} />
                            <Tooltip 
                              contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                              formatter={(val: number) => [val.toLocaleString(), '']}
                            />
                            <Legend verticalAlign="top" align="right" iconType="circle" />
                            <Bar dataKey="spent" name="المصروفات" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="income" name="الدخل" fill="#10b981" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  {categoryBreakdown.length > 0 && (
                    <div className="p-6 border-b border-slate-200 dark:border-slate-800">
                      <h4 className="text-md font-bold text-slate-800 dark:text-white mb-6">توزيع المصروفات حسب القسم</h4>
                    <div className="flex flex-col lg:flex-row items-center gap-8">
                      <div className="w-full lg:w-1/2 h-64">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={categoryBreakdown}
                                cx="50%"
                                cy="50%"
                                innerRadius={60}
                                outerRadius={80}
                                paddingAngle={5}
                                dataKey="value"
                              >
                                {categoryBreakdown.map((entry, index) => (
                                  <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                              </Pie>
                              <Tooltip 
                                formatter={(value: number) => value.toLocaleString()}
                                contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                        <div className="w-full lg:w-1/2 space-y-4">
                          {categoryBreakdown.map(cat => {
                            const percentageOfTotal = totalReportSpent > 0 ? (cat.value / totalReportSpent) * 100 : 0;
                            const budgetPercentage = cat.allocated > 0 ? (cat.value / cat.allocated) * 100 : 0;
                            const Icon = AVAILABLE_ICONS[cat.iconName] || Home;
                            
                            let barColor = 'bg-indigo-500';
                            let textColor = 'text-slate-800';
                            if (budgetPercentage >= cat.warningThreshold2) {
                              barColor = 'bg-rose-500';
                              textColor = 'text-rose-600';
                            } else if (budgetPercentage >= cat.warningThreshold1) {
                              barColor = 'bg-amber-500';
                              textColor = 'text-amber-600';
                            }

                            return (
                              <div key={cat.id} className="flex flex-col gap-2">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-lg" style={{ backgroundColor: cat.bg, color: cat.textColor }}>
                                      <Icon className="w-4 h-4" />
                                    </div>
                                    <div>
                                      <p className="font-bold text-slate-700 text-sm">{cat.name}</p>
                                      <p className="text-xs text-slate-500">{percentageOfTotal.toFixed(1)}% من الإجمالي</p>
                                    </div>
                                  </div>
                                  <div className="text-left">
                                    <span className={`font-bold ${textColor}`} dir="ltr">{cat.value.toLocaleString()}</span>
                                    {cat.allocated > 0 && (
                                      <span className="text-xs text-slate-500 block" dir="ltr">/ {cat.allocated.toLocaleString()}</span>
                                    )}
                                  </div>
                                </div>
                                {cat.allocated > 0 && (
                                  <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                                    <div 
                                      className={`h-2 rounded-full transition-all duration-500 ${barColor}`}
                                      style={{ width: `${Math.min(budgetPercentage, 100)}%` }}
                                    ></div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-right">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600 w-32">التاريخ</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600 w-40">القسم</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600">البيان</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600 w-40">المبلغ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reportTxs.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-6 py-12 text-center text-slate-500">
                              <div className="flex flex-col items-center justify-center gap-3">
                                <div className="p-4 bg-slate-100 rounded-full">
                                  <FileText className="w-8 h-8 text-slate-400" />
                                </div>
                                <p>لا توجد مصروفات تطابق معايير البحث.</p>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          reportTxs.map(tx => (
                            <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="px-6 py-4 text-sm text-slate-500 font-medium">{tx.date}</td>
                              <td className="px-6 py-4 text-sm text-slate-700 font-medium">{tx.categoryLabel}</td>
                              <td className="px-6 py-4 text-base font-medium text-slate-900">{tx.description}</td>
                              <td className="px-6 py-4 text-base font-bold text-rose-600">{tx.amount.toLocaleString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}
          </motion.div>
        ) : activeTab === 'analytics' ? (
          /* ANALYTICS TAB */
          <motion.div 
            key="analytics"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="max-w-6xl mx-auto space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
              <div className="flex items-center gap-4">
                <div className="p-3 sm:p-4 rounded-2xl bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800">
                  <TrendingUp className="w-6 h-6 sm:w-8 h-8 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-800 dark:text-white">تحليلات متقدمة</h2>
                  <p className="text-slate-500 dark:text-slate-400 text-sm sm:text-base">استكشف اتجاهات الإنفاق والمقارنات الزمنية</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
              {/* Controls */}
              <div className="lg:col-span-1 space-y-4">
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">نوع التحليل</label>
                    <div className="flex flex-col gap-2">
                      <button 
                        onClick={() => setAnalyticsPeriod('monthly')}
                        className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${analyticsPeriod === 'monthly' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
                      >
                        اتجاهات شهرية
                      </button>
                      <button 
                        onClick={() => setAnalyticsPeriod('yearly')}
                        className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${analyticsPeriod === 'yearly' ? 'bg-indigo-600 text-white shadow-md' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700'}`}
                      >
                        اتجاهات سنوية
                      </button>
                    </div>
                  </div>

                  {analyticsPeriod === 'monthly' && (
                    <div>
                      <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">السنة</label>
                      <input 
                        type="number" 
                        value={analyticsYear} 
                        onChange={e => setAnalyticsYear(Number(e.target.value))}
                        className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 bg-slate-50 dark:bg-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-2">القسم</label>
                    <select 
                      value={analyticsCategory} 
                      onChange={e => setAnalyticsCategory(e.target.value)}
                      className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 bg-slate-50 dark:bg-slate-800 outline-none focus:ring-2 focus:ring-indigo-500 dark:text-white"
                    >
                      <option value="all">جميع الأقسام</option>
                      {categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </div>
                </div>
              </div>

              {/* Charts */}
              <div className="lg:col-span-3 space-y-6">
                {analyticsPeriod === 'monthly' ? (
                  <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-6">
                      {analyticsCategory === 'all' 
                        ? `تحليل المداخيل والمصروفات لعام ${analyticsYear}` 
                        : `اتجاه الإنفاق في قسم ${categories.find(c => c.id === analyticsCategory)?.label} لعام ${analyticsYear}`}
                    </h3>
                    <div className="h-96 w-full" dir="ltr">
                      <ResponsiveContainer width="100%" height="100%">
                        {analyticsCategory === 'all' ? (
                          <BarChart data={getYearlyAnalyticsData(analyticsYear)}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                            <Tooltip
                              contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', textAlign: 'right', direction: 'rtl' }}
                              formatter={(value: number) => [value.toLocaleString(), '']}
                            />
                            <Legend />
                            <Bar dataKey="المداخيل" fill="#10b981" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="المصروفات" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                            <Bar dataKey="الصافي" fill="#6366f1" radius={[4, 4, 0, 0]} />
                          </BarChart>
                        ) : (
                          <LineChart data={getCategoryTrendData(analyticsCategory, analyticsYear)}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                            <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                            <Tooltip
                              contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', textAlign: 'right', direction: 'rtl' }}
                              formatter={(value: number) => [value.toLocaleString(), '']}
                            />
                            <Legend />
                            <Line type="monotone" dataKey="المخصص" stroke="#94a3b8" strokeWidth={2} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                            <Line type="monotone" dataKey="المصروف" stroke="#6366f1" strokeWidth={3} dot={{ r: 5 }} activeDot={{ r: 8 }} />
                          </LineChart>
                        )}
                      </ResponsiveContainer>
                    </div>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-6">تحليل الأداء السنوي (آخر 5 سنوات)</h3>
                    <div className="h-96 w-full" dir="ltr">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={getMultiYearTrendData()}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                          <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                          <Tooltip
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', textAlign: 'right', direction: 'rtl' }}
                            formatter={(value: number) => [value.toLocaleString(), '']}
                          />
                          <Legend />
                          <Bar dataKey="المداخيل" fill="#10b981" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="المصروفات" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                          <Bar dataKey="الصافي" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                )}

                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(() => {
                    const chartData = analyticsPeriod === 'monthly' 
                      ? (analyticsCategory === 'all' ? getYearlyAnalyticsData(analyticsYear) : getCategoryTrendData(analyticsCategory, analyticsYear))
                      : getMultiYearTrendData();
                    
                    let totalIncome = 0;
                    let totalSpent = 0;
                    
                    if (analyticsPeriod === 'monthly' && analyticsCategory === 'all') {
                      chartData.forEach((d: any) => {
                        totalIncome += d['المداخيل'];
                        totalSpent += d['المصروفات'];
                      });
                    } else if (analyticsPeriod === 'yearly') {
                      chartData.forEach((d: any) => {
                        totalIncome += d['المداخيل'];
                        totalSpent += d['المصروفات'];
                      });
                    } else {
                      chartData.forEach((d: any) => {
                        totalSpent += d['المصروف'];
                      });
                    }

                    return (
                      <>
                        {analyticsCategory === 'all' || analyticsPeriod === 'yearly' ? (
                          <>
                            <div className="bg-emerald-50 dark:bg-emerald-900/30 p-4 rounded-2xl border border-emerald-100 dark:border-emerald-800">
                              <p className="text-emerald-600 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider mb-1">إجمالي المداخيل</p>
                              <p className="text-2xl font-black text-emerald-700 dark:text-emerald-300">{totalIncome.toLocaleString()}</p>
                            </div>
                            <div className="bg-rose-50 dark:bg-rose-900/30 p-4 rounded-2xl border border-rose-100 dark:border-rose-800">
                              <p className="text-rose-600 dark:text-rose-400 text-xs font-bold uppercase tracking-wider mb-1">إجمالي المصروفات</p>
                              <p className="text-2xl font-black text-rose-700 dark:text-rose-300">{totalSpent.toLocaleString()}</p>
                            </div>
                            <div className="bg-indigo-50 dark:bg-indigo-900/30 p-4 rounded-2xl border border-indigo-100 dark:border-indigo-800">
                              <p className="text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider mb-1">صافي الوفر</p>
                              <p className="text-2xl font-black text-indigo-700 dark:text-indigo-300">{(totalIncome - totalSpent).toLocaleString()}</p>
                            </div>
                          </>
                        ) : (
                          <div className="col-span-3 bg-indigo-50 dark:bg-indigo-900/30 p-4 rounded-2xl border border-indigo-100 dark:border-indigo-800">
                            <p className="text-indigo-600 dark:text-indigo-400 text-xs font-bold uppercase tracking-wider mb-1">إجمالي المنفق في هذا القسم</p>
                            <p className="text-2xl font-black text-indigo-700 dark:text-indigo-300">{totalSpent.toLocaleString()}</p>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                  {/* Price Tracker Section */}
                  <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 mt-6 overflow-hidden">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
                      <div className="flex items-center gap-3">
                        <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-900/30">
                          <TrendingUp className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-slate-800 dark:text-white">متتبع أسعار السلع</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">مراقبة تغير سعر الوحدة للسلع عبر الزمن</p>
                        </div>
                      </div>
                      <div className="w-full sm:w-80 space-y-2">
                        <div className="relative">
                          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-slate-500" />
                          <input 
                            type="text"
                            placeholder="ابحث عن سلعة..."
                            className="w-full border border-slate-200 dark:border-slate-700 rounded-xl pr-10 pl-4 py-2 text-sm outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 dark:bg-slate-800 dark:text-white"
                            onChange={(e) => {
                              const val = e.target.value.toLowerCase();
                              const options = document.querySelectorAll('.item-option');
                              options.forEach((opt: any) => {
                                if (opt.textContent.toLowerCase().includes(val)) {
                                  opt.style.display = 'block';
                                } else {
                                  opt.style.display = 'none';
                                }
                              });
                            }}
                          />
                        </div>
                        <select 
                          value={priceAnalyticsItem}
                          onChange={e => setPriceAnalyticsItem(e.target.value)}
                          className="w-full border border-slate-300 rounded-xl px-4 py-2 bg-white outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700"
                        >
                          <option value="">اختر سلعة للمتابعة...</option>
                          {getUniqueItemsWithPrices().sort().map(item => (
                            <option key={item} value={item} className="item-option">{item}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {priceAnalyticsItem ? (
                      <div className="space-y-6">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                          {(() => {
                            const trend = getPriceTrendData(priceAnalyticsItem);
                            const prices = trend.map(t => t.unitPrice);
                            const min = Math.min(...prices);
                            const max = Math.max(...prices);
                            const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
                            const last = prices[prices.length - 1];
                            const diffFromAvg = ((last - avg) / avg) * 100;

                            return (
                              <>
                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                  <p className="text-slate-500 text-[10px] font-bold uppercase mb-1">آخر سعر</p>
                                  <p className="text-xl font-black text-indigo-600">{last.toLocaleString()}</p>
                                  <div className={`text-[10px] font-bold mt-1 flex items-center gap-1 ${diffFromAvg > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>
                                    {diffFromAvg > 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                    {Math.abs(diffFromAvg).toFixed(1)}% عن المتوسط
                                  </div>
                                </div>
                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                  <p className="text-slate-500 text-[10px] font-bold uppercase mb-1">متوسط السعر</p>
                                  <p className="text-xl font-black text-slate-700">{avg.toFixed(2)}</p>
                                </div>
                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                  <p className="text-slate-500 text-[10px] font-bold uppercase mb-1">أقل سعر</p>
                                  <p className="text-xl font-black text-emerald-600">{min.toLocaleString()}</p>
                                </div>
                                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                                  <p className="text-slate-500 text-[10px] font-bold uppercase mb-1">أعلى سعر</p>
                                  <p className="text-xl font-black text-rose-600">{max.toLocaleString()}</p>
                                </div>
                              </>
                            );
                          })()}
                        </div>

                        <div className="h-80 w-full bg-slate-50/50 p-4 rounded-3xl border border-slate-100" dir="ltr">
                          <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={getPriceTrendData(priceAnalyticsItem)} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                              <XAxis 
                                dataKey="monthName" 
                                tick={{ fill: '#64748b', fontSize: 10, fontWeight: 600 }} 
                                axisLine={false} 
                                tickLine={false} 
                              />
                              <YAxis 
                                tick={{ fill: '#64748b', fontSize: 10, fontWeight: 600 }} 
                                axisLine={false} 
                                tickLine={false} 
                              />
                              <Tooltip
                                contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 20px 25px -5px rgb(0 0 0 / 0.1)', textAlign: 'right', direction: 'rtl', padding: '12px' }}
                                formatter={(value: number) => [value.toLocaleString(), 'سعر الوحدة']}
                                labelFormatter={(label) => `الفترة: ${label}`}
                              />
                              <Line 
                                type="monotone" 
                                dataKey="unitPrice" 
                                stroke="#6366f1" 
                                strokeWidth={4} 
                                dot={{ r: 6, fill: '#6366f1', strokeWidth: 2, stroke: '#fff' }} 
                                activeDot={{ r: 8, strokeWidth: 0 }} 
                                animationDuration={1000}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    ) : (
                      <div className="py-20 text-center bg-slate-50 rounded-3xl border border-dashed border-slate-200">
                        <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center mx-auto mb-4">
                          <Search className="w-8 h-8 text-slate-300" />
                        </div>
                        <p className="text-slate-500 font-bold">اختر سلعة من القائمة أعلاه لعرض منحنى تغير الأسعار الخاص بها</p>
                        <p className="text-slate-400 text-sm mt-1">يتم عرض السلع التي قمت بتسجيل "سعر الوحدة" لها فقط</p>
                      </div>
                    )}
                  </div>
              </div>
            </div>
          </motion.div>
        ) : activeTab === 'transfers' ? (
          /* TRANSFERS TAB */
          <motion.div 
            key="transfers"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="max-w-5xl mx-auto space-y-6"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
              <div className="flex items-center gap-4">
                <div className="p-4 rounded-2xl bg-amber-500 border border-amber-400 shadow-lg shadow-amber-100">
                  <ArrowRightLeft className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-slate-800">سجل الاستدانة والتحويلات</h2>
                  <p className="text-slate-500">تتبع جميع عمليات النقل والاستدانة لشهر {MONTHS[selectedMonth]}</p>
                </div>
              </div>
              <button 
                onClick={() => setIsTransferOpen(true)}
                className="flex items-center justify-center gap-2 bg-amber-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-amber-700 transition-colors shadow-md"
              >
                <Plus className="w-5 h-5" />
                عملية استدانة جديدة
              </button>
            </div>

            {/* Debt Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              {(() => {
                const totalReceived = (currentMonthData.transfers || []).filter(t => t.fromCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
                const totalSent = (currentMonthData.transfers || []).filter(t => t.toCategoryId === '__EXTERNAL__').reduce((sum, t) => sum + t.amount, 0);
                const netExternalDebt = totalReceived - totalSent;
                
                return (
                  <>
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-center gap-4">
                      <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600">
                        <TrendingUp className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-400 uppercase">إجمالي المستلم (من أشخاص/جهات)</div>
                        <div className="text-xl font-black text-slate-900">{totalReceived.toLocaleString()}</div>
                      </div>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-center gap-4">
                      <div className="p-3 rounded-xl bg-emerald-50 text-emerald-600">
                        <TrendingDown className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-400 uppercase">إجمالي المرسل (إلى أشخاص/جهات)</div>
                        <div className="text-xl font-black text-slate-900">{totalSent.toLocaleString()}</div>
                      </div>
                    </div>
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex items-center gap-4">
                      <div className="p-3 rounded-xl bg-amber-50 text-amber-600">
                        <ArrowRightLeft className="w-6 h-6" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-400 uppercase">صافي التعاملات الخارجية</div>
                        <div className="text-xl font-black text-slate-900">{netExternalDebt.toLocaleString()}</div>
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600 w-32">التاريخ</th>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600">من (المصدر)</th>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600">إلى (المستهدف)</th>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600">البيان</th>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600 w-40">المبلغ</th>
                      <th className="px-6 py-4 text-sm font-bold text-slate-600 w-24 text-center">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(!currentMonthData.transfers || currentMonthData.transfers.length === 0) ? (
                      <tr>
                        <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                          <div className="flex flex-col items-center justify-center gap-3">
                            <div className="p-4 bg-slate-100 rounded-full">
                              <ArrowRightLeft className="w-8 h-8 text-slate-400" />
                            </div>
                            <p>لا توجد عمليات استدانة مسجلة لهذا الشهر.</p>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      currentMonthData.transfers.map(t => {
                        const fromCat = categories.find(c => c.id === t.fromCategoryId);
                        const toCat = categories.find(c => c.id === t.toCategoryId);
                        const fromLabel = t.fromCategoryId === '__EXTERNAL__' ? t.fromExternalName : (fromCat?.label || 'محذوف');
                        const toLabel = t.toCategoryId === '__EXTERNAL__' ? t.toExternalName : (toCat?.label || 'محذوف');
                        const fromColor = t.fromCategoryId === '__EXTERNAL__' ? '#94a3b8' : fromCat?.color;
                        const toColor = t.toCategoryId === '__EXTERNAL__' ? '#94a3b8' : toCat?.color;

                        return (
                          <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="px-6 py-4 text-sm text-slate-500 font-medium">{t.date}</td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: fromColor }}></div>
                                <span className="text-sm font-bold text-slate-700">{fromLabel}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: toColor }}></div>
                                <span className="text-sm font-bold text-slate-700">{toLabel}</span>
                              </div>
                            </td>
                            <td className="px-6 py-4 text-sm text-slate-600">{t.description || '-'}</td>
                            <td className="px-6 py-4 text-base font-bold text-amber-600">{t.amount.toLocaleString()}</td>
                            <td className="px-6 py-4 text-center">
                              <div className="flex items-center justify-center gap-2">
                                <button 
                                  onClick={() => {
                                    setEditingTransferId(t.id);
                                    setTransferSource(t.fromCategoryId);
                                    setTransferDest(t.toCategoryId);
                                    setTransferSourceName(t.fromExternalName || '');
                                    setTransferDestName(t.toExternalName || '');
                                    setTransferAmount(t.amount.toString());
                                    setTransferDesc(t.description);
                                    setIsTransferOpen(true);
                                  }}
                                  className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors"
                                >
                                  <Edit2 className="w-5 h-5" />
                                </button>
                                <button 
                                  onClick={() => {
                                    setConfirmModal({
                                      isOpen: true,
                                      title: 'حذف العملية',
                                      message: 'هل أنت متأكد من حذف هذه العملية؟',
                                      type: 'danger',
                                      onConfirm: () => {
                                        const key = `${selectedYear}-${selectedMonth}`;
                                        setData(prev => {
                                          const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
                                          return {
                                            ...prev,
                                            [key]: {
                                              ...monthData,
                                              transfers: (monthData.transfers || []).filter(tr => tr.id !== t.id)
                                            }
                                          };
                                        });
                                        setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                      }
                                    });
                                  }}
                                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Debt Management Section */}
            <div className="mt-12 space-y-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-slate-800 text-white shadow-lg">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-800">إدارة الديون الخارجية (الأشخاص)</h3>
                  <p className="text-slate-500 text-sm">ملخص الديون المستحقة والمدفوعة لكل شخص عبر جميع الأشهر</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {(() => {
                  const debtMap: Record<string, { borrowed: number, repaid: number }> = {};
                  
                  Object.values(data).forEach(monthData => {
                    (monthData.transfers || []).forEach(t => {
                      if (t.fromCategoryId === '__EXTERNAL__' && t.fromExternalName) {
                        const name = t.fromExternalName;
                        if (!debtMap[name]) debtMap[name] = { borrowed: 0, repaid: 0 };
                        debtMap[name].borrowed += t.amount;
                      }
                      if (t.toCategoryId === '__EXTERNAL__' && t.toExternalName) {
                        const name = t.toExternalName;
                        if (!debtMap[name]) debtMap[name] = { borrowed: 0, repaid: 0 };
                        debtMap[name].repaid += t.amount;
                      }
                    });
                  });

                  const debtList = Object.entries(debtMap).map(([name, stats]) => ({
                    name,
                    ...stats,
                    net: stats.borrowed - stats.repaid
                  })).filter(d => d.borrowed > 0 || d.repaid > 0);

                  if (debtList.length === 0) {
                    return (
                      <div className="col-span-full py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                        <p className="text-slate-400 font-medium">لا توجد ديون خارجية مسجلة حالياً.</p>
                      </div>
                    );
                  }

                  return debtList.map(debt => (
                    <motion.div 
                      key={debt.name}
                      whileHover={{ y: -4 }}
                      className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 space-y-4"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold">
                            {debt.name.charAt(0)}
                          </div>
                          <span className="font-bold text-slate-800">{debt.name}</span>
                        </div>
                        <div className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${debt.net > 0 ? 'bg-rose-50 text-rose-600' : debt.net < 0 ? 'bg-indigo-50 text-indigo-600' : 'bg-emerald-50 text-emerald-600'}`}>
                          {debt.net > 0 ? 'عليك دين' : debt.net < 0 ? 'لك دين' : 'تم السداد'}
                        </div>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-50">
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase mb-1">إجمالي المستلم منه</div>
                          <div className="text-sm font-bold text-slate-700">{debt.borrowed.toLocaleString()}</div>
                        </div>
                        <div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase mb-1">إجمالي المرسل إليه</div>
                          <div className="text-sm font-bold text-slate-700">{debt.repaid.toLocaleString()}</div>
                        </div>
                      </div>

                      <div className={`p-3 rounded-xl flex items-center justify-between ${debt.net > 0 ? 'bg-rose-50 text-rose-700' : debt.net < 0 ? 'bg-indigo-50 text-indigo-700' : 'bg-emerald-50 text-emerald-700'}`}>
                        <span className="text-xs font-bold">{debt.net > 0 ? 'المبلغ المطلوب سداده:' : debt.net < 0 ? 'المبلغ المطلوب استرجاعه:' : 'الرصيد مصفر'}</span>
                        <span className="text-lg font-black">{Math.abs(debt.net).toLocaleString()}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {debt.net > 0 && (
                          <button 
                            onClick={() => {
                              setTransferSource('');
                              setTransferDest('__EXTERNAL__');
                              setTransferDestName(debt.name);
                              setTransferAmount(Math.abs(debt.net).toString());
                              setTransferDesc(`تسديد دين لـ ${debt.name}`);
                              setIsTransferOpen(true);
                            }}
                            className="col-span-2 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-xs hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2"
                          >
                            <TrendingDown className="w-4 h-4" />
                            تسديد الدين
                          </button>
                        )}
                        {debt.net < 0 && (
                          <button 
                            onClick={() => {
                              setTransferSource('__EXTERNAL__');
                              setTransferSourceName(debt.name);
                              setTransferDest('');
                              setTransferAmount(Math.abs(debt.net).toString());
                              setTransferDesc(`استرجاع دين من ${debt.name}`);
                              setIsTransferOpen(true);
                            }}
                            className="col-span-2 py-2.5 bg-indigo-600 text-white rounded-xl font-bold text-xs hover:bg-indigo-700 transition-colors flex items-center justify-center gap-2"
                          >
                            <TrendingUp className="w-4 h-4" />
                            استلام الدين
                          </button>
                        )}
                        <button 
                          onClick={() => {
                            setTransferSource('__EXTERNAL__');
                            setTransferSourceName(debt.name);
                            setTransferDest('');
                            setTransferAmount('');
                            setTransferDesc(`استدانة من ${debt.name}`);
                            setIsTransferOpen(true);
                          }}
                          className="py-2.5 bg-slate-100 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-200 transition-colors flex items-center justify-center gap-2"
                        >
                          <ArrowRightLeft className="w-4 h-4" />
                          استدانة منه
                        </button>
                        <button 
                          onClick={() => {
                            setTransferSource('');
                            setTransferDest('__EXTERNAL__');
                            setTransferDestName(debt.name);
                            setTransferAmount('');
                            setTransferDesc(`إقراض لـ ${debt.name}`);
                            setIsTransferOpen(true);
                          }}
                          className="py-2.5 bg-slate-100 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-200 transition-colors flex items-center justify-center gap-2"
                        >
                          <ArrowRightLeft className="w-4 h-4" />
                          إقراضه
                        </button>
                      </div>
                    </motion.div>
                  ));
                })()}
              </div>
            </div>
          </motion.div>
        ) : activeTab === 'settings' ? (
          /* SETTINGS TAB */
          <motion.div 
            key="settings"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="max-w-5xl mx-auto space-y-6"
          >
            <div className="flex items-center gap-4 mb-8">
              <div className="p-4 rounded-2xl bg-slate-800 border border-slate-700">
                <Settings className="w-8 h-8 text-white" />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-slate-800">الإعدادات</h2>
                <p className="text-slate-500">تخصيص أيقونات وألوان الأقسام والنسخ الاحتياطي</p>
              </div>
            </div>

            {/* General Settings */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 rounded-xl bg-slate-100">
                  <Settings className="w-6 h-6 text-slate-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">إعدادات عامة</h3>
                  <p className="text-sm text-slate-500">تخصيص مظهر التطبيق وإدارة البيانات</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-slate-200 p-5 rounded-xl flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-slate-800">الوضع الليلي</h4>
                    <p className="text-sm text-slate-500">تغيير مظهر التطبيق للوضع المظلم</p>
                  </div>
                  <button 
                    onClick={() => setDarkMode(!darkMode)}
                    className={`p-3 rounded-xl transition-all ${darkMode ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}
                  >
                    {darkMode ? <Moon className="w-6 h-6" /> : <Sun className="w-6 h-6" />}
                  </button>
                </div>

                <div className="border border-slate-200 p-5 rounded-xl flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-rose-600">مسح جميع البيانات</h4>
                    <p className="text-sm text-slate-500">حذف جميع المعاملات والإعدادات نهائياً</p>
                  </div>
                  <button 
                    onClick={() => {
                      setConfirmModal({
                        isOpen: true,
                        title: 'مسح جميع البيانات',
                        message: 'تحذير: سيتم حذف جميع البيانات المسجلة نهائياً ولا يمكن التراجع عن هذه الخطوة. هل أنت متأكد؟',
                        type: 'danger',
                        onConfirm: () => {
                          localStorage.clear();
                          window.location.reload();
                        }
                      });
                    }}
                    className="p-3 bg-rose-50 text-rose-600 rounded-xl hover:bg-rose-100 transition-all"
                  >
                    <Trash2 className="w-6 h-6" />
                  </button>
                </div>
              </div>
            </div>

            {/* Cloud Backup Section */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 rounded-xl bg-blue-50">
                  <Cloud className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">النسخ الاحتياطي السحابي</h3>
                  <p className="text-sm text-slate-500">حفظ بياناتك بأمان في السحابة واستعادتها في أي وقت</p>
                </div>
              </div>

              {!isFirebaseEnabled ? (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 text-center">
                  <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
                  <p className="text-amber-800 font-bold mb-2">الخدمات السحابية غير متوفرة</p>
                  <p className="text-amber-700 text-sm">لم يتم تكوين Firebase بشكل صحيح. يمكنك استخدام ميزة النسخ الاحتياطي المحلي أدناه بدلاً من ذلك.</p>
                </div>
              ) : !user ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center">
                  <p className="text-slate-600 mb-4">قم بتسجيل الدخول باستخدام حساب جوجل لتفعيل النسخ الاحتياطي السحابي.</p>
                  <button 
                    onClick={handleLogin}
                    className="inline-flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-6 py-3 rounded-xl font-bold hover:bg-slate-50 transition-colors shadow-sm"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                    </svg>
                    تسجيل الدخول باستخدام جوجل
                  </button>
                </div>
              ) : (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                    <div className="flex items-center gap-3">
                      <img src={user.photoURL || ''} alt="User" className="w-10 h-10 rounded-full border border-slate-200" />
                      <div>
                        <p className="font-bold text-slate-800">{user.displayName}</p>
                        <p className="text-xs text-slate-500">{user.email}</p>
                      </div>
                    </div>
                    <button 
                      onClick={handleLogout}
                      className="text-sm text-slate-500 hover:text-rose-600 transition-colors font-medium"
                    >
                      تسجيل الخروج
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="border border-slate-200 p-5 rounded-xl">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="font-bold text-slate-800">النسخ الاحتياطي التلقائي</h4>
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input 
                            type="checkbox" 
                            className="sr-only peer"
                            checked={autoBackupEnabled}
                            onChange={(e) => setAutoBackupEnabled(e.target.checked)}
                          />
                          <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                        </label>
                      </div>
                      <p className="text-sm text-slate-500 mb-4">
                        يتم حفظ بياناتك تلقائياً في السحابة عند إجراء أي تغيير.
                      </p>
                      <div className="flex flex-col gap-2">
                        {lastBackupTime && (
                          <p className="text-xs text-emerald-600 font-medium bg-emerald-50 inline-block px-2 py-1 rounded w-fit">
                            آخر نسخة: {lastBackupTime}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-400">
                          حالة المزامنة: {isBackingUp ? 'جاري الحفظ...' : 'متصل'}
                        </p>
                      </div>
                    </div>

                    <div className="border border-slate-200 p-5 rounded-xl flex flex-col justify-center gap-3">
                      <button 
                        onClick={() => backupData(true)}
                        disabled={isBackingUp}
                        className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white px-4 py-2.5 rounded-lg font-bold hover:bg-blue-700 transition-colors disabled:opacity-50"
                      >
                        {isBackingUp ? (
                          <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        ) : (
                          <RefreshCw className="w-5 h-5" />
                        )}
                        نسخ احتياطي الآن
                      </button>
                      <button 
                        onClick={() => {
                          setConfirmModal({
                            isOpen: true,
                            title: 'استعادة البيانات',
                            message: 'تحذير: استعادة البيانات ستؤدي إلى استبدال جميع البيانات الحالية. هل أنت متأكد؟',
                            type: 'warning',
                            onConfirm: () => {
                              restoreData();
                              setConfirmModal(prev => ({ ...prev, isOpen: false }));
                            }
                          });
                        }}
                        disabled={isRestoring}
                        className="w-full flex items-center justify-center gap-2 bg-white border border-slate-300 text-slate-700 px-4 py-2.5 rounded-lg font-bold hover:bg-slate-50 transition-colors disabled:opacity-50"
                      >
                        {isRestoring ? (
                          <span className="w-5 h-5 border-2 border-slate-400 border-t-transparent rounded-full animate-spin"></span>
                        ) : (
                          <Download className="w-5 h-5" />
                        )}
                        استعادة البيانات
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Local Data Management Section */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center gap-3 mb-6">
                <div className="p-3 rounded-xl bg-indigo-50">
                  <Database className="w-6 h-6 text-indigo-600" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-800">إدارة البيانات المحلية</h3>
                  <p className="text-sm text-slate-500">تصدير واستيراد بياناتك كملف JSON (يعمل بدون إنترنت)</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-slate-200 p-5 rounded-xl flex flex-col justify-between gap-4">
                  <div>
                    <h4 className="font-bold text-slate-800 mb-2">تصدير البيانات</h4>
                    <p className="text-sm text-slate-500">قم بتحميل نسخة من بياناتك الحالية كملف على جهازك.</p>
                  </div>
                  <button 
                    onClick={handleExportData}
                    className="w-full flex items-center justify-center gap-2 bg-slate-800 text-white px-4 py-2.5 rounded-lg font-bold hover:bg-black transition-colors"
                  >
                    <Download className="w-5 h-5" />
                    تصدير ملف JSON
                  </button>
                </div>

                <div className="border border-slate-200 p-5 rounded-xl flex flex-col justify-between gap-4">
                  <div>
                    <h4 className="font-bold text-slate-800 mb-2">استيراد البيانات</h4>
                    <p className="text-sm text-slate-500">رفع ملف بيانات تم تصديره مسبقاً لاستعادة بياناتك.</p>
                  </div>
                  <div className="relative">
                    <input 
                      type="file" 
                      accept=".json"
                      onChange={handleImportData}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                    <button 
                      className="w-full flex items-center justify-center gap-2 bg-white border border-slate-300 text-slate-700 px-4 py-2.5 rounded-lg font-bold hover:bg-slate-50 transition-colors"
                    >
                      <Upload className="w-5 h-5" />
                      استيراد ملف JSON
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <Target className="w-5 h-5 text-indigo-500" /> أهداف الادخار
                </h3>
                <button 
                  onClick={() => {
                    const title = prompt('أدخل اسم الهدف:');
                    const target = Number(prompt('أدخل المبلغ المستهدف:'));
                    if (title && target > 0) {
                      handleAddSavingsGoal({
                        title,
                        targetAmount: target,
                        currentAmount: 0,
                        iconName: 'Target',
                        color: '#6366f1'
                      });
                    }
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  إضافة هدف جديد
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {savingsGoals.length === 0 ? (
                  <div className="col-span-full py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                    <Star className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-500 font-medium">لم تقم بإضافة أي أهداف ادخار بعد.</p>
                  </div>
                ) : (
                  savingsGoals.map(goal => {
                    const progress = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
                    const Icon = AVAILABLE_ICONS[goal.iconName] || Target;
                    return (
                      <div key={goal.id} className="p-5 rounded-2xl border border-slate-100 bg-slate-50 space-y-4">
                        <div className="flex justify-between items-start">
                          <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl shadow-sm" style={{ backgroundColor: `${goal.color}20`, color: goal.color }}>
                              <Icon className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="font-bold text-slate-800">{goal.title}</h4>
                              <p className="text-xs text-slate-400 font-medium">المستهدف: {goal.targetAmount.toLocaleString()}</p>
                            </div>
                          </div>
                          <button 
                            onClick={() => handleDeleteSavingsGoal(goal.id)}
                            className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        
                        <div className="space-y-2">
                          <div className="flex justify-between text-xs font-bold text-slate-500">
                            <span>التقدم: {progress.toFixed(1)}%</span>
                            <span>{goal.currentAmount.toLocaleString()} / {goal.targetAmount.toLocaleString()}</span>
                          </div>
                          <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${progress}%` }}
                              className="h-full rounded-full"
                              style={{ backgroundColor: goal.color }}
                            ></motion.div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <input 
                            type="number" 
                            placeholder="تحديث المبلغ الحالي..."
                            className="flex-1 px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                            onBlur={(e) => handleUpdateSavingsGoal(goal.id, Number(e.target.value))}
                            defaultValue={goal.currentAmount}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-bold text-slate-800">تخصيص الأقسام</h3>
                {!isAddingCategory ? (
                  <button
                    onClick={() => setIsAddingCategory(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-800 text-white rounded-xl font-bold hover:bg-black transition-colors shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    إضافة ظرف جديد
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <input 
                      autoFocus
                      type="text"
                      value={newCategoryLabel}
                      onChange={e => setNewCategoryLabel(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
                      placeholder="اسم الظرف الجديد..."
                      className="px-4 py-2 border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50"
                    />
                    <button
                      onClick={handleAddCategory}
                      className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors"
                    >
                      حفظ
                    </button>
                    <button
                      onClick={() => {
                        setIsAddingCategory(false);
                        setNewCategoryLabel('');
                      }}
                      className="px-4 py-2 bg-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-300 transition-colors"
                    >
                      إلغاء
                    </button>
                  </div>
                )}
              </div>
              <div className="space-y-6">
                {categories.map(cat => {
                  const CurrentIcon = AVAILABLE_ICONS[cat.iconName] || Home;
                  return (
                    <div key={cat.id} className="flex flex-col gap-4 p-4 rounded-xl border border-slate-100 bg-slate-50 relative group/cat">
                      <button 
                        onClick={() => handleDeleteCategory(cat.id)}
                        className="absolute top-4 left-4 p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg opacity-0 group-hover/cat:opacity-100 transition-all"
                        title="حذف الظرف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                        <div className="flex items-center gap-4 min-w-[200px]">
                          <div className="p-3 rounded-xl" style={{ backgroundColor: cat.bg, color: cat.color }}>
                            <CurrentIcon className="w-6 h-6" />
                          </div>
                          <span className="font-bold text-slate-700">{cat.label}</span>
                        </div>
                        <div className="flex items-center gap-4 border-r border-slate-200 pr-4 mr-4">
                          <label className="flex flex-col items-center gap-1 text-xs text-slate-500">
                            <span>اللون</span>
                            <input 
                              type="color" 
                              value={cat.color}
                              onChange={(e) => {
                                const newColor = e.target.value;
                                setCategories(prev => prev.map(c => 
                                  c.id === cat.id ? { ...c, color: newColor, hex: newColor } : c
                                ));
                              }}
                              className="w-8 h-8 rounded cursor-pointer border-0 p-0"
                            />
                          </label>
                          <label className="flex flex-col items-center gap-1 text-xs text-slate-500">
                            <span>الخلفية</span>
                            <input 
                              type="color" 
                              value={cat.bg}
                              onChange={(e) => {
                                const newBg = e.target.value;
                                setCategories(prev => prev.map(c => 
                                  c.id === cat.id ? { ...c, bg: newBg } : c
                                ));
                              }}
                              className="w-8 h-8 rounded cursor-pointer border-0 p-0"
                            />
                          </label>
                        </div>
                        <div className="flex-1 flex flex-wrap gap-2">
                          {Object.keys(AVAILABLE_ICONS).map(iconKey => {
                            const IconOption = AVAILABLE_ICONS[iconKey];
                            const isSelected = cat.iconName === iconKey;
                            return (
                              <button
                                key={iconKey}
                                onClick={() => {
                                  setCategories(prev => prev.map(c => 
                                    c.id === cat.id ? { ...c, iconName: iconKey } : c
                                  ));
                                }}
                                className={`p-2 rounded-lg transition-all ${
                                  isSelected 
                                    ? `ring-2 ring-offset-2` 
                                    : 'text-slate-400 hover:bg-slate-200 hover:text-slate-600'
                                }`}
                                style={isSelected ? { backgroundColor: cat.bg, color: cat.color, '--tw-ring-color': cat.color } as any : {}}
                                title={iconKey}
                              >
                                <IconOption className="w-5 h-5" />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      
                      <div className="border-t border-slate-200 pt-4 mt-2">
                        <p className="text-sm font-bold text-slate-700 mb-3">تنبيهات الميزانية (النسبة المئوية):</p>
                        <div className="flex flex-wrap gap-4">
                          <label className="flex items-center gap-2 text-sm text-slate-600">
                            <span>التنبيه الأول (أصفر):</span>
                            <input 
                              type="number" 
                              min="1" max="100"
                              value={cat.warningThreshold1 ?? 80}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setCategories(prev => prev.map(c => 
                                  c.id === cat.id ? { ...c, warningThreshold1: val } : c
                                ));
                              }}
                              className="w-16 px-2 py-1 border border-slate-300 rounded-lg text-center"
                            />
                            <span>%</span>
                          </label>
                          <label className="flex items-center gap-2 text-sm text-slate-600">
                            <span>التنبيه الثاني (أحمر):</span>
                            <input 
                              type="number" 
                              min="1" max="200"
                              value={cat.warningThreshold2 ?? 100}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setCategories(prev => prev.map(c => 
                                  c.id === cat.id ? { ...c, warningThreshold2: val } : c
                                ));
                              }}
                              className="w-16 px-2 py-1 border border-slate-300 rounded-lg text-center"
                            />
                            <span>%</span>
                          </label>
                        </div>
                      </div>
                      
                      <div className="border-t border-slate-200 pt-4 mt-2">
                        <p className="text-sm font-bold text-slate-700 mb-3">الإضافات السريعة (تظهر عند إضافة معاملة جديدة):</p>
                        <div className="flex flex-wrap gap-2">
                          {cat.quickExpenses?.map((expense, idx) => (
                            <div key={idx} className="flex items-center gap-1 bg-white border border-slate-200 rounded-full px-3 py-1">
                              <span className="text-sm text-slate-600">{expense}</span>
                              <button 
                                onClick={() => {
                                  setCategories(prev => prev.map(c => 
                                    c.id === cat.id ? { ...c, quickExpenses: c.quickExpenses?.filter((_, i) => i !== idx) } : c
                                  ));
                                }}
                                className="text-slate-400 hover:text-red-500 mr-1"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            onClick={() => {
                              const newExpense = prompt('أدخل اسم الإضافة السريعة:');
                              if (newExpense?.trim()) {
                                setCategories(prev => prev.map(c => 
                                  c.id === cat.id ? { ...c, quickExpenses: [...(c.quickExpenses || []), newExpense.trim()] } : c
                                ));
                              }
                            }}
                            className="flex items-center gap-1 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-full px-3 py-1 text-sm transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            إضافة
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.div>
        ) : (
          /* CATEGORY TAB */
          (() => {
            const activeCat = categories.find(c => c.id === activeTab);
            
            if (!activeCat) {
              return (
                <div className="flex flex-col items-center justify-center py-20 text-slate-500">
                  <div className="p-6 bg-slate-100 rounded-full mb-4">
                    <Search className="w-12 h-12 text-slate-400" />
                  </div>
                  <h2 className="text-2xl font-bold text-slate-800 mb-2">القسم غير موجود</h2>
                  <p className="mb-6">عذراً، لم نتمكن من العثور على القسم الذي تبحث عنه.</p>
                  <button 
                    onClick={() => navigate('/overview')}
                    className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-indigo-700 transition-all shadow-md"
                  >
                    العودة للرئيسية
                  </button>
                </div>
              );
            }

            const catData = currentMonthData.categories[activeTab] || { allocated: '', transactions: [] };
            const transactionsSpent = catData.transactions.reduce((sum, tx) => sum + tx.amount, 0);
            const allocatedThisMonth = Number(catData.allocated) || 0;
            
            // Transfers for current month
            const transfersToThisMonth = (currentMonthData.transfers || []).filter(t => t.toCategoryId === activeTab).reduce((sum, t) => sum + t.amount, 0);
            const transfersFromThisMonth = (currentMonthData.transfers || []).filter(t => t.fromCategoryId === activeTab).reduce((sum, t) => sum + t.amount, 0);
            
            // For the UI, we'll consider all money leaving the category (transactions + all transfers out) as "Spent"
            const spentThisMonth = transactionsSpent + transfersFromThisMonth;
            
            const previousBalance = getPreviousBalance(selectedYear, selectedMonth, activeTab);
            // Total available is what we started with + what we added this month
            const totalAvailable = previousBalance + allocatedThisMonth + transfersToThisMonth;
            const currentBalance = totalAvailable - spentThisMonth;
            
            const percentage = totalAvailable > 0 ? Math.min((spentThisMonth / totalAvailable) * 100, 100) : (spentThisMonth > 0 ? 100 : 0);
            const actualPercentage = totalAvailable > 0 ? (spentThisMonth / totalAvailable) * 100 : (spentThisMonth > 0 ? 100 : 0);
            const isOverBudget = spentThisMonth > totalAvailable;
            
            const t1 = activeCat.warningThreshold1 ?? 80;
            const t2 = activeCat.warningThreshold2 ?? 100;

            return (
              <motion.div 
                key={activeTab}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="max-w-5xl mx-auto space-y-6"
              >
                {/* Notifications */}
                {totalAvailable > 0 && actualPercentage >= t1 && actualPercentage < t2 && (
                  <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl flex items-center gap-3 shadow-sm">
                    <AlertTriangle className="w-6 h-6 text-amber-500 shrink-0" />
                    <p className="font-medium">تنبيه: لقد استهلكت {actualPercentage.toFixed(1)}% من الرصيد المتوفر لهذا القسم. اقتربت من تجاوز الحد ({t1}%)!</p>
                  </div>
                )}
                {totalAvailable > 0 && actualPercentage >= t2 && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl flex items-center gap-3 shadow-sm">
                    <AlertOctagon className="w-6 h-6 text-rose-500 shrink-0" />
                    <p className="font-medium">تحذير: لقد تجاوزت أو وصلت إلى الحد الأقصى ({t2}%) للرصيد المتوفر لهذا القسم!</p>
                  </div>
                )}

                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                  <div className="flex items-center gap-4">
                    <div className="p-4 rounded-2xl border" style={{ backgroundColor: activeCat.bg, borderColor: activeCat.color }}>
                      {(() => {
                        const ActiveIcon = AVAILABLE_ICONS[activeCat.iconName] || Home;
                        return <ActiveIcon className="w-8 h-8" style={{ color: activeCat.color }} />;
                      })()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-2xl font-bold text-slate-800 dark:text-white">{activeCat.label}</h2>
                        {isOverBudget && (
                          <AlertTriangle className="w-6 h-6 text-rose-500 animate-pulse" />
                        )}
                      </div>
                      <p className="text-slate-500 dark:text-slate-400">إدارة ميزانية ومصاريف {activeCat.label} لشهر {MONTHS[selectedMonth]}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => {
                        setTransferSource(activeTab);
                        setIsTransferOpen(true);
                      }}
                      className="flex items-center gap-2 px-4 py-2.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-xl font-bold hover:bg-amber-100 transition-colors shadow-sm"
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                      استدانة من هذا الظرف
                    </button>
                    <button
                      onClick={() => {
                        setTransferDest(activeTab);
                        setIsTransferOpen(true);
                      }}
                      className="flex items-center gap-2 px-4 py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl font-bold hover:bg-emerald-100 transition-colors shadow-sm"
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                      استدانة لهذا الظرف
                    </button>
                  </div>
                </div>

                {/* Budget Input & Stats */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 lg:col-span-4 flex flex-col justify-center">
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-3">مخصص هذا الشهر</label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
                          <Wallet className="h-5 w-5 text-slate-400" />
                        </div>
                        <motion.input
                          whileFocus={{ scale: 1.01 }}
                          type="number"
                          min="0"
                          value={catData.allocated}
                          onChange={(e) => handleUpdateAllocated(e.target.value)}
                          className="block w-full pr-10 border border-slate-300 dark:border-slate-700 rounded-xl py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 sm:text-lg font-bold bg-slate-50 dark:bg-slate-800 outline-none transition-all dark:text-white"
                          placeholder="0"
                        />
                      </div>
                      <button
                        onClick={() => {
                          setBulkFillCat(activeTab);
                          setIsBulkFillOpen(true);
                        }}
                        className="p-3 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-800 rounded-xl hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
                        title="ملأ سريع لعدة أشهر"
                      >
                        <Calendar className="w-6 h-6" />
                      </button>
                    </div>
                    {previousBalance !== 0 && (
                      <div className="mt-3 text-sm flex justify-between items-center">
                        <span className="text-slate-500 dark:text-slate-400 font-medium">رصيد مدور من أشهر سابقة:</span>
                        <span className={`${previousBalance > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'} font-bold`} dir="ltr">
                          {previousBalance > 0 ? '+' : ''}{previousBalance.toLocaleString()}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 lg:col-span-3">
                    <div className="text-sm font-medium text-slate-500 dark:text-slate-400 mb-2">مصروف هذا الشهر</div>
                    <div className="text-3xl font-bold text-rose-600 dark:text-rose-400">{spentThisMonth.toLocaleString()}</div>
                  </div>

                  <div className={`p-6 rounded-2xl shadow-sm border lg:col-span-5 flex flex-col justify-center ${currentBalance < 0 ? 'bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-900/30' : 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-900/30'}`}>
                    <div className={`text-sm font-medium mb-2 ${currentBalance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>الرصيد الحالي المتوفر (المتراكم)</div>
                    <div className={`text-4xl font-bold ${currentBalance < 0 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-800 dark:text-emerald-300'}`} dir="ltr">
                      {currentBalance.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
                  <div className="flex justify-between items-end mb-3">
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-300">استهلاك الرصيد المتوفر</span>
                    <span className={`text-sm font-bold ${actualPercentage >= t2 ? 'text-rose-600 dark:text-rose-400' : actualPercentage >= t1 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-600 dark:text-slate-400'}`}>
                      {totalAvailable > 0 ? `${actualPercentage.toFixed(1)}%` : '0%'}
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-full h-4 overflow-hidden">
                    <div 
                      className={`h-4 rounded-full transition-all duration-500 ${actualPercentage >= t2 ? 'bg-rose-500' : actualPercentage >= t1 ? 'bg-amber-500' : 'bg-indigo-500'}`}
                      style={{ width: `${percentage}%` }}
                    ></div>
                  </div>
                </div>

                {/* Add/Edit Transaction Form */}
                <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 mt-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
                      {editingTxId ? (
                        <><Pencil className="w-5 h-5 text-amber-500" /> تعديل المصروف</>
                      ) : (
                        <><PlusCircle className="w-5 h-5 text-indigo-500" /> إضافة مصروف جديد</>
                      )}
                    </h3>
                    <div className="flex items-center gap-2">
                      {!editingTxId && (
                        <label className="cursor-pointer text-sm bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors">
                          {isScanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
                          {isScanning ? 'جاري المسح...' : 'مسح إيصال'}
                          <input type="file" accept="image/*" className="hidden" onChange={handleScanReceipt} disabled={isScanning} />
                        </label>
                      )}
                      {editingTxId && (
                        <button onClick={handleCancelEdit} className="text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center gap-1">
                          <X className="w-4 h-4" /> إلغاء التعديل
                        </button>
                      )}
                    </div>
                  </div>

                  {!editingTxId && (
                    <div className="mb-4">
                      <p className="text-sm text-slate-500 dark:text-slate-400 mb-2">إضافة سريعة:</p>
                      <div className="flex flex-wrap gap-2">
                        {categories.find(c => c.id === activeTab)?.quickExpenses?.map(desc => (
                          <button
                            key={desc}
                            type="button"
                            onClick={() => {
                              setTxDesc(desc);
                              document.getElementById('txAmountInput')?.focus();
                            }}
                            className="px-3 py-1.5 text-sm bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 text-slate-600 dark:text-slate-300 hover:text-indigo-700 dark:hover:text-indigo-400 rounded-full transition-colors border border-transparent hover:border-indigo-200 dark:hover:border-indigo-800"
                          >
                            {desc}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <form onSubmit={handleSaveTransaction} className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                      <div className="md:col-span-3">
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">التاريخ</label>
                        <motion.input 
                          whileFocus={{ scale: 1.01 }}
                          type="date" 
                          required 
                          value={txDate} 
                          onChange={e => setTxDate(e.target.value)} 
                          className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none bg-slate-50 dark:bg-slate-800 transition-all dark:text-white" 
                        />
                      </div>
                      <div className="md:col-span-6">
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">البيان / التفاصيل</label>
                        <motion.input 
                          whileFocus={{ scale: 1.01 }}
                          type="text" 
                          required 
                          list="descriptions-list"
                          value={txDesc} 
                          onChange={e => setTxDesc(e.target.value)} 
                          placeholder="مثال: فاتورة، مشتريات..." 
                          className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none bg-slate-50 dark:bg-slate-800 transition-all dark:text-white" 
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">المبلغ الإجمالي</label>
                        <motion.input 
                          whileFocus={{ scale: 1.01 }}
                          id="txAmountInput"
                          type="number" 
                          min="0" 
                          step="any"
                          required 
                          value={txAmount} 
                          onChange={e => {
                            const val = e.target.value;
                            setTxAmount(val);
                            updateManualOrder('amount', setTxManualOrder);
                            calculateCircular('amount', val, txManualOrder, setTxAmount, setTxUnitPrice, setTxQuantity, val, txUnitPrice, txQuantity);
                          }} 
                          placeholder="0" 
                          className="w-full border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none bg-slate-50 dark:bg-slate-800 transition-all font-black text-lg dark:text-white" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                      <div className="md:col-span-4">
                        <div className="flex items-center justify-between mb-2">
                          <label className="block text-sm font-medium text-slate-600 dark:text-slate-300">سعر الوحدة / الكيلو</label>
                          <div className="flex items-center gap-2">
                            {(() => {
                              const avg = getAveragePriceForItem(txDesc);
                              const current = Number(txUnitPrice);
                              if (avg && current > 0) {
                                const diff = ((current - avg) / avg) * 100;
                                if (diff > 10) return <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> مرتفع بـ {diff.toFixed(0)}%</span>;
                                if (diff < -10) return <span className="text-[10px] font-bold text-emerald-500 flex items-center gap-1"><TrendingDown className="w-3 h-3" /> منخفض بـ {Math.abs(diff).toFixed(0)}%</span>;
                              }
                              return null;
                            })()}
                            <button type="button" onClick={() => { setTxUnitPrice(''); setTxQuantity(''); setTxManualOrder([]); }} className="text-slate-400 hover:text-indigo-600 transition-colors" title="إعادة تعيين">
                              <RefreshCw className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <motion.input 
                          whileFocus={{ scale: 1.01 }}
                          type="number" 
                          min="0" 
                          step="any"
                          value={txUnitPrice} 
                          onChange={e => {
                            const val = e.target.value;
                            setTxUnitPrice(val);
                            updateManualOrder('price', setTxManualOrder);
                            calculateCircular('price', val, txManualOrder, setTxAmount, setTxUnitPrice, setTxQuantity, txAmount, val, txQuantity);
                          }} 
                          placeholder="0.00" 
                          className="w-full border border-slate-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none bg-white transition-all font-mono" 
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-sm font-medium text-slate-600 mb-2">الكمية</label>
                        <motion.input 
                          whileFocus={{ scale: 1.01 }}
                          type="number" 
                          min="0" 
                          step="any"
                          value={txQuantity} 
                          onChange={e => {
                            const val = e.target.value;
                            setTxQuantity(val);
                            updateManualOrder('quantity', setTxManualOrder);
                            calculateCircular('quantity', val, txManualOrder, setTxAmount, setTxUnitPrice, setTxQuantity, txAmount, txUnitPrice, val);
                          }} 
                          placeholder="0" 
                          className="w-full border border-slate-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none bg-white transition-all font-mono" 
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-slate-600 mb-2">الوحدة</label>
                        <select 
                          value={txUnitType}
                          onChange={e => setTxUnitType(e.target.value)}
                          className="w-full border border-slate-300 rounded-xl px-4 py-3 focus:ring-2 focus:ring-indigo-500 outline-none bg-white transition-all font-bold"
                        >
                          <option value="كغ">كغ</option>
                          <option value="وحدة">وحدة</option>
                          <option value="لتر">لتر</option>
                          <option value="متر">متر</option>
                          <option value="علبة">علبة</option>
                          <option value="غ">غ</option>
                        </select>
                      </div>
                      <div className="md:col-span-3">
                        <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} type="submit" className={`w-full text-white px-4 py-3.5 rounded-xl font-black text-lg flex items-center justify-center gap-2 transition-colors shadow-lg ${editingTxId ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-200' : 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200'}`}>
                          {editingTxId ? (
                            <><Pencil className="w-5 h-5" /> تحديث</>
                          ) : (
                            <><Plus className="w-5 h-5" /> إضافة</>
                          )}
                        </motion.button>
                      </div>
                    </div>
                  </form>
                </div>

                {/* Transactions Table */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mt-6">
                  <div className="p-5 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h3 className="text-lg font-bold text-slate-800">سجل المصروفات</h3>
                    <div className="flex items-center gap-2 flex-1 max-w-md">
                      <div className="relative flex-1">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="text"
                          placeholder="بحث في المصروفات..."
                          value={txSearchQuery}
                          onChange={(e) => setTxSearchQuery(e.target.value)}
                          className="w-full pr-9 pl-3 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all"
                        />
                      </div>
                      <select 
                        value={txSortOrder}
                        onChange={(e) => setTxSortOrder(e.target.value as any)}
                        className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-indigo-500 transition-all font-bold text-slate-600"
                      >
                        <option value="date-desc">الأحدث أولاً</option>
                        <option value="date-asc">الأقدم أولاً</option>
                        <option value="amount-desc">الأعلى سعراً</option>
                        <option value="amount-asc">الأقل سعراً</option>
                      </select>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-right">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600">البيان</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600 w-48">المبلغ والتفاصيل</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600 w-24 text-center">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(() => {
                          const filtered = catData.transactions.filter(tx => 
                            tx.description.toLowerCase().includes(txSearchQuery.toLowerCase()) ||
                            tx.amount.toString().includes(txSearchQuery)
                          );

                          const sorted = [...filtered].sort((a, b) => {
                            if (txSortOrder === 'date-desc') return b.date.localeCompare(a.date);
                            if (txSortOrder === 'date-asc') return a.date.localeCompare(b.date);
                            if (txSortOrder === 'amount-desc') return b.amount - a.amount;
                            if (txSortOrder === 'amount-asc') return a.amount - b.amount;
                            return 0;
                          });

                          if (sorted.length === 0) {
                            return (
                              <tr>
                                <td colSpan={3} className="px-6 py-12 text-center text-slate-500">
                                  <div className="flex flex-col items-center justify-center gap-3">
                                    <div className="p-4 bg-slate-100 rounded-full">
                                      <Search className="w-8 h-8 text-slate-400" />
                                    </div>
                                    <p>{txSearchQuery ? 'لم يتم العثور على نتائج للبحث.' : 'لا توجد مصروفات مسجلة بعد في هذا القسم.'}</p>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          const grouped = sorted.reduce((acc, tx) => {
                            if (!acc[tx.date]) acc[tx.date] = [];
                            acc[tx.date].push(tx);
                            return acc;
                          }, {} as Record<string, typeof sorted>);

                          const sortedDates = Object.keys(grouped).sort((a, b) => {
                            if (txSortOrder === 'date-asc') return a.localeCompare(b);
                            return b.localeCompare(a);
                          });

                          const category = categories.find(c => c.id === activeTab);
                          const Icon = AVAILABLE_ICONS[category?.iconName || 'Home'] || Home;

                          return sortedDates.map(date => {
                            const dayTxs = grouped[date];
                            if (txSortOrder === 'amount-desc') {
                              dayTxs.sort((a, b) => b.amount - a.amount);
                            } else if (txSortOrder === 'amount-asc') {
                              dayTxs.sort((a, b) => a.amount - b.amount);
                            }

                            return (
                              <React.Fragment key={date}>
                                <tr className="bg-slate-100/80 border-y border-slate-200">
                                  <td colSpan={3} className="px-6 py-3 text-sm font-bold text-slate-700">
                                    <div className="flex items-center gap-2">
                                      <Calendar className="w-4 h-4 text-slate-500" />
                                      {date}
                                    </div>
                                  </td>
                                </tr>
                                {dayTxs.map(tx => (
                                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                                    <td className="px-6 py-4">
                                      <div className="flex items-center gap-4">
                                        <div 
                                          className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm"
                                          style={{ backgroundColor: category?.bg || '#f1f5f9', color: category?.color || '#64748b' }}
                                        >
                                          <Icon className="w-6 h-6" />
                                        </div>
                                        <div>
                                          <div className="text-base font-bold text-slate-900">{tx.description}</div>
                                          <div className="text-sm text-slate-500 font-medium mt-0.5">{category?.label}</div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className="px-6 py-4">
                                      <div className="flex flex-col items-end justify-center">
                                        <span className="text-lg font-black text-rose-600">{tx.amount.toLocaleString()}</span>
                                        {tx.unitPrice && tx.quantity && (
                                          <span className="text-xs text-slate-500 font-bold mt-1 bg-slate-100 px-2 py-0.5 rounded-md">
                                            {tx.quantity} {tx.unitType} × {tx.unitPrice.toLocaleString()}
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-6 py-4 text-center">
                                      <div className="flex items-center justify-center gap-2">
                                        <motion.button 
                                          whileHover={{ scale: 1.1 }}
                                          whileTap={{ scale: 0.9 }}
                                          onClick={() => handleEditClick(tx)} 
                                          className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors inline-flex"
                                          title="تعديل"
                                        >
                                          <Pencil className="w-5 h-5" />
                                        </motion.button>
                                        <motion.button 
                                          whileHover={{ scale: 1.1 }}
                                          whileTap={{ scale: 0.9 }}
                                          onClick={() => handleDeleteTransaction(tx.id)} 
                                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors inline-flex"
                                          title="حذف"
                                        >
                                          <Trash2 className="w-5 h-5" />
                                        </motion.button>
                                      </div>
                                    </td>
                                  </tr>
                                ))}
                              </React.Fragment>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Transfers Log */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mt-6">
                  <div className="p-5 border-b border-slate-200 bg-amber-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <h3 className="text-lg font-bold text-amber-800">سجل الاستدانة (التحويلات)</h3>
                    <div className="flex gap-4 text-sm">
                      <div className="flex items-center gap-1.5 text-emerald-600 font-bold">
                        <TrendingDown className="w-4 h-4" />
                        <span>وارد: {transfersToThisMonth.toLocaleString()}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-rose-600 font-bold">
                        <TrendingUp className="w-4 h-4" />
                        <span>صادر: {transfersFromThisMonth.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-right">
                      <thead className="bg-slate-50 border-b border-slate-200">
                        <tr>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600 w-32">التاريخ</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600">النوع</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600">الطرف الآخر</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600">البيان</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600 w-40">المبلغ</th>
                          <th className="px-6 py-4 text-sm font-bold text-slate-600 w-24 text-center">إجراء</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(() => {
                          const relatedTransfers = (currentMonthData.transfers || []).filter(t => t.fromCategoryId === activeTab || t.toCategoryId === activeTab);
                          if (relatedTransfers.length === 0) {
                            return (
                              <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-slate-500">
                                  <div className="flex flex-col items-center justify-center gap-3">
                                    <div className="p-4 bg-slate-100 rounded-full">
                                      <ArrowRightLeft className="w-8 h-8 text-slate-400" />
                                    </div>
                                    <p>لا توجد عمليات استدانة مسجلة لهذا القسم.</p>
                                  </div>
                                </td>
                              </tr>
                            );
                          }
                          return relatedTransfers.map(t => {
                            const isFrom = t.fromCategoryId === activeTab;
                            const otherCatId = isFrom ? t.toCategoryId : t.fromCategoryId;
                            const otherCat = categories.find(c => c.id === otherCatId);
                            
                            const otherLabel = otherCatId === '__EXTERNAL__' 
                              ? (isFrom ? t.toExternalName : t.fromExternalName) 
                              : (otherCat?.label || 'محذوف');
                            const otherColor = otherCatId === '__EXTERNAL__' ? '#94a3b8' : otherCat?.color;

                            return (
                              <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                                <td className="px-6 py-4 text-sm text-slate-500 font-medium">{t.date}</td>
                                <td className="px-6 py-4">
                                  <span className={`px-2 py-1 rounded-lg text-xs font-bold ${isFrom ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}`}>
                                    {isFrom ? 'صادر (إقراض)' : 'وارد (استدانة)'}
                                  </span>
                                </td>
                                <td className="px-6 py-4">
                                  <div className="flex items-center gap-2">
                                    <div className="w-2 h-2 rounded-full" style={{ backgroundColor: otherColor }}></div>
                                    <span className="text-sm font-bold text-slate-700">{otherLabel}</span>
                                  </div>
                                </td>
                                <td className="px-6 py-4 text-sm text-slate-600">{t.description || '-'}</td>
                                <td className={`px-6 py-4 text-base font-bold ${isFrom ? 'text-rose-600' : 'text-emerald-600'}`}>
                                  {isFrom ? '-' : '+'}{t.amount.toLocaleString()}
                                </td>
                                <td className="px-6 py-4 text-center">
                                  <button 
                                    onClick={() => {
                                      setConfirmModal({
                                        isOpen: true,
                                        title: 'حذف العملية',
                                        message: 'هل أنت متأكد من حذف هذه العملية؟',
                                        type: 'danger',
                                        onConfirm: () => {
                                          const key = `${selectedYear}-${selectedMonth}`;
                                          setData(prev => {
                                            const monthData = prev[key] || getMonthData(selectedYear, selectedMonth);
                                            return {
                                              ...prev,
                                              [key]: {
                                                ...monthData,
                                                transfers: (monthData.transfers || []).filter(tr => tr.id !== t.id)
                                              }
                                            };
                                          });
                                          setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                        }
                                      });
                                    }}
                                    className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-colors"
                                  >
                                    <Trash2 className="w-5 h-5" />
                                  </button>
                                </td>
                              </tr>
                            );
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>
                </div>
              </motion.div>
            );
          })()
        )}
        </AnimatePresence>
      </div>
      <ChatAssistant data={data} categories={categories} savingsGoals={savingsGoals} />

      {/* Transfer Modal */}
      <AnimatePresence>
        {isTransferOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsTransferOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, y: "100%" }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white dark:bg-slate-900 sm:rounded-[2rem] rounded-t-[2rem] shadow-2xl w-full sm:max-w-md overflow-hidden relative z-10 border border-slate-200 dark:border-slate-800 absolute bottom-0 sm:bottom-auto sm:top-auto max-h-[95vh] flex flex-col"
            >
              <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 sticky top-0 z-20">
                <div className="flex items-center gap-3">
                  <div className="p-2 sm:p-2.5 rounded-xl bg-amber-500 shadow-lg shadow-amber-200 dark:shadow-none">
                    <ArrowRightLeft className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">تحويل أو استدانة أموال</h3>
                </div>
                <button 
                  onClick={() => setIsTransferOpen(false)}
                  className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-slate-400 hover:text-slate-600"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1 custom-scrollbar pb-8">
                <form onSubmit={handleTransfer} className="p-4 sm:p-8 space-y-4 sm:space-y-6">
                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">نوع العملية</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTransferSource('');
                        setTransferDest('');
                        setTransferSourceName('');
                        setTransferDestName('');
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${transferSource !== '__EXTERNAL__' && transferDest !== '__EXTERNAL__' ? 'bg-amber-500 border-amber-600 text-white shadow-lg shadow-amber-200 dark:shadow-none' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                    >
                      تحويل بين الأظرفة
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTransferSource('__EXTERNAL__');
                        setTransferDest('');
                        setTransferSourceName('');
                        setTransferDestName('');
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${transferSource === '__EXTERNAL__' ? 'bg-indigo-500 border-indigo-600 text-white shadow-lg shadow-indigo-200 dark:shadow-none' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                    >
                      استلام (استدانة/استرجاع)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTransferSource('');
                        setTransferDest('__EXTERNAL__');
                        setTransferSourceName('');
                        setTransferDestName('');
                      }}
                      className={`p-2.5 rounded-xl border text-xs font-bold transition-all ${transferDest === '__EXTERNAL__' ? 'bg-rose-500 border-rose-600 text-white shadow-lg shadow-rose-200 dark:shadow-none' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                    >
                      إرسال (إقراض/تسديد)
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                    {transferSource === '__EXTERNAL__' ? 'من الشخص أو الجهة؟' : 'المصدر (من أي ظرف؟)'}
                  </label>
                  {transferSource === '__EXTERNAL__' ? (
                    <input 
                      type="text" 
                      value={transferSourceName}
                      onChange={e => setTransferSourceName(e.target.value)}
                      className="w-full border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 outline-none bg-slate-50 dark:bg-slate-900 transition-all font-bold text-slate-700 dark:text-slate-200"
                      placeholder="اسم الشخص أو الجهة..."
                      required
                    />
                  ) : (
                    <select 
                      value={transferSource}
                      onChange={e => setTransferSource(e.target.value)}
                      className="w-full border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 outline-none bg-slate-50 dark:bg-slate-900 transition-all font-bold text-slate-700 dark:text-slate-200 appearance-none cursor-pointer"
                      required
                    >
                      <option value="" disabled>اختر المصدر</option>
                      {categories.map(cat => (
                        <option key={cat.id} value={cat.id}>{cat.label}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                    {transferDest === '__EXTERNAL__' ? 'إلى الشخص أو الجهة؟' : 'المستهدف (إلى أي ظرف؟)'}
                  </label>
                  {transferDest === '__EXTERNAL__' ? (
                    <input 
                      type="text" 
                      value={transferDestName}
                      onChange={e => setTransferDestName(e.target.value)}
                      className="w-full border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 outline-none bg-slate-50 dark:bg-slate-900 transition-all font-bold text-slate-700 dark:text-slate-200"
                      placeholder="اسم الشخص أو الجهة..."
                      required
                    />
                  ) : (
                    <select 
                      value={transferDest}
                      onChange={e => setTransferDest(e.target.value)}
                      className="w-full border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 outline-none bg-slate-50 dark:bg-slate-900 transition-all font-bold text-slate-700 dark:text-slate-200 appearance-none cursor-pointer"
                      required
                    >
                      <option value="" disabled>اختر المستهدف</option>
                      {categories.map(cat => (
                        <option key={cat.id} value={cat.id} disabled={cat.id === transferSource}>{cat.label}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">المبلغ</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      min="1"
                      value={transferAmount}
                      onChange={e => setTransferAmount(e.target.value)}
                      className="w-full border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 pl-12 focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 outline-none bg-slate-50 dark:bg-slate-900 transition-all font-bold text-slate-700 dark:text-slate-200"
                      placeholder="0"
                      required
                    />
                    <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">
                      د.ج
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">البيان (اختياري)</label>
                  <input 
                    type="text" 
                    value={transferDesc}
                    onChange={e => setTransferDesc(e.target.value)}
                    className="w-full border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 focus:ring-4 focus:ring-amber-500/10 focus:border-amber-500 outline-none bg-slate-50 dark:bg-slate-900 transition-all font-bold text-slate-700 dark:text-slate-200"
                    placeholder="مثال: سلفة مؤقتة..."
                  />
                </div>

                <button 
                  type="submit"
                  className="w-full bg-amber-500 text-white py-4 rounded-xl font-black text-base shadow-lg shadow-amber-200 dark:shadow-none hover:bg-amber-600 hover:scale-[1.01] active:scale-[0.99] transition-all mt-2"
                >
                  {transferSource === '__EXTERNAL__' ? 'تأكيد الاستلام' : transferDest === '__EXTERNAL__' ? 'تأكيد الإرسال' : 'تأكيد التحويل'}
                </button>
              </form>
            </div>
          </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Quick Add Modal */}
      <AnimatePresence>
        {isQuickAddOpen && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsQuickAddOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, y: "100%" }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 200 }}
              className="bg-white dark:bg-slate-900 sm:rounded-[2rem] rounded-t-[2rem] shadow-2xl w-full sm:max-w-md overflow-hidden relative z-10 border border-slate-200 dark:border-slate-800 absolute bottom-0 sm:bottom-auto sm:top-auto max-h-[95vh] flex flex-col"
            >
              <div className="p-4 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 sticky top-0 z-20">
                <div className="flex items-center gap-3">
                  <div className="p-2 sm:p-2.5 rounded-xl bg-indigo-600 shadow-lg shadow-indigo-200 dark:shadow-none">
                    <PlusCircle className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                  </div>
                  <h3 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">إضافة سريعة</h3>
                </div>
                <div className="flex items-center gap-2">
                  <label className="cursor-pointer text-xs sm:text-sm bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 px-2 sm:px-3 py-1.5 rounded-lg flex items-center gap-1 transition-colors">
                    {isScanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
                    <span className="hidden sm:inline">{isScanning ? 'جاري المسح...' : 'مسح إيصال'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleQuickScanReceipt} disabled={isScanning} />
                  </label>
                  <button 
                    onClick={() => setIsQuickAddOpen(false)}
                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-6 h-6" />
                  </button>
                </div>
              </div>
              <div className="overflow-y-auto flex-1 custom-scrollbar pb-8">
                <form onSubmit={handleQuickAddTransaction} className="p-4 sm:p-8 space-y-4 sm:space-y-6">
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-slate-700">القسم</label>
                  <select 
                    value={quickAddCat}
                    onChange={e => setQuickAddCat(e.target.value)}
                    className="w-full border border-slate-200 rounded-2xl px-5 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-bold text-slate-700 appearance-none cursor-pointer"
                    required
                  >
                    <option value="" disabled>اختر القسم المناسب</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.label}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-slate-700">التاريخ</label>
                    <input 
                      type="date" 
                      required 
                      value={quickAddDate} 
                      onChange={e => setQuickAddDate(e.target.value)} 
                      className="w-full border border-slate-200 rounded-2xl px-5 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-bold text-slate-700" 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-slate-700">المبلغ الإجمالي</label>
                    <input 
                      type="number" 
                      min="0" 
                      step="any"
                      required 
                      value={quickAddAmount} 
                      onChange={e => {
                        const val = e.target.value;
                        setQuickAddAmount(val);
                        updateManualOrder('amount', setQuickAddManualOrder);
                        calculateCircular('amount', val, quickAddManualOrder, setQuickAddAmount, setQuickAddUnitPrice, setQuickAddQuantity, val, quickAddUnitPrice, quickAddQuantity);
                      }} 
                      placeholder="0" 
                      className="w-full border border-slate-200 rounded-2xl px-5 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-black text-indigo-600" 
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-sm font-bold text-slate-700">سعر الوحدة</label>
                      <div className="flex items-center gap-2">
                        {(() => {
                          const avg = getAveragePriceForItem(quickAddDesc);
                          const current = Number(quickAddUnitPrice);
                          if (avg && current > 0) {
                            const diff = ((current - avg) / avg) * 100;
                            if (diff > 10) return <span className="text-[10px] font-bold text-rose-500 flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> مرتفع بـ {diff.toFixed(0)}%</span>;
                            if (diff < -10) return <span className="text-[10px] font-bold text-emerald-500 flex items-center gap-1"><TrendingDown className="w-3 h-3" /> منخفض بـ {Math.abs(diff).toFixed(0)}%</span>;
                          }
                          return null;
                        })()}
                        <button type="button" onClick={() => { setQuickAddUnitPrice(''); setQuickAddQuantity(''); setQuickAddManualOrder([]); }} className="text-slate-400 hover:text-indigo-600 transition-colors" title="إعادة تعيين">
                          <RefreshCw className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input 
                      type="number" 
                      min="0" 
                      step="any"
                      value={quickAddUnitPrice} 
                      onChange={e => {
                        const val = e.target.value;
                        setQuickAddUnitPrice(val);
                        updateManualOrder('price', setQuickAddManualOrder);
                        calculateCircular('price', val, quickAddManualOrder, setQuickAddAmount, setQuickAddUnitPrice, setQuickAddQuantity, quickAddAmount, val, quickAddQuantity);
                      }} 
                      placeholder="0.00" 
                      className="w-full border border-slate-200 rounded-2xl px-5 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-white transition-all font-bold text-slate-700" 
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-slate-700">الكمية</label>
                    <div className="flex gap-1">
                      <input 
                        type="number" 
                        min="0" 
                        step="any"
                        value={quickAddQuantity} 
                        onChange={e => {
                          const val = e.target.value;
                          setQuickAddQuantity(val);
                          updateManualOrder('quantity', setQuickAddManualOrder);
                          calculateCircular('quantity', val, quickAddManualOrder, setQuickAddAmount, setQuickAddUnitPrice, setQuickAddQuantity, quickAddAmount, quickAddUnitPrice, val);
                        }} 
                        placeholder="0" 
                        className="w-full border border-slate-200 rounded-2xl px-5 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-white transition-all font-bold text-slate-700" 
                      />
                      <select 
                        value={quickAddUnitType}
                        onChange={e => setQuickAddUnitType(e.target.value)}
                        className="border border-slate-200 rounded-2xl px-2 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-white transition-all text-xs font-bold"
                      >
                        <option value="كغ">كغ</option>
                        <option value="وحدة">وحدة</option>
                        <option value="لتر">لتر</option>
                        <option value="متر">متر</option>
                        <option value="علبة">علبة</option>
                        <option value="غ">غ</option>
                      </select>
                    </div>
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="block text-sm font-bold text-slate-700">البيان / التفاصيل</label>
                  <input 
                    type="text" 
                    required 
                    list="descriptions-list"
                    value={quickAddDesc} 
                    onChange={e => setQuickAddDesc(e.target.value)} 
                    placeholder="مثال: فاتورة، مشتريات..." 
                    className="w-full border border-slate-200 rounded-2xl px-5 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-bold text-slate-700" 
                  />
                </div>
                <div className="pt-2 sm:pt-4">
                  <motion.button 
                    whileHover={{ scale: 1.01 }} 
                    whileTap={{ scale: 0.99 }} 
                    type="submit" 
                    className="w-full bg-slate-900 dark:bg-slate-800 hover:bg-black dark:hover:bg-slate-700 text-white px-6 py-4 rounded-xl font-black text-base flex items-center justify-center gap-3 transition-all shadow-lg shadow-slate-200 dark:shadow-none"
                  >
                    <Plus className="w-5 h-5" />
                    تأكيد الإضافة
                  </motion.button>
                </div>
              </form>
            </div>
          </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Import Preview Modal */}
        <AnimatePresence>
          {(importPreview || importError || importSuccess) && (
            <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm" dir="rtl">
              <motion.div 
                initial={{ opacity: 0, y: "100%" }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="bg-white dark:bg-slate-900 sm:rounded-[2.5rem] rounded-t-[2rem] shadow-2xl w-full sm:max-w-lg overflow-hidden border border-slate-100 dark:border-slate-800 absolute bottom-0 sm:bottom-auto max-h-[95vh] flex flex-col"
              >
                <div className="p-4 sm:p-8 overflow-y-auto custom-scrollbar">
                  {importSuccess ? (
                    <div className="text-center py-8">
                      <motion.div 
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6"
                      >
                        <Zap className="w-10 h-10 fill-current" />
                      </motion.div>
                      <h3 className="text-2xl font-black text-slate-900 mb-2">تم الاستيراد بنجاح!</h3>
                      <p className="text-slate-500 font-bold">تم تحديث جميع بياناتك بنجاح من الملف.</p>
                      <button 
                        onClick={() => setImportSuccess(false)}
                        className="mt-8 w-full bg-slate-900 text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-slate-200"
                      >
                        رائع
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-4">
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${importError ? 'bg-red-50 text-red-500' : 'bg-indigo-50 text-indigo-600'}`}>
                            {importError ? <AlertTriangle className="w-6 h-6" /> : <Upload className="w-6 h-6" />}
                          </div>
                          <div>
                            <h3 className="text-xl font-black text-slate-900">
                              {importError ? 'خطأ في الاستيراد' : 'معاينة البيانات المستوردة'}
                            </h3>
                            <p className="text-slate-500 font-bold text-sm">
                              {importError ? 'يرجى التحقق من الملف والمحاولة مرة أخرى' : 'راجع ملخص البيانات قبل التأكيد'}
                            </p>
                          </div>
                        </div>
                        <button 
                          onClick={() => { setImportPreview(null); setImportError(null); }}
                          className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-400"
                        >
                          <X className="w-6 h-6" />
                        </button>
                      </div>

                      {importError ? (
                        <div className="bg-red-50 border border-red-100 rounded-2xl p-4 mb-6">
                          <p className="text-red-700 font-bold text-center">{importError}</p>
                        </div>
                      ) : (
                        <div className="space-y-4 mb-8">
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                              <p className="text-slate-500 text-xs font-bold mb-1">عدد الأشهر</p>
                              <p className="text-xl font-black text-slate-900">{Object.keys(importPreview.data).length}</p>
                            </div>
                            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                              <p className="text-slate-500 text-xs font-bold mb-1">عدد الأقسام</p>
                              <p className="text-xl font-black text-slate-900">{importPreview.categories.length}</p>
                            </div>
                            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                              <p className="text-slate-500 text-xs font-bold mb-1">أهداف الادخار</p>
                              <p className="text-xl font-black text-slate-900">{importPreview.savingsGoals?.length || 0}</p>
                            </div>
                            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                              <p className="text-slate-500 text-xs font-bold mb-1">المصروفات</p>
                              <p className="text-xl font-black text-slate-900">{importPreview.stats?.totalTransactions || 0}</p>
                            </div>
                            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                              <p className="text-slate-500 text-xs font-bold mb-1">مصادر الدخل</p>
                              <p className="text-xl font-black text-slate-900">{importPreview.stats?.totalIncomes || 0}</p>
                            </div>
                            <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                              <p className="text-slate-500 text-xs font-bold mb-1">التحويلات</p>
                              <p className="text-xl font-black text-slate-900">{importPreview.stats?.totalTransfers || 0}</p>
                            </div>
                          </div>
                          
                          <div className="bg-amber-50 border border-amber-100 rounded-2xl p-4 flex items-start gap-3">
                            <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                            <p className="text-amber-800 text-sm font-bold leading-relaxed">
                              تحذير: سيتم استبدال جميع البيانات الحالية بالبيانات الموجودة في هذا الملف. لا يمكن التراجع عن هذه العملية.
                            </p>
                          </div>
                        </div>
                      )}

                      <div className="flex gap-3">
                        {importError ? (
                          <button 
                            onClick={() => setImportError(null)}
                            className="flex-1 bg-slate-900 text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-slate-200"
                          >
                            حسناً
                          </button>
                        ) : (
                          <>
                            <button 
                              onClick={confirmImport}
                              className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-4 rounded-2xl font-black text-lg shadow-xl shadow-indigo-200 transition-all"
                            >
                              تأكيد الاستيراد
                            </button>
                            <button 
                              onClick={() => setImportPreview(null)}
                              className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 py-4 rounded-2xl font-black text-lg transition-all"
                            >
                              إلغاء
                            </button>
                          </>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Bulk Fill Modal */}
        <AnimatePresence>
          {isBulkFillOpen && (
            <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm" dir="rtl">
              <motion.div 
                initial={{ opacity: 0, y: "100%" }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="bg-white dark:bg-slate-900 sm:rounded-[2.5rem] rounded-t-[2rem] shadow-2xl w-full sm:max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 absolute bottom-0 sm:bottom-auto max-h-[95vh] flex flex-col"
              >
                <div className="p-4 sm:p-8 overflow-y-auto custom-scrollbar">
                  <div className="flex items-center justify-between mb-6 sm:mb-8">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-indigo-50 text-indigo-600 rounded-2xl flex items-center justify-center">
                        <Calendar className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="text-xl font-black text-slate-900">ملأ سريع لعدة أشهر</h3>
                        <p className="text-slate-500 font-bold text-sm">تكرار الميزانية لظرف محدد</p>
                      </div>
                    </div>
                    <button 
                      onClick={() => setIsBulkFillOpen(false)}
                      className="p-2 hover:bg-slate-100 rounded-xl transition-colors text-slate-400"
                    >
                      <X className="w-6 h-6" />
                    </button>
                  </div>

                  <form onSubmit={handleBulkFill} className="space-y-6">
                    <div className="space-y-2">
                      <label className="block text-sm font-bold text-slate-700">الظرف المختار</label>
                      <select
                        value={bulkFillCat}
                        onChange={e => setBulkFillCat(e.target.value)}
                        className="w-full border border-slate-200 rounded-2xl px-5 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-bold text-slate-700 appearance-none"
                      >
                        <option value="">اختر الظرف...</option>
                        {categories.map(c => (
                          <option key={c.id} value={c.id}>{c.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-bold text-slate-700">المبلغ المخصص (لكل شهر)</label>
                      <div className="relative">
                        <div className="absolute inset-y-0 right-0 pr-5 flex items-center pointer-events-none">
                          <Wallet className="h-6 w-6 text-slate-400" />
                        </div>
                        <input 
                          type="number" 
                          required 
                          min="0"
                          value={bulkFillAmount} 
                          onChange={e => setBulkFillAmount(e.target.value)} 
                          placeholder="0" 
                          className="w-full border border-slate-200 rounded-2xl pr-14 pl-5 py-4 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-black text-2xl text-slate-900" 
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="block text-sm font-bold text-slate-700">من شهر</label>
                        <select
                          value={bulkFillStartMonth}
                          onChange={e => setBulkFillStartMonth(Number(e.target.value))}
                          className="w-full border border-slate-200 rounded-2xl px-4 py-3 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-bold text-slate-700"
                        >
                          {MONTHS.map((m, i) => (
                            <option key={i} value={i}>{m}</option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="block text-sm font-bold text-slate-700">إلى شهر</label>
                        <select
                          value={bulkFillEndMonth}
                          onChange={e => setBulkFillEndMonth(Number(e.target.value))}
                          className="w-full border border-slate-200 rounded-2xl px-4 py-3 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-bold text-slate-700"
                        >
                          {MONTHS.map((m, i) => (
                            <option key={i} value={i}>{m}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-sm font-bold text-slate-700">السنة</label>
                      <select
                        value={bulkFillYear}
                        onChange={e => setBulkFillYear(Number(e.target.value))}
                        className="w-full border border-slate-200 rounded-2xl px-4 py-3 focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none bg-slate-50 transition-all font-bold text-slate-700"
                      >
                        {[2024, 2025, 2026, 2027, 2028].map(y => (
                          <option key={y} value={y}>{y}</option>
                        ))}
                      </select>
                    </div>

                    <div className="pt-4">
                      <motion.button 
                        whileHover={{ scale: 1.02, y: -2 }} 
                        whileTap={{ scale: 0.98 }} 
                        type="submit" 
                        className="w-full bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-5 rounded-2xl font-black text-lg flex items-center justify-center gap-3 transition-all shadow-xl shadow-indigo-200"
                      >
                        <Zap className="w-6 h-6" />
                        تطبيق على جميع الأشهر
                      </motion.button>
                    </div>
                  </form>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        <datalist id="descriptions-list">
          {allDescriptions.map((desc, index) => (
            <option key={index} value={desc} />
          ))}
        </datalist>

        {/* Confirmation Modal */}
        <AnimatePresence>
          {confirmModal.isOpen && (
            <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm" dir="rtl">
              <motion.div 
                initial={{ opacity: 0, y: "100%" }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="bg-white dark:bg-slate-900 sm:rounded-[2rem] rounded-t-[2rem] shadow-2xl w-full sm:max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 absolute bottom-0 sm:bottom-auto max-h-[90vh]"
              >
                <div className="p-6 sm:p-8">
                  <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-6 ${
                    confirmModal.type === 'danger' ? 'bg-rose-50 text-rose-600' : 
                    confirmModal.type === 'warning' ? 'bg-amber-50 text-amber-600' : 
                    'bg-blue-50 text-blue-600'
                  }`}>
                    {confirmModal.type === 'danger' ? <Trash2 className="w-8 h-8" /> : 
                     confirmModal.type === 'warning' ? <AlertTriangle className="w-8 h-8" /> : 
                     <Info className="w-8 h-8" />}
                  </div>
                  
                  <h3 className="text-2xl font-black text-slate-900 mb-2">{confirmModal.title}</h3>
                  <p className="text-slate-600 font-medium leading-relaxed">{confirmModal.message}</p>
                  
                  <div className="grid grid-cols-2 gap-4 mt-8">
                    <button 
                      onClick={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
                      className="px-6 py-4 rounded-2xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all"
                    >
                      إلغاء
                    </button>
                    <button 
                      onClick={confirmModal.onConfirm}
                      className={`px-6 py-4 rounded-2xl font-black text-white transition-all shadow-lg ${
                        confirmModal.type === 'danger' ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-200' : 
                        confirmModal.type === 'warning' ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-200' : 
                        'bg-blue-600 hover:bg-blue-700 shadow-blue-200'
                      }`}
                    >
                      تأكيد
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Scanned Receipt Confirmation Modal */}
        <AnimatePresence>
          {scannedReceipt && (
            <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/60 backdrop-blur-sm" dir="rtl">
              <motion.div 
                initial={{ opacity: 0, y: "100%" }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="bg-white dark:bg-slate-900 sm:rounded-[2rem] rounded-t-[2rem] shadow-2xl w-full sm:max-w-md overflow-hidden border border-slate-100 dark:border-slate-800 absolute bottom-0 sm:bottom-auto max-h-[90vh]"
              >
                <div className="p-6 sm:p-8">
                  <div className="w-16 h-16 rounded-2xl flex items-center justify-center mb-6 bg-indigo-50 text-indigo-600">
                    <Scan className="w-8 h-8" />
                  </div>
                  
                  <h3 className="text-2xl font-black text-slate-900 mb-2">مراجعة الإيصال</h3>
                  <p className="text-slate-600 font-medium leading-relaxed mb-6">يرجى مراجعة وتأكيد البيانات المستخرجة من الإيصال.</p>
                  
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1">المبلغ</label>
                      <input 
                        type="number" 
                        value={scannedReceipt.amount} 
                        onChange={e => setScannedReceipt(prev => prev ? { ...prev, amount: e.target.value } : null)}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-mono text-left"
                        dir="ltr"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1">التاريخ</label>
                      <input 
                        type="date" 
                        value={scannedReceipt.date} 
                        onChange={e => setScannedReceipt(prev => prev ? { ...prev, date: e.target.value } : null)}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-700 mb-1">الوصف</label>
                      <input 
                        type="text" 
                        value={scannedReceipt.description} 
                        onChange={e => setScannedReceipt(prev => prev ? { ...prev, description: e.target.value } : null)}
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                      />
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 mt-8">
                    <button 
                      onClick={() => setScannedReceipt(null)}
                      className="px-6 py-4 rounded-2xl font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-all"
                    >
                      إلغاء
                    </button>
                    <button 
                      onClick={() => {
                        if (scannedReceipt.isQuickAdd) {
                          if (scannedReceipt.amount) setQuickAddAmount(scannedReceipt.amount);
                          if (scannedReceipt.date) setQuickAddDate(scannedReceipt.date);
                          if (scannedReceipt.description) setQuickAddDesc(scannedReceipt.description);
                        } else {
                          if (scannedReceipt.amount) setTxAmount(scannedReceipt.amount);
                          if (scannedReceipt.date) setTxDate(scannedReceipt.date);
                          if (scannedReceipt.description) setTxDesc(scannedReceipt.description);
                        }
                        setScannedReceipt(null);
                      }}
                      className="px-6 py-4 rounded-2xl font-black text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition-all"
                    >
                      تأكيد
                    </button>
                  </div>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </ErrorBoundary>
  );
}
