import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import Sprite from "./components/Sprite";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Forgot from "./pages/Forgot";
import SetPassword from "./pages/SetPassword";
import Shell from "./pages/Shell";
import { DirectorHome } from "./pages/Dashboards";
import TeacherHome from "./pages/teacher/Home";
import MyClasses from "./pages/teacher/MyClasses";
import ScoresPage from "./pages/teacher/Scores";
import ClassPage from "./pages/teacher/Class";
import StudentHome from "./pages/student/Home";
import StudentResults from "./pages/student/Results";
import ParentHome from "./pages/parent/Home";
import ParentResults from "./pages/parent/Results";
import Profile from "./pages/shared/Profile";
import AnnouncementsView from "./pages/shared/Announcements";
import MySupport from "./pages/shared/MySupport";
import People from "./pages/director/People";
import Setup from "./pages/director/Setup";
import Results from "./pages/director/Results";
import Announcements from "./pages/director/Announcements";
import Support from "./pages/director/Support";
import Audit from "./pages/director/Audit";
import ImportPeople from "./pages/director/Import";
import Reports from "./pages/director/Reports";
import Backup from "./pages/director/Backup";
import DirectorTimetable from "./pages/director/Timetable";
import { MyTimetable, ParentTimetable } from "./pages/shared/Timetable";
import { useAuth, type Role } from "./lib/auth";

function Home() { const { role } = useAuth(); return <Navigate to={role ? `/app/${role}` : "/login"} replace />; }
function Only({ role, children }: { role: Role; children: JSX.Element }) {
  const { role: r } = useAuth();
  return r === role ? children : <Navigate to="/app" replace />;
}
function RoleTimetable() {
  const { role } = useAuth();
  return role === "director" ? <Navigate to="/app/director/timetable" replace /> : role === "parent" ? <ParentTimetable /> : <MyTimetable />;
}
export default function App() {
  return (
    <>
      <Sprite />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot" element={<Forgot />} />
        <Route path="/reset" element={<SetPassword mode="reset" />} />
        <Route path="/change-password" element={<SetPassword mode="first" />} />
        <Route path="/app" element={<Shell />}>
          <Route index element={<Home />} />
          <Route path="director" element={<Only role="director"><Outlet /></Only>}>
            <Route index element={<DirectorHome />} />
            <Route path="people" element={<People />} />
            <Route path="people/import" element={<ImportPeople />} />
            <Route path="reports" element={<Reports />} />
            <Route path="backup" element={<Backup />} />
            <Route path="timetable" element={<DirectorTimetable />} />
            <Route path="setup" element={<Setup />} />
            <Route path="results" element={<Results />} />
            <Route path="announcements" element={<Announcements />} />
            <Route path="support" element={<Support />} />
            <Route path="audit" element={<Audit />} />
          </Route>
          <Route path="teacher" element={<Only role="teacher"><Outlet /></Only>}>
            <Route index element={<TeacherHome />} />
            <Route path="classes" element={<MyClasses />} />
            <Route path="scores" element={<ScoresPage />} />
            <Route path="class/:id" element={<ClassPage />} />
          </Route>
          <Route path="student" element={<Only role="student"><Outlet /></Only>}>
            <Route index element={<StudentHome />} />
            <Route path="results" element={<StudentResults />} />
          </Route>
          <Route path="parent" element={<Only role="parent"><Outlet /></Only>}>
            <Route index element={<ParentHome />} />
            <Route path="results" element={<ParentResults />} />
          </Route>
          <Route path="timetable" element={<RoleTimetable />} />
          <Route path="announcements" element={<AnnouncementsView />} />
          <Route path="support" element={<MySupport />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}
