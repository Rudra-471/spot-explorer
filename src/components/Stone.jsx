/** Flat kilometre stone, used for the logo and the range picker. */
export default function Stone({ number, className = '' }) {
  return (
    <span className={`stone ${className}`} aria-hidden="true">
      <i />
      {number !== undefined && <b>{number}<small>km</small></b>}
    </span>
  )
}
