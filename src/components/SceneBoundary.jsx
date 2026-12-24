import { Component } from 'react'

/** If WebGL is unavailable the 3D view is skipped and the rest of the page still works. */
export default class SceneBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}
