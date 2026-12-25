import { useState } from 'react'
import { Link } from 'react-router-dom'
import SidePage from './SidePage.jsx'

export default function LoginPage() {
  const [note, setNote] = useState('')
  // TODO: connect to auth. Nothing typed here is stored or sent.
  const submit = (e) => { e.preventDefault(); setNote('Login isn’t connected yet. Nothing was sent.') }
  return (
    <SidePage title="Welcome back" intro={<>You don’t need an account to look around. <Link to="/explorer">Explore picnic spots</Link></>} scene="park">
      <form onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="btn btn-main">Login</button>
        <p role="status">{note}</p>
      </form>
    </SidePage>
  )
}
