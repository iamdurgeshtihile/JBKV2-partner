import React, { useState, useEffect } from 'react';
import { 
  Wrench, 
  ShieldCheck, 
  CheckCircle2, 
  XCircle, 
  Database, 
  AlertTriangle, 
  LogOut, 
  Plus, 
  RefreshCw, 
  UserCheck, 
  MapPin, 
  User, 
  DollarSign, 
  Clock, 
  Sparkles,
  Zap,
  Check,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  auth, 
  db, 
  subscribeToPendingOrders, 
  subscribeToAcceptedOrders, 
  acceptJob, 
  updateJobStatus, 
  createDummyOrder, 
  signInWithGooglePopup, 
  signInAsGuest, 
  logoutPartner, 
  verifyConnection,
  Order,
  firebaseConfig,
  signUpWithEmail,
  signInWithEmail,
  initRecaptchaVerifier,
  sendOtpToPhoneNumber
} from './firebase';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';

export default function App() {
  // Authentication states
  const [partner, setPartner] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Multi-method Authentication states
  const [authMethod, setAuthMethod] = useState<'google_guest' | 'email' | 'phone'>('google_guest');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [confirmationResult, setConfirmationResult] = useState<any>(null);
  const [otpLoading, setOtpLoading] = useState(false);

  // Connection & DB States
  const [dbConnected, setDbConnected] = useState<boolean | null>(null);
  const [pendingOrders, setPendingOrders] = useState<Order[]>([]);
  const [acceptedOrders, setAcceptedOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState<boolean>(true);
  const [ordersError, setOrdersError] = useState<string | null>(null);

  // UI Action states
  const [actioningId, setActioningId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [creatingDummy, setCreatingDummy] = useState<boolean>(false);
  
  // Custom dummy order creator dialog state
  const [customCustomer, setCustomCustomer] = useState('');
  const [customService, setCustomService] = useState('Plumbing');
  const [customPrice, setCustomPrice] = useState('120');
  const [customAddress, setCustomAddress] = useState('');
  const [customDesc, setCustomDesc] = useState('');
  const [showSandboxForm, setShowSandboxForm] = useState(false);

  // Monitor auth status
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setPartner(user);
      setAuthLoading(false);
      // Reset errors upon auth state change
      setAuthError(null);
    }, (error) => {
      console.error("Auth state change error:", error);
      setAuthError(error.message);
      setAuthLoading(false);
    });

    // Check configuration connection
    verifyConnection().then((isConnected) => {
      setDbConnected(isConnected);
    });

    return () => unsubscribe();
  }, []);

  // Subscribe to real-time firestore lists if authenticated
  useEffect(() => {
    if (!partner) {
      setPendingOrders([]);
      setAcceptedOrders([]);
      setOrdersLoading(false);
      return;
    }

    setOrdersLoading(true);
    setOrdersError(null);

    // 1. Listen to available pending orders
    const unsubscribePending = subscribeToPendingOrders(
      (orders) => {
        setPendingOrders(orders);
        setOrdersLoading(false);
      },
      (err) => {
        console.error("Pending orders load error:", err);
        setOrdersError(err.message);
        setOrdersLoading(false);
      }
    );

    // 2. Listen to accepted/past orders for this partner
    const unsubscribeAccepted = subscribeToAcceptedOrders(
      partner.uid,
      (orders) => {
        setAcceptedOrders(orders);
      },
      (err) => {
        console.error("Accepted orders load error:", err);
      }
    );

    return () => {
      unsubscribePending();
      unsubscribeAccepted();
    };
  }, [partner]);

  // Handle toast timers
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => {
        setToastMessage(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
  };

  // Google Provider Login
  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGooglePopup();
      showToast("Signed in with Google provider successfully!");
    } catch (error: any) {
      setAuthError(error?.message || "Google Sign-In was cancelled or failed.");
    } finally {
      setAuthLoading(false);
    }
  };

  // Safe developer sandbox login (Anonymous Auth)
  const handleGuestLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInAsGuest();
      showToast("Logged in successfully as Guest Partner!");
    } catch (error: any) {
      setAuthError(error?.message || "Guest authentication failed. Please configure Firebase Auth rules.");
    } finally {
      setAuthLoading(false);
    }
  };

  // Email Submit Action (Login / Register)
  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      showToast("Please provide reference credentials.", "error");
      return;
    }
    setAuthLoading(true);
    setAuthError(null);

    try {
      if (emailMode === 'signup') {
        if (!displayName.trim()) {
          showToast("A display name is required for registration.", "error");
          setAuthLoading(false);
          return;
        }
        await signUpWithEmail(email.trim(), password.trim(), displayName.trim());
        showToast("Signed up and profile created successfully!");
      } else {
        await signInWithEmail(email.trim(), password.trim());
        showToast("Signed in successfully via email!");
      }
    } catch (err: any) {
      console.error(err);
      setAuthError(err.message || "Email authentication failed. Check configuration and credentials.");
    } finally {
      setAuthLoading(false);
    }
  };

  // Trigger Phone verification SMS
  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneNumber.trim()) {
      showToast("Please specify a phone number (e.g., +15551234567)", "error");
      return;
    }
    setOtpLoading(true);
    setAuthError(null);

    try {
      // Clear any previous recaptcha or verifier objects to avoid duplicates
      if ((window as any).recaptchaVerifier) {
        try {
          (window as any).recaptchaVerifier.clear();
        } catch (oldErr) {
          console.warn(oldErr);
        }
      }

      const verifier = initRecaptchaVerifier('recaptcha-container');
      (window as any).recaptchaVerifier = verifier;

      const confirmation = await sendOtpToPhoneNumber(phoneNumber.trim(), verifier);
      setConfirmationResult(confirmation);
      setOtpSent(true);
      showToast("Verification code SMS has been triggered!", "success");
    } catch (err: any) {
      console.error(err);
      setAuthError(err.message || "Failed to trigger OTP. Please ensure the Phone authentication provider is enabled in the Firebase console, and your number format matches country parameters.");
      
      if ((window as any).recaptchaVerifier) {
        try {
          (window as any).recaptchaVerifier.clear();
        } catch (e) {}
      }
    } finally {
      setOtpLoading(false);
    }
  };

  // Submit SMS OTP Verification Code
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verificationCode.trim() || !confirmationResult) {
      showToast("Please enter the verification code received via SMS", "error");
      return;
    }
    setOtpLoading(true);
    setAuthError(null);

    try {
      await confirmationResult.confirm(verificationCode.trim());
      showToast("Phone number code confirmed. Sign in successful!");
    } catch (err: any) {
      console.error(err);
      setAuthError(err.message || "Invalid or expired OTP code.");
    } finally {
      setOtpLoading(false);
    }
  };

  // Sign out
  const handleSignOut = async () => {
    try {
      await logoutPartner();
      showToast("Signed out successfully.", "info");
    } catch (err: any) {
      showToast(err.message, "error");
    }
  };

  // Accept a Job
  const handleAcceptJob = async (id: string, customerName: string) => {
    if (!partner) return;
    setActioningId(id);
    try {
      await acceptJob(id, partner.uid);
      showToast(`Job for ${customerName} accepted successfully! It has been moved to your active roster.`, "success");
    } catch (err: any) {
      console.error(err);
      // Format firestore error to make it readable in the banner
      try {
        const parsed = JSON.parse(err.message);
        showToast(`Permission Denied: Unable to accept job. ${parsed.error}`, "error");
      } catch {
        showToast(`Could not accept job: ${err.message}`, "error");
      }
    } finally {
      setActioningId(null);
    }
  };

  // Complete/Cancel Active Job
  const handleUpdateJobState = async (id: string, status: 'completed' | 'cancelled') => {
    setActioningId(id);
    try {
      await updateJobStatus(id, status);
      showToast(`Job marked as ${status}!`, status === 'completed' ? 'success' : 'info');
    } catch (err: any) {
      console.error(err);
      showToast(`Error updating job: ${err.message}`, "error");
    } finally {
      setActioningId(null);
    }
  };

  // Seed standard preset order documents for the sandbox
  const handleSpawnPresetOrders = async () => {
    setCreatingDummy(true);
    const presets = [
      {
        customerName: "Sneha Sharma",
        serviceType: "Plumbing",
        price: 180,
        address: "Apartment 15C, Crystal Heights, Sector 45",
        description: "Kitchen basin leak. Water flowing persistently beneath cabinet. Requires immediate pipeline repair.",
        status: 'pending' as const
      },
      {
        customerName: "Rakesh Patel",
        serviceType: "Electrical",
        price: 120,
        address: "Villa 22, Green Meadows Blvd",
        description: "Exhaust fan shorting circuit breakers when powered. Needs wiring diagnostics and panel tuning.",
        status: 'pending' as const
      },
      {
        customerName: "Amina Khan",
        serviceType: "Cleaning",
        price: 95,
        address: "7th Avenue Elite Office Suite 305",
        description: "Post-renovation deep cleaning. Dust evacuation from workspace partitions, glass panels, carpets.",
        status: 'pending' as const
      },
      {
        customerName: "Vikram Malhotra",
        serviceType: "Handyman",
        price: 150,
        address: "B-804 Magnolia Gardens, Lane 3",
        description: "Smart wall-screen alignment, heavy floating shelf attachment, and lock cylinder replacement on security gate.",
        status: 'pending' as const
      }
    ];

    try {
      // Create them sequentially
      for (const preset of presets) {
        await createDummyOrder(preset);
      }
      showToast("Spawned 4 pending service orders into Firestore. Watch them update in real-time below!", "success");
    } catch (err: any) {
      showToast(`Failed to create template orders: ${err.message}`, "error");
    } finally {
      setCreatingDummy(false);
    }
  };

  // Handle custom manual sandbox order submit
  const handleCreateCustomOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customCustomer.trim() || !customAddress.trim() || !customPrice) {
      showToast("Please fill in Customer Name, Address, and Price", "error");
      return;
    }

    setCreatingDummy(true);
    try {
      await createDummyOrder({
        customerName: customCustomer.trim(),
        serviceType: customService,
        price: parseFloat(customPrice) || 50,
        address: customAddress.trim(),
        description: customDesc.trim() || "Regular service request details provided by customer.",
        status: 'pending'
      });
      showToast(`Successfully created pending job for ${customCustomer}!`, "success");
      // reset form
      setCustomCustomer('');
      setCustomAddress('');
      setCustomDesc('');
      setShowSandboxForm(false);
    } catch (err: any) {
      showToast(`Error creating order: ${err.message}`, "error");
    } finally {
      setCreatingDummy(false);
    }
  };

  // Custom helper to get a beautiful themed badge/icon for each service type
  const getServiceBadgeAndTheme = (type: string) => {
    const norm = type.toLowerCase();
    if (norm.includes('plumb')) {
      return {
        icon: <Wrench className="w-5 h-5 text-blue-600" />,
        bg: "bg-blue-50 border-blue-100",
        labelColor: "text-blue-800",
        pillBg: "bg-blue-100 text-blue-800",
        accent: "border-l-4 border-l-blue-600"
      };
    } else if (norm.includes('elect')) {
      return {
        icon: <Zap className="w-5 h-5 text-amber-500" />,
        bg: "bg-amber-50 border-amber-100",
        labelColor: "text-amber-800",
        pillBg: "bg-amber-100 text-amber-800",
        accent: "border-l-4 border-l-amber-500"
      };
    } else if (norm.includes('clean')) {
      return {
        icon: <Clock className="w-5 h-5 text-teal-600" />,
        bg: "bg-teal-50 border-teal-100",
        labelColor: "text-teal-800",
        pillBg: "bg-teal-100 text-teal-800",
        accent: "border-l-4 border-l-teal-500"
      };
    } else {
      return {
        icon: <Sparkles className="w-5 h-5 text-indigo-600" />,
        bg: "bg-indigo-50 border-indigo-100",
        labelColor: "text-indigo-800",
        pillBg: "bg-indigo-100 text-indigo-800",
        accent: "border-l-4 border-l-indigo-500"
      };
    }
  };

  // Calculate sum of active earnings
  const completedCount = acceptedOrders.filter(o => o.status === 'completed').length;
  const activeCount = acceptedOrders.filter(o => o.status === 'accepted').length;
  const totalEarnings = acceptedOrders
    .filter(o => o.status === 'completed')
    .reduce((sum, current) => sum + current.price, 0);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans select-none pb-20">
      
      {/* Toast Notifier */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3.5 rounded-xl shadow-xl border flex items-center gap-3 backdrop-blur-md max-w-md w-[90%]"
            style={{
              backgroundColor: toastMessage.type === 'error' ? '#fef2f2' : toastMessage.type === 'info' ? '#f0f9ff' : '#f0fdf4',
              borderColor: toastMessage.type === 'error' ? '#fecaca' : toastMessage.type === 'info' ? '#bae6fd' : '#bbf7d0',
              color: toastMessage.type === 'error' ? '#991b1b' : toastMessage.type === 'info' ? '#075985' : '#166534',
            }}
          >
            {toastMessage.type === 'error' ? (
              <XCircle className="w-5 h-5 flex-shrink-0" />
            ) : toastMessage.type === 'info' ? (
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            )}
            <p className="text-sm font-medium">{toastMessage.text}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container */}
      {!partner ? (
        /* SATE_SIGNED_OUT: Modern Onboarding Gate */
        <div className="flex-1 flex flex-col items-center justify-center p-6 min-h-[90vh]">
          {/* Main Card */}
          <motion.div 
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="w-full max-w-xl bg-white rounded-3xl border border-slate-100 p-8 shadow-sm flex flex-col items-center relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-full h-[6px] bg-gradient-to-r from-emerald-400 via-teal-500 to-indigo-600"></div>

            {/* Glowing Logo Circle */}
            <div className="p-4 bg-emerald-50 rounded-2xl mb-5 flex items-center justify-center border border-emerald-100">
              <UserCheck className="w-8 h-8 text-emerald-600 animate-pulse" />
            </div>

            <h1 className="text-2xl font-bold text-slate-900 tracking-tight text-center mb-2">
              Partner Gateway Portal
            </h1>
            <p className="text-sm text-slate-500 text-center mb-6 max-w-md leading-relaxed">
              Accept real-time jobs, coordinate on-demand services, and log payouts instantly with our zero-latency connection.
            </p>

            {/* Config & Security Banner status */}
            <div className="w-full p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-3 mb-8">
              <Database className="w-5 h-5 text-teal-600 flex-shrink-0 mt-0.5" />
              <div className="flex-1 text-xs">
                <span className="font-semibold text-slate-700 block mb-0.5">Firebase Connection Target</span>
                <span className="font-mono text-slate-500 bg-slate-200/50 px-1.5 py-0.5 rounded break-all select-all">
                  {firebaseConfig.projectId}
                </span>

                <div className="mt-2 flex items-center gap-1.5 text-xs">
                  <div className={`w-2 h-2 rounded-full ${dbConnected === true ? 'bg-emerald-500' : dbConnected === false ? 'bg-amber-500' : 'bg-slate-300 animate-ping'}`} />
                  <span className="text-slate-500">
                    {dbConnected === true ? "Connection established" : dbConnected === false ? "Connection failed" : "Ping testing status..."}
                  </span>
                </div>
              </div>
            </div>

            {/* Auth Tab Selectors */}
            <div className="w-full grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => { setAuthMethod('google_guest'); setAuthError(null); }}
                className={`py-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-all cursor-pointer ${authMethod === 'google_guest' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-550 hover:text-slate-800'}`}
              >
                Google & Demo
              </button>
              <button
                type="button"
                onClick={() => { setAuthMethod('email'); setAuthError(null); }}
                className={`py-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-all cursor-pointer ${authMethod === 'email' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-550 hover:text-slate-800'}`}
              >
                Email & Pass
              </button>
              <button
                type="button"
                onClick={() => { setAuthMethod('phone'); setAuthError(null); }}
                className={`py-2 text-[11px] sm:text-xs font-semibold rounded-lg transition-all cursor-pointer ${authMethod === 'phone' ? 'bg-white text-slate-900 shadow-xs font-bold' : 'text-slate-550 hover:text-slate-800'}`}
              >
                Phone Number
              </button>
            </div>

            {/* Tab Contents */}
            <div className="w-full min-h-[160px]">
              {authMethod === 'google_guest' && (
                <div className="space-y-3.5">
                  <button
                    type="button"
                    onClick={handleGoogleLogin}
                    disabled={authLoading}
                    className="w-full flex items-center justify-center gap-3 bg-white border border-slate-200 hover:border-slate-300 text-slate-800 font-medium py-3 rounded-xl transition duration-150 disabled:opacity-50 hover:bg-slate-50 cursor-pointer shadow-xs text-sm"
                  >
                    <svg className="w-5 h-5" viewBox="0 0 24 24">
                      <path fill="#EA4335" d="M12.24 10.285V14.4h6.887c-.275 1.565-1.88 4.604-6.887 4.604-4.33 0-7.859-3.578-7.859-8s3.53-8 7.859-8c2.46 0 4.105 1.025 5.047 1.926l3.245-3.125C18.252 1.924 15.44.975 12.24.975c-6.082 0-11 4.918-11 11s4.918 11 11 11c6.352 0 10.556-4.47 10.556-10.743 0-.72-.077-1.272-.175-1.649H12.24z"/>
                    </svg>
                    Sign In with Google Account
                  </button>

                  <button
                    type="button"
                    onClick={handleGuestLogin}
                    disabled={authLoading}
                    className="w-full flex items-center justify-center gap-2 bg-slate-900 border border-transparent hover:bg-slate-800 text-white font-medium py-3 rounded-xl transition duration-150 cursor-pointer shadow-md text-sm"
                  >
                    <Zap className="w-4 h-4 text-emerald-400 fill-emerald-400" />
                    Sign In as Guest Partner (Demo Mode)
                  </button>
                </div>
              )}

              {authMethod === 'email' && (
                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                    <span className="text-xs text-slate-400 font-medium">
                      {emailMode === 'signin' ? "Welcome back" : "Create partner gateway"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode(emailMode === 'signin' ? 'signup' : 'signin');
                        setAuthError(null);
                      }}
                      className="text-xs font-semibold text-indigo-650 hover:text-indigo-800 transition cursor-pointer"
                    >
                      {emailMode === 'signin' ? "Create Account" : "Use Existing Login"}
                    </button>
                  </div>

                  {emailMode === 'signup' && (
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-650 mb-1 uppercase tracking-wide">Business Display Name</label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="e.g., QuickPlumb Services"
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-650 mb-1 uppercase tracking-wide">Email Address</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="partner@youragency.com"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-655 mb-1 uppercase tracking-wide">Security Password</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl transition cursor-pointer shadow-xs text-sm disabled:opacity-50"
                  >
                    {authLoading ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        Processing Secure Request...
                      </>
                    ) : (
                      emailMode === 'signin' ? "Sign In Credentials" : "Create Provider Account"
                    )}
                  </button>
                </form>
              )}

              {authMethod === 'phone' && (
                <div className="space-y-3.5">
                  {/* Invisible Recaptcha Mount Point */}
                  <div id="recaptcha-container" className="invisible max-h-0 overflow-hidden"></div>

                  {!otpSent ? (
                    <form onSubmit={handleSendOtp} className="space-y-3.5">
                      <div className="pb-1.5 border-b border-slate-100">
                        <span className="text-xs text-slate-450 leading-relaxed font-medium">
                          Verify with country code (e.g., <code className="bg-slate-100 px-1 py-0.2 rounded font-semibold text-[11px]">+1XXXXXXXXXX</code> or <code className="bg-slate-100 px-1 py-0.2 rounded font-semibold text-[11px]">+91XXXXXXXXXX</code>)
                        </span>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1 uppercase tracking-wide">Mobile Phone Number</label>
                        <input
                          type="tel"
                          required
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="e.g., +16505551234"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                        />
                      </div>

                      <div className="bg-amber-50/70 border border-amber-100 rounded-xl p-3 text-xs text-amber-900 leading-relaxed flex gap-2">
                        <Check className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                        <div>
                          <strong>Testing Tip:</strong> To bypass actual SMS quotas, add high-speed Sandbox numbers (e.g. <code className="bg-amber-100 px-1 py-0.2 rounded font-semibold font-mono font-bold text-[11px] select-all">+16505551234</code>) with key OTP codes (e.g. <code className="bg-amber-100 px-1 py-0.2 rounded font-semibold font-mono font-bold text-[11px] select-all">123456</code>) in your Firebase Authentication Console.
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={otpLoading}
                        className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-xl transition cursor-pointer shadow-xs text-sm disabled:opacity-50"
                      >
                        {otpLoading ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            Sending Verification SMS...
                          </>
                        ) : (
                          "Send Verification SMS"
                        )}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleVerifyOtp} className="space-y-3.5">
                      <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                        <span className="text-xs text-slate-500">
                          OTP trigger sent to <span className="font-mono bg-slate-100 px-1.5 py-0.5 rounded text-[11px] font-bold text-slate-800">{phoneNumber}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setVerificationCode('');
                            setConfirmationResult(null);
                            setAuthError(null);
                          }}
                          className="text-xs font-semibold text-indigo-650 hover:text-indigo-850 transition cursor-pointer"
                        >
                          Change Number
                        </button>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1 uppercase tracking-wide">6-Digit Verification Code</label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={verificationCode}
                          onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ''))}
                          placeholder="123456"
                          className="w-full px-3 py-2 border border-slate-200 rounded-lg text-center tracking-[0.25em] text-lg font-bold font-mono focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={otpLoading}
                        className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 rounded-xl transition cursor-pointer shadow-xs text-sm disabled:opacity-50"
                      >
                        {otpLoading ? (
                          <>
                            <RefreshCw className="w-4 h-4 animate-spin" />
                            Authenticating Code...
                          </>
                        ) : (
                          "Confirm OTP & Register"
                        )}
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>

            {/* Error logs */}
            {authError && (
              <div className="mt-5 w-full bg-red-50 border border-red-100 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-red-800">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600 mt-0.5" />
                <div>
                  <strong className="block font-semibold mb-0.5">Authorization Error</strong>
                  <p className="font-mono leading-normal break-all">{authError}</p>
                </div>
              </div>
            )}
          </motion.div>
        </div>
      ) : (
        /* LOGGED_IN_STATE: Full Operations Panel */
        <div className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
          
          {/* Header Row */}
          <div className="bg-white rounded-3xl border border-slate-100 p-5 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center justify-center flex-shrink-0">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold text-base shadow-sm">
                  {partner.displayName ? partner.displayName[0].toUpperCase() : "P"}
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-semibold text-slate-800 text-lg leading-tight">
                    {partner.displayName || "Demo Partner"}
                  </h2>
                  <span className="bg-emerald-100 text-emerald-800 text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full">
                    {partner.isAnonymous ? "Guest Mode" : "Verified Provider"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5 text-xs text-slate-500 font-mono">
                  <span className="font-medium">Partner ID:</span>
                  <span className="bg-slate-50 border border-slate-100 px-1.5 py-0.2 rounded select-all break-all max-w-[150px] sm:max-w-none truncate sm:overflow-visible">
                    {partner.uid}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 w-full md:w-auto justify-end">
              <span className="text-xs text-slate-400 hidden xl:inline-block font-mono">
                Project Target: {firebaseConfig.projectId}
              </span>
              <button
                onClick={handleSignOut}
                className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-medium px-4.5 py-2.5 rounded-xl text-sm transition-all duration-150 cursor-pointer"
              >
                <LogOut className="w-4 h-4 text-slate-500" />
                Sign Out
              </button>
            </div>
          </div>

          {/* KPI Statistics Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs flex items-center gap-4">
              <div className="w-11 h-11 bg-orange-50 border border-orange-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Clock className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Available Pending Jobs</span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">
                  {pendingOrders.length}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs flex items-center gap-4">
              <div className="w-11 h-11 bg-blue-50 border border-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <Wrench className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <span className="text-xs text-slate-500 block font-sans">Active Claimed Jobs</span>
                <span className="text-2xl font-bold text-slate-900 tracking-tight">
                  {activeCount}
                </span>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs flex items-center gap-4">
              <div className="w-11 h-11 bg-emerald-50 border border-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <DollarSign className="w-5 h-5 text-emerald-600" />
              </div>
              <div>
                <span className="text-xs text-slate-500 block">Logged Earnings</span>
                <span className="text-2xl font-bold text-slate-950 tracking-tight font-mono text-emerald-600">
                  ${totalEarnings.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Master Panels Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            
            {/* LEFT COLUMN (8 cols): Available real-time orders */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                    Real-Time Orders Feed
                  </h3>
                  <p className="text-xs text-slate-500">
                    Listening to <code className="bg-slate-100 px-1 py-0.2 rounded font-mono text-[11px]">orders</code> collection where status is <span className="text-orange-600 font-semibold font-mono">"pending"</span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-medium">
                  <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Real-time onSnapshot Active</span>
                </div>
              </div>

              {/* Error banner */}
              {ordersError && (
                <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex gap-3 text-red-800 text-sm">
                  <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-semibold mb-1">Firestore Snapshot Connection Blocked</h4>
                    <p className="text-xs leading-relaxed mb-3 opacity-90">{ordersError}</p>
                    <div className="bg-white/80 border border-red-100 p-3 rounded-lg text-[11px] font-mono leading-tight space-y-1">
                      <span className="block text-slate-700 font-bold mb-1">Suggested Debugging Checklist:</span>
                      <span>1. Ensure Rule is deployed matches `/orders`</span>
                      <br/>
                      <span>2. Enforce verified credentials, or allow access to demo ID in <code className="bg-slate-100 p-0.5 rounded text-[10px]">firestore.rules</code></span>
                      <br/>
                      <span>3. Ensure target is initialized with proper app configs</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Real-time Order Cards */}
              <AnimatePresence mode="popLayout">
                {ordersLoading ? (
                  <div className="bg-white border border-slate-100 rounded-3xl p-10 flex flex-col items-center justify-center text-slate-400 gap-3">
                    <RefreshCw className="w-7 h-7 animate-spin text-slate-300" />
                    <span className="text-sm font-medium">Fetching available service orders...</span>
                  </div>
                ) : pendingOrders.length === 0 ? (
                  /* EMPTY_PENDING_STATE */
                  <motion.div 
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="bg-white border border-slate-1003 rounded-3xl p-10 flex flex-col items-center justify-center text-center shadow-xs"
                  >
                    <div className="w-14 h-14 bg-slate-50 border border-slate-100 rounded-2xl mb-4.5 flex items-center justify-center text-slate-400">
                      <Sparkles className="w-6 h-6 text-slate-300" />
                    </div>
                    <h4 className="font-semibold text-slate-800 text-base mb-1">No Pending Service Orders</h4>
                    <p className="text-sm text-slate-500 max-w-sm mb-6 leading-relaxed">
                      All incoming client orders have been accepted! Use our sandbox controls below to generate hot pending orders right inside your Firestore.
                    </p>
                    <button
                      onClick={handleSpawnPresetOrders}
                      disabled={creatingDummy}
                      className="bg-emerald-600 hover:bg-emerald-500 hover:scale-[1.01] text-white px-5 py-2.5 rounded-xl font-medium tracking-wide text-xs transition-all shadow-sm flex items-center gap-2 cursor-pointer"
                    >
                      {creatingDummy ? (
                        <RefreshCw className="w-4.5 h-4.5 animate-spin" />
                      ) : (
                        <Plus className="w-4.5 h-4.5" />
                      )}
                      Populate Demo Orders Stack
                    </button>
                  </motion.div>
                ) : (
                  <div className="space-y-4">
                    {pendingOrders.map((order) => {
                      const theme = getServiceBadgeAndTheme(order.serviceType);
                      const formattedTime = order.createdAt?.seconds 
                        ? new Date(order.createdAt.seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        : "just now";

                      return (
                        <motion.div
                          key={order.id}
                          layoutId={order.id}
                          initial={{ opacity: 0, scale: 0.95 }}
                          animate={{ opacity: 1, scale: 1 }}
                          exit={{ opacity: 0, scale: 0.95, y: -20 }}
                          transition={{ duration: 0.2 }}
                          className={`bg-white rounded-2xl border border-slate-100 ${theme.accent} p-5 shadow-xs flex flex-col justify-between gap-4 transition-all duration-200 hover:shadow-sm`}
                        >
                          <div className="flex gap-4 items-start">
                            {/* Service Type Icon */}
                            <div className={`p-3 rounded-xl border flex-shrink-0 ${theme.bg}`}>
                              {theme.icon}
                            </div>

                            {/* Main Body */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2 flex-wrap mb-1.5">
                                <span className={`text-[11px] font-bold tracking-wider uppercase px-2 py-0.5 rounded-md ${theme.pillBg}`}>
                                  {order.serviceType}
                                </span>
                                
                                <span className="text-xs text-slate-400 flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {formattedTime}
                                </span>
                              </div>

                              <h4 className="font-bold text-slate-800 text-base mb-1 truncate">
                                {order.customerName}
                              </h4>

                              {/* Description details */}
                              {order.description && (
                                <p className="text-xs text-slate-600 block mb-3 font-normal leading-relaxed break-words line-clamp-2">
                                  {order.description}
                                </p>
                              )}

                              {/* Address */}
                              <div className="flex items-start gap-1.5 text-xs text-slate-500 mb-1">
                                <MapPin className="w-4 h-4 text-slate-400 mt-0.5 flex-shrink-0" />
                                <span className="leading-relaxed truncate">{order.address}</span>
                              </div>
                            </div>
                          </div>

                          {/* Action footer */}
                          <div className="border-t border-slate-100/80 pt-4 flex items-center justify-between gap-4">
                            <div>
                              <span className="text-[10px] uppercase tracking-wider text-slate-400 block font-semibold">Payout Rate</span>
                              <span className="text-lg font-bold text-emerald-600 tracking-tight font-mono">
                                ${order.price.toFixed(2)}
                              </span>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleAcceptJob(order.id, order.customerName)}
                              disabled={actioningId !== null}
                              className="bg-slate-900 border border-transparent hover:bg-slate-800 text-white text-xs font-semibold px-5 py-2.5 rounded-xl transition duration-150 disabled:opacity-50 flex items-center gap-1.5 shadow-sm hover:scale-[1.01] cursor-pointer"
                            >
                              {actioningId === order.id ? (
                                <>
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  Claiming...
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  Accept Job
                                </>
                              )}
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </AnimatePresence>

              {/* Developer Sandbox Section */}
              <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-xs mt-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <Database className="w-4 h-4 text-indigo-500" />
                      Developer Operations & Sandbox
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Populate client requests instant-cast to trigger the real-time listener
                    </p>
                  </div>

                  <button
                    onClick={() => setShowSandboxForm(!showSandboxForm)}
                    className="text-indigo-600 hover:text-indigo-800 text-xs font-semibold px-3 py-1 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition"
                  >
                    {showSandboxForm ? "Hide Form" : "Custom Order"}
                  </button>
                </div>

                {showSandboxForm ? (
                  <form onSubmit={handleCreateCustomOrder} className="space-y-3.5 animate-fadeIn">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Customer Name</label>
                        <input
                          type="text"
                          required
                          value={customCustomer}
                          onChange={(e) => setCustomCustomer(e.target.value)}
                          placeholder="e.g. John Doe"
                          className="w-full text-xs font-medium border border-slate-200 outline-none rounded-xl p-2.5 bg-slate-50 focus:bg-white focus:border-slate-300 transition"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Service category</label>
                        <select
                          value={customService}
                          onChange={(e) => setCustomService(e.target.value)}
                          className="w-full text-xs border border-slate-200 outline-none rounded-xl p-2.5 bg-slate-50 focus:bg-white focus:border-slate-300 transition font-medium"
                        >
                          <option value="Plumbing">🚰 Plumbing Repair</option>
                          <option value="Electrical">⚡ Electrical Tuneup</option>
                          <option value="Cleaning">🧹 Deep Clean Office</option>
                          <option value="Handyman">🔨 Handyman Tasks</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Service Street Address</label>
                        <input
                          type="text"
                          required
                          value={customAddress}
                          onChange={(e) => setCustomAddress(e.target.value)}
                          placeholder="e.g. Villa 14, Lotus Gardens"
                          className="w-full text-xs font-medium border border-slate-200 outline-none rounded-xl p-2.5 bg-slate-50 focus:bg-white focus:border-slate-300 transition"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Payout Price ($)</label>
                        <input
                          type="number"
                          required
                          value={customPrice}
                          onChange={(e) => setCustomPrice(e.target.value)}
                          placeholder="150"
                          min="1"
                          className="w-full text-xs font-medium border border-slate-200 outline-none rounded-xl p-2.5 bg-slate-50 focus:bg-white focus:border-slate-300 transition font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">Short Description</label>
                      <textarea
                        value={customDesc}
                        onChange={(e) => setCustomDesc(e.target.value)}
                        placeholder="Detail specific job request guidelines or customer specifications..."
                        className="w-full text-xs font-medium border border-slate-200 outline-none rounded-xl p-2.5 bg-slate-50 focus:bg-white focus:border-slate-300 transition h-16 resize-none"
                      />
                    </div>

                    <div className="flex justify-end gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowSandboxForm(false)}
                        className="text-xs font-semibold px-4 py-2 border border-slate-200 rounded-xl hover:bg-slate-50 transition"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={creatingDummy}
                        className="bg-slate-900 text-white text-xs font-semibold px-5.5 py-2.5 rounded-xl hover:bg-slate-800 transition disabled:opacity-50"
                      >
                        {creatingDummy ? "Spawning..." : "Inject Pending Order"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-1">
                    <p className="text-xs text-slate-500 leading-relaxed max-w-sm">
                      Need fast demo data to test claim/updates? One-click adds high-fidelity orders with addresses & services directly.
                    </p>
                    <button
                      onClick={handleSpawnPresetOrders}
                      disabled={creatingDummy}
                      className="w-full sm:w-auto flex-shrink-0 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs px-4.5 py-2.5 rounded-xl border border-indigo-100/50 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-indigo-500" />
                      Spawn 4 Preset Orders
                    </button>
                  </div>
                )}
              </div>

            </div>

            {/* RIGHT COLUMN (5 cols): Partner's accepted active jobs */}
            <div className="lg:col-span-5 flex flex-col gap-5">
              
              <div>
                <h3 className="text-lg font-bold text-slate-900 tracking-tight">
                  My Active Jobs
                </h3>
                <p className="text-xs text-slate-500">
                  Services accepted by you or successfully completed
                </p>
              </div>

              {acceptedOrders.length === 0 ? (
                /* EMPTY_MY_JOBS */
                <div className="bg-white border border-slate-100 rounded-3xl p-8 flex flex-col items-center justify-center text-center text-slate-400 shadow-xs">
                  <div className="w-12 h-12 bg-indigo-50/50 border border-slate-100 rounded-xl mb-3.5 flex items-center justify-center text-indigo-500">
                    <User className="w-5 h-5 text-indigo-400" />
                  </div>
                  <h4 className="font-semibold text-slate-700 text-xs mb-0.5">Roster is empty</h4>
                  <p className="text-[11px] text-slate-400 max-w-xs">
                    Claim a pending order from the left table feed to begin acting as the service provider!
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {acceptedOrders.map((order) => {
                    const statusConfig = {
                      accepted: {
                        label: "Active / Claimed",
                        color: "bg-blue-100 text-blue-800 border-blue-200",
                        dot: "bg-blue-500"
                      },
                      completed: {
                        label: "Completed",
                        color: "bg-emerald-100 text-emerald-800 border-emerald-200",
                        dot: "bg-emerald-500"
                      },
                      cancelled: {
                        label: "Cancelled",
                        color: "bg-rose-100 text-rose-800 border-rose-200",
                        dot: "bg-rose-500"
                      }
                    }[order.status];

                    return (
                      <motion.div
                        key={order.id}
                        layoutId={`active-${order.id}`}
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className={`bg-white rounded-2xl border p-4 shadow-xs transition ${
                          order.status === 'accepted' ? 'border-indigo-100 bg-indigo-50/5' : 'border-slate-100 opacity-75'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2 mb-2">
                          <div>
                            <span className="text-[11px] font-mono font-semibold text-slate-400 uppercase tracking-wide block">
                              {order.serviceType}
                            </span>
                            <h4 className="font-bold text-slate-800 text-sm">
                              {order.customerName}
                            </h4>
                          </div>

                          <div className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusConfig.color} flex items-center gap-1.5`}>
                            <div className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
                            {statusConfig.label}
                          </div>
                        </div>

                        {/* address */}
                        <p className="text-xs text-slate-500 flex items-center gap-1 mb-3.5 select-all font-sans">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                          <span className="truncate">{order.address}</span>
                        </p>

                        <div className="flex items-center justify-between border-t border-slate-100/80 pt-3">
                          <span className="text-xs font-mono font-bold text-slate-700">
                            Payout: <span className="text-emerald-600">${order.price.toFixed(2)}</span>
                          </span>

                          <div className="flex items-center gap-2">
                            {order.status === 'accepted' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateJobState(order.id, 'cancelled')}
                                  disabled={actioningId !== null}
                                  className="p-1 px-2.5 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-bold rounded-lg border border-rose-100 transition cursor-pointer"
                                  title="Cancel work on this order"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUpdateJobState(order.id, 'completed')}
                                  disabled={actioningId !== null}
                                  className="p-1 px-2.5 bg-emerald-600 text-white hover:bg-emerald-500 text-[11px] font-bold rounded-lg transition-all duration-150 flex items-center gap-1 cursor-pointer"
                                  title="Mark service job completed successfully"
                                >
                                  <CheckCircle2 className="w-3 h-3" />
                                  Complete
                                </button>
                              </>
                            )}

                            {order.status !== 'accepted' && (
                              <span className="text-[10px] font-mono text-slate-400 capitalize bg-slate-50 px-2 py-0.5 rounded border border-slate-100">
                                History Logued
                              </span>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>

          </div>

        </div>
      )}
    </div>
  );
}

// Inline Mock Info Component to avoid icon bundle error in certain frameworks
function AlertSquareInfo(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="18" height="18" x="3" y="3" rx="2" />
      <path d="M12 16v-4" />
      <path d="M12 8h.01" />
    </svg>
  );
}
