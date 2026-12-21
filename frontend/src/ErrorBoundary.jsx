import React from 'react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Something went wrong.' };
  }

  componentDidCatch(error, info) {
    // Keep a trace in the console for debugging, without breaking the UI.
    console.error('Timetable app crashed:', error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
    if (this.props.onReset) this.props.onReset();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="panel" style={{ margin: '40px auto', maxWidth: 560 }}>
          <div className="panel-body" style={{ textAlign: 'center' }}>
            <h2 style={{ marginBottom: 8 }}>Something went wrong</h2>
            <p className="hint" style={{ marginBottom: 16 }}>
              The timetable view hit an unexpected error and couldn't be shown.
              This has been caught so the rest of the app still works.
            </p>
            <button className="btn primary" onClick={this.handleReset}>Try again</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
