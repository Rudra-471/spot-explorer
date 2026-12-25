import { useState } from 'react'
import SidePage from './SidePage.jsx'

export default function ContactPage() {
  const [note, setNote] = useState('')
  // TODO: send to the backend, then replace this note with a real confirmation
  const submit = (e) => { e.preventDefault(); setNote('This form isn’t connected yet, so your message was not sent.') }
  return (
    <SidePage title="Know a good spot?" intro="Tell us about a place we’ve missed, a detail that’s wrong, or anything else." scene="embankment">
      <form onSubmit={submit}>
        <label>Name<input name="name" autoComplete="name" required /></label>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Message<textarea name="message" rows="4" required /></label>
        <button className="btn btn-main">Send message</button>
        <p role="status">{note}</p>
      </form>
    </SidePage>
  )
}
