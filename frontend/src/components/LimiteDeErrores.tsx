import { Component, type ErrorInfo, type ReactNode } from "react";

// Límite de errores (Error Boundary): si un componente falla al dibujarse, React desmonta toda la app y
// queda la pantalla en blanco. Aquí se muestra un mensaje con salida. React exige una clase para esto.
export default class LimiteDeErrores extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false };

  static getDerivedStateFromError() {
    return { fallo: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Error no controlado en la interfaz", error, info.componentStack);
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <main role="alert" className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Algo salió mal</h1>
        <p className="max-w-md text-slate-600">
          No se pudo mostrar esta pantalla. Si estabas registrando una cita, revisa la agenda antes de repetirla.
        </p>
        <a href="/agenda" className="rounded-lg bg-clinica-600 px-4 py-2 text-sm font-medium text-white hover:bg-clinica-700">
          Ir a la agenda
        </a>
      </main>
    );
  }
}
