import { Component } from 'react';

export default class PageErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error, info) { console.error('Page failed to render', error, info); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="panel" role="alert">
      <h2>This page could not be loaded</h2>
      <p>Your saved records are unchanged. Retry the page or reload the application.</p>
      <button className="btn btn-blue" onClick={() => this.setState({ failed: false })}>Retry</button>{' '}
      <button className="btn btn-gray" onClick={() => window.location.reload()}>Reload application</button>
    </section>;
  }
}
