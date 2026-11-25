const STEPS = [
  { label: 'Plastic breaks apart', text: 'Sunlight and wear can break a discarded bottle into pieces small enough to miss.' },
  { label: 'How small?', text: 'Microplastics are plastic particles smaller than 5 millimeters, about the width of a pencil eraser.' },
  { label: 'Where they come from', text: 'Some start out small. Synthetic clothes shed fibers when we wash them.' },
  { label: 'What we can see', text: 'A microscope can help us spot tiny particles. It takes more testing to tell what they are made of.' },
  { label: 'Why samples matter', text: 'A sample tells us about one place at one time. It doesn’t describe a whole river.' },
]

export function RippleStory() {
  return (
    <section id="about" className="story" aria-labelledby="story-title">
      <div className="story-stage">
        <div className="story-copy">
          <h2 id="story-title">Why we test</h2>
          <ol className="story-steps" role="list">
            {STEPS.map((step, index) => (
              <li key={step.label} className="story-step" data-index={index}>
                <span className="story-counter" aria-hidden="true">{index + 1} / {STEPS.length}</span>
                <h3>{step.label}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
          <div className="story-foot">
            <div className="story-bar" aria-hidden="true"><span /></div>
            <a className="story-skip" href="#what-we-do" aria-label="Skip to What we do">Skip</a>
          </div>
        </div>
      </div>
    </section>
  )
}
