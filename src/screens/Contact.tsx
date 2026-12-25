import { APP_NAME, CONTACT } from '../config'
import { Icon, Page, TopBar } from '../ui'

const mail = (subject: string) => `mailto:${CONTACT.email}?subject=${encodeURIComponent(subject)}`
const ABOUT: [title: string, text: string, subject: string][] = [
  ['Work and business', 'You want to work together, or use the snake model in your own service.', 'Business question'],
  ['An idea for an app', 'You have an app in mind and need somebody to build it.', 'App idea'],
  [`About ${APP_NAME}`, 'You have a question, found a mistake, or have snake photos to share.', `Question about ${APP_NAME}`],
]

export function Contact() {
  return (
    <Page at="">
      <TopBar title="Back" />
      <div className="pad stack roomy">
        <section className="stack">
          <h1>Get in touch</h1>
          <p>I am Lionel, and I build {APP_NAME}. Tap what it is about, and your email app opens.</p>
          <a className="link red" href="#/help">Someone was bitten</a>
        </section>
        <section>
          {ABOUT.map(([title, text, subject]) => (
            <a className="species" key={title} href={mail(subject)}>
              <span className="species-name"><strong>{title}</strong><span>{text}</span></span><Icon name="out" />
            </a>
          ))}
        </section>
        <section className="stack">
          <p>Or write to <a href={`mailto:${CONTACT.email}`}>{CONTACT.email}</a></p>
          {CONTACT.phone && <p>Call or send a WhatsApp to <span className="num">{CONTACT.phone.replace(/^(\+27)(\d\d)(\d{3})(\d{4})$/, '$1 $2 $3 $4')}</span></p>}
          {CONTACT.phone && <div className="pair">
            <a className="btn outline" href={`tel:${CONTACT.phone}`}><Icon name="phone" />Call me</a>
            <a className="btn outline" href={`https://wa.me/${CONTACT.phone.slice(1)}`} target="_blank" rel="noreferrer">WhatsApp</a>
          </div>}
          <p className="small">I cannot help with a bite or a snake in your house. Use Bite help for that.</p>
        </section>
      </div>
    </Page>
  )
}
