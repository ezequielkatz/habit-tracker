import { useState, useEffect } from "react";
import { supabase } from "../supabaseClient";

export default function AuthGate({ children }) {
  const [session, setSession] = useState(undefined); // undefined = loading
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleLogin = async () => {
    setError(""); setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
    setLoading(false);
  };

  const handleRegister = async () => {
    setError(""); setLoading(true);
    if (password.length < 6) { setError("Password must be at least 6 characters."); setLoading(false); return; }
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) setError(error.message);
    else setMessage("Account created! Check your email to confirm, then log in.");
    setLoading(false);
  };

  const handleLogout = () => supabase.auth.signOut();

  // Still loading session
  if (session === undefined) {
    return (
      <div style={{ display:"flex", alignItems:"center", justifyContent:"center", minHeight:"100vh", background:"#0d0d0d" }}>
        <div style={{ color:"#555", fontFamily:"'DM Mono',monospace", fontSize:12, letterSpacing:2 }}>LOADING...</div>
      </div>
    );
  }

  // Logged in — render the app and pass session + logout
  if (session) {
    return children({ session, onLogout: handleLogout });
  }

  // Not logged in — show auth screen
  return (
    <div style={{ fontFamily:"'DM Mono',monospace", minHeight:"100vh", background:"#0d0d0d", color:"#f0ede8", display:"flex", alignItems:"center", justifyContent:"center" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Playfair+Display:wght@700;900&display=swap');
        *{box-sizing:border-box;margin:0;padding:0;}
        .auth-input{background:#1a1a1a;border:1px solid #2a2a2a;color:#f0ede8;padding:11px 14px;font-family:'DM Mono',monospace;font-size:12px;border-radius:4px;outline:none;width:100%;}
        .auth-input:focus{border-color:#c8a96e;}
        .auth-btn{background:#c8a96e;color:#0d0d0d;border:none;padding:11px;font-family:'DM Mono',monospace;font-size:11px;letter-spacing:2px;text-transform:uppercase;cursor:pointer;border-radius:4px;font-weight:500;width:100%;transition:opacity .2s;}
        .auth-btn:hover{opacity:.85;}
        .auth-btn:disabled{opacity:.4;cursor:not-allowed;}
        .auth-link{background:none;border:none;color:#c8a96e;font-family:'DM Mono',monospace;font-size:11px;cursor:pointer;text-decoration:underline;padding:0;}
      `}</style>

      <div style={{ width:"100%", maxWidth:380, padding:"0 24px" }}>
        {/* Logo */}
        <div style={{ textAlign:"center", marginBottom:40 }}>
          <div style={{ fontSize:10, letterSpacing:4, color:"#444", textTransform:"uppercase", marginBottom:8 }}>Welcome to</div>
          <h1 style={{ fontFamily:"'Playfair Display',serif", fontSize:32, fontWeight:900, letterSpacing:-1 }}>Habit Tracker</h1>
          <div style={{ width:40, height:2, background:"#c8a96e", margin:"12px auto 0" }}/>
        </div>

        {/* Mode toggle */}
        <div style={{ display:"flex", marginBottom:28, background:"#141414", borderRadius:6, padding:3, border:"1px solid #1e1e1e" }}>
          {["login","register"].map(m => (
            <button key={m} onClick={() => { setMode(m); setError(""); setMessage(""); }}
              style={{ flex:1, background:mode===m?"#c8a96e":"none", color:mode===m?"#0d0d0d":"#666", border:"none", padding:"8px", borderRadius:4, cursor:"pointer", fontFamily:"'DM Mono',monospace", fontSize:10, letterSpacing:2, textTransform:"uppercase", transition:"all .2s" }}>
              {m === "login" ? "Log In" : "Register"}
            </button>
          ))}
        </div>

        {/* Form */}
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          <input className="auth-input" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)}
            onKeyDown={e => e.key === "Enter" && (mode === "login" ? handleLogin() : handleRegister())}/>
          <input className="auth-input" type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)}
            onKeyDown={e => e.key === "Enter" && (mode === "login" ? handleLogin() : handleRegister())}/>

          {error && <div style={{ fontSize:11, color:"#e07070", padding:"8px 12px", background:"#1a1010", border:"1px solid #3a1a1a", borderRadius:4 }}>{error}</div>}
          {message && <div style={{ fontSize:11, color:"#7ec850", padding:"8px 12px", background:"#101a10", border:"1px solid #1a3a1a", borderRadius:4 }}>{message}</div>}

          <button className="auth-btn" disabled={loading || !email || !password}
            onClick={mode === "login" ? handleLogin : handleRegister}>
            {loading ? "..." : mode === "login" ? "Log In" : "Create Account"}
          </button>
        </div>

        <div style={{ textAlign:"center", marginTop:20, fontSize:11, color:"#444" }}>
          {mode === "login"
            ? <>Don't have an account? <button className="auth-link" onClick={() => { setMode("register"); setError(""); }}>Register</button></>
            : <>Already have an account? <button className="auth-link" onClick={() => { setMode("login"); setError(""); }}>Log in</button></>
          }
        </div>
      </div>
    </div>
  );
}
