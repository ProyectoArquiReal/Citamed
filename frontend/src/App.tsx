import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { LoginPage } from './pages/LoginPage';
import AppLayout from './layout/AppLayout';
import Inicio from './pages/Inicio';
import Agenda from './pages/Agenda';
import Agendar from './pages/Agendar';
import Inventario from './pages/Inventario';
import Recetas from './pages/Recetas';
import Administracion from './pages/Administracion';
import EnConstruccion from './pages/EnConstruccion';
import NoEncontrada from './pages/NoEncontrada';
import RutaProtegida from './components/RutaProtegida';
import LimiteDeErrores from './components/LimiteDeErrores';
import AvisoSesionExpirada from './components/molecules/AvisoSesionExpirada';
import { INVENTARIO_HABILITADO } from './constants/funciones';

export function App() {
  return (
    <LimiteDeErrores>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route
            path="/login"
            element={
              <>
                <AvisoSesionExpirada />
                <LoginPage modoInicial="login" />
              </>
            }
          />
          <Route path="/registro" element={<Navigate to="/login" replace />} />

          {/* Rutas internas: exigen sesión y usan el layout global clínico */}
          <Route element={<RutaProtegida />}>
            <Route element={<AppLayout />}>
              <Route path="/inicio" element={<Inicio />} />
              <Route path="/agenda" element={<Agenda />} />
              <Route path="/agendar" element={<Agendar />} />
              <Route element={<RutaProtegida permisoRequerido="inventario:ver" />}>
                <Route
                  path="/inventario"
                  element={INVENTARIO_HABILITADO ? <Inventario /> : <EnConstruccion />}
                />
                <Route
                  path="/recetas"
                  element={INVENTARIO_HABILITADO ? <Recetas /> : <EnConstruccion />}
                />
              </Route>
              <Route path="/administracion" element={<Administracion />} />
            </Route>
          </Route>
          <Route path="*" element={<NoEncontrada />} />
        </Routes>
      </BrowserRouter>
    </LimiteDeErrores>
  );
}

export default App;
