import { useRef, useState } from "react";
import { ALERTS } from "../data.js";

const verdict = (score) => {
    if (score === ALERTS.length) return "Clean shift. Nothing slipped past you.";
    if (score >= 5) return "Solid shift. The rest comes with practice.";
    return "Rough night. The notes show what to look for.";
};

export default function Triage({ ip }) {
    const [step, setStep] = useState(0);
    const [answers, setAnswers] = useState([]);
    const card = useRef(null);
    const alert = ALERTS[step];
    const answered = answers.length > step;
    const right = answered && answers[step] === alert?.threat;
    const score = answers.filter((a, i) => a === ALERTS[i].threat).length;

    // The pressed button goes away on each step, so keep focus inside the exercise.
    const go = (fn) => {
        fn();
        card.current?.focus({ preventScroll: true });
    };
    const answer = (threat) => go(() => setAnswers([...answers, threat]));
    const restart = () => go(() => {
        setAnswers([]);
        setStep(0);
    });

    return (
        <section className="band triage" id="triage">
            <div className="triage-intro">
                <h2>Take a shift on the watch</h2>
                <p>
                    Seven alerts came in overnight. Some matter, some are noise, and telling them apart is the heart of
                    security operations. Try it.
                </p>
                {ip && (
                    <p className="you">
                        You are in a log too. This page was requested from <code>{ip}</code>.
                    </p>
                )}
                <p className="small">The alerts are made up for this page.</p>
            </div>

            <div className="console" ref={card} tabIndex={-1} role="group" aria-label="Alert triage exercise">
                <ol className="queue" aria-label={`${answers.length} of ${ALERTS.length} alerts answered`}>
                    {ALERTS.map((a, i) => {
                        const state = i < answers.length ? (answers[i] === a.threat ? "ok" : "miss") : i === step ? "current" : "";
                        return <li key={a.source} className={state} />;
                    })}
                </ol>

                {alert ? (
                    <>
                        <div className="alert-head">
                            <h3>{alert.source}</h3>
                            <span>{step + 1} of {ALERTS.length}</span>
                        </div>
                        <pre>{alert.log}</pre>
                        <div className="outcome" aria-live="polite">
                            {answered && (
                                <p>
                                    <strong>{right ? "Good call." : alert.threat ? "This one needed escalating." : "This one was noise."}</strong>{" "}
                                    {alert.why}
                                </p>
                            )}
                        </div>
                        <div className="actions">
                            {answered ? (
                                <button type="button" className="btn solid" onClick={() => go(() => setStep(step + 1))}>
                                    {step + 1 < ALERTS.length ? "Next alert" : "End the shift"}
                                </button>
                            ) : (
                                <>
                                    <button type="button" className="btn solid" onClick={() => answer(true)}>Escalate it</button>
                                    <button type="button" className="btn" onClick={() => answer(false)}>Close as noise</button>
                                </>
                            )}
                        </div>
                    </>
                ) : (
                    <div className="report" aria-live="polite">
                        <p className="score">{score} of {ALERTS.length}</p>
                        <h3>{verdict(score)}</h3>
                        <div className="actions">
                            <a className="btn solid" href="#contact">Talk to me about the real thing</a>
                            <button type="button" className="btn" onClick={restart}>Run it again</button>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
