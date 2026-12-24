import { APP_NAME } from '../config'
import { Icon, Page, TopBar } from '../ui'

const ASI = 'https://www.africansnakebiteinstitute.com'
type Item = [title: string, about: string, url: string]

/** Every address was opened and checked on 24 December 2026. No prices or dates here: they change. */
const ONLINE: Item[] = [
  ['Snake awareness and first aid', 'Learn at your own pace and get a digital certificate. Covers southern Africa.', `${ASI}/online-courses/online-course-snake-awareness-and-first-aid-for-snakebite/`],
  ['Beginners’ guide to naming snakes', 'Start here to learn the snakes of southern Africa.', `${ASI}/online-courses/online-course-beginners-guide-to-snake-identification-southern-africa/`],
  ['Snakes of East Africa', 'Learn the main species of the region.', `${ASI}/online-courses/snake-identification-awareness-east-africa/`],
  ['Snakes of West Africa', 'Learn the main species of the region.', `${ASI}/online-courses/snake-identification-awareness-west-africa/`],
  ['Snake awareness for kids', 'Snake facts and staying safe.', `${ASI}/online-courses/online-course-kids-snake-awareness-southern-africa/`],
]
const IN_PERSON: Item[] = [
  ['Courses near you', 'Snake awareness, first aid and safe handling, taught in southern Africa.', `${ASI}/courses/`],
  ['Training for your workplace', 'For farms, mines, lodges and other teams in many African countries.', `${ASI}/courses/corporate/on-site-snake-training-africa/`],
]
const BOOKS: Item[] = [
  ['A Complete Guide to the Snakes of Southern Africa', 'The full guide, 2022 edition.', `${ASI}/shop/books/a-complete-guide-to-the-snakes-of-southern-africa-2022-edition/`],
  ['Snakes & Snakebite in Southern Africa', 'Dangerous and common snakes, 2024 edition.', `${ASI}/shop/books/snakes-snakebite-in-southern-africa/`],
  ['First aid products and kits', 'For your home, car or workplace.', `${ASI}/product-category/first-aid/`],
]
const FREE: Item[] = [
  ['Snake posters', 'Free to download for your own use, including posters for African countries.', `${ASI}/posters/`],
  ['The ASI Snakes app', 'Snake profiles, first aid and snake removers. Free for Android and iPhone.', `${ASI}/app/`],
  ['More free resources', 'Snake profiles, quizzes, videos and booklets.', `${ASI}/resources/`],
  ['Snakes of Southern Africa on Facebook', 'Ask people who know snakes to name one from your photo.', 'https://www.facebook.com/groups/snakesofsouthafrica'],
]

const Section = ({ title, items }: { title: string; items: Item[] }) => (
  <section>
    <h2>{title}</h2>
    {items.map(([name, about, url]) => (
      <a className="species" key={url} href={url} target="_blank" rel="noreferrer">
        <span className="species-name"><strong>{name}</strong><span>{about}</span></span>
        <Icon name="out" />
      </a>
    ))}
  </section>
)

export function Learn() {
  return (
    <Page at="snakes">
      <TopBar title="Back" />
      <div className="pad stack roomy">
        <section className="stack">
          <h1>Learn from snake experts</h1>
          <p>The African Snakebite Institute teaches people across Africa about snakes and what to do after a bite. These links open its own pages.</p>
          <a className="btn yellow" href={`${ASI}/`} target="_blank" rel="noreferrer">Visit the African Snakebite Institute</a>
          <a className="link red" href="#/help">Someone was bitten</a>
        </section>
        <Section title="Online courses" items={ONLINE} />
        <Section title="Courses in person" items={IN_PERSON} />
        <Section title="Books and first aid kits" items={BOOKS} />
        <Section title="Free" items={FREE} />
        <p className="small">{APP_NAME} is a separate project and does not speak for the Institute. We earn nothing from these links. Prices, dates and delivery are on its website.</p>
      </div>
    </Page>
  )
}

/** The way in, from other screens. */
export function LearnLink() {
  return (
    <a className="learn" href="#/learn">
      <span className="species-name"><strong>Learn from snake experts</strong><span>Courses, books and free posters</span></span>
      <Icon name="book" />
    </a>
  )
}
