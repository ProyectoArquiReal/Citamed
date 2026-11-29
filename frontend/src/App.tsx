import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage';
import AppLayout from './layout/AppLayout';
import Inicio from './pages/Inicio';
import Agenda from './pages/Agenda';
import Agendar from './pages/Agendar';
import Inventario from './pages/Inventario';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<LoginPage />} />
        {/* Rutas internas: usan el layout global (barra de navegación + pie) */}
        <Route element={<AppLayout />}>
          <Route path="/inicio" element={<Inicio />} />
          <Route path="/agenda" element={<Agenda />} />
          <Route path="/agendar" element={<Agendar />} />
          <Route path="/inventario" element={<Inventario />} />
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
