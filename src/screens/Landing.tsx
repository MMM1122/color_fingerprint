import { useApp } from '../store/app';
import { Icon } from '../components/Icons';
import './World.css';
import TopBar from './TopBar';
import { ESTIMATED_MINUTES } from '../config/stimuli';
import { retestDue } from '../science/retest';

export default function Landing() {
  const { go, fingerprint, progress, startRetest, setListenFirst } = useApp();
  const due = !progress && fingerprint && retestDue(fingerprint.sessions[fingerprint.sessions.length - 1]);
  return (
    <div className="landing woodland">
      <TopBar>
        <button className="link" onClick={() => go('learn')}>
          What is synesthesia?
        </button>
      </TopBar>
      <div className="hero">
        <p className="edition">The Living Musical World</p>
        <h1>
          What color is
          <br />
          <em>your music?</em>
        </h1>
        <p>Step into a moonlit forest. Every melody stirs its wings, and every note blooms in color.</p>
        <div className="hero-actions">
          <button
            className="primary"
            onClick={() => {
              setListenFirst(true);
              go('setup');
            }}
          >
            <Icon name="play" /> Enter the Musical World
          </button>
          <button
            onClick={() => {
              setListenFirst(false);
              go('setup');
            }}
          >
            {progress ? 'Continue finding your colors' : fingerprint ? 'Start over' : 'Discover My Colors'}
          </button>
          {fingerprint && <button onClick={() => go('results')}>See your colors</button>}
          {due && (
            <button
              onClick={() => {
                startRetest();
                go('setup');
              }}
            >
              Retest your colors
            </button>
          )}
        </div>
        {!progress && !fingerprint && (
          <p className="palette-explainer">
            Listen in a default palette, or spend about {ESTIMATED_MINUTES} minutes choosing the colors that
            sounds bring to mind.
          </p>
        )}
      </div>
      <footer className="row quiet">
        <span>A playful experiment, not a medical or diagnostic test.</span>
        <button className="link" onClick={() => go('about')}>
          About and credits
        </button>
      </footer>
    </div>
  );
}
