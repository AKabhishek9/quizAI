"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  signInWithPopup,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  sendEmailVerification,
  signOut,
} from "firebase/auth";
import { auth, googleProvider } from "@/lib/firebase";
import type { Auth, GoogleAuthProvider } from "firebase/auth";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useAuth } from "@/components/providers/auth-provider";
import { toast } from "sonner";
import Image from "next/image";
import Link from "next/link";
import { ThemeToggle } from "@/components/layout/theme-toggle";

function signInDestination() {
  const value = new URLSearchParams(window.location.search).get("returnUrl");
  if (value?.startsWith("/") && !value.startsWith("//")) {
    try {
      const url = new URL(value, window.location.origin);
      if (url.origin === window.location.origin && /^\/(dashboard|profile|leaderboard|quiz|result|settings)(\/|$)/.test(url.pathname)) {
        return url.pathname + url.search + url.hash;
      }
    } catch { /* Fall back to the dashboard for malformed links. */ }
  }
  return "/dashboard";
}

export default function LoginPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [isLogin, setIsLogin] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Only auto-redirect if the user is verified, or if they signed in via Google (which auto-verifies)
    if (user && (user.emailVerified || !user.providerData.some((p) => p.providerId === "password"))) {
      router.replace(signInDestination());
    }
  }, [user, router]);

  if (user && (user.emailVerified || !user.providerData.some(p => p.providerId === "password"))) return null;

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    if (!auth) { setError("Authentication unavailable"); setIsLoading(false); return; }
    if (!isLogin && password !== confirmPassword) {
      setError("Passwords do not match"); setIsLoading(false); return;
    }
    try {
      const safeAuth = auth as unknown as Auth;
      if (isLogin) {
        const result = await signInWithEmailAndPassword(safeAuth, email, password);
        // Block unverified email/password users
        if (!result.user.emailVerified && result.user.providerData.some((p) => p.providerId === "password")) {
          await signOut(safeAuth);
          throw new Error("Please verify your email address before signing in. Check your inbox for the verification link.");
        }
        toast.success("Signed in successfully!");
      } else {
        const result = await createUserWithEmailAndPassword(safeAuth, email, password);
        if (name) await updateProfile(result.user, { displayName: name });
        // Send native Firebase verification email
        await sendEmailVerification(result.user);
        // Sign out immediately so they can't bypass the verification
        await signOut(safeAuth);

        toast.success("Account created successfully!", {
          description: (
            <span>
              Check your inbox and spam folder for a verification link.
            </span>
          ),
          duration: Number.POSITIVE_INFINITY
        });
        setIsLogin(true); // Switch to sign-in view
        // Do not push to dashboard yet
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Something went wrong";
      // Firebase throws 'auth/invalid-credential' or similar. We can make the generic error more helpful
      if (msg.includes("verify your email")) {
        setError("Please verify your email address.");
        toast.error("Email not verified", {
          description: (
            <span>
              Please check your inbox and your <span className="font-bold text-destructive animate-pulse text-[13px] tracking-wide">SPAM FOLDER</span> for the verification link.
            </span>
          ),
          duration: Number.POSITIVE_INFINITY
        });
      } else {
        setError(msg);
        toast.error(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setError(null);
    if (!auth || !googleProvider) { setError("Google sign-in is unavailable"); setIsLoading(false); return; }
    try {
      await signInWithPopup(auth as unknown as Auth, googleProvider as unknown as GoogleAuthProvider);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email) { setError("Please enter your email address first"); return; }
    if (!auth) return;
    try {
      setIsLoading(true);
      await sendPasswordResetEmail(auth as Auth, email);
      toast.success("Password reset email sent!");
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="auth-page">
      <header className="study-wrap auth-nav">
        <Link href="/" className="wordmark"><Image src="/logo.png" alt="" width={36} height={36} />QuizAI</Link>
        <ThemeToggle className="size-10" />
      </header>
      <section className="auth-card" aria-labelledby="auth-title">
        <h1 id="auth-title" className="auth-title">{isLogin ? "Welcome back." : "Create an account."}</h1>
        <p className="auth-intro">{isLogin ? "Sign in to pick up where you left off." : "Save your quizzes and follow your progress."}</p>
        <form onSubmit={handleEmailAuth}>
          {!isLogin && <label htmlFor="name">Full name<input id="name" autoComplete="name" value={name} onChange={e => setName(e.target.value)} required /></label>}
          <label htmlFor="email">Email<input id="email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
          <div><label htmlFor="password">Password</label>
            <div className="auth-password"><input id="password" type={showPassword ? "text" : "password"} autoComplete={isLogin ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} required />
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </div>
          {!isLogin && <div><label htmlFor="confirm-password">Confirm password</label>
            <div className="auth-password"><input id="confirm-password" type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
              <button type="button" aria-label={showConfirmPassword ? "Hide confirmed password" : "Show confirmed password"} onClick={() => setShowConfirmPassword(!showConfirmPassword)}>{showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            </div>
          </div>}
          {isLogin && <button className="auth-link forgot" disabled={isLoading} type="button" onClick={handleForgotPassword}>Forgot password?</button>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="study-button" disabled={isLoading} type="submit">
            {isLoading && <Loader2 size={16} className="animate-spin" />}{isLogin ? "Sign in" : "Create account"}
          </button>
        </form>
        {isLogin && <button type="button" className="auth-google" disabled={isLoading} onClick={handleGoogleLogin}>Continue with Google</button>}
        <p className="auth-switch">{isLogin ? "New to QuizAI?" : "Already have an account?"}{" "}
          <button type="button" className="auth-link" disabled={isLoading} onClick={() => { setIsLogin(!isLogin); setError(null); }}>{isLogin ? "Sign up" : "Sign in"}</button>
        </p>
      </section>
    </main>
  );
}
