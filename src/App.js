import AuthGate from "./components/AuthGate";
import HabitTracker from "./components/HabitTracker";

export default function App() {
  return (
    <AuthGate>
      {({ session, onLogout }) => (
        <HabitTracker session={session} onLogout={onLogout} />
      )}
    </AuthGate>
  );
}
