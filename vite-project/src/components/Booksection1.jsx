import { useRef } from 'react'
import { useReveal } from '../hooks/useReveal'
import './Booksection1.css'

const RULES = [
  {
    number: 'I',
    title: 'The First Rule',
    rule: 'The human whose name is written in this note shall die.',
    note: 'This is not a metaphor. This is not a warning. This is a law older than memory.',
  },
  {
    number: 'II',
    title: 'The Condition',
    rule: "This note will not take effect unless the writer has the person's face in their mind when writing their name.",
    note: 'To know a face is to hold power over it. Look carefully at who you remember.',
  },
  {
    number: 'III',
    title: 'The Default',
    rule: 'If the cause of death is written within 40 seconds of writing the person\'s name, it will happen.',
    note: 'Forty seconds. The span of a held breath. The length of a last heartbeat.',
  },
  {
    number: 'IV',
    title: 'The Body',
    rule: 'If the cause of death is not specified, the person will simply die of a heart attack.',
    note: 'Even mercy has a mechanism. The notebook is thorough in its indifference.',
  },
  {
    number: 'V',
    title: 'The Details',
    rule: 'After writing the cause of death, details of the death should be written in the next 6 minutes and 40 seconds.',
    note: 'Precision is the language of inevitability. Vagueness changes nothing — it only removes your control.',
  },
]

const BookSection1 = () => {
  const sectionRef = useRef(null)
  useReveal(sectionRef)

  return (
    <section ref={sectionRef} className="bs1-section">
      <div className="bs1-inner">
        <header className="bs1-header" data-reveal>
          <span className="bs1-eyebrow">The Death Note</span>
          <h2 className="bs1-heading">Rules of<br />Possession</h2>
          <p className="bs1-subheading">
            Written into every notebook that falls from the Shinigami realm.<br />
            Read them. Understand them. You cannot claim ignorance now.
          </p>
        </header>

        <div className="bs1-divider" data-reveal="line" />

        <div className="bs1-rules">
          {RULES.map((item, i) => (
            <div
              key={i}
              className="bs1-rule"
              data-reveal
              style={{ '--reveal-x': i % 2 === 0 ? '-15px' : '15px' }}
            >
              <div className="bs1-rule-number">{item.number}</div>
              <div className="bs1-rule-body">
                <span className="bs1-rule-title">{item.title}</span>
                <p className="bs1-rule-text">{item.rule}</p>
                <p className="bs1-rule-note">{item.note}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default BookSection1