import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface RouteErrorBoundaryProps {
  children: ReactNode
}

interface RouteErrorBoundaryState {
  error: Error | null
}

export class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
  state: RouteErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: unknown): RouteErrorBoundaryState {
    return {
      error: error instanceof Error ? error : new Error(String(error)),
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Compliance Assessments route failed to render:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <section className="page">
          <div className="panel findings-panel" role="alert">
            <div className="panel-head">
              <div>
                <h1>Compliance Assessments could not load</h1>
                <p>The rest of your workspace is still available. Reload this page to try again.</p>
              </div>
              <button className="button primary" onClick={() => window.location.reload()}>Reload page</button>
            </div>
            <p className="auth-feedback error">{this.state.error.message}</p>
          </div>
        </section>
      )
    }
    return this.props.children
  }
}
