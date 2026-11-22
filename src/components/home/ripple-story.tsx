const STEPS = [
  { label: "Plastic doesn't go away", text: 'In water, plastic breaks into smaller and smaller pieces.' },
  { label: 'Microplastics', text: 'Pieces smaller than 5 millimeters are called microplastics. They end up in rivers, lakes and creeks.' },
  { label: 'The gap', text: "Public water databases don't track microplastics yet." },
  { label: 'Our identifier', text: 'So we built a low-cost microplastics identifier that anyone can build and run.' },
  { label: 'Open results', text: 'Volunteers test the water where they live. Every reading goes into one open database.' },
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
