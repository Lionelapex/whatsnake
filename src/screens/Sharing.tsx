import { APP_NAME, REPO_URL } from '../config'
import { Page, TopBar } from '../ui'

/** Shown once, when the app is first opened. Bite help and the snake pages stay open to everyone. */
export function Welcome({ onAgree }: { onAgree(): void }) {
  return (
    <div className="page plain">
      <main className="pad stack ask">
        <h1>Welcome to {APP_NAME}</h1>
        <p>Take a photo of a snake and see what it most likely is. It is free.</p>
        <h2>Your photos help it learn</h2>
        <ul>
          <li>We save the photos you check and use them to train and improve {APP_NAME}, including paid services later.</li>
          <li>We save roughly where the snake was seen, to about 1 km, to learn which snakes live where. We never show anyone your exact spot.</li>
          <li>Once a snake expert has looked at your photo, others may see it in the app, without your name or place.</li>
          <li>Keep people out of the photo.</li>
        </ul>
        <a className="link" href="#/terms">Read the full terms</a>
        <a className="link red" href="#/help">Someone was bitten</a>
        <div className="stack push">
          <button type="button" className="btn yellow big" onClick={onAgree}>Agree and start</button>
          <p className="small centre">Your phone may ask to use your location next.</p>
        </div>
      </main>
    </div>
  )
}

export function Terms() {
  return (
    <Page at="">
      <TopBar title="Back" />
      <div className="pad stack roomy">
        <section className="stack">
          <h1>Terms</h1>
          <p>By checking photos with {APP_NAME} you agree to these terms. If you do not agree, please do not check photos. Bite help and the snake pages are open to everyone.</p>
        </section>
        <section className="stack">
          <h2>What you allow</h2>
          <p>You keep ownership of your photo. You give {APP_NAME} permission, free of charge and anywhere in the world, to store, copy, crop and label it, and to use it to train and test recognition models.</p>
          <p>Those models may be used in the free app, in free downloads and in services that people pay for. You will not be paid for this.</p>
          <p>An approved snake expert looks at your photo first. After that, we may show it in {APP_NAME} and on its website, so people can learn from it. We never show your name, the place or the date with it. We will not sell the photo itself.</p>
          <p>Photos sent before 25 December 2026 are not shown to the public.</p>
        </section>
        <section className="stack">
          <h2>What you promise</h2>
          <p>You took the photo, or the person who took it said you may share it. If you are under 18, a parent or guardian agreed. The square you framed does not show anyone's face, home address or number plate.</p>
        </section>
        <section className="stack">
          <h2>What we save</h2>
          <p>The square you framed, the date, the app's guess, your answer if you say whether it was right, when you agreed to these terms, and a random number for this phone. If you are signed in, the photo is linked to your account.</p>
          <p>Photos are kept in private online storage, which may be outside your country. Until an expert has looked at a photo, only the people who run {APP_NAME} and the experts can see it.</p>
        </section>
        <section className="stack">
          <h2>Where the snake was seen</h2>
          <p>We save the place from the photo or from your phone, rounded to about 1 km. You can say no when your phone asks, and the app still works.</p>
          <p>We use it to learn which snakes live in which areas, and later to show how many of each were seen in a wide area. We never show the place of a single photo.</p>
        </section>
        <section className="stack">
          <h2>If you sign up to help</h2>
          <p>We save what you fill in. If you remove snakes, your name, number, area and rough place are public once we approve you. If you ask to be thanked, your name, country, link and picture are public too. We keep the rest to ourselves. You can change or remove your sign-up at any time.</p>
        </section>
        <section className="stack">
          <h2>Removing your photos</h2>
          <p>Open My checks to remove the photos you sent. We stop using them right away and delete the picture files soon after. A model that already learned from a photo cannot forget it.</p>
          <p>Do this before you clear the browser's data or delete the app. After that, we cannot tell which photos came from your phone.</p>
        </section>
        {REPO_URL && <section className="stack"><h2>Questions</h2><p>Ask on our <a href={`${REPO_URL}/issues`}>project page</a>. Messages there are public, so leave out private details.</p></section>}
      </div>
    </Page>
  )
}
