import { Component, ReactNode } from 'react'
/** Si una pantalla falla, muestra un aviso en vez de dejar la app en negro. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="card"><p className="mb-2">Algo falló en esta pantalla. Tu progreso está guardado.</p>
      <button className="btn-gold w-full" onClick={() => { location.hash = ''; location.reload() }}>Volver al inicio</button></div>
  }
}
