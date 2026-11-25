import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { FullPageSpinner } from '@/components/ui/Spinner';
import AppLayout from '@/components/AppLayout';
import LoginPage from '@/pages/auth/LoginPage';
import SignupPage from '@/pages/auth/SignupPage';
import OnboardingPage from '@/pages/auth/OnboardingPage';
import DashboardPage from '@/pages/DashboardPage';
import GroupsListPage from '@/pages/groups/GroupsListPage';
import GroupDetailPage from '@/pages/groups/GroupDetailPage';
import GroupHomeTab from '@/pages/groups/GroupHomeTab';
import GroupChatTab from '@/pages/groups/GroupChatTab';
import GroupForumTab from '@/pages/groups/GroupForumTab';
import GroupResourcesTab from '@/pages/groups/GroupResourcesTab';
import GroupWikiTab from '@/pages/groups/GroupWikiTab';
import GroupWhiteboardTab from '@/pages/groups/GroupWhiteboardTab';
import GroupQuizzesTab from '@/pages/groups/GroupQuizzesTab';
import GroupSessionsTab from '@/pages/groups/GroupSessionsTab';
import GroupFeedbackTab from '@/pages/groups/GroupFeedbackTab';
import PdfAnnotationPage from '@/pages/groups/PdfAnnotationPage';
import CalendarPage from '@/pages/CalendarPage';
import ProfilePage from '@/pages/ProfilePage';
import MessagesPage from '@/pages/MessagesPage';
import ModerationPage from '@/pages/auth/ModerationPage';

function ProtectedRoute({ children }) {
  const { session, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function OnboardingGuard({ children }) {
  const { session, profile, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (!session) return <Navigate to="/login" replace />;
  if (!profile) return <Navigate to="/onboarding" replace />;
  return <>{children}</>;
}

function AdminRoute({ children }) {
  const { session, isAdmin, loading } = useAuth();
  if (loading) return <FullPageSpinner />;
  if (!session) return <Navigate to="/login" replace />;
  if (!isAdmin) return <Navigate to="/app" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Auth Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route
            path="/onboarding"
            element={
              <ProtectedRoute>
                <OnboardingPage />
              </ProtectedRoute>
            }
          />

          {/* Dashboard Route */}
          <Route
            path="/app"
            element={
              <OnboardingGuard>
                <AppLayout>
                  <DashboardPage />
                </AppLayout>
              </OnboardingGuard>
            }
          />

          {/* Groups List */}
          <Route
            path="/app/groups"
            element={
              <OnboardingGuard>
                <AppLayout>
                  <GroupsListPage />
                </AppLayout>
              </OnboardingGuard>
            }
          />

          {/* Single Group View with Nested Routes */}
          <Route
            path="/app/groups/:groupId"
            element={
              <OnboardingGuard>
                <AppLayout>
                  <GroupDetailPage />
                </AppLayout>
              </OnboardingGuard>
            }
          >
            {/* Auto-redirect /app/groups/:groupId -> /app/groups/:groupId/home */}
            <Route index element={<Navigate to="home" replace />} />

            <Route path="home" element={<GroupHomeTab />} />
            <Route path="resources" element={<GroupResourcesTab />} />
            <Route path="resources/:resourceId" element={<PdfAnnotationPage />} />
            <Route path="chat" element={<GroupChatTab />} />
            <Route path="forum" element={<GroupForumTab />} />
            <Route path="wiki" element={<GroupWikiTab />} />
            <Route path="whiteboard" element={<GroupWhiteboardTab />} />
            <Route path="quizzes" element={<GroupQuizzesTab />} />
            <Route path="sessions" element={<GroupSessionsTab />} />
            <Route path="feedback" element={<GroupFeedbackTab />} />
          </Route>

          {/* Calendar & Utility Routes */}
          <Route
            path="/app/calendar"
            element={
              <OnboardingGuard>
                <AppLayout>
                  <CalendarPage />
                </AppLayout>
              </OnboardingGuard>
            }
          />
          <Route
            path="/app/messages"
            element={
              <OnboardingGuard>
                <AppLayout>
                  <MessagesPage />
                </AppLayout>
              </OnboardingGuard>
            }
          />
          <Route
            path="/app/moderation"
            element={
              <AdminRoute>
                <AppLayout>
                  <ModerationPage />
                </AppLayout>
              </AdminRoute>
            }
          />
          <Route
            path="/app/profile"
            element={
              <OnboardingGuard>
                <AppLayout>
                  <ProfilePage />
                </AppLayout>
              </OnboardingGuard>
            }
          />

          {/* Fallback Catch-all Route */}
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}