import React from 'react';

export class ViewErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Ocurrió un error inesperado al mostrar esta sección.',
    };
  }

  componentDidCatch(error, info) {
    // Mantener traza diagnóstica en consola sin desmontar toda la aplicación
    console.error('[ViewErrorBoundary]', error, info?.componentStack);
  }

  componentDidUpdate(prevProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' });
    if (typeof this.props.onRetry === 'function') {
      this.props.onRetry();
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="card stack-md"
          role="alert"
          style={{ borderColor: 'var(--error)' }}
        >
          <div className="flex-between">
            <strong style={{ color: 'var(--error)' }}>
              ⚠️ No se pudo renderizar esta vista
            </strong>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={this.handleRetry}
            >
              🔄 Reintentar
            </button>
          </div>
          <p className="text-sm text-secondary" style={{ margin: 0 }}>
            {this.state.errorMessage}
          </p>
        </div>
      );
    }

    return this.props.children;
  }
}
