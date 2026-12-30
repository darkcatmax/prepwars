import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { AuthProvider, useAuth } from './lib/auth'
import { Shell, Spinner } from './components/ui'
import AuthPage, { GoogleCallback } from './pages/AuthPage'
import HomePage from './pages/HomePage'
import LibraryPage, { BattlePage, JoinPage, PracticePage } from './pages/LibraryPage'
import GeneratePage from './pages/GeneratePage'
import ImportPage from './pages/ImportPage'
import QuizEditorPage from './pages/QuizEditorPage'
import RoomPage from './pages/RoomPage'
import MatchPage from './pages/MatchPage'
import LeaderboardPage from './pages/LeaderboardPage'
import HistoryPage from './pages/HistoryPage'
import AnalyticsPage from './pages/AnalyticsPage'
import ProfilePage from './pages/ProfilePage'

function PageFrame({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.16, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  )
}

function Protected({ children }) {
  const { profile, ready } = useAuth()
  const location = useLocation()
  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Spinner label="Loading PrepWars…" />
      </div>
    )
  }
  if (!profile) {
    const next = encodeURIComponent(`${location.pathname}${location.search}`)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  return <Shell>{children}</Shell>
}

function AnimatedRoutes() {
  const location = useLocation()
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/auth/callback" element={<GoogleCallback />} />

        <Route
          path="/"
          element={
            <Protected>
              <PageFrame>
                <HomePage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/library"
          element={
            <Protected>
              <PageFrame>
                <LibraryPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/generate"
          element={
            <Protected>
              <PageFrame>
                <GeneratePage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/import"
          element={
            <Protected>
              <PageFrame>
                <ImportPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/create"
          element={
            <Protected>
              <PageFrame>
                <QuizEditorPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/quiz/:id"
          element={
            <Protected>
              <PageFrame>
                <QuizEditorPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/practice"
          element={
            <Protected>
              <PageFrame>
                <PracticePage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/battle"
          element={
            <Protected>
              <PageFrame>
                <BattlePage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/join"
          element={
            <Protected>
              <PageFrame>
                <JoinPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/join/:code"
          element={
            <Protected>
              <PageFrame>
                <JoinPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/room/:code"
          element={
            <Protected>
              <PageFrame>
                <RoomPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/match/:id"
          element={
            <Protected>
              <PageFrame>
                <MatchPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/leaderboard"
          element={
            <Protected>
              <PageFrame>
                <LeaderboardPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/history"
          element={
            <Protected>
              <PageFrame>
                <HistoryPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/analytics"
          element={
            <Protected>
              <PageFrame>
                <AnalyticsPage />
              </PageFrame>
            </Protected>
          }
        />
        <Route
          path="/profile"
          element={
            <Protected>
              <PageFrame>
                <ProfilePage />
              </PageFrame>
            </Protected>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AnimatePresence>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AnimatedRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
