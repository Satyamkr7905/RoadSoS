import { Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/AppShell";
import { Dashboard } from "./pages/Dashboard";
import { ReportSOS } from "./pages/ReportSOS";
import { IncidentDetail } from "./pages/IncidentDetail";
import { Hotspots } from "./pages/Hotspots";
import { VisionLab } from "./pages/VisionLab";

export default function App() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/report" element={<ReportSOS />} />
        <Route path="/incidents/:id" element={<IncidentDetail />} />
        <Route path="/hotspots" element={<Hotspots />} />
        <Route path="/vision" element={<VisionLab />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
