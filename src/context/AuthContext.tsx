import React, { createContext, useContext, useEffect, useState } from "react";
import { User as FirebaseUser, onAuthStateChanged, signInWithPopup, signInWithRedirect, getRedirectResult, signOut, createUserWithEmailAndPassword, signInWithEmailAndPassword, sendPasswordResetEmail } from "firebase/auth";
import { auth, googleProvider, db, handleFirestoreError, OperationType } from "../lib/firebase";
import { doc, getDoc, setDoc, updateDoc, onSnapshot, collection, addDoc } from "firebase/firestore";
import { User } from "../types";

interface AuthContextType {
  currentUser: FirebaseUser | null;
  userData: User | null;
  loading: boolean;
  signInWithGoogle: () => Promise<void>;
  signUpWithEmail: (email: string, password: string, name: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

const ADMIN_BOOTSTRAP_EMAILS = new Set([
  "fortunedomination@gmail.com",
  "bellomarvelous523@gmail.com",
]);

function isBootstrapAdminEmail(email?: string | null): boolean {
  return Boolean(email && ADMIN_BOOTSTRAP_EMAILS.has(email.toLowerCase()));
}

async function ensureGoogleUserProfile(user: FirebaseUser) {
  const userDocPath = `users/${user.uid}`;
  let userDoc;
  try {
    userDoc = await getDoc(doc(db, "users", user.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userDocPath);
  }
  if (userDoc && !userDoc.exists()) {
    const isBootstrapAdmin =
      isBootstrapAdminEmail(user.email) &&
      user.emailVerified;
    try {
      await setDoc(doc(db, "users", user.uid), {
        id: user.uid,
        email: user.email || "",
        name: user.displayName || "New User",
        role: isBootstrapAdmin ? "admin" : "customer",
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userDocPath);
    }

    try {
      await addDoc(collection(db, "notifications"), {
        userId: user.uid,
        title: "Welcome to BTNX",
        message:
          "Thanks for signing up with BTNX. You'll get updates on new drops, restocks, and seasonal offers here. Use promo code BTNX50 at checkout for 50% off.",
        type: "promo",
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, "notifications");
    }
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userData, setUserData] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubDoc: (() => void) | null = null;

    getRedirectResult(auth)
      .then(async (result) => {
        if (result?.user) {
          await ensureGoogleUserProfile(result.user);
        }
      })
      .catch(() => {
        // Ignore when no redirect flow occurred
      });

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      setLoading(false);
      if (unsubDoc) {
        unsubDoc();
        unsubDoc = null;
      }

      if (user) {
        const userDocPath = `users/${user.uid}`;
        unsubDoc = onSnapshot(
          doc(db, "users", user.uid),
          async (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data() as User;
              if (
                isBootstrapAdminEmail(user.email) &&
                user.emailVerified &&
                data.role !== "admin"
              ) {
                try {
                  await updateDoc(doc(db, "users", user.uid), { role: "admin" });
                  data.role = "admin";
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, userDocPath);
                }
              }
              setUserData(data);
            } else {
              setUserData({
                id: user.uid,
                email: user.email || "",
                name: user.displayName || "New User",
                role:
                  isBootstrapAdminEmail(user.email) && user.emailVerified
                    ? "admin"
                    : "customer",
                createdAt: new Date().toISOString(),
              });
            }
            setLoading(false);
          },
          (error) => {
            setLoading(false);
            handleFirestoreError(error, OperationType.GET, userDocPath);
          }
        );
      } else {
        setUserData(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (unsubDoc) unsubDoc();
    };
  }, []);

  const signInWithGoogle = async () => {
    googleProvider.setCustomParameters({ prompt: "select_account" });
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await ensureGoogleUserProfile(result.user);
    } catch (err: any) {
      const code = String(err?.code || "");
      if (
        code === "auth/popup-blocked" ||
        code === "auth/cancelled-popup-request" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw err;
    }
  };

  const signUpWithEmail = async (email: string, password: string, name: string) => {
    const result = await createUserWithEmailAndPassword(auth, email, password);
    const userDocPath = `users/${result.user.uid}`;
    try {
      await setDoc(doc(db, "users", result.user.uid), {
        id: result.user.uid,
        email,
        name,
        role: "customer",
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, userDocPath);
    }

    try {
      await addDoc(collection(db, "notifications"), {
        userId: result.user.uid,
        title: "Welcome to BTNX",
        message: `Hi ${name}, thanks for creating your BTNX account. You'll see order updates, restocks, and promo codes right here. Use promo code BTNX50 at checkout for 50% off.`,
        type: "promo",
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, "notifications");
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    let actualEmail = email.trim();
    if (
      actualEmail.toLowerCase() === "btnx" ||
      actualEmail.toLowerCase() === "btnx@klamby.com" ||
      actualEmail.toLowerCase() === "btnx@btnx.com"
    ) {
      actualEmail = "btnx@btnx.com";
    }

    await signInWithEmailAndPassword(auth, actualEmail, password);
  };

  const resetPassword = async (email: string) => {
    let actualEmail = email.trim();
    if (
      actualEmail.toLowerCase() === "btnx" ||
      actualEmail.toLowerCase() === "btnx@klamby.com" ||
      actualEmail.toLowerCase() === "btnx@btnx.com"
    ) {
      actualEmail = "btnx@btnx.com";
    }
    await sendPasswordResetEmail(auth, actualEmail);
  };

  const logout = async () => {
    await signOut(auth);
  };

  return (
    <AuthContext.Provider value={{ currentUser, userData, loading, signInWithGoogle, signUpWithEmail, signInWithEmail, resetPassword, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
