import { initializeApp } from 'firebase/app';
import { 
  getAuth, 
  GoogleAuthProvider, 
  signInWithPopup, 
  signInAnonymously, 
  signOut, 
  User,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  ConfirmationResult
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, collection, query, where, onSnapshot, updateDoc, serverTimestamp, setDoc } from 'firebase/firestore';

// User-provided Firebase Configuration
export const firebaseConfig = {
  apiKey: "AIzaSyChvwRUt66kMSgzCMiQskcqsvwDXIl5KVA",
  authDomain: "jobhikarwalo-v2.firebaseapp.com",
  projectId: "jobhikarwalo-v2",
  storageBucket: "jobhikarwalo-v2.firebasestorage.app",
  messagingSenderId: "880661750116",
  appId: "1:880661750116:web:055a8994dfad4217705a71",
  measurementId: "G-JYBM5NNKPX"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);

// Authentication Providers
export const googleProvider = new GoogleAuthProvider();

// Error Handling Infrastructure (From firebase-integration SKILL.md)
export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid || null,
      email: auth.currentUser?.email || null,
      emailVerified: auth.currentUser?.emailVerified || null,
      isAnonymous: auth.currentUser?.isAnonymous || null,
      tenantId: auth.currentUser?.tenantId || null,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error Detailed Logs:', JSON.stringify(errInfo, null, 2));
  throw new Error(JSON.stringify(errInfo));
}

// Connection check verification on boot
export async function verifyConnection(): Promise<boolean> {
  const pathForTest = 'test/connection';
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("Firebase connection response received successfully.");
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your network and Firebase configuration. The client is offline.");
    } else {
      console.warn("Connection test done. Note: It may get a missing document error which is normal if 'test' collection is empty.", error);
    }
    return false;
  }
}

// Sign-In Google
export async function signInWithGooglePopup(): Promise<User> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Google login failed:", error);
    throw error;
  }
}

// Sign-In Anonymously (ideal fallback if Google popup is blocked or for fast testing inside preview sandbox)
export async function signInAsGuest(): Promise<User> {
  try {
    const result = await signInAnonymously(auth);
    return result.user;
  } catch (error) {
    console.error("Guest login failed:", error);
    throw error;
  }
}

// Sign Up with Email and Password
export async function signUpWithEmail(email: string, password: string, displayName: string): Promise<User> {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(cred.user, { displayName });
    return cred.user;
  } catch (error) {
    console.error("Email and Password registration failed:", error);
    throw error;
  }
}

// Sign In with Email and Password
export async function signInWithEmail(email: string, password: string): Promise<User> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email, password);
    return cred.user;
  } catch (error) {
    console.error("Email login failed:", error);
    throw error;
  }
}

// Setup invisible reCAPTCHA for Phone Authentication
export function initRecaptchaVerifier(elementId: string): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, elementId, {
    size: 'invisible',
    callback: () => {
      console.log('reCAPTCHA completed successfully.');
    }
  });
}

// Send SMS OTP confirmation code to user's phone number
export async function sendOtpToPhoneNumber(phoneNumber: string, verifier: RecaptchaVerifier): Promise<ConfirmationResult> {
  try {
    return await signInWithPhoneNumber(auth, phoneNumber, verifier);
  } catch (error) {
    console.error("Failed to send OTP to phone number:", error);
    throw error;
  }
}

// Sign Out
export async function logoutPartner(): Promise<void> {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Logout failed:", error);
    throw error;
  }
}

// Struct of Order document
export interface Order {
  id: string;
  customerName: string;
  serviceType: string;
  price: number;
  address: string;
  status: 'pending' | 'accepted' | 'completed' | 'cancelled';
  partnerId: string | null;
  createdAt: any; // Firestore Timestamp
  acceptedAt?: any; // Firestore Timestamp
  description?: string;
}

// Add a test order (Allows testing of accepting orders when collection is initially empty)
export async function createDummyOrder(orderData: Omit<Order, 'id' | 'createdAt' | 'partnerId'>): Promise<void> {
  const collectionName = 'orders';
  try {
    const newDocRef = doc(collection(db, collectionName));
    const payload = {
      ...orderData,
      partnerId: null,
      createdAt: serverTimestamp()
    };
    await setDoc(newDocRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${collectionName}/${orderData.customerName}`);
  }
}

// Real-time listener for pending orders
export function subscribeToPendingOrders(onUpdate: (orders: Order[]) => void, onError: (error: Error) => void) {
  const collectionName = 'orders';
  const q = query(collection(db, collectionName), where('status', '==', 'pending'));
  
  return onSnapshot(q, (snapshot) => {
    const orders: Order[] = [];
    snapshot.forEach((snapshotDoc) => {
      const data = snapshotDoc.data();
      orders.push({
        id: snapshotDoc.id,
        ...data,
      } as Order);
    });
    // Sort locally by creation timestamp (descending or ascending)
    orders.sort((a, b) => {
      const tA = a.createdAt?.seconds || 0;
      const tB = b.createdAt?.seconds || 0;
      return tB - tA; // newest first
    });
    onUpdate(orders);
  }, (error) => {
    // Crucial error handle wrap
    const wrappedError = new Error(error.message);
    onError(wrappedError);
    handleFirestoreError(error, OperationType.LIST, collectionName);
  });
}

// Real-time listener for accepted orders (belonging to current partner)
export function subscribeToAcceptedOrders(partnerId: string, onUpdate: (orders: Order[]) => void, onError: (error: Error) => void) {
  const collectionName = 'orders';
  const q = query(
    collection(db, collectionName), 
    where('status', 'in', ['accepted', 'completed', 'cancelled']),
    where('partnerId', '==', partnerId)
  );
  
  return onSnapshot(q, (snapshot) => {
    const orders: Order[] = [];
    snapshot.forEach((snapshotDoc) => {
      const data = snapshotDoc.data();
      orders.push({
        id: snapshotDoc.id,
        ...data,
      } as Order);
    });
    orders.sort((a, b) => {
      const tA = a.createdAt?.seconds || 0;
      const tB = b.createdAt?.seconds || 0;
      return tB - tA;
    });
    onUpdate(orders);
  }, (error) => {
    const wrappedError = new Error(error.message);
    onError(wrappedError);
    handleFirestoreError(error, OperationType.LIST, collectionName);
  });
}

// Accept Job (Changes status pending -> accepted and stores partner ID)
export async function acceptJob(orderId: string, partnerId: string): Promise<void> {
  const docPath = `orders/${orderId}`;
  try {
    const docRef = doc(db, 'orders', orderId);
    await updateDoc(docRef, {
      status: 'accepted',
      partnerId: partnerId,
      acceptedAt: serverTimestamp()
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

// Complete/Cancel Job (changes status to completed/cancelled)
export async function updateJobStatus(orderId: string, newStatus: 'completed' | 'cancelled'): Promise<void> {
  const docPath = `orders/${orderId}`;
  try {
    const docRef = doc(db, 'orders', orderId);
    await updateDoc(docRef, {
      status: newStatus
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}
